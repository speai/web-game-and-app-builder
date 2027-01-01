#!/usr/bin/env python3
"""escape-room 程序化原创音频合成（numpy + ffmpeg），不使用任何模型 —— 版权归本项目，CC0。
输出到 apps/escape-room/public/assets/audio/：3 首 BGM（书房 / 实验室 / 船舱）+ 25 个 SFX + sfx-manifest.json
用法：python assets-src/escape-room/audio/synth_audio.py [--only bgm|sfx|all]
"""
from __future__ import annotations
import argparse, json, os, subprocess, tempfile, wave
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "apps" / "escape-room" / "public" / "assets" / "audio"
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


def musicbox(f, t, decay=0.32):
    return (np.sin(2 * np.pi * f * t) + 0.28 * np.sin(2 * np.pi * 2.01 * f * t) * np.exp(-t / (decay * 0.4)) + 0.12 * np.sin(2 * np.pi * 4.02 * f * t) * np.exp(-t / (decay * 0.2))) * np.minimum(1.0, t / 0.004) * np.exp(-t / decay)


def pad(f, t, attack=0.25, release=0.6, detune=0.004):
    a = np.minimum(1.0, t / attack)
    r = np.exp(-t / release)
    return (np.sin(2 * np.pi * f * t) + np.sin(2 * np.pi * f * (1 + detune) * t) * 0.7 + np.sin(2 * np.pi * f * (1 - detune) * t) * 0.7) * a * r


def pluck(f, t, decay=0.14):
    return (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / (decay * 0.4)) + 0.2 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t / (decay * 0.25))) * np.minimum(1.0, t / 0.005) * np.exp(-t / decay)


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


def stereo_delay(buf, ms, g_lr=0.14, g_rl=0.1):
    delay = int(ms * 0.001 * SR)
    buf[1, delay:] += buf[0, :-delay] * g_lr
    buf[0, delay:] += buf[1, :-delay] * g_rl
    return buf


# --------------------------------------------------------------------------- BGM
def bgm_study():
    """书房烛夜 · 神秘八音盒华尔兹（72 BPM，3/4，10 小节 = 25.0s，无缝循环）"""
    bpm = 72.0
    beat = 60.0 / bpm
    bars = 10
    total = int(round(bars * 3 * beat * SR))
    loop = bars * 3 * beat
    buf = np.zeros((2, total), dtype=np.float64)
    roots = [45, 45, 50, 50, 52, 52, 41, 41, 48, 48]  # Am Am Dm Dm Em Em F F C C（小调悬疑）
    chords = [(0, 3, 7), (0, 3, 7), (0, 3, 7), (0, 3, 7), (0, 3, 7), (0, 3, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7), (0, 4, 7)]
    melody = [76, 79, 84, 83, 79, 76, 77, 81, 86, 84, 81, 77, 76, 79, 83, 81, 79, 76, 74, 72, 76, 79, 81, 79, 76, 72, 74, 76, 79, 76, 72, 69]
    for b in range(bars):
        t0 = b * 3 * beat
        r = roots[b]
        add_circular(buf, bass(midi(r), taxis(0.7), 0.34) * 0.3, int(t0 * SR), 1.0)
        for k in (1, 2):
            for c in chords[b]:
                add_circular(buf, pad(midi(r + 12 + c), taxis(0.9), 0.1, 0.5) * 0.06, int((t0 + k * beat) * SR), 1.0)
        # 低音区持续和声铺底
        for c in chords[b]:
            add_circular(buf, pad(midi(r + c), taxis(3 * beat), 0.4, 1.2) * 0.07, int(t0 * SR), 1.0)
    for i, n in enumerate(melody):
        t = i * beat * 0.75
        m = musicbox(midi(n), taxis(0.75), 0.34) * 0.22
        add_circular(buf, m, int((t % loop) * SR), 1.0)
        if i % 6 == 3:
            add_circular(buf, bell(midi(n + 12), taxis(0.5), 0.24) * 0.06, int(((t + beat * 0.5) % loop) * SR), 1.0)
    # 壁炉轻微噼啪与老座钟滴答
    rng = np.random.default_rng(8101)
    for k in range(bars * 3):
        t_click = k * beat
        tick = np.zeros(int(0.02 * SR))
        tick[0] = 1.0
        tick = np.convolve(rng.standard_normal(int(0.02 * SR)), np.exp(-np.arange(int(0.02 * SR)) / (50.0)), mode="same") * 0.015
        add_circular(buf, tick, int((t_click % loop) * SR), 1.0)
    stereo_delay(buf, 19, 0.16, 0.12)
    return normalize(buf, 0.8)


