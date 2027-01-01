#!/usr/bin/env python3
"""match3-3d 程序化音频（numpy + ffmpeg libmp3lame，44.1kHz）：3 首主题 BGM + 20 个 SFX，全部原创合成 CC0-1.0。
输出：apps/match3-3d/public/assets/audio/{bgm,sfx}/*.mp3 与 sfx-manifest.json
"""
import json
import os
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "apps" / "match3-3d" / "public" / "assets" / "audio"
SR = 44100
TMP = Path(__file__).resolve().parent / "_tmp"
for d in (OUT / "bgm", OUT / "sfx", TMP):
    d.mkdir(parents=True, exist_ok=True)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def taxis(n, dur, f0, f1=None, curve=1.0):
    t = np.arange(n) / SR
    f1 = f0 if f1 is None else f1
    f = f0 + (f1 - f0) * (t / max(dur, 1e-6)) ** curve
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def env_ad(n, a=0.01, d=0.3, curve=3.0):
    t = np.arange(n) / SR
    att = np.clip(t / max(a, 1e-4), 0, 1)
    dec = np.exp(-np.clip(t - a, 0, None) * (curve / max(d, 1e-4)))
    return att * dec


def bell(freq, dur, amp=0.5, bright=2.2, decay=4.0):
    n = int(SR * dur)
    t = np.arange(n) / SR
    out = np.sin(2 * np.pi * freq * t) + 0.45 * np.sin(2 * np.pi * freq * 2.01 * t) * np.exp(-t * bright) + 0.25 * np.sin(2 * np.pi * freq * 3.02 * t) * np.exp(-t * bright * 1.8)
    return amp * out * env_ad(n, 0.004, dur, decay)


def pluck(freq, dur, amp=0.4, decay=5.0):
    n = int(SR * dur)
    t = np.arange(n) / SR
    w = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(4 * np.pi * freq * t) + 0.12 * np.sin(6 * np.pi * freq * t)
    return amp * w * env_ad(n, 0.003, dur, decay)


def pad(freq, dur, amp=0.2, detune=0.004):
    n = int(SR * dur)
    t = np.arange(n) / SR
    w = np.sin(2 * np.pi * freq * t) + np.sin(2 * np.pi * freq * (1 + detune) * t) + 0.5 * np.sin(2 * np.pi * freq * 0.5 * t)
    a = np.clip(t / 0.5, 0, 1) * np.clip((dur - t) / 0.5, 0, 1)
    return amp * w * a / 2.2


def bass(freq, dur, amp=0.35):
    n = int(SR * dur)
    t = np.arange(n) / SR
    return amp * (np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(4 * np.pi * freq * t)) * env_ad(n, 0.008, dur, 3.5)


def noise(n, amp=0.3, decay=12.0, a=0.002, seed=7):
    rng = np.random.default_rng(seed)
    x = rng.uniform(-1, 1, n)
    x = np.convolve(x, np.ones(6) / 6, mode="same")
    return amp * x * env_ad(n, a, n / SR, decay)


def kick(dur=0.22, amp=0.5):
    n = int(SR * dur)
    return amp * taxis(n, dur, 130, 42, 0.5) * env_ad(n, 0.002, dur, 9)


def hat(dur=0.05, amp=0.12, seed=3):
    return noise(int(SR * dur), amp, 60, 0.001, seed)


def mix(*arrs):
    n = max(len(a) for a in arrs)
    out = np.zeros(n)
    for a in arrs:
        out[:len(a)] += a
    return out


def write_mp3(samples, path, peak=0.9):
    x = np.asarray(samples, dtype=np.float64)
    m = np.max(np.abs(x)) or 1.0
    x = x / m * peak
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    wav = TMP / (path.stem + ".wav")
    with wave.open(str(wav), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes(pcm.tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "128k", str(path)], check=True)
    wav.unlink()
    return len(x) / SR, np.sqrt(np.mean((x / m * peak) ** 2)), float(np.max(np.abs(x / m * peak)))


