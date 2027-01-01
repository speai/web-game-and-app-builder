#!/usr/bin/env python3
"""diorama（小岛沙盘 / Tiny Isle · 旗舰 08 · 0.13.0）原创资产：Blender 5.3 程序化建模。
模型清单（30 个 GLB）：
  地形 6：base-island、tile-grass、tile-sand、tile-water、tile-rock、tile-path
  建筑 8：house-cottage、house-cabin、windmill、lighthouse、tower-stone、chapel、cafe、barn
  植被 8：tree-pine、tree-oak、tree-sakura、tree-palm、tree-birch、bush、flowers、reeds
  装饰 8：dock、boat、rock-s、rock-l、fence、bench、lamp、well
坐标约定：Blender (x, y, z=up)，z=0 为地面（脚底 / 底面）；正面朝 -y（导出到 three.js 为 +Z）。
  1 格 = 1.0 世界单位；物品占地半径 ≤ 0.46；地形砖 1×1×0.46、顶面 z=0（底面 z=-0.46，摆放在底座上）。
  windmill 特殊：保留两个网格节点 —— WindmillTowerMesh 与 Blades（叶片原点在轮毂，app 绕本地 Z 轴驱动旋转）。
用法：blender -b --factory-startup --python build_assets.py -- --out-dir <dir> [--only a,b]
"""
import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
TEX_DIR = os.path.join(ROOT, "apps", "diorama", "public", "assets", "textures")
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


def mat_textured(name, filename, roughness=0.6, metallic=0.0, emit_strength=0.0):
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
        print(f"[dio-blender:warn] missing texture {filename}; fallback flat color")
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


def cyl(name, r, depth, loc, mat, rot=(0, 0, 0), verts=14, r2=None, smooth=True, bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=(r if r2 is None else r2), depth=depth, location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, mat, smooth=smooth, bevel=bevel)


