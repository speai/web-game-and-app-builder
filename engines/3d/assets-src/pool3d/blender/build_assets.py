#!/usr/bin/env python3
"""pool3d（台球清台 · Pool Clear 3D）原创 Blender 资产：
table（精雕台球桌）/ env-classic / env-neon / env-royal（三主题球房）/ cue（球杆）/ rack（三角框）/ chalk（巧粉）/ trophy（奖杯）。
用法：blender -b --factory-startup --python assets-src/pool3d/blender/build_assets.py -- --out-dir assets-src/pool3d/blender [--only table,env-classic]
坐标约定：three (x, y-up, z) → Blender (x, -z, y)。台面中心在原点，台呢顶面 y=0，球半径 R=0.0286。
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

L = 1.12
W = 0.56
R = 0.0286
LEG_H = 0.78
FLOOR_Y = -LEG_H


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


def empty(name, pos):
    loc = (pos[0], -pos[2], pos[1])
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = loc
    return o


def save(name):
    out = os.path.join(OUT_DIR, f"{name}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=out)
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris = 0
    for o in objects:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    info = {"name": name, "blend": out, "bytes": os.path.getsize(out), "objects": len(objects), "triangles": tris, "materials": len(bpy.data.materials)}
    print("[pool3d-blender] " + json.dumps(info))
    return info


# ===========================================================================
# 台球桌（table.glb）
# ===========================================================================
def build_table():
    m_cloth = mat("PoolCloth", "#127a48", roughness=0.9)
    m_cushion = mat("PoolCloth", "#127a48", roughness=0.9)
    m_wood = mat("PoolWood", "#5a2a14", roughness=0.3, coat=0.6)
    m_wood_dark = mat("PoolWoodDark", "#35170c", roughness=0.34, coat=0.5)
    m_brass = mat("PoolBrass", "#d9a441", metallic=1.0, roughness=0.24)
    m_chrome = mat("PoolChrome", "#cfd3d8", metallic=1.0, roughness=0.18)
    m_pearl = mat("PoolPearl", "#f4ead6", roughness=0.18, coat=0.6)
    m_slate = mat("PoolSlate", "#1c1e22", roughness=0.85)
    m_hole = mat("PoolPocketHole", "#050506", roughness=0.95)
    m_rubber = mat("PoolRubber", "#0c0d0f", roughness=0.7)

    # 台面与石板
    box("PoolClothBed", (0, -0.002, 0), (2 * L + 0.03, 0.004, 2 * W + 0.03), m_cloth)
    box("PoolSlate", (0, -0.045, 0), (2 * L + 0.12, 0.07, 2 * W + 0.12), m_slate, bevel=0.01)

    rail_w = 0.115
    rail_top = 0.062
    xo = L + 0.058
    zo = W + 0.058
    # 四边木轨（长边 + 短边）
    for sz in (-1, 1):
        box(f"PoolRailLong{sz}", (0, rail_top - 0.03, sz * zo), (2 * xo + 0.12, 0.06, rail_w), m_wood, bevel=0.012)
    for sx in (-1, 1):
        box(f"PoolRailShort{sx}", (sx * xo, rail_top - 0.03, 0), (rail_w, 0.06, 2 * (W - 0.04)), m_wood, bevel=0.012)

    # 库边（6 段内缩 + 袋口缺口）
    cush_w = 0.046
    cush_h = 0.036
    cush_y = cush_h / 2
    side_gap = 0.072
    corner_gap = 0.09
    for sz in (-1, 1):
        zc = sz * (W + cush_w / 2 - 0.004)
        for sx in (-1, 1):
            x0 = sx * side_gap
            x1 = sx * (L - corner_gap)
            cx = (x0 + x1) / 2
            box(f"PoolCushionL{sz}{sx}", (cx, cush_y, zc), (abs(x1 - x0), cush_h, cush_w), m_cushion, bevel=0.006)
            # 袋口侧斜切小块
            box(f"PoolJawL{sz}{sx}", (sx * (side_gap - 0.017), cush_y, sz * (W + 0.008)), (0.05, cush_h, cush_w), m_cushion, bevel=0.004, ry=sx * sz * 0.62)
        for sx in (-1, 1):
            # 角袋斜切牙
            box(f"PoolJawC{sz}{sx}", (sx * (L - 0.012), cush_y, sz * (W + 0.03)), (0.075, cush_h, cush_w), m_cushion, bevel=0.004, ry=-sx * sz * 0.72)
    for sx in (-1, 1):
        xc = sx * (L + cush_w / 2 - 0.004)
        z0 = -(W - corner_gap)
        z1 = W - corner_gap
        box(f"PoolCushionS{sx}", (xc, cush_y, 0), (cush_w, cush_h, z1 - z0 + 0.05), m_cushion, bevel=0.006)

    # 袋口：黑洞 + 黄铜/镀铬包边 + 皮革袋筒
    pockets = [(-L, -W, "c"), (0, -W, "s"), (L, -W, "c"), (L, W, "c"), (0, W, "s"), (-L, W, "c")]
    for i, (px, pz, kind) in enumerate(pockets):
        rad = 0.074 if kind == "c" else 0.064
        # 黑洞盖在台呢上
        cyl(f"PoolPocketBlack{i}", (px, 0.004, pz), rad * 0.82, 0.006, m_hole, vertices=28, smooth=True)
        # 金属袋口环
        torus(f"PoolPocketRim{i}", (px, 0.066, pz), rad * 0.88, 0.012, m_brass if kind == "c" else m_chrome, major_seg=28, minor_seg=8)
        # 袋口外角装饰板
        if kind == "c":
            sx = 1 if px > 0 else -1
            sz = 1 if pz > 0 else -1
            box(f"PoolCornerCap{i}", (sx * (xo + 0.045), rail_top + 0.002, sz * (zo + 0.045)), (0.085, 0.02, 0.085), m_brass, bevel=0.008)
            sphere(f"PoolCornerStud{i}", (sx * (xo + 0.045), rail_top + 0.02, sz * (zo + 0.045)), 0.022, m_brass, seg=14, rings=8)
            # 皮革袋筒
            cyl(f"PoolBoot{i}", (sx * (L + 0.02), -0.02, sz * (W + 0.02)), 0.055, 0.16, m_rubber, vertices=18, smooth=True)
        else:
            sz = 1 if pz > 0 else -1
            box(f"PoolSideCap{i}", (0, rail_top + 0.002, sz * (zo + 0.028)), (0.17, 0.018, 0.06), m_chrome, bevel=0.007)
            cyl(f"PoolSideBoot{i}", (0, -0.02, sz * (W + 0.03)), 0.05, 0.15, m_rubber, vertices=16, smooth=True)

    # 轨面菱形瞄准点
    for sz in (-1, 1):
        for k in range(1, 8):
            if k == 4:
                continue
            dx = -L + k * (2 * L / 8)
            ico(f"PoolSightL{sz}{k}", (dx, rail_top + 0.004, sz * zo), 0.012, m_pearl, scale=(1, 0.28, 1), sub=1, smooth=True)
    for sx in (-1, 1):
        for k in range(1, 4):
            dz = -W + k * (2 * W / 4)
            ico(f"PoolSightS{sx}{k}", (sx * xo, rail_top + 0.004, dz), 0.012, m_pearl, scale=(1, 0.28, 1), sub=1, smooth=True)

    # 围板（裙板）+ 金色嵌线
    apron_h = 0.155
    apron_y = -0.052 - apron_h / 2
    for sz in (-1, 1):
        box(f"PoolApronLong{sz}", (0, apron_y, sz * (W + 0.075)), (2 * xo + 0.25, apron_h, 0.09), m_wood_dark, bevel=0.014)
        box(f"PoolApronInlayA{sz}", (0, -0.035, sz * (W + 0.122)), (2 * xo + 0.12, 0.012, 0.008), m_brass, bevel=0.003)
        box(f"PoolApronInlayB{sz}", (0, -0.142, sz * (W + 0.122)), (2 * xo + 0.12, 0.01, 0.008), m_brass, bevel=0.003)
        # 中央金色铭牌（无文字浮雕）
        box(f"PoolNamePlate{sz}", (0, apron_y + 0.005, sz * (W + 0.128)), (0.3, 0.07, 0.012), m_brass, bevel=0.006)
        ico(f"PoolNameGem{sz}", (0, apron_y + 0.005, sz * (W + 0.137)), 0.02, m_pearl, scale=(1.6, 1, 0.35), sub=1, smooth=True)
    for sx in (-1, 1):
        box(f"PoolApronShort{sx}", (sx * (L + 0.075), apron_y, 0), (0.09, apron_h, 2 * zo + 0.16), m_wood_dark, bevel=0.014)
        box(f"PoolApronShortInlay{sx}", (sx * (L + 0.122), -0.035, 0), (0.008, 0.012, 2 * zo + 0.08), m_brass, bevel=0.003)

    # 六条雕花桌腿：方形柱头 + 旋木柱身 + 金箍 + 方形脚座
    leg_xs = [-(xo - 0.01), xo - 0.01, 0]
    leg_zs = [-(zo - 0.015), zo - 0.015]
    legs = []
    for lx in leg_xs:
        for lz in leg_zs:
            if lx == 0 and False:
                continue
            legs.append((lx, lz))
    # 中间两条腿稍靠内
    legs = [(-(xo - 0.01), -(zo - 0.015)), (-(xo - 0.01), zo - 0.015), (xo - 0.01, -(zo - 0.015)), (xo - 0.01, zo - 0.015), (0, -(zo - 0.045)), (0, zo - 0.045)]
    leg_top = -0.125
    prof = [
        (0.072, 0.0),
        (0.074, -0.025),
        (0.062, -0.05),
        (0.07, -0.085),
        (0.088, -0.12),
        (0.094, -0.17),
        (0.084, -0.22),
        (0.07, -0.27),
        (0.064, -0.32),
        (0.07, -0.36),
        (0.086, -0.41),
        (0.09, -0.46),
        (0.078, -0.52),
        (0.068, -0.57),
        (0.082, -0.62),
        (0.09, -0.655),
    ]
    for i, (lx, lz) in enumerate(legs):
        lathe(f"PoolLeg{i}", prof, m_wood_dark, pos=(lx, leg_top, lz), seg=24, smooth=True)
        box(f"PoolLegCap{i}", (lx, leg_top + 0.02, lz), (0.17, 0.05, 0.17), m_wood, bevel=0.012)
        box(f"PoolLegFoot{i}", (lx, leg_top - 0.68, lz), (0.175, 0.05, 0.175), m_wood_dark, bevel=0.012)
        torus(f"PoolLegRingA{i}", (lx, leg_top - 0.035, lz), 0.072, 0.009, m_brass, major_seg=24, minor_seg=8)
        torus(f"PoolLegRingB{i}", (lx, leg_top - 0.245, lz), 0.07, 0.008, m_brass, major_seg=24, minor_seg=8)
        torus(f"PoolLegRingC{i}", (lx, leg_top - 0.645, lz), 0.088, 0.008, m_brass, major_seg=24, minor_seg=8)

    # 底架横撑（连接前后腿，增强结构感）
    for lz in (-(zo - 0.015), zo - 0.015):
        box(f"PoolStretcher{lz}", (0, leg_top - 0.5, lz), (2 * (xo - 0.01) - 0.1, 0.05, 0.045), m_wood_dark, bevel=0.012)
    for lx in (-(xo - 0.01), xo - 0.01):
        box(f"PoolEndStretcher{lx}", (lx, leg_top - 0.5, 0), (0.045, 0.05, 2 * (zo - 0.015) - 0.08), m_wood_dark, bevel=0.012)

    # 台面边缘金色压条（rail 上沿细线）
    for sz in (-1, 1):
        box(f"PoolRailTrim{sz}", (0, rail_top + 0.001, sz * (zo + rail_w / 2 - 0.006)), (2 * xo + 0.12, 0.008, 0.012), m_brass, bevel=0.002)
    return save("table")


# ===========================================================================
# 通用房间部件
# ===========================================================================
def room_shell(theme):
    m_wall = mat("EnvWall", "#254332", roughness=0.85)
    m_floor = mat("EnvFloor", "#7a4a24", roughness=0.5)
    m_wood = mat("EnvWood", "#4c2714", roughness=0.35, coat=0.5)
    m_trim = mat("EnvTrim", "#2c160b", roughness=0.4, coat=0.3)
    RX, RZ = 4.7, 3.65
    # 地板
    box("EnvFloorSlab", (0, FLOOR_Y - 0.03, 0), (2 * RX, 0.06, 2 * RZ), m_floor, bevel=0.0)
    # 四面墙（厚实体，内表面贴主题墙纸）
    box("EnvWallBack", (0, 0.88, -RZ - 0.06), (2 * RX + 0.24, 3.32, 0.12), m_wall)
    box("EnvWallFront", (0, 0.88, RZ + 0.06), (2 * RX + 0.24, 3.32, 0.12), m_wall)
    box("EnvWallLeft", (-RX - 0.06, 0.88, 0), (0.12, 3.32, 2 * RZ), m_wall)
    box("EnvWallRight", (RX + 0.06, 0.88, 0), (0.12, 3.32, 2 * RZ), m_wall)
    # 护墙板（下部木饰面）+ 腰线 + 竖挺 + 踢脚线 + 顶部檐口（四面）
    wall_h = 1.02
    y0 = FLOOR_Y
    yc = y0 + wall_h / 2
    for side, z in (("B", -RZ + 0.02), ("F", RZ - 0.02)):
        box(f"EnvWainscot{side}", (0, yc, z), (2 * RX, wall_h, 0.04), m_wood, bevel=0.0)
        box(f"EnvChairRail{side}", (0, y0 + wall_h, z), (2 * RX, 0.06, 0.075), m_trim, bevel=0.012)
        box(f"EnvBaseboard{side}", (0, y0 + 0.1, z), (2 * RX, 0.2, 0.06), m_trim, bevel=0.01)
        box(f"EnvCrown{side}", (0, 2.48, z), (2 * RX, 0.12, 0.14), m_trim, bevel=0.02)
        n = 11
        for k in range(n):
            xk = -RX + (k + 0.5) * (2 * RX / n)
            box(f"EnvWStile{side}{k}", (xk, yc + 0.02, z + (0.025 if side == "B" else -0.025)), (0.07, wall_h - 0.12, 0.02), m_trim, bevel=0.006)
    for side, x in (("L", -RX + 0.02), ("R", RX - 0.02)):
        box(f"EnvWainscot{side}", (x, yc, 0), (0.04, wall_h, 2 * RZ), m_wood, bevel=0.0)
        box(f"EnvChairRail{side}", (x, y0 + wall_h, 0), (0.075, 0.06, 2 * RZ), m_trim, bevel=0.012)
        box(f"EnvBaseboard{side}", (x, y0 + 0.1, 0), (0.06, 0.2, 2 * RZ), m_trim, bevel=0.01)
        box(f"EnvCrown{side}", (x, 2.48, 0), (0.14, 0.12, 2 * RZ), m_trim, bevel=0.02)
        n = 8
        for k in range(n):
            zk = -RZ + (k + 0.5) * (2 * RZ / n)
            box(f"EnvWStile{side}{k}", (x + (0.025 if side == "L" else -0.025), yc + 0.02, zk), (0.02, wall_h - 0.12, 0.07), m_trim, bevel=0.006)
    return RX, RZ


def pendant_lamp(i, x, shade_mat, inner_mat, metal_mat, z=0.0, top=2.42, shade_y=1.12, radius=0.24, h=0.15):
    # 吊杆 + 顶盘 + 灯罩（旋转体，下宽上窄）+ 内发光盘 + 黄铜顶珠
    cyl(f"{i}_rod", (x, (top + shade_y) / 2, z), 0.011, top - shade_y, metal_mat, vertices=10, smooth=True)
    cyl(f"{i}_canopy", (x, top, z), 0.085, 0.04, metal_mat, vertices=18, smooth=True, bevel=0.008)
    torus(f"{i}_ringTop", (x, shade_y + h * 0.42, z), 0.065, 0.012, metal_mat, major_seg=20, minor_seg=6)
    lathe(
        f"{i}_shade",
        [(radius, -h / 2), (radius * 0.94, -h * 0.28), (radius * 0.72, 0.0), (radius * 0.42, h * 0.28), (0.075, h / 2), (0.075, h / 2 + 0.015)],
        shade_mat,
        pos=(x, shade_y, z),
        seg=28,
        smooth=True,
    )
    cyl(f"{i}_innerGlow", (x, shade_y - h * 0.36, z), radius * 0.78, 0.02, inner_mat, vertices=24, smooth=True)
    sphere(f"{i}_bulb", (x, shade_y - h * 0.22, z), 0.045, inner_mat, seg=14, rings=8)
    sphere(f"{i}_finial", (x, shade_y + h / 2 + 0.035, z), 0.028, metal_mat, seg=12, rings=8)


def painting(name, center, yaw, w, h, art_mat, frame_mat, frame_w=0.07, thick=0.05):
    """墙面挂画：外框四条 + 内衬 + 画面板；yaw=0 挂在后墙朝 +Z，yaw=90° 挂在左墙朝 +X。"""
    cx, cy, cz = center
    def place(local_x, local_y, local_z, size, material, bevel=0.01, name_suffix=""):
        # 以墙面朝向 +Z 为局部坐标系，按 yaw 旋转（绕 Y）
        c = math.cos(yaw)
        s = math.sin(yaw)
        wx = cx + local_x * c + local_z * s
        wz = cz - local_x * s + local_z * c
        return box(f"{name}{name_suffix}", (wx, cy + local_y, wz), size, material, bevel=bevel, ry=yaw)
    # 画面
    place(0, 0, 0.02, (w, h, 0.03), art_mat, bevel=0.005, name_suffix="_art")
    # 外框
    place(0, h / 2 + frame_w / 2, 0.045, (w + 2 * frame_w, frame_w, thick), frame_mat, name_suffix="_t")
    place(0, -h / 2 - frame_w / 2, 0.045, (w + 2 * frame_w, frame_w, thick), frame_mat, name_suffix="_b")
    place(-w / 2 - frame_w / 2, 0, 0.045, (frame_w, h, thick), frame_mat, name_suffix="_l")
    place(w / 2 + frame_w / 2, 0, 0.045, (frame_w, h, thick), frame_mat, name_suffix="_r")
    # 内金线
    place(0, h / 2 - 0.012, 0.042, (w, 0.024, 0.02), frame_mat, bevel=0.004, name_suffix="_it")
    place(0, -h / 2 + 0.012, 0.042, (w, 0.024, 0.02), frame_mat, bevel=0.004, name_suffix="_ib")


def sofa(name, pos, yaw, m_body, m_cushion, m_leg, w=1.6, d=0.78, h=0.78, tufted=True):
    """三人沙发：底座 + 靠背 + 卷扶手 + 3 坐垫 + 纽扣 + 短腿；pos 为中心、朝向 +Z（yaw 绕 Y）。"""
    cx, cy, cz = pos
    c = math.cos(yaw)
    s = math.sin(yaw)

    def P(lx, ly, lz):
        return (cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c)

    def B(nm, lx, ly, lz, size, material, bevel=0.03, rx=0.0, rz=0.0):
        p = P(lx, ly, lz)
        box(f"{name}_{nm}", p, size, material, bevel=bevel, ry=yaw, rx=rx, rz=rz)

    # 底座
    B("base", 0, 0.26, 0, (w, 0.24, d), m_body, bevel=0.05)
    # 靠背
    B("back", 0, 0.66, -d / 2 + 0.11, (w - 0.2, 0.72, 0.2), m_body, bevel=0.07)
    # 靠背顶卷
    p = P(0, 1.02, -d / 2 + 0.11)
    cyl(f"{name}_backRoll", p, 0.11, w - 0.24, m_body, axis="x", vertices=16, smooth=True, ry=yaw)
    # 扶手
    for sx in (-1, 1):
        B(f"arm{sx}", sx * (w / 2 - 0.11), 0.6, 0, (0.22, 0.56, d), m_body, bevel=0.07)
        p = P(sx * (w / 2 - 0.11), 0.88, 0.02)
        cyl(f"{name}_armRoll{sx}", p, 0.13, d - 0.06, m_body, axis="z", vertices=18, smooth=True, ry=yaw)
    # 坐垫
    n = 3
    cw = (w - 0.46) / n
    for i in range(n):
        lx = -w / 2 + 0.23 + cw * (i + 0.5)
        B(f"seat{i}", lx, 0.44, 0.08, (cw - 0.025, 0.18, d - 0.34), m_cushion, bevel=0.055)
        B(f"backCush{i}", lx, 0.74, -d / 2 + 0.235, (cw - 0.03, 0.44, 0.16), m_cushion, bevel=0.06)
        if tufted:
            for k in range(3):
                for j in range(2):
                    p = P(lx - 0.13 + k * 0.13, 0.68 + j * 0.12, -d / 2 + 0.315)
                    sphere(f"{name}_btn{i}{k}{j}", p, 0.022, m_body, scale=(1, 1, 0.55), seg=10, rings=6)
    # 短腿
    for sx in (-1, 1):
        for sz in (-1, 1):
            p = P(sx * (w / 2 - 0.14), 0.07, sz * (d / 2 - 0.12))
            cyl(f"{name}_leg{sx}{sz}", p, 0.045, 0.15, m_leg, vertices=12, smooth=True, r2=0.055)


def side_table(name, pos, m_wood, m_top, m_metal):
    cx, cy, cz = pos
    # 桌腿 4 + 桌面 + 下层板
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(f"{name}_leg{sx}{sz}", (cx + sx * 0.24, cy + 0.28, cz + sz * 0.19), 0.026, 0.56, m_wood, vertices=12, smooth=True, bevel=0.004)
    box(f"{name}_top", (cx, cy + 0.585, cz), (0.64, 0.05, 0.52), m_top, bevel=0.02)
    box(f"{name}_shelf", (cx, cy + 0.18, cz), (0.54, 0.03, 0.42), m_wood, bevel=0.012)
    torus(f"{name}_trim", (cx, cy + 0.585, cz), 0.34, 0.012, m_metal, major_seg=4, minor_seg=6, rx=PI / 2, rz=PI / 4)


def potted_plant(name, pos, m_pot, m_leaf, m_leaf2, h=0.7):
    cx, cy, cz = pos
    lathe(f"{name}_pot", [(0.11, 0.0), (0.15, 0.2), (0.16, 0.3), (0.14, 0.32), (0.13, 0.29)], m_pot, pos=(cx, cy, cz), seg=18, smooth=True)
    cyl(f"{name}_stem", (cx, cy + 0.3 + h * 0.32, cz), 0.02, h * 0.65, m_leaf2, vertices=10, smooth=True, r2=0.012)
    rng = random.Random(hash(name) & 0xffff)
    for i in range(9):
        a = i * 0.7
        rr = 0.16 + rng.random() * 0.1
        lx = cx + math.cos(a) * rr
        lz = cz + math.sin(a) * rr
        ly = cy + 0.32 + h * (0.45 + rng.random() * 0.45)
        sphere(f"{name}_leaf{i}", (lx, ly, lz), 0.13 + rng.random() * 0.05, m_leaf if i % 2 == 0 else m_leaf2, scale=(1.1, 0.55, 0.85), seg=10, rings=6)


def cue_stick_prop(name, pos, length, material, tip_mat="PoolCueTip", vertical=True, tilt=0.0, yaw=0.0):
    """靠在墙边的球杆道具（竖直或略倾斜）。"""
    cx, cy, cz = pos
    if vertical:
        cyl(f"{name}_shaft", (cx, cy + length / 2, cz), 0.013, length, material, vertices=10, smooth=True, r2=0.022, rx=tilt, ry=yaw)
        top = (cx + math.sin(tilt) * length * 0.5, cy + length * 0.96, cz)
        sphere(f"{name}_tip", top, 0.018, mat(tip_mat, "#3b7fc4", roughness=0.6), seg=10, rings=6)
    else:
        box(f"{name}_shaft", (cx, cy, cz), (length, 0.03, 0.03), material, bevel=0.012, ry=yaw)


# ===========================================================================
# 主题 1 · classic（英伦绅士球房）
# ===========================================================================
def build_env_classic():
    RX, RZ = room_shell("classic")
    m_brass = mat("EnvBrass", "#d8a648", metallic=1.0, roughness=0.28)
    m_green = mat("EnvLampShade", "#1d6b46", roughness=0.25, coat=0.5, emit="#1f7a4e", emit_strength=0.25)
    m_glow = mat("EnvLampGlow", "#ffe2a8", emit="#ffd28a", emit_strength=4.0)
    m_leather = mat("EnvLeather", "#3d2418", roughness=0.48, coat=0.25)
    m_cushion = mat("EnvCushion", "#5a3420", roughness=0.55)
    m_wood = mat("EnvWood", "#4c2714", roughness=0.35, coat=0.5)
    m_dark = mat("EnvWoodDark", "#2b150b", roughness=0.4)
    m_gold = mat("EnvGold", "#d9b25a", metallic=1.0, roughness=0.25)
    m_green_felt = mat("EnvRug", "#3d1f2a", roughness=0.95)
    m_rug_gold = mat("EnvRugTrim", "#c9a24d", roughness=0.6, metallic=0.3)
    m_leaf = mat("EnvLeaf", "#2f6b3a", roughness=0.7)
    m_leaf2 = mat("EnvLeaf2", "#1f4a2a", roughness=0.7)
    m_pot = mat("EnvPot", "#7a4a2a", roughness=0.45, coat=0.3)
    m_mirror = mat("EnvMirror", "#9fb8c8", metallic=0.9, roughness=0.06)
    m_dark_metal = mat("EnvDarkMetal", "#1d1f24", metallic=0.7, roughness=0.4)

    # 三盏黄铜绿罩台球吊灯
    for i, x in enumerate((-0.62, 0.0, 0.62)):
        pendant_lamp(f"LampClassic{i}", x, m_green, m_glow, m_brass, shade_y=1.12, radius=0.25, h=0.16)

    # 酒红金边地毯
    box("RugBody", (0, FLOOR_Y + 0.014, 0.05), (5.5, 0.024, 3.5), m_green_felt, bevel=0.01)
    for sx in (-1, 1):
        box(f"RugTrimX{sx}", (sx * 2.55, FLOOR_Y + 0.028, 0.05), (0.08, 0.008, 3.3), m_rug_gold)
    for sz in (-1, 1):
        box(f"RugTrimZ{sz}", (0, FLOOR_Y + 0.028, 0.05 + sz * 1.55), (5.3, 0.008, 0.08), m_rug_gold)
    for k in range(12):
        a = k / 12 * 2 * PI
        box(f"RugMotif{k}", (math.cos(a) * 2.2, FLOOR_Y + 0.03, 0.05 + math.sin(a) * 1.25), (0.12, 0.006, 0.12), m_rug_gold, ry=a)

    # 后墙书架柜
    bx, bz = -0.6, -RZ + 0.16
    box("BookcaseBody", (bx, FLOOR_Y + 1.12, bz), (2.5, 2.24, 0.34), m_dark, bevel=0.02)
    box("BookcaseBase", (bx, FLOOR_Y + 0.32, bz + 0.02), (2.56, 0.64, 0.4), m_wood, bevel=0.025)
    box("BookcaseCornice", (bx, FLOOR_Y + 2.3, bz + 0.02), (2.66, 0.14, 0.44), m_wood, bevel=0.03)
    box("BookcaseBack", (bx, FLOOR_Y + 1.45, bz - 0.14), (2.32, 1.45, 0.03), m_dark)
    shelves = [0.68, 1.02, 1.36, 1.70]
    for si, sy in enumerate(shelves):
        box(f"BookShelf{si}", (bx, FLOOR_Y + sy - 0.03, bz + 0.02), (2.42, 0.05, 0.36), m_wood, bevel=0.012)
    rng = random.Random(77)
    book_mats = [mat("EnvBookA", "#7a2b26", roughness=0.6), mat("EnvBookB", "#234b6b", roughness=0.6), mat("EnvBookC", "#b08a3e", roughness=0.55), mat("EnvBookD", "#2f5a3a", roughness=0.6), mat("EnvBookE", "#5b3b6b", roughness=0.6), mat("EnvBookF", "#c8b89a", roughness=0.65)]
    for si, sy in enumerate(shelves[:-1]):
        xcur = bx - 1.12
        row = 0
        while xcur < bx + 1.05:
            bw = 0.035 + rng.random() * 0.03
            bh = 0.2 + rng.random() * 0.09
            bd = 0.2 + rng.random() * 0.04
            tilt = 0.12 if rng.random() < 0.08 else 0.0
            box(f"Book{si}_{row}", (xcur + bw / 2, FLOOR_Y + sy + bh / 2, bz + 0.1), (bw, bh, bd), book_mats[rng.randrange(len(book_mats))], bevel=0.005, rz=tilt)
            xcur += bw + 0.007
            row += 1
    # 书架顶层摆件：地球仪 + 奖杯 + 花瓶
    sphere("Globe", (bx - 0.85, FLOOR_Y + 1.94, bz + 0.08), 0.115, mat("EnvGlobe", "#2b6a8f", roughness=0.4, coat=0.4), seg=20, rings=12)
    torus("GlobeRing", (bx - 0.85, FLOOR_Y + 1.94, bz + 0.08), 0.13, 0.012, m_gold, axis="z", major_seg=24, minor_seg=6)
    cyl("GlobeStand", (bx - 0.85, FLOOR_Y + 1.8, bz + 0.08), 0.04, 0.1, m_wood, vertices=14, smooth=True, r2=0.06)
    lathe("VaseA", [(0.05, 0), (0.09, 0.08), (0.1, 0.16), (0.07, 0.25), (0.055, 0.3), (0.075, 0.34)], mat("EnvCeramic", "#d8d0c0", roughness=0.2, coat=0.8), pos=(bx + 0.8, FLOOR_Y + 1.72, bz + 0.08), seg=20, smooth=True)

    # 后墙挂画 2 幅（在书架两侧）
    art1 = mat("EnvArt1", "#8a5a3a", roughness=0.6)
    art2 = mat("EnvArt2", "#304a5a", roughness=0.6)
    art3 = mat("EnvArt3", "#5a3240", roughness=0.6)
    painting("PaintingClassicA", (-3.0, 0.62, -RZ + 0.05), 0.0, 1.05, 0.8, art1, m_gold)
    painting("PaintingClassicB", (2.55, 0.62, -RZ + 0.05), 0.0, 1.05, 0.8, art2, m_gold)
    painting("PaintingClassicC", (-RX + 0.05, 0.62, 1.6), PI / 2, 0.95, 0.72, art3, m_gold)
    painting("PaintingClassicD", (RX - 0.05, 0.62, -1.5), -PI / 2, 0.95, 0.72, art2, m_gold)

    # 真皮切斯特沙发 + 茶几 + 盆栽（沿后墙右侧与左墙）
    sofa("SofaClassic", (2.6, FLOOR_Y, -2.72), 0.0, m_leather, m_cushion, m_wood, w=1.75, d=0.8, h=0.8)
    side_table("SideTableClassic", (1.25, FLOOR_Y, -2.85), m_dark, m_wood, m_gold)
    # 茶几上：酒瓶 + 两只酒杯 + 奖杯
    mat_glass = mat("EnvGlass", "#cfe6ef", roughness=0.08, coat=0.9, alpha=0.55)
    mat_whisky = mat("EnvWhisky", "#b56a1e", roughness=0.15, coat=0.6)
    lathe("Decanter", [(0.045, 0), (0.07, 0.04), (0.065, 0.14), (0.022, 0.19), (0.022, 0.24), (0.03, 0.25)], mat_glass, pos=(1.25, FLOOR_Y + 0.61, -2.85), seg=18, smooth=True)
    cyl("DecanterWhisky", (1.25, FLOOR_Y + 0.66, -2.85), 0.052, 0.08, mat_whisky, vertices=16, smooth=True)
    for k in (-0.13, 0.11):
        cyl(f"Glass{k}", (1.25 + k, FLOOR_Y + 0.655, -2.8), 0.035, 0.09, mat_glass, vertices=14, smooth=True, r2=0.042)
    # 奖杯（用独立 trophy 造型放茶几上）
    lathe("CupGold", [(0.07, 0), (0.08, 0.03), (0.035, 0.06), (0.032, 0.14), (0.06, 0.2), (0.08, 0.26), (0.085, 0.32)], m_gold, pos=(1.25 + 0.02, FLOOR_Y + 0.61, -2.93), seg=20, smooth=True)
    # 左侧真皮单人沙发 + 落地灯 + 盆栽
    sofa("ArmchairClassic", (-3.15, FLOOR_Y, -2.45), 0.35, m_leather, m_cushion, m_wood, w=0.9, d=0.82, h=0.86)
    cyl("FloorLampPole", (-3.55, FLOOR_Y + 0.78, -1.55), 0.022, 1.56, m_brass, vertices=12, smooth=True)
    cyl("FloorLampBase", (-3.55, FLOOR_Y + 0.03, -1.55), 0.18, 0.06, m_brass, vertices=20, smooth=True)
    lathe("FloorLampShade", [(0.24, 0), (0.2, 0.12), (0.15, 0.28)], mat("EnvLampShade", "#1d6b46", roughness=0.25, coat=0.5, emit="#1f7a4e", emit_strength=0.25), pos=(-3.55, FLOOR_Y + 1.5, -1.55), seg=20, smooth=True)
    sphere("FloorLampBulb", (-3.55, FLOOR_Y + 1.58, -1.55), 0.06, m_glow, seg=14, rings=8)
    potted_plant("PlantClassic", (3.85, FLOOR_Y, -2.7), m_pot, m_leaf, m_leaf2, h=0.85)

    # 左墙球杆架（木背板 + 6 支球杆）
    box("CueRackBoardClassic", (-RX + 0.1, 0.25, 0.2), (0.06, 1.5, 1.35), m_dark, bevel=0.015)
    box("CueRackTopClassic", (-RX + 0.14, 1.0, 0.2), (0.1, 0.09, 1.45), m_wood, bevel=0.02)
    box("CueRackBottomClassic", (-RX + 0.14, -0.5, 0.2), (0.1, 0.09, 1.45), m_wood, bevel=0.02)
    for k in range(6):
        cz = -0.4 + k * 0.24
        mat_cue = mat("PoolCueWood", "#8a5a2c", roughness=0.3, coat=0.6) if k % 2 == 0 else m_dark
        cyl(f"CuePropClassic{k}", (-RX + 0.17, 0.25, cz), 0.014, 1.42, mat_cue, vertices=10, smooth=True, r2=0.024)
        sphere(f"CuePropTipClassic{k}", (-RX + 0.17, 0.965, cz), 0.017, mat("PoolCueTip", "#3b7fc4", roughness=0.6), seg=10, rings=6)

    # 右墙镜面 + 壁灯 + 边柜
    box("MirrorFrameClassic", (RX - 0.1, 0.7, 1.3), (0.06, 1.15, 1.55), m_dark, bevel=0.02)
    box("MirrorGlassClassic", (RX - 0.135, 0.7, 1.3), (0.02, 0.95, 1.35), m_mirror)
    for zk in (-0.35, 0.2, 0.75, 1.3):
        pass
    for i, zk in enumerate((-1.2, -0.2, 0.8, 1.8)):
        for sx in (-1, 1):
            # 壁灯：黄铜托 + 磨砂灯球
            cyl(f"SconceArm{i}{sx}", (sx * (RX - 0.12), 0.75, zk), 0.02, 0.12, m_brass, axis="x", vertices=10, smooth=True)
            sphere(f"SconceGlobe{i}{sx}", (sx * (RX - 0.2), 0.78, zk), 0.085, m_glow, scale=(0.8, 1, 0.8), seg=14, rings=8)
            cyl(f"SconceBack{i}{sx}", (sx * (RX - 0.04), 0.72, zk), 0.06, 0.025, m_brass, axis="x", vertices=16, smooth=True)

    # 正面墙（z=+RZ）装饰：钟 + 两幅画 + 边桌
    painting("PaintingClassicE", (-2.2, 0.7, RZ - 0.05), PI, 1.0, 0.78, art1, m_gold)
    painting("PaintingClassicF", (2.1, 0.7, RZ - 0.05), PI, 1.0, 0.78, art3, m_gold)
    cyl("WallClockRim", (0, 1.05, RZ - 0.06), 0.26, 0.06, m_wood, axis="z", vertices=28, smooth=True, bevel=0.012)
    cyl("WallClockFace", (0, 1.05, RZ - 0.1), 0.21, 0.02, mat("EnvClockFace", "#efe6d0", roughness=0.4), axis="z", vertices=28, smooth=True)
    box("WallClockHandH", (0.02, 1.1, RZ - 0.115), (0.025, 0.14, 0.012), m_dark)
    box("WallClockHandM", (0.06, 1.06, RZ - 0.12), (0.11, 0.02, 0.012), m_dark)
    side_table("ConsoleClassic", (0.0, FLOOR_Y, RZ - 0.35), m_dark, m_wood, m_gold)
    lathe("ConsoleVase", [(0.05, 0), (0.1, 0.1), (0.11, 0.2), (0.06, 0.32), (0.07, 0.36)], mat("EnvCeramic2", "#264a3a", roughness=0.2, coat=0.8), pos=(0, FLOOR_Y + 0.61, RZ - 0.35), seg=20, smooth=True)
    # 正面墙短沙发
    sofa("SofaFrontClassic", (0.0, FLOOR_Y, RZ - 1.1), PI, m_leather, m_cushion, m_wood, w=1.45, d=0.72, h=0.74)
    return save("env-classic")


# ===========================================================================
# 主题 2 · neon（赛博霓虹台球俱乐部）
# ===========================================================================
def build_env_neon():
    RX, RZ = room_shell("neon")
    # 霓虹主题：把护墙板/腰线换成金属与霓虹光带（直接覆盖原有木作位置的颜色语义）
    m_metal = mat("EnvMetal", "#1b1f28", metallic=0.85, roughness=0.32)
    m_metal2 = mat("EnvMetal2", "#2a3140", metallic=0.75, roughness=0.38)
    m_cyan = mat("EnvNeonCyan", "#18e0ff", emit="#18e0ff", emit_strength=5.0, roughness=0.3)
    m_mag = mat("EnvNeonMagenta", "#ff2bd6", emit="#ff2bd6", emit_strength=5.0, roughness=0.3)
    m_amber = mat("EnvNeonAmber", "#ffb41f", emit="#ffb41f", emit_strength=4.0, roughness=0.3)
    m_violet = mat("EnvNeonViolet", "#8b5bff", emit="#8b5bff", emit_strength=4.5, roughness=0.3)
    m_dark = mat("EnvWoodDark", "#141820", roughness=0.34, coat=0.4)
    m_white = mat("EnvLampGlow", "#d8f6ff", emit="#bff0ff", emit_strength=4.0)
    m_black = mat("EnvLeather", "#15161c", roughness=0.5)
    m_cushion = mat("EnvCushion", "#2a2340", roughness=0.6)
    m_chrome = mat("EnvGold", "#8a94a6", metallic=1.0, roughness=0.22)
    m_art1 = mat("EnvArt1", "#1a2040", roughness=0.5)
    m_art2 = mat("EnvArt2", "#401a50", roughness=0.5)
    m_art3 = mat("EnvArt3", "#1a4040", roughness=0.5)

    # 地面霓虹踢脚光带（四面墙脚）
    for sz in (-1, 1):
        box(f"NeonSkirtZ{sz}", (0, FLOOR_Y + 0.06, sz * (RZ - 0.045)), (2 * RX - 0.2, 0.03, 0.03), m_cyan if sz < 0 else m_mag)
        box(f"NeonMidZ{sz}", (0, 1.62, sz * (RZ - 0.055)), (2 * RX - 0.8, 0.045, 0.03), m_mag if sz < 0 else m_cyan)
        box(f"NeonTopZ{sz}", (0, 2.38, sz * (RZ - 0.08)), (2 * RX - 0.5, 0.035, 0.035), m_violet)
    for sx in (-1, 1):
        box(f"NeonSkirtX{sx}", (sx * (RX - 0.045), FLOOR_Y + 0.06, 0), (0.03, 0.03, 2 * RZ - 0.2), m_mag if sx < 0 else m_cyan)
        box(f"NeonMidX{sx}", (sx * (RX - 0.055), 1.62, 0), (0.03, 0.045, 2 * RZ - 0.8), m_cyan if sx < 0 else m_mag)
        box(f"NeonTopX{sx}", (sx * (RX - 0.08), 2.38, 0), (0.035, 0.035, 2 * RZ - 0.5), m_violet)

    # 三盏工业霓虹吊灯
    for i, x in enumerate((-0.62, 0.0, 0.62)):
        shade = mat("EnvLampShade", "#1a1e28", metallic=0.7, roughness=0.32)
        pendant_lamp(f"LampNeon{i}", x, shade, m_white, m_metal, shade_y=1.14, radius=0.23, h=0.14)
        torus(f"LampNeonRing{i}", (x, 1.06, 0), 0.235, 0.012, m_cyan if i != 1 else m_mag, major_seg=32, minor_seg=6)
        cyl(f"LampNeonInner{i}", (x, 1.085, 0), 0.19, 0.012, m_cyan if i != 1 else m_mag, vertices=28, smooth=True)

    # 后墙大型霓虹标志（抽象台球 + 球杆交叉，无文字）
    sign_x, sign_y, sign_z = 0.0, 1.05, -RZ + 0.09
    torus("NeonSignRing", (sign_x, sign_y, sign_z), 0.46, 0.028, m_cyan, axis="z", major_seg=36, minor_seg=8)
    torus("NeonSignRing2", (sign_x, sign_y, sign_z - 0.005), 0.33, 0.018, m_mag, axis="z", major_seg=32, minor_seg=6)
    sphere("NeonSignBall", (sign_x, sign_y, sign_z), 0.14, mat("EnvNeonSignBall", "#0e1524", roughness=0.2, coat=0.8), seg=24, rings=14)
    cyl("NeonCueA", (sign_x, sign_y, sign_z + 0.03), 0.022, 1.25, m_amber, axis="x", vertices=10, smooth=True, rz=0.72)
    cyl("NeonCueB", (sign_x, sign_y, sign_z + 0.035), 0.022, 1.25, m_amber, axis="x", vertices=10, smooth=True, rz=-0.72)
    for k in range(5):
        box(f"NeonSignBar{k}", (sign_x - 0.9 + k * 0.45, sign_y - 0.62, sign_z), (0.32, 0.035, 0.03), m_mag if k % 2 == 0 else m_cyan)

    # 霓虹装饰画（使用 EnvArt 贴图）
    painting("PaintingNeonA", (-3.05, 0.7, -RZ + 0.05), 0.0, 0.95, 0.95, m_art1, m_metal, frame_w=0.05)
    painting("PaintingNeonB", (3.0, 0.7, -RZ + 0.05), 0.0, 0.95, 0.95, m_art2, m_metal, frame_w=0.05)
    painting("PaintingNeonC", (-RX + 0.05, 0.65, 1.3), PI / 2, 0.85, 0.85, m_art3, m_metal, frame_w=0.05)
    painting("PaintingNeonD", (RX - 0.05, 0.65, 1.2), -PI / 2, 0.85, 0.85, m_art1, m_metal, frame_w=0.05)
    painting("PaintingNeonE", (-1.8, 0.7, RZ - 0.05), PI, 0.9, 0.9, m_art2, m_metal, frame_w=0.05)
    painting("PaintingNeonF", (1.8, 0.7, RZ - 0.05), PI, 0.9, 0.9, m_art3, m_metal, frame_w=0.05)

    # 街机柜 ×2（后墙左侧 / 右侧）
    def arcade(name, x, z, yaw, glow_mat):
        c, s = math.cos(yaw), math.sin(yaw)
        def P(lx, ly, lz):
            return (x + lx * c + lz * s, FLOOR_Y + ly, z - lx * s + lz * c)
        box(f"{name}_body", P(0, 0.95, 0), (0.82, 1.9, 0.72), m_metal2, bevel=0.04, ry=yaw)
        box(f"{name}_screenFrame", P(0, 1.38, 0.36), (0.68, 0.54, 0.06), m_dark, bevel=0.02, ry=yaw)
        box(f"{name}_screen", P(0, 1.38, 0.395), (0.56, 0.42, 0.02), glow_mat, ry=yaw)
        box(f"{name}_marquee", P(0, 1.78, 0.37), (0.72, 0.18, 0.05), glow_mat, ry=yaw)
        box(f"{name}_panel", P(0, 1.04, 0.44), (0.76, 0.1, 0.36), m_dark, bevel=0.02, ry=yaw, rx=-0.25)
        cyl(f"{name}_stick", P(-0.18, 1.13, 0.46), 0.018, 0.12, m_chrome, vertices=10, smooth=True, ry=yaw)
        sphere(f"{name}_stickBall", P(-0.18, 1.2, 0.46), 0.04, m_mag, seg=12, rings=8)
        for k in range(3):
            cyl(f"{name}_btn{k}", P(0.04 + k * 0.1, 1.12, 0.5), 0.032, 0.03, [m_cyan, m_amber, m_mag][k], axis="y", vertices=14, smooth=True, ry=yaw)
        box(f"{name}_foot", P(0, 0.06, 0.0), (0.86, 0.12, 0.76), m_metal, bevel=0.02, ry=yaw)

    arcade("ArcadeNeonA", -3.55, -2.55, 0.35, m_cyan)
    arcade("ArcadeNeonB", 3.55, -2.55, -0.35, m_mag)

    # 后墙右侧：音箱塔 + 吧台
    def speaker_stack(name, x, z):
        box(f"{name}_body", (x, FLOOR_Y + 0.72, z), (0.6, 1.44, 0.46), m_metal2, bevel=0.04)
        for k, yy in enumerate((0.55, 1.02)):
            cyl(f"{name}_woof{k}", (x, FLOOR_Y + yy, z + 0.235), 0.19 - k * 0.04, 0.05, m_black, axis="z", vertices=24, smooth=True)
            cyl(f"{name}_cap{k}", (x, FLOOR_Y + yy, z + 0.265), 0.07 - k * 0.015, 0.03, m_chrome, axis="z", vertices=18, smooth=True)
        torus(f"{name}_ring", (x, FLOOR_Y + 1.02, z + 0.24), 0.16, 0.015, m_cyan, axis="z", major_seg=26, minor_seg=6)

    speaker_stack("SpeakerNeon", 2.75, -3.05)
    # 吧台（右墙）：长台 + 霓虹底光 + 高脚凳
    box("BarCounterNeon", (RX - 0.62, FLOOR_Y + 0.55, -0.2), (0.62, 1.1, 3.4), m_metal2, bevel=0.04)
    box("BarTopNeon", (RX - 0.66, FLOOR_Y + 1.13, -0.2), (0.82, 0.06, 3.5), mat("EnvBarTop", "#10141c", roughness=0.15, coat=0.9), bevel=0.02)
    box("BarGlowNeon", (RX - 0.935, FLOOR_Y + 1.05, -0.2), (0.03, 0.04, 3.3), m_cyan)
    box("BarShelfNeon", (RX - 0.3, FLOOR_Y + 1.78, -0.2), (0.32, 0.04, 2.6), m_metal, bevel=0.01)
    rng = random.Random(9)
    bottle_cols = ["#32d6c8", "#ff4fd0", "#ffb03a", "#7f6bff", "#4aff9a"]
    for k in range(10):
        zk = -1.35 + k * 0.26
        mat_b = mat(f"EnvBottle{k % 5}", bottle_cols[k % 5], roughness=0.12, coat=0.7, emit=bottle_cols[k % 5], emit_strength=0.25)
        lathe(f"BarBottle{k}", [(0.035, 0), (0.045, 0.05), (0.045, 0.2), (0.018, 0.26), (0.018, 0.34), (0.024, 0.35)], mat_b, pos=(RX - 0.32, FLOOR_Y + 1.8, zk), seg=14, smooth=True)
    for k in range(3):
        zk = -1.05 + k * 1.05
        cyl(f"StoolBase{k}", (RX - 1.35, FLOOR_Y + 0.03, zk), 0.2, 0.05, m_chrome, vertices=22, smooth=True)
        cyl(f"StoolPole{k}", (RX - 1.35, FLOOR_Y + 0.38, zk), 0.035, 0.72, m_chrome, vertices=12, smooth=True)
        cyl(f"StoolSeat{k}", (RX - 1.35, FLOOR_Y + 0.78, zk), 0.2, 0.09, m_black, vertices=22, smooth=True, bevel=0.03)
        torus(f"StoolRing{k}", (RX - 1.35, FLOOR_Y + 0.35, zk), 0.16, 0.014, m_mag, major_seg=22, minor_seg=6)

    # 左侧：高脚桌 + 2 凳 + 桌上台球装饰
    cyl("HighTableTop", (-3.45, 0.26, -0.2), 0.46, 0.05, mat("EnvBarTop", "#10141c", roughness=0.15, coat=0.9), vertices=28, smooth=True, bevel=0.02)
    cyl("HighTablePole", (-3.45, -0.28, -0.2), 0.045, 1.04, m_chrome, vertices=14, smooth=True)
    cyl("HighTableBase", (-3.45, FLOOR_Y + 0.03, -0.2), 0.32, 0.05, m_chrome, vertices=24, smooth=True)
    for k, (dx, dz) in enumerate(((-0.55, 0.25), (-0.35, -0.55))):
        cyl(f"HighStoolSeat{k}", (-3.45 + dx, 0.0, -0.2 + dz), 0.17, 0.08, m_black, vertices=20, smooth=True, bevel=0.03)
        cyl(f"HighStoolPole{k}", (-3.45 + dx, -0.38, -0.2 + dz), 0.03, 0.76, m_chrome, vertices=10, smooth=True)
        cyl(f"HighStoolBase{k}", (-3.45 + dx, FLOOR_Y + 0.025, -0.2 + dz), 0.16, 0.04, m_chrome, vertices=20, smooth=True)
    # 桌上三颗装饰台球（发光玻璃质感）
    for k, (dx, dz, col) in enumerate(((-0.1, 0.05, "#ff3a4a"), (0.12, -0.06, "#2a7bff"), (0.02, 0.18, "#ffd23a"))):
        sphere(f"HighBall{k}", (-3.45 + dx, 0.42, -0.2 + dz), 0.075, mat(f"EnvDecoBall{k}", col, roughness=0.08, coat=1.0, emit=col, emit_strength=0.3), seg=24, rings=14)

    # 左墙霓虹球杆架 + 顶面霓虹线条
    box("CueRackBoardNeon", (-RX + 0.1, 0.25, 1.25), (0.06, 1.5, 1.3), m_metal, bevel=0.015)
    box("CueRackNeonGlow", (-RX + 0.14, 1.02, 1.25), (0.03, 0.025, 1.34), m_cyan)
    box("CueRackNeonGlow2", (-RX + 0.14, -0.52, 1.25), (0.03, 0.025, 1.34), m_mag)
    for k in range(5):
        cz = 0.75 + k * 0.25
        cyl(f"CuePropNeon{k}", (-RX + 0.18, 0.25, cz), 0.015, 1.45, m_metal2 if k % 2 == 0 else m_black, vertices=10, smooth=True, r2=0.024)
    # 左侧高脚桌后面的沙发
    sofa("SofaNeon", (-3.25, FLOOR_Y, 2.7), PI - 0.25, m_black, m_cushion, m_chrome, w=1.7, d=0.72, h=0.74, tufted=False)
    # 正面墙装饰：多边形霓虹环 + 沙发
    torus("NeonFrontRingA", (0, 1.15, RZ - 0.12), 0.62, 0.026, m_mag, axis="z", major_seg=36, minor_seg=8)
    torus("NeonFrontRingB", (0, 1.15, RZ - 0.12), 0.4, 0.02, m_cyan, axis="z", major_seg=32, minor_seg=8)
    box("NeonFrontBar", (0, 1.15, RZ - 0.1), (1.0, 0.03, 0.03), m_amber)
    return save("env-neon")


# ===========================================================================
# 主题 3 · royal（皇室酒红台球沙龙）
# ===========================================================================
def build_env_royal():
    RX, RZ = room_shell("royal")
    m_gold = mat("EnvGold", "#e2bc62", metallic=1.0, roughness=0.22)
    m_gold_dark = mat("EnvBrass", "#b08a3c", metallic=1.0, roughness=0.3)
    m_velvet = mat("EnvVelvet", "#6e1426", roughness=0.62, coat=0.2)
    m_velvet2 = mat("EnvCushion", "#8a1d33", roughness=0.6)
    m_cream = mat("EnvCream", "#e8dcc4", roughness=0.45)
    m_crystal = mat("EnvCrystal", "#e8f6ff", roughness=0.05, coat=1.0, alpha=0.72, emit="#bfe4ff", emit_strength=0.45)
    m_glow = mat("EnvLampGlow", "#ffe6b0", emit="#ffd98f", emit_strength=4.2)
    m_marble = mat("EnvMarble", "#efe9df", roughness=0.2, coat=0.6)
    m_dark = mat("EnvWoodDark", "#241410", roughness=0.3, coat=0.6)
    m_art1 = mat("EnvArt1", "#5a2030", roughness=0.55)
    m_art2 = mat("EnvArt2", "#30425a", roughness=0.55)
    m_art3 = mat("EnvArt3", "#5a3a20", roughness=0.55)

    # 地毯（宫廷酒红金边）
    box("RugRoyal", (0, FLOOR_Y + 0.014, 0), (5.4, 0.024, 3.4), mat("EnvRug", "#571226", roughness=0.95), bevel=0.01)
    for sx in (-1, 1):
        box(f"RugRoyalTrimX{sx}", (sx * 2.5, FLOOR_Y + 0.028, 0), (0.09, 0.008, 3.2), m_gold)
    for sz in (-1, 1):
        box(f"RugRoyalTrimZ{sz}", (0, FLOOR_Y + 0.028, sz * 1.5), (5.1, 0.008, 0.09), m_gold)
    for k in range(16):
        a = k / 16 * 2 * PI
        ico(f"RugRoyalMotif{k}", (math.cos(a) * 2.05, FLOOR_Y + 0.031, math.sin(a) * 1.15), 0.075, m_gold, scale=(1, 0.12, 1), sub=1, smooth=True)

    # 水晶吊灯（桌面正上方，三层金臂 + 水晶坠 + 暖光烛泡）
    ch_y = 1.55
    cyl("ChandelierChain", (0, 2.05, 0), 0.018, 0.9, m_gold, vertices=10, smooth=True)
    cyl("ChandelierCanopy", (0, 2.44, 0), 0.22, 0.07, m_gold, vertices=24, smooth=True, bevel=0.02)
    lathe("ChandelierCore", [(0.05, -0.28), (0.1, -0.18), (0.16, -0.05), (0.12, 0.08), (0.06, 0.16), (0.16, 0.2)], m_gold, pos=(0, ch_y, 0), seg=20, smooth=True)
    sphere("ChandelierDrop", (0, ch_y - 0.36, 0), 0.07, m_crystal, seg=16, rings=10)
    for tier, (rr, yy, n) in enumerate(((0.62, 0.02, 8), (0.42, -0.14, 6), (0.26, 0.18, 5))):
        torus(f"ChandelierTier{tier}", (0, ch_y + yy, 0), rr, 0.022, m_gold, major_seg=36, minor_seg=8)
        for k in range(n):
            a = (k / n) * 2 * PI + tier * 0.3
            cx = math.cos(a) * rr
            cz = math.sin(a) * rr
            # 烛台臂 + 烛杯 + 火焰光球 + 水晶垂坠
            cyl(f"ChandelierCup{tier}{k}", (cx, ch_y + yy + 0.06, cz), 0.045, 0.08, m_gold, vertices=12, smooth=True, r2=0.065)
            sphere(f"ChandelierFlame{tier}{k}", (cx, ch_y + yy + 0.14, cz), 0.05, m_glow, scale=(1, 1.35, 1), seg=12, rings=8)
            lathe(f"ChandelierCrystal{tier}{k}", [(0.004, 0), (0.035, 0.06), (0.028, 0.13), (0.004, 0.19)], m_crystal, pos=(cx, ch_y + yy - 0.23, cz), seg=6, smooth=False)
            if tier == 0:
                cyl(f"ChandelierArm{tier}{k}", (cx * 0.55, ch_y + yy - 0.02, cz * 0.55), 0.017, rr * 0.95, m_gold, axis="x", vertices=8, smooth=True, ry=-a)
    # 吊灯顶部环形水晶珠链
    for k in range(18):
        a = k / 18 * 2 * PI
        lathe(f"ChandelierBead{k}", [(0.003, 0), (0.026, 0.05), (0.02, 0.1), (0.003, 0.15)], m_crystal, pos=(math.cos(a) * 0.74, ch_y - 0.18, math.sin(a) * 0.74), seg=6, smooth=False)

    # 四根古典凹槽立柱（靠近四角，不遮挡球桌）
    def column(name, x, z):
        lathe(f"{name}_shaft", [(0.16, 0), (0.15, 0.12), (0.14, 2.55), (0.15, 2.72)], m_cream, pos=(x, FLOOR_Y, z), seg=20, smooth=True)
        box(f"{name}_base", (x, FLOOR_Y + 0.07, z), (0.42, 0.14, 0.42), m_marble, bevel=0.02)
        torus(f"{name}_baseRing", (x, FLOOR_Y + 0.17, z), 0.17, 0.035, m_gold, major_seg=24, minor_seg=8)
        box(f"{name}_capital", (x, FLOOR_Y + 2.86, z), (0.44, 0.16, 0.44), m_gold, bevel=0.03)
        box(f"{name}_abacus", (x, FLOOR_Y + 2.98, z), (0.5, 0.08, 0.5), m_marble, bevel=0.02)
        # 凹槽竖条
        for k in range(10):
            a = k / 10 * 2 * PI
            box(f"{name}_flute{k}", (x + math.cos(a) * 0.15, FLOOR_Y + 1.35, z + math.sin(a) * 0.15), (0.025, 2.35, 0.025), m_cream, rz=0.0, ry=-a)

    for i, (cx, cz) in enumerate(((-3.6, -2.75), (3.6, -2.75), (-3.6, 2.75), (3.6, 2.75))):
        column(f"ColumnRoyal{i}", cx, cz)

    # 后墙（z=-RZ）：三幅宫廷金框画 + 金色壁灯 + 下方天鹅绒长沙发
    painting("PaintingRoyalA", (0, 0.7, -RZ + 0.05), 0.0, 1.3, 1.0, m_art1, m_gold, frame_w=0.1, thick=0.07)
    painting("PaintingRoyalB", (-2.4, 0.62, -RZ + 0.05), 0.0, 0.95, 0.78, m_art2, m_gold, frame_w=0.085, thick=0.06)
    painting("PaintingRoyalC", (2.4, 0.62, -RZ + 0.05), 0.0, 0.95, 0.78, m_art3, m_gold, frame_w=0.085, thick=0.06)
    painting("PaintingRoyalD", (-RX + 0.05, 0.68, 0.6), PI / 2, 1.0, 0.8, m_art3, m_gold, frame_w=0.09, thick=0.06)
    painting("PaintingRoyalE", (RX - 0.05, 0.68, -0.6), -PI / 2, 1.0, 0.8, m_art1, m_gold, frame_w=0.09, thick=0.06)
    painting("PaintingRoyalF", (-1.9, 0.7, RZ - 0.05), PI, 1.05, 0.82, m_art2, m_gold, frame_w=0.09, thick=0.06)
    painting("PaintingRoyalG", (1.9, 0.7, RZ - 0.05), PI, 1.05, 0.82, m_art3, m_gold, frame_w=0.09, thick=0.06)

    # 金框壁灯 + 水晶坠（左右墙 & 前后墙）
    for sx in (-1, 1):
        for zk in (-2.0, 0.0, 2.0):
            cyl(f"RoyalSconceArm{sx}{zk}", (sx * (RX - 0.14), 0.95, zk), 0.022, 0.16, m_gold, axis="x", vertices=10, smooth=True)
            cyl(f"RoyalSconceCup{sx}{zk}", (sx * (RX - 0.24), 0.98, zk), 0.065, 0.08, m_gold, vertices=14, smooth=True, r2=0.085)
            sphere(f"RoyalSconceFlame{sx}{zk}", (sx * (RX - 0.24), 1.07, zk), 0.06, m_glow, scale=(1, 1.4, 1), seg=12, rings=8)
            lathe(f"RoyalSconceCrystal{sx}{zk}", [(0.004, 0), (0.03, 0.05), (0.024, 0.11), (0.004, 0.16)], m_crystal, pos=(sx * (RX - 0.27), 0.82, zk), seg=6, smooth=False)

    # 后墙天鹅绒长沙发 + 两侧金边扶手段
    sofa("SofaRoyal", (0, FLOOR_Y, -2.72), 0.0, m_velvet, m_velvet2, m_gold, w=2.2, d=0.86, h=0.86)
    # 加金色沙发顶饰线
    box("SofaRoyalTrim", (0, FLOOR_Y + 1.04, -3.02), (1.96, 0.035, 0.03), m_gold, bevel=0.01)

    # 左侧：鎏金球杆立架（4 支球杆）+ 大理石边桌 + 花瓶
    box("GildedStandBase", (-3.55, FLOOR_Y + 0.04, 1.9), (0.8, 0.08, 0.5), m_gold, bevel=0.03)
    box("GildedStandBack", (-3.55, FLOOR_Y + 0.8, 2.12), (0.8, 1.55, 0.08), m_dark, bevel=0.03)
    for k in range(4):
        cx = -3.82 + k * 0.18
        cyl(f"RoyalCueProp{k}", (cx, FLOOR_Y + 0.82, 2.02), 0.016, 1.48, mat("PoolCueWood", "#7a4a22", roughness=0.28, coat=0.7) if k % 2 == 0 else m_dark, vertices=10, smooth=True, r2=0.026)
        sphere(f"RoyalCueTip{k}", (cx, FLOOR_Y + 1.565, 2.02), 0.02, mat("PoolCueTip", "#3b7fc4", roughness=0.6), seg=10, rings=6)
    torus("GildedStandCrest", (-3.55, FLOOR_Y + 1.62, 2.12), 0.16, 0.025, m_gold, axis="z", major_seg=24, minor_seg=8)

    # 右侧：大理石边桌 + 奖杯 + 古典瓮 + 红色丝绒软凳
    box("RoyalSideTop", (3.65, FLOOR_Y + 0.72, 1.7), (0.88, 0.06, 1.5), m_marble, bevel=0.025)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(f"RoyalSideLeg{sx}{sz}", (3.65 + sx * 0.34, FLOOR_Y + 0.36, 1.7 + sz * 0.58), 0.035, 0.72, m_gold, vertices=12, smooth=True, bevel=0.006)
    box("RoyalSideShelf", (3.65, FLOOR_Y + 0.2, 1.7), (0.72, 0.04, 1.26), m_dark, bevel=0.015)
    # 奖杯 + 古典双耳瓮
    lathe("RoyalTrophyCup", [(0.09, 0), (0.1, 0.04), (0.045, 0.08), (0.04, 0.2), (0.08, 0.28), (0.105, 0.36), (0.11, 0.44)], m_gold, pos=(3.65, FLOOR_Y + 0.75, 1.45), seg=22, smooth=True)
    box("RoyalTrophyBase", (3.65, FLOOR_Y + 0.785, 1.45), (0.24, 0.07, 0.24), m_dark, bevel=0.02)
    for sx in (-1, 1):
        torus(f"RoyalTrophyHandle{sx}", (3.65 + sx * 0.115, FLOOR_Y + 1.08, 1.45), 0.07, 0.016, m_gold, axis="z", major_seg=20, minor_seg=6)
    lathe("RoyalUrn", [(0.07, 0), (0.09, 0.05), (0.16, 0.18), (0.17, 0.3), (0.1, 0.42), (0.07, 0.48), (0.12, 0.54)], mat("EnvCeramic3", "#e6ddc8", roughness=0.18, coat=0.8), pos=(3.65, FLOOR_Y + 0.75, 2.0), seg=24, smooth=True)
    # 正前方软凳 + 边桌
    box("RoyalOttoman", (0, FLOOR_Y + 0.28, 2.75), (1.2, 0.46, 0.62), m_velvet2, bevel=0.09)
    box("RoyalOttomanBase", (0, FLOOR_Y + 0.05, 2.75), (1.26, 0.1, 0.68), m_gold, bevel=0.03)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(f"RoyalOttomanLeg{sx}{sz}", (sx * 0.5, FLOOR_Y + 0.01, 2.75 + sz * 0.24), 0.04, 0.1, m_gold, vertices=10, smooth=True)

    # 帷幕（正面墙两侧，酒红丝绒 + 金绑带）
    for sx, x in ((-1, -3.95), (1, 3.95)):
        for k in range(4):
            r_off = k * 0.11
            cyl(f"CurtainRoyal{sx}{k}", (x + sx * r_off, 0.85, RZ - 0.22 - r_off * 0.3), 0.1, 3.1, m_velvet, vertices=14, smooth=True)
        torus(f"CurtainTie{sx}", (x + sx * 0.16, 0.05, RZ - 0.36), 0.26, 0.035, m_gold, axis="z", major_seg=26, minor_seg=8)
        box(f"CurtainRod{sx}", (x + sx * 0.16, 2.38, RZ - 0.2), (0.9, 0.07, 0.07), m_gold, bevel=0.02)
        sphere(f"CurtainFinial{sx}", (x + sx * 0.58, 2.38, RZ - 0.2), 0.075, m_gold, seg=14, rings=8)

    # 左前/右前角：古典花瓶与高脚花架
    for sx in (-1, 1):
        potted_plant(f"RoyalPlant{sx}", (sx * 3.55, FLOOR_Y, 2.85), m_marble, mat("EnvLeaf", "#2d5c38", roughness=0.7), mat("EnvLeaf2", "#1c3f27", roughness=0.7), h=0.95)
    return save("env-royal")


# ===========================================================================
# 球杆（cue.glb）：杆尾在原点，沿 +X 指向杆头（长 1.45）
# ===========================================================================
def build_cue():
    m_ebony = mat("PoolCueEbony", "#1c1410", roughness=0.18, coat=0.9)
    m_wrap = mat("PoolCueWrap", "#151515", roughness=0.75)
    m_wood = mat("PoolCueWood", "#7b4a22", roughness=0.25, coat=0.8)
    m_maple = mat("PoolCueWoodLight", "#e3c48e", roughness=0.28, coat=0.7)
    m_steel = mat("PoolCueSteel", "#d6d9de", metallic=1.0, roughness=0.16)
    m_ivory = mat("PoolCueIvory", "#f2e8d2", roughness=0.2, coat=0.6)
    m_tip = mat("PoolCueTip", "#3b7fc4", roughness=0.65)
    m_gold = mat("PoolCueGold", "#d9a441", metallic=1.0, roughness=0.22)

    def seg(name, x0, x1, r0, r1, material, verts=18):
        cyl(name, ((x0 + x1) / 2, 0, 0), r0, x1 - x0, material, axis="x", vertices=verts, smooth=True, r2=r1)

    seg("CueButtCap", -0.02, 0.02, 0.019, 0.019, m_gold)
    seg("CueButtSleeve", 0.02, 0.24, 0.019, 0.016, m_ebony)
    # 杆尾镶嵌金线环
    for k, xk in enumerate((0.05, 0.085, 0.215)):
        torus(f"CueButtRing{k}", (xk, 0, 0), 0.0192 - k * 0.0006, 0.0018, m_gold, axis="x", major_seg=22, minor_seg=6)
    seg("CueWrap", 0.24, 0.52, 0.0158, 0.0152, m_wrap)
    for k in range(7):
        torus(f"CueWrapRing{k}", (0.265 + k * 0.036, 0, 0), 0.0154, 0.0014, mat("PoolCueWrapLine", "#2c2c2c", roughness=0.6), axis="x", major_seg=20, minor_seg=6)
    seg("CueWrapRings", 0.52, 0.54, 0.0155, 0.015, m_gold)
    seg("CueForearm", 0.54, 0.86, 0.0148, 0.0112, m_wood)
    # 前臂四个菱形尖角木饰
    for k in range(4):
        a = k * PI / 2 + PI / 4
        ico(f"CuePoint{k}", (0.70, math.sin(a) * 0.0128, math.cos(a) * 0.0128), 0.012, m_ebony, scale=(2.2, 0.4, 0.8), sub=1, smooth=True, rx=a)
    seg("CueJointA", 0.86, 0.872, 0.0116, 0.0116, m_gold)
    seg("CueJointSteel", 0.872, 0.905, 0.0112, 0.0112, m_steel)
    seg("CueJointB", 0.905, 0.914, 0.0108, 0.0108, m_gold)
    seg("CueShaft", 0.914, 1.405, 0.0106, 0.0066, m_maple)
    seg("CueFerrule", 1.405, 1.432, 0.0066, 0.0064, m_ivory)
    seg("CueTip", 1.432, 1.448, 0.0064, 0.0054, m_tip)
    return save("cue")


# ===========================================================================
# 三角框（rack.glb）：顶点朝 +X，框住三角形球堆
# ===========================================================================
def build_rack():
    m_wood = mat("PoolRackWood", "#7a3e1c", roughness=0.3, coat=0.7)
    m_gold = mat("PoolBrass", "#d9a441", metallic=1.0, roughness=0.24)
    m_rubber = mat("PoolRubber", "#0c0d0f", roughness=0.7)
    # 三角形外框：三根木条（用旋转 box 拼出三角），球堆顶点约在 x=0.58，框心略偏
    # 以局部坐标原点为三角形中心，顶点朝 +X：外接圆半径 ~0.185
    side = 0.30
    h = side * math.sqrt(3) / 2
    t = 0.024
    bar_y = 0.014
    bar_h = 0.028
    # 底边竖条（沿 z 方向），位于 x = -h/3
    x_back = -h / 3
    box("RackBack", (x_back, bar_y, 0), (t, bar_h, side + 0.03), m_wood, bevel=0.006)
    # 两条斜边：从后角到底部两端连到顶点 (2h/3, 0)
    dx = h
    dz = side / 2 + 0.015
    ang = math.atan2(dz, dx)
    length = math.hypot(dx, dz) + 0.01
    for s in (-1, 1):
        cx = x_back + dx / 2
        cz = s * (side / 4)
        box(f"RackSide{s}", (cx, bar_y, cz), (length, bar_h, t), m_wood, bevel=0.006, ry=-math.atan2(s * dz, dx))
    # 三个角金属包片
    for i, (cx, cz) in enumerate(((x_back, -side / 2 - 0.012), (x_back, side / 2 + 0.012), (x_back + h, 0))):
        box(f"RackCorner{i}", (cx, bar_y, cz), (0.036, bar_h + 0.008, 0.036), m_gold, bevel=0.008)
        sphere(f"RackCornerStud{i}", (cx, bar_y + bar_h / 2 + 0.003, cz), 0.011, m_gold, seg=12, rings=7)
    # 框底面防滑垫（薄）
    box("RackPadBack", (x_back, 0.003, 0), (t + 0.004, 0.006, side), m_rubber)
    return save("rack")


def build_chalk():
    m_chalk = mat("PoolChalk", "#2c6fb8", roughness=0.85)
    m_dark = mat("PoolChalkSleeve", "#1e242c", roughness=0.65)
    box("ChalkCore", (0, 0.013, 0), (0.034, 0.026, 0.034), m_chalk, bevel=0.003)
    box("ChalkSleeveA", (0, 0.007, 0), (0.039, 0.014, 0.039), m_dark, bevel=0.003)
    box("ChalkSleeveB", (0, 0.019, 0), (0.039, 0.004, 0.039), m_dark, bevel=0.002)
    return save("chalk")


def build_trophy():
    m_gold = mat("TrophyGold", "#e3b345", metallic=1.0, roughness=0.18)
    m_gold_d = mat("TrophyGoldDark", "#a87a22", metallic=1.0, roughness=0.3)
    m_base = mat("TrophyMarble", "#efe8da", roughness=0.22, coat=0.6)
    m_plaque = mat("TrophyPlaque", "#2a1a12", roughness=0.4)
    box("TrophyBase", (0, 0.045, 0), (0.26, 0.09, 0.26), m_base, bevel=0.02)
    box("TrophyBaseTrim", (0, 0.095, 0), (0.21, 0.02, 0.21), m_gold, bevel=0.01)
    box("TrophyPlaque", (0, 0.05, 0.132), (0.14, 0.04, 0.008), m_plaque, bevel=0.004)
    lathe("TrophyStem", [(0.07, 0.105), (0.04, 0.14), (0.032, 0.2), (0.06, 0.235)], m_gold, seg=22, smooth=True)
    lathe("TrophyCup", [(0.055, 0.235), (0.1, 0.27), (0.125, 0.34), (0.13, 0.43), (0.125, 0.5), (0.142, 0.52), (0.12, 0.52), (0.115, 0.48)], m_gold, seg=28, smooth=True)
    for s in (-1, 1):
        torus(f"TrophyHandle{s}", (s * 0.145, 0.4, 0), 0.085, 0.016, m_gold_d, axis="z", major_seg=22, minor_seg=7)
    sphere("TrophyFinial", (0, 0.48, 0), 0.03, m_gold, seg=14, rings=8)
    return save("trophy")


BUILDERS = {
    "table": build_table,
    "env-classic": build_env_classic,
    "env-neon": build_env_neon,
    "env-royal": build_env_royal,
    "cue": build_cue,
    "rack": build_rack,
    "chalk": build_chalk,
    "trophy": build_trophy,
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
    print("[pool3d-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()