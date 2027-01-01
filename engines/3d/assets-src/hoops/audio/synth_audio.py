#!/usr/bin/env python3
"""hoops 程序化原创音频合成（numpy + ffmpeg），不使用任何模型 —— 版权归本项目，CC0。
输出到 apps/hoops/public/assets/audio/：3 首 BGM（街头霓虹 / 游乐园嘉年华 / 海滩日落）+ 19 个 SFX + sfx-manifest.json
用法：python assets-src/hoops/audio/synth_audio.py [--only bgm|sfx|all]
"""
from __future__ import annotations
import argparse, json, os, subprocess, tempfile, wave
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "apps" / "hoops" / "public" / "assets" / "audio"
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


def epiano(f, t, decay=0.5):
    return (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / (decay * 0.4)) + 0.08 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t / (decay * 0.25))) * np.minimum(1.0, t / 0.006) * np.exp(-t / decay)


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


def stereo_delay(buf, ms, g_lr=0.14, g_rl=0.1):
    delay = int(ms * 0.001 * SR)
    buf[1, delay:] += buf[0, :-delay] * g_lr
    buf[0, delay:] += buf[1, :-delay] * g_rl
    return buf


# --------------------------------------------------------------------------- BGM
def bgm_street_neon():
    """街头霓虹 · 都市夜场律动（108 BPM，4/4，8 小节 = 17.78s，无缝循环）"""
    bpm = 108.0
    beat = 60.0 / bpm
    bars = 8
    total = int(round(bars * 4 * beat * SR))
    loop = bars * 4 * beat
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(7101)
    roots = [41, 41, 46, 46, 48, 48, 44, 44]  # F, F, Bb, Bb, C, C, Ab, Ab（小调夜感）
    hook = [72, 75, 77, 75, 72, 70, 72, 75, 77, 79, 81, 79, 77, 75, 72, 70]
    for b in range(bars):
        t0 = b * 4 * beat
        r = roots[b]
        for k in range(8):
            tt = t0 + k * beat * 0.5
            # 八分音符低音 + 切分
            s = bass(midi(r + (12 if k in (2, 5) else 0)), taxis(0.24), 0.13) * 0.32
            add_circular(buf, s, int(tt * SR), 1.0)
            if k % 2 == 0:
                # 底鼓
                t = taxis(0.16); f = 130 * np.exp(-t / 0.04) + 46
                kick = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.07) * 0.42
                add_circular(buf, kick, int(tt * SR), 1.0)
            else:
                # 军鼓（噪声 + 短音体）
                n = rng.standard_normal(int(0.1 * SR)) * np.exp(-np.arange(int(0.1 * SR)) / (0.028 * SR)) * 0.19
                add_circular(buf, n, int(tt * SR), 1.0)
        for k in range(16):
            tt = t0 + k * beat * 0.25
            n = rng.standard_normal(int(0.03 * SR)) * np.exp(-np.arange(int(0.03 * SR)) / (0.008 * SR))
            hi = np.diff(n, prepend=0) * (0.09 if k % 2 else 0.05)
            add_circular(buf, hi, int(tt * SR), 1.0)
        for k in range(3):
            c = [0, 3, 7][k]
            pad = (np.sin(2 * np.pi * midi(r + 24 + c) * taxis(beat * 2)) * 0.04) * env_ad(taxis(beat * 2), 0.05, 0.55)
            add_circular(buf, pad, int((t0 + (0 if k == 0 else 2) * beat) * SR), 1.0)
    for i, n in enumerate(hook):
        t = i * beat * 0.5
        m = epiano(midi(n), taxis(0.42), 0.18) * 0.24
        add_circular(buf, m, int((t % loop) * SR), 1.0)
        if i % 4 == 2:
            add_circular(buf, bell(midi(n + 12), taxis(0.3), 0.12) * 0.09, int(((t + beat * 0.25) % loop) * SR), 1.0)
    stereo_delay(buf, 11, 0.15, 0.11)
    return normalize(buf, 0.8)


