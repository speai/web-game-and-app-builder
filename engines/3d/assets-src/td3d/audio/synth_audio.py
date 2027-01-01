#!/usr/bin/env python3
"""td3d（立体塔防）程序化原创音频合成（numpy + ffmpeg），不使用任何模型 —— 版权归本项目，CC0-1.0。
输出：apps/td3d/public/assets/audio/ 3 首主题 BGM（翠风草原 / 霜峰雪原 / 熔心火山）+ 22 个 SFX + sfx-manifest.json
用法：python assets-src/td3d/audio/synth_audio.py [--only bgm|sfx|all]
"""
from __future__ import annotations
import argparse, json, os, subprocess, tempfile, wave
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "apps" / "td3d" / "public" / "assets" / "audio"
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
            w.setnchannels(channels); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", bitrate, "-ac", str(channels), str(path)], check=True)
    finally:
        os.unlink(tmp)
    return path.stat().st_size


def pluck(f, t, decay=0.16, bright=0.5):
    return (np.sin(2 * np.pi * f * t) + bright * 0.45 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / (decay * 0.45)) + bright * 0.2 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t / (decay * 0.28))) * np.minimum(1.0, t / 0.004) * np.exp(-t / decay)


def marimba(f, t, decay=0.22):
    return (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 4.0 * f * t) * np.exp(-t / 0.03)) * np.minimum(1.0, t / 0.003) * np.exp(-t / decay)


def bell(f, t, decay=0.45, bright=1.0):
    if np.isscalar(t):
        t = taxis(float(t))
    return (np.sin(2 * np.pi * f * t) + 0.34 * bright * np.sin(2 * np.pi * 2.01 * f * t) * np.exp(-t / (decay * 0.6)) + 0.18 * bright * np.sin(2 * np.pi * 3.02 * f * t) * np.exp(-t / (decay * 0.4))) * np.minimum(1.0, t / 0.004) * np.exp(-t / decay)


def pad(f, t, attack=0.3, release=0.9, detune=0.004):
    return (np.sin(2 * np.pi * f * t) + 0.7 * np.sin(2 * np.pi * f * (1 + detune) * t) + 0.7 * np.sin(2 * np.pi * f * (1 - detune) * t)) * np.minimum(1.0, t / attack) * np.exp(-t / release)


def bass(f, t, decay=0.28):
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) + 0.15 * np.sin(2 * np.pi * 3 * f * t)) * np.minimum(1.0, t / 0.006) * np.exp(-t / decay)


def kick(f0=120.0, f1=42.0, dur=0.28, decay=0.09):
    t = taxis(dur)
    f = f1 + (f0 - f1) * np.exp(-t / 0.035)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / decay)


def noise(rng, dur, decay=0.08, hp=False):
    t = taxis(dur)
    n = rng.standard_normal(len(t))
    if hp:
        n = np.diff(n, prepend=0.0)
    return n * np.exp(-t / decay)


def stereo_delay(buf, ms, g_lr=0.14, g_rl=0.1):
    delay = int(ms * 0.001 * SR)
    buf[1, delay:] += buf[0, :-delay] * g_lr
    buf[0, delay:] += buf[1, :-delay] * g_rl
    return buf


# --------------------------------------------------------------------------- BGM
def bgm_grass():
    """翠风序曲：明快奇幻冒险（108 BPM，4/4，8 小节 ≈ 17.8s，无缝循环）"""
    bpm = 108.0; beat = 60.0 / bpm; bars = 8
    total = int(round(bars * 4 * beat * SR)); loop = bars * 4 * beat
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(6201)
    roots = [48, 45, 41, 43, 48, 45, 41, 43]  # C Am F G C Am F G
    chords = [(0, 4, 7), (0, 3, 7), (0, 4, 7), (0, 4, 7)]
    melody = [72, 76, 79, 76, 72, 74, 76, 79, 81, 79, 76, 74, 72, 76, 79, 84, 81, 79, 76, 74, 72, 74, 76, 72, 74, 77, 81, 77, 76, 74, 72, 67]
    for b in range(bars):
        t0 = b * 4 * beat; r = roots[b]; ch = chords[b % len(chords)]
        add_circ(buf, bass(midi(r - 12), taxis(0.5), 0.26) * 0.32, int(t0 * SR))
        add_circ(buf, bass(midi(r - 12), taxis(0.5), 0.22) * 0.24, int((t0 + 2 * beat) * SR))
        for c in ch:
            add_circ(buf, pad(midi(r + c), taxis(4 * beat), 0.35, 1.6) * 0.055, int(t0 * SR))
        for eighth in range(8):
            n = r + 12 + ch[eighth % 3] + (12 if eighth % 4 == 3 else 0)
            add_circ(buf, marimba(midi(n), taxis(0.4), 0.16) * 0.1, int((t0 + eighth * beat * 0.5) * SR))
        for k in range(4):
            if k in (1, 3):
                add_circ(buf, noise(rng, 0.05, 0.022, hp=True) * 0.12, int((t0 + k * beat) * SR))
            if k == 0 or k == 2:
                add_circ(buf, kick(95, 48, 0.2, 0.06) * 0.16, int((t0 + k * beat) * SR))
    for i, n in enumerate(melody):
        t = i * beat * 0.5
        add_circ(buf, pluck(midi(n), taxis(0.45), 0.2, 0.7) * 0.16, int((t % loop) * SR))
        if i % 8 == 0:
            add_circ(buf, bell(midi(n + 12), taxis(0.7), 0.32) * 0.05, int((t % loop) * SR))
    stereo_delay(buf, 17, 0.13, 0.1)
    return norm(buf, 0.82)


