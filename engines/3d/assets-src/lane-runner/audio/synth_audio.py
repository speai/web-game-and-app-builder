#!/usr/bin/env python3
"""lane-runner 程序化原创音频合成（numpy + ffmpeg），不调用任何模型 —— 版权归本项目，license: self-authored / CC0。

输出（apps/lane-runner/public/assets/audio/）：
  bgm-neon-drive.mp3   （120 BPM，32 小节 = 64.0s，无缝循环）
  bgm-canyon-pulse.mp3 （112 BPM，28 小节 = 60.0s，无缝循环）
  sfx-*.mp3            （24 个音效）
  assets-src/lane-runner/audio/sfx-manifest.json （cue → 文件 / 字节 / 时长）
用法：python assets-src/lane-runner/audio/synth_audio.py [--only bgm|sfx|all]
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "apps" / "lane-runner" / "public" / "assets" / "audio"
SR = 44100

NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def hz(name: str) -> float:
    n = name[0].upper() + name[1:]
    if len(n) > 1 and n[1] == "#":
        pitch, octave = n[:2], int(n[2:])
    else:
        pitch, octave = n[0], int(n[1:])
    return 440.0 * 2 ** ((12 * (octave + 1) + NOTE[pitch] - 69) / 12.0)


def midi_hz(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12.0)


def taxis(dur: float) -> np.ndarray:
    return np.arange(int(SR * dur), dtype=np.float64) / SR


def saw_bl(f: float, t: np.ndarray, harmonics: int = 10) -> np.ndarray:
    out = np.zeros_like(t)
    for k in range(1, harmonics + 1):
        if f * k > SR * 0.45:
            break
        out += np.sin(2 * np.pi * k * f * t) / k
    return out * (2 / np.pi)


def square_bl(f: float, t: np.ndarray, harmonics: int = 9) -> np.ndarray:
    out = np.zeros_like(t)
    for k in range(1, harmonics + 1, 2):
        if f * k > SR * 0.45:
            break
        out += np.sin(2 * np.pi * k * f * t) / k
    return out * (4 / np.pi)


def place(buf: np.ndarray, start: int, sig: np.ndarray) -> None:
    """把 (2, n) 或 (n,) 信号写入循环缓冲（跨末尾自动回绕 → 无缝循环）。"""
    n_buf = buf.shape[-1]
    if sig.ndim == 1:
        sig = np.stack([sig, sig])
    n = sig.shape[1]
    pos = 0
    s = start % n_buf
    while pos < n:
        take = min(n - pos, n_buf - s)
        buf[:, s:s + take] += sig[:, pos:pos + take]
        pos += take
        s = 0


def mix(buf: np.ndarray, start_s: float, sig: np.ndarray, gain: float = 1.0, pan: float = 0.0) -> None:
    left = np.sqrt((1.0 - pan) * 0.5)
    right = np.sqrt((1.0 + pan) * 0.5)
    st = np.stack([sig * left * gain, sig * right * gain])
    place(buf, int(round(start_s * SR)), st)


def pingpong(src: np.ndarray, delay_s: float, fb: float = 0.35, wet: float = 0.3) -> np.ndarray:
    d = int(round(delay_s * SR))
    out = src.copy()
    acc = np.roll(src[::-1], d, axis=0) * wet
    for _ in range(3):
        out += acc
        acc = np.roll(acc[::-1], d, axis=0) * fb
    return out


def normalize(buf: np.ndarray, peak: float = 0.88) -> np.ndarray:
    buf = buf - buf.mean(axis=1, keepdims=True)
    m = float(np.max(np.abs(buf)))
    if m > 0:
        buf = buf * (peak / m)
    return buf


def write_mp3(buf: np.ndarray, path: Path, bitrate: str, channels: int) -> int:
    """buf: (n,) mono 或 (2,n) stereo，float -1..1 → 16-bit WAV → ffmpeg MP3。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    if buf.ndim == 2:
        data = np.clip(buf.T, -1, 1)
    else:
        data = np.clip(buf, -1, 1)
    pcm = (data * 32767.0).astype("<i2")
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as fh:
        tmp = fh.name
    try:
        with wave.open(tmp, "wb") as w:
            w.setnchannels(channels)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", bitrate, "-ac", str(channels), str(path)],
            check=True,
        )
    finally:
        os.unlink(tmp)
    return path.stat().st_size


