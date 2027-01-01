#!/usr/bin/env python3
"""rhythm3d（立体音轨 · Beat Lane）原创 Blender 资产：
stage（主舞台）/ lane（音符轨道单元）/ judge-line（判定线）/ note（音符）/ gold-note（金音符）/ speaker（大音箱）/
truss（灯光桁架）/ eq-bar（均衡器光柱）/ ring（击中扩散光环）/ trophy（金唱片奖杯）/
env-neon / env-cyber / env-cosmic（三主题舞台环境：霓虹夜店 / 赛博日落 / 星际轨道）。
用法：blender -b --factory-startup --python assets-src/rhythm3d/blender/build_assets.py -- --out-dir assets-src/rhythm3d/blender [--only stage,lane]
坐标约定：three (x, y-up, z) → Blender (x, -z, y)。舞台前沿 z=-4.2，轨道沿 z 从 -4.3 延伸到 +4.9，判定线在 z=+2.2。
"""
import argparse
import json
import math
import os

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


def save(name):
    out = os.path.join(OUT_DIR, f"{name}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=out)
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris = 0
    for o in objects:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    info = {"name": name, "blend": out, "bytes": os.path.getsize(out), "objects": len(objects), "triangles": tris, "materials": len(bpy.data.materials)}
    print("[rhythm3d-blender] " + json.dumps(info))
    return info


# ===========================================================================
# stage：主舞台（台面 9.6×3.2，顶面 y=0.62，前沿 z=-4.2，背墙在 z=-7.3）
# ===========================================================================
def build_stage():
    m_body = mat("RhythmStageBody", "#191430", metallic=0.6, roughness=0.32)
    m_floor = mat("RhythmStageFloor", "#24213c", roughness=0.42, metallic=0.35)
    m_wall = mat("RhythmStageWall", "#1b1930", roughness=0.55, metallic=0.25)
    m_screen = mat("RhythmScreen", "#0a0a16", roughness=0.12, metallic=0.1, emit="#221a44", emit_strength=0.6)
    m_neon = mat("RhythmNeon", "#ff2bd6", emit="#ff2bd6", emit_strength=6.0)
    m_neon2 = mat("RhythmNeon2", "#24e0ff", emit="#24e0ff", emit_strength=6.0)
    m_trim = mat("RhythmTrim", "#d8b46a", metallic=1.0, roughness=0.24)
    m_lamp = mat("RhythmLampA", "#fff2c8", emit="#fff2c8", emit_strength=3.5)

    box("StageDeck", (0, 0.50, -5.8), (9.6, 0.24, 3.2), m_floor, bevel=0.05)
    box("StageBody", (0, 0.19, -5.8), (9.3, 0.34, 2.98), m_body, bevel=0.04)
    box("StageSkirtGlow", (0, 0.30, -4.30), (9.2, 0.06, 0.05), m_neon)
    box("StageEdgeL", (-4.74, 0.5, -5.8), (0.1, 0.28, 3.22), m_neon2)
    box("StageEdgeR", (4.74, 0.5, -5.8), (0.1, 0.28, 3.22), m_neon2)
    box("StageStep", (0, 0.30, -4.02), (3.6, 0.12, 0.44), m_body, bevel=0.03)
    box("StageStepGlow", (0, 0.375, -3.80), (3.4, 0.03, 0.04), m_neon)
    box("StageStepTrim", (0, 0.24, -3.80), (3.7, 0.05, 0.5), m_trim, bevel=0.02)
    # 背墙 + 大屏
    box("StageBackWall", (0, 2.5, -7.35), (9.6, 3.8, 0.3), m_wall)
    box("WallTrimTop", (0, 4.42, -7.2), (9.8, 0.14, 0.36), m_trim, bevel=0.03)
    box("WallTrimBottom", (0, 0.62, -7.2), (9.8, 0.1, 0.36), m_trim, bevel=0.03)
    box("ScreenFrame", (0, 2.52, -7.08), (5.7, 3.2, 0.12), m_body, bevel=0.04)
    box("ScreenGlass", (0, 2.52, -7.0), (5.3, 2.8, 0.05), m_screen)
    box("ScreenNeonTop", (0, 4.16, -7.0), (5.4, 0.06, 0.05), m_neon)
    box("ScreenNeonBottom", (0, 0.88, -7.0), (5.4, 0.06, 0.05), m_neon2)
    # 两侧灯柱
    for sx in (-1, 1):
        box(f"Tower{sx}", (sx * 4.72, 2.2, -6.95), (0.55, 4.4, 0.62), m_body, bevel=0.04)
        box(f"TowerGlow{sx}", (sx * 4.72, 2.4, -6.62), (0.16, 3.8, 0.05), m_neon2 if sx < 0 else m_neon)
        box(f"TowerCap{sx}", (sx * 4.72, 4.46, -6.95), (0.66, 0.12, 0.72), m_trim, bevel=0.03)
    # 舞台角落地灯 4 盏
    for sx in (-1, 1):
        for k, zz in enumerate((-4.55, -6.6)):
            cyl(f"SpotCan{sx}{k}", (sx * 3.2, 0.74, zz), 0.17, 0.3, m_body, axis="y", vertices=16, bevel=0.03, rx=0.5, rz=sx * -0.25)
            sphere(f"SpotLens{sx}{k}", (sx * 3.2, 0.9, zz + 0.12), 0.13, m_lamp, seg=12, rings=8)
    # 舞台前沿监听音箱 2 只
    for sx in (-1, 1):
        box(f"Monitor{sx}", (sx * 2.6, 0.73, -4.42), (0.62, 0.2, 0.34), m_body, bevel=0.03, rx=-0.3)
        box(f"MonitorGrille{sx}", (sx * 2.6, 0.79, -4.56), (0.5, 0.12, 0.03), m_trim, rx=-0.3)
    return save("stage")


# ===========================================================================
# lane：音符轨道单元（1.0 宽 × 9.2 长，顶面 y≈0.305，中心 z=0.3）
# ===========================================================================
def build_lane():
    m_panel = mat("RhythmLanePanel", "#1d1b34", roughness=0.38, metallic=0.45)
    m_rail = mat("RhythmLaneRail", "#2d2a46", metallic=0.9, roughness=0.28)
    m_glow = mat("RhythmLaneGlow", "#ffffff", emit="#ffffff", emit_strength=3.5)
    m_base = mat("RhythmLaneBase", "#100e20", roughness=0.5, metallic=0.4)

    box("LanePanel", (0, 0.24, 0.3), (0.86, 0.08, 9.2), m_panel, bevel=0.02)
    box("LaneBase", (0, 0.11, 0.3), (0.98, 0.18, 9.2), m_base, bevel=0.03)
    for sx in (-1, 1):
        box(f"LaneRail{sx}", (sx * 0.46, 0.27, 0.3), (0.08, 0.13, 9.2), m_rail, bevel=0.02)
        box(f"LaneGlow{sx}", (sx * 0.405, 0.305, 0.3), (0.035, 0.035, 9.0), m_glow)
    # 远端接收端发光模块（判定线位置之外的装饰）
    box("LaneHead", (0, 0.29, -4.22), (0.9, 0.06, 0.12), m_glow)
    box("LaneTail", (0, 0.29, 4.84), (0.9, 0.06, 0.12), m_rail)
    # 面板上的节拍刻度条（每 1.15m 一根，微发光）
    for k in range(8):
        zz = -3.45 + k * 1.0
        box(f"LaneTick{k}", (0, 0.283, zz), (0.7, 0.012, 0.03), m_rail)
    return save("lane")


# ===========================================================================
# judge-line：判定线（宽 3.5，原点即判定线中心，贴地放置）
# ===========================================================================
def build_judge_line():
    m_glow = mat("RhythmJudgeGlow", "#ffffff", emit="#ffffff", emit_strength=5.0)
    m_hot = mat("RhythmJudgeHot", "#ffffff", emit="#ffffff", emit_strength=9.0)
    m_base = mat("RhythmJudgeBase", "#18152c", metallic=0.8, roughness=0.3)
    m_cyan = mat("RhythmCyan", "#5ff6ff", emit="#5ff6ff", emit_strength=5.5)
    m_trim = mat("RhythmTrim", "#d8b46a", metallic=1.0, roughness=0.24)

    box("JudgeBase", (0, 0.02, 0), (3.56, 0.05, 0.36), m_base, bevel=0.02)
    box("JudgeBar", (0, 0.065, 0), (3.4, 0.055, 0.2), m_glow, bevel=0.015)
    box("JudgeHot", (0, 0.095, 0), (3.3, 0.022, 0.055), m_hot)
    box("JudgeTrimL", (-1.74, 0.05, 0), (0.06, 0.09, 0.38), m_trim, bevel=0.015)
    box("JudgeTrimR", (1.74, 0.05, 0), (0.06, 0.09, 0.38), m_trim, bevel=0.015)
    for sx in (-1, 1):
        sphere(f"JudgeOrb{sx}", (sx * 1.8, 0.09, 0), 0.085, m_cyan, seg=14, rings=10)
        torus(f"JudgeHalo{sx}", (sx * 1.8, 0.09, 0), 0.12, 0.02, m_trim, axis="y", major_seg=18, minor_seg=6)
    return save("judge-line")


# ===========================================================================
# note：标准音符（宽 0.84，原点在中心底部）
# ===========================================================================
def build_note():
    m_core = mat("RhythmNoteCore", "#15132c", roughness=0.18, metallic=0.5, coat=0.6)
    m_glow = mat("RhythmNoteGlow", "#ffffff", emit="#ffffff", emit_strength=4.2)
    m_gem = mat("RhythmNoteGem", "#ffffff", emit="#ffffff", emit_strength=6.0)
    m_trim = mat("RhythmNoteTrim", "#bfc7e6", metallic=1.0, roughness=0.2)

    cyl("NoteShade", (0, 0.015, 0), 0.42, 0.03, m_trim, vertices=24, bevel=0.01)
    cyl("NoteShell", (0, 0.095, 0), 0.37, 0.14, m_core, vertices=6, bevel=0.025, smooth=False, ry=PI / 6)
    torus("NoteGlowRing", (0, 0.18, 0), 0.3, 0.045, m_glow, axis="y", major_seg=24, minor_seg=8)
    ico("NoteGem", (0, 0.2, 0), 0.16, m_gem, scale=(1.0, 0.6, 1.0), sub=1, smooth=True)
    for sx in (-1, 1):
        box(f"NoteWing{sx}", (sx * 0.36, 0.1, 0), (0.1, 0.05, 0.34), m_glow, bevel=0.02, ry=0.0)
    return save("note")


# ===========================================================================
# gold-note：金音符（皇冠晶体 + 双光环）
# ===========================================================================
def build_gold_note():
    m_gold = mat("RhythmGold", "#ffc233", metallic=1.0, roughness=0.17)
    m_gold_glow = mat("RhythmGoldGlow", "#ffd75e", emit="#ffd75e", emit_strength=5.0)
    m_base = mat("RhythmGoldBase", "#3a2a12", metallic=0.7, roughness=0.3)

    cyl("GoldBase", (0, 0.02, 0), 0.43, 0.04, m_base, vertices=24, bevel=0.012)
    cyl("GoldCrown", (0, 0.2, 0), 0.35, 0.2, m_gold, vertices=6, r2=0.12, bevel=0.02, smooth=False)
    ico("GoldGem", (0, 0.44, 0), 0.2, m_gold_glow, scale=(1.0, 1.1, 1.0), sub=1, smooth=True)
    torus("GoldHaloA", (0, 0.16, 0), 0.4, 0.035, m_gold, axis="y", major_seg=24, minor_seg=8)
    torus("GoldHaloB", (0, 0.33, 0), 0.33, 0.026, m_gold_glow, axis="y", major_seg=20, minor_seg=6)
    for k in range(4):
        ang = PI / 2 * k + PI / 4
        sphere(f"GoldStar{k}", (0.46 * math.cos(ang), 0.26, 0.46 * math.sin(ang)), 0.06, m_gold_glow, seg=10, rings=6)
    return save("gold-note")


# ===========================================================================
# speaker：舞台大音箱（1.25×2.5×1.0）
# ===========================================================================
def build_speaker():
    m_body = mat("RhythmSpeakerBody", "#14121e", roughness=0.4, metallic=0.5)
    m_cone = mat("RhythmSpeakerCone", "#2b2740", roughness=0.5, metallic=0.3)
    m_ring = mat("RhythmSpeakerRing", "#3a3552", metallic=0.9, roughness=0.28)
    m_trim = mat("RhythmTrim", "#d8b46a", metallic=1.0, roughness=0.24)
    m_cyan = mat("RhythmCyan", "#5ff6ff", emit="#5ff6ff", emit_strength=5.5)

    box("Cab", (0, 1.25, 0), (1.25, 2.5, 1.0), m_body, bevel=0.06)
    box("CabTrimTop", (0, 2.47, 0), (1.32, 0.1, 1.06), m_trim, bevel=0.03)
    box("CabTrimBottom", (0, 0.05, 0), (1.32, 0.1, 1.06), m_trim, bevel=0.03)
    cyl("WooferRing", (0, 0.86, 0.5), 0.44, 0.07, m_ring, axis="z", vertices=26, bevel=0.02)
    cyl("WooferCone", (0, 0.86, 0.53), 0.36, 0.06, m_cone, axis="z", vertices=24, r2=0.12)
    sphere("WooferDust", (0, 0.86, 0.56), 0.1, m_body, seg=14, rings=8)
    torus("WooferGlow", (0, 0.86, 0.535), 0.39, 0.022, m_cyan, axis="z", major_seg=26, minor_seg=6)
    cyl("TweeterRing", (0, 1.78, 0.5), 0.27, 0.07, m_ring, axis="z", vertices=22, bevel=0.015)
    cyl("TweeterCone", (0, 1.78, 0.53), 0.2, 0.06, m_cone, axis="z", vertices=20, r2=0.07)
    sphere("TweeterDust", (0, 1.78, 0.555), 0.06, m_body, seg=10, rings=6)
    box("CabLed", (0, 2.28, 0.515), (0.9, 0.045, 0.03), m_cyan)
    box("Port", (0, 0.34, 0.505), (0.6, 0.1, 0.03), m_ring)
    return save("speaker")


# ===========================================================================
# truss：灯光桁架（横跨 10.4m，5 盏摇头灯，原点在桁架中心）
# ===========================================================================
def build_truss():
    m_truss = mat("RhythmTruss", "#8b93a8", metallic=1.0, roughness=0.32)
    m_dark = mat("RhythmTrussDark", "#23202e", metallic=0.55, roughness=0.42)
    m_lamp = mat("RhythmLampA", "#fff2c8", emit="#fff2c8", emit_strength=3.5)

    for dy in (-0.22, 0.22):
        for dz in (-0.22, 0.22):
            box(f"TrussChord{dy}{dz}", (0, dy, dz), (10.4, 0.07, 0.07), m_truss, bevel=0.015)
    for k in range(9):
        xx = -4.6 + k * 1.15
        box(f"TrussBraceA{k}", (xx, 0.22, 0), (0.055, 0.44, 0.055), m_truss, rz=0.62)
        box(f"TrussBraceB{k}", (xx + 0.57, -0.22, 0), (0.055, 44 * 0.01, 0.055), m_truss, rz=-0.62)
        box(f"TrussBraceC{k}", (xx, 0, 0.22), (0.055, 0.055, 0.44), m_truss, ry=0.62)
    for k, xx in enumerate((-4.0, -2.0, 0.0, 2.0, 4.0)):
        cyl(f"LampYoke{k}", (xx, -0.42, 0), 0.1, 0.26, m_dark, axis="y", vertices=12)
        cyl(f"LampHead{k}", (xx, -0.66, 0), 0.19, 0.34, m_dark, axis="y", vertices=16, bevel=0.03, rx=0.28 * (1 if k % 2 else -1))
        sphere(f"LampLens{k}", (xx, -0.84, 0.02), 0.13, m_lamp, seg=12, rings=8)
    return save("truss")


# ===========================================================================
# eq-bar：均衡器光柱单元（基准高 1.15，原点在底部，整体沿 y 缩放即可）
# ===========================================================================
def build_eq_bar():
    m_trim = mat("RhythmTrim", "#d8b46a", metallic=1.0, roughness=0.24)
    m_glow = mat("RhythmEqGlow", "#ffffff", emit="#ffffff", emit_strength=4.0)
    m_cyan = mat("RhythmCyan", "#5ff6ff", emit="#5ff6ff", emit_strength=5.5)
    m_body = mat("RhythmStageBody", "#191430", metallic=0.6, roughness=0.32)

    box("EqBase", (0, 0.04, 0), (0.34, 0.08, 0.34), m_trim, bevel=0.02)
    box("EqColumn", (0, 0.56, 0), (0.24, 0.96, 0.24), m_glow, bevel=0.03)
    box("EqSegA", (0, 0.3, 0), (0.28, 0.03, 0.28), m_body)
    box("EqSegB", (0, 0.58, 0), (0.28, 0.03, 0.28), m_body)
    box("EqSegC", (0, 0.86, 0), (0.28, 0.03, 0.28), m_body)
    box("EqCap", (0, 1.1, 0), (0.3, 0.06, 0.3), m_cyan, bevel=0.02)
    return save("eq-bar")


# ===========================================================================
# ring：击中扩散光环（半径 1.0 基准，平放）
# ===========================================================================
def build_ring():
    m_glow = mat("RhythmRingGlow", "#ffffff", emit="#ffffff", emit_strength=5.0)
    m_core = mat("RhythmRingCore", "#ffffff", emit="#ffffff", emit_strength=8.0)

    torus("RingOuter", (0, 0, 0), 1.0, 0.036, m_glow, axis="y", major_seg=40, minor_seg=8)
    torus("RingInner", (0, 0, 0), 0.72, 0.018, m_core, axis="y", major_seg=36, minor_seg=6)
    for k in range(6):
        ang = PI / 3 * k
        sphere(f"RingSpark{k}", (1.1 * math.cos(ang), 0.02, 1.1 * math.sin(ang)), 0.055, m_core, seg=10, rings=6)
    return save("ring")


# ===========================================================================
# trophy：金唱片奖杯（结算台）
# ===========================================================================
def build_trophy():
    m_base = mat("RhythmTrophyBase", "#1c1830", roughness=0.35, metallic=0.6)
    m_gold = mat("RhythmGold", "#ffc233", metallic=1.0, roughness=0.17)
    m_disc = mat("RhythmDisc", "#0c0c12", roughness=0.3, metallic=0.4)
    m_glow = mat("RhythmGoldGlow", "#ffd75e", emit="#ffd75e", emit_strength=5.0)

    cyl("TrophyFootA", (0, 0.06, 0), 0.62, 0.12, m_base, vertices=28, bevel=0.03)
    cyl("TrophyFootB", (0, 0.2, 0), 0.46, 0.16, m_base, vertices=28, bevel=0.03)
    torus("TrophyGoldRing", (0, 0.14, 0), 0.52, 0.04, m_gold, axis="y", major_seg=32, minor_seg=8)
    cyl("TrophyStem", (0, 0.52, 0), 0.12, 0.5, m_gold, vertices=18, bevel=0.02)
    cyl("TrophyDiscOuter", (0, 1.34, 0), 0.72, 0.07, m_disc, axis="z", vertices=40, bevel=0.02)
    torus("TrophyDiscRim", (0, 1.34, 0), 0.74, 0.05, m_gold, axis="z", major_seg=40, minor_seg=8)
    cyl("TrophyLabel", (0, 1.34, 0.045), 0.26, 0.03, m_gold, axis="z", vertices=26, bevel=0.01)
    cyl("TrophyLabelInner", (0, 1.34, 0.062), 0.12, 0.02, m_glow, axis="z", vertices=20)
    torus("TrophyGrooveA", (0, 1.34, 0.04), 0.42, 0.012, m_disc, axis="z", major_seg=36, minor_seg=5)
    torus("TrophyGrooveB", (0, 1.34, 0.04), 0.56, 0.012, m_disc, axis="z", major_seg=36, minor_seg=5)
    # 顶部小星
    ico("TrophyStar", (0, 2.22, 0), 0.16, m_glow, scale=(1, 1, 0.7), sub=1, smooth=True)
    cyl("TrophyTopStem", (0, 2.06, 0), 0.05, 0.2, m_gold, vertices=10)
    return save("trophy")


# ===========================================================================
# env-neon：霓虹夜店环境（后墙霓虹拱门 + 光管墙 + 迪斯科球 + 侧台 + 城市夜灯）
# ===========================================================================
def build_env_neon():
    m_floor = mat("RhythmEnvFloor", "#1a1730", roughness=0.55, metallic=0.3)
    m_dark = mat("RhythmEnvDark", "#14111f", roughness=0.5, metallic=0.45)
    m_neon = mat("RhythmNeon", "#ff2bd6", emit="#ff2bd6", emit_strength=6.0)
    m_neon2 = mat("RhythmNeon2", "#24e0ff", emit="#24e0ff", emit_strength=6.0)
    m_cyan = mat("RhythmCyan", "#5ff6ff", emit="#5ff6ff", emit_strength=5.5)
    m_disco = mat("RhythmDisco", "#cfd6e6", metallic=1.0, roughness=0.06)
    m_gold = mat("RhythmGold", "#ffc233", metallic=1.0, roughness=0.17)
    m_soft = mat("RhythmNeonSoft", "#7a3cff", emit="#7a3cff", emit_strength=2.2)
    m_trim = mat("RhythmTrim", "#d8b46a", metallic=1.0, roughness=0.24)

    box("EnvFloor", (0, -0.06, -1.2), (24, 0.1, 22), m_floor)
    # 后墙霓虹拱门
    for sx in (-1, 1):
        box(f"NeonArchL{sx}", (sx * 3.5, 2.5, -8.6), (0.28, 5.0, 0.28), m_neon)
        box(f"NeonArchIn{sx}", (sx * 2.95, 2.5, -8.6), (0.12, 4.6, 0.14), m_neon2)
        sphere(f"ArchOrb{sx}", (sx * 3.5, 5.15, -8.6), 0.22, m_cyan, seg=14, rings=10)
    box("NeonArchTop", (0, 5.0, -8.6), (7.3, 0.28, 0.28), m_neon)
    box("NeonArchTopIn", (0, 4.62, -8.6), (6.1, 0.12, 0.14), m_neon2)
    # 两侧竖向光管墙
    for k in range(8):
        xx = -5.8 + k * 1.66
        if abs(xx) < 2.0:
            continue
        mat_k = (m_neon, m_neon2, m_cyan)[k % 3]
        box(f"LightTube{k}", (xx, 2.6, -9.1), (0.14, 5.2, 0.14), mat_k)
        box(f"LightTubeCapT{k}", (xx, 5.25, -9.1), (0.24, 0.1, 0.24), m_dark)
        box(f"LightTubeCapB{k}", (xx, -0.01, -9.1), (0.24, 0.1, 0.24), m_dark)
    # 背景城市夜灯
    sky = [(-8.4, 3.2, 1.8), (-6.6, 4.4, 1.5), (6.5, 4.0, 1.6), (8.3, 5.2, 2.0), (-10.2, 2.4, 1.6), (10.4, 3.0, 1.8)]
    for i, (x, h, w) in enumerate(sky):
        box(f"Skyline{i}", (x, h / 2 - 0.1, -11.5), (w, h, w), m_dark)
        for j in range(int(h * 2.4)):
            mat_w = m_cyan if (i + j) % 2 == 0 else m_soft
            box(f"SkyWin{i}{j}", (x + (-0.2 + 0.2 * (j % 3)), 0.6 + j * 0.55, -11.5 + w / 2 + 0.02), (0.14, 0.16, 0.03), mat_w)
    # 迪斯科球
    sphere("DiscoBall", (0, 5.9, -5.4), 0.72, m_disco, seg=20, rings=12)
    cyl("DiscoStem", (0, 6.9, -5.4), 0.03, 1.3, m_trim, vertices=8)
    ico("DiscoCut", (0, 5.9, -5.4), 0.74, m_disco, sub=1, smooth=False)
    # 两侧霓虹台阶台
    for sx in (-1, 1):
        box(f"SideStage{sx}", (sx * 6.2, 0.28, -2.4), (2.4, 0.56, 4.6), m_dark, bevel=0.05)
        box(f"SideStageGlow{sx}", (sx * 6.2, 0.58, -2.4), (2.2, 0.05, 4.4), m_neon2 if sx < 0 else m_neon)
        box(f"SideStageStep{sx}", (sx * 6.2, 0.14, 0.25), (1.8, 0.26, 0.7), m_dark)
        # 栏杆
        for k in range(4):
            zz = -4.2 + k * 1.5
            cyl(f"RailPost{sx}{k}", (sx * 5.0, 0.65, zz), 0.04, 0.75, m_trim, vertices=10)
        box(f"RailBar{sx}", (sx * 5.0, 1.02, -1.95), (0.07, 0.07, 4.6), m_trim)
    # 悬浮音符雕塑
    for i, (x, y, z, kind) in enumerate([(-4.0, 4.9, -5.8, 0), (4.0, 5.1, -5.8, 1), (-6.0, 3.9, -5.2, 1), (6.0, 4.1, -5.2, 0)]):
        ico(f"NoteSculpt{i}", (x, y, z), 0.34, m_gold if kind == 0 else m_cyan, scale=(1, 1.2, 1), sub=1, smooth=True)
        torus(f"NoteSculptRing{i}", (x, y, z), 0.55, 0.04, m_neon if kind == 0 else m_neon2, axis="z", major_seg=24, minor_seg=6, rx=0.35)
    # 地面霓虹导光条
    for sx in (-1, 1):
        box(f"FloorStrip{sx}", (sx * 4.4, 0.005, 0.6), (0.1, 0.02, 14.0), m_neon if sx < 0 else m_neon2)
    return save("env-neon")


# ===========================================================================
# env-cyber：赛博日落环境（巨型落日 + 城市剪影 + 高架光轨 + 棕榈树 + 广告牌）
# ===========================================================================
def build_env_cyber():
    m_floor = mat("RhythmEnvFloor", "#1a1730", roughness=0.55, metallic=0.3)
    m_dark = mat("RhythmEnvDark", "#14111f", roughness=0.5, metallic=0.45)
    m_sun = mat("RhythmSunset", "#ff7a3c", emit="#ff7a3c", emit_strength=3.6)
    m_sunbar = mat("RhythmSunsetBar", "#2a1638", roughness=0.5, metallic=0.3)
    m_city = mat("RhythmCityDark", "#16122a", roughness=0.5, metallic=0.4)
    m_win_a = mat("RhythmCityWindow", "#ffcf5a", emit="#ffcf5a", emit_strength=4.2)
    m_neon = mat("RhythmNeon", "#ff2bd6", emit="#ff2bd6", emit_strength=6.0)
    m_neon2 = mat("RhythmNeon2", "#24e0ff", emit="#24e0ff", emit_strength=6.0)
    m_cyan = mat("RhythmCyan", "#5ff6ff", emit="#5ff6ff", emit_strength=5.5)
    m_palm = mat("RhythmPalm", "#0f3a3a", roughness=0.7, metallic=0.1)
    m_trim = mat("RhythmTrim", "#d8b46a", metallic=1.0, roughness=0.24)

    box("EnvFloor", (0, -0.06, -1.2), (24, 0.1, 22), m_floor)
    # 巨型落日圆盘 + 横向切条
    cyl("SunsetDisc", (0, 3.9, -11.0), 3.6, 0.18, m_sun, axis="z", vertices=40)
    for k in range(5):
        box(f"SunsetBar{k}", (0, 1.6 + k * 0.62, -10.9), (6.4, 0.1 + k * 0.035, 0.05), m_sunbar)
    # 城市楼群剪影 + 窗灯
    blds = [(-9.4, 3.4, 1.7), (-7.2, 4.8, 1.5), (-5.2, 2.8, 1.4), (-3.4, 4.0, 1.3), (3.3, 3.6, 1.3), (5.2, 5.0, 1.5), (7.1, 3.0, 1.4), (9.3, 4.4, 1.7), (-10.6, 2.2, 1.2), (10.8, 2.6, 1.3)]
    for i, (x, h, w) in enumerate(blds):
        box(f"CityTower{i}", (x, h / 2 - 0.1, -9.6), (w, h, w), m_city)
        rows = int(h * 2.2)
        for j in range(rows):
            if (i + j) % 3 == 2:
                continue
            mat_w = m_neon2 if (i + j) % 2 == 0 else m_win_a
            box(f"CityWin{i}{j}", (x + (-0.24 + 0.24 * (j % 3)), 0.55 + j * 0.5, -9.6 + w / 2 + 0.02), (0.16, 0.14, 0.03), mat_w)
    # 高架光轨（横跨城市上空）
    box("Skyway", (0, 6.2, -8.4), (20, 0.14, 0.34), m_city)
    box("SkywayGlow", (0, 6.16, -8.24), (20, 0.05, 0.06), m_neon2)
    for k in range(4):
        cyl(f"SkywayPost{k}", (-7.5 + k * 5.0, 3.05, -8.4), 0.14, 6.1, m_city, vertices=12)
        box(f"SkywayPostGlow{k}", (-7.5 + k * 5.0, 3.05, -8.24), (0.05, 5.6, 0.04), m_neon)
    # 广告牌
    box("BillboardFrame", (-6.6, 3.5, -7.4), (3.0, 1.5, 0.18), m_city, rz=0.28)
    box("BillboardGlow", (-6.6, 3.5, -7.28), (2.7, 1.2, 0.06), m_neon, rz=0.28)
    box("BillboardBarA", (-6.4, 3.8, -7.24), (2.2, 0.12, 0.04), m_neon2, rz=0.28)
    box("BillboardBarB", (-6.8, 3.3, -7.24), (1.9, 0.1, 0.04), m_cyan, rz=0.28)
    cyl("BillboardPostA", (-7.9, 1.4, -7.6), 0.07, 2.8, m_dark, vertices=10)
    cyl("BillboardPostB", (-5.3, 1.4, -7.0), 0.07, 2.8, m_dark, vertices=10)
    # 棕榈树
    for i, (x, z, h) in enumerate([(-5.9, -1.6, 2.9), (6.0, -1.9, 3.1), (-7.6, -5.4, 3.5), (7.8, -5.6, 3.3)]):
        cyl(f"PalmTrunk{i}", (x, h / 2, z), 0.16, h, m_palm, vertices=10, r2=0.1, rx=0.08 * (1 if x < 0 else -1))
        for k in range(6):
            ang = PI / 3 * k
            box(f"PalmLeaf{i}{k}", (x + 0.75 * math.cos(ang), h - 0.05, z + 0.75 * math.sin(ang)), (1.5, 0.05, 0.3), m_palm, rz=-ang, ry=0.22)
    # 路灯
    for i, (x, z) in enumerate([(-4.2, 3.6), (4.2, 3.6), (-4.8, -5.4), (4.8, -5.4)]):
        cyl(f"LampPost{i}", (x, 1.6, z), 0.06, 3.2, m_dark, vertices=10)
        sphere(f"LampGlobe{i}", (x, 3.25, z), 0.17, m_cyan, seg=12, rings=8)
        box(f"LampArm{i}", (x - (0.28 if x > 0 else -0.28), 3.2, z), (0.6, 0.05, 0.05), m_dark)
    # 前景两侧霓虹路障
    for sx in (-1, 1):
        for k, zz in enumerate((1.0, 2.6)):
            box(f"Barrier{sx}{k}", (sx * 4.6, 0.3, zz), (0.12, 0.6, 1.2), m_dark, bevel=0.03)
            box(f"BarrierGlow{sx}{k}", (sx * 4.52, 0.42, zz), (0.04, 0.1, 1.0), m_neon if sx < 0 else m_neon2)
    return save("env-cyber")


# ===========================================================================
# env-cosmic：星际轨道环境（行星 + 星门 + 水晶 + 空间站环 + 陨石）
# ===========================================================================
def build_env_cosmic():
    m_floor = mat("RhythmEnvFloor", "#15132a", roughness=0.5, metallic=0.35)
    m_planet = mat("RhythmPlanet", "#6a5cff", roughness=0.55, metallic=0.1, emit="#3b2cff", emit_strength=0.8)
    m_planet_b = mat("RhythmPlanetB", "#ff8fc0", roughness=0.5, metallic=0.1, emit="#ff5aa8", emit_strength=0.9)
    m_ring = mat("RhythmPlanetRing", "#9aa0ff", emit="#7a80ff", emit_strength=1.8)
    m_neon = mat("RhythmNeon", "#ff2bd6", emit="#ff2bd6", emit_strength=6.0)
    m_neon2 = mat("RhythmNeon2", "#24e0ff", emit="#24e0ff", emit_strength=6.0)
    m_cyan = mat("RhythmCyan", "#5ff6ff", emit="#5ff6ff", emit_strength=5.5)
    m_crystal = mat("RhythmCrystal", "#8ff0ff", metallic=0.2, roughness=0.12, emit="#5fd8ff", emit_strength=2.4)
    m_rock = mat("RhythmRock", "#55506a", roughness=0.85, metallic=0.05)
    m_station = mat("RhythmStation", "#9aa3b8", metallic=0.9, roughness=0.3)
    m_gold = mat("RhythmGold", "#ffc233", metallic=1.0, roughness=0.17)

    box("EnvFloor", (0, -0.06, -1.2), (24, 0.1, 22), m_floor)
    # 星门：三重同心光环 + 12 节点
    for i, (rad, mm) in enumerate([(4.4, m_neon), (3.8, m_neon2), (3.2, m_cyan)]):
        torus(f"StarGate{i}", (0, 3.3, -9.6 - i * 0.05), rad, 0.09, mm, axis="z", major_seg=48, minor_seg=8)
    for k in range(12):
        ang = PI / 6 * k
        sphere(f"GateNode{k}", (4.4 * math.cos(ang), 3.3 + 4.4 * math.sin(ang), -9.5), 0.14, m_gold if k % 3 == 0 else m_cyan, seg=10, rings=6)
    # 大行星 + 星环；小卫星
    sphere("PlanetMajor", (-6.2, 5.4, -13.5), 2.6, m_planet, seg=32, rings=20)
    torus("PlanetRing", (-6.2, 5.4, -13.5), 4.0, 0.12, m_ring, axis="y", major_seg=48, minor_seg=8, rx=0.42, rz=0.18)
    sphere("PlanetMinor", (6.4, 6.0, -12.6), 1.1, m_planet_b, seg=24, rings=14)
    torus("PlanetMinorRing", (6.4, 6.0, -12.6), 1.7, 0.05, m_ring, axis="y", major_seg=36, minor_seg=6, rx=0.5, rz=-0.3)
    # 轨道空间站环
    torus("StationRing", (5.2, 4.4, -8.2), 1.5, 0.14, m_station, axis="z", major_seg=36, minor_seg=8, rx=0.3)
    for k in range(4):
        ang = PI / 2 * k + 0.4
        box(f"StationSpoke{k}", (5.2 + 0.75 * math.cos(ang), 4.4 + 0.75 * math.sin(ang), -8.2), (1.5, 0.07, 0.07), m_station, rz=ang)
    sphere("StationHub", (5.2, 4.4, -8.2), 0.24, m_cyan, seg=14, rings=10)
    # 悬浮水晶
    crystals = [(-4.4, 0.7, -2.2, 1.3), (4.4, 0.8, -2.2, 1.5), (-5.6, 2.6, -6.0, 1.1), (5.6, 2.8, -6.0, 1.2), (-3.4, 4.4, -8.5, 0.9), (3.4, 4.6, -8.5, 1.0), (-7.4, 1.2, -7.6, 1.4), (7.4, 1.1, -7.6, 1.3)]
    for i, (x, y, z, h) in enumerate(crystals):
        ico(f"Crystal{i}", (x, y, z), 0.26, m_crystal if i % 2 == 0 else m_neon2, scale=(0.8, h * 1.9, 0.8), sub=1, ry=i * 0.6, rz=0.3 * i)
        torus(f"CrystalHalo{i}", (x, y, z), 0.44, 0.026, m_neon if i % 2 == 0 else m_cyan, axis="y", major_seg=22, minor_seg=6, rx=0.3)
    # 陨石
    asts = [(-8.6, 2.0, -9.8, 0.6), (8.8, 2.2, -9.6, 0.7), (-9.6, 4.8, -11.0, 0.5), (9.8, 4.4, -11.0, 0.55), (-3.0, 1.4, -10.6, 0.42), (2.8, 1.6, -10.8, 0.5), (-7.8, 0.5, -4.6, 0.4), (7.9, 0.6, -4.4, 0.45)]
    for i, (x, y, z, r) in enumerate(asts):
        ico(f"Asteroid{i}", (x, y, z), r, m_rock, scale=(1.15, 0.85, 0.95), sub=1, ry=i * 0.7, rz=i * 0.4)
    # 两侧能量柱
    for i, (x, z) in enumerate([(-4.9, 1.6), (4.9, 1.6), (-5.4, -4.6), (5.4, -4.6)]):
        cyl(f"EnergyPylon{i}", (x, 1.5, z), 0.09, 3.0, m_station, vertices=12, bevel=0.02)
        sphere(f"EnergyOrb{i}", (x, 3.15, z), 0.2, m_cyan if i % 2 == 0 else m_neon, seg=14, rings=10)
        torus(f"EnergyRing{i}", (x, 3.15, z), 0.3, 0.03, m_gold, axis="y", major_seg=20, minor_seg=6)
    return save("env-cosmic")


BUILDERS = {
    "stage": build_stage,
    "lane": build_lane,
    "judge-line": build_judge_line,
    "note": build_note,
    "gold-note": build_gold_note,
    "speaker": build_speaker,
    "truss": build_truss,
    "eq-bar": build_eq_bar,
    "ring": build_ring,
    "trophy": build_trophy,
    "env-neon": build_env_neon,
    "env-cyber": build_env_cyber,
    "env-cosmic": build_env_cosmic,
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
    print("[rhythm3d-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()
