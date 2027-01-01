#!/usr/bin/env python3
"""cube-turn（方块转面 / Cube Turn · 旗舰 09 · 0.15.0）原创资产：Blender 5.3 程序化建模。
模型清单（10 个 GLB）：
  核心 2：cubie（0.94³ 倒角方块主体）、sticker（0.76×0.76×0.05 圆角贴纸片，+Z 朝外）
  展台 3：plinth-gold（金色三层圆台）、plinth-wood（木作方台 + 短脚 + 黄铜包角）、plinth-crystal（六边形冰晶台 + 环绕水晶柱）
  装饰 4：crown（金色小王冠）、sprout（木台小树苗）、crystal-a（高水晶簇）、crystal-b（矮水晶簇）
  特效 1：ring（提示光环，环面朝 +Z）
坐标约定：Blender (x, y, z=up)，z=0 为地面；正面朝 -y（导出到 three.js 为 +Z）。
用法：blender -b --factory-startup --python build_assets.py -- --out-dir <dir> [--only a,b]
"""
import argparse
import json
import math
import os
import sys

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
TEX_DIR = os.path.join(ROOT, "apps", "cube-turn", "public", "assets", "textures")
ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PARSER = argparse.ArgumentParser()
PARSER.add_argument("--out-dir", required=True)
PARSER.add_argument("--only", default="")
ARGS = PARSER.parse_args(ARGV)
OUT_DIR = ARGS.out_dir
ONLY = [s for s in ARGS.only.split(",") if s]

RX = (math.pi / 2, 0, 0)
RY = (0, math.pi / 2, 0)


def rnd(deg):
    return math.radians(deg)