# ============================================================================ BGM 1 · 霓虹城
def drum_kick(f0=150.0, f1=44.0, decay=0.22, dur=0.42, click=0.5, rng=None):
    t = taxis(dur)
    f = f1 + (f0 - f1) * np.exp(-t / 0.035)
    phase = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(phase) * np.exp(-t / decay)
    sig = body
    if rng is not None and click > 0:
        sig = sig + rng.standard_normal(len(t)) * np.exp(-t / 0.004) * click * 0.3
    return np.tanh(sig * 1.35) * 0.95


def drum_snare(rng, dur=0.3, tone=185.0):
    t = taxis(dur)
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0.0)
    env = np.exp(-t / 0.065) * (0.65 + 0.35 * np.exp(-t / 0.012))
    body = np.sin(2 * np.pi * tone * t) * np.exp(-t / 0.045) * 0.4
    return (n * env * 0.5 + body) * 0.85


def drum_hat(rng, dur=0.09, decay=0.018, open_hat=False):
    t = taxis(dur)
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0.0)
    n = np.diff(n, prepend=0.0)
    env = np.exp(-t / (decay if not open_hat else 0.075))
    return n * env * 0.28


def drum_crash(rng, dur=1.6, decay=0.45):
    t = taxis(dur)
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0.0)
    n = np.diff(n, prepend=0.0)
    return n * np.exp(-t / decay) * 0.2


def bass_note(f, dur, harmonics=9, sub=0.5):
    t = taxis(dur)
    sig = saw_bl(f, t, harmonics) * 0.55 + np.sin(2 * np.pi * f * t) * sub
    env = np.minimum(1.0, t / 0.006) * np.exp(-t / (dur * 0.85))
    return sig * env


def pad_chord(freqs, dur, rng, attack=0.5, release=0.9, bright=1.0):
    t = taxis(dur)
    env = np.minimum(1.0, t / attack) * np.minimum(1.0, np.maximum(0.0, (dur - t) / release))
    left = np.zeros_like(t)
    right = np.zeros_like(t)
    for i, f in enumerate(freqs):
        det = 1.0 + (i - 1.5) * 0.0012
        lfo = 1.0 + 0.08 * np.sin(2 * np.pi * 0.23 * t + i)
        left += (np.sin(2 * np.pi * f * det * t) + np.sin(2 * np.pi * f * 2 * det * t) * 0.28 * bright) * lfo
        right += (np.sin(2 * np.pi * f / det * t) + np.sin(2 * np.pi * f * 2 / det * t) * 0.28 * bright) * lfo
    return np.stack([left * env, right * env]) * 0.11


def pluck_note(f, dur=0.32, decay=0.11, harmonics=8):
    t = taxis(dur)
    sig = saw_bl(f, t, harmonics) * 0.6 + square_bl(f, t, 5) * 0.15
    env = np.minimum(1.0, t / 0.004) * np.exp(-t / decay)
    return sig * env * 0.5


def lead_note(f, dur, rng, vib=0.006, attack=0.025):
    t = taxis(dur)
    vib_env = np.minimum(1.0, t / 0.25)
    vibrato = 1.0 + vib * vib_env * np.sin(2 * np.pi * 5.4 * t)
    phase = 2 * np.pi * np.cumsum(f * vibrato) / SR
    sig = (np.sin(phase) + 0.35 * np.sin(2 * phase) + 0.18 * np.sin(3 * phase)) * 0.6
    sig += square_bl(f, t, 5) * 0.16
    env = np.minimum(1.0, t / attack) * np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.08)) * (0.82 + 0.18 * np.exp(-t / 0.2))
    return sig * env * 0.42


