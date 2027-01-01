#!/usr/bin/env python3
"""hidden3d（找物房间 · Find It 3D）原创 Blender 资产：39 个 GLB。
- 三场景房间壳：attic-shell（魔法阁楼）/ toys-shell（玩具店）/ sub-shell（海底舱）
- 共享家具：shelf / rug / chest / floor-lamp / cushion / crate
- 阁楼 10 件找物：spellbook / crystal-ball / owl / potion / candle / key / pocket-watch / mushroom / teapot / wand
- 玩具店 10 件找物：teddy / robot / rocket / blocks / drum / top / train / kite / ball / dino
- 海底舱 10 件找物：dive-helmet / shell / starfish / pearl / anchor / compass / message-bottle / octopus / seahorse / bubble-lamp
坐标约定：three (x, y-up, z) → Blender (x, -z, y)；正面朝 three +Z（朝向镜头）；底面 y=0。
用法：blender -b --factory-startup --python assets-src/hidden3d/blender/build_assets.py -- --out-dir assets-src/hidden3d/blender [--only owl,teapot]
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
    bpy.context.scene.cursor.location = (0.0, 0.0, 0.0)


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


def ico(name, pos, radius, material, scale=(1, 1, 1), sub=2, rx=0.0, ry=0.0, rz=0.0, smooth=False):
    loc = (pos[0], -pos[2], pos[1])
    rot = (rx, -rz, ry)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (scale[0], scale[2], scale[1])
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(name, material, smooth=smooth)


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


def mesh_three(name, verts, faces, materials, mat_idx=None, smooth=False):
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
    bpy.context.view_layer.objects.active = obj
    obj.select_set(False)
    return obj


def join_objects(name, objs, origin=None):
    objs = [o for o in objs if o is not None]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    if origin is not None:
        bpy.context.scene.cursor.location = (origin[0], -origin[2], origin[1])
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        bpy.context.scene.cursor.location = (0.0, 0.0, 0.0)
    o.select_set(False)
    return o


# ---------------------------------------------------------------- 材质

def materials():
    return {
        "Wood": mat("Wood", "#8a5a36", 0.0, 0.72),
        "WoodDark": mat("WoodDark", "#5a3a22", 0.0, 0.8),
        "WoodLight": mat("WoodLight", "#b98556", 0.0, 0.68),
        "Mahogany": mat("Mahogany", "#6e3b2a", 0.0, 0.64),
        "Brass": mat("Brass", "#d9a441", 0.9, 0.26),
        "Gold": mat("Gold", "#ffc23d", 1.0, 0.22),
        "Copper": mat("Copper", "#c9784a", 0.85, 0.34),
        "Steel": mat("Steel", "#a8b2bd", 0.86, 0.3),
        "IronDark": mat("IronDark", "#3c424c", 0.72, 0.42),
        "NavyMetal": mat("NavyMetal", "#2b4a66", 0.55, 0.46),
        "Glass": mat("Glass", "#bfe8ff", 0.1, 0.1, emit="#9bd8ff", emit_strength=1.2),
        "GlassDark": mat("GlassDark", "#1f4f7a", 0.1, 0.12, emit="#2f8fd0", emit_strength=1.5),
        "Moon": mat("Moon", "#cfe4ff", 0.0, 0.3, emit="#9fc8ff", emit_strength=2.4),
        "GlowWarm": mat("GlowWarm", "#ffd28a", 0.0, 0.25, emit="#ffcf7a", emit_strength=3.2),
        "GlowCyan": mat("GlowCyan", "#7fe9ff", 0.0, 0.25, emit="#5fe0ff", emit_strength=3.2),
        "GlowGreen": mat("GlowGreen", "#7dffb0", 0.0, 0.25, emit="#4dff98", emit_strength=2.8),
        "GlowPink": mat("GlowPink", "#ff8fd0", 0.0, 0.25, emit="#ff6cc4", emit_strength=3.0),
        "GlowViolet": mat("GlowViolet", "#b388ff", 0.0, 0.25, emit="#9a6bff", emit_strength=3.2),
        "GlowGold": mat("GlowGold", "#ffd45a", 0.0, 0.3, emit="#ffb52e", emit_strength=3.6),
        "GlowRed": mat("GlowRed", "#ff5a4a", 0.0, 0.3, emit="#ff3d2e", emit_strength=3.0),
        "Red": mat("Red", "#d83a32", 0.1, 0.5),
        "Crimson": mat("Crimson", "#a3243a", 0.0, 0.55),
        "Teal": mat("Teal", "#1fa6a0", 0.0, 0.5),
        "SkyBlue": mat("SkyBlue", "#6fc3ff", 0.05, 0.46),
        "RoyalBlue": mat("RoyalBlue", "#3a6ee0", 0.05, 0.45),
        "White": mat("White", "#f2f4f7", 0.0, 0.6),
        "Cream": mat("Cream", "#f5e6c8", 0.0, 0.66),
        "Leather": mat("Leather", "#7a4a2a", 0.0, 0.7),
        "Brown": mat("Brown", "#6b4a2e", 0.0, 0.76),
        "Orange": mat("Orange", "#f08a2a", 0.05, 0.5),
        "Yellow": mat("Yellow", "#ffd23f", 0.05, 0.46),
        "Green": mat("Green", "#3fae5a", 0.0, 0.6),
        "Emerald": mat("Emerald", "#2fbf7a", 0.1, 0.4),
        "Purple": mat("Purple", "#7a4bd0", 0.05, 0.42),
        "Violet": mat("Violet", "#9a6bff", 0.05, 0.4),
        "Pink": mat("Pink", "#ff9ec2", 0.0, 0.52),
        "Rose": mat("Rose", "#e85d8a", 0.0, 0.5),
        "Coral": mat("Coral", "#ff7a66", 0.05, 0.48),
        "Sand": mat("Sand", "#e6cfa0", 0.0, 0.78),
        "Aqua": mat("Aqua", "#4fd8d0", 0.1, 0.36),
        "Pearl": mat("Pearl", "#f6f3ea", 0.15, 0.2, emit="#fff4e0", emit_strength=1.4),
        "Black": mat("Black", "#1a1b22", 0.1, 0.4),
        "Fur": mat("Fur", "#b07a48", 0.0, 0.85),
        "Skin": mat("Skin", "#f2c49b", 0.0, 0.62),
        "Bone": mat("Bone", "#ede3cf", 0.0, 0.6),
        "Rope": mat("Rope", "#c9a66b", 0.0, 0.85),
    }


# ---------------------------------------------------------------- 三场景房间壳

def build_attic_shell(M):
    # 地板（7.6 × 6.0）与拼木条
    box("FloorBase", (0, -0.11, 0), (7.6, 0.22, 6.0), M["WoodDark"], bevel=0.03)
    for i in range(7):
        x = -3.3 + i * 1.1
        box(f"Plank{i}", (x, 0.008, 0.05), (1.04, 0.03, 5.7), M["WoodLight"] if i % 2 == 0 else M["Mahogany"], bevel=0.012)
    # 三面墙
    box("BackWall", (0, 2.3, -3.02), (7.6, 4.6, 0.26), M["Wood"], bevel=0.03)
    box("Wainscot", (0, 0.55, -2.86), (7.42, 1.1, 0.07), M["WoodDark"], bevel=0.02)
    box("ChairRail", (0, 1.12, -2.82), (7.42, 0.09, 0.1), M["Mahogany"], bevel=0.02)
    box("SideWallL", (-3.82, 2.3, -0.1), (0.26, 4.6, 5.9), M["Wood"], bevel=0.03)
    box("SideWallR", (3.82, 2.3, -0.1), (0.26, 4.6, 5.9), M["Wood"], bevel=0.03)
    # 屋架横梁
    for i in range(5):
        box(f"Rafter{i}", (-3.0 + i * 1.5, 4.46, -0.1), (0.18, 0.22, 5.8), M["WoodDark"], bevel=0.02)
    box("RidgeBeam", (0, 4.56, -0.1), (7.6, 0.2, 0.24), M["WoodDark"], bevel=0.02)
    # 圆形阁楼窗（月光）
    torus("WindowFrame", (0, 2.85, -2.8), 0.86, 0.13, M["WoodDark"], axis="z", major_seg=28, minor_seg=10)
    torus("WindowInner", (0, 2.85, -2.84), 0.72, 0.05, M["Brass"], axis="z", major_seg=24, minor_seg=8)
    cyl("WindowGlass", (0, 2.85, -2.9), 0.7, 0.05, M["Moon"], axis="z", vertices=28)
    box("MullionV", (0, 2.85, -2.86), (0.07, 1.4, 0.07), M["WoodDark"])
    box("MullionH", (0, 2.85, -2.86), (1.4, 0.07, 0.07), M["WoodDark"])
    # 两侧壁挂搁板
    for sx in (-1, 1):
        box(f"WallShelf{sx}", (sx * 2.35, 2.3, -2.68), (2.1, 0.09, 0.5), M["WoodDark"], bevel=0.02)
        box(f"BracketA{sx}", (sx * 1.6, 2.12, -2.8), (0.08, 0.3, 0.26), M["WoodDark"])
        box(f"BracketB{sx}", (sx * 3.1, 2.12, -2.8), (0.08, 0.3, 0.26), M["WoodDark"])
    box("WallShelfTop", (0, 4.05, -2.7), (3.0, 0.08, 0.42), M["WoodDark"], bevel=0.02)
    # 吊灯（暖光）
    cyl("LampCord", (0, 4.1, 0.4), 0.025, 0.8, M["IronDark"], vertices=8)
    cyl("LampShade", (0, 3.62, 0.4), 0.42, 0.3, M["Brass"], r2=0.18, vertices=18)
    sphere("LampBulb", (0, 3.45, 0.4), 0.14, M["GlowWarm"])


def build_toys_shell(M):
    box("FloorBase", (0, -0.11, 0), (7.6, 0.22, 6.0), M["Cream"], bevel=0.03)
    for i in range(5):
        box(f"FloorStripe{i}", (0, 0.008, -2.4 + i * 1.2), (7.5, 0.03, 0.42), M["Teal"] if i % 2 == 0 else M["Red"], bevel=0.012)
    box("BackWall", (0, 2.3, -3.02), (7.6, 4.6, 0.26), M["SkyBlue"], bevel=0.03)
    box("Wainscot", (0, 0.6, -2.86), (7.42, 1.2, 0.07), M["Red"], bevel=0.02)
    box("ChairRail", (0, 1.24, -2.82), (7.42, 0.1, 0.11), M["Gold"], bevel=0.02)
    box("SideWallL", (-3.82, 2.3, -0.1), (0.26, 4.6, 5.9), M["Cream"], bevel=0.03)
    box("SideWallR", (3.82, 2.3, -0.1), (0.26, 4.6, 5.9), M["Cream"], bevel=0.03)
    box("SideTrimL", (-3.66, 1.2, -0.1), (0.06, 1.1, 5.6), M["Teal"], bevel=0.02)
    box("SideTrimR", (3.66, 1.2, -0.1), (0.06, 1.1, 5.6), M["Teal"], bevel=0.02)
    # 橱窗大框
    box("WindowTop", (0, 3.95, -2.8), (4.6, 0.22, 0.24), M["Gold"], bevel=0.03)
    box("WindowBottom", (0, 1.75, -2.8), (4.6, 0.22, 0.3), M["Gold"], bevel=0.03)
    box("WindowLeft", (-2.28, 2.85, -2.8), (0.22, 2.3, 0.24), M["Gold"], bevel=0.03)
    box("WindowRight", (2.28, 2.85, -2.8), (0.22, 2.3, 0.24), M["Gold"], bevel=0.03)
    box("WindowGlass", (0, 2.85, -2.93), (4.2, 2.0, 0.05), M["GlowWarm"])
    box("WindowSill", (0, 1.64, -2.55), (4.9, 0.12, 0.62), M["WoodLight"], bevel=0.03)
    # 两侧壁挂搁板
    for sx in (-1, 1):
        for j, y in enumerate((2.25, 3.25)):
            box(f"WallShelf{sx}_{j}", (sx * 2.95, y, -2.66), (1.5, 0.08, 0.46), M["WoodLight"], bevel=0.02)
    # 彩旗
    flag_cols = ["Red", "Yellow", "Teal", "Pink", "Orange", "Violet", "Green", "Red", "Yellow"]
    for i, c in enumerate(flag_cols):
        box(f"Flag{i}", (-3.2 + i * 0.8, 4.18 - 0.08 * abs(i - 4), -1.6), (0.3, 0.3, 0.05), M[c], rz=PI / 4)
    cyl("FlagLine", (0, 4.1, -1.6), 0.02, 7.2, M["Rope"], axis="x", vertices=6)
    # 三盏吊灯
    for i, x in enumerate((-2.1, 0, 2.1)):
        cyl(f"BulbCord{i}", (x, 4.32, 0.5), 0.02, 0.45, M["IronDark"], vertices=6)
        sphere(f"Bulb{i}", (x, 4.06, 0.5), 0.17, M["GlowWarm"])
        cyl(f"BulbCap{i}", (x, 4.22, 0.5), 0.1, 0.1, M["Brass"], vertices=10)


def build_sub_shell(M):
    box("FloorBase", (0, -0.11, 0), (7.6, 0.22, 6.0), M["IronDark"], bevel=0.03)
    for i in range(6):
        box(f"FloorPlate{i}", (-3.1 + i * 1.24, 0.008, 0.0), (1.16, 0.03, 5.6), M["NavyMetal"], bevel=0.02)
    for i in range(7):
        box(f"FloorSeam{i}", (-3.72 + i * 1.24, 0.02, 0.0), (0.05, 0.035, 5.7), M["Steel"])
    box("BackWall", (0, 2.3, -3.02), (7.6, 4.6, 0.26), M["NavyMetal"], bevel=0.03)
    box("SideWallL", (-3.82, 2.3, -0.1), (0.26, 4.6, 5.9), M["NavyMetal"], bevel=0.03)
    box("SideWallR", (3.82, 2.3, -0.1), (0.26, 4.6, 5.9), M["NavyMetal"], bevel=0.03)
    # 墙肋与铆钉
    for i, x in enumerate((-3.3, -1.2, 1.2, 3.3)):
        box(f"RibV{i}", (x, 2.3, -2.85), (0.14, 4.4, 0.1), M["Steel"], bevel=0.02)
        for y in (0.45, 1.5, 2.7, 3.9):
            sphere(f"Rivet{i}_{y}", (x, y, -2.78), 0.045, M["Steel"], seg=8, rings=6)
    box("RibH0", (0, 0.35, -2.85), (7.4, 0.14, 0.1), M["Steel"], bevel=0.02)
    box("RibH1", (0, 4.25, -2.85), (7.4, 0.14, 0.1), M["Steel"], bevel=0.02)
    # 中央大舷窗
    torus("ViewportRing", (0, 2.75, -2.8), 1.02, 0.15, M["Brass"], axis="z", major_seg=28, minor_seg=10)
    cyl("ViewportGlass", (0, 2.75, -2.92), 0.95, 0.05, M["GlassDark"], axis="z", vertices=28)
    for k in range(8):
        a = k * PI / 4
        sphere(f"ViewportBolt{k}", (math.cos(a) * 1.02, 2.75 + math.sin(a) * 102 / 100 * 100 * 0 + math.sin(a) * 1.02, -2.72), 0.055, M["Steel"], seg=8, rings=6)
    # 两侧小舷窗
    for sx in (-1, 1):
        torus(f"PortRing{sx}", (sx * 2.55, 2.65, -2.8), 0.56, 0.1, M["Brass"], axis="z", major_seg=22, minor_seg=8)
        cyl(f"PortGlass{sx}", (sx * 2.55, 2.65, -2.92), 0.5, 0.05, M["GlassDark"], axis="z", vertices=22)
        box(f"PortShelf{sx}", (sx * 2.55, 1.78, -2.62), (1.5, 0.1, 0.5), M["Steel"], bevel=0.02)
    # 顶棚管道与灯带
    cyl("PipeTop", (0, 4.32, -1.2), 0.11, 7.2, M["Copper"], axis="x", vertices=14)
    for i, x in enumerate((-2.4, -0.8, 0.8, 2.4)):
        torus(f"PipeBand{i}", (x, 4.32, -1.2), 0.125, 0.035, M["Brass"], axis="x", major_seg=14, minor_seg=6)
    for i, x in enumerate((-1.8, 1.8)):
        box(f"LightBar{i}", (x, 4.45, 0.6), (1.8, 0.08, 0.22), M["GlowCyan"], bevel=0.02)
        box(f"LightHousing{i}", (x, 4.52, 0.6), (2.0, 0.08, 0.32), M["Steel"], bevel=0.02)


def build_shelf(M):
    box("Back", (0, 1.4, 0.3), (2.3, 2.8, 0.06), M["WoodDark"])
    for sx in (-1, 1):
        box(f"Post{sx}", (sx * 1.12, 1.4, 0), (0.12, 2.8, 0.66), M["Wood"], bevel=0.02)
    for i, y in enumerate((0.14, 0.86, 1.58, 2.3, 2.74)):
        box(f"Board{i}", (0, y, 0), (2.3, 0.08, 0.68), M["WoodLight"], bevel=0.02)
    box("Crown", (0, 2.84, 0), (2.42, 0.1, 0.74), M["Mahogany"], bevel=0.02)


def build_rug(M):
    cyl("Base", (0, 0.02, 0), 1.42, 0.04, M["Teal"], vertices=32)
    cyl("Mid", (0, 0.045, 0), 1.14, 0.02, M["Cream"], vertices=32)
    cyl("Core", (0, 0.058, 0), 0.78, 0.02, M["Red"], vertices=32)
    torus("Rim", (0, 0.04, 0), 1.38, 0.05, M["Gold"], axis="y", major_seg=32, minor_seg=8)
    for k in range(8):
        a = k * PI / 4
        box(f"Tassel{k}", (math.cos(a) * 1.56, 0.03, math.sin(a) * 1.56), (0.16, 0.03, 0.1), M["Gold"], rz=-a)


def build_chest(M):
    box("Body", (0, 0.4, 0), (1.1, 0.72, 0.72), M["Wood"], bevel=0.04)
    cyl("Lid", (0, 0.76, 0), 0.36, 1.12, M["Mahogany"], axis="x", vertices=20)
    for sx in (-0.36, 0.36):
        box(f"Band{sx}", (sx, 0.5, 0), (0.08, 0.86, 0.76), M["Brass"], bevel=0.02)
    box("Lock", (0, 0.62, -0.375), (0.18, 0.2, 0.08), M["Gold"], bevel=0.02)
    sphere("Keyhole", (0, 0.62, -0.42), 0.035, M["Black"])
    for sx in (-0.44, 0.44):
        for sz in (-0.28, 0.28):
            box(f"Foot{sx}_{sz}", (sx, 0.04, sz), (0.14, 0.08, 0.14), M["WoodDark"], bevel=0.015)


def build_floor_lamp(M):
    cyl("Base", (0, 0.05, 0), 0.32, 0.1, M["Brass"], bevel=0.03, vertices=20)
    cyl("Pole", (0, 0.85, 0), 0.045, 1.6, M["Brass"], vertices=12)
    sphere("Joint", (0, 1.66, 0), 0.09, M["Gold"])
    cyl("Shade", (0, 2.02, 0), 0.42, 0.52, M["Cream"], r2=0.24, vertices=22)
    torus("ShadeRim", (0, 1.77, 0), 0.42, 0.035, M["Gold"], axis="y", major_seg=22, minor_seg=6)
    sphere("Bulb", (0, 1.85, 0), 0.15, M["GlowWarm"])
    cyl("Finial", (0, 2.32, 0), 0.05, 0.1, M["Gold"], vertices=10)


def build_cushion(M):
    sphere("Body", (0, 0.16, 0), 0.42, M["Rose"], scale=(1.0, 0.42, 1.0), seg=20, rings=12)
    torus("Piping", (0, 0.16, 0), 0.4, 0.035, M["Gold"], axis="y", major_seg=24, minor_seg=6)
    sphere("Button", (0, 0.33, 0), 0.06, M["Gold"], scale=(1, 0.5, 1))
    for k in range(4):
        a = PI / 4 + k * PI / 2
        box(f"Tassel{k}", (math.cos(a) * 0.44, 0.12, math.sin(a) * 0.44), (0.07, 0.16, 0.07), M["Gold"], rx=0.3, rz=-a)


def build_crate(M):
    box("Inner", (0, 0.42, 0), (0.86, 0.84, 0.86), M["Wood"], bevel=0.03)
    for sx in (-0.45, 0.45):
        for sz in (-0.32, 0.0, 0.32):
            box(f"SlatX{sx}_{sz}", (sx, 0.42, sz), (0.08, 0.9, 0.14), M["WoodLight"], bevel=0.015)
    for sz in (-0.45, 0.45):
        for y in (0.2, 0.62):
            box(f"SlatZ{sz}_{y}", (0, y, sz), (0.98, 0.14, 0.07), M["WoodLight"], bevel=0.015)
    for sx in (-0.42, 0.42):
        for sz in (-0.42, 0.42):
            box(f"Corner{sx}_{sz}", (sx, 0.84, sz), (0.1, 0.08, 0.1), M["IronDark"])
    box("Label", (0, 0.6, -0.445), (0.3, 0.2, 0.03), M["Cream"])


# ---------------------------------------------------------------- 阁楼 10 件找物

def build_spellbook(M):
    box("Pages", (0, 0.1, 0), (0.5, 0.13, 0.66), M["Cream"], bevel=0.015)
    box("CoverTop", (0, 0.185, 0), (0.56, 0.035, 0.72), M["Purple"], bevel=0.015)
    box("CoverBottom", (0, 0.025, 0), (0.56, 0.035, 0.72), M["Purple"], bevel=0.015)
    box("Spine", (-0.29, 0.105, 0), (0.08, 0.19, 0.72), M["Crimson"], bevel=0.02)
    for sx in (-0.24, 0.24):
        for sz in (-0.32, 0.32):
            box(f"Corner{sx}_{sz}", (sx, 0.205, sz), (0.11, 0.03, 0.11), M["Gold"], bevel=0.015)
    torus("RuneRing", (0.04, 0.215, 0), 0.17, 0.022, M["GlowGold"], axis="y", major_seg=24, minor_seg=6)
    ico("RuneGem", (0.04, 0.235, 0), 0.07, M["GlowViolet"], sub=1)
    box("Clasp", (0.31, 0.11, 0), (0.05, 0.15, 0.16), M["Brass"], bevel=0.015)
    box("Ribbon", (0.1, 0.03, 0.42), (0.08, 0.02, 0.3), M["Red"], rz=0.2)
    box("PageMark", (0.16, 0.1, 0.34), (0.04, 0.15, 0.1), M["Red"])


def build_crystal_ball(M):
    cyl("Base", (0, 0.07, 0), 0.34, 0.14, M["Mahogany"], bevel=0.03, vertices=20)
    cyl("BaseRim", (0, 0.15, 0), 0.3, 0.06, M["Gold"], vertices=20)
    for k in range(3):
        a = k * 2 * PI / 3 + 0.5
        box(f"Claw{k}", (math.cos(a) * 0.26, 0.26, math.sin(a) * 0.26), (0.07, 0.26, 0.07), M["Gold"], rx=math.sin(a) * 0.4, rz=-a * 0 + math.cos(a) * 0.0, ry=0.0)
        sphere(f"ClawTip{k}", (math.cos(a) * 0.3, 0.4, math.sin(a) * 0.3), 0.05, M["GlowViolet"])
    sphere("Ball", (0, 0.56, 0), 0.3, M["GlowViolet"], scale=(1, 1, 1), seg=22, rings=14)
    sphere("Core", (0, 0.54, 0), 0.17, M["GlowPink"], seg=16, rings=10)
    torus("Band", (0, 0.56, 0), 0.3, 0.018, M["Glass"], axis="z", major_seg=24, minor_seg=6, rx=0.3)
    for i, (x, y, z, r) in enumerate(((-0.4, 0.78, -0.1, 0.04), (0.42, 0.7, 0.08, 0.035), (0.28, 0.92, -0.16, 0.03), (-0.32, 0.9, 0.16, 0.025))):
        ico(f"Spark{i}", (x, y, z), r, M["GlowPink"], sub=1)


def build_owl(M):
    cyl("Base", (0, 0.04, 0), 0.24, 0.08, M["WoodDark"], bevel=0.02, vertices=16)
    sphere("Body", (0, 0.36, 0), 0.26, M["Fur"], scale=(1.0, 1.18, 0.9), seg=18, rings=12)
    sphere("Belly", (0, 0.34, 0.14), 0.2, M["Cream"], scale=(0.9, 1.05, 0.6), seg=14, rings=10)
    sphere("Head", (0, 0.68, 0.02), 0.21, M["Fur"], scale=(1.05, 0.92, 0.95))
    for sx in (-1, 1):
        cyl(f"Ear{sx}", (sx * 0.14, 0.87, 0.02), 0.075, 0.18, M["Fur"], r2=0.01, vertices=10, rz=-sx * 0.35)
        sphere(f"EyeWhite{sx}", (sx * 0.095, 0.7, 0.19), 0.085, M["White"], scale=(1, 1, 0.55), seg=14, rings=10)
        sphere(f"EyePupil{sx}", (sx * 0.095, 0.7, 0.245), 0.045, M["GlowGold"], seg=12, rings=8)
        sphere(f"EyeDot{sx}", (sx * 0.095, 0.7, 0.285), 0.02, M["Black"])
        sphere(f"Wing{sx}", (sx * 0.29, 0.36, 0.02), 0.16, M["Mahogany"], scale=(0.45, 1.1, 0.75))
        box(f"Foot{sx}", (sx * 0.1, 0.09, 0.16), (0.09, 0.05, 0.12), M["Gold"], bevel=0.02)
    cyl("Beak", (0, 0.64, 0.23), 0.055, 0.13, M["Gold"], r2=0.005, vertices=8, rx=0.4)
    for i, y in enumerate((0.28, 0.36, 0.44)):
        sphere(f"Brow{i}", (0.0, y, 0.26), 0.03, M["Mahogany"], scale=(1.6, 0.6, 0.5))


def build_potion(M):
    sphere("Body", (0, 0.24, 0), 0.23, M["Glass"], scale=(1, 1, 1), seg=18, rings=12)
    sphere("Liquid", (0, 0.21, 0), 0.19, M["GlowGreen"], scale=(1, 0.86, 1), seg=16, rings=10)
    cyl("Neck", (0, 0.48, 0), 0.075, 0.2, M["Glass"], vertices=14)
    torus("Lip", (0, 0.59, 0), 0.085, 0.025, M["GlowGreen"], axis="y", major_seg=16, minor_seg=6)
    cyl("Cork", (0, 0.66, 0), 0.065, 0.12, M["WoodLight"], vertices=12)
    torus("Collar", (0, 0.5, 0), 0.09, 0.03, M["Rope"], axis="y", major_seg=16, minor_seg=6)
    box("Tag", (0.14, 0.46, 0.1), (0.12, 0.16, 0.03), M["Cream"], rz=0.3)
    for i, (x, y, z, r) in enumerate(((0.08, 0.14, 0.16, 0.035), (-0.06, 0.3, 0.19, 0.025), (0.1, 0.3, -0.13, 0.02))):
        sphere(f"Bubble{i}", (x, y, z), r, M["GlowGreen"], seg=10, rings=8)


def build_candle(M):
    cyl("Dish", (0, 0.04, 0), 0.27, 0.08, M["Brass"], bevel=0.02, vertices=22)
    torus("DishRim", (0, 0.08, 0), 0.26, 0.035, M["Gold"], axis="y", major_seg=22, minor_seg=6)
    torus("Handle", (0.32, 0.11, 0), 0.1, 0.03, M["Brass"], axis="z", major_seg=16, minor_seg=6)
    cyl("Candle", (0, 0.36, 0), 0.085, 0.56, M["Cream"], vertices=16)
    for i, (x, z) in enumerate(((0.09, 0.02), (-0.08, 0.04), (0.02, -0.09))):
        cyl(f"Drip{i}", (x, 0.58 - i * 0.07, z), 0.024, 0.14 + i * 0.04, M["Cream"], vertices=8)
    cyl("Wick", (0, 0.67, 0), 0.014, 0.06, M["Black"], vertices=6)
    cyl("FlameOuter", (0, 0.76, 0), 0.07, 0.2, M["GlowGold"], r2=0.005, vertices=12)
    cyl("FlameCore", (0, 0.74, 0), 0.035, 0.12, M["GlowWarm"], r2=0.004, vertices=10)
    sphere("Glow", (0, 0.74, 0), 0.1, M["GlowWarm"], scale=(1, 1, 1), seg=10, rings=8)


def build_key(M):
    # 斜放的大号黄铜钥匙（平躺于地面，便于拾取）
    cap = (0.0, 0.05, 0.0)
    cyl("Shaft", (0, 0.06, 0.04), 0.045, 0.8, M["Brass"], axis="x", vertices=14, ry=0.18)
    torus("Bow", (-0.47, 0.09, 0.13), 0.2, 0.055, M["Gold"], axis="z", major_seg=24, minor_seg=8)
    torus("BowInner", (-0.47, 0.09, 0.13), 0.1, 0.03, M["Brass"], axis="z", major_seg=18, minor_seg=6)
    ico("BowGem", (-0.47, 0.1, 0.13), 0.055, M["GlowCyan"], sub=1)
    box("BitA", (0.33, 0.06, -0.06), (0.12, 0.06, 0.2), M["Brass"], bevel=0.015)
    box("BitB", (0.43, 0.06, -0.1), (0.1, 0.06, 0.26), M["Gold"], bevel=0.015)
    torus("Collar", (0.2, 0.06, 0.0), 0.06, 0.025, M["Gold"], axis="x", major_seg=14, minor_seg=6)
    box("Tag", (-0.1, 0.24, 0.3), (0.16, 0.2, 0.03), M["Cream"], rz=0.25, rx=0.2)


def build_pocket_watch(M):
    cyl("Case", (0, 0.34, 0.03), 0.27, 0.12, M["Gold"], axis="z", bevel=0.02, vertices=28)
    torus("Rim", (0, 0.34, -0.04), 0.27, 0.04, M["Brass"], axis="z", major_seg=28, minor_seg=8)
    cyl("Face", (0, 0.34, -0.055), 0.225, 0.03, M["Cream"], axis="z", vertices=28)
    for k in range(12):
        a = k * PI / 6
        box(f"Tick{k}", (0.185 * 1.0 * 0 + math.sin(a) * 0.185, 0.34 + math.cos(a) * 0.185, -0.075), (0.022, 0.06 if k % 3 == 0 else 0.035, 0.02), M["Black"], rz=a)
    box("Hour", (0.04, 0.42, -0.085), (0.03, 0.16, 0.02), M["Black"], rz=0.5)
    box("Minute", (-0.07, 0.4, -0.09), (0.022, 0.22, 0.02), M["Black"], rz=-0.6)
    sphere("Pin", (0, 0.34, -0.1), 0.035, M["Gold"])
    cyl("Crown", (0, 0.63, 0.03), 0.05, 0.1, M["Brass"], vertices=12)
    torus("Bow", (0, 0.75, 0.03), 0.085, 0.025, M["Gold"], axis="z", major_seg=18, minor_seg=6)
    # 表链
    for i in range(4):
        torus(f"Chain{i}", (0.16 + i * 0.14, 0.1 + i * 0.03, 0.2 + i * 0.1), 0.06, 0.022, M["Gold"], axis="z" if i % 2 == 0 else "x", major_seg=14, minor_seg=6)
    torus("Lid", (0, 0.82, 0.03), 0.28, 0.03, M["Brass"], axis="z", major_seg=26, minor_seg=6, rx=1.15)


def build_mushroom(M):
    cyl("Stem", (0, 0.22, 0), 0.13, 0.44, M["Cream"], r2=0.1, vertices=16)
    torus("Skirt", (0, 0.36, 0), 0.15, 0.045, M["Cream"], axis="y", major_seg=18, minor_seg=6)
    sphere("Cap", (0, 0.52, 0), 0.33, M["Red"], scale=(1, 0.72, 1), seg=22, rings=12)
    cyl("Gills", (0, 0.43, 0), 0.3, 0.06, M["GlowWarm"], r2=0.14, vertices=22)
    spots = [(0.16, 0.63, 0.14, 0.07), (-0.17, 0.62, 0.08, 0.065), (0.02, 0.71, -0.05, 0.075), (0.06, 0.56, 0.27, 0.05), (-0.1, 0.58, -0.22, 0.055), (0.25, 0.52, -0.12, 0.045)]
    for i, (x, y, z, r) in enumerate(spots):
        sphere(f"Spot{i}", (x, y, z), r, M["Cream"], scale=(1, 0.35, 1), seg=10, rings=6)
    sphere("MiniStem", (0.36, 0.09, 0.16), 0.07, M["Cream"], scale=(1, 1.2, 1))
    sphere("MiniCap", (0.36, 0.2, 0.16), 0.13, M["GlowPink"], scale=(1, 0.6, 1))
    sphere("MiniCap2", (-0.34, 0.07, 0.2), 0.1, M["GlowViolet"], scale=(1, 0.65, 1))
    sphere("MiniStem2", (-0.34, 0.03, 0.2), 0.04, M["Cream"])


def build_teapot(M):
    sphere("Body", (0, 0.32, 0), 0.28, M["Teal"], scale=(1, 0.92, 1), seg=20, rings=12)
    cyl("Foot", (0, 0.07, 0), 0.2, 0.08, M["Teal"], r2=0.24, vertices=20)
    sphere("Lid", (0, 0.6, 0), 0.19, M["Cream"], scale=(1, 0.4, 1))
    sphere("Knob", (0, 0.7, 0), 0.065, M["Gold"])
    cyl("Spout", (0.32, 0.38, 0), 0.075, 0.3, M["Teal"], r2=0.04, vertices=12, rz=-0.7)
    sphere("SpoutTip", (0.44, 0.5, 0), 0.05, M["Gold"])
    torus("Handle", (-0.32, 0.38, 0), 0.16, 0.04, M["Gold"], axis="z", major_seg=20, minor_seg=8)
    torus("Band", (0, 0.36, 0), 0.28, 0.025, M["Gold"], axis="y", major_seg=24, minor_seg=6)
    for i, (x, z) in enumerate(((0.12, 0.25), (-0.12, 0.26), (0.0, -0.285))):
        sphere(f"Flower{i}", (x, 0.38, z), 0.05, M["Rose"], scale=(1, 1, 0.4))
        sphere(f"FlowerDot{i}", (x, 0.38, z + 0.015), 0.02, M["Yellow"], scale=(1, 1, 0.5))


def build_wand(M):
    # 魔杖斜倚在星形底座上
    cyl("Shaft", (0, 0.3, 0), 0.035, 0.78, M["WoodDark"], vertices=12, rz=0.52)
    for i in range(4):
        t = i / 4
        cyl(f"Wrap{i}", (-0.2 + t * 0.4, 0.12 + t * 0.24, 0), 0.045, 0.07, M["Purple"] if i % 2 == 0 else M["Gold"], vertices=10, rz=0.52)
    ico("Star", (-0.3, 0.08, 0), 0.11, M["GlowPink"], sub=1)
    ico("StarCore", (-0.3, 0.08, 0), 0.055, M["White"], sub=1)
    ico("TipGlow", (0.34, 0.66, 0), 0.08, M["GlowViolet"], sub=1)
    for i, (x, y, z, r) in enumerate(((0.46, 0.74, 0.08, 0.03), (0.25, 0.8, -0.1, 0.025), (0.42, 0.55, -0.12, 0.02))):
        ico(f"Spark{i}", (x, y, z), r, M["GlowCyan"], sub=1)
    cyl("Pedestal", (0, 0.03, 0), 0.26, 0.06, M["Mahogany"], bevel=0.02, vertices=18)


# ---------------------------------------------------------------- 玩具店 10 件找物

def build_teddy(M):
    sphere("Body", (0, 0.36, 0), 0.3, M["Fur"], scale=(1, 1.05, 0.9), seg=18, rings=12)
    sphere("Belly", (0, 0.34, 0.17), 0.22, M["Cream"], scale=(0.95, 1.0, 0.6))
    sphere("Head", (0, 0.78, 0.02), 0.25, M["Fur"], scale=(1.05, 0.95, 0.98))
    for sx in (-1, 1):
        sphere(f"Ear{sx}", (sx * 0.2, 1.0, 0.0), 0.1, M["Fur"], scale=(1, 1, 0.55))
        sphere(f"EarIn{sx}", (sx * 0.2, 0.99, 0.03), 0.06, M["Cream"], scale=(1, 1, 0.5))
        sphere(f"Eye{sx}", (sx * 0.09, 0.84, 0.235), 0.032, M["Black"])
        sphere(f"Arm{sx}", (sx * 0.33, 0.42, 0.06), 0.13, M["Fur"], scale=(0.8, 1.25, 0.85), rz=-sx * 0.65)
        sphere(f"Leg{sx}", (sx * 0.2, 0.14, 0.16), 0.16, M["Fur"], scale=(0.85, 0.95, 1.25))
        sphere(f"Paw{sx}", (sx * 0.2, 0.14, 0.36), 0.07, M["Cream"], scale=(1, 1, 0.35))
    sphere("Muzzle", (0, 0.72, 0.24), 0.11, M["Cream"], scale=(1.15, 0.85, 0.75))
    sphere("Nose", (0, 0.75, 0.32), 0.04, M["Black"])
    torus("BowL", (0.1, 0.6, 0.23), 0.07, 0.03, M["Red"], axis="z", major_seg=14, minor_seg=6, rz=0.5)
    torus("BowR", (-0.1, 0.6, 0.23), 0.07, 0.03, M["Red"], axis="z", major_seg=14, minor_seg=6, rz=-0.5)
    sphere("BowKnot", (0, 0.6, 0.25), 0.045, M["Crimson"])


def build_robot(M):
    box("Torso", (0, 0.56, 0), (0.46, 0.46, 0.32), M["SkyBlue"], bevel=0.04)
    box("ChestPanel", (0, 0.58, 0.17), (0.3, 0.24, 0.04), M["Cream"], bevel=0.015)
    torus("Dial", (0, 0.62, 0.2), 0.07, 0.02, M["Red"], axis="z", major_seg=16, minor_seg=6)
    sphere("DialDot", (0, 0.65, 0.2), 0.028, M["GlowCyan"])
    for i, x in enumerate((-0.08, 0.0, 0.08)):
        sphere(f"Button{i}", (x, 0.49, 0.2), 0.025, M["Yellow"] if i != 1 else M["GlowRed"])
    box("Head", (0, 0.96, 0), (0.38, 0.3, 0.3), M["Yellow"], bevel=0.04)
    box("Visor", (0, 0.97, 0.16), (0.3, 0.13, 0.04), M["IronDark"], bevel=0.015)
    for sx in (-1, 1):
        sphere(f"Eye{sx}", (sx * 0.08, 0.97, 0.19), 0.04, M["GlowCyan"])
        sphere(f"Ear{sx}", (sx * 0.21, 0.96, 0), 0.06, M["Red"], scale=(0.5, 1, 1))
        box(f"Arm{sx}", (sx * 0.34, 0.54, 0), (0.12, 0.4, 0.14), M["SkyBlue"], bevel=0.03, rz=sx * 0.25)
        sphere(f"Hand{sx}", (sx * 0.4, 0.3, 0.04), 0.085, M["Red"])
        box(f"ClawA{sx}", (sx * 0.45, 0.23, 0.04), (0.035, 0.13, 0.05), M["Steel"], rz=sx * 0.4)
        box(f"ClawB{sx}", (sx * 0.35, 0.23, 0.04), (0.035, 0.13, 0.05), M["Steel"], rz=-sx * 0.4)
        box(f"Leg{sx}", (sx * 0.13, 0.2, 0), (0.16, 0.3, 0.18), M["RoyalBlue"], bevel=0.03)
        box(f"Foot{sx}", (sx * 0.13, 0.045, 0.05), (0.22, 0.09, 0.3), M["IronDark"], bevel=0.025)
    cyl("Neck", (0, 0.8, 0), 0.07, 0.1, M["Steel"], vertices=12)
    cyl("Antenna", (0, 1.18, 0), 0.025, 0.18, M["Steel"], vertices=8)
    sphere("AntennaBall", (0, 1.29, 0), 0.06, M["GlowRed"])
    box("Mouth", (0, 0.9, 0.16), (0.16, 0.03, 0.03), M["IronDark"])


def build_rocket(M):
    cyl("Body", (0, 0.42, 0), 0.22, 0.62, M["White"], vertices=20)
    cyl("Nose", (0, 0.86, 0), 0.22, 0.3, M["Red"], r2=0.015, vertices=20)
    cyl("Stripe", (0, 0.5, 0), 0.228, 0.1, M["RoyalBlue"], vertices=20)
    cyl("BaseRing", (0, 0.12, 0), 0.24, 0.08, M["IronDark"], vertices=20)
    torus("WindowRing", (0, 0.58, 0.18), 0.09, 0.035, M["Gold"], axis="z", major_seg=18, minor_seg=6)
    sphere("Window", (0, 0.58, 0.2), 0.08, M["GlowCyan"])
    for k in range(3):
        a = k * 2 * PI / 3 + PI / 2
        box(f"Fin{k}", (math.cos(a) * 0.3, 0.2, math.sin(a) * 0.3), (0.06, 0.34, 0.22), M["Red"], rz=-a, bevel=0.02)
        box(f"FinTip{k}", (math.cos(a) * 0.34, 0.1, math.sin(a) * 0.34), (0.05, 0.16, 0.12), M["Gold"], rz=-a)
    cyl("Thruster", (0, 0.07, 0), 0.145, 0.1, M["Steel"], r2=0.19, vertices=18)
    cyl("Flame", (0, 0.01, 0), 0.11, 0.14, M["GlowGold"], r2=0.02, vertices=14)
    for i, (x, z) in enumerate(((0.13, 0.1), (-0.1, 0.13), (-0.14, -0.08))):
        sphere(f"Rivet{i}", (x, 0.36, z), 0.03, M["Gold"])


def build_blocks(M):
    # 三块叠放的字母积木
    specs = [(-0.18, 0.17, 0.0, 0.34, "Red", 0.25), (0.2, 0.17, 0.08, 0.34, "Teal", -0.3), (0.02, 0.5, 0.02, 0.32, "Yellow", 0.5)]
    for i, (x, y, z, s, c, rz) in enumerate(specs):
        box(f"Block{i}", (x, y, z), (s, s, s), M[c], bevel=0.03, rz=rz)
        box(f"Face{i}", (x + math.sin(rz) * (s / 2 + 0.005), y, z + math.cos(rz) * (s / 2 + 0.005)), (s * 0.72, s * 0.72, 0.025), M["Cream"], bevel=0.015, rz=rz)
        for j in range(3):
            yy = y + (j - 1) * s * 0.2
            box(f"Glyph{i}_{j}", (x + math.sin(rz) * (s / 2 + 0.025), yy, z + math.cos(rz) * (s / 2 + 0.025)), (s * (0.42 if j != 1 else 0.3), s * 0.09, 0.02), M[c], rz=rz)
    box("TopFace", (0.02, 0.665, 0.02), (0.22, 0.02, 0.22), M["Cream"], rz=0.5)


def build_drum(M):
    cyl("Shell", (0, 0.3, 0), 0.3, 0.4, M["Red"], vertices=24)
    cyl("HeadTop", (0, 0.51, 0), 0.31, 0.04, M["Cream"], vertices=24)
    cyl("HeadBottom", (0, 0.09, 0), 0.31, 0.04, M["Cream"], vertices=24)
    torus("RimTop", (0, 0.51, 0), 0.31, 0.035, M["Gold"], axis="y", major_seg=26, minor_seg=8)
    torus("RimBottom", (0, 0.09, 0), 0.31, 0.035, M["Gold"], axis="y", major_seg=26, minor_seg=8)
    for k in range(10):
        a = k * 2 * PI / 10
        x, z = math.cos(a) * 0.315, math.sin(a) * 0.315
        box(f"Lace{k}", (x, 0.3, z), (0.04, 0.36, 0.03), M["Rope"], rz=-a + PI / 2)
        sphere(f"LugTop{k}", (x, 0.51, z), 0.035, M["Gold"])
        sphere(f"LugBot{k}", (x, 0.09, z), 0.035, M["Gold"])
    box("StickA", (0.02, 0.58, 0.02), (0.045, 0.06, 0.56), M["WoodLight"], rz=0.6, ry=0.15)
    box("StickB", (-0.02, 0.6, 0.0), (0.045, 0.06, 0.56), M["WoodLight"], rz=-0.7, ry=-0.12)
    sphere("StickTipA", (0.17, 0.6, 0.24), 0.05, M["Gold"])
    sphere("StickTipB", (-0.17, 0.6, 0.21), 0.05, M["Gold"])
    cyl("Emblem", (0, 0.3, 0.305), 0.1, 0.03, M["Gold"], axis="z", vertices=18)
    ico("EmblemStar", (0, 0.3, 0.325), 0.055, M["GlowGold"], sub=1)


def build_top(M):
    cyl("Cone", (0, 0.2, 0), 0.045, 0.36, M["RoyalBlue"], r2=0.32, vertices=24)
    cyl("Disk", (0, 0.42, 0), 0.34, 0.1, M["Red"], vertices=24)
    cyl("Upper", (0, 0.52, 0), 0.26, 0.1, M["Yellow"], r2=0.14, vertices=24)
    cyl("Stem", (0, 0.66, 0), 0.055, 0.26, M["Cream"], vertices=14)
    sphere("Knob", (0, 0.82, 0), 0.085, M["Gold"])
    torus("RingA", (0, 0.2, 0), 0.13, 0.028, M["GlowCyan"], axis="y", major_seg=22, minor_seg=6)
    torus("RingB", (0, 0.42, 0), 0.345, 0.028, M["Gold"], axis="y", major_seg=24, minor_seg=6)
    for k in range(6):
        a = k * PI / 3
        sphere(f"Dot{k}", (math.cos(a) * 0.272, 0.47, math.sin(a) * 0.272), 0.045, M["White"])
    sphere("Tip", (0, 0.025, 0), 0.04, M["Steel"])


def build_train(M):
    # 车头（锅炉 + 驾驶室 + 烟囱 + 轮）
    box("Chassis", (0, 0.2, 0), (0.38, 0.1, 0.95), M["IronDark"], bevel=0.02)
    cyl("Boiler", (0, 0.4, -0.12), 0.17, 0.52, M["RoyalBlue"], axis="z", vertices=20)
    cyl("FrontRing", (0, 0.4, -0.39), 0.19, 0.06, M["Gold"], axis="z", vertices=20)
    cyl("Smokebox", (0, 0.4, -0.41), 0.165, 0.05, M["Black"], axis="z", vertices=20)
    sphere("Lamp", (0, 0.54, -0.4), 0.07, M["GlowWarm"])
    cyl("Chimney", (0, 0.6, -0.3), 0.075, 0.26, M["Black"], vertices=14)
    cyl("ChimneyTop", (0, 0.74, -0.3), 0.105, 0.07, M["Gold"], vertices=14)
    cyl("Dome", (0, 0.56, -0.08), 0.08, 0.12, M["Gold"], vertices=14)
    cyl("Dome2", (0, 0.56, 0.06), 0.065, 0.1, M["Red"], vertices=14)
    box("Cab", (0, 0.46, 0.3), (0.4, 0.42, 0.34), M["Red"], bevel=0.035)
    box("CabRoof", (0, 0.69, 0.3), (0.46, 0.06, 0.42), M["Gold"], bevel=0.02)
    for sx in (-1, 1):
        box(f"CabWindow{sx}", (sx * 0.205, 0.5, 0.3), (0.03, 0.2, 0.2), M["GlowWarm"], bevel=0.015)
        for sz in (-0.28, 0.08, 0.34):
            cyl(f"Wheel{sx}_{sz}", (sx * 0.21, 0.14, sz), 0.135, 0.07, M["Steel"] if sz != 0.08 else M["Red"], axis="x", vertices=18)
            cyl(f"Hub{sx}_{sz}", (sx * 0.25, 0.14, sz), 0.05, 0.04, M["Gold"], axis="x", vertices=12)
    box("Cowcatcher", (0, 0.12, -0.48), (0.34, 0.1, 0.14), M["Gold"], bevel=0.02, rx=0.5)
    box("Tender", (0, 0.32, 0.62), (0.34, 0.26, 0.28), M["Yellow"], bevel=0.035)
    box("Coal", (0, 0.46, 0.62), (0.26, 0.06, 0.2), M["Black"], bevel=0.02)
    for sx in (-1, 1):
        cyl(f"TWheel{sx}", (sx * 0.19, 0.12, 0.62), 0.1, 0.06, M["Steel"], axis="x", vertices=16)


def build_kite(M):
    # 立式菱形风筝：四色三角面 + 木骨架 + 长尾带
    z = 0.0
    top, right, bottom, left, mid = (0, 1.15, z), (0.42, 0.68, z), (0, 0.14, z), (-0.42, 0.68, z), (0, 0.68, z + 0.02)
    verts = [top, right, bottom, left, mid, (0, 1.15, z - 0.03), (0.42, 0.68, z - 0.03), (-0.42, 0.68, z - 0.03), (0, 0.14, z - 0.03)]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (5, 6, 8, 7)]
    mesh_three("Sail", verts, faces, [M["Red"], M["Yellow"], M["Teal"], M["Pink"], M["Cream"]], mat_idx=[0, 1, 2, 3, 4], smooth=False)
    box("Spine", (0, 0.645, 0), (0.045, 1.08, 0.045), M["WoodLight"])
    box("Cross", (0, 0.68, 0), (0.9, 0.045, 0.045), M["WoodLight"])
    sphere("CenterKnot", (0, 0.68, 0.04), 0.06, M["Gold"])
    for i in range(5):
        y = 0.08 - i * 0.16
        x = 0.05 * (1 if i % 2 == 0 else -1)
        box(f"Tail{i}", (x, max(0.035, y), 0.02), (0.16, 0.11, 0.03), M["Yellow"] if i % 2 == 0 else M["Red"], rz=0.5 if i % 2 == 0 else -0.5)
    box("Base", (0, 0.025, 0), (0.56, 0.05, 0.3), M["WoodDark"], bevel=0.02)
    cyl("Spool", (0.32, 0.12, 0.08), 0.07, 0.12, M["Rose"], axis="x", vertices=14)


def build_ball(M):
    sphere("Ball", (0, 0.3, 0), 0.3, M["RoyalBlue"], seg=24, rings=16)
    torus("BandA", (0, 0.3, 0), 0.3, 0.035, M["Yellow"], axis="y", major_seg=28, minor_seg=8)
    torus("BandB", (0, 0.3, 0), 0.3, 0.035, M["White"], axis="y", major_seg=28, minor_seg=8, rx=PI / 2)
    for i, (a, b) in enumerate(((0.0, 0.0), (PI / 2, PI / 2), (PI, PI / 2), (PI * 1.5, PI / 2))):
        sphere(f"Patch{i}", (math.cos(a) * 0.275, 0.3 + math.sin(b) * 0.275, math.sin(a) * 0.275), 0.075, M["Red"], scale=(1, 1, 0.45))
    cyl("Seam", (0, 0.3, 0), 0.302, 0.02, M["Gold"], axis="y", vertices=24)
    ico("Shine", (0.12, 0.48, 0.22), 0.03, M["GlowCyan"], sub=1)


def build_dino(M):
    sphere("Body", (0, 0.42, 0), 0.27, M["Green"], scale=(0.95, 1.0, 1.35), seg=20, rings=12)
    sphere("Belly", (0, 0.38, 0.15), 0.2, M["Yellow"], scale=(0.86, 1.05, 0.55))
    sphere("Head", (0, 0.72, 0.24), 0.21, M["Green"], scale=(1.0, 0.95, 1.1))
    sphere("Snout", (0, 0.66, 0.42), 0.13, M["Green"], scale=(1.0, 0.72, 1.1))
    sphere("Jaw", (0, 0.6, 0.42), 0.1, M["Yellow"], scale=(0.95, 0.35, 1.0))
    for sx in (-1, 1):
        sphere(f"Eye{sx}", (sx * 0.11, 0.81, 0.38), 0.045, M["White"])
        sphere(f"Pupil{sx}", (sx * 0.115, 0.81, 0.415), 0.024, M["Black"])
        sphere(f"Arm{sx}", (sx * 0.22, 0.44, 0.24), 0.075, M["Green"], scale=(0.7, 1.1, 0.8), rz=-sx * 0.5)
        sphere(f"LegF{sx}", (sx * 0.15, 0.14, 0.2), 0.12, M["Green"], scale=(0.82, 1.05, 0.95))
        sphere(f"LegB{sx}", (sx * 0.15, 0.15, -0.2), 0.13, M["Green"], scale=(0.85, 1.1, 1.0))
        sphere(f"FootF{sx}", (sx * 0.15, 0.05, 0.29), 0.075, M["Cream"], scale=(1, 0.45, 1.3))
        sphere(f"FootB{sx}", (sx * 0.15, 0.05, -0.14), 0.075, M["Cream"], scale=(1, 0.45, 1.3))
    cyl("Tail", (0, 0.36, -0.46), 0.14, 0.44, M["Green"], r2=0.02, vertices=14, rx=1.2)
    for i in range(5):
        y = 0.86 - i * 0.13
        sphere(f"Spike{i}", (0, y, -0.16 + i * 0.02), 0.075 - i * 0.008, M["Orange"], scale=(0.5, 1.1, 1.0), rx=-0.3)
    for i in range(3):
        sphere(f"Nostril{i}", (0.05 * (i - 1), 0.69, 0.52), 0.018, M["Black"])


# ---------------------------------------------------------------- 海底舱 10 件找物

def build_dive_helmet(M):
    sphere("Dome", (0, 0.44, 0), 0.33, M["Brass"], scale=(1, 0.96, 1), seg=22, rings=14)
    cyl("Collar", (0, 0.14, 0), 0.3, 0.14, M["Copper"], bevel=0.03, vertices=22)
    torus("CollarRing", (0, 0.22, 0), 0.31, 0.05, M["Gold"], axis="y", major_seg=24, minor_seg=8)
    torus("FrontRing", (0, 0.46, 0.26), 0.15, 0.05, M["Gold"], axis="z", major_seg=22, minor_seg=8)
    sphere("FrontGlass", (0, 0.46, 0.29), 0.135, M["GlowCyan"], scale=(1, 1, 0.5))
    torus("SideRingL", (-0.29, 0.46, 0), 0.1, 0.04, M["Gold"], axis="x", major_seg=18, minor_seg=6)
    sphere("SideGlassL", (-0.31, 0.46, 0), 0.09, M["GlowCyan"], scale=(0.4, 1, 1))
    torus("SideRingR", (0.29, 0.46, 0), 0.1, 0.04, M["Gold"], axis="x", major_seg=18, minor_seg=6)
    sphere("SideGlassR", (0.31, 0.46, 0), 0.09, M["GlowCyan"], scale=(0.4, 1, 1))
    cyl("Valve", (0, 0.8, 0), 0.08, 0.1, M["Steel"], vertices=14)
    torus("ValveWheel", (0, 0.88, 0), 0.11, 0.028, M["Gold"], axis="y", major_seg=18, minor_seg=6)
    for i, x in enumerate((0, PI / 2)):
        box(f"ValveSpoke{i}", (0, 0.88, 0), (0.2, 0.03, 0.03), M["Gold"], ry=i)
    for k in range(6):
        a = k * PI / 3
        sphere(f"Bolt{k}", (math.cos(a) * 0.3, 0.16, math.sin(a) * 0.3), 0.035, M["Steel"])
        sphere(f"Rivet{k}", (math.cos(a) * 0.33, 0.48, math.sin(a) * 0.33), 0.03, M["Copper"])
    for i, (x, z, c) in enumerate(((0.12, 0.04, "Coral"), (-0.15, 0.02, "Rose"), (0.03, -0.17, "Yellow"))):
        sphere(f"StarDeco{i}", (x, 0.44 - 0.05, z - 0.28 * 0 + 0.0), 0.045, M[c])
    box("Breastplate", (0, 0.34, 0.31), (0.2, 0.1, 0.05), M["Copper"], bevel=0.02)


def build_shell(M):
    # 海螺：螺旋堆叠体 + 开口
    pts = [(-0.34, 0.08, 0.0, 0.06), (-0.28, 0.12, 0.0, 0.09), (-0.18, 0.18, 0.0, 0.12), (-0.05, 0.25, 0.0, 0.15), (0.1, 0.3, 0.0, 0.17), (0.24, 0.3, 0.0, 0.16)]
    for i, (x, y, z, r) in enumerate(pts):
        sphere(f"Whorl{i}", (x, y, z), r, M["Pink"] if i < 2 else M["Cream"], scale=(1, 0.92, 0.85), seg=14, rings=10)
    cyl("Opening", (0.34, 0.3, 0.02), 0.16, 0.12, M["Rose"], axis="x", vertices=18)
    torus("Lip", (0.39, 0.3, 0.02), 0.14, 0.045, M["Pink"], axis="x", major_seg=20, minor_seg=8)
    sphere("Inner", (0.39, 0.3, 0.02), 0.09, M["GlowPink"], scale=(0.4, 1, 1))
    for i in range(4):
        sphere(f"Spike{i}", (-0.28 + i * 0.17, 0.42 - i * 0.035, 0.0), 0.055, M["Coral"], scale=(0.8, 1.4, 0.8))
    for i in range(3):
        torus(f"Band{i}", (-0.05 + i * 0.12, 0.28, 0), 0.17, 0.022, M["Gold"], axis="x", major_seg=18, minor_seg=6)
    sphere("PearlTop", (0.02, 0.52, 0.0), 0.07, M["Pearl"])


def build_starfish(M):
    for k in range(5):
        a = k * 2 * PI / 5 + PI / 2
        cx, cz = math.cos(a) * 0.26, math.sin(a) * 0.26
        sphere(f"Arm{k}", (cx, 0.1, cz), 0.14, M["Orange"] if k % 2 == 0 else M["Coral"], scale=(1.9, 0.42, 0.72), seg=14, rings=8, rz=-a)
        sphere(f"Tip{k}", (math.cos(a) * 0.44, 0.06, math.sin(a) * 0.44), 0.06, M["Coral"] if k % 2 == 0 else M["Orange"], scale=(1, 0.5, 1))
        for j in range(3):
            rr = 0.14 + j * 0.11
            sphere(f"Dot{k}_{j}", (math.cos(a) * rr, 0.185, math.sin(a) * rr), 0.03, M["Cream"])
    sphere("Center", (0, 0.16, 0), 0.17, M["Orange"], scale=(1, 0.55, 1), seg=16, rings=10)
    torus("CenterRing", (0, 0.2, 0), 0.08, 0.022, M["Cream"], axis="y", major_seg=14, minor_seg=6)


def build_pearl(M):
    sphere("ShellBottom", (0, 0.16, 0), 0.34, M["Violet"], scale=(1.15, 0.5, 1.0), seg=20, rings=12)
    sphere("ShellTop", (0, 0.46, 0.16), 0.33, M["Purple"], scale=(1.15, 0.55, 1.0), rx=-0.85, seg=20, rings=12)
    for k in range(7):
        a = -PI * 0.44 + k * PI * 0.88 / 6
        box(f"RibB{k}", (math.sin(a) * 0.3, 0.28, math.cos(a) * 0.24), (0.045, 0.06, 0.42), M["Pink"], rx=0.2, rz=-a * 0.8)
        box(f"RibT{k}", (math.sin(a) * 0.28, 0.55, math.cos(a) * 0.2 + 0.14), (0.04, 0.06, 0.4), M["Pink"], rx=-0.7, rz=-a * 0.8)
    sphere("Pearl", (0, 0.34, 0.02), 0.19, M["Pearl"], seg=22, rings=14)
    sphere("PearlGlow", (0, 0.34, 0.02), 0.21, M["GlowPink"], scale=(1, 1, 1), seg=12, rings=8)
    torus("Hinge", (0, 0.2, -0.32), 0.08, 0.035, M["Gold"], axis="x", major_seg=16, minor_seg=6)
    for i, (x, y, z, r) in enumerate(((0.36, 0.05, 0.2, 0.06), (-0.38, 0.05, 0.14, 0.05), (0.3, 0.05, -0.2, 0.045))):
        sphere(f"BabyPearl{i}", (x, y, z), r, M["Pearl"])


def build_anchor(M):
    # 斜靠的船锚
    cyl("Shank", (0, 0.45, 0.04), 0.06, 0.86, M["IronDark"], vertices=14, rz=0.16)
    torus("Ring", (0.02, 0.96, 0.04), 0.11, 0.035, M["Steel"], axis="z", major_seg=20, minor_seg=6)
    cyl("Stock", (-0.08, 0.78, 0.04), 0.045, 0.56, M["Steel"], axis="x", vertices=12, rz=0.16)
    for sx in (-1, 1):
        sphere(f"StockCap{sx}", (-0.08 + sx * 0.3, 0.78 + sx * 0.045, 0.04), 0.065, M["Gold"], scale=(1, 1, 1))
    torus("Crown", (0.0, 0.14, 0.04), 0.3, 0.07, M["IronDark"], axis="z", major_seg=24, minor_seg=8, rx=PI)
    sphere("BottomPoint", (0, 0.03, 0.04), 0.08, M["Steel"])
    for sx in (-1, 1):
        cyl(f"Fluke{sx}", (sx * 0.3, 0.2, 0.04), 0.11, 0.24, M["Steel"], r2=0.02, vertices=10, rz=-sx * 1.1)
        sphere(f"FlukeTip{sx}", (sx * 0.38, 0.28, 0.04), 0.055, M["Gold"])
    torus("RopeWrap", (0.04, 0.5, 0.04), 0.075, 0.035, M["Rope"], axis="y", major_seg=16, minor_seg=6)
    torus("RopeWrap2", (0.07, 0.42, 0.04), 0.075, 0.035, M["Rope"], axis="y", major_seg=16, minor_seg=6)
    for i in range(3):
        torus(f"RopeCoil{i}", (-0.26 - i * 0.05, 0.045, 0.16 + i * 0.02), 0.14 - i * 0.02, 0.035, M["Rope"], axis="y", major_seg=18, minor_seg=6)


def build_compass(M):
    cyl("Case", (0, 0.1, 0), 0.31, 0.16, M["Brass"], axis="y", bevel=0.03, vertices=28)
    torus("Rim", (0, 0.19, 0), 0.3, 0.045, M["Gold"], axis="y", major_seg=28, minor_seg=8)
    cyl("Face", (0, 0.19, 0), 0.26, 0.03, M["Cream"], vertices=28)
    torus("FaceRing", (0, 0.21, 0), 0.22, 0.018, M["Brass"], axis="y", major_seg=24, minor_seg=6)
    for k in range(8):
        a = k * PI / 4
        box(f"Tick{k}", (math.sin(a) * 0.205, 0.22, math.cos(a) * 0.205), (0.025, 0.02, 0.06 if k % 2 == 0 else 0.035), M["Black"], ry=a)
    # 罗盘玫瑰（四角星）
    for k, c in ((0, "Red"), (PI, "Steel"), (PI / 2, "RoyalBlue"), (-PI / 2, "RoyalBlue")):
        box(f"Rose{k}", (math.sin(k) * 0.1, 0.23, math.cos(k) * 0.1), (0.07, 0.02, 0.24), M[c], ry=k)
    sphere("NeedleCap", (0, 0.25, 0), 0.045, M["Gold"])
    box("Needle", (0.03, 0.255, 0.03), (0.035, 0.025, 0.34), M["Red"], ry=0.3)
    # 翻盖与提环
    cyl("Lid", (0, 0.12, -0.31), 0.3, 0.05, M["Brass"], axis="y", bevel=0.02, vertices=28, rx=-1.15)
    torus("LidRing", (0, 0.32, -0.46), 0.09, 0.03, M["Gold"], axis="z", major_seg=18, minor_seg=6)
    torus("Loop", (0, 0.12, 0.34), 0.09, 0.03, M["Gold"], axis="z", major_seg=18, minor_seg=6)
    cyl("Glass", (0, 0.265, 0), 0.25, 0.02, M["Glass"], vertices=28)


def build_message_bottle(M):
    # 斜躺的漂流瓶
    ang = 0.35
    cyl("Body", (0, 0.2, 0), 0.17, 0.46, M["Glass"], axis="x", vertices=22, rz=ang)
    cyl("Shoulder", (0.28, 0.285, 0), 0.17, 0.16, M["Glass"], axis="x", vertices=22, r2=0.075, rz=ang)
    cyl("Neck", (0.38, 0.32, 0), 0.07, 0.16, M["Glass"], axis="x", vertices=16, rz=ang)
    torus("Lip", (0.46, 0.35, 0), 0.085, 0.028, M["Glass"], axis="x", major_seg=18, minor_seg=6, rz=ang)
    cyl("Cork", (0.49, 0.36, 0), 0.062, 0.1, M["WoodLight"], axis="x", vertices=12, rz=ang)
    # 瓶内纸卷
    cyl("Paper", (0.02, 0.16, 0), 0.07, 0.3, M["Cream"], axis="x", vertices=12, rz=ang)
    torus("PaperBand", (0.04, 0.17, 0), 0.075, 0.022, M["Red"], axis="x", major_seg=14, minor_seg=6, rz=ang)
    # 瓶底水与气泡
    sphere("Water", (-0.1, 0.15, 0), 0.13, M["GlowCyan"], scale=(0.7, 1, 1))
    for i, (x, y, z, r) in enumerate(((0.16, 0.26, 0.04, 0.035), (0.22, 0.2, -0.04, 0.025), (-0.06, 0.28, 0.06, 0.03))):
        sphere(f"Bubble{i}", (x, y, z), r, M["GlowCyan"])
    # 木托
    box("StandA", (-0.2, 0.06, 0), (0.12, 0.12, 0.34), M["WoodDark"], bevel=0.02)
    box("StandB", (0.14, 0.06, 0), (0.12, 0.12, 0.34), M["WoodDark"], bevel=0.02)
    sphere("Glow", (0.18, 0.34, 0.0), 0.05, M["GlowCyan"])


def build_octopus(M):
    sphere("Head", (0, 0.46, 0), 0.27, M["Purple"], scale=(1.05, 0.96, 1.05), seg=20, rings=14)
    sphere("HeadShine", (0.1, 0.62, 0.14), 0.08, M["Violet"], scale=(1, 0.6, 1))
    for sx in (-1, 1):
        sphere(f"Eye{sx}", (sx * 0.11, 0.48, 0.24), 0.075, M["White"])
        sphere(f"Pupil{sx}", (sx * 0.11, 0.48, 0.295), 0.036, M["Black"])
        sphere(f"Cheek{sx}", (sx * 0.18, 0.38, 0.2), 0.045, M["Pink"], scale=(1, 0.7, 0.5))
    for i in range(8):
        a = i * PI / 4 + PI / 8
        for j in range(4):
            rr = 0.24 + j * 0.115
            y = 0.14 - j * 0.025 + (0.05 if j == 0 else 0.0)
            x, z = math.cos(a) * rr, math.sin(a) * rr
            sphere(f"Tent{i}_{j}", (x, max(0.055, y), z), 0.088 - j * 0.014, M["Purple"] if i % 2 == 0 else M["Violet"], scale=(1, 0.85, 1), seg=10, rings=8)
            if j >= 2:
                sphere(f"Sucker{i}_{j}", (x, max(0.055, y) + 0.045, z), 0.028, M["Cream"], scale=(1, 0.5, 1), seg=8, rings=6)
    sphere("TopButton", (0, 0.74, 0), 0.055, M["GlowPink"])


def build_seahorse(M):
    # 海马：竖立，头在上、卷尾在下
    pts = [(-0.06, 0.1, 0, 0.09), (0.0, 0.2, 0, 0.12), (0.05, 0.32, 0, 0.14), (0.06, 0.45, 0, 0.135), (0.04, 0.56, 0, 0.115), (0.02, 0.66, 0, 0.1)]
    for i, (x, y, z, r) in enumerate(pts):
        sphere(f"Seg{i}", (x, y, z), r, M["Aqua"] if i % 2 == 0 else M["Teal"], scale=(0.85, 1.0, 0.9), seg=14, rings=10)
    for i in range(4):
        torus(f"BellyRing{i}", (0.06, 0.26 + i * 0.1, 0), 0.13 - i * 0.008, 0.028, M["Cream"], axis="y", major_seg=18, minor_seg=6)
    sphere("Head", (0.03, 0.78, 0), 0.115, M["Aqua"], scale=(1.0, 0.95, 0.9))
    cyl("Snout", (0.17, 0.76, 0), 0.05, 0.22, M["Teal"], axis="x", r2=0.032, vertices=12)
    torus("SnoutLip", (0.28, 0.76, 0), 0.04, 0.016, M["Cream"], axis="x", major_seg=14, minor_seg=6)
    sphere("Eye", (0.06, 0.82, 0.095), 0.04, M["White"])
    sphere("Pupil", (0.065, 0.82, 0.125), 0.02, M["Black"])
    sphere("Cheek", (0.02, 0.74, 0.1), 0.035, M["Pink"], scale=(1, 0.8, 0.4))
    for i in range(3):
        cyl(f"Crown{i}", (-0.01 + i * 0.04, 0.9 - abs(i - 1) * 0.03, 0), 0.035, 0.11, M["GlowCyan"], r2=0.005, vertices=8, rz=0.25 * (i - 1))
    # 背鳍与卷尾
    for i in range(3):
        sphere(f"Fin{i}", (-0.12, 0.56 - i * 0.07, 0), 0.075, M["GlowCyan"], scale=(0.9, 1.0, 0.35), rz=-0.3)
    tail = [(0.0, 0.07, 0), (-0.08, 0.05, 0), (-0.15, 0.08, 0), (-0.17, 0.14, 0), (-0.13, 0.18, 0), (-0.08, 0.15, 0), (-0.09, 0.11, 0)]
    for i, (x, y, z) in enumerate(tail):
        sphere(f"Tail{i}", (x, y, z), 0.06 - i * 0.006, M["Teal"], seg=10, rings=8)
    sphere("TailGem", (0.0, 0.02, 0), 0.12, M["Sand"], scale=(1.6, 0.22, 1.1))


def build_bubble_lamp(M):
    cyl("Base", (0, 0.05, 0), 0.32, 0.1, M["Brass"], bevel=0.03, vertices=24)
    torus("BaseRim", (0, 0.1, 0), 0.3, 0.04, M["Gold"], axis="y", major_seg=24, minor_seg=8)
    cyl("Stem", (0, 0.2, 0), 0.08, 0.22, M["Copper"], vertices=14)
    sphere("Dome", (0, 0.55, 0), 0.34, M["Glass"], scale=(1, 1.08, 1), seg=24, rings=16)
    sphere("Core", (0, 0.54, 0), 0.2, M["GlowCyan"], seg=20, rings=14)
    sphere("CoreInner", (0, 0.54, 0), 0.1, M["White"])
    torus("DomeRing", (0, 0.26, 0), 0.27, 0.04, M["Gold"], axis="y", major_seg=24, minor_seg=8)
    for i, (x, y, z, r) in enumerate(((0.2, 0.68, 0.14, 0.05), (-0.18, 0.62, 0.2, 0.04), (0.1, 0.8, -0.08, 0.035), (-0.12, 0.76, -0.12, 0.03), (0.25, 0.5, -0.1, 0.028), (-0.24, 0.42, 0.05, 0.035))):
        sphere(f"Bubble{i}", (x, y, z), r, M["GlowCyan"], seg=10, rings=8)
    # 基座珊瑚与水草
    for i, (x, z, c, h) in enumerate(((0.28, 0.14, "Coral", 0.26), (-0.3, 0.1, "Rose", 0.22), (0.06, -0.28, "Emerald", 0.24))):
        cyl(f"Coral{i}", (x, 0.12 + h / 2, z), 0.055, h, M[c], r2=0.015, vertices=8, rz=0.2 * (i - 1))
        sphere(f"CoralTip{i}", (x, 0.12 + h, z), 0.055, M["GlowPink"] if i == 0 else M["GlowGreen"], seg=10, rings=8)


BUILDERS = {
    # 房间壳
    "attic-shell": build_attic_shell,
    "toys-shell": build_toys_shell,
    "sub-shell": build_sub_shell,
    # 共享家具
    "shelf": build_shelf,
    "rug": build_rug,
    "chest": build_chest,
    "floor-lamp": build_floor_lamp,
    "cushion": build_cushion,
    "crate": build_crate,
    # 阁楼
    "spellbook": build_spellbook,
    "crystal-ball": build_crystal_ball,
    "owl": build_owl,
    "potion": build_potion,
    "candle": build_candle,
    "key": build_key,
    "pocket-watch": build_pocket_watch,
    "mushroom": build_mushroom,
    "teapot": build_teapot,
    "wand": build_wand,
    # 玩具店
    "teddy": build_teddy,
    "robot": build_robot,
    "rocket": build_rocket,
    "blocks": build_blocks,
    "drum": build_drum,
    "top": build_top,
    "train": build_train,
    "kite": build_kite,
    "ball": build_ball,
    "dino": build_dino,
    # 海底舱
    "dive-helmet": build_dive_helmet,
    "shell": build_shell,
    "starfish": build_starfish,
    "pearl": build_pearl,
    "anchor": build_anchor,
    "compass": build_compass,
    "message-bottle": build_message_bottle,
    "octopus": build_octopus,
    "seahorse": build_seahorse,
    "bubble-lamp": build_bubble_lamp,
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
    print("[hidden3d-blender] " + json.dumps({"built": built}, ensure_ascii=False))


if __name__ == "__main__":
    main()