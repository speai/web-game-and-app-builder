#!/usr/bin/env python3
"""golf3d（迷你高尔夫 · Mini Golf 3D）原创 Blender 资产：
green（球道基座）/ rail（围栏单元）/ corner（围栏角柱）/ windmill（旋转风车）/ mover（移动光墙）/ bumper（弹力柱）/
boost（加速带）/ cup-flag（球洞旗杆）/ ball（高尔夫球）/ putter（推杆）/ trophy（冠军奖杯）/
env-garden / env-island / env-space（三世界球场周边场景道具）。
用法：blender -b --factory-startup --python assets-src/golf3d/blender/build_assets.py -- --out-dir assets-src/golf3d/blender [--only green,rail]
坐标约定：three (x, y-up, z) → Blender (x, -z, y)。球道顶面 y=0，球道基准尺寸 4.4 × 6.0，球半径 0.055，洞口半径 0.115。
"""
import argparse
import json
import math
import os
import random

import bmesh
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
        _set(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.05)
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


def sphere(name, pos, radius, material, scale=(1, 1, 1), seg=16, rings=10):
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


def torus(name, pos, major, minor, material, axis="y", major_seg=24, minor_seg=8, rx=0.0, ry=0.0, rz=0.0):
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


def _mesh_from_three(name, verts_three, faces, material, smooth=False, bevel=0.0):
    verts = [(x, -z, y) for (x, y, z) in verts_three]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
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
        bpy.ops.object.modifier_apply(modifier=mod.name)
        o.select_set(False)
    return o


def lathe(name, profile, material, pos=(0, 0, 0), seg=28, smooth=True, bevel=0.0):
    """profile: [(radius, local_y), ...] 自下而上；绕竖直轴旋转。"""
    verts = []
    rings = len(profile)
    for (r, py) in profile:
        for i in range(seg):
            th = 2 * PI * i / seg
            verts.append((pos[0] + r * math.cos(th), pos[1] + py, pos[2] + r * math.sin(th)))
    faces = []
    for k in range(rings - 1):
        for i in range(seg):
            a = k * seg + i
            b = k * seg + (i + 1) % seg
            c = (k + 1) * seg + (i + 1) % seg
            d = (k + 1) * seg + i
            faces.append((a, b, c, d))
    faces.append(tuple(reversed(range(seg))))
    faces.append(tuple((rings - 1) * seg + i for i in range(seg)))
    return _mesh_from_three(name, verts, faces, material, smooth=smooth, bevel=bevel)


def extrude_poly(name, pts, y0, y1, material, bevel=0.0, smooth=False):
    """pts: [(x, z), ...] 逆时针；沿 y 从 y0 拉伸到 y1。"""
    n = len(pts)
    verts = [(x, y0, z) for (x, z) in pts] + [(x, y1, z) for (x, z) in pts]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return _mesh_from_three(name, verts, faces, material, smooth=smooth, bevel=bevel)


def tri_prism(name, pts_xy, z0, z1, material, bevel=0.0):
    """竖直平面内的三角/多边形薄片：pts_xy 为 (x, y) 轮廓，沿 z 从 z0 拉伸到 z1。"""
    n = len(pts_xy)
    verts = [(x, y, z0) for (x, y) in pts_xy] + [(x, y, z1) for (x, y) in pts_xy]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return _mesh_from_three(name, verts, faces, material, bevel=bevel)


