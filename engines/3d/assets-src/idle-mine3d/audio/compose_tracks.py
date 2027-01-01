#!/usr/bin/env python3
"""idle-mine3d（放置小矿 · Idle Mine 3D）程序化原创音乐 / 音效生成（numpy + ffmpeg），不用任何模型 —— 版权归本项目，CC0-1.0。
产出：3 首可循环的矿洞 BGM（水晶洞 92 BPM / 金矿谷 108 BPM / 熔岩井 84 BPM）+ 16 个语义音效 cue，
写到 apps/idle-mine3d/public/assets/audio/ 与 sfx-manifest.json。
用法：python assets-src/idle-mine3d/audio/compose_tracks.py
"""
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "apps" / "idle-mine3d" / "public" / "assets" / "audio"
OUT.mkdir(parents=True, exist_ok=True)
RNG = np.random.default_rng(20261230)


def t_axis(dur: float) -> np.ndarray:
    return np.arange(int(SR * dur), dtype=np.float64) / SR


def midi(n: float) -> float:
    return 440.0 * 2 ** ((n - 69) / 12)


def norm(buf, peak=0.86):
    m = float(np.max(np.abs(buf)))
    return buf * (peak / m) if m > 1e-9 else buf


def add(buf: np.ndarray, sig: np.ndarray, t0: float, gain: float = 1.0, pan: float = 0.0):
    i = int(round(t0 * SR))
    if i >= len(buf) or i < 0:
        return
    n = min(len(sig), len(buf) - i)
    gl = gain * (1.0 - 0.5 * max(0.0, pan))
    gr = gain * (1.0 - 0.5 * max(0.0, -pan))
    buf[i : i + n, 0] += sig[:n] * gl
    buf[i : i + n, 1] += sig[:n] * gr


def env_ad(t: np.ndarray, attack: float, decay: float) -> np.ndarray:
    return np.clip(t / max(attack, 1e-4), 0.0, 1.0) * np.exp(-t * decay)


def saw(freq, dur, detune=0.0):
    t = t_axis(dur)
    out = np.zeros_like(t)
    for h in range(1, 9):
        out += np.sin(2 * np.pi * freq * h * (1 + detune * (h % 2)) * t) / h
    return out * 0.6


def square(freq, dur, duty=0.5):
    t = t_axis(dur)
    return np.tanh(np.sin(2 * np.pi * freq * t) * 2.2) * 0.55


def kick(dur=0.32, f0=150.0, f1=46.0):
    t = t_axis(dur)
    f = f1 + (f0 - f1) * np.exp(-t * 26)
    phase = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(phase) * np.exp(-t * 11) * 0.95


def snare(dur=0.24, seed=1):
    r = np.random.default_rng(seed)
    t = t_axis(dur)
    noise = r.standard_normal(len(t)) * np.exp(-t * 26) * 0.55
    tone = np.sin(2 * np.pi * 196 * t) * np.exp(-t * 30) * 0.5
    return noise + tone


def hat(dur=0.07, seed=2):
    r = np.random.default_rng(seed)
    t = t_axis(dur)
    n = r.standard_normal(len(t)) * np.exp(-t * 80)
    n = np.diff(n, prepend=0.0)
    return n * 0.5


def pluck(freq, dur=0.4, decay=7.0, waves="saw"):
    t = t_axis(dur)
    s = saw(freq, dur) if waves == "saw" else square(freq, dur)
    return s * env_ad(t, 0.006, decay)


def bell(freq, dur=0.9, decay=4.0):
    t = t_axis(dur)
    mod = np.sin(2 * np.pi * freq * 2.02 * t) * 1.8 * np.exp(-t * 5)
    s = np.sin(2 * np.pi * freq * t + mod)
    return s * env_ad(t, 0.004, decay)


def pad(freqs, dur, attack=0.25, release=0.5):
    t = t_axis(dur)
    s = np.zeros_like(t)
    for f in freqs:
        s += np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 2 * t + 0.2)
    e = np.clip(t / attack, 0, 1) * np.clip((dur - t) / release, 0, 1)
    return s * e / max(1, len(freqs))


def write_mp3(name: str, buf: np.ndarray, bitrate="128k"):
    buf = norm(buf, 0.88)
    pcm = np.clip(buf, -1, 1)
    stereo = np.stack([pcm[:, 0], pcm[:, 1]], axis=1)
    pcm16 = (stereo * 32767).astype(np.int16)
    out = OUT / name
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = tf.name
    with wave.open(wav_path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm16.tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, "-codec:a", "libmp3lame", "-b:a", bitrate, str(out)], check=True)
    Path(wav_path).unlink(missing_ok=True)
    rms = float(np.sqrt(np.mean(buf ** 2)))
    return {"file": name, "bytes": out.stat().st_size, "seconds": round(len(buf) / SR, 3), "rms": round(rms, 4), "peak": round(float(np.max(np.abs(buf))), 3)}


