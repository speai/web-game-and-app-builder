#!/usr/bin/env python3
"""bowling（保龄球道 · Strike Lane 3D）程序化建模（Blender 5.3.1 无头）。
用法：blender -b --factory-startup --python assets-src/bowling/blender/build_assets.py -- --out-dir assets-src/bowling/blender [--only ball,pin]

坐标约定：three 坐标 (x, y-up, z) → Blender (x, -z, y)。球道从 Blender y=0（犯规线）延伸到 y=+18.29（头瓶），y=+19.3 为回球墙。
"""
import argparse
import json
import math
import os

import bpy
from mathutils import Euler

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
TEX_DIR = os.path.join(ROOT, "apps", "bowling", "public", "assets", "textures")
OUT_DIR = HERE

ONLY = []


def hex_lin(h):
    h = h.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def c(u):
        return u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4

    return (c(r), c(g), c(b), 1.0)


def _set(bsdf, names, value):
    for n in names if isinstance(names, (list, tuple)) else [names]:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return


def mat(name, base="#ffffff", metallic=0.0, roughness=0.55, emit=None, emit_strength=0.0, coat=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    _set(bsdf, "Base Color", hex_lin(base))
    _set(bsdf, "Metallic", metallic)
    _set(bsdf, "Roughness", roughness)
    if emit:
        _set(bsdf, ["Emission Color", "Emission"], hex_lin(emit))
        _set(bsdf, ["Emission Strength"], emit_strength)
    if coat > 0:
        _set(bsdf, ["Coat Weight", "Clearcoat"], coat)
        _set(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.06)
    return m


def mat_tex(name, img_name, roughness=0.32, metallic=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    path = os.path.join(TEX_DIR, img_name)
    if not os.path.exists(path):
        raise RuntimeError("texture missing: " + path)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(path)
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.0, 2.2, 1.0)
    coord = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    _set(bsdf, "Roughness", roughness)
    _set(bsdf, "Metallic", metallic)
    return m


def obj_finish(name, material, smooth=False, bevel=0.0):
    o = bpy.context.active_object
    o.name = name
    if material:
        o.data.materials.append(material)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    if bevel > 0:
        mod = o.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return o


def box(name, pos, size, material, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=pos)
    o = bpy.context.active_object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj_finish(name, material, bevel=bevel)


def cyl(name, pos, radius, depth, material, vertices=24, rot=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=vertices, location=pos, rotation=rot)
    return obj_finish(name, material, smooth=smooth)


def sphere(name, pos, radius, material, seg=20, rings=12, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=radius, location=pos)
    o = bpy.context.active_object
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj_finish(name, material, smooth=True)


def cone(name, pos, r1, r2, depth, material, rot=(0, 0, 0), vertices=20):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=pos, rotation=rot)
    return obj_finish(name, material, smooth=True)


def torus(name, pos, major, minor, material, rot=(0, 0, 0), major_seg=32, minor_seg=10):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=major_seg, minor_segments=minor_seg, location=pos, rotation=rot)
    return obj_finish(name, material, smooth=True)


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
        for b in list(block):
            if b.users == 0:
                block.remove(b)


# --------------------------------------------------------------------------- 模型


def build_ball():
    body = mat("BallBody", "#16122e", metallic=0.25, roughness=0.12, coat=1.0)
    sphere("BallCore", (0, 0, 0), 0.1085, body, seg=32, rings=20)
    c1 = mat("BallRingCyan", "#25d9ff", metallic=0.2, roughness=0.25, emit="#25d9ff", emit_strength=0.8)
    c2 = mat("BallRingMagenta", "#ff3e9d", metallic=0.2, roughness=0.25, emit="#ff3e9d", emit_strength=0.8)
    c3 = mat("BallRingGold", "#ffc857", metallic=0.5, roughness=0.22, emit="#ffc857", emit_strength=0.5)
    torus("RingA", (0, 0, 0), 0.1088, 0.0048, c1, rot=(math.radians(90), 0, 0))
    torus("RingB", (0, 0, 0), 0.1088, 0.0048, c2, rot=(math.radians(62), math.radians(28), 0))
    torus("RingC", (0, 0, 0), 0.1088, 0.0048, c3, rot=(math.radians(118), math.radians(-28), 0))
    hole = mat("BallHole", "#05040c", roughness=0.9)
    for i, (hx, hy, hz) in enumerate(((0.026, 0, 0.086), (0.056, 0, 0.045), (0.062, 0, -0.008))):
        sphere(f"Hole{i}", (hx, hy, hz), 0.019, hole, seg=12, rings=8, scale=(1, 1, 0.55))


