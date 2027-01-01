#!/usr/bin/env python3
"""bowling 程序化音频（numpy + ffmpeg libmp3lame，44.1kHz，CC0-1.0）：
3 首主题循环 BGM（neon / wood / space）+ 14 个 SFX。输出 apps/bowling/public/assets/audio/*.mp3 与 sfx-manifest.json。
"""
import json
import os
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "apps" / "bowling" / "public" / "assets" / "audio"
SR = 44100
OUT.mkdir(parents=True, exist_ok=True)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def env_ad(n, a=0.01, d=0.3, curve=3.0):
    t = np.arange(n) / SR
    return np.clip(t / max(a, 1e-4), 0, 1) * np.exp(-np.clip(t - a, 0, None) * (curve / max(d, 1e-4)))


def tone(freq, dur, amp=0.4, harm=(1.0, 0.4, 0.2), detune=0.0, decay=4.0):
    n = int(SR * dur)
    t = np.arange(n) / SR
    w = sum(h * np.sin(2 * np.pi * freq * (1 + i * detune) * (i + 1) * t) for i, h in enumerate(harm))
    return amp * w * env_ad(n, 0.005, dur, decay)


def pluck(freq, dur, amp=0.4, decay=5.0):
    return tone(freq, dur, amp, (1.0, 0.3, 0.12), decay=decay)


def bell(freq, dur, amp=0.42, decay=3.6):
    return tone(freq, dur, amp, (1.0, 0.35, 0.2, 0.1), detune=0.002, decay=decay)


def pad(freq, dur, amp=0.2, detune=0.004):
    n = int(SR * dur)
    t = np.arange(n) / SR
    w = np.sin(2 * np.pi * freq * t) + np.sin(2 * np.pi * freq * (1 + detune) * t) + 0.5 * np.sin(2 * np.pi * freq * 0.5 * t)
    a = np.clip(t / 0.6, 0, 1) * np.clip((dur - t) / 0.6, 0, 1)
    return amp * w * a / 2.2


def bass(freq, dur, amp=0.4):
    n = int(SR * dur)
    t = np.arange(n) / SR
    return amp * (np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(4 * np.pi * freq * t)) * env_ad(n, 0.008, dur, 3.2)


def noise(n, amp=0.3, decay=10.0, a=0.002, seed=7, smooth=4):
    rng = np.random.default_rng(seed)
    x = rng.uniform(-1, 1, n)
    if smooth > 1:
        x = np.convolve(x, np.ones(smooth) / smooth, mode="same")
    return amp * x * env_ad(n, a, n / SR, decay)


def sweep(f0, f1, dur, amp=0.4, curve=1.0):
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = f0 + (f1 - f0) * (t / max(dur, 1e-6)) ** curve
    return amp * np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(n, 0.005, dur, 4.0)


def kick(dur=0.22, amp=0.5):
    return sweep(135, 42, dur, amp, 0.5)


def hat(dur=0.05, amp=0.14, seed=3):
    return noise(int(SR * dur), amp, 55, 0.001, seed, smooth=1)


def mix(*parts):
    sigs = [np.asarray(p, dtype=np.float64) for p in parts]
    out = np.zeros(max(len(s) for s in sigs))
    for s in sigs:
        out[: len(s)] += s
    return out


def place(buf, sig, start_sec, gain=1.0):
    s = int(start_sec * SR)
    e = min(len(buf), s + len(sig))
    if e > s:
        buf[s:e] += sig[: e - s] * gain


def write_mp3(sig, path, gain=0.86):
    sig = np.asarray(sig, dtype=np.float64)
    peak = float(np.max(np.abs(sig))) or 1.0
    sig = sig / peak * gain
    rms = float(np.sqrt(np.mean(sig**2)))
    raw = (sig * 32767).astype(np.int16)
    tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
    tmp.close()
    with wave.open(tmp.name, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(raw.tobytes())
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", tmp.name, "-codec:a", "libmp3lame", "-b:a", "128k", "-ar", str(SR), str(path)],
        check=True,
    )
    os.unlink(tmp.name)
    return len(sig) / SR, rms, peak


# --------------------------------------------------------------------------- BGM


