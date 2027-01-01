#!/usr/bin/env python3
"""bowling 原创程序化视觉素材（CC0-1.0，numpy + Pillow）：
  - 三主题 1024² 基色贴图（经典木纹 / 复古霓虹 / 太空紫晶）
  - 图标母版 1024²、PWA 图标（512/192/maskable/apple-touch）、横竖启动屏 WebP
输出：apps/bowling/public/assets/textures/*.jpg 与 public/icons/*.png、public/assets/ui/splash-*.webp
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
TEX = ROOT / "apps" / "bowling" / "public" / "assets" / "textures"
UI = ROOT / "apps" / "bowling" / "public" / "assets" / "ui"
ICONS = ROOT / "apps" / "bowling" / "public" / "icons"
SELECTED = ROOT / "assets-src" / "bowling" / "selected"
for d in (TEX, UI, ICONS, SELECTED):
    d.mkdir(parents=True, exist_ok=True)


def smoothstep(x):
    return x * x * (3 - 2 * x)


def make_wood(seed=20261241):
    rng = np.random.default_rng(seed)
    w = h = 1024
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float64)
    u = xx / w
    v = yy / h
    planks = 16
    pi = np.floor(u * planks).astype(int)
    pu = (u * planks) % 1.0
    out = np.zeros((h, w, 3), dtype=np.float64)

    # 每条木板基色（蜂蜜橡木 / 枫木浅棕）
    palette = np.array(
        [
            [0.82, 0.55, 0.27],
            [0.88, 0.63, 0.34],
            [0.76, 0.48, 0.22],
            [0.92, 0.70, 0.41],
            [0.84, 0.58, 0.30],
            [0.79, 0.52, 0.25],
            [0.90, 0.66, 0.37],
            [0.85, 0.60, 0.32],
        ]
    )
    cols = palette[rng.integers(0, len(palette), planks)]
    base = cols[pi]

    # 周期性木纹：沿 v 方向长波纹 + 每板不同相位
    phase = rng.uniform(0, 2 * np.pi, planks)[pi]
    warp = 0.11 * np.sin(2 * np.pi * (pu * 1.0 + phase / 7)) + 0.07 * np.sin(2 * np.pi * (v * 2 + phase))
    rings = np.sin(2 * np.pi * (pu * 6.5 + warp * 3.0))
    fine = np.sin(2 * np.pi * (pu * 22 + warp * 9.0) + v * 2 * np.pi * 3)
    grain = 0.55 * rings + 0.25 * fine + 0.20 * np.sin(2 * np.pi * (v * 5 + phase))
    shade = 1.0 + 0.13 * grain
    # 板缝深色 + 板边倒角高光
    seam = np.exp(-((np.minimum(pu, 1 - pu)) * 42) ** 2)
    shade *= 1.0 - 0.42 * seam
    bevel = np.exp(-(((pu - 0.06) * 70) ** 2)) + np.exp(-(((pu - 0.94) * 70) ** 2))
    shade += 0.10 * bevel
    # 纵向接缝（V 方向每 4 块板错位一段）
    joint = np.exp(-(((v * 4 + (pi % 3) * 0.33) % 1.0 - 0.5) * 150) ** 2) * 0.22
    shade *= 1.0 - joint
    out = base * shade[..., None]
    # 球道清漆反光带（横向柔和高光）
    sheen = 0.10 * np.exp(-((v - 0.35) * 5.0) ** 2) + 0.07 * np.exp(-((v - 0.78) * 6.0) ** 2)
    out += sheen[..., None] * np.array([1.0, 0.92, 0.78])
    # 轻微边缘加深（跑道边条）
    edge = np.minimum(u, 1 - u)
    out *= (0.82 + 0.18 * smoothstep(np.clip(edge / 0.05, 0, 1)))[..., None]
    img = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), "RGB").filter(ImageFilter.GaussianBlur(0.45))
    img.save(TEX / "tex-bowling-lane-wood.jpg", quality=92, subsampling=0)
    return img


def make_neon(seed=20261242):
    rng = np.random.default_rng(seed)
    w = h = 1024
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float64)
    u = xx / w
    v = yy / h
    planks = 16
    pi = np.floor(u * planks).astype(int)
    pu = (u * planks) % 1.0
    pal = np.array(
        [
            [0.07, 0.10, 0.28],
            [0.10, 0.08, 0.34],
            [0.05, 0.13, 0.32],
            [0.12, 0.07, 0.30],
            [0.08, 0.11, 0.36],
            [0.06, 0.09, 0.26],
        ]
    )
    cols = pal[rng.integers(0, len(pal), planks)]
    base = cols[pi]
    # 细微聚氨酯流纹 + 亮片
    streak = 0.10 * np.sin(2 * np.pi * (pu * 2 + 0.2 * np.sin(2 * np.pi * (v * 3 + pi * 0.13))))
    gloss = 0.10 * np.exp(-((v - 0.3) * 5.5) ** 2) + 0.06 * np.exp(-((v - 0.72) * 7) ** 2)
    sparkle = rng.uniform(0, 1, (h, w))
    sparkle = np.where(sparkle > 0.9965, 0.55, 0.0)
    out = base * (1.0 + streak[..., None]) + gloss[..., None] * np.array([0.45, 0.65, 1.0])
    out += sparkle[..., None] * np.array([0.9, 0.5, 1.0])
    seam = np.exp(-((np.minimum(pu, 1 - pu)) * 46) ** 2)
    out *= (1.0 - 0.55 * seam)[..., None]
    # 两侧霓虹边条：青蓝 + 品红
    left = np.exp(-(((u - 0.028) * 95) ** 2))
    right = np.exp(-(((u - 0.972) * 95) ** 2))
    out += left[..., None] * np.array([0.20, 0.95, 1.0]) * 1.15
    out += right[..., None] * np.array([1.0, 0.28, 0.72]) * 1.15
    # 中心菱形暗纹（周期）
    dia = np.abs(np.sin(2 * np.pi * (u * 4 + v * 3))) * np.abs(np.sin(2 * np.pi * (u * 4 - v * 3)))
    out += (dia[..., None] > 0.92) * np.array([0.05, 0.12, 0.22])
    img = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), "RGB").filter(ImageFilter.GaussianBlur(0.35))
    img.save(TEX / "tex-bowling-lane-neon.jpg", quality=92, subsampling=0)
    return img


def make_space(seed=20261243):
    rng = np.random.default_rng(seed)
    w = h = 1024
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float64)
    u = xx / w
    v = yy / h
    neb1 = np.sin(2 * np.pi * (u * 1 + 0.22 * np.sin(2 * np.pi * v * 2)))
    neb2 = np.sin(2 * np.pi * (v * 2 + 0.18 * np.cos(2 * np.pi * u * 2)))
    neb3 = np.sin(2 * np.pi * (u * 3 - v * 2 + 0.15 * np.sin(2 * np.pi * v * 3)))
    nebula = 0.5 + 0.5 * (0.45 * neb1 + 0.35 * neb2 + 0.2 * neb3)
    c1 = np.array([0.16, 0.07, 0.38])
    c2 = np.array([0.42, 0.16, 0.58])
    c3 = np.array([0.08, 0.38, 0.46])
    out = c1[None, None, :] * (1 - nebula[..., None]) + c2[None, None, :] * nebula[..., None]
    band = np.exp(-((v - 0.42 - 0.10 * np.sin(2 * np.pi * u)) * 3.2) ** 2)
    out += band[..., None] * c3[None, None, :] * 0.85
    # 星星（周期分布，边缘自动重复）
    stars = np.zeros((h, w))
    n = 420
    sx = rng.integers(0, w, n)
    sy = rng.integers(0, h, n)
    sb = rng.uniform(0.35, 1.0, n) ** 2.2
    stars[sy, sx] = sb * 2.4
    star_img = np.array(Image.fromarray((np.clip(stars, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))) / 255.0
    out += star_img[..., None] * np.array([0.85, 0.9, 1.0])
    # 16 条球道板缝微光
    pi = np.floor(u * 16).astype(int)
    pu = (u * 16) % 1.0
    seam = np.exp(-((np.minimum(pu, 1 - pu)) * 48) ** 2)
    out *= (1.0 - 0.38 * seam)[..., None]
    gloss = 0.08 * np.exp(-((v - 0.32) * 5.5) ** 2) + 0.06 * np.exp(-((v - 0.75) * 7) ** 2)
    out += gloss[..., None] * np.array([0.6, 0.7, 1.0])
    edge = np.minimum(u, 1 - u)
    out += (np.exp(-((edge - 0.02) * 80) ** 2))[..., None] * np.array([0.15, 0.85, 0.95]) * 0.9
    img = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), "RGB").filter(ImageFilter.GaussianBlur(0.3))
    img.save(TEX / "tex-bowling-lane-space.jpg", quality=92, subsampling=0)
    return img


def draw_icon(size=1024):
    """霓虹保龄球图标：深靛渐变底 + 聚光锥 + 球道 + 发光球 + 三支象牙瓶（简洁但高对比）。"""
    S = 1024
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float64)
    u = xx / S
    v = yy / S
    bg_top = np.array([0.05, 0.04, 0.16])
    bg_bot = np.array([0.18, 0.05, 0.30])
    base = bg_top[None, None, :] * (1 - v[..., None]) + bg_bot[None, None, :] * v[..., None]
    glow = np.exp(-((u - 0.5) ** 2 * 5.0 + (v - 0.42) ** 2 * 3.5))
    base += glow[..., None] * np.array([0.55, 0.16, 0.62])
    cone = np.exp(-((u - 0.5) ** 2 * 12.0 / (0.25 + v)))
    base += cone[..., None] * np.array([0.10, 0.22, 0.35])
    img = Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8), "RGB").convert("RGBA")
    d = ImageDraw.Draw(img, "RGBA")
    # 球道（梯形）
    d.polygon([(410, 620), (614, 620), (700, 1024), (324, 1024)], fill=(24, 44, 92, 255))
    d.polygon([(440, 620), (584, 620), (650, 1024), (374, 1024)], fill=(38, 74, 138, 220))
    d.line([(410, 620), (324, 1024)], fill=(60, 230, 255, 230), width=10)
    d.line([(614, 620), (700, 1024)], fill=(255, 96, 180, 230), width=10)
    for k in range(1, 5):
        y = 620 + k * 78
        half = 102 + k * 16
        d.line([(512 - half, y), (512 + half, y)], fill=(120, 180, 255, 70), width=4)
    # 球瓶（三支，后排两只）
    def pin(cx, base_y, scale=1.0):
        wv = 46 * scale
        hh = 150 * scale
        body = [
            (cx - wv * 0.55, base_y),
            (cx - wv * 0.95, base_y - hh * 0.30),
            (cx - wv * 0.42, base_y - hh * 0.62),
            (cx - wv * 0.30, base_y - hh * 0.78),
            (cx - wv * 0.34, base_y - hh * 0.92),
            (cx, base_y - hh),
            (cx + wv * 0.34, base_y - hh * 0.92),
            (cx + wv * 0.30, base_y - hh * 0.78),
            (cx + wv * 0.42, base_y - hh * 0.62),
            (cx + wv * 0.95, base_y - hh * 0.30),
            (cx + wv * 0.55, base_y),
        ]
        d.polygon(body, fill=(248, 244, 232, 255))
        d.line([(cx - wv * 0.52, base_y - hh * 0.72), (cx + wv * 0.52, base_y - hh * 0.72)], fill=(232, 52, 84, 255), width=max(4, int(8 * scale)))
        d.line([(cx - wv * 0.46, base_y - hh * 0.80), (cx + wv * 0.46, base_y - hh * 0.80)], fill=(232, 52, 84, 255), width=max(4, int(8 * scale)))
        d.ellipse([cx - wv * 0.26, base_y - hh * 0.96, cx - wv * 0.02, base_y - hh * 0.80], fill=(255, 255, 255, 170))
    pin(462, 566, 0.82)
    pin(562, 566, 0.82)
    pin(512, 640, 1.05)
    # 发光球（前景左下）
    d.ellipse([640, 700, 880, 940], fill=(22, 16, 54, 255))
    d.ellipse([640, 700, 880, 940], outline=(92, 220, 255, 255), width=10)
    d.arc([668, 724, 852, 912], 200, 320, fill=(255, 255, 255, 170), width=16)
    for hx, hy, hr in ((742, 768, 22), (790, 752, 20), (800, 800, 21)):
        d.ellipse([hx - hr, hy - hr, hx + hr, hy + hr], fill=(8, 6, 24, 255))
        d.arc([hx - hr, hy - hr, hx + hr, hy + hr], 160, 300, fill=(120, 230, 255, 180), width=5)
    # 霓虹外框圆角
    mask = Image.new("L", (S, S), 0)
    dm = ImageDraw.Draw(mask)
    dm.rounded_rectangle([40, 40, S - 40, S - 40], radius=210, fill=255)
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def draw_splash(w, h, portrait=True):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float64)
    u = xx / w
    v = yy / h
    base = np.zeros((h, w, 3))
    base[..., 0] = 0.04 + 0.16 * v
    base[..., 1] = 0.03 + 0.06 * v
    base[..., 2] = 0.14 + 0.24 * v
    gx = u - 0.5
    glow = np.exp(-((gx * (2.3 if portrait else 1.4)) ** 2 * 4 + (v - 0.42) ** 2 * 3.0))
    base += glow[..., None] * np.array([0.55, 0.14, 0.55])
    cone = np.exp(-((gx * (2.2 if portrait else 1.2)) ** 2 * 10.0 / (0.2 + v)))
    base += cone[..., None] * np.array([0.14, 0.2, 0.32])
    img = Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8), "RGB").convert("RGBA")
    d = ImageDraw.Draw(img, "RGBA")
    cx = w // 2
    lane_top = int(h * 0.40)
    d.polygon([(cx - w * 0.055, lane_top), (cx + w * 0.055, lane_top), (cx + w * 0.34, h), (cx - w * 0.34, h)], fill=(20, 34, 76, 255))
    d.polygon([(cx - w * 0.032, lane_top), (cx + w * 0.032, lane_top), (cx + w * 0.24, h), (cx - w * 0.24, h)], fill=(34, 64, 126, 220))
    d.line([(cx - w * 0.055, lane_top), (cx - w * 0.34, h)], fill=(60, 230, 255, 220), width=max(3, w // 220))
    d.line([(cx + w * 0.055, lane_top), (cx + w * 0.34, h)], fill=(255, 96, 180, 220), width=max(3, w // 220))
    # 光带
    for k in range(1, 9):
        t = k / 9
        y = int(lane_top + (h - lane_top) * t * t)
        half = w * (0.055 + 0.285 * t * t)
        d.line([(cx - half, y), (cx + half, y)], fill=(130, 190, 255, 46), width=max(2, w // 300))
    # 远端三支发光瓶
    def pin(cx0, base_y, sc, col=(248, 244, 232, 255)):
        wv = 24 * sc
        hh = 92 * sc
        body = [
            (cx0 - wv * 0.55, base_y), (cx0 - wv * 0.95, base_y - hh * 0.3), (cx0 - wv * 0.42, base_y - hh * 0.62),
            (cx0 - wv * 0.3, base_y - hh * 0.78), (cx0 - wv * 0.34, base_y - hh * 0.92), (cx0, base_y - hh),
            (cx0 + wv * 0.34, base_y - hh * 0.92), (cx0 + wv * 0.3, base_y - hh * 0.78), (cx0 + wv * 0.42, base_y - hh * 0.62),
            (cx0 + wv * 0.95, base_y - hh * 0.3), (cx0 + wv * 0.55, base_y),
        ]
        d.polygon(body, fill=col)
        d.line([(cx0 - wv * 0.5, base_y - hh * 0.74), (cx0 + wv * 0.5, base_y - hh * 0.74)], fill=(236, 56, 92, 255), width=max(3, int(5 * sc)))
    pin(cx - w * 0.045, lane_top, 0.85)
    pin(cx + w * 0.045, lane_top, 0.85)
    pin(cx, lane_top + h * 0.035, 1.0)
    # 前景球
    r = int(min(w, h) * 0.115)
    bx, by = cx - w * (0.0 if portrait else 0.22), int(h * (0.76 if portrait else 0.72))
    d.ellipse([bx - r, by - r, bx + r, by + r], fill=(20, 14, 50, 255), outline=(92, 220, 255, 255), width=max(4, r // 14))
    d.arc([bx - r * 0.8, by - r * 0.8, bx + r * 0.8, by + r * 0.8], 200, 320, fill=(255, 255, 255, 160), width=max(4, r // 12))
    for hx, hy in ((-0.28, 0.05), (0.05, -0.16), (0.22, 0.12)):
        hr = r * 0.2
        d.ellipse([bx + hx * r - hr, by + hy * r - hr, bx + hx * r + hr, by + hy * r + hr], fill=(6, 5, 20, 255))
    return img.convert("RGB")


if __name__ == "__main__":
    make_wood()
    make_neon()
    make_space()
    icon = draw_icon()
    icon.save(SELECTED / "icon-master.png")
    icon.resize((512, 512), Image.LANCZOS).save(SELECTED / "icon-square-1024.png")
    icon.resize((512, 512), Image.LANCZOS).save(ICONS / "icon-512.png")
    icon.resize((192, 192), Image.LANCZOS).save(ICONS / "icon-192.png")
    # maskable：全幅出血 512，主体缩放居中留 80% 安全区
    icon.resize((420, 420), Image.LANCZOS).save(ICONS / "icon-maskable-512.png") if False else None
    m = Image.new("RGBA", (512, 512), (12, 8, 36, 255))
    fg = icon.resize((430, 430), Image.LANCZOS)
    m.paste(fg, (41, 41), fg)
    m.convert("RGB").save(ICONS / "icon-maskable-512.png")
    sq = Image.new("RGB", (180, 180), (12, 8, 36))
    fg2 = icon.resize((180, 180), Image.LANCZOS)
    sq.paste(fg2, (0, 0), fg2)
    sq.save(ICONS / "apple-touch-icon.png")
    # 启动屏
    p = draw_splash(1170, 2532, True)
    p.save(SELECTED / "splash-portrait.png")
    p.save(UI / "splash-portrait.webp", quality=88, method=6)
    l = draw_splash(2532, 1170, False)
    l.save(SELECTED / "splash-landscape.png")
    l.save(UI / "splash-landscape.webp", quality=88, method=6)
    print("[bowling-textures] done")