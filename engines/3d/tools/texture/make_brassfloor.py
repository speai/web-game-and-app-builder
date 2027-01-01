#!/usr/bin/env python3
"""0.17.1 画质 2.1：tilt-maze 机械主题无缝黄铜地板贴图（1024² JPEG，四边无缝，CC0-1.0）。

原 tex-machine-brass.jpg 是单块带径向拉丝风车 + 四角铆钉的装饰铜板，被平铺 10 次后出现醒目重复。
本脚本另行生成真正可平铺的「机芯甲板」：4×4 倒角黄铜板 + 凹槽接缝 + 四角铆钉 + 低对比同心车削纹 +
局部铜绿/氧化斑 + 细拉丝噪声。全部用整数周期噪声与取模坐标，四边严格无缝。

用法：python tools/texture/make_brassfloor.py
输出：apps/tilt-maze/public/assets/textures/tex-machine-floor.jpg
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

N = 1024
TILES = 4
OUT = Path(__file__).resolve().parents[2] / "apps" / "tilt-maze" / "public" / "assets" / "textures" / "tex-machine-floor.jpg"


def periodic_value_noise(size: int, freq: int, rng: np.random.Generator) -> np.ndarray:
    lattice = rng.random((freq, freq), dtype=np.float32)
    coord = np.linspace(0.0, float(freq), size, endpoint=False, dtype=np.float32)
    i0 = np.floor(coord).astype(np.int32) % freq
    i1 = (i0 + 1) % freq
    f = coord - np.floor(coord)
    u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0)
    a = lattice[np.ix_(i0, i0)]
    b = lattice[np.ix_(i0, i1)]
    c = lattice[np.ix_(i1, i0)]
    d = lattice[np.ix_(i1, i1)]
    uy = u[:, None]
    ux = u[None, :]
    top = a * (1.0 - ux) + b * ux
    bot = c * (1.0 - ux) + d * ux
    return (top * (1.0 - uy) + bot * uy).astype(np.float32)


def fbm(size: int, base_freq: int, octaves: int, rng: np.random.Generator, gain: float = 0.5) -> np.ndarray:
    total = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    freq = base_freq
    for _ in range(octaves):
        total += periodic_value_noise(size, freq, rng) * amp
        norm += amp
        amp *= gain
        freq *= 2
    total /= norm
    lo, hi = float(total.min()), float(total.max())
    return (total - lo) / max(1e-6, hi - lo)


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / max(1e-6, e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def main() -> None:
    rng = np.random.default_rng(20261231)
    cell = N // TILES
    yy, xx = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(N, dtype=np.float32), indexing="ij")
    lx = xx % cell
    ly = yy % cell
    col = (xx // cell).astype(np.int32)
    row = (yy // cell).astype(np.int32)

    edge = np.minimum(np.minimum(lx, cell - 1 - lx), np.minimum(ly, cell - 1 - ly))
    seam = 1.0 - smoothstep(0.0, 5.0, edge)          # 1 = 接缝中心
    bevel = smoothstep(4.0, 22.0, edge)              # 0 = 板边 → 1 = 板面
    lift = bevel * bevel * (3.0 - 2.0 * bevel)

    # 四角铆钉（周期到板角，取最近角距离）
    cx = np.minimum(lx, cell - lx)
    cy = np.minimum(ly, cell - ly)
    rivet_d = np.sqrt((cx - 30.0) ** 2 + (cy - 30.0) ** 2)
    rivet = 1.0 - smoothstep(5.0, 12.0, rivet_d)
    rivet_ring = np.exp(-((rivet_d - 15.0) / 3.0) ** 2)

    # 每块板中心低对比同心车削纹（衰减到板边消失，杜绝“风车”式强中心图案）
    dx = lx - cell * 0.5
    dy = ly - cell * 0.5
    radius = np.sqrt(dx * dx + dy * dy)
    rings = np.cos(radius * (2.0 * np.pi / 9.0)) * np.exp(-radius / 95.0) * bevel

    # 每块板确定性色差 / 冷暖差
    tile_rand = rng.random((TILES, TILES)).astype(np.float32)
    tile_warm = rng.random((TILES, TILES)).astype(np.float32)
    jitter = (tile_rand[row, col] - 0.5) * 0.11
    warm = (tile_warm[row, col] - 0.5) * 0.10

    broad = fbm(N, 4, 5, rng, gain=0.55)
    mid = fbm(N, 16, 4, rng, gain=0.55)
    fine = fbm(N, 64, 3, rng, gain=0.55)
    brush = fbm(N, 128, 2, rng, gain=0.5)

    # 高度 / 亮度的微起伏（写入法线的来源）
    relief = (
        (lift - 1.0) * 0.52
        + rivet * 0.38
        - rivet_ring * 0.22
        - seam * 0.55
        + rings * 0.035
        + (mid - 0.5) * 0.08
        + (brush - 0.5) * 0.06
    )

    brass_dark = np.array([0.36, 0.25, 0.12], dtype=np.float32)
    brass_mid = np.array([0.72, 0.50, 0.22], dtype=np.float32)
    brass_light = np.array([0.93, 0.74, 0.39], dtype=np.float32)
    patina = np.array([0.25, 0.29, 0.20], dtype=np.float32)
    seam_col = np.array([0.12, 0.08, 0.04], dtype=np.float32)

    # 底色：暗铜 → 中铜 → 亮铜（低对比斑驳）
    t1 = smoothstep(0.15, 0.75, broad * 0.55 + mid * 0.45)[..., None]
    rgb = brass_dark * (1.0 - t1) + brass_mid * t1
    t2 = smoothstep(0.45, 0.95, mid * 0.6 + fine * 0.4)[..., None]
    rgb = rgb * (1.0 - t2) + brass_light * t2

    # 铜绿 / 氧化斑：只在低洼处与云状区域出现
    pat_mask = smoothstep(0.52, 0.78, fbm(N, 6, 4, rng, gain=0.55)) * (0.22 + 0.3 * (1.0 - lift))
    pat_mask = np.clip(pat_mask * 0.85, 0.0, 0.5)[..., None]
    rgb = rgb * (1.0 - pat_mask) + patina * pat_mask

    # 细拉丝 & 每板冷暖
    rgb = rgb * (1.0 + (brush[..., None] - 0.5) * 0.10 + (fine[..., None] - 0.5) * 0.06)
    rgb[..., 0] += jitter + warm * 0.45
    rgb[..., 1] += jitter * 0.75 + warm * 0.10
    rgb[..., 2] += jitter * 0.40 - warm * 0.35

    # 同心纹轻微明暗 + 倒角高光
    rgb *= (1.0 + rings[..., None] * 0.055)
    rgb += (smoothstep(0.72, 0.98, bevel) * (1.0 - bevel) * 3.2)[..., None] * np.array([0.28, 0.20, 0.08], dtype=np.float32)

    # 铆钉：顶部高光 + 环槽压暗
    rgb += rivet[..., None] * np.array([0.22, 0.17, 0.08], dtype=np.float32)
    rgb *= (1.0 - rivet_ring[..., None] * 0.38)

    # 接缝：深色凹槽
    rgb = rgb * (1.0 - seam[..., None] * 0.80) + seam_col * (seam[..., None] * 0.80)
    rgb *= (1.0 + relief[..., None] * 0.10)
    rgb = np.clip(rgb, 0.0, 1.0)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img = Image.fromarray(np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8), mode="RGB")
    img.save(OUT, "JPEG", quality=91, optimize=True, progressive=True)
    seam_h = float(np.abs(rgb[:, 0, :] - rgb[:, -1, :]).mean() * 255.0)
    seam_v = float(np.abs(rgb[0, :, :] - rgb[-1, :, :]).mean() * 255.0)
    print(f"[brassfloor] {OUT} {OUT.stat().st_size} bytes seamH={seam_h:.2f} seamV={seam_v:.2f} meanRGB={rgb.mean(axis=(0,1))*255}")


if __name__ == "__main__":
    main()