#!/usr/bin/env python3
"""0.17.1 画质 2.1：whack3d 厨房主题无缝瓷砖地板贴图（1024² JPEG，四边无缝，CC0-1.0）。

原 tex-kitchen-tile.jpg 是 4×4 橙心白圆角复古砖，花纹对比强且颗粒偏大。本脚本生成克制、
耐看、真正可平铺的暖色棋盘格陶瓷砖：8×8 奶油白 / 陶土红交替砖 + 细倒角 + 暖灰勾缝 +
低对比大理石纹与釉面斑点 + 轻微逐砖色差。整数周期噪声保证四边无缝。

用法：python tools/texture/make_kitchenfloor.py
输出：apps/whack3d/public/assets/textures/tex-kitchen-floor.jpg
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

N = 1024
TILES = 8
OUT = Path(__file__).resolve().parents[2] / "apps" / "whack3d" / "public" / "assets" / "textures" / "tex-kitchen-floor.jpg"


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
    rng = np.random.default_rng(20261232)
    cell = N // TILES
    yy, xx = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(N, dtype=np.float32), indexing="ij")
    lx = xx % cell
    ly = yy % cell
    col = (xx // cell).astype(np.int32)
    row = (yy // cell).astype(np.int32)

    edge = np.minimum(np.minimum(lx, cell - 1 - lx), np.minimum(ly, cell - 1 - ly))
    grout = 1.0 - smoothstep(1.5, 5.0, edge)
    bevel = smoothstep(3.0, 12.0, edge)
    lift = bevel * bevel * (3.0 - 2.0 * bevel)
    dark = ((col + row) % 2).astype(np.float32)

    # 逐砖色差（用确定性随机表，按周期索引）
    tile_var = rng.random((TILES, TILES)).astype(np.float32)
    tile_hue = rng.random((TILES, TILES)).astype(np.float32)
    var = (tile_var[row, col] - 0.5) * 0.07
    hue = (tile_hue[row, col] - 0.5) * 0.05

    cream = np.array([0.905, 0.855, 0.765], dtype=np.float32)
    terra = np.array([0.675, 0.435, 0.325], dtype=np.float32)
    grout_col = np.array([0.40, 0.345, 0.28], dtype=np.float32)

    # 釉下大理石纹：周期 fbm 做域扭曲的细脉络 + 柔和云斑
    warp = (fbm(N, 4, 3, rng, gain=0.5) - 0.5) * 70.0
    yy_w = (yy + warp) % N
    y0 = np.floor(yy_w).astype(np.int32)
    y1 = (y0 + 1) % N
    fy = (yy_w - y0).astype(np.float32)
    vein_src = fbm(N, 8, 4, rng, gain=0.55)
    vein_src = vein_src[y0, np.arange(N)[None, :]] * (1.0 - fy) + vein_src[y1, np.arange(N)[None, :]] * fy
    vein = np.abs(vein_src - 0.5) * 2.0
    vein = np.exp(-((vein - 0.12) / 0.055) ** 2) * 0.085
    marble = fbm(N, 6, 4, rng, gain=0.55) - 0.5
    speck = fbm(N, 96, 2, rng, gain=0.5) - 0.5

    base = cream[None, None, :] * (1.0 - dark[..., None]) + terra[None, None, :] * dark[..., None]
    rgb = base.copy()
    rgb *= (1.0 + marble[..., None] * 0.10 + vein[..., None] * (0.5 + 0.5 * dark[..., None]))
    rgb += (speck[..., None] * 0.035)
    rgb *= (1.0 + var[..., None])
    rgb[..., 0] += hue * 0.5
    rgb[..., 2] -= hue * 0.4

    # 砖边倒角：上左略亮、下右略暗（模拟侧光釉面），配合法线贴图更立体
    side_top = 1.0 - smoothstep(0.0, 12.0, ly)
    side_left = 1.0 - smoothstep(0.0, 12.0, lx)
    side_bot = 1.0 - smoothstep(0.0, 16.0, cell - 1 - ly)
    side_right = 1.0 - smoothstep(0.0, 16.0, cell - 1 - lx)
    rgb += (side_top[..., None] * 0.05 + side_left[..., None] * 0.045) * bevel[..., None]
    rgb -= (side_bot[..., None] * 0.05 + side_right[..., None] * 0.045) * bevel[..., None]
    rgb *= (0.78 + 0.22 * lift[..., None])

    # 勾缝：压暗 + 颗粒感
    gnoise = (fbm(N, 64, 2, rng) - 0.5) * 0.07
    grout_rgb = grout_col[None, None, :] * (1.0 + gnoise[..., None])
    rgb = rgb * (1.0 - grout[..., None] * 0.92) + grout_rgb * (grout[..., None] * 0.92)

    rgb = np.clip(rgb, 0.0, 1.0)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img = Image.fromarray(np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8), mode="RGB")
    img.save(OUT, "JPEG", quality=91, optimize=True, progressive=True)
    seam_h = float(np.abs(rgb[:, 0, :] - rgb[:, -1, :]).mean() * 255.0)
    seam_v = float(np.abs(rgb[0, :, :] - rgb[-1, :, :]).mean() * 255.0)
    print(f"[kitchenfloor] {OUT} {OUT.stat().st_size} bytes seamH={seam_h:.2f} seamV={seam_v:.2f} meanRGB={rgb.mean(axis=(0,1))*255}")


if __name__ == "__main__":
    main()