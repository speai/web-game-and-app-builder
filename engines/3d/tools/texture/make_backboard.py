# -*- coding: utf-8 -*-
"""生成 hoops 街头球场篮板贴图 tex-hoops-backboard.jpg（1024²，CC0-1.0 原创程序化图形）。
磨砂冰蓝亚克力底 + 细颗粒 + 斜向高光 + 两侧街球涂鸦色斜纹 + 顶部「HOOPS」字标；2x 超采样后缩至 1024²。
用法：python tools/texture/make_backboard.py
"""
from __future__ import annotations

import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'apps', 'hoops', 'public', 'assets', 'textures', 'tex-hoops-backboard.jpg')
S = 2048  # 超采样画布
FINAL = 1024


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def main():
    ys = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]
    xs = np.linspace(0.0, 1.0, S, dtype=np.float32)[None, :]
    top = np.array([245, 251, 255], dtype=np.float32)
    bot = np.array([186, 213, 246], dtype=np.float32)
    base = top[None, None, :] * (1.0 - ys[..., None]) + bot[None, None, :] * ys[..., None]
    base = np.broadcast_to(base, (S, S, 3)).copy()
    # 顶部偏左的柔和高光（磨砂亚克力的漫反射光斑）
    glow = np.exp(-(((xs - 0.32) / 0.42) ** 2 + ((ys - 0.18) / 0.32) ** 2)) * 0.55
    base += glow[..., None] * np.array([34, 30, 24], dtype=np.float32)
    # 底部略压暗，增加层次
    base -= (ys[..., None] ** 2.2) * np.array([18, 14, 8], dtype=np.float32)
    # 细颗粒（磨砂质感）
    rng = np.random.default_rng(20261229)
    noise = rng.normal(0.0, 3.6, (S, S, 1)).astype(np.float32)
    base += noise
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')

    # 斜向柔光高光带
    sheen = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sheen)
    sd.polygon([(S * 0.06, 0), (S * 0.24, 0), (S * 0.02, S), (-S * 0.16, S)], fill=(255, 255, 255, 38))
    sd.polygon([(S * 0.30, 0), (S * 0.36, 0), (S * 0.14, S), (S * 0.08, S)], fill=(255, 255, 255, 22))
    sheen = sheen.filter(ImageFilter.GaussianBlur(S * 0.012))
    img = Image.alpha_composite(img, sheen)

    # 两侧街球涂鸦斜纹（珊瑚橙 / 青绿 / 明黄 / 紫 / 深海军蓝，呼应街头涂鸦墙）
    deco = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(deco)
    palette = [(255, 95, 74), (32, 199, 184), (255, 201, 60), (138, 92, 246), (35, 46, 76)]
    skew = 0.55  # 斜纹斜率
    band_w = S * 0.026
    gap = S * 0.008
    for side in (0, 1):
        for i, col in enumerate(palette):
            x0 = -S * 0.02 + i * (band_w + gap)
            pts = [
                (x0 + skew * 120, 0),
                (x0 + band_w + skew * 120, 0),
                (x0 + band_w - skew * 200, S),
                (x0 - skew * 200, S),
            ]
            if side == 1:
                pts = [(S - x, y) for x, y in pts]
            d.polygon(pts, fill=col + (235,))
    # 覆盖在两侧的磨砂白渐隐遮罩，让彩带向中心淡出
    fade = Image.new('L', (S, S), 0)
    fd = ImageDraw.Draw(fade)
    fd.rectangle([0, 0, int(S * 0.24), S], fill=210)
    fd.rectangle([int(S * 0.76), 0, S, S], fill=210)
    fade = fade.filter(ImageFilter.GaussianBlur(S * 0.012))
    deco.putalpha(Image.composite(deco.getchannel('A'), Image.new('L', (S, S), 0), fade))
    img = Image.alpha_composite(img, deco)

    # 顶部「HOOPS」字标（深海军蓝粗斜体 + 珊瑚橙描边投影）
    txt = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    td = ImageDraw.Draw(txt)
    font_path = r'C:\Windows\Fonts\ariblk.ttf'
    if not os.path.exists(font_path):
        font_path = r'C:\Windows\Fonts\arialbd.ttf'
    fsize = int(S * 0.135)
    font = ImageFont.truetype(font_path, fsize)
    label = 'HOOPS'
    # 斜体化：在独立画布上绘制后做水平剪切
    tb = Image.new('RGBA', (int(S * 0.62), int(S * 0.20)), (0, 0, 0, 0))
    bd = ImageDraw.Draw(tb)
    bb = bd.textbbox((0, 0), label, font=font)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    ox = (tb.width - tw) // 2 - bb[0]
    oy = (tb.height - th) // 2 - bb[1]
    # 偏移投影（珊瑚橙）
    bd.text((ox + int(S * 0.007), oy + int(S * 0.008)), label, font=font, fill=(255, 95, 74, 255))
    # 主体（深海军蓝）
    bd.text((ox, oy), label, font=font, fill=(27, 40, 76, 255))
    # 水平剪切实现斜体
    shear = 0.20
    tb = tb.transform(tb.size, Image.Transform.AFFINE, (1, shear, -shear * tb.height * 0.5, 0, 1, 0), resample=Image.Resampling.BICUBIC)
    # 白色外描边（来自 alpha 膨胀）
    alpha = tb.getchannel('A').filter(ImageFilter.MaxFilter(9))
    outline = Image.new('RGBA', tb.size, (255, 255, 255, 0))
    outline.putalpha(alpha.point(lambda v: 235 if v > 0 else 0))
    outline.alpha_composite(tb)
    tx = (S - tb.width) // 2
    ty = int(S * 0.075)
    txt.alpha_composite(outline, (tx, ty))
    img = Image.alpha_composite(img, txt)

    # 字标下方一条细珊瑚橙 + 青绿双色斜切横线
    line = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ld = ImageDraw.Draw(line)
    y = int(S * 0.235)
    ld.polygon([(S * 0.33, y), (S * 0.62, y), (S * 0.61, y + S * 0.011), (S * 0.32, y + S * 0.011)], fill=(255, 95, 74, 235))
    ld.polygon([(S * 0.63, y), (S * 0.67, y), (S * 0.66, y + S * 0.011), (S * 0.62, y + S * 0.011)], fill=(32, 199, 184, 235))
    img = Image.alpha_composite(img, line)

    # 内边框细线（磨砂玻璃压边）
    border = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    bdr = ImageDraw.Draw(border)
    m = int(S * 0.028)
    bdr.rounded_rectangle([m, m, S - m, S - m], radius=int(S * 0.035), outline=(255, 255, 255, 150), width=max(4, int(S * 0.006)))
    img = Image.alpha_composite(img, border)

    out = img.convert('RGB').resize((FINAL, FINAL), Image.Resampling.LANCZOS)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    out.save(OUT, 'JPEG', quality=92, optimize=True, progressive=True)
    print(f'[make-backboard] wrote {OUT} {os.path.getsize(OUT)} bytes {out.size[0]}x{out.size[1]}')


if __name__ == '__main__':
    main()