def make_bgm_neon():
    bpm = 112
    beat = 60 / bpm
    bars = 10
    total = bars * 4 * beat
    buf = np.zeros(int(SR * (total + 1.5)))
    chords = [(45, 57, 60, 64), (41, 53, 57, 60), (48, 60, 64, 67), (43, 55, 59, 62)]  # Am F C G
    arp = [0, 2, 1, 3, 2, 1, 3, 2]
    for bar in range(bars):
        ch = chords[bar % 4]
        t0 = bar * 4 * beat
        place(buf, pad(midi(ch[0] + 12), 4 * beat, 0.10, 0.006), t0)
        for b in range(4):
            tb = t0 + b * beat
            place(buf, kick(0.22, 0.5), tb, 0.9)
            place(buf, hat(0.045, 0.12, seed=10 + bar * 4 + b), tb + beat / 2, 0.6)
            place(buf, bass(midi(ch[0]), beat * 0.8, 0.36), tb, 0.9)
            for k in range(2):
                note = ch[1 + (arp[(b * 2 + k) % len(arp)] % 3)] + 12 * (1 if (b + k) % 4 == 3 else 0)
                place(buf, pluck(midi(note), beat * 0.45, 0.22, 6.0), tb + k * beat / 2, 0.85)
    # 尾音叠化保证循环顺滑
    n = int(total * SR)
    fade = int(0.35 * SR)
    buf[:fade] *= np.linspace(0, 1, fade)
    buf[n - fade : n] *= np.linspace(1, 0, fade)
    return buf[:n]


def make_bgm_wood():
    bpm = 92
    beat = 60 / bpm
    bars = 9
    total = bars * 4 * beat
    buf = np.zeros(int(SR * (total + 1.5)))
    chords = [(48, 60, 64, 67), (45, 57, 60, 64), (41, 53, 57, 60), (43, 55, 59, 62)]  # C Am F G
    for bar in range(bars):
        ch = chords[bar % 4]
        t0 = bar * 4 * beat
        place(buf, pad(midi(ch[0] + 12), 4 * beat, 0.09, 0.004), t0)
        for b in range(4):
            tb = t0 + b * beat + (0.035 if b in (1, 3) else 0.0)
            if b in (0, 2):
                place(buf, bell(midi(ch[1]), 1.1, 0.18, 4.2), tb, 0.8)
            place(buf, pluck(midi(ch[2 + (b % 2)]), beat * 0.9, 0.2, 4.6), tb + beat * 0.5, 0.7)
            if b == 0:
                place(buf, bass(midi(ch[0]), beat * 1.6, 0.3), tb, 0.85)
            if b == 2:
                place(buf, bass(midi(ch[0] + 7), beat * 1.2, 0.26), tb, 0.8)
            place(buf, hat(0.05, 0.05, seed=40 + bar + b), tb + beat * 0.66, 0.5)
    n = int(total * SR)
    fade = int(0.4 * SR)
    buf[:fade] *= np.linspace(0, 1, fade)
    buf[n - fade : n] *= np.linspace(1, 0, fade)
    return buf[:n]


def make_bgm_space():
    bpm = 84
    beat = 60 / bpm
    bars = 8
    total = bars * 4 * beat
    buf = np.zeros(int(SR * (total + 2.0)))
    chords = [(38, 50, 57, 62, 65), (34, 46, 53, 58, 62), (41, 53, 60, 65, 69), (36, 48, 55, 60, 64)]
    arp = [1, 2, 3, 4, 2, 3, 1, 2]
    for bar in range(bars):
        ch = chords[bar % 4]
        t0 = bar * 4 * beat
        for k in range(4):
            place(buf, pad(midi(ch[1 + (k % 3)] ), 4 * beat, 0.08, 0.007), t0 + k * 0.02)
        for k in range(8):
            note = ch[arp[(k + bar * 2) % len(arp)]] + 12
            place(buf, bell(midi(note), beat * 0.9, 0.15, 5.0), t0 + k * beat / 2, 0.7)
        for k in range(4):
            place(buf, sweep(90, 46, 0.24, 0.2, 0.5), t0 + k * beat, 0.7)
            if k == 2:
                place(buf, sweep(1200, 2100, 0.7, 0.07, 1.0), t0 + k * beat, 0.5)
    n = int(total * SR)
    fade = int(0.5 * SR)
    buf[:fade] *= np.linspace(0, 1, fade)
    buf[n - fade : n] *= np.linspace(1, 0, fade)
    return buf[:n]


# --------------------------------------------------------------------------- SFX


