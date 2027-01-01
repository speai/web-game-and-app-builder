#!/usr/bin/env python3
"""whack3d 程序化原创音频合成（numpy + ffmpeg），不使用任何模型 —— 版权归本项目，CC0。
输出到 apps/whack3d/public/assets/audio/：3 首 BGM（花园 / 厨房 / 工坊）+ 18 个 SFX + sfx-manifest.json
用法：python assets-src/whack3d/audio/synth_audio.py [--only bgm|sfx|all]
"""
from __future__ import annotations
import argparse, json, os, subprocess, tempfile, wave
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "apps" / "whack3d" / "public" / "assets" / "audio"
SR = 44100


def taxis(dur: float) -> np.ndarray:
    return np.arange(int(SR * dur), dtype=np.float64) / SR


def env_ad(t, a, d):
    return np.minimum(1.0, t / max(a, 1e-4)) * np.exp(-t / d)


def bell(f, t, decay=0.2, bright=1.0):
    return (
        np.sin(2 * np.pi * f * t) * np.exp(-t / decay)
        + 0.32 * bright * np.sin(2 * np.pi * 2.0 * f * t) * np.exp(-t / (decay * 0.62))
        + 0.15 * bright * np.sin(2 * np.pi * 3.0 * f * t) * np.exp(-t / (decay * 0.42))
    )


def marimba(f, t, decay=0.16):
    return (np.sin(2 * np.pi * f * t) + 0.28 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t / (decay * 0.28))) * np.exp(-t / decay)


def bass(f, t, decay=0.3):
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t)) * np.minimum(1.0, t / 0.008) * np.exp(-t / decay)


def add_circular(buf, sig, start, gain=1.0):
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
    data = np.clip(buf.T if buf.ndim == 2 else buf, -1, 1)
    pcm = (data * 32767.0).astype("<i2")
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as fh:
        tmp = fh.name
    try:
        with wave.open(tmp, "wb") as w:
            w.setnchannels(channels); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", bitrate, "-ac", str(channels), str(path)], check=True)
    finally:
        os.unlink(tmp)
    return path.stat().st_size


def normalize(buf, peak=0.86):
    m = float(np.max(np.abs(buf)))
    return buf if m < 1e-9 else buf * (peak / m)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12.0)


# --------------------------------------------------------------------------- BGM
def bgm_garden_bounce():
    """花园 · 轻快木琴蹦跳（112 BPM，4/4，8 小节 = 17.14s，无缝循环）"""
    bpm = 112.0
    beat = 60.0 / bpm
    bars = 8
    total = int(round(bars * 4 * beat * SR))
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(6101)
    melody = [72, 76, 79, 76, 74, 77, 81, 79, 72, 76, 79, 84, 83, 79, 76, 74, 77, 81, 84, 79, 76, 79, 76, 74, 72, 76, 79, 76, 74, 72, 74, 76]
    roots = [48, 48, 53, 53, 55, 55, 48, 48]
    chords = [(0, 4, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7)]
    for b in range(bars):
        t0 = b * 4 * beat
        root = roots[b]
        for k in range(4):
            # 蹦跳低音（每拍前半拍短音）
            s = bass(midi(root + (12 if k % 2 else 0)), taxis(0.34), 0.2) * 0.3
            add_circular(buf, s, int((t0 + k * beat) * SR), 1.0)
        for k in range(8):
            # 反拍沙锤
            sh = rng.standard_normal(int(0.05 * SR)) * np.exp(-np.arange(int(0.05 * SR)) / (0.012 * SR)) * 0.08
            add_circular(buf, sh, int((t0 + (k + 0.5) * beat * 0.5) * SR), 1.0)
        for k in range(3):
            c = chords[b][k]
            pad = (np.sin(2 * np.pi * midi(root + 12 + c) * taxis(beat)) * 0.05) * env_ad(taxis(beat), 0.03, 0.3)
            add_circular(buf, pad, int(t0 * SR), 1.0)
    for i, n in enumerate(melody):
        t = i * beat * 0.5
        m = marimba(midi(n), taxis(0.42), 0.15) * 0.34
        m2 = marimba(midi(n + (12 if i % 8 == 3 else 0)), taxis(0.3), 0.1) * 0.12
        add_circular(buf, m, int((t % (bars * 4 * beat)) * SR), 1.0)
        if i % 8 == 3:
            add_circular(buf, m2, int(((t + beat * 0.25) % (bars * 4 * beat)) * SR), 1.0)
    # 轻微空间感（左右延迟）
    delay = int(0.011 * SR)
    buf[1, delay:] += buf[0, :-delay] * 0.16
    buf[0, delay:] += buf[1, :-delay] * 0.12
    return normalize(buf, 0.8)


