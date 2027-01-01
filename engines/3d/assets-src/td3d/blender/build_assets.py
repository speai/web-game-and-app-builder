#!/usr/bin/env python3
"""td3d（立体塔防 · Tower Defense 3D）原创 Blender 资产：3 主题浮岛环境 + 5 塔 + 8 怪（共 16 个 GLB）。
用法：blender -b --factory-startup --python assets-src/td3d/blender/build_assets.py -- --out-dir assets-src/td3d/blender [--only env-grass,tower-arrow]
坐标约定：three (x, y-up, z) → Blender (x, -z, y)。网格世界：13 列 × 9 行，格子中心 (col-6, 0, row-4)，浮岛顶面 y≈-0.03。
"""
import argparse
import json
import math
import os
import random

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = HERE
ONLY = []

R90 = math.radians(90)
R180 = math.radians(180)
R45 = math.radians(45)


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


def mat(name, base="#ffffff", metallic=0.0, roughness=0.55, emit=None, emit_strength=0.0, coat=0.0, alpha=1.0):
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
    if alpha < 1.0:
        _set(bsdf, "Alpha", alpha)
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            pass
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


def box(name, pos, size, material, bevel=0.0, rx=0.0, ry=0.0, rz=0.0):
    loc = (pos[0], -pos[2], pos[1])
    rot = (rx, -rz, ry)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(name, material, bevel=bevel)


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


