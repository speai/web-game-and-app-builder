#!/usr/bin/env python3
"""rhythm3d（立体音轨）程序化原创音乐 / 音效 / 谱面生成（numpy + ffmpeg），不使用任何模型 —— 版权归本项目，CC0-1.0。

输出：
  apps/rhythm3d/public/assets/audio/bgm-{neon-pulse,cyber-drift,starlight-rush}.mp3   3 首原创曲目（整曲，节拍同步）
  apps/rhythm3d/public/assets/audio/sfx-*.mp3                                          16 个语义 SFX
  apps/rhythm3d/public/assets/audio/sfx-manifest.json
  assets-src/rhythm3d/audio/charts.json                                                谱面（与合成音同源节拍网格）
  packages/kernel-rhythm3d/src/charts.generated.ts                                     内核内置谱面 TS

用法：python assets-src/rhythm3d/audio/compose_tracks.py [--only bgm|sfx|all]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "apps" / "rhythm3d" / "public" / "assets" / "audio"
KERNEL_TS = ROOT / "packages" / "kernel-rhythm3d" / "src" / "charts.generated.ts"
SR = 44100
SCALE_MIN = [0, 2, 3, 5, 7, 8, 10]

PROG = [(0, "min"), (-4, "maj"), (3, "maj"), (-2, "maj")]  # i - VI - III - VII（四个和弦循环）


def t_axis(dur: float) -> np.ndarray:
    return np.arange(max(1, int(SR * dur)), dtype=np.float64) / SR


def midi(n: float) -> float:
    return 440.0 * 2 ** ((n - 69) / 12.0)


def norm(buf, peak=0.88):
    m = float(np.max(np.abs(buf)))
    return buf if m < 1e-9 else buf * (peak / m)


def add(buf, sig, t0, gain=1.0, pan=0.0):
    """把单声道 / 立体声片段叠加进立体声总线（pan: -1 左 .. +1 右）。"""
    n = buf.shape[1]
    s = int(round(t0 * SR))
    if s >= n:
        return
    if sig.ndim == 1:
        seg = min(len(sig), n - s)
        l = math.cos((pan + 1) * math.pi / 4) * 1.41421356
        r = math.sin((pan + 1) * math.pi / 4) * 1.41421356
        buf[0, s : s + seg] += sig[:seg] * gain * l
        buf[1, s : s + seg] += sig[:seg] * gain * r
    else:
        seg = min(sig.shape[1], n - s)
        buf[:, s : s + seg] += sig[:, :seg] * gain


# ----------------------------------------------------------------- 合成音色


def v_kick():
    t = t_axis(0.42)
    f = 46 + 118 * np.exp(-t * 30)
    ph = np.cumsum(f) / SR
    body = np.sin(2 * np.pi * ph) * np.exp(-t * 7.2)
    sub = np.sin(2 * np.pi * ph * 0.5) * np.exp(-t * 9.0) * 0.45
    click = np.exp(-t * 240) * np.sin(2 * np.pi * 2100 * t) * 0.4
    return norm(np.tanh((body + sub + click) * 1.7), 0.96)


def v_clap(rng):
    t = t_axis(0.27)
    n = np.diff(rng.standard_normal(len(t)), prepend=0.0)
    n = np.diff(n, prepend=0.0)
    env = np.zeros(len(t))
    for d in (0.0, 0.011, 0.023):
        env += np.exp(-(((t - d) / 0.009) ** 2))
    env = env * 0.55 + np.exp(-np.maximum(0, t - 0.02) * 24) * 0.5 * (t >= 0.02)
    return norm(n * env, 0.9)


def v_hat(open_=False, rng=None):
    t = t_axis(0.3 if open_ else 0.055)
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0.0)
    n = np.diff(n, prepend=0.0)
    n = np.diff(n, prepend=0.0)
    env = np.exp(-t * (13 if open_ else 85))
    return norm(n * env, 0.85)


def v_riser(dur, rng):
    t = t_axis(dur)
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0.0)
    env = (t / dur) ** 2.4
    sweep = np.sin(2 * np.pi * (200 + 1400 * (t / dur) ** 2) * t) * 0.25
    return norm((n * 0.9 + sweep) * env, 0.8)


def tone(freq, dur, harmonics=8, decay=0.0, attack=0.004, release=0.03, detune=0.0, bright=0.86):
    t = t_axis(dur)
    sig = np.zeros(len(t))
    dets = [0.0] if detune == 0 else [-detune, detune]
    for d in dets:
        f = freq * (1 + d)
        ph = 2 * np.pi * f * t
        for k in range(1, harmonics + 1):
            if f * k > SR * 0.45:
                break
            sig += np.sin(k * ph + k * 0.37) * (bright ** (k - 1)) / (k ** 1.15)
    env = np.minimum(1.0, t / max(1e-4, attack)) * np.minimum(1.0, np.maximum(0.0, dur - t) / max(1e-4, release))
    if decay > 0:
        env = env * (0.25 + 0.75 * np.exp(-t * decay))
    return sig * env / len(dets)


# ----------------------------------------------------------------- 曲目与谱面

TRACKS = [
    {
        "id": "neon-pulse",
        "title": "霓虹脉冲",
        "titleEn": "Neon Pulse",
        "bpm": 128,
        "bars": 32,
        "root": 57,  # A3
        "seed": 202612301,
        "riffs": {
            "build": [(0, 0, 0), (4, 1, 2), (8, 2, 4), (12, 1, 2)],
            "verse_a": [(0, 0, 0), (2, 1, 2), (4, 2, 4), (6, 1, 2), (8, 0, 0), (10, 1, 3), (12, 2, 5), (14, 1, 3)],
            "verse_b": [(0, 2, 4), (2, 1, 3), (4, 0, 1), (6, 0, 0), (8, 1, 2), (10, 2, 4), (12, 1, 3), (14, 0, 1)],
            "chorus_a": [(0, 2, 7), (2, 1, 5), (4, 2, 6), (6, 0, 4), (8, 1, 5), (10, 2, 7), (12, 1, 6), (13, 0, 4), (14, 1, 5), (15, 2, 6)],
            "chorus_b": [(0, 0, 4), (1, 1, 5), (2, 2, 7), (4, 2, 8), (6, 1, 6), (8, 0, 4), (9, 1, 5), (10, 2, 7), (12, 0, 4), (13, 1, 6), (14, 2, 7), (15, 1, 5)],
            "fill": [(0, 1, 4), (2, 2, 6), (4, 1, 5), (6, 0, 4), (8, 1, 5), (9, 2, 6), (10, 1, 5), (12, 2, 7), (14, 1, 6), (15, 0, 4)],
            "break": [(0, 0, 0), (8, 2, 4)],
        },
        "sections": [
            ("intro", 0, 4, dict(kick=0, bass=0, arp=1, pad=1, clap=0, hat=0, hat16=0, bounce=0, lead="none")),
            ("build", 4, 4, dict(kick=1, bass=1, arp=1, pad=1, clap=0, hat=1, hat16=0, bounce=0, lead="build")),
            ("verse", 8, 8, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=0, bounce=1, lead="verse")),
            ("chorus", 16, 8, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=1, bounce=1, lead="chorus")),
            ("break", 24, 2, dict(kick=0, bass=0, arp=1, pad=1, clap=0, hat=0, hat16=0, bounce=0, lead="break")),
            ("final", 26, 6, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=1, bounce=1, lead="chorus")),
        ],
    },
    {
        "id": "cyber-drift",
        "title": "赛博漂移",
        "titleEn": "Cyber Drift",
        "bpm": 140,
        "bars": 36,
        "root": 60,  # C4
        "seed": 202612302,
        "riffs": {
            "build": [(0, 1, 2), (4, 2, 4), (8, 1, 2), (12, 0, 0)],
            "verse_a": [(0, 1, 2), (2, 0, 0), (3, 1, 1), (4, 2, 3), (6, 1, 2), (8, 0, 0), (10, 1, 2), (11, 2, 3), (12, 1, 2), (14, 0, 0), (15, 1, 1)],
            "verse_b": [(0, 2, 4), (2, 1, 2), (4, 0, 1), (5, 1, 2), (6, 2, 3), (8, 1, 2), (10, 0, 0), (12, 1, 2), (13, 2, 4), (14, 1, 2), (15, 0, 1)],
            "chorus_a": [(0, 2, 6), (2, 1, 4), (3, 2, 5), (4, 0, 3), (6, 1, 4), (8, 2, 6), (10, 1, 5), (11, 0, 3), (12, 1, 4), (13, 2, 5), (14, 1, 4), (15, 0, 3)],
            "chorus_b": [(0, 0, 3), (1, 1, 4), (2, 2, 5), (4, 2, 6), (6, 1, 5), (8, 0, 3), (9, 1, 4), (10, 2, 6), (12, 2, 7), (13, 1, 5), (14, 0, 3), (15, 1, 4)],
            "fill": [(0, 2, 5), (1, 1, 4), (2, 0, 3), (4, 1, 4), (6, 2, 5), (8, 1, 4), (9, 2, 6), (10, 1, 5), (12, 0, 3), (13, 1, 4), (14, 2, 5), (15, 1, 4)],
            "break": [(0, 1, 0), (8, 2, 4)],
        },
        "sections": [
            ("intro", 0, 4, dict(kick=0, bass=0, arp=1, pad=1, clap=0, hat=0, hat16=0, bounce=0, lead="none")),
            ("build", 4, 4, dict(kick=1, bass=1, arp=1, pad=1, clap=0, hat=1, hat16=0, bounce=0, lead="build")),
            ("verse", 8, 8, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=0, bounce=1, lead="verse")),
            ("chorus", 16, 8, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=1, bounce=1, lead="chorus")),
            ("verse2", 24, 8, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=1, bounce=1, lead="verse")),
            ("final", 32, 4, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=1, bounce=1, lead="chorus")),
        ],
    },
    {
        "id": "starlight-rush",
        "title": "星光疾驰",
        "titleEn": "Starlight Rush",
        "bpm": 152,
        "bars": 40,
        "root": 64,  # E4
        "seed": 202612303,
        "riffs": {
            "build": [(0, 0, 0), (4, 1, 2), (8, 2, 4), (12, 2, 5)],
            "verse_a": [(0, 1, 2), (2, 2, 4), (4, 1, 2), (6, 0, 0), (8, 1, 2), (10, 2, 4), (11, 1, 3), (12, 0, 1), (14, 1, 2), (15, 2, 3)],
            "verse_b": [(0, 2, 5), (1, 1, 3), (2, 0, 1), (4, 1, 2), (6, 2, 4), (8, 1, 3), (10, 0, 1), (11, 1, 2), (12, 2, 4), (14, 1, 3), (15, 0, 2)],
            "chorus_a": [(0, 2, 6), (1, 1, 5), (2, 2, 7), (4, 0, 4), (6, 1, 5), (8, 2, 7), (9, 1, 6), (10, 2, 8), (12, 1, 5), (13, 0, 4), (14, 1, 6), (15, 2, 7)],
            "chorus_b": [(0, 0, 4), (1, 1, 5), (2, 2, 6), (4, 2, 7), (5, 1, 6), (6, 0, 4), (8, 1, 5), (10, 2, 7), (11, 2, 8), (12, 1, 6), (13, 0, 5), (14, 1, 6), (15, 2, 7)],
            "fill": [(0, 2, 7), (1, 1, 6), (2, 0, 5), (4, 1, 6), (6, 2, 8), (8, 1, 6), (9, 2, 7), (10, 1, 6), (12, 0, 4), (13, 1, 5), (14, 2, 6), (15, 1, 5)],
            "break": [(0, 0, 0), (4, 1, 2), (8, 2, 4), (12, 1, 3)],
        },
        "sections": [
            ("intro", 0, 4, dict(kick=0, bass=0, arp=1, pad=1, clap=0, hat=0, hat16=0, bounce=0, lead="none")),
            ("build", 4, 4, dict(kick=1, bass=1, arp=1, pad=1, clap=0, hat=1, hat16=0, bounce=0, lead="build")),
            ("verse", 8, 8, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=0, bounce=1, lead="verse")),
            ("chorus", 16, 10, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=1, bounce=1, lead="chorus")),
            ("break", 26, 2, dict(kick=0, bass=0, arp=1, pad=1, clap=0, hat=0, hat16=0, bounce=0, lead="break")),
            ("final", 28, 12, dict(kick=1, bass=1, arp=1, pad=1, clap=1, hat=1, hat16=1, bounce=1, lead="chorus")),
        ],
    },
]


def sanitize_riff(riff, beat, bar_ms, bi, total_ms, state):
    """同一轨连续两音间隔 ≥ 150ms（152BPM 的 16 分 ≈ 98.7ms，不能同轨连打）；曲终前 350ms 内不留尾音。"""
    step_ms = beat / 4 * 1000
    last = state
    out = []
    for slot, lane, deg in riff:
        t_ms = bi * bar_ms + slot * step_ms
        if t_ms > total_ms - 350:
            continue
        if t_ms - last[lane] < 150:
            best = None
            for cand in (0, 1, 2):
                gap = t_ms - last[cand]
                if gap >= 150 and (best is None or gap > best[1]):
                    best = (cand, gap)
            if best is None:
                best = max(((c, t_ms - last[c]) for c in (0, 1, 2)), key=lambda x: x[1])
            lane = best[0]
        last[lane] = t_ms
        out.append((slot, lane, deg))
    return out


def pick_riff(track, name, start, n, bi):
    r = track["riffs"]
    k = bi - start
    if name == "build":
        return r["build"]
    if name == "verse":
        return r["verse_a"] if k % 2 == 0 else r["verse_b"]
    if name == "chorus":
        if k == n - 1:
            return r["fill"]
        return r["chorus_a"] if k % 2 == 0 else r["chorus_b"]
    return r["break"]


def compose(track):
    bpm = track["bpm"]
    beat = 60.0 / bpm
    bar = 4.0 * beat
    bars = track["bars"]
    total = bars * bar
    N = int((total + 1.3) * SR)
    drums = np.zeros((2, N))
    bass = np.zeros((2, N))
    arp = np.zeros((2, N))
    pad = np.zeros((2, N))
    lead = np.zeros((2, N))
    fx = np.zeros((2, N))
    rng = np.random.default_rng(track["seed"])
    root = track["root"]
    scale = SCALE_MIN
    kick_times = []
    chart = []
    lane_state = [-1e9, -1e9, -1e9]
    for name, start, n, sec in track["sections"]:
        for bi in range(start, start + n):
            k = bi % 4
            off, quality = PROG[k]
            croot = root + off
            third = 3 if quality == "min" else 4
            chord = [croot, croot + third, croot + 7, croot + 12]
            t_bar = bi * bar
            if sec["pad"]:
                for j, m in enumerate(chord[:3]):
                    sig = tone(midi(m), bar * 1.03, harmonics=5, attack=0.10, release=0.28, detune=0.006, bright=0.78)
                    add(pad, sig, t_bar, 0.15, pan=(-0.3, 0.3, 0.0)[j])
            if sec["kick"]:
                for b in range(4):
                    tk = t_bar + b * beat
                    add(drums, v_kick(), tk, 0.92)
                    kick_times.append(tk)
            if sec["clap"]:
                for b in (1, 3):
                    add(drums, v_clap(rng), t_bar + b * beat, 0.5)
            if sec["hat"]:
                for s in range(16):
                    if s % 4 == 2:
                        add(drums, v_hat(True, rng), t_bar + s * beat / 4, 0.2, pan=0.18)
                    elif s % 2 == 0 or sec["hat16"]:
                        g = 0.13 if s % 4 else 0.08
                        if sec["hat16"] and s % 4 == 3:
                            g = 0.06
                        add(drums, v_hat(False, rng), t_bar + s * beat / 4, g, pan=-0.16 if s % 4 == 0 else 0.16)
            if sec["bass"]:
                for s in range(0, 16, 2):
                    m = croot - 12 + (12 if (sec["bounce"] and s in (6, 14)) else 0)
                    sig = tone(midi(m), beat / 2 * 0.92, harmonics=7, attack=0.004, release=0.03, decay=2.4, bright=0.85)
                    add(bass, sig, t_bar + s * beat / 4, 0.33)
            if sec["arp"]:
                seq = [0, 1, 2, 3, 2, 1]
                for s in range(16):
                    m = chord[seq[(s + bi) % len(seq)]] + 12
                    sig = tone(midi(m), beat / 4 * 0.9, harmonics=5, decay=10, attack=0.002, release=0.02, bright=0.8)
                    add(arp, sig, t_bar + s * beat / 4, 0.1, pan=0.35 if s % 2 else -0.35)
            if sec["lead"] != "none":
                riff = sanitize_riff(pick_riff(track, sec["lead"], start, n, bi), beat, bar * 1000.0, bi, total * 1000.0, lane_state)
                for idx, (slot, lane, deg) in enumerate(riff):
                    nxt = riff[idx + 1][0] if idx + 1 < len(riff) else 16
                    gap = max(1, nxt - slot)
                    dur = min(0.9, gap * beat / 4 * 0.88)
                    m = root + scale[deg % 7] + 12 * (1 + deg // 7)
                    sig = tone(midi(m), dur, harmonics=10, attack=0.004, decay=1.7, release=0.04, detune=0.004, bright=0.86)
                    add(lead, sig, t_bar + slot * beat / 4, 0.25, pan=(lane - 1) * 0.28)
                    gold = 1 if (sec["lead"] == "chorus" and slot in (0, 8) and deg >= 4) else 0
                    t_ms = int(round((bi * 16 + slot) * (beat / 4) * 1000))
                    chart.append([int(lane), t_ms, gold])
                if name in ("build", "verse", "verse2") and bi == start + n - 1:
                    add(fx, v_riser(bar * 0.92, rng), t_bar + bar * 0.06, 0.3)
    # 侧链：底鼓触发 bass / arp / pad 避让
    duck = np.ones(N)
    seg_n = int(0.24 * SR)
    for tk in kick_times:
        s = int(round(tk * SR))
        if s >= N:
            continue
        seg = min(seg_n, N - s)
        tt = np.arange(seg) / SR
        duck[s : s + seg] = np.minimum(duck[s : s + seg], 1 - 0.55 * np.exp(-tt * 11))
    bass *= duck
    arp *= duck
    pad *= 0.65 + 0.35 * duck
    # 主旋律节拍延迟
    lead_echo = np.zeros_like(lead)
    for off_beats, g in ((0.75, 0.22), (1.5, 0.1)):
        d = int(off_beats * beat * SR)
        if d < N:
            lead_echo[:, d:] += lead[:, : N - d] * g
    mix = drums * 1.0 + bass * 1.0 + arp * 1.0 + pad * 1.0 + lead * 1.0 + lead_echo + fx * 1.0
    mix = np.tanh(mix * 1.15) * 0.92
    fade = int(0.012 * SR)
    mix[:, :fade] *= np.linspace(0, 1, fade)
    tail = int(0.9 * SR)
    mix[:, -tail:] *= np.linspace(1, 0, tail) ** 1.6
    mix = norm(mix, 0.9)
    chart.sort(key=lambda x: x[1])
    return mix, total, chart


# ----------------------------------------------------------------- SFX


def write_mp3(buf, path: Path, bitrate: str, channels: int, out_rate: int | None = None) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    data = np.clip(buf.T if buf.ndim == 2 else buf, -1.0, 1.0)
    pcm = (data * 32767.0).astype("<i2")
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as fh:
        tmp = fh.name
    try:
        with wave.open(tmp, "wb") as w:
            w.setnchannels(channels)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        rate_args = ["-ar", str(out_rate)] if out_rate else []
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, *rate_args, "-codec:a", "libmp3lame", "-b:a", bitrate, "-ac", str(channels), str(path)], check=True)
    finally:
        os.unlink(tmp)
    return path.stat().st_size


def sfx_bank():
    rng = np.random.default_rng(20261230)
    out = {}

    def add_sfx(cue, fname, buf, ch=1, sec=None, br="128k"):
        buf = norm(np.asarray(buf, dtype=np.float64), 0.86)
        out[cue] = (fname, buf, ch, sec if sec is not None else round(len(buf) / (SR * ch), 3), br)

    def ping(freqs, decays, dur, bright=0.85, harms=6, stagger=0.0):
        b = np.zeros(int(dur * SR))
        for i, (f, dc) in enumerate(zip(freqs, decays)):
            s = tone(midi(f), dur - i * stagger, harmonics=harms, attack=0.002, decay=dc, release=0.02, detune=0.003, bright=bright)
            st = int(i * stagger * SR)
            e = min(len(b), st + len(s))
            b[st:e] += s[: e - st] * (0.8 - 0.1 * i)
        return b

    add_sfx("hit-perfect", "sfx-hit-perfect.mp3", ping((88, 95), (30, 36), 0.26), sec=0.26)
    add_sfx("hit-great", "sfx-hit-great.mp3", ping((84, 91), (34, 40), 0.22), sec=0.22)
    add_sfx("hit-good", "sfx-hit-good.mp3", ping((79, 84), (30, 34), 0.18, bright=0.78), sec=0.18)
    add_sfx("gold", "sfx-gold.mp3", ping((84, 88, 91, 96, 100), (14, 16, 18, 20, 24), 0.55, stagger=0.045), sec=0.55, br="160k")
    miss_t = t_axis(0.24)
    miss = (np.sin(2 * np.pi * (150 - 90 * miss_t) * miss_t) * np.exp(-miss_t * 14) + np.diff(rng.standard_normal(len(miss_t)), prepend=0) * np.exp(-miss_t * 30) * 0.25)
    add_sfx("miss", "sfx-miss.mp3", miss, sec=0.24)
    add_sfx("empty", "sfx-empty.mp3", ping((72,), (60,), 0.07, bright=0.6), sec=0.07)
    add_sfx("combo", "sfx-combo.mp3", ping((79, 86, 91), (16, 18, 20), 0.36, stagger=0.06), sec=0.36)
    add_sfx("count", "sfx-count.mp3", ping((76,), (18,), 0.14), sec=0.14)
    add_sfx("go", "sfx-go.mp3", ping((88, 95), (10, 12), 0.4, stagger=0.05), sec=0.4)
    zap_t = t_axis(0.32)
    zap = np.sin(2 * np.pi * np.cumsum(320 - 240 * (zap_t / 0.32)) / SR * 2) * np.exp(-zap_t * 9)
    add_sfx("life-lost", "sfx-life-lost.mp3", zap, sec=0.32)
    win = np.zeros(int(1.9 * SR))
    for i, nn in enumerate((72, 76, 79, 84, 88, 91)):
        s = tone(midi(nn), 0.75, harmonics=6, attack=0.003, decay=5, release=0.06, detune=0.004) * 0.5
        st = int(i * 0.085 * SR)
        e = min(len(win), st + len(s))
        win[st:e] += s[: e - st]
    for nn in (60, 64, 67, 72):
        s = tone(midi(nn), 1.3, harmonics=5, attack=0.05, decay=2.2, release=0.3, detune=0.006) * 0.2
        st = int(0.55 * SR)
        e = min(len(win), st + len(s))
        win[st:e] += s[: e - st]
    add_sfx("win", "sfx-win.mp3", win, ch=2, sec=1.9, br="160k")
    lose = np.zeros(int(1.3 * SR))
    for i, nn in enumerate((69, 65, 62, 57)):
        s = tone(midi(nn), 0.7, harmonics=6, attack=0.004, decay=5, release=0.08, detune=0.004) * 0.55
        st = int(i * 0.2 * SR)
        e = min(len(lose), st + len(s))
        lose[st:e] += s[: e - st]
    add_sfx("fail", "sfx-fail.mp3", lose, sec=1.3, br="160k")
    add_sfx("ui-tap", "sfx-ui-tap.mp3", ping((84,), (50,), 0.06), sec=0.06)
    add_sfx("ui-confirm", "sfx-ui-confirm.mp3", ping((79, 86), (20, 22), 0.24, stagger=0.05), sec=0.24)
    add_sfx("ui-cancel", "sfx-ui-cancel.mp3", ping((77, 70), (24, 26), 0.2, stagger=0.05), sec=0.2)
    add_sfx("ui-toggle", "sfx-ui-toggle.mp3", ping((82,), (32,), 0.1, bright=0.7), sec=0.1)
    return out


# ----------------------------------------------------------------- TS 谱面


def emit_ts(tracks_meta):
    lines = [
        "// AUTO-GENERATED by assets-src/rhythm3d/audio/compose_tracks.py — 请勿手改。",
        "// 谱面与 BGM 同源：每个音符 = 主旋律 / 主音合成器中实际发声的一个音符（slot16 网格 → timeMs）。",
        "",
        "export const GENERATED_CHARTS: Record<string, { bpm: number; bars: number; durationMs: number; notes: [number, number, number][] }> = {",
    ]
    for m in tracks_meta:
        notes = ",".join(f"[{n[0]},{n[1]},{n[2]}]" for n in m["notes"])
        lines.append(f"  '{m['id']}': {{ bpm: {m['bpm']}, bars: {m['bars']}, durationMs: {m['durationMs']}, notes: [{notes}] }},")
    lines.append("};")
    lines.append("")
    KERNEL_TS.parent.mkdir(parents=True, exist_ok=True)
    KERNEL_TS.write_text("\n".join(lines), "utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["bgm", "sfx", "all"], default="all")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    manifest_path = OUT / "sfx-manifest.json"
    manifest = json.loads(manifest_path.read_text("utf-8")) if manifest_path.exists() else {"bgm": {}, "sfx": {}}

    if args.only in ("bgm", "all"):
        tracks_meta = []
        # 2027-01-01 AI 代理验收：三首曲目原始母带比其余 BGM 高 7–8 dB（-8.3~-9.1 LUFS）且仅 112kbps/44.1kHz；
        # 线性增益归一到约 -16 LUFS、真峰值 ≤ -1.3 dBFS，并输出 160kbps/48kHz，与其他 2D/3D BGM 保持一致。
        bgm_gain_db = {"neon-pulse": -6.9, "cyber-drift": -7.5, "starlight-rush": -7.7}
        for track in TRACKS:
            buf, total, chart = compose(track)
            gain_db = bgm_gain_db.get(track["id"], 0.0)
            if gain_db:
                buf = buf * (10.0 ** (gain_db / 20.0))
            path = OUT / f"bgm-{track['id']}.mp3"
            write_mp3(buf, path, "160k", 2, out_rate=48000)
            dur_ms = int(round(total * 1000))
            manifest["bgm"][f"bgm-{track['id']}"] = {
                "file": path.name,
                "bytes": path.stat().st_size,
                "seconds": round(total, 3),
                "bpm": track["bpm"],
                "bars": track["bars"],
                "notes": len(chart),
                "rms": round(float(np.sqrt(np.mean(buf**2))), 4),
                "peak": round(float(np.max(np.abs(buf))), 3),
            }
            tracks_meta.append({"id": track["id"], "bpm": track["bpm"], "bars": track["bars"], "durationMs": dur_ms, "notes": chart})
            print(f"[rhythm3d-audio] bgm-{track['id']} {path.stat().st_size} B {total:.2f}s bpm={track['bpm']} notes={len(chart)}")
        (HERE / "charts.json").write_text(json.dumps({"tracks": tracks_meta}, ensure_ascii=False, indent=1) + "\n", "utf-8")
        emit_ts(tracks_meta)

    if args.only in ("sfx", "all"):
        for cue, (fname, buf, ch, sec, br) in sfx_bank().items():
            path = OUT / fname
            write_mp3(buf, path, br, ch)
            manifest["sfx"][cue] = {"file": fname, "bytes": path.stat().st_size, "seconds": sec}
            print(f"[rhythm3d-audio] {cue} {path.stat().st_size} B")

    manifest["source"] = "procedural synthesis (numpy additive / noise), self-authored original music & sfx, no ML model used"
    manifest["license"] = "CC0-1.0"
    manifest["sampleRate"] = SR
    manifest["totalBytes"] = sum(v["bytes"] for v in manifest["bgm"].values()) + sum(v["bytes"] for v in manifest["sfx"].values())
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", "utf-8")
    print(f"[rhythm3d-audio] done total={manifest['totalBytes']} B")


if __name__ == "__main__":
    main()