def bgm_snow():
    """霜峰回响：空灵冰雪（84 BPM，4/4，8 小节 ≈ 22.9s，无缝循环）"""
    bpm = 84.0; beat = 60.0 / bpm; bars = 8
    total = int(round(bars * 4 * beat * SR)); loop = bars * 4 * beat
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(6202)
    roots = [50, 50, 46, 46, 53, 53, 48, 48]  # Dm Dm Bb Bb F F C C（D 小调）
    chords = [(0, 3, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7)]
    melody = [74, 77, 81, 86, 84, 81, 77, 74, 77, 81, 84, 81, 79, 77, 74, 72, 74, 77, 82, 84, 81, 79, 77, 74, 72, 74, 77, 79, 76, 74, 72, 69]
    for b in range(bars):
        t0 = b * 4 * beat; r = roots[b]; ch = chords[b % len(chords)]
        add_circ(buf, pad(midi(r - 12), taxis(4 * beat), 0.7, 2.2, 0.006) * 0.12, int(t0 * SR))
        add_circ(buf, bass(midi(r - 12), taxis(0.9), 0.5) * 0.18, int(t0 * SR))
        for c in ch:
            add_circ(buf, pad(midi(r + 12 + c), taxis(4 * beat), 0.9, 2.0, 0.005) * 0.055, int(t0 * SR))
        for spark in range(4):
            t_sp = (t0 + spark * beat + (0.5 if spark % 2 else 0) * beat * 0.5)
            n = r + 24 + ch[(spark + b) % 3] + (12 if (spark + b) % 3 == 0 else 0)
            add_circ(buf, bell(midi(n), taxis(0.9), 0.4, 0.8) * 0.06, int((t_sp % loop) * SR))
    for i, n in enumerate(melody):
        t = i * beat * 0.75
        add_circ(buf, bell(midi(n), taxis(1.1), 0.5, 0.9) * 0.17, int((t % loop) * SR))
    for _ in range(26):
        add_circ(buf, noise(rng, 0.09, 0.025, hp=True) * 0.018, int(rng.uniform(0, loop) * SR))
    stereo_delay(buf, 33, 0.2, 0.16)
    return norm(buf, 0.8)


def bgm_lava():
    """熔心战鼓：炽热战歌（122 BPM，4/4，8 小节 ≈ 15.7s，无缝循环）"""
    bpm = 122.0; beat = 60.0 / bpm; bars = 8
    total = int(round(bars * 4 * beat * SR)); loop = bars * 4 * beat
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(6203)
    roots = [40, 40, 43, 43, 38, 38, 41, 41]  # E E G G D D F F
    riff = [0, 0, 3, 5, 7, 5, 3, 0, 0, 3, 7, 10, 7, 5, 3, 0]
    for b in range(bars):
        t0 = b * 4 * beat; r = roots[b]
        for k in range(8):
            pat = [1.0, 0.25, 0.55, 0.3, 0.9, 0.25, 0.6, 0.4][k]
            add_circ(buf, kick(110, 38, 0.26, 0.08) * 0.32 * pat, int((t0 + k * beat * 0.5) * SR))
        for k in (1, 3):
            add_circ(buf, noise(rng, 0.22, 0.07) * 0.24, int((t0 + k * beat) * SR))
            add_circ(buf, kick(85, 45, 0.32, 0.13) * 0.2, int((t0 + k * beat) * SR))
        for k in range(16):
            n = r + riff[(k + b * 2) % len(riff)] - 12
            d = 0.16
            t = taxis(d)
            sig = np.tanh(2.6 * (np.sin(2 * np.pi * midi(n) * t) + 0.4 * np.sin(2 * np.pi * 2 * midi(n) * t))) * np.minimum(1.0, t / 0.006) * np.exp(-t / 0.12)
            add_circ(buf, sig * 0.16, int((t0 + k * beat * 0.25) * SR))
        for c in (0, 7):
            t = taxis(4 * beat)
            low = np.tanh(1.6 * np.sin(2 * np.pi * midi(r - 24 + c) * t)) * np.minimum(1.0, t / 0.5) * np.exp(-t / 3.0)
            add_circ(buf, low * 0.075, int(t0 * SR))
        # 号角高光
        for k in (0, 2):
            t = taxis(0.7)
            sig = np.tanh(1.8 * (np.sin(2 * np.pi * midi(r + 12) * t) + 0.5 * np.sin(2 * np.pi * midi(r + 19) * t))) * np.minimum(1.0, t / 0.04) * np.exp(-t / 0.35)
            add_circ(buf, sig * 0.09, int((t0 + k * beat * 1.5) * SR))
    stereo_delay(buf, 21, 0.12, 0.09)
    return norm(buf, 0.86)


