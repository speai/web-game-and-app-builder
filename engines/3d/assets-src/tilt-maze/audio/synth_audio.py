#!/usr/bin/env python3
"""tilt-maze 程序化原创音频合成（numpy + ffmpeg），不调用任何模型 —— 版权归本项目，license: self-authored / CC0。

输出（apps/tilt-maze/public/assets/audio/）：
  bgm-garden-waltz.mp3   （96 BPM，3/4 拍，24 小节 = 45.0s，无缝循环）
  bgm-cosmic-drift.mp3   （100 BPM，4/4 拍，16 小节 = 38.4s，无缝循环）
  sfx-*.mp3              （17 个音效）
  assets-src/tilt-maze/audio/sfx-manifest.json （cue → 文件 / 字节 / 时长）
用法：python assets-src/tilt-maze/audio/synth_audio.py [--only bgm|sfx|all]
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
OUT = ROOT / "apps" / "tilt-maze" / "public" / "assets" / "audio"
SR = 44100


def taxis(dur: float) -> np.ndarray:
    return np.arange(int(SR * dur), dtype=np.float64) / SR


def env_ad(t: np.ndarray, a: float, d: float) -> np.ndarray:
    return np.minimum(1.0, t / max(a, 1e-4)) * np.exp(-t / d)


def bell(f: float, t: np.ndarray, decay: float = 0.18) -> np.ndarray:
    """柔和钟/马林巴音色：基频 + 2/3/4 次泛音，快速衰减。"""
    return (
        np.sin(2 * np.pi * f * t) * np.exp(-t / decay)
        + 0.32 * np.sin(2 * np.pi * 2.0 * f * t) * np.exp(-t / (decay * 0.62))
        + 0.16 * np.sin(2 * np.pi * 3.0 * f * t) * np.exp(-t / (decay * 0.42))
        + 0.08 * np.sin(2 * np.pi * 4.0 * f * t) * np.exp(-t / (decay * 0.3))
    )


def pad_note(f: float, t: np.ndarray) -> np.ndarray:
    """温暖合成垫音：轻微失谐双锯齿（带限）→ 取低次谐波，避免刺耳。"""
    sig = np.zeros_like(t)
    for det in (-0.004, 0.0, 0.005):
        ff = f * (1.0 + det)
        for k in range(1, 7):
            if ff * k > SR * 0.42:
                break
            sig += np.sin(2 * np.pi * ff * k * t + 0.3 * k) / k
    return sig / 3.0


def add_circular(buf: np.ndarray, sig: np.ndarray, start: int, gain: float = 1.0) -> None:
    """把 sig 叠加到 buf 的 start 处，超出末尾的部分绕回开头 → 整段严格循环。"""
    n = buf.shape[-1]
    if buf.ndim == 2:
        if sig.ndim == 1:
            sig = np.stack([sig, sig])
    m = sig.shape[-1]
    if buf.ndim == 2:
        pos = 0
        while pos < m:
            seg = min(m - pos, n - (start + pos) % n)
            dst = (start + pos) % n
            buf[:, dst : dst + seg] += sig[:, pos : pos + seg] * gain
            pos += seg
    else:
        pos = 0
        while pos < m:
            seg = min(m - pos, n - (start + pos) % n)
            dst = (start + pos) % n
            buf[dst : dst + seg] += sig[pos : pos + seg] * gain
            pos += seg


def write_mp3(buf: np.ndarray, path: Path, bitrate: str, channels: int) -> int:
    """buf: (n,) mono 或 (2,n) stereo，float -1..1 → 16-bit WAV → ffmpeg MP3。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    data = np.clip(buf.T if buf.ndim == 2 else buf, -1, 1)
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


def normalize(buf: np.ndarray, peak: float = 0.86) -> np.ndarray:
    m = float(np.max(np.abs(buf)))
    return buf if m < 1e-9 else buf * (peak / m)


# ---------------------------------------------------------------------------
# BGM 1：garden-waltz（花园主题 · 3/4 拍木琴小圆舞 · 96 BPM · 24 小节 = 45.0s）
# ---------------------------------------------------------------------------

