#!/usr/bin/env python3
"""sokoban3d（立体推箱 / Box Push 3D）0.12.0 原创资产：Blender 5.3 程序化建模。
模型清单（25 个 GLB）：
  共享 6：hero、crate、crate-gold、goal-pad、arrow-tile、plinth
  木屋 7：floor-cabin、wall-cabin、fireplace、bookshelf、armchair、lantern、rug
  庭院 6：floor-garden、wall-garden、fountain、bench、lantern-post、planter
  冰屋 6：floor-ice、wall-ice、ice-crystal、snow-pile、ice-lantern、igloo-dome
坐标约定：Blender (x, y, z=up)，z=0 为地面（脚底 / 底面）；正面朝 -y（导出到 three.js 为 +Z）。
用法：blender -b --factory-startup --python build_assets.py -- --out-dir <dir> [--only a,b]
"""
import argparse
import json
import math
import os
import random
import sys

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
TEX_DIR = os.path.join(ROOT, "apps", "sokoban3d", "public", "assets", "textures")
ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PARSER = argparse.ArgumentParser()
PARSER.add_argument("--out-dir", required=True)
PARSER.add_argument("--only", default="")
ARGS = PARSER.parse_args(ARGV)
OUT_DIR = ARGS.out_dir
ONLY = [s for s in ARGS.only.split(",") if s]


