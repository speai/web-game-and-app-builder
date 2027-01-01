#!/usr/bin/env python3
"""kart-lap（迷你卡丁 · Kart Lap）原创 Blender 资产：22 个 GLB。
- kart：卡丁车（Paint 可换色车身 + 四轮独立节点 Wheel_FL/FR/RL/RR + 车手 + 车灯 Glow）
- start-arch / grandstand / billboard / flag / cone / tire-stack（通用赛场套件）
- coast：palm / lighthouse / beach-umbrella / surfboard / mountain
- neon：neon-tower-a / neon-tower-b / neon-arch / streetlight / holo-sign
- snow：snow-pine / snow-rock / snow-crystal / snow-lodge / snowman
坐标约定：three (x, y-up, z) → Blender (x, -z, y)；车头 / 正面朝 three -Z；底面 y=0。
用法：blender -b --factory-startup --python assets-src/kart-lap/blender/build_assets.py -- --out-dir assets-src/kart-lap/blender [--only kart,...]
"""
import argparse
import json
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = HERE
ONLY = []
R90 = math.radians(90)
PI = math.pi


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


def mat(name, base="#ffffff", metallic=0.0, roughness=0.55, emit=None, emit_strength=0.0):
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
    return m


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.lights, bpy.data.cameras, bpy.data.images):
        for b in list(block):
            if b.users == 0:
                block.remove(b)


def finish(name, material, smooth=False, bevel=0.0):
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
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(40)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return o


def box(name, pos, size, material, bevel=0.0, rx=0.0, ry=0.0, rz=0.0, smooth=False):
    loc = (pos[0], -pos[2], pos[1])
    rot = (rx, -rz, ry)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(name, material, smooth=smooth, bevel=bevel)


def cyl(name, pos, radius, depth, material, axis="y", bevel=0.0, vertices=16, smooth=True, rx=0.0, ry=0.0, rz=0.0, r2=None):
    loc = (pos[0], -pos[2], pos[1])
    rot = (0.0, 0.0, 0.0)
    if axis == "x":
        rot = (0.0, R90, 0.0)
    elif axis == "z":
        rot = (R90, 0.0, 0.0)
    if rx or ry or rz:
        rot = (rot[0] + rx, rot[1] - rz, rot[2] + ry)
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=vertices, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=r2, depth=depth, location=loc, rotation=rot)
    return finish(name, material, smooth=smooth, bevel=bevel)


def sphere(name, pos, radius, material, scale=(1, 1, 1), seg=16, rings=10, rx=0.0, ry=0.0, rz=0.0):
    loc = (pos[0], -pos[2], pos[1])
    rot = (rx, -rz, ry)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (scale[0], scale[2], scale[1])
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(name, material, smooth=True)


def torus(name, pos, major, minor, material, axis="y", major_seg=20, minor_seg=8, rx=0.0, ry=0.0, rz=0.0):
    loc = (pos[0], -pos[2], pos[1])
    rot = (0.0, 0.0, 0.0)
    if axis == "z":
        rot = (R90, 0.0, 0.0)
    elif axis == "x":
        rot = (0.0, R90, 0.0)
    if rx or ry or rz:
        rot = (rot[0] + rx, rot[1] - rz, rot[2] + ry)
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=major_seg, minor_segments=minor_seg, location=loc, rotation=rot)
    return finish(name, material, smooth=True)