def bgm_lab():
    """实验室 · 量子脉冲合成器（104 BPM，4/4，8 小节 = 18.46s，无缝循环）"""
    bpm = 104.0
    beat = 60.0 / bpm
    bars = 8
    total = int(round(bars * 4 * beat * SR))
    loop = bars * 4 * beat
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(8102)
    roots = [38, 38, 41, 41, 43, 43, 36, 36]  # Dm Dm Fm Fm Gm Gm Cm Cm
    hook = [74, 77, 81, 77, 79, 76, 74, 72, 74, 77, 81, 84, 81, 79, 77, 74]
    for b in range(bars):
        t0 = b * 4 * beat
        r = roots[b]
        for k in range(8):
            tt = t0 + k * beat * 0.5
            s = bass(midi(r + (12 if k in (0, 3, 6) else 0)), taxis(0.22), 0.11) * 0.32
            add_circular(buf, s, int(tt * SR), 1.0)
            if k % 2 == 0:
                t = taxis(0.16); f = 150 * np.exp(-t / 0.035) + 48
                kick = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.06) * 0.4
                add_circular(buf, kick, int(tt * SR), 1.0)
            else:
                n = rng.standard_normal(int(0.06 * SR)) * np.exp(-np.arange(int(0.06 * SR)) / (0.016 * SR)) * 0.16
                add_circular(buf, n, int(tt * SR), 1.0)
        for k in range(16):
            tt = t0 + k * beat * 0.25
            n = rng.standard_normal(int(0.025 * SR)) * np.exp(-np.arange(int(0.025 * SR)) / (0.006 * SR))
            hi = np.diff(n, prepend=0) * (0.07 if k % 2 else 0.04)
            add_circular(buf, hi, int(tt * SR), 1.0)
        # 反应堆低频嗡鸣与冷色长音
        for c in (0, 7):
            add_circular(buf, pad(midi(r + 24 + c), taxis(4 * beat), 0.5, 1.6, 0.006) * 0.07, int(t0 * SR), 1.0)
        add_circular(buf, pad(midi(r - 12), taxis(4 * beat), 0.8, 2.0, 0.002) * 0.12, int(t0 * SR), 1.0)
    for i, n in enumerate(hook):
        t = i * beat * 0.5
        m = pluck(midi(n), taxis(0.36), 0.14) * 0.2
        add_circular(buf, m, int((t % loop) * SR), 1.0)
        if i % 4 == 2:
            add_circular(buf, bell(midi(n + 12), taxis(0.28), 0.1) * 0.08, int(((t + beat * 0.25) % loop) * SR), 1.0)
    stereo_delay(buf, 9, 0.15, 0.1)
    return normalize(buf, 0.8)


def bgm_cabin():
    """船舱 · 海浪低音提琴与雾号摇篮曲（76 BPM，4/4，8 小节 = 25.26s，无缝循环）"""
    bpm = 76.0
    beat = 60.0 / bpm
    bars = 8
    total = int(round(bars * 4 * beat * SR))
    loop = bars * 4 * beat
    buf = np.zeros((2, total), dtype=np.float64)
    rng = np.random.default_rng(8103)
    roots = [43, 43, 48, 48, 50, 50, 45, 45]  # Gm Gm C C D D Am Am（海雾小调）
    melody = [70, 74, 79, 77, 74, 70, 72, 74, 77, 74, 72, 70, 69, 70, 74, 72, 70, 67, 70, 74, 77, 76, 74, 72]
    for b in range(bars):
        t0 = b * 4 * beat
        r = roots[b]
        for k in range(4):
            if k in (0, 2):
                add_circular(buf, bass(midi(r + 12), taxis(0.9), 0.45) * 0.3, int((t0 + k * beat) * SR), 1.0)
            for c in (0, 3, 7):
                add_circular(buf, pad(midi(r + 12 + c), taxis(2 * beat), 0.35, 0.9, 0.005) * 0.05, int((t0 + k * beat) * SR), 1.0)
        # 海浪：半句一次带通扫动噪声
        for half in (0, 2):
            dur = 2 * beat
            t = taxis(dur)
            wave_n = rng.standard_normal(len(t))
            wave_n = np.convolve(wave_n, np.ones(64) / 64, mode="same")
            swell = np.sin(np.pi * t / dur) ** 2 * 0.09
            add_circular(buf, wave_n * swell, int((t0 + half * beat) * SR), 1.0)
    for i, n in enumerate(melody):
        t = i * beat * 0.667
        m = musicbox(midi(n), taxis(0.7), 0.36) * 0.17 + pad(midi(n), taxis(0.7), 0.05, 0.3) * 0.08
        add_circular(buf, m, int((t % loop) * SR), 1.0)
    # 远处雾号（每 4 小节一次低音）
    for b in (0, 4):
        t = taxis(2.2)
        horn = (np.sin(2 * np.pi * 98 * t) + 0.5 * np.sin(2 * np.pi * 196 * t) + 0.25 * np.sin(2 * np.pi * 294 * t)) * env_ad(t, 0.35, 0.9) * 0.08
        add_circular(buf, horn, int((b * 4 * beat) * SR), 1.0)
    stereo_delay(buf, 21, 0.16, 0.12)
    return normalize(buf, 0.8)