def build_pin():
    ivory = mat("PinIvory", "#f6f0df", roughness=0.24, coat=0.9)
    red = mat("PinStripe", "#e3264f", roughness=0.3, emit="#e3264f", emit_strength=0.15)
    profile = [
        (0.0, 0.0), (0.040, 0.0), (0.050, 0.016), (0.058, 0.045), (0.061, 0.078), (0.056, 0.112),
        (0.045, 0.148), (0.034, 0.185), (0.027, 0.220), (0.025, 0.244), (0.030, 0.272), (0.034, 0.298),
        (0.032, 0.322), (0.025, 0.344), (0.015, 0.362), (0.000, 0.381),
    ]
    seg = 24
    verts = []
    faces = []
    for r, z in profile:
        for s in range(seg):
            a = 2 * math.pi * s / seg
            verts.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(len(profile) - 1):
        for s in range(seg):
            a = i * seg + s
            b = i * seg + (s + 1) % seg
            c = (i + 1) * seg + (s + 1) % seg
            d = (i + 1) * seg + s
            faces.append((a, b, c, d))
    mesh = bpy.data.meshes.new("PinMesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    o = bpy.data.objects.new("PinBody", mesh)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(ivory)
    for p in o.data.polygons:
        p.use_smooth = True
    # 颈环两道
    for z, r in ((0.263, 0.0312), (0.289, 0.0342)):
        bpy.ops.mesh.primitive_cylinder_add(radius=r + 0.0015, depth=0.013, vertices=seg, location=(0, 0, z))
        ring = bpy.context.active_object
        ring.name = f"PinBand{z:.3f}"
        ring.data.materials.append(red)
        for p in ring.data.polygons:
            p.use_smooth = True
    # 底部高光小环（装饰）
    torus("PinFootRing", (0, 0, 0.012), 0.047, 0.003, red, major_seg=24, minor_seg=6)


def build_guide_dot():
    glow = mat("GuideGlow", "#fff3c4", roughness=0.3, emit="#ffd37a", emit_strength=5.0)
    sphere("GuideDot", (0, 0, 0), 0.05, glow, seg=14, rings=8)


def build_aim_arrow():
    glow = mat("AimCyan", "#35e6ff", roughness=0.25, emit="#35e6ff", emit_strength=3.6)
    # 箭头指向 three -Z → Blender +Y
    cone("AimTip", (0, 0.22, 0), 0.12, 0.0, 0.44, glow, rot=(math.radians(-90), 0, 0))
    box("AimShaft", (0, -0.08, 0), (0.07, 0.22, 0.03), glow, bevel=0.01)


LANE_LEN = 18.29
LANE_W = 1.066


def build_lane():
    lane_mat = mat_tex("LaneSurface", "tex-bowling-lane-wood.jpg", roughness=0.26, metallic=0.05)
    approach = mat("Approach", "#2a2238", roughness=0.3, metallic=0.1)
    gutter = mat("Gutter", "#10121e", metallic=0.7, roughness=0.22)
    cap = mat("CapBoard", "#171326", metallic=0.35, roughness=0.35)
    foul = mat("FoulLine", "#ff5a7a", roughness=0.35, emit="#ff5a7a", emit_strength=1.2)
    wall = mat("HallWall", "#141122", roughness=0.7)
    back = mat("BackStop", "#0d0b18", roughness=0.6)
    sign = mat("SignPanel", "#e9f6ff", roughness=0.4, emit="#9be7ff", emit_strength=1.6)
    hood = mat("ReturnHood", "#1d1a2e", metallic=0.45, roughness=0.3)
    screen = mat("ConsoleScreen", "#06101e", roughness=0.2, emit="#2ad9ff", emit_strength=1.2)
    ball_mats = [mat("RackBallA", "#ff3e9d", roughness=0.18, coat=1.0), mat("RackBallB", "#2ad9ff", roughness=0.18, coat=1.0), mat("RackBallC", "#ffc857", roughness=0.18, coat=1.0)]

    # 助走区 + 主球道 + 边沟
    box("Approach", (0, -0.85, -0.06), (4.2, 2.0, 0.12), approach)
    box("LaneSurface", (0, LANE_LEN / 2, -0.05), (LANE_W, LANE_LEN, 0.1), lane_mat)
    for s in (-1, 1):
        box(f"Gutter{s}", (s * 0.602, LANE_LEN / 2, -0.075), (0.136, LANE_LEN, 0.07), gutter)
        box(f"Cap{s}", (s * 0.705, LANE_LEN / 2, -0.035), (0.07, LANE_LEN + 0.6, 0.11), cap)
    box("FoulLine", (0, -0.02, 0.008), (LANE_W, 0.035, 0.016), foul)
    # 球道标记（7 个瞄准箭头）
    mark = mat("LaneMark", "#f3dfb8", roughness=0.5, emit="#f3dfb8", emit_strength=0.15)
    for i in range(-3, 4):
        lay = 3.6 + abs(i) * 0.5
        rot = math.radians(i * 6)
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.045, radius2=0.0, depth=0.012, location=(i * 0.105, lay, 0.004), rotation=(0, 0, rot))
        obj_finish(f"LaneMark{i}", mark, smooth=False)
    # 回球墙 / 遮罩机 / 招牌 / 记分屏
    box("BackStop", (0, LANE_LEN + 0.42, 0.55), (4.6, 0.35, 1.5), back)
    box("MaskUnit", (0, LANE_LEN + 0.32, 1.75), (4.8, 0.28, 0.75), back, bevel=0.04)
    box("SignPanel", (0, LANE_LEN + 0.16, 1.78), (2.6, 0.04, 0.42), sign)
    box("PinDeckLight", (0, LANE_LEN + 0.12, 2.08), (2.9, 0.04, 0.05), sign)
    # 两侧侧墙（空间框架）
    for s in (-1, 1):
        box(f"SideWall{s}", (s * 3.6, 9.6, 1.1), (0.16, 23.0, 2.2), wall)
    # 顶部横梁
    truss = mat("Truss", "#221c36", metallic=0.5, roughness=0.4)
    for y in (1.4, 6.2, 11.0, 15.8, 19.2):
        cyl(f"Truss{y}", (0, y, 3.45), 0.07, 7.0, truss, vertices=12, rot=(0, math.radians(90), 0))
    # 回球机（右侧）与记分台（左侧）
    box("BallReturnHood", (1.12, -0.35, 0.34), (0.38, 1.1, 0.68), hood, bevel=0.06)
    box("BallReturnTray", (1.12, -0.78, 0.5), (0.42, 0.62, 0.08), cap, bevel=0.03)
    for i in range(3):
        sphere(f"RackBall{i}", (1.12, -0.62 - i * 0.2, 0.62), 0.108, ball_mats[i], seg=18, rings=10)
    box("BallReturnBack", (1.12, 0.2, 0.55), (0.42, 0.12, 1.1), hood, bevel=0.04)
    box("Console", (-1.3, -0.45, 0.62), (0.62, 0.28, 1.24), hood, bevel=0.05)
    box("ConsoleScreen", (-1.3, -0.6, 0.92), (0.46, 0.03, 0.42), screen)
    # 两侧卡座（座位长椅）
    seat = mat("Seat", "#241a33", roughness=0.5)
    for s in (-1, 1):
        for k, y in enumerate((2.2, 6.0, 9.8, 13.6)):
            box(f"Bench{s}_{k}", (s * 2.15, y, 0.26), (0.62, 2.6, 0.5), seat, bevel=0.08)
            box(f"BenchBack{s}_{k}", (s * 2.38, y, 0.62), (0.16, 2.6, 0.72), seat, bevel=0.06)
        box(f"SideShelf{s}", (s * 1.72, 9.3, 0.12), (0.5, 18.0, 0.24), cap)
    # 侧边 LED 地脚灯带
    strip = mat("FloorStrip", "#59e8ff", roughness=0.3, emit="#59e8ff", emit_strength=1.6)
    for s in (-1, 1):
        box(f"FloorStrip{s}", (s * 1.5, 9.3, 0.02), (0.035, 18.2, 0.025), strip)


