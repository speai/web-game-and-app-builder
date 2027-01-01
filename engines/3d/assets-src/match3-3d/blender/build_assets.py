#!/usr/bin/env python3
"""match3-3d（立体三消 / Cube Match）0.11.0 原创资产：Blender 5.3 程序化建模。
模型清单（15 个 GLB）：gem-{red,orange,yellow,green,blue,purple,rainbow}、gem-ring、tray-{candy,ice,night}、jar、env-{candy,ice,night}。
全部原创；托盘贴图由本地 ComfyUI 生成后嵌入 tray GLB。坐标约定：Blender (x, depth, up) → three (x, up, -depth)。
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
TEX_DIR = os.path.join(ROOT, "apps", "match3-3d", "public", "assets", "textures")
ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PARSER = argparse.ArgumentParser()
PARSER.add_argument("--out-dir", required=True)
PARSER.add_argument("--only", default="")
ARGS = PARSER.parse_args(ARGV)
OUT_DIR = ARGS.out_dir
ONLY = [s for s in ARGS.only.split(",") if s]
BONE_OF = {}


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


def mat_textured(name, filename, roughness=0.5, metallic=0.0):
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
    else:
        bsdf.inputs["Base Color"].default_value = (0.3, 0.5, 0.35, 1.0)
    return m


def _activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def _finish(obj, name, mat, smooth=False, bone=None, bevel=0.0, apply_rot=True):
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if apply_rot:
        _activate(obj)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        _activate(obj)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if bone:
        BONE_OF[name] = bone
    return obj


def box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.0, bone=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.scale = size
    o.rotation_euler = rot
    return _finish(o, name, mat, bone=bone, bevel=bevel)


def cyl(name, r, depth, loc, mat, rot=(0, 0, 0), verts=16, r2=None, smooth=True, bone=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=(r if r2 is None else r2), depth=depth, location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, mat, smooth=smooth, bone=bone)


def sphere(name, r, loc, mat, seg=16, rings=10, scale=(1, 1, 1), rot=(0, 0, 0), smooth=True, bone=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    return _finish(o, name, mat, smooth=smooth, bone=bone)


def ico(name, r, loc, mat, sub=1, scale=(1, 1, 1), smooth=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc)
    o = bpy.context.active_object
    o.scale = scale
    return _finish(o, name, mat, smooth=smooth)


def torus(name, major, minor, loc, mat, rot=(0, 0, 0), mseg=28, nseg=8, smooth=True, bone=None):
    bpy.ops.mesh.primitive_torus_add(major_segments=mseg, minor_segments=nseg, major_radius=major, minor_radius=minor, location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, mat, smooth=smooth, bone=bone)


def plane(name, size, loc, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (size[0], size[1], 1)
    return _finish(o, name, mat)


def star_mesh(name, outer, inner, thick, loc, mat, rot=(0, 0, 0), bone=None):
    verts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        r = outer if i % 2 == 0 else inner
        verts.append((math.cos(a) * r, 0.0, math.sin(a) * r))
    front = [(v[0], -thick / 2, v[2]) for v in verts]
    back = [(v[0], thick / 2, v[2]) for v in verts]
    allv = front + back
    faces = [tuple(range(10)), tuple(range(19, 9, -1))]
    for i in range(10):
        j = (i + 1) % 10
        faces.append((i, i + 10, j + 10, j))
    me = bpy.data.meshes.new(name + "Mesh")
    me.from_pydata(allv, [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = rot
    return _finish(o, name, mat, bone=bone)


def join_all(name):
    objs = [o for o in list(bpy.context.scene.objects) if o.type == "MESH" and not o.get("skip_join")]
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
    BONE_OF.clear()



RX = (math.pi / 2, 0, 0)


def build_gem(kind):
    reset_scene()
    G = {
        "red": ("RubyRed", "#f0254a", "#ff8090", 8, "cyl", 0.40),
        "orange": ("AmberOrange", "#ff8a1f", "#ffd27a", 4, "diamond", 0.62),
        "yellow": ("CitrineYellow", "#ffd21f", "#fff3a0", 3, "cyl", 0.46),
        "green": ("EmeraldGreen", "#19c060", "#a6f7b8", 6, "cyl", 0.44),
        "blue": ("SapphireBlue", "#2478ff", "#9cc8ff", 5, "cyl", 0.45),
        "purple": ("AmethystPurple", "#9b4dff", "#d9b6ff", 0, "ico", 0.42),
        "rainbow": ("PrismRainbow", "#ffe9ff", "#ffffff", 0, "ico", 0.46),
    }
    mat_name, base, hi, verts, shape, r = G[kind]
    m_body = mat_pbr(mat_name + "Body", base, metallic=0.15, roughness=0.16, coat=0.8, emit=base, emit_strength=0.12)
    m_hi = mat_pbr(mat_name + "Core", hi, metallic=0.3, roughness=0.1, emit=hi, emit_strength=0.55)
    m_gold = mat_pbr(mat_name + "Gold", "#ffcf4d", metallic=0.85, roughness=0.22)
    if shape == "cyl":
        cyl("Body", r, 0.30, (0, 0, 0), m_body, rot=RX, verts=verts)
        cyl("Core", r * 0.56, 0.32, (0, -0.03, 0), m_hi, rot=RX, verts=verts)
        torus("Ring", r * 0.95, 0.035, (0, -0.06, 0), m_gold, rot=RX, mseg=20, nseg=6)
        ico("Spark", 0.07, (-r * 0.35, -0.19, r * 0.35), m_hi, sub=1)
    elif shape == "diamond":
        box("Body", (r, 0.28, r), (0, 0, 0), m_body, rot=(0, math.pi / 4, 0), bevel=0.05)
        box("Core", (r * 0.5, 0.30, r * 0.5), (0, -0.03, 0), m_hi, rot=(0, math.pi / 4, 0), bevel=0.04)
        torus("Ring", r * 0.68, 0.032, (0, -0.06, 0), m_gold, rot=RX, mseg=20, nseg=6)
    else:
        ico("Body", r, (0, 0, 0), m_body, sub=1, scale=(1.0, 0.62, 1.05), smooth=False)
        ico("Core", r * 0.56, (0, -0.04, 0), m_hi, sub=1, scale=(1.0, 0.62, 1.05), smooth=False)
        torus("Ring", r * 0.92, 0.04, (0, -0.02, 0), m_gold, rot=RX, mseg=20, nseg=6)
    if kind == "rainbow":
        for i in range(8):
            a = i * math.pi / 4
            ico(f"RainStar{i}", 0.085, (math.cos(a) * 0.52, -0.12, math.sin(a) * 0.52), m_hi, sub=1)
    mesh = join_all("GemMesh")
    print(f"[m3-blender:build] gem-{kind} tris~{sum(len(p.vertices) - 2 for p in mesh.data.polygons)}")


def build_ring():
    reset_scene()
    g = mat_pbr("SpecialGold", "#ffd24a", metallic=0.9, roughness=0.18, emit="#ffb300", emit_strength=0.5)
    w = mat_pbr("SpecialWhite", "#fff7d6", metallic=0.4, roughness=0.1, emit="#fff0b0", emit_strength=0.9)
    torus("Ring", 0.46, 0.05, (0, 0, 0), g, rot=RX, mseg=32, nseg=8)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        ico(f"Stud{i}", 0.085, (math.cos(a) * 0.46, -0.03, math.sin(a) * 0.46), w, sub=1)
    join_all("RingMesh")


def build_tray(theme):
    reset_scene()
    L = {
        "candy": {"pad": "#fff1e6", "pad2": "#ffd4e6", "rim": "#ff7fb0", "trim": "#ffd45e", "dot": "#ff5c8a"},
        "ice": {"pad": "#eaf8ff", "pad2": "#bfe9ff", "rim": "#6fc8f5", "trim": "#ffffff", "dot": "#48b7ee"},
        "night": {"pad": "#342a68", "pad2": "#282058", "rim": "#8a6bff", "trim": "#ffce55", "dot": "#ffd863"},
    }[theme]
    m_tex = mat_textured("TrayTop" + theme.title(), f"tex-match3-3d-{theme}.jpg", roughness=0.36, metallic=0.08)
    m_pad = mat_pbr("TrayPadA", L["pad"], roughness=0.42, metallic=0.05)
    m_pad2 = mat_pbr("TrayPadB", L["pad2"], roughness=0.42, metallic=0.05)
    m_rim = mat_pbr("TrayRim", L["rim"], roughness=0.32, metallic=0.25)
    m_trim = mat_pbr("TrayTrim", L["trim"], metallic=0.8, roughness=0.22, emit=L["trim"], emit_strength=0.18)
    m_dot = mat_pbr("TrayDot", L["dot"], roughness=0.25, metallic=0.15, emit=L["dot"], emit_strength=0.35)
    box("TrayBase", (10.2, 10.2, 0.42), (0, 0, -0.24), m_tex, bevel=0.2)
    box("TraySkirt", (10.6, 10.6, 0.16), (0, 0, -0.5), m_rim, bevel=0.08)
    # 四边金边
    for i, (dx, dy) in enumerate(((0, 5.1), (0, -5.1), (5.1, 0), (-5.1, 0))):
        sx = 10.4 if dx == 0 else 0.16
        sy = 0.16 if dx == 0 else 10.4
        box(f"TrayEdge{i}", (sx, sy, 0.12), (dx, dy, 0.01), m_trim, bevel=0.04)
    for r in range(7):
        for c in range(7):
            x = (c - 3) * 1.2
            d = (r - 3) * 1.2
            box(f"Pad{r}_{c}", (1.08, 1.08, 0.1), (x, d, 0.015), m_pad if (r + c) % 2 == 0 else m_pad2, bevel=0.07)
            if (r * 7 + c) % 3 == 0:
                cyl(f"Pin{r}_{c}", 0.045, 0.035, (x + 0.36, d - 0.34, 0.08), m_dot, verts=8)
    # 四角主题装饰
    for i, (x, d) in enumerate(((-4.55, 4.55), (4.55, 4.55), (-4.55, -4.55), (4.55, -4.55))):
        if theme == "candy":
            cyl(f"CornerStick{i}", 0.09, 1.1, (x, d, 0.35), m_trim, verts=8)
            torus(f"CornerLolly{i}", 0.3, 0.12, (x, d, 1.0), m_rim if i % 2 else m_dot, rot=RX, mseg=18, nseg=7)
        elif theme == "ice":
            cyl(f"CornerIce{i}", 0.26, 0.8, (x, d, 0.35), m_rim, verts=6, r2=0.05)
            ico(f"CornerSnow{i}", 0.16, (x, d, 0.88), m_trim, sub=1)
        else:
            star_mesh(f"CornerStar{i}", 0.34, 0.15, 0.12, (x, d, 0.62), m_trim, rot=(math.pi / 2, 0, 0))
            ico(f"CornerGem{i}", 0.12, (x, d, 0.95), m_dot, sub=1)
    mesh = join_all("TrayMesh")
    print(f"[m3-blender:build] tray-{theme} tris~{sum(len(p.vertices) - 2 for p in mesh.data.polygons)}")


def build_jar():
    reset_scene()
    m_glass = mat_pbr("JarBody", "#ffb7d9", roughness=0.1, metallic=0.1, coat=0.9, emit="#ff7fb8", emit_strength=0.12)
    m_gold = mat_pbr("JarGold", "#ffcf4d", metallic=0.85, roughness=0.2)
    m_cream = mat_pbr("JarCream", "#fff3df", roughness=0.4)
    m_star = mat_pbr("JarStar", "#ffe16a", metallic=0.3, roughness=0.2, emit="#ffd23c", emit_strength=0.8)
    cyl("JarBase", 0.62, 0.12, (0, 0, 0.06), m_gold, verts=24)
    sphere("JarGlass", 0.62, (0, 0, 0.72), m_glass, seg=20, rings=14, scale=(1.0, 1.0, 1.15))
    cyl("JarNeck", 0.42, 0.18, (0, 0, 1.42), m_cream, verts=20)
    cyl("JarLid", 0.5, 0.2, (0, 0, 1.56), m_gold, verts=20)
    sphere("JarKnob", 0.17, (0, 0, 1.76), m_cream, seg=14, rings=10)
    torus("JarBand", 0.58, 0.05, (0, 0, 0.86), m_gold, mseg=28, nseg=8)
    star_mesh("JarStar", 0.24, 0.11, 0.08, (0, -0.66, 0.78), m_star, rot=(math.pi / 2, 0, 0))
    join_all("JarMesh")


def build_env(theme):
    reset_scene()
    if theme == "candy":
        M = {
            "wall": mat_pbr("EnvWall", "#ffd3e2", roughness=0.6),
            "pink": mat_pbr("EnvPink", "#ff7fb0", roughness=0.35, coat=0.5),
            "mint": mat_pbr("EnvMint", "#8fe8c8", roughness=0.35, coat=0.5),
            "cream": mat_pbr("EnvCream", "#fff1d6", roughness=0.5),
            "gold": mat_pbr("EnvGold", "#ffd05a", metallic=0.7, roughness=0.25),
            "glow": mat_pbr("EnvGlow", "#fff0f6", roughness=0.2, emit="#ffc2dd", emit_strength=1.2),
            "berry": mat_pbr("EnvBerry", "#e83a6e", roughness=0.25, coat=0.6),
        }
        # 远景粉色云团 + 太阳
        for i, (x, d, u, s) in enumerate(((-8, 17, 9.5, 2.8), (-3, 19, 11, 2.2), (4, 18, 10.5, 2.6), (9, 17, 9.2, 2.4), (0, 21, 13, 3.2))):
            for k in range(3):
                sphere(f"Cloud{i}_{k}", s * (1 - k * 0.18), (x + (k - 1) * s * 0.75, d, u + (k % 2) * s * 0.25), M["glow"] if i % 2 else M["cream"], seg=14, rings=9)
        sphere("CandySun", 2.3, (-9.5, 22, 13.5), M["gold"], seg=20, rings=12)
        # 左侧三层马卡龙塔
        for k, (col, sz) in enumerate(((M["pink"], 1.55), (M["mint"], 1.3), (M["cream"], 1.05))):
            z = 0.45 + k * 0.62
            cyl(f"Macaron{k}", sz, 0.42, (-7.4, 8.5, z), col, verts=24)
            cyl(f"MacaronFill{k}", sz * 0.92, 0.14, (-7.4, 8.5, z - 0.28), M["cream"], verts=24)
        # 右侧大棒棒糖 + 拐杖糖
        cyl("LollyStick", 0.14, 4.6, (7.3, 8.8, 2.3), M["cream"], verts=12)
        torus("LollySwirlA", 1.15, 0.36, (7.3, 8.8, 5.0), M["pink"], rot=RX, mseg=28, nseg=10)
        torus("LollySwirlB", 0.68, 0.3, (7.3, 8.72, 5.0), M["mint"], rot=RX, mseg=24, nseg=9)
        sphere("LollyCenter", 0.38, (7.3, 8.6, 5.0), M["berry"], seg=14, rings=10)
        cyl("Lolly2Stick", 0.12, 3.6, (10.0, 10.5, 1.8), M["cream"], verts=12)
        torus("Lolly2Swirl", 0.85, 0.28, (10.0, 10.5, 3.9), M["gold"], rot=RX, mseg=24, nseg=9)
        # 冰淇淋甜筒（左前）
        cyl("Cone", 0.62, 1.8, (-9.0, 5.5, 0.9), M["cream"], verts=14, r2=0.06)
        sphere("ScoopA", 0.62, (-9.0, 5.5, 1.95), M["pink"], seg=16, rings=10)
        sphere("ScoopB", 0.5, (-9.1, 5.5, 2.5), M["mint"], seg=16, rings=10)
        sphere("Cherry", 0.17, (-9.1, 5.5, 3.05), M["berry"], seg=12, rings=8)
        # 两侧糖果柱与漂浮糖针
        for i, (x, d, u) in enumerate(((6.2, 4.2, 0.9), (6.7, 4.6, 1.7), (5.6, 4.4, 1.35), (-6.2, 4.6, 1.1), (-6.7, 5.0, 1.9))):
            cyl(f"Pillar{i}", 0.42, 0.72, (x, d, u), M["pink"] if i % 2 else M["mint"], verts=14)
            sphere(f"PillarTop{i}", 0.4, (x, d, u + 0.48), M["cream"], seg=14, rings=9)
        for i in range(22):
            a = i * 2.399
            sphere(f"Sprinkle{i}", 0.11, (math.cos(a) * (4.8 + (i % 4) * 0.9), 3.5 + (i % 5) * 1.1, 0.7 + (i * 0.61) % 4.6), M["berry"] if i % 3 == 0 else M["gold"] if i % 3 == 1 else M["mint"], seg=8, rings=6)
    elif theme == "ice":
        M = {
            "ice": mat_pbr("EnvIce", "#bfeaff", roughness=0.16, metallic=0.1, coat=0.8, emit="#7fd4ff", emit_strength=0.25),
            "deep": mat_pbr("EnvDeep", "#4a9fe0", roughness=0.3, metallic=0.1),
            "white": mat_pbr("EnvSnow", "#f4fbff", roughness=0.55),
            "gold": mat_pbr("EnvGold", "#e8f6ff", metallic=0.8, roughness=0.2, emit="#bfe8ff", emit_strength=0.5),
            "glow": mat_pbr("EnvGlow", "#e9f8ff", roughness=0.2, emit="#a9e2ff", emit_strength=1.4),
        }
        # 极光光带（远处弧线）
        for i in range(9):
            x = -11 + i * 2.75
            u = 10.5 + math.sin(i * 0.7) * 1.4
            sphere(f"Aurora{i}", 1.5, (x, 18, u), M["glow"], seg=14, rings=9, scale=(1.5, 0.3, 0.8))
        # 冰晶塔群
        for i, (x, d, u, h, r) in enumerate(((-8.5, 8.5, 0, 5.8, 0.95), (-6.4, 10, 0, 4.2, 0.75), (-10.4, 10.5, 0, 3.6, 0.7), (8.3, 8.8, 0, 6.4, 1.05), (6.1, 10.2, 0, 4.4, 0.8), (10.5, 10.4, 0, 3.8, 0.72))):
            cyl(f"IceSpire{i}", r, h, (x, d, u + h / 2), M["ice"], verts=6, r2=r * 0.12)
            cyl(f"IceBase{i}", r * 1.25, 0.5, (x, d, 0.25), M["white"], verts=8)
            ico(f"IceSpark{i}", 0.2, (x - r * 0.3, d - r * 0.75, h * 0.72), M["glow"], sub=1)
        # 冰屋穹顶（左前）
        sphere("Igloo", 1.5, (-8.6, 5.6, 0.75), M["white"], seg=18, rings=10, scale=(1.3, 1.1, 0.8))
        sphere("IglooDoor", 0.62, (-8.6, 4.6, 0.72), M["deep"], seg=14, rings=9, scale=(0.8, 0.5, 1.1))
        # 冰冻蛋糕台（右侧）
        for k, (r, h, col) in enumerate(((1.45, 0.5, "white"), (1.08, 0.48, "ice"), (0.74, 0.42, "white"))):
            cyl(f"CakeTier{k}", r, h, (7.8, 6.0, 0.35 + k * 0.66), M[col], verts=20)
            cyl(f"CakeTrim{k}", r * 1.02, 0.1, (7.8, 6.0, 0.6 + k * 0.66), M["gold"], verts=20)
        star_mesh("IceCakeStar", 0.42, 0.18, 0.14, (7.8, 6.0, 2.7), M["glow"], rot=(math.pi / 2, 0, 0))
        # 雪花与冰晶碎
        for i in range(22):
            a = i * 2.399
            ico(f"Frost{i}", 0.12 + (i % 3) * 0.04, (math.cos(a) * (5 + (i % 4) * 0.8), 4 + (i % 5) * 1.0, 0.8 + (i * 0.67) % 5.2), M["glow"] if i % 2 else M["ice"], sub=1)
    else:
        M = {
            "night": mat_pbr("EnvNight", "#2a225e", roughness=0.4, metallic=0.15),
            "purple": mat_pbr("EnvPurple", "#6b4bd8", roughness=0.3, coat=0.5),
            "gold": mat_pbr("EnvGold", "#ffce55", metallic=0.8, roughness=0.2, emit="#ffb300", emit_strength=0.45),
            "cream": mat_pbr("EnvCream", "#ffeccc", roughness=0.5),
            "star": mat_pbr("EnvStar", "#fff0a8", roughness=0.2, emit="#ffe17a", emit_strength=2.2),
            "glow": mat_pbr("EnvGlow", "#c9b6ff", roughness=0.2, emit="#8f7bff", emit_strength=1.0),
        }
        # 大月亮（用两球叠出月牙感：亮球 + 夜色遮片在远处偏一侧）
        sphere("Moon", 2.7, (-8.8, 20, 11.8), M["cream"], seg=24, rings=14)
        sphere("MoonCut", 2.5, (-7.6, 21.3, 12.6), M["night"], seg=24, rings=14)
        sphere("MoonGlow", 3.4, (-8.8, 21, 11.8), M["glow"], seg=20, rings=12, scale=(1, 0.3, 1))
        # 星空
        for i in range(26):
            a = i * 2.399
            ico(f"Star{i}", 0.17 + (i % 4) * 0.07, (math.cos(a) * (4.5 + (i % 5) * 1.2), 17 + (i % 3) * 1.2, 6 + (i * 0.53) % 9), M["star"] if i % 3 else M["glow"], sub=1)
        # 左右星夜蛋糕塔 + 金拱门
        for i, (x, d, u, h, r) in enumerate(((-8.4, 8.6, 0, 4.6, 1.35), (8.4, 8.8, 0, 5.2, 1.45))):
            for k in range(3):
                cyl(f"NightCake{i}_{k}", r * (1 - k * 0.24), 0.95, (x, d, 0.5 + k * 1.18), M["purple"] if k % 2 == 0 else M["night"], verts=18)
                torus(f"NightCakeTrim{i}_{k}", r * (1 - k * 0.24) * 1.02, 0.08, (x, d, 0.98 + k * 1.18), M["gold"], mseg=24, nseg=7)
            star_mesh(f"NightCakeStar{i}", 0.5, 0.22, 0.16, (x, d - 0.1, 0.5 + 3 * 1.18 + 0.35), M["star"], rot=(math.pi / 2, 0, 0))
        # 星环拱门（半圈）
        for i in range(11):
            a = math.pi * (i / 10)
            ico(f"Arch{i}", 0.3, (math.cos(a) * 4.5, 8.8, 6.6 + math.sin(a) * 3.2), M["gold"] if i % 2 else M["star"], sub=1)
        # 两侧蘑菇糖果树（金顶）
        for i, (x, d) in enumerate(((-6.0, 4.8), (6.0, 4.9), (-10.4, 11.5), (10.5, 11.2))):
            cyl(f"Stem{i}", 0.28, 1.9, (x, d, 0.95), M["cream"], verts=10, r2=0.38)
            sphere(f"Cap{i}", 0.85, (x, d, 2.1), M["purple"], seg=16, rings=10, scale=(1.15, 1.0, 0.7))
            for k in range(5):
                aa = k * 1.257
                ico(f"CapDot{i}_{k}", 0.11, (x + math.cos(aa) * 0.55, d - 0.45, 2.3 + math.sin(aa) * 0.22), M["star"], sub=1)
    mesh = join_all("EnvMesh")
    print(f"[m3-blender:build] env-{theme} tris~{sum(len(p.vertices) - 2 for p in mesh.data.polygons)}")


BUILDERS = {}
for _k in ("red", "orange", "yellow", "green", "blue", "purple", "rainbow"):
    BUILDERS["gem-" + _k] = (lambda k=_k: build_gem(k))
BUILDERS["gem-ring"] = build_ring
for _t in ("candy", "ice", "night"):
    BUILDERS["tray-" + _t] = (lambda t=_t: build_tray(t))
BUILDERS["jar"] = build_jar
for _t in ("candy", "ice", "night"):
    BUILDERS["env-" + _t] = (lambda t=_t: build_env(t))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    names = ONLY or list(BUILDERS.keys())
    built = []
    for name in names:
        if name not in BUILDERS:
            raise SystemExit(f"unknown model: {name}")
        BUILDERS[name]()
        bpy.context.scene.name = f"m3_{name}"
        path = os.path.join(OUT_DIR, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        built.append({"name": name, "bytes": os.path.getsize(path)})
        print(f"[m3-blender] built {name} ({os.path.getsize(path)} B)")
    print("[m3-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()
