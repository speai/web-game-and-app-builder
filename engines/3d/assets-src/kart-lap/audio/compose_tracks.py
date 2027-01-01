#!/usr/bin/env python3
"""kart-lap（迷你卡丁 · Kart Lap）程序化原创音乐 / 音效生成（numpy + ffmpeg），不用任何模型 —— 版权归本项目，CC0-1.0。
产出：3 首可循环的赛车 BGM（金湾海岸 124 BPM / 霓虹都市 132 BPM / 雪山回环 118 BPM）+ 16 个语义音效 cue，
写到 apps/kart-lap/public/assets/audio/ 与 sfx-manifest.json。
用法：python assets-src/kart-lap/audio/compose_tracks.py
"""
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "apps" / "kart-lap" / "public" / "assets" / "audio"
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


def sine(freq, dur):
    t = t_axis(dur)
    return np.sin(2 * np.pi * freq * t)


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
    # 一阶高通
    n = np.diff(n, prepend=0.0)
    return n * 0.5


def pluck(freq, dur=0.4, decay=7.0, waves="saw"):
    t = t_axis(dur)
    s = saw(freq, dur) if waves == "saw" else square(freq, dur)
    s = s * env_ad(t, 0.006, decay)
    return s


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
    # 和弦进行（MIDI roots + 音程）
    if style == "coast":
        chords = [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [55, 59, 62, 67]]
        lead_scale = [72, 74, 76, 79, 81, 84]
        bass_prog = [36, 33, 41, 31]
    elif style == "neon":
        chords = [[57, 60, 64, 67], [53, 57, 60, 64], [60, 64, 67, 71], [55, 59, 62, 66]]
        lead_scale = [69, 72, 74, 76, 79, 81, 84]
        bass_prog = [33, 29, 36, 31]
    else:
        chords = [[62, 66, 69, 73], [59, 62, 66, 69], [67, 71, 74, 78], [57, 61, 64, 69]]
        lead_scale = [74, 76, 78, 81, 83, 86]
        bass_prog = [38, 35, 43, 33]
    notes = 0
    for b in range(bars):
        t0 = b * bar
        ci = b % 4
        chord = chords[ci]
        # pad
        add(buf, pad([midi(n) for n in chord], bar * 1.02, 0.2, 0.35), t0, 0.2)
        # bass：八分音符
        root = bass_prog[ci]
        for k in range(8):
            f = midi(root + (12 if k in (3, 7) else 0))
            add(buf, pluck(f, beat * 0.42, 8.0, "saw" if style != "snow" else "square"), t0 + k * beat / 2, 0.42)
        # 鼓点
        for k in range(4):
            add(buf, kick(0.3, 150 if style != "neon" else 170, 46), t0 + k * beat, 0.8 if k % 2 == 0 else 0.55)
            if k % 2 == 1:
                add(buf, snare(0.22, seed + b * 4 + k), t0 + k * beat, 0.55)
        for k in range(8):
            add(buf, hat(0.06, seed + b * 8 + k), t0 + k * beat / 2, 0.32 if k % 2 == 0 else 0.2, pan=0.25 if k % 2 else -0.25)
        # 主旋律：每小节 6 个音
        for k in range(6):
            deg = int(r.integers(0, len(lead_scale)))
            n = lead_scale[deg] + (12 if (style == "neon" and k % 3 == 0) else 0)
            tnote = t0 + k * beat * 2 / 3
            if style == "coast":
                sig = pluck(midi(n), 0.42, 6.0, "saw")
                add(buf, sig, tnote, 0.34, pan=-0.2 if k % 2 else 0.2)
            elif style == "neon":
                sig = pluck(midi(n), 0.3, 9.0, "square")
                add(buf, sig, tnote, 0.32, pan=-0.25 if k % 2 else 0.25)
                add(buf, pluck(midi(n + 12), 0.25, 11.0, "saw"), tnote + beat / 2, 0.16, pan=0.3 if k % 2 else -0.3)
            else:
                sig = bell(midi(n), 0.8, 5.0)
                add(buf, sig, tnote, 0.34, pan=-0.2 if k % 2 else 0.2)
            notes += 1
        # 4 小节过门
        if b % 8 == 7:
            add(buf, snare(0.4, seed + 999 + b), t0 + bar - beat * 0.5, 0.5)
    meta = write_mp3(name, buf)
    meta.update({"bpm": bpm, "bars": bars, "notes": notes})
    return meta


