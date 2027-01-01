#!/usr/bin/env python3
"""pool3d（台球清台）程序化原创音频合成（numpy + ffmpeg），不使用任何模型 —— 版权归本项目，CC0-1.0。
输出：apps/pool3d/public/assets/audio/ 3 首主题 BGM（英伦爵士 / 赛博合成器 / 皇室华尔兹）+ 14 个 SFX + sfx-manifest.json
用法：python assets-src/pool3d/audio/synth_audio.py [--only bgm|sfx|all]
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "apps" / "pool3d" / "public" / "assets" / "audio"
SR = 44100


def taxis(dur: float) -> np.ndarray:
    return np.arange(int(SR * dur), dtype=np.float64) / SR


def midi(n: float) -> float:
    return 440.0 * 2 ** ((n - 69) / 12.0)


def norm(buf, peak=0.86):
    m = float(np.max(np.abs(buf)))
    return buf if m < 1e-9 else buf * (peak / m)


def add_circ(buf, sig, start, gain=1.0):
    n = buf.shape[-1]
    if buf.ndim == 2 and sig.ndim == 1:
        sig = np.stack([sig, sig])
    m = sig.shape[-1]
    pos = 0
    while pos < m:
        dst = (start + pos) % n
        seg = min(m - pos, n - dst)
        if buf.ndim == 2:
            buf[:, dst : dst + seg] += sig[:, pos : pos + seg] * gain
        else:
            buf[dst : dst + seg] += sig[pos : pos + seg] * gain
        pos += seg


def write_mp3(buf, path: Path, bitrate: str, channels: int) -> int:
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
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", bitrate, "-ac", str(channels), str(path)], check=True)
    finally:
        os.unlink(tmp)
    return path.stat().st_size


def pluck(f, t, decay=0.16, bright=0.5):
    return (
        np.sin(2 * np.pi * f * t)
        + bright * 0.45 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / (decay * 0.45))
        + bright * 0.2 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t / (decay * 0.28))
    ) * np.minimum(1.0, t / 0.004) * np.exp(-t / decay)


def bell(f, t, decay=0.45, bright=1.0):
    t = np.asarray(t)
    return (
        np.sin(2 * np.pi * f * t)
        + bright * 0.4 * np.sin(2 * np.pi * 2.76 * f * t) * np.exp(-t / (decay * 0.35))
        + bright * 0.25 * np.sin(2 * np.pi * 5.4 * f * t) * np.exp(-t / (decay * 0.18))
    ) * np.minimum(1.0, t / 0.002) * np.exp(-t / decay)


def pad(f, t, attack=0.3, release=0.9, detune=0.004, bright=0.25):
    env = np.clip(t / attack, 0, 1) * np.clip((t[-1] - t) / release, 0, 1)
    return (
        np.sin(2 * np.pi * f * t)
        + np.sin(2 * np.pi * f * (1 + detune) * t) * 0.5
        + np.sin(2 * np.pi * f * (1 - detune) * t) * 0.5
        + bright * np.sin(2 * np.pi * 2 * f * t) * 0.3
    ) * env


def bass(f, t, decay=0.28):
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / (decay * 0.5))) * np.minimum(1.0, t / 0.006) * np.exp(-t / decay)


def kick(f0=120.0, f1=42.0, dur=0.28, decay=0.09):
    t = taxis(dur)
    f = f1 + (f0 - f1) * np.exp(-t / 0.035)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / decay) * np.minimum(1.0, t / 0.002)


def noise(rng, dur, decay=0.08, hp=False):
    t = taxis(dur)
    x = rng.standard_normal(t.shape[0])
    if hp:
        x = np.diff(x, prepend=0.0)
    return x * np.exp(-t / decay) * np.minimum(1.0, t / 0.003)


def stereo_delay(buf, ms, g_lr=0.14, g_rl=0.1):
    d = int(SR * ms / 1000.0)
    out = buf.copy()
    out[0, d:] += buf[1, :-d] * g_lr
    out[1, d:] += buf[0, :-d] * g_rl
    return out


# --- 主题 1：英伦球房爵士（4/4 摇摆，110 BPM，16 拍 × 2 = 17.45s） ---
def bgm_classic():
    beat = 60.0 / 110.0
    period = beat * 32
    n = int(SR * period)
    buf = np.zeros((2, n))
    prog = [  # (小节 4 拍): bass notes + chord tones
        ([41, 45, 48, 45], [57, 60, 64, 69]),
        ([38, 41, 45, 43], [57, 60, 62, 65]),
        ([43, 46, 50, 48], [58, 62, 65, 70]),
        ([36, 40, 43, 41], [55, 58, 60, 64]),
    ]
    rng = np.random.default_rng(301)
    for bar in range(8):
        b0 = bar * 4 * beat
        notes, chord = prog[bar % 4]
        for k in range(4):
            t0 = b0 + k * beat
            add_circ(buf, bass(midi(notes[k]), taxis(beat * 0.96), 0.34), int(SR * (t0 + 0.01)), 0.34)
            # 琴键和弦：每拍 2、4 拍扫弦，微微错开
            for j, cn in enumerate(chord):
                tt = b0 + k * beat + j * 0.012 + (0.04 if k % 2 else 0.0)
                add_circ(buf, pluck(midi(cn), taxis(0.7), 0.3, 0.35), int(SR * tt), 0.085)
            # 摇摆 hi-hat
            add_circ(buf, noise(rng, 0.08, 0.022, True), int(SR * (b0 + k * beat)), 0.05)
            add_circ(buf, noise(rng, 0.06, 0.016, True), int(SR * (b0 + k * beat + beat * 0.66)), 0.03)
        # 旋律（五声音阶小乐句）
        mel = [chord[0] + 12, chord[2] + 12, chord[1] + 12, chord[3] + 12] if bar % 2 == 0 else [chord[2] + 12, chord[1] + 12, chord[3] + 12, chord[0] + 12]
        for j, mn in enumerate(mel):
            tt = b0 + j * beat + (0.33 * beat if j in (1, 3) else 0.0)
            add_circ(buf, bell(midi(mn), taxis(0.6), 0.35, 0.6), int(SR * tt), 0.09)
    buf = stereo_delay(buf, 210, 0.1, 0.07)
    return norm(buf, 0.85), period


# --- 主题 2：赛博霓虹合成器浪潮（118 BPM，16 拍 × 2 = 16.27s） ---
def bgm_neon():
    beat = 60.0 / 118.0
    period = beat * 32
    n = int(SR * period)
    buf = np.zeros((2, n))
    roots = [45, 41, 48, 43]  # Am F C G
    rng = np.random.default_rng(302)
    for bar in range(8):
        b0 = bar * 4 * beat
        r = roots[bar % 4]
        chord = [r, r + 3, r + 7, r + 12]
        for k in range(4):
            t0 = b0 + k * beat
            add_circ(buf, kick(130, 44, 0.26, 0.085), int(SR * t0), 0.5 if k % 2 == 0 else 0.28)
            if k % 2 == 1:
                add_circ(buf, noise(rng, 0.16, 0.05, True), int(SR * t0), 0.16)
            for s in range(8):  # 8 分音符琶音
                tt = t0 + s * beat / 8
                note = chord[(bar * 4 + k * 8 + s) % 4] + 12
                add_circ(buf, pluck(midi(note), taxis(0.22), 0.11, 0.75), int(SR * tt), 0.11)
            # 锯齿感 Bass 8 分
            for s in range(2):
                add_circ(buf, bass(midi(r - 12), taxis(beat * 0.46), 0.16), int(SR * (t0 + s * beat / 2)), 0.32)
        # 主旋律长音
        lead = chord[3] + 7 if bar % 2 else chord[2] + 12
        add_circ(buf, pad(midi(lead), taxis(beat * 2.2), 0.06, 0.4, 0.006, 0.2), int(SR * b0), 0.13)
        add_circ(buf, pad(midi(chord[0] + 12), taxis(beat * 4.0), 0.2, 0.5, 0.004, 0.15), int(SR * b0), 0.08)
    buf = stereo_delay(buf, 240, 0.12, 0.09)
    return norm(buf, 0.85), period


# --- 主题 3：皇室宫廷华尔兹（3/4，140 BPM，12 小节 = 15.43s） ---
def bgm_royal():
    beat = 60.0 / 140.0
    period = beat * 36
    n = int(SR * period)
    buf = np.zeros((2, n))
    prog = [  # (bass, [chord tones]) 12 小节
        (41, [57, 60, 65]), (46, [58, 62, 65]), (43, [55, 58, 62]), (48, [55, 60, 64]),
        (41, [57, 60, 65]), (45, [57, 60, 64]), (38, [57, 60, 62, 65]), (43, [55, 58, 62, 67]),
    ]
    for bar in range(12):
        b0 = bar * 3 * beat
        root, chord = prog[bar % len(prog)]
        add_circ(buf, bass(midi(root), taxis(beat * 1.0), 0.36), int(SR * b0), 0.34)
        for k in (1, 2):
            tt = b0 + k * beat
            for j, cn in enumerate(chord):
                add_circ(buf, pluck(midi(cn), taxis(0.55), 0.2, 0.5), int(SR * (tt + j * 0.006)), 0.1)
        # 竖琴式琶音
        for s in range(6):
            cn = chord[s % len(chord)] + 12
            add_circ(buf, bell(midi(cn), taxis(0.4), 0.22, 0.5), int(SR * (b0 + s * beat / 2)), 0.055)
        # 弦乐铺底
        add_circ(buf, pad(midi(chord[0]), taxis(beat * 3.0), 0.12, 0.4, 0.003, 0.3), int(SR * b0), 0.085)
        add_circ(buf, pad(midi(chord[-1] + 12), taxis(beat * 3.0), 0.12, 0.4, 0.003, 0.2), int(SR * b0), 0.06)
        # 高音旋律
        if bar % 2 == 0:
            add_circ(buf, bell(midi(chord[-1] + 24), taxis(0.9), 0.45, 0.7), int(SR * (b0 + 0.0)), 0.075)
    buf = stereo_delay(buf, 190, 0.1, 0.08)
    return norm(buf, 0.85), period


# --- SFX ---
def sfx_bank(only: str | None = None) -> dict:
    files: dict[str, tuple[str, str, int, float]] = {}

    def add(cue: str, fname: str, buf, bitrate="128k", peak=0.88):
        buf = norm(np.asarray(buf, dtype=np.float64), peak)
        files[cue] = (fname, buf, 1 if buf.ndim == 1 else 2, float(len(buf) / SR))

    # UI
    t = taxis(0.07)
    add("ui.tap", "sfx-ui-tap.mp3", np.sin(2 * np.pi * 880 * t) * np.exp(-t / 0.02) + 0.4 * np.sin(2 * np.pi * 1760 * t) * np.exp(-t / 0.01), peak=0.6)
    def lay(dur, parts):
        out = np.zeros(int(dur * SR))
        for start, sig, gain in parts:
            st = int(start * SR)
            e = min(len(out), st + len(sig))
            out[st:e] += sig[: e - st] * gain
        return out
    add("ui.confirm", "sfx-ui-confirm.mp3", lay(0.24, [(0.0, bell(midi(76), taxis(0.14), 0.09, 0.6), 0.8), (0.04, bell(midi(83), taxis(0.2), 0.09, 0.6), 0.6)]), peak=0.7)
    add("ui.cancel", "sfx-ui-cancel.mp3", lay(0.22, [(0.0, bell(midi(72), taxis(0.14), 0.08, 0.4), 0.8), (0.055, bell(midi(67), taxis(0.16), 0.07, 0.4), 0.5)]), peak=0.6)
    t = taxis(0.07)
    add("ui.toggle", "sfx-ui-toggle.mp3", np.sin(2 * np.pi * 1320 * t) * np.exp(-t / 0.015), peak=0.55)
    t = taxis(0.26)
    add("ui.error", "sfx-ui-error.mp3", (np.sin(2 * np.pi * 196 * t) + 0.3 * np.sin(2 * np.pi * 392 * t)) * np.exp(-t / 0.07) * (0.6 + 0.4 * np.sin(2 * np.pi * 28 * t)), peak=0.6)

    # 开球（三角框炸开：脆击 + 低频冲击 + 短残响）
    rng = np.random.default_rng(401)
    t = taxis(0.55)
    click = (np.sin(2 * np.pi * 2400 * t) * np.exp(-t / 0.004) + 0.8 * np.sin(2 * np.pi * 1250 * t) * np.exp(-t / 0.008)) * 0.7
    thud = np.sin(2 * np.pi * 110 * t * np.exp(-t * 1.5) + 0.001) * np.exp(-t / 0.09) * 0.5
    clatter = noise(rng, 0.4, 0.06, True) * 0.35
    n55 = int(0.55 * SR)
    cb = np.zeros(n55); tb = np.zeros(n55)
    cb[: len(click)] += click * 0.7
    tb[: len(thud)] += thud * 0.5
    clat = np.zeros(n55); clat[: len(clatter)] += clatter * 0.35
    add("break", "sfx-break.mp3", cb + tb + clat, "160k", 0.92)

    # 击球（皮头击打母球）
    t = taxis(0.22)
    add("cue", "sfx-cue.mp3", (np.sin(2 * np.pi * 620 * np.exp(-t * 6) * t + 0.001) * np.exp(-t / 0.03) + 0.5 * noise(np.random.default_rng(402), 0.22, 0.012, True)), "128k", 0.85)

    # 球撞球
    def clack(seed: int, f: float, dur=0.16, decay=0.032):
        r2 = np.random.default_rng(seed)
        tt = taxis(dur)
        return (np.sin(2 * np.pi * f * tt) * np.exp(-tt / decay) + 0.55 * np.sin(2 * np.pi * f * 1.53 * tt) * np.exp(-tt / (decay * 0.6)) + 0.5 * noise(r2, dur, 0.006, True)) * np.minimum(1, tt / 0.0006)

    add("ball", "sfx-ball.mp3", clack(403, 1850), "128k", 0.82)
    add("cushion", "sfx-cushion.mp3", (np.sin(2 * np.pi * 210 * taxis(0.2)) * np.exp(-taxis(0.2) / 0.05) * 0.8 + noise(np.random.default_rng(404), 0.2, 0.03, False) * 0.25), "128k", 0.72)

    # 落袋（清脆入袋 + 空心滚动）
    t = taxis(0.42)
    pk = np.zeros(int(0.42 * SR))
    b1 = bell(midi(79), t, 0.14, 0.7) * 0.6
    pk[: len(b1)] += b1
    nz = noise(np.random.default_rng(405), 0.3, 0.07, False) * 0.4
    st5 = int(0.05 * SR)
    pk[st5 : st5 + len(nz)] += nz
    add("pocket", "sfx-pocket.mp3", pk, "128k", 0.8)

    # 母球落袋（低沉失误音）
    t = taxis(0.5)
    add("scratch", "sfx-scratch.mp3", np.sin(2 * np.pi * 150 * t * np.exp(-t * 0.8) + 0.001) * np.exp(-t / 0.14) * 0.7 + (np.sin(2 * np.pi * 92 * t) * np.exp(-t / 0.18) * 0.5), "128k", 0.78)

    # 连击 / 进球高分
    t = taxis(0.6)
    combo = np.zeros(int(0.6 * SR))
    for i, nn in enumerate((76, 79, 83, 88)):
        s = bell(midi(nn), taxis(0.45), 0.16, 0.8) * 0.55
        st = int(i * 0.07 * SR)
        combo[st : st + len(s)] += s[: len(combo) - st]
    add("combo", "sfx-combo.mp3", combo, "160k", 0.82)

    # 倒数计时 tick
    t = taxis(0.12)
    add("tick", "sfx-tick.mp3", np.sin(2 * np.pi * 1040 * t) * np.exp(-t / 0.03) * 0.7, "128k", 0.55)

    # 胜利（上行琶音 + 和弦 + 闪亮尾音）
    t = taxis(2.2)
    win = np.zeros(int(2.2 * SR))
    for i, nn in enumerate((72, 76, 79, 84, 88, 91)):
        s = bell(midi(nn), taxis(0.7), 0.3, 0.9) * 0.5
        st = int(i * 0.105 * SR)
        e = min(len(win), st + len(s))
        win[st:e] += s[: e - st]
    for nn in (60, 64, 67, 72):
        s = pad(midi(nn), taxis(1.4), 0.03, 0.8, 0.004, 0.35) * 0.18
        st = int(0.66 * SR)
        win[st : st + len(s)] += s
    add("win", "sfx-win.mp3", win, "160k", 0.9)

    # 失败（下行小调）
    t = taxis(1.7)
    lose = np.zeros(int(1.7 * SR))
    for i, nn in enumerate((69, 65, 62, 57)):
        s = bell(midi(nn), taxis(0.9), 0.38, 0.45) * 0.55
        st = int(i * 0.24 * SR)
        e = min(len(lose), st + len(s))
        lose[st:e] += s[: e - st]
    add("lose", "sfx-lose.mp3", lose, "160k", 0.8)
    return files


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["bgm", "sfx", "all"], default="all")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    manifest_path = OUT / "sfx-manifest.json"
    manifest = json.loads(manifest_path.read_text("utf-8")) if manifest_path.exists() else {"bgm": {}, "sfx": {}}
    if args.only in ("bgm", "all"):
        for key, fn, bitrate in (("bgm-classic", bgm_classic, "160k"), ("bgm-neon", bgm_neon, "160k"), ("bgm-royal", bgm_royal, "160k")):
            buf, period = fn()
            path = OUT / f"{key}.mp3"
            write_mp3(buf, path, bitrate, 2)
            manifest["bgm"][key] = {"file": path.name, "bytes": path.stat().st_size, "seconds": round(period, 2), "rms": round(float(np.sqrt(np.mean(buf**2))), 4), "peak": round(float(np.max(np.abs(buf))), 3)}
            print(f"[audio] {key} {path.stat().st_size} B {period:.2f}s rms={manifest['bgm'][key]['rms']}")
    if args.only in ("sfx", "all"):
        for cue, (fname, buf, ch, sec) in sfx_bank().items():
            path = OUT / fname
            write_mp3(buf, path, "160k" if fname in ("sfx-break.mp3", "sfx-combo.mp3", "sfx-win.mp3", "sfx-lose.mp3") else "128k", ch)
            manifest["sfx"][cue] = {"file": fname, "bytes": path.stat().st_size, "seconds": round(sec, 2)}
            print(f"[audio] {cue} {path.stat().st_size} B")
    manifest["source"] = "procedural synthesis (numpy), self-authored original audio, no ML model used"
    manifest["license"] = "CC0-1.0"
    manifest["sampleRate"] = SR
    manifest["totalBytes"] = sum(v["bytes"] for v in manifest["bgm"].values()) + sum(v["bytes"] for v in manifest["sfx"].values())
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", "utf-8")
    print(f"[audio] done total={manifest['totalBytes']} B")


if __name__ == "__main__":
    main()