def build_bgm_neon_drive() -> np.ndarray:
    rng = np.random.default_rng(1201)
    bpm = 120.0
    beat = 60.0 / bpm  # 0.5s
    bar = beat * 4  # 2s
    bars = 32
    total = bar * bars  # 64s
    N = int(round(total * SR))
    out = np.zeros((2, N))
    drums = np.zeros((2, N))
    music = np.zeros((2, N))
    lead_buf = np.zeros((2, N))
    arp_buf = np.zeros((2, N))

    prog_a = ["Am", "Am", "F", "F", "C", "C", "G", "G"]
    prog_b = ["Am", "F", "C", "G", "Am", "F", "C", "G"]
    chords = {
        "Am": dict(root=33, triad=[57, 60, 64, 69]),
        "F": dict(root=29, triad=[53, 57, 60, 65]),
        "C": dict(root=36, triad=[60, 64, 67, 72]),
        "G": dict(root=31, triad=[55, 59, 62, 67]),
    }

    kick = drum_kick(rng=rng)
    snare = drum_snare(rng)
    hat_c = drum_hat(rng)
    hat_o = drum_hat(rng, dur=0.22, open_hat=True)
    crash = drum_crash(rng)

    for b in range(bars):
        section = b // 8  # 0 intro, 1 arp, 2 lead, 3 climax
        chord = chords[(prog_b if section == 2 else prog_a)[b % 8]]
        t0 = b * bar

        # 鼓：四拍底鼓 + 2/4 拍 clap + 8 分 / 16 分 hat
        for q in range(4):
            mix(drums, t0 + q * beat, kick, 0.92 if q == 0 else 0.82)
        for q in (1, 3):
            mix(drums, t0 + q * beat, snare, 0.62 if section >= 1 else 0.45)
        for q in range(8):
            if q % 2 == 1:
                mix(drums, t0 + q * 0.5 * beat, hat_o if (section == 3 and q in (3, 7)) else hat_c, 0.7, pan=0.18)
            elif section >= 2:
                mix(drums, t0 + q * 0.5 * beat, hat_c, 0.32, pan=-0.2)
        if section >= 3:
            for q in range(16):
                if q % 2 == 1:
                    mix(drums, t0 + q * 0.25 * beat, hat_c, 0.2, pan=0.32 if q % 4 == 1 else -0.32)
        if b in (0, 8, 16, 24):
            mix(drums, t0, crash, 0.7)

        # 贝斯：8 分音符律动 + 八度跳 + 侧链
        bass_pat = [0, 0, 0, 12, 0, 0, 12, 7] if section >= 1 else [0, None, 0, None, 0, None, 0, None]
        for i, off in enumerate(bass_pat):
            if off is None:
                continue
            if section == 0 and i not in (0, 4):
                continue
            f = midi_hz(chord["root"] + off)
            sig = bass_note(f, beat * 0.5 * 0.92)
            # 侧链：按当前拍内位置压低
            t_local = taxis(len(sig) / SR)
            duck = 1.0 - 0.55 * np.exp(-t_local / 0.1)
            mix(music, t0 + i * beat * 0.5, sig * duck, 0.78)

        # Pad 铺底（每小节换和弦，慢起音）
        pad = pad_chord([midi_hz(m) for m in chord["triad"][:3]], bar * 1.05, rng, bright=0.8 if section == 0 else 1.1)
        place(music, int(round(t0 * SR)), pad * (0.9 if section == 0 else 1.0))

        # 琶音（第 2 段起）：8 分音符上下行
        if section >= 1:
            arp_idx = [0, 2, 1, 3, 2, 1, 3, 2] if section != 3 else [0, 2, 3, 2, 1, 3, 2, 1]
            for i, ix in enumerate(arp_idx):
                f = midi_hz(chord["triad"][ix] + 12)
                sig = pluck_note(f, dur=0.3, decay=0.1)
                mix(arp_buf, t0 + i * beat * 0.5, sig, 0.62 if section == 1 else 0.5, pan=-0.45 if i % 2 == 0 else 0.45)

        # 主旋律（第 3、4 段）
        if section >= 2:
            phrase = [
                (0.0, 1.5, 76), (1.5, 0.5, 74), (2.0, 1.0, 72), (3.0, 1.0, 69),
                (4.0, 1.5, 72), (5.5, 0.5, 74), (6.0, 1.0, 76), (7.0, 1.0, 79),
                (8.0, 1.5, 81), (9.5, 0.5, 79), (10.0, 1.0, 76), (11.0, 1.0, 72),
                (12.0, 1.0, 74), (13.0, 1.0, 76), (14.0, 1.0, 74), (15.0, 1.0, 72),
                (16.0, 1.5, 76), (17.5, 0.5, 74), (18.0, 1.0, 72), (19.0, 1.0, 69),
                (20.0, 1.0, 72), (21.0, 1.0, 74), (22.0, 1.0, 76), (23.0, 1.0, 72),
                (24.0, 1.5, 79), (25.5, 0.5, 76), (26.0, 1.0, 74), (27.0, 1.0, 71),
                (28.0, 2.0, 74), (30.0, 1.0, 71), (31.0, 1.0, 74),
            ]
            phr = phrase
            if section == 3:
                phr = [(s, d, n + (12 if 8 <= s < 16 else 0)) for (s, d, n) in phrase]
            for (sb, db, m) in phr:
                sig = lead_note(midi_hz(m), db * beat * 0.94, rng)
                mix(lead_buf, t0 + sb * beat, sig, 0.62 if section == 2 else 0.55, pan=-0.08)

    arp_delayed = pingpong(arp_buf, beat * 0.75, fb=0.38, wet=0.26)
    lead_delayed = pingpong(lead_buf, beat * 1.0, fb=0.3, wet=0.22)
    out = drums * 0.9 + music + arp_delayed + lead_delayed
    out = np.tanh(out * 1.05)
    return normalize(out, 0.9)