def mesh_three(name, verts, faces, materials, mat_idx=None, smooth=True, double_sided=False):
    """用 three 坐标系 (x 右, y 上, z 前/后) 直接构建网格：自动换算到 Blender (x, -z, y)。"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(v[0], -v[2], v[1]) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    mats = materials if isinstance(materials, (list, tuple)) else [materials]
    for m in mats:
        me.materials.append(m)
    if mat_idx is not None:
        for p, mi in zip(me.polygons, mat_idx):
            p.material_index = mi
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    if double_sided:
        mats[0].use_backface_culling = False
        if len(mats) > 1:
            mats[1].use_backface_culling = False
    bpy.context.view_layer.objects.active = obj
    return obj


# ---------------------------------------------------------------- 材质

def materials():
    return {
        "Paint": mat("Paint", "#ff5a4e", 0.25, 0.34),
        "PaintAlt": mat("PaintAlt", "#1f2430", 0.35, 0.4),
        "Dark": mat("Dark", "#23262d", 0.2, 0.62),
        "Metal": mat("Metal", "#b9c2cc", 0.85, 0.28),
        "MetalDark": mat("MetalDark", "#4a505a", 0.75, 0.36),
        "Tire": mat("Tire", "#16171a", 0.0, 0.9),
        "Glow": mat("Glow", "#fff2c2", 0.0, 0.3, emit="#fff2c2", emit_strength=4.0),
        "GlowRed": mat("GlowRed", "#ff3b30", 0.0, 0.3, emit="#ff3b30", emit_strength=3.5),
        "GlowWarm": mat("GlowWarm", "#ffb347", 0.0, 0.3, emit="#ffb347", emit_strength=3.0),
        "Banner": mat("Banner", "#e8eef5", 0.0, 0.6),
        "Glass": mat("Glass", "#a9d8ff", 0.1, 0.08, emit="#7fc6ff", emit_strength=0.8),
        "Leaf": mat("Leaf", "#2f9e5f", 0.0, 0.68),
        "Pine": mat("Pine", "#1f6b4a", 0.0, 0.72),
        "Bark": mat("Bark", "#8a5a36", 0.0, 0.8),
        "BarkDark": mat("BarkDark", "#5e3d24", 0.0, 0.85),
        "LeafDark": mat("LeafDark", "#1f7a4e", 0.0, 0.62),
        "Snow": mat("Snow", "#f4f8ff", 0.0, 0.5),
        "Stone": mat("Stone", "#8b929c", 0.0, 0.85),
        "Ice": mat("Ice", "#9fe8ff", 0.1, 0.15, emit="#6fd4ff", emit_strength=1.1),
        "NeonCyan": mat("NeonCyan", "#28e7ff", 0.0, 0.3, emit="#28e7ff", emit_strength=4.5),
        "NeonPink": mat("NeonPink", "#ff3fa4", 0.0, 0.3, emit="#ff3fa4", emit_strength=4.5),
        "NeonPurple": mat("NeonPurple", "#8c5bff", 0.0, 0.3, emit="#8c5bff", emit_strength=3.5),
        "White": mat("White", "#f2f4f7", 0.0, 0.55),
        "Orange": mat("Orange", "#ff7a1a", 0.0, 0.55),
        "Red": mat("Red", "#e63946", 0.1, 0.5),
        "Wood": mat("Wood", "#9a6b3f", 0.0, 0.7),
        "Window": mat("Window", "#1b2740", 0.3, 0.12, emit="#ffd28a", emit_strength=1.6),
        "Cloud": mat("Cloud", "#ffffff", 0.0, 0.9),
        "PeakBase": mat("PeakBase", "#2f6b57", 0.0, 0.9),
        "PeakMid": mat("PeakMid", "#3f8768", 0.0, 0.86),
        "PeakSnow": mat("PeakSnow", "#f3f8ff", 0.0, 0.58),
        "TowerA": mat("TowerA", "#232a66", 0.35, 0.4),
        "TowerB": mat("TowerB", "#31236b", 0.4, 0.36),
        "WindowWarm": mat("WindowWarm", "#ffd28a", 0.0, 0.25, emit="#ffd28a", emit_strength=2.4),
    }


# ---------------------------------------------------------------- 资产

def build_kart(M):
    # 底盘 + 车身
    box("Chassis", (0, 0.3, 0), (1.05, 0.16, 1.86), M["Dark"], bevel=0.04)
    box("Body", (0, 0.46, 0.05), (0.92, 0.3, 1.22), M["Paint"], bevel=0.1)
    box("Nose", (0, 0.42, -0.72), (0.72, 0.22, 0.62), M["Paint"], bevel=0.09, rx=math.radians(-8))
    box("NoseStripe", (0, 0.54, -0.52), (0.22, 0.04, 0.72), M["White"])
    box("SidePodL", (-0.58, 0.36, 0.08), (0.24, 0.24, 0.98), M["Paint"], bevel=0.07)
    box("SidePodR", (0.58, 0.36, 0.08), (0.24, 0.24, 0.98), M["Paint"], bevel=0.07)
    box("Floor", (0, 0.19, 0.0), (1.38, 0.06, 1.58), M["Dark"], bevel=0.02)
    box("RearBumper", (0, 0.34, 0.94), (1.16, 0.16, 0.16), M["MetalDark"], bevel=0.05)
    box("FrontWing", (0, 0.24, -0.98), (1.26, 0.07, 0.22), M["PaintAlt"], bevel=0.03)
    box("FrontWingTipL", (-0.64, 0.3, -0.98), (0.06, 0.18, 0.26), M["Paint"])
    box("FrontWingTipR", (0.64, 0.3, -0.98), (0.06, 0.18, 0.26), M["Paint"])
    # 尾翼
    box("SpoilerWing", (0, 0.88, 0.9), (1.24, 0.07, 0.34), M["Paint"], bevel=0.03, rx=math.radians(8))
    box("SpoilerPostL", (-0.42, 0.72, 0.88), (0.06, 0.32, 0.08), M["Dark"])
    box("SpoilerPostR", (0.42, 0.72, 0.88), (0.06, 0.32, 0.08), M["Dark"])
    box("SpoilerEndL", (-0.64, 0.9, 0.9), (0.05, 0.2, 0.42), M["PaintAlt"])
    box("SpoilerEndR", (0.64, 0.9, 0.9), (0.05, 0.2, 0.42), M["PaintAlt"])
    # 座椅 + 车手
    box("Seat", (0, 0.55, 0.42), (0.56, 0.26, 0.46), M["Dark"], bevel=0.07, rx=math.radians(-12))
    sphere("Torso", (0, 0.72, 0.44), 0.24, M["Paint"], scale=(0.95, 1.05, 0.72))
    sphere("Helmet", (0, 1.0, 0.38), 0.21, M["White"], scale=(1, 0.95, 1.05))
    box("Visor", (0, 1.02, 0.19), (0.3, 0.11, 0.08), M["Glass"], bevel=0.03)
    box("HelmetStripe", (0, 1.2, 0.39), (0.08, 0.04, 0.36), M["Paint"])
    # 方向盘 + 转向柱
    torus("SteeringWheel", (0, 0.7, -0.18), 0.14, 0.03, M["Dark"], axis="y", rx=math.radians(55))
    cyl("SteerColumn", (0, 0.6, -0.3), 0.03, 0.3, M["MetalDark"], axis="z")
    # 车灯
    sphere("HeadlightL", (-0.36, 0.44, -0.94), 0.075, M["Glow"])
    sphere("HeadlightR", (0.36, 0.44, -0.94), 0.075, M["Glow"])
    box("TailLightL", (-0.36, 0.5, 0.98), (0.2, 0.07, 0.04), M["GlowRed"])
    box("TailLightR", (0.36, 0.5, 0.98), (0.2, 0.07, 0.04), M["GlowRed"])
    # 排气管
    cyl("ExhaustL", (-0.22, 0.38, 1.04), 0.06, 0.24, M["Metal"], axis="z")
    cyl("ExhaustR", (0.22, 0.38, 1.04), 0.06, 0.24, M["Metal"], axis="z")
    # 号码牌
    cyl("NumberPlate", (0, 0.6, -0.71), 0.16, 0.03, M["White"], axis="z", rx=math.radians(60))
    # 四轮：独立节点，原点在轮心（上层父级移动到轮心位置）
    wheels = [("Wheel_FL", -0.68, -0.58), ("Wheel_FR", 0.68, -0.58), ("Wheel_RL", -0.68, 0.62), ("Wheel_RR", 0.68, 0.62)]
    for wname, wx, wz in wheels:
        t = torus(wname, (wx, 0.28, wz), 0.2, 0.09, M["Tire"], axis="x", major_seg=18, minor_seg=8)
        cyl(wname + "_Hub", (wx, 0.28, wz), 0.11, 0.2, M["Metal"], axis="x", vertices=10)
        # 轮子对象原点落在轮心（局部 X 轴为轮轴）
        bpy.ops.object.select_all(action="DESELECT")
        t.select_set(True)
        bpy.context.view_layer.objects.active = t
        bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
        t.select_set(False)


def build_start_arch(M):
    for sx in (-1, 1):
        box(f"Pillar{sx}", (sx * 5.2, 2.6, 0), (0.6, 5.2, 0.8), M["PaintAlt"], bevel=0.08)
        box(f"PillarStripe{sx}", (sx * 5.2, 1.5, 0.42), (0.66, 0.42, 0.04), M["NeonCyan"])
        box(f"PillarGlow{sx}", (sx * 5.2, 4.0, 0.42), (0.66, 0.2, 0.04), M["NeonPink"])
        sphere(f"Beacon{sx}", (sx * 5.2, 5.4, 0), 0.22, M["Glow"])
    box("Beam", (0, 4.95, 0), (11.0, 0.62, 0.9), M["Dark"], bevel=0.08)
    box("BannerPanel", (0, 4.25, 0), (9.4, 1.25, 0.12), M["Banner"], bevel=0.02)
    box("BannerFrameTop", (0, 4.92, 0.08), (9.6, 0.1, 0.1), M["NeonCyan"])
    box("BannerFrameBot", (0, 3.58, 0.08), (9.6, 0.1, 0.1), M["NeonCyan"])
    for i in range(5):
        x = -4.4 + i * 2.2
        sphere(f"Light{i}", (x, 5.5, 0), 0.16, M["GlowRed"] if i < 2 else M["MetalDark"])


def build_grandstand(M):
    box("Base", (0, 0.35, 0), (9.0, 0.7, 4.6), M["Dark"], bevel=0.05)
    for r in range(4):
        y = 0.85 + r * 0.55
        z = -1.5 + r * 0.95
        box(f"Bench{r}", (0, y, z), (8.6, 0.34, 0.9), M["MetalDark"], bevel=0.03)
        box(f"Seat{r}", (0, y + 0.2, z), (8.4, 0.12, 0.82), M["Paint"], bevel=0.04)
        for c in range(6):
            x = -3.5 + c * 1.4
            if (r + c) % 3 == 0:
                sphere(f"Fan{r}_{c}", (x, y + 0.48, z), 0.2, M["Paint"], scale=(0.9, 1.0, 0.7))
                sphere(f"FanHead{r}_{c}", (x, y + 0.78, z), 0.14, M["White"])
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(f"RoofPost{sx}_{sz}", (sx * 4.3, 2.5, sz * 2.0), 0.11, 3.6, M["MetalDark"], vertices=10)
    box("Roof", (0, 4.45, 0.1), (9.6, 0.22, 5.2), M["Paint"], bevel=0.08, rx=math.radians(-5))
    box("RoofTrim", (0, 4.3, 2.68), (9.6, 0.12, 0.08), M["NeonCyan"])
    box("RoofGlow", (0, 4.2, -2.4), (8.0, 0.1, 0.16), M["Glow"])


def build_palm(M):
    """热带椰子树：弯曲带环纹的连续树干（12 环 × 10 边）+ 12 片羽状下垂棕榈叶（V 形截面 + 锯齿叶缘）+ 椰果。"""
    trunk_h = 5.7
    rings = 14
    seg = 10
    verts = []
    faces = []
    for i in range(rings + 1):
        t = i / rings
        cy = trunk_h * t
        cx = 0.62 * (t ** 1.9)
        # 底部板根外扩 + 中段略粗 + 顶部收细 + 环状节纹
        r = 0.23 + 0.15 * math.exp(-t * 10.0) - 0.07 * t + 0.018 * math.sin(t * math.pi * 9.0)
        for j in range(seg):
            a = j * 2 * PI / seg
            verts.append((cx + math.cos(a) * r, cy, math.sin(a) * r))
    for i in range(rings):
        for j in range(seg):
            a = i * seg + j
            b = i * seg + (j + 1) % seg
            c = (i + 1) * seg + (j + 1) % seg
            d = (i + 1) * seg + j
            faces.append((a, b, c, d))
    # 顶盖
    top_ring = rings * seg
    top_center = len(verts)
    verts.append((0.62, trunk_h + 0.12, 0.0))
    for j in range(seg):
        faces.append((top_ring + j, top_ring + (j + 1) % seg, top_center))
    mesh_three("Trunk", verts, faces, M["Bark"], smooth=True)

    # 树冠球 + 椰果
    cx_top = 0.62
    sphere("Crown", (cx_top, trunk_h + 0.02, 0), 0.3, M["BarkDark"], seg=12, rings=8)
    for i in range(4):
        a = i * (PI / 2) + 0.5
        sphere(f"Coconut{i}", (cx_top + math.cos(a) * 0.26, trunk_h - 0.12, math.sin(a) * 0.26), 0.17, M["BarkDark"], seg=10, rings=7)

    # 羽状叶：V 形截面（中脊抬高，两侧下垂）+ 锯齿边缘；12 片大叶下垂 + 4 片新叶抬头
    def frond(name, azimuth, length, lift, droop, width, material):
        stations = 11
        v = []
        f = []
        for k in range(stations):
            u = k / (stations - 1)
            radial = length * u
            y = trunk_h + 0.08 + lift * u - droop * (u ** 2.1)
            # 叶缘展开：中段最宽，末端收成尖；锯齿让边缘有羽片感
            span = width * (math.sin(min(1.0, u * 1.04) * PI) ** 0.62) * (0.82 + 0.18 * (1 if k % 2 == 0 else -1) * (0.4 + 0.6 * u))
            if k == stations - 1:
                span = 0.015
            drift = 0.34 * u  # 叶片后掠
            ca, sa = math.cos(azimuth), math.sin(azimuth)
            rx, rz = ca * radial, sa * radial
            sx, sz = -sa, ca  # 横向
            v.append((cx_top + rx - sa * drift * 0.0, y + 0.07, rz))  # 0 中脊
            v.append((cx_top + rx + sx * span + ca * drift, y - 0.11 * abs(span) / max(width, 0.001) - 0.04, rz + sz * span + sa * drift))  # 1 左缘
            v.append((cx_top + rx - sx * span + ca * drift, y - 0.11 * abs(span) / max(width, 0.001) - 0.04, rz - sz * span + sa * drift))  # 2 右缘
        for k in range(stations - 1):
            a = k * 3
            b = (k + 1) * 3
            f.append((a, a + 1, b + 1, b))      # 左半叶
            f.append((a, b, b + 2, a + 2))      # 右半叶
        mesh_three(name, v, f, material, smooth=True, double_sided=True)

    for i in range(12):
        a = i * (2 * PI / 12) + 0.18
        low = i % 2 == 0
        frond(f"Frond{i}", a, 2.75 if low else 2.45, 0.98 if low else 0.75, 2.05 if low else 1.75, 0.46, M["Leaf"] if i % 3 else M["LeafDark"])
    for i in range(4):
        a = i * (PI / 2) + 0.6
        frond(f"FrondUp{i}", a, 1.75, 1.62, 1.35, 0.34, M["LeafDark"])


def build_lighthouse(M):
    cyl("Base", (0, 0.35, 0), 1.45, 0.7, M["Stone"], vertices=14)
    n = 5
    y = 0.7
    r = 1.1
    for i in range(n):
        h = 1.5
        cyl(f"Tower{i}", (0, y + h / 2, 0), r, h, M["Paint"] if i % 2 == 0 else M["White"], vertices=16, r2=r * 0.88)
        y += h
        r *= 0.88
    cyl("Gallery", (0, y + 0.12, 0), r + 0.42, 0.24, M["MetalDark"], vertices=18)
    for i in range(8):
        a = i * PI / 4
        cyl(f"Post{i}", (math.cos(a) * (r + 0.34), y + 0.48, math.sin(a) * (r + 0.34)), 0.035, 0.56, M["Metal"], vertices=6)
    cyl("LampRoom", (0, y + 0.85, 0), r * 0.78, 1.0, M["Glow"], vertices=14)
    cyl("Roof", (0, y + 1.72, 0), r * 0.95, 0.75, M["PaintAlt"], vertices=14, r2=0.06)
    sphere("Finial", (0, y + 2.18, 0), 0.14, M["Metal"])
    box("Door", (0, 1.15, 1.02), (0.56, 0.95, 0.12), M["Wood"], bevel=0.03)


def build_beach_umbrella(M):
    """沙滩遮阳伞：倾斜伞杆 + 16 瓣红白相间伞面（带下垂伞檐）+ 圆底座。"""
    cyl("Base", (0, 0.08, 0), 0.36, 0.16, M["Stone"], vertices=14)
    # 伞杆略倾
    cyl("Pole", (0.06, 1.22, 0), 0.045, 2.45, M["White"], vertices=8, rz=0.06)
    apex = (0.105, 2.62, 0.0)
    seg = 16
    rim_r = 1.52
    verts = [apex]
    for j in range(seg):
        a = j * 2 * PI / seg
        # 花瓣交替略高低，模拟伞骨撑起的波浪伞檐
        r = rim_r * (1.0 if j % 2 == 0 else 0.92)
        y = 2.02 if j % 2 == 0 else 2.1
        verts.append((0.105 + math.cos(a) * r, y, math.sin(a) * r))
    faces = []
    midx = []
    for j in range(seg):
        faces.append((0, 1 + j, 1 + (j + 1) % seg))
        midx.append(0 if j % 2 == 0 else 1)
    # 伞檐小垂边
    base_ring = len(verts)
    for j in range(seg):
        x, y, z = verts[1 + j]
        verts.append((x * 1.0, y - 0.13, z))
    for j in range(seg):
        a = 1 + j
        b = 1 + (j + 1) % seg
        faces.append((a, base_ring + j, base_ring + (j + 1) % seg, b))
        midx.append(0 if j % 2 == 0 else 1)
    mesh_three("Canopy", verts, faces, [M["Paint"], M["White"]], mat_idx=midx, smooth=False, double_sided=True)


def build_surfboard(M):
    sphere("Board", (0, 0.28, 0), 0.36, M["Paint"], scale=(0.5, 0.14, 2.1), seg=16, rings=10)
    box("Stripe", (0, 0.37, 0), (0.12, 0.02, 1.35), M["White"])
    # 板立着：用 rz 旋转 90°
    for o in bpy.data.objects:
        if o.name in ("Board", "Stripe"):
            o.rotation_euler = (R90, 0, 0)
            o.location.z += 0.75


def build_cone(M):
    box("ConeBase", (0, 0.04, 0), (0.5, 0.08, 0.5), M["Orange"], bevel=0.02)
    cyl("ConeBody", (0, 0.4, 0), 0.2, 0.68, M["Orange"], vertices=12, r2=0.045)
    cyl("ConeStripe", (0, 0.4, 0), 0.135, 0.14, M["White"], vertices=12, r2=0.105)


def build_tire_stack(M):
    for i in range(3):
        torus(f"Tire{i}", (0, 0.16 + i * 0.3, 0), 0.42, 0.15, M["Tire"], major_seg=18, minor_seg=8)
        torus(f"Rim{i}", (0, 0.16 + i * 0.3, 0), 0.24, 0.035, M["MetalDark"], major_seg=16, minor_seg=6)


def build_neon_tower_a(M):
    box("Tower", (0, 9, 0), (6.0, 18, 6.0), M["TowerA"], bevel=0.12)
    box("TowerCrown", (0, 17.6, 0), (5.4, 0.7, 5.4), M["TowerB"], bevel=0.08)
    box("RoofDeck", (0, 18.2, 0), (6.4, 0.5, 6.4), M["MetalDark"], bevel=0.06)
    for i in range(6):
        y = 2.2 + i * 2.8
        m = M["NeonCyan"] if i % 2 == 0 else M["NeonPink"]
        box(f"Band{i}", (0, y, 0), (6.12, 0.2, 6.12), m)
        for f in range(4):
            a = f * PI / 2
            ox = math.sin(a) * 3.03
            oz = math.cos(a) * 3.03
            box(f"Win{i}_{f}", (ox, y - 1.1, oz), (2.8 if f % 2 == 0 else 0.1, 0.56, 0.1 if f % 2 == 0 else 2.8), M["Window"] if (i + f) % 3 else M["WindowWarm"])
    cyl("Antenna", (0, 20.4, 0), 0.1, 4.2, M["MetalDark"], vertices=8)
    sphere("Beacon", (0, 22.6, 0), 0.3, M["GlowRed"])


def build_neon_tower_b(M):
    box("Tower", (0, 12, 0), (5.0, 24, 5.0), M["TowerB"], bevel=0.12)
    box("TowerBase", (0, 1.2, 0), (6.0, 2.2, 6.0), M["TowerA"], bevel=0.1)
    for sx in (-2.55, 2.55):
        for sz in (-2.55, 2.55):
            box(f"Strip{sx}_{sz}", (sx, 12, sz), (0.16, 23.4, 0.16), M["NeonCyan"] if sx > 0 else M["NeonPink"])
    for i in range(7):
        y = 2.0 + i * 3.2
        box(f"Crown{i}", (0, y, 0), (5.16, 0.2, 5.16), M["NeonPurple"])
        for f in range(4):
            a = f * PI / 2
            ox = math.sin(a) * 2.53
            oz = math.cos(a) * 2.53
            box(f"WinB{i}_{f}", (ox, y + 1.3, oz), (2.2 if f % 2 == 0 else 0.1, 0.5, 0.1 if f % 2 == 0 else 2.2), M["Window"] if (i + f) % 2 else M["WindowWarm"])
    box("SignBoard", (0, 16.5, 2.7), (4.2, 3.2, 0.18), M["Banner"], bevel=0.03)
    box("SignFrameTop", (0, 18.15, 2.82), (4.4, 0.12, 0.1), M["NeonPink"])
    box("SignFrameBot", (0, 14.85, 2.82), (4.4, 0.12, 0.1), M["NeonPink"])
    cyl("Antenna", (0, 25.0, 0), 0.08, 2.2, M["Metal"])
    sphere("Beacon", (0, 26.2, 0), 0.26, M["Glow"])


def build_neon_arch(M):
    for sx in (-1, 1):
        box(f"Leg{sx}", (sx * 4.9, 2.7, 0), (0.5, 5.4, 0.6), M["Dark"], bevel=0.06)
        box(f"LegNeon{sx}", (sx * 4.9, 2.7, 0.32), (0.12, 5.0, 0.06), M["NeonCyan"])
    box("Top", (0, 5.1, 0), (10.2, 0.5, 0.7), M["Dark"], bevel=0.06)
    box("TopNeon", (0, 5.1, 0.36), (9.6, 0.12, 0.06), M["NeonPink"])
    for i in range(9):
        x = -4.0 + i
        box(f"Pulse{i}", (x, 5.36, 0.3), (0.5, 0.3, 0.06), M["NeonPurple"] if i % 2 else M["NeonCyan"])


def build_streetlight(M):
    cyl("Pole", (0, 2.5, 0), 0.09, 5.0, M["MetalDark"], vertices=10)
    box("Arm", (0.7, 5.0, 0), (1.6, 0.1, 0.12), M["MetalDark"])
    box("Lamp", (1.45, 4.9, 0), (0.58, 0.12, 0.3), M["Glow"])
    cyl("Base", (0, 0.15, 0), 0.22, 0.3, M["Dark"], vertices=10)


def build_holo_sign(M):
    cyl("Pole", (0, 2.1, 0), 0.13, 4.2, M["MetalDark"], vertices=10)
    box("Board", (0, 4.6, 0), (4.6, 2.2, 0.22), M["Banner"], bevel=0.04)
    box("FrameTop", (0, 5.78, 0), (4.8, 0.14, 0.3), M["NeonCyan"])
    box("FrameBot", (0, 3.42, 0), (4.8, 0.14, 0.3), M["NeonPink"])
    box("FrameL", (-2.36, 4.6, 0), (0.14, 2.3, 0.3), M["NeonPurple"])
    box("FrameR", (2.36, 4.6, 0), (0.14, 2.3, 0.3), M["NeonPurple"])


def build_snow_pine(M):
    cyl("Trunk", (0, 0.55, 0), 0.2, 1.1, M["Bark"], vertices=10, r2=0.14)
    for i, (y, r, hgt) in enumerate([(1.45, 1.35, 1.7), (2.55, 1.05, 1.5), (3.55, 0.75, 1.3)]):
        cone = cyl(f"Tier{i}", (0, y, 0), r, hgt, M["Pine"], vertices=12, r2=0.05)
        # 积雪：略大的浅色薄锥压在每层顶部
        cyl(f"SnowCap{i}", (0, y + hgt * 0.2, 0), r * 0.7, hgt * 0.42, M["Snow"], vertices=12, r2=0.03)
        del cone


def build_snow_rock(M):
    sphere("Rock", (0, 0.62, 0), 0.85, M["Stone"], scale=(1.15, 0.95, 1.0), seg=10, rings=7)
    sphere("RockSmall", (0.7, 0.32, 0.35), 0.45, M["Stone"], scale=(1.0, 0.8, 1.1), seg=8, rings=6)
    sphere("SnowTop", (0, 1.12, 0), 0.62, M["Snow"], scale=(1.1, 0.35, 0.95), seg=10, rings=6)


def build_snow_crystal(M):
    for i, (x, z, r, h, tilt) in enumerate([(0, 0, 0.22, 2.1, 0.0), (0.45, 0.1, 0.15, 1.35, 0.28), (-0.38, -0.12, 0.16, 1.5, -0.3), (0.05, 0.42, 0.13, 1.0, 0.18)]):
        cyl(f"Crystal{i}", (x, h / 2, z), r, h, M["Ice"], vertices=6, r2=0.02, rx=tilt, rz=i * 0.4)


def build_snow_lodge(M):
    box("Base", (0, 0.35, 0), (5.6, 0.7, 4.2), M["Stone"], bevel=0.08)
    box("Walls", (0, 1.75, 0), (5.0, 2.1, 3.6), M["Wood"], bevel=0.06)
    # 人字屋顶（两片斜板）
    box("RoofL", (-1.25, 3.2, 0), (3.4, 0.24, 4.4), M["PaintAlt"], ry=math.radians(-32))
    box("RoofR", (1.25, 3.2, 0), (3.4, 0.24, 4.4), M["PaintAlt"], ry=math.radians(32))
    box("SnowRoofL", (-1.32, 3.42, 0), (3.1, 0.14, 4.2), M["Snow"], ry=math.radians(-32))
    box("SnowRoofR", (1.32, 3.42, 0), (3.1, 0.14, 4.2), M["Snow"], ry=math.radians(32))
    for sx in (-1.4, 1.4):
        box(f"Window{sx}", (sx, 1.9, 1.84), (1.0, 0.9, 0.1), M["Window"], bevel=0.03)
        box(f"WindowFrame{sx}", (sx, 1.9, 1.88), (1.18, 0.12, 0.06), M["Snow"])
        box(f"WindowFrameV{sx}", (sx, 1.9, 1.88), (0.12, 1.08, 0.06), M["Snow"])
    box("Door", (0, 1.35, 1.86), (0.85, 1.5, 0.1), M["Dark"], bevel=0.04)
    box("DoorGlow", (0, 1.25, 1.91), (0.5, 0.5, 0.04), M["GlowWarm"])
    box("Chimney", (1.5, 3.4, -0.8), (0.55, 1.6, 0.55), M["Stone"])
    box("ChimneySnow", (1.5, 4.22, -0.8), (0.65, 0.14, 0.65), M["Snow"])
    box("Porch", (0, 0.82, 2.0), (2.2, 0.16, 0.7), M["Wood"])
    box("PorchLamp", (1.0, 2.3, 1.94), (0.16, 0.22, 0.12), M["GlowWarm"])


def build_snowman(M):
    sphere("BallBottom", (0, 0.5, 0), 0.5, M["Snow"])
    sphere("BallMid", (0, 1.18, 0), 0.36, M["Snow"])
    sphere("BallHead", (0, 1.72, 0), 0.26, M["Snow"])
    for sx in (-1, 1):
        sphere(f"Eye{sx}", (sx * 0.09, 1.78, 0.23), 0.035, M["Dark"])
    cyl("Nose", (0, 1.72, 0.33), 0.05, 0.26, M["Orange"], axis="z", r2=0.005, rx=R90)
    for i, y in enumerate([1.08, 1.26, 1.44]):
        sphere(f"Button{i}", (0, y, 0.34 if i < 2 else 0.3), 0.045, M["Dark"])
    cyl("HatBrim", (0, 2.0, 0), 0.34, 0.06, M["Dark"], vertices=14)
    cyl("HatCrown", (0, 2.2, 0), 0.22, 0.36, M["Dark"], vertices=14)
    box("Scarf", (0, 1.46, 0), (0.5, 0.12, 0.44), M["Paint"], bevel=0.04)
    box("ScarfTail", (0.18, 1.25, 0.24), (0.13, 0.42, 0.08), M["Paint"])
    for sx in (-1, 1):
        cyl(f"Arm{sx}", (sx * 0.48, 1.24, 0), 0.03, 0.62, M["Bark"], axis="x", vertices=6, rz=sx * 0.35)


def build_flag(M):
    cyl("Pole", (0, 2.4, 0), 0.06, 4.8, M["White"], vertices=8)
    box("Flag", (0.72, 4.05, 0), (1.35, 0.8, 0.05), M["Paint"], bevel=0.03)
    box("FlagStripe", (0.72, 4.05, 0.03), (1.2, 0.18, 0.02), M["White"])


def build_billboard(M):
    for sx in (-1.9, 1.9):
        cyl(f"Post{sx}", (sx, 1.7, 0), 0.13, 3.4, M["MetalDark"], vertices=10)
    box("Board", (0, 4.3, 0), (5.6, 3.0, 0.24), M["Banner"], bevel=0.05)
    box("FrameTop", (0, 5.88, 0.16), (5.9, 0.16, 0.14), M["Metal"])
    box("FrameBot", (0, 2.72, 0.16), (5.9, 0.16, 0.14), M["Metal"])
    for sx in (-2.2, 2.2):
        box(f"Lamp{sx}", (sx, 5.98, 0.3), (0.7, 0.14, 0.3), M["Glow"])
    box("BackBrace", (0, 3.4, -0.22), (3.6, 0.16, 0.16), M["MetalDark"])


def build_mountain(M):
    """圆润的远景山体：20 边 × 7 环噪声轮廓，三段材质（山脚 / 山腰 / 山巅），带一座侧峰。"""
    def peak(name, ox, oz, base_r, height, mats, seed):
        rings = 9
        seg = 26
        verts = []
        faces = []
        midx = []
        verts.append((ox, height, oz))  # 0 顶点
        for i in range(1, rings + 1):
            t = i / rings
            base = base_r * (t ** 0.92)
            for j in range(seg):
                a = j * 2 * PI / seg
                # 山脊噪声：低频起伏 + 高频褶
                n = 1.0 + 0.13 * math.sin(3 * a + seed) + 0.07 * math.sin(7 * a + seed * 2.3) + 0.05 * math.sin(13 * a + seed * 0.7) * t
                r = base * n
                y = height * (1 - t) * (1.0 + 0.06 * math.sin(2 * a + seed * 1.7) * t)
                verts.append((ox + math.cos(a) * r, y, oz + math.sin(a) * r))
        # 顶点扇面
        for j in range(seg):
            faces.append((0, 1 + j, 1 + (j + 1) % seg))
            midx.append(2)
        for i in range(1, rings):
            for j in range(seg):
                a0 = 1 + (i - 1) * seg + j
                a1 = 1 + (i - 1) * seg + (j + 1) % seg
                b0 = 1 + i * seg + j
                b1 = 1 + i * seg + (j + 1) % seg
                faces.append((a0, b0, b1, a1))
                # 材质按环带 + 角向抖动决定雪线（雪帽锯齿边界，过渡带减小色阶）
                m = 2 if i <= 2 else (1 if i <= 5 else 0)
                if i == 2:
                    m = 2 if math.sin(j * 1.9 + seed) + math.sin(j * 0.8 + seed * 2.0) > -0.4 else 1
                if i == 5:
                    m = 1 if math.sin(j * 1.3 + seed) + math.sin(j * 0.6 + seed) > -0.2 else 0
                midx.append(m)
        mesh_three(name, verts, faces, mats, mat_idx=midx, smooth=True)

    mats = [M["PeakBase"], M["PeakMid"], M["PeakSnow"]]
    peak("Peak", 0, 0, 5.4, 6.0, mats, 1.3)
    peak("Shoulder", -3.9, 1.0, 3.4, 3.7, mats, 4.1)


BUILDERS = {
    "kart": build_kart,
    "start-arch": build_start_arch,
    "grandstand": build_grandstand,
    "palm": build_palm,
    "lighthouse": build_lighthouse,
    "beach-umbrella": build_beach_umbrella,
    "surfboard": build_surfboard,
    "cone": build_cone,
    "tire-stack": build_tire_stack,
    "neon-tower-a": build_neon_tower_a,
    "neon-tower-b": build_neon_tower_b,
    "neon-arch": build_neon_arch,
    "streetlight": build_streetlight,
    "holo-sign": build_holo_sign,
    "snow-pine": build_snow_pine,
    "snow-rock": build_snow_rock,
    "snow-crystal": build_snow_crystal,
    "snow-lodge": build_snow_lodge,
    "snowman": build_snowman,
    "flag": build_flag,
    "billboard": build_billboard,
    "mountain": build_mountain,
}


def tri_count(obj):
    if obj.type != "MESH":
        return 0
    me = obj.data
    return sum(max(1, len(p.vertices) - 2) for p in me.polygons)


def main():
    global OUT_DIR, ONLY
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", default=OUT_DIR)
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    OUT_DIR = args.out_dir
    os.makedirs(OUT_DIR, exist_ok=True)
    ONLY = [s for s in args.only.split(",") if s]
    names = ONLY or list(BUILDERS.keys())
    built = []
    for name in names:
        if name not in BUILDERS:
            raise SystemExit(f"unknown asset: {name}")
        clear()
        M = materials()
        BUILDERS[name](M)
        tris = sum(tri_count(o) for o in bpy.data.objects)
        blend = os.path.join(OUT_DIR, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=blend)
        built.append({"name": name, "tris": tris})
    print("[kart-lap-blender] " + json.dumps({"built": built}, ensure_ascii=False))


if __name__ == "__main__":
    main()