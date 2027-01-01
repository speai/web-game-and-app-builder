#!/usr/bin/env python3
"""room-decor（房间装扮 · Cozy Room）程序化原创音乐 / 音效生成（numpy + ffmpeg），不使用任何模型 —— 版权归本项目，CC0-1.0。
产出：3 首可循环的温馨 BGM（奶油晨光 84 BPM / 鼠尾草花园 78 BPM / 暮色小馆 72 BPM）+ 16 个语义音效 cue，
写到 apps/room-decor/public/assets/audio/ 与 sfx-manifest.json。
用法：python assets-src/room-decor/audio/compose_tracks.py
"""
import json
import math
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "apps" / "room-decor" / "public" / "assets" / "audio"
OUT.mkdir(parents=True, exist_ok=True)


def t_axis(dur: float) -> np.ndarray:
    return np.arange(int(SR * dur), dtype=np.float64) / SR


def midi(n: float) -> float:
    return 440.0 * 2 ** ((n - 69) / 12)


def norm(buf, peak=0.86):
    m = float(np.max(np.abs(buf)))
    return buf * (peak / m) if m > 1e-9 else buf


def add(buf: np.ndarray, sig: np.ndarray, t0: float, gain: float = 1.0, pan: float = 0.0):
    i = int(round(t0 * SR))
    if i >= len(buf):
        return
    n = min(len(sig), len(buf) - i)
    gl = gain * (1.0 - 0.5 * max(0.0, pan))
    gr = gain * (1.0 - 0.5 * max(0.0, -pan))
    buf[i : i + n, 0] += sig[:n] * gl
    buf[i : i + n, 1] += sig[:n] * gr


def env_ad(t: np.ndarray, attack: float, decay: float) -> np.ndarray:
    a = np.clip(t / max(attack, 1e-4), 0.0, 1.0)
    return a * np.exp(-t * decay)


def v_epiano(freq: float, dur: float, decay: float = 3.2, bright: float = 0.5) -> np.ndarray:
    t = t_axis(dur)
    mod = np.sin(2 * np.pi * freq * 2.0 * t) * (1.6 * np.exp(-t * 7.0) * bright)
    s = np.sin(2 * np.pi * freq * t + mod)
    s += 0.35 * np.sin(2 * np.pi * freq * 2.0 * t + 0.4) * np.exp(-t * decay * 1.8)
    s += 0.12 * np.sin(2 * np.pi * freq * 3.01 * t) * np.exp(-t * decay * 3.0)
    return s * env_ad(t, 0.012, decay)


def v_pluck(freq: float, dur: float, decay: float = 5.0) -> np.ndarray:
    t = t_axis(dur)
    s = np.zeros_like(t)
    for k, amp in ((1, 1.0), (2, 0.5), (3, 0.28), (4, 0.16), (5, 0.09), (6, 0.05)):
        s += amp * np.sin(2 * np.pi * freq * k * t) * np.exp(-t * decay * (0.6 + 0.35 * k))
    return s * np.clip(t / 0.004, 0, 1)


def v_kalimba(freq: float, dur: float, decay: float = 5.5) -> np.ndarray:
    t = t_axis(dur)
    s = np.sin(2 * np.pi * freq * t) + 0.42 * np.sin(2 * np.pi * freq * 2.01 * t) * np.exp(-t * decay * 1.6)
    s += 0.18 * np.sin(2 * np.pi * freq * 5.02 * t) * np.exp(-t * decay * 4.5)
    return s * env_ad(t, 0.003, decay)


def v_bass(freq: float, dur: float, decay: float = 2.2) -> np.ndarray:
    t = t_axis(dur)
    s = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 2 * t) * np.exp(-t * 4.0)
    return s * env_ad(t, 0.02, decay)


