#!/usr/bin/env python3
"""Blender 5.3 无头 Cycles 影棚 HDRI（equirectangular）渲染器 · 0.15.0 画质攻坚。

用途：为 @games3d/render 的 Stage3D 生成「影棚 IBL 2.0」环境贴图（Radiance .hdr），
替代 three 内置的 RoomEnvironment（纯白盒灯），让九款旗舰的金属 / 玻璃 / 漆面
在同一套自定义冷暖三点柔光箱影棚里得到更有层次的反射与高光。

场景构成（100% 程序化原创，CC0）：
  - 世界：天空穹顶冷暖渐变（深靛蓝顶 → 暖灰地平线 → 深灰地面）
  - 左侧暖色主光柔光箱（面积光，高亮度）
  - 右侧冷色补光柔光箱
  - 后方暖橙长条轮廓光（在金属 / 水晶上拉出长条高光）
  - 顶部冷白条形顶光
  - 两片小面积彩色点缀板（琥珀 / 青色）
  - 深灰哑光地面承接反弹与地平线

用法：
  blender.exe -b --factory-startup --python tools/blender/render_hdri.py -- \
      --out assets-src/shared/env/studio-2.hdr --width 1024 --height 512 --out-width 512 --out-height 256 \
      --samples 64 --device OPTIX --stats-out docs/probes/2026-12-29-hdri-blender.json
"""
import argparse
import hashlib
import json
import math
import os
import sys
import time

import bpy
from mathutils import Vector

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PARSER = argparse.ArgumentParser()
PARSER.add_argument("--out", required=True)
PARSER.add_argument("--width", type=int, default=1024)
PARSER.add_argument("--height", type=int, default=512)
PARSER.add_argument("--out-width", type=int, default=512)
PARSER.add_argument("--out-height", type=int, default=256)
PARSER.add_argument("--samples", type=int, default=64)
PARSER.add_argument("--device", default="OPTIX", choices=["OPTIX", "CUDA", "CPU"])
PARSER.add_argument("--stats-out", default="")
PARSER.add_argument("--preset", default="studio-2", choices=["studio-2"])
ARGS = PARSER.parse_args(ARGV)

START = time.time()
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_ABS = ARGS.out if os.path.isabs(ARGS.out) else os.path.join(ROOT, ARGS.out)
os.makedirs(os.path.dirname(OUT_ABS), exist_ok=True)


def reset_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)


def setup_cycles(scene):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = ARGS.samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.01
    scene.cycles.use_denoising = True
    if ARGS.device == "CPU":
        scene.cycles.device = "CPU"
        return "CPU"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = ARGS.device
        prefs.refresh_devices()
        enabled = []
        for dev in prefs.devices:
            dev.use = dev.type == ARGS.device
            if dev.use:
                enabled.append(dev.name)
        if not enabled:
            raise RuntimeError(f"no {ARGS.device} device available")
        scene.cycles.device = "GPU"
        return f"{ARGS.device}: {', '.join(enabled)}"
    except Exception as exc:  # noqa: BLE001
        print(f"[render_hdri] GPU unavailable ({exc}); falling back to CPU")
        scene.cycles.device = "CPU"
        return "CPU"


def light_material(name, color, strength):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    for node in list(nt.nodes):
        nt.nodes.remove(node)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = (*color, 1.0)
    emit.inputs["Strength"].default_value = strength
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def diffuse_material(name, color, roughness=0.7, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def spherical_position(az_deg, el_deg, radius):
    """az=0 朝 -Y（Blender 前视），el=0 地平线，el=90 天顶。"""
    az = math.radians(az_deg)
    el = math.radians(el_deg)
    x = math.sin(az) * math.cos(el) * radius
    y = -math.cos(az) * math.cos(el) * radius
    z = math.sin(el) * radius
    return Vector((x, y, z))


def add_softbox(name, az, el, radius, width, height, color, strength):
    pos = spherical_position(az, el, radius)
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=pos)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (width, height, 1.0)
    direction = (-pos).normalized()
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0.0, 0.0, 1.0)).rotation_difference(direction)
    obj.data.materials.append(light_material(f"MAT_{name}", color, strength))
    return obj


def setup_world(scene):
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    for node in list(nt.nodes):
        nt.nodes.remove(node)
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.0
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    rng = nt.nodes.new("ShaderNodeMapRange")
    rng.inputs["From Min"].default_value = -0.35
    rng.inputs["From Max"].default_value = 0.9
    rng.clamp = True
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    elems = ramp.color_ramp.elements
    # 位置 0 = 脚下，1 = 天顶；线性 HDR 空间里的天空底色（不抢柔光箱的亮度）
    stops = [
        (0.0, (0.012, 0.013, 0.018, 1.0)),
        (0.34, (0.035, 0.032, 0.038, 1.0)),
        (0.47, (0.10, 0.085, 0.075, 1.0)),
        (0.62, (0.060, 0.066, 0.090, 1.0)),
        (1.0, (0.018, 0.022, 0.042, 1.0)),
    ]
    elems[0].position, elems[0].color = stops[0][0], stops[0][1]
    elems[1].position, elems[1].color = stops[-1][0], stops[-1][1]
    for pos, color in stops[1:-1]:
        e = elems.new(pos)
        e.color = color
    nt.links.new(coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], rng.inputs["Value"])
    nt.links.new(rng.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def add_floor():
    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=9.0, fill_type="NGON", location=(0.0, 0.0, -1.15))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    floor.data.materials.append(diffuse_material("MAT_Floor", (0.028, 0.028, 0.032), roughness=0.55, metallic=0.0))