def sphere(name, pos, radius, material, scale=(1, 1, 1), seg=14, rings=9):
    loc = (pos[0], -pos[2], pos[1])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=radius, location=loc)
    o = bpy.context.active_object
    o.scale = (scale[0], scale[2], scale[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(name, material, smooth=True)


def ico(name, pos, radius, material, scale=(1, 1, 1), sub=1, smooth=False, rx=0.0, ry=0.0, rz=0.0):
    loc = (pos[0], -pos[2], pos[1])
    rot = (rx, -rz, ry)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (scale[0], scale[2], scale[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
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


def crystal(name, pos, radius, height, material, sides=6, rx=0.0, ry=0.0, rz=0.0, waist=0.3):
    """双锥水晶/宝石：返回父空节点，两颗锥体作为子节点（方便挂到 TdHead / 整体旋转）。"""
    top_h = height * (1.0 - waist)
    bot_h = height * waist

    def tilt(d):
        # 竖直轴向量 (0, d, 0) 依次绕 X(rx)、Z(rz) 旋转（ry 不改变竖直方向）
        y1 = d * math.cos(rx)
        z1 = d * math.sin(rx)
        x2 = -y1 * math.sin(rz)
        y2 = y1 * math.cos(rz)
        return x2, y2, z1

    root = empty(name, pos)
    ox, oy, oz = tilt(top_h * 0.5)
    top = cyl(name + "_top", (pos[0] + ox, pos[1] + oy, pos[2] + oz), radius, top_h, material, vertices=sides, smooth=False, rx=rx, ry=ry, rz=rz, r2=0.02)
    top.parent = root
    ox2, oy2, oz2 = tilt(-bot_h * 0.5)
    bot = cyl(name + "_bot", (pos[0] + ox2, pos[1] + oy2, pos[2] + oz2), 0.02, bot_h, material, vertices=sides, smooth=False, rx=rx, ry=ry, rz=rz, r2=radius)
    bot.parent = root
    return root


def merge_by_material_name(prefix):
    """不合并（保留节点名），由 app 运行时合并/实例化。这里仅用于设置节点前缀。"""
    pass


def parent_to(child, parent):
    child.parent = parent


def empty(name, pos):
    loc = (pos[0], -pos[2], pos[1])
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = loc
    return o


# ===========================================================================
# 通用部件
# ===========================================================================
def eye_pair(prefix, x, y, z, gap, r, look_z, m_white, m_pupil, m_glint, m_brow=None, tilt=0.0):
    for i, s in enumerate((-1, 1)):
        ex = x + s * gap
        sphere(f"{prefix}_eyeW{i}", (ex, y, z), r, m_white, scale=(0.9, 1.05, 0.62), seg=12, rings=8)
        sphere(f"{prefix}_eyeP{i}", (ex + s * gap * 0.08, y - r * 0.06, z + look_z * r * 0.55), r * 0.52, m_pupil, scale=(0.92, 1.0, 0.6), seg=10, rings=6)
        sphere(f"{prefix}_eyeG{i}", (ex + s * gap * 0.14, y + r * 0.26, z + look_z * r * 0.86), r * 0.17, m_glint, seg=8, rings=5)
        if m_brow is not None:
            box(f"{prefix}_brow{i}", (ex, y + r * 1.05, z + look_z * r * 0.45), (r * 1.35, r * 0.32, r * 0.42), m_brow, bevel=r * 0.1, rz=s * tilt)


def tree(prefix, x, z, base_y, height, trunk_m, leaf_m, leaf_m2=None, r=0.42, layers=3):
    cyl(f"{prefix}_trunk", (x, base_y + height * 0.32, z), 0.11 + height * 0.025, height * 0.64, trunk_m, vertices=9, smooth=True, r2=0.7)
    for i in range(layers):
        t = i / max(1, layers - 1)
        rr = r * (1.0 - 0.42 * t)
        yy = base_y + height * (0.58 + 0.3 * t)
        m = leaf_m if i % 2 == 0 else (leaf_m2 or leaf_m)
        cyl(f"{prefix}_leaf{i}", (x, yy, z), rr, height * 0.36, m, vertices=9, smooth=True, r2=0.03)
        if leaf_m2 is not None:
            cyl(f"{prefix}_leafS{i}", (x, yy + height * 0.09, z), rr * 0.72, height * 0.2, leaf_m2, vertices=9, smooth=True, r2=0.02)


def rock_cluster(prefix, x, z, base_y, s, m1, m2, rng, n=3):
    for i in range(n):
        ox = (rng.random() - 0.5) * s * 0.9
        oz = (rng.random() - 0.5) * s * 0.9
        rr = s * (0.3 + rng.random() * 0.28)
        ico(f"{prefix}_{i}", (x + ox, base_y + rr * 0.55, z + oz), rr, m1 if i % 2 == 0 else m2, scale=(1.15, 0.8, 1.0), sub=1, smooth=False, ry=rng.random() * 3.1, rx=rng.random() * 0.5)


def portal(prefix, x, z, stone_m, glow_m, trim_m, crystal_m, base_y=0.0):
    # 两根柱子 + 顶部半环拱门（位于 x-y 平面，怪沿 x 方向穿过）
    for i, sx in enumerate((-1, 1)):
        cyl(f"{prefix}_pillar{i}", (x + sx * 0.5, base_y + 0.48, z), 0.12, 0.96, stone_m, vertices=10, smooth=True, bevel=0.015, r2=0.82)
        cyl(f"{prefix}_pillarCap{i}", (x + sx * 0.5, base_y + 0.99, z), 0.16, 0.1, trim_m, vertices=10, smooth=True)
        box(f"{prefix}_pillarBase{i}", (x + sx * 0.5, base_y + 0.06, z), (0.42, 0.14, 0.42), stone_m, bevel=0.04)
    torus(f"{prefix}_arch", (x, base_y + 1.02, z), 0.5, 0.085, stone_m, axis="z", major_seg=18, minor_seg=8)
    torus(f"{prefix}_archGlow", (x, base_y + 1.02, z), 0.5, 0.03, glow_m, axis="z", major_seg=18, minor_seg=6)
    crystal(f"{prefix}_gem", (x, base_y + 1.44, z), 0.13, 0.34, crystal_m, sides=6)
    sphere(f"{prefix}_orb", (x, base_y + 0.52, z), 0.12, glow_m, scale=(1, 1, 0.55), seg=10, rings=7)


def goal_shrine(prefix, x, z, stone_m, crystal_m, glow_m, trim_m, base_y=0.0):
    cyl(f"{prefix}_p0", (x, base_y + 0.08, z), 0.44, 0.16, stone_m, vertices=14, smooth=True, bevel=0.03)
    cyl(f"{prefix}_p1", (x, base_y + 0.22, z), 0.32, 0.14, trim_m, vertices=12, smooth=True, bevel=0.02)
    torus(f"{prefix}_ringOuter", (x, base_y + 0.46, z), 0.42, 0.045, glow_m, major_seg=20, minor_seg=6)
    torus(f"{prefix}_ringInner", (x, base_y + 0.72, z), 0.3, 0.035, trim_m, major_seg=18, minor_seg=6, ry=0.35)
    crystal(f"{prefix}_core", (x, base_y + 0.86, z), 0.27, 1.05, crystal_m, sides=6)
    crystal(f"{prefix}_sideA", (x - 0.34, base_y + 0.5, z + 0.12), 0.1, 0.42, crystal_m, sides=5, rz=0.25)
    crystal(f"{prefix}_sideB", (x + 0.3, base_y + 0.46, z - 0.14), 0.09, 0.36, crystal_m, sides=5, rz=-0.3)
    sphere(f"{prefix}_glow", (x, base_y + 0.86, z), 0.2, glow_m, scale=(1, 1, 1), seg=10, rings=7)


# ===========================================================================
# 三主题浮岛环境
# ===========================================================================
def build_env(theme):
    random.seed({"grass": 20262001, "snow": 20262002, "lava": 20262003}[theme])
    rng = random.Random({"grass": 771, "snow": 772, "lava": 773}[theme])
    clear()
    P = theme.upper().title()
    if theme == "grass":
        m = {
            "top": mat("EnvGrassTop", "#4f9a35", 0.0, 0.88),
            "top2": mat("EnvGrassTopLight", "#6fbd4a", 0.0, 0.85),
            "rim": mat("EnvGrassRim", "#7b5633", 0.0, 0.82),
            "rock1": mat("EnvGrassRockA", "#6b4d33", 0.0, 0.88),
            "rock2": mat("EnvGrassRockB", "#4c3625", 0.0, 0.92),
            "rock3": mat("EnvGrassRockC", "#37271c", 0.0, 0.95),
            "trunk": mat("EnvGrassTrunk", "#6c4425", 0.0, 0.78),
            "leafA": mat("EnvGrassLeafA", "#2c8a3c", 0.0, 0.72),
            "leafB": mat("EnvGrassLeafB", "#5cc456", 0.0, 0.68),
            "bush": mat("EnvGrassBush", "#3f9b45", 0.0, 0.8),
            "flowerA": mat("EnvGrassFlowerY", "#ffd447", 0.0, 0.5, emit="#ffc93a", emit_strength=0.25),
            "flowerB": mat("EnvGrassFlowerP", "#ff86ac", 0.0, 0.5),
            "flowerC": mat("EnvGrassFlowerW", "#fff7e0", 0.0, 0.5),
            "stone": mat("EnvGrassArchStone", "#d6cfb8", 0.0, 0.7),
            "glow": mat("EnvGrassGlow", "#2fe0a2", 0.1, 0.3, emit="#2fe0a2", emit_strength=3.2),
            "crystal": mat("EnvGrassCrystal", "#49d6ff", 0.15, 0.16, emit="#3fd0ff", emit_strength=2.6, coat=0.4),
            "trim": mat("EnvGrassTrim", "#ecc468", 0.85, 0.28, coat=0.2),
            "water": mat("EnvGrassWater", "#3fb6d9", 0.0, 0.15, emit="#2a9fc4", emit_strength=0.3, coat=0.6),
        }
        tree_cols = (m["leafA"], m["leafB"])
    elif theme == "snow":
        m = {
            "top": mat("EnvSnowTop", "#d7e8f5", 0.0, 0.72),
            "top2": mat("EnvSnowTopLight", "#f0f8ff", 0.0, 0.62),
            "rim": mat("EnvSnowRim", "#8a9db9", 0.0, 0.68),
            "rock1": mat("EnvSnowRockA", "#667b9b", 0.0, 0.82),
            "rock2": mat("EnvSnowRockB", "#4a5d7b", 0.0, 0.86),
            "rock3": mat("EnvSnowRockC", "#364763", 0.0, 0.9),
            "trunk": mat("EnvSnowTrunk", "#5c4a48", 0.0, 0.85),
            "leafA": mat("EnvSnowPineA", "#1f655f", 0.0, 0.78),
            "leafB": mat("EnvSnowPineB", "#2f847c", 0.0, 0.74),
            "snowCap": mat("EnvSnowCap", "#f6fbff", 0.0, 0.55, emit="#cfe8ff", emit_strength=0.12),
            "bush": mat("EnvSnowBush", "#3e7e8a", 0.0, 0.82),
            "iceA": mat("EnvSnowIceA", "#9fe4ff", 0.1, 0.12, emit="#7ad6ff", emit_strength=1.7, coat=0.5),
            "iceB": mat("EnvSnowIceB", "#c9f2ff", 0.1, 0.1, emit="#a5e6ff", emit_strength=1.3, coat=0.5),
            "stone": mat("EnvSnowArchStone", "#c9d5e6", 0.0, 0.62),
            "glow": mat("EnvSnowGlow", "#7fe2ff", 0.1, 0.3, emit="#7fe2ff", emit_strength=3.2),
            "crystal": mat("EnvSnowCrystal", "#5ed4ff", 0.15, 0.14, emit="#5ed4ff", emit_strength=2.8, coat=0.4),
            "trim": mat("EnvSnowTrim", "#dfe9f5", 0.7, 0.25),
            "water": mat("EnvSnowHidden", "#bfe8ff", 0.0, 0.2, emit="#8fd8ff", emit_strength=0.4),
        }
        tree_cols = (m["leafA"], m["snowCap"])
    else:
        m = {
            "top": mat("EnvLavaTop", "#3a2a2e", 0.0, 0.92),
            "top2": mat("EnvLavaTopLight", "#4e3532", 0.0, 0.9),
            "rim": mat("EnvLavaRim", "#4a211c", 0.0, 0.86),
            "rock1": mat("EnvLavaRockA", "#2f1e1f", 0.0, 0.88),
            "rock2": mat("EnvLavaRockB", "#241718", 0.0, 0.92),
            "rock3": mat("EnvLavaRockC", "#1a1112", 0.0, 0.95),
            "trunk": mat("EnvLavaTrunk", "#2a1b1d", 0.0, 0.85),
            "leafA": mat("EnvLavaCrownA", "#ff6a2a", 0.0, 0.5, emit="#ff5a1a", emit_strength=0.9),
            "leafB": mat("EnvLavaCrownB", "#ffb13a", 0.0, 0.45, emit="#ff9a2a", emit_strength=0.8),
            "bush": mat("EnvLavaBush", "#5a2a22", 0.0, 0.86),
            "obsidian": mat("EnvLavaObsidian", "#241a2e", 0.35, 0.14, coat=0.5),
            "ember": mat("EnvLavaEmber", "#ff8a2a", 0.0, 0.4, emit="#ff7a1f", emit_strength=2.0),
            "stone": mat("EnvLavaArchStone", "#3a2b35", 0.1, 0.7),
            "glow": mat("EnvLavaGlow", "#ff8a2a", 0.1, 0.3, emit="#ff7a1f", emit_strength=3.4),
            "crystal": mat("EnvLavaCrystal", "#ff5b2e", 0.15, 0.16, emit="#ff5a1f", emit_strength=3.2, coat=0.4),
            "trim": mat("EnvLavaTrim", "#6b4a3a", 0.8, 0.32),
            "lava": mat("EnvLavaPool", "#ff7a1f", 0.0, 0.35, emit="#ff6a12", emit_strength=2.6),
        }
        tree_cols = (m["leafA"], m["leafB"])

    # ---- 浮岛底座 ----
    box(f"{P}_Top", (0, -0.28, 0), (14.5, 0.5, 10.5), m["top"], bevel=0.3)
    box(f"{P}_Rim", (0, -0.63, 0), (13.7, 0.3, 9.7), m["rim"], bevel=0.32)
    box(f"{P}_RockA", (0, -1.08, 0), (11.8, 0.7, 7.8), m["rock1"], bevel=0.42)
    box(f"{P}_RockB", (0, -1.64, 0), (8.6, 0.62, 5.5), m["rock2"], bevel=0.4)
    box(f"{P}_RockC", (0, -2.12, 0), (4.8, 0.5, 3.1), m["rock3"], bevel=0.34)
    # 底部垂挂岩锥 + 侧边小浮岩
    drops = [(-4.6, 0.8, 1.5, 0.85), (-1.8, -1.2, 1.8, 1.0), (1.6, 1.0, 1.6, 0.9), (4.4, -0.6, 1.3, 0.75), (0.2, -0.1, 2.3, 1.15), (-5.6, -0.4, 1.0, 0.6), (5.5, 0.5, 1.1, 0.62)]
    for i, (dx, dz, depth, rad) in enumerate(drops):
        cyl(f"{P}_Drop{i}", (dx, -2.25 - depth * 0.35, dz), rad, depth, m["rock2"] if i % 2 == 0 else m["rock3"], vertices=7, smooth=False, r2=0.03, rx=R180)
    for i, (sx, sz, sy, rad) in enumerate([(-7.5, 3.4, -1.1, 0.5), (7.4, -3.6, -1.25, 0.56), (-6.9, -4.4, -1.6, 0.42), (6.8, 4.5, -1.5, 0.46)]):
        ico(f"{P}_Islet{i}", (sx, sy, sz), rad, m["rock2"], scale=(1.3, 0.75, 1.0), sub=1, smooth=False)
        ico(f"{P}_IsletCap{i}", (sx, sy + rad * 0.55, sz), rad * 0.82, m["top"], scale=(1.25, 0.38, 0.95), sub=1, smooth=True)

    # ---- 周界装饰（只放在网格外的 0.75m 边带中） ----
    def edge_points():
        pts = []
        for x in [-6.95, -5.2, -3.4, -1.7, 0.0, 1.7, 3.4, 5.2, 6.95]:
            for z in (-4.92, 4.92):
                pts.append((x + (rng.random() - 0.5) * 0.45, z + (rng.random() - 0.5) * 0.22))
        for z in [-3.3, -1.7, 0.0, 1.7, 3.3]:
            for x in (-6.94, 6.94):
                pts.append((x + (rng.random() - 0.5) * 0.22, z + (rng.random() - 0.5) * 0.4))
        return pts

    def far_from_gates(x, z):
        return math.hypot(x + 6.0, z + 4.0) > 1.55 and math.hypot(x - 6.0, z - 4.0) > 1.55

    pts = [p for p in edge_points() if far_from_gates(p[0], p[1])]
    rng.shuffle(pts)

    if theme == "grass":
        for i, (x, z) in enumerate(pts[:12]):
            h = 1.15 + rng.random() * 0.75
            tree(f"{P}_Tree{i}", x, z, -0.02, h, m["trunk"], tree_cols[0], tree_cols[1], r=0.36 + rng.random() * 0.16)
        for i, (x, z) in enumerate(pts[12:22]):
            rock_cluster(f"{P}_RockC{i}", x, z, -0.02, 0.55 + rng.random() * 0.3, m["rock1"], m["rim"], rng, n=2)
        # 花丛 / 灌木 / 小水池
        for i in range(16):
            if i % 2 == 0:
                x = rng.choice((-6.95, 6.95)) + rng.uniform(-0.1, 0.1)
                z = rng.uniform(-4.8, 4.8)
            else:
                x = rng.uniform(-6.4, 6.4)
                z = rng.choice((-4.92, 4.92)) + rng.uniform(-0.08, 0.08)
            if not far_from_gates(x, z):
                continue
            sphere(f"{P}_Bush{i}", (x, 0.12, z), 0.24, m["bush"], scale=(1.25, 0.8, 1.0), seg=10, rings=7)
            for k in range(3):
                fx, fz = x + (rng.random() - 0.5) * 0.45, z + (rng.random() - 0.5) * 0.45
                cyl(f"{P}_FlowerS{i}_{k}", (fx, 0.12, fz), 0.018, 0.22, m["leafB"], vertices=5, smooth=False)
                sphere(f"{P}_Flower{i}_{k}", (fx, 0.25, fz), 0.075, (m["flowerA"], m["flowerB"], m["flowerC"])[k % 3], scale=(1, 0.6, 1), seg=8, rings=5)
        # 左前缘小水池
        cyl(f"{P}_Pond", (4.9, 0.015, 4.86), 0.42, 0.05, m["water"], vertices=14, smooth=True)
        torus(f"{P}_PondRim", (4.9, 0.03, 4.86), 0.44, 0.055, m["stone"], major_seg=16, minor_seg=6)
    elif theme == "snow":
        for i, (x, z) in enumerate(pts[:13]):
            h = 1.2 + rng.random() * 0.85
            tree(f"{P}_Pine{i}", x, z, -0.02, h, m["trunk"], tree_cols[0], tree_cols[1], r=0.32 + rng.random() * 0.14, layers=4)
        for i, (x, z) in enumerate(pts[13:22]):
            rock_cluster(f"{P}_SnowRock{i}", x, z, -0.02, 0.5 + rng.random() * 0.3, m["rock1"], m["rock2"], rng, n=2)
            sphere(f"{P}_SnowCap{i}", (x, 0.24, z), 0.24, m["snowCap"], scale=(1.2, 0.42, 0.95), seg=10, rings=6)
        for i, (x, z) in enumerate(pts[22:27]):
            crystal(f"{P}_IceSpire{i}", (x, 0.06, z), 0.14 + rng.random() * 0.07, 0.7 + rng.random() * 0.55, m["iceA"] if i % 2 == 0 else m["iceB"], sides=5, rz=(rng.random() - 0.5) * 0.3)
            crystal(f"{P}_IceShardA{i}", (x + 0.22, 0.02, z - 0.1), 0.075, 0.36, m["iceB"], sides=5, rz=0.35)
            crystal(f"{P}_IceShardB{i}", (x - 0.2, 0.02, z + 0.08), 0.07, 0.32, m["iceA"], sides=5, rz=-0.35)
        # 冰湖
        cyl(f"{P}_IcePond", (4.85, 0.015, 4.86), 0.44, 0.05, m["water"], vertices=14, smooth=True)
        torus(f"{P}_IcePondRim", (4.85, 0.035, 4.86), 0.46, 0.055, m["iceB"], major_seg=16, minor_seg=6)
    else:
        for i, (x, z) in enumerate(pts[:10]):
            h = 1.0 + rng.random() * 0.7
            tree(f"{P}_CharTree{i}", x, z, -0.02, h, m["trunk"], tree_cols[0], tree_cols[1], r=0.3 + rng.random() * 0.12)
        for i, (x, z) in enumerate(pts[10:18]):
            crystal(f"{P}_Obsidian{i}", (x, 0.05, z), 0.16 + rng.random() * 0.08, 0.65 + rng.random() * 0.65, m["obsidian"], sides=5, rz=(rng.random() - 0.5) * 0.35)
            crystal(f"{P}_ObsidianB{i}", (x + 0.24, 0.02, z - 0.1), 0.08, 0.38, m["obsidian"], sides=5, rz=0.4)
        for i, (x, z) in enumerate(pts[18:22]):
            rock_cluster(f"{P}_LavaRock{i}", x, z, -0.02, 0.5, m["rock1"], m["rock2"], rng, n=2)
            sphere(f"{P}_Ember{i}", (x, 0.16, z), 0.07, m["ember"], scale=(1, 0.8, 1), seg=8, rings=5)
        # 熔岩池
        cyl(f"{P}_LavaPool", (4.85, 0.015, 4.86), 0.46, 0.05, m["lava"], vertices=14, smooth=True)
        torus(f"{P}_LavaPoolRim", (4.85, 0.035, 4.86), 0.48, 0.065, m["obsidian"], major_seg=16, minor_seg=6)
        # 边带熔岩裂缝细条
        for i, (x, z, w) in enumerate([(-3.6, -4.9, 1.1), (2.2, 4.9, 1.3), (-6.94, 1.2, 1.0), (6.94, -1.4, 1.1)]):
            box(f"{P}_Crack{i}", (x, 0.012, z), (w, 0.03, 0.09) if abs(x) < 6.5 else (0.09, 0.03, w), m["ember"], rz=0.25 if i == 0 else 0.0)

    # ---- 出生传送门 & 终点水晶 ----
    portal(f"{P}_Portal", -6.0, -4.0, m["stone"], m["glow"], m["trim"], m["crystal"])
    goal_shrine(f"{P}_Goal", 6.0, 4.0, m["stone"], m["crystal"], m["glow"], m["trim"])

    return save(f"env-{theme}")


# ===========================================================================
# 5 座防御塔（根在格子中心 y=0，高度约 1.1~1.35；炮塔头部节点 TdHead 可旋转）
# ===========================================================================
def tower_base(prefix, m_stone, m_trim, r=0.36):
    cyl(f"{prefix}_Base0", (0, 0.07, 0), r, 0.14, m_stone, vertices=12, smooth=True, bevel=0.025)
    cyl(f"{prefix}_Base1", (0, 0.18, 0), r * 0.8, 0.1, m_trim, vertices=12, smooth=True, bevel=0.02)
    torus(f"{prefix}_BaseRing", (0, 0.075, 0), r * 0.93, 0.035, m_trim, major_seg=18, minor_seg=6)


def build_tower_arrow():
    clear()
    stone = mat("TowerArrowStone", "#e3dcc8", 0.0, 0.62)
    trim = mat("TowerArrowGold", "#f0c465", 0.85, 0.26, coat=0.2)
    wood = mat("TowerArrowWood", "#8a5a34", 0.0, 0.55)
    teal = mat("TowerArrowTeal", "#1d8fa8", 0.0, 0.42)
    tealD = mat("TowerArrowTealDark", "#125b72", 0.0, 0.5)
    glow = mat("TowerArrowGlow", "#5ff0ff", 0.1, 0.25, emit="#4fe8ff", emit_strength=3.0)
    crystalM = mat("TowerArrowCrystal", "#62dcff", 0.1, 0.14, emit="#4fd4ff", emit_strength=2.4, coat=0.5)
    tower_base("TowerArrow", stone, trim, 0.36)
    # 塔身木柱 + 四角立柱 + 平台
    cyl("TowerArrow_Body", (0, 0.56, 0), 0.2, 0.72, wood, vertices=10, smooth=True, r2=0.82)
    for i, (sx, sz) in enumerate([(-0.25, -0.25), (0.25, -0.25), (-0.25, 0.25), (0.25, 0.25)]):
        cyl(f"TowerArrow_Post{i}", (sx, 0.58, sz), 0.055, 0.78, tealD, vertices=8, smooth=True)
    cyl("TowerArrow_Deck", (0, 0.97, 0), 0.36, 0.1, wood, vertices=12, smooth=True, bevel=0.02)
    torus("TowerArrow_DeckRing", (0, 1.02, 0), 0.34, 0.04, trim, major_seg=18, minor_seg=6)
    # 旗帜
    box("TowerArrow_Banner", (0.27, 0.62, 0.02), (0.03, 0.48, 0.26), teal, bevel=0.01)
    box("TowerArrow_BannerTip", (0.27, 0.36, 0.02), (0.03, 0.08, 0.26), trim, rz=0.0)
    # 可旋转头部：弩炮
    head = empty("TdHead", (0, 1.06, 0))
    parts = []
    parts.append(box("TowerArrow_HeadBase", (0, 0.08, 0), (0.42, 0.12, 0.34), tealD, bevel=0.03))
    parts.append(cyl("TowerArrow_Pivot", (0, 0.2, 0), 0.11, 0.18, trim, vertices=10, smooth=True))
    # 弩臂（沿 x 轴）
    parts.append(box("TowerArrow_Stock", (0, 0.25, 0.02), (0.12, 0.1, 0.62), wood, bevel=0.02))
    parts.append(box("TowerArrow_BowL", (-0.28, 0.27, -0.06), (0.36, 0.055, 0.09), teal, bevel=0.02, rz=0.22))
    parts.append(box("TowerArrow_BowR", (0.28, 0.27, -0.06), (0.36, 0.055, 0.09), teal, bevel=0.02, rz=-0.22))
    parts.append(cyl("TowerArrow_Bolt", (0, 0.3, 0.14), 0.035, 0.5, glow, axis="z", vertices=8, smooth=True))
    parts.append(sphere("TowerArrow_Tip", (0, 0.3, 0.42), 0.06, glow, scale=(1, 1, 1.3), seg=10, rings=7))
    parts.append(crystal("TowerArrow_Gem", (0, 0.32, -0.2), 0.085, 0.3, crystalM, sides=5))
    for p in parts:
        p.parent = head
    return save("tower-arrow")


def build_tower_cannon():
    clear()
    stone = mat("TowerCannonStone", "#8b8f99", 0.0, 0.78)
    iron = mat("TowerCannonIron", "#3b404c", 0.75, 0.42)
    bronze = mat("TowerCannonBronze", "#c7833c", 0.85, 0.32, coat=0.2)
    bronzeD = mat("TowerCannonBronzeDark", "#8a5a28", 0.8, 0.42)
    ember = mat("TowerCannonEmber", "#ff8a2a", 0.0, 0.4, emit="#ff7a1a", emit_strength=3.0)
    red = mat("TowerCannonRed", "#a8322a", 0.0, 0.55)
    tower_base("TowerCannon", stone, bronze, 0.4)
    # 加固掩体
    cyl("TowerCannon_Body", (0, 0.38, 0), 0.33, 0.36, iron, vertices=12, smooth=True, bevel=0.03)
    for i in range(6):
        a = i * math.pi / 3 + 0.26
        box(f"TowerCannon_Buttress{i}", (math.sin(a) * 0.34, 0.27, math.cos(a) * 0.34), (0.16, 0.3, 0.18), stone, bevel=0.035, ry=a)
    box("TowerCannon_FrontPlate", (0, 0.42, 0.31), (0.42, 0.3, 0.08), bronzeD, bevel=0.03)
    # 可旋转炮头：粗短臼炮，炮口朝 +z 斜上
    head = empty("TdHead", (0, 0.58, 0))
    parts = []
    parts.append(cyl("TowerCannon_TurretBase", (0, 0.02, 0), 0.26, 0.16, stone, vertices=12, smooth=True, bevel=0.025))
    parts.append(torus("TowerCannon_TurretRing", (0, 0.1, 0), 0.24, 0.045, bronze, major_seg=18, minor_seg=6))
    parts.append(box("TowerCannon_Mantlet", (0, 0.2, 0.14), (0.44, 0.3, 0.14), bronze, bevel=0.04, rx=-0.35))
    # 炮管（轴 z，略上仰）
    parts.append(cyl("TowerCannon_Barrel", (0, 0.36, 0.24), 0.16, 0.66, iron, axis="z", vertices=12, smooth=True, rx=0.5))
    parts.append(cyl("TowerCannon_BarrelBandA", (0, 0.39, 0.12), 0.185, 0.09, bronze, axis="z", vertices=12, smooth=True, rx=0.5))
    parts.append(torus("TowerCannon_MuzzleRing", (0, 0.53, 0.54), 0.17, 0.045, bronze, axis="x", major_seg=16, minor_seg=6, rx=0.5))
    parts.append(sphere("TowerCannon_MuzzleGlow", (0, 0.525, 0.53), 0.13, ember, scale=(1, 1, 0.5), seg=10, rings=7))
    parts.append(sphere("TowerCannon_Bomb", (-0.27, 0.16, -0.08), 0.12, iron, seg=10, rings=7))
    parts.append(sphere("TowerCannon_Bomb2", (0.26, 0.15, -0.12), 0.105, iron, seg=10, rings=7))
    parts.append(torus("TowerCannon_SideWheelL", (-0.3, 0.12, 0.0), 0.13, 0.04, bronzeD, axis="x", major_seg=14, minor_seg=6))
    parts.append(torus("TowerCannon_SideWheelR", (0.3, 0.12, 0.0), 0.13, 0.04, bronzeD, axis="x", major_seg=14, minor_seg=6))
    parts.append(box("TowerCannon_Stripe", (0, 0.05, 0.28), (0.3, 0.07, 0.03), red))
    for p in parts:
        p.parent = head
    return save("tower-cannon")


def build_tower_frost():
    clear()
    ice = mat("TowerFrostIce", "#bfeaff", 0.12, 0.12, emit="#77d4ff", emit_strength=1.5, coat=0.55)
    iceD = mat("TowerFrostIceDeep", "#4aa7d8", 0.12, 0.2, emit="#2f8fd8", emit_strength=1.0, coat=0.45)
    snow = mat("TowerFrostSnow", "#f6fbff", 0.0, 0.55)
    stone = mat("TowerFrostStone", "#90a6c4", 0.0, 0.68)
    silver = mat("TowerFrostSilver", "#dbe8f5", 0.8, 0.24)
    glow = mat("TowerFrostGlow", "#7fe8ff", 0.1, 0.2, emit="#66dcff", emit_strength=3.6)
    core = mat("TowerFrostCore", "#57d9ff", 0.1, 0.1, emit="#45cfff", emit_strength=3.0, coat=0.5)
    tower_base("TowerFrost", stone, silver, 0.37)
    for i in range(6):
        a = i * math.pi / 3
        crystal(f"TowerFrost_Petal{i}", (math.sin(a) * 0.28, 0.3, math.cos(a) * 0.28), 0.11, 0.48, ice if i % 2 == 0 else iceD, sides=5, rz=a)
    cyl("TowerFrost_Stem", (0, 0.52, 0), 0.17, 0.62, iceD, vertices=8, smooth=True, r2=0.62)
    torus("TowerFrost_Collar", (0, 0.78, 0), 0.2, 0.045, silver, major_seg=18, minor_seg=6)
    # 主晶簇头部
    head = empty("TdHead", (0, 0.86, 0))
    parts = []
    parts.append(crystal("TowerFrost_Main", (0, 0.26, 0), 0.16, 0.68, core, sides=6))
    for i, (sx, sz, h, rz) in enumerate([(-0.2, 0.06, 0.4, 0.35), (0.2, 0.06, 0.4, -0.35), (0.0, -0.2, 0.34, 0.0), (0.0, 0.2, 0.3, 0.0)]):
        parts.append(crystal(f"TowerFrost_Shard{i}", (sx, 0.1, sz), 0.075, h, ice, sides=5, rz=rz))
    parts.append(torus("TowerFrost_Halo", (0, 0.26, 0), 0.3, 0.03, glow, major_seg=20, minor_seg=6, ry=0.32))
    for p in parts:
        p.parent = head
    # 基座积雪
    sphere("TowerFrost_SnowA", (-0.28, 0.12, 0.16), 0.12, snow, scale=(1.3, 0.5, 1.0), seg=10, rings=6)
    sphere("TowerFrost_SnowB", (0.24, 0.12, -0.2), 0.11, snow, scale=(1.3, 0.5, 1.0), seg=10, rings=6)
    return save("tower-frost")


def build_tower_tesla():
    clear()
    stone = mat("TowerTeslaStone", "#4a4f66", 0.0, 0.7)
    copper = mat("TowerTeslaCopper", "#d47a3a", 0.9, 0.26, coat=0.25)
    copperD = mat("TowerTeslaCopperDark", "#8f4c22", 0.85, 0.36)
    iron = mat("TowerTeslaIron", "#343746", 0.7, 0.4)
    glow = mat("TowerTeslaGlow", "#7fe6ff", 0.1, 0.2, emit="#5fe0ff", emit_strength=3.8)
    orb = mat("TowerTeslaOrb", "#8fe9ff", 0.1, 0.08, emit="#5fdcff", emit_strength=3.4, coat=0.5)
    gold = mat("TowerTeslaGold", "#f0c465", 0.85, 0.25)
    tower_base("TowerTesla", stone, gold, 0.38)
    cyl("TowerTesla_Body", (0, 0.46, 0), 0.25, 0.52, iron, vertices=10, smooth=True, r2=0.72)
    for i in range(4):
        torus(f"TowerTesla_Ring{i}", (0, 0.28 + i * 0.16, 0), 0.28 - i * 0.035, 0.05, copper if i % 2 == 0 else copperD, major_seg=18, minor_seg=7)
    for i in range(4):
        a = i * math.pi / 2 + 0.4
        cyl(f"TowerTesla_Strut{i}", (math.sin(a) * 0.3, 0.36, math.cos(a) * 0.3), 0.035, 0.42, glow, vertices=6, smooth=True)
    cyl("TowerTesla_Neck", (0, 0.86, 0), 0.07, 0.34, copper, vertices=8, smooth=True)
    torus("TowerTesla_TopRing", (0, 0.9, 0), 0.17, 0.04, gold, major_seg=16, minor_seg=6)
    head = empty("TdHead", (0, 1.02, 0))
    parts = []
    parts.append(sphere("TowerTesla_Orb", (0, 0.16, 0), 0.17, orb, seg=14, rings=10))
    parts.append(torus("TowerTesla_OrbitA", (0, 0.16, 0), 0.27, 0.025, glow, major_seg=18, minor_seg=6, ry=0.35))
    parts.append(torus("TowerTesla_OrbitB", (0, 0.16, 0), 0.3, 0.022, glow, major_seg=18, minor_seg=6, rx=1.05))
    for i in range(3):
        a = i * 2.094 + 0.5
        parts.append(cyl(f"TowerTesla_Prong{i}", (math.sin(a) * 0.26, 0.1, math.cos(a) * 0.26), 0.03, 0.34, copper, vertices=6, smooth=True, r2=0.6))
        parts.append(sphere(f"TowerTesla_ProngTip{i}", (math.sin(a) * 0.3, 0.3, math.cos(a) * 0.3), 0.045, glow, seg=8, rings=5))
    for p in parts:
        p.parent = head
    return save("tower-tesla")


def build_tower_flame():
    clear()
    stone = mat("TowerFlameStone", "#4a3230", 0.0, 0.85)
    iron = mat("TowerFlameIron", "#2f2a30", 0.75, 0.42)
    ironD = mat("TowerFlameIronDark", "#211c22", 0.7, 0.5)
    brass = mat("TowerFlameBrass", "#c98b3f", 0.85, 0.3, coat=0.2)
    lava = mat("TowerFlameLava", "#ff7a1f", 0.0, 0.35, emit="#ff6a12", emit_strength=3.0)
    flame = mat("TowerFlameFire", "#ffb02e", 0.0, 0.3, emit="#ff8a1a", emit_strength=3.8)
    flameR = mat("TowerFlameFireRed", "#ff4f1f", 0.0, 0.35, emit="#ff3a12", emit_strength=3.2)
    tower_base("TowerFlame", stone, brass, 0.37)
    cyl("TowerFlame_Body", (0, 0.44, 0), 0.26, 0.52, iron, vertices=10, smooth=True, r2=0.8)
    for i in range(4):
        a = i * math.pi / 2 + 0.78
        box(f"TowerFlame_Rib{i}", (math.sin(a) * 0.3, 0.4, math.cos(a) * 0.3), (0.08, 0.52, 0.14), ironD, bevel=0.02, ry=a)
    # 顶部火盆（碗 + 火焰头）
    cyl("TowerFlame_Bowl", (0, 0.78, 0), 0.3, 0.22, ironD, vertices=12, smooth=True, r2=0.9)
    torus("TowerFlame_BowlRim", (0, 0.89, 0), 0.36, 0.05, brass, major_seg=18, minor_seg=6)
    torus("TowerFlame_BowlBand", (0, 0.73, 0), 0.25, 0.035, brass, major_seg=16, minor_seg=6)
    for i in range(3):
        a = i * 2.094 + 0.3
        cyl(f"TowerFlame_Pipe{i}", (math.sin(a) * 0.33, 0.42, math.cos(a) * 0.33), 0.035, 0.46, brass, vertices=7, smooth=True)
    head = empty("TdHead", (0, 0.9, 0))
    parts = []
    parts.append(sphere("TowerFlame_Core", (0, 0.14, 0), 0.16, lava, seg=12, rings=8))
    parts.append(cyl("TowerFlame_FlameA", (0, 0.34, 0), 0.19, 0.42, flame, vertices=8, smooth=True, r2=0.03))
    parts.append(cyl("TowerFlame_FlameB", (0.11, 0.27, 0.06), 0.11, 0.3, flameR, vertices=7, smooth=True, r2=0.02))
    parts.append(cyl("TowerFlame_FlameC", (-0.1, 0.26, -0.07), 0.1, 0.28, flame, vertices=7, smooth=True, r2=0.02))
    for p in parts:
        p.parent = head
    # 熔炉侧炉口
    box("TowerFlame_Stoke", (0, 0.3, 0.3), (0.24, 0.2, 0.08), iron, bevel=0.02)
    sphere("TowerFlame_StokeGlow", (0, 0.31, 0.345), 0.075, lava, scale=(1.2, 0.8, 0.4), seg=8, rings=5)
    return save("tower-flame")


# ===========================================================================
# 8 种敌人（根在 y=0，身体朝 +z；运行时会按速度方向旋转 + 按 scale 缩放）
# ===========================================================================
def enemy_mats(prefix):
    return {
        "white": mat(f"{prefix}EyeWhite", "#ffffff", 0.0, 0.35),
        "pupil": mat(f"{prefix}EyePupil", "#141824", 0.0, 0.25),
        "glint": mat(f"{prefix}EyeGlint", "#eafcff", 0.0, 0.2, emit="#bff4ff", emit_strength=0.8),
        "blush": mat(f"{prefix}Blush", "#ff8fa3", 0.0, 0.7),
    }


def build_enemy_slime():
    clear()
    e = enemy_mats("Slime")
    body = mat("SlimeBody", "#3fd6a4", 0.0, 0.22, emit="#2cc990", emit_strength=0.25, coat=0.5)
    belly = mat("SlimeBelly", "#b6f7de", 0.0, 0.3, coat=0.4)
    leaf = mat("SlimeLeaf", "#2f9a4a", 0.0, 0.6)
    sphere("Slime_Body", (0, 0.34, 0), 0.36, body, scale=(1.08, 0.82, 1.0), seg=18, rings=12)
    sphere("Slime_Belly", (0, 0.26, 0.17), 0.23, belly, scale=(1.05, 0.72, 0.72), seg=14, rings=9)
    sphere("Slime_Drop", (0, 0.64, 0.02), 0.075, body, scale=(0.8, 1.25, 0.8), seg=10, rings=7)
    cyl("Slime_LeafStem", (0.06, 0.7, 0.02), 0.022, 0.14, leaf, vertices=5, smooth=True)
    sphere("Slime_LeafA", (0.13, 0.79, 0.02), 0.09, leaf, scale=(1.0, 0.35, 0.6), seg=8, rings=5, )
    sphere("Slime_LeafB", (-0.01, 0.8, 0.02), 0.08, leaf, scale=(1.0, 0.35, 0.6), seg=8, rings=5)
    eye_pair("Slime", 0, 0.42, 0.31, 0.115, 0.085, 1.0, e["white"], e["pupil"], e["glint"], None)
    sphere("Slime_BlushL", (-0.2, 0.35, 0.28), 0.055, e["blush"], scale=(1.2, 0.6, 0.4), seg=8, rings=5)
    sphere("Slime_BlushR", (0.2, 0.35, 0.28), 0.055, e["blush"], scale=(1.2, 0.6, 0.4), seg=8, rings=5)
    box("Slime_Mouth", (0, 0.33, 0.335), (0.09, 0.035, 0.03), e["pupil"], bevel=0.012)
    return save("enemy-slime")


def build_enemy_runner():
    clear()
    e = enemy_mats("Runner")
    fur = mat("RunnerFur", "#3c63e8", 0.0, 0.55)
    furD = mat("RunnerFurDark", "#22378f", 0.0, 0.62)
    belly = mat("RunnerBelly", "#cfe0ff", 0.0, 0.55)
    glow = mat("RunnerGlow", "#66f0ff", 0.0, 0.3, emit="#55e8ff", emit_strength=1.6)
    sphere("Runner_Body", (0, 0.36, -0.04), 0.26, fur, scale=(0.92, 0.85, 1.3), seg=14, rings=9)
    sphere("Runner_Chest", (0, 0.3, 0.16), 0.18, belly, scale=(0.85, 0.85, 0.9), seg=12, rings=8)
    sphere("Runner_Head", (0, 0.56, 0.24), 0.225, fur, scale=(1.02, 0.95, 1.0), seg=16, rings=10)
    sphere("Runner_Snout", (0, 0.5, 0.44), 0.125, belly, scale=(1.0, 0.78, 1.05), seg=12, rings=8)
    sphere("Runner_Nose", (0, 0.53, 0.55), 0.045, e["pupil"], scale=(1.2, 0.8, 0.8), seg=8, rings=5)
    # 耳朵
    for i, s in enumerate((-1, 1)):
        cyl(f"Runner_Ear{i}", (s * 0.14, 0.77, 0.2), 0.1, 0.3, furD if i == 0 else fur, vertices=6, smooth=False, r2=0.01, rz=s * 0.18, rx=-0.15)
        cyl(f"Runner_EarIn{i}", (s * 0.14, 0.765, 0.235), 0.055, 0.2, glow, vertices=5, smooth=False, r2=0.01, rz=s * 0.18, rx=-0.15)
    # 四肢
    for i, (sx, sz) in enumerate([(-0.16, 0.16), (0.16, 0.16), (-0.16, -0.2), (0.16, -0.2)]):
        cyl(f"Runner_Leg{i}", (sx, 0.11, sz), 0.07, 0.24, fur if i < 2 else furD, vertices=8, smooth=True)
        sphere(f"Runner_Paw{i}", (sx, 0.045, sz + 0.04), 0.085, belly, scale=(1, 0.65, 1.2), seg=8, rings=6)
    # 尾巴
    cyl("Runner_TailA", (0, 0.44, -0.38), 0.085, 0.3, fur, vertices=8, smooth=True, r2=0.6, rx=-0.85)
    sphere("Runner_TailTip", (0, 0.6, -0.52), 0.085, belly, scale=(0.9, 0.9, 1.15), seg=10, rings=7)
    # 眼睛（狼眼锐利）
    eye_pair("Runner", 0, 0.61, 0.43, 0.095, 0.068, 1.0, e["white"], glow, e["glint"], None)
    box("Runner_Brow", (0, 0.69, 0.44), (0.26, 0.035, 0.06), furD, bevel=0.012)
    # 项圈
    torus("Runner_Collar", (0, 0.46, 0.15), 0.17, 0.032, furD, major_seg=16, minor_seg=6, rx=1.05)
    return save("enemy-runner")


def build_enemy_brute():
    clear()
    e = enemy_mats("Brute")
    stone = mat("BruteStone", "#8b8878", 0.0, 0.86)
    stoneD = mat("BruteStoneDark", "#5f5c50", 0.0, 0.9)
    stoneL = mat("BruteStoneLight", "#ada995", 0.0, 0.82)
    moss = mat("BruteMoss", "#4f9a45", 0.0, 0.85)
    amber = mat("BruteAmber", "#ffb53a", 0.0, 0.3, emit="#ff9e1f", emit_strength=2.2)
    sphere("Brute_Torso", (0, 0.42, 0), 0.33, stone, scale=(1.08, 1.0, 0.9), seg=14, rings=9)
    box("Brute_Chest", (0, 0.44, 0.22), (0.38, 0.28, 0.18), stoneL, bevel=0.06)
    ico("Brute_Head", (0, 0.78, 0.07), 0.2, stoneL, scale=(1.0, 0.85, 0.9), sub=1, smooth=False)
    box("Brute_Brow", (0, 0.83, 0.23), (0.3, 0.07, 0.1), stoneD, bevel=0.02)
    eye_pair("Brute", 0, 0.76, 0.24, 0.085, 0.062, 1.0, stoneD, amber, e["glint"], None)
    # 巨臂
    for i, s in enumerate((-1, 1)):
        sphere(f"Brute_Shoulder{i}", (s * 0.38, 0.58, 0), 0.17, stoneD, scale=(1.0, 0.9, 0.95), seg=10, rings=7)
        cyl(f"Brute_Arm{i}", (s * 0.45, 0.38, 0.04), 0.125, 0.44, stone, vertices=8, smooth=False, r2=0.9, rz=s * -0.18)
        ico(f"Brute_Fist{i}", (s * 0.48, 0.14, 0.1), 0.16, stoneD, scale=(1.0, 0.85, 1.0), sub=1, smooth=False)
        sphere(f"Brute_Knee{i}", (s * 0.19, 0.12, 0.02), 0.13, stoneD, scale=(0.95, 0.8, 1.1), seg=8, rings=6)
        box(f"Brute_Foot{i}", (s * 0.2, 0.055, 0.09), (0.22, 0.11, 0.3), stone, bevel=0.04)
    # 苔藓与裂纹微光
    sphere("Brute_MossA", (-0.18, 0.72, 0.02), 0.14, moss, scale=(1.3, 0.4, 1.0), seg=8, rings=5)
    sphere("Brute_MossB", (0.22, 0.3, -0.2), 0.12, moss, scale=(1.1, 0.5, 0.9), seg=8, rings=5)
    sphere("Brute_Core", (0, 0.43, 0.31), 0.065, amber, scale=(1.1, 1.3, 0.5), seg=8, rings=5)
    return save("enemy-brute")


def build_enemy_shield():
    clear()
    e = enemy_mats("Shield")
    steel = mat("ShieldSteel", "#9aa7ba", 0.8, 0.32, coat=0.2)
    steelD = mat("ShieldSteelDark", "#4f5a6e", 0.75, 0.4)
    gold = mat("ShieldGold", "#f0c465", 0.88, 0.26, coat=0.2)
    cloth = mat("ShieldCloth", "#b63a3a", 0.0, 0.7)
    plume = mat("ShieldPlume", "#e8503a", 0.0, 0.6, emit="#ff5a3a", emit_strength=0.25)
    # 圆滚滚的龟壳重甲身躯
    sphere("Shield_Body", (0, 0.36, -0.02), 0.3, steelD, scale=(1.08, 0.95, 0.95), seg=14, rings=9)
    sphere("Shield_Shell", (0, 0.42, -0.12), 0.3, steel, scale=(1.12, 0.92, 0.85), seg=12, rings=8)
    for i in range(3):
        box(f"Shield_ShellBand{i}", (0, 0.42, -0.4 + i * 0.08), (0.5 - i * 0.03, 0.05, 0.04), gold, bevel=0.015)
    # 头盔 + 羽饰
    sphere("Shield_Helm", (0, 0.66, 0.1), 0.21, steel, scale=(1.0, 0.95, 1.0), seg=14, rings=9)
    box("Shield_HelmRidge", (0, 0.84, 0.1), (0.06, 0.07, 0.34), gold, bevel=0.02)
    for i in range(3):
        sphere(f"Shield_Plume{i}", (0, 0.95 + i * 0.055, 0.14 - i * 0.075), 0.065 - i * 0.008, plume, scale=(0.7, 0.9, 1.2), seg=8, rings=5)
    eye_pair("Shield", 0, 0.66, 0.27, 0.085, 0.06, 1.0, steelD, e["glint"], e["glint"], None)
    # 大盾（前方 +z，略倾斜）
    sh = empty("Shield_Shield", (0, 0.4, 0.36))
    parts = []
    parts.append(box("Shield_ShieldFace", (0, 0, 0), (0.5, 0.62, 0.09), steel, bevel=0.05, rx=-0.12))
    parts.append(box("Shield_ShieldBoss", (0, 0.02, 0.06), (0.18, 0.22, 0.06), gold, bevel=0.03, rx=-0.12))
    parts.append(box("Shield_ShieldCrossV", (0, 0.0, 0.055), (0.07, 0.54, 0.04), gold, bevel=0.02, rx=-0.12))
    parts.append(box("Shield_ShieldCrossH", (0, 0.08, 0.055), (0.44, 0.07, 0.04), gold, bevel=0.02, rx=-0.12))
    parts.append(box("Shield_ShieldTrimT", (0, 0.27, 0.02), (0.5, 0.07, 0.1), steelD, bevel=0.03, rx=-0.12))
    for p in parts:
        p.parent = sh
    # 短剑 / 小脚
    box("Shield_Sword", (0.4, 0.34, 0.14), (0.07, 0.5, 0.06), steel, bevel=0.02, rz=0.35)
    box("Shield_SwordHilt", (0.29, 0.56, 0.14), (0.18, 0.06, 0.08), gold, bevel=0.02, rz=0.35)
    for i, s in enumerate((-1, 1)):
        box(f"Shield_Foot{i}", (s * 0.17, 0.07, 0.02), (0.2, 0.14, 0.26), steelD, bevel=0.05)
    box("Shield_Cape", (0, 0.36, -0.32), (0.42, 0.5, 0.05), cloth, bevel=0.02, rx=0.12)
    return save("enemy-shield")


def build_enemy_wisp():
    clear()
    e = enemy_mats("Wisp")
    core = mat("WispCore", "#c8f6ff", 0.0, 0.16, emit="#8feaff", emit_strength=3.4, coat=0.4)
    shell = mat("WispShell", "#58c8ff", 0.0, 0.2, emit="#3fb4ff", emit_strength=1.4, alpha=0.82)
    fin = mat("WispFin", "#a8ecff", 0.0, 0.25, emit="#7fe0ff", emit_strength=1.8, alpha=0.86)
    violet = mat("WispViolet", "#9a7bff", 0.0, 0.25, emit="#7f62ff", emit_strength=1.6, alpha=0.85)
    glow = mat("WispGlow", "#e6fbff", 0.0, 0.2, emit="#c8f4ff", emit_strength=2.6)
    sphere("Wisp_Body", (0, 0.62, 0), 0.27, shell, scale=(1.0, 0.95, 1.0), seg=16, rings=10)
    sphere("Wisp_Core", (0, 0.62, 0.02), 0.15, core, scale=(0.9, 0.95, 0.9), seg=12, rings=8)
    # 头顶小光冠
    for i in range(3):
        a = i * 2.094 + 0.5
        cyl(f"Wisp_Crown{i}", (math.sin(a) * 0.1, 0.93, math.cos(a) * 0.1), 0.045, 0.15, violet, vertices=6, smooth=True, r2=0.01, rz=math.sin(a) * -0.25)
        sphere(f"Wisp_CrownTip{i}", (math.sin(a) * 0.13, 1.02, math.cos(a) * 0.13), 0.03, glow, seg=7, rings=5)
    # 侧翼
    for i, s in enumerate((-1, 1)):
        sphere(f"Wisp_WingA{i}", (s * 0.34, 0.66, -0.02), 0.17, fin, scale=(1.15, 0.35, 0.8), seg=10, rings=6, )
        sphere(f"Wisp_WingB{i}", (s * 0.44, 0.58, -0.08), 0.13, violet, scale=(1.0, 0.32, 0.75), seg=10, rings=6)
    # 尾巴（三滴光尾）
    sphere("Wisp_TailA", (0, 0.4, -0.08), 0.13, shell, scale=(0.85, 0.8, 1.0), seg=10, rings=6)
    sphere("Wisp_TailB", (0, 0.25, -0.1), 0.09, fin, scale=(0.8, 0.8, 1.0), seg=8, rings=5)
    sphere("Wisp_TailC", (0, 0.13, -0.11), 0.055, violet, scale=(0.75, 0.8, 1.0), seg=8, rings=5)
    # 大眼睛（发光）
    for i, s in enumerate((-1, 1)):
        sphere(f"Wisp_Eye{i}", (s * 0.095, 0.65, 0.235), 0.062, glow, scale=(0.95, 1.15, 0.55), seg=10, rings=7)
        sphere(f"Wisp_Pupil{i}", (s * 0.09, 0.65, 0.275), 0.03, violet, scale=(0.9, 1.1, 0.5), seg=8, rings=5)
    return save("enemy-wisp")


def build_enemy_splitter():
    clear()
    e = enemy_mats("Splitter")
    jelly = mat("SplitterJelly", "#b15cf2", 0.0, 0.2, emit="#8a3fe0", emit_strength=0.3, coat=0.5)
    jellyL = mat("SplitterJellyLight", "#e0b3ff", 0.0, 0.26, coat=0.45)
    jellyD = mat("SplitterJellyDark", "#6c2fb5", 0.0, 0.3, coat=0.3)
    nucleus = mat("SplitterNucleus", "#ffd45a", 0.0, 0.3, emit="#ffc43a", emit_strength=1.4)
    sphere("Splitter_Body", (0, 0.4, 0), 0.36, jelly, scale=(1.12, 0.92, 1.0), seg=18, rings=12)
    sphere("Splitter_LobeL", (-0.24, 0.46, -0.04), 0.2, jelly, scale=(0.9, 0.9, 0.95), seg=12, rings=8)
    sphere("Splitter_LobeR", (0.25, 0.42, -0.03), 0.19, jelly, scale=(0.95, 0.85, 0.95), seg=12, rings=8)
    sphere("Splitter_LobeTop", (0.02, 0.67, 0.0), 0.17, jellyL, scale=(1.0, 0.8, 0.95), seg=12, rings=8)
    sphere("Splitter_Belly", (0, 0.26, 0.18), 0.24, jellyL, scale=(1.06, 0.6, 0.7), seg=12, rings=8)
    # 内部两个细胞核（透过半透明胶体隐约可见，外边再放两个露出的小核）
    sphere("Splitter_NucleusA", (-0.14, 0.42, 0.29), 0.075, nucleus, seg=10, rings=7)
    sphere("Splitter_NucleusB", (0.14, 0.4, 0.29), 0.065, nucleus, seg=10, rings=7)
    # 大眼 + 笑嘴
    eye_pair("Splitter", 0, 0.56, 0.27, 0.125, 0.085, 1.0, e["white"], e["pupil"], e["glint"], None)
    box("Splitter_Mouth", (0, 0.44, 0.325), (0.18, 0.05, 0.03), jellyD, bevel=0.018)
    for i in range(4):
        bx = -0.24 + i * 0.16
        sphere(f"Splitter_Bubble{i}", (bx, 0.74 + (i % 2) * 0.05, 0.05 - (i % 2) * 0.12), 0.04 + (i % 2) * 0.015, jellyL, seg=8, rings=5)
    sphere("Splitter_BlushL", (-0.22, 0.48, 0.26), 0.05, e["blush"], scale=(1.2, 0.6, 0.4), seg=8, rings=5)
    sphere("Splitter_BlushR", (0.22, 0.48, 0.26), 0.05, e["blush"], scale=(1.2, 0.6, 0.4), seg=8, rings=5)
    return save("enemy-splitter")


def build_enemy_shaman():
    clear()
    e = enemy_mats("Shaman")
    robe = mat("ShamanRobe", "#2f7d6a", 0.0, 0.78)
    robeD = mat("ShamanRobeDark", "#1d5548", 0.0, 0.82)
    mask = mat("ShamanMask", "#f0dfae", 0.0, 0.6)
    wood = mat("ShamanWood", "#7a5531", 0.0, 0.72)
    leaf = mat("ShamanLeaf", "#7fd257", 0.0, 0.65)
    orb = mat("ShamanOrb", "#8ff7a8", 0.0, 0.2, emit="#6ff08f", emit_strength=3.0, coat=0.4)
    glow = mat("ShamanGlow", "#b6ffc8", 0.0, 0.2, emit="#8ff7a8", emit_strength=2.6)
    horn = mat("ShamanHorn", "#d8c690", 0.0, 0.55)
    # 长袍锥体
    cyl("Shaman_Robe", (0, 0.4, 0), 0.34, 0.78, robe, vertices=12, smooth=True, r2=0.42)
    torus("Shaman_RobeTrim", (0, 0.08, 0), 0.33, 0.05, robeD, major_seg=16, minor_seg=6)
    cyl("Shaman_RobeBand", (0, 0.5, 0), 0.275, 0.08, robeD, vertices=12, smooth=True)
    # 兜帽
    sphere("Shaman_Hood", (0, 0.86, -0.02), 0.23, robeD, scale=(1.0, 1.0, 1.0), seg=12, rings=9)
    cyl("Shaman_HoodPeak", (0, 1.11, -0.06), 0.11, 0.26, robeD, vertices=8, smooth=True, r2=0.02, rx=-0.35)
    # 木面具（正面 +z）
    sphere("Shaman_Mask", (0, 0.85, 0.14), 0.19, mask, scale=(1.0, 1.08, 0.55), seg=14, rings=9)
    for i, s in enumerate((-1, 1)):
        sphere(f"Shaman_EyeHole{i}", (s * 0.08, 0.89, 0.245), 0.052, glow, scale=(1.0, 1.1, 0.4), seg=8, rings=5)
        sphere(f"Shaman_EyePupil{i}", (s * 0.08, 0.89, 0.272), 0.024, e["pupil"], scale=(0.9, 1.1, 0.4), seg=7, rings=5)
        # 鹿角
        cyl(f"Shaman_AntlerA{i}", (s * 0.15, 1.06, 0.0), 0.04, 0.26, horn, vertices=6, smooth=True, r2=0.6, rz=s * 0.5)
        cyl(f"Shaman_AntlerB{i}", (s * 0.24, 1.2, 0.0), 0.03, 0.18, horn, vertices=6, smooth=True, r2=0.5, rz=s * -0.5)
    box("Shaman_MaskMouth", (0, 0.77, 0.245), (0.14, 0.035, 0.04), e["pupil"], bevel=0.012)
    box("Shaman_MaskStripe", (0, 0.95, 0.25), (0.05, 0.1, 0.03), robeD, bevel=0.01)
    # 法杖（右手 +x）
    cyl("Shaman_Staff", (0.36, 0.56, 0.12), 0.035, 1.05, wood, vertices=7, smooth=True, rz=-0.08)
    torus("Shaman_StaffHook", (0.32, 1.12, 0.12), 0.1, 0.03, wood, axis="z", major_seg=14, minor_seg=6)
    sphere("Shaman_StaffOrb", (0.32, 1.11, 0.12), 0.095, orb, seg=12, rings=8)
    sphere("Shaman_StaffOrbGlow", (0.32, 1.11, 0.12), 0.13, glow, scale=(1, 1, 0.3), seg=10, rings=6)
    for i, (a, s) in enumerate([(-0.55, 0.6), (0.55, -0.45)]):
        sphere(f"Shaman_Leaf{i}", (0.2 + a * 0.2, 0.73, 0.02), 0.09, leaf, scale=(1.1, 0.4, 0.7), seg=8, rings=5)
    # 左手
    sphere("Shaman_HandL", (-0.27, 0.5, 0.12), 0.085, mask, seg=8, rings=6)
    sphere("Shaman_HandR", (0.34, 0.62, 0.12), 0.075, mask, seg=8, rings=6)
    return save("enemy-shaman")


def build_enemy_titan():
    clear()
    e = enemy_mats("Titan")
    obs = mat("TitanObsidian", "#2d2434", 0.25, 0.45, coat=0.25)
    obsL = mat("TitanObsidianLight", "#4a3b55", 0.25, 0.42, coat=0.25)
    magma = mat("TitanMagma", "#ff5a1f", 0.0, 0.35, emit="#ff4a12", emit_strength=3.2)
    gold = mat("TitanGold", "#f0c465", 0.88, 0.26)
    horn = mat("TitanHorn", "#e6d7bf", 0.0, 0.45, coat=0.2)
    # 粗壮下肢
    for i, s in enumerate((-1, 1)):
        box(f"Titan_Leg{i}", (s * 0.2, 0.24, 0.0), (0.24, 0.44, 0.28), obs, bevel=0.06)
        box(f"Titan_Foot{i}", (s * 0.22, 0.08, 0.1), (0.28, 0.16, 0.4), obsL, bevel=0.05)
        sphere(f"Titan_KneeGlow{i}", (s * 0.2, 0.3, 0.15), 0.055, magma, scale=(1.1, 0.8, 0.5), seg=8, rings=5)
    # 巨大躯干
    sphere("Titan_Torso", (0, 0.66, 0), 0.34, obs, scale=(1.18, 1.0, 0.9), seg=14, rings=9)
    box("Titan_ChestPlate", (0, 0.68, 0.26), (0.42, 0.32, 0.14), obsL, bevel=0.06)
    sphere("Titan_Core", (0, 0.67, 0.35), 0.11, magma, scale=(1.0, 1.15, 0.45), seg=10, rings=7)
    torus("Titan_CoreRing", (0, 0.67, 0.33), 0.14, 0.03, gold, axis="z", major_seg=16, minor_seg=6)
    # 熔岩胸腹裂纹
    box("Titan_CrackA", (-0.14, 0.52, 0.34), (0.04, 0.18, 0.03), magma, rz=0.5)
    box("Titan_CrackB", (0.15, 0.54, 0.34), (0.04, 0.16, 0.03), magma, rz=-0.5)
    # 肩甲巨石 + 巨臂
    for i, s in enumerate((-1, 1)):
        ico(f"Titan_Shoulder{i}", (s * 0.44, 0.86, 0), 0.22, obsL, scale=(1.1, 0.9, 1.0), sub=1, smooth=False)
        crystal(f"Titan_Spike{i}", (s * 0.48, 1.04, -0.02), 0.07, 0.3, obsL, sides=5, rz=s * -0.4)
        cyl(f"Titan_UpperArm{i}", (s * 0.5, 0.64, 0.03), 0.14, 0.4, obs, vertices=8, smooth=False, r2=0.9, rz=s * -0.14)
        ico(f"Titan_Fist{i}", (s * 0.53, 0.36, 0.12), 0.2, obsL, scale=(1.0, 0.95, 1.05), sub=1, smooth=False)
        sphere(f"Titan_KnuckleGlow{i}", (s * 0.53, 0.38, 0.3), 0.06, magma, scale=(1.3, 0.7, 0.5), seg=8, rings=5)
        crystal(f"Titan_ArmCrystal{i}", (s * 0.6, 0.72, -0.04), 0.055, 0.24, magma, sides=5, rz=s * -0.5)
    # 头部与双角
    ico("Titan_Head", (0, 1.04, 0.06), 0.2, obsL, scale=(0.98, 0.88, 0.95), sub=1, smooth=False)
    box("Titan_Brow", (0, 1.09, 0.22), (0.32, 0.075, 0.1), obs, bevel=0.02)
    eye_pair("Titan", 0, 1.02, 0.24, 0.088, 0.066, 1.0, obs, magma, e["glint"], None)
    box("Titan_Jaw", (0, 0.92, 0.22), (0.2, 0.07, 0.08), obs, bevel=0.02)
    for i, s in enumerate((-1, 1)):
        cyl(f"Titan_HornA{i}", (s * 0.2, 1.2, 0.02), 0.075, 0.3, horn, vertices=7, smooth=True, r2=0.55, rz=s * 0.55, rx=-0.15)
        cyl(f"Titan_HornB{i}", (s * 0.36, 1.34, 0.0), 0.05, 0.28, horn, vertices=7, smooth=True, r2=0.02, rz=s * 0.05, rx=-0.25)
    # 背脊水晶
    for i in range(3):
        crystal(f"Titan_Spine{i}", (0, 0.86 - i * 0.13, -0.28), 0.075 - i * 0.01, 0.32, magma, sides=5, rx=-0.55)
    return save("enemy-titan")


# ===========================================================================
# 保存 / 汇总
# ===========================================================================
def save(name):
    out = os.path.join(OUT_DIR, f"{name}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=out)
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris = 0
    for o in objects:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    info = {"name": name, "blend": out, "bytes": os.path.getsize(out), "objects": len(objects), "triangles": tris, "materials": len(bpy.data.materials)}
    print("[td3d-blender] " + json.dumps(info))
    return info


BUILDERS = {
    "env-grass": lambda: build_env("grass"),
    "env-snow": lambda: build_env("snow"),
    "env-lava": lambda: build_env("lava"),
    "tower-arrow": build_tower_arrow,
    "tower-cannon": build_tower_cannon,
    "tower-frost": build_tower_frost,
    "tower-tesla": build_tower_tesla,
    "tower-flame": build_tower_flame,
    "enemy-slime": build_enemy_slime,
    "enemy-runner": build_enemy_runner,
    "enemy-brute": build_enemy_brute,
    "enemy-shield": build_enemy_shield,
    "enemy-wisp": build_enemy_wisp,
    "enemy-splitter": build_enemy_splitter,
    "enemy-shaman": build_enemy_shaman,
    "enemy-titan": build_enemy_titan,
}
NAMES = list(BUILDERS.keys())


def main():
    global OUT_DIR, ONLY
    argv = []
    if "--" in __import__("sys").argv:
        argv = __import__("sys").argv[__import__("sys").argv.index("--") + 1 :]
    i = 0
    while i < len(argv):
        if argv[i] == "--out-dir":
            OUT_DIR = os.path.abspath(argv[i + 1]); i += 2
        elif argv[i] == "--only":
            ONLY = [s.strip() for s in argv[i + 1].split(",") if s.strip()]; i += 2
        else:
            raise SystemExit(f"unknown argument: {argv[i]}")
    os.makedirs(OUT_DIR, exist_ok=True)
    targets = ONLY or NAMES
    built = []
    for n in targets:
        if n not in BUILDERS:
            raise SystemExit(f"unknown asset: {n}")
        clear()
        built.append(BUILDERS[n]())
    print("[td3d-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()
