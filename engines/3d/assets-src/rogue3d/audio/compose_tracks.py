#!/usr/bin/env python3
"""rogue3d（迷你肉鸽 · Rogue Cubes）程序化原创音乐 / 音效生成（numpy + ffmpeg），不用任何模型 —— 版权归本项目，CC0-1.0。
产出：3 首可循环的主题 BGM（地牢战鼓 104 BPM / 冰窖晶铃 88 BPM / 图书馆秘典 96 BPM）+ 16 个语义音效 cue，
写到 apps/rogue3d/public/assets/audio/ 与 sfx-manifest.json。
用法：python assets-src/rogue3d/audio/compose_tracks.py
"""
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "apps" / "rogue3d" / "public" / "assets" / "audio"
OUT.mkdir(parents=True, exist_ok=True)
RNG = np.random.default_rng(20261230)


def t_axis(dur: float) -> np.ndarray:
    return np.arange(int(SR * dur), dtype=np.float64) / SR


def midi(n: float) -> float:
    return 440.0 * 2 ** ((n - 69) / 12)


def norm(buf, peak=0.86):
    m = float(np.max(np.abs(buf)))
    return buf * (peak / m) if m > 1e-9 else buf


def add(buf: np.ndarray, sig: np.ndarray, t0: float, gain: float = 1.0, pan: float = 0.0):
    i = int(round(t0 * SR))
    if i >= len(buf) or i < 0:
        return
    n = min(len(sig), len(buf) - i)
    gl = gain * (1.0 - 0.5 * max(0.0, pan))
    gr = gain * (1.0 - 0.5 * max(0.0, -pan))
    buf[i : i + n, 0] += sig[:n] * gl
    buf[i : i + n, 1] += sig[:n] * gr


def env_ad(t: np.ndarray, attack: float, decay: float) -> np.ndarray:
    return np.clip(t / max(attack, 1e-4), 0.0, 1.0) * np.exp(-t * decay)


def saw(freq, dur, detune=0.0):
    t = t_axis(dur)
    out = np.zeros_like(t)
    for h in range(1, 9):
        out += np.sin(2 * np.pi * freq * h * (1 + detune * (h % 2)) * t) / h
    return out * 0.6


def square(freq, dur, duty=0.5):
    t = t_axis(dur)
    return np.tanh(np.sin(2 * np.pi * freq * t) * 2.2) * 0.55


def kick(dur=0.32, f0=150.0, f1=46.0):
    t = t_axis(dur)
    f = f1 + (f0 - f1) * np.exp(-t * 26)
    phase = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(phase) * np.exp(-t * 11) * 0.95


def snare(dur=0.24, seed=1):
    r = np.random.default_rng(seed)
    t = t_axis(dur)
    noise = r.standard_normal(len(t)) * np.exp(-t * 26) * 0.55
    tone = np.sin(2 * np.pi * 196 * t) * np.exp(-t * 30) * 0.5
    return noise + tone


def hat(dur=0.07, seed=2):
    r = np.random.default_rng(seed)
    t = t_axis(dur)
    n = r.standard_normal(len(t)) * np.exp(-t * 80)
    n = np.diff(n, prepend=0.0)
    return n * 0.5


def pluck(freq, dur=0.4, decay=7.0, waves="saw"):
    t = t_axis(dur)
    s = saw(freq, dur) if waves == "saw" else square(freq, dur)
    return s * env_ad(t, 0.006, decay)


def bell(freq, dur=0.9, decay=4.0):
    t = t_axis(dur)
    mod = np.sin(2 * np.pi * freq * 2.02 * t) * 1.8 * np.exp(-t * 5)
    s = np.sin(2 * np.pi * freq * t + mod)
    return s * env_ad(t, 0.004, decay)


def pad(freqs, dur, attack=0.25, release=0.5):
    t = t_axis(dur)
    s = np.zeros_like(t)
    for f in freqs:
        s += np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 2 * t + 0.2)
    e = np.clip(t / attack, 0, 1) * np.clip((dur - t) / release, 0, 1)
    return s * e / max(1, len(freqs))


