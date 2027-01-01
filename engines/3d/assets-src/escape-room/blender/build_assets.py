#!/usr/bin/env python3
"""escape-room（密室开门 · One Room Out 3D）三主题原创房间建模（Blender 5.3.1 无头）。
用法：blender -b --factory-startup --python assets-src/escape-room/blender/build_assets.py -- --out-dir assets-src/escape-room/blender [--only room-study,room-lab,room-cabin]

坐标约定：three 坐标 (x, y-up, z) → Blender (x, -z, y)。
房间：x∈[-3.1,3.1]，y∈[0,3.5]，z∈[-3.0,3.25]；相机在 (0,1.58,2.9) 朝 -z 看。
可交互热点统一用对象前缀 `HS_<hotspotId>__<part>`；可拾取小件用 `__take` 后缀，门扇用 `__leaf` 后缀。
"""
import argparse
import json
import math
import os
import random

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
OUT_DIR = HERE
ONLY = []

# 常用角度
R90 = math.radians(90)
R180 = math.radians(180)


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
    """three 坐标盒子：pos=(x,y,z)，size=(dx,dy,dz)；rx/ry/rz 为 three 轴旋转（弧度）。"""
    loc = (pos[0], -pos[2], pos[1])
    rot = (rx, -rz, ry)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(name, material, bevel=bevel)


def cyl(name, pos, radius, depth, material, axis="y", bevel=0.0, vertices=20, smooth=True, rx=0.0, ry=0.0, rz=0.0, r2=None):
    """axis: 'y' 竖直 / 'x' 左右横杆 / 'z' 朝向相机（正面圆盘）。"""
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


