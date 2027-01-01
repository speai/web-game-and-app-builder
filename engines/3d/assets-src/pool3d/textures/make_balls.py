#!/usr/bin/env python3
"""pool3d 台球球体贴图（Pillow 程序化原创，CC0-1.0）：
16 张 512×256 等距柱状贴图（球 0 母球 + 1–15 号码球；1–8 全色、9–15 花色带白腰带 + 号码白圆斑）。
输出：apps/pool3d/public/assets/textures/ball-0.png ... ball-15.png
"""
from pathlib import Path
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "apps" / "pool3d" / "public" / "assets" / "textures"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 512, 256
COLORS = {
    1: "#f0c11a", 2: "#1b4fb8", 3: "#cc2224", 4: "#5a2a8a", 5: "#e86a16", 6: "#127a3e", 7: "#7c1f26", 8: "#141416",
    9: "#f0c11a", 10: "#1b4fb8", 11: "#cc2224", 12: "#5a2a8a", 13: "#e86a16", 14: "#127a3e", 15: "#7c1f26",
}

def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def font(size):
    for p in (r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\calibrib.ttf"):
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()

def grain(img, seed, amount=7):
    rng = np.random.default_rng(seed)
    arr = np.asarray(img).astype(np.float32)
    noise = rng.normal(0, amount, (H, W, 1))
    arr[..., :3] = np.clip(arr[..., :3] + noise, 0, 255)
    return Image.fromarray(arr.astype(np.uint8), "RGB")

def make_ball(num):
    seed = 900 + num
    rnd = random.Random(seed)
    base = Image.new("RGB", (W, H), hex_rgb("#f5f1e6") if num == 0 else (hex_rgb(COLORS[num]) if num <= 8 else hex_rgb("#f5f1e6")))
    d = ImageDraw.Draw(base)
    if num >= 9:
        col = hex_rgb(COLORS[num])
        # 花色球：赤道色带（上下保留象牙白极区）
        d.rectangle((0, 62, W, 194), fill=col)
        # 色带上下细白边线
        d.rectangle((0, 62, W, 66), fill=(245, 241, 230))
        d.rectangle((0, 190, W, 194), fill=(245, 241, 230))
    if num == 0:
        # 母球：象牙白 + 两侧红色三点标（传统红点母球）
        for cx in (128, 384):
            for dx, dy in ((-18, -12), (18, -12), (0, 18)):
                d.ellipse((cx + dx - 4, 128 + dy - 4, cx + dx + 4, 128 + dy + 4), fill=(190, 36, 36))
    else:
        f = font(44)
        for cx in (128, 384):
            r = 36
            d.ellipse((cx - r - 3, 128 - r - 3, cx + r + 3, 128 + r + 3), fill=(30, 30, 34))
            d.ellipse((cx - r, 128 - r, cx + r, 128 + r), fill=(248, 245, 236))
            txt = str(num)
            bb = d.textbbox((0, 0), txt, font=f)
            tw, th = bb[2] - bb[0], bb[3] - bb[1]
            d.text((cx - tw / 2 - bb[0], 128 - th / 2 - bb[1] - 1), txt, font=f, fill=(20, 20, 24))
    # 细微颗粒 + 轻微柔化，让球面材质更真实
    base = grain(base, seed, 5)
    base = base.filter(ImageFilter.GaussianBlur(0.35))
    out = OUT / f"ball-{num}.png"
    base.save(out, "PNG", optimize=True)
    return out

if __name__ == "__main__":
    total = 0
    for n in range(16):
        p = make_ball(n)
        total += p.stat().st_size
    print(f"[balls] wrote 16 ball textures to {OUT} ({total} B)")