def bgm_kitchen_swing():
    """厨房 · 摇摆厨房小调（120 BPM swing，4/4，8 小节 = 16.0s）"""
    bpm = 120.0
    beat = 60.0 / bpm
    bars = 8
    total = int(round(bars * 4 * beat * SR))
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(6102)
    swing = 0.66
    walk = [45, 49, 52, 54, 57, 54, 52, 49, 45, 49, 52, 57, 59, 57, 54, 52, 50, 53, 57, 60, 62, 60, 57, 53, 45, 49, 52, 54, 57, 61, 57, 52]
    licks = [(0, [72, 76, 79]), (2, [77, 74, 72]), (4, [69, 72, 76]), (6, [79, 76, 74, 72])]
    for b in range(bars):
        t0 = b * 4 * beat
        for k in range(4):
            add_circular(buf, bass(midi(walk[b * 4 + k]), taxis(0.4), 0.22) * 0.34, int((t0 + k * beat) * SR), 1.0)
            # 爵士鼓刷（2、4 拍）
            if k in (1, 3):
                n = rng.standard_normal(int(0.12 * SR)) * np.exp(-np.arange(int(0.12 * SR)) / (0.03 * SR)) * 0.1
                add_circular(buf, n, int((t0 + k * beat) * SR), 1.0)
        for k in range(4):
            for off, g in ((0.0, 0.15), (swing, 0.1)):
                c = [0, 4, 7][(k * 2 + (1 if off else 0)) % 3]
                add_circular(buf, marimba(midi(60 + c), taxis(0.2), 0.07) * g, int((t0 + (k + off) * beat) * SR), 1.0)
    for bar, notes in licks:
        for i, n in enumerate(notes):
            tt = bar * 4 * beat + i * (beat * swing if i % 2 else beat)
            add_circular(buf, bell(midi(n), taxis(0.5), 0.22) * 0.22, int((tt % (bars * 4 * beat)) * SR), 1.0)
    delay = int(0.013 * SR)
    buf[1, delay:] += buf[0, :-delay] * 0.14
    buf[0, delay:] += buf[1, :-delay] * 0.1
    return normalize(buf, 0.8)


def bgm_workshop_groove():
    """工坊 · 齿轮律动（110 BPM，4/4，8 小节 = 17.45s，带金属敲击）"""
    bpm = 110.0
    beat = 60.0 / bpm
    bars = 8
    total = int(round(bars * 4 * beat * SR))
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(6103)
    roots = [40, 40, 43, 43, 45, 45, 40, 40]
    riff = [0, 0, 7, 0, 10, 7, 12, 7, 0, 0, 7, 0, 5, 3, 0, 7]
    for b in range(bars):
        t0 = b * 4 * beat
        r = roots[b]
        for k in range(8):
            tt = t0 + k * beat * 0.5
            # 八分音符脉冲低音
            s = bass(midi(r + (12 if k % 4 == 2 else 0)), taxis(0.22), 0.12) * 0.3
            add_circular(buf, s, int(tt * SR), 1.0)
            if k % 2 == 1:
                n = rng.standard_normal(int(0.045 * SR)) * np.exp(-np.arange(int(0.045 * SR)) / (0.01 * SR))
                hi = np.diff(n, prepend=0) * 0.16
                add_circular(buf, hi, int(tt * SR), 1.0)
            if k % 4 == 0:
                # 金属齿轮敲击
                tt2 = taxis(0.14)
                ping = (np.sin(2 * np.pi * 1480 * tt2) + 0.6 * np.sin(2 * np.pi * 2222 * tt2)) * np.exp(-tt2 / 0.035) * 0.08
                add_circular(buf, ping, int(tt * SR), 1.0)
        for k in range(4):
            c = [0, 3, 7][k % 3]
            pad = np.sin(2 * np.pi * midi(r + 24 + c) * taxis(beat * 2)) * 0.045 * env_ad(taxis(beat * 2), 0.05, 0.5)
            add_circular(buf, pad, int((t0 + k * beat) * SR), 1.0)
        for i in range(8):
            n = r + 24 + (riff[(b * 8 + i) % len(riff)] if True else 0)
            tt = t0 + i * beat * 0.5
            add_circular(buf, marimba(midi(n), taxis(0.24), 0.09) * 0.18, int(tt * SR), 1.0)
    delay = int(0.009 * SR)
    buf[1, delay:] += buf[0, :-delay] * 0.12
    return normalize(buf, 0.8)