def write_mp3(name: str, buf: np.ndarray, bitrate="128k"):
    buf = norm(buf, 0.88)
    pcm = np.clip(buf, -1, 1)
    stereo = np.stack([pcm[:, 0], pcm[:, 1]], axis=1)
    pcm16 = (stereo * 32767).astype(np.int16)
    out = OUT / name
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = tf.name
    with wave.open(wav_path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm16.tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, "-codec:a", "libmp3lame", "-b:a", bitrate, str(out)], check=True)
    Path(wav_path).unlink(missing_ok=True)
    rms = float(np.sqrt(np.mean(buf ** 2)))
    return {"file": name, "bytes": out.stat().st_size, "seconds": round(len(buf) / SR, 3), "rms": round(rms, 4), "peak": round(float(np.max(np.abs(buf))), 3)}


def render_song(name, bpm, bars, seed, style):
    r = np.random.default_rng(seed)
    beat = 60.0 / bpm
    bar = beat * 4
    total = bar * bars
    buf = np.zeros((int(total * SR), 2))
    if style == "dungeon":
        # 地牢：D 小调冒险进行曲，大号低音 + 铜管主旋律 + 战鼓
        chords = [[50, 53, 57, 62], [46, 50, 53, 58], [43, 46, 50, 55], [45, 49, 52, 57]]
        lead_scale = [62, 65, 69, 72, 74, 77, 81]
        bass_prog = [38, 34, 31, 33]
    elif style == "ice":
        # 冰窖：F# 小调晶铃与霜雾 pad，空灵稀疏
        chords = [[54, 57, 61, 66], [50, 54, 57, 62], [47, 50, 54, 59], [49, 53, 56, 61]]
        lead_scale = [66, 69, 73, 78, 81, 85]
        bass_prog = [30, 26, 23, 25]
    else:
        # 图书馆：A 小调秘典拨弦，羽管键琴琶音 + 钟琴
        chords = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]]
        lead_scale = [69, 72, 76, 79, 81, 84]
        bass_prog = [33, 29, 31, 28]
    notes = 0
    for b in range(bars):
        t0 = b * bar
        ci = b % 4
        chord = chords[ci]
        add(buf, pad([midi(n) for n in chord], bar * 1.03, 0.22, 0.4), t0, 0.2)
        root = bass_prog[ci]
        if style == "dungeon":
            for k in range(4):
                add(buf, pluck(midi(root), beat * 0.6, 6.0, "saw"), t0 + k * beat, 0.4)
                if k % 2 == 0:
                    add(buf, kick(0.26, 140, 48), t0 + k * beat, 0.62)
                else:
                    add(buf, snare(0.18, seed + b * 4 + k), t0 + k * beat, 0.4)
                add(buf, hat(0.05, seed + b * 4 + k), t0 + k * beat + beat / 2, 0.2, pan=0.24)
            for k in range(8):
                n = lead_scale[int(r.integers(0, len(lead_scale)))]
                add(buf, pluck(midi(n), 0.3, 8.0, "square"), t0 + k * beat / 2, 0.3, pan=-0.2 if k % 2 else 0.2)
                notes += 1
        elif style == "ice":
            for k in range(2):
                add(buf, kick(0.46, 80, 36), t0 + k * beat * 2, 0.42 if k == 0 else 0.3)
            for k in range(4):
                add(buf, bell(midi(lead_scale[int(r.integers(0, len(lead_scale)))] + 12), 1.5, 3.0), t0 + k * beat, 0.34, pan=-0.25 if k % 2 else 0.25)
                notes += 1
            for k in range(4):
                add(buf, pluck(midi(root + 12), beat * 0.9, 3.0, "saw"), t0 + k * beat, 0.24)
            for k in range(8):
                add(buf, hat(0.05, seed + b * 8 + k), t0 + k * beat / 2, 0.12, pan=0.3 if k % 2 else -0.3)
        else:
            for k in range(4):
                add(buf, pluck(midi(root + (12 if k == 2 else 0)), beat * 0.85, 4.2, "square"), t0 + k * beat, 0.28)
            for k in range(6):
                n = lead_scale[int(r.integers(0, len(lead_scale)))]
                add(buf, pluck(midi(n), 0.32, 8.5, "saw"), t0 + k * beat * 2 / 3, 0.3, pan=-0.22 if k % 2 else 0.22)
                notes += 1
            for k in range(4):
                add(buf, bell(midi(lead_scale[(b + k) % len(lead_scale)] + 12), 0.9, 5.0), t0 + k * beat, 0.18)
        if b % 8 == 7:
            add(buf, bell(midi(lead_scale[-1] + 12), 1.2, 3.2), t0 + bar - beat * 0.5, 0.32)
    meta = write_mp3(name, buf)
    meta.update({"bpm": bpm, "bars": bars, "notes": notes})
    return meta