# ============================================================================ BGM 2 · 峡谷
def drum_tom(f_start=150.0, f_end=74.0, decay=0.16, dur=0.32, rng=None):
    t = taxis(dur)
    f = f_end + (f_start - f_end) * np.exp(-t / 0.03)
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(phase) * np.exp(-t / decay)
    if rng is not None:
        sig += rng.standard_normal(len(t)) * np.exp(-t / 0.006) * 0.12
    return sig * 0.9


def shaker(rng, decay=0.03, dur=0.1):
    t = taxis(dur)
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0.0)
    return n * np.exp(-t / decay) * 0.22


def pluck_ks(f, dur=0.6, decay=0.24, bright=0.5):
    """拨弦质感：基频 + 泛音快速衰减 + 轻微噪声起音。"""
    t = taxis(dur)
    sig = np.zeros_like(t)
    for k in range(1, 9):
        sig += np.sin(2 * np.pi * k * f * t + k * 0.4) * np.exp(-t / (decay / (1 + k * 0.55))) / (k ** (1.25 - bright))
    return sig * np.minimum(1.0, t / 0.003) * 0.55


def flute_note(f, dur, rng):
    t = taxis(dur)
    vib = 1.0 + 0.008 * np.minimum(1.0, t / 0.3) * np.sin(2 * np.pi * 4.8 * t)
    phase = 2 * np.pi * np.cumsum(f * vib) / SR
    sig = np.sin(phase) + 0.28 * np.sin(2 * phase) + 0.1 * np.sin(3 * phase)
    breath = rng.standard_normal(len(t)) * 0.035
    env = np.minimum(1.0, t / 0.06) * np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.12))
    return (sig * 0.62 + breath) * env * 0.45


