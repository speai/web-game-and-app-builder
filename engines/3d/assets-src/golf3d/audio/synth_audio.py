#!/usr/bin/env python3
"""golf3d（迷你高尔夫）程序化原创音频合成（numpy + ffmpeg），不使用任何模型 —— 版权归本项目，CC0-1.0。
输出：apps/golf3d/public/assets/audio/ 3 首世界 BGM（庄园花园 / 热带海岛 / 太空站）+ 16 个 SFX + sfx-manifest.json
用法：python assets-src/golf3d/audio/synth_audio.py [--only bgm|sfx|all]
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
OUT = ROOT / "apps" / "golf3d" / "public" / "assets" / "audio"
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
    if sig.ndim == 1 and buf.ndim == 2:
        sig = np.stack([sig, sig])
    if sig.ndim == 2 and buf.ndim == 1:
        sig = sig.mean(axis=0)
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


def pluck(f, t, decay=0.2, bright=0.5):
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


def flute(f, t, attack=0.05, release=0.12, vib=0.004):
    t = np.asarray(t)
    env = np.clip(t / attack, 0, 1) * np.clip((t[-1] - t) / release, 0, 1)
    vibr = 1.0 + vib * np.sin(2 * np.pi * 5.2 * t) * np.clip(t / 0.25, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vibr) / SR
    return (np.sin(ph) + 0.22 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)) * env


def pad(f, t, attack=0.3, release=0.9, detune=0.004, bright=0.25):
    t = np.asarray(t)
    env = np.clip(t / attack, 0, 1) * np.clip((t[-1] - t) / release, 0, 1)
    return (
        np.sin(2 * np.pi * f * t)
        + np.sin(2 * np.pi * f * (1 + detune) * t) * 0.5
        + np.sin(2 * np.pi * f * (1 - detune) * t) * 0.5
        + bright * np.sin(2 * np.pi * 2 * f * t) * 0.3
    ) * env


def bass(f, t, decay=0.3):
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / (decay * 0.5))) * np.minimum(1.0, t / 0.006) * np.exp(-t / decay)


def kick(f0=120.0, f1=44.0, dur=0.26, decay=0.085):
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


# --- 世界一：庄园花园（3/4 圆舞曲，96 BPM，16 小节 = 30s） ---
def bgm_garden():
    beat = 60.0 / 96.0
    period = beat * 48
    buf = np.zeros((2, int(SR * period)))
    seq = [
        ([48, 52, 55], [60, 64, 67, 72, 76]),
        ([45, 48, 52], [57, 60, 64, 69, 72]),
        ([41, 45, 48], [53, 57, 60, 65, 69]),
        ([43, 47, 50], [55, 59, 62, 67, 71]),
    ]
    melody = [[76, -1, 79, 84, -1, 79, 76, -1, -1, 72, -1, 76], [74, -1, 76, 81, -1, 77, 74, -1, -1, 69, -1, 72], [72, -1, 77, 81, -1, 84, 81, -1, 77, -1, 72, -1], [74, -1, 79, 83, -1, 86, 83, -1, 79, -1, 74, 71]]
    for bar in range(16):
        b0 = bar * 3 * beat
        bnotes, chord = seq[bar % 4]
        # 低音拨弦 + 琶音竖琴（三拍分解）
        add_circ(buf, bass(midi(bnotes[0] - 12), taxis(0.9), 0.35), int(SR * b0), 0.2)
        add_circ(buf, pluck(midi(bnotes[0]), taxis(1.0), 0.4, 0.4), int(SR * b0), 0.13)
        for k in range(3):
            for j, tone in enumerate(chord[(k * 2) % 5 :][:2]):
                st = b0 + (k + j * 0.5) * beat * 0.5
                add_circ(buf, pluck(midi(tone), taxis(0.7), 0.24, 0.35), int(SR * st), 0.055 if j == 0 else 0.038)
        # 弦乐铺底（每两小节换和弦，左右声像微移）
        if bar % 2 == 0:
            for tone in chord[1:4]:
                sig = pad(midi(tone - 12 if tone > 72 else tone), taxis(beat * 5.2), 0.5, 1.0, 0.004, 0.22)
                add_circ(buf, sig, int(SR * b0), 0.04)
        # 长笛旋律（第 8 小节起，每 4 小节一轮）
        if bar >= 4:
            mel = melody[(bar // 4) % 4]
            for k, nn in enumerate(mel):
                if nn < 0:
                    continue
                st = b0 + k * beat * 0.75
                add_circ(buf, flute(midi(nn), taxis(beat * 0.7)), int(SR * st), 0.07)
            # 高音铃铛点缀
            if bar % 2 == 0:
                add_circ(buf, bell(midi(chord[-1] + 12), taxis(0.9), 0.4, 0.6), int(SR * (b0 + 0.3 * beat)), 0.04)
    buf = stereo_delay(buf, 210, 0.1, 0.08)
    return norm(buf, 0.85), period


# --- 世界二：热带海岛（4/4 海岛雷鬼/尤克里里，96 BPM，12 小节 = 30s） ---
def bgm_island():
    beat = 60.0 / 96.0
    period = beat * 48
    buf = np.zeros((2, int(SR * period)))
    chords = [
        ([48, 52, 55, 60], [72, 76, 79]),  # C
        ([43, 47, 50, 55], [71, 74, 79]),  # G
        ([45, 48, 52, 57], [72, 76, 81]),  # Am
        ([41, 45, 48, 53], [72, 77, 81]),  # F
    ]
    rng = np.random.default_rng(202)
    for bar in range(12):
        b0 = bar * 4 * beat
        ch, mel = chords[bar % 4]
        # 尤克里里扫弦：反拍（2、2.5、4 拍）
        for kb, off in ((1, 0.0), (1, 0.5), (3, 0.0)):
            for j, tone in enumerate(ch):
                add_circ(buf, pluck(midi(tone + 12), taxis(0.45), 0.12, 0.7), int(SR * (b0 + (kb + off) * beat + j * 0.006)), 0.045)
        # 低音（1、3 拍）
        for kb in (0, 2):
            add_circ(buf, bass(midi(ch[0] - 12), taxis(0.75), 0.3), int(SR * (b0 + kb * beat)), 0.21)
        # 马林巴旋律（8 分音符）
        for k in range(8):
            nn = mel[(k + bar) % 3] + (12 if k % 3 == 2 else 0)
            if k in (3, 6) and bar % 2 == 1:
                continue
            add_circ(buf, pluck(midi(nn), taxis(0.5), 0.16, 0.85), int(SR * (b0 + k * beat * 0.5)), 0.085)
        # 沙锤
        for k in range(8):
            add_circ(buf, noise(rng, 0.08, 0.03, True) * 0.6, int(SR * (b0 + k * beat * 0.5)), 0.03 if k % 2 else 0.02)
        # 轻鼓（1、3 拍）
        add_circ(buf, kick(95, 50, 0.2, 0.06), int(SR * b0), 0.18)
        add_circ(buf, kick(95, 50, 0.2, 0.06), int(SR * (b0 + 2 * beat)), 0.14)
    buf = stereo_delay(buf, 160, 0.08, 0.06)
    return norm(buf, 0.85), period


# --- 世界三：太空站（4/4 科幻氛围合成器，84 BPM，12 小节 = 34.29s） ---
def bgm_space():
    beat = 60.0 / 84.0
    period = beat * 48
    n = int(SR * period)
    buf = np.zeros((2, n))
    chords = [
        ([33, 45, 52, 56, 59], [69, 73, 76, 80, 83, 76, 73, 69]),  # Am9
        ([29, 41, 48, 52, 57], [65, 69, 72, 77, 81, 77, 72, 69]),  # Fmaj7
        ([36, 48, 55, 59, 62], [72, 76, 79, 84, 79, 76, 72, 76]),  # C
        ([31, 43, 50, 55, 58], [67, 71, 74, 79, 83, 79, 74, 71]),  # G
    ]
    for bar in range(12):
        b0 = bar * 4 * beat
        notes, arp = chords[bar % 4]
        # 宽 pad 铺底
        for tone in notes[1:]:
            sig = pad(midi(tone), taxis(beat * 4.4), 0.6, 1.1, 0.006, 0.3)
            add_circ(buf, sig, int(SR * b0), 0.045)
        # 16 分琶音（带立体声左右跳）
        for k in range(16):
            nn = arp[k % 8]
            sig = pluck(midi(nn), taxis(0.35), 0.09, 0.9)
            ch = 0 if k % 2 == 0 else 1
            add_circ(buf, np.stack([sig * (1.0 if ch == 0 else 0.35), sig * (0.35 if ch == 0 else 1.0)]), int(SR * (b0 + k * beat * 0.25)), 0.058)
        # 低频脉冲
        for k in (0, 1.5, 2, 3.5):
            add_circ(buf, bass(midi(notes[0]), taxis(0.6), 0.22), int(SR * (b0 + k * beat)), 0.25)
        # 柔和底鼓 + 反向沙沙
        add_circ(buf, kick(80, 40, 0.24, 0.07), int(SR * b0), 0.2)
        add_circ(buf, kick(80, 40, 0.24, 0.07), int(SR * (b0 + 2 * beat)), 0.15)
        for k in (1, 3):
            add_circ(buf, noise(np.random.default_rng(300 + bar * 4 + k), 0.12, 0.035, True) * 0.5, int(SR * (b0 + k * beat)), 0.03)
        # 远星铃音
        if bar % 2 == 0:
            add_circ(buf, bell(midi(arp[-1] + 12), taxis(1.4), 0.6, 0.7), int(SR * (b0 + 1.25 * beat)), 0.035)
    buf = stereo_delay(buf, 260, 0.14, 0.11)
    return norm(buf, 0.85), period


# --- SFX ---
def sfx_bank() -> dict:
    files: dict[str, tuple[str, np.ndarray, int, float]] = {}

    def add(cue: str, fname: str, buf, bitrate="128k", peak=0.88):
        buf = norm(np.asarray(buf, dtype=np.float64), peak)
        files[cue] = (fname, buf, 1 if buf.ndim == 1 else 2, float(len(buf) / SR))

    def lay(dur, parts):
        out = np.zeros(int(dur * SR))
        for start, sig, gain in parts:
            st = int(start * SR)
            e = min(len(out), st + len(sig))
            out[st:e] += sig[: e - st] * gain
        return out

    # UI
    t = taxis(0.07)
    add("ui.tap", "sfx-ui-tap.mp3", np.sin(2 * np.pi * 920 * t) * np.exp(-t / 0.02) + 0.4 * np.sin(2 * np.pi * 1840 * t) * np.exp(-t / 0.01), peak=0.6)
    add("ui.confirm", "sfx-ui-confirm.mp3", lay(0.24, [(0.0, bell(midi(76), taxis(0.14), 0.09, 0.6), 0.8), (0.04, bell(midi(83), taxis(0.2), 0.09, 0.6), 0.6)]), peak=0.7)
    add("ui.cancel", "sfx-ui-cancel.mp3", lay(0.22, [(0.0, bell(midi(72), taxis(0.14), 0.08, 0.4), 0.8), (0.055, bell(midi(67), taxis(0.16), 0.07, 0.4), 0.5)]), peak=0.6)
    t = taxis(0.07)
    add("ui.toggle", "sfx-ui-toggle.mp3", np.sin(2 * np.pi * 1320 * t) * np.exp(-t / 0.015), peak=0.55)
    t = taxis(0.26)
    add("ui.error", "sfx-ui-error.mp3", (np.sin(2 * np.pi * 196 * t) + 0.3 * np.sin(2 * np.pi * 392 * t)) * np.exp(-t / 0.07) * (0.6 + 0.4 * np.sin(2 * np.pi * 28 * t)), peak=0.6)

    # 推杆击球（清脆的球杆击球 "tok" + 草皮摩擦）
    rng = np.random.default_rng(501)
    t = taxis(0.26)
    tok = (np.sin(2 * np.pi * 1650 * np.exp(-t * 4) * t + 0.001) + 0.5 * np.sin(2 * np.pi * 920 * t)) * np.exp(-t / 0.028) * np.minimum(1, t / 0.0008)
    grass = noise(rng, 0.26, 0.05, True) * 0.22
    add("putt", "sfx-putt.mp3", tok * 0.8 + grass, "128k", 0.86)

    # 撞围栏（闷木声）
    t = taxis(0.18)
    add("wall", "sfx-wall.mp3", (np.sin(2 * np.pi * 240 * t) * np.exp(-t / 0.035) + 0.4 * noise(np.random.default_rng(502), 0.18, 0.02, False)) * 0.8, "128k", 0.72)

    # 弹力柱（弹性 "boing" 上滑音）
    t = taxis(0.34)
    f = 300 + 520 * (1 - np.exp(-t / 0.06))
    add("bumper", "sfx-bumper.mp3", np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.1) * (0.7 + 0.3 * np.sin(2 * np.pi * 24 * t)), "128k", 0.85)

    # 进沙（沙沙摩擦）
    add("sand", "sfx-sand.mp3", noise(np.random.default_rng(503), 0.38, 0.11, True) * 0.85, "128k", 0.6)

    # 落水（扑通 + 冒泡）
    t = taxis(0.55)
    f = 520 * np.exp(-t * 5) + 90
    plop = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.11) * np.minimum(1, t / 0.002)
    bub = noise(np.random.default_rng(504), 0.55, 0.16, True) * 0.35 * (0.6 + 0.4 * np.sin(2 * np.pi * 18 * t))
    add("water", "sfx-water.mp3", plop * 0.8 + bub, "128k", 0.82)

    # 加速带（上升呼啸）
    t = taxis(0.4)
    f = 220 + 900 * (t / 0.4) ** 1.6
    sweep = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.clip(t / 0.05, 0, 1) * np.exp(-((t - 0.22) ** 2) / 0.012)
    air = noise(np.random.default_rng(505), 0.4, 0.2, True) * 0.4 * np.clip(t / 0.05, 0, 1)
    add("boost", "sfx-boost.mp3", sweep * 0.6 + air, "128k", 0.8)

    # 进洞（空心入杯 "cup" 声 + 旗杆轻响）
    t = taxis(0.5)
    f = 780 * np.exp(-t * 3.5) + 160
    drop = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.08) * np.minimum(1, t / 0.001)
    rattle = noise(np.random.default_rng(506), 0.45, 0.05, False) * 0.3
    ping = bell(midi(88), taxis(0.3), 0.09, 0.8) * 0.4
    add("cup", "sfx-cup.mp3", lay(0.5, [(0.0, drop, 0.8), (0.03, rattle, 0.35), (0.05, ping, 0.5)]), "160k", 0.86)

    # 一杆进洞（闪亮上行琶音 + 欢呼感噪声）
    add("ace", "sfx-ace.mp3", lay(1.1, [(0.0, bell(midi(76), taxis(0.5), 0.2, 0.85), 0.55), (0.07, bell(midi(80), taxis(0.5), 0.2, 0.85), 0.55), (0.14, bell(midi(83), taxis(0.5), 0.2, 0.85), 0.55), (0.21, bell(midi(88), taxis(0.7), 0.3, 0.9), 0.6), (0.28, bell(midi(92), taxis(0.8), 0.35, 0.9), 0.5), (0.3, noise(np.random.default_rng(507), 0.6, 0.2, True) * 0.25, 0.5)]), "160k", 0.9)

    # 小鸟球（轻快双音）
    add("birdie", "sfx-birdie.mp3", lay(0.5, [(0.0, bell(midi(79), taxis(0.24), 0.11, 0.8), 0.6), (0.09, bell(midi(84), taxis(0.36), 0.17, 0.85), 0.6)]), "160k", 0.82)

    # 胜利（上行琶音 + 和弦 + 闪亮尾音）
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

    # 失败 / 未达成（下行小调）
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
        for key, fn in (("bgm-garden", bgm_garden), ("bgm-island", bgm_island), ("bgm-space", bgm_space)):
            buf, period = fn()
            path = OUT / f"{key}.mp3"
            write_mp3(buf, path, "160k", 2)
            manifest["bgm"][key] = {"file": path.name, "bytes": path.stat().st_size, "seconds": round(period, 2), "rms": round(float(np.sqrt(np.mean(buf**2))), 4), "peak": round(float(np.max(np.abs(buf))), 3)}
            print(f"[audio] {key} {path.stat().st_size} B {period:.2f}s rms={manifest['bgm'][key]['rms']}")
    if args.only in ("sfx", "all"):
        for cue, (fname, buf, ch, sec) in sfx_bank().items():
            path = OUT / fname
            write_mp3(buf, path, "160k" if fname in ("sfx-ace.mp3", "sfx-win.mp3", "sfx-lose.mp3", "sfx-cup.mp3", "sfx-birdie.mp3") else "128k", ch)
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