def sphere(name, r, loc, mat, seg=14, rings=8, scale=(1, 1, 1), rot=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    return _finish(o, name, mat, smooth=smooth)


def ico(name, r, loc, mat, sub=1, scale=(1, 1, 1), rot=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    return _finish(o, name, mat, smooth=smooth)


def torus(name, major, minor, loc, mat, rot=(0, 0, 0), mseg=20, nseg=6, smooth=True):
    bpy.ops.mesh.primitive_torus_add(major_segments=mseg, minor_segments=nseg, major_radius=major, minor_radius=minor, location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, mat, smooth=smooth)


def join_objects(name, objs):
    objs = [o for o in objs if o is not None]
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


def join_all(name):
    objs = [o for o in list(bpy.context.scene.objects) if o.type == "MESH"]
    return join_objects(name, objs)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def done(name, mesh=None):
    tris = 0
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
    print(f"[dio-blender:build] {name} tris~{tris} objects={len(bpy.context.scene.objects)}")


RX = (math.pi / 2, 0, 0)
RY = (0, math.pi / 2, 0)


def rnd(deg):
    return math.radians(deg)


# =====================================================================
# 地形 6：base-island + 5 种地形砖（1×1×0.46，顶面 z=0）
# =====================================================================
TILE_H = 0.46


def _tile_body(side_mat, top_mat, top_z=0.0, slab_h=0.075, inset=0.004):
    """地形砖通用骨架：土体 box + 顶面贴图薄板；所有地形砖统一 1×1、底面 -0.46。"""
    body_top = top_z - slab_h + 0.018
    body_h = body_top + TILE_H
    box("Body", (1.0 - inset * 2, 1.0 - inset * 2, body_h), (0, 0, -TILE_H + body_h / 2), side_mat, bevel=0.03)
    if top_mat is not None:
        box("Top", (1.0 - inset * 2 - 0.006, 1.0 - inset * 2 - 0.006, slab_h), (0, 0, top_z - slab_h / 2), top_mat, bevel=0.022)


def build_base_island():
    reset_scene()
    m_wood = mat_textured("PedestalWood", "tex-diorama-wood.jpg", roughness=0.5)
    m_trim = mat_pbr("PedestalTrim", "#5d6f7a", roughness=0.5)
    m_brass = mat_pbr("PedestalBrass", "#e2ac4e", metallic=0.8, roughness=0.28)
    # 木质展示底座单元（app 按 (size+0.9)×(size+0.9) 拉伸，放在地形砖下方 y=-0.46）
    box("Slab", (1.0, 1.0, 0.19), (0, 0, -0.115), m_wood, bevel=0.045)
    box("Foot", (0.86, 0.86, 0.03), (0, 0, 0.0), m_trim, bevel=0.012)
    # 底座四角的黄铜护角球（小尺寸，拉伸后仍像铆钉）
    for sx in (-1, 1):
        for sy in (-1, 1):
            ico(f"Corner{sx}{sy}", 0.055, (sx * 0.44, sy * 0.44, -0.02), m_brass, sub=1, scale=(1, 1, 0.7))
    mesh = join_all("BaseIslandMesh")
    done("base-island", mesh)


def build_tile_grass():
    reset_scene()
    soil = mat_pbr("GrassSoil", "#8a6a48", roughness=0.85)
    top = mat_textured("GrassTop", "tex-diorama-grass.jpg", roughness=0.78)
    edge = mat_pbr("GrassLip", "#6fae4f", roughness=0.72)
    _tile_body(soil, top, top_z=0.0, slab_h=0.075)
    # 顶面四边一圈草色包边（薄条，压住土体与贴图板的接缝）
    for sx in (-1, 1):
        box("LipX", (0.022, 0.972, 0.03), (sx * 0.484, 0, -0.036), edge, bevel=0.008)
        box("LipY", (0.946, 0.022, 0.03), (0, sx * 0.484, -0.036), edge, bevel=0.008)
    mesh = join_all("TileGrassMesh")
    done("tile-grass", mesh)


def build_tile_sand():
    reset_scene()
    side = mat_pbr("SandRock", "#b7a488", roughness=0.82)
    top = mat_textured("SandTop", "tex-diorama-sand.jpg", roughness=0.82)
    _tile_body(side, top, top_z=0.0, slab_h=0.075)
    mesh = join_all("TileSandMesh")
    done("tile-sand", mesh)


def build_tile_water():
    reset_scene()
    deep = mat_pbr("WaterDeep", "#2f7f8c", roughness=0.55)
    top = mat_textured("WaterTop", "tex-diorama-water.jpg", roughness=0.1, emit_strength=0.22)
    foam = mat_pbr("WaterFoam", "#e8fbff", roughness=0.45, emit="#c8f6ff", emit_strength=0.35)
    # 水面比地面低 0.055：顶板下沉，露出四边石岸
    _tile_body(deep, top, top_z=-0.055, slab_h=0.07, inset=0.012)
    for sx in (-1, 1):
        box("FoamX", (0.955, 0.026, 0.02), (0, sx * 0.468, -0.045), foam, bevel=0.006)
        box("FoamY", (0.026, 0.955, 0.02), (sx * 0.468, 0, -0.045), foam, bevel=0.006)
    mesh = join_all("TileWaterMesh")
    done("tile-water", mesh)


def build_tile_rock():
    reset_scene()
    side = mat_pbr("RockSide", "#7d766b", roughness=0.85)
    top = mat_textured("RockTop", "tex-diorama-rock.jpg", roughness=0.8)
    m_rock = mat_pbr("RockBump", "#9a9384", roughness=0.8)
    m_moss = mat_pbr("RockMoss", "#7fb35a", roughness=0.82)
    _tile_body(side, top, top_z=0.0, slab_h=0.08)
    # 四角与边上的小岩包（中心留平放物品），让岩石地形一眼可辨
    for (x, y, r) in ((0.36, 0.36, 0.115), (-0.37, 0.30, 0.10), (0.33, -0.37, 0.105), (-0.34, -0.36, 0.09)):
        ico("Bump", r, (x, y, 0.012), m_rock, sub=1, scale=(1.0, 1.0, 0.55))
    ico("Moss", 0.12, (-0.30, 0.02, 0.006), m_moss, sub=1, scale=(1.0, 0.7, 0.3))
    ico("Moss2", 0.10, (0.05, 0.34, 0.004), m_moss, sub=1, scale=(1.1, 0.7, 0.28))
    mesh = join_all("TileRockMesh")
    done("tile-rock", mesh)


def build_tile_path():
    reset_scene()
    soil = mat_pbr("PathSoil", "#a68a63", roughness=0.85)
    top = mat_textured("PathTop", "tex-diorama-path.jpg", roughness=0.8)
    _tile_body(soil, top, top_z=0.0, slab_h=0.07)
    mesh = join_all("TilePathMesh")
    done("tile-path", mesh)


# =====================================================================
# 建筑 8
# =====================================================================
def shared_building_mats():
    return dict(
        plaster=mat_textured("Plaster", "tex-diorama-plaster.jpg", roughness=0.68),
        roof=mat_textured("RoofTiles", "tex-diorama-roof.jpg", roughness=0.58),
        stone=mat_textured("StoneBrick", "tex-diorama-stone.jpg", roughness=0.72),
        wood=mat_textured("WoodPlank", "tex-diorama-wood.jpg", roughness=0.55),
        white=mat_pbr("TrimWhite", "#fbf7ec", roughness=0.5, coat=0.2),
        cream=mat_pbr("CreamDark", "#e3d0ae", roughness=0.6),
        wood_d=mat_pbr("WoodDark", "#7c5230", roughness=0.62),
        stone_d=mat_pbr("StoneDark", "#8f8674", roughness=0.75),
        glass=mat_pbr("GlassWarm", "#ffe6a6", roughness=0.18, emit="#ffb85c", emit_strength=2.4),
        glass_soft=mat_pbr("GlassSoft", "#cfe9ff", roughness=0.15, emit="#9fd4ff", emit_strength=1.1),
        iron=mat_pbr("IronDark", "#46525c", metallic=0.45, roughness=0.45),
        brass=mat_pbr("Brass", "#e2ac4e", metallic=0.85, roughness=0.26, emit="#ffb84a", emit_strength=0.06),
        coral=mat_pbr("Coral", "#e8705a", roughness=0.55),
        coral_d=mat_pbr("CoralDark", "#c95642", roughness=0.6),
        red=mat_pbr("BarnRed", "#d24b3f", roughness=0.62),
        teal=mat_pbr("Teal", "#2fa7a1", roughness=0.5),
        navy=mat_pbr("NavyDark", "#2d3f52", roughness=0.45),
        soil=mat_pbr("PlanterSoil", "#6f4f36", roughness=0.9),
        leaf=mat_pbr("LeafMid", "#63ab52", roughness=0.78),
        leaf_d=mat_pbr("LeafDark", "#3f8443", roughness=0.8),
        blossom_pink=mat_pbr("BlossomPink", "#f58fb0", roughness=0.65),
        blossom_yel=mat_pbr("BlossomYellow", "#ffd35c", roughness=0.65),
        blossom_wht=mat_pbr("BlossomWhite", "#fff7ea", roughness=0.65),
    )


def build_house_cottage():
    reset_scene()
    M = shared_building_mats()
    # 墙体
    box("Walls", (0.60, 0.50, 0.42), (0, 0, 0.21), M["plaster"], bevel=0.035)
    # 四坡珊瑚瓦屋顶（方锥，旋转 45° 使檐口与墙对齐）
    cyl("Roof", 0.50, 0.30, (0, 0, 0.555), M["roof"], rot=(0, 0, rnd(45)), verts=4, r2=0.035, smooth=False, bevel=0.02)
    ico("Finial", 0.045, (0, 0, 0.72), M["brass"], sub=1)
    # 烟囱
    box("Chimney", (0.105, 0.105, 0.22), (0.21, 0.10, 0.52), M["stone"], bevel=0.02)
    box("ChimneyCap", (0.135, 0.135, 0.04), (0.21, 0.10, 0.645), M["stone_d"], bevel=0.012)
    # 门 + 台阶
    box("Door", (0.135, 0.045, 0.21), (0, -0.255, 0.105), M["wood_d"], bevel=0.02)
    ico("Knob", 0.022, (0.045, -0.285, 0.10), M["brass"], sub=1)
    box("Step", (0.21, 0.09, 0.035), (0, -0.295, 0.0175), M["stone_d"], bevel=0.012)
    # 两扇暖光窗 + 白框 + 花箱
    for sx in (-1, 1):
        box("WinFrame", (0.155, 0.035, 0.165), (sx * 0.185, -0.252, 0.265), M["white"], bevel=0.012)
        box("WinGlass", (0.115, 0.03, 0.125), (sx * 0.185, -0.268, 0.265), M["glass"], bevel=0.008)
        box("WinBarV", (0.014, 0.03, 0.13), (sx * 0.185, -0.278, 0.265), M["white"])
        box("WinBarH", (0.12, 0.03, 0.014), (sx * 0.185, -0.278, 0.265), M["white"])
        box("FlowerBox", (0.16, 0.06, 0.05), (sx * 0.185, -0.30, 0.17), M["wood_d"], bevel=0.012)
        for k in range(3):
            ico("Bloom", 0.028, (sx * 0.185 + (k - 1) * 0.048, -0.302, 0.205), M["blossom_pink" if k != 1 else "blossom_yel"], sub=1)
    # 侧面小窗
    for sy in (-1, 1):
        box("SideWin", (0.03, 0.10, 0.11), (0.30 + 0.002, sy * 0.05, 0.27), M["glass"], bevel=0.008)
    mesh = join_all("HouseCottageMesh")
    done("house-cottage", mesh)


def build_house_cabin():
    reset_scene()
    M = shared_building_mats()
    wood = M["wood"]
    # A 字陡屋顶（两片木板屋面，脊线沿 y）
    for sx in (-1, 1):
        box("RoofSlope", (0.60, 0.74, 0.075), (sx * 0.165, 0, 0.345), wood, rot=(0, sx * rnd(-56), 0), bevel=0.02)
    # 屋脊木条
    cyl("Ridge", 0.045, 0.78, (0, 0, 0.60), M["wood_d"], rot=RX, verts=8)
    # 正面三角墙 + 大暖窗 + 门
    box("GableFront", (0.34, 0.05, 0.22), (0, -0.315, 0.30), M["plaster"], bevel=0.02)
    box("BigWinFrame", (0.30, 0.035, 0.24), (0, -0.345, 0.29), M["white"], bevel=0.014)
    box("BigWinGlass", (0.25, 0.03, 0.19), (0, -0.362, 0.29), M["glass"], bevel=0.01)
    box("MullionV", (0.018, 0.03, 0.195), (0, -0.372, 0.29), M["white"])
    box("MullionH", (0.255, 0.03, 0.018), (0, -0.372, 0.29), M["white"])
    box("Door", (0.16, 0.045, 0.19), (0, -0.345, 0.135), M["wood_d"], bevel=0.02)
    ico("Knob", 0.02, (0.052, -0.375, 0.135), M["brass"], sub=1)
    # 门廊木平台 + 台阶
    box("Deck", (0.56, 0.17, 0.045), (0, -0.365, 0.0225), wood, bevel=0.015)
    box("DeckStep", (0.24, 0.07, 0.03), (0, -0.445, 0.015), M["wood_d"], bevel=0.01)
    # 烟囱管
    cyl("StovePipe", 0.032, 0.26, (0.13, 0.12, 0.56), M["iron"], verts=10)
    cyl("PipeCap", 0.05, 0.035, (0.13, 0.12, 0.705), M["iron"], verts=10, r2=0.02)
    # 背侧小柴堆
    for i in range(3):
        cyl("Log", 0.035, 0.20, (-0.24 + i * 0.0, 0.30, 0.035 + (i % 2) * 0.055), M["wood_d"], rot=RY, verts=8)
    mesh = join_all("HouseCabinMesh")
    done("house-cabin", mesh)


def build_windmill():
    reset_scene()
    M = shared_building_mats()
    # 石基座
    cyl("Base", 0.28, 0.14, (0, 0, 0.07), M["stone"], verts=18, bevel=0.02)
    # 塔身（下粗上细）
    cyl("Tower", 0.245, 0.70, (0, 0, 0.49), M["plaster"], r2=0.16, verts=20, bevel=0.02)
    torus("Belt", 0.232, 0.022, (0, 0, 0.52), M["wood_d"])
    # 珊瑚瓦帽顶
    cyl("Cap", 0.215, 0.20, (0, 0, 0.93), M["roof"], r2=0.03, verts=16, bevel=0.02)
    ico("CapFinial", 0.04, (0, 0, 1.05), M["brass"], sub=1)
    # 门与窗
    box("Door", (0.125, 0.05, 0.19), (0, -0.245, 0.095), M["wood_d"], bevel=0.02)
    ico("Knob", 0.02, (0.04, -0.275, 0.10), M["brass"], sub=1)
    box("WinFrame", (0.085, 0.03, 0.105), (0, -0.196, 0.44), M["white"], bevel=0.01)
    box("WinGlass", (0.06, 0.03, 0.08), (0, -0.208, 0.44), M["glass"], bevel=0.008)
    box("WinLow", (0.06, 0.03, 0.075), (0, -0.236, 0.24), M["glass"], bevel=0.008)
    tower = join_all("WindmillTowerMesh")

    # ---- 叶片（独立节点 Blades，原点 = 轮毂中心）----
    hub = (0.0, -0.215, 0.80)
    parts = []
    parts.append(cyl("Hub", 0.075, 0.10, hub, M["wood_d"], rot=RX, verts=12, bevel=0.015))
    parts.append(ico("HubBoss", 0.055, (hub[0], hub[1] - 0.06, hub[2]), M["brass"], sub=1))
    for k in range(4):
        a = rnd(45 + 90 * k)
        # 方向向量（绕 y 轴旋转 a 后的局部 +z 方向）
        dx, dz = math.sin(a), math.cos(a)
        # 帆臂
        parts.append(box(f"Arm{k}", (0.045, 0.03, 0.46), (hub[0] + dx * 0.25, hub[1], hub[2] + dz * 0.25), M["wood_d"], rot=(0, a, 0), bevel=0.008))
        # 帆板（略偏向一侧，形成风车叶的「扇面」）
        parts.append(box(f"Sail{k}", (0.14, 0.02, 0.30), (hub[0] + dx * 0.33 + dz * 0.065, hub[1] - 0.012, hub[2] + dz * 0.33 - dx * 0.065), M["white"], rot=(0, a, 0), bevel=0.01))
        parts.append(box(f"SailTrim{k}", (0.15, 0.022, 0.045), (hub[0] + dx * 0.455 + dz * 0.065, hub[1] - 0.012, hub[2] + dz * 0.455 - dx * 0.065), M["coral"], rot=(0, a, 0), bevel=0.006))
    blades = join_objects("Blades", parts)
    done("windmill", blades)


def build_lighthouse():
    reset_scene()
    M = shared_building_mats()
    red = mat_pbr("LightRed", "#dc5347", roughness=0.5)
    white = mat_pbr("LightWhite", "#fbf6ea", roughness=0.45, coat=0.25)
    glass = mat_pbr("LampRoom", "#fff0b8", roughness=0.15, emit="#ffd070", emit_strength=3.0)
    # 石基座
    cyl("Base", 0.27, 0.12, (0, 0, 0.06), M["stone"], verts=20, bevel=0.025)
    # 塔身（三段白红相间）
    z0, z1 = 0.12, 0.74
    r0, r1 = 0.205, 0.145

    def r_at(z):
        return r0 + (r1 - r0) * ((z - z0) / (z1 - z0))

    # 白段底 + 红环带 + 白段上（贴图更干净：用分层圆柱代替单塔+套环）
    cyl("TowerLow", r0, 0.20, (0, 0, 0.22), white, r2=r_at(0.32), verts=20, bevel=0.012)
    cyl("StripeLow", r_at(0.32) + 0.006, 0.11, (0, 0, 0.375), red, r2=r_at(0.43) + 0.006, verts=20)
    cyl("TowerMid", r_at(0.43) + 0.006, 0.19, (0, 0, 0.525), white, r2=r_at(0.62) + 0.006, verts=20)
    cyl("StripeHigh", r_at(0.62) + 0.01, 0.10, (0, 0, 0.67), red, r2=r_at(0.72) + 0.01, verts=20)
    # 外廊平台 + 栏杆
    cyl("Gallery", 0.215, 0.05, (0, 0, 0.765), M["stone_d"], verts=20, bevel=0.012)
    torus("Rail", 0.195, 0.014, (0, 0, 0.845), M["iron"], mseg=20, nseg=6)
    for k in range(6):
        a = k * math.pi / 3
        cyl(f"RailPost{k}", 0.011, 0.085, (0.195 * math.cos(a), 0.195 * math.sin(a), 0.825), M["iron"], verts=6)
    # 灯室 + 顶帽 + 风向标
    cyl("LampBase", 0.145, 0.035, (0, 0, 0.808), M["iron"], verts=16)
    cyl("LampGlass", 0.12, 0.17, (0, 0, 0.91), glass, verts=16)
    for k in range(6):
        a = k * math.pi / 3
        box(f"LampBar{k}", (0.02, 0.02, 0.175), (0.125 * math.cos(a), 0.125 * math.sin(a), 0.91), M["iron"])
    cyl("LampRoof", 0.165, 0.14, (0, 0, 1.065), red, r2=0.02, verts=16, bevel=0.012)
    ico("Finial", 0.032, (0, 0, 1.15), M["brass"], sub=1)
    # 门与小窗
    box("Door", (0.11, 0.05, 0.17), (0, -0.205, 0.115), M["wood_d"], bevel=0.02)
    box("Arch", (0.15, 0.05, 0.035), (0, -0.202, 0.21), M["stone_d"], bevel=0.012)
    box("WinA", (0.05, 0.03, 0.075), (0, -0.192, 0.36), M["glass"], bevel=0.008)
    box("WinB", (0.05, 0.03, 0.07), (0, -0.168, 0.56), M["glass"], bevel=0.008)
    mesh = join_all("LighthouseMesh")
    done("lighthouse", mesh)


def build_tower_stone():
    reset_scene()
    M = shared_building_mats()
    stone_t = mat_textured("TowerStone", "tex-diorama-stone.jpg", roughness=0.74)
    # 基座 + 塔身（石砖）
    cyl("Base", 0.285, 0.12, (0, 0, 0.06), M["stone_d"], verts=18, bevel=0.02)
    cyl("Body", 0.245, 0.52, (0, 0, 0.38), stone_t, r2=0.225, verts=20, bevel=0.02)
    torus("Belt", 0.243, 0.026, (0, 0, 0.56), M["stone_d"], mseg=20)
    # 顶部平台 + 垛口
    cyl("Parapet", 0.255, 0.07, (0, 0, 0.665), M["stone_d"], verts=20, bevel=0.015)
    cyl("InnerFloor", 0.20, 0.03, (0, 0, 0.702), M["navy"], verts=18)
    for k in range(8):
        a = k * math.pi / 4
        box(f"Merlon{k}", (0.095, 0.07, 0.085), (0.215 * math.cos(a), 0.215 * math.sin(a), 0.74), M["stone"], rot=(0, 0, a + math.pi / 2), bevel=0.012)
    # 旗杆与珊瑚小旗
    cyl("Pole", 0.013, 0.30, (0, 0, 0.86), M["iron"], verts=8)
    ico("PoleCap", 0.025, (0, 0, 1.015), M["brass"], sub=1)
    box("Flag", (0.15, 0.016, 0.085), (0.08, 0, 0.955), M["coral"], bevel=0.008)
    # 门 + 暖光窗
    box("Door", (0.15, 0.05, 0.21), (0, -0.245, 0.105), M["wood_d"], bevel=0.022)
    box("DoorArch", (0.19, 0.055, 0.04), (0, -0.243, 0.225), M["stone_d"], bevel=0.014)
    box("Torch", (0.035, 0.03, 0.06), (0, -0.238, 0.30), M["glass"], bevel=0.008)
    box("WinA", (0.09, 0.035, 0.13), (0, -0.232, 0.38), M["glass"], bevel=0.01)
    box("WinB", (0.07, 0.03, 0.10), (0, -0.212, 0.50), M["glass"], bevel=0.008)
    mesh = join_all("TowerStoneMesh")
    done("tower-stone", mesh)


def build_chapel():
    reset_scene()
    M = shared_building_mats()
    # 中殿
    box("Nave", (0.48, 0.66, 0.34), (0, 0.02, 0.17), M["plaster"], bevel=0.03)
    # 双坡珊瑚瓦屋顶（脊线沿 y）
    for sx in (-1, 1):
        box("RoofSlope", (0.34, 0.74, 0.055), (sx * 0.135, 0.02, 0.415), M["roof"], rot=(0, sx * rnd(42), 0), bevel=0.018)
    cyl("Ridge", 0.032, 0.76, (0, 0.02, 0.53), M["stone_d"], rot=RX, verts=8)
    # 正面钟楼
    box("BellTower", (0.21, 0.21, 0.62), (0, -0.34, 0.31), M["plaster"], bevel=0.025)
    box("TowerTrim", (0.235, 0.235, 0.035), (0, -0.34, 0.625), M["white"], bevel=0.012)
    for sx in (-1, 1):
        box("BelfryBay", (0.062, 0.03, 0.115), (sx * 0.048, -0.448, 0.53), M["navy"], bevel=0.012)
    cyl("Bell", 0.04, 0.06, (0, -0.435, 0.535), M["brass"], r2=0.02, verts=10)
    # 钟楼尖顶 + 十字架
    cyl("Spire", 0.185, 0.19, (0, -0.34, 0.74), M["roof"], rot=(0, 0, rnd(45)), r2=0.012, verts=4, smooth=False, bevel=0.012)
    box("CrossV", (0.024, 0.024, 0.14), (0, -0.34, 0.885), M["brass"], bevel=0.006)
    box("CrossH", (0.085, 0.024, 0.024), (0, -0.34, 0.90), M["brass"], bevel=0.006)
    # 正门（拱形木门 + 白框）
    box("DoorFrame", (0.17, 0.035, 0.22), (0, -0.45, 0.11), M["white"], bevel=0.014)
    box("Door", (0.13, 0.04, 0.19), (0, -0.462, 0.095), M["wood_d"], bevel=0.02)
    ico("Knob", 0.018, (0.035, -0.487, 0.095), M["brass"], sub=1)
    # 玫瑰窗（钟楼上方圆窗）
    torus("RoseRing", 0.066, 0.017, (0, -0.452, 0.33), M["white"], rot=RX, mseg=16, nseg=6)
    cyl("RoseGlass", 0.062, 0.018, (0, -0.452, 0.33), M["glass_soft"], rot=RX, verts=14)
    box("RoseBarV", (0.014, 0.026, 0.115), (0, -0.456, 0.33), M["white"])
    box("RoseBarH", (0.115, 0.026, 0.014), (0, -0.456, 0.33), M["white"])
    # 两侧高窗
    for sx in (-1, 1):
        for i, yy in enumerate((-0.17, 0.02, 0.21)):
            box("SideWinFrame", (0.03, 0.085, 0.17), (sx * 0.245, yy, 0.185), M["white"], bevel=0.01)
            box("SideWinGlass", (0.032, 0.055, 0.13), (sx * 0.252, yy, 0.185), M["glass"], bevel=0.008)
    # 山墙小圆窗（背面）
    cyl("BackRose", 0.05, 0.03, (0, 0.362, 0.39), M["glass_soft"], rot=RX, verts=12)
    mesh = join_all("ChapelMesh")
    done("chapel", mesh)


def build_cafe():
    reset_scene()
    M = shared_building_mats()
    # 主体 + 平屋顶女儿墙
    box("Walls", (0.66, 0.48, 0.34), (0, 0.02, 0.17), M["plaster"], bevel=0.03)
    box("Parapet", (0.70, 0.52, 0.055), (0, 0.02, 0.365), M["coral"], bevel=0.018)
    box("RoofDeck", (0.62, 0.44, 0.03), (0, 0.02, 0.405), M["stone_d"], bevel=0.01)
    # 屋顶小招牌 + 烟囱 + 盆栽
    box("RoofSign", (0.30, 0.035, 0.10), (0, -0.24, 0.45), M["navy"], bevel=0.014)
    ico("SignCup", 0.03, (-0.05, -0.262, 0.45), M["white"], sub=1, scale=(1.1, 0.5, 0.9))
    box("SignSteam", (0.012, 0.02, 0.045), (0.02, -0.262, 0.47), M["glass_soft"])
    box("Chimney", (0.09, 0.09, 0.17), (0.21, 0.16, 0.47), M["stone"], bevel=0.018)
    box("ChimneyCap", (0.12, 0.12, 0.035), (0.21, 0.16, 0.565), M["stone_d"], bevel=0.01)
    ico("RoofPlant", 0.065, (-0.24, 0.16, 0.45), M["leaf"], sub=1, scale=(1.1, 1.0, 0.9))
    cyl("RoofPlantPot", 0.055, 0.07, (-0.24, 0.16, 0.425), M["coral_d"], verts=10, r2=0.065)
    # 条纹遮阳篷（6 片斜板，珊瑚/奶油相间）
    for i in range(6):
        x = -0.25 + i * 0.10
        box(f"Awn{i}", (0.10, 0.27, 0.022), (x, -0.345, 0.285), M["coral"] if i % 2 == 0 else M["white"], rot=(rnd(22), 0, 0), bevel=0.008)
    # 售卖大窗 + 窗台 + 门
    box("BigWindow", (0.40, 0.03, 0.155), (-0.07, -0.232, 0.155), M["glass"], bevel=0.01)
    box("WindowSill", (0.46, 0.06, 0.035), (-0.07, -0.245, 0.065), M["wood_d"], bevel=0.01)
    for i in range(3):
        box(f"SillPlant{i}", (0.05, 0.045, 0.05), (-0.22 + i * 0.15, -0.25, 0.105), M["leaf"], bevel=0.014)
    box("Door", (0.13, 0.045, 0.22), (0.245, -0.225, 0.11), M["wood_d"], bevel=0.02)
    box("DoorGlass", (0.08, 0.03, 0.11), (0.245, -0.244, 0.15), M["glass"], bevel=0.008)
    # 露天咖啡座：圆桌 + 凳子 + 条纹遮阳伞
    tx, ty = 0.21, -0.375
    cyl("TableTop", 0.085, 0.022, (tx, ty, 0.135), M["white"], verts=16, bevel=0.008)
    cyl("TablePole", 0.014, 0.12, (tx, ty, 0.065), M["iron"], verts=8)
    cyl("TableBase", 0.05, 0.02, (tx, ty, 0.01), M["iron"], verts=12)
    cyl("CupA", 0.018, 0.03, (tx - 0.03, ty - 0.02, 0.16), M["coral"], verts=8)
    cyl("CupB", 0.018, 0.03, (tx + 0.025, ty + 0.015, 0.16), M["teal"], verts=8)
    cyl("ParasolPole", 0.011, 0.40, (tx, ty, 0.34), M["wood_d"], verts=8)
    for i in range(8):
        a = i * math.pi / 4
        box(f"Parasol{i}", (0.10, 0.10, 0.02), (tx + 0.05 * math.cos(a + math.pi / 8), ty + 0.05 * math.sin(a + math.pi / 8), 0.535), M["coral"] if i % 2 == 0 else M["white"], rot=(0, rnd(18), a + math.pi / 8), bevel=0.008)
    ico("ParasolTip", 0.022, (tx, ty, 0.575), M["brass"], sub=1)
    for (dx, dy) in ((-0.11, -0.055), (0.12, 0.065)):
        cyl("Stool", 0.045, 0.022, (tx + dx, ty + dy, 0.08), M["coral_d"], verts=12, bevel=0.008)
        cyl("StoolPole", 0.012, 0.075, (tx + dx, ty + dy, 0.04), M["iron"], verts=8)
    mesh = join_all("CafeMesh")
    done("cafe", mesh)


def build_barn():
    reset_scene()
    M = shared_building_mats()
    roof_mat = mat_pbr("BarnRoof", "#5b7d88", roughness=0.58)
    # 红色主体
    box("Walls", (0.60, 0.50, 0.36), (0, 0, 0.18), M["red"], bevel=0.03)
    # 折线（甘伯特）双坡屋顶：每侧下陡上缓两段
    for sx in (-1, 1):
        box("RoofLow", (0.215, 0.625, 0.06), (sx * 0.235, 0, 0.445), roof_mat, rot=(0, sx * rnd(-33), 0), bevel=0.018)
        box("RoofHigh", (0.20, 0.625, 0.06), (sx * 0.105, 0, 0.565), roof_mat, rot=(0, sx * rnd(-64), 0), bevel=0.018)
    box("RidgeCap", (0.145, 0.635, 0.05), (0, 0, 0.652), M["white"], bevel=0.015)
    # 白色叉形大门（X）
    box("DoorPanel", (0.27, 0.035, 0.29), (0, -0.252, 0.155), M["red"], bevel=0.01)
    for sx in (-1, 1):
        box("DoorJamb", (0.035, 0.04, 0.31), (sx * 0.155, -0.262, 0.16), M["white"], bevel=0.01)
        box("DoorBrace", (0.035, 0.028, 0.37), (0, -0.272, 0.155), M["white"], rot=(0, sx * rnd(45), 0), bevel=0.008)
    box("DoorLintel", (0.345, 0.04, 0.035), (0, -0.262, 0.33), M["white"], bevel=0.01)
    # 阁楼小窗 + 干草
    box("LoftFrame", (0.135, 0.04, 0.13), (0, -0.252, 0.43), M["white"], bevel=0.012)
    box("LoftDark", (0.095, 0.035, 0.09), (0, -0.262, 0.43), M["navy"], bevel=0.008)
    ico("Hay", 0.045, (0, -0.262, 0.40), M["blossom_yel"], sub=1, scale=(1.4, 0.5, 0.7))
    # 侧窗
    for sy in (-1, 1):
        box("SideWin", (0.032, 0.105, 0.10), (0.30 + 0.001, sy * 0.08, 0.21), M["white"], bevel=0.01)
        box("SideWinG", (0.034, 0.075, 0.07), (0.302, sy * 0.08, 0.21), M["glass"], bevel=0.008)
    # 筒仓（右后角，白色 + 石基 + 珊瑚顶）
    sx0, sy0 = 0.34, 0.10
    cyl("SiloBase", 0.105, 0.12, (sx0, sy0, 0.06), M["stone"], verts=16, bevel=0.012)
    cyl("SiloBody", 0.10, 0.42, (sx0, sy0, 0.33), M["white"], verts=16, bevel=0.012)
    torus("SiloBandA", 0.101, 0.012, (sx0, sy0, 0.26), M["stone_d"], mseg=16)
    torus("SiloBandB", 0.101, 0.012, (sx0, sy0, 0.42), M["stone_d"], mseg=16)
    sphere("SiloDome", 0.10, (sx0, sy0, 0.54), M["coral"], seg=14, rings=6, scale=(1, 1, 0.8))
    ico("SiloFinial", 0.022, (sx0, sy0, 0.63), M["brass"], sub=1)
    mesh = join_all("BarnMesh")
    done("barn", mesh)


# =====================================================================
# 植被 8
# =====================================================================
def build_tree_pine():
    reset_scene()
    trunk = mat_pbr("PineTrunk", "#8a5f3c", roughness=0.8)
    pine = mat_pbr("PineGreen", "#3d8160", roughness=0.78)
    pine_d = mat_pbr("PineDeep", "#2c6348", roughness=0.8)
    pine_l = mat_pbr("PineLight", "#4f9871", roughness=0.76)
    cyl("Trunk", 0.06, 0.26, (0, 0, 0.13), trunk, r2=0.045, verts=10, bevel=0.01)
    cyl("TierLow", 0.31, 0.30, (0, 0, 0.33), pine_d, r2=0.035, verts=12, bevel=0.02)
    cyl("TierMid", 0.245, 0.28, (0, 0, 0.52), pine, r2=0.03, verts=12, bevel=0.02)
    cyl("TierHigh", 0.17, 0.26, (0, 0, 0.70), pine_l, r2=0.02, verts=12, bevel=0.02)
    ico("Tip", 0.045, (0, 0, 0.84), pine_l, sub=1)
    # 层间露出的暖色小松果 + 裙边积雪感浅色球
    for i, (x, y, z) in enumerate(((0.22, -0.10, 0.36), (-0.20, 0.12, 0.38), (0.16, 0.14, 0.55))):
        ico(f"Cone{i}", 0.032, (x, y, z), mat_pbr(f"PineCone{i}", "#9a6a3c", roughness=0.75), sub=1, scale=(1, 1, 0.8))
    mesh = join_all("TreePineMesh")
    done("tree-pine", mesh)


def build_tree_oak():
    reset_scene()
    trunk = mat_pbr("OakTrunk", "#8a5f3c", roughness=0.82)
    leaf = mat_pbr("OakLeaf", "#68ad54", roughness=0.78)
    leaf_d = mat_pbr("OakLeafDark", "#4a8d45", roughness=0.8)
    leaf_l = mat_pbr("OakLeafLight", "#8ec662", roughness=0.74)
    apple = mat_pbr("OakApple", "#e85a4c", roughness=0.35, coat=0.3)
    cyl("Trunk", 0.075, 0.34, (0, 0, 0.17), trunk, r2=0.052, verts=12, bevel=0.012)
    cyl("BranchA", 0.035, 0.24, (-0.12, 0.02, 0.34), trunk, r2=0.022, verts=8, rot=(0, rnd(-38), 0))
    cyl("BranchB", 0.032, 0.22, (0.13, -0.02, 0.36), trunk, r2=0.02, verts=8, rot=(0, rnd(40), 0))
    ico("CrownMain", 0.245, (0, 0, 0.50), leaf, sub=2, scale=(1.12, 1.06, 0.95))
    ico("CrownL", 0.175, (-0.19, 0.04, 0.44), leaf_d, sub=2, scale=(1.0, 1.0, 0.9))
    ico("CrownR", 0.165, (0.20, -0.03, 0.45), leaf, sub=2, scale=(1.0, 1.0, 0.9))
    ico("CrownTop", 0.14, (0.02, 0.07, 0.655), leaf_l, sub=2, scale=(1.0, 1.0, 0.85))
    ico("CrownBack", 0.14, (-0.02, 0.16, 0.42), leaf_d, sub=1, scale=(1.0, 1.0, 0.85))
    for i, (x, y, z) in enumerate(((0.14, -0.20, 0.50), (-0.21, -0.10, 0.46), (0.05, 0.04, 0.70), (0.24, 0.10, 0.42), (-0.08, 0.20, 0.56))):
        ico(f"Apple{i}", 0.034, (x, y, z), apple, sub=1)
    mesh = join_all("TreeOakMesh")
    done("tree-oak", mesh)


def build_tree_sakura():
    reset_scene()
    trunk = mat_pbr("SakuraTrunk", "#6f4a36", roughness=0.82)
    pink = mat_pbr("SakuraPink", "#f6a9c4", roughness=0.72)
    pink_d = mat_pbr("SakuraDeep", "#ea86ad", roughness=0.74)
    pink_l = mat_pbr("SakuraLight", "#ffd3e0", roughness=0.68)
    cyl("Trunk", 0.062, 0.30, (0, 0, 0.15), trunk, r2=0.045, verts=10, bevel=0.01)
    cyl("BranchA", 0.03, 0.22, (-0.10, 0.02, 0.33), trunk, r2=0.018, verts=8, rot=(0, rnd(-40), 0))
    cyl("BranchB", 0.028, 0.20, (0.11, 0.0, 0.34), trunk, r2=0.016, verts=8, rot=(0, rnd(42), 0))
    ico("CrownMain", 0.235, (0, 0, 0.50), pink, sub=2, scale=(1.15, 1.08, 0.86))
    ico("CrownL", 0.16, (-0.19, 0.03, 0.43), pink_d, sub=2, scale=(1.0, 1.0, 0.84))
    ico("CrownR", 0.155, (0.19, -0.02, 0.44), pink, sub=2, scale=(1.0, 1.0, 0.84))
    ico("CrownTop", 0.13, (0.01, 0.06, 0.645), pink_l, sub=2, scale=(1.0, 1.0, 0.8))
    # 花团高光小球 + 地面落瓣
    for i, (x, y, z) in enumerate(((0.10, -0.20, 0.50), (-0.16, -0.14, 0.46), (0.22, 0.10, 0.40), (-0.06, 0.19, 0.52))):
        ico(f"Tuft{i}", 0.07, (x, y, z), pink_l, sub=1, scale=(1.0, 1.0, 0.52))
    for i in range(9):
        a = i * 0.7 + 0.3
        rr = 0.20 + (i % 3) * 0.075
        ico(f"Petal{i}", 0.036, (math.cos(a) * rr, math.sin(a) * rr, 0.012), pink_l if i % 2 == 0 else pink, sub=1, scale=(1.0, 0.7, 0.22))
    mesh = join_all("TreeSakuraMesh")
    done("tree-sakura", mesh)


def build_tree_palm():
    reset_scene()
    trunk = mat_pbr("PalmTrunk", "#a67c52", roughness=0.8)
    trunk_d = mat_pbr("PalmTrunkDark", "#8a6440", roughness=0.82)
    leaf = mat_pbr("PalmLeaf", "#4f9f5c", roughness=0.7)
    leaf_l = mat_pbr("PalmLeafLight", "#79bf68", roughness=0.68)
    coco = mat_pbr("Coconut", "#6b4a30", roughness=0.75)
    # 弯干：四段依次向 +x 偏斜
    pts = [((0.0, 0, 0.12), 0), ((0.025, 0, 0.28), 6), ((0.065, 0, 0.44), 13), ((0.12, 0, 0.59), 20)]
    for i, (loc, deg) in enumerate(pts):
        cyl(f"Seg{i}", 0.062 - i * 0.006, 0.19, loc, trunk if i % 2 == 0 else trunk_d, r2=0.056 - i * 0.006, verts=10, rot=(0, rnd(deg), 0), bevel=0.012)
    crown = (0.155, 0.0, 0.685)
    # 8 片羽状叶（扁椭球，绕冠心放射并下垂）
    for k in range(8):
        a = k * math.pi / 4 + 0.18
        droop = 0.34 if k % 2 == 0 else 0.52
        reach = 0.20 if k % 2 == 0 else 0.165
        sphere(f"Frond{k}", 0.15, (crown[0] + math.cos(a) * reach, crown[1] + math.sin(a) * reach, crown[2] + 0.005 - (0.05 if k % 2 else 0.0)), leaf if k % 2 == 0 else leaf_l, seg=12, rings=6, scale=(1.55, 0.52, 0.14), rot=(0, droop, a))
    sphere("FrondTop", 0.13, (crown[0], crown[1], crown[2] + 0.075), leaf_l, seg=12, rings=6, scale=(1.25, 0.55, 0.15), rot=(0, 0.12, 1.2))
    for i, (dx, dy) in enumerate(((0.02, 0.05), (-0.045, 0.035), (0.0, -0.055))):
        ico(f"Coco{i}", 0.045, (crown[0] + dx, crown[1] + dy, crown[2] - 0.075), coco, sub=1)
    mesh = join_all("TreePalmMesh")
    done("tree-palm", mesh)


def build_tree_birch():
    reset_scene()
    bark = mat_pbr("BirchBark", "#f1eee2", roughness=0.62)
    mark = mat_pbr("BirchMark", "#4c4944", roughness=0.7)
    leaf = mat_pbr("BirchLeaf", "#d2cb68", roughness=0.74)
    leaf_d = mat_pbr("BirchLeafDark", "#b6bd57", roughness=0.76)
    leaf_l = mat_pbr("BirchLeafLight", "#e7dc86", roughness=0.7)
    cyl("Trunk", 0.048, 0.46, (0, 0, 0.23), bark, r2=0.034, verts=10, bevel=0.008)
    for i, z in enumerate((0.09, 0.18, 0.27, 0.36, 0.43)):
        cyl(f"Band{i}", 0.0455 - i * 0.002, 0.018, (0, 0, z), mark, verts=10, r2=0.0445 - i * 0.002)
    cyl("BranchA", 0.02, 0.18, (-0.08, 0.01, 0.42), bark, r2=0.012, verts=8, rot=(0, rnd(-36), 0))
    cyl("BranchB", 0.018, 0.17, (0.085, -0.01, 0.44), bark, r2=0.011, verts=8, rot=(0, rnd(38), 0))
    ico("CrownA", 0.155, (0, 0, 0.60), leaf, sub=2, scale=(1.0, 1.0, 1.02))
    ico("CrownL", 0.115, (-0.115, 0.03, 0.51), leaf_d, sub=2, scale=(1.0, 0.95, 0.95))
    ico("CrownR", 0.11, (0.12, -0.02, 0.53), leaf_d, sub=2, scale=(1.0, 0.95, 0.95))
    ico("CrownTop", 0.095, (0.01, 0.04, 0.735), leaf_l, sub=2, scale=(1.0, 1.0, 0.9))
    for i in range(6):
        a = i * 1.05
        ico(f"Fallen{i}", 0.03, (math.cos(a) * 0.24, math.sin(a) * 0.24, 0.012), leaf if i % 2 else leaf_l, sub=1, scale=(1.0, 0.65, 0.22))
    mesh = join_all("TreeBirchMesh")
    done("tree-birch", mesh)


def build_bush():
    reset_scene()
    leaf = mat_pbr("BushLeaf", "#63ab52", roughness=0.78)
    leaf_d = mat_pbr("BushLeafDark", "#458847", roughness=0.8)
    leaf_l = mat_pbr("BushLeafLight", "#8cc65c", roughness=0.74)
    pink = mat_pbr("BushBlossom", "#f58fb0", roughness=0.65)
    yellow = mat_pbr("BushBud", "#ffd35c", roughness=0.65)
    ico("MoundA", 0.185, (0, 0, 0.135), leaf, sub=2, scale=(1.15, 1.0, 0.82))
    ico("MoundB", 0.14, (-0.155, 0.03, 0.105), leaf_d, sub=2, scale=(1.0, 1.0, 0.84))
    ico("MoundC", 0.13, (0.16, -0.02, 0.10), leaf, sub=2, scale=(1.0, 1.0, 0.84))
    ico("MoundTop", 0.10, (0.04, 0.06, 0.235), leaf_l, sub=2, scale=(1.0, 1.0, 0.7))
    for i, (x, y, z) in enumerate(((0.10, -0.15, 0.16), (-0.17, -0.06, 0.14), (0.02, 0.13, 0.26), (0.19, 0.09, 0.15), (-0.08, 0.10, 0.24))):
        ico(f"Bloom{i}", 0.028, (x, y, z), pink if i % 2 == 0 else yellow, sub=1)
    mesh = join_all("BushMesh")
    done("bush", mesh)


def build_flowers():
    reset_scene()
    soil = mat_pbr("FlowerSoil", "#6f4f36", roughness=0.9)
    leaf = mat_pbr("FlowerLeaf", "#5da34f", roughness=0.76)
    leaf_l = mat_pbr("FlowerLeafLight", "#86c25e", roughness=0.74)
    stem = mat_pbr("FlowerStem", "#4f8f47", roughness=0.74)
    colors = ["#f58fb0", "#ffd35c", "#fff7ea", "#ff8a6b", "#b48fe0", "#7fb8ff", "#ff9fc4"]
    centers = ["#fff3b0", "#f5a742", "#ffd35c", "#ffe27a", "#fff3dc", "#fff3dc", "#ffe27a"]
    # 低矮土台 + 放射状宽叶
    cyl("Soil", 0.27, 0.035, (0, 0, 0.0175), soil, verts=18, bevel=0.012)
    for i in range(7):
        a = i * (2 * math.pi / 7) + 0.25
        sphere(f"Leaf{i}", 0.10, (math.cos(a) * 0.16, math.sin(a) * 0.16, 0.055), leaf if i % 2 == 0 else leaf_l, seg=10, rings=6, scale=(1.25, 0.55, 0.30), rot=(0, 0.28, a))
    # 7 株花：高低错落
    specs = [(0.0, 0.0, 0.33, 0), (-0.15, 0.09, 0.25, 1), (0.14, 0.10, 0.27, 3), (0.16, -0.09, 0.22, 4), (-0.12, -0.12, 0.24, 5), (-0.02, 0.17, 0.20, 6), (0.02, -0.18, 0.19, 2)]
    for i, (x, y, h, ci) in enumerate(specs):
        col = mat_pbr(f"Bloom{i}", colors[ci], roughness=0.6)
        ctr = mat_pbr(f"BloomC{i}", centers[ci], roughness=0.55, emit=centers[ci], emit_strength=0.15)
        cyl(f"Stem{i}", 0.009, h, (x, y, h / 2 + 0.02), stem, verts=6, bevel=0.0)
        # 花头：5 瓣小球 + 花心
        for p in range(5):
            pa = p * (2 * math.pi / 5) + i * 0.4
            ico(f"Petal{i}_{p}", 0.034, (x + math.cos(pa) * 0.038, y + math.sin(pa) * 0.038, h + 0.024), col, sub=1, scale=(1.0, 1.0, 0.55))
        ico(f"Heart{i}", 0.026, (x, y, h + 0.038), ctr, sub=1, scale=(1.0, 1.0, 0.6))
    # 两朵花苞
    for i, (x, y, h) in enumerate(((0.20, 0.03, 0.14), (-0.20, -0.04, 0.15))):
        cyl(f"BudStem{i}", 0.008, h, (x, y, h / 2 + 0.02), stem, verts=6)
        ico(f"Bud{i}", 0.03, (x, y, h + 0.025), mat_pbr(f"BudCol{i}", "#f7b3cb", roughness=0.65), sub=1, scale=(0.8, 0.8, 1.2))
    mesh = join_all("FlowersMesh")
    done("flowers", mesh)


def build_reeds():
    reset_scene()
    stem = mat_pbr("ReedStem", "#6f9f5c", roughness=0.74)
    leaf = mat_pbr("ReedLeaf", "#5a9451", roughness=0.72)
    leaf_l = mat_pbr("ReedLeafLight", "#7fb768", roughness=0.7)
    cattail = mat_pbr("Cattail", "#6b4a2f", roughness=0.82)
    foam = mat_pbr("ReedFoam", "#e3f8fc", roughness=0.45, emit="#c2f2fb", emit_strength=0.22)
    torus("Ripple", 0.175, 0.024, (0, 0, 0.012), foam, mseg=18, nseg=6)
    # 香蒲：5 根高低不同，略微倾斜
    stalks = [(-0.10, 0.05, 0.54, -6, 4), (0.02, 0.09, 0.62, 2, 5), (0.11, -0.02, 0.50, 7, -3), (-0.03, -0.10, 0.56, -3, -6), (0.14, 0.10, 0.42, 9, 6)]
    for i, (x, y, h, tx, ty) in enumerate(stalks):
        cyl(f"Stalk{i}", 0.013, h, (x, y, h / 2), stem, verts=6, rot=(rnd(tx), rnd(ty), 0), r2=0.009)
        # 蒲棒（顶端棕色圆柱）
        topx = x + math.sin(rnd(ty)) * h * 0.5
        topy = y - math.sin(rnd(tx)) * h * 0.5
        cyl(f"Head{i}", 0.026, 0.115, (topx, topy, h - 0.035), cattail, verts=8, rot=(rnd(tx), rnd(ty), 0), bevel=0.008)
        cyl(f"Tip{i}", 0.008, 0.05, (topx + math.sin(rnd(ty)) * 0.06, topy, h + 0.045), stem, verts=6, r2=0.003)
    # 细长叶片（扁椭球，交叉斜出）
    for i, (x, y, h, a, tilt) in enumerate(((-0.14, 0.0, 0.46, 40, 16), (0.12, 0.08, 0.50, 110, 20), (0.04, -0.13, 0.44, 210, 18), (-0.06, 0.14, 0.40, 320, 14), (0.17, -0.09, 0.36, 150, 22))):
        sphere(f"Blade{i}", 0.14, (x + math.cos(rnd(a)) * 0.06, y + math.sin(rnd(a)) * 0.06, h * 0.55), leaf if i % 2 == 0 else leaf_l, seg=10, rings=6, scale=(0.30, 0.10, 2.0), rot=(0, rnd(tilt), rnd(a)))
    mesh = join_all("ReedsMesh")
    done("reeds", mesh)


# =====================================================================
# 装饰 8
# =====================================================================
def build_dock():
    reset_scene()
    wood = mat_textured("DockWood", "tex-diorama-wood.jpg", roughness=0.62)
    wood_d = mat_pbr("DockPost", "#7c5230", roughness=0.66)
    rope = mat_pbr("DockRope", "#d8c39a", roughness=0.85)
    coral = mat_pbr("DockFloat", "#e8705a", roughness=0.5)
    white = mat_pbr("DockWhite", "#fbf7ec", roughness=0.55)
    # 5 块甲板木板（沿 y 走，板缝清晰），桥面略高于水面
    for i in range(5):
        x = -0.34 + i * 0.17
        box(f"Plank{i}", (0.156, 0.36, 0.052), (x, 0.0, 0.078), wood, bevel=0.014)
    # 两侧纵梁
    for sy in (-1, 1):
        box("Beam", (0.86, 0.055, 0.06), (0, sy * 0.155, 0.045), wood_d, bevel=0.012)
    # 四根木桩 + 桩帽 + 缆绳
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl("Post", 0.038, 0.42, (sx * 0.37, sy * 0.155, -0.06), wood_d, verts=10, bevel=0.012)
            ico("PostCap", 0.046, (sx * 0.37, sy * 0.155, 0.155), wood, sub=1, scale=(1, 1, 0.65))
    for sy in (-1, 1):
        cyl("Rope", 0.013, 0.72, (0, sy * 0.155, 0.118), rope, rot=RY, verts=6)
    # 桥头救生圈（珊瑚色圆环 + 白带）+ 系船柱
    torus("LifeRing", 0.062, 0.024, (0.37, -0.155, 0.20), coral, rot=RX, mseg=16, nseg=6)
    box("RingBand", (0.03, 0.052, 0.032), (0.37, -0.155, 0.20), white, bevel=0.006)
    cyl("Bollard", 0.03, 0.11, (-0.36, 0.155, 0.145), wood_d, verts=10, bevel=0.012)
    # 角落一只小木桶
    cyl("Barrel", 0.05, 0.095, (-0.22, -0.06, 0.15), wood, verts=12, r2=0.055, bevel=0.01)
    torus("BarrelBand", 0.053, 0.008, (-0.22, -0.06, 0.175), wood_d, mseg=14)
    mesh = join_all("DockMesh")
    done("dock", mesh)


def build_boat():
    reset_scene()
    hull_c = mat_pbr("HullCoral", "#d9604c", roughness=0.45, coat=0.3)
    hull_w = mat_pbr("HullWhite", "#fbf7ec", roughness=0.42, coat=0.35)
    wood = mat_pbr("BoatWood", "#b07a4a", roughness=0.58)
    wood_d = mat_pbr("BoatMast", "#7c5230", roughness=0.6)
    sail = mat_pbr("SailCloth", "#fff8ea", roughness=0.72, emit="#fff2d8", emit_strength=0.06)
    stripe = mat_pbr("SailStripe", "#e8705a", roughness=0.6)
    glass = mat_pbr("CabinGlass", "#ffe6a6", roughness=0.2, emit="#ffb85c", emit_strength=2.2)
    # 船体：下珊瑚色 + 上白色（吃水线分色），船头朝 +x
    sphere("HullLow", 0.22, (0, 0, 0.015), hull_c, seg=16, rings=8, scale=(1.42, 0.62, 0.40))
    sphere("HullTop", 0.22, (0, 0, 0.075), hull_w, seg=16, rings=8, scale=(1.42, 0.62, 0.34))
    box("Deck", (0.46, 0.16, 0.035), (-0.02, 0, 0.115), wood, bevel=0.012)
    # 船尾小舱 + 暖光窗
    box("Cabin", (0.15, 0.135, 0.11), (-0.18, 0, 0.17), hull_w, bevel=0.022)
    box("CabinWin", (0.08, 0.03, 0.045), (-0.18, -0.07, 0.185), glass, bevel=0.008)
    box("CabinRoof", (0.185, 0.165, 0.028), (-0.18, 0, 0.238), hull_c, bevel=0.01)
    # 桅杆 + 主帆 + 前帆 + 小旗
    mx = 0.06
    cyl("Mast", 0.018, 0.64, (mx, 0, 0.42), wood_d, verts=8, bevel=0.004)
    ico("MastTop", 0.024, (mx, 0, 0.75), mat_pbr("BoatBrass", "#e2ac4e", metallic=0.85, roughness=0.26), sub=1)
    # 三角主帆：三棱柱竖立在 xz 平面（Euler XYZ: Rx90 再 Ry-90 → 顶点朝上）
    cyl("MainSail", 0.255, 0.018, (mx, 0.0, 0.475), sail, rot=(math.pi / 2, -math.pi / 2, 0), verts=3, smooth=False, bevel=0.004)
    cyl("JibSail", 0.155, 0.016, (mx + 0.185, -0.022, 0.435), sail, rot=(math.pi / 2, -math.pi / 2, 0), verts=3, smooth=False, bevel=0.004)
    # 主帆珊瑚色横条（贴在帆面前侧的一道薄板）
    box("SailStripeA", (0.20, 0.022, 0.032), (mx + 0.045, -0.012, 0.36), stripe, bevel=0.006)
    box("SailStripeB", (0.085, 0.022, 0.028), (mx + 0.015, -0.012, 0.56), stripe, bevel=0.006)
    # 桅顶小旗
    box("Flag", (0.085, 0.014, 0.045), (mx + 0.055, 0, 0.755), stripe, bevel=0.006)
    # 船头灯
    ico("BowLamp", 0.028, (0.292, 0, 0.125), mat_pbr("BoatLamp", "#ffe6a6", roughness=0.2, emit="#ffcf7a", emit_strength=2.6), sub=1)
    mesh = join_all("BoatMesh")
    done("boat", mesh)



def build_rock_s():
    reset_scene()
    rock = mat_pbr("ReefRock", "#6f808c", roughness=0.72)
    rock_l = mat_pbr("ReefRockLight", "#93a3ad", roughness=0.68)
    foam = mat_pbr("ReefFoam", "#e9fbff", roughness=0.42, emit="#c9f5ff", emit_strength=0.3)
    torus("Foam", 0.245, 0.034, (0, 0, 0.018), foam, mseg=20, nseg=6)
    ico("RockA", 0.175, (-0.04, 0.02, 0.085), rock, sub=2, scale=(1.15, 0.95, 0.78), rot=(0, 0, 0.3))
    ico("RockB", 0.115, (0.15, -0.08, 0.05), rock_l, sub=2, scale=(1.0, 0.9, 0.72), rot=(0.2, 0, 0.9))
    ico("RockC", 0.085, (-0.15, -0.10, 0.035), rock_l, sub=1, scale=(1.1, 0.85, 0.7))
    ico("FoamBitA", 0.07, (0.02, -0.24, 0.025), foam, sub=1, scale=(1.3, 0.6, 0.28))
    ico("FoamBitB", 0.06, (-0.24, 0.08, 0.025), foam, sub=1, scale=(1.2, 0.6, 0.28))
    mesh = join_all("RockSmallMesh")
    done("rock-s", mesh)


def build_rock_l():
    reset_scene()
    rock = mat_pbr("BoulderGrey", "#9aa19f", roughness=0.78)
    rock_d = mat_pbr("BoulderDark", "#7c8484", roughness=0.8)
    rock_l = mat_pbr("BoulderLight", "#b7bcb5", roughness=0.74)
    moss = mat_pbr("BoulderMoss", "#7fb35a", roughness=0.82)
    flower = mat_pbr("BoulderFlower", "#fff7ea", roughness=0.65)
    ico("Big", 0.275, (0, 0.01, 0.155), rock, sub=2, scale=(1.12, 0.98, 0.86), rot=(0.1, 0.05, 0.4))
    ico("Side", 0.155, (0.245, -0.06, 0.085), rock_d, sub=2, scale=(1.0, 0.92, 0.78), rot=(0, 0.2, 1.1))
    ico("SideL", 0.12, (-0.235, 0.07, 0.065), rock_l, sub=1, scale=(1.0, 0.9, 0.75))
    ico("Small", 0.085, (-0.10, -0.20, 0.05), rock_d, sub=1, scale=(1.1, 0.9, 0.72))
    # 顶部青苔毯 + 小野花
    ico("MossCap", 0.175, (-0.035, 0.045, 0.385), moss, sub=2, scale=(1.15, 1.0, 0.30), rot=(0, 0.04, 0.2))
    ico("MossDrape", 0.10, (0.14, 0.05, 0.30), moss, sub=1, scale=(1.0, 0.85, 0.34), rot=(0, 0, 0.1))
    for i, (x, y, z) in enumerate(((-0.09, 0.03, 0.44), (0.03, 0.10, 0.45), (0.10, -0.02, 0.42))):
        ico(f"Flower{i}", 0.026, (x, y, z), flower, sub=1)
    mesh = join_all("RockLargeMesh")
    done("rock-l", mesh)


def build_fence():
    reset_scene()
    white = mat_pbr("FenceWhite", "#f9f4e8", roughness=0.55, coat=0.15)
    cream = mat_pbr("FenceCream", "#e9dcc0", roughness=0.6)
    wood_d = mat_pbr("FenceBase", "#8a6440", roughness=0.7)
    # 两根立柱 + 柱帽球
    for sx in (-1, 1):
        box("Post", (0.062, 0.062, 0.36), (sx * 0.38, 0, 0.18), white, bevel=0.014)
        ico("PostCap", 0.048, (sx * 0.38, 0, 0.385), cream, sub=1)
    # 两根横档
    for z in (0.135, 0.27):
        box("Rail", (0.80, 0.038, 0.062), (0, 0.03, z), cream, bevel=0.01)
    # 6 根尖头栅栏板（中间带小尖顶）
    for i in range(6):
        x = -0.275 + i * 0.11
        box("Picket", (0.062, 0.032, 0.28), (x, -0.012, 0.165), white, bevel=0.012)
        cyl("PicketTip", 0.045, 0.055, (x, -0.012, 0.325), white, rot=(0, 0, rnd(45)), verts=4, r2=0.004, smooth=False)
    # 底部窄踏板，防悬空感
    box("Sill", (0.84, 0.075, 0.028), (0, 0, 0.014), wood_d, bevel=0.008)
    mesh = join_all("FenceMesh")
    done("fence", mesh)


def build_bench():
    reset_scene()
    wood = mat_pbr("BenchWood", "#c68c56", roughness=0.55, coat=0.2)
    wood_d = mat_pbr("BenchWoodDark", "#9c6a3c", roughness=0.6)
    iron = mat_pbr("BenchIron", "#3e4a54", metallic=0.45, roughness=0.45)
    # 座面 3 条木板（朝 -y 为正面）
    for i in range(3):
        box(f"Seat{i}", (0.76, 0.062, 0.032), (0, -0.075 + i * 0.075, 0.225), wood if i % 2 == 0 else wood_d, bevel=0.012)
    # 靠背 2 条木板（略后仰）
    for i in range(2):
        box(f"Back{i}", (0.76, 0.032, 0.072), (0, 0.155 + i * 0.018, 0.345 + i * 0.095), wood if i == 0 else wood_d, rot=(rnd(-12), 0, 0), bevel=0.012)
    # 铁艺椅脚与扶手（左右各一榀）
    for sx in (-1, 1):
        x = sx * 0.355
        box("FrontLeg", (0.036, 0.04, 0.215), (x, -0.105, 0.108), iron, bevel=0.008)
        box("BackLeg", (0.036, 0.04, 0.46), (x, 0.17, 0.235), iron, rot=(rnd(-10), 0, 0), bevel=0.008)
        box("SeatRail", (0.036, 0.30, 0.036), (x, 0.02, 0.205), iron, bevel=0.008)
        box("ArmRest", (0.045, 0.26, 0.03), (x, 0.015, 0.325), iron, bevel=0.01)
        box("ArmPost", (0.03, 0.032, 0.115), (x, -0.095, 0.27), iron, bevel=0.006)
    mesh = join_all("BenchMesh")
    done("bench", mesh)


def build_lamp():
    reset_scene()
    iron = mat_pbr("LampIron", "#3a444d", metallic=0.5, roughness=0.42)
    iron_l = mat_pbr("LampIronLight", "#55636e", metallic=0.45, roughness=0.45)
    brass = mat_pbr("LampBrass", "#e2ac4e", metallic=0.85, roughness=0.26)
    glass = mat_pbr("LampGlass", "#fff0b8", roughness=0.12, emit="#ffcf70", emit_strength=3.0)
    # 基座 + 灯杆（下粗上细）
    cyl("Foot", 0.085, 0.055, (0, 0, 0.0275), iron, verts=14, bevel=0.016)
    cyl("Collar", 0.058, 0.05, (0, 0, 0.075), iron_l, verts=14, r2=0.04, bevel=0.01)
    cyl("Pole", 0.032, 0.55, (0, 0, 0.36), iron, r2=0.022, verts=12)
    torus("RingA", 0.036, 0.012, (0, 0, 0.24), brass, mseg=14)
    torus("RingB", 0.032, 0.011, (0, 0, 0.50), brass, mseg=14)
    # 卷曲灯臂装饰
    torus("Bracket", 0.045, 0.011, (0.055, 0, 0.585), iron, rot=RX, mseg=14)
    # 灯笼：玻璃芯 + 四角铁框 + 四坡小顶 + 顶珠
    box("Glass", (0.105, 0.105, 0.15), (0, 0, 0.685), glass, bevel=0.018)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box("Corner", (0.02, 0.02, 0.165), (sx * 0.056, sy * 0.056, 0.685), iron, bevel=0.006)
    box("LampBase", (0.135, 0.135, 0.026), (0, 0, 0.612), iron, bevel=0.008)
    cyl("Hat", 0.115, 0.095, (0, 0, 0.80), iron_l, rot=(0, 0, rnd(45)), r2=0.018, verts=4, smooth=False, bevel=0.014)
    ico("Top", 0.028, (0, 0, 0.858), brass, sub=1)
    mesh = join_all("LampMesh")
    done("lamp", mesh)


def build_well():
    reset_scene()
    M = shared_building_mats()
    stone_t = mat_textured("WellStone", "tex-diorama-stone.jpg", roughness=0.74)
    rim = mat_pbr("WellRim", "#e3dac6", roughness=0.62)
    water = mat_pbr("WellWater", "#2f7d8c", roughness=0.08, coat=0.6, emit="#3fb0c4", emit_strength=0.25)
    wood_d = mat_pbr("WellWoodDark", "#7c5230", roughness=0.62)
    wood = mat_pbr("WellWood", "#b07a4a", roughness=0.58)
    iron = mat_pbr("WellCrank", "#46525c", metallic=0.5, roughness=0.42)
    rope = mat_pbr("WellRope", "#d8c39a", roughness=0.85)
    # 石井圈 + 水面 + 井沿
    cyl("Ring", 0.215, 0.24, (0, 0, 0.12), stone_t, verts=18, bevel=0.025)
    cyl("Water", 0.155, 0.03, (0, 0, 0.222), water, verts=16)
    torus("Rim", 0.19, 0.03, (0, 0, 0.245), rim, mseg=20)
    # 两根木立柱 + 横轴 + 摇把
    for sx in (-1, 1):
        box("Post", (0.05, 0.05, 0.50), (sx * 0.185, 0, 0.42), wood_d, bevel=0.014)
        ico("PostCap", 0.034, (sx * 0.185, 0, 0.675), wood_d, sub=1)
    cyl("Axle", 0.026, 0.46, (0, 0, 0.52), wood, rot=RY, verts=10, bevel=0.006)
    cyl("CrankArm", 0.014, 0.11, (0.235, 0.0, 0.465), iron, verts=8)
    cyl("CrankKnob", 0.022, 0.07, (0.235, -0.055, 0.425), wood_d, rot=RX, verts=10)
    # 绳索 + 木桶（悬在井口上方）
    cyl("Rope", 0.012, 0.20, (0, 0, 0.415), rope, verts=6)
    cyl("Bucket", 0.055, 0.10, (0, 0, 0.275), wood, verts=12, r2=0.062, bevel=0.012)
    torus("BucketBand", 0.059, 0.009, (0, 0, 0.30), iron, mseg=14)
    torus("BucketHandle", 0.055, 0.009, (0, 0, 0.33), iron, rot=RX, mseg=14)
    # 双坡珊瑚瓦小屋顶（脊线沿 y）
    for sx in (-1, 1):
        box("RoofSlope", (0.215, 0.34, 0.035), (sx * 0.088, 0, 0.72), M["roof"], rot=(0, sx * rnd(-34), 0), bevel=0.012)
    cyl("RidgeBeam", 0.022, 0.37, (0, 0, 0.775), wood_d, rot=RX, verts=8)
    # 井边小花
    for i, (x, y, col) in enumerate(((-0.20, -0.17, M["blossom_pink"]), (0.22, -0.14, M["blossom_yel"]), (0.18, 0.19, M["blossom_wht"]))):
        ico(f"Bloom{i}", 0.026, (x, y, 0.022), col, sub=1)
    mesh = join_all("WellMesh")
    done("well", mesh)


BUILDERS = {
    # 地形 6
    "base-island": build_base_island, "tile-grass": build_tile_grass, "tile-sand": build_tile_sand,
    "tile-water": build_tile_water, "tile-rock": build_tile_rock, "tile-path": build_tile_path,
    # 建筑 8
    "house-cottage": build_house_cottage, "house-cabin": build_house_cabin, "windmill": build_windmill,
    "lighthouse": build_lighthouse, "tower-stone": build_tower_stone, "chapel": build_chapel,
    "cafe": build_cafe, "barn": build_barn,
    # 植被 8
    "tree-pine": build_tree_pine, "tree-oak": build_tree_oak, "tree-sakura": build_tree_sakura,
    "tree-palm": build_tree_palm, "tree-birch": build_tree_birch, "bush": build_bush,
    "flowers": build_flowers, "reeds": build_reeds,
    # 装饰 8
    "dock": build_dock, "boat": build_boat, "rock-s": build_rock_s, "rock-l": build_rock_l,
    "fence": build_fence, "bench": build_bench, "lamp": build_lamp, "well": build_well,
}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    names = ONLY or list(BUILDERS.keys())
    built = []
    for name in names:
        if name not in BUILDERS:
            raise SystemExit(f"unknown model: {name}")
        BUILDERS[name]()
        bpy.context.scene.name = f"dio_{name}"
        path = os.path.join(OUT_DIR, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        built.append({"name": name, "bytes": os.path.getsize(path)})
        print(f"[dio-blender] built {name} ({os.path.getsize(path)} B)")
    print("[dio-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()