def build_bgm_canyon_pulse() -> np.ndarray:
    rng = np.random.default_rng(1202)
    bpm = 112.0
    beat = 60.0 / bpm
    bar = beat * 4  # ≈ 2.142857s
    bars = 28
    total = bar * bars  # 60.0s
    N = int(round(total * SR))
    drums = np.zeros((2, N))
    music = np.zeros((2, N))
    pluck_buf = np.zeros((2, N))
    lead_buf = np.zeros((2, N))

    phrase_chords = ["Dm", "Dm", "Bb", "Bb", "F", "C", "Dm"]
    chords = {
        "Dm": dict(root=38, triad=[50, 53, 57], minor=True),
        "Bb": dict(root=34, triad=[46, 50, 53], minor=False),
        "F": dict(root=41, triad=[53, 57, 60], minor=False),
        "C": dict(root=36, triad=[48, 52, 55], minor=False),
    }
    penta = [62, 65, 67, 69, 72, 74, 77]  # D F G A C D F

    kick = drum_tom(120.0, 52.0, decay=0.2, dur=0.4, rng=rng)
    tom_hi = drum_tom(190.0, 118.0, decay=0.13)
    tom_mid = drum_tom(160.0, 92.0, decay=0.15)

    for b in range(bars):
        section = b // 7  # 0..3
        chord = chords[phrase_chords[b % 7]]
        t0 = b * bar

        # 鼓：半拍底鼓 + 手鼓切分 + 沙锤
        mix(drums, t0, kick, 0.95)
        mix(drums, t0 + beat * 2, kick, 0.82)
        if section >= 1:
            mix(drums, t0 + beat * 2.75, kick, 0.65)
            mix(drums, t0 + beat * 1.5, tom_hi, 0.5, pan=0.25)
            mix(drums, t0 + beat * 3.25, tom_mid, 0.55, pan=-0.25)
        if section >= 2:
            mix(drums, t0 + beat * 0.75, tom_mid, 0.36, pan=0.15)
            mix(drums, t0 + beat * 3.5, tom_hi, 0.4, pan=-0.2)
        for i in range(16):
            acc = 0.85 if i % 4 == 0 else (0.55 if i % 2 == 0 else 0.34)
            mix(drums, t0 + i * beat * 0.25, shaker(rng), acc * (0.7 if section == 0 else 1.0), pan=0.36 if i % 2 == 0 else -0.36)

        # 低音：根音律动 + 附点切分
        bass_times = [0.0, 0.75, 1.5, 2.25, 2.75, 3.5]
        for i, sb in enumerate(bass_times):
            off = 12 if i in (2, 5) else 0
            f = midi_hz(chord["root"] + off)
            sig = bass_note(f, beat * 0.62, harmonics=8, sub=0.7)
            t_local = taxis(len(sig) / SR)
            duck = 1.0 - 0.45 * np.exp(-t_local / 0.09)
            mix(music, t0 + sb * beat, sig * duck, 0.72)

        # 暖垫（3 音）
        pad = pad_chord([midi_hz(m) for m in chord["triad"]], bar * 1.04, rng, attack=0.6, release=1.0, bright=0.9)
        place(music, int(round(t0 * SR)), pad * 0.95)

        # 五声音阶拨弦动机（第 2 段起）：8 分音符，每小节换一个排列
        if section >= 1:
            shapes = [
                [0, 2, 4, 3, 2, 4, 5, 3],
                [0, 3, 2, 4, 3, 5, 4, 2],
                [1, 2, 4, 2, 3, 4, 5, 4],
                [0, 4, 2, 5, 3, 4, 2, 1],
            ]
            shape = shapes[(b + section) % len(shapes)]
            for i, ix in enumerate(shape):
                if section == 1 and i % 2 == 1 and b % 2 == 0:
                    continue
                f = midi_hz(penta[ix])
                mix(pluck_buf, t0 + i * beat * 0.5, pluck_ks(f, dur=0.55, decay=0.2), 0.6, pan=-0.4 if i % 2 == 0 else 0.4)

        # 笛子主旋律（第 3、4 段）
        if section >= 2:
            melody = [
                (0.0, 2.0, 69), (2.0, 1.0, 72), (3.0, 1.0, 74),
                (4.0, 1.5, 77), (5.5, 0.5, 74), (6.0, 2.0, 72),
                (8.0, 1.0, 69), (9.0, 1.0, 67), (10.0, 2.0, 65),
                (12.0, 1.0, 67), (13.0, 1.0, 69), (14.0, 2.0, 72),
                (16.0, 1.5, 74), (17.5, 0.5, 72), (18.0, 1.0, 69), (19.0, 1.0, 67),
                (20.0, 2.0, 69), (22.0, 1.0, 72), (23.0, 1.0, 69),
                (24.0, 3.0, 62),
            ]
            for (sb, db, m) in melody:
                if section == 2 and sb >= 16.0 and sb < 24.0 and db <= 1.0 and (b % 7) in (3, 4):
                    continue
                mix(lead_buf, t0 + sb * beat, flute_note(midi_hz(m), db * beat * 0.95, rng), 0.6 if section == 2 else 0.68, pan=0.08)

    pluck_d = pingpong(pluck_buf, beat * 0.5, fb=0.36, wet=0.24)
    lead_d = pingpong(lead_buf, beat * 0.75, fb=0.3, wet=0.2)
    out = drums * 0.86 + music + pluck_d + lead_d
    out = np.tanh(out * 1.05)
    return normalize(out, 0.9)


# ============================================================================ SFX
def env_ad(t: np.ndarray, a: float, d: float) -> np.ndarray:
    return np.minimum(1.0, t / max(a, 1e-4)) * np.exp(-t / d)


