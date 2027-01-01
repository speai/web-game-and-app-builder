#!/usr/bin/env python3
"""escape-room ComfyUI 出图后处理（PIL + numpy）：
- 图标母版派生 icon-512/192（圆角 alpha）、icon-maskable-512、apple-touch-icon
- 启动屏 WebP（1170×2532 / 2532×1170）
- 6 张 1024² 主题贴图：原始 PNG 归档到 selected/，发布 1024² JPEG(q88) 基色 + 512² PNG 法线图（Sobel 由亮度派生）
输入：assets-src/escape-room/comfy/selected/*.png、apps/escape-room/public/assets/textures/tex-escape-*.png
输出：apps/escape-room/public/icons/*、public/assets/ui/splash-*.webp、public/assets/textures/tex-escape-*.jpg / *-normal.png
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets-src" / "escape-room" / "comfy" / "selected"
PUB = ROOT / "apps" / "escape-room" / "public"
ICONS = PUB / "icons"
UI = PUB / "assets" / "ui"
TEX = PUB / "assets" / "textures"
for d in (ICONS, UI, TEX):
    d.mkdir(parents=True, exist_ok=True)


def save_webp(img: Image.Image, path: Path, quality: int = 82) -> None:
    img.convert("RGB").save(path, "WEBP", quality=quality, method=6)
    print(f"[process] {path.relative_to(ROOT)} {img.size} {path.stat().st_size} B")


def rounded_mask(size: int, radius_ratio: float = 0.225) -> Image.Image:
    mask = Image.new("L", (size * 4, size * 4), 0)
    d = ImageDraw.Draw(mask)
    r = int(size * 4 * radius_ratio)
    d.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=r, fill=255)
    return mask.resize((size, size), Image.LANCZOS)


def make_normal(gray: Image.Image, strength: float = 1.6) -> Image.Image:
    """由亮度 Sobel 梯度生成切线空间法线图（OpenGL +Y 朝上）。"""
    g = np.asarray(gray.convert("L"), dtype=np.float32) / 255.0
    # 轻微模糊抑制噪点，避免法线图出现高频脏边
    g_img = Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    g = np.asarray(g_img, dtype=np.float32) / 255.0
    dx = np.roll(g, -1, axis=1) - np.roll(g, 1, axis=1)
    dy = np.roll(g, -1, axis=0) - np.roll(g, 1, axis=0)
    nx = -dx * strength * 6.0
    ny = dy * strength * 6.0  # 图像 y 向下，翻转成 +Y 朝上
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx / ln, ny / ln, nz / ln
    out = np.stack([(nx * 0.5 + 0.5) * 255.0, (ny * 0.5 + 0.5) * 255.0, (nz * 0.5 + 0.5) * 255.0], axis=-1)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")


# ---- 1. 图标 ----
icon_master = Image.open(SRC / "icon-master.png").convert("RGB")
sq = icon_master.resize((1024, 1024), Image.LANCZOS)
sq.save(SRC / "icon-square-1024.png")

for size in (512, 192):
    im = sq.resize((size, size), Image.LANCZOS).convert("RGBA")
    im.putalpha(rounded_mask(size, 0.225))
    out = ICONS / f"icon-{size}.png"
    im.save(out, "PNG", optimize=True)
    print(f"[process] {out.relative_to(ROOT)} {size}x{size} {out.stat().st_size} B")

apple = sq.resize((180, 180), Image.LANCZOS).convert("RGB")
apple.save(ICONS / "apple-touch-icon.png", "PNG", optimize=True)
print(f"[process] icons/apple-touch-icon.png 180x180 {(ICONS / 'apple-touch-icon.png').stat().st_size} B")

inner = sq.resize((410, 410), Image.LANCZOS)
edge = inner.getpixel((2, 2))
base = Image.new("RGB", (512, 512), edge)
base.paste(inner, ((512 - 410) // 2, (512 - 410) // 2))
out_m = ICONS / "icon-maskable-512.png"
base.save(out_m, "PNG", optimize=True)
print(f"[process] {out_m.relative_to(ROOT)} 512x512 {out_m.stat().st_size} B")

# ---- 2. 启动屏 ----
sp = Image.open(SRC / "splash-portrait.png").convert("RGB")
save_webp(sp.resize((1170, 2532), Image.LANCZOS), UI / "splash-portrait.webp", 80)
sl = Image.open(SRC / "splash-landscape.png").convert("RGB")
save_webp(sl.resize((2532, 1170), Image.LANCZOS), UI / "splash-landscape.webp", 80)

# ---- 3. 主题贴图：PNG 归档 selected，发布 JPEG 基色 + 512 法线 ----
NAMES = (
    "tex-escape-study-wall",
    "tex-escape-study-floor",
    "tex-escape-lab-wall",
    "tex-escape-lab-floor",
    "tex-escape-cabin-wall",
    "tex-escape-cabin-floor",
)
for name in NAMES:
    src_pub = TEX / f"{name}.png"
    archived = SRC / f"{name}.png"
    if src_pub.exists():
        src_pub.replace(archived)
    im = Image.open(archived).convert("RGB")
    if im.size != (1024, 1024):
        im = im.resize((1024, 1024), Image.LANCZOS)
    out = TEX / f"{name}.jpg"
    im.save(out, "JPEG", quality=88, subsampling=1, optimize=True)
    print(f"[process] {out.relative_to(ROOT)} 1024x1024 {out.stat().st_size} B")
    nrm = make_normal(im.resize((512, 512), Image.LANCZOS))
    out_n = TEX / f"{name}-normal.png"
    nrm.save(out_n, "PNG", optimize=True)
    print(f"[process] {out_n.relative_to(ROOT)} 512x512 {out_n.stat().st_size} B")
print("[process] done")