def sfx_bank():
    bank = {}

    def put(name, mono, peak=0.85):
        m = np.asarray(mono, dtype=np.float64)
        st = np.stack([m, m], axis=1)
        meta = write_mp3(f"sfx-{name}.mp3", st, bitrate="112k")
        bank[name] = meta

    # 倒计时提示音（短促 440Hz）
    t = t_axis(0.18)
    put("countdown", np.sin(2 * np.pi * 440 * t) * np.exp(-t * 14) * 0.9)
    # GO!（上行三音）
    go = np.zeros(int(SR * 0.55))
    for i, n in enumerate([523.25, 659.25, 783.99, 1046.5]):
        s = bell(n, 0.35, 4.5)
        idx = int(i * 0.055 * SR)
        go[idx : idx + len(s)] += s * 0.7
    put("go", go)
    # 过圈提示（清爽双音）
    lap = np.zeros(int(SR * 0.55))
    s1 = bell(880, 0.4, 6)
    lap[: len(s1)] += s1
    s2 = bell(1318.5, 0.35, 7)
    i2 = int(0.09 * SR)
    lap[i2 : i2 + len(s2)] += s2 * 0.7
    put("lap", lap)
    # 最后一圈（警示号角）
    fl = np.zeros(int(SR * 0.75))
    for i, n in enumerate([659.25, 659.25, 880]):
        s = saw(n, 0.24) * env_ad(t_axis(0.24), 0.01, 3.0)
        idx = int(i * 0.2 * SR)
        fl[idx : idx + len(s)] += s
    put("final-lap", fl)
    # 加速带 / 小喷（上升呼啸）
    t = t_axis(0.42)
    f = 220 + 900 * (t / 0.42) ** 1.5
    ph = 2 * np.pi * np.cumsum(f) / SR
    noise = RNG.standard_normal(len(t)) * 0.25
    noise = np.convolve(noise, np.ones(12) / 12, mode="same")
    put("boost", (np.sin(ph) * 0.6 + noise) * np.sin(np.linspace(0, np.pi, len(t))) ** 0.8)
    # 漂移（轮胎摩擦 + 低频嗡）
    t = t_axis(0.5)
    drift = RNG.standard_normal(len(t)) * 0.35
    drift = np.convolve(drift, np.ones(8) / 8, mode="same") * np.sin(np.linspace(0, np.pi, len(t)))
    drift += 0.3 * np.sin(2 * np.pi * 140 * t) * np.sin(np.linspace(0, np.pi, len(t)))
    put("drift", drift)
    # 小喷释放（比 boost 更尖锐）
    t = t_axis(0.34)
    f2 = 440 + 1200 * (t / 0.34) ** 1.2
    put("drift-boost", np.sin(2 * np.pi * np.cumsum(f2) / SR) * np.exp(-t * 5) + 0.25 * RNG.standard_normal(len(t)) * np.exp(-t * 10))
    # 撞墙（重击 + 碎响）
    t = t_axis(0.22)
    thud = np.sin(2 * np.pi * (90 + 60 * np.exp(-t * 30)) * t) * np.exp(-t * 18)
    put("wall", thud + 0.4 * RNG.standard_normal(len(t)) * np.exp(-t * 30))
    # 碰撞（轻碰）
    t = t_axis(0.16)
    put("bump", np.sin(2 * np.pi * 180 * t) * np.exp(-t * 26) + 0.3 * RNG.standard_normal(len(t)) * np.exp(-t * 40))
    # 引擎循环（2 秒平稳低频，可无缝循环）
    t = t_axis(2.0)
    eng = 0.5 * np.sin(2 * np.pi * 62 * t) + 0.3 * np.sin(2 * np.pi * 124 * t + 0.3) + 0.18 * np.sin(2 * np.pi * 186 * t)
    eng *= 0.75 + 0.25 * np.sin(2 * np.pi * 4 * t)
    put("engine", eng, peak=0.55)
    # 胜利（大调和弦琶音）
    win = np.zeros(int(SR * 2.2))
    for i, n in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]):
        s = bell(n, 1.2, 3.0)
        idx = int(i * 0.09 * SR)
        seg = min(len(s), len(win) - idx)
        win[idx : idx + seg] += s[:seg] * 0.62
    put("win", win)
    # 落败（下行短句）
    lose = np.zeros(int(SR * 1.7))
    for i, n in enumerate([440, 392, 329.63, 261.63]):
        s = pluck(n, 0.45, 4.5, "square") * 0.75
        idx = int(i * 0.2 * SR)
        seg = min(len(s), len(lose) - idx)
        lose[idx : idx + seg] += s[:seg]
    put("lose", lose)
    # UI
    put("ui-tap", bell(880, 0.08, 40) * 0.9, peak=0.6)
    put("ui-confirm", np.pad(bell(659.25, 0.14, 18), (0, 0)) + 0.0, peak=0.6)
    put("ui-cancel", np.pad(bell(392, 0.16, 18), (0, 0)) * 0.9, peak=0.6)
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
        ("bgm-coast-breeze", 124, 16, 11, "coast"),
        ("bgm-neon-pulse", 132, 16, 22, "neon"),
        ("bgm-frost-drift", 118, 16, 33, "snow"),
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