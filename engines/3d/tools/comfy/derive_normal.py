#!/usr/bin/env python3
"""从 ComfyUI 主题贴图派生切线空间法线贴图（OpenGL Y+，512² JPEG）。

做法（100% 本地、确定性、无第三方素材）：
  1. 取基色贴图亮度作为「高度场」（blender/烘焙替代：同源浮雕/木纹/切面轮廓直接转成微起伏）
  2. 高斯平滑去噪 → 周期边界中心差分求梯度（保持四边可无缝平铺）
  3. n = normalize(-dH/du, +dH/dv, 1)，编码为 RGB = n*0.5+0.5，输出 512² JPEG（quality 92）
说明：法线贴图在 Blender glTF 导出时以 Non-Color 数据嵌入 / 或由 app 运行时加载，仅增微表面高光细节。

用法：
  python tools/comfy/derive_normal.py --in apps/cube-turn/public/assets/textures/tex-cube-gold.jpg \
      --out apps/cube-turn/public/assets/textures/tex-cube-gold-normal.jpg --size 512 --strength 9 --stats-out ...
"""
import argparse
import json
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

PARSER = argparse.ArgumentParser()
PARSER.add_argument("--in", dest="src", required=True)
PARSER.add_argument("--out", dest="dst", required=True)
PARSER.add_argument("--size", type=int, default=512)
PARSER.add_argument("--strength", type=float, default=9.0)
PARSER.add_argument("--blur", type=float, default=1.1)
PARSER.add_argument("--quality", type=int, default=92)
PARSER.add_argument("--stats-out", default="")
ARGS = PARSER.parse_args()

t0 = time.time()
src = Path(ARGS.src)
dst = Path(ARGS.dst)
dst.parent.mkdir(parents=True, exist_ok=True)

img = Image.open(src).convert("RGB")
if img.size != (ARGS.size, ARGS.size):
    img = img.resize((ARGS.size, ARGS.size), Image.LANCZOS)
gray = img.convert("L")
if ARGS.blur > 0:
    gray = gray.filter(ImageFilter.GaussianBlur(radius=ARGS.blur))
h = np.asarray(gray, dtype=np.float32) / 255.0

# 周期边界中心差分（可无缝平铺）
gx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5
gy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5
k = ARGS.strength * ARGS.size / 512.0
nx = -gx * k
ny = gy * k
nz = np.ones_like(h)
inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
nx *= inv
ny *= inv
nz *= inv
rgb = np.stack([(nx * 0.5 + 0.5), (ny * 0.5 + 0.5), (nz * 0.5 + 0.5)], axis=-1)
out = Image.fromarray(np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8), mode="RGB")
out.save(dst, "JPEG", quality=ARGS.quality, subsampling=0, optimize=True)

tilt_p95 = float(np.percentile(np.degrees(np.arccos(np.clip(nz * inv, -1.0, 1.0))), 95))
stats = {
    "src": str(src.as_posix()),
    "out": str(dst.as_posix()),
    "size": ARGS.size,
    "strength": ARGS.strength,
    "blur": ARGS.blur,
    "bytes": dst.stat().st_size,
    "tiltP95Deg": round(tilt_p95, 2),
    "tiltMaxDeg": round(float(np.degrees(np.arccos(np.clip(nz * inv, -1.0, 1.0))).max()), 2),
    "wallMs": int((time.time() - t0) * 1000),
    "tool": "tools/comfy/derive_normal.py",
    "license": "CC0-1.0 (derived from locally generated ComfyUI texture)",
}
if ARGS.stats_out:
    sp = Path(ARGS.stats_out)
    sp.parent.mkdir(parents=True, exist_ok=True)
    sp.write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"[derive_normal] {dst.name} {ARGS.size}x{ARGS.size} {stats['bytes']} B tiltP95={stats['tiltP95Deg']}° max={stats['tiltMaxDeg']}°")