def v_pad(freqs, dur: float, attack: float = 0.5, release: float = 0.8) -> np.ndarray:
    t = t_axis(dur)
    s = np.zeros_like(t)
    for f in freqs:
        s += np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 1.003 * t + 0.5)
    e = np.clip(t / attack, 0, 1) * np.clip((dur - t) / release, 0, 1)
    return s * e / max(1, len(freqs))


def v_noise(rng, dur: float, decay: float = 18.0, hp: bool = True) -> np.ndarray:
    t = t_axis(dur)
    n = rng.standard_normal(len(t))
    if hp:
        n = np.diff(n, prepend=0.0)
    return n * np.exp(-t * decay) * 0.5


def write_mp3(buf, path: Path, bitrate: str = "80k", channels: int = 2) -> int:
    buf = np.asarray(buf, dtype=np.float64)
    if buf.ndim == 1:
        buf = np.stack([buf] * channels, axis=1)
    peak = float(np.max(np.abs(buf))) or 1.0
    if peak > 0.97:
        buf = buf * (0.97 / peak)
    pcm = np.clip(buf * 32767.0, -32768, 32767).astype("<i2")
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp = Path(tf.name)
    with wave.open(str(tmp), "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-codec:a", "libmp3lame", "-b:a", bitrate, "-ac", str(channels), str(path)], check=True)
    tmp.unlink(missing_ok=True)
    return path.stat().st_size


def stats(buf):
    r = float(np.sqrt(np.mean(buf**2)))
    p = float(np.max(np.abs(buf)))
    return round(r, 4), round(p, 4)


# --------------------------------------------------------------------------- BGM
def bgm_cream_morning():
    """奶油晨光：84 BPM，C 大调，电钢琴暖色和弦 + 卡林巴五声音阶旋律 + 轻沙锤。"""
    bpm, bars = 84, 24
    beat = 60.0 / bpm
    total = bars * 4 * beat
    buf = np.zeros((int(SR * total), 2))
    rng = np.random.default_rng(2401)
    prog = [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 46, 50, 53]]  # Cmaj7 Am7 Fmaj7 G7sus-ish
    roots = [36, 33, 29, 31]
    scale = [60, 62, 64, 67, 69, 72, 74, 76, 79]
    patt = [0, 2, 4, 3, 5, 4, 2, 1, 0, 3, 5, 6, 4, 3, 2, 0]
    notes = 0
    for b in range(bars):
        t0 = b * 4 * beat
        ch = b % 4
        intensity = 0.75 if b < 4 else 1.0
        # 和弦（第 1、3 拍）
        for off in (0.0, 2.0):
            for k, n in enumerate(prog[ch]):
                add(buf, v_epiano(midi(n), 2.8 * beat, decay=2.6), t0 + (off + 0.02 * k) * beat, 0.11 * intensity, pan=(-0.3 + 0.2 * k))
        # 低音
        add(buf, v_bass(midi(roots[ch]), 1.8 * beat), t0, 0.24, 0.0)
        add(buf, v_bass(midi(roots[ch] + 7), 1.0 * beat), t0 + 2.5 * beat, 0.14, 0.0)
        # 卡林巴旋律：每小节 8 个八分音符，叠加小节序号做确定性变化
        for e in range(8):
            if b < 2 and e % 2 == 1:
                continue
            idx = (patt[e] + b * 3 + (ch % 2) * 2) % len(scale)
            if e in (3, 7) and b % 4 == 3:
                continue
            n = scale[idx] + (12 if (e == 5 and b % 2 == 1) else 0)
            add(buf, v_kalimba(midi(n), 1.4 * beat, decay=4.8), t0 + e * 0.5 * beat, 0.16 * intensity, pan=0.25 if e % 2 else -0.25)
            notes += 1
        # 沙锤（反拍）
        for e in (1, 3, 5, 7):
            add(buf, v_noise(rng, 0.05, decay=55.0), t0 + e * 0.5 * beat, 0.05 * intensity, pan=0.35)
        # 铺底 pad
        if b % 4 == 0:
            add(buf, v_pad([midi(n) for n in prog[ch]], 4 * 4 * beat - 0.15, 0.9, 1.1), t0, 0.05, 0.0)
    buf = norm(buf, 0.86)
    rms, peak = stats(buf)
    path = OUT / "bgm-cream-morning.mp3"
    b = write_mp3(buf, path, "80k", 2)
    return {"file": path.name, "bytes": b, "seconds": round(total, 3), "bpm": bpm, "bars": bars, "notes": notes, "rms": rms, "peak": peak}


