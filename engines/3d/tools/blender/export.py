#!/usr/bin/env python3
"""Blender 无头 → GLB 导出脚本（3D Game Generator 旗舰资产管线）。

用法（由 scripts/assets-blender.mjs 调用，也可手动跑）：
  blender -b --factory-startup --python tools/blender/export.py -- --out <file.glb> [选项]

选项：
  --in <file.blend>     打开已有 .blend（与 --demo 互斥；都不传则导出 factory-startup 场景）
  --demo                生成 0.1.0 探针场景（ProbeCrate / ProbeRing / ProbeFloor + 2 个 PBR 材质）
  --out <file.glb>      输出 GLB（必填）
  --stats-out <json>    同时把统计 JSON 写入文件
  --engine eevee|cycles 仅设置 scene.render.engine（本脚本不做渲染）
  --samples N           cycles 采样数（默认 32）
  --device auto|gpu|cpu cycles 设备（gpu 时尝试 OPTIX → CUDA）
  --keep-cameras        导出相机（默认不导出）
  --keep-lights         导出灯光（默认不导出）

说明：只使用 Blender 自带 bpy / bmesh / io_scene_gltf2；不联网、不下载任何外部资源。
"""

import argparse
import json
import os
import sys
import time
import traceback

import bpy


def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    parser = argparse.ArgumentParser(description="Headless Blender -> GLB exporter")
    parser.add_argument("--in", dest="in_blend", default=None)
    parser.add_argument("--out", required=True)
    parser.add_argument("--stats-out", default=None)
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("--engine", choices=["eevee", "cycles"], default=None)
    parser.add_argument("--samples", type=int, default=32)
    parser.add_argument("--device", choices=["auto", "gpu", "cpu"], default="auto")
    parser.add_argument("--keep-cameras", action="store_true")
    parser.add_argument("--keep-lights", action="store_true")
    return parser.parse_args(argv)