def noise(dur, seed=3, k=12):
    r = np.random.default_rng(seed)
    n = r.standard_normal(int(SR * dur))
    for _ in range(k):
        n = 0.5 * (n + np.roll(n, 1))
    return n * 0.35


def sfx_bank():
    bank = {}

    def put(cue, sig, peak=0.8):
        sig = norm(sig, peak)
        tmp = Path(tempfile.mkdtemp()) / f"{cue}.wav"
        pcm = (np.clip(sig, -1, 1) * 32767).astype(np.int16)
        with wave.open(str(tmp), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        out = OUT / f"sfx-{cue}.mp3"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-codec:a", "libmp3lame", "-b:a", "128k", str(out)], check=True)
        tmp.unlink(missing_ok=True)
        bank[cue] = {"file": f"sfx-{cue}.mp3", "bytes": out.stat().st_size, "seconds": round(len(sig) / SR, 2)}
        return cue

    # 1. step：短促脚步
    t = t_axis(0.14)
    put("step", np.sin(2 * np.pi * 90 * t) * np.exp(-t * 26) * 0.9 + noise(0.14, 11)[: len(t)] * 0.25, 0.55)
    # 2. hit：近战命中
    h = np.zeros(int(SR * 0.26))
    bb = kick(0.16, 220, 90)
    h[: len(bb)] += bb[: len(h)]
    nz = noise(0.14, 12)[: int(SR * 0.12)]
    h[: len(nz)] += nz * 0.5
    put("hit", h, 0.78)
    # 3. crit：暴击
    c = np.zeros(int(SR * 0.42))
    hh = kick(0.2, 260, 80)
    c[: len(hh)] += hh
    for i, n in enumerate([1318.51, 1760.0]):
        b = bell(n, 0.3, 14)
        idx = int(i * 0.035 * SR)
        seg = min(len(b), len(c) - idx)
        c[idx : idx + seg] += b[:seg] * 0.6
    put("crit", c, 0.9)
    # 4. hurt：主角受伤
    t = t_axis(0.36)
    f = 140 - 55 * t / 0.36
    ph = 2 * np.pi * np.cumsum(f) / SR
    hurt = (np.tanh(np.sin(ph) * 2.2) * 0.55 + noise(0.36, 13)[: len(t)] * 0.35) * np.exp(-t * 8)
    put("hurt", hurt, 0.8)
    # 5. shield：护盾展开
    sh = np.zeros(int(SR * 0.6))
    for i, n in enumerate([196, 293.66, 392, 587.33]):
        s = bell(n, 0.5, 6)
        idx = int(i * 0.06 * SR)
        seg = min(len(s), len(sh) - idx)
        sh[idx : idx + seg] += s[:seg] * 0.5
    put("shield", sh, 0.74)
    # 6. nova：星爆冲击（宽频爆裂 + 上行铃）
    nv = np.zeros(int(SR * 0.9))
    kk = kick(0.5, 180, 38)
    nv[: len(kk)] += kk * 0.85
    nz = noise(0.55, 14)
    nv[: len(nz)] += nz * 0.4
    for i, n in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.51]):
        b = bell(n, 0.4, 7)
        idx = int(i * 0.05 * SR)
        seg = min(len(b), len(nv) - idx)
        nv[idx : idx + seg] += b[:seg] * 0.5
    put("nova", nv, 0.9)
    # 7. whirl：回旋斩（金属扫切）
    wh = np.zeros(int(SR * 0.48))
    for i in range(3):
        nz = noise(0.16, 20 + i)[: int(SR * 0.14)]
        idx = int(i * 0.11 * SR)
        wh[idx : idx + len(nz)] += nz * (0.45 - i * 0.08)
        b = bell(880 + i * 220, 0.16, 18)
        seg = min(len(b), len(wh) - idx)
        wh[idx : idx + seg] += b[:seg] * 0.32
    put("whirl", wh, 0.82)
    # 8. guard：圣盾术
    gd = np.zeros(int(SR * 0.85))
    for i, n in enumerate([261.63, 329.63, 392, 523.25, 659.25]):
        b = bell(n, 0.7, 4.2)
        idx = int(i * 0.07 * SR)
        seg = min(len(b), len(gd) - idx)
        gd[idx : idx + seg] += b[:seg] * 0.5
    put("guard", gd, 0.76)
    # 9. kill：击杀碎裂 + 金币
    kl = np.zeros(int(SR * 0.45))
    cr = noise(0.2, 25)[: int(SR * 0.18)]
    kl[: len(cr)] += cr * 0.6
    b1 = bell(1046.5, 0.28, 12)
    idx = int(0.06 * SR)
    seg = min(len(b1), len(kl) - idx)
    kl[idx : idx + seg] += b1[:seg] * 0.55
    put("kill", kl, 0.8)
    # 10. coin：金币入袋
    co = np.zeros(int(SR * 0.36))
    for i, n in enumerate([1318.51, 1760.0]):
        b = bell(n, 0.24, 14)
        idx = int(i * 0.055 * SR)
        seg = min(len(b), len(co) - idx)
        co[idx : idx + seg] += b[:seg] * 0.65
    put("coin", co, 0.72)
    # 11. clear：清层小号角
    cl = np.zeros(int(SR * 1.0))
    for i, n in enumerate([392, 493.88, 587.33, 783.99]):
        s = pluck(n, 0.42, 5.0, "saw")
        idx = int(i * 0.09 * SR)
        seg = min(len(s), len(cl) - idx)
        cl[idx : idx + seg] += s[:seg] * 0.55
    put("clear", cl, 0.82)
    # 12. portal：传送门涡流
    po = np.zeros(int(SR * 1.1))
    t = t_axis(1.1)
    f = 90 + 220 * (t / 1.1) ** 2
    ph = 2 * np.pi * np.cumsum(f) / SR
    po += np.sin(ph) * 0.4 * np.sin(np.pi * t / 1.1)
    for i, n in enumerate([783.99, 1046.5, 1318.51]):
        b = bell(n, 0.5, 4.5)
        idx = int((0.35 + i * 0.12) * SR)
        seg = min(len(b), len(po) - idx)
        po[idx : idx + seg] += b[:seg] * 0.42
    put("portal", po, 0.78)
    # 13. blessing：祝福三选一降临
    bl = np.zeros(int(SR * 1.1))
    for i, n in enumerate([523.25, 659.25, 783.99, 1046.5]):
        s = bell(n, 0.8, 3.6)
        idx = int(i * 0.08 * SR)
        seg = min(len(s), len(bl) - idx)
        bl[idx : idx + seg] += s[:seg] * 0.52
    put("blessing", bl, 0.8)
    # 14. select：确认/点按
    put("select", bell(880, 0.12, 22) * 0.95, 0.62)
    # 15. win：胜利凯歌
    win = np.zeros(int(SR * 2.2))
    for i, n in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]):
        s = bell(n, 1.2, 3.0)
        idx = int(i * 0.09 * SR)
        seg = min(len(s), len(win) - idx)
        win[idx : idx + seg] += s[:seg] * 0.62
    put("win", win, 0.86)
    # 16. lose：失败下行
    lose = np.zeros(int(SR * 1.7))
    for i, n in enumerate([440, 392, 329.63, 261.63]):
        s = pluck(n, 0.45, 4.5, "square") * 0.75
        idx = int(i * 0.2 * SR)
        seg = min(len(s), len(lose) - idx)
        lose[idx : idx + seg] += s[:seg]
    put("lose", lose, 0.78)
    return bank


