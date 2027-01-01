#!/usr/bin/env python3
"""golf3d 高尔夫球凹坑法线贴图（Python + numpy + Pillow，程序化原创，CC0-1.0）。
在 512² 四方连续六边形晶格上生成 200 个凹坑高度场，再以周期差分求 OpenGL(Y+) 法线，输出 JPEG q92。
用法：python assets-src/golf3d/textures/make_ball_normal.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "apps" / "golf3d" / "public" / "assets" / "textures" / "golf-ball-normal.jpg"
SIZE = 512
N = 14  # 每边晶格数 → 196 个凹坑；贴图 UV 重复 2 次覆盖整颗球，视觉密度接近真实高尔夫球


def main() -> None:
    ys, xs = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / SIZE
    height = np.zeros((SIZE, SIZE), dtype=np.float32)
    R = 0.40  # 凹坑半径（以晶格单元计）
    for row in range(N):
        for col in range(N):
            cx = (col + (0.5 if row % 2 == 0 else 0.0)) / N
            cy = (row + 0.5) / N
            dx = xs - cx
            dx = dx - np.round(dx)  # 周期最近距离
            dy = ys - cy
            dy = dy - np.round(dy)
            # 六边形晶格纵距压缩到 √3/2 使凹坑更紧凑
            d = np.sqrt((dx * N) ** 2 + (dy * N / 0.866) ** 2)
            dip = np.clip(1.0 - (d / R) ** 2, 0.0, 1.0) ** 1.5
            height = np.maximum(height, dip)
    # 高度场 → 法线（凹坑中心低 → 法线向外倾斜）
    gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 2.0
    gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 2.0
    strength = 1.9
    nx = gx * strength
    ny = -gy * strength
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx / ln, ny / ln, nz / ln
    out = np.stack([(nx * 0.5 + 0.5) * 255.0, (ny * 0.5 + 0.5) * 255.0, (nz * 0.5 + 0.5) * 255.0], axis=-1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB").save(OUT, "JPEG", quality=92, subsampling=1, optimize=True)
    print(f"[golf-ball-normal] {OUT.relative_to(ROOT)} {SIZE}x{SIZE} {OUT.stat().st_size} B")


if __name__ == "__main__":
    main()