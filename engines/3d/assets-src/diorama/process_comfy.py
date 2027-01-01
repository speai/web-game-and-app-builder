#!/usr/bin/env python3
"""diorama（小岛沙盘 / Tiny Isle）ComfyUI 出图后处理（PIL）：图标派生、启动屏 WebP、主题贴图 JPEG。
输入：assets-src/diorama/comfy/selected/*.png 与 apps/diorama/public/assets/textures/tex-diorama-*.png（见 comfy/jobs/comfy-jobs.json）
输出：apps/diorama/public/icons/*、public/assets/ui/*、public/assets/textures/*.jpg
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets-src" / "diorama" / "comfy" / "selected"
PUB = ROOT / "apps" / "diorama" / "public"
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


# ---- 1. 图标 ----
icon_master = Image.open(SRC / "icon-master.png").convert("RGB")
w, h = icon_master.size
px = icon_master.load()
xs, ys = [], []
for y in range(0, h, 4):
    for x in range(0, w, 4):
        r, g, b = px[x, y]
        if r < 240 or g < 240 or b < 240:
            xs.append(x)
            ys.append(y)
x0, x1, y0, y1 = min(xs), max(xs) + 3, min(ys), max(ys) + 3
sq = icon_master.crop((x0, y0, x1, y1)).resize((1024, 1024), Image.LANCZOS)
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

# ---- 3. 主题贴图（原始 PNG 归档到 selected，发布 1024² JPEG） ----
TEX_NAMES = (
    "tex-diorama-grass", "tex-diorama-sand", "tex-diorama-water", "tex-diorama-rock", "tex-diorama-path",
    "tex-diorama-plaster", "tex-diorama-roof", "tex-diorama-wood", "tex-diorama-stone",
)
for name in TEX_NAMES:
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
print("[process] done")