# --------------------------------------------------------------------------- SFX
SFX_FILES = {
    "ui.tap": "sfx-ui-tap.mp3", "ui.confirm": "sfx-ui-confirm.mp3", "ui.cancel": "sfx-ui-cancel.mp3",
    "ui.toggle": "sfx-ui-toggle.mp3", "ui.error": "sfx-ui-error.mp3",
    "wave.start": "sfx-wave-start.mp3", "wave.clear": "sfx-wave-clear.mp3", "wave.boss": "sfx-wave-boss.mp3",
    "build": "sfx-build.mp3", "upgrade": "sfx-upgrade.mp3", "sell": "sfx-sell.mp3", "gold": "sfx-gold.mp3",
    "arrow": "sfx-arrow.mp3", "cannon": "sfx-cannon.mp3", "frost": "sfx-frost.mp3", "tesla": "sfx-tesla.mp3",
    "flame": "sfx-flame.mp3", "hit": "sfx-hit.mp3", "enemy.die": "sfx-enemy-die.mp3", "leak": "sfx-leak.mp3",
    "victory": "sfx-victory.mp3", "defeat": "sfx-defeat.mp3",
}


def sfx_bank():
    rng = np.random.default_rng(6301)
    bank = {}

    def seq(parts, dur):
        out = np.zeros(int(SR * dur))
        for start, sig, g in parts:
            i = int(start * SR)
            try:
                n = min(len(sig), len(out) - i)
            except TypeError:
                print("BAD SEQ PART", parts)
                raise
            if n > 0:
                out[i : i + n] += sig[:n] * g
        return out

    def tone(freq, dur, decay, wave_type="sin"):
        t = taxis(dur)
        ph = 2 * np.pi * freq * t
        w = np.sin(ph) if wave_type == "sin" else (np.sign(np.sin(ph)) * 0.6 + np.sin(ph) * 0.4)
        return w * np.minimum(1.0, t / 0.004) * np.exp(-t / decay)

    def slide(f0, f1, dur, decay):
        t = taxis(dur)
        f = f0 + (f1 - f0) * (t / dur)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1.0, t / 0.005) * np.exp(-t / decay)

    bank["ui.tap"] = tone(880, 0.12, 0.03) * 0.6
    bank["ui.confirm"] = seq([(0, tone(660, 0.16, 0.05), 0.55), (0.07, tone(990, 0.24, 0.07), 0.55)], 0.34)
    bank["ui.cancel"] = seq([(0, tone(520, 0.14, 0.05), 0.5), (0.06, tone(390, 0.2, 0.06), 0.5)], 0.3)
    bank["ui.toggle"] = tone(740, 0.09, 0.025) * 0.5
    bank["ui.error"] = seq([(0, tone(190, 0.16, 0.09, "sq"), 0.5), (0.12, tone(150, 0.22, 0.1, "sq"), 0.5)], 0.36)
    # 波次提示号角
    horn = lambda f, d: (np.sin(2 * np.pi * f * taxis(d)) + 0.45 * np.sin(2 * np.pi * 2 * f * taxis(d)) + 0.2 * np.sin(2 * np.pi * 3 * f * taxis(d))) * np.minimum(1.0, taxis(d) / 0.04) * np.exp(-taxis(d) / (d * 0.7))
    bank["wave.start"] = seq([(0, horn(392, 0.45), 0.5), (0.16, horn(523, 0.55), 0.5)], 0.75)
    bank["wave.clear"] = seq([(0, bell(784, 0.5, 0.25), 0.5), (0.1, bell(988, 0.5, 0.25), 0.45), (0.2, bell(1175, 0.6, 0.3), 0.45)], 0.85)
    bank["wave.boss"] = seq([(0, slide(110, 55, 0.9, 0.5), 0.7), (0.1, np.tanh(2 * np.sin(2 * np.pi * 65 * taxis(0.8))) * np.exp(-taxis(0.8) / 0.45), 0.4), (0.5, noise(rng, 0.4, 0.16), 0.2)], 1.05)
    # 建塔 / 升级 / 出售
    bank["build"] = seq([(0, slide(240, 120, 0.16, 0.07), 0.65), (0.02, noise(rng, 0.12, 0.035, hp=True), 0.4), (0.14, bell(920, 0.3, 0.09), 0.45)], 0.42)
    bank["upgrade"] = seq([(0, tone(523, 0.16, 0.06), 0.45), (0.07, tone(659, 0.16, 0.06), 0.45), (0.14, tone(784, 0.18, 0.065), 0.45), (0.21, bell(1047, 0.5, 0.14), 0.5)], 0.62)
    bank["sell"] = seq([(0, bell(1318, 0.2, 0.05), 0.45), (0.05, bell(1568, 0.28, 0.06), 0.45), (0.02, noise(rng, 0.1, 0.03, hp=True), 0.2)], 0.36)
    bank["gold"] = seq([(0, bell(1568, 0.22, 0.05), 0.4), (0.045, bell(2093, 0.34, 0.07), 0.36)], 0.34)
    # 五种塔开火
    bank["arrow"] = seq([(0, noise(rng, 0.14, 0.03, hp=True), 0.45), (0.0, slide(1900, 700, 0.16, 0.06), 0.45)], 0.2)
    bank["cannon"] = seq([(0, kick(150, 36, 0.5, 0.16), 0.9), (0.02, noise(rng, 0.35, 0.09), 0.55), (0.05, np.tanh(1.8 * np.sin(2 * np.pi * 52 * taxis(0.4))) * np.exp(-taxis(0.4) / 0.16), 0.4)], 0.6)
    bank["frost"] = seq([(0, slide(1600, 3200, 0.22, 0.1), 0.35), (0.03, noise(rng, 0.22, 0.07, hp=True), 0.25), (0.08, bell(2400, 0.35, 0.12), 0.32)], 0.42)
    bank["tesla"] = seq([(0, noise(rng, 0.22, 0.05, hp=True), 0.45), (0.02, np.tanh(3 * np.sin(2 * np.pi * 95 * taxis(0.2))) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 55 * taxis(0.2)))), 0.35), (0.08, slide(2400, 900, 0.22, 0.08), 0.35)], 0.36)
    bank["flame"] = seq([(0, noise(rng, 0.5, 0.2), 0.45), (0.02, slide(180, 90, 0.45, 0.22), 0.32)], 0.56)
    bank["hit"] = seq([(0, noise(rng, 0.09, 0.022, hp=True), 0.42), (0, tone(260, 0.08, 0.02), 0.3)], 0.12)
    bank["enemy.die"] = seq([(0, slide(680, 180, 0.24, 0.09), 0.5), (0.02, noise(rng, 0.2, 0.05), 0.35), (0.12, bell(700, 0.26, 0.08), 0.25)], 0.36)
    bank["leak"] = seq([(0, tone(170, 0.32, 0.14, "sq"), 0.55), (0.18, tone(120, 0.36, 0.16, "sq"), 0.55), (0.0, noise(rng, 0.3, 0.1), 0.3)], 0.62)
    bank["victory"] = seq([(0, horn(523, 0.4), 0.45), (0.16, horn(659, 0.4), 0.45), (0.32, horn(784, 0.5), 0.45), (0.5, bell(1047, 1.1, 0.5), 0.5), (0.62, bell(1319, 1.2, 0.5), 0.36), (0.74, bell(1568, 1.3, 0.55), 0.34)], 1.8)
    bank["defeat"] = seq([(0, horn(392, 0.55), 0.45), (0.24, horn(330, 0.55), 0.45), (0.48, horn(262, 0.95), 0.48), (0.48, kick(90, 40, 0.6, 0.22), 0.4)], 1.55)
    return {k: norm(v, 0.82) for k, v in bank.items()}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["bgm", "sfx", "all"], default="all")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    manifest_path = HERE / "sfx-manifest.json"
    manifest = {"source": "procedural synthesis (numpy), self-authored original audio, no ML model used", "license": "CC0-1.0", "sampleRate": SR, "bgm": {}, "sfx": {}}
    if args.only in ("bgm", "all"):
        for name, builder in (("bgm-grass", bgm_grass), ("bgm-snow", bgm_snow), ("bgm-lava", bgm_lava)):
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