def sphere(name, pos, radius, material, scale=(1, 1, 1), seg=18, rings=12):
    loc = (pos[0], -pos[2], pos[1])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=radius, location=loc)
    o = bpy.context.active_object
    o.scale = (scale[0], scale[2], scale[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(name, material, smooth=True)


def torus(name, pos, major, minor, material, axis="z", major_seg=32, minor_seg=10, rx=0.0, ry=0.0, rz=0.0):
    """axis='y' 水平圆环；'z' 贴墙正面圆环；'x' 侧向圆环。"""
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


def empty_obj(name, pos):
    loc = (pos[0], -pos[2], pos[1])
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = loc
    return o


# ===========================================================================
# 书房 · 烛影书斋
# ===========================================================================
def build_study():
    random.seed(20261901)
    M = {
        "wall": mat("StudyWallPaper", "#5a3a3a", 0.0, 0.82),
        "floor": mat("StudyFloor", "#3b2418", 0.0, 0.42),
        "rug": mat("StudyRug", "#6d1f2a", 0.0, 0.88),
        "wood_d": mat("StudyWoodDark", "#2c1810", 0.0, 0.42, coat=0.25),
        "wood_m": mat("StudyWoodMid", "#5a3421", 0.0, 0.38, coat=0.3),
        "wood_l": mat("StudyWoodLight", "#7d4d2d", 0.0, 0.4, coat=0.2),
        "brass": mat("StudyBrass", "#c8973f", 0.92, 0.26, coat=0.2),
        "gold": mat("StudyGold", "#f0c56a", 0.95, 0.2, emit="#ffcf7a", emit_strength=0.35),
        "paper": mat("StudyPaper", "#e9dcc0", 0.0, 0.86),
        "paper_d": mat("StudyPaperAged", "#bfa97f", 0.0, 0.9),
        "ink": mat("StudyInk", "#10131c", 0.0, 0.4),
        "wax": mat("StudyCandleWax", "#f1e2c2", 0.0, 0.55),
        "flame": mat("StudyFlame", "#ffd28a", 0.0, 0.3, emit="#ffb347", emit_strength=5.2),
        "glass": mat("StudyGlassNight", "#0a1630", 0.1, 0.08, emit="#263a66", emit_strength=0.25, alpha=0.35),
        "curtain": mat("StudyCurtain", "#5e1520", 0.0, 0.86),
        "iron": mat("StudyIron", "#24201f", 0.85, 0.42),
        "leather_r": mat("StudyLeatherRed", "#8a1f24", 0.0, 0.55),
        "leather_g": mat("StudyLeatherGreen", "#1f4a37", 0.0, 0.58),
        "leather_b": mat("StudyLeatherBlue", "#1d3257", 0.0, 0.58),
        "leather_c": mat("StudyLeatherCream", "#c8b58f", 0.0, 0.62),
        "leather_p": mat("StudyLeatherPlum", "#4a2147", 0.0, 0.56),
        "canvas_sky": mat("StudyCanvasSky", "#16324f", 0.0, 0.8, emit="#16324f", emit_strength=0.08),
        "canvas_hill": mat("StudyCanvasHill", "#1f4536", 0.0, 0.86),
        "canvas_moon": mat("StudyCanvasMoon", "#f3dfae", 0.0, 0.7, emit="#f3dfae", emit_strength=0.6),
        "ember": mat("StudyEmber", "#ff7b3a", 0.0, 0.4, emit="#ff6a2b", emit_strength=3.0),
    }

    W = 6.2
    # ---- 地板 / 天花 / 墙 ----
    box("Shell_Floor", (0, -0.06, 0.125), (W + 0.3, 0.12, 6.45), M["floor"])
    box("Shell_Ceiling", (0, 3.56, 0.125), (W + 0.3, 0.12, 6.45), M["wood_d"])
    # 天花井字梁
    for i, z in enumerate((-2.4, -1.2, 0.0, 1.2, 2.4)):
        box(f"Ceil_Beam_{i}", (0, 3.4, z), (W, 0.2, 0.18), M["wood_d"], bevel=0.02)
    for i, x in enumerate((-1.9, 0.0, 1.9)):
        box(f"Ceil_BeamLong_{i}", (x, 3.44, 0.1), (0.16, 0.16, 6.3), M["wood_m"], bevel=0.015)
    # 后墙（留窗洞 x[-2.15,-1.15] y[0.78,2.68] 与门洞 x[1.03,2.03] y[0,2.25]）
    back_z = -3.04
    box("Wall_Back_L", (-2.625, 1.75, back_z), (0.95, 3.5, 0.16), M["wall"])
    box("Wall_Back_WinBottom", (-1.65, 0.39, back_z), (1.0, 0.78, 0.16), M["wall"])
    box("Wall_Back_WinTop", (-1.65, 3.09, back_z), (1.0, 0.82, 0.16), M["wall"])
    box("Wall_Back_Mid", (-0.06, 1.75, back_z), (2.18, 3.5, 0.16), M["wall"])
    box("Wall_Back_DoorTop", (1.53, 2.875, back_z), (1.0, 1.25, 0.16), M["wall"])
    box("Wall_Back_R", (2.565, 1.75, back_z), (1.07, 3.5, 0.16), M["wall"])
    box("Wall_Left", (-3.16, 1.75, 0.1), (0.16, 3.5, 6.4), M["wall"])
    box("Wall_Right", (3.16, 1.75, 0.1), (0.16, 3.5, 6.4), M["wall"])
    # 护墙板 / 踢脚线 / 顶角线
    for nm, x, w in (("L", -2.625, 0.95), ("M", -0.06, 2.18), ("R", 2.565, 1.07)):
        box(f"Wainscot_Back_{nm}", (x, 0.42, -2.95), (w, 0.84, 0.1), M["wood_m"], bevel=0.02)
        box(f"WainscotPanel_Back_{nm}", (x, 0.44, -2.9), (w - 0.16, 0.58, 0.06), M["wood_d"], bevel=0.025)
        box(f"Rail_Back_{nm}", (x, 0.86, -2.91), (w, 0.07, 0.14), M["wood_d"], bevel=0.02)
        box(f"Base_Back_{nm}", (x, 0.08, -2.93), (w, 0.16, 0.12), M["wood_d"], bevel=0.02)
    for s, nm in ((-1, "L"), (1, "R")):
        box(f"Wainscot_Side_{nm}", (s * 3.06, 0.42, 0.1), (0.1, 0.84, 6.3), M["wood_m"], bevel=0.02)
        box(f"Rail_Side_{nm}", (s * 3.02, 0.86, 0.1), (0.14, 0.07, 6.3), M["wood_d"], bevel=0.02)
        box(f"Base_Side_{nm}", (s * 3.04, 0.08, 0.1), (0.12, 0.16, 6.3), M["wood_d"], bevel=0.02)
    box("Cornice_Back", (0, 3.38, -2.96), (W, 0.26, 0.2), M["wood_d"], bevel=0.03)
    box("Cornice_Left", (-3.04, 3.38, 0.1), (0.2, 0.26, 6.3), M["wood_d"], bevel=0.03)
    box("Cornice_Right", (3.04, 3.38, 0.1), (0.2, 0.26, 6.3), M["wood_d"], bevel=0.03)

    # ---- 拱窗（后墙左）----
    wx, wy = -1.65, 1.73
    wf = M["wood_d"]
    box("Win_Top", (wx, 2.66, -2.93), (1.06, 0.1, 0.2), wf, bevel=0.02)
    box("Win_Bottom", (wx, 0.8, -2.93), (1.06, 0.1, 0.2), wf, bevel=0.02)
    box("Win_Left", (wx - 0.48, wy, -2.93), (0.1, 1.82, 0.2), wf, bevel=0.02)
    box("Win_Right", (wx + 0.48, wy, -2.93), (0.1, 1.82, 0.2), wf, bevel=0.02)
    box("Win_Sill", (wx, 0.76, -2.82), (1.2, 0.08, 0.34), M["wood_m"], bevel=0.025)
    # 玻璃与窗棂
    box("Win_Glass", (wx, wy, -3.02), (0.88, 1.78, 0.02), M["glass"])
    box("Win_MullionV", (wx, wy, -2.98), (0.045, 1.78, 0.06), wf)
    for i, yy in enumerate((1.2, 1.72, 2.24)):
        box(f"Win_BarH_{i}", (wx, yy, -2.98), (0.88, 0.04, 0.06), wf)
    # 尖拱顶饰
    cyl("Win_ArchL", (wx - 0.36, 2.86, -2.94), 0.03, 0.72, wf, axis="x", rx=0.5)
    cyl("Win_ArchR", (wx + 0.36, 2.86, -2.94), 0.03, 0.72, wf, axis="x", rx=-0.5)
    # 窗帘与帘幔
    for s, nm in ((-1, "L"), (1, "R")):
        box(f"Curtain_Side_{nm}", (wx + s * 0.66, 1.72, -2.8), (0.26, 2.15, 0.14), M["curtain"], bevel=0.05)
        for k in range(3):
            cyl(f"Curtain_Fold_{nm}_{k}", (wx + s * (0.54 + k * 0.09), 1.7, -2.72), 0.055, 2.0, M["curtain"], axis="y", vertices=10)
        box(f"Curtain_Tie_{nm}", (wx + s * 0.66, 1.16, -2.71), (0.3, 0.07, 0.12), M["gold"], bevel=0.02)
    box("Curtain_Top", (wx, 2.72, -2.8), (1.7, 0.26, 0.16), M["curtain"], bevel=0.04)
    box("Curtain_Rod", (wx, 2.86, -2.82), (1.95, 0.05, 0.05), M["brass"])
    for s in (-1, 1):
        sphere(f"Curtain_Finial_{s}", (wx + s * 1.0, 2.86, -2.82), 0.07, M["brass"])

    # ---- 书柜（后墙中左）----
    bx, bz = -0.18, -2.82
    shelf_w = 1.84
    box("Bookshelf_Back", (bx, 1.55, bz - 0.17), (shelf_w, 2.86, 0.06), M["wood_d"])
    box("Bookshelf_SideL", (bx - shelf_w / 2 + 0.05, 1.55, bz), (0.1, 2.9, 0.36), M["wood_m"], bevel=0.02)
    box("Bookshelf_SideR", (bx + shelf_w / 2 - 0.05, 1.55, bz), (0.1, 2.9, 0.36), M["wood_m"], bevel=0.02)
    box("Bookshelf_Top", (bx, 2.97, bz + 0.03), (shelf_w + 0.12, 0.14, 0.46), M["wood_d"], bevel=0.03)
    box("Bookshelf_Crown", (bx, 3.06, bz + 0.03), (shelf_w + 0.22, 0.08, 0.52), M["wood_m"], bevel=0.03)
    box("Bookshelf_Plinth", (bx, 0.23, bz + 0.02), (shelf_w + 0.06, 0.42, 0.42), M["wood_d"], bevel=0.02)
    shelf_ys = [0.48, 0.96, 1.44, 1.92, 2.4, 2.86]
    for i, sy in enumerate(shelf_ys[1:-1]):
        box(f"Bookshelf_Shelf_{i}", (bx, sy, bz + 0.01), (shelf_w - 0.1, 0.06, 0.34), M["wood_m"], bevel=0.015)
    # 书脊（随机排列，留出 HS 书的位置在第三层 x≈0.28）
    book_mats = [M["leather_r"], M["leather_g"], M["leather_b"], M["leather_c"], M["leather_p"], M["wood_m"]]
    hs_slot = (2, 0.28)  # shelf index 2 (y=1.44 顶面), x center
    idx = 0
    for row, base_y in enumerate(shelf_ys[:-1]):
        x = bx - shelf_w / 2 + 0.2
        limit = bx + shelf_w / 2 - 0.16
        while x < limit - 0.05:
            w = random.uniform(0.055, 0.1)
            h = random.uniform(0.26, 0.4)
            if row == hs_slot[0] and abs(x + w / 2 - hs_slot[1]) < 0.12:
                x = hs_slot[1] + 0.12
                continue
            d = random.uniform(0.18, 0.24)
            lean = random.uniform(-0.05, 0.05) if random.random() < 0.25 else 0.0
            box(f"Env_Book_{idx}", (x + w / 2, base_y + 0.04 + h / 2, bz + 0.02), (w, h, d), random.choice(book_mats), bevel=0.012, ry=lean)
            # 书脊金线
            if random.random() < 0.45 and abs(lean) < 0.01:
                box(f"Env_BookBand_{idx}", (x + w / 2, base_y + 0.04 + h * 0.72, bz + 0.02 + d / 2 + 0.004), (w * 0.8, 0.016, 0.01), M["gold"])
            idx += 1
            x += w + 0.012
    # HS_bookshelf：突出的一本红皮机关书 + 金色书签
    hx, hy = hs_slot[1], shelf_ys[2] + 0.04 + 0.19
    box("HS_bookshelf__take", (hx, hy, bz + 0.11), (0.085, 0.38, 0.25), M["leather_r"], bevel=0.014, rx=-0.14)
    box("HS_bookshelf__band", (hx, hy + 0.1, bz + 0.125), (0.07, 0.025, 0.255), M["gold"], rx=-0.14)
    box("HS_bookshelf__glow", (hx, hy - 0.08, bz + 0.238), (0.03, 0.11, 0.012), M["flame"], rx=-0.14)
    # 书柜顶地球仪摆件
    sphere("Env_ShelfGlobe", (bx + 0.55, 3.26, bz + 0.02), 0.14, M["leather_b"])
    torus("Env_ShelfGlobeRing", (bx + 0.55, 3.26, bz + 0.02), 0.175, 0.02, M["brass"], axis="z")
    # 梯子
    lx = bx + shelf_w / 2 + 0.06
    for s in (-1, 1):
        box(f"Env_LadderRail_{s}", (lx + s * 0.17, 1.5, bz + 0.48), (0.055, 2.55, 0.055), M["wood_m"], bevel=0.012, rx=0.14)
    for i in range(7):
        yy = 0.42 + i * 0.34
        box(f"Env_LadderRung_{i}", (lx, yy, bz + 0.48 + (yy - 1.5) * 0.14), (0.36, 0.045, 0.06), M["wood_l"], bevel=0.012)

    # ---- 挂钟（书柜上方）HS_clock ----
    cx, cy, cz = -0.18, 3.2, -2.86
    torus("HS_clock__ring", (cx, cy, cz), 0.22, 0.035, M["brass"], axis="z")
    cyl("HS_clock__face", (cx, cy, cz + 0.01), 0.19, 0.035, M["paper"], axis="z")
    box("HS_clock__handH", (cx - 0.03, cy + 0.04, cz + 0.04), (0.025, 0.12, 0.016), M["ink"], rz=0.45)
    box("HS_clock__handM", (cx + 0.05, cy + 0.03, cz + 0.04), (0.018, 0.16, 0.016), M["ink"], rz=-1.05)
    sphere("HS_clock__pin", (cx, cy, cz + 0.05), 0.025, M["gold"])
    for i in range(12):
        a = i * math.pi / 6
        box(f"Env_ClockTick_{i}", (cx + math.sin(a) * 0.16, cy + math.cos(a) * 0.16, cz + 0.035), (0.018, 0.035, 0.012), M["brass"], rz=-a)
    sphere("HS_clock__glow", (cx + 0.2, cy - 0.17, cz + 0.06), 0.03, M["gold"])

    # ---- 油画（门上方）HS_painting ----
    px, py, pz = 1.53, 2.84, -2.92
    box("Env_PaintingFrameTop", (px, py + 0.36, pz), (1.08, 0.07, 0.09), M["brass"], bevel=0.02)
    box("Env_PaintingFrameBot", (px, py - 0.36, pz), (1.08, 0.07, 0.09), M["brass"], bevel=0.02)
    box("Env_PaintingFrameL", (px - 0.505, py, pz), (0.07, 0.7, 0.09), M["brass"], bevel=0.02)
    box("Env_PaintingFrameR", (px + 0.505, py, pz), (0.07, 0.7, 0.09), M["brass"], bevel=0.02)
    box("HS_painting__canvas", (px, py, pz + 0.01), (0.94, 0.66, 0.035), M["canvas_sky"])
    # 画中景：月夜山丘 + 帆船
    sphere("HS_painting__moon", (px + 0.24, py + 0.15, pz + 0.045), 0.085, M["canvas_moon"], scale=(1, 1, 0.25))
    for i, (hx2, hw, hh) in enumerate(((-0.25, 0.42, 0.22), (-0.02, 0.38, 0.3), (0.28, 0.36, 0.18))):
        cyl(f"HS_painting__hill{i}", (px + hx2, py - 0.28 + hh / 2, pz + 0.045), hw, 0.03, M["canvas_hill"], axis="z", vertices=3, rz=0)
    box("HS_painting__sea", (px, py - 0.27, pz + 0.05), (0.92, 0.14, 0.025), M["leather_b"])
    for i in range(7):
        sphere(f"Env_PaintingStar_{i}", (px - 0.36 + i * 0.115, py + 0.25 - (i % 2) * 0.05, pz + 0.045), 0.012, M["canvas_moon"], scale=(1, 1, 0.3), seg=8, rings=5)
    sphere("HS_painting__glow", (px - 0.4, py + 0.27, pz + 0.06), 0.03, M["gold"])
    # 墙上小铜牌
    box("Env_PaintingPlaque", (px, py - 0.47, -2.89), (0.42, 0.07, 0.03), M["brass"], bevel=0.008)

    # ---- 出口门（后墙右）HS_door ----
    dx, dz = 1.53, -2.94
    for nm, x in (("L", 0.99), ("R", 2.07)):
        box(f"DoorFrame_{nm}", (x, 1.14, dz - 0.02), (0.13, 2.3, 0.24), M["wood_d"], bevel=0.025)
    box("DoorFrame_Top", (dx, 2.29, dz - 0.02), (1.22, 0.13, 0.24), M["wood_d"], bevel=0.025)
    box("DoorFrame_Stones", (dx, 0.03, -2.76), (1.2, 0.06, 0.44), M["wood_l"], bevel=0.02)
    # 门扇（app 以左侧铰链旋转）
    box("HS_door__leaf", (dx, 1.12, dz + 0.03), (0.94, 2.2, 0.09), M["wood_d"], bevel=0.02)
    for r, (yy, hh) in enumerate(((0.56, 0.72), (1.5, 0.86))):
        for c, (xx, ww) in enumerate(((dx - 0.21, 0.34), (dx + 0.21, 0.34))):
            box(f"HS_door__panel_{r}_{c}", (xx, yy, dz + 0.085), (ww, hh, 0.035), M["wood_m"], bevel=0.025)
    box("HS_door__cross", (dx, 1.08, dz + 0.09), (0.88, 0.06, 0.03), M["wood_l"])
    cyl("HS_door__handlePlate", (dx - 0.33, 1.12, dz + 0.11), 0.075, 0.03, M["brass"], axis="z")
    cyl("HS_door__handle", (dx - 0.33, 1.1, dz + 0.16), 0.02, 0.16, M["brass"], axis="x")
    torus("HS_door__keyholeRing", (dx - 0.33, 1.12, dz + 0.13), 0.038, 0.012, M["gold"], axis="z")
    box("HS_door__keyhole", (dx - 0.33, 1.11, dz + 0.14), (0.022, 0.055, 0.012), M["ink"])
    sphere("HS_door__glow", (dx + 0.33, 1.98, dz + 0.12), 0.035, M["flame"])
    box("Env_DoorMat", (dx, 0.011, -2.25), (1.2, 0.02, 0.65), M["leather_r"], bevel=0.01)

    # ---- 书桌（前景左）----
    desk_x, desk_z = -1.1, 0.15
    box("Desk_Top", (desk_x, 0.95, desk_z), (1.84, 0.085, 0.94), M["wood_m"], bevel=0.025)
    box("Desk_TopInlay", (desk_x, 0.996, desk_z), (1.62, 0.012, 0.72), M["leather_g"], bevel=0.008)
    box("Desk_ApronF", (desk_x, 0.82, desk_z + 0.4), (1.68, 0.16, 0.07), M["wood_d"], bevel=0.02)
    for i, (lx, lz) in enumerate(((desk_x - 0.82, desk_z - 0.38), (desk_x + 0.82, desk_z - 0.38), (desk_x - 0.82, desk_z + 0.38), (desk_x + 0.82, desk_z + 0.38))):
        box(f"Desk_Leg_{i}", (lx, 0.45, lz), (0.1, 0.9, 0.1), M["wood_d"], bevel=0.02)
    # 抽屉（HS_drawer：闭合在桌前脸，使用后 app 向前滑出）
    box("HS_drawer__front", (desk_x, 0.7, desk_z + 0.47), (1.02, 0.27, 0.055), M["wood_d"], bevel=0.02)
    box("HS_drawer__panel", (desk_x, 0.7, desk_z + 0.503), (0.84, 0.17, 0.025), M["wood_m"], bevel=0.018)
    cyl("HS_drawer__handle", (desk_x, 0.7, desk_z + 0.535), 0.024, 0.32, M["brass"], axis="x")
    for s in (-1, 1):
        cyl(f"HS_drawer__post_{s}", (desk_x + s * 0.15, 0.7, desk_z + 0.52), 0.03, 0.05, M["brass"], axis="z")
    sphere("HS_drawer__glow", (desk_x + 0.42, 0.8, desk_z + 0.52), 0.028, M["flame"])
    # 桌面散件：便笺 HS_note
    nx, ny, nz = -1.24, 1.008, 0.34
    box("HS_note__paper", (nx, ny, nz), (0.36, 0.012, 0.27), M["paper"], bevel=0.006, ry=0.16)
    box("HS_note__paper2", (nx + 0.03, ny + 0.008, nz - 0.02), (0.3, 0.01, 0.23), M["paper_d"], ry=0.24)
    for i in range(4):
        box(f"HS_note__line_{i}", (nx - 0.02 + i * 0.001, ny + 0.017, nz + 0.07 - i * 0.052), (0.22, 0.004, 0.012), M["ink"], ry=0.16)
    cyl("HS_note__seal", (nx + 0.12, ny + 0.02, nz - 0.08), 0.03, 0.018, M["leather_r"], axis="y", vertices=12)
    sphere("HS_note__glow", (nx - 0.17, ny + 0.03, nz + 0.11), 0.025, M["flame"])
    # 三支烛台 HS_candle-a/b/c（书桌后沿，一排便于辨认 A/B/C）
    for cid, cxx in (("candle-a", -1.72), ("candle-b", -1.12), ("candle-c", -0.52)):
        czz = -0.12
        base = 1.0
        cyl(f"HS_{cid}__base", (cxx, base + 0.03, czz), 0.095, 0.045, M["brass"], axis="y", vertices=16)
        cyl(f"HS_{cid}__stem", (cxx, base + 0.15, czz), 0.026, 0.22, M["brass"], axis="y", vertices=12)
        cyl(f"HS_{cid}__cup", (cxx, base + 0.27, czz), 0.065, 0.035, M["brass"], axis="y", vertices=16)
        cyl(f"HS_{cid}__wax", (cxx, base + 0.39, czz), 0.043, 0.21, M["wax"], axis="y", vertices=14)
        sphere(f"HS_{cid}__flame", (cxx, base + 0.54, czz), 0.055, M["flame"], scale=(0.7, 1.35, 0.7), seg=10, rings=7)
        sphere(f"HS_{cid}__halo", (cxx, base + 0.54, czz), 0.12, mat("StudyHalo", "#ffd28a", 0.0, 0.5, emit="#ffb347", emit_strength=1.4, alpha=0.1), seg=10, rings=6)
    # 保险箱 HS_safe（书桌右前角）
    sx, sy, sz = -0.48, 1.15, 0.33
    box("HS_safe__body", (sx, sy, sz), (0.4, 0.28, 0.32), M["iron"], bevel=0.025)
    box("HS_safe__trimTop", (sx, sy + 0.14, sz), (0.42, 0.04, 0.34), M["brass"], bevel=0.012)
    box("HS_safe__trimBottom", (sx, sy - 0.14, sz), (0.42, 0.04, 0.34), M["brass"], bevel=0.012)
    cyl("HS_safe__dialBg", (sx - 0.05, sy, sz + 0.17), 0.1, 0.03, M["brass"], axis="z", vertices=24)
    cyl("HS_safe__dialFace", (sx - 0.05, sy, sz + 0.19), 0.075, 0.022, M["ink"], axis="z", vertices=24)
    cyl("HS_safe__dialKnob", (sx - 0.05, sy, sz + 0.22), 0.028, 0.06, M["gold"], axis="z", vertices=14)
    box("HS_safe__handle", (sx + 0.11, sy, sz + 0.19), (0.045, 0.14, 0.045), M["brass"], bevel=0.012)
    sphere("HS_safe__glow", (sx - 0.05, sy + 0.14, sz + 0.19), 0.022, M["flame"])
    # 墨水瓶与羽毛笔
    cyl("Env_InkBottle", (-1.82, 1.06, 0.34), 0.045, 0.1, M["ink"], axis="y", vertices=12)
    cyl("Env_InkBottleCap", (-1.82, 1.13, 0.34), 0.05, 0.025, M["brass"], axis="y", vertices=12)
    box("Env_Quill", (-1.79, 1.25, 0.33), (0.025, 0.26, 0.05), M["paper"], rx=0.2, rz=0.3, bevel=0.008)
    # 一摞书
    for i in range(3):
        box(f"Env_DeskBook_{i}", (-1.75, 1.03 + i * 0.055, 0.04), (0.36 - i * 0.03, 0.05, 0.26 - i * 0.02), [M["leather_r"], M["leather_b"], M["leather_c"]][i], bevel=0.012, ry=0.2 - i * 0.1)

    # ---- 右侧小圆桌 + 地球仪 HS_globe ----
    gx, gz = 1.68, 0.72
    cyl("Env_GlobeStandBase", (gx, 0.04, gz), 0.28, 0.08, M["wood_d"], axis="y", vertices=24)
    cyl("Env_GlobeStandStem", (gx, 0.48, gz), 0.06, 0.84, M["wood_m"], axis="y", vertices=16)
    cyl("Env_GlobeStandTop", (gx, 0.92, gz), 0.3, 0.07, M["wood_m"], axis="y", vertices=24)
    torus("Env_GlobeStandRim", (gx, 0.96, gz), 0.29, 0.02, M["brass"], axis="y")
    # 地球仪（拾取可取走地球仪 —— 打开暗格拿到火漆）
    sphere("HS_globe__take", (gx, 1.27, gz), 0.25, M["leather_b"], seg=28, rings=18)
    # 大陆块
    for i, (ox, oy, oz, sc) in enumerate(((0.06, 0.08, 0.21, (0.55, 0.4, 0.25)), (-0.15, -0.02, 0.17, (0.5, 0.35, 0.2)), (0.17, -0.12, 0.12, (0.4, 0.3, 0.18)), (-0.02, 0.16, 0.1, (0.45, 0.25, 0.2)))):
        sphere(f"HS_globe__land_{i}", (gx + ox, 1.27 + oy, gz + oz), 0.1, M["leather_g"], scale=(sc[0] * 1.8, sc[1] * 1.8, sc[2] * 1.2), seg=10, rings=7)
    torus("HS_globe__meridian", (gx, 1.27, gz), 0.285, 0.022, M["brass"], axis="x")
    cyl("Env_GlobeAxis", (gx, 1.27, gz), 0.022, 0.55, M["brass"], axis="y", vertices=10)
    sphere("HS_globe__glow", (gx + 0.23, 1.47, gz + 0.1), 0.035, M["flame"])

    # ---- 地毯 ----
    box("Env_Rug", (-0.2, 0.014, 0.35), (2.8, 0.024, 2.5), M["rug"], bevel=0.012)
    box("Env_RugBorder", (-0.2, 0.02, 0.35), (2.46, 0.01, 2.16), M["leather_r"])
    box("Env_RugInner", (-0.2, 0.026, 0.35), (2.2, 0.008, 1.9), M["rug"])

    # ---- 吊灯 ----
    cyl("Env_ChandelierChain", (0, 3.15, -0.4), 0.02, 0.6, M["brass"], axis="y", vertices=8)
    torus("Env_ChandelierRing", (0, 2.82, -0.4), 0.58, 0.045, M["brass"], axis="y", major_seg=36)
    torus("Env_ChandelierRing2", (0, 2.72, -0.4), 0.36, 0.03, M["brass"], axis="y")
    sphere("Env_ChandelierHub", (0, 2.72, -0.4), 0.09, M["brass"])
    for i in range(6):
        a = i * math.pi / 3
        px2, pz2 = math.sin(a) * 0.58, -0.4 + math.cos(a) * 0.58
        cyl(f"Env_ChandelierCup_{i}", (px2, 2.9, pz2), 0.06, 0.06, M["brass"], axis="y", vertices=12)
        cyl(f"Env_ChandelierCandle_{i}", (px2, 3.0, pz2), 0.032, 0.15, M["wax"], axis="y", vertices=10)
        sphere(f"Env_ChandelierFlame_{i}", (px2, 3.11, pz2), 0.055, M["flame"], scale=(0.65, 1.3, 0.65), seg=10, rings=6)
    for i in range(6):
        a = i * math.pi / 3 + math.pi / 6
        cyl(f"Env_ChandelierArm_{i}", (math.sin(a) * 0.32, 2.82, -0.4 + math.cos(a) * 0.32), 0.022, 0.5, M["brass"], axis="x", ry=-a, vertices=8)

    # ---- 侧墙装饰：左墙书架暗影 + 右墙挂画 ----
    box("Env_LeftBookcase", (-2.98, 1.5, -1.4), (0.34, 2.6, 1.2), M["wood_d"], bevel=0.02)
    for i in range(4):
        box(f"Env_LeftShelf_{i}", (-2.78, 0.5 + i * 0.55, -1.4), (0.28, 0.05, 1.1), M["wood_m"])
        for k in range(6):
            box(f"Env_LeftBook_{i}_{k}", (-2.76, 0.66 + i * 0.55, -1.82 + k * 0.15), (0.18, 0.26 + (k % 3) * 0.04, 0.075), book_mats[(i * 6 + k) % len(book_mats)])
    box("Env_LeftPainting", (-3.02, 2.05, 0.95), (0.07, 0.78, 1.15), M["brass"], bevel=0.02)
    box("Env_LeftPaintingCanvas", (-2.98, 2.05, 0.95), (0.05, 0.64, 1.0), M["canvas_hill"])
    box("Env_RightBanner", (3.04, 2.25, -1.35), (0.06, 1.35, 0.8), M["curtain"], bevel=0.02)
    box("Env_RightBannerTrim", (3.0, 2.92, -1.35), (0.08, 0.09, 0.92), M["gold"])
    cyl("Env_RightBannerRod", (3.0, 2.93, -1.35), 0.025, 1.05, M["brass"], axis="z")

    # 静态边桌托盘/椅子
    box("Env_SideChairSeat", (2.15, 0.48, -0.6), (0.58, 0.09, 0.54), M["leather_g"], bevel=0.05)
    box("Env_SideChairBack", (2.15, 0.95, -0.86), (0.58, 0.92, 0.09), M["wood_m"], bevel=0.04)
    for i, (cxx, czz) in enumerate(((1.88, -0.85), (2.42, -0.85), (1.88, -0.35), (2.42, -0.35))):
        box(f"Env_SideChairLeg_{i}", (cxx, 0.23, czz), (0.06, 0.46, 0.06), M["wood_d"], bevel=0.015)
    # 角落绿植
    cyl("Env_PlantPot", (-2.55, 0.26, -2.25), 0.22, 0.52, M["wood_l"], axis="y", vertices=16, r2=0.28)
    for i in range(5):
        a = i * 1.3
        box(f"Env_PlantLeaf_{i}", (-2.55 + math.cos(a) * 0.15, 0.82 + (i % 2) * 0.15, -2.25 + math.sin(a) * 0.12), (0.1, 0.48, 0.03), M["leather_g"], rx=math.sin(a) * 0.5, rz=math.cos(a) * 0.5, bevel=0.01)


# ===========================================================================
# 实验室 · 量子实验室
# ===========================================================================
def build_lab():
    random.seed(20261902)
    M = {
        "wall": mat("LabWallPanel", "#1a2c3b", 0.35, 0.46),
        "floor": mat("LabFloor", "#0d1722", 0.25, 0.3),
        "metal_d": mat("LabMetalDark", "#141f29", 0.7, 0.42),
        "metal_m": mat("LabMetalMid", "#33485a", 0.75, 0.36),
        "metal_l": mat("LabMetalLight", "#9ab0c2", 0.8, 0.28),
        "panel": mat("LabPanelDark", "#0b1620", 0.5, 0.34),
        "cyan": mat("LabGlowCyan", "#7ff3ff", 0.0, 0.25, emit="#38e6ff", emit_strength=4.2),
        "magenta": mat("LabGlowMagenta", "#ff9ad5", 0.0, 0.3, emit="#ff4aa8", emit_strength=3.6),
        "green": mat("LabGlowGreen", "#a7ff8a", 0.0, 0.3, emit="#6dff7a", emit_strength=3.2),
        "amber": mat("LabGlowAmber", "#ffd08a", 0.0, 0.3, emit="#ff9d3a", emit_strength=3.6),
        "red": mat("LabGlowRed", "#ff7a7a", 0.0, 0.3, emit="#ff3344", emit_strength=3.4),
        "white": mat("LabGlowWhite", "#eaf6ff", 0.0, 0.35, emit="#cfeaff", emit_strength=2.4),
        "glass": mat("LabGlass", "#8fd8e8", 0.1, 0.08, emit="#184b5a", emit_strength=0.15, alpha=0.22),
        "screen": mat("LabScreen", "#0b2938", 0.1, 0.3, emit="#0e5d7d", emit_strength=0.9),
        "screen2": mat("LabScreenMagenta", "#2b0c24", 0.1, 0.3, emit="#8a2361", emit_strength=0.8),
        "yellow": mat("LabHazardYellow", "#e0b33a", 0.2, 0.55),
        "black": mat("LabCableBlack", "#080b0d", 0.0, 0.6),
        "water": mat("LabReactorFluid", "#0d3b4a", 0.0, 0.2, emit="#13a9c7", emit_strength=1.6, alpha=0.55),
    }

    # ---- 地板 / 天花 / 墙 ----
    box("Shell_Floor", (0, -0.06, 0.125), (6.5, 0.12, 6.45), M["floor"])
    box("Shell_Ceiling", (0, 3.56, 0.125), (6.5, 0.12, 6.45), M["metal_d"])
    back_z = -3.04
    box("Wall_Back", (0, 1.75, back_z), (6.4, 3.5, 0.16), M["wall"])
    box("Wall_Left", (-3.16, 1.75, 0.1), (0.16, 3.5, 6.4), M["wall"])
    box("Wall_Right", (3.16, 1.75, 0.1), (0.16, 3.5, 6.4), M["wall"])
    # 墙板分缝、装饰框
    for i, x in enumerate((-2.1, -1.05, 0.0, 1.05, 2.1)):
        box(f"WallPillar_{i}", (x, 1.75, -2.93), (0.09, 3.4, 0.08), M["metal_m"], bevel=0.015)
    for i, y in enumerate((0.18, 3.32)):
        box(f"WallRail_{i}", (0, y, -2.93), (6.2, 0.1, 0.1), M["metal_m"], bevel=0.02)
    # 墙脚发光灯带
    box("Env_FloorStrip", (0, 0.09, -2.94), (6.1, 0.035, 0.035), M["cyan"])
    box("Env_FloorStripL", (-3.02, 0.09, 0.1), (0.035, 0.035, 6.2), M["cyan"])
    box("Env_FloorStripR", (3.02, 0.09, 0.1), (0.035, 0.035, 6.2), M["cyan"])
    # 地砖网格
    for i, x in enumerate((-1.5, 0.0, 1.5)):
        box(f"FloorLineX_{i}", (x, 0.008, 0.1), (0.025, 0.012, 6.3), M["cyan"])
    for i, z in enumerate((-1.5, 0.0, 1.5)):
        box(f"FloorLineZ_{i}", (0, 0.009, z), (6.2, 0.012, 0.025), M["cyan"])
    # 天花灯条与线槽
    for i, z in enumerate((-1.8, -0.5, 0.8, 2.0)):
        box(f"Ceil_Light_{i}", (0, 3.46, z), (3.4, 0.05, 0.14), M["white"], bevel=0.015)
        box(f"Ceil_LightHousing_{i}", (0, 3.49, z), (3.6, 0.06, 0.24), M["metal_d"])
    for i, x in enumerate((-1.7, 1.7)):
        box(f"Ceil_CableTray_{i}", (x, 3.38, 0.1), (0.32, 0.12, 6.2), M["metal_m"], bevel=0.02)
        for k in range(5):
            cyl(f"Ceil_Cable_{i}_{k}", (x - 0.1 + k * 0.05, 3.3, 0.1), 0.022, 6.0, [M["black"], M["cyan"], M["black"]][k % 3], axis="z", vertices=8)
    # 地面反光装饰
    box("Env_FloorHazard", (0, 0.012, 2.35), (6.2, 0.012, 0.16), M["yellow"])
    for i in range(12):
        box(f"Env_HazardStripe_{i}", (-2.75 + i * 0.5, 0.02, 2.35), (0.26, 0.01, 0.17), M["black"], rz=0.55)
    # 地毯式走道板
    box("Env_Walkway", (0, 0.016, 0.9), (1.3, 0.024, 3.0), M["metal_m"], bevel=0.02)
    for i in range(7):
        box(f"Env_WalkwayRib_{i}", (0, 0.032, -0.3 + i * 0.4), (1.16, 0.012, 0.045), M["metal_d"])

    # ---- 反应堆观察窗（后墙左）HS_reactor ----
    rx, ry, rz0 = -1.44, 1.82, -2.86
    cyl("Env_ReactorFrame", (rx, ry, rz0 - 0.05), 0.68, 0.26, M["metal_d"], axis="z", vertices=36)
    torus("Env_ReactorRingOuter", (rx, ry, rz0 + 0.10), 0.64, 0.055, M["metal_l"], axis="z", major_seg=40)
    torus("HS_reactor__ringGlow", (rx, ry, rz0 + 0.12), 0.56, 0.022, M["cyan"], axis="z", major_seg=40)
    cyl("HS_reactor__glass", (rx, ry, rz0 + 0.08), 0.55, 0.06, M["water"], axis="z", vertices=36)
    sphere("Anim_ReactorCore", (rx, ry, rz0 + 0.05), 0.2, M["cyan"], scale=(1, 1, 0.55), seg=24, rings=16)
    torus("Anim_ReactorRingA", (rx, ry, rz0 + 0.06), 0.33, 0.025, M["magenta"], axis="z", major_seg=36)
    torus("Anim_ReactorRingB", (rx, ry, rz0 + 0.06), 0.44, 0.015, M["cyan"], axis="z", major_seg=36)
    for i in range(10):
        a = i * math.pi / 5
        sphere(f"HS_reactor__bubble_{i}", (rx + math.cos(a) * 0.34, ry + math.sin(a) * 0.34, rz0 + 0.1), 0.026, M["cyan"], seg=8, rings=5)
    # 顶部/底部管线
    for i, xx in enumerate((rx - 0.42, rx - 0.2, rx + 0.22, rx + 0.44)):
        cyl(f"Env_ReactorPipeTop_{i}", (xx, 2.92, -2.92), 0.055, 0.6, M["metal_m"], axis="y", vertices=12)
        cyl(f"Env_ReactorPipeBottom_{i}", (xx, 0.6, -2.92), 0.055, 0.72, M["metal_m"], axis="y", vertices=12)
    box("Env_ReactorBase", (rx, 0.2, -2.6), (1.5, 0.4, 0.7), M["metal_d"], bevel=0.03)
    box("Env_ReactorBaseGlow", (rx, 0.22, -2.23), (1.1, 0.05, 0.04), M["cyan"])
    # 警示标牌
    box("Env_ReactorSign", (rx, 2.68, -2.8), (0.7, 0.22, 0.05), M["yellow"], bevel=0.02)
    for i in range(3):
        cyl(f"Env_ReactorSignDot_{i}", (rx - 0.2 + i * 0.2, 2.68, -2.76), 0.045, 0.02, M["black"], axis="z", vertices=12)

    # ---- 数据白板（后墙中左）HS_whiteboard ----
    wbx, wby, wbz = -0.42, 2.12, -2.93
    box("Env_WhiteboardFrame", (wbx, wby, wbz), (0.78, 0.98, 0.07), M["metal_l"], bevel=0.025)
    box("HS_whiteboard__board", (wbx, wby, wbz + 0.04), (0.68, 0.88, 0.03), M["panel"], bevel=0.01)
    for i in range(4):
        box(f"HS_whiteboard__line_{i}", (wbx - 0.02, wby + 0.3 - i * 0.16, wbz + 0.062), (0.48 - (i % 2) * 0.1, 0.022, 0.012), M["cyan"])
    torus("HS_whiteboard__chart", (wbx - 0.16, wby - 0.26, wbz + 0.062), 0.12, 0.018, M["magenta"], axis="z")
    box("HS_whiteboard__marker", (wbx + 0.2, wby - 0.42, wbz + 0.07), (0.04, 0.04, 0.32), M["amber"], rz=0.4)
    sphere("HS_whiteboard__glow", (wbx + 0.36, wby + 0.44, wbz + 0.07), 0.025, M["cyan"])

    # ---- 保险丝盒（后墙中上）HS_fuse-box ----
    fx, fy, fz = 0.24, 2.62, -2.9
    box("Env_FuseBoxBody", (fx, fy, fz), (0.5, 0.62, 0.14), M["metal_m"], bevel=0.03)
    box("HS_fuse-box__door", (fx, fy, fz + 0.085), (0.42, 0.52, 0.035), M["metal_d"], bevel=0.02)
    cyl("HS_fuse-box__socket", (fx, fy + 0.08, fz + 0.11), 0.09, 0.035, M["amber"], axis="z", vertices=20)
    cyl("HS_fuse-box__socketCore", (fx, fy + 0.08, fz + 0.13), 0.055, 0.02, M["black"], axis="z", vertices=18)
    box("HS_fuse-box__lever", (fx, fy - 0.14, fz + 0.12), (0.18, 0.08, 0.06), M["red"], bevel=0.015)
    box("HS_fuse-box__warning", (fx - 0.19, fy + 0.24, fz + 0.11), (0.04, 0.07, 0.01), M["yellow"])
    sphere("HS_fuse-box__glow", (fx + 0.19, fy + 0.26, fz + 0.12), 0.028, M["amber"])

    # ---- 三闸刀开关（后墙中右，一排 A/B/C）HS_breaker-a/b/c ----
    for i, (bid, bxx) in enumerate((("breaker-a", 0.86), ("breaker-b", 1.16), ("breaker-c", 1.46))):
        # 注意：门在 x=1.45，改放门左上方？门洞 x[0.98,1.92] 会被门占据；把这排开关放到门左侧墙面 x[-0.05..0.55]?
        pass
    # 开关面板整体装在门左侧（x -0.08..0.72, y 1.45..2.0 之间空间不足，改为装在门右侧墙 x 2.1..2.95？）
    # 采用前厅控制柱方案：三只大闸刀在右侧控制台（更易点按，构图右下角）
    # 见下方控制台

    # ---- 出口门（后墙右）HS_door + 读卡器 ----
    dx, dz = 1.45, -2.94
    for nm, x in (("L", 0.93), ("R", 1.97)):
        box(f"DoorFrame_{nm}", (x, 1.12, dz - 0.02), (0.13, 2.28, 0.26), M["metal_d"], bevel=0.025)
    box("DoorFrame_Top", (dx, 2.24, dz - 0.02), (1.18, 0.13, 0.26), M["metal_d"], bevel=0.025)
    box("HS_door__leaf", (dx, 1.1, dz + 0.03), (0.9, 2.16, 0.1), M["metal_m"], bevel=0.025)
    # 门扇科技面板与警示条
    box("HS_door__panelTop", (dx, 1.7, dz + 0.09), (0.62, 0.52, 0.025), M["panel"], bevel=0.02)
    box("HS_door__panelBottom", (dx, 0.86, dz + 0.09), (0.62, 0.78, 0.025), M["panel"], bevel=0.02)
    box("HS_door__barGlow", (dx, 1.32, dz + 0.11), (0.52, 0.045, 0.02), M["cyan"])
    box("HS_door__hazard", (dx, 0.36, dz + 0.1), (0.74, 0.12, 0.02), M["yellow"])
    for i in range(5):
        box(f"HS_door__hazardStripe_{i}", (dx - 0.28 + i * 0.14, 0.36, dz + 0.115), (0.07, 0.125, 0.01), M["black"], rz=0.55)
    cyl("HS_door__wheel", (dx, 1.12, dz + 0.14), 0.2, 0.04, M["metal_d"], axis="z", vertices=24)
    torus("HS_door__wheelRing", (dx, 1.12, dz + 0.17), 0.2, 0.025, M["metal_l"], axis="z")
    cyl("HS_door__wheelHub", (dx, 1.12, dz + 0.19), 0.05, 0.06, M["amber"], axis="z", vertices=14)
    for i in range(4):
        a = i * math.pi / 4
        box(f"HS_door__wheelSpoke_{i}", (dx, 1.12, dz + 0.17), (0.4, 0.035, 0.03), M["metal_l"], rz=a)
    # 读卡器（门左）
    box("Env_CardReader", (0.78, 1.3, -2.92), (0.2, 0.26, 0.08), M["metal_d"], bevel=0.02)
    box("Env_CardReaderLed", (0.78, 1.37, -2.87), (0.12, 0.035, 0.02), M["red"])
    box("Env_CardReaderSlot", (0.78, 1.27, -2.87), (0.12, 0.025, 0.02), M["black"])

    # ---- 玻璃样本柜（右侧墙，门右边）HS_cabinet ----
    cbx, cbz = 2.42, -2.55
    box("Env_CabinetBody", (cbx, 1.3, cbz - 0.24), (0.9, 2.4, 0.1), M["metal_d"])
    box("Env_CabinetSideL", (cbx - 0.42, 1.3, cbz), (0.08, 2.4, 0.46), M["metal_m"], bevel=0.02)
    box("Env_CabinetSideR", (cbx + 0.42, 1.3, cbz), (0.08, 2.4, 0.46), M["metal_m"], bevel=0.02)
    box("Env_CabinetTop", (cbx, 2.48, cbz), (0.92, 0.1, 0.5), M["metal_m"], bevel=0.02)
    box("Env_CabinetBase", (cbx, 0.22, cbz), (0.92, 0.44, 0.5), M["metal_d"], bevel=0.02)
    for i, sy in enumerate((0.7, 1.2, 1.7, 2.2)):
        box(f"Env_CabinetShelf_{i}", (cbx, sy, cbz), (0.78, 0.04, 0.4), M["metal_m"])
    box("HS_cabinet__glass", (cbx, 1.55, cbz + 0.215), (0.76, 1.76, 0.03), M["glass"])
    # 柜内样本罐
    for i, (xx, yy, col) in enumerate(((cbx - 0.22, 0.84, M["green"]), (cbx + 0.02, 0.84, M["cyan"]), (cbx - 0.12, 1.36, M["magenta"]), (cbx + 0.16, 1.36, M["amber"]), (cbx - 0.02, 1.86, M["green"]))):
        cyl(f"Env_SpecimenJar_{i}", (xx, yy + 0.15, cbz + 0.05), 0.075, 0.26, M["glass"], axis="y", vertices=14)
        sphere(f"Env_SpecimenCore_{i}", (xx, yy + 0.15, cbz + 0.05), 0.045, col, seg=10, rings=7)
    box("HS_cabinet__take", (cbx + 0.0, 1.62, cbz + 0.24), (0.22, 0.14, 0.025), M["amber"], bevel=0.015, rz=0.2)
    box("HS_cabinet__takeStrip", (cbx + 0.0, 1.645, cbz + 0.258), (0.12, 0.03, 0.01), M["black"], rz=0.2)
    sphere("HS_cabinet__glow", (cbx - 0.36, 2.24, cbz + 0.25), 0.03, M["amber"])

    # ---- 实验台（前景左）----
    bench_x, bench_z = -0.95, 0.17
    box("Bench_Top", (bench_x, 0.96, bench_z), (2.1, 0.1, 0.88), M["metal_l"], bevel=0.035)
    box("Bench_TopInset", (bench_x, 1.012, bench_z), (1.92, 0.015, 0.7), M["panel"], bevel=0.012)
    box("Bench_Body", (bench_x, 0.5, bench_z - 0.05), (1.94, 0.82, 0.68), M["metal_m"], bevel=0.03)
    for i, (lx, lz) in enumerate(((bench_x - 0.94, bench_z - 0.36), (bench_x + 0.94, bench_z - 0.36), (bench_x - 0.94, bench_z + 0.38), (bench_x + 0.94, bench_z + 0.38))):
        box(f"Bench_Leg_{i}", (lx, 0.48, lz), (0.1, 0.96, 0.1), M["metal_d"], bevel=0.02)
    box("Bench_DrawerGlow", (bench_x, 0.62, bench_z + 0.3), (1.3, 0.035, 0.03), M["cyan"])
    # 抽屉分隔线
    for i, xx in enumerate((bench_x - 0.45, bench_x + 0.45)):
        box(f"Bench_Divider_{i}", (xx, 0.52, bench_z + 0.295), (0.025, 0.68, 0.03), M["metal_d"])
    # 显微镜 HS_microscope
    mx, mz = -1.55, 0.2
    box("Env_MicroscopeBase", (mx, 1.06, mz), (0.34, 0.06, 0.3), M["metal_d"], bevel=0.025)
    box("Env_MicroscopeArm", (mx, 1.3, mz - 0.1), (0.09, 0.46, 0.1), M["metal_m"], bevel=0.02)
    cyl("Env_MicroscopeTube", (mx, 1.14, mz + 0.02), 0.045, 0.34, M["metal_l"], axis="y", vertices=14)
    cyl("Env_MicroscopeLens", (mx, 1.33, mz + 0.04), 0.035, 0.14, M["cyan"], axis="y", vertices=12)
    cyl("Env_MicroscopeStage", (mx, 1.06, mz + 0.08), 0.1, 0.025, M["metal_l"], axis="y", vertices=14)
    box("Env_MicroscopeSlide", (mx, 1.085, mz + 0.1), (0.16, 0.015, 0.06), M["cyan"])
    torus("Env_MicroscopeKnob", (mx + 0.12, 1.12, mz - 0.02), 0.04, 0.016, M["metal_l"], axis="x")
    sphere("HS_microscope__glow", (mx + 0.1, 1.28, mz + 0.18), 0.035, M["cyan"])
    # 玻璃烧瓶与试管架
    for i, (fx2, fz2, rr, col) in enumerate(((-1.22, 0.33, 0.075, M["green"]), (-1.02, 0.12, 0.06, M["magenta"]), (-0.14, 0.36, 0.07, M["cyan"]))):
        cyl(f"Env_Flask_{i}", (fx2, 1.05, fz2), rr, 0.14, M["glass"], axis="y", vertices=16)
        sphere(f"Env_FlaskLiquid_{i}", (fx2, 1.05, fz2), rr * 0.78, col, scale=(1, 0.9, 1), seg=12, rings=8)
        cyl(f"Env_FlaskNeck_{i}", (fx2, 1.17, fz2), rr * 0.35, 0.14, M["glass"], axis="y", vertices=10)
    box("Env_TestTubeRack", (-1.24, 1.05, 0.0), (0.26, 0.06, 0.12), M["metal_m"], bevel=0.012)
    for i in range(4):
        cyl(f"Env_TestTube_{i}", (-1.34 + i * 0.065, 1.15, 0.0), 0.018, 0.22, [M["cyan"], M["green"], M["magenta"], M["amber"]][i], axis="y", vertices=10)
    # 终端 HS_terminal（实验台上斜屏）
    tx, ty, tz = -0.58, 1.26, -0.02
    box("HS_terminal__stand", (tx, 1.05, tz), (0.54, 0.06, 0.26), M["metal_d"], bevel=0.02)
    box("HS_terminal__neck", (tx, 1.15, tz - 0.03), (0.1, 0.18, 0.08), M["metal_m"], bevel=0.015)
    box("HS_terminal__screen", (tx, ty, tz), (0.64, 0.44, 0.07), M["metal_m"], bevel=0.025, rx=-0.16)
    box("HS_terminal__display", (tx, ty + 0.005, tz + 0.045), (0.55, 0.35, 0.02), M["screen"], bevel=0.012, rx=-0.16)
    for i in range(4):
        box(f"HS_terminal__codeLine_{i}", (tx - 0.05, ty + 0.11 - i * 0.072, tz + 0.062 + i * 0.012), (0.36 - (i % 2) * 0.1, 0.022, 0.01), M["cyan"], rx=-0.16)
    for i in range(3):
        box(f"HS_terminal__key_{i}", (tx - 0.12 + i * 0.12, 1.015, tz + 0.24), (0.07, 0.025, 0.07), M["metal_d"], bevel=0.01)
    sphere("HS_terminal__glow", (tx + 0.3, ty + 0.2, tz + 0.12), 0.03, M["cyan"])
    # 键盘
    box("Env_Keyboard", (-0.58, 1.03, 0.28), (0.44, 0.025, 0.16), M["metal_d"], bevel=0.015)
    for i in range(8):
        box(f"Env_Key_{i}", (-0.76 + i * 0.052, 1.048, 0.28), (0.036, 0.014, 0.04), M["metal_m"], bevel=0.004)

    # ---- 右侧控制柱：三闸刀开关 + 密码控制台 ----
    # 控制柱底座与斜台（右前景）
    pcx, pcz = 1.62, 0.32
    box("Env_PedestalBase", (pcx, 0.42, pcz), (0.92, 0.84, 0.66), M["metal_d"], bevel=0.035)
    box("Env_PedestalFront", (pcx, 0.5, pcz + 0.34), (0.72, 0.5, 0.05), M["metal_m"], bevel=0.02)
    box("Env_PedestalTop", (pcx, 0.88, pcz), (1.0, 0.09, 0.74), M["metal_l"], bevel=0.035)
    box("Env_PedestalInset", (pcx, 0.93, pcz + 0.02), (0.82, 0.015, 0.56), M["panel"], bevel=0.015)
    # 三个闸刀（横向一排，对应 A/B/C）
    for i, (bid, offx) in enumerate((("breaker-a", -0.28), ("breaker-b", 0.0), ("breaker-c", 0.28))):
        bx2, bz2 = pcx + offx, pcz - 0.16
        box(f"HS_{bid}__plinth", (bx2, 0.97, bz2), (0.2, 0.08, 0.24), M["metal_d"], bevel=0.02)
        box(f"HS_{bid}__slot", (bx2, 0.985, bz2 + 0.02), (0.08, 0.03, 0.2), M["black"], bevel=0.01)
        box(f"HS_{bid}__lever", (bx2, 1.08, bz2), (0.07, 0.26, 0.09), M["amber"], bevel=0.02, rx=-0.3)
        sphere(f"HS_{bid}__knob", (bx2, 1.21, bz2 + 0.07), 0.055, M["red"], seg=12, rings=8)
        sphere(f"HS_{bid}__glow", (bx2, 1.05, bz2 + 0.16), 0.03, [M["cyan"], M["cyan"], M["cyan"]][i])
    # 控制台密码盘：面板 + 大号三位滚轮
    box("HS_console__screen", (pcx, 1.02, pcz + 0.2), (0.78, 0.32, 0.08), M["metal_m"], bevel=0.025, rx=-0.55)
    box("HS_console__display", (pcx, 1.09, pcz + 0.235), (0.66, 0.22, 0.02), M["screen"], bevel=0.012, rx=-0.55)
    for i in range(3):
        box(f"HS_console__digit_{i}", (pcx - 0.19 + i * 0.19, 1.16, pcz + 0.27), (0.13, 0.16, 0.035), M["panel"], bevel=0.018, rx=-0.55)
        box(f"HS_console__digitGlow_{i}", (pcx - 0.19 + i * 0.19, 1.16, pcz + 0.295), (0.08, 0.1, 0.012), M["cyan"], rx=-0.55)
    sphere("HS_console__glow", (pcx + 0.35, 1.1, pcz + 0.32), 0.035, M["cyan"])
    sphere("HS_console__glow2", (pcx - 0.35, 1.1, pcz + 0.32), 0.035, M["cyan"])

    # ---- 侧墙设备与服务器机柜 ----
    for i, (zz, col) in enumerate(((-1.6, M["cyan"]), (-0.4, M["magenta"]), (0.8, M["green"]))):
        bx3 = -2.92
        box(f"Env_ServerRack_{i}", (bx3, 1.35, zz), (0.45, 2.3, 0.95), M["metal_d"], bevel=0.03)
        box(f"Env_ServerPanel_{i}", (bx3 + 0.24, 1.35, zz), (0.03, 2.0, 0.78), M["panel"])
        for k in range(7):
            box(f"Env_ServerLed_{i}_{k}", (bx3 + 0.262, 2.15 - k * 0.24, zz - 0.24), (0.018, 0.035, 0.1), col)
            box(f"Env_ServerLed2_{i}_{k}", (bx3 + 0.262, 2.15 - k * 0.24, zz + 0.05), (0.018, 0.035, 0.16), M["white"])
    # 右墙管道与阀门轮
    for i, yy in enumerate((0.9, 2.5)):
        cyl(f"Env_RightPipe_{i}", (2.98, yy, 0.2), 0.07, 6.2, M["metal_m"], axis="z", vertices=14)
    torus("Env_RightValve", (2.88, 1.55, 0.3), 0.2, 0.035, M["red"], axis="x")
    # 天花板垂落电缆弧线
    for i, (x1, x2, y_len) in enumerate(((-2.2, -1.2, 0.55), (0.8, 1.8, 0.7), (1.4, 2.4, 0.45))):
        cyl(f"Env_HangCable_{i}", ((x1 + x2) / 2, 3.18, -1.1 + i * 0.8), 0.022, abs(x2 - x1) + 0.15, M["black"], axis="x", rx=0.35, vertices=8)

    # ---- 天桥/前景小件：警示锥、推车 ----
    cyl("Env_StoolSeat", (-2.2, 0.62, 0.85), 0.22, 0.06, M["metal_m"], axis="y", vertices=20)
    cyl("Env_StoolStem", (-2.2, 0.34, 0.85), 0.045, 0.55, M["metal_l"], axis="y", vertices=12)
    cyl("Env_StoolBase", (-2.2, 0.05, 0.85), 0.24, 0.05, M["metal_d"], axis="y", vertices=20)


# ===========================================================================
# 船舱 · 幽灵船舱
# ===========================================================================
def build_cabin():
    random.seed(20261903)
    M = {
        "wall": mat("CabinWall", "#2c4a4d", 0.3, 0.6),
        "floor": mat("CabinFloor", "#46301f", 0.0, 0.55),
        "wood_d": mat("CabinWoodDark", "#2a1c12", 0.0, 0.55),
        "wood_m": mat("CabinWoodMid", "#5a3a22", 0.0, 0.5),
        "wood_l": mat("CabinWoodLight", "#87613a", 0.0, 0.52),
        "iron": mat("CabinIron", "#1d2426", 0.8, 0.48),
        "iron_l": mat("CabinIronLight", "#4c5a5c", 0.75, 0.4),
        "rust": mat("CabinRust", "#8a4a2d", 0.35, 0.68),
        "brass": mat("CabinBrass", "#c59443", 0.9, 0.28, coat=0.2),
        "gold": mat("CabinGold", "#f2c56a", 0.9, 0.24, emit="#ffce7a", emit_strength=0.5),
        "rope": mat("CabinRope", "#b59a6c", 0.0, 0.88),
        "paper": mat("CabinPaper", "#e4d2a9", 0.0, 0.85),
        "paper_d": mat("CabinPaperAged", "#b89a66", 0.0, 0.9),
        "ink": mat("CabinInk", "#1a130c", 0.0, 0.5),
        "red": mat("CabinRed", "#9a2f21", 0.0, 0.55),
        "warm": mat("CabinGlowWarm", "#ffd08a", 0.0, 0.3, emit="#ff9d3c", emit_strength=4.8),
        "teal": mat("CabinGlowTeal", "#8ef4e0", 0.0, 0.3, emit="#3dd9c0", emit_strength=3.4),
        "glass": mat("CabinGlassNight", "#0a1c2e", 0.05, 0.1, emit="#1a4468", emit_strength=0.85, alpha=0.55),
        "moon": mat("CabinMoon", "#f4e8bf", 0.0, 0.6, emit="#f4e8bf", emit_strength=2.2),
        "water": mat("CabinWater", "#0c2b3d", 0.1, 0.12, emit="#0e4e6a", emit_strength=0.5),
        "cloth": mat("CabinSailCloth", "#cbbd9a", 0.0, 0.9),
    }

    # ---- 地板 / 天花 / 墙 ----
    box("Shell_Floor", (0, -0.06, 0.125), (6.4, 0.12, 6.45), M["floor"])
    box("Shell_Ceiling", (0, 3.56, 0.125), (6.4, 0.12, 6.45), M["wood_d"])
    back_z = -3.04
    box("Wall_Back", (0, 1.75, back_z), (6.3, 3.5, 0.16), M["wall"])
    box("Wall_Left", (-3.16, 1.75, 0.1), (0.16, 3.5, 6.4), M["wall"])
    box("Wall_Right", (3.16, 1.75, 0.1), (0.16, 3.5, 6.4), M["wall"])
    # 船体木梁/肋骨（后墙、侧墙、天花板）
    for i, x in enumerate((-2.85, -1.95, -1.05, -0.05, 0.95, 2.85)):
        box(f"Env_Rib_{i}", (x, 1.75, -2.92), (0.16, 3.42, 0.2), M["wood_m"], bevel=0.025)
    for i, x in enumerate((-2.4, -1.2, 0.0, 1.2, 2.4)):
        box(f"Ceil_Beam_{i}", (0, 3.38, x), (6.3, 0.2, 0.22), M["wood_d"], bevel=0.03)
        box(f"Ceil_BeamTrim_{i}", (0, 3.28, x), (6.2, 0.08, 0.1), M["wood_m"])
    for s, nm in ((-1, "L"), (1, "R")):
        for i, zz in enumerate((-2.4, -1.2, 0.0, 1.2, 2.4)):
            box(f"Env_SideRib_{nm}_{i}", (s * 3.02, 1.75, zz), (0.2, 3.42, 0.16), M["wood_m"], bevel=0.025)
        box(f"Env_SideRail_{nm}", (s * 3.03, 1.0, 0.1), (0.14, 0.16, 6.3), M["wood_d"], bevel=0.02)
    # 铆钉（后墙铁板）
    for row, yy in enumerate((0.45, 1.5, 2.65, 3.32)):
        for col in range(13):
            xx = -2.95 + col * 0.48
            sphere(f"Env_Rivet_{row}_{col}", (xx, yy, -2.925), 0.033, M["iron_l"], scale=(1, 1, 0.5), seg=8, rings=5)
    # 踢脚板
    box("Env_BaseTrim", (0, 0.12, -2.93), (6.2, 0.22, 0.14), M["wood_d"], bevel=0.02)

    # ---- 舷窗（后墙左，两个）+ 月夜海面 ----
    for pi, (px, py, pr) in enumerate(((-2.2, 2.32, 0.36), (-0.95, 2.55, 0.28))):
        torus(f"Env_PortholeRing_{pi}", (px, py, -2.9), pr + 0.05, 0.06, M["brass"], axis="z", major_seg=36)
        torus(f"Env_PortholeBolt_{pi}", (px, py, -2.87), pr + 0.13, 0.022, M["iron"], axis="z", major_seg=28)
        for k in range(8):
            a = k * math.pi / 4
            sphere(f"Env_PortholeRivet_{pi}_{k}", (px + math.cos(a) * (pr + 0.09), py + math.sin(a) * (pr + 0.09), -2.855), 0.024, M["iron_l"], seg=8, rings=5)
        cyl(f"Env_PortholeGlass_{pi}", (px, py, -2.93), pr, 0.04, M["glass"], axis="z", vertices=32)
        # 月亮与海面
        sphere(f"Env_PortholeMoon_{pi}", (px + pr * 0.35, py + pr * 0.3, -2.9), pr * 0.22, M["moon"], scale=(1, 1, 0.35), seg=14, rings=8)
        box(f"Env_PortholeSea_{pi}", (px, py - pr * 0.56, -2.9), (pr * 1.7, pr * 0.34, 0.02), M["water"])
        for k in range(3):
            sphere(f"Env_PortholeCloud_{pi}_{k}", (px - pr * 0.45 + k * pr * 0.4, py + pr * 0.45 - (k % 2) * pr * 0.1, -2.895), pr * 0.22, M["cloth"], scale=(1.7, 0.45, 0.15), seg=10, rings=6)
        # 十字窗棂
        box(f"Env_PortholeBarV_{pi}", (px, py, -2.88), (0.03, pr * 2, 0.04), M["brass"])
        box(f"Env_PortholeBarH_{pi}", (px, py, -2.88), (pr * 2, 0.03, 0.04), M["brass"])

    # ---- 航海图墙板（后墙中左）HS_map ----
    mx, my, mz = -1.35, 1.86, -2.9
    box("Env_MapFrameTop", (mx, my + 0.5, mz), (1.36, 0.08, 0.09), M["wood_d"], bevel=0.02)
    box("Env_MapFrameBot", (mx, my - 0.5, mz), (1.36, 0.08, 0.09), M["wood_d"], bevel=0.02)
    box("Env_MapFrameL", (mx - 0.64, my, mz), (0.08, 0.92, 0.09), M["wood_d"], bevel=0.02)
    box("Env_MapFrameR", (mx + 0.64, my, mz), (0.08, 0.92, 0.09), M["wood_d"], bevel=0.02)
    box("HS_map__parchment", (mx, my, mz + 0.015), (1.2, 0.9, 0.03), M["paper"])
    # 地图上的海陆、航线、罗盘玫瑰
    for i, (ox, oy, sx, sy, col) in enumerate(((-0.3, 0.15, 0.36, 0.24, M["paper_d"]), (0.28, 0.08, 0.34, 0.3, M["paper_d"]), (-0.05, -0.26, 0.42, 0.16, M["paper_d"]))):
        cyl(f"HS_map__land_{i}", (mx + ox, my + oy, mz + 0.035), 0.12, 0.018, col, axis="z", vertices=7)
    for i in range(4):
        box(f"HS_map__route_{i}", (mx - 0.35 + i * 0.22, my + 0.12 - i * 0.09, mz + 0.04), (0.16, 0.028, 0.012), M["red"], rz=-0.4 + i * 0.35)
    torus("HS_map__rose", (mx + 0.38, my - 0.28, mz + 0.04), 0.1, 0.016, M["brass"], axis="z")
    for i in range(4):
        box(f"HS_map__roseSpoke_{i}", (mx + 0.38, my - 0.28, mz + 0.04), (0.18, 0.014, 0.012), M["ink"], rz=i * math.pi / 4)
    for i in range(3):
        cyl(f"Env_MapPin_{i}", (mx - 0.36 + i * 0.3, my + 0.32 - i * 0.12, mz + 0.07), 0.025, 0.07, M["red"], axis="z", vertices=10)
    sphere("HS_map__glow", (mx - 0.58, my + 0.44, mz + 0.08), 0.03, M["warm"])

    # ---- 出口门（后墙右）HS_door ----
    dx, dz = 1.42, -2.94
    for nm, x in (("L", 0.9), ("R", 1.94)):
        box(f"DoorFrame_{nm}", (x, 1.12, dz - 0.02), (0.14, 2.3, 0.26), M["wood_d"], bevel=0.025)
    box("DoorFrame_Top", (dx, 2.25, dz - 0.02), (1.2, 0.15, 0.26), M["wood_d"], bevel=0.025)
    box("HS_door__leaf", (dx, 1.11, dz + 0.03), (0.94, 2.18, 0.1), M["wood_m"], bevel=0.025)
    for i, (xx, yy, ww, hh) in enumerate(((dx - 0.21, 1.55, 0.32, 0.72), (dx + 0.21, 1.55, 0.32, 0.72), (dx - 0.21, 0.6, 0.32, 0.68), (dx + 0.21, 0.6, 0.32, 0.68))):
        box(f"HS_door__panel_{i}", (xx, yy, dz + 0.085), (ww, hh, 0.035), M["wood_d"], bevel=0.022)
    box("HS_door__ironBandTop", (dx, 1.74, dz + 0.1), (0.9, 0.12, 0.035), M["iron"], bevel=0.012)
    box("HS_door__ironBandBottom", (dx, 0.36, dz + 0.1), (0.9, 0.12, 0.035), M["iron"], bevel=0.012)
    for i in range(5):
        sphere(f"HS_door__boltTop_{i}", (dx - 0.36 + i * 0.18, 1.74, dz + 0.125), 0.028, M["iron_l"], scale=(1, 1, 0.6), seg=8, rings=5)
        sphere(f"HS_door__boltBot_{i}", (dx - 0.36 + i * 0.18, 0.36, dz + 0.125), 0.028, M["iron_l"], scale=(1, 1, 0.6), seg=8, rings=5)
    # 门上的舵轮把手
    cyl("HS_door__wheelHub", (dx, 1.15, dz + 0.13), 0.07, 0.08, M["brass"], axis="z", vertices=16)
    torus("HS_door__wheelRing", (dx, 1.15, dz + 0.17), 0.24, 0.032, M["brass"], axis="z", major_seg=32)
    for i in range(6):
        a = i * math.pi / 3
        box(f"HS_door__wheelSpoke_{i}", (dx, 1.15, dz + 0.16), (0.48, 0.035, 0.035), M["wood_d"], rz=a, bevel=0.008)
        sphere(f"HS_door__wheelTip_{i}", (dx + math.cos(a) * 0.27, 1.15 + math.sin(a) * 0.27, dz + 0.16), 0.04, M["brass"], seg=10, rings=6)
    # 门顶舷窗
    torus("HS_door__portRing", (dx, 1.96, dz + 0.08), 0.18, 0.035, M["brass"], axis="z")
    cyl("HS_door__portGlass", (dx, 1.96, dz + 0.09), 0.15, 0.03, M["glass"], axis="z", vertices=20)
    sphere("HS_door__portMoon", (dx + 0.04, 1.99, dz + 0.115), 0.045, M["moon"], scale=(1, 1, 0.3), seg=10, rings=6)
    sphere("HS_door__glow", (dx + 0.4, 2.04, dz + 0.13), 0.032, M["warm"])
    # 门旁船锚装饰
    box("Env_AnchorShank", (2.42, 1.45, -2.9), (0.07, 1.05, 0.06), M["iron"], bevel=0.012)
    torus("Env_AnchorRing", (2.42, 2.0, -2.89), 0.1, 0.025, M["iron"], axis="z")
    torus("Env_AnchorArms", (2.42, 1.02, -2.89), 0.32, 0.045, M["iron"], axis="z", major_seg=20, rx=0, ry=0)
    box("Env_AnchorStock", (2.42, 1.72, -2.89), (0.5, 0.06, 0.06), M["iron"], bevel=0.012)

    # ---- 曲柄插槽（后墙中右，门左）HS_crank-slot ----
    cx, cy, cz = 0.32, 1.72, -2.88
    box("Env_CrankPlate", (cx, cy, cz), (0.56, 0.62, 0.12), M["iron"], bevel=0.03)
    for i in range(4):
        sphere(f"Env_CrankBolt_{i}", (cx - 0.22 + (i % 2) * 0.44, cy - 0.24 + (i // 2) * 0.48, cz + 0.07), 0.035, M["iron_l"], scale=(1, 1, 0.6), seg=8, rings=5)
    cyl("HS_crank-slot__socket", (cx, cy, cz + 0.085), 0.15, 0.06, M["brass"], axis="z", vertices=24)
    box("HS_crank-slot__hole", (cx, cy, cz + 0.12), (0.13, 0.13, 0.03), M["ink"], rz=math.pi / 4)
    torus("HS_crank-slot__ring", (cx, cy, cz + 0.115), 0.1, 0.022, M["gear"], axis="z") if False else torus("HS_crank-slot__ring", (cx, cy, cz + 0.115), 0.1, 0.022, M["brass"], axis="z")
    box("HS_crank-slot__slot", (cx, cy, cz + 0.14), (0.06, 0.2, 0.02), M["ink"])
    sphere("HS_crank-slot__glow", (cx + 0.2, cy + 0.22, cz + 0.1), 0.032, M["warm"])
    # 曲柄连杆到阀门
    for i, yy in enumerate((1.12, 1.12)):
        cyl(f"Env_PipeMain_{i}", (-1.35, yy, -2.9), 0.06, 2.9, M["rust"], axis="x", vertices=16)

    # ---- 三个船用阀门（后墙左下方一排）HS_valve-a/b/c ----
    for vid, vx in (("valve-a", -1.9), ("valve-b", -1.35), ("valve-c", -0.8)):
        # 注意：地图下沿 y=1.36，阀门中心 y=1.02
        cyl(f"HS_{vid}__body", (vx, 1.02, -2.9), 0.1, 0.16, M["rust"], axis="z", vertices=14)
        cyl(f"HS_{vid}__stem", (vx, 1.02, -2.82), 0.045, 0.22, M["brass"], axis="z", vertices=12)
        torus(f"HS_{vid}__wheel", (vx, 1.02, -2.69), 0.17, 0.03, [(M["red"]), (M["teal"]), (M["brass"])][["valve-a", "valve-b", "valve-c"].index(vid)], axis="z", major_seg=24)
        for k in range(3):
            a = k * math.pi / 3
            box(f"HS_{vid}__spoke_{k}", (vx, 1.02, -2.69), (0.28, 0.025, 0.025), M["iron_l"], rz=a)
        sphere(f"HS_{vid}__hub", (vx, 1.02, -2.67), 0.045, M["brass"], seg=10, rings=6)
        sphere(f"HS_{vid}__glow", (vx + 0.18, 1.18, -2.74), 0.025, M["teal"])

    # ---- 海图桌（前景左）----
    tx, tz = -1.08, 0.16
    box("Table_Top", (tx, 0.95, tz), (1.9, 0.09, 0.94), M["wood_m"], bevel=0.03)
    box("Table_Inset", (tx, 1.0, tz), (1.7, 0.012, 0.76), M["wood_l"], bevel=0.008)
    box("Table_Apron", (tx, 0.8, tz + 0.4), (1.72, 0.18, 0.08), M["wood_d"], bevel=0.02)
    for i, (lx, lz) in enumerate(((tx - 0.84, tz - 0.36), (tx + 0.84, tz - 0.36), (tx - 0.84, tz + 0.38), (tx + 0.84, tz + 0.38))):
        box(f"Table_Leg_{i}", (lx, 0.45, lz), (0.11, 0.9, 0.11), M["wood_d"], bevel=0.022)
    # 航海日志 HS_logbook（摊开）
    lx, ly, lz = -1.42, 1.02, 0.26
    box("HS_logbook__cover", (lx, ly, lz), (0.62, 0.03, 0.42), M["red"], bevel=0.012, ry=0.14)
    box("HS_logbook__pageL", (lx - 0.15, ly + 0.022, lz), (0.28, 0.025, 0.36), M["paper"], bevel=0.006, ry=0.14)
    box("HS_logbook__pageR", (lx + 0.15, ly + 0.022, lz), (0.28, 0.025, 0.36), M["paper"], bevel=0.006, ry=0.14)
    for i in range(4):
        box(f"HS_logbook__lineL_{i}", (lx - 0.15, ly + 0.038, lz + 0.12 - i * 0.07), (0.18, 0.006, 0.015), M["ink"], ry=0.14)
        box(f"HS_logbook__lineR_{i}", (lx + 0.15, ly + 0.038, lz + 0.12 - i * 0.07), (0.18 - (i % 2) * 0.05, 0.006, 0.015), M["ink"], ry=0.14)
    box("HS_logbook__ribbon", (lx + 0.02, ly + 0.02, lz + 0.2), (0.05, 0.012, 0.28), M["red"], ry=0.14)
    sphere("HS_logbook__glow", (lx - 0.32, ly + 0.08, lz + 0.16), 0.03, M["warm"])
    # 罗盘 HS_compass
    cpx, cpy, cpz = -0.98, 1.045, 0.36
    cyl("HS_compass__case", (cpx, cpy, cpz), 0.13, 0.06, M["brass"], axis="y", vertices=24)
    cyl("HS_compass__face", (cpx, cpy + 0.035, cpz), 0.105, 0.015, M["paper"], axis="y", vertices=24)
    box("HS_compass__needleN", (cpx, cpy + 0.05, cpz + 0.04), (0.02, 0.012, 0.09), M["red"], ry=0.4)
    box("HS_compass__needleS", (cpx, cpy + 0.05, cpz - 0.035), (0.02, 0.012, 0.09), M["ink"], ry=0.4)
    torus("HS_compass__lid", (cpx + 0.16, cpy + 0.05, cpz - 0.05), 0.11, 0.016, M["brass"], axis="z", ry=0)
    sphere("HS_compass__glow", (cpx - 0.15, cpy + 0.1, cpz + 0.12), 0.028, M["warm"])
    # 无线电/信号台 HS_radio
    rdx, rdy, rdz = -0.46, 1.19, 0.12
    box("HS_radio__body", (rdx, rdy, rdz), (0.42, 0.3, 0.3), M["wood_d"], bevel=0.025)
    box("HS_radio__panel", (rdx, rdy + 0.01, rdz + 0.155), (0.34, 0.22, 0.025), M["iron"], bevel=0.015)
    cyl("HS_radio__dial", (rdx - 0.08, rdy + 0.04, rdz + 0.185), 0.06, 0.025, M["brass"], axis="z", vertices=18)
    cyl("HS_radio__knob", (rdx + 0.09, rdy + 0.04, rdz + 0.185), 0.035, 0.04, M["brass"], axis="z", vertices=14)
    box("HS_radio__meter", (rdx + 0.06, rdy - 0.06, rdz + 0.185), (0.14, 0.05, 0.015), M["teal"])
    cyl("HS_radio__antenna", (rdx - 0.17, rdy + 0.36, rdz - 0.06), 0.012, 0.56, M["iron_l"], axis="y", vertices=8, rx=0.12)
    sphere("HS_radio__glow", (rdx + 0.19, rdy + 0.14, rdz + 0.18), 0.03, M["teal"])
    # 信号电池（拾取：放在木桶顶）HS_barrel
    bxx, bzz = 1.95, 0.58
    cyl("Env_BarrelBody", (bxx, 0.48, bzz), 0.34, 0.86, M["wood_m"], axis="y", vertices=20)
    for i, yy in enumerate((0.2, 0.48, 0.76)):
        torus(f"Env_BarrelHoop_{i}", (bxx, yy, bzz), 0.345, 0.028, M["iron"], axis="y", major_seg=24)
    box("HS_barrel__take", (bxx, 0.97, bzz), (0.2, 0.18, 0.14), M["iron"], bevel=0.025, ry=0.3)
    box("HS_barrel__takeBand", (bxx, 1.0, bzz), (0.21, 0.055, 0.15), M["teal"], bevel=0.01, ry=0.3)
    sphere("HS_barrel__glow", (bxx + 0.05, 1.12, bzz + 0.05), 0.032, M["warm"])
    # 木箱（右侧背景）
    box("Env_CrateA", (2.35, 0.36, -1.55), (0.72, 0.72, 0.72), M["wood_m"], bevel=0.03, ry=0.18)
    box("Env_CrateAStripe", (2.35, 0.36, -1.18), (0.74, 0.14, 0.03), M["iron"], ry=0.18)
    box("Env_CrateB", (2.55, 0.26, -0.75), (0.52, 0.52, 0.52), M["wood_l"], bevel=0.025, ry=-0.2)
    # 舵轮装饰（后墙门上方）
    torus("Env_ShipWheel", (1.42, 2.82, -2.88), 0.34, 0.045, M["brass"], axis="z", major_seg=32)
    torus("Env_ShipWheelInner", (1.42, 2.82, -2.88), 0.2, 0.03, M["wood_d"], axis="z", major_seg=24)
    cyl("Env_ShipWheelHub", (1.42, 2.82, -2.84), 0.08, 0.09, M["brass"], axis="z", vertices=16)
    for i in range(8):
        a = i * math.pi / 4
        box(f"Env_ShipWheelSpoke_{i}", (1.42, 2.82, -2.86), (0.76, 0.04, 0.04), M["wood_d"], rz=a, bevel=0.008)
        sphere(f"Env_ShipWheelTip_{i}", (1.42 + math.cos(a) * 0.4, 2.82 + math.sin(a) * 0.4, -2.85), 0.05, M["brass"], seg=10, rings=6)

    # ---- 吊挂提灯（HS_lantern：内藏曲柄 key）----
    ltx, lty, ltz = 1.18, 2.2, 0.2
    cyl("Env_LanternChain", (ltx, 2.95, ltz), 0.018, 0.9, M["iron"], axis="y", vertices=8)
    torus("HS_lantern__ring", (ltx, 2.47, ltz), 0.1, 0.022, M["brass"], axis="z")
    cyl("HS_lantern__cap", (ltx, 2.38, ltz), 0.11, 0.08, M["brass"], axis="y", vertices=16, r2=0.05)
    box("HS_lantern__frameTop", (ltx, 2.3, ltz), (0.26, 0.04, 0.26), M["brass"], bevel=0.012)
    box("HS_lantern__frameBottom", (ltx, 1.98, ltz), (0.24, 0.04, 0.24), M["brass"], bevel=0.012)
    for i, (ox, oz) in enumerate(((-0.11, -0.11), (0.11, -0.11), (-0.11, 0.11), (0.11, 0.11))):
        box(f"HS_lantern__post_{i}", (ltx + ox, 2.14, ltz + oz), (0.03, 0.32, 0.03), M["brass"], bevel=0.008)
    box("HS_lantern__glass", (ltx, 2.14, ltz), (0.2, 0.28, 0.2), mat("CabinLanternGlass", "#ffd08a", 0.0, 0.2, emit="#ff9d3c", emit_strength=2.4, alpha=0.55))
    sphere("HS_lantern__flame", (ltx, 2.08, ltz), 0.07, M["warm"], scale=(0.8, 1.3, 0.8), seg=12, rings=8)
    # 曲柄钥匙（拾取物）
    cyl("HS_lantern__take", (ltx + 0.02, 2.23, ltz + 0.02), 0.025, 0.3, M["brass"], axis="z", vertices=10)
    cyl("HS_lantern__takeArm", (ltx + 0.02, 2.38, ltz + 0.02), 0.025, 0.16, M["brass"], axis="x", vertices=10)
    box("HS_lantern__takeBit", (ltx + 0.1, 2.38, ltz + 0.02), (0.05, 0.09, 0.04), M["gold"], bevel=0.01)
    sphere("HS_lantern__glow", (ltx - 0.16, 2.36, ltz + 0.08), 0.032, M["warm"])

    # ---- 强密码箱（前景右小台）HS_strongbox ----
    stx, stz = 0.22, 0.0
    cyl("Env_StrongStandBase", (stx, 0.04, stz), 0.26, 0.08, M["wood_d"], axis="y", vertices=20)
    cyl("Env_StrongStandStem", (stx, 0.48, stz), 0.07, 0.84, M["wood_m"], axis="y", vertices=14)
    cyl("Env_StrongStandTop", (stx, 0.92, stz), 0.34, 0.08, M["wood_m"], axis="y", vertices=24)
    torus("Env_StrongStandRim", (stx, 0.965, stz), 0.33, 0.022, M["brass"], axis="y")
    sbx, sby, sbz = stx, 1.13, stz
    box("HS_strongbox__body", (sbx, sby, sbz), (0.44, 0.3, 0.34), M["wood_d"], bevel=0.03)
    box("HS_strongbox__lid", (sbx, sby + 0.16, sbz), (0.46, 0.05, 0.36), M["rust"], bevel=0.018)
    for i, xx in enumerate((sbx - 0.17, sbx + 0.17)):
        box(f"HS_strongbox__strap_{i}", (xx, sby, sbz + 0.17), (0.065, 0.29, 0.025), M["brass"], bevel=0.01)
    cyl("HS_strongbox__dialBg", (sbx, sby, sbz + 0.185), 0.085, 0.035, M["brass"], axis="z", vertices=22)
    cyl("HS_strongbox__dialFace", (sbx, sby, sbz + 0.205), 0.06, 0.02, M["ink"], axis="z", vertices=20)
    cyl("HS_strongbox__dialKnob", (sbx, sby, sbz + 0.23), 0.024, 0.055, M["gold"], axis="z", vertices=12)
    box("HS_strongbox__latch", (sbx + 0.16, sby + 0.02, sbz + 0.19), (0.05, 0.1, 0.035), M["brass"], bevel=0.01)
    sphere("HS_strongbox__glow", (sbx - 0.19, sby + 0.17, sbz + 0.16), 0.03, M["warm"])

    # ---- 绳索盘、麻袋、桶、救生圈 ----
    for i in range(3):
        torus(f"Env_RopeCoil_{i}", (-2.55, 0.08 + i * 0.07, 0.7), 0.26 - i * 0.02, 0.055, M["rope"], axis="y", major_seg=24)
    box("Env_Sack", (-2.4, 0.3, -0.5), (0.6, 0.6, 0.48), M["cloth"], bevel=0.18)
    torus("Env_LifeRing", (2.92, 1.9, 0.15), 0.32, 0.09, M["red"], axis="x")
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        sphere(f"Env_LifeRingBand_{i}", (2.86, 1.9 + math.sin(a) * 0.32, 0.15 + math.cos(a) * 0.32), 0.07, M["paper"], scale=(0.3, 1, 0.75), seg=10, rings=6)
    # 船舵地板舱盖
    box("Env_Hatch", (0.0, 0.016, 1.65), (1.5, 0.03, 1.1), M["wood_m"], bevel=0.02)
    for i in range(4):
        box(f"Env_HatchSlat_{i}", (-0.55 + i * 0.37, 0.035, 1.65), (0.3, 0.012, 0.98), M["wood_l"])
    # 吊挂渔网/帆布
    box("Env_CeilingCloth", (-1.9, 3.12, 0.7), (1.4, 0.04, 0.9), M["cloth"], rx=0.12, ry=0.3, bevel=0.02)
    # 船体缆绳柱
    cyl("Env_Bollard", (2.55, 0.3, 1.7), 0.12, 0.6, M["iron"], axis="y", vertices=18)
    torus("Env_BollardTop", (2.55, 0.62, 1.7), 0.14, 0.04, M["iron_l"], axis="y")
    # 前景吊灯（静态暖光，与 HS_lantern 呼应）
    cyl("Env_MainLampChain", (0, 3.25, 0.4), 0.02, 0.45, M["iron"], axis="y", vertices=8)
    cyl("Env_MainLampShade", (0, 2.94, 0.4), 0.28, 0.16, M["brass"], axis="y", vertices=20, r2=0.1)
    sphere("Env_MainLampBulb", (0, 2.84, 0.4), 0.1, M["warm"], scale=(1, 1.15, 1), seg=14, rings=10)
    for i in range(4):
        a = i * math.pi / 2
        box(f"Env_MainLampBar_{i}", (math.sin(a) * 0.24, 2.94, 0.4 + math.cos(a) * 0.24), (0.04, 0.04, 0.3), M["iron"], ry=a)


BUILDERS = {
    "room-study": build_study,
    "room-lab": build_lab,
    "room-cabin": build_cabin,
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
        bpy.context.scene.name = f"esc_{name}"
        path = os.path.join(out_dir, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        built.append({"name": name, "bytes": os.path.getsize(path)})
        print(f"[escape-room-blender] built {name} ({os.path.getsize(path)} B)")
    print("[escape-room-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()