def sfx_set():
    return {
        "ui-tap": (0.07, sweep(1080, 820, 0.07, 0.4, 1.0)),
        "ui-confirm": (0.36, mix(pluck(midi(76), 0.12, 0.42, 6), pluck(midi(83), 0.26, 0.42, 6))),
        "ui-cancel": (0.26, mix(pluck(midi(72), 0.12, 0.36, 6), pluck(midi(66), 0.2, 0.36, 6))),
        "ui-toggle": (0.11, sweep(620, 880, 0.11, 0.34, 1.0)),
        "ui-error": (0.2, mix(sweep(210, 150, 0.2, 0.32, 1.0), noise(int(SR * 0.2), 0.1, 18, 0.002, 11))),
        "ui-countdown": (0.1, bell(midi(81), 0.1, 0.4, 6.0)),
        "ui-go": (0.34, mix(bell(midi(76), 0.1, 0.4, 6), bell(midi(81), 0.12, 0.4, 6), bell(midi(88), 0.22, 0.4, 5.0))),
        "ui-win": (0.95, mix(bell(midi(77), 0.2, 0.4, 4), bell(midi(81), 0.2, 0.4, 4), bell(midi(84), 0.22, 0.42, 4), bell(midi(89), 0.5, 0.42, 3.2))),
        "ui-lose": (0.7, mix(pluck(midi(71), 0.2, 0.36, 4), pluck(midi(67), 0.2, 0.36, 4), pluck(midi(62), 0.3, 0.36, 3.6))),
        "game-roll": (1.9, mix(noise(int(SR * 1.9), 0.38, 1.4, 0.35, 21, smooth=14), sweep(58, 44, 1.9, 0.12, 1.0))),
        "game-pin": (0.34, mix(noise(int(SR * 0.34), 0.5, 16, 0.001, 22, smooth=1), sweep(420, 180, 0.3, 0.25, 0.6))),
        "game-strike": (0.9, mix(noise(int(SR * 0.5), 0.5, 10, 0.001, 23, smooth=2), bell(midi(84), 0.4, 0.36, 3.8), bell(midi(88), 0.42, 0.36, 3.4), bell(midi(91), 0.5, 0.4, 3.0))),
        "game-spare": (0.55, mix(bell(midi(79), 0.3, 0.34, 4.5), bell(midi(84), 0.35, 0.34, 4.0))),
        "game-gutter": (0.45, mix(sweep(220, 90, 0.45, 0.3, 0.7), noise(int(SR * 0.45), 0.2, 8, 0.004, 24))),
        "game-combo": (0.65, mix(bell(midi(79), 0.2, 0.36, 5), bell(midi(86), 0.3, 0.36, 4.6), pad(midi(67), 0.55, 0.14, 0.006))),
        "game-finish": (1.25, mix(bell(midi(76), 0.25, 0.36, 4), bell(midi(79), 0.25, 0.36, 4), bell(midi(84), 0.3, 0.38, 3.8), pad(midi(72), 1.1, 0.16, 0.006))),
    }


if __name__ == "__main__":
    manifest = {"source": "assets-src/bowling/audio/synth_audio.py (numpy 合成 + ffmpeg libmp3lame 128k)", "license": "CC0-1.0", "sampleRate": SR, "bgm": {}, "sfx": {}}
    for cue, fn in (("bgm-neon-strike", make_bgm_neon), ("bgm-wood-lounge", make_bgm_wood), ("bgm-space-orbit", make_bgm_space)):
        p = OUT / f"{cue}.mp3"
        secs, rms, peak = write_mp3(fn(), p, 0.8)
        manifest["bgm"][cue] = {"file": p.name, "bytes": p.stat().st_size, "seconds": round(secs, 2), "rms": round(rms, 4), "peak": round(peak, 3)}
    for cue, (dur, sig) in sfx_set().items():
        p = OUT / f"sfx-{cue}.mp3"
        secs, rms, peak = write_mp3(sig, p, 0.86)
        manifest["sfx"][cue] = {"file": p.name, "bytes": p.stat().st_size, "seconds": round(secs, 2)}
    manifest["totalBytes"] = sum(e["bytes"] for e in manifest["bgm"].values()) + sum(e["bytes"] for e in manifest["sfx"].values())
    (OUT / "sfx-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[bowling-audio] bgm={len(manifest['bgm'])} sfx={len(manifest['sfx'])} totalBytes={manifest['totalBytes']}")