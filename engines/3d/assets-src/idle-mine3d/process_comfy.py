#!/usr/bin/env python3
"""idle-mine3d ComfyUI 出图后处理（PIL + numpy）：
- 图标母版派生 icon-512/192（圆角 alpha）、icon-maskable-512、apple-touch-icon
- 启动屏 WebP（1170×2532 / 2532×1170）
- 3 张洞窟壁画（1024×512 JPEG q85）、3 张主题矿石特写（1024² JPEG q84）
- 3 张可平铺岩壁（1024² JPEG q86 + 512² 法线）
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets-src" / "idle-mine3d" / "comfy" / "selected"
PUB = ROOT / "apps" / "idle-mine3d" / "public"
ICONS = PUB / "icons"
UI = PUB / "assets" / "ui"
TEX = PUB / "assets" / "textures"
for d in (ICONS, UI, TEX, SRC):
    d.mkdir(parents=True, exist_ok=True)


def save_webp(img: Image.Image, path: Path, quality: int = 80) -> None:
    img.convert("RGB").save(path, "WEBP", quality=quality, method=6)
    print(f"[process] {path.relative_to(ROOT)} {img.size} {path.stat().st_size} B")


def rounded_mask(size: int, radius_ratio: float = 0.225) -> Image.Image:
    mask = Image.new("L", (size * 4, size * 4), 0)
    d = ImageDraw.Draw(mask)
    r = int(size * 4 * radius_ratio)
    d.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=r, fill=255)
    return mask.resize((size, size), Image.LANCZOS)


def make_normal(gray: Image.Image, strength: float = 1.4) -> Image.Image:
    g = np.asarray(gray.convert("L"), dtype=np.float32) / 255.0
    g_img = Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    g = np.asarray(g_img, dtype=np.float32) / 255.0
    dx = np.roll(g, -1, axis=1) - np.roll(g, 1, axis=1)
    dy = np.roll(g, -1, axis=0) - np.roll(g, 1, axis=0)
    nx = -dx * strength * 5.0
    ny = dy * strength * 5.0
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx / ln, ny / ln, nz / ln
    out = np.stack([(nx * 0.5 + 0.5) * 255.0, (ny * 0.5 + 0.5) * 255.0, (nz * 0.5 + 0.5) * 255.0], axis=-1)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")


def archive(name: str) -> Path:
    src_pub = TEX / name
    dst = SRC / name
    if dst.exists():
        if src_pub.exists() and src_pub.resolve() != dst.resolve():
            src_pub.unlink()
        return dst
    if src_pub.exists():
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

# ---- 3. 贴图 ----
CAVE = ["tex-idlemine-cave-crystal", "tex-idlemine-cave-gold", "tex-idlemine-cave-lava"]
WALL = ["tex-idlemine-wall-crystal", "tex-idlemine-wall-gold", "tex-idlemine-wall-lava"]
GEM = ["tex-idlemine-gem-crystal", "tex-idlemine-gem-gold", "tex-idlemine-gem-lava"]
for name in CAVE:
    im = Image.open(archive(f"{name}.png")).convert("RGB").resize((1024, 512), Image.LANCZOS)
    out = TEX / f"{name}.jpg"
    im.save(out, "JPEG", quality=85, subsampling=1, optimize=True)
    print(f"[process] {out.relative_to(ROOT)} 1024x512 {out.stat().st_size} B")
for name in GEM:
    im = Image.open(archive(f"{name}.png")).convert("RGB").resize((1024, 1024), Image.LANCZOS)
    out = TEX / f"{name}.jpg"
    im.save(out, "JPEG", quality=84, subsampling=1, optimize=True)
    print(f"[process] {out.relative_to(ROOT)} 1024x1024 {out.stat().st_size} B")
for name in WALL:
    im = Image.open(archive(f"{name}.png")).convert("RGB").resize((1024, 1024), Image.LANCZOS)
    out = TEX / f"{name}.jpg"
    im.save(out, "JPEG", quality=86, subsampling=1, optimize=True)
    print(f"[process] {out.relative_to(ROOT)} 1024x1024 {out.stat().st_size} B")
    nrm = make_normal(im.resize((512, 512), Image.LANCZOS))
    out_n = TEX / f"{name}-normal.jpg"
    nrm.save(out_n, "JPEG", quality=90, subsampling=1, optimize=True)
    print(f"[process] {out_n.relative_to(ROOT)} 512x512 {out_n.stat().st_size} B")
print("[process] done")