# --------------------------------------------------------------------------- SFX
def sfx_bank():
    rng = np.random.default_rng(8203)
    bank = {}

    def put(k, v):
        bank[k] = v

    def click(pitch=1.0, dur=0.07):
        t = taxis(dur)
        return (np.sin(2 * np.pi * 900 * pitch * t) * 0.5 + 0.4 * np.sin(2 * np.pi * 1800 * pitch * t)) * env_ad(t, 0.002, dur * 0.32)

    def tone(f, dur, decay=0.2):
        return bell(f, taxis(dur), decay)

    # ---- UI（9 个，与 hoops/whack3d 同名同义，方便底座复用）----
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

    # ---- 密室（16 个）----
    # 发现线索：纸张翻动 + 清脆提示音
    t = taxis(0.6); paper = rng.standard_normal(len(t)) * np.exp(-t / 0.05) * 0.16
    paper = np.convolve(paper, np.ones(10) / 10, mode="same")
    sig = paper.copy()
    for i, f in enumerate([1046.5, 1318.5, 1567.98]):
        st = 0.05 + i * 0.06; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.22) * env_ad(loc, 0.003, 0.45) * (t >= st) * 0.55
    put("game.clue", sig * 0.55)
    # 拾取道具：上行轻拨 + 金属小亮音
    t = taxis(0.34); sig = np.zeros_like(t)
    f = 520 * 2 ** (t / 0.12)
    sig += np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(t, 0.005, 0.08) * 0.34
    for i, fr in enumerate([1318.5, 1760.0]):
        st = i * 0.05; loc = np.maximum(0.0, t - st)
        sig += bell(fr, loc, 0.14) * env_ad(loc, 0.002, 0.25) * (t >= st) * 0.4
    put("game.pickup", sig * 0.62)
    # 使用道具：机械卡扣 + 下行确认两音
    t = taxis(0.5); thunk = np.sin(2 * np.pi * 140 * t) * np.exp(-t / 0.05) * 0.5 + rng.standard_normal(len(t)) * np.exp(-t / 0.01) * 0.12
    sig = thunk.copy()
    for i, f in enumerate([659.25, 880.0]):
        st = 0.09 + i * 0.07; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.16) * env_ad(loc, 0.003, 0.35) * (t >= st) * 0.45
    put("game.use", sig * 0.55)
    # 拨动机关：金属棘轮短响
    t = taxis(0.26)
    f = 210 * np.exp(-t / 0.03) + 80
    lever = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.045) * 0.5
    lever += np.sin(2 * np.pi * 1420 * t) * np.exp(-t / 0.02) * 0.22 + rng.standard_normal(len(t)) * np.exp(-t / 0.006) * 0.2
    put("game.switch", lever * 0.55)
    # 机关顺序错误：沉闷双低音
    t = taxis(0.45); sig = np.zeros_like(t)
    for st, f in ((0.0, 146.83), (0.13, 110.0)):
        loc = np.maximum(0.0, t - st)
        sig += (np.sin(2 * np.pi * f * loc) + 0.4 * np.sin(2 * np.pi * 2 * f * loc)) * env_ad(loc, 0.005, 0.12) * (t >= st) * 0.5
    put("game.switch-wrong", sig * 0.58)
    # 机关全部解开：上行五音 + 齿轮咔哒
    t = taxis(0.95); sig = np.zeros_like(t)
    for i, f in enumerate([783.99, 880.0, 1046.5, 1174.7, 1567.98]):
        st = i * 0.06; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.28) * env_ad(loc, 0.003, 0.65) * (t >= st) * 0.5
    sig += np.sin(2 * np.pi * 120 * t) * np.exp(-t / 0.04) * 0.3
    put("game.switch-solved", sig * 0.5)
    # 密码盘拨动：一格咔嗒
    t = taxis(0.07)
    put("game.dial-tick", (np.sin(2 * np.pi * 1480 * t) * 0.4 + rng.standard_normal(len(t)) * np.exp(-t / 0.004) * 0.3) * np.exp(-t / 0.012) * 0.7)
    # 密码正确：三连上行 + 锁舌弹开
    t = taxis(0.85); sig = np.zeros_like(t)
    for i, f in enumerate([1046.5, 1318.5, 1567.98, 2093.0]):
        st = i * 0.06; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.24) * env_ad(loc, 0.002, 0.55) * (t >= st) * 0.46
    lat = np.sin(2 * np.pi * 220 * t) * np.exp(-t / 0.025) * 0.5
    put("game.dial-ok", (sig + lat) * 0.56)
    # 密码错误：下坠蜂鸣
    t = taxis(0.4)
    f = 420 * np.exp(-t / 0.1) + 120
    put("game.dial-wrong", (np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.3 * np.sin(2 * np.pi * 2 * np.cumsum(f) / SR)) * env_ad(t, 0.005, 0.14) * 0.4 * 0.9)
    # 门锁着：短促闷响
    t = taxis(0.28)
    f = 170 * np.exp(-t / 0.03) + 70
    put("game.door-locked", (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.06) * 0.5 + rng.standard_normal(len(t)) * np.exp(-t / 0.008) * 0.18) * 0.62)
    # 开门：锁舌 + 长吱呀 + 暖光涌出
    t = taxis(1.3); sig = np.zeros_like(t)
    thunk = np.sin(2 * np.pi * 110 * t) * np.exp(-t / 0.08) * 0.5 + rng.standard_normal(len(t)) * np.exp(-t / 0.02) * 0.15
    creak_t = np.maximum(0.0, t - 0.12)
    creak_f = 320 + 160 * np.sin(creak_t * 9.0) * np.exp(-creak_t / 0.7)
    creak = np.sin(2 * np.pi * np.cumsum(creak_f) / SR) * np.exp(-creak_t / 0.5) * (t >= 0.12) * 0.16
    sig += thunk + creak
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5]):
        st = 0.42 + i * 0.08; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.4) * env_ad(loc, 0.004, 0.8) * (t >= st) * 0.34
    put("game.door-open", sig * 0.56)
    # 提示：柔和双音
    t = taxis(0.42); sig = np.zeros_like(t)
    for i, f in enumerate([987.77, 1318.5]):
        st = i * 0.09; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.18) * env_ad(loc, 0.004, 0.4) * (t >= st) * 0.5
    put("game.hint", sig * 0.5)
    # 倒计时最后几秒滴答
    t = taxis(0.09)
    put("game.tick", np.sin(2 * np.pi * 1760 * t) * np.exp(-t / 0.018) * 0.42)
    # 逃出成功：明亮大调琶音 + 铃声
    t = taxis(1.4); sig = np.zeros_like(t)
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]):
        st = i * 0.07; loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.4) * env_ad(loc, 0.004, 1.0) * (t >= st) * 0.42
    for st, f in ((0.5, 2093.0), (0.62, 2637.0)):
        loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.35) * env_ad(loc, 0.003, 0.8) * (t >= st) * 0.22
    put("game.win", sig * 0.5)
    # 时间耗尽：低沉钟声 + 余韵
    t = taxis(1.3); sig = np.zeros_like(t)
    for st, f in ((0.0, 196.0), (0.28, 146.83), (0.56, 110.0)):
        loc = np.maximum(0.0, t - st)
        sig += bell(f, loc, 0.5, 0.5) * env_ad(loc, 0.005, 1.0) * (t >= st) * 0.5
    put("game.lose", sig * 0.5)
    # 条件未满足/无效操作：轻噪拒绝
    t = taxis(0.14)
    put("game.blocked", (click(0.45, 0.14) * 0.6 + rng.standard_normal(len(t)) * np.exp(-t / 0.01) * 0.12) * 0.8)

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
    "game.clue": "sfx-game-clue.mp3",
    "game.pickup": "sfx-game-pickup.mp3",
    "game.use": "sfx-game-use.mp3",
    "game.switch": "sfx-game-switch.mp3",
    "game.switch-wrong": "sfx-game-switch-wrong.mp3",
    "game.switch-solved": "sfx-game-switch-solved.mp3",
    "game.dial-tick": "sfx-game-dial-tick.mp3",
    "game.dial-ok": "sfx-game-dial-ok.mp3",
    "game.dial-wrong": "sfx-game-dial-wrong.mp3",
    "game.door-locked": "sfx-game-door-locked.mp3",
    "game.door-open": "sfx-game-door-open.mp3",
    "game.hint": "sfx-game-hint.mp3",
    "game.tick": "sfx-game-tick.mp3",
    "game.win": "sfx-game-win.mp3",
    "game.lose": "sfx-game-lose.mp3",
    "game.blocked": "sfx-game-blocked.mp3",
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
        for name, builder in (("bgm-study", bgm_study), ("bgm-lab", bgm_lab), ("bgm-cabin", bgm_cabin)):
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