# --------------------------------------------------------------------------- SFX
def sfx_bank():
    rng = np.random.default_rng(6203)
    bank = {}

    def put(k, v):
        bank[k] = v

    def click(pitch=1.0, dur=0.07):
        t = taxis(dur)
        return (np.sin(2 * np.pi * 900 * pitch * t) * 0.5 + 0.4 * np.sin(2 * np.pi * 1800 * pitch * t)) * env_ad(t, 0.002, dur * 0.32)

    put("ui.tap", click(1.0) * 0.5)
    put("ui.confirm", np.concatenate([click(1.0) * 0.4, np.zeros(int(0.03 * SR)), click(1.35) * 0.45]))
    put("ui.cancel", click(0.65, 0.11) * 0.5)
    put("ui.toggle", click(1.5, 0.05) * 0.4)
    put("ui.error", click(0.5, 0.16) * 0.5)
    put("ui.countdown", bell(880.0, taxis(0.16), 0.07) * 0.45)
    t = taxis(0.34); put("ui.go", bell(1568.0, t, 0.16) * 0.45)
    t = taxis(1.1); sig = np.zeros_like(t)
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.5]):
        st = i * 0.07; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.3) * env_ad(loc, 0.004, 0.8) * (t >= st)
    put("ui.win", sig * 0.4)
    t = taxis(0.75); sig = np.zeros_like(t)
    for i, f in enumerate([392.0, 329.63, 261.63]):
        st = i * 0.11; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.26) * env_ad(loc, 0.004, 0.6) * (t >= st)
    put("ui.lose", sig * 0.4)

    # 敲中：橡胶锤砸头（bonk）+ 木琴上行
    t = taxis(0.22)
    f = 300 * np.exp(-t / 0.05) + 110
    bonk = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.055) + 0.3 * rng.standard_normal(len(t)) * np.exp(-t / 0.012)
    put("game.bonk", bonk * 0.55)
    t = taxis(0.34); sig = np.zeros_like(t)
    for i, f in enumerate([783.99, 1046.5]):
        st = i * 0.05; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.12) * env_ad(loc, 0.003, 0.3) * (t >= st)
    put("game.star", sig * 0.42)
    t = taxis(0.62); sig = np.zeros_like(t)
    for i, f in enumerate([1046.5, 1318.5, 1567.98, 2093.0]):
        st = i * 0.055; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.2) * env_ad(loc, 0.003, 0.5) * (t >= st)
    put("game.golden", sig * 0.42)
    # 炸弹：低频爆裂 + 嘶声
    t = taxis(0.52)
    f = 150 * np.exp(-t / 0.09) + 42
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.11)
    noise = rng.standard_normal(len(t)) * np.exp(-t / 0.06) * 0.4
    put("game.bomb", (boom + noise) * 0.62)
    # 漏掉：下滑音
    t = taxis(0.28)
    f = 620 * np.exp(-t / 0.12) + 180
    put("game.escape", np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(t, 0.004, 0.12) * 0.42)
    t = taxis(0.9); sig = np.zeros_like(t)
    for f, a in ((329.63, 1.0), (415.3, 0.7), (246.94, 0.8)):
        sig += bell(f, t, 0.32) * a * env_ad(t, 0.006, 0.85)
    put("game.timeup", sig * 0.48)
    t = taxis(1.1); sig = np.zeros_like(t)
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]):
        st = i * 0.06; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.3) * env_ad(loc, 0.004, 0.8) * (t >= st)
    put("game.level-clear", sig * 0.4)
    # 冰冻：玻璃叮叮 + 冷色高音
    t = taxis(0.55); sig = np.zeros_like(t)
    for i, f in enumerate([2093.0, 2637.0, 3135.96, 2349.3]):
        st = i * 0.04; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.16) * env_ad(loc, 0.002, 0.45) * (t >= st)
    put("game.freeze", sig * 0.34)
    # 狂暴 / 双倍：上行扫音
    t = taxis(0.5)
    f = 300 * 2 ** (t / 0.36) + 120
    sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(t, 0.01, 0.3) * 0.4
    put("game.frenzy", sig * 0.9)
    put("game.combo", bell(1318.5, taxis(0.14), 0.06) * 0.32)

    for cue, sig in list(bank.items()):
        sig = np.concatenate([sig, np.zeros(16)])
        bank[cue] = sig * (0.88 / max(1e-9, float(np.max(np.abs(sig)))))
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
    "game.bonk": "sfx-game-bonk.mp3",
    "game.star": "sfx-game-star.mp3",
    "game.golden": "sfx-game-golden.mp3",
    "game.bomb": "sfx-game-bomb.mp3",
    "game.escape": "sfx-game-escape.mp3",
    "game.timeup": "sfx-game-timeup.mp3",
    "game.level-clear": "sfx-game-level-clear.mp3",
    "game.freeze": "sfx-game-freeze.mp3",
    "game.frenzy": "sfx-game-frenzy.mp3",
    "game.combo": "sfx-game-combo.mp3",
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["bgm", "sfx", "all"], default="all")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    manifest_path = HERE / "sfx-manifest.json"
    manifest = {"source": "procedural synthesis (numpy), self-authored original audio, no ML model used", "license": "CC0-1.0", "sampleRate": SR, "bgm": {}, "sfx": {}}
    if manifest_path.exists():
        try:
            manifest.update(json.loads(manifest_path.read_text(encoding="utf-8")))
        except Exception:
            pass
    if args.only in ("bgm", "all"):
        for name, builder in (("bgm-garden-bounce", bgm_garden_bounce), ("bgm-kitchen-swing", bgm_kitchen_swing), ("bgm-workshop-groove", bgm_workshop_groove)):
            buf = builder()
            path = OUT / f"{name}.mp3"
            size = write_mp3(buf, path, "80k", 2)
            rms = float(np.sqrt(np.mean(buf ** 2)))
            manifest["bgm"][name] = {"file": path.name, "bytes": size, "seconds": round(buf.shape[1] / SR, 2), "rms": round(rms, 4), "peak": round(float(np.max(np.abs(buf))), 3)}
            print(f"[audio] {path.name}: {size} B, {buf.shape[1] / SR:.2f}s, rms={rms:.3f}")
    if args.only in ("sfx", "all"):
        bank = sfx_bank()
        for cue, fname in SFX_FILES.items():
            sig = bank[cue]
            path = OUT / fname
            size = write_mp3(sig, path, "64k", 1)
            manifest["sfx"][cue] = {"file": fname, "bytes": size, "seconds": round(len(sig) / SR, 3)}
            print(f"[audio] {fname}: {size} B, {len(sig) / SR:.2f}s")
        # 清掉 tilt 旧文件不会发生（目录独立）
    manifest["totalBytes"] = sum(v["bytes"] for v in manifest["bgm"].values()) + sum(v["bytes"] for v in manifest["sfx"].values())
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[audio] total={manifest['totalBytes']} B bgm={len(manifest['bgm'])} sfx={len(manifest['sfx'])}")


if __name__ == "__main__":
    main()