def build_env_neon():
    magenta = mat("NeonPink", "#ff4fa2", roughness=0.3, emit="#ff4fa2", emit_strength=3.2)
    cyan = mat("NeonCyan", "#35e8ff", roughness=0.3, emit="#35e8ff", emit_strength=3.2)
    purple = mat("NeonPurple", "#7b4dff", roughness=0.35, emit="#7b4dff", emit_strength=2.2)
    carpet = mat("NeonCarpet", "#181036", roughness=0.85)
    wallp = mat("NeonWallPanel", "#1a1238", roughness=0.45, metallic=0.2)
    # 菱格地毯
    box("Carpet", (0, 9.6, -0.14), (8.4, 24.0, 0.06), carpet)
    # 侧墙发光板 + 竖向霓虹灯管
    for s in (-1, 1):
        for k, y in enumerate((1.5, 4.2, 6.9, 9.6, 12.3, 15.0, 17.7)):
            box(f"WallPanel{s}_{k}", (s * 3.5, y, 1.3), (0.1, 2.3, 1.7), wallp, bevel=0.04)
            col = magenta if (k + (0 if s < 0 else 1)) % 2 == 0 else cyan
            box(f"NeonBar{s}_{k}", (s * 3.42, y, 1.45), (0.05, 0.08, 1.9), col)
            box(f"NeonCap{s}_{k}", (s * 3.42, y, 2.42), (0.05, 1.6, 0.06), col)
    # 顶部霓虹灯管（沿球道纵深）
    for s in (-1, 1):
        for k, (x, col) in enumerate(((s * 1.9, cyan), (s * 2.6, magenta), (s * 3.2, purple))):
            cyl(f"CeilTube{s}_{k}", (x, 9.6, 3.3), 0.035, 21.0, col, vertices=10, rot=(math.radians(90), 0, 0))
    # 门拱（球瓶上方）
    for s in (-1, 1):
        box(f"ArchPost{s}", (s * 2.35, 19.55, 1.8), (0.16, 0.16, 3.6), cyan)
    box("ArchTop", (0, 19.55, 3.55), (4.9, 0.16, 0.16), magenta)
    # 复古街机柜（两侧）
    cab = mat("ArcadeCab", "#2a1746", roughness=0.4)
    for s in (-1, 1):
        for y, col in ((3.2, magenta), (8.6, cyan), (14.2, purple)):
            box(f"Arcade{s}_{y}", (s * 2.75, y, 0.62), (0.55, 0.7, 1.24), cab, bevel=0.06)
            box(f"ArcadeScreen{s}_{y}", (s * 2.46, y, 0.86), (0.03, 0.48, 0.36), col)
    # 复古吊灯球
    for s in (-1, 1):
        for y in (2.0, 7.5, 13.0, 17.5):
            sphere(f"GlobeLamp{s}_{y}", (s * 1.35, y, 3.02), 0.16, purple, seg=14, rings=8)