def build_studio():
    reset_scene()
    scene = bpy.context.scene
    device_label = setup_cycles(scene)
    setup_world(scene)
    add_floor()

    # 影棚灯组：左边暖主光、右边冷补光、后方琥珀长条轮廓光、正上方冷白条顶光、两片点缀板
    add_softbox("KeyWarm", az=-38.0, el=40.0, radius=7.0, width=3.4, height=2.2, color=(1.0, 0.84, 0.66), strength=11.0)
    add_softbox("FillCool", az=112.0, el=26.0, radius=7.5, width=3.8, height=2.4, color=(0.50, 0.68, 1.0), strength=4.0)
    add_softbox("RimAmber", az=168.0, el=16.0, radius=7.0, width=4.4, height=0.62, color=(1.0, 0.60, 0.32), strength=8.0)
    add_softbox("TopStrip", az=18.0, el=72.0, radius=6.5, width=3.0, height=0.55, color=(0.78, 0.88, 1.0), strength=4.5)
    add_softbox("AccentCyan", az=58.0, el=8.0, radius=6.8, width=0.95, height=0.95, color=(0.30, 0.85, 1.0), strength=2.6)
    add_softbox("AccentAmber", az=-128.0, el=12.0, radius=6.8, width=0.9, height=0.9, color=(1.0, 0.55, 0.25), strength=2.6)
    add_softbox("BounceBack", az=-170.0, el=38.0, radius=8.0, width=2.6, height=1.3, color=(0.78, 0.74, 0.70), strength=1.8)

    # 全景相机
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.type = "PANO"
    cam_data.panorama_type = "EQUIRECTANGULAR"
    cam_data.clip_start = 0.05
    cam_data.clip_end = 100.0
    cam = bpy.data.objects.new("StudioCam", cam_data)
    cam.location = (0.0, 0.0, 0.35)
    cam.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    scene.collection.objects.link(cam)
    scene.camera = cam

    scene.render.resolution_x = ARGS.width
    scene.render.resolution_y = ARGS.height
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "HDR"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    return scene, device_label


def render_hdr(scene, path):
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def downscale_hdr(src, dst, w, h, scene):
    img = bpy.data.images.load(src)
    img.scale(w, h)
    img.filepath_raw = dst
    img.file_format = "HDR"
    img.save()
    bpy.data.images.remove(img)


def main():
    scene, device_label = build_studio()
    tmp_raw = OUT_ABS + ".full.hdr"
    t_render = time.time()
    render_hdr(scene, tmp_raw)
    render_ms = int((time.time() - t_render) * 1000)

    final_w, final_h = ARGS.out_width, ARGS.out_height
    if (final_w, final_h) != (ARGS.width, ARGS.height):
        downscale_hdr(tmp_raw, OUT_ABS, final_w, final_h, scene)
        try:
            os.remove(tmp_raw)
        except OSError:
            pass
    else:
        os.replace(tmp_raw, OUT_ABS)

    # 读回采样亮度与尺寸，写入 stats
    check = bpy.data.images.load(OUT_ABS)
    cw, ch = check.size[0], check.size[1]
    px = list(check.pixels)  # RGBA float, linear
    bpy.data.images.remove(check)
    lum = [0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2] for i in range(0, len(px), 4)]
    lum_sorted = sorted(lum)
    n = len(lum_sorted)

    with open(OUT_ABS, "rb") as fh:
        data = fh.read()
    sha = hashlib.sha256(data).hexdigest()

    stats = {
        "ok": True,
        "preset": ARGS.preset,
        "tool": "tools/blender/render_hdri.py",
        "blender": bpy.app.version_string,
        "device": device_label,
        "renderWidth": ARGS.width,
        "renderHeight": ARGS.height,
        "outWidth": cw,
        "outHeight": ch,
        "samples": ARGS.samples,
        "renderMs": render_ms,
        "wallMs": int((time.time() - START) * 1000),
        "bytes": len(data),
        "sha256": sha,
        "stats": {
            "lumMean": round(sum(lum) / n, 4),
            "lumP50": round(lum_sorted[n // 2], 4),
            "lumP90": round(lum_sorted[int(n * 0.90)], 4),
            "lumP99": round(lum_sorted[int(n * 0.99)], 4),
            "lumMax": round(lum_sorted[-1], 4),
        },
        "lights": [
            "KeyWarm(-38,40) 11.0",
            "FillCool(112,26) 4.0",
            "RimAmber(168,16) 8.0",
            "TopStrip(18,72) 4.5",
            "AccentCyan(58,8) 2.6",
            "AccentAmber(-128,12) 2.6",
            "BounceBack(-170,38) 1.8",
        ],
        "license": "CC0-1.0 (procedural original)",
    }
    if ARGS.stats_out:
        stats_abs = ARGS.stats_out if os.path.isabs(ARGS.stats_out) else os.path.join(ROOT, ARGS.stats_out)
        os.makedirs(os.path.dirname(stats_abs), exist_ok=True)
        with open(stats_abs, "w", encoding="utf-8") as fh:
            json.dump(stats, fh, ensure_ascii=False, indent=2)
    print(f"[render_hdri] OK {OUT_ABS} {cw}x{ch} {len(data)} B renderMs={render_ms} device={device_label}")
    print(f"[render_hdri] stats {json.dumps(stats['stats'])}")


if __name__ == "__main__":
    main()