def make_material(name, base_color, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is None:
        for node in mat.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED":
                bsdf = node
                break
    if bsdf is None:
        raise RuntimeError("Principled BSDF node not found in material " + name)
    bsdf.inputs["Base Color"].default_value = (base_color[0], base_color[1], base_color[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def build_demo_scene():
    """0.1.0 探针场景：一个倒角箱体 + 一个金属圆环 + 一块地板，验证 PBR 材质 / 倒角 / 修改器应用 / 三角化导出。"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "ProbeScene"
    scene.unit_settings.system = "METRIC"

    bpy.ops.mesh.primitive_plane_add(size=6.0, location=(0.0, 0.0, 0.0))
    floor = bpy.context.active_object
    floor.name = "ProbeFloor"
    floor.data.materials.append(make_material("ProbeFloorMat", (0.06, 0.07, 0.09), 0.0, 0.85))

    bpy.ops.mesh.primitive_cube_add(size=1.2, location=(0.0, 0.0, 0.6))
    crate = bpy.context.active_object
    crate.name = "ProbeCrate"
    bevel = crate.modifiers.new(name="Bevel", type="BEVEL")
    bevel.width = 0.08
    bevel.segments = 3
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    crate.data.materials.append(make_material("ProbeCrateMat", (0.02, 0.55, 0.58), 0.15, 0.22))

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.95,
        minor_radius=0.055,
        major_segments=64,
        minor_segments=12,
        location=(0.0, 0.0, 0.16),
    )
    ring = bpy.context.active_object
    ring.name = "ProbeRing"
    ring.data.materials.append(make_material("ProbeRingMat", (0.95, 0.55, 0.12), 0.85, 0.25))
    for poly in ring.data.polygons:
        poly.use_smooth = True


def configure_engine(scene, args, info):
    if args.engine is None:
        info["engineRequested"] = None
        return
    if args.engine == "eevee":
        scene.render.engine = "BLENDER_EEVEE"
        info["engineRequested"] = "eevee"
        return
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(args.samples)
    info["engineRequested"] = "cycles"
    info["samples"] = int(args.samples)
    if args.device == "cpu":
        scene.cycles.device = "CPU"
        return
    if args.device == "gpu":
        addon = bpy.context.preferences.addons.get("cycles")
        if addon is None:
            info["deviceNote"] = "cycles addon preferences not found; keeping default device"
            return
        prefs = addon.preferences
        for backend in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                found = False
                for dev in prefs.devices:
                    if dev.type == backend:
                        dev.use = True
                        found = True
                    elif dev.type == "CPU":
                        dev.use = False
                if found:
                    scene.cycles.device = "GPU"
                    info["deviceNote"] = "cycles GPU backend=" + backend
                    return
            except Exception as exc:  # noqa: BLE001 - 设备探测失败时回退 CPU 并写入 stats
                info["deviceNote"] = "GPU probe failed for %s: %s" % (backend, exc)
        info["deviceNote"] = "no GPU backend available; keeping default device"


def export_glb(out_path, keep_cameras, keep_lights):
    # 0.16.0 视觉升级：diorama / sokoban3d 贴图跨模型重复度过高（30 模型共用 9 张 1024² 贴图），
    # 由调用方设 G3D_EXPORT_IMAGE_FORMAT=NONE 导出「纯几何 + 材质名」GLB，app 运行时一次性加载共享 1024² 基色/法线贴图再按材质名绑定。
    image_format = os.environ.get("G3D_EXPORT_IMAGE_FORMAT", "AUTO")
    kwargs = dict(
        filepath=out_path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_cameras=bool(keep_cameras),
        export_lights=bool(keep_lights),
        export_image_format=image_format,
        # 顶点色 AO：网格上有 active color attribute（tilt-maze 的 "Col"）时导出为 COLOR_0；
        # 没有颜色属性的网格不受影响（lane-runner 资产保持原样）。旧版 Blender 不认这个参数时自动降级。
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
    )
    try:
        result = bpy.ops.export_scene.gltf(**kwargs)
    except TypeError as exc:
        print("[blender-export] kwargs rejected (%s); retrying without vertex-color / image-format kwargs" % exc, file=sys.stderr)
        kwargs.pop("export_vertex_color", None)
        kwargs.pop("export_all_vertex_colors", None)
        kwargs.pop("export_image_format", None)
        try:
            result = bpy.ops.export_scene.gltf(**kwargs)
        except TypeError as exc2:
            print("[blender-export] full kwargs rejected (%s); retrying minimal kwargs" % exc2, file=sys.stderr)
            result = bpy.ops.export_scene.gltf(
                filepath=out_path,
                export_format="GLB",
                export_apply=True,
                export_yup=True,
            )
    if "FINISHED" not in result:
        raise RuntimeError("gltf export did not finish: %r" % (result,))


def collect_stats(out_path, elapsed_ms, args, engine_info):
    scene = bpy.context.scene
    type_counts = {}
    meshes = []
    total_vertices = 0
    total_triangles = 0
    for obj in scene.objects:
        type_counts[obj.type] = type_counts.get(obj.type, 0) + 1
        if obj.type != "MESH":
            continue
        mesh = obj.data
        tris = 0
        try:
            mesh.calc_loop_triangles()
            tris = len(mesh.loop_triangles)
        except Exception:  # noqa: BLE001 - 兼容 API 改动：退回按多边形面数估算
            tris = sum(max(1, len(p.vertices) - 2) for p in mesh.polygons)
        verts = len(mesh.vertices)
        total_vertices += verts
        total_triangles += tris
        meshes.append(
            {
                "name": obj.name,
                "vertices": verts,
                "triangles": tris,
                "materials": [m.name for m in mesh.materials if m is not None],
            }
        )
    images = [img.name for img in bpy.data.images if img.name not in ("Render Result", "Viewer Node")]
    return {
        "ok": True,
        "blenderVersion": bpy.app.version_string,
        "engine": scene.render.engine,
        "device": args.device,
        "engineInfo": engine_info,
        "demo": bool(args.demo),
        "inBlend": args.in_blend,
        "out": os.path.abspath(out_path),
        "bytes": os.path.getsize(out_path),
        "elapsedMs": elapsed_ms,
        "scene": scene.name,
        "objectCount": len(scene.objects),
        "objectsByType": type_counts,
        "meshes": meshes,
        "totalVertices": total_vertices,
        "totalTriangles": total_triangles,
        "materials": [m.name for m in bpy.data.materials],
        "images": images,
        "actions": len(bpy.data.actions),
        "keepCameras": bool(args.keep_cameras),
        "keepLights": bool(args.keep_lights),
    }


def main():
    args = parse_args()
    if args.in_blend and args.demo:
        raise ValueError("--in and --demo are mutually exclusive")
    started = time.perf_counter()
    out_path = os.path.abspath(args.out)
    out_dir = os.path.dirname(out_path)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)

    if args.demo:
        build_demo_scene()
    elif args.in_blend:
        bpy.ops.wm.open_mainfile(filepath=os.path.abspath(args.in_blend))

    engine_info = {}
    configure_engine(bpy.context.scene, args, engine_info)
    export_glb(out_path, args.keep_cameras, args.keep_lights)
    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 1)
    stats = collect_stats(out_path, elapsed_ms, args, engine_info)

    if args.stats_out:
        stats_path = os.path.abspath(args.stats_out)
        stats_dir = os.path.dirname(stats_path)
        if stats_dir:
            os.makedirs(stats_dir, exist_ok=True)
        with open(stats_path, "w", encoding="utf-8") as fh:
            json.dump(stats, fh, ensure_ascii=False, indent=2)
            fh.write("\n")

    print("[blender-export] " + json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:  # noqa: BLE001 - 无头脚本统一输出可读错误并以非零退出
        traceback.print_exc()
        sys.exit(1)