def build_bgm_garden_waltz() -> np.ndarray:
    bpm = 96.0
    beat = 60.0 / bpm
    bars = 24
    total = int(round(bars * 3 * beat * SR))
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(4201)

    # C 大调五声音阶（Hz）
    C4, D4, E4, G4, A4, C5, D5, E5, G5, A5 = 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0
    G2, C3, E3, F3, A3, D3 = 98.0, 130.81, 164.81, 174.61, 220.0, 146.83

    # 和弦进行（每 2 小节一换）：C - Am - F - G
    chords = [
        (C3, [C4, E4, G4]),
        (A3 / 2, [A3, C4, E4]),
        (F3, [F3 * 2, A4 / 2, C4]),
        (G2, [G4 / 2, C4, E4]),
    ]
    # 旋律每小节 3 拍（beat 0/1/2），按 4 小节乐句循环、带变化
    phrase_a = [
        [(0, E5), (1, G5), (2, E5)],
        [(0, D5), (1, C5), (2, D5)],
        [(0, E5), (1, C5), (2, A4)],
        [(0, C5), (1, D5), (2, None)],
    ]
    phrase_b = [
        [(0, G5), (1, A5), (2, G5)],
        [(0, E5), (1, D5), (2, E5)],
        [(0, C5), (1, D5), (2, E5)],
        [(0, C5), (1, None), (2, None)],
    ]
    for bar in range(bars):
        chord_bass, chord_tones = chords[(bar // 2) % 4]
        bar_start = bar * 3 * beat
        # 低音（第 1 拍）+ 和弦伴奏（第 2、3 拍，轻）
        t_bass = taxis(beat * 1.6)
        bass_note = (np.sin(2 * np.pi * chord_bass * t_bass) + 0.35 * np.sin(2 * np.pi * chord_bass * 2 * t_bass)) * env_ad(t_bass, 0.012, 0.5)
        add_circular(buf, bass_note, int(bar_start * SR), 0.36)
        for b in (1, 2):
            for j, tone in enumerate(chord_tones):
                tb = taxis(beat * 0.9)
                note = bell(tone, tb, 0.16) * env_ad(tb, 0.006, 0.5)
                add_circular(buf, note, int((bar_start + b * beat + j * 0.012) * SR), 0.16)
        # 旋律
        phrase = phrase_a if (bar // 4) % 2 == 0 else phrase_b
        for b, (bt, hz) in enumerate(phrase[bar % 4]):
            if hz is None:
                continue
            tm = taxis(beat * 1.15)
            mel = bell(hz, tm, 0.26) * env_ad(tm, 0.004, 0.75)
            pan = 0.35 if (bar + b) % 2 == 0 else -0.35
            stereo = np.stack([mel * (1 - pan) * 0.5, mel * (1 + pan) * 0.5])
            add_circular(buf, stereo, int((bar_start + bt * beat) * SR), 0.42)
        # 轻沙锤（每拍八分）
        for e in range(6):
            ts = taxis(0.045)
            sh = rng.standard_normal(len(ts)) * np.exp(-ts / 0.012) * 0.5
            add_circular(buf, sh, int((bar_start + e * beat * 0.5) * SR), 0.07 if e % 2 == 0 else 0.04)
    # 立体声轻微延迟（宽化）：右声道加 12ms 延迟混合
    d = int(0.012 * SR)
    buf[1, d:] += buf[0, :-d] * 0.18
    return normalize(buf, 0.84)


# ---------------------------------------------------------------------------
# BGM 2：cosmic-drift（星象主题 · 4/4 拍合成垫音 + 钟琴琶音 · 100 BPM · 16 小节 = 38.4s）
# ---------------------------------------------------------------------------

def build_bgm_cosmic_drift() -> np.ndarray:
    bpm = 100.0
    beat = 60.0 / bpm
    bars = 16
    total = int(round(bars * 4 * beat * SR))
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(4202)

    # 四级和弦（每 4 小节一循环）：C - Am - F - G
    chords = [
        (65.41, [130.81, 164.81, 196.0, 246.94]),   # C2 · C3 E3 G3 B3 (Cmaj7)
        (55.0, [110.0, 130.81, 164.81, 196.0]),     # A1 · A2 C3 E3 G3 (Am7)
        (43.65, [87.31, 130.81, 174.61, 220.0]),    # F1 · F2 C3 F3 A3 (Fmaj7)
        (49.0, [98.0, 123.47, 146.83, 196.0]),      # G1 · G2 B2 D3 G3 (Gmaj)
    ]
    arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 987.77, 783.99, 659.25]
    for bar in range(bars):
        sub, tones = chords[(bar // 4) % 4]
        bar_start = bar * 4 * beat
        # 垫音：整小节持续，缓慢起落
        td = taxis(4 * beat)
        pad = np.zeros_like(td)
        for f in tones:
            pad += pad_note(f, td)
        pad *= np.minimum(1.0, td / 0.9) * np.minimum(1.0, np.maximum(0.0, (4 * beat - td) / 0.9))
        add_circular(buf, pad * 0.12, int(bar_start * SR), 1.0)
        # 低音脉冲（每拍 1 次，八分重音）
        for b in range(8):
            tp = taxis(beat * 0.5)
            pulse = np.sin(2 * np.pi * sub * tp) * env_ad(tp, 0.02, 0.22)
            add_circular(buf, pulse, int((bar_start + b * beat * 0.5) * SR), 0.34 if b % 2 == 0 else 0.18)
        # 钟琴琶音（八分音符，左右交替）
        for i, f in enumerate(arp):
            ta = taxis(beat * 0.55)
            note = bell(f * 1.0, ta, 0.22) * env_ad(ta, 0.004, 0.55)
            pan = 0.5 if i % 2 == 0 else -0.5
            stereo = np.stack([note * (1 - pan) * 0.5, note * (1 + pan) * 0.5])
            add_circular(buf, stereo, int((bar_start + i * beat * 0.5) * SR), 0.3)
        # 高音闪星（随机 2 颗，很轻）
        for _ in range(2):
            f = float(rng.choice([1568.0, 1975.5, 2349.3, 2637.0]))
            ts = taxis(0.5)
            spark = np.sin(2 * np.pi * f * ts) * env_ad(ts, 0.01, 0.16)
            add_circular(buf, spark, int((bar_start + rng.uniform(0, 4) * beat) * SR), 0.08)
    d = int(0.016 * SR)
    buf[1, d:] += buf[0, :-d] * 0.2
    return normalize(buf, 0.84)


# ---------------------------------------------------------------------------
# SFX（17 个）
# ---------------------------------------------------------------------------

def sfx_bank(rng) -> dict[str, np.ndarray]:
    bank: dict[str, np.ndarray] = {}

    def put(cue: str, sig) -> None:
        bank[cue] = np.asarray(sig, dtype=np.float64)

    # ---- UI ----
    t = taxis(0.07)
    put("ui.tap", np.sin(2 * np.pi * 1250 * t) * env_ad(t, 0.002, 0.02) * 0.6)

    t = taxis(0.05)
    put("ui.toggle", np.sin(2 * np.pi * 880 * t) * env_ad(t, 0.002, 0.018) * 0.6)

    t = taxis(0.26)
    sig = np.zeros_like(t)
    for i, f in enumerate([659.25, 880.0, 1318.5]):
        st = i * 0.055
        local = np.maximum(0.0, t - st)
        sig += bell(f, local, 0.1) * env_ad(local, 0.003, 0.3) * (t >= st)
    put("ui.confirm", sig * 0.5)

    t = taxis(0.26)
    sig = np.zeros_like(t)
    for i, f in enumerate([987.77, 659.25]):
        st = i * 0.06
        local = np.maximum(0.0, t - st)
        sig += bell(f, local, 0.1) * env_ad(local, 0.003, 0.3) * (t >= st)
    put("ui.cancel", sig * 0.5)

    t = taxis(0.28)
    f = 230 - 50 * np.minimum(1.0, t / 0.2)
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = (np.tanh(np.sin(phase) * 2.2) * 0.5 + 0.3 * np.sin(2 * phase)) * env_ad(t, 0.004, 0.12)
    put("ui.error", sig * 0.5)

    t = taxis(0.13)
    put("ui.countdown", np.sin(2 * np.pi * 660 * t) * env_ad(t, 0.002, 0.035) * 0.65)

    t = taxis(0.42)
    sig = np.zeros_like(t)
    for f, a in ((523.25, 1.0), (659.25, 0.8), (783.99, 0.8), (1046.5, 0.9)):
        sig += a * bell(f, t, 0.16) * env_ad(t, 0.004, 0.5)
    put("ui.go", sig * 0.42)

    t = taxis(0.78)
    sig = np.zeros_like(t)
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.5]):
        st = i * 0.07
        local = np.maximum(0.0, t - st)
        sig += bell(f, local, 0.2) * env_ad(local, 0.004, 0.6) * (t >= st)
    put("ui.win", sig * 0.42)

    t = taxis(0.72)
    sig = np.zeros_like(t)
    for i, f in enumerate([523.25, 440.0, 349.23, 261.63]):
        st = i * 0.1
        local = np.maximum(0.0, t - st)
        sig += np.sin(2 * np.pi * f * local) * env_ad(local, 0.006, 0.18) * (t >= st) * 0.8
    put("ui.lose", sig * 0.46)

    # ---- 玩法 ----
    t = taxis(0.42)
    sig = np.zeros_like(t)
    for i, f in enumerate([1567.98, 1975.53, 2349.32, 2637.02]):
        st = i * 0.05
        local = np.maximum(0.0, t - st)
        sig += bell(f, local, 0.14) * env_ad(local, 0.003, 0.35) * (t >= st)
    put("game.star", sig * 0.42)

    t = taxis(0.14)
    f = 150 + 90 * np.exp(-t / 0.03)
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(phase) * env_ad(t, 0.002, 0.045) + 0.18 * rng.standard_normal(len(t)) * np.exp(-t / 0.006)
    put("game.bounce", sig * 0.75)

    t = taxis(0.36)
    sig = np.zeros_like(t)
    for f, a, dec in ((520, 1.0, 0.14), (813, 0.7, 0.1), (1288, 0.5, 0.08), (1963, 0.36, 0.06), (2710, 0.22, 0.04)):
        sig += a * np.sin(2 * np.pi * f * t) * np.exp(-t / dec)
    sig += np.diff(rng.standard_normal(len(t)), prepend=0) * np.exp(-t / 0.005) * 0.28
    put("game.mover-hit", sig * 0.42)

    t = taxis(0.6)
    f = 760 * np.exp(-t / 0.28) + 70
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = (np.sin(phase) + 0.3 * np.sin(2.01 * phase)) * np.minimum(1.0, t / 0.02) * np.exp(-t / 0.26)
    sig += rng.standard_normal(len(t)) * 0.06 * np.exp(-t / 0.16)
    put("game.fall", sig * 0.5)

    t = taxis(0.95)
    sig = np.zeros_like(t)
    for i, (f, a) in enumerate(((523.25, 1.0), (659.25, 0.9), (783.99, 0.9), (1046.5, 1.0), (1318.5, 0.7))):
        st = i * 0.055
        local = np.maximum(0.0, t - st)
        sig += a * bell(f, local, 0.3) * env_ad(local, 0.004, 0.7) * (t >= st)
    put("game.goal", sig * 0.4)

    t = taxis(0.26)
    sig = np.zeros_like(t)
    rack = np.sin(2 * np.pi * (480 + 240 * (t / 0.26)) * t) * env_ad(t, 0.004, 0.06)
    sig += rack
    click = rng.standard_normal(len(t)) * np.exp(-t / 0.004) * 0.3
    sig += click + np.roll(click, int(0.12 * SR)) * 0.8
    put("game.flipper", sig * 0.5)

    t = taxis(0.95)
    sig = np.zeros_like(t)
    for f, a in ((329.63, 1.0), (415.3, 0.7), (246.94, 0.8)):
        sig += a * bell(f, t, 0.35) * env_ad(t, 0.006, 0.9)
    sig *= 0.82 + 0.18 * np.sin(2 * np.pi * 9 * t)
    put("game.timeup", sig * 0.5)

    t = taxis(1.25)
    sig = np.zeros_like(t)
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]):
        st = i * 0.065
        local = np.maximum(0.0, t - st)
        sig += bell(f, local, 0.34) * env_ad(local, 0.004, 0.9) * (t >= st)
    put("game.level-clear", sig * 0.4)

    for cue in bank:
        bank[cue] = np.concatenate([bank[cue], np.zeros(16)])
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
    "game.star": "sfx-game-star.mp3",
    "game.bounce": "sfx-game-bounce.mp3",
    "game.mover-hit": "sfx-game-mover-hit.mp3",
    "game.fall": "sfx-game-fall.mp3",
    "game.goal": "sfx-game-goal.mp3",
    "game.flipper": "sfx-game-flipper.mp3",
    "game.timeup": "sfx-game-timeup.mp3",
    "game.level-clear": "sfx-game-level-clear.mp3",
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
        for name, builder, bitrate in (("bgm-garden-waltz", build_bgm_garden_waltz, "80k"), ("bgm-cosmic-drift", build_bgm_cosmic_drift, "80k")):
            buf = builder()
            path = OUT / f"{name}.mp3"
            size = write_mp3(buf, path, bitrate, 2)
            rms = float(np.sqrt(np.mean(buf ** 2)))
            manifest["bgm"][name] = {"file": path.name, "bytes": size, "seconds": round(buf.shape[1] / SR, 2), "rms": round(rms, 4), "peak": round(float(np.max(np.abs(buf))), 3)}
            print(f"[audio] {path.name}: {size} B, {buf.shape[1] / SR:.2f}s, rms={rms:.3f}")

    if args.only in ("sfx", "all"):
        bank = sfx_bank(np.random.default_rng(5203))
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