def main():
    bgm = {}
    for key, bpm, bars, seed, style in (
        ("bgm-dungeon-march", 104, 16, 71, "dungeon"),
        ("bgm-ice-chimes", 88, 16, 82, "ice"),
        ("bgm-library-secrets", 96, 16, 93, "library"),
    ):
        meta = render_song(f"{key}.mp3", bpm, bars, seed, style)
        bgm[key] = meta
        print(f"[audio] {key}: {meta['seconds']}s {meta['bytes']} B")
    sfx = sfx_bank()
    for cue, meta in sfx.items():
        print(f"[audio] sfx-{cue}: {meta['seconds']}s {meta['bytes']} B")
    total = sum(m["bytes"] for m in bgm.values()) + sum(m["bytes"] for m in sfx.values())
    manifest = {
        "bgm": bgm,
        "sfx": sfx,
        "source": "procedural synthesis (numpy additive / FM / filtered noise), self-authored original music & sfx, no ML model used",
        "license": "CC0-1.0",
        "sampleRate": SR,
        "totalBytes": total,
    }
    (OUT / "sfx-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[audio] manifest -> {OUT / 'sfx-manifest.json'} bgm={len(bgm)} sfx={len(sfx)} total={total} B ({total / 1048576:.2f} MB)")


if __name__ == "__main__":
    main()
