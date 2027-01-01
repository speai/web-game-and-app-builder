#!/usr/bin/env python3
"""room-decor ComfyUI 出图后处理（PIL + numpy）：
- 图标母版派生 icon-512/192（圆角 alpha）、icon-maskable-512、apple-touch-icon
- 启动屏 WebP（1170×2532 / 2532×1170）
- 10 张 1024² 贴图：PNG 归档 selected/，发布 JPEG(q88) 基色；
  6 张材质贴图（wall ×3 / floor ×3）另派生 512² 法线；4 张 art 油画仅基色
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets-src" / "room-decor" / "comfy" / "selected"
PUB = ROOT / "apps" / "room-decor" / "public"
ICONS = PUB / "icons"
UI = PUB / "assets" / "ui"
TEX = PUB / "assets" / "textures"
for d in (ICONS, UI, TEX, SRC):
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


def make_normal(gray: Image.Image, strength: float = 1.5) -> Image.Image:
    g = np.asarray(gray.convert("L"), dtype=np.float32) / 255.0
    g_img = Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    g = np.asarray(g_img, dtype=np.float32) / 255.0
    dx = np.roll(g, -1, axis=1) - np.roll(g, 1, axis=1)
    dy = np.roll(g, -1, axis=0) - np.roll(g, 1, axis=0)
    nx = -dx * strength * 6.0
    ny = dy * strength * 6.0
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx / ln, ny / ln, nz / ln
    out = np.stack([(nx * 0.5 + 0.5) * 255.0, (ny * 0.5 + 0.5) * 255.0, (nz * 0.5 + 0.5) * 255.0], axis=-1)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")


def archive(name: str) -> Path:
    src_pub = TEX / name
    dst = SRC / name
    if src_pub.exists() and src_pub.resolve() != dst.resolve():
        if dst.exists():
            src_pub.unlink()
        else:
            src_pub.replace(dst)
    return dst


# ---- 1. 图标 ----
icon_master = Image.open(archive("icon-master.png")).convert("RGB")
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
sp = Image.open(archive("splash-portrait.png")).convert("RGB")
save_webp(sp.resize((1170, 2532), Image.LANCZOS), UI / "splash-portrait.webp", 76)
sl = Image.open(archive("splash-landscape.png")).convert("RGB")
save_webp(sl.resize((2532, 1170), Image.LANCZOS), UI / "splash-landscape.webp", 76)

# ---- 3. 壁纸 / 地板 / 油画贴图 ----
NAMES = [
    "tex-roomdecor-wall-cream", "tex-roomdecor-wall-sage", "tex-roomdecor-wall-dusk",
    "tex-roomdecor-floor-oak", "tex-roomdecor-floor-terrazzo", "tex-roomdecor-floor-walnut",
    "tex-roomdecor-art-a", "tex-roomdecor-art-b", "tex-roomdecor-art-c", "tex-roomdecor-art-d",
]
for name in NAMES:
    archived = archive(f"{name}.png")
    im = Image.open(archived).convert("RGB")
    if im.size != (1024, 1024):
        im = im.resize((1024, 1024), Image.LANCZOS)
    if "-art-" in name:
        # 油画裁掉模型自带的画布白边 / 阴影，只保留画面本身铺满 3D 画框
        im = im.crop((92, 92, 932, 932)).resize((1024, 1024), Image.LANCZOS)
    out = TEX / f"{name}.jpg"
    im.save(out, "JPEG", quality=87, subsampling=1, optimize=True)
    print(f"[process] {out.relative_to(ROOT)} 1024x1024 {out.stat().st_size} B")
    if "-art-" not in name:
        nrm = make_normal(im.resize((512, 512), Image.LANCZOS))
        out_n = TEX / f"{name}-normal.jpg"
        nrm.save(out_n, "JPEG", quality=90, subsampling=1, optimize=True)
        print(f"[process] {out_n.relative_to(ROOT)} 512x512 {out_n.stat().st_size} B")
print("[process] done")