def build_env_wood():
    oak = mat("WarmOak", "#6b4226", roughness=0.62)
    oak_dark = mat("WarmOakDark", "#3a2416", roughness=0.68)
    brass = mat("Brass", "#c79a4a", metallic=0.85, roughness=0.28)
    lamp = mat("WarmLamp", "#ffe3a8", roughness=0.3, emit="#ffd089", emit_strength=3.0)
    leather = mat("Leather", "#5a2a22", roughness=0.55)
    carpet = mat("WoodCarpet", "#3b2420", roughness=0.9)
    # 暖色地毯
    box("Carpet", (0, 9.6, -0.14), (8.4, 24.0, 0.06), carpet)
    # 橡木墙板 + 腰线
    for s in (-1, 1):
        for k, y in enumerate((1.5, 4.2, 6.9, 9.6, 12.3, 15.0, 17.7)):
            box(f"OakPanel{s}_{k}", (s * 3.5, y, 1.15), (0.1, 2.2, 2.0), oak, bevel=0.03)
            box(f"OakTrim{s}_{k}", (s * 3.44, y, 1.92), (0.06, 2.1, 0.09), brass)
            box(f"OakBase{s}_{k}", (s * 3.44, y, 0.16), (0.07, 2.2, 0.2), oak_dark)
    # 顶部木格栅
    for y in (2.0, 4.2, 6.4, 8.6, 10.8, 13.0, 15.2, 17.4, 19.0):
        box(f"Beam{y}", (0, y, 3.25), (7.2, 0.16, 0.22), oak_dark, bevel=0.03)
    # 黄铜吊灯
    for s in (-1, 1):
        for y in (2.4, 6.6, 10.8, 15.0, 18.2):
            cyl(f"LampCord{s}_{y}", (s * 1.75, y, 2.85), 0.012, 0.8, brass, vertices=8)
            cone(f"LampShade{s}_{y}", (s * 1.75, y, 2.42), 0.24, 0.08, 0.2, brass, rot=(math.radians(180), 0, 0))
            sphere(f"LampBulb{s}_{y}", (s * 1.75, y, 2.36), 0.11, lamp, seg=14, rings=8)
    # 皮革卡座
    for s in (-1, 1):
        for y in (3.0, 8.0, 13.0, 17.4):
            box(f"BoothSeat{s}_{y}", (s * 2.45, y, 0.42), (0.78, 2.4, 0.32), leather, bevel=0.07)
            box(f"BoothBack{s}_{y}", (s * 2.72, y, 0.86), (0.2, 2.4, 0.9), leather, bevel=0.06)
            box(f"BoothBase{s}_{y}", (s * 2.45, y, 0.16), (0.74, 2.3, 0.3), oak_dark)
    # 球架（两侧后端，摆彩色球）
    ball_mats = [mat("ShelfBallA", "#e8523a", roughness=0.2, coat=1.0), mat("ShelfBallB", "#2a86ff", roughness=0.2, coat=1.0), mat("ShelfBallC", "#f2b134", roughness=0.2, coat=1.0), mat("ShelfBallD", "#7b3ef2", roughness=0.2, coat=1.0)]
    for s in (-1, 1):
        box(f"ShelfFrame{s}", (s * 3.05, 18.6, 0.95), (0.4, 2.6, 1.9), oak_dark, bevel=0.04)
        for k in range(4):
            box(f"ShelfBoard{s}_{k}", (s * 2.98, 18.6, 0.42 + k * 0.42), (0.46, 2.5, 0.06), oak)
            for j in range(4):
                sphere(f"ShelfBall{s}_{k}_{j}", (s * 2.9, 17.7 + j * 0.6, 0.56 + k * 0.42), 0.105, ball_mats[(j + k) % 4], seg=16, rings=10)
    # 门拱（暖木 + 黄铜灯带）
    for s in (-1, 1):
        box(f"WoodPost{s}", (s * 2.35, 19.55, 1.8), (0.2, 0.2, 3.6), oak, bevel=0.04)
    box("WoodArch", (0, 19.55, 3.62), (5.0, 0.2, 0.22), oak_dark, bevel=0.04)
    box("WoodArchLight", (0, 19.42, 3.5), (3.6, 0.05, 0.06), lamp)