def sweep(f0: float, f1: float, dur: float, shape: str = "sine", curve: float = 0.25):
    t = taxis(dur)
    u = t / dur
    f = f0 + (f1 - f0) * u
    phase = 2 * np.pi * np.cumsum(f) / SR
    if shape == "square":
        sig = np.tanh(np.sin(phase) * 2.0) * 0.6
    else:
        sig = np.sin(phase)
    return t, sig


def sfx_bank(rng) -> dict:
    bank = {}

    def put(cue, sig):
        bank[cue] = np.asarray(sig, dtype=np.float64)

    # ---- UI ----
    t, s = sweep(760, 1180, 0.075)
    put("ui.tap", s * env_ad(t, 0.002, 0.03) * 0.7)

    t = taxis(0.22)
    sig = np.sin(2 * np.pi * 660 * t) * env_ad(t, 0.003, 0.07) + 0.6 * np.sin(2 * np.pi * 990 * t) * env_ad(t, 0.04, 0.09)
    put("ui.confirm", sig * 0.7)

    t, s = sweep(560, 320, 0.18)
    put("ui.cancel", s * env_ad(t, 0.003, 0.08) * 0.7)

    t = taxis(0.09)
    sig = np.sin(2 * np.pi * 880 * t) * env_ad(t, 0.002, 0.025) + 0.5 * np.sin(2 * np.pi * 1320 * t) * env_ad(t, 0.02, 0.035)
    put("ui.toggle", sig * 0.65)

    t = taxis(0.24)
    sig = np.tanh((np.sin(2 * np.pi * 155 * t) + 0.6 * np.sin(2 * np.pi * 138 * t)) * 2.2) * env_ad(t, 0.004, 0.13)
    put("ui.error", sig * 0.6)

    t = taxis(0.16)
    sig = np.sin(2 * np.pi * 660 * t) * env_ad(t, 0.004, 0.07) + 0.25 * np.sin(2 * np.pi * 1320 * t) * env_ad(t, 0.004, 0.04)
    put("ui.countdown", sig * 0.7)

    t, s1 = sweep(520, 1040, 0.3)
    sig = s1 * env_ad(t, 0.008, 0.18) + 0.4 * np.sin(2 * np.pi * 1560 * t) * env_ad(t, 0.16, 0.1)
    put("ui.go", sig * 0.75)

    t = taxis(0.9)
    sig = np.zeros_like(t)
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.5]):
        st = i * 0.085
        local = np.maximum(0.0, t - st)
        sig += (np.sin(2 * np.pi * f * local) + 0.3 * np.sin(2 * np.pi * 2 * f * local)) * env_ad(local, 0.005, 0.28) * (t >= st)
    sig += rng.standard_normal(len(t)) * np.exp(-t / 0.25) * 0.03
    put("ui.win", sig * 0.5)

    t = taxis(0.75)
    sig = np.zeros_like(t)
    for i, f in enumerate([440.0, 349.2, 261.6]):
        st = i * 0.14
        local = np.maximum(0.0, t - st)
        sig += np.sin(2 * np.pi * f * local) * env_ad(local, 0.01, 0.3) * (t >= st)
    sig += 0.3 * np.sin(2 * np.pi * 110 * t) * env_ad(t, 0.02, 0.35)
    # 轻微低通（滑动平均）
    sig = np.convolve(sig, np.ones(6) / 6, mode="same")
    put("ui.lose", sig * 0.55)

    # ---- 玩法 ----
    t = taxis(0.2)
    sig = np.sin(2 * np.pi * 1318.5 * t) * env_ad(t, 0.002, 0.04) + 0.85 * np.sin(2 * np.pi * 1760 * t) * env_ad(np.maximum(0, t - 0.055), 0.002, 0.075) * (t >= 0.055)
    sig += 0.2 * np.sin(2 * np.pi * 2637 * t) * env_ad(t, 0.002, 0.03)
    put("game.coin", sig * 0.62)

    t = taxis(0.3)
    sig = np.zeros_like(t)
    for i, f in enumerate([1174.7, 1479.98, 1760.0, 2349.3]):
        st = i * 0.035
        local = np.maximum(0.0, t - st)
        sig += np.sin(2 * np.pi * f * local) * env_ad(local, 0.002, 0.09) * (t >= st)
    put("game.combo", sig * 0.42)

    t = taxis(0.3)
    _, s = sweep(520, 180, 0.3, shape="square")
    sig = s * env_ad(t, 0.004, 0.11) + np.diff(rng.standard_normal(len(t)), prepend=0) * np.exp(-t / 0.05) * 0.12
    put("game.combo-break", sig * 0.6)

    t, s = sweep(300, 760, 0.2)
    sig = s * env_ad(t, 0.006, 0.09) + 0.3 * np.sin(2 * np.pi * 520 * t) * env_ad(t, 0.04, 0.06)
    put("game.jump", sig * 0.68)

    t = taxis(0.18)
    sig = np.sin(2 * np.pi * 115 * t) * np.exp(-t / 0.045) + np.diff(rng.standard_normal(len(t)), prepend=0) * np.exp(-t / 0.012) * 0.25
    put("game.land", np.tanh(sig * 1.6) * 0.6)

    t = taxis(0.34)
    noise = rng.standard_normal(len(t))
    noise = np.convolve(noise, np.ones(14) / 14, mode="same")
    env = np.minimum(1.0, t / 0.02) * np.exp(-t / 0.15)
    sig = noise * env * 2.6 + 0.25 * np.sin(2 * np.pi * (140 + 240 * np.exp(-t / 0.05)) * t) * env
    put("game.slide", sig * 0.55)

    t = taxis(0.55)
    u = t / 0.55
    noise = rng.standard_normal(len(t))
    noise = np.convolve(noise, np.ones(6) / 6, mode="same")
    whoosh = noise * (np.sin(np.pi * u) ** 1.5) * 1.4
    f = 180 + 900 * (u ** 1.4)
    phase = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(phase) * (np.sin(np.pi * u) ** 1.2) * 0.55
    put("game.dash", (whoosh + tone) * 0.62)

    t = taxis(0.28)
    sig = np.sin(2 * np.pi * 92 * t) * np.exp(-t / 0.08) + np.diff(rng.standard_normal(len(t)), prepend=0) * np.exp(-t / 0.02) * 0.45
    put("game.hit", np.tanh(sig * 1.8) * 0.72)

    t = taxis(0.42)
    sig = (np.sin(2 * np.pi * 523.25 * t) + 0.7 * np.sin(2 * np.pi * 784.0 * t) + 0.55 * np.sin(2 * np.pi * 1046.5 * t)) * env_ad(t, 0.004, 0.16)
    sig *= 0.85 + 0.15 * np.sin(2 * np.pi * 22 * t)
    put("game.shield", sig * 0.36)

    t = taxis(0.36)
    sig = np.zeros_like(t)
    for i, f in enumerate([440.0, 554.37, 659.25, 880.0, 1108.73]):
        st = i * 0.045
        local = np.maximum(0.0, t - st)
        sig += (np.sin(2 * np.pi * f * local) + 0.4 * np.sin(2 * np.pi * 2 * f * local)) * env_ad(local, 0.003, 0.085) * (t >= st)
    put("game.powerup", sig * 0.4)

    t = taxis(0.3)
    sig = np.zeros_like(t)
    for i, f in enumerate([783.99, 523.25, 392.0]):
        st = i * 0.06
        local = np.maximum(0.0, t - st)
        sig += np.sin(2 * np.pi * f * local) * env_ad(local, 0.004, 0.09) * (t >= st)
    put("game.powerdown", sig * 0.45)

    t = taxis(0.36)
    f = 210 + 80 * np.sin(2 * np.pi * 3.2 * t) * np.minimum(1.0, t / 0.1)
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = (np.sin(phase) + 0.5 * np.sin(2 * phase) + 0.3 * np.sin(3 * phase)) * env_ad(t, 0.02, 0.2)
    sig *= 0.7 + 0.3 * np.sin(2 * np.pi * 14 * t)
    put("obj.magnet", sig * 0.45)

    t = taxis(0.42)
    sig = np.zeros_like(t)
    for f, a, dec in [(620, 1.0, 0.16), (931, 0.7, 0.12), (1410, 0.55, 0.09), (2123, 0.4, 0.06), (2890, 0.25, 0.04)]:
        sig += a * np.sin(2 * np.pi * f * t) * np.exp(-t / dec)
    sig += np.diff(rng.standard_normal(len(t)), prepend=0) * np.exp(-t / 0.004) * 0.25
    put("obj.metal-hit", sig * 0.4)

    t = taxis(0.22)
    sig = (np.sin(2 * np.pi * 880 * t) + 0.5 * np.sin(2 * np.pi * 1320 * t)) * env_ad(t, 0.003, 0.075)
    put("game.score", sig * 0.45)

    t = taxis(0.42)
    f = 2050 + 90 * np.sin(2 * np.pi * 36 * t)
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = (np.sin(phase) + 0.25 * np.sin(2 * phase)) * np.minimum(1.0, t / 0.015) * np.minimum(1.0, np.maximum(0.0, (0.42 - t) / 0.06))
    sig += rng.standard_normal(len(t)) * 0.025 * (t < 0.3)
    put("sport.whistle", sig * 0.42)

    for cue in bank:
        bank[cue] = np.concatenate([bank[cue], np.zeros(16)])  # 防爆音尾垫
        bank[cue] = bank[cue] * (0.88 / max(1e-9, float(np.max(np.abs(bank[cue])))))
    return bank