def render_bgm(length_s, bpm, chords, melody, style, seed):
    n = int(SR * length_s)
    buf = np.zeros(n)
    beat = 60.0 / bpm
    rng = np.random.default_rng(seed)

    def add(sig, t):
        i = int(t * SR)
        if i >= n:
            return
        j = min(n, i + len(sig))
        buf[i:j] += sig[: j - i]

    # 和弦铺底（每 2 小节换一次）
    chord_len = beat * 8
    t = 0.0
    ci = 0
    while t < length_s:
        ch = chords[ci % len(chords)]
        for k, note in enumerate(ch):
            add(pad(midi(note), chord_len + 0.4, 0.16 if style != "cloud" else 0.24), t)
            if style == "cloud":
                add(bell(midi(note + 12), chord_len * 0.9, 0.08, 1.4, 1.4), t + k * beat * 1.5)
        # 低音
        for b in range(8):
            if style == "garden" and b % 2 == 1:
                continue
            add(bass(midi(ch[0] - 24 + (7 if b % 4 == 2 else 0)), beat * 0.85, 0.34 if style != "night" else 0.42), t + b * beat)
        t += chord_len
        ci += 1
    # 旋律/琶音
    t = 0.0
    mi = 0
    while t < length_s:
        ch = chords[ci0] if False else chords[int(t // chord_len) % len(chords)]
        if style == "garden":
            note = melody[mi % len(melody)]
            if note is not None:
                add(pluck(midi(note), beat * 1.6, 0.3, 4.2), t)
            if mi % 4 == 2:
                add(pluck(midi(ch[1] + 12), beat * 0.8, 0.16, 6), t + beat * 0.5)
            step = beat * 0.5
        elif style == "cloud":
            arp = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24]
            add(bell(midi(arp[mi % 4]), beat * 1.8, 0.16, 1.8, 3.0), t)
            step = beat * 0.75
        else:
            arp = [ch[0] + 12, ch[2] + 12, ch[1] + 24, ch[2] + 24, ch[0] + 24, ch[1] + 12]
            add(pluck(midi(arp[mi % len(arp)]), beat * 0.7, 0.18, 7.0), t)
            if mi % 8 == 0:
                add(bell(midi(ch[0] + 24), beat * 2.2, 0.1, 2.4, 2.6), t)
            step = beat * 0.25
        t += step
        mi += 1
    # 鼓组 / 打击
    if style == "garden":
        for b in range(int(length_s / beat)):
            if b % 4 in (0, 2):
                add(kick(0.2, 0.32), b * beat)
            if b % 2 == 1:
                add(hat(0.06, 0.1, seed + b), b * beat)
            if b % 4 == 3:
                add(hat(0.12, 0.14, seed + b), b * beat + beat * 0.5)
    elif style == "night":
        for b in range(int(length_s / beat)):
            if b % 4 == 0:
                add(kick(0.24, 0.42), b * beat)
            if b % 8 in (3, 6):
                add(kick(0.16, 0.22), b * beat + beat * 0.5)
            add(hat(0.045, 0.08, seed + b), b * beat + beat * 0.5)
    # 环境颗粒
    if style == "cloud":
        for i in range(14):
            tt = rng.uniform(0, length_s - 2)
            f = midi(rng.choice([72, 76, 79, 84, 88]))
            add(bell(f, 2.2, 0.05, 1.2, 1.6), tt)
    return buf


# ---------- 1) BGM ----------
BGM = {
    "bgm-candy": dict(length_s=24.0, bpm=112, chords=[[60, 64, 67, 72], [57, 60, 64, 69], [65, 69, 72, 76], [67, 71, 74, 79]], melody=[72, 76, 79, 76, 74, 72, 69, 72, 76, 79, 81, 79, 76, 74, 72, None], style="garden", seed=41),
    "bgm-ice": dict(length_s=26.0, bpm=84, chords=[[62, 66, 69, 74], [59, 62, 66, 71], [67, 71, 74, 78], [64, 67, 71, 76]], melody=[], style="cloud", seed=42),
    "bgm-night": dict(length_s=24.0, bpm=114, chords=[[57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67], [52, 55, 59, 64]], melody=[], style="night", seed=43),
}
manifest = {"source": "assets-src/match3-3d/audio/synth_audio.py (numpy 合成 + ffmpeg libmp3lame 128k)", "license": "CC0-1.0", "sampleRate": SR, "bgm": {}, "sfx": {}}


def bgm_file_name(name):
    return "bgm-garden" if name == "bgm-garden" else name


for name, cfg in BGM.items():
    p = OUT / "bgm" / f"{name}.mp3"
    secs, rms, peak = write_mp3(render_bgm(**cfg), p, 0.86)
    manifest["bgm"][name] = {"file": f"assets/audio/bgm/{name}.mp3", "bytes": p.stat().st_size, "seconds": round(secs, 2), "rms": round(float(rms), 4), "peak": round(peak, 3)}


# ---------- 2) SFX ----------
def seq(notes, step, amp=0.5, kind="bell", decay=4.0):
    n = int(SR * (step * len(notes) + 0.8))
    buf = np.zeros(n)
    for i, note in enumerate(notes):
        if note is None:
            continue
        dur = step * 2.6
        w = (bell(midi(note), dur, amp, 1.9, decay) if kind == "bell" else pluck(midi(note), dur, amp, decay))
        j = int(i * step * SR)
        buf[j:j + len(w)] += w[: max(0, n - j)]
    return buf


def muted_buzz(dur, f0, f1, amp=0.45):
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = f0 + (f1 - f0) * (t / dur)
    w = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.35 + np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.65
    return amp * w * env_ad(n, 0.008, dur, 3.2)


sfx = {
    "select": (0.1, seq([79, 84], 0.035, 0.34, "bell", 6.0)),
    "swap": (0.18, mix(taxis(int(SR * 0.18), 0.18, 420, 660, 0.8) * env_ad(int(SR * 0.18), 0.004, 0.17, 6) * 0.4, noise(int(SR * 0.18), 0.08, 32, 0.003, 21))),
    "invalid": (0.24, muted_buzz(0.24, 190, 150, 0.34)),
    "match": (0.42, seq([84, 88, 91], 0.045, 0.42, "bell", 5.2)),
    "matchBig": (0.62, seq([79, 84, 88, 91, 96], 0.05, 0.46, "bell", 4.6)),
    "specialLine": (0.55, mix(taxis(int(SR * 0.55), 0.55, 260, 1400, 0.55) * env_ad(int(SR * 0.55), 0.004, 0.5, 4.0) * 0.38, seq([84, 91, 96], 0.045, 0.32, "bell", 4.8))),
    "specialBomb": (0.7, mix(taxis(int(SR * 0.7), 0.7, 140, 44, 0.5) * env_ad(int(SR * 0.7), 0.002, 0.65, 5.5) * 0.75, noise(int(SR * 0.7), 0.32, 13, 0.003, 22))),
    "specialRainbow": (1.0, seq([76, 81, 84, 88, 91, 96, 100], 0.06, 0.42, "bell", 3.8)),
    "shuffle": (0.7, mix(seq([72, 76, 79, 76, 84], 0.055, 0.3, "pluck", 4.2), noise(int(SR * 0.7), 0.12, 10, 0.02, 23))),
    "hint": (0.28, seq([88, 91], 0.05, 0.3, "bell", 6.0)),
    "click": (0.07, taxis(int(SR * 0.07), 0.07, 880, 660, 1.0) * env_ad(int(SR * 0.07), 0.002, 0.07, 8) * 0.4),
    "confirm": (0.3, seq([76, 83], 0.07, 0.42, "bell", 5.0)),
    "back": (0.26, seq([79, 72], 0.08, 0.36, "bell", 5.0)),
    "countdown": (0.16, taxis(int(SR * 0.16), 0.16, 660, 660, 1.0) * env_ad(int(SR * 0.16), 0.003, 0.16, 7) * 0.42),
    "go": (0.5, seq([72, 79, 84], 0.06, 0.5, "bell", 4.4)),
    "levelClear": (2.4, seq([72, 76, 79, 84, 79, 84, 88, 91], 0.1, 0.46, "bell", 3.0)),
    "levelFail": (1.2, seq([69, 65, 62, 57], 0.16, 0.42, "pluck", 3.4)),
    "timeout": (0.9, mix(muted_buzz(0.9, 440, 330, 0.36), seq([64, 60], 0.22, 0.3, "pluck", 3.6))),
    "pause": (0.2, seq([76, 72], 0.08, 0.32, "bell", 5.2)),
    "newRecord": (2.2, seq([84, 88, 91, 96, 91, 96, 100], 0.085, 0.46, "bell", 3.2)),
    "worldShift": (0.9, mix(seq([64, 69, 74, 79], 0.09, 0.36, "bell", 3.8), noise(int(SR * 0.9), 0.1, 8, 0.08, 29) * 0.6)),
}
for cue, (dur, sig) in sfx.items():
    p = OUT / "sfx" / f"{cue}.mp3"
    secs, rms, peak = write_mp3(sig, p, 0.88)
    manifest["sfx"][cue] = {"file": f"assets/audio/sfx/{cue}.mp3", "bytes": p.stat().st_size, "seconds": round(secs, 2)}

manifest["totalBytes"] = sum(e["bytes"] for e in manifest["bgm"].values()) + sum(e["bytes"] for e in manifest["sfx"].values())
(OUT / "sfx-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"[audio] bgm={len(manifest['bgm'])} sfx={len(manifest['sfx'])} totalBytes={manifest['totalBytes']}")