def build_env_space():
    purple = mat("SpaceNebula", "#6a3dff", roughness=0.35, emit="#6a3dff", emit_strength=2.2)
    cyan = mat("SpaceCyan", "#41f0d6", roughness=0.3, emit="#41f0d6", emit_strength=3.0)
    pink = mat("SpacePink", "#ff4ec8", roughness=0.3, emit="#ff4ec8", emit_strength=2.6)
    floor = mat("SpaceDeck", "#0a0722", roughness=0.28, metallic=0.5)
    panel = mat("SpacePanel", "#151038", roughness=0.4, metallic=0.35)
    star = mat("StarGlow", "#eaf7ff", roughness=0.3, emit="#cfe9ff", emit_strength=4.0)
    planet = mat("PlanetBody", "#4b2f8c", roughness=0.6)
    planet2 = mat("PlanetBody2", "#185f8c", roughness=0.55)
    ringm = mat("PlanetRing", "#8ae8ff", roughness=0.4, emit="#8ae8ff", emit_strength=1.2)
    # 星舰甲板地面
    box("SpaceDeck", (0, 9.6, -0.14), (8.6, 24.2, 0.06), floor)
    # 两侧倾斜星舰壁板 + 发光灯条
    for s in (-1, 1):
        for k, y in enumerate((1.6, 4.3, 7.0, 9.7, 12.4, 15.1, 17.8)):
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(s * 3.55, y, 1.45))
            o = bpy.context.active_object
            o.scale = (0.12, 2.3, 2.4)
            o.rotation_euler = Euler((0, math.radians(s * 12), 0))
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
            obj_finish(f"HullPanel{s}_{k}", panel, bevel=0.04)
            col = cyan if k % 2 == 0 else purple
            box(f"HullStrip{s}_{k}", (s * 3.35, y, 1.55), (0.05, 0.08, 2.2), col)
            box(f"HullLine{s}_{k}", (s * 3.3, y, 2.5), (0.05, 1.7, 0.06), cyan if k % 2 == 1 else pink)
    # 穹顶星点
    import random
    random.seed(20261243)
    for i in range(46):
        x = random.uniform(-3.0, 3.0)
        y = random.uniform(0.5, 19.5)
        z = random.uniform(3.1, 4.1)
        sphere(f"Star{i}", (x, y, z), random.uniform(0.035, 0.075), star, seg=8, rings=6)
    # 两侧悬浮行星（带环）
    for s, y, r, pm, col in ((-1, 6.0, 0.85, planet, ringm), (1, 11.8, 1.0, planet2, pink)):
        sphere(f"Planet{s}", (s * 2.75, y, 2.55), r, pm, seg=24, rings=16)
        torus(f"PlanetRingA{s}", (s * 2.75, y, 2.55), r * 1.45, 0.035, col, rot=(math.radians(72), math.radians(18 * s), 0))
    # 太空拱门（球瓶上方半圆环 + 双柱）
    for s in (-1, 1):
        cone(f"SpacePillar{s}", (s * 2.4, 19.55, 1.5), 0.28, 0.16, 3.0, panel, vertices=6)
        box(f"PillarGlow{s}", (s * 2.4, 19.35, 1.6), (0.06, 0.06, 2.4), cyan)
    torus("SpaceArch", (0, 19.55, 3.1), 2.4, 0.09, purple, rot=(math.radians(90), 0, 0), major_seg=40, minor_seg=8)
    # 悬浮水晶（两侧，尖锥朝上）
    for s in (-1, 1):
        for k, (y, z, col) in enumerate(((3.4, 2.9, pink), (8.2, 2.75, cyan), (14.0, 2.9, pink))):
            cone(f"Crystal{s}_{k}", (s * 1.65, y, z), 0.16, 0.0, 0.5, col, vertices=6, rot=(math.radians(180), 0, 0))
            cone(f"CrystalLow{s}_{k}", (s * 1.65, y, z - 0.3), 0.16, 0.0, 0.3, col, vertices=6)