def hex_lin(h):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return tuple(((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (r, g, b))


def mat_pbr(name, base, metallic=0.0, roughness=0.55, emit=None, emit_strength=0.0, coat=0.0):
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
    return m


def mat_textured(name, filename, roughness=0.6, metallic=0.0, emit_strength=0.0, tint=None):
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
        if tint:
            mix = nt.nodes.new("ShaderNodeMixRGB")
            mix.blend_type = "MULTIPLY"
            mix.inputs["Fac"].default_value = 1.0
            mix.inputs["Color2"].default_value = (*hex_lin(tint), 1.0)
            nt.links.new(tex.outputs["Color"], mix.inputs["Color1"])
            nt.links.new(mix.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        # 0.15.0 画质攻坚：若存在同源派生的切线空间法线贴图（<name>-normal.jpg），经 Normal Map 节点接入 Principled Normal，
        # glTF 导出时成为 normalTexture（three.js MeshStandardMaterial 自动启用微表面高光细节）。
        normal_path = os.path.join(TEX_DIR, os.path.splitext(filename)[0] + "-normal.jpg")
        if os.path.exists(normal_path):
            ntex = nt.nodes.new("ShaderNodeTexImage")
            ntex.image = bpy.data.images.load(normal_path, check_existing=True)
            try:
                ntex.image.colorspace_settings.name = "Non-Color"
            except Exception:  # noqa: BLE001
                pass
            ntex.interpolation = "Linear"
            nmap = nt.nodes.new("ShaderNodeNormalMap")
            nmap.inputs["Strength"].default_value = 1.0
            nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
            nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
        if emit_strength > 0.0:
            for key in ("Emission Color", "Emission"):
                if key in bsdf.inputs:
                    nt.links.new(tex.outputs["Color"], bsdf.inputs[key])
                    break
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emit_strength
    else:
        print(f"[ct-blender:warn] missing texture {filename}; fallback flat color")
        bsdf.inputs["Base Color"].default_value = (*hex_lin(tint or "#b89860"), 1.0)
    return m


def _activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def _finish(obj, name, mat, smooth=False, bevel=0.0, segments=2):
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
        mod.segments = segments
        mod.limit_method = "ANGLE"
        _activate(obj)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.0, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.scale = size
    o.rotation_euler = rot
    return _finish(o, name, mat, bevel=bevel, segments=segments)


def cyl(name, r, depth, loc, mat, rot=(0, 0, 0), verts=24, r2=None, smooth=True, bevel=0.0, segments=2):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=(r if r2 is None else r2), depth=depth, location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, mat, smooth=smooth, bevel=bevel, segments=segments)


def ico(name, r, loc, mat, sub=1, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc)
    o = bpy.context.active_object
    o.scale = scale
    return _finish(o, name, mat, smooth=True)


def torus(name, major, minor, loc, mat, rot=(0, 0, 0), mseg=28, nseg=8):
    bpy.ops.mesh.primitive_torus_add(major_segments=mseg, minor_segments=nseg, major_radius=major, minor_radius=minor, location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, mat, smooth=True)


def join_all(name):
    objs = [o for o in list(bpy.context.scene.objects) if o.type == "MESH"]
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


def done(name, mesh=None):
    tris = 0
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
    print(f"[ct-blender:build] {name} tris~{tris} objects={len(bpy.context.scene.objects)}")


# =====================================================================
# 核心 2：cubie / sticker
# =====================================================================
def build_cubie():
    reset_scene()
    body = mat_pbr("CubieBody", "#d9d4c8", metallic=0.15, roughness=0.36, coat=0.35)
    # 0.94³ 倒角方块主体（三段倒角，近似圆角）
    box("CubieBox", (0.94, 0.94, 0.94), (0, 0, 0), body, bevel=0.085, segments=3)
    mesh = join_all("CubieMesh")
    done("cubie", mesh)


def build_sticker():
    reset_scene()
    m = mat_pbr("StickerFace", "#f4f1e8", roughness=0.42, coat=0.25)
    # 0.76×0.76×0.05 圆角贴纸片（倒角在平面内形成圆角；正面朝 -y → three +Z）
    box("StickerTile", (0.76, 0.05, 0.76), (0, 0, 0), m, bevel=0.07, segments=3)
    mesh = join_all("StickerMesh")
    done("sticker", mesh)


# =====================================================================
# 展台 3：plinth-gold / plinth-wood / plinth-crystal
# =====================================================================
PLINTH_TOP = 0.48


def build_plinth_gold():
    reset_scene()
    gold = mat_textured("GoldFiligree", "tex-cube-gold.jpg", roughness=0.3, metallic=0.85)
    gold_d = mat_pbr("GoldDeep", "#8a6420", metallic=0.88, roughness=0.34)
    gold_b = mat_pbr("GoldBright", "#f1c35e", metallic=0.92, roughness=0.2)
    # 三层圆台：底 2.7 → 中 2.42 → 顶 2.14，总高 0.48
    cyl("BasePlate", 2.7, 0.20, (0, 0, 0.10), gold, verts=48, bevel=0.045)
    cyl("MidStep", 2.42, 0.16, (0, 0, 0.27), gold_d, verts=48, bevel=0.04)
    cyl("TopPlate", 2.14, 0.14, (0, 0, 0.41), gold, verts=48, bevel=0.035)
    torus("TopRing", 2.1, 0.055, (0, 0, 0.475), gold_b, mseg=56, nseg=8)
    torus("BaseRing", 2.66, 0.05, (0, 0, 0.05), gold_b, mseg=56, nseg=8)
    # 外圈 12 颗铆钉球 + 4 个兽首脚座（简化为短柱 + 球）
    for i in range(12):
        a = i * math.pi / 6
        ico(f"Stud{i}", 0.075, (math.cos(a) * 2.56, math.sin(a) * 2.56, 0.205), gold_b, sub=1)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        cyl(f"Foot{i}", 0.24, 0.10, (math.cos(a) * 2.5, math.sin(a) * 2.5, 0.05), gold_d, verts=14, bevel=0.03)
    mesh = join_all("PlinthGoldMesh")
    done("plinth-gold", mesh)


def build_plinth_wood():
    reset_scene()
    wood = mat_textured("WoodGrain", "tex-cube-wood.jpg", roughness=0.46)
    wood_d = mat_pbr("WalnutDark", "#3d2414", roughness=0.5)
    brass = mat_pbr("BrassCorner", "#e2ac4e", metallic=0.85, roughness=0.26)
    # 两层倒角方台 + 四角短脚 + 黄铜包角
    box("LowerBoard", (4.5, 4.5, 0.20), (0, 0, 0.34), wood_d, bevel=0.06, segments=2)
    box("TopBoard", (4.2, 4.2, 0.20), (0, 0, 0.44), wood, bevel=0.065, segments=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl(f"Leg{sx}{sy}", 0.22, 0.26, (sx * 1.82, sy * 1.82, 0.13), wood_d, verts=16, r2=0.26, bevel=0.03)
            box(f"Corner{sx}{sy}h", (0.34, 0.34, 0.26), (sx * 2.16, sy * 2.16, 0.34), brass, bevel=0.05, segments=2)
            ico(f"CornerStud{sx}{sy}", 0.075, (sx * 2.16, sy * 2.16, 0.475), brass, sub=1)
    # 顶面内嵌细铜线框（四条）
    for s in (-1, 1):
        box(f"LineA{s}", (3.9, 0.05, 0.028), (0, s * 1.78, 0.545), brass, bevel=0.008)
        box(f"LineB{s}", (0.05, 3.9, 0.028), (s * 1.78, 0, 0.545), brass, bevel=0.008)
    mesh = join_all("PlinthWoodMesh")
    done("plinth-wood", mesh)


def build_plinth_crystal():
    reset_scene()
    cry = mat_textured("CrystalFacet", "tex-cube-crystal.jpg", roughness=0.14, metallic=0.15, emit_strength=0.28)
    ice = mat_pbr("IceDeep", "#22405e", roughness=0.22, metallic=0.2)
    ice_b = mat_pbr("IceBright", "#bfe6ff", roughness=0.1, emit="#8fd4ff", emit_strength=0.3)
    # 六边形冰台（底 2.72 → 顶 2.16）
    cyl("HexBase", 2.72, 0.24, (0, 0, 0.12), ice, verts=6, smooth=False, bevel=0.05)
    cyl("HexTop", 2.16, 0.24, (0, 0, 0.36), cry, verts=6, smooth=False, bevel=0.045)
    torus("IceRing", 2.1, 0.06, (0, 0, 0.48), ice_b, mseg=42, nseg=8)
    # 六角各一丛小水晶簇（向外倾斜）
    for i in range(6):
        a = i * math.pi / 3
        cx, cy = math.cos(a) * 2.42, math.sin(a) * 2.42
        for j, (r, h, tilt) in enumerate(((0.16, 0.62, 0.34), (0.11, 0.42, 0.52), (0.09, 0.32, 0.12))):
            off = (j - 1) * 0.16
            px = cx + math.cos(a + 1.57) * off
            py = cy + math.sin(a + 1.57) * off
            cyl(f"Shard{i}_{j}", r, h, (px, py, 0.26 + h * 0.42), cry if j == 0 else ice_b, verts=6, r2=0.012, smooth=False,
                rot=(math.sin(a) * tilt, -math.cos(a) * tilt, 0))
    mesh = join_all("PlinthCrystalMesh")
    done("plinth-crystal", mesh)


# =====================================================================
# 装饰 4：crown / sprout / crystal-a / crystal-b
# =====================================================================
def build_crown():
    reset_scene()
    gold_b = mat_pbr("CrownGold", "#f4c964", metallic=0.93, roughness=0.18)
    gem_r = mat_pbr("CrownRuby", "#e2384a", roughness=0.08, emit="#ff3b52", emit_strength=0.4)
    gem_b = mat_pbr("CrownSapphire", "#3f7bff", roughness=0.08, emit="#3f7bff", emit_strength=0.4)
    torus("Band", 0.30, 0.055, (0, 0, 0.12), gold_b, mseg=30, nseg=10)
    # 冠身：6 个尖角 + 宝珠
    for i in range(6):
        a = i * math.pi / 3
        cx, cy = math.cos(a) * 0.28, math.sin(a) * 0.28
        cyl(f"Spike{i}", 0.085, 0.34, (cx, cy, 0.33), gold_b, verts=8, r2=0.015, smooth=False)
        ico(f"Pearl{i}", 0.062, (cx * 1.06, cy * 1.06, 0.52), gem_r if i % 2 == 0 else gem_b, sub=1)
    ico("CenterJewel", 0.075, (0, -0.35, 0.14), gem_b, sub=2)
    mesh = join_all("CrownMesh")
    done("crown", mesh)


def build_sprout():
    reset_scene()
    pot = mat_pbr("SproutPot", "#8a5532", roughness=0.72)
    soil = mat_pbr("SproutSoil", "#3a2a1e", roughness=0.9)
    stem = mat_pbr("SproutStem", "#5a7a3a", roughness=0.7)
    leaf = mat_pbr("SproutLeaf", "#5fc060", roughness=0.55, coat=0.2)
    leaf_b = mat_pbr("SproutLeafLight", "#93dd6b", roughness=0.55)
    # 圆润陶盆 + 土面 + 弯曲小树干 + 五片叶 + 三颗小果
    cyl("Pot", 0.34, 0.36, (0, 0, 0.18), pot, verts=20, r2=0.42, bevel=0.05)
    torus("PotRim", 0.41, 0.045, (0, 0, 0.37), pot, mseg=28, nseg=8)
    cyl("Soil", 0.36, 0.05, (0, 0, 0.385), soil, verts=20)
    cyl("Trunk", 0.075, 0.62, (0.02, 0, 0.68), stem, verts=10, r2=0.05, bevel=0.02)
    for i, (x, y, z, rz, s) in enumerate(((0.28, 0, 0.78, 32, 1.0), (-0.28, 0, 0.92, -36, 0.95), (0, 0.26, 0.84, 0, 0.9), (0, -0.26, 0.98, 0, 0.85), (0.06, 0.02, 1.14, 8, 0.9))):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.3 * s, location=(x, y, z))
        o = bpy.context.active_object
        o.scale = (1.35, 0.62, 0.26)
        o.rotation_euler = (rnd(18 if i % 2 else -18), 0, rnd(rz))
        _finish(o, f"Leaf{i}", leaf if i % 2 == 0 else leaf_b, smooth=True)
    for i, (x, z) in enumerate(((0.26, 0.62), (-0.2, 0.7), (0.02, 0.52))):
        ico(f"Berry{i}", 0.06, (x, -0.32, z), mat_pbr("Berry", "#ff7a52", roughness=0.3) if i == 0 else leaf_b, sub=1)
    mesh = join_all("SproutMesh")
    done("sprout", mesh)


def _crystal_cluster(name, spec):
    reset_scene()
    cry = mat_textured("CrystalFacet", "tex-cube-crystal.jpg", roughness=0.14, metallic=0.15, emit_strength=0.28)
    ice_b = mat_pbr("IceBright", "#bfe6ff", roughness=0.1, emit="#8fd4ff", emit_strength=0.3)
    ice_d = mat_pbr("IceDeep", "#2d4d78", roughness=0.25, metallic=0.2)
    for i, (x, y, r, h, tx, ty, bright) in enumerate(spec):
        cyl(f"Shard{i}", r, h, (x, y, h * 0.48), cry if bright else ice_d, verts=6, r2=0.015, smooth=False, rot=(tx, ty, 0))
    # 底座碎晶堆
    for i in range(6):
        a = i * math.pi / 3
        ico(f"Chip{i}", 0.16, (math.cos(a) * 0.42, math.sin(a) * 0.42, 0.08), ice_b if i % 2 else ice_d, sub=1)
    mesh = join_all(name)
    done(name.replace("Crystal", "crystal-").lower(), mesh)


def build_crystal_a():
    _crystal_cluster("CrystalA", [
        (0.0, 0.0, 0.20, 1.55, 0.06, 0.04, True),
        (0.34, 0.10, 0.13, 1.05, 0.24, -0.18, True),
        (-0.30, 0.16, 0.12, 0.86, -0.22, 0.30, False),
        (0.05, -0.32, 0.11, 0.72, -0.3, -0.1, True),
        (-0.16, -0.22, 0.09, 0.52, 0.3, 0.28, False),
    ])


def build_crystal_b():
    _crystal_cluster("CrystalB", [
        (0.0, 0.0, 0.24, 0.92, 0.1, 0.06, True),
        (0.34, -0.08, 0.15, 0.66, -0.22, -0.3, False),
        (-0.28, 0.18, 0.13, 0.58, 0.24, 0.3, True),
        (0.02, 0.32, 0.10, 0.42, 0.34, 0.04, True),
    ])


# =====================================================================
# 特效 1：ring（提示光环，环面法线朝 -y → three +Z）
# =====================================================================
def build_ring():
    reset_scene()
    glow = mat_pbr("RingGlow", "#ffe08a", roughness=0.25, emit="#ffd86a", emit_strength=1.6)
    torus("RingTorus", 0.56, 0.035, (0, 0, 0), glow, rot=RX, mseg=40, nseg=8)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        box(f"Tick{i}", (0.11, 0.03, 0.11), (math.cos(a) * 0.56, 0, math.sin(a) * 0.56), glow, rot=(0, -a + math.pi / 2, 0), bevel=0.02)
    mesh = join_all("RingMesh")
    done("ring", mesh)


BUILDERS = {
    "cubie": build_cubie, "sticker": build_sticker,
    "plinth-gold": build_plinth_gold, "plinth-wood": build_plinth_wood, "plinth-crystal": build_plinth_crystal,
    "crown": build_crown, "sprout": build_sprout, "crystal-a": build_crystal_a, "crystal-b": build_crystal_b,
    "ring": build_ring,
}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    names = ONLY or list(BUILDERS.keys())
    built = []
    for name in names:
        if name not in BUILDERS:
            raise SystemExit(f"unknown model: {name}")
        BUILDERS[name]()
        bpy.context.scene.name = f"ct_{name}"
        path = os.path.join(OUT_DIR, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        built.append({"name": name, "bytes": os.path.getsize(path)})
        print(f"[ct-blender] built {name} ({os.path.getsize(path)} B)")
    print("[ct-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()