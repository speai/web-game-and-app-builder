#!/usr/bin/env python3
"""idle-mine3d（放置小矿 · Idle Mine 3D）原创 Blender 资产：22 个 GLB。
- 矿洞主角：mine-cart（四轮独立节点）/ rail-segment / pickaxe / miner（Arm_L/Arm_R 挥镐）/ lift / support-frame
- 三主题矿脉：ore-vein-crystal / ore-vein-gold / ore-vein-lava / crystal-cluster
- 灯光陈设：lantern / torch / cave-post / signpost / track-stop
- 环境道具：crate / barrel / ladder / stalagmite / rock-a / rock-b / gold-pile
坐标约定：three (x, y-up, z) → Blender (x, -z, y)；正面朝 three -Z；底面 y=0。
用法：blender -b --factory-startup --python assets-src/idle-mine3d/blender/build_assets.py -- --out-dir assets-src/idle-mine3d/blender [--only mine-cart,miner]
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


def mesh_three(name, verts, faces, materials, mat_idx=None, smooth=True):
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


def rot_xyz(v, rx=0.0, ry=0.0, rz=0.0):
    x, y, z = v
    if rx:
        y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
    if ry:
        x, z = x * math.cos(ry) + z * math.sin(ry), -x * math.sin(ry) + z * math.cos(ry)
    if rz:
        x, y = x * math.cos(rz) - y * math.sin(rz), x * math.sin(rz) + y * math.cos(rz)
    return (x, y, z)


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


def hex_crystal(name, pos, radius, height, material, rx=0.0, ry=0.0, rz=0.0, tip=0.38, seg=6):
    """六棱晶柱：底部原点，尖顶；可倾斜（绕底部旋转）。"""
    verts = []
    h_body = height * (1 - tip)
    for j in range(seg):
        a = j * 2 * PI / seg
        verts.append(rot_xyz((math.cos(a) * radius, 0.0, math.sin(a) * radius), rx, ry, rz))
    for j in range(seg):
        a = j * 2 * PI / seg
        verts.append(rot_xyz((math.cos(a) * radius * 0.86, h_body, math.sin(a) * radius * 0.86), rx, ry, rz))
    apex = len(verts)
    verts.append(rot_xyz((0.0, height, 0.0), rx, ry, rz))
    faces = []
    for j in range(seg):
        k = (j + 1) % seg
        faces.append((j, k, seg + k, seg + j))
        faces.append((seg + j, seg + k, apex))
    faces.append(tuple(reversed(range(seg))))
    v2 = [(v[0] + pos[0], v[1] + pos[1], v[2] + pos[2]) for v in verts]
    return mesh_three(name, v2, faces, material, smooth=False)


def rock_cluster(prefix, M, center, spread, count, mat_keys=("Rock", "RockDark", "RockWarm"), seed=1.0):
    objs = []
    for i in range(count):
        a = i * 2.399 + seed
        r = spread * (0.45 + 0.55 * ((i * 37 + int(seed * 100)) % 10) / 10.0)
        x = center[0] + math.cos(a) * r
        z = center[2] + math.sin(a) * r
        rad = spread * (0.32 + 0.2 * ((i * 13) % 5) / 5.0)
        y = max(rad * 0.28, center[1] + rad * 0.25)
        objs.append(ico(f"{prefix}_{i}", (x, y, z), rad, M[mat_keys[i % len(mat_keys)]], scale=(1.0 + 0.25 * (i % 3), 0.72 + 0.14 * (i % 2), 0.95), sub=1, rx=0.25 * i, ry=0.4 + 0.2 * i, rz=0.3 * i))
    return join_objects(prefix, objs)


# ---------------------------------------------------------------- 材质

def materials():
    return {
        "Rock": mat("Rock", "#4d5362", 0.0, 0.86),
        "RockDark": mat("RockDark", "#2d323e", 0.0, 0.9),
        "RockWarm": mat("RockWarm", "#6a5848", 0.0, 0.88),
        "RockDeep": mat("RockDeep", "#1d2029", 0.05, 0.78),
        "Wood": mat("Wood", "#8a5a36", 0.0, 0.72),
        "WoodDark": mat("WoodDark", "#5c3c24", 0.0, 0.8),
        "WoodLight": mat("WoodLight", "#b07a48", 0.0, 0.68),
        "Steel": mat("Steel", "#a8b2bd", 0.86, 0.3),
        "IronDark": mat("IronDark", "#3c424c", 0.72, 0.4),
        "Rope": mat("Rope", "#c9a66b", 0.0, 0.85),
        "CrystalCyan": mat("CrystalCyan", "#58e6ff", 0.1, 0.12, emit="#3fd8ff", emit_strength=2.4),
        "CrystalBlue": mat("CrystalBlue", "#4a9eff", 0.1, 0.14, emit="#3d8cff", emit_strength=1.9),
        "CrystalViolet": mat("CrystalViolet", "#a66bff", 0.1, 0.14, emit="#8d4dff", emit_strength=2.0),
        "Gold": mat("Gold", "#ffc23d", 1.0, 0.22),
        "GoldDark": mat("GoldDark", "#c6891f", 0.92, 0.32),
        "Quartz": mat("Quartz", "#dfe8f2", 0.0, 0.45),
        "Magma": mat("Magma", "#ff5a2a", 0.0, 0.3, emit="#ff4a1c", emit_strength=3.6),
        "MagmaBright": mat("MagmaBright", "#ffd166", 0.0, 0.3, emit="#ffc23d", emit_strength=4.6),
        "Obsidian": mat("Obsidian", "#1c1922", 0.15, 0.28),
        "Flame": mat("Flame", "#ff9a3c", 0.0, 0.25, emit="#ff8a24", emit_strength=4.2),
        "FlameCore": mat("FlameCore", "#ffe6a3", 0.0, 0.25, emit="#ffe6a3", emit_strength=5.2),
        "GlowWarm": mat("GlowWarm", "#ffd28a", 0.0, 0.25, emit="#ffcf7a", emit_strength=3.4),
        "GlowCyan": mat("GlowCyan", "#8fe9ff", 0.0, 0.25, emit="#7fe4ff", emit_strength=3.2),
        "GlowRed": mat("GlowRed", "#ff3d2e", 0.0, 0.3, emit="#ff3d2e", emit_strength=3.0),
        "Glass": mat("Glass", "#b9e6ff", 0.1, 0.08, emit="#9bd8ff", emit_strength=0.9),
        "Skin": mat("Skin", "#f2c49b", 0.0, 0.62),
        "Denim": mat("Denim", "#3d5a8a", 0.0, 0.78),
        "DenimDark": mat("DenimDark", "#2a3f66", 0.0, 0.82),
        "Helmet": mat("Helmet", "#ffc83d", 0.2, 0.32),
        "Boot": mat("Boot", "#3a2b22", 0.0, 0.75),
        "White": mat("White", "#f2f4f7", 0.0, 0.6),
        "Beard": mat("Beard", "#b0452a", 0.0, 0.8),
        "Red": mat("Red", "#d83a32", 0.1, 0.5),
    }


# ---------------------------------------------------------------- 主角资产

def build_mine_cart(M):
    box("Chassis", (0, 0.5, 0), (1.0, 0.12, 1.9), M["IronDark"], bevel=0.03)
    # 车斗：底板 + 四面板（上宽下窄）
    box("Bed", (0, 0.66, 0), (1.08, 0.1, 1.34), M["WoodDark"], bevel=0.03)
    box("SideL", (-0.57, 0.9, 0), (0.08, 0.62, 1.34), M["Wood"], bevel=0.03, ry=math.radians(-9))
    box("SideR", (0.57, 0.9, 0), (0.08, 0.62, 1.34), M["Wood"], bevel=0.03, ry=math.radians(9))
    box("EndF", (0, 0.9, -0.66), (1.1, 0.62, 0.08), M["Wood"], bevel=0.03, rx=math.radians(9))
    box("EndB", (0, 0.9, 0.66), (1.1, 0.62, 0.08), M["Wood"], bevel=0.03, rx=math.radians(-9))
    for sx in (-1, 1):
        for z in (-0.5, 0.0, 0.5):
            box(f"Rib{sx}_{z}", (sx * 0.62, 0.92, z), (0.045, 0.6, 0.09), M["IronDark"])
        box(f"TopRail{sx}", (sx * 0.64, 1.19, 0), (0.09, 0.08, 1.42), M["Steel"], bevel=0.02)
    box("TopRailF", (0, 1.19, -0.7), (1.3, 0.08, 0.09), M["Steel"], bevel=0.02)
    box("TopRailB", (0, 1.19, 0.7), (1.3, 0.08, 0.09), M["Steel"], bevel=0.02)
    # 前灯
    box("LampBracket", (0.38, 0.72, -0.86), (0.28, 0.16, 0.12), M["IronDark"], bevel=0.02)
    sphere("LampGlow", (0.38, 0.72, -0.94), 0.09, M["GlowWarm"])
    # 矿石堆
    heaps = [(-0.3, 1.02, 0.15, 0.2), (0.05, 1.15, -0.15, 0.24), (0.34, 1.05, 0.22, 0.19), (-0.05, 1.08, 0.34, 0.18), (-0.25, 1.1, -0.3, 0.17), (0.25, 1.12, -0.22, 0.16)]
    for i, (x, y, z, r) in enumerate(heaps):
        ico(f"OreHeap{i}", (x, y, z), r, M["Gold"] if i % 2 == 0 else M["GoldDark"], scale=(1.1, 0.85, 1.0), sub=1, rx=i * 0.6, ry=i * 0.3)
    # 四轮：独立节点，原点轮心
    for wname, wx, wz in (("Wheel_FL", -0.62, -0.62), ("Wheel_FR", 0.62, -0.62), ("Wheel_RL", -0.62, 0.64), ("Wheel_RR", 0.62, 0.64)):
        parts = []
        parts.append(torus(wname + "_t", (wx, 0.26, wz), 0.17, 0.06, M["IronDark"], axis="x", major_seg=16, minor_seg=8))
        parts.append(cyl(wname + "_h", (wx, 0.26, wz), 0.08, 0.1, M["Steel"], axis="x", vertices=12))
        for k in range(6):
            a = k * PI / 3
            parts.append(box(wname + f"_s{k}", (wx, 0.26 + math.sin(a) * 0.09, wz + math.cos(a) * 0.09), (0.05, 0.045, 0.16), M["Steel"], rx=a))
        join_objects(wname, parts, origin=(wx, 0.26, wz))


def build_rail_segment(M):
    L = 3.0
    for sx in (-1, 1):
        box(f"Rail{sx}", (sx * 0.36, 0.14, 0), (0.075, 0.075, L), M["Steel"], bevel=0.015)
        box(f"RailBase{sx}", (sx * 0.36, 0.085, 0), (0.15, 0.04, L), M["IronDark"])
    for i in range(6):
        z = -L / 2 + 0.25 + i * 0.5
        box(f"Sleeper{i}", (0, 0.055, z), (1.06, 0.07, 0.18), M["WoodDark"], bevel=0.015)
        for sx in (-1, 1):
            cyl(f"Spike{i}_{sx}", (sx * 0.36, 0.13, z), 0.03, 0.06, M["IronDark"], axis="y", vertices=6)
    for i in range(9):
        z = -L / 2 + 0.12 + i * (L - 0.24) / 8
        ico(f"Gravel{i}", ((i % 3 - 1) * 0.3, 0.026, z), 0.08 + 0.02 * (i % 2), M["Rock"] if i % 2 == 0 else M["RockDark"], scale=(1.3, 0.5, 1.0), sub=1, rx=i)


def build_pickaxe(M):
    # 原点在柄底，向上延伸；用于矿工手持与装饰
    cyl("Handle", (0, 0.42, 0), 0.045, 0.84, M["WoodLight"], axis="y", vertices=10)
    for y in (0.06, 0.14, 0.22):
        cyl(f"Grip{y}", (0, y, 0), 0.052, 0.05, M["Rope"], axis="y", vertices=10)
    box("HeadCenter", (0, 0.84, 0), (0.16, 0.13, 0.14), M["Steel"], bevel=0.03)
    box("HeadL", (-0.26, 0.82, 0), (0.42, 0.075, 0.1), M["Steel"], bevel=0.03, rz=math.radians(8))
    box("HeadR", (0.26, 0.82, 0), (0.42, 0.075, 0.1), M["Steel"], bevel=0.03, rz=math.radians(-8))
    cyl("TipL", (-0.49, 0.79, 0), 0.055, 0.14, M["Steel"], axis="x", vertices=8)
    cyl("TipR", (0.49, 0.79, 0), 0.055, 0.14, M["Steel"], axis="x", vertices=8)
    cyl("Collar", (0, 0.78, 0), 0.065, 0.06, M["IronDark"], axis="y", vertices=10)


def build_ore_vein_crystal(M):
    rock_cluster("Base", M, (0.0, 0.0, 0.0), 0.62, 7, ("RockDark", "Rock", "RockDeep"), seed=2.3)
    specs = [
        ("Crystal0", (0.0, 0.22, 0.05), 0.3, 1.55, M["CrystalCyan"], 0.06, 0.0, 0.0),
        ("Crystal1", (-0.34, 0.16, 0.08), 0.2, 1.05, M["CrystalViolet"], 0.1, 0.0, 0.62),
        ("Crystal2", (0.34, 0.16, 0.12), 0.21, 1.1, M["CrystalBlue"], -0.08, 0.0, -0.58),
        ("Crystal3", (0.08, 0.2, -0.3), 0.17, 0.82, M["CrystalCyan"], -0.62, 0.0, 0.12),
        ("Crystal4", (-0.18, 0.18, 0.34), 0.15, 0.7, M["CrystalBlue"], 0.66, 0.0, -0.15),
        ("Crystal5", (0.46, 0.12, -0.22), 0.11, 0.5, M["CrystalViolet"], -0.35, 0.0, -0.7),
        ("Crystal6", (-0.48, 0.1, -0.18), 0.1, 0.46, M["CrystalCyan"], 0.32, 0.0, 0.72),
        ("Crystal7", (0.2, 0.24, 0.34), 0.12, 0.58, M["CrystalViolet"], 0.5, 0.0, -0.28),
    ]
    for name, pos, r, h, mt, rx, ry, rz in specs:
        hex_crystal(name, pos, r, h, mt, rx=rx, ry=ry, rz=rz)
    rock_cluster("Rubble", M, (0.0, 0.0, 0.1), 0.82, 5, ("Rock", "RockDark"), seed=5.1)


def build_ore_vein_gold(M):
    rock_cluster("Base", M, (0.0, 0.0, 0.0), 0.64, 7, ("RockWarm", "Rock", "RockDark"), seed=3.7)
    nuggets = [
        ("Nugget0", (0.0, 0.62, 0.05), 0.26, (1.25, 0.75, 1.0)),
        ("Nugget1", (-0.3, 0.5, 0.16), 0.2, (1.1, 0.85, 1.2)),
        ("Nugget2", (0.3, 0.52, 0.1), 0.21, (1.0, 0.8, 1.15)),
        ("Nugget3", (0.08, 0.42, -0.32), 0.19, (1.3, 0.7, 0.9)),
        ("Nugget4", (-0.24, 0.42, 0.36), 0.16, (1.0, 0.9, 1.1)),
        ("Nugget5", (0.46, 0.34, -0.24), 0.12, (1.1, 0.8, 1.0)),
        ("Nugget6", (-0.48, 0.32, -0.14), 0.12, (1.0, 0.85, 1.2)),
        ("Nugget7", (0.24, 0.68, 0.24), 0.14, (1.2, 0.8, 1.0)),
        ("Nugget8", (-0.12, 0.78, -0.1), 0.12, (1.0, 0.9, 1.1)),
    ]
    for name, pos, r, sc in nuggets:
        ico(name, pos, r, M["Gold"] if (len(name) % 2 == 0) else M["GoldDark"], scale=sc, sub=1, rx=pos[0] * 3, ry=pos[2] * 4)
    # 石英脉
    for i, (x, y, z, rz, len_) in enumerate([(-0.38, 0.38, 0.02, 0.5, 0.5), (0.36, 0.36, 0.12, -0.4, 0.46), (0.05, 0.3, 0.44, 0.1, 0.4)]):
        box(f"QuartzVein{i}", (x, y, z), (len_, 0.08, 0.09), M["Quartz"], bevel=0.02, rz=rz, rx=0.3 * i)
    rock_cluster("Rubble", M, (0.0, 0.0, 0.12), 0.84, 5, ("RockWarm", "RockDark"), seed=7.3)


def build_ore_vein_lava(M):
    rock_cluster("Base", M, (0.0, 0.0, 0.0), 0.64, 8, ("Obsidian", "RockDeep", "RockDark"), seed=4.4)
    for i, (x, y, z, r) in enumerate([(0.0, 0.5, 0.05, 0.3), (-0.3, 0.42, 0.1, 0.2), (0.32, 0.44, 0.06, 0.21), (0.08, 0.36, -0.3, 0.18), (-0.16, 0.38, 0.36, 0.16)]):
        ico(f"MagmaCore{i}", (x, y, z), r, M["Magma"] if i % 2 == 0 else M["MagmaBright"], scale=(1.1, 0.85, 1.0), sub=2, rx=i)
    cracks = [
        ("Crack0", (-0.26, 0.36, 0.42), (0.5, 0.05, 0.07), 0.65, 0.2),
        ("Crack1", (0.3, 0.4, 0.34), (0.46, 0.05, 0.06), -0.55, -0.2),
        ("Crack2", (0.04, 0.68, 0.14), (0.42, 0.05, 0.06), 0.25, 0.35),
        ("Crack3", (-0.34, 0.3, -0.3), (0.38, 0.05, 0.055), -0.7, -0.5),
        ("Crack4", (0.3, 0.3, -0.36), (0.42, 0.05, 0.055), 0.6, 0.45),
        ("Crack5", (0.02, 0.56, 0.5), (0.36, 0.045, 0.05), 0.1, 0.15),
    ]
    for name, pos, size, rz, rx in cracks:
        box(name, pos, size, M["MagmaBright"], bevel=0.015, rz=rz, rx=rx)
    rock_cluster("Rubble", M, (0.0, 0.0, 0.12), 0.84, 5, ("Obsidian", "RockDeep"), seed=9.9)


def build_support_frame(M):
    for sx in (-1, 1):
        box(f"Post{sx}", (sx * 1.02, 1.15, 0), (0.26, 2.3, 0.26), M["Wood"], bevel=0.04)
        box(f"Foot{sx}", (sx * 1.02, 0.1, 0), (0.42, 0.2, 0.42), M["WoodDark"], bevel=0.03)
        box(f"Cap{sx}", (sx * 1.02, 2.26, 0), (0.32, 0.1, 0.32), M["IronDark"], bevel=0.02)
        # 斜撑
        box(f"Brace{sx}", (sx * 0.82, 1.86, 0.02), (0.16, 0.9, 0.14), M["WoodDark"], bevel=0.02, rz=math.radians(sx * 36))
        box(f"Bracket{sx}", (sx * 0.9, 2.0, 0), (0.14, 0.3, 0.3), M["IronDark"], bevel=0.02)
    box("Beam", (0, 2.42, 0), (2.86, 0.3, 0.3), M["Wood"], bevel=0.05)
    box("BeamStrap", (0, 2.42, 0.02), (2.2, 0.08, 0.34), M["IronDark"], bevel=0.02)
    cyl("Hook", (0, 2.2, 0.05), 0.035, 0.22, M["Steel"], axis="y", vertices=8)
    torus("HookRing", (0, 2.06, 0.05), 0.07, 0.022, M["Steel"], axis="z", major_seg=12, minor_seg=6)


def build_lantern(M):
    cyl("Base", (0, 0.08, 0), 0.2, 0.16, M["IronDark"], vertices=10, bevel=0.02)
    cyl("BaseRim", (0, 0.17, 0), 0.23, 0.05, M["Steel"], vertices=10)
    cyl("FuelTank", (0, 0.28, 0), 0.14, 0.14, M["IronDark"], vertices=10)
    cyl("GlassCage", (0, 0.52, 0), 0.15, 0.36, M["Glass"], vertices=10)
    sphere("Core", (0, 0.5, 0), 0.11, M["GlowWarm"], scale=(1, 1.25, 1))
    for k in range(4):
        a = k * PI / 2 + PI / 4
        cyl(f"CageWire{k}", (math.cos(a) * 0.16, 0.52, math.sin(a) * 0.16), 0.018, 0.4, M["IronDark"], axis="y", vertices=6)
    cyl("TopCap", (0, 0.76, 0), 0.22, 0.14, M["IronDark"], vertices=10, r2=0.08)
    cyl("Chimney", (0, 0.88, 0), 0.055, 0.12, M["IronDark"], vertices=8)
    torus("Handle", (0, 1.02, 0), 0.17, 0.022, M["Steel"], axis="z", major_seg=16, minor_seg=6)


def build_crate(M):
    box("Body", (0, 0.45, 0), (0.9, 0.86, 0.9), M["Wood"], bevel=0.03)
    for y in (0.16, 0.45, 0.74):
        box(f"SlatF{y}", (0, y, -0.46), (0.98, 0.17, 0.05), M["WoodLight"], bevel=0.015)
        box(f"SlatB{y}", (0, y, 0.46), (0.98, 0.17, 0.05), M["WoodLight"], bevel=0.015)
    for sx in (-1, 1):
        box(f"SlatL{sx}", (sx * 0.46, 0.45, 0), (0.05, 0.86, 0.12), M["WoodDark"], bevel=0.015)
        for sz in (-1, 1):
            box(f"Corner{sx}_{sz}", (sx * 0.47, 0.14, sz * 0.47), (0.09, 0.14, 0.09), M["IronDark"])
            box(f"CornerT{sx}_{sz}", (sx * 0.47, 0.8, sz * 0.47), (0.09, 0.12, 0.09), M["IronDark"])
    box("Lid", (0, 0.9, 0), (0.98, 0.08, 0.98), M["WoodDark"], bevel=0.025)
    box("Stencil", (0, 0.48, -0.5), (0.34, 0.26, 0.02), M["White"])


def build_barrel(M):
    # 鼓形桶身：多段圆柱近似
    spec = [(0.34, 0.1, 0.2), (0.4, 0.24, 0.3), (0.44, 0.42, 0.42), (0.45, 0.6, 0.42), (0.42, 0.78, 0.3), (0.36, 0.9, 0.2)]
    for i, (r, y, h) in enumerate(spec):
        cyl(f"Stave{i}", (0, y, 0), r, h, M["Wood"], vertices=14, bevel=0.015)
    for y, r in ((0.16, 0.4), (0.42, 0.465), (0.68, 0.45), (0.86, 0.38)):
        cyl(f"Hoop{y}", (0, y, 0), r, 0.06, M["IronDark"], vertices=14)
    cyl("Lid", (0, 0.92, 0), 0.34, 0.05, M["WoodDark"], vertices=14)
    cyl("Bung", (0.18, 0.95, 0.12), 0.05, 0.05, M["IronDark"], vertices=8)


def build_miner(M):
    # 腿 / 靴
    for sx in (-1, 1):
        cyl(f"Leg{sx}", (sx * 0.16, 0.34, 0), 0.13, 0.46, M["Denim"], axis="y", vertices=10)
        box(f"Boot{sx}", (sx * 0.16, 0.09, -0.06), (0.22, 0.18, 0.34), M["Boot"], bevel=0.05)
        sphere(f"BootToe{sx}", (sx * 0.16, 0.09, -0.2), 0.11, M["Boot"], scale=(1, 0.8, 1))
    # 身体（背带裤）
    sphere("Torso", (0, 0.8, 0), 0.36, M["Denim"], scale=(1.0, 1.05, 0.82), seg=18, rings=12)
    sphere("Belly", (0, 0.68, -0.14), 0.27, M["Denim"], scale=(1.05, 0.85, 0.85))
    box("Bib", (0, 0.94, -0.28), (0.34, 0.3, 0.06), M["DenimDark"], bevel=0.02)
    for sx in (-1, 1):
        box(f"Strap{sx}", (sx * 0.2, 1.1, -0.24), (0.07, 0.34, 0.05), M["DenimDark"], rx=math.radians(-18), bevel=0.015)
        sphere(f"Button{sx}", (sx * 0.16, 1.06, -0.32), 0.035, M["Gold"])
    box("Belt", (0, 0.62, 0), (0.68, 0.1, 0.6), M["Boot"], bevel=0.03)
    box("Buckle", (0, 0.62, -0.31), (0.14, 0.12, 0.04), M["Gold"], bevel=0.015)
    # 头
    sphere("Head", (0, 1.38, -0.02), 0.33, M["Skin"], scale=(1.0, 0.96, 0.98), seg=20, rings=14)
    sphere("Nose", (0, 1.34, -0.33), 0.09, M["Skin"], scale=(1, 0.9, 1.1))
    for sx in (-1, 1):
        sphere(f"Eye{sx}", (sx * 0.115, 1.44, -0.29), 0.045, M["RockDeep"])
        sphere(f"Cheek{sx}", (sx * 0.2, 1.3, -0.24), 0.07, M["Beard"], scale=(1, 0.7, 0.5))
        sphere(f"Ear{sx}", (sx * 0.32, 1.38, 0.0), 0.075, M["Skin"], scale=(0.6, 1, 0.8))
    sphere("Beard", (0, 1.2, -0.2), 0.28, M["Beard"], scale=(1.0, 0.85, 0.72), seg=16, rings=10)
    sphere("Mustache", (0, 1.3, -0.34), 0.13, M["Beard"], scale=(1.4, 0.42, 0.5))
    # 安全帽 + 矿灯
    sphere("HelmetDome", (0, 1.6, 0.0), 0.34, M["Helmet"], scale=(1.05, 0.72, 1.06), seg=20, rings=12)
    cyl("HelmetBrim", (0, 1.56, -0.04), 0.4, 0.07, M["Helmet"], vertices=20)
    box("HelmetRidge", (0, 1.8, 0.0), (0.08, 0.07, 0.5), M["Helmet"], bevel=0.02)
    box("LampBody", (0, 1.66, -0.34), (0.16, 0.14, 0.12), M["IronDark"], bevel=0.02)
    sphere("LampLens", (0, 1.66, -0.41), 0.07, M["GlowWarm"])
    # 双臂：各自以肩为原点的独立节点；右臂持镐
    for sx, name in ((-1, "Arm_L"), (1, "Arm_R")):
        sh = (sx * 0.4, 1.04, 0.0)
        parts = []
        parts.append(sphere(name + "_sleeve", (sh[0] + sx * 0.06, 0.86, -0.02), 0.14, M["Denim"], scale=(0.9, 1.35, 0.9)))
        parts.append(sphere(name + "_fore", (sh[0] + sx * 0.09, 0.66, -0.14), 0.115, M["Skin"], scale=(0.9, 1.2, 0.95)))
        parts.append(sphere(name + "_hand", (sh[0] + sx * 0.1, 0.52, -0.24), 0.1, M["Skin"], scale=(1, 0.9, 1.1)))
        if name == "Arm_R":
            # 手持矿镐（镐柄沿 -Z 前方略抬）
            hp = (sh[0] + sx * 0.1, 0.5, -0.28)
            parts.append(cyl("Pole", (hp[0], hp[1] - 0.1, hp[2] - 0.2), 0.035, 0.9, M["WoodLight"], axis="z", vertices=8, rx=math.radians(-52)))
            parts.append(box("PickHead", (hp[0], hp[1] + 0.12, hp[2] - 0.52), (0.42, 0.075, 0.1), M["Steel"], bevel=0.025, rx=math.radians(-40)))
        join_objects(name, parts, origin=sh)


def build_crystal_cluster(M):
    rock_cluster("Base", M, (0.0, 0.0, 0.0), 0.78, 7, ("RockDark", "Rock", "RockDeep"), seed=6.2)
    specs = [
        ("Giant0", (0.0, 0.18, 0.0), 0.36, 2.7, M["CrystalCyan"], 0.03, 0.0, 0.0),
        ("Giant1", (-0.42, 0.12, 0.14), 0.26, 1.75, M["CrystalViolet"], 0.14, 0.0, 0.5),
        ("Giant2", (0.44, 0.12, 0.08), 0.25, 1.85, M["CrystalBlue"], -0.1, 0.0, -0.46),
        ("Giant3", (0.1, 0.14, -0.4), 0.22, 1.35, M["CrystalViolet"], -0.42, 0.0, 0.12),
        ("Giant4", (-0.24, 0.1, 0.46), 0.2, 1.15, M["CrystalCyan"], 0.46, 0.0, -0.2),
        ("Giant5", (0.56, 0.06, -0.34), 0.14, 0.72, M["CrystalBlue"], -0.3, 0.0, -0.62),
        ("Giant6", (-0.58, 0.06, -0.3), 0.13, 0.68, M["CrystalCyan"], 0.3, 0.0, 0.66),
    ]
    for name, pos, r, h, mt, rx, ry, rz in specs:
        hex_crystal(name, pos, r, h, mt, rx=rx, ry=ry, rz=rz)
    rock_cluster("Rubble", M, (0.0, 0.0, 0.1), 0.95, 6, ("Rock", "RockDark"), seed=3.3)


def build_stalagmite(M):
    specs = [("Spike0", (0.0, 0.0, 0.0), 0.36, 1.9), ("Spike1", (-0.38, 0.0, 0.1), 0.26, 1.35), ("Spike2", (0.36, 0.0, -0.06), 0.24, 1.15), ("Spike3", (0.1, 0.0, 0.38), 0.2, 0.85), ("Spike4", (-0.22, 0.0, -0.32), 0.18, 0.7)]
    for name, pos, r, h in specs:
        cyl(name, (pos[0], h / 2, pos[2]), r, h, M["RockDark"] if name.endswith(("1", "3")) else M["Rock"], vertices=7, r2=0.035, smooth=False)
        cyl(name + "_base", (pos[0], 0.06, pos[2]), r * 1.25, 0.12, M["RockDeep"], vertices=8)


def build_rock_a(M):
    ico("Main", (0, 0.42, 0), 0.58, M["Rock"], scale=(1.25, 0.85, 1.0), sub=2, rx=0.4, ry=0.6)
    ico("Side", (0.5, 0.26, 0.16), 0.34, M["RockDark"], scale=(1.1, 0.8, 0.95), sub=1, rx=0.9, ry=0.2)
    ico("Small", (-0.48, 0.16, -0.22), 0.22, M["RockWarm"], scale=(1.2, 0.7, 1.0), sub=1, rx=0.3, ry=0.8)


def build_rock_b(M):
    cyl("Layer0", (0, 0.18, 0), 0.62, 0.36, M["RockDark"], vertices=9, rx=0.0, ry=0.12, bevel=0.03)
    cyl("Layer1", (0.08, 0.5, 0.04), 0.46, 0.3, M["Rock"], vertices=8, rx=0.1, ry=-0.1, bevel=0.03)
    cyl("Layer2", (-0.06, 0.76, -0.02), 0.3, 0.24, M["RockWarm"], vertices=7, rx=0.0, ry=0.16, bevel=0.03)


def build_ladder(M):
    for sx in (-1, 1):
        box(f"Rail{sx}", (sx * 0.28, 1.25, 0), (0.09, 2.5, 0.09), M["Wood"], bevel=0.02)
    for i in range(8):
        y = 0.2 + i * 0.3
        cyl(f"Rung{i}", (0, y, 0), 0.035, 0.62, M["WoodLight"], axis="x", vertices=8)
    for sx in (-1, 1):
        for y in (0.2, 1.25, 2.3):
            cyl(f"Tie{sx}_{y}", (sx * 0.3, y, 0), 0.03, 0.04, M["IronDark"], axis="z", vertices=6)


def build_signpost(M):
    box("Post", (0, 1.15, 0), (0.16, 2.3, 0.16), M["WoodDark"], bevel=0.03)
    box("Arrow", (0.34, 1.92, -0.1), (0.86, 0.32, 0.08), M["WoodLight"], bevel=0.03)
    box("ArrowTip", (0.82, 1.92, -0.1), (0.26, 0.26, 0.08), M["WoodLight"], rz=0.0, rx=math.radians(45))
    box("Board", (0, 1.42, -0.1), (0.86, 0.34, 0.08), M["Wood"], bevel=0.03)
    for y in (1.42, 1.92):
        box(f"Nail{y}", (0, y, -0.15), (0.06, 0.06, 0.03), M["Steel"])
    box("LampBox", (0, 2.4, 0), (0.26, 0.22, 0.26), M["IronDark"], bevel=0.02)
    sphere("LampGlow", (0, 2.4, -0.15), 0.1, M["GlowWarm"])
    box("LampCap", (0, 2.55, 0), (0.34, 0.06, 0.34), M["IronDark"], bevel=0.02)


def build_track_stop(M):
    for sx in (-1, 1):
        box(f"Post{sx}", (sx * 0.42, 0.55, 0), (0.18, 1.1, 0.18), M["Steel"], bevel=0.03)
        box(f"Brace{sx}", (sx * 0.42, 0.4, 0.36), (0.12, 0.9, 0.12), M["IronDark"], bevel=0.02, rx=math.radians(38))
        box(f"Foot{sx}", (sx * 0.42, 0.06, 0.1), (0.34, 0.12, 0.7), M["IronDark"], bevel=0.02)
    box("CrossBeam", (0, 0.86, 0), (1.16, 0.3, 0.24), M["IronDark"], bevel=0.04)
    box("Buffer", (0, 0.86, -0.16), (1.0, 0.24, 0.12), M["Wood"], bevel=0.02)
    for sx in (-0.34, 0.34):
        box(f"Reflector{sx}", (sx, 0.86, -0.24), (0.2, 0.16, 0.04), M["GlowRed"])
    for sx in (-1, 1):
        box(f"Stripe{sx}", (sx * 0.42, 0.5, -0.1), (0.2, 0.12, 0.02), M["Helmet"])


def build_lift(M):
    # 底部平台 + 钢框 + 栅栏 + 顶轮 + 缆绳
    box("Floor", (0, 0.12, 0), (1.7, 0.16, 1.7), M["IronDark"], bevel=0.03)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(f"Post{sx}_{sz}", (sx * 0.78, 1.25, sz * 0.78), (0.12, 2.3, 0.12), M["Steel"], bevel=0.02)
    for y in (0.95, 1.7, 2.38):
        box(f"RailF{y}", (0, y, -0.78), (1.68, 0.08, 0.08), M["Steel"])
        box(f"RailB{y}", (0, y, 0.78), (1.68, 0.08, 0.08), M["Steel"])
        for sx in (-1, 1):
            box(f"RailS{sx}_{y}", (sx * 0.78, y, 0), (0.08, 0.08, 1.68), M["Steel"])
    for i in range(5):
        x = -0.56 + i * 0.28
        cyl(f"Bar{i}", (x, 1.25, -0.78), 0.022, 2.2, M["IronDark"], axis="y", vertices=6)
    box("Roof", (0, 2.48, 0), (1.86, 0.14, 1.86), M["IronDark"], bevel=0.04)
    box("RoofRim", (0, 2.58, 0), (1.6, 0.08, 1.6), M["Steel"], bevel=0.02)
    torus("Pulley", (0, 2.95, 0), 0.26, 0.07, M["Steel"], axis="x", major_seg=18, minor_seg=8)
    cyl("PulleyHub", (0, 2.95, 0), 0.1, 0.14, M["IronDark"], axis="x", vertices=10)
    cyl("Cable", (0, 4.0, 0), 0.035, 1.9, M["IronDark"], axis="y", vertices=6)
    box("Lamp", (0, 2.32, 0), (0.24, 0.14, 0.24), M["GlowWarm"], bevel=0.02)
    box("CrateIn", (0, 0.62, 0.32), (0.62, 0.6, 0.62), M["Wood"], bevel=0.03)
    box("CrateBand", (0, 0.62, 0.32), (0.68, 0.12, 0.68), M["IronDark"])


def build_gold_pile(M):
    sphere("Mound", (0, 0.22, 0), 0.56, M["GoldDark"], scale=(1.35, 0.55, 1.0), seg=16, rings=10)
    rng = [(-0.42, 0.14, 0.1), (0.4, 0.13, 0.16), (0.06, 0.2, -0.36), (-0.2, 0.14, -0.32), (0.32, 0.14, -0.24)]
    for i, (x, y, z) in enumerate(rng):
        ico(f"Nugget{i}", (x, y, z), 0.12 + 0.02 * (i % 2), M["Gold"], scale=(1.2, 0.8, 1.0), sub=1, rx=i)
    for i in range(8):
        a = i * 0.8
        r = 0.5 + 0.16 * (i % 3)
        cyl(f"Coin{i}", (math.cos(a) * r, 0.05 + 0.02 * (i % 2), math.sin(a) * r), 0.09, 0.03, M["Gold"], axis="y", vertices=12, bevel=0.01)
    # 小宝箱
    box("ChestBase", (0.34, 0.16, -0.42), (0.42, 0.26, 0.3), M["WoodDark"], bevel=0.03)
    box("ChestLid", (0.34, 0.31, -0.42), (0.44, 0.1, 0.32), M["Wood"], bevel=0.03, rx=math.radians(-12))
    box("ChestLock", (0.34, 0.2, -0.58), (0.1, 0.12, 0.04), M["Gold"])


def build_torch(M):
    box("Bracket", (0, 0.02, 0.16), (0.26, 0.1, 0.3), M["IronDark"], bevel=0.02)
    box("BracketLip", (0, 0.1, -0.02), (0.3, 0.06, 0.06), M["IronDark"], bevel=0.015)
    cyl("Stick", (0, 0.42, 0.02), 0.055, 0.7, M["Wood"], axis="y", vertices=8, rx=math.radians(10))
    cyl("Wrap", (0, 0.7, -0.03), 0.095, 0.22, M["Rope"], axis="y", vertices=10, rx=math.radians(10))
    sphere("FlameOuter", (0, 0.96, -0.06), 0.2, M["Flame"], scale=(0.85, 1.55, 0.85), seg=14, rings=10)
    sphere("FlameInner", (0, 0.98, -0.07), 0.12, M["FlameCore"], scale=(0.8, 1.7, 0.8), seg=12, rings=8)
    sphere("Ember", (0.14, 0.86, -0.02), 0.05, M["FlameCore"])


def build_cave_post(M):
    cyl("Post", (0, 1.15, 0), 0.14, 2.3, M["WoodDark"], vertices=10, bevel=0.02)
    cyl("PostCap", (0, 2.34, 0), 0.18, 0.12, M["IronDark"], vertices=10)
    torus("Ring", (0, 1.6, 0), 0.17, 0.035, M["IronDark"], axis="y", major_seg=14, minor_seg=6)
    box("Arm", (0.34, 1.98, 0), (0.72, 0.1, 0.1), M["Wood"], bevel=0.02)
    box("ArmBrace", (0.18, 1.78, 0), (0.08, 0.46, 0.08), M["WoodDark"], rz=math.radians(-38), bevel=0.015)
    cyl("Chain", (0.62, 1.76, 0), 0.022, 0.36, M["IronDark"], axis="y", vertices=6)
    cyl("LampCap", (0.62, 1.54, 0), 0.14, 0.08, M["IronDark"], vertices=10, r2=0.06)
    cyl("LampGlass", (0.62, 1.38, 0), 0.11, 0.24, M["GlowWarm"], vertices=8, r2=0.13)
    cyl("LampBase", (0.62, 1.25, 0), 0.13, 0.05, M["IronDark"], vertices=8)


BUILDERS = {
    "mine-cart": build_mine_cart,
    "rail-segment": build_rail_segment,
    "pickaxe": build_pickaxe,
    "ore-vein-crystal": build_ore_vein_crystal,
    "ore-vein-gold": build_ore_vein_gold,
    "ore-vein-lava": build_ore_vein_lava,
    "support-frame": build_support_frame,
    "lantern": build_lantern,
    "crate": build_crate,
    "barrel": build_barrel,
    "miner": build_miner,
    "crystal-cluster": build_crystal_cluster,
    "stalagmite": build_stalagmite,
    "rock-a": build_rock_a,
    "rock-b": build_rock_b,
    "ladder": build_ladder,
    "signpost": build_signpost,
    "track-stop": build_track_stop,
    "lift": build_lift,
    "gold-pile": build_gold_pile,
    "torch": build_torch,
    "cave-post": build_cave_post,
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
    print("[idle-mine3d-blender] " + json.dumps({"built": built}, ensure_ascii=False))


if __name__ == "__main__":
    main()