BUILDERS = {
    "ball": build_ball,
    "pin": build_pin,
    "guide-dot": build_guide_dot,
    "aim-arrow": build_aim_arrow,
    "lane": build_lane,
    "env-neon": build_env_neon,
    "env-wood": build_env_wood,
    "env-space": build_env_space,
}


def main():
    global ONLY
    argv = os.sys.argv[os.sys.argv.index("--") + 1 :] if "--" in os.sys.argv else []
    out_dir = OUT_DIR
    i = 0
    while i < len(argv):
        if argv[i] == "--out-dir":
            out_dir = argv[i + 1]
            i += 2
        elif argv[i] == "--only":
            ONLY = [s for s in argv[i + 1].split(",") if s]
            i += 2
        else:
            i += 1
    os.makedirs(out_dir, exist_ok=True)
    names = ONLY or list(BUILDERS.keys())
    built = []
    for name in names:
        if name not in BUILDERS:
            raise SystemExit("unknown model: " + name)
        clear()
        BUILDERS[name]()
        bpy.context.scene.name = f"bl_{name}"
        path = os.path.join(out_dir, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        built.append({"name": name, "bytes": os.path.getsize(path)})
        print(f"[bowling-blender] built {name} ({os.path.getsize(path)} B)")
    print("[bowling-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()