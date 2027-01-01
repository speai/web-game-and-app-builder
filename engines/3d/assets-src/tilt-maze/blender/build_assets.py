#!/usr/bin/env python3
"""tilt-maze 程序化建模（Blender 5.3.1 无头）——把全部 .blend 源文件重建出来。

用法：
  blender -b --factory-startup --python assets-src/tilt-maze/blender/build_assets.py -- \
      --out-dir assets-src/tilt-maze/blender [--only tile-floor,star]

之后由 scripts/tilt-maze-blender.mjs 调用 tools/blender/export.py 把每个 .blend 导出成 GLB。
坐标约定（Blender）：+X 向右（→ glTF +X = 棋盘 col 方向），+Y 向屏幕内（→ glTF −Z = 棋盘 row 方向），+Z 向上（→ glTF +Y）。
格子模型原点 = 格子中心；地砖顶面在 z=0（球心 y=+0.32 时正好贴地）。棋盘面在 glTF XZ 平面，镜头从 +Z（Blender −Y）方向俯视。

顶点色 AO：对地砖 / 墙体 / 挡板等大面对象写入 "Col" 颜色属性（按高度从 LO 到 HI 渐变，底部更暗），
由 tools/blender/export.py 以 COLOR_0 导出（export_vertex_color='ACTIVE'）；three.js 会把 COLOR_0 乘到 baseColor 上，
得到「烘焙好的接触阴影」观感。带 ComfyUI 贴图的对象不写顶点色（避免贴图被二次压暗）。
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
TEX_DIR = os.path.join(ROOT, "apps", "tilt-maze", "public", "assets", "textures")


# ----------------------------------------------------------------------------- 基础工具
def hex_lin(h):
    h = h.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def c(u):
        return u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4

    return (c(r), c(g), c(b), 1.0)


def _set_input(bsdf, names, value):
    for n in names if isinstance(names, (list, tuple)) else [names]:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return True
    return False


def mat_pbr(name, base, metallic=0.0, roughness=0.6, emit=None, emit_strength=0.0, coat=0.0, coat_rough=0.05):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf is None:
        for n in m.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                bsdf = n
                break
    if bsdf is None:
        raise RuntimeError("Principled BSDF not found for " + name)
    _set_input(bsdf, "Base Color", hex_lin(base))
    _set_input(bsdf, "Metallic", metallic)
    _set_input(bsdf, "Roughness", roughness)
    if emit is not None:
        _set_input(bsdf, ["Emission Color", "Emission"], hex_lin(emit))
        _set_input(bsdf, ["Emission Strength"], emit_strength)
    if coat > 0:
        _set_input(bsdf, ["Coat Weight", "Clearcoat"], coat)
        _set_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], coat_rough)
    return m


def mat_textured(name, image_path, roughness=0.4, metallic=0.0):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    if not os.path.exists(image_path):
        raise RuntimeError("texture missing: " + image_path)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(image_path, check_existing=True)
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    # 0.16.0 材质 2.0：若存在同源派生法线贴图（<name>-normal.jpg），经 Normal Map 节点接入 Principled Normal，
    # glTF 导出为 normalTexture（three.js 自动启用微表面高光细节）。
    _normal_path = os.path.splitext(image_path)[0] + "-normal.jpg"
    if os.path.exists(_normal_path):
        _ntex = nt.nodes.new("ShaderNodeTexImage")
        _ntex.image = bpy.data.images.load(_normal_path, check_existing=True)
        try:
            _ntex.image.colorspace_settings.name = "Non-Color"
        except Exception:
            pass
        _ntex.interpolation = "Linear"
        _nmap = nt.nodes.new("ShaderNodeNormalMap")
        _nmap.inputs["Strength"].default_value = 1.0
        nt.links.new(_ntex.outputs["Color"], _nmap.inputs["Color"])
        nt.links.new(_nmap.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return m


def _activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def _finish(obj, name, mat=None, smooth=False):
    obj.name = name
    if mat is not None:
        obj.data.materials.append(mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def add_box(name, size, loc, mat=None, bevel=0.0, rot=(0.0, 0.0, 0.0), smooth=False, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = size
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0.0:
        mod = o.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(35)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return _finish(o, name, mat, smooth)


def add_cyl(name, radius, depth, loc, mat=None, vertices=16, rot=(0.0, 0.0, 0.0), smooth=True, radius2=None):
    if radius2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth)


def add_cone(name, r1, r2, depth, loc, mat=None, vertices=8, rot=(0.0, 0.0, 0.0), smooth=False):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth)


def add_ico(name, radius, loc, mat=None, subdiv=1, scale=(1.0, 1.0, 1.0), rot=(0.0, 0.0, 0.0), smooth=False):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, smooth)


def add_torus(name, major, minor, loc, mat=None, rot=(0.0, 0.0, 0.0), major_seg=36, minor_seg=10, smooth=True):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=major_seg, minor_segments=minor_seg, location=loc, rotation=rot
    )
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth)


def add_star(name, outer, inner, thickness, loc, mat=None):
    """五角星（立在 X-Z 平面，厚度沿 Y）。"""
    pts = []
    for k in range(10):
        a = math.pi / 2 + k * math.pi / 5.0
        r = outer if k % 2 == 0 else inner
        pts.append((math.cos(a) * r, math.sin(a) * r))
    th = thickness * 0.5
    verts = [(x, -th, z) for x, z in pts] + [(x, th, z) for x, z in pts]
    faces = [tuple(range(10)), tuple(range(10, 20))]
    for k in range(10):
        k2 = (k + 1) % 10
        faces.append((k, k2, 10 + k2, 10 + k))
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    o.location = loc
    return _finish(o, name, mat, smooth=False)


def apply_height_ao(obj, z0, z1, lo=0.58, hi=1.0):
    """按世界高度写顶点色 AO：z<=z0 处 lo，z>=z1 处 hi（线性过渡，gamma 感用 sqrt 平滑）。"""
    mesh = obj.data
    if not mesh.loops:
        return
    attr = mesh.color_attributes.get("Col")
    if attr is None:
        attr = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    mesh.color_attributes.active_color = attr
    mw = obj.matrix_world
    verts = mesh.vertices
    for loop in mesh.loops:
        v = mw @ verts[loop.vertex_index].co
        t = (v.z - z0) / max(1e-6, z1 - z0)
        t = 0.0 if t < 0.0 else 1.0 if t > 1.0 else t
        t = math.sqrt(t)
        b = lo + (hi - lo) * t
        attr.data[loop.index].color = (b, b, b, 1.0)


# ----------------------------------------------------------------------------- 材质表
def mats():
    return {
        # 通用棋盘
        "floor_stone": mat_pbr("FloorStone", "#4e7d6f", metallic=0.06, roughness=0.42),
        "floor_inlay": mat_pbr("FloorInlay", "#d9c89a", metallic=0.4, roughness=0.34, emit="#3a2f15", emit_strength=0.25),
        "wall_body": mat_pbr("WallBody", "#1f4b49", metallic=0.12, roughness=0.5),
        "wall_cap": mat_pbr("WallCap", "#cfe0d2", metallic=0.18, roughness=0.36),
        "gold": mat_pbr("AccentGold", "#ffcf6b", metallic=0.85, roughness=0.24, emit="#ffb347", emit_strength=0.45),
        "pit_frame": mat_pbr("PitFrame", "#2a2f3a", metallic=0.65, roughness=0.34),
        "pit_void": mat_pbr("PitVoid", "#05070d", metallic=0.0, roughness=0.96, emit="#3a0d2e", emit_strength=0.9),
        "pit_hazard": mat_pbr("PitHazard", "#ff5c4d", metallic=0.1, roughness=0.4, emit="#ff3b30", emit_strength=2.4),
        "flipper_brass": mat_pbr("FlipperBrass", "#b07a3a", metallic=0.6, roughness=0.3),
        "flipper_glow": mat_pbr("FlipperGlow", "#ffd166", metallic=0.2, roughness=0.35, emit="#ffd166", emit_strength=1.9),
        "conv_belt": mat_pbr("ConvBelt", "#22303a", metallic=0.3, roughness=0.55),
        "conv_arrow": mat_pbr("ConvArrow", "#ffb35c", metallic=0.2, roughness=0.4, emit="#ff9a3d", emit_strength=1.7),
        "goal_stone": mat_pbr("GoalStone", "#355a55", metallic=0.22, roughness=0.4),
        "goal_glow": mat_pbr("GoalGlow", "#ffd98a", metallic=0.1, roughness=0.3, emit="#ffb84d", emit_strength=2.5),
        "star_gold": mat_pbr("StarGold", "#ffcf4d", metallic=0.85, roughness=0.2, emit="#ffb020", emit_strength=1.7),
        "ball_glass": mat_pbr("BallGlass", "#1fa87c", metallic=0.28, roughness=0.07, emit="#0d5c46", emit_strength=0.3, coat=1.0, coat_rough=0.03),
        "ball_band": mat_pbr("BallBand", "#ffd06b", metallic=0.9, roughness=0.22, emit="#ffb347", emit_strength=0.65),
        "mover_metal": mat_pbr("MoverMetal", "#39414f", metallic=0.78, roughness=0.3),
        "mover_glow": mat_pbr("MoverGlow", "#ff8a4d", metallic=0.15, roughness=0.4, emit="#ff5e2b", emit_strength=2.4),
        # 主题装饰
        "garden_stone": mat_pbr("GardenStone", "#4a7d6a", metallic=0.08, roughness=0.5),
        "garden_gold": mat_pbr("GardenGold", "#ffce7a", metallic=0.8, roughness=0.3),
        "garden_glow": mat_pbr("GardenGlow", "#ffe2a8", metallic=0.0, roughness=0.3, emit="#ffd27a", emit_strength=2.1),
        "garden_leaf": mat_pbr("GardenLeaf", "#2e7d5b", metallic=0.0, roughness=0.6),
        "machine_dark": mat_pbr("MachineDark", "#3a3f46", metallic=0.82, roughness=0.34),
        "machine_brass": mat_pbr("MachineBrass", "#ffc061", metallic=0.88, roughness=0.26),
        "machine_glow": mat_pbr("MachineGlow", "#ffb04d", metallic=0.1, roughness=0.35, emit="#ffb04d", emit_strength=2.3),
        "celestial_gold": mat_pbr("CelestialGold", "#ffd98a", metallic=0.86, roughness=0.24),
        "crystal_blue": mat_pbr("CrystalBlue", "#4a7dff", metallic=0.1, roughness=0.12, emit="#3a6bff", emit_strength=1.25),
        "celestial_ring": mat_pbr("CelestialRing", "#9fc4ff", metallic=0.6, roughness=0.3, emit="#6aa8ff", emit_strength=0.9),
        "celestial_spark": mat_pbr("CelestialSpark", "#ffe09a", metallic=0.2, roughness=0.3, emit="#ffe09a", emit_strength=2.5),
    }


# ----------------------------------------------------------------------------- 各模型
def build_tile_floor(M):
    slab = add_box("FloorSlab", (0.92, 0.92, 0.2), (0, 0, -0.1), M["floor_stone"], bevel=0.045)
    apply_height_ao(slab, -0.2, 0.0, lo=0.56, hi=1.0)
    inlay = add_box("FloorInlayPlate", (0.66, 0.66, 0.034), (0, 0, 0.012), M["floor_inlay"], bevel=0.014)
    apply_height_ao(inlay, 0.0, 0.03, lo=0.86, hi=1.0)


def build_tile_wall(M):
    body = add_box("WallBody", (0.96, 0.96, 0.6), (0, 0, 0.3), M["wall_body"], bevel=0.07)
    apply_height_ao(body, 0.0, 0.6, lo=0.5, hi=0.96)
    cap = add_box("WallCap", (0.82, 0.82, 0.1), (0, 0, 0.64), M["wall_cap"], bevel=0.035)
    apply_height_ao(cap, 0.58, 0.7, lo=0.82, hi=1.0)
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        add_ico(f"WallStud{i}", 0.045, (sx * 0.36, sy * 0.36, 0.7), M["gold"], subdiv=1)


def build_tile_pit(M):
    add_box("PitFrameA", (0.1, 0.98, 0.12), (0.45, 0, 0.0), M["pit_frame"], bevel=0.025)
    add_box("PitFrameB", (0.1, 0.98, 0.12), (-0.45, 0, 0.0), M["pit_frame"], bevel=0.025)
    add_box("PitFrameC", (0.82, 0.1, 0.12), (0, 0.45, 0.0), M["pit_frame"], bevel=0.025)
    add_box("PitFrameD", (0.82, 0.1, 0.12), (0, -0.45, 0.0), M["pit_frame"], bevel=0.025)
    add_box("PitVoid", (0.86, 0.86, 0.02), (0, 0, -0.34), M["pit_void"])
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        add_box(f"PitLamp{i}", (0.075, 0.075, 0.05), (sx * 0.43, sy * 0.43, 0.065), M["pit_hazard"])


def build_tile_flipper(M):
    plank = add_box("FlipperPlank", (0.96, 0.56, 0.1), (0, 0, -0.03), M["flipper_brass"], bevel=0.028)
    apply_height_ao(plank, -0.08, 0.02, lo=0.7, hi=1.0)
    for i, x in enumerate((-0.26, 0.0, 0.26)):
        add_box(f"FlipperGlow{i}", (0.09, 0.4, 0.024), (x, 0, 0.026), M["flipper_glow"], bevel=0.008)
    add_cyl("FlipperHinge", 0.055, 0.86, (0, -0.34, 0.0), M["pit_frame"], vertices=12, rot=(0, math.radians(90), 0))
    add_ico("FlipperHingeCapL", 0.08, (-0.45, -0.34, 0.0), M["gold"], subdiv=1)
    add_ico("FlipperHingeCapR", 0.08, (0.45, -0.34, 0.0), M["gold"], subdiv=1)


def build_tile_conveyor(M):
    base = add_box("ConvBase", (0.94, 0.94, 0.14), (0, 0, -0.07), M["conv_belt"], bevel=0.03)
    apply_height_ao(base, -0.14, 0.0, lo=0.62, hi=1.0)
    for i, x in enumerate((-0.26, 0.0, 0.26)):
        add_box(f"ConvArrow{i}A", (0.3, 0.06, 0.035), (x - 0.055, 0.105, 0.02), M["conv_arrow"], bevel=0.01, rot=(0, 0, 0.72))
        add_box(f"ConvArrow{i}B", (0.3, 0.06, 0.035), (x - 0.055, -0.105, 0.02), M["conv_arrow"], bevel=0.01, rot=(0, 0, -0.72))


def build_tile_goal(M):
    add_cyl("GoalDais", 0.45, 0.1, (0, 0, -0.03), M["goal_stone"], vertices=36)
    add_cyl("GoalGlowDisc", 0.3, 0.03, (0, 0, 0.03), M["goal_glow"], vertices=36)
    add_torus("GoalRing", 0.42, 0.04, (0, 0, 0.05), M["gold"], major_seg=40, minor_seg=10)
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        add_ico(f"GoalPost{i}", 0.06, (sx * 0.37, sy * 0.37, 0.12), M["gold"], subdiv=1)


def build_star(M):
    add_star("Star", 0.25, 0.11, 0.09, (0, 0, 0), M["star_gold"])


def build_ball(M):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=0.32, location=(0, 0, 0))
    ball = bpy.context.active_object
    _finish(ball, "BallCore", M["ball_glass"], smooth=True)
    add_torus("BallBandEquator", 0.322, 0.022, (0, 0, 0), M["ball_band"], major_seg=40, minor_seg=8)
    add_torus("BallBandMeridian", 0.322, 0.022, (0, 0, 0), M["ball_band"], rot=(math.radians(90), 0, 0), major_seg=40, minor_seg=8)
    add_ico("BallGem", 0.06, (0, 0, 0.335), M["gold"], subdiv=2, scale=(1.0, 1.0, 0.6))


def build_mover(M):
    body = add_box("MoverBody", (0.34, 0.74, 0.46), (0, 0, 0.23), M["mover_metal"], bevel=0.05)
    apply_height_ao(body, 0.0, 0.46, lo=0.55, hi=1.0)
    add_box("MoverGlowTop", (0.12, 0.64, 0.06), (0, 0, 0.49), M["mover_glow"], bevel=0.018)
    add_box("MoverGlowSideA", (0.36, 0.06, 0.1), (0, 0.3, 0.3), M["mover_glow"], bevel=0.015)
    add_box("MoverGlowSideB", (0.36, 0.06, 0.1), (0, -0.3, 0.3), M["mover_glow"], bevel=0.015)
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        add_ico(f"MoverBolt{i}", 0.04, (sx * 0.135, sy * 0.3, 0.465), M["gold"], subdiv=1)


def add_gear_stack(prefix, cx, cy, z0, M, teeth=8, r=0.5, depth=0.16):
    add_cyl(f"{prefix}Gear", r, depth, (cx, cy, z0), M["machine_brass"], vertices=24)
    for i in range(teeth):
        a = 2 * math.pi * i / teeth
        add_box(
            f"{prefix}Tooth{i}",
            (0.16, 0.16, depth),
            (cx + math.cos(a) * (r + 0.04), cy + math.sin(a) * (r + 0.04), z0),
            M["machine_brass"],
            rot=(0, 0, a),
        )


def build_env_garden(M):
    tex = mat_textured("GardenPedestalTex", os.path.join(TEX_DIR, "tex-garden-stone.jpg"), roughness=0.42, metallic=0.05)
    add_cyl("GardenPedestal", 6.9, 0.55, (0, 0, -0.52), tex, vertices=56)
    add_torus("GardenRim", 6.9, 0.17, (0, 0, -0.5), M["garden_gold"], major_seg=72, minor_seg=10)
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        cx, cy = sx * 6.05, sy * 6.05
        add_box(f"GardenPillar{i}", (0.36, 0.36, 1.5), (cx, cy, 0.36), M["garden_stone"], bevel=0.05)
        add_box(f"GardenPillarBase{i}", (0.54, 0.54, 0.2), (cx, cy, -0.16), M["garden_stone"], bevel=0.04)
        add_ico(f"GardenOrb{i}", 0.25, (cx, cy, 1.34), M["garden_glow"], subdiv=2)
        add_cone(f"GardenRoof{i}", 0.32, 0.04, 0.26, (cx, cy, 1.68), M["garden_stone"], vertices=8)
    for i, (px, py) in enumerate(((7.05, 0), (-7.05, 0), (0, 7.05), (0, -7.05))):
        add_cyl(f"GardenTrunk{i}", 0.09, 0.5, (px, py, -0.25), M["garden_stone"], vertices=10)
        add_cone(f"GardenTopiary{i}", 0.36, 0.02, 0.95, (px, py, 0.45), M["garden_leaf"], vertices=10, smooth=True)


def build_env_machine(M):
    tex = mat_textured("MachinePedestalTex", os.path.join(TEX_DIR, "tex-machine-brass.jpg"), roughness=0.32, metallic=0.7)
    add_cyl("MachinePedestal", 6.9, 0.55, (0, 0, -0.52), tex, vertices=56)
    add_torus("MachineRim", 6.9, 0.16, (0, 0, -0.5), M["machine_dark"], major_seg=72, minor_seg=10)
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        cx, cy = sx * 6.05, sy * 6.05
        add_cyl(f"MachineBase{i}", 0.56, 0.3, (cx, cy, -0.22), M["machine_dark"], vertices=20)
        add_gear_stack(f"MachineGearA{i}", cx, cy, 0.0, M, teeth=8, r=0.5, depth=0.16)
        add_cyl(f"MachineAxle{i}", 0.14, 1.5, (cx, cy, 0.55), M["machine_dark"], vertices=14)
        add_gear_stack(f"MachineGearB{i}", cx, cy, 0.95, M, teeth=6, r=0.34, depth=0.12)
        add_ico(f"MachineLamp{i}", 0.13, (cx, cy, 1.42), M["machine_glow"], subdiv=1)
    for i, (px, py) in enumerate(((7.05, 0), (-7.05, 0), (0, 7.05), (0, -7.05))):
        add_cyl(f"MachinePipe{i}", 0.1, 1.5, (px, py, 0.35), M["machine_dark"], vertices=12)
        add_cyl(f"MachinePipeCap{i}", 0.19, 0.2, (px, py, 1.12), M["machine_brass"], vertices=14)
        add_torus(f"MachinePipeBand{i}", 0.12, 0.04, (px, py, 0.45), M["machine_glow"], major_seg=20, minor_seg=8)


def build_env_celestial(M):
    tex = mat_textured("CelestialPedestalTex", os.path.join(TEX_DIR, "tex-celestial-marble.jpg"), roughness=0.22, metallic=0.35)
    add_cyl("CelestialPedestal", 6.9, 0.55, (0, 0, -0.52), tex, vertices=56)
    add_torus("CelestialRim", 6.9, 0.14, (0, 0, -0.5), M["celestial_gold"], major_seg=72, minor_seg=10)
    add_torus("CelestialRingA", 7.55, 0.065, (0, 0, 0.28), M["celestial_ring"], rot=(0.36, 0.0, 0.0), major_seg=96, minor_seg=8)
    add_torus("CelestialRingB", 7.55, 0.065, (0, 0, 0.28), M["celestial_ring"], rot=(-0.36, 0.0, 0.6), major_seg=96, minor_seg=8)
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        cx, cy = sx * 6.05, sy * 6.05
        add_box(f"CelestialBase{i}", (0.58, 0.58, 0.26), (cx, cy, -0.16), M["celestial_gold"], bevel=0.05, rot=(0, 0, math.radians(45)))
        add_cone(f"CelestialSpire{i}", 0.32, 0.02, 1.95, (cx, cy, 0.95), M["crystal_blue"], vertices=4, rot=(0, 0, math.radians(45)))
    for i, (px, pz) in enumerate(((6.95, 1.15), (-6.95, 1.35), (1.1, 1.25), (-1.1, 1.5))):
        if i < 2:
            add_ico(f"CelestialSpark{i}", 0.16, (px, 0, pz), M["celestial_spark"], subdiv=1)
        else:
            add_ico(f"CelestialSpark{i}", 0.16, (0, px, pz), M["celestial_spark"], subdiv=1)


BUILDERS = {
    "tile-floor": build_tile_floor,
    "tile-wall": build_tile_wall,
    "tile-pit": build_tile_pit,
    "tile-flipper": build_tile_flipper,
    "tile-conveyor": build_tile_conveyor,
    "tile-goal": build_tile_goal,
    "star": build_star,
    "ball": build_ball,
    "mover": build_mover,
    "env-garden": build_env_garden,
    "env-machine": build_env_machine,
    "env-celestial": build_env_celestial,
}


def join_by_material():
    """把同材质的网格合并成一个对象 → 每个 GLB 的 draw call = 材质数（满足 ≤140 calls 预算）。"""
    groups = {}
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        mat = obj.data.materials[0].name if obj.data.materials and obj.data.materials[0] is not None else "__none__"
        groups.setdefault(mat, []).append(obj)
    for mat, objs in groups.items():
        if len(objs) < 2:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        merged = bpy.context.view_layer.objects.active
        merged.name = f"{mat}_grp"
        merged.data.name = f"{mat}_grpMesh"


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--only", default="")
    args = parser.parse_args(argv)
    out_dir = os.path.abspath(args.out_dir)
    os.makedirs(out_dir, exist_ok=True)
    names = [n.strip() for n in args.only.split(",") if n.strip()] or list(BUILDERS.keys())
    built = []
    for name in names:
        if name not in BUILDERS:
            raise SystemExit(f"unknown model: {name}")
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        scene.name = f"TM_{name}"
        scene.unit_settings.system = "METRIC"
        M = mats()
        BUILDERS[name](M)
        join_by_material()
        path = os.path.join(out_dir, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        built.append({"name": name, "bytes": os.path.getsize(path), "objects": len(scene.objects)})
        print(f"[tilt-blender:build] built {name} objects={len(scene.objects)} bytes={os.path.getsize(path)}")
    print("[tilt-blender] " + json.dumps({"ok": True, "built": built}, ensure_ascii=False))


if __name__ == "__main__":
    main()