def bgm_sage_garden():
    """鼠尾草花园：78 BPM，G 大调，木吉他分解和弦 + 长笛感 pad + 轻打击。"""
    bpm, bars = 78, 22
    beat = 60.0 / bpm
    total = bars * 4 * beat
    buf = np.zeros((int(SR * total), 2))
    rng = np.random.default_rng(2402)
    prog = [[55, 59, 62, 67], [52, 55, 59, 62], [48, 52, 55, 59], [50, 54, 57, 62]]  # G Em7 Cmaj7 D6
    roots = [43, 40, 36, 38]
    arp = [0, 2, 1, 3, 2, 1, 3, 2]
    for b in range(bars):
        t0 = b * 4 * beat
        ch = b % 4
        for e in range(8):
            n = prog[ch][arp[e]]
            add(buf, v_pluck(midi(n), 1.6 * beat, decay=4.6), t0 + e * 0.5 * beat, 0.17, pan=-0.3 if e % 2 else 0.3)
        add(buf, v_bass(midi(roots[ch]), 2.6 * beat, decay=1.8), t0, 0.22, 0.0)
        if b % 2 == 0:
            add(buf, v_pad([midi(prog[ch][0] + 12), midi(prog[ch][2] + 12)], 8 * beat - 0.2, 1.2, 1.4), t0, 0.055, 0.0)
        for off in (0.0, 2.5):
            add(buf, v_noise(rng, 0.07, decay=38.0), t0 + off * beat, 0.045, pan=-0.2)
        # 长笛感旋律：每两小节一句
        if b % 2 == 0:
            phrase = [74, 76, 79, 76, 74, 71, 74, 67] if ch == 0 else ([71, 74, 76, 74, 71, 67, 71, 74] if ch == 1 else ([72, 76, 79, 76, 72, 76, 74, 71] if ch == 2 else [74, 78, 81, 78, 76, 74, 71, 74]))
            for i, n in enumerate(phrase):
                t = t_axis(0.7 * beat)
                s = (np.sin(2 * np.pi * midi(n) * t) + 0.25 * np.sin(2 * np.pi * midi(n) * 2 * t)) * np.clip(t / 0.06, 0, 1) * np.exp(-t * 1.4)
                add(buf, s, t0 + i * beat, 0.065, pan=0.15)
    buf = norm(buf, 0.86)
    rms, peak = stats(buf)
    path = OUT / "bgm-sage-garden.mp3"
    b = write_mp3(buf, path, "80k", 2)
    return {"file": path.name, "bytes": b, "seconds": round(total, 3), "bpm": bpm, "bars": bars, "notes": bars * 8 + (bars // 2) * 8, "rms": rms, "peak": peak}


def bgm_dusk_lounge():
    """暮色小馆：72 BPM，F 大调，爵士七和弦电钢琴 + 行走贝斯 + 刷子沙沙 + 稀疏钢琴点缀。"""
    bpm, bars = 72, 20
    beat = 60.0 / bpm
    total = bars * 4 * beat
    buf = np.zeros((int(SR * total), 2))
    rng = np.random.default_rng(2403)
    prog = [[53, 57, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 58]]  # Fmaj7 Dm7 Bbmaj7 C7
    roots = [41, 38, 34, 36]
    for b in range(bars):
        t0 = b * 4 * beat
        ch = b % 4
        # 反拍切分和弦（第 1 拍、2.5 拍、第 3 拍后半）
        for beat_off, vel in ((0.0, 0.13), (1.5, 0.08), (2.5, 0.11), (3.5, 0.06)):
            if b % 2 == 1 and beat_off == 3.5:
                continue
            for k, n in enumerate(prog[ch]):
                add(buf, v_epiano(midi(n - 12), 2.1 * beat, decay=3.0, bright=0.65), t0 + (beat_off + 0.015 * k) * beat, vel, pan=-0.35 + 0.2 * k)
        # 行走贝斯：1、2&、3、4&
        walk = [roots[ch], roots[ch] + (7 if ch % 2 == 0 else 5), roots[ch] + 12, roots[ch] + (10 if ch % 2 == 0 else 7)]
        for i, bi in enumerate((0.0, 1.5, 2.0, 3.5)):
            add(buf, v_bass(midi(walk[i]), 1.1 * beat, decay=2.4), t0 + bi * beat, 0.22, 0.0)
        # 刷子（每拍）
        for e in range(4):
            add(buf, v_noise(rng, 0.11, decay=16.0), t0 + e * beat, 0.06 if e % 2 else 0.045, pan=0.25)
        # 稀疏旋律
        if b % 2 == 1:
            mel = [72, 69, 67, 69, 72, 74, 72, 69] if ch == 0 else ([69, 72, 74, 76, 74, 72, 69, 65] if ch == 1 else ([70, 69, 65, 69, 72, 70, 69, 65] if ch == 2 else [67, 70, 72, 76, 74, 72, 70, 67]))
            for i, n in enumerate(mel):
                if i in (1, 4, 6):
                    add(buf, v_epiano(midi(n), 1.3 * beat, decay=3.8, bright=0.3), t0 + (i * 0.5 + 0.25) * beat, 0.1, pan=-0.15)
        if b % 4 == 0:
            add(buf, v_pad([midi(prog[ch][0]), midi(prog[ch][2]), midi(prog[ch][3])], 16 * beat - 0.2, 1.5, 1.8), t0, 0.045, 0.0)
    buf = norm(buf, 0.86)
    rms, peak = stats(buf)
    path = OUT / "bgm-dusk-lounge.mp3"
    b = write_mp3(buf, path, "80k", 2)
    return {"file": path.name, "bytes": b, "seconds": round(total, 3), "bpm": bpm, "bars": bars, "notes": bars * 12, "rms": rms, "peak": peak}


# --------------------------------------------------------------------------- SFX
def ping(freqs, decays, dur, bright=0.85, harms=5, stagger=0.0):
    t = t_axis(dur)
    out = np.zeros_like(t)
    for i, (f, d) in enumerate(zip(freqs, decays)):
        t0 = i * stagger
        tt = np.clip(t - t0, 0, None)
        on = (t >= t0).astype(np.float64)
        s = np.zeros_like(t)
        for k in range(1, harms + 1):
            s += (bright ** (k - 1)) / k * np.sin(2 * np.pi * f * k * tt)
        out += s * np.exp(-tt * d) * on
    return out * 0.5


def sfx_bank():
    rng = np.random.default_rng(2410)
    bank = {}

    def put(cue, buf, gain=0.85, br="128k"):
        buf = norm(np.asarray(buf, dtype=np.float64), gain)
        path = OUT / f"sfx-{cue}.mp3"
        write_mp3(buf, path, br, 1)
        bank[cue] = {"file": path.name, "bytes": path.stat().st_size, "seconds": round(len(buf) / SR, 3)}

    put("place", ping([392, 523.25], [18, 14], 0.24, stagger=0.0) + 0.4 * np.pad(ping([784], [22], 0.2), (int(0.02 * SR), 0))[: int(0.24 * SR)] if False else ping([392, 523.25, 784], [20, 16, 24], 0.26, stagger=0.012))
    put("pick", ping([659.25, 880], [26, 22], 0.16, stagger=0.01))
    put("rotate", ping([587.33, 739.99], [30, 28], 0.14, stagger=0.05))
    t = t_axis(0.2)
    put("delete", (np.sin(2 * np.pi * 320 * t * np.exp(-t * 3.6)) * np.exp(-t * 16) * 0.8))
    put("color", ping([783.99, 987.77, 1174.66], [28, 26, 24], 0.28, stagger=0.045))
    t = t_axis(0.36)
    sw = rng.standard_normal(len(t))
    sw = np.cumsum(sw) * 0.04
    sw = np.diff(sw, prepend=0.0) * 4.0
    env = np.sin(np.linspace(0, np.pi, len(t))) ** 1.6
    put("wallpaper", sw * env)
    t = t_axis(0.42)
    sw2 = rng.standard_normal(len(t))
    sw2 = np.convolve(sw2, np.ones(40) / 40, mode="same")
    env2 = np.sin(np.linspace(0, np.pi, len(t))) ** 1.3
    put("floor", sw2 * env2 + 0.5 * np.sin(2 * np.pi * 110 * t) * env2)
    put("daynight", ping([523.25, 659.25, 783.99], [9, 9, 9], 0.5, stagger=0.03))
    put("ui-tap", ping([880], [60], 0.06, harms=3))
    put("ui-toggle", ping([659.25, 783.99], [40, 40], 0.1, stagger=0.03))
    put("ui-confirm", ping([523.25, 783.99], [16, 14], 0.28, stagger=0.04))
    put("ui-cancel", ping([440, 329.63], [18, 16], 0.24, stagger=0.04))
    p1 = ping([523.25, 659.25, 783.99, 1046.5, 1318.51], [5.5, 5.5, 5.2, 4.8, 4.2], 1.5, stagger=0.07)
    p2 = ping([1568, 2093], [7, 6], 1.5, stagger=0.35)
    chord = p1 + 0.35 * p2[: len(p1)]
    put("task-complete", chord, 0.9)
    put("star", ping([1046.5, 1318.51, 1567.98], [10, 10, 9], 0.46, stagger=0.03))
    t = t_axis(0.2)
    click = np.zeros_like(t)
    click[: int(0.02 * SR)] += rng.standard_normal(int(0.02 * SR)) * np.linspace(1, 0, int(0.02 * SR))
    click[int(0.05 * SR) : int(0.14 * SR)] += 0.6 * rng.standard_normal(int(0.09 * SR)) * np.linspace(1, 0, int(0.09 * SR))
    put("photo", click, 0.8)
    t = t_axis(0.26)
    buzz = np.sign(np.sin(2 * np.pi * 196 * t)) * 0.25 + np.sin(2 * np.pi * 196 * t) * 0.6
    gate = ((t < 0.1) | ((t > 0.14) & (t < 0.24))).astype(np.float64)
    put("error", buzz * gate * 0.7)
    return bank


def main():
    bgm = {}
    for key, fn in (("bgm-cream-morning", bgm_cream_morning), ("bgm-sage-garden", bgm_sage_garden), ("bgm-dusk-lounge", bgm_dusk_lounge)):
        meta = fn()
        bgm[key] = meta
        print(f"[audio] {key}: {meta['seconds']}s {meta['bytes']} B")
    sfx = sfx_bank()
    for cue, meta in sfx.items():
        print(f"[audio] sfx-{cue}: {meta['seconds']}s {meta['bytes']} B")
    total = sum(m["bytes"] for m in bgm.values()) + sum(m["bytes"] for m in sfx.values())
    manifest = {
        "bgm": bgm,
        "sfx": sfx,
        "source": "procedural synthesis (numpy additive / FM / filtered noise), self-authored original music & sfx, no ML model used",
        "license": "CC0-1.0",
        "sampleRate": SR,
        "totalBytes": total,
    }
    (OUT / "sfx-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[audio] manifest -> {OUT / 'sfx-manifest.json'} bgm={len(bgm)} sfx={len(sfx)} total={total} B ({total / 1048576:.2f} MB)")


if __name__ == "__main__":
    main()