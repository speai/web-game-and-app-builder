#!/usr/bin/env python3
"""0.17.0 画质 2.0：立体沙盘（diorama）程序化云海贴图（1024² RGBA PNG，四边无缝平铺，CC0-1.0）。

生成俯视云海：多个整数频率的周期 value-noise 叠加成 fbm，阈值塑形出成团的云块与丝缕边缘，
RGB 在亮白云顶与冷蓝云谷之间渐变，alpha 为云密度（边缘羽化，内部近实）。
四边形无缝：所有噪声格网按整数频率取模采样，平铺时边界连续。

用法：python tools/texture/make_cloudsea.py
输出：apps/diorama/public/assets/textures/tex-diorama-cloudsea.png
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

N = 1024
OUT = Path(__file__).resolve().parents[2] / "apps" / "diorama" / "public" / "assets" / "textures" / "tex-diorama-cloudsea.png"


def periodic_value_noise(size: int, freq: int, rng: np.random.Generator) -> np.ndarray:
    """Tileable value noise on a size×size grid using a freq×freq integer lattice."""
    lattice = rng.random((freq, freq), dtype=np.float32)
    coord = np.linspace(0.0, float(freq), size, endpoint=False, dtype=np.float32)
    i0 = np.floor(coord).astype(np.int32) % freq
    i1 = (i0 + 1) % freq
    f = coord - np.floor(coord)
    # quintic smoothstep for C2 continuity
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
    # normalize to 0..1
    lo, hi = float(total.min()), float(total.max())
    return (total - lo) / max(1e-6, hi - lo)


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def main() -> None:
    # 可选参数：输出路径（默认 diorama）与随机种子（默认 20261229），供其它旗舰复用同一套云海算法
    out = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else OUT
    seed = int(sys.argv[2]) if len(sys.argv) > 2 else 20261229
    rng = np.random.default_rng(seed)

    # 大尺度团块（云团走势）+ 中尺度团块（云朵轮廓）+ 小尺度细节（丝缕 / 絮边）
    broad = fbm(N, 4, 5, rng, gain=0.52)
    # 域扭曲让云团轮廓更自然（周期采样保持无缝）
    warp_x = (fbm(N, 3, 3, rng, gain=0.5) - 0.5) * 0.16
    warp_y = (fbm(N, 3, 3, rng, gain=0.5) - 0.5) * 0.16
    yy, xx = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(N, dtype=np.float32), indexing="ij")
    # bilinear warp with wrap
    sx = (xx + warp_x * N) % N
    sy = (yy + warp_y * N) % N
    x0 = np.floor(sx).astype(np.int32)
    y0 = np.floor(sy).astype(np.int32)
    fx = (sx - x0).astype(np.float32)
    fy = (sy - y0).astype(np.float32)
    x1 = (x0 + 1) % N
    y1 = (y0 + 1) % N
    broad_w = (
        broad[y0, x0] * (1 - fx) * (1 - fy)
        + broad[y0, x1] * fx * (1 - fy)
        + broad[y1, x0] * (1 - fx) * fy
        + broad[y1, x1] * fx * fy
    )
    mid = fbm(N, 8, 4, rng, gain=0.55)
    fine = fbm(N, 24, 4, rng, gain=0.55)

    density_src = broad_w * 0.62 + mid * 0.28 + fine * 0.10
    # 阈值：约一半面积被云覆盖，云团内部厚实、边缘絮状
    core = smoothstep(0.44, 0.70, density_src)
    # 外缘絮丝：高频微噪声让 alpha 边缘不规则
    wisp = smoothstep(0.36, 0.62, mid * 0.65 + fine * 0.35)
    alpha = np.clip(core * 0.92 + (1.0 - core) * wisp * 0.34, 0.0, 1.0)
    alpha = smoothstep(0.06, 0.96, alpha)

    # 颜色：云谷偏冷蓝灰，云顶亮白带一点暖，内部细节随细噪声起伏
    shade = core * 0.75 + fine * 0.25
    valley = np.array([0.74, 0.83, 0.95], dtype=np.float32)
    midc = np.array([0.93, 0.96, 1.0], dtype=np.float32)
    crest = np.array([1.0, 0.995, 0.98], dtype=np.float32)
    t1 = smoothstep(0.0, 0.55, shade)[..., None]
    t2 = smoothstep(0.55, 1.0, shade)[..., None]
    rgb = valley * (1 - t1) + midc * t1
    rgb = rgb * (1 - t2) + crest * t2
    # 顶部薄薄的迎光提亮（低频）
    light = smoothstep(0.55, 0.9, broad_w)
    rgb = np.clip(rgb + light[..., None] * 0.05, 0.0, 1.0)

    rgba = np.empty((N, N, 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)
    rgba[..., 3] = np.clip(alpha * 255.0 + 0.5, 0, 255).astype(np.uint8)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img = Image.fromarray(rgba, mode="RGBA")
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, "PNG", optimize=True)
    cover = float((rgba[..., 3] > 24).mean())
    # 平铺无缝检查：对边像素差的平均绝对值（应远小于随机噪声）
    seam_h = float(np.abs(rgba[:, 0, :3].astype(np.int16) - rgba[:, -1, :3].astype(np.int16)).mean())
    seam_v = float(np.abs(rgba[0, :, :3].astype(np.int16) - rgba[-1, :, :3].astype(np.int16)).mean())
    print(f"[cloudsea] {out} {out.stat().st_size} bytes seed={seed} cover={cover:.1%} seamH={seam_h:.2f} seamV={seam_v:.2f}")


if __name__ == "__main__":
    main()