def save(name):
    out = os.path.join(OUT_DIR, f"{name}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=out)
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris = 0
    for o in objects:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    info = {"name": name, "blend": out, "bytes": os.path.getsize(out), "objects": len(objects), "triangles": tris, "materials": len(bpy.data.materials)}
    print("[golf3d-blender] " + json.dumps(info))
    return info


# ===========================================================================
# 球道基座（green.glb）：顶面 4.4×6.0，顶面 y=0，整体可被 app 按 (w/4.4, d/6.0) 缩放
# ===========================================================================
def build_green():
    m_turf = mat("GolfFairway", "#1f8a44", roughness=0.88)
    m_trim = mat("GolfRailTrim", "#f3ead6", roughness=0.4, coat=0.3)
    m_base = mat("GolfGround", "#8b8f96", roughness=0.82)
    m_accent = mat("GolfAccent", "#d9a441", metallic=1.0, roughness=0.22)

    box("GreenTurf", (0, -0.035, 0), (4.4, 0.07, 6.0), m_turf, bevel=0.03)
    # 果岭旗杆插孔下方的收边石圈（球洞本体由 cup-flag 单独放置）
    box("GreenTrim", (0, -0.115, 0), (4.56, 0.09, 6.16), m_trim, bevel=0.045)
    box("GreenBase", (0, -0.27, 0), (4.32, 0.22, 5.92), m_base, bevel=0.08)
    # 四角金色包角钉 + 底脚
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(f"GreenCornerCap{sx}{sz}", (sx * 2.2, -0.11, sz * 2.92), (0.2, 0.14, 0.2), m_accent, bevel=0.04)
            cyl(f"GreenFoot{sx}{sz}", (sx * 1.86, -0.4, sz * 2.6), 0.14, 0.1, m_trim, vertices=18, bevel=0.02)
    # 长边中段装饰金条
    for sx in (-1, 1):
        box(f"GreenStud{sx}", (sx * 2.25, -0.115, 0), (0.06, 0.1, 0.72), m_accent, bevel=0.025)
    return save("green")


# ===========================================================================
# 围栏单元（rail.glb）：沿 x 长度 1.0，高 0.24，厚 0.16，中心在原点（放置时 y=0）
# ===========================================================================
def build_rail():
    m_rail = mat("GolfRail", "#e9e2d0", roughness=0.46, coat=0.2)
    m_cap = mat("GolfRailCap", "#d9a441", metallic=1.0, roughness=0.24)
    box("RailBody", (0, 0.105, 0), (1.0, 0.21, 0.16), m_rail, bevel=0.03)
    box("RailCap", (0, 0.226, 0), (1.0, 0.03, 0.195), m_cap, bevel=0.014)
    # 两端竖嵌条
    for sx in (-1, 1):
        box(f"RailEnd{sx}", (sx * 0.475, 0.105, 0), (0.035, 0.225, 0.185), m_cap, bevel=0.01)
    return save("rail")


# ===========================================================================
# 围栏角柱（corner.glb）：0.26×0.36×0.26
# ===========================================================================
def build_corner():
    m_rail = mat("GolfRail", "#e9e2d0", roughness=0.46, coat=0.2)
    m_cap = mat("GolfRailCap", "#d9a441", metallic=1.0, roughness=0.24)
    box("CornerBase", (0, 0.11, 0), (0.28, 0.22, 0.28), m_rail, bevel=0.04)
    box("CornerCap", (0, 0.245, 0), (0.32, 0.05, 0.32), m_cap, bevel=0.02)
    sphere("CornerFinial", (0, 0.315, 0), 0.075, m_cap, seg=16, rings=10)
    return save("corner")


# ===========================================================================
# 风车（windmill.glb）：WindmillBase 固定柱座 + WindmillRotor 可绕 y 轴旋转的叶片（2 叶 = 贯穿中轴的横杆）
# 叶片半长 1.0（单位），宽（z 向）1.0 → app 按 len / width 缩放；转子中心在原点
# ===========================================================================
def build_windmill():
    m_rail = mat("GolfRail", "#e9e2d0", roughness=0.46, coat=0.2)
    m_cap = mat("GolfRailCap", "#d9a441", metallic=1.0, roughness=0.24)
    m_accent = mat("GolfAccent", "#d9a441", metallic=1.0, roughness=0.22)
    m_glow = mat("GolfGlow", "#ffd27a", emit="#ffd27a", emit_strength=2.2, roughness=0.4)
    m_blade = mat("GolfRailCap", "#d9a441", metallic=1.0, roughness=0.24)
    # 固定底座
    cyl("WindmillBase", (0, 0.1, 0), 0.3, 0.2, m_rail, vertices=24, bevel=0.04)
    cyl("WindmillShaft", (0, 0.36, 0), 0.075, 0.52, m_rail, vertices=18, bevel=0.015)
    cyl("WindmillCollar", (0, 0.2, 0), 0.2, 0.06, m_cap, vertices=24, bevel=0.015)
    torus("WindmillRing", (0, 0.33, 0), 0.16, 0.022, m_glow, major_seg=24, minor_seg=8)
    sphere("WindmillCap", (0, 0.66, 0), 0.1, m_cap, seg=16, rings=10)
    # 旋转叶片：沿 ±x 的横杆（半长 1.0）+ 中轴套筒
    box("WindmillRotor", (0, 0.1, 0), (2.0, 0.085, 1.0), m_blade, bevel=0.03)
    box("RotorStripeA", (0.5, 0.1, 0), (0.08, 0.095, 1.02), m_rail, bevel=0.02)
    box("RotorStripeB", (-0.5, 0.1, 0), (0.08, 0.095, 1.02), m_rail, bevel=0.02)
    cyl("RotorHub", (0, 0.1, 0), 0.15, 0.22, m_accent, vertices=24, bevel=0.03)
    return save("windmill")


# ===========================================================================
# 移动光墙（mover.glb）：沿 x 宽 1.0（app 按 w 缩放），深 0.26，高 0.26
# ===========================================================================
def build_mover():
    m_rail = mat("GolfRail", "#2a3340", roughness=0.45, coat=0.3)
    m_cap = mat("GolfRailCap", "#cdd6e0", metallic=0.9, roughness=0.24)
    m_glow = mat("GolfGlow", "#59e6ff", emit="#59e6ff", emit_strength=2.6, roughness=0.3)
    box("MoverFrame", (0, 0.13, 0), (1.0, 0.26, 0.26), m_rail, bevel=0.05)
    box("MoverGlow", (0, 0.14, 0), (0.86, 0.2, 0.275), m_glow, bevel=0.035)
    for sx in (-1, 1):
        box(f"MoverCap{sx}", (sx * 0.5, 0.13, 0), (0.07, 0.3, 0.3), m_cap, bevel=0.025)
        box(f"MoverBase{sx}", (sx * 0.5, 0.03, 0), (0.12, 0.06, 0.34), m_cap, bevel=0.02)
    return save("mover")


# ===========================================================================
# 弹力柱（bumper.glb）：基准半径 0.30（app 按 r/0.3 等比缩放）
# ===========================================================================
def build_bumper():
    m_body = mat("GolfBumper", "#e74c3c", roughness=0.38, coat=0.3)
    m_band = mat("GolfRailTrim", "#f6f1e6", roughness=0.4)
    m_cap = mat("GolfAccent", "#d9a441", metallic=1.0, roughness=0.22)
    cyl("BumperBase", (0, 0.04, 0), 0.31, 0.08, m_cap, vertices=28, bevel=0.02)
    cyl("BumperBody", (0, 0.17, 0), 0.27, 0.24, m_body, vertices=28, bevel=0.05)
    torus("BumperBandLo", (0, 0.11, 0), 0.255, 0.03, m_band, major_seg=28, minor_seg=8)
    torus("BumperBandHi", (0, 0.23, 0), 0.255, 0.03, m_band, major_seg=28, minor_seg=8)
    sphere("BumperCap", (0, 0.315, 0), 0.21, m_cap, scale=(1, 0.5, 1), seg=24, rings=12)
    return save("bumper")


# ===========================================================================
# 加速带（boost.glb）：1×1 平面，箭头指向 -z（前方），app 按 (w, d) 缩放并旋转
# ===========================================================================
def build_boost():
    m_plate = mat("GolfBoostPlate", "#12324a", roughness=0.5, coat=0.3)
    m_glow = mat("GolfGlow", "#ffd166", emit="#ffd166", emit_strength=2.4, roughness=0.35)
    m_edge = mat("GolfRailCap", "#8fd8ff", metallic=0.6, roughness=0.25)
    box("BoostPlate", (0, 0.012, 0), (1.0, 0.024, 1.0), m_plate, bevel=0.02)
    for sx in (-1, 1):
        box(f"BoostEdge{sx}", (sx * 0.47, 0.016, 0), (0.05, 0.034, 0.98), m_edge, bevel=0.012)
    # 三枚指向 -z 的 V 形箭头
    for k, zc in enumerate((0.28, 0.0, -0.28)):
        for sx in (-1, 1):
            box(f"BoostChevron{k}{sx}", (sx * 0.13, 0.028, zc), (0.34, 0.022, 0.075), m_glow, bevel=0.012, ry=sx * 0.62)
    return save("boost")


# ===========================================================================
# 球洞 + 旗杆（cup-flag.glb）：球洞位于原点，旗杆竖直向上
# ===========================================================================
def build_cup_flag():
    m_hole = mat("GolfHole", "#0b0e0c", roughness=0.95)
    m_ring = mat("GolfAccent", "#d9a441", metallic=1.0, roughness=0.2)
    m_pole = mat("GolfPole", "#f7f4ec", roughness=0.3, metallic=0.35)
    m_flag = mat("GolfFlag", "#e23c3c", roughness=0.62)
    m_flag_hi = mat("GolfFlagHi", "#ffd166", roughness=0.55)
    cyl("CupDisc", (0, 0.006, 0), 0.112, 0.012, m_hole, vertices=32, smooth=True)
    torus("CupRing", (0, 0.012, 0), 0.118, 0.018, m_ring, major_seg=32, minor_seg=8)
    cyl("FlagPole", (0, 0.56, 0), 0.014, 1.04, m_pole, vertices=14)
    sphere("FlagFinial", (0, 1.1, 0), 0.042, m_ring, seg=16, rings=10)
    # 三角旗：从旗杆向右飘出
    tri_prism("FlagCloth", [(0.012, 1.03), (0.012, 0.79), (0.38, 0.91)], -0.008, 0.008, m_flag, bevel=0.004)
    tri_prism("FlagStripe", [(0.012, 0.955), (0.012, 0.88), (0.2, 0.918)], -0.011, 0.011, m_flag_hi)
    return save("cup-flag")


# ===========================================================================
# 高尔夫球（ball.glb）：半径 0.055，UV 球（app 绑定程序化凹坑法线贴图）
# ===========================================================================
def build_ball():
    m_ball = mat("GolfBall", "#fbfbf6", roughness=0.22, coat=0.55, metallic=0.0)
    sphere("Ball", (0, 0, 0), 0.055, m_ball, seg=48, rings=24)
    return save("ball")


# ===========================================================================
# 推杆（putter.glb）：杆头在原点，杆身斜向上
# ===========================================================================
def build_putter():
    m_grip = mat("PutterGrip", "#1b1b1f", roughness=0.8)
    m_shaft = mat("PutterShaft", "#cfd4da", metallic=1.0, roughness=0.2)
    m_head = mat("PutterHead", "#d7dce2", metallic=1.0, roughness=0.18)
    m_face = mat("PutterFace", "#2e3440", roughness=0.5)
    m_accent = mat("GolfAccent", "#d9a441", metallic=1.0, roughness=0.22)
    box("PutterHead", (0, 0.03, 0.0), (0.22, 0.06, 0.065), m_head, bevel=0.018)
    box("PutterFace", (0, 0.03, -0.03), (0.2, 0.05, 0.012), m_face, bevel=0.005)
    box("PutterSole", (0, 0.004, 0.0), (0.16, 0.012, 0.05), m_accent, bevel=0.006)
    cyl("PutterHosel", (0.075, 0.075, 0.0), 0.022, 0.075, m_shaft, vertices=14, bevel=0.006)
    cyl("PutterShaft", (0.085, 0.5, 0.0), 0.015, 0.86, m_shaft, vertices=14, ry=0.04)
    cyl("PutterGrip", (0.1, 0.87, 0.0), 0.029, 0.28, m_grip, vertices=16, bevel=0.012, ry=0.04)
    cyl("PutterGripRing", (0.094, 0.735, 0.0), 0.031, 0.03, m_accent, vertices=16, ry=0.04)
    return save("putter")


# ===========================================================================
# 冠军奖杯（trophy.glb）
# ===========================================================================
def build_trophy():
    m_gold = mat("TrophyGold", "#e3b345", metallic=1.0, roughness=0.18)
    m_gold_d = mat("TrophyGoldDark", "#a87a22", metallic=1.0, roughness=0.3)
    m_base = mat("TrophyMarble", "#efe8da", roughness=0.22, coat=0.6)
    m_plaque = mat("TrophyPlaque", "#1f2a1c", roughness=0.4)
    m_ball = mat("GolfBall", "#fbfbf6", roughness=0.22, coat=0.55)
    box("TrophyBase", (0, 0.045, 0), (0.26, 0.09, 0.26), m_base, bevel=0.02)
    box("TrophyBaseTrim", (0, 0.095, 0), (0.21, 0.02, 0.21), m_gold, bevel=0.01)
    box("TrophyPlaque", (0, 0.05, 0.132), (0.14, 0.04, 0.008), m_plaque, bevel=0.004)
    lathe("TrophyStem", [(0.07, 0.105), (0.04, 0.14), (0.032, 0.2), (0.06, 0.235)], m_gold, seg=22, smooth=True)
    lathe("TrophyCup", [(0.055, 0.235), (0.1, 0.27), (0.125, 0.34), (0.13, 0.43), (0.125, 0.5), (0.142, 0.52), (0.12, 0.52), (0.115, 0.48)], m_gold, seg=28, smooth=True)
    for s in (-1, 1):
        torus(f"TrophyHandle{s}", (s * 0.145, 0.4, 0), 0.085, 0.016, m_gold_d, axis="z", major_seg=22, minor_seg=7)
    sphere("TrophyBall", (0, 0.545, 0), 0.082, m_ball, seg=24, rings=14)
    return save("trophy")


# ===========================================================================
# 世界一 · 庄园花园环境（env-garden.glb）
# ===========================================================================
def build_env_garden():
    rnd = random.Random(11)
    m_leaf = mat("GardenLeaf", "#2f8f46", roughness=0.82)
    m_leaf_d = mat("GardenLeafDark", "#1e6b36", roughness=0.85)
    m_trunk = mat("GardenTrunk", "#6e4a2f", roughness=0.85)
    m_stone = mat("GardenStone", "#d9d2c2", roughness=0.72)
    m_stone_d = mat("GardenStoneDark", "#b8b0a0", roughness=0.78)
    m_water = mat("GardenWater", "#5fc7e8", roughness=0.12, metallic=0.12, coat=0.6)
    m_glow = mat("GolfGlow", "#ffd27a", emit="#ffd27a", emit_strength=2.4, roughness=0.4)
    m_wood = mat("GardenWood", "#f2ead8", roughness=0.45, coat=0.25)
    m_gold = mat("GardenGold", "#d9a441", metallic=1.0, roughness=0.24)
    m_pink = mat("GardenFlowerPink", "#ff7fa6", roughness=0.6)
    m_yel = mat("GardenFlowerYellow", "#ffd75e", roughness=0.6)
    m_white = mat("GardenFlowerWhite", "#fff6ee", roughness=0.6)
    m_rose = mat("GardenFlowerRose", "#e84a6f", roughness=0.6)

    # 两侧修剪绿篱 + 球形修剪树
    for sx in (-1, 1):
        box(f"Hedge{sx}", (sx * 2.78, 0.3, 0.2), (0.46, 0.6, 4.3), m_leaf, bevel=0.16, smooth=True)
        box(f"HedgeTop{sx}", (sx * 2.78, 0.62, 0.2), (0.34, 0.14, 4.0), m_leaf_d, bevel=0.06, smooth=True)
        for k, zz in enumerate((-1.75, 0.15, 2.05)):
            sphere(f"Topiary{sx}{k}", (sx * 2.78, 0.82, zz), 0.3, m_leaf_d, seg=18, rings=12)
        # 绿篱上的花簇
        for k in range(26):
            zz = -1.85 + k * 0.16 + rnd.uniform(-0.03, 0.03)
            xx = sx * (2.78 + rnd.uniform(-0.2, 0.2))
            mm = (m_pink, m_yel, m_white, m_rose)[k % 4]
            sphere(f"Blossom{sx}{k}", (xx, 0.56 + rnd.uniform(0.0, 0.14), zz), 0.065 + rnd.uniform(0, 0.02), mm, seg=10, rings=7)

    # 四角大树
    for i, (sx, sz) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        tx, tz = sx * 3.55, sz * 3.62
        cyl(f"TreeTrunk{i}", (tx, 0.62, tz), 0.15, 1.24, m_trunk, vertices=14, bevel=0.03, r2=0.095)
        cyl(f"TreeRoot{i}", (tx, 0.07, tz), 0.24, 0.14, m_trunk, vertices=14, bevel=0.04)
        sphere(f"TreeCanopyA{i}", (tx, 1.62, tz), 0.72, m_leaf, scale=(1.05, 0.86, 1.05), seg=20, rings=12)
        sphere(f"TreeCanopyB{i}", (tx + sx * 0.32, 1.34, tz + sz * 0.2), 0.46, m_leaf_d, seg=18, rings=10)
        sphere(f"TreeCanopyC{i}", (tx - sx * 0.18, 1.92, tz - sz * 0.22), 0.44, m_leaf, seg=18, rings=10)

    # 石灯笼 ×4（暖光）
    for i, (sx, sz) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        lx, lz = sx * 2.55, sz * 3.05
        box(f"LanternBase{i}", (lx, 0.06, lz), (0.34, 0.12, 0.34), m_stone_d, bevel=0.03)
        cyl(f"LanternPillar{i}", (lx, 0.4, lz), 0.075, 0.58, m_stone, vertices=12, bevel=0.015)
        box(f"LanternHouse{i}", (lx, 0.78, lz), (0.27, 0.22, 0.27), m_stone, bevel=0.03)
        box(f"LanternGlow{i}", (lx, 0.78, lz), (0.29, 0.13, 0.16), m_glow, bevel=0.02)
        box(f"LanternGlow2{i}", (lx, 0.78, lz), (0.16, 0.13, 0.29), m_glow, bevel=0.02)
        cyl(f"LanternRoof{i}", (lx, 0.96, lz), 0.27, 0.16, m_gold, vertices=4, r2=0.03, smooth=False)

    # 北端喷泉（三层石雕 + 水面）
    lathe("FountainBasin", [(0.56, 0.0), (0.64, 0.06), (0.62, 0.17), (0.52, 0.2), (0.5, 0.1)], m_stone, pos=(0, 0, -4.05), seg=32)
    cyl("FountainWater", (0, 0.17, -4.05), 0.5, 0.02, m_water, vertices=32)
    lathe("FountainPedestal", [(0.14, 0.18), (0.1, 0.44), (0.17, 0.5), (0.24, 0.56), (0.21, 0.62), (0.04, 0.64), (0.03, 0.8), (0.1, 0.84)], m_stone, pos=(0, 0, -4.05), seg=22)
    cyl("FountainWaterTop", (0, 0.905, -4.05), 0.16, 0.015, m_water, vertices=22)
    sphere("FountainJet", (0, 1.0, -4.05), 0.06, m_water, scale=(1, 1.5, 1), seg=14, rings=8)

    # 南端发球台前的踏脚石 + 玫瑰拱门柱
    for k, zz in enumerate((3.72, 4.42, 5.12)):
        cyl(f"SteppingStone{k}", (0.05 * (-1) ** k, 0.02, zz), 0.3 - k * 0.02, 0.04, m_stone_d, vertices=16, bevel=0.015)
    for sx in (-1, 1):
        box(f"ArchPillar{sx}", (sx * 1.72, 1.05, 3.32), (0.17, 2.1, 0.17), m_wood, bevel=0.03)
        box(f"ArchBase{sx}", (sx * 1.72, 0.1, 3.32), (0.28, 0.2, 0.28), m_stone, bevel=0.04)
        sphere(f"ArchRose{sx}", (sx * 1.72, 2.18, 3.32), 0.16, m_rose, seg=14, rings=9)
    torus("ArchTop", (0, 2.25, 3.32), 1.72, 0.055, m_wood, axis="z", major_seg=28, minor_seg=8, rx=0.0)
    # 拱门上的花藤
    for k in range(9):
        th = PI * (k + 0.5) / 9
        fx = math.cos(th) * 1.72
        fy = 2.25 + math.sin(th) * 1.72
        mm = (m_rose, m_pink, m_white)[k % 3]
        sphere(f"ArchBloom{k}", (fx, fy, 3.32), 0.085, mm, seg=10, rings=7)
    return save("env-garden")


# ===========================================================================
# 世界二 · 热带海岛环境（env-island.glb）
# ===========================================================================
def build_env_island():
    rnd = random.Random(22)
    m_trunk = mat("IslandTrunk", "#9a6b42", roughness=0.85)
    m_trunk_d = mat("IslandTrunkDark", "#7a5232", roughness=0.88)
    m_leaf = mat("IslandLeaf", "#2fa855", roughness=0.72)
    m_leaf_d = mat("IslandLeafDark", "#1e8846", roughness=0.76)
    m_rock = mat("IslandRock", "#8e8a82", roughness=0.86)
    m_rock_d = mat("IslandRockDark", "#6d6a64", roughness=0.9)
    m_sand = mat("IslandSandDeco", "#f1e3c3", roughness=0.82)
    m_flame = mat("GolfGlow", "#ff9a3c", emit="#ff9a3c", emit_strength=3.0, roughness=0.4)
    m_wood = mat("IslandWood", "#8a5a34", roughness=0.72)
    m_coral = mat("IslandCoral", "#ff7a59", roughness=0.62)
    m_coral2 = mat("IslandCoralPink", "#ff9fb2", roughness=0.62)
    m_shell = mat("IslandShell", "#fff2df", roughness=0.45, coat=0.3)
    m_surf_a = mat("IslandSurfTeal", "#19b3a6", roughness=0.32, coat=0.5)
    m_surf_b = mat("IslandSurfSun", "#ffd34d", roughness=0.32, coat=0.5)
    m_coco = mat("IslandCoconut", "#5b3a22", roughness=0.8)

    def palm(i, tx, tz, lean_x, lean_z, scale=1.0):
        # 五段弯斜树干
        n = 5
        px, pz, py = tx, tz, 0.0
        for k in range(n):
            seg_h = 0.52 * scale
            px += lean_x * (0.28 + 0.1 * k) * scale / n * 2.2
            pz += lean_z * (0.28 + 0.1 * k) * scale / n * 2.2
            py += seg_h * 0.92
            r = (0.15 - k * 0.018) * scale
            cyl(f"PalmTrunk{i}_{k}", (px, py - seg_h * 0.44, pz), r, seg_h * 1.06, m_trunk if k % 2 == 0 else m_trunk_d, vertices=12, bevel=0.02, rx=lean_z * 0.16, rz=-lean_x * 0.16)
        crown_y = py + 0.05
        sphere(f"PalmCrown{i}", (px, crown_y, pz), 0.2 * scale, m_leaf_d, seg=14, rings=8)
        for k in range(7):
            th = (k / 7.0) * 2 * PI + i * 0.4
            dx, dz = math.cos(th), math.sin(th)
            # 近段 + 垂下的远段
            box(f"PalmFrondA{i}_{k}", (px + dx * 0.42 * scale, crown_y + 0.04 * scale, pz + dz * 0.42 * scale), (0.86 * scale, 0.045 * scale, 0.24 * scale), m_leaf if k % 2 == 0 else m_leaf_d, bevel=0.018, ry=th)
            box(f"PalmFrondB{i}_{k}", (px + dx * 1.0 * scale, crown_y - 0.2 * scale, pz + dz * 1.0 * scale), (0.62 * scale, 0.04 * scale, 0.16 * scale), m_leaf, bevel=0.014, ry=th)
        for k in range(3):
            th = k * 2.1 + i
            sphere(f"PalmNut{i}_{k}", (px + math.cos(th) * 0.16, crown_y - 0.1, pz + math.sin(th) * 0.16), 0.085 * scale, m_coco, seg=12, rings=8)

    palm(0, -3.35, -3.55, -0.5, -0.4, 1.05)
    palm(1, 3.35, -3.5, 0.55, -0.45, 1.0)
    palm(2, -3.45, 3.55, -0.35, 0.5, 1.1)
    palm(3, 3.45, 3.7, 0.4, 0.45, 0.95)

    # 礁石群
    rocks = [(-2.65, -2.55, 0.36), (2.72, -2.4, 0.42), (-2.75, 2.55, 0.3), (2.62, 2.5, 0.34), (0.95, -3.55, 0.3), (-1.15, 3.95, 0.26), (4.05, 0.9, 0.38), (-4.0, -0.6, 0.32)]
    for i, (x, z, r) in enumerate(rocks):
        ico(f"ReefRock{i}", (x, r * 0.42, z), r, m_rock if i % 2 == 0 else m_rock_d, scale=(1.2, 0.72, 0.95), sub=2, smooth=False, ry=i * 0.6, rz=i * 0.35)

    # 提基火把 ×2
    for sx in (-1, 1):
        tx, tz = sx * 2.35, 3.15
        cyl(f"TikiPole{sx}", (tx, 0.62, tz), 0.05, 1.24, m_wood, vertices=12, bevel=0.012)
        cyl(f"TikiCup{sx}", (tx, 1.26, tz), 0.14, 0.1, m_wood, vertices=14, r2=0.17, bevel=0.02)
        sphere(f"TikiFlame{sx}", (tx, 1.42, tz), 0.11, m_flame, scale=(1, 1.55, 1), seg=14, rings=9)
        torus(f"TikiBand{sx}", (tx, 0.55, tz), 0.06, 0.018, m_coral, major_seg=14, minor_seg=6)

    # 冲浪板斜插在沙滩上（右前）
    box("SurfBoardA", (3.35, 0.72, 4.45), (0.24, 1.56, 0.055), m_surf_a, bevel=0.06, rz=0.2, rx=-0.12)
    box("SurfStripe", (3.35, 0.72, 4.475), (0.055, 1.5, 0.06), m_surf_b, bevel=0.02, rz=0.2, rx=-0.12)
    # 海星 ×2 + 贝壳
    for i, (x, z) in enumerate(((-2.35, 3.85), (2.1, -3.15))):
        for k in range(5):
            th = k * 2 * PI / 5 + i * 0.5
            box(f"Starfish{i}_{k}", (x + math.cos(th) * 0.1, 0.025, z + math.sin(th) * 0.1), (0.19, 0.035, 0.06), m_coral if i == 0 else m_coral2, bevel=0.02, ry=th)
        sphere(f"StarfishHub{i}", (x, 0.03, z), 0.07, m_coral if i == 0 else m_coral2, scale=(1, 0.4, 1), seg=12, rings=7)
    for k, (x, z) in enumerate(((2.75, 3.2), (-2.9, -3.0), (1.9, 4.35), (-1.7, -4.1))):
        sphere(f"Shell{k}", (x, 0.045, z), 0.085, m_shell, scale=(1.1, 0.55, 0.9), seg=12, rings=7)
    # 漂流木
    cyl("DriftwoodA", (2.95, 0.09, -1.55), 0.085, 1.1, m_trunk_d, axis="x", vertices=12, bevel=0.02, ry=0.35)
    cyl("DriftwoodB", (-2.95, 0.085, 1.2), 0.075, 0.9, m_trunk, axis="x", vertices=12, bevel=0.02, ry=-0.3)
    # 茅草遮阳伞（左前）
    ux, uz = -3.05, 4.3
    cyl("ParasolPole", (ux, 0.85, uz), 0.045, 1.7, m_wood, vertices=12)
    cyl("ParasolTop", (ux, 1.72, uz), 1.05, 0.42, m_sand, vertices=10, r2=0.06, smooth=False, bevel=0.0)
    torus("ParasolRim", (ux, 1.53, uz), 1.02, 0.035, m_coral, major_seg=24, minor_seg=7)
    return save("env-island")


# ===========================================================================
# 世界三 · 太空站环境（env-space.glb）
# ===========================================================================
def build_env_space():
    m_dark = mat("SpaceMetalDark", "#232a3a", metallic=0.75, roughness=0.34)
    m_light = mat("SpaceMetalLight", "#b8c2d6", metallic=0.9, roughness=0.24)
    m_cyan = mat("GolfGlow", "#4be3ff", emit="#4be3ff", emit_strength=3.0, roughness=0.3)
    m_mag = mat("SpaceGlowMagenta", "#c05bff", emit="#c05bff", emit_strength=2.8, roughness=0.3)
    m_rock = mat("SpaceRock", "#5e6478", roughness=0.82, metallic=0.15)
    m_rock_d = mat("SpaceRockDark", "#3d4254", roughness=0.86, metallic=0.1)
    m_planet = mat("SpacePlanet", "#3f7be0", roughness=0.42, metallic=0.25)
    m_ring = mat("SpaceRing", "#a9c6ff", metallic=0.8, roughness=0.25)
    m_panel = mat("SpacePanel", "#1a3a66", metallic=0.6, roughness=0.22, coat=0.4)
    m_crystal = mat("SpaceCrystal", "#7fe3ff", roughness=0.12, metallic=0.2, coat=0.6, emit="#59d8ff", emit_strength=0.7)

    # 四角霓虹能量柱
    for i, (sx, sz) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        px, pz = sx * 2.9, sz * 3.4
        box(f"PylonBase{i}", (px, 0.08, pz), (0.46, 0.16, 0.46), m_light, bevel=0.04)
        box(f"Pylon{i}", (px, 0.68, pz), (0.26, 1.04, 0.26), m_dark, bevel=0.05)
        for k, yy in enumerate((0.3, 0.66, 1.02)):
            box(f"PylonBand{i}{k}", (px, yy, pz), (0.31, 0.07, 0.31), m_cyan if (i + k) % 2 == 0 else m_mag, bevel=0.02)
        box(f"PylonCap{i}", (px, 1.3, pz), (0.36, 0.09, 0.36), m_light, bevel=0.03)
        ico(f"PylonGem{i}", (px, 1.46, pz), 0.1, m_cyan if i % 2 == 0 else m_mag, scale=(1, 1.5, 1), sub=1)

    # 北端雷达天线阵
    lathe("DishBase", [(0.36, 0.0), (0.32, 0.12), (0.2, 0.22), (0.12, 0.24)], m_dark, pos=(0, 0, -4.15), seg=24)
    cyl("DishMast", (0, 0.72, -4.15), 0.07, 0.9, m_light, vertices=16, bevel=0.02)
    lathe("DishBowl", [(0.06, 0.0), (0.26, 0.06), (0.46, 0.2), (0.58, 0.4), (0.6, 0.46)], m_light, pos=(0.0, 1.12, -4.15), seg=28)
    for k in range(4):
        th = k * PI / 2
        cyl(f"DishStrut{k}", (math.cos(th) * 0.2, 1.42, -4.15 + math.sin(th) * 0.2), 0.016, 0.5, m_light, vertices=8, rx=math.sin(th) * 0.45, rz=-math.cos(th) * 0.45)
    sphere("DishFeed", (0, 1.68, -4.15), 0.08, m_cyan, seg=14, rings=9)

    # 悬浮能量水晶 ×7
    crystals = [(-2.4, -1.9, 0.42, 1), (2.45, -1.55, 0.55, 0), (-2.55, 1.35, 0.6, 0), (2.5, 1.75, 0.38, 1), (-1.3, -3.55, 0.5, 0), (1.45, 3.9, 0.44, 1), (3.75, -0.15, 0.62, 0)]
    for i, (x, z, h, kind) in enumerate(crystals):
        ico(f"Crystal{i}", (x, 0.36 + h * 0.4, z), 0.15, m_crystal if kind == 0 else m_mag, scale=(0.85, h / 0.3 * 0.9, 0.85), sub=0, ry=i * 0.5, rz=0.18 * (-1) ** i)
        torus(f"CrystalHalo{i}", (x, 0.05, z), 0.22, 0.018, m_cyan if kind == 0 else m_mag, major_seg=20, minor_seg=6)

    # 陨石群
    asts = [(-3.6, -2.7, 0.5), (3.55, -2.85, 0.56), (-3.7, 2.75, 0.46), (3.6, 2.8, 0.52), (1.0, -4.6, 0.34), (-1.35, 4.55, 0.3)]
    for i, (x, z, r) in enumerate(asts):
        ico(f"Asteroid{i}", (x, r * 0.5, z), r, m_rock if i % 2 == 0 else m_rock_d, scale=(1.15, 0.85, 0.95), sub=2, ry=i * 0.7, rz=i * 0.4)
    ico("AsteroidFloatA", (-3.15, 1.85, -4.6), 0.34, m_rock, scale=(1.1, 0.8, 1.0), sub=1, ry=0.7)
    ico("AsteroidFloatB", (3.3, 2.05, -4.3), 0.28, m_rock_d, scale=(1.0, 0.85, 1.1), sub=1, ry=1.9)

    # 远处蓝紫色行星 + 星环（悬在球场北端上空）
    sphere("Planet", (0.0, 2.85, -5.6), 0.66, m_planet, seg=32, rings=20)
    torus("PlanetRing", (0.0, 2.85, -5.6), 1.02, 0.035, m_ring, axis="y", major_seg=40, minor_seg=8, rx=1.12, rz=0.25)

    # 南端着陆坪
    cyl("LandingPad", (0, 0.02, 4.4), 0.52, 0.04, m_dark, vertices=30, bevel=0.015)
    torus("LandingRing", (0, 0.05, 4.4), 0.42, 0.02, m_cyan, major_seg=30, minor_seg=6)
    for k in range(3):
        box(f"LandingStripe{k}", (0, 0.045, 4.2 + k * 0.16), (0.34 - k * 0.07, 0.012, 0.06), m_cyan, bevel=0.008)

    # 两侧太阳能翼板
    for sx in (-1, 1):
        for k, zz in enumerate((-1.3, 0.4, 2.0)):
            box(f"SolarPanel{sx}{k}", (sx * 3.05, 0.86, zz), (0.06, 1.1, 0.98), m_panel, bevel=0.02, rz=sx * 0.34)
            box(f"SolarFrame{sx}{k}", (sx * 3.05, 0.86, zz), (0.075, 1.16, 1.04), m_light, bevel=0.02, rz=sx * 0.34)
            cyl(f"SolarPost{sx}{k}", (sx * 2.98, 0.42, zz), 0.05, 0.86, m_dark, vertices=12, bevel=0.015)
    return save("env-space")


BUILDERS = {
    "green": build_green,
    "rail": build_rail,
    "corner": build_corner,
    "windmill": build_windmill,
    "mover": build_mover,
    "bumper": build_bumper,
    "boost": build_boost,
    "cup-flag": build_cup_flag,
    "ball": build_ball,
    "putter": build_putter,
    "trophy": build_trophy,
    "env-garden": build_env_garden,
    "env-island": build_env_island,
    "env-space": build_env_space,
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
            OUT_DIR = os.path.abspath(argv[i + 1])
            i += 2
        elif argv[i] == "--only":
            ONLY = [s.strip() for s in argv[i + 1].split(",") if s.strip()]
            i += 2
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
    print("[golf3d-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()