SFX_FILES = {
    "ui.tap": "sfx-ui-tap.mp3",
    "ui.confirm": "sfx-ui-confirm.mp3",
    "ui.cancel": "sfx-ui-cancel.mp3",
    "ui.toggle": "sfx-ui-toggle.mp3",
    "ui.error": "sfx-ui-error.mp3",
    "ui.countdown": "sfx-ui-countdown.mp3",
    "ui.go": "sfx-ui-go.mp3",
    "ui.win": "sfx-ui-win.mp3",
    "ui.lose": "sfx-ui-lose.mp3",
    "game.coin": "sfx-game-coin.mp3",
    "game.combo": "sfx-game-combo.mp3",
    "game.combo-break": "sfx-game-combo-break.mp3",
    "game.jump": "sfx-game-jump.mp3",
    "game.land": "sfx-game-land.mp3",
    "game.slide": "sfx-game-slide.mp3",
    "game.dash": "sfx-game-dash.mp3",
    "game.hit": "sfx-game-hit.mp3",
    "game.shield": "sfx-game-shield.mp3",
    "game.powerup": "sfx-game-powerup.mp3",
    "game.powerdown": "sfx-game-powerdown.mp3",
    "obj.magnet": "sfx-obj-magnet.mp3",
    "obj.metal-hit": "sfx-obj-metal-hit.mp3",
    "game.score": "sfx-game-score.mp3",
    "sport.whistle": "sfx-sport-whistle.mp3",
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["bgm", "sfx", "all"], default="all")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    manifest_path = HERE / "sfx-manifest.json"
    manifest = {"source": "procedural synthesis (numpy), self-authored original audio, no ML model used", "license": "self-authored", "sampleRate": SR, "bgm": {}, "sfx": {}}
    if manifest_path.exists():
        try:
            manifest.update(json.loads(manifest_path.read_text(encoding="utf-8")))
        except Exception:
            pass

    if args.only in ("bgm", "all"):
        for name, builder, bitrate in (("bgm-neon-drive", build_bgm_neon_drive, "80k"), ("bgm-canyon-pulse", build_bgm_canyon_pulse, "80k")):
            buf = builder()
            path = OUT / f"{name}.mp3"
            size = write_mp3(buf, path, bitrate, 2)
            rms = float(np.sqrt(np.mean(buf ** 2)))
            manifest["bgm"][name] = {"file": path.name, "bytes": size, "seconds": round(buf.shape[1] / SR, 2), "rms": round(rms, 4), "peak": round(float(np.max(np.abs(buf))), 3)}
            print(f"[audio] {path.name}: {size} B, {buf.shape[1] / SR:.2f}s, rms={rms:.3f}")

    if args.only in ("sfx", "all"):
        bank = sfx_bank(np.random.default_rng(1203))
        for cue, fname in SFX_FILES.items():
            sig = bank[cue]
            path = OUT / fname
            size = write_mp3(sig, path, "64k", 1)
            manifest["sfx"][cue] = {"file": fname, "bytes": size, "seconds": round(len(sig) / SR, 3)}
            print(f"[audio] {fname}: {size} B, {len(sig) / SR:.2f}s")
    manifest["totalBytes"] = sum(v["bytes"] for v in manifest["bgm"].values()) + sum(v["bytes"] for v in manifest["sfx"].values())
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[audio] total={manifest['totalBytes']} B bgm={len(manifest['bgm'])} sfx={len(manifest['sfx'])}")


if __name__ == "__main__":
    main()