def render_song(name, bpm, bars, seed, style):
    r = np.random.default_rng(seed)
    beat = 60.0 / bpm
    bar = beat * 4
    total = bar * bars
    buf = np.zeros((int(total * SR), 2))
    if style == "crystal":
        chords = [[62, 66, 69, 76], [59, 62, 66, 73], [67, 71, 74, 81], [57, 61, 64, 71]]
        lead_scale = [74, 78, 81, 83, 86, 88]
        bass_prog = [38, 35, 43, 33]
    elif style == "gold":
        chords = [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [55, 59, 62, 67]]
        lead_scale = [72, 74, 76, 79, 81, 84, 86]
        bass_prog = [36, 33, 41, 31]
    else:
        chords = [[50, 53, 57, 60], [46, 50, 53, 57], [53, 57, 60, 64], [48, 52, 55, 59]]
        lead_scale = [62, 65, 67, 69, 72, 74, 77]
        bass_prog = [26, 22, 29, 24]
    notes = 0
    for b in range(bars):
        t0 = b * bar
        ci = b % 4
        chord = chords[ci]
        add(buf, pad([midi(n) for n in chord], bar * 1.03, 0.25, 0.4), t0, 0.24)
        root = bass_prog[ci]
        if style == "gold":
            # 八分贝斯 + 班卓式拨弦
            for k in range(8):
                f = midi(root + (12 if k in (3, 7) else 0))
                add(buf, pluck(f, beat * 0.4, 8.0, "saw"), t0 + k * beat / 2, 0.4)
            for k in range(4):
                add(buf, kick(0.28, 140, 48), t0 + k * beat, 0.7 if k % 2 == 0 else 0.45)
                if k % 2 == 1:
                    add(buf, snare(0.2, seed + b * 4 + k), t0 + k * beat, 0.5)
                else:
                    add(buf, hat(0.06, seed + b * 4 + k), t0 + k * beat + beat / 2, 0.28, pan=0.2)
            for k in range(6):
                n = lead_scale[int(r.integers(0, len(lead_scale)))]
                add(buf, pluck(midi(n), 0.34, 8.5, "saw"), t0 + k * beat * 2 / 3, 0.34, pan=-0.22 if k % 2 else 0.22)
                notes += 1
        elif style == "crystal":
            # 空灵铃音 + 柔鼓 + 长音 pad
            for k in range(4):
                f = midi(root + (12 if k == 2 else 0))
                add(buf, pluck(f, beat * 0.8, 4.5, "saw"), t0 + k * beat, 0.3)
                add(buf, kick(0.26, 110, 44), t0 + k * beat, 0.5 if k % 2 == 0 else 0.3)
            for k in range(8):
                add(buf, hat(0.05, seed + b * 8 + k), t0 + k * beat / 2, 0.18, pan=0.3 if k % 2 else -0.3)
            for k in range(5):
                n = lead_scale[int(r.integers(0, len(lead_scale)))]
                add(buf, bell(midi(n), 1.1, 3.4), t0 + k * beat * 0.8, 0.36, pan=-0.25 if k % 2 else 0.25)
                notes += 1
        else:
            # 熔岩井：沉重底鼓 + 低音锯齿 + 暗流 pad
            for k in range(4):
                add(buf, kick(0.42, 120, 38), t0 + k * beat, 0.95 if k == 0 else 0.6)
                if k == 2:
                    add(buf, snare(0.3, seed + b * 4 + k), t0 + k * beat, 0.55)
            for k in range(4):
                f = midi(root + (12 if k % 2 else 0))
                add(buf, pluck(f, beat * 0.9, 3.2, "saw"), t0 + k * beat, 0.5)
            for k in range(3):
                n = lead_scale[int(r.integers(0, len(lead_scale)))]
                add(buf, bell(midi(n + 12), 1.4, 2.4), t0 + k * beat * 1.33, 0.24, pan=-0.2 if k % 2 else 0.2)
                notes += 1
        if b % 8 == 7:
            add(buf, snare(0.4, seed + 999 + b), t0 + bar - beat * 0.5, 0.5)
    meta = write_mp3(name, buf)
    meta.update({"bpm": bpm, "bars": bars, "notes": notes})
    return meta


def sfx_bank():
    bank = {}

    def put(name, mono, peak=0.85):
        m = np.asarray(mono, dtype=np.float64)
        m = norm(m, peak)
        st = np.stack([m, m], axis=1)
        meta = write_mp3(f"sfx-{name}.mp3", st, bitrate="112k")
        bank[name] = meta

    # 敲击矿镐：短促金属敲石
    t = t_axis(0.16)
    tap = np.sin(2 * np.pi * (520 + 160 * np.exp(-t * 40)) * t) * np.exp(-t * 34) * 0.8
    tap += RNG.standard_normal(len(t)) * np.exp(-t * 60) * 0.28
    put("tap", tap, 0.7)
    # 暴击：响亮敲击 + 上扬亮音
    crit = np.zeros(int(SR * 0.42))
    s1 = tap
    crit[: len(s1)] += s1 * 0.9
    for i, n in enumerate([880, 1318.5]):
        b = bell(n, 0.3, 8)
        idx = int((0.02 + i * 0.05) * SR)
        crit[idx : idx + len(b)] += b * 0.55
    put("crit", crit)
    # 矿脉崩解：碎石噪声 + 下坠低频
    t = t_axis(0.55)
    crack = RNG.standard_normal(len(t)) * np.exp(-t * 7) * 0.55
    crack = np.convolve(crack, np.ones(6) / 6, mode="same")
    thump = np.sin(2 * np.pi * (120 - 80 * t) * t) * np.exp(-t * 9) * 0.8
    put("break", crack + thump)
    # 下层贯通：下行风声 + 钟声
    t = t_axis(0.8)
    f = 520 - 360 * (t / 0.8)
    whoosh = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(t, 0.02, 3.2) * 0.65
    w2 = np.zeros(int(SR * 1.1))
    w2[: len(whoosh)] += whoosh
    b1 = bell(523.25, 0.55, 5)
    b2 = bell(783.99, 0.5, 6)
    i2 = int(0.18 * SR)
    w2[i2 : i2 + len(b1)] += b1 * 0.5
    w2[i2 + int(0.09 * SR) : i2 + int(0.09 * SR) + len(b2)] += b2 * 0.48
    put("layer", w2)
    # 升级购买：清亮双音 + 硬币
    buy = np.zeros(int(SR * 0.55))
    for i, n in enumerate([659.25, 880, 1174.66]):
        b = bell(n, 0.35, 9)
        idx = int(i * 0.06 * SR)
        buy[idx : idx + len(b)] += b * 0.6
    put("buy", buy)
    # 拒绝 / 不足：低沉双短音
    deny = np.zeros(int(SR * 0.34))
    for i in range(2):
        t2 = t_axis(0.11)
        s = square(146.83, 0.11) * env_ad(t2, 0.005, 18)
        idx = int(i * 0.13 * SR)
        deny[idx : idx + len(s)] += s * 0.8
    put("deny", deny, 0.6)
    # 矿车轨道：节奏性金属哐当
    cart = np.zeros(int(SR * 0.72))
    for i, (fr, g) in enumerate([(240, 0.8), (180, 0.6), (240, 0.7)]):
        t3 = t_axis(0.12)
        c = np.sin(2 * np.pi * (fr + 60 * np.exp(-t3 * 30)) * t3) * np.exp(-t3 * 30)
        c += RNG.standard_normal(len(t3)) * np.exp(-t3 * 50) * 0.22
        idx = int(i * 0.22 * SR)
        cart[idx : idx + len(c)] += c * g
    put("cart", cart, 0.65)
    # 宝石闪光：高音铃串
    gem = np.zeros(int(SR * 0.6))
    for i, n in enumerate([1567.98, 1975.53, 2349.32, 2637.02]):
        b = bell(n, 0.3, 12)
        idx = int(i * 0.045 * SR)
        gem[idx : idx + len(b)] += b * 0.5
    put("gem", gem, 0.62)
    # 离线收益：上行琶音
    off = np.zeros(int(SR * 1.0))
    for i, n in enumerate([392, 493.88, 587.33, 783.99, 987.77]):
        b = bell(n, 0.55, 5)
        idx = int(i * 0.085 * SR)
        off[idx : idx + len(b)] += b * 0.52
    put("offline", off)
    # 倒计时结束：下行三连警示
    tu = np.zeros(int(SR * 0.9))
    for i, n in enumerate([659.25, 523.25, 392]):
        s = pluck(n, 0.28, 5.5, "square") * 0.9
        idx = int(i * 0.22 * SR)
        tu[idx : idx + len(s)] += s
    put("timeup", tu, 0.72)
    # 胜利：大调琶音
    win = np.zeros(int(SR * 2.2))
    for i, n in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]):
        s = bell(n, 1.2, 3.0)
        idx = int(i * 0.09 * SR)
        seg = min(len(s), len(win) - idx)
        win[idx : idx + seg] += s[:seg] * 0.62
    put("win", win)
    # 失败：下行短句
    lose = np.zeros(int(SR * 1.7))
    for i, n in enumerate([440, 392, 329.63, 261.63]):
        s = pluck(n, 0.45, 4.5, "square") * 0.75
        idx = int(i * 0.2 * SR)
        seg = min(len(s), len(lose) - idx)
        lose[idx : idx + seg] += s[:seg]
    put("lose", lose)
    # UI
    put("ui-tap", bell(880, 0.08, 40) * 0.9, 0.6)
    put("ui-confirm", bell(659.25, 0.16, 16) * 0.95, 0.6)
    put("ui-cancel", bell(392, 0.16, 18) * 0.9, 0.6)
    # 星星
    star = np.zeros(int(SR * 0.5))
    for i, n in enumerate([1046.5, 1318.51, 1567.98]):
        s = bell(n, 0.3, 8)
        idx = int(i * 0.07 * SR)
        star[idx : idx + len(s)] += s * 0.7
    put("star", star)
    return bank


def main():
    bgm = {}
    for key, bpm, bars, seed, style in (
        ("bgm-crystal-cavern", 92, 16, 41, "crystal"),
        ("bgm-gold-gulch", 108, 16, 52, "gold"),
        ("bgm-magma-deep", 84, 16, 63, "lava"),
    ):
        meta = render_song(f"{key}.mp3", bpm, bars, seed, style)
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