def hex_lin(h):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return tuple(((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (r, g, b))


def mat_pbr(name, base, metallic=0.0, roughness=0.55, emit=None, emit_strength=0.0, coat=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*hex_lin(base), 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emit:
        for key in ("Emission Color", "Emission"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = (*hex_lin(emit), 1.0)
                break
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emit_strength
    if coat and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        m.blend_method = "BLEND"
    return m


def mat_textured(name, filename, roughness=0.55, metallic=0.0, emit_strength=0.0):
    path = os.path.join(TEX_DIR, filename)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if os.path.exists(path):
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(path, check_existing=True)
        tex.interpolation = "Linear"
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        # 0.16.0 材质 2.0：若存在同源派生法线贴图（<name>-normal.jpg），经 Normal Map 节点接入 Principled Normal，
        # glTF 导出为 normalTexture（three.js 自动启用微表面高光细节）。
        _normal_path = os.path.splitext(path)[0] + "-normal.jpg"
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
        if emit_strength > 0.0:
            for key in ("Emission Color", "Emission"):
                if key in bsdf.inputs:
                    nt.links.new(tex.outputs["Color"], bsdf.inputs[key])
                    break
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emit_strength
    else:
        print(f"[s3-blender:warn] missing texture {filename}; fallback flat color")
        bsdf.inputs["Base Color"].default_value = (0.45, 0.36, 0.26, 1.0)
    return m


def _activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def _finish(obj, name, mat, smooth=False, bevel=0.0):
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    _activate(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        _activate(obj)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.scale = size
    o.rotation_euler = rot
    return _finish(o, name, mat, bevel=bevel)


def cyl(name, r, depth, loc, mat, rot=(0, 0, 0), verts=16, r2=None, smooth=True, bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=(r if r2 is None else r2), depth=depth, location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, mat, smooth=smooth, bevel=bevel)


def sphere(name, r, loc, mat, seg=18, rings=12, scale=(1, 1, 1), rot=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    return _finish(o, name, mat, smooth=smooth)


def ico(name, r, loc, mat, sub=1, scale=(1, 1, 1), smooth=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc)
    o = bpy.context.active_object
    o.scale = scale
    return _finish(o, name, mat, smooth=smooth)


def torus(name, major, minor, loc, mat, rot=(0, 0, 0), mseg=24, nseg=8, smooth=True):
    bpy.ops.mesh.primitive_torus_add(major_segments=mseg, minor_segments=nseg, major_radius=major, minor_radius=minor, location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, mat, smooth=smooth)


def join_all(name):
    objs = [o for o in list(bpy.context.scene.objects) if o.type == "MESH"]
    if not objs:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    mesh = bpy.context.view_layer.objects.active
    mesh.name = name
    mesh.data.name = name + "Mesh"
    return mesh


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def done(name, mesh):
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f"[s3-blender:build] {name} tris~{tris}")


RX = (math.pi / 2, 0, 0)


# =====================================================================
# 共享棋子（6）
# =====================================================================
def build_hero():
    reset_scene()
    cream = mat_pbr("HeroCream", "#f4e6ca", roughness=0.42, coat=0.25)
    cream_d = mat_pbr("HeroCreamDark", "#d9c29a", roughness=0.5)
    teal = mat_pbr("HeroTeal", "#2ca7a1", roughness=0.62)
    teal_d = mat_pbr("HeroTealDark", "#1d7f7a", roughness=0.66)
    orange = mat_pbr("HeroOrange", "#f08a3c", roughness=0.68)
    visor = mat_pbr("HeroVisor", "#16222e", roughness=0.12, metallic=0.35, coat=0.8)
    eye = mat_pbr("HeroEye", "#8ff8ff", roughness=0.2, emit="#58f0ff", emit_strength=2.6)
    brass = mat_pbr("HeroBrass", "#e2ac4e", roughness=0.24, metallic=0.85, emit="#ffb84a", emit_strength=0.08)
    cheek = mat_pbr("HeroCheek", "#f3a78f", roughness=0.6)
    # 脚 + 腿
    for sx in (-1, 1):
        box(f"Foot{sx}", (0.18, 0.27, 0.11), (sx * 0.13, -0.03, 0.055), cream_d, bevel=0.035)
        cyl(f"Leg{sx}", 0.075, 0.17, (sx * 0.13, 0.0, 0.18), cream, verts=14)
    # 身体
    cyl("Body", 0.265, 0.42, (0, 0, 0.47), cream, verts=22, bevel=0.03)
    torus("Belt", 0.262, 0.028, (0, 0, 0.30), brass, mseg=26, nseg=7)
    sphere("BellyBolt", 0.05, (0, -0.255, 0.50), brass, seg=12, rings=8)
    box("ChestMeter", (0.15, 0.035, 0.09), (0, -0.245, 0.60), visor, bevel=0.012)
    box("ChestPip", (0.06, 0.02, 0.03), (-0.03, -0.265, 0.60), eye, bevel=0.006)
    # 头
    box("Head", (0.46, 0.38, 0.30), (0, 0, 0.84), cream, bevel=0.085)
    box("Visor", (0.38, 0.05, 0.17), (0, -0.18, 0.855), visor, bevel=0.035)
    for sx in (-1, 1):
        sphere(f"Eye{sx}", 0.047, (sx * 0.092, -0.205, 0.862), eye, seg=12, rings=8, scale=(1, 0.45, 1))
        sphere(f"Cheek{sx}", 0.036, (sx * 0.178, -0.172, 0.785), cheek, seg=10, rings=6, scale=(1, 0.4, 0.75))
        cyl(f"Ear{sx}", 0.052, 0.05, (sx * 0.238, 0, 0.85), brass, rot=(0, math.pi / 2, 0), verts=12)
    # 针织帽
    cyl("Hat", 0.25, 0.21, (0, 0, 1.045), teal, r2=0.165, verts=20, bevel=0.02)
    torus("HatBrim", 0.245, 0.048, (0, 0, 0.985), teal_d, mseg=24, nseg=8)
    sphere("Pompom", 0.068, (0, 0, 1.17), brass, seg=14, rings=10)
    # 围巾
    torus("Scarf", 0.205, 0.058, (0, 0, 0.705), orange, mseg=24, nseg=8)
    box("ScarfTailA", (0.12, 0.05, 0.24), (0.135, 0.215, 0.575), orange, rot=(0.18, 0.1, 0.15), bevel=0.02)
    box("ScarfTailB", (0.10, 0.045, 0.16), (0.075, 0.245, 0.50), orange, rot=(0.1, -0.1, -0.1), bevel=0.02)
    # 手臂
    for sx in (-1, 1):
        cyl(f"Arm{sx}", 0.066, 0.27, (sx * 0.305, -0.04, 0.56), cream, rot=(2.1, 0, sx * -0.35), verts=12)
        sphere(f"Hand{sx}", 0.076, (sx * 0.315, -0.155, 0.455), cream_d, seg=12, rings=8)
    # 背后发条钥匙
    cyl("KeyShaft", 0.032, 0.16, (0, 0.30, 0.52), brass, rot=RX, verts=12)
    for sx in (-1, 1):
        torus(f"KeyWing{sx}", 0.072, 0.028, (sx * 0.088, 0.385, 0.52), brass, rot=RX, mseg=18, nseg=6)
    mesh = join_all("HeroMesh")
    done("hero", mesh)


def build_crate():
    reset_scene()
    m_tex = mat_textured("CrateFace", "tex-sokoban3d-wood-crate.jpg", roughness=0.58, metallic=0.0)
    m_frame = mat_pbr("CrateFrame", "#a8743f", roughness=0.52)
    m_frame_d = mat_pbr("CrateFrameDark", "#8a5a2e", roughness=0.56)
    m_brass = mat_pbr("CrateBrass", "#e0a94c", roughness=0.26, metallic=0.82)
    m_rope = mat_pbr("CrateRope", "#d9ba88", roughness=0.85)
    # 芯体（纹理面）
    box("Core", (0.80, 0.80, 0.80), (0, 0, 0.43), m_tex, bevel=0.035)
    # 12 条边框木条
    for sz in (0.055, 0.805):
        for sy in (-0.40, 0.40):
            box(f"Fx{sz}{sy}", (0.90, 0.10, 0.10), (0, sy, sz), m_frame, bevel=0.022)
        for sx in (-0.40, 0.40):
            box(f"Fy{sz}{sx}", (0.10, 0.90, 0.10), (sx, 0, sz), m_frame, bevel=0.022)
    for sx in (-0.40, 0.40):
        for sy in (-0.40, 0.40):
            box(f"V{sx}{sy}", (0.10, 0.10, 0.86), (sx, sy, 0.43), m_frame_d, bevel=0.022)
    # 前后 X 交叉撑
    for sy in (-0.43, 0.43):
        box(f"BraceA{sy}", (0.075, 0.045, 1.02), (0, sy, 0.43), m_frame_d, rot=(0, math.pi / 4, 0), bevel=0.012)
        box(f"BraceB{sy}", (0.075, 0.045, 1.02), (0, sy, 0.43), m_frame_d, rot=(0, -math.pi / 4, 0), bevel=0.012)
    # 四角铜包角
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (0.055, 0.805):
                box(f"Cap{sx}{sy}{sz}", (0.145, 0.145, 0.145), (sx * 0.395, sy * 0.395, sz), m_brass, bevel=0.035)
    # 左右麻绳提手
    for sx in (-1, 1):
        torus(f"Handle{sx}", 0.105, 0.026, (sx * 0.452, 0, 0.52), m_rope, rot=(0, math.pi / 2, 0), mseg=20, nseg=7)
        box(f"HandlePlate{sx}", (0.035, 0.16, 0.10), (sx * 0.425, 0, 0.60), m_brass, bevel=0.012)
    # 顶面铜牌
    box("TopPlate", (0.24, 0.24, 0.025), (0, 0, 0.845), m_brass, rot=(0, 0, math.pi / 4), bevel=0.01)
    mesh = join_all("CrateMesh")
    done("crate", mesh)


def build_crate_gold():
    reset_scene()
    m_walnut = mat_pbr("GoldBoxCore", "#6b4126", roughness=0.42, coat=0.3)
    m_gold = mat_pbr("GoldBoxFrame", "#f6c552", roughness=0.2, metallic=0.88, emit="#ffb733", emit_strength=0.42)
    m_gold_d = mat_pbr("GoldBoxFrameDeep", "#d99a2e", roughness=0.26, metallic=0.85, emit="#ff9f1f", emit_strength=0.25)
    m_rune = mat_pbr("GoldBoxRune", "#fff2b0", roughness=0.2, emit="#ffd35a", emit_strength=2.4)
    m_gem = mat_pbr("GoldBoxGem", "#8ff6ff", roughness=0.1, emit="#3fe8ff", emit_strength=2.2, coat=0.6)
    box("Core", (0.80, 0.80, 0.80), (0, 0, 0.43), m_walnut, bevel=0.035)
    for sz in (0.055, 0.805):
        for sy in (-0.40, 0.40):
            box(f"Fx{sz}{sy}", (0.92, 0.11, 0.11), (0, sy, sz), m_gold, bevel=0.028)
        for sx in (-0.40, 0.40):
            box(f"Fy{sz}{sx}", (0.11, 0.92, 0.11), (sx, 0, sz), m_gold, bevel=0.028)
    for sx in (-0.40, 0.40):
        for sy in (-0.40, 0.40):
            box(f"V{sx}{sy}", (0.11, 0.11, 0.88), (sx, sy, 0.43), m_gold_d, bevel=0.028)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (0.055, 0.805):
                box(f"Cap{sx}{sy}{sz}", (0.16, 0.16, 0.16), (sx * 0.395, sy * 0.395, sz), m_gold, bevel=0.04)
    # 顶面符文：菱形 + 四星钉
    box("RuneDiamond", (0.30, 0.30, 0.03), (0, 0, 0.85), m_rune, rot=(0, 0, math.pi / 4), bevel=0.012)
    box("RuneDiamondIn", (0.14, 0.14, 0.035), (0, 0, 0.855), m_gold_d, rot=(0, 0, math.pi / 4), bevel=0.01)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        ico(f"RuneStud{i}", 0.045, (math.cos(a) * 0.30, math.sin(a) * 0.30, 0.86), m_rune, sub=1)
    # 正面锁 + 青色宝石
    box("LockPlate", (0.18, 0.06, 0.22), (0, -0.43, 0.56), m_gold, bevel=0.03)
    sphere("LockGem", 0.055, (0, -0.475, 0.57), m_gem, seg=14, rings=10, scale=(1, 0.55, 1))
    mesh = join_all("CrateGoldMesh")
    done("crate-gold", mesh)


def build_goal_pad():
    reset_scene()
    m_brass = mat_pbr("PadBrass", "#dba748", roughness=0.28, metallic=0.82)
    m_stone = mat_pbr("PadStone", "#b8a17a", roughness=0.72)
    m_glow = mat_pbr("PadGlow", "#ffd470", roughness=0.3, emit="#ffbd45", emit_strength=1.35)
    m_gold = mat_pbr("PadRing", "#ffe08a", roughness=0.2, metallic=0.5, emit="#ffd36b", emit_strength=1.0)
    m_stud = mat_pbr("PadStud", "#fff3c8", roughness=0.2, emit="#ffe9a0", emit_strength=2.2)
    cyl("PadBase", 0.40, 0.03, (0, 0, 0.015), m_stone, verts=28, bevel=0.008)
    cyl("PadDisc", 0.345, 0.034, (0, 0, 0.034), m_glow, verts=28)
    torus("PadOuter", 0.365, 0.038, (0, 0, 0.042), m_brass, mseg=32, nseg=8)
    torus("PadInner", 0.235, 0.02, (0, 0, 0.057), m_gold, mseg=28, nseg=6)
    box("PadStar", (0.15, 0.15, 0.028), (0, 0, 0.058), m_gold, rot=(0, 0, math.pi / 4), bevel=0.01)
    for i in range(4):
        a = i * math.pi / 2
        ico(f"PadStud{i}", 0.036, (math.cos(a) * 0.295, math.sin(a) * 0.295, 0.062), m_stud, sub=1)
    mesh = join_all("GoalPadMesh")
    done("goal-pad", mesh)


def build_arrow_tile():
    reset_scene()
    m = mat_pbr("ArrowGlow", "#86f8e4", roughness=0.25, emit="#3fe2cc", emit_strength=2.4)
    m2 = mat_pbr("ArrowGlowSoft", "#5fd8c8", roughness=0.3, emit="#2fc4b0", emit_strength=1.2)
    # 头部 V 形（指向 -y）：两条斜臂自箭尖 (0,-0.34) 向后展开
    for sx in (-1, 1):
        box(f"ArmA{sx}", (0.145, 0.50, 0.055), (sx * 0.145, -0.135, 0.035), m, rot=(0, 0, sx * 0.72), bevel=0.02)
        box(f"ArmB{sx}", (0.12, 0.36, 0.05), (sx * 0.10, 0.115, 0.033), m2, rot=(0, 0, sx * 0.62), bevel=0.016)
    box("Shaft", (0.13, 0.26, 0.05), (0, -0.075, 0.032), m2, bevel=0.016)
    ico("Tip", 0.075, (0, -0.345, 0.045), m, sub=1, scale=(1, 1.1, 0.6))
    mesh = join_all("ArrowTileMesh")
    done("arrow-tile", mesh)


def build_plinth():
    reset_scene()
    m = mat_pbr("PlinthNeutral", "#c4b294", roughness=0.72)
    box("Slab", (0.98, 0.98, 0.28), (0, 0, -0.14), m, bevel=0.05)
    mesh = join_all("PlinthMesh")
    done("plinth", mesh)


# =====================================================================
# 炉火木屋（7）
# =====================================================================
def build_floor_cabin():
    reset_scene()
    m_tex = mat_textured("FloorCabin", "tex-sokoban3d-wood-planks.jpg", roughness=0.42, metallic=0.02)
    m_edge = mat_pbr("FloorCabinEdge", "#8a5a32", roughness=0.55)
    box("Tile", (0.97, 0.97, 0.18), (0, 0, -0.09), m_tex, bevel=0.035)
    box("TileUnder", (0.92, 0.92, 0.08), (0, 0, -0.20), m_edge, bevel=0.02)
    mesh = join_all("FloorCabinMesh")
    done("floor-cabin", mesh)


def build_wall_cabin():
    reset_scene()
    m_tex = mat_textured("WallCabin", "tex-sokoban3d-cabin-wall.jpg", roughness=0.66)
    m_plinth = mat_pbr("WallCabinPlinth", "#7d6b58", roughness=0.7)
    m_cap = mat_pbr("WallCabinCap", "#6e4526", roughness=0.48)
    m_cap_l = mat_pbr("WallCabinCapLight", "#8a5a33", roughness=0.46)
    box("Plinth", (0.985, 0.985, 0.17), (0, 0, 0.085), m_plinth, bevel=0.04)
    box("Body", (0.945, 0.945, 0.80), (0, 0, 0.57), m_tex, bevel=0.05)
    box("CapA", (0.985, 0.985, 0.07), (0, 0, 0.995), m_cap_l, bevel=0.03)
    box("CapB", (0.90, 0.90, 0.055), (0, 0, 1.055), m_cap, bevel=0.025)
    mesh = join_all("WallCabinMesh")
    done("wall-cabin", mesh)


def build_fireplace():
    reset_scene()
    m_tex = mat_textured("FireplaceStone", "tex-sokoban3d-stone-hearth.jpg", roughness=0.72)
    m_wood = mat_pbr("FireplaceOak", "#6b4425", roughness=0.46, coat=0.2)
    m_soot = mat_pbr("FireplaceSoot", "#170f0a", roughness=0.92)
    m_log = mat_pbr("FireplaceLog", "#5a3a22", roughness=0.8)
    m_flame = mat_pbr("FireplaceFlame", "#ffb23e", roughness=0.4, emit="#ff8a1f", emit_strength=3.2)
    m_hot = mat_pbr("FireplaceFlameHot", "#fff0b4", roughness=0.4, emit="#ffd36b", emit_strength=4.2)
    m_brass = mat_pbr("FireplaceBrass", "#dfa94c", roughness=0.28, metallic=0.82)
    m_candle = mat_pbr("FireplaceCandle", "#f2e2c2", roughness=0.6)
    # 主体 + 壁炉台 + 烟囱
    box("Body", (1.74, 0.52, 1.20), (0, 0.02, 0.60), m_tex, bevel=0.055)
    box("Mantel", (1.95, 0.62, 0.12), (0, -0.01, 1.26), m_wood, bevel=0.035)
    box("Chimney", (0.86, 0.40, 0.34), (0, 0.08, 1.49), m_tex, bevel=0.045)
    box("ChimneyCap", (0.96, 0.48, 0.07), (0, 0.08, 1.685), m_wood, bevel=0.025)
    # 炉膛：拱形黑洞 + 门楣
    box("Firebox", (0.74, 0.14, 0.70), (0, -0.235, 0.35), m_soot, bevel=0.05)
    cyl("Arch", 0.37, 0.14, (0, -0.235, 0.70), m_soot, rot=RX, verts=22)
    box("Lintel", (1.02, 0.12, 0.11), (0, -0.27, 1.06), m_wood, bevel=0.03)
    for sx in (-1, 1):
        box(f"Post{sx}", (0.11, 0.12, 0.96), (sx * 0.46, -0.27, 0.48), m_wood, bevel=0.03)
    # 柴火与火焰
    for i, (x, z) in enumerate(((-0.10, 0.14), (0.12, 0.15), (0.0, 0.24))):
        cyl(f"Log{i}", 0.058, 0.46, (x, -0.315, z), m_log, rot=(0, math.pi / 2, 0.12 * (i - 1)), verts=10)
    sphere("FlameMain", 0.13, (0, -0.325, 0.44), m_flame, scale=(1.0, 0.62, 1.45))
    for sx in (-1, 1):
        sphere(f"FlameSide{sx}", 0.085, (sx * 0.115, -0.325, 0.36), m_flame, scale=(1, 0.62, 1.4))
    sphere("FlameCore", 0.07, (0, -0.35, 0.37), m_hot, scale=(1, 0.6, 1.4))
    # 壁炉台上的烛台与陶罐
    for sx in (-1, 1):
        cyl(f"Candle{sx}", 0.032, 0.17, (sx * 0.62, -0.16, 1.405), m_candle, verts=10)
        sphere(f"CandleFlame{sx}", 0.036, (sx * 0.62, -0.16, 1.51), m_hot, scale=(1, 1, 1.35))
        cyl(f"Cup{sx}", 0.058, 0.04, (sx * 0.62, -0.16, 1.335), m_brass, verts=12)
    cyl("Jug", 0.09, 0.20, (-0.30, 0.02, 1.42), mat_pbr("FireplaceJug", "#3f8f90", roughness=0.3, coat=0.5), verts=14, r2=0.06)
    sphere("JugNeck", 0.05, (-0.30, 0.02, 1.53), m_brass, seg=12, rings=8)
    mesh = join_all("FireplaceMesh")
    done("fireplace", mesh)


def build_bookshelf():
    reset_scene()
    rng = random.Random(1207)
    m_tex = mat_textured("ShelfWood", "tex-sokoban3d-wood-planks.jpg", roughness=0.5)
    m_frame = mat_pbr("ShelfFrame", "#6e4526", roughness=0.5)
    m_back = mat_pbr("ShelfBack", "#4f3019", roughness=0.62)
    palette = ["#c94f4f", "#3f9e9a", "#e0b24a", "#3f5f9e", "#f0e2c4", "#8a4f7a", "#5f8f4a", "#d9773a", "#3c6f7a"]
    mats = [mat_pbr(f"Book{i}", c, roughness=0.62) for i, c in enumerate(palette)]
    m_gold = mat_pbr("ShelfGold", "#e0a94c", roughness=0.26, metallic=0.82)
    # 外框
    for sx in (-1, 1):
        box(f"Side{sx}", (0.09, 0.38, 1.66), (sx * 0.535, 0, 0.83), m_frame, bevel=0.025)
    box("Back", (1.00, 0.05, 1.52), (0, 0.155, 0.84), m_back)
    box("Bottom", (1.16, 0.38, 0.09), (0, 0, 0.045), m_frame, bevel=0.02)
    box("Top", (1.20, 0.42, 0.09), (0, 0, 1.625), m_frame, bevel=0.03)
    box("TopTrim", (1.24, 0.44, 0.045), (0, 0, 1.695), m_frame, bevel=0.018)
    # 层板（贴木纹）
    for i, z in enumerate((0.43, 0.81, 1.19)):
        box(f"Shelf{i}", (1.02, 0.35, 0.055), (0, -0.01, z), m_tex, bevel=0.014)
    # 书本：四层
    shelf_tops = (0.09, 0.4575, 0.8375, 1.2175)
    for si, st in enumerate(shelf_tops):
        x = -0.45
        while x < 0.44:
            w = rng.uniform(0.055, 0.095)
            h = rng.uniform(0.26, 0.36)
            d = rng.uniform(0.22, 0.27)
            if x + w > 0.46:
                break
            if rng.random() < 0.12:
                x += w + rng.uniform(0.02, 0.06)
                continue
            m = mats[rng.randrange(len(mats))]
            tilt = 0.0
            if si == 3 and x > 0.28:
                tilt = 0.24
            box(f"Book{si}_{int((x + 0.5) * 100)}", (w * 0.94, d, h), (x + w / 2, -0.035, st + h / 2), m, rot=(0, tilt, 0), bevel=0.008)
            x += w + 0.006
    # 顶层小地球仪 + 金球
    sphere("Globe", 0.13, (-0.32, 0.0, 1.86), mat_pbr("GlobeSea", "#3f7fae", roughness=0.4, coat=0.4), seg=16, rings=10)
    ico("GlobeLand", 0.062, (-0.36, -0.09, 1.9), mat_pbr("GlobeLand", "#6fae5a", roughness=0.6), sub=1)
    cyl("GlobeStand", 0.03, 0.07, (-0.32, 0.0, 1.75), m_gold, verts=10)
    sphere("GoldBall", 0.07, (0.36, 0.02, 1.80), m_gold, seg=12, rings=8)
    mesh = join_all("BookshelfMesh")
    done("bookshelf", mesh)


def build_armchair():
    reset_scene()
    fabric = mat_pbr("ChairVelvet", "#b4483a", roughness=0.86)
    fabric_d = mat_pbr("ChairVelvetDark", "#8e352b", roughness=0.88)
    wood = mat_pbr("ChairWood", "#6b4425", roughness=0.48)
    cream = mat_pbr("ChairPillow", "#f0dfbf", roughness=0.8)
    box("Base", (0.80, 0.74, 0.14), (0, 0.0, 0.22), wood, bevel=0.03)
    box("Seat", (0.76, 0.70, 0.24), (0, -0.02, 0.42), fabric, bevel=0.085)
    box("Back", (0.78, 0.22, 0.66), (0, 0.32, 0.74), fabric, rot=(-0.13, 0, 0), bevel=0.09)
    for sx in (-1, 1):
        box(f"Arm{sx}", (0.17, 0.80, 0.34), (sx * 0.42, 0.0, 0.60), fabric_d, bevel=0.07)
        cyl(f"Scroll{sx}", 0.095, 0.17, (sx * 0.42, -0.38, 0.72), fabric_d, rot=(0, math.pi / 2, 0), verts=16)
        for sy in (-0.28, 0.28):
            cyl(f"Leg{sx}{sy}", 0.042, 0.15, (sx * 0.33, sy, 0.075), wood, verts=10)
    box("Pillow", (0.28, 0.11, 0.24), (0.14, 0.16, 0.64), cream, rot=(0.25, 0, 0.28), bevel=0.055)
    mesh = join_all("ArmchairMesh")
    done("armchair", mesh)


def build_lantern():
    reset_scene()
    iron = mat_pbr("LanternIron", "#3c332b", roughness=0.5, metallic=0.55)
    glow = mat_pbr("LanternGlow", "#ffe19a", roughness=0.3, emit="#ffb64d", emit_strength=2.6)
    hot = mat_pbr("LanternHot", "#fff6d8", roughness=0.3, emit="#ffd884", emit_strength=3.4)
    cyl("Base", 0.17, 0.07, (0, 0, 0.035), iron, verts=18, bevel=0.02)
    cyl("BaseTop", 0.12, 0.05, (0, 0, 0.095), iron, verts=16)
    cyl("Pole", 0.036, 0.56, (0, 0, 0.40), iron, verts=12)
    torus("Collar", 0.06, 0.02, (0, 0, 0.66), iron, mseg=16, nseg=6)
    box("CageBottom", (0.28, 0.28, 0.045), (0, 0, 0.675), iron, bevel=0.015)
    box("CageTop", (0.30, 0.30, 0.05), (0, 0, 0.93), iron, bevel=0.016)
    box("Glass", (0.20, 0.20, 0.21), (0, 0, 0.80), glow, bevel=0.025)
    sphere("Flame", 0.062, (0, 0, 0.80), hot, seg=12, rings=8, scale=(1, 1, 1.25))
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(f"Bar{sx}{sy}", (0.03, 0.03, 0.24), (sx * 0.115, sy * 0.115, 0.802), iron)
    cyl("Roof", 0.20, 0.13, (0, 0, 1.02), iron, r2=0.035, verts=4, smooth=False, rot=(0, 0, math.pi / 4), bevel=0.01)
    torus("Ring", 0.055, 0.016, (0, 0, 1.125), iron, rot=RX, mseg=16, nseg=6)
    mesh = join_all("LanternMesh")
    done("lantern", mesh)


def build_rug():
    reset_scene()
    m_tex = mat_textured("RugWeave", "tex-sokoban3d-rug-weave.jpg", roughness=0.85)
    m_edge = mat_pbr("RugEdge", "#a8442f", roughness=0.88)
    m_cream = mat_pbr("RugFringe", "#f0dfbf", roughness=0.88)
    box("Rug", (1.86, 1.26, 0.04), (0, 0, 0.02), m_tex, bevel=0.014)
    box("RugBorder", (1.95, 1.35, 0.026), (0, 0, 0.013), m_edge, bevel=0.01)
    for sx in (-1, 1):
        for i in range(9):
            y = -0.56 + i * 0.14
            box(f"Fringe{sx}{i}", (0.11, 0.045, 0.02), (sx * 1.01, y, 0.012), m_cream, rot=(0, 0, sx * 0.14), bevel=0.006)
    mesh = join_all("RugMesh")
    done("rug", mesh)


# =====================================================================
# 苔石庭院（6）
# =====================================================================
def build_floor_garden():
    reset_scene()
    m_tex = mat_textured("FloorGarden", "tex-sokoban3d-stone-cobble.jpg", roughness=0.72)
    m_edge = mat_pbr("FloorGardenEdge", "#8a8676", roughness=0.78)
    m_moss = mat_pbr("FloorGardenMoss", "#6fa24a", roughness=0.85)
    box("Tile", (0.97, 0.97, 0.18), (0, 0, -0.09), m_tex, bevel=0.045)
    box("TileUnder", (0.92, 0.92, 0.08), (0, 0, -0.20), m_edge, bevel=0.02)
    ico("MossA", 0.085, (0.38, -0.38, 0.005), m_moss, sub=1, scale=(1.0, 1.0, 0.35))
    ico("MossB", 0.06, (-0.40, 0.36, 0.005), m_moss, sub=1, scale=(1.1, 0.9, 0.32))
    mesh = join_all("FloorGardenMesh")
    done("floor-garden", mesh)


def build_wall_garden():
    reset_scene()
    m_tex = mat_textured("WallGarden", "tex-sokoban3d-hedge-leaf.jpg", roughness=0.8)
    m_stone = mat_pbr("WallGardenPlanter", "#9a9384", roughness=0.76)
    m_stone_d = mat_pbr("WallGardenPlanterDark", "#7e7869", roughness=0.78)
    petals = [mat_pbr("PetalPink", "#ff8fb0", roughness=0.6, emit="#ff7fa6", emit_strength=0.12), mat_pbr("PetalYellow", "#ffd85e", roughness=0.6), mat_pbr("PetalWhite", "#fff6e0", roughness=0.6)]
    box("Planter", (0.95, 0.95, 0.24), (0, 0, 0.12), m_stone, bevel=0.04)
    box("PlanterRim", (0.99, 0.99, 0.07), (0, 0, 0.235), m_stone_d, bevel=0.028)
    box("Hedge", (0.90, 0.90, 0.80), (0, 0, 0.64), m_tex, bevel=0.22)
    pts = [(0.20, 0.18, 1.04), (-0.24, 0.08, 1.045), (0.03, -0.26, 1.04), (-0.20, -0.20, 1.02), (0.28, -0.12, 1.02),
           (-0.16, -0.455, 0.80), (0.22, -0.45, 0.56), (0.45, 0.16, 0.86), (-0.45, 0.22, 0.68), (0.06, 0.45, 0.92), (-0.22, 0.45, 0.58)]
    for i, (x, y, z) in enumerate(pts):
        ico(f"Bloom{i}", 0.052 + (i % 3) * 0.012, (x, y, z), petals[i % 3], sub=1)
    mesh = join_all("WallGardenMesh")
    done("wall-garden", mesh)


def build_fountain():
    reset_scene()
    m_tex = mat_textured("FountainStoneTex", "tex-sokoban3d-stone-cobble.jpg", roughness=0.72)
    m_stone = mat_pbr("FountainStone", "#c3bba8", roughness=0.7)
    m_stone_d = mat_pbr("FountainStoneDark", "#9a927f", roughness=0.74)
    m_water = mat_pbr("FountainWater", "#56c3ea", roughness=0.08, metallic=0.1, coat=0.85, emit="#3fb4e8", emit_strength=0.38)
    m_spray = mat_pbr("FountainSpray", "#c8f2ff", roughness=0.2, emit="#9fe6ff", emit_strength=1.3)
    m_brass = mat_pbr("FountainBrass", "#dba748", roughness=0.28, metallic=0.82)
    # 外池
    cyl("BasinWall", 0.95, 0.36, (0, 0, 0.18), m_tex, verts=28)
    torus("BasinRim", 0.93, 0.095, (0, 0, 0.375), m_stone, mseg=32, nseg=9)
    cyl("BasinFloor", 0.90, 0.05, (0, 0, 0.03), m_stone_d, verts=28)
    cyl("WaterLow", 0.84, 0.045, (0, 0, 0.315), m_water, verts=28)
    # 中柱与上层水盘
    cyl("Pedestal", 0.24, 0.56, (0, 0, 0.60), m_stone, r2=0.15, verts=18)
    torus("PedRing", 0.22, 0.04, (0, 0, 0.42), m_stone_d, mseg=22, nseg=7)
    cyl("Bowl", 0.40, 0.16, (0, 0, 0.93), m_stone, r2=0.50, verts=24)
    torus("BowlRim", 0.50, 0.045, (0, 0, 1.01), m_stone, mseg=28, nseg=7)
    cyl("WaterHigh", 0.455, 0.035, (0, 0, 1.015), m_water, verts=24)
    # 顶针与喷泉
    cyl("Spout", 0.085, 0.30, (0, 0, 1.19), m_stone, r2=0.035, verts=14)
    sphere("SpoutTip", 0.085, (0, 0, 1.36), m_brass, seg=14, rings=10)
    cyl("Jet", 0.03, 0.36, (0, 0, 1.50), m_spray, r2=0.012, verts=10)
    for i in range(8):
        a = i * math.pi / 4 + 0.2
        r = 0.16 + (i % 3) * 0.10
        ico(f"Drop{i}", 0.045 + (i % 2) * 0.015, (math.cos(a) * r, math.sin(a) * r, 1.32 + (i % 3) * 0.13), m_spray, sub=1)
    for i in range(6):
        a = i * 1.047
        ico(f"Splash{i}", 0.06, (math.cos(a) * 0.52, math.sin(a) * 0.52, 1.06), m_spray, sub=1, scale=(1.3, 1.3, 0.7))
    mesh = join_all("FountainMesh")
    done("fountain", mesh)


def build_bench():
    reset_scene()
    wood = mat_pbr("BenchWood", "#a9743f", roughness=0.52)
    wood_d = mat_pbr("BenchWoodDark", "#6e4526", roughness=0.52)
    iron = mat_pbr("BenchIron", "#3c332b", roughness=0.45, metallic=0.6)
    for i, y in enumerate((-0.17, 0.0, 0.17)):
        box(f"SeatSlat{i}", (1.36, 0.14, 0.06), (0, y, 0.45), wood, bevel=0.022)
    for i, z in enumerate((0.66, 0.84)):
        box(f"BackSlat{i}", (1.36, 0.065, 0.13), (0, 0.28 + (z - 0.66) * 0.16, z), wood, rot=(-0.17, 0, 0), bevel=0.022)
    for sx in (-1, 1):
        x = sx * 0.60
        box(f"SideSeat{sx}", (0.075, 0.52, 0.07), (x, 0, 0.41), wood_d, bevel=0.02)
        box(f"Arm{sx}", (0.085, 0.56, 0.065), (x, 0.0, 0.64), wood_d, bevel=0.022)
        box(f"FrontLeg{sx}", (0.075, 0.075, 0.42), (x, -0.20, 0.21), iron, bevel=0.018)
        box(f"BackLeg{sx}", (0.075, 0.075, 0.42), (x, 0.22, 0.21), iron, bevel=0.018)
        box(f"BackPost{sx}", (0.075, 0.075, 0.58), (x, 0.295, 0.66), wood_d, rot=(-0.15, 0, 0), bevel=0.018)
        box(f"ArmPost{sx}", (0.06, 0.06, 0.24), (x, -0.24, 0.53), iron, bevel=0.014)
    mesh = join_all("BenchMesh")
    done("bench", mesh)


def build_lantern_post():
    reset_scene()
    stone = mat_pbr("PostStone", "#b0a896", roughness=0.74)
    stone_d = mat_pbr("PostStoneDark", "#7d786c", roughness=0.76)
    glow = mat_pbr("PostGlow", "#ffe7a8", roughness=0.3, emit="#ffc25c", emit_strength=2.5)
    hot = mat_pbr("PostHot", "#fff8e0", roughness=0.3, emit="#ffdc8f", emit_strength=3.4)
    cyl("Base", 0.21, 0.11, (0, 0, 0.055), stone_d, verts=6, smooth=False)
    cyl("Pedestal", 0.095, 0.44, (0, 0, 0.33), stone, verts=8)
    box("Platform", (0.38, 0.38, 0.075), (0, 0, 0.585), stone, bevel=0.02)
    box("Lamp", (0.27, 0.27, 0.25), (0, 0, 0.745), glow, bevel=0.02)
    sphere("LampFlame", 0.072, (0, 0, 0.745), hot, seg=12, rings=8, scale=(1, 1, 1.2))
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(f"Post{sx}{sy}", (0.045, 0.045, 0.28), (sx * 0.145, sy * 0.145, 0.745), stone_d, bevel=0.01)
    cyl("Roof", 0.36, 0.21, (0, 0, 0.985), stone_d, r2=0.04, verts=4, smooth=False, rot=(0, 0, math.pi / 4), bevel=0.02)
    ico("Knob", 0.065, (0, 0, 1.12), stone, sub=1)
    mesh = join_all("LanternPostMesh")
    done("lantern-post", mesh)


def build_planter():
    reset_scene()
    rng = random.Random(1218)
    wood = mat_pbr("PlanterWood", "#a9743f", roughness=0.54)
    wood_d = mat_pbr("PlanterWoodDark", "#6e4526", roughness=0.54)
    soil = mat_pbr("PlanterSoil", "#4a3524", roughness=0.9)
    leaf = mat_pbr("PlanterLeaf", "#5f9a4a", roughness=0.72)
    cols = ["#ff8fb0", "#ffd85e", "#c98af0", "#fff3dc", "#ff9a5e"]
    blossoms = [mat_pbr(f"Blossom{i}", c, roughness=0.55, emit=c, emit_strength=0.1) for i, c in enumerate(cols)]
    box("Box", (0.70, 0.42, 0.34), (0, 0, 0.20), wood, bevel=0.035)
    box("RimTop", (0.75, 0.47, 0.055), (0, 0, 0.365), wood_d, bevel=0.02)
    box("RimBottom", (0.75, 0.47, 0.055), (0, 0, 0.05), wood_d, bevel=0.02)
    box("Soil", (0.62, 0.34, 0.04), (0, 0, 0.39), soil)
    for i in range(8):
        x = -0.25 + i * 0.071 + rng.uniform(-0.02, 0.02)
        y = rng.uniform(-0.09, 0.09)
        h = rng.uniform(0.16, 0.30)
        cyl(f"Stem{i}", 0.016, h, (x, y, 0.40 + h / 2), leaf, verts=8)
        ico(f"LeafA{i}", 0.055, (x + 0.035, y - 0.02, 0.44 + h * 0.35), leaf, sub=1, scale=(1.2, 0.8, 0.4))
        ico(f"LeafB{i}", 0.05, (x - 0.035, y + 0.02, 0.44 + h * 0.55), leaf, sub=1, scale=(1.2, 0.8, 0.4))
        sphere(f"Bloom{i}", 0.07, (x, y, 0.42 + h), blossoms[i % len(blossoms)], seg=12, rings=8)
        ico(f"BloomCore{i}", 0.032, (x, y - 0.05, 0.43 + h), mat_pbr(f"Core{i % 3}", "#ffe9a8" if i % 2 else "#ffd24a", roughness=0.5), sub=1)
    mesh = join_all("PlanterMesh")
    done("planter", mesh)


# =====================================================================
# 极光冰屋（6）
# =====================================================================
def build_floor_ice():
    reset_scene()
    m_tex = mat_textured("FloorIce", "tex-sokoban3d-ice-slab.jpg", roughness=0.22, metallic=0.06, emit_strength=0.16)
    m_edge = mat_pbr("FloorIceEdge", "#3d7ea8", roughness=0.3, coat=0.5)
    box("Tile", (0.97, 0.97, 0.18), (0, 0, -0.09), m_tex, bevel=0.04)
    box("TileUnder", (0.92, 0.92, 0.08), (0, 0, -0.20), m_edge, bevel=0.02)
    mesh = join_all("FloorIceMesh")
    done("floor-ice", mesh)


def build_wall_ice():
    reset_scene()
    m_tex = mat_textured("WallIce", "tex-sokoban3d-ice-block.jpg", roughness=0.25, metallic=0.05, emit_strength=0.14)
    m_deep = mat_pbr("WallIceDeep", "#35759e", roughness=0.28, coat=0.5)
    m_snow = mat_pbr("WallIceSnow", "#f2fbff", roughness=0.86)
    box("Base", (0.985, 0.985, 0.20), (0, 0, 0.10), m_deep, bevel=0.045)
    box("Body", (0.945, 0.945, 0.84), (0, 0, 0.60), m_tex, bevel=0.075)
    box("SnowCap", (0.975, 0.975, 0.14), (0, 0, 1.00), m_snow, bevel=0.06)
    ico("SnowA", 0.11, (-0.27, 0.24, 1.06), m_snow, sub=1, scale=(1.1, 1.0, 0.62))
    ico("SnowB", 0.09, (0.28, -0.18, 1.06), m_snow, sub=1, scale=(1.1, 1.0, 0.6))
    mesh = join_all("WallIceMesh")
    done("wall-ice", mesh)


def build_ice_crystal():
    reset_scene()
    m_rock = mat_pbr("CrystalRock", "#2f6a92", roughness=0.32, coat=0.4)
    m_ice = mat_pbr("CrystalIce", "#9fe8ff", roughness=0.1, metallic=0.08, coat=0.9, emit="#4fd8ff", emit_strength=0.9)
    m_ice2 = mat_pbr("CrystalIceSoft", "#c8f4ff", roughness=0.12, coat=0.9, emit="#7fe4ff", emit_strength=0.55)
    ico("Rock", 0.27, (0, 0, 0.10), m_rock, sub=1, scale=(1.1, 1.0, 0.5))
    cyl("ShardCenter", 0.135, 0.86, (0, 0, 0.52), m_ice, r2=0.02, verts=6, smooth=False)
    specs = [(-0.20, 0.05, 0.58, 0.10, 0.30, 0.28, -0.35), (0.21, -0.06, 0.50, 0.09, 0.28, 0.22, 0.42),
             (0.06, 0.20, 0.44, 0.085, 0.25, -0.40, 0.18), (-0.08, -0.19, 0.36, 0.075, 0.22, 0.36, -0.15),
             (0.26, 0.20, 0.30, 0.07, 0.2, -0.30, 0.5)]
    for i, (x, y, z, r, h, rx, ry) in enumerate(specs):
        cyl(f"Shard{i}", r, h, (x, y, z), m_ice if i % 2 == 0 else m_ice2, rot=(rx, ry, 0), r2=0.02, verts=6, smooth=False)
    ico("SparkA", 0.05, (0.30, -0.22, 0.16), m_ice2, sub=1)
    ico("SparkB", 0.04, (-0.30, -0.18, 0.12), m_ice2, sub=1)
    mesh = join_all("IceCrystalMesh")
    done("ice-crystal", mesh)


def build_snow_pile():
    reset_scene()
    m_snow = mat_pbr("PileSnow", "#f1fbff", roughness=0.88)
    m_snow2 = mat_pbr("PileSnowShade", "#d7eef8", roughness=0.88)
    m_spark = mat_pbr("PileSpark", "#b8f2ff", roughness=0.15, emit="#7fe4ff", emit_strength=1.8)
    sphere("Mound", 0.42, (0, 0, 0.12), m_snow, seg=18, rings=10, scale=(1.22, 0.86, 0.44))
    sphere("MoundL", 0.27, (-0.30, 0.05, 0.10), m_snow2, seg=16, rings=9, scale=(1.0, 0.9, 0.5))
    sphere("MoundR", 0.23, (0.31, -0.04, 0.09), m_snow, seg=16, rings=9, scale=(1.0, 0.9, 0.5))
    ico("SparkA", 0.036, (-0.14, -0.12, 0.26), m_spark, sub=1)
    ico("SparkB", 0.03, (0.18, 0.08, 0.24), m_spark, sub=1)
    ico("SparkC", 0.028, (-0.32, -0.02, 0.18), m_spark, sub=1)
    mesh = join_all("SnowPileMesh")
    done("snow-pile", mesh)


def build_ice_lantern():
    reset_scene()
    m_ice = mat_pbr("IceLampBase", "#8fdcf6", roughness=0.14, coat=0.85, emit="#3fc8f0", emit_strength=0.35)
    m_glow = mat_pbr("IceLampGlow", "#b8fff4", roughness=0.25, emit="#5ff0dc", emit_strength=2.5)
    m_hot = mat_pbr("IceLampHot", "#ecfffb", roughness=0.25, emit="#c8fff5", emit_strength=3.2)
    m_snow = mat_pbr("IceLampSnow", "#f2fbff", roughness=0.86)
    cyl("Base", 0.22, 0.14, (0, 0, 0.07), m_ice, verts=6, smooth=False, bevel=0.02)
    box("Mid", (0.32, 0.32, 0.16), (0, 0, 0.22), m_ice, rot=(0, 0, math.pi / 4), bevel=0.03)
    box("Glass", (0.27, 0.27, 0.26), (0, 0, 0.44), m_glow, bevel=0.04)
    sphere("Flame", 0.075, (0, 0, 0.44), m_hot, seg=12, rings=8, scale=(1, 1, 1.25))
    box("TopPlate", (0.34, 0.34, 0.055), (0, 0, 0.60), m_ice, rot=(0, 0, math.pi / 4), bevel=0.02)
    cyl("Roof", 0.34, 0.22, (0, 0, 0.73), m_snow, r2=0.04, verts=4, smooth=False, rot=(0, 0, math.pi / 4), bevel=0.025)
    ico("Knob", 0.06, (0, 0, 0.88), m_ice, sub=1)
    mesh = join_all("IceLanternMesh")
    done("ice-lantern", mesh)


def build_igloo_dome():
    reset_scene()
    m_snow = mat_pbr("IglooSnow", "#f2fbff", roughness=0.86)
    m_snow2 = mat_pbr("IglooSnowShade", "#d3ecf8", roughness=0.86)
    m_deep = mat_pbr("IglooDeep", "#1d4a72", roughness=0.5)
    m_ice = mat_pbr("IglooIceRing", "#8fd8f4", roughness=0.16, coat=0.8, emit="#48c4ee", emit_strength=0.3)
    # 阶梯冰砖穹顶（4 层 + 顶帽），半埋底座
    tiers = [(0.94, 0.84, 0.36, 0.18, m_snow), (0.82, 0.60, 0.34, 0.53, m_snow2), (0.58, 0.32, 0.32, 0.86, m_snow), (0.30, 0.07, 0.28, 1.16, m_snow2)]
    for i, (r1, r2, h, z, m) in enumerate(tiers):
        cyl(f"Tier{i}", r1, h, (0, 0, z), m, r2=r2, verts=22, bevel=0.03)
        if i < 3:
            torus(f"Ring{i}", r1 * 0.99, 0.035, (0, 0, z + h / 2), m_ice, mseg=26, nseg=6)
    ico("Cap", 0.075, (0, 0, 1.34), m_ice, sub=1)
    # 入口拱门（朝 -y）
    cyl("Tunnel", 0.34, 0.46, (0, -0.88, 0.22), m_snow2, rot=RX, verts=18)
    cyl("DoorGlow", 0.235, 0.06, (0, -1.115, 0.21), m_ice, rot=RX, verts=18, smooth=True)
    ico("DoorLight", 0.09, (0, -1.14, 0.16), mat_pbr("IglooWarm", "#ffe2a0", roughness=0.3, emit="#ffb85c", emit_strength=2.2), sub=1)
    # 穹顶雪檐小堆
    ico("DriftA", 0.12, (-0.62, -0.36, 0.10), m_snow, sub=1, scale=(1.2, 1.0, 0.5))
    ico("DriftB", 0.10, (0.60, -0.34, 0.08), m_snow2, sub=1, scale=(1.2, 1.0, 0.5))
    box("DoorStep", (0.62, 0.20, 0.07), (0, -1.20, 0.035), m_deep, bevel=0.02)
    mesh = join_all("IglooDomeMesh")
    done("igloo-dome", mesh)


BUILDERS = {
    "hero": build_hero, "crate": build_crate, "crate-gold": build_crate_gold, "goal-pad": build_goal_pad,
    "arrow-tile": build_arrow_tile, "plinth": build_plinth,
    "floor-cabin": build_floor_cabin, "wall-cabin": build_wall_cabin, "fireplace": build_fireplace,
    "bookshelf": build_bookshelf, "armchair": build_armchair, "lantern": build_lantern, "rug": build_rug,
    "floor-garden": build_floor_garden, "wall-garden": build_wall_garden, "fountain": build_fountain,
    "bench": build_bench, "lantern-post": build_lantern_post, "planter": build_planter,
    "floor-ice": build_floor_ice, "wall-ice": build_wall_ice, "ice-crystal": build_ice_crystal,
    "snow-pile": build_snow_pile, "ice-lantern": build_ice_lantern, "igloo-dome": build_igloo_dome,
}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    names = ONLY or list(BUILDERS.keys())
    built = []
    for name in names:
        if name not in BUILDERS:
            raise SystemExit(f"unknown model: {name}")
        BUILDERS[name]()
        bpy.context.scene.name = f"s3_{name}"
        path = os.path.join(OUT_DIR, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        built.append({"name": name, "bytes": os.path.getsize(path)})
        print(f"[s3-blender] built {name} ({os.path.getsize(path)} B)")
    print("[s3-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()