def bgm_park_carnival():
    """游乐园嘉年华 · 手风琴圆舞曲（132 BPM，3/4，12 小节 = 16.36s，无缝循环）"""
    bpm = 132.0
    beat = 60.0 / bpm
    bars = 12
    total = int(round(bars * 3 * beat * SR))
    loop = bars * 3 * beat
    buf = np.zeros((2, total), dtype=np.float64)
    roots = [48, 48, 53, 53, 55, 55, 48, 48, 53, 55, 48, 48]
    oom_notes = [72, 76, 79, 76, 74, 77, 81, 79, 72, 76, 79, 84, 83, 79, 76, 74, 77, 81, 84, 79, 76, 79, 76, 74, 72, 77, 81, 79, 76, 74, 72, 76, 74, 72, 74, 76]
    for b in range(bars):
        t0 = b * 3 * beat
        r = roots[b]
        # 蓬-恰-恰：第 1 拍低音，第 2/3 拍和弦
        add_circular(buf, bass(midi(r), taxis(0.4), 0.22) * 0.34, int(t0 * SR), 1.0)
        for k in (1, 2):
            for c in (0, 4, 7):
                add_circular(buf, marimba(midi(r + 12 + c), taxis(0.2), 0.07) * 0.1, int((t0 + k * beat) * SR), 1.0)
    for i, n in enumerate(oom_notes):
        t = i * beat * 0.5
        m = epiano(midi(n), taxis(0.3), 0.13) * 0.22 + marimba(midi(n), taxis(0.3), 0.1) * 0.12
        add_circular(buf, m, int((t % loop) * SR), 1.0)
    for k in range(bars):
        # 三角铁亮音
        tt = k * 3 * beat + beat
        add_circular(buf, bell(2637.0, taxis(0.12), 0.05) * 0.07, int((tt % loop) * SR), 1.0)
    stereo_delay(buf, 13, 0.14, 0.1)
    return normalize(buf, 0.8)


def bgm_beach_sunset():
    """海滩日落 · 慵懒 Lo-fi 海湾（92 BPM，4/4，8 小节 = 20.87s，无缝循环）"""
    bpm = 92.0
    beat = 60.0 / bpm
    bars = 8
    total = int(round(bars * 4 * beat * SR))
    loop = bars * 4 * beat
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(7103)
    roots = [50, 50, 55, 55, 48, 48, 57, 57]  # D, D, G, G, C, C, A, A
    chords_minor = [(0, 3, 7), (0, 3, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7)]
    melody = [74, 77, 81, 77, 79, 76, 74, 72, 74, 77, 81, 84, 81, 79, 77, 74, 76, 79, 83, 79, 81, 77, 76, 74]
    for b in range(bars):
        t0 = b * 4 * beat
        r = roots[b]
        for k in range(4):
            add_circular(buf, bass(midi(r + (12 if k == 2 else 0)), taxis(0.55), 0.3) * 0.3, int((t0 + k * beat) * SR), 1.0)
            if k in (0, 2):
                t = taxis(0.2); f = 95 * np.exp(-t / 0.05) + 42
                kick = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.09) * 0.34
                add_circular(buf, kick, int((t0 + k * beat) * SR), 1.0)
            if k in (1, 3):
                n = rng.standard_normal(int(0.14 * SR)) * np.exp(-np.arange(int(0.14 * SR)) / (0.045 * SR)) * 0.1
                add_circular(buf, n, int((t0 + k * beat) * SR), 1.0)
        c = chords_minor[b]
        for k in range(3):
            add_circular(buf, epiano(midi(r + 12 + c[k]), taxis(beat * 3), 0.8) * 0.09, int(t0 * SR), 1.0)
        for k in range(8):
            n = rng.standard_normal(int(0.04 * SR)) * np.exp(-np.arange(int(0.04 * SR)) / (0.01 * SR)) * 0.035
            add_circular(buf, n, int((t0 + (k + 0.5) * beat * 0.5) * SR), 1.0)
    for i, n in enumerate(melody):
        t = i * beat * 0.5
        add_circular(buf, epiano(midi(n), taxis(0.6), 0.24) * 0.22, int((t % loop) * SR), 1.0)
    stereo_delay(buf, 17, 0.16, 0.12)
    return normalize(buf, 0.8)


# --------------------------------------------------------------------------- SFX
def sfx_bank():
    rng = np.random.default_rng(7203)
    bank = {}

    def put(k, v):
        bank[k] = v

    def click(pitch=1.0, dur=0.07):
        t = taxis(dur)
        return (np.sin(2 * np.pi * 900 * pitch * t) * 0.5 + 0.4 * np.sin(2 * np.pi * 1800 * pitch * t)) * env_ad(t, 0.002, dur * 0.32)

    # ---- UI（9 个，与 whack3d 同名同义，方便底座复用）----
    put("ui.tap", click(1.0) * 0.5)
    put("ui.confirm", np.concatenate([click(1.0) * 0.4, np.zeros(int(0.03 * SR)), click(1.35) * 0.45]))
    put("ui.cancel", click(0.65, 0.11) * 0.5)
    put("ui.toggle", click(1.5, 0.05) * 0.4)
    put("ui.error", click(0.5, 0.16) * 0.5)
    put("ui.countdown", bell(880.0, taxis(0.16), 0.07) * 0.45)
    put("ui.go", bell(1568.0, taxis(0.34), 0.16) * 0.45)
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

    # ---- 游戏（10 个）----
    # 拍球落地：橡胶低频 + 短促噪声
    t = taxis(0.18)
    f = 240 * np.exp(-t / 0.045) + 85
    bounce = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.05) + 0.35 * rng.standard_normal(len(t)) * np.exp(-t / 0.01)
    put("game.bounce", bounce * 0.55)
    # 出手：短促上扬嗖声
    t = taxis(0.24)
    f = 320 * 2 ** (t / 0.16) + 180
    whoosh = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(t, 0.012, 0.09) * 0.36
    air = rng.standard_normal(len(t)) * np.exp(-t / 0.05) * 0.1
    put("game.shoot", (whoosh + air) * 0.9)
    # 空心入网：清脆"刷"网声 + 上行三音
    t = taxis(0.46)
    net_noise = rng.standard_normal(len(t)) * np.exp(-t / 0.07) * 0.28
    net_noise = np.convolve(net_noise, np.ones(24) / 24, mode="same")
    sig = net_noise.copy()
    for i, f in enumerate([1046.5, 1318.5, 1567.98]):
        st = 0.03 + i * 0.045; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.16) * env_ad(loc, 0.003, 0.4) * (t >= st) * 0.5
    put("game.swish", sig * 0.62)
    # 打板：木板"砰"闷响
    t = taxis(0.2)
    f = 190 * np.exp(-t / 0.04) + 70
    slap = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.05) + 0.5 * rng.standard_normal(len(t)) * np.exp(-t / 0.008)
    glass = np.sin(2 * np.pi * 1640 * t) * np.exp(-t / 0.03) * 0.18
    put("game.backboard", (slap + glass) * 0.5)
    # 打铁：金属筐"铛"
    t = taxis(0.34)
    rim = (np.sin(2 * np.pi * 620 * t) * np.exp(-t / 0.09) + 0.6 * np.sin(2 * np.pi * 1310 * t) * np.exp(-t / 0.06) + 0.35 * np.sin(2 * np.pi * 2090 * t) * np.exp(-t / 0.04)) * env_ad(t, 0.002, 0.2)
    rim += rng.standard_normal(len(t)) * np.exp(-t / 0.006) * 0.25
    put("game.rim", rim * 0.42)
    # 未进：下滑失望音
    t = taxis(0.32)
    f = 520 * np.exp(-t / 0.14) + 150
    put("game.miss", np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(t, 0.006, 0.13) * 0.36)
    # 连击升级：双音上行
    t = taxis(0.28); sig = np.zeros_like(t)
    for i, f in enumerate([1174.7, 1567.98]):
        st = i * 0.07; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.13) * env_ad(loc, 0.003, 0.25) * (t >= st)
    put("game.combo", sig * 0.42)
    # 金球：闪亮琶音
    t = taxis(0.72); sig = np.zeros_like(t)
    for i, f in enumerate([1318.5, 1661.2, 1975.5, 2637.0, 3135.96]):
        st = i * 0.05; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.22) * env_ad(loc, 0.003, 0.55) * (t >= st)
    put("game.golden", sig * 0.4)
    # 时间到：终场三连音
    t = taxis(0.95); sig = np.zeros_like(t)
    for i, f in enumerate([659.25, 523.25, 392.0]):
        st = i * 0.13; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.3) * env_ad(loc, 0.005, 0.75) * (t >= st)
    put("game.timeup", sig * 0.46)
    # 结算喝彩：上行琶音 + 掌声噪声
    t = taxis(1.15); sig = np.zeros_like(t)
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]):
        st = i * 0.06; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.32) * env_ad(loc, 0.004, 0.85) * (t >= st)
    clap = rng.standard_normal(len(t)) * np.exp(-t / 0.32) * 0.06
    put("game.level-clear", (sig + clap) * 0.42)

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
    "game.bounce": "sfx-game-bounce.mp3",
    "game.shoot": "sfx-game-shoot.mp3",
    "game.swish": "sfx-game-swish.mp3",
    "game.backboard": "sfx-game-backboard.mp3",
    "game.rim": "sfx-game-rim.mp3",
    "game.miss": "sfx-game-miss.mp3",
    "game.combo": "sfx-game-combo.mp3",
    "game.golden": "sfx-game-golden.mp3",
    "game.timeup": "sfx-game-timeup.mp3",
    "game.level-clear": "sfx-game-level-clear.mp3",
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
        for name, builder in (("bgm-street-neon", bgm_street_neon), ("bgm-park-carnival", bgm_park_carnival), ("bgm-beach-sunset", bgm_beach_sunset)):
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
    manifest["totalBytes"] = sum(v["bytes"] for v in manifest["bgm"].values()) + sum(v["bytes"] for v in manifest["sfx"].values())
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[audio] total={manifest['totalBytes']} B bgm={len(manifest['bgm'])} sfx={len(manifest['sfx'])}")


if __name__ == "__main__":
    main()