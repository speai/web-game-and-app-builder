#!/usr/bin/env python3
"""whack3d 程序化建模（Blender 5.3.1 无头）——把全部 .blend 源文件重建出来。

用法：
  blender -b --factory-startup --python assets-src/whack3d/blender/build_assets.py -- \
      --out-dir assets-src/whack3d/blender [--only char-mole,hole]

坐标约定（Blender）：+X 向右，-Y 朝向镜头（→ glTF +Z），+Z 向上（→ glTF +Y）。
角色：6 个 Q 版角色，每个 7 根骨骼（root/body/head/earL/earR/armL/armR）+ 3 段骨骼动画（idle / pop / hit）。
顶点按部件整块绑定到单根骨骼（weight=1.0），由 Armature 修改器驱动导出为 glTF skin + animation。
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
TEX_DIR = os.path.join(ROOT, "apps", "whack3d", "public", "assets", "textures")
FPS = 24

# 角色部件 → 骨骼 映射（在当前场景内有效；每个模型重建前清空）
BONE_OF = {}


# ----------------------------------------------------------------------------- 基础工具
def hex_lin(h):
    h = h.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def c(u):
        return u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4

    return (c(r), c(g), c(b), 1.0)


def _set_input(bsdf, names, value):
    for n in names if isinstance(names, (list, tuple)) else [names]:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return True
    return False


def mat_pbr(name, base, metallic=0.0, roughness=0.6, emit=None, emit_strength=0.0, coat=0.0, coat_rough=0.05):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf is None:
        for n in m.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                bsdf = n
                break
    if bsdf is None:
        raise RuntimeError("Principled BSDF not found for " + name)
    _set_input(bsdf, "Base Color", hex_lin(base))
    _set_input(bsdf, "Metallic", metallic)
    _set_input(bsdf, "Roughness", roughness)
    if emit is not None:
        _set_input(bsdf, ["Emission Color", "Emission"], hex_lin(emit))
        _set_input(bsdf, ["Emission Strength"], emit_strength)
    if coat > 0:
        _set_input(bsdf, ["Coat Weight", "Clearcoat"], coat)
        _set_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], coat_rough)
    return m


def mat_textured(name, image_path, roughness=0.4, metallic=0.0):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    if not os.path.exists(image_path):
        raise RuntimeError("texture missing: " + image_path)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(image_path, check_existing=True)
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    # 0.16.0 材质 2.0：若存在同源派生法线贴图（<name>-normal.jpg），经 Normal Map 节点接入 Principled Normal，
    # glTF 导出为 normalTexture（three.js 自动启用微表面高光细节）。
    _normal_path = os.path.splitext(image_path)[0] + "-normal.jpg"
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
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return m


def _activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def _finish(obj, name, mat=None, smooth=False, bone=None):
    obj.name = name
    if mat is not None:
        obj.data.materials.append(mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if bone is not None:
        BONE_OF[obj.name] = bone
    return obj


def add_box(name, size, loc, mat=None, bevel=0.0, rot=(0.0, 0.0, 0.0), smooth=False, segments=2, bone=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = size
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0.0:
        mod = o.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(35)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return _finish(o, name, mat, smooth, bone)


def add_cyl(name, radius, depth, loc, mat=None, vertices=16, rot=(0.0, 0.0, 0.0), smooth=True, radius2=None, bone=None):
    if radius2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth, bone)


def add_cone(name, r1, r2, depth, loc, mat=None, vertices=8, rot=(0.0, 0.0, 0.0), smooth=False, bone=None):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth, bone)


def add_ico(name, radius, loc, mat=None, subdiv=1, scale=(1.0, 1.0, 1.0), rot=(0.0, 0.0, 0.0), smooth=True, bone=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, smooth, bone)


def add_sphere(name, radius, loc, mat=None, seg=20, rings=12, scale=(1.0, 1.0, 1.0), rot=(0.0, 0.0, 0.0), smooth=True, bone=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, smooth, bone)


def add_torus(name, major, minor, loc, mat=None, rot=(0.0, 0.0, 0.0), major_seg=28, minor_seg=8, smooth=True, bone=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=major_seg, minor_segments=minor_seg, location=loc, rotation=rot
    )
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth, bone)


def add_star(name, outer, inner, thickness, loc, mat=None, rot=(0.0, 0.0, 0.0), bone=None):
    """五角星（立在 X-Z 平面，厚度沿 Y）。"""
    pts = []
    for k in range(10):
        a = math.pi / 2 + k * math.pi / 5.0
        r = outer if k % 2 == 0 else inner
        pts.append((math.cos(a) * r, math.sin(a) * r))
    th = thickness * 0.5
    verts = [(x, -th, z) for x, z in pts] + [(x, th, z) for x, z in pts]
    faces = [tuple(range(10)), tuple(range(10, 20))]
    for k in range(10):
        k2 = (k + 1) % 10
        faces.append((k, k2, 10 + k2, 10 + k))
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = rot
    obj = _finish(o, name, mat, smooth=False, bone=bone)
    return obj


def apply_height_ao(obj, z0, z1, lo=0.58, hi=1.0):
    """按世界高度写顶点色 AO（导出为 COLOR_0，three 会把它乘到 baseColor 上）。"""
    mesh = obj.data
    if not mesh.loops:
        return
    attr = mesh.color_attributes.get("Col")
    if attr is None:
        attr = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    mesh.color_attributes.active_color = attr
    mw = obj.matrix_world
    verts = mesh.vertices
    for loop in mesh.loops:
        v = mw @ verts[loop.vertex_index].co
        t = (v.z - z0) / max(1e-6, z1 - z0)
        t = 0.0 if t < 0.0 else 1.0 if t > 1.0 else t
        t = math.sqrt(t)
        b = lo + (hi - lo) * t
        attr.data[loop.index].color = (b, b, b, 1.0)


def join_by_material():
    """把同材质的网格合并成一个对象 → 每个 GLB 的 draw call = 材质数。"""
    groups = {}
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        mat = obj.data.materials[0].name if obj.data.materials and obj.data.materials[0] is not None else "__none__"
        groups.setdefault(mat, []).append(obj)
    for mat, objs in groups.items():
        if len(objs) < 2:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        merged = bpy.context.view_layer.objects.active
        merged.name = f"{mat}_grp"
        merged.data.name = f"{mat}_grpMesh"


# ----------------------------------------------------------------------------- 角色材质
def char_materials(key, body, belly, extra=None):
    """每个角色一套专属材质（同名材质在 .blend 内唯一）。"""
    m = {
        "body": mat_pbr(f"{key}Body", body, metallic=0.04, roughness=0.46, coat=0.3),
        "belly": mat_pbr(f"{key}Belly", belly, metallic=0.0, roughness=0.55),
        "dark": mat_pbr("FaceDark", "#22160f", metallic=0.0, roughness=0.4),
        "eye": mat_pbr("EyeBlack", "#140f0c", metallic=0.1, roughness=0.06, coat=1.0, coat_rough=0.02),
        "shine": mat_pbr("EyeShine", "#ffffff", metallic=0.0, roughness=0.2, emit="#ffffff", emit_strength=1.4),
        "cheek": mat_pbr("CheekPink", "#ff8f9c", metallic=0.0, roughness=0.6, emit="#ff6f85", emit_strength=0.22),
        "nose": mat_pbr("NosePink", "#5a2c22", metallic=0.0, roughness=0.35, coat=0.4),
        "gold": mat_pbr("AccentGold", "#ffcf6b", metallic=0.85, roughness=0.24, emit="#ffb347", emit_strength=0.4),
        "leaf": mat_pbr("LeafGreen", "#39a85b", metallic=0.0, roughness=0.5, emit="#1f7a3c", emit_strength=0.12),
        "leaf_dark": mat_pbr("LeafDark", "#247a45", metallic=0.0, roughness=0.55),
        "cream": mat_pbr("CreamWhite", "#fff6e6", metallic=0.0, roughness=0.5),
        "steel": mat_pbr("SteelBlue", "#7d8ea6", metallic=0.72, roughness=0.3),
        "brass": mat_pbr("GearBrass", "#ffbe55", metallic=0.86, roughness=0.26, emit="#c47a1e", emit_strength=0.18),
        "glow_blue": mat_pbr("GlowBlue", "#8fe0ff", metallic=0.0, roughness=0.2, emit="#4fb8ff", emit_strength=1.8),
        "glow_amber": mat_pbr("GlowAmber", "#ffd27a", metallic=0.0, roughness=0.25, emit="#ff9a2e", emit_strength=2.0),
        "orange": mat_pbr("HelmetOrange", "#ff8a3a", metallic=0.22, roughness=0.34, coat=0.5),
        "red": mat_pbr("ScarfRed", "#e8452f", metallic=0.0, roughness=0.55),
        "visor": mat_pbr("VisorGlass", "#3a2a1a", metallic=0.6, roughness=0.12, emit="#ff8a2e", emit_strength=0.9),
        "pink": mat_pbr("EarPink", "#ffb3b8", metallic=0.0, roughness=0.6),
        "ear_red": mat_pbr("CapRed", "#e8452f", metallic=0.0, roughness=0.45, coat=0.3),
    }
    if extra:
        m.update(extra)
    return m


# ----------------------------------------------------------------------------- Q 版角色通用身体
def build_chibi_body(M):
    """标准 Q 版身体：胖圆身体 + 肚皮 + 大脑袋 + 大眼睛 + 腮红 + 小鼻子 + 短手臂 + 小脚。"""
    add_sphere("Body", 0.46, (0.0, 0.0, 0.5), M["body"], seg=24, rings=14, scale=(1.0, 0.9, 1.08), bone="body")
    add_sphere("Belly", 0.3, (0.0, -0.25, 0.46), M["belly"], seg=18, rings=10, scale=(0.95, 0.5, 1.1), bone="body")
    add_sphere("Head", 0.37, (0.0, 0.0, 1.06), M["body"], seg=24, rings=14, scale=(1.06, 0.96, 0.94), bone="head")
    for i, sx in enumerate((-1, 1)):
        add_sphere(f"Eye{i}", 0.078, (sx * 0.135, -0.295, 1.115), M["eye"], seg=14, rings=9, scale=(1.0, 0.62, 1.18), bone="head")
        add_sphere(f"EyeShine{i}", 0.026, (sx * 0.135 - 0.025, -0.345, 1.155), M["shine"], seg=8, rings=6, bone="head")
        add_sphere(f"Cheek{i}", 0.072, (sx * 0.255, -0.245, 0.99), M["cheek"], seg=10, rings=7, scale=(1.0, 0.32, 0.62), bone="head")
        add_sphere(f"Arm{i}", 0.13, (sx * 0.44, -0.05, 0.62), M["body"], seg=14, rings=9, scale=(0.82, 0.82, 1.3), rot=(0.0, sx * 0.35, 0.0), bone="armL" if i == 0 else "armR")
        add_sphere(f"Foot{i}", 0.15, (sx * 0.2, -0.14, 0.08), M["body"], seg=14, rings=8, scale=(1.05, 1.3, 0.62), bone="root")
    add_sphere("Nose", 0.05, (0.0, -0.355, 1.045), M["nose"], seg=10, rings=7, scale=(1.1, 0.85, 0.85), bone="head")
    add_sphere("Mouth", 0.036, (0.0, -0.335, 0.95), M["dark"], seg=10, rings=6, scale=(1.7, 0.45, 0.5), bone="head")


def build_char_mole(M):
    build_chibi_body(M)
    # 圆耳朵
    for i, sx in enumerate((-1, 1)):
        add_sphere(f"Ear{i}", 0.14, (sx * 0.29, 0.02, 1.36), M["body"], seg=16, rings=10, scale=(1.0, 0.48, 1.0), bone="earL" if i == 0 else "earR")
        add_sphere(f"EarInner{i}", 0.085, (sx * 0.29, -0.035, 1.36), M["pink"], seg=12, rings=8, scale=(1.0, 0.36, 1.0), bone="earL" if i == 0 else "earR")
    # 门牙
    for i, sx in enumerate((-1, 1)):
        add_box(f"Tooth{i}", (0.055, 0.03, 0.075), (sx * 0.036, -0.325, 0.915), M["cream"], bevel=0.012, bone="head")
    # 头顶嫩芽
    add_cyl("SproutStem", 0.026, 0.24, (0.0, 0.0, 1.5), M["leaf"], vertices=8, bone="head")
    add_sphere("SproutLeafA", 0.12, (-0.11, 0.0, 1.6), M["leaf"], seg=12, rings=8, scale=(1.15, 0.3, 0.55), rot=(0.0, 0.55, 0.0), bone="head")
    add_sphere("SproutLeafB", 0.12, (0.11, 0.0, 1.6), M["leaf"], seg=12, rings=8, scale=(1.15, 0.3, 0.55), rot=(0.0, -0.55, 0.0), bone="head")
    add_sphere("SproutBud", 0.045, (0.0, -0.02, 1.66), M["gold"], seg=10, rings=7, bone="head")


def build_char_sprout(M):
    build_chibi_body(M)
    # 萝卜精：头顶三片大叶子
    add_cyl("TurnipStem", 0.05, 0.14, (0.0, 0.0, 1.44), M["leaf_dark"], vertices=10, bone="head")
    add_sphere("TurnipLeafA", 0.2, (0.0, 0.02, 1.62), M["leaf"], seg=14, rings=9, scale=(0.55, 0.28, 1.15), rot=(0.1, 0.0, 0.0), bone="head")
    add_sphere("TurnipLeafB", 0.18, (-0.16, 0.0, 1.53), M["leaf"], seg=14, rings=9, scale=(0.9, 0.28, 0.55), rot=(0.0, 0.6, 0.2), bone="head")
    add_sphere("TurnipLeafC", 0.18, (0.16, 0.0, 1.53), M["leaf_dark"], seg=14, rings=9, scale=(0.9, 0.28, 0.55), rot=(0.0, -0.6, -0.2), bone="head")
    add_sphere("TurnipVein", 0.045, (0.0, -0.07, 1.5), M["gold"], seg=10, rings=7, bone="head")
    # 脸蛋小雀斑
    for i, sx in enumerate((-1, 1)):
        for k in range(2):
            add_sphere(f"Freckle{i}{k}", 0.018, (sx * (0.21 + 0.05 * k), -0.3, 1.02 + 0.03 * k), M["nose"], seg=6, rings=4, bone="head")


def build_char_bun(M):
    build_chibi_body(M)
    # 厨师帽
    add_cyl("HatBand", 0.26, 0.1, (0.0, 0.0, 1.38), M["cream"], vertices=24, rot=(0.1, 0.06, 0.0), bone="head")
    add_cyl("HatCrown", 0.25, 0.2, (0.0, 0.0, 1.52), M["cream"], vertices=24, rot=(0.1, 0.06, 0.0), bone="head")
    for i, (dx, dz, r) in enumerate(((-0.18, 1.62, 0.15), (0.0, 1.68, 0.17), (0.18, 1.62, 0.15), (0.0, 1.6, 0.16))):
        add_sphere(f"HatPuff{i}", r, (dx, 0.02, dz), M["cream"], seg=14, rings=9, bone="head")
    # 红领巾
    add_torus("ScarfRing", 0.3, 0.06, (0.0, 0.0, 0.82), M["red"], rot=(0.12, 0.0, 0.0), major_seg=24, minor_seg=8, bone="body")
    add_cone("ScarfKnot", 0.1, 0.02, 0.22, (0.0, -0.32, 0.7), M["red"], vertices=3, rot=(0.25, 0.0, 3.14), bone="body")
    # 脸蛋小面粉点
    for i, sx in enumerate((-1, 1)):
        add_sphere(f"Flour{i}", 0.025, (sx * 0.23, -0.27, 1.06), M["cream"], seg=6, rings=4, bone="head")


def build_char_pepper(M):
    build_chibi_body(M)
    # 绿萼 + 辣椒蒂
    for k in range(5):
        a = k * (2 * math.pi / 5)
        add_sphere(
            f"Calyx{k}",
            0.14,
            (math.cos(a) * 0.14, math.sin(a) * 0.12, 1.38),
            M["leaf"] if k % 2 == 0 else M["leaf_dark"],
            seg=12,
            rings=7,
            scale=(0.85, 0.34, 0.4),
            rot=(0.0, 0.35, a),
            bone="head",
        )
    add_cyl("PepperStem", 0.045, 0.24, (0.03, 0.02, 1.52), M["leaf_dark"], vertices=10, rot=(0.0, 0.35, 0.0), bone="head")
    add_sphere("PepperTip", 0.07, (0.0, 0.02, 1.62), M["leaf"], seg=10, rings=7, scale=(1.0, 1.0, 0.7), bone="head")
    # 头顶小火苗（辣度）
    add_sphere("FlameA", 0.07, (0.18, 0.0, 1.56), M["glow_amber"], seg=10, rings=7, scale=(0.7, 0.7, 1.3), bone="head")


def build_char_bolt(M):
    build_chibi_body(M)
    # 大圆耳 + 黄铜齿轮
    for i, sx in enumerate((-1, 1)):
        bone = "earL" if i == 0 else "earR"
        add_sphere(f"MouseEar{i}", 0.2, (sx * 0.35, 0.02, 1.36), M["steel"], seg=18, rings=11, scale=(1.0, 0.42, 1.0), bone=bone)
        add_torus(f"EarGear{i}", 0.135, 0.035, (sx * 0.35, -0.055, 1.36), M["brass"], rot=(math.radians(90), 0.0, 0.0), major_seg=20, minor_seg=8, bone=bone)
        for k in range(6):
            a = k * math.pi / 3
            add_box(
                f"EarTooth{i}{k}",
                (0.075, 0.06, 0.075),
                (sx * 0.35 + math.cos(a) * 0.165, -0.055, 1.36 + math.sin(a) * 0.165),
                M["brass"],
                bevel=0.012,
                rot=(0.0, -a, 0.0),
                bone=bone,
            )
        add_sphere(f"EarCore{i}", 0.06, (sx * 0.35, -0.075, 1.36), M["glow_amber"], seg=10, rings=7, bone=bone)
    # 额前护目镜
    for i, sx in enumerate((-1, 1)):
        add_torus(f"GoggleRim{i}", 0.095, 0.032, (sx * 0.115, -0.3, 1.36), M["brass"], rot=(math.radians(78), 0.0, 0.0), major_seg=20, minor_seg=8, bone="head")
        add_sphere(f"GoggleGlass{i}", 0.075, (sx * 0.115, -0.315, 1.36), M["glow_blue"], seg=12, rings=8, scale=(1.0, 0.4, 1.0), bone="head")
    add_box("GoggleStrap", (0.62, 0.06, 0.055), (0.0, 0.02, 1.36), M["dark"], bevel=0.02, bone="head")
    add_sphere("MouseTail", 0.06, (0.0, 0.42, 0.26), M["steel"], seg=10, rings=7, scale=(0.8, 1.8, 0.8), bone="body")
    add_sphere("BellyButton", 0.05, (0.0, -0.4, 0.46), M["brass"], seg=10, rings=7, scale=(1.0, 0.5, 1.0), bone="body")


def build_char_spark(M):
    build_chibi_body(M)
    # 焊接头盔（半球壳）+ 帽檐 + 面罩
    add_sphere("HelmetDome", 0.39, (0.0, 0.0, 1.14), M["orange"], seg=24, rings=13, scale=(1.06, 1.0, 0.84), bone="head")
    add_torus("HelmetBrim", 0.4, 0.045, (0.0, -0.02, 1.08), M["steel"], rot=(0.08, 0.0, 0.0), major_seg=28, minor_seg=8, bone="head")
    add_box("HelmetVisor", (0.4, 0.07, 0.11), (0.0, -0.36, 1.24), M["visor"], bevel=0.03, rot=(0.1, 0.0, 0.0), bone="head")
    for i, sx in enumerate((-1, 1)):
        add_sphere(f"HelmetRivet{i}", 0.035, (sx * 0.33, -0.1, 1.2), M["brass"], seg=8, rings=6, bone="head")
    # 天线 + 发光球
    add_cyl("AntennaRod", 0.025, 0.3, (0.0, 0.06, 1.56), M["steel"], vertices=8, bone="head")
    add_sphere("AntennaBulb", 0.085, (0.0, 0.06, 1.74), M["glow_amber"], seg=14, rings=9, bone="head")
    add_sphere("KinglySpark", 0.05, (0.0, -0.3, 0.82), M["glow_amber"], seg=10, rings=7, scale=(1.4, 0.6, 1.4), bone="body")


# ----------------------------------------------------------------------------- 骨骼与动画
def build_armature(arm_name):
    arm_data = bpy.data.armatures.new(arm_name)
    arm = bpy.data.objects.new(arm_name, arm_data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    root = eb.new("root")
    root.head = (0.0, 0.0, 0.0)
    root.tail = (0.0, 0.0, 0.18)
    body = eb.new("body")
    body.head = (0.0, 0.0, 0.18)
    body.tail = (0.0, 0.0, 0.78)
    body.parent = root
    head = eb.new("head")
    head.head = (0.0, 0.0, 0.78)
    head.tail = (0.0, 0.0, 1.4)
    head.parent = body
    for name, sx in (("earL", -1), ("earR", 1)):
        b = eb.new(name)
        b.head = (sx * 0.22, 0.02, 1.3)
        b.tail = (sx * 0.38, 0.02, 1.62)
        b.parent = head
    for name, sx in (("armL", -1), ("armR", 1)):
        b = eb.new(name)
        b.head = (sx * 0.38, -0.04, 0.74)
        b.tail = (sx * 0.52, -0.06, 0.46)
        b.parent = body
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def bind_mesh_to_armature(arm, mesh_name):
    """给所有部件写顶点组（整块 1.0 绑定），合并成一个网格并挂 Armature 修改器。"""
    meshes = [o for o in list(bpy.context.scene.objects) if o.type == "MESH"]
    for o in meshes:
        bone = BONE_OF.get(o.name) or BONE_OF.get(o.name.replace(".001", ""))
        if bone is None:
            raise RuntimeError("unmapped part: " + o.name)
        vg = o.vertex_groups.new(name=bone)
        vg.add(list(range(len(o.data.vertices))), 1.0, "REPLACE")
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    mesh = bpy.context.view_layer.objects.active
    mesh.name = mesh_name
    mesh.data.name = mesh_name + "Mesh"
    mesh.parent = arm
    mod = mesh.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm
    return mesh


def _bind_new_action(arm, act):
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = act
    try:
        if hasattr(ad, "action_slot"):
            if len(getattr(act, "slots", [])) == 0 and hasattr(act, "slots"):
                try:
                    slot = act.slots.new(id_type="OBJECT", name=arm.name)
                except TypeError:
                    slot = act.slots.new("OBJECT", arm.name)
            else:
                slot = act.slots[0]
            ad.action_slot = slot
    except Exception as exc:  # noqa: BLE001 - 旧版 Blender 没有 slot API
        print("[whack-blender] action slot note:", exc)


def build_actions(arm):
    """三段骨骼动画：idle（1.67s 循环）/ pop（0.5s 冒头招手）/ hit（0.58s 被敲晕晃）。"""
    ad = arm.animation_data_create()
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"

    def reset_pose():
        for pb in arm.pose.bones:
            pb.location = (0.0, 0.0, 0.0)
            pb.rotation_euler = (0.0, 0.0, 0.0)
            pb.scale = (1.0, 1.0, 1.0)

    def key(frame, bone, loc=None, rot=None):
        pb = arm.pose.bones[bone]
        if loc is not None:
            pb.location = loc
            pb.keyframe_insert(data_path="location", frame=frame)
        if rot is not None:
            pb.rotation_euler = rot
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)

    def begin(name):
        reset_pose()
        act = bpy.data.actions.new(name)
        _bind_new_action(arm, act)
        return act

    def stash(act, name):
        """把当前 action 放进独立 NLA 轨道（glTF 导出器按轨道名输出 animation 名）。"""
        ad_local = arm.animation_data
        slot = getattr(ad_local, "action_slot", None)
        ad_local.action = None
        track = ad_local.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, int(act.frame_range[0]), act)
        strip.name = name
        try:
            if slot is not None and hasattr(strip, "action_slot") and strip.action_slot is None:
                strip.action_slot = slot
        except Exception as exc:  # noqa: BLE001
            print("[whack-blender] strip slot note:", exc)

    # ---- idle ----
    act = begin("idle")
    for frame, body_z, head, ear_l, ear_r, arm_l, arm_r in (
        (1, 0.0, (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0)),
        (11, 0.035, (-0.05, 0.0, 0.1), (0.24, 0.0, 0.12), (-0.18, 0.0, -0.12), (0.3, 0.0, 0.0), (-0.26, 0.0, 0.0)),
        (21, 0.0, (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0)),
        (31, -0.02, (0.05, 0.0, -0.1), (-0.14, 0.0, -0.1), (0.22, 0.0, 0.1), (-0.22, 0.0, 0.0), (0.28, 0.0, 0.0)),
        (41, 0.0, (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0)),
    ):
        key(frame, "body", (0.0, body_z, 0.0), (body_z * -0.5, 0.0, 0.0))
        key(frame, "head", None, head)
        key(frame, "earL", None, ear_l)
        key(frame, "earR", None, ear_r)
        key(frame, "armL", None, arm_l)
        key(frame, "armR", None, arm_r)

    stash(act, "idle")

    # ---- pop ----
    act = begin("pop")
    for frame, body_z, body_rx, head, ear, arm_rot in (
        (1, -0.22, 0.12, (0.16, 0.0, 0.0), (0.35, 0.0, 0.0), 0.45),
        (4, 0.06, -0.07, (-0.12, 0.0, 0.0), (-0.45, 0.0, 0.0), -1.1),
        (8, 0.0, 0.02, (0.03, 0.0, 0.0), (-0.2, 0.0, 0.0), -0.8),
        (13, 0.0, 0.0, (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), -0.3),
    ):
        key(frame, "body", (0.0, body_z, 0.0), (body_rx, 0.0, 0.0))
        key(frame, "head", None, head)
        key(frame, "earL", None, (ear[0], 0.0, 0.15))
        key(frame, "earR", None, (ear[0], 0.0, -0.15))
        key(frame, "armL", None, (arm_rot, 0.0, 0.35))
        key(frame, "armR", None, (arm_rot, 0.0, -0.35))

    stash(act, "pop")

    # ---- hit ----
    act = begin("hit")
    for frame, body_z, body_rx, head, ear, arm_rot in (
        (1, 0.0, 0.0, (0.0, 0.0, 0.0), 0.0, 0.0),
        (3, -0.08, -0.3, (-0.32, 0.0, 0.32), 0.6, -1.15),
        (7, 0.05, 0.14, (0.2, 0.0, -0.28), -0.25, 0.55),
        (11, 0.0, -0.07, (-0.08, 0.0, 0.13), 0.12, -0.2),
        (15, 0.0, 0.0, (0.0, 0.0, 0.0), 0.0, 0.0),
    ):
        key(frame, "body", (0.0, body_z, 0.0), (body_rx, 0.0, 0.0))
        key(frame, "head", None, head)
        key(frame, "earL", None, (ear, 0.0, 0.25))
        key(frame, "earR", None, (-ear, 0.0, -0.25))
        key(frame, "armL", None, (arm_rot, 0.0, 0.4))
        key(frame, "armR", None, (arm_rot, 0.0, -0.4))

    stash(act, "hit")
    reset_pose()
    ad.action = None


def build_character(key, mat_key_prefix, body_color, belly_color, extras_fn):
    arm = build_armature("Rig")
    M = char_materials(mat_key_prefix, body_color, belly_color)
    extras_fn(M)
    mesh = bind_mesh_to_armature(arm, "BodyMesh")
    build_actions(arm)
    print(f"[whack-blender:build] {key}: parts={len(BONE_OF)} tris~{sum(len(p.vertices) - 2 for p in mesh.data.polygons)}")


# ----------------------------------------------------------------------------- 非角色模型
def shared_mats():
    return {
        "hole_rim": mat_pbr("HoleRim", "#d8a15a", metallic=0.18, roughness=0.42, coat=0.25),
        "hole_gold": mat_pbr("HoleGold", "#ffcf6b", metallic=0.85, roughness=0.26, emit="#ffb347", emit_strength=0.35),
        "hole_pit": mat_pbr("HolePit", "#1a130f", metallic=0.0, roughness=0.95),
        "hammer_wood": mat_pbr("HammerWood", "#c98a4b", metallic=0.0, roughness=0.5),
        "hammer_head": mat_pbr("HammerHead", "#ff6a4a", metallic=0.12, roughness=0.34, coat=0.5),
        "hammer_band": mat_pbr("HammerBand", "#fff3dd", metallic=0.08, roughness=0.4),
        "hammer_gold": mat_pbr("HammerGold", "#ffcf6b", metallic=0.88, roughness=0.22, emit="#ffb347", emit_strength=0.5),
        "bomb_body": mat_pbr("BombBody", "#2b2f3a", metallic=0.72, roughness=0.3),
        "bomb_glow": mat_pbr("BombGlow", "#ff7a3a", metallic=0.1, roughness=0.3, emit="#ff5e2b", emit_strength=2.6),
        "bomb_band": mat_pbr("BombBand", "#ffd166", metallic=0.7, roughness=0.3, emit="#ffb347", emit_strength=0.4),
        "ice_core": mat_pbr("IceCore", "#a8ecff", metallic=0.05, roughness=0.12, emit="#5cd6ff", emit_strength=1.5, coat=0.8),
        "ice_ring": mat_pbr("IceRing", "#e6fbff", metallic=0.2, roughness=0.2, emit="#8fe6ff", emit_strength=0.9),
        "star_gold": mat_pbr("PickupGold", "#ffd04d", metallic=0.85, roughness=0.2, emit="#ffb020", emit_strength=1.6),
        "item_gold": mat_pbr("ItemGold", "#ffcf6b", metallic=0.9, roughness=0.2, emit="#ffae2e", emit_strength=1.2),
        # 场景装饰
        "garden_wood": mat_pbr("GardenWood", "#fff1d6", metallic=0.0, roughness=0.55),
        "garden_soil": mat_pbr("GardenSoil", "#8a5a3c", metallic=0.0, roughness=0.75),
        "garden_leaf": mat_pbr("GardenLeaf", "#3aa55e", metallic=0.0, roughness=0.55),
        "garden_leaf2": mat_pbr("GardenLeaf2", "#2a834a", metallic=0.0, roughness=0.6),
        "flower_pink": mat_pbr("FlowerPink", "#ff8fb0", metallic=0.0, roughness=0.5, emit="#ff6f9a", emit_strength=0.15),
        "flower_white": mat_pbr("FlowerWhite", "#fffaf0", metallic=0.0, roughness=0.5),
        "flower_yellow": mat_pbr("FlowerYellow", "#ffd45a", metallic=0.0, roughness=0.45, emit="#ffb020", emit_strength=0.2),
        "mushroom_red": mat_pbr("MushroomRed", "#e84a3a", metallic=0.0, roughness=0.4, coat=0.3),
        "stone": mat_pbr("GardenStone", "#b8c0b0", metallic=0.05, roughness=0.7),
        # 厨房
        "kitchen_wood": mat_pbr("KitchenWood", "#b5773f", metallic=0.0, roughness=0.5),
        "kitchen_steel": mat_pbr("KitchenSteel", "#9aa7b8", metallic=0.8, roughness=0.28),
        "kitchen_dark": mat_pbr("KitchenDark", "#3a404c", metallic=0.6, roughness=0.4),
        "kitchen_red": mat_pbr("KitchenRed", "#e8593c", metallic=0.25, roughness=0.32, coat=0.5),
        "kitchen_blue": mat_pbr("KitchenBlue", "#3f7fbf", metallic=0.2, roughness=0.35, coat=0.4),
        "kitchen_cream": mat_pbr("KitchenCream", "#fff2da", metallic=0.0, roughness=0.45),
        "veggie_orange": mat_pbr("VeggieOrange", "#ff8a2e", metallic=0.0, roughness=0.45),
        "veggie_green": mat_pbr("VeggieGreen", "#4fae4a", metallic=0.0, roughness=0.55),
        "terracotta": mat_pbr("Terracotta", "#c46a42", metallic=0.0, roughness=0.7),
        # 工坊
        "shop_wood": mat_pbr("ShopWood", "#a06a3c", metallic=0.0, roughness=0.55),
        "shop_steel": mat_pbr("ShopSteel", "#707c8c", metallic=0.78, roughness=0.32),
        "shop_brass": mat_pbr("ShopBrass", "#ffbe55", metallic=0.86, roughness=0.26, emit="#a8681a", emit_strength=0.15),
        "shop_red": mat_pbr("ShopRed", "#c9472f", metallic=0.3, roughness=0.38, coat=0.3),
        "shop_dark": mat_pbr("ShopDark", "#2f3440", metallic=0.55, roughness=0.42),
        "shop_glow": mat_pbr("ShopGlow", "#ffd27a", metallic=0.1, roughness=0.3, emit="#ff9a3d", emit_strength=2.2),
        "shop_peg": mat_pbr("ShopPeg", "#d9b98a", metallic=0.0, roughness=0.65),
    }


def build_hole():
    M = shared_mats()
    rim = add_torus("HoleRim", 0.76, 0.13, (0.0, 0.0, 0.05), M["hole_rim"], major_seg=36, minor_seg=10)
    apply_height_ao(rim, 0.0, 0.18, lo=0.72, hi=1.0)
    add_torus("HoleRing", 0.76, 0.04, (0.0, 0.0, 0.16), M["hole_gold"], major_seg=36, minor_seg=8)
    add_cyl("HolePit", 0.68, 0.72, (0.0, 0.0, -0.38), M["hole_pit"], vertices=32, smooth=False)
    add_cyl("HolePitBottom", 0.6, 0.05, (0.0, 0.0, -0.74), M["hole_pit"], vertices=28, smooth=False)
    for i in range(6):
        a = i * math.pi / 3
        add_ico(f"HoleStud{i}", 0.055, (math.cos(a) * 0.76, math.sin(a) * 0.76, 0.158), M["hole_gold"], subdiv=1)
    # 洞口四片小叶芽（环外沿，不挡视线）
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        add_sphere(f"HoleLeaf{i}", 0.1, (sx * 0.82, sy * 0.82, 0.03), M["garden_leaf"], seg=10, rings=6, scale=(1.2, 0.4, 0.35), rot=(0.0, 0.0, sx * sy * 0.78))


def build_hammer():
    M = shared_mats()
    handle = add_cyl("HammerHandle", 0.075, 1.05, (0.0, 0.0, 0.52), M["hammer_wood"], vertices=14, radius2=0.09)
    apply_height_ao(handle, 0.0, 0.3, lo=0.8, hi=1.0)
    add_cyl("HammerGrip", 0.088, 0.26, (0.0, 0.0, 0.16), M["hammer_band"], vertices=14)
    add_cyl("HammerHead", 0.27, 0.62, (0.0, 0.0, 1.06), M["hammer_head"], vertices=22, rot=(0.0, math.pi / 2, 0.0))
    for i, sx in enumerate((-1, 1)):
        add_torus(f"HammerBand{i}", 0.27, 0.05, (sx * 0.2, 0.0, 1.06), M["hammer_band"], rot=(0.0, math.pi / 2, 0.0), major_seg=24, minor_seg=8)
        add_sphere(f"HammerCap{i}", 0.255, (sx * 0.315, 0.0, 1.06), M["hammer_band"], seg=20, rings=10, scale=(0.32, 1.0, 1.0))
    add_ico("HammerStud", 0.085, (0.0, 0.0, 1.37), M["hammer_gold"], subdiv=2)


def build_bomb():
    M = shared_mats()
    body = add_sphere("BombBody", 0.36, (0.0, 0.0, 0.4), M["bomb_body"], seg=24, rings=14)
    apply_height_ao(body, 0.05, 0.75, lo=0.7, hi=1.0)
    add_torus("BombBand", 0.36, 0.045, (0.0, 0.0, 0.4), M["bomb_band"], rot=(math.pi / 2, 0.0, 0.0), major_seg=28, minor_seg=8)
    add_cyl("BombCap", 0.13, 0.14, (0.0, 0.0, 0.78), M["bomb_body"], vertices=16)
    add_cyl("BombFuse", 0.035, 0.22, (0.03, 0.0, 0.93), M["bomb_band"], vertices=8, rot=(0.0, 0.35, 0.0))
    add_ico("BombSpark", 0.09, (0.08, 0.0, 1.05), M["bomb_glow"], subdiv=2)
    # 生气的眼睛（两条斜眉毛 + 小眼珠）
    for i, sx in enumerate((-1, 1)):
        add_sphere(f"BombEye{i}", 0.06, (sx * 0.13, -0.335, 0.45), M["hole_rim"], seg=10, rings=7, scale=(1.0, 0.4, 1.1))
        add_box(f"BombBrow{i}", (0.16, 0.04, 0.045), (sx * 0.13, -0.35, 0.55), M["bomb_glow"], bevel=0.012, rot=(0.0, sx * 0.45, 0.0))


def build_item_freeze():
    M = shared_mats()
    for i, rot in enumerate(((0.0, 0.0, 0.0), (0.0, 0.0, math.pi / 3), (0.0, 0.0, -math.pi / 3))):
        add_cone(f"IceSpike{i}", 0.1, 0.012, 0.72, (0.0, 0.0, 0.42), M["ice_core"], vertices=4, rot=rot)
        add_cone(f"IceSpikeDown{i}", 0.1, 0.012, 0.3, (0.0, 0.0, -0.02), M["ice_core"], vertices=4, rot=(math.pi, 0.0, rot[2]))
    add_torus("IceRing", 0.34, 0.04, (0.0, 0.0, 0.42), M["ice_ring"], major_seg=28, minor_seg=8)
    add_ico("IceCore", 0.11, (0.0, 0.0, 0.42), M["ice_ring"], subdiv=2)


def build_item_double():
    M = shared_mats()
    add_star("DoubleStarBig", 0.4, 0.18, 0.15, (0.0, 0.0, 0.46), M["star_gold"])
    add_star("DoubleStarSmall", 0.2, 0.09, 0.1, (0.24, 0.05, 0.7), M["item_gold"], rot=(0.0, 0.0, -0.35))
    add_star("DoubleStarTiny", 0.12, 0.055, 0.08, (-0.27, 0.02, 0.66), M["item_gold"], rot=(0.0, 0.0, 0.35))


def build_item_hammer():
    M = shared_mats()
    add_cyl("GoldHammerHandle", 0.06, 0.72, (0.0, 0.0, 0.36), M["hammer_gold"], vertices=12)
    add_cyl("GoldHammerHead", 0.22, 0.56, (0.0, 0.0, 0.8), M["hammer_gold"], vertices=20, rot=(0.0, math.pi / 2, 0.0))
    for i, sx in enumerate((-1, 1)):
        add_torus(f"GoldHammerBand{i}", 0.22, 0.04, (sx * 0.18, 0.0, 0.8), M["hammer_wood"], rot=(0.0, math.pi / 2, 0.0), major_seg=20, minor_seg=8)
    add_torus("GoldHammerHalo", 0.42, 0.03, (0.0, 0.0, 0.8), M["star_gold"], rot=(math.pi / 2, 0.0, 0.0), major_seg=32, minor_seg=6)


def build_env_garden():
    M = shared_mats()
    tex = mat_textured("GardenMeadowTex", os.path.join(TEX_DIR, "tex-garden-meadow.jpg"), roughness=0.72, metallic=0.0)
    top = add_box("GardenTop", (7.9, 7.9, 0.34), (0.0, 0.0, -0.17), tex, bevel=0.14, segments=3)
    base = add_box("GardenBase", (8.2, 8.2, 0.26), (0.0, 0.0, -0.46), M["garden_soil"], bevel=0.12)
    apply_height_ao(base, -0.6, -0.34, lo=0.66, hi=0.92)
    # 背面 & 两侧栅栏（奶油白）
    for i in range(7):
        x = -1.86 + i * 0.62
        add_box(f"FenceBack{i}", (0.26, 0.12, 0.95), (x, 3.72, 0.42), M["garden_wood"], bevel=0.045)
        add_cone(f"FenceBackTip{i}", 0.17, 0.02, 0.16, (x, 3.72, 0.97), M["garden_wood"], vertices=4, rot=(0.0, 0.0, math.pi / 4))
    add_box("FenceRailBackA", (4.3, 0.08, 0.12), (0.0, 3.68, 0.3), M["garden_wood"], bevel=0.03)
    add_box("FenceRailBackB", (4.3, 0.08, 0.12), (0.0, 3.68, 0.68), M["garden_wood"], bevel=0.03)
    for side, sx in enumerate((-1, 1)):
        for i in range(5):
            y = -1.3 + i * 0.85
            add_box(f"FenceSide{side}{i}", (0.12, 0.26, 0.95), (sx * 3.78, y + 1.2, 0.42), M["garden_wood"], bevel=0.045)
            add_cone(f"FenceSideTip{side}{i}", 0.17, 0.02, 0.16, (sx * 3.78, y + 1.2, 0.97), M["garden_wood"], vertices=4, rot=(0.0, 0.0, math.pi / 4))
        add_box(f"FenceRailSideA{side}", (0.08, 3.5, 0.12), (sx * 3.74, 1.7, 0.3), M["garden_wood"], bevel=0.03)
        add_box(f"FenceRailSideB{side}", (0.08, 3.5, 0.12), (sx * 3.74, 1.7, 0.68), M["garden_wood"], bevel=0.03)
    # 四角花丛（每个角 3 朵花 + 叶子）
    petal_mats = [M["flower_pink"], M["flower_white"], M["flower_yellow"]]
    for c, (cx, cy) in enumerate(((3.25, 3.1), (-3.25, 3.1), (3.3, -3.1), (-3.3, -3.1))):
        for k in range(2):
            add_sphere(f"Bush{c}{k}", 0.34, (cx + (0.18 if k else -0.2), cy + (0.12 if k else -0.1), 0.14), M["garden_leaf" if k else "garden_leaf2"], seg=12, rings=8, scale=(1.15, 1.0, 0.72))
        for k in range(3):
            fx = cx + (k - 1) * 0.3
            fy = cy + (-0.12 if k == 1 else 0.12)
            fz = 0.36 + (k % 2) * 0.08
            add_cyl(f"FlowerStem{c}{k}", 0.028, 0.36, (fx, fy, 0.18), M["garden_leaf"], vertices=6)
            for p in range(5):
                a = p * (2 * math.pi / 5) + k * 0.4
                add_sphere(f"FlowerPetal{c}{k}{p}", 0.075, (fx + math.cos(a) * 0.095, fy + math.sin(a) * 0.095, fz), petal_mats[k], seg=8, rings=6, scale=(1.0, 1.0, 0.5))
            add_ico(f"FlowerCenter{c}{k}", 0.065, (fx, fy, fz + 0.03), M["flower_yellow"], subdiv=1, scale=(1.0, 1.0, 0.7))
    # 后排小蘑菇
    for i, (mx, my) in enumerate(((2.55, 3.35), (-2.6, 3.3))):
        add_cyl(f"MushStem{i}", 0.11, 0.28, (mx, my, 0.14), M["garden_wood"], vertices=12, radius2=0.08)
        add_sphere(f"MushCap{i}", 0.26, (mx, my, 0.32), M["mushroom_red"], seg=16, rings=9, scale=(1.0, 1.0, 0.62))
        for k, (dx, dy) in enumerate(((-0.1, -0.05), (0.09, -0.1), (0.02, 0.1))):
            add_ico(f"MushDot{i}{k}", 0.045, (mx + dx, my + dy, 0.44), M["flower_white"], subdiv=1, scale=(1.0, 1.0, 0.6))
    # 前缘踏脚石
    for i, (sx, sy) in enumerate(((0.0, -3.62), (-1.1, -3.7), (1.1, -3.7))):
        add_cyl(f"SteppingStone{i}", 0.3, 0.06, (sx, sy, 0.03), M["stone"], vertices=14, smooth=False, radius2=0.26)


def build_env_kitchen():
    M = shared_mats()
    tex = mat_textured("KitchenTileTex", os.path.join(TEX_DIR, "tex-kitchen-tile.jpg"), roughness=0.36, metallic=0.02)
    top = add_box("KitchenTop", (7.9, 7.9, 0.34), (0.0, 0.0, -0.17), tex, bevel=0.12, segments=3)
    # 木质边框
    for i, (sx, sy, w, d) in enumerate(((0.0, 3.82, 8.0, 0.42), (0.0, -3.82, 8.0, 0.42), (3.82, 0.0, 0.42, 8.0), (-3.82, 0.0, 0.42, 8.0))):
        add_box(f"KitchenFrame{i}", (w, d, 0.2), (sx, sy, -0.06), M["kitchen_wood"], bevel=0.07)
    add_box("KitchenBase", (8.2, 8.2, 0.24), (0.0, 0.0, -0.42), M["kitchen_dark"], bevel=0.1)
    # 后排左侧：小灶台 + 锅 + 水壶
    add_box("StoveBody", (1.75, 0.9, 0.5), (-2.55, 3.25, 0.25), M["kitchen_steel"], bevel=0.08)
    add_box("StoveTop", (1.85, 1.0, 0.1), (-2.55, 3.25, 0.52), M["kitchen_dark"], bevel=0.04)
    for i, (dx, dy) in enumerate(((-0.42, 0.0), (0.42, 0.0))):
        add_torus(f"Burner{i}", 0.24, 0.035, (-2.55 + dx, 3.25 + dy, 0.58), M["shop_glow"], rot=(0.0, 0.0, 0.0), major_seg=22, minor_seg=6)
    for i, dx in enumerate((-0.55, -0.18, 0.19, 0.56)):
        add_cyl(f"StoveKnob{i}", 0.075, 0.09, (-2.55 + dx, 2.78, 0.3), M["kitchen_cream"], vertices=12, rot=(math.pi / 2, 0.0, 0.0))
    # 红锅
    add_cyl("PotBody", 0.36, 0.34, (-2.95, 3.25, 0.76), M["kitchen_red"], vertices=24)
    add_cyl("PotLid", 0.39, 0.07, (-2.95, 3.25, 0.96), M["kitchen_red"], vertices=24, radius2=0.3)
    add_ico("PotKnob", 0.085, (-2.95, 3.25, 1.06), M["kitchen_cream"], subdiv=1)
    for i, sx in enumerate((-1, 1)):
        add_box(f"PotHandle{i}", (0.2, 0.08, 0.06), (-2.95 + sx * 0.45, 3.25, 0.86), M["kitchen_dark"], bevel=0.025)
    # 蓝水壶
    add_sphere("KettleBody", 0.3, (-2.15, 3.25, 0.86), M["kitchen_blue"], seg=20, rings=12, scale=(1.0, 1.0, 0.9))
    add_cone("KettleSpout", 0.09, 0.035, 0.32, (-1.84, 3.25, 0.92), M["kitchen_blue"], vertices=10, rot=(0.0, 1.0, 0.0))
    add_torus("KettleHandle", 0.22, 0.035, (-2.15, 3.25, 1.16), M["kitchen_dark"], rot=(math.pi / 2, 0.0, 0.0), major_seg=20, minor_seg=6)
    add_ico("KettleKnob", 0.06, (-2.15, 3.25, 1.16), M["kitchen_cream"], subdiv=1)
    # 后排右侧：砧板 + 蔬菜
    add_box("CuttingBoard", (1.8, 0.9, 0.1), (2.5, 3.25, 0.05), M["kitchen_wood"], bevel=0.04)
    add_cone("CarrotBody", 0.11, 0.02, 0.55, (2.1, 3.2, 0.17), M["veggie_orange"], vertices=10, rot=(math.pi / 2, 0.0, 0.85))
    for i in range(3):
        a = i * 2.1
        add_sphere(f"CarrotLeaf{i}", 0.09, (2.0 + math.cos(a) * 0.08, 3.42 + math.sin(a) * 0.05, 0.19 + (i - 1) * 0.045), M["veggie_green"], seg=8, rings=6, scale=(1.0, 0.4, 0.5), rot=(0.0, 0.0, a))
    add_sphere("TomatoA", 0.17, (2.62, 3.2, 0.27), M["kitchen_red"], seg=14, rings=9, scale=(1.0, 1.0, 0.9))
    add_sphere("TomatoB", 0.14, (2.92, 3.38, 0.25), M["kitchen_red"], seg=14, rings=9, scale=(1.0, 1.0, 0.9))
    add_sphere("TomatoStem", 0.05, (2.62, 3.2, 0.42), M["veggie_green"], seg=8, rings=6)
    add_sphere("PepperGreen", 0.16, (2.5, 2.98, 0.26), M["veggie_green"], seg=14, rings=9, scale=(1.0, 1.2, 0.9))
    # 侧边：叠盘 + 盆栽香草
    for i in range(3):
        add_cyl(f"Plate{i}", 0.3 - i * 0.015, 0.05, (3.38, 2.1, 0.04 + i * 0.055), M["kitchen_cream"], vertices=22)
    add_cyl("HerbPot", 0.24, 0.32, (-3.35, 3.05, 0.16), M["terracotta"], vertices=18, radius2=0.3)
    for i in range(4):
        a = i * 1.57 + 0.4
        add_sphere(f"HerbLeaf{i}", 0.2, (-3.35 + math.cos(a) * 0.13, 3.05 + math.sin(a) * 0.13, 0.46), M["veggie_green"], seg=12, rings=8, scale=(0.8, 0.8, 1.05))
    add_ico("HerbTop", 0.15, (-3.35, 3.05, 0.6), M["veggie_green"], subdiv=2)
    # 前角：盐和胡椒瓶
    for i, (px, py, col) in enumerate(((3.35, -3.15, M["kitchen_cream"]), (2.95, -3.35, M["kitchen_dark"]))):
        add_cyl(f"Shaker{i}", 0.13, 0.36, (px, py, 0.18), col, vertices=16, radius2=0.1)
        add_sphere(f"ShakerTop{i}", 0.11, (px, py, 0.38), M["kitchen_steel"], seg=14, rings=8, scale=(1.0, 1.0, 0.6))
    add_sphere("FrontBasilA", 0.22, (-3.3, -3.2, 0.2), M["veggie_green"], seg=14, rings=9, scale=(1.0, 1.0, 0.85))
    add_sphere("FrontBasilB", 0.17, (-3.02, -3.38, 0.16), M["veggie_green"], seg=14, rings=9, scale=(1.0, 1.0, 0.85))


def build_env_workshop():
    M = shared_mats()
    tex = mat_textured("WorkshopWoodTex", os.path.join(TEX_DIR, "tex-workshop-wood.jpg"), roughness=0.5, metallic=0.0)
    top = add_box("WorkshopTop", (7.9, 7.9, 0.34), (0.0, 0.0, -0.17), tex, bevel=0.12, segments=3)
    for i, (sx, sy, w, d) in enumerate(((0.0, 3.84, 8.06, 0.3), (0.0, -3.84, 8.06, 0.3), (3.84, 0.0, 0.3, 8.06), (-3.84, 0.0, 0.3, 8.06))):
        add_box(f"ShopFrame{i}", (w, d, 0.16), (sx, sy, -0.03), M["shop_steel"], bevel=0.05)
    add_box("WorkshopBase", (8.2, 8.2, 0.24), (0.0, 0.0, -0.42), M["shop_dark"], bevel=0.1)
    for i, (cx, cy) in enumerate(((3.78, 3.78), (-3.78, 3.78), (3.78, -3.78), (-3.78, -3.78))):
        add_sphere(f"ShopCornerBolt{i}", 0.09, (cx, cy, 0.06), M["shop_brass"], seg=10, rings=6, scale=(1.0, 1.0, 0.6))
    # 背板（洞洞板）+ 木框
    add_box("PegBoard", (4.6, 0.14, 1.25), (0.0, 3.72, 0.72), M["shop_peg"], bevel=0.05)
    add_box("PegBoardFrameTop", (4.8, 0.2, 0.14), (0.0, 3.72, 1.38), M["shop_wood"], bevel=0.04)
    add_box("PegBoardFrameBottom", (4.8, 0.2, 0.14), (0.0, 3.72, 0.08), M["shop_wood"], bevel=0.04)
    for i, sx in enumerate((-1, 1)):
        add_box(f"PegBoardFrameSide{i}", (0.14, 0.2, 1.3), (sx * 2.36, 3.72, 0.72), M["shop_wood"], bevel=0.04)
    # 挂着的工具：扳手、锯、螺丝刀、齿轮
    add_box("WrenchShaft", (0.12, 0.06, 0.62), (-1.65, 3.62, 0.82), M["shop_steel"], bevel=0.03)
    add_torus("WrenchHead", 0.12, 0.045, (-1.65, 3.62, 1.14), M["shop_steel"], rot=(math.pi / 2, 0.0, 0.0), major_seg=16, minor_seg=6)
    add_torus("WrenchHead2", 0.1, 0.045, (-1.65, 3.62, 0.52), M["shop_steel"], rot=(math.pi / 2, 0.0, 0.0), major_seg=16, minor_seg=6)
    add_box("SawBlade", (1.05, 0.05, 0.34), (-0.45, 3.62, 0.82), M["shop_steel"], bevel=0.02, rot=(0.0, 0.08, 0.0))
    add_box("SawHandle", (0.34, 0.12, 0.4), (-1.02, 3.62, 0.96), M["shop_red"], bevel=0.08, rot=(0.0, 0.3, 0.0))
    add_cyl("ScrewdriverHandle", 0.075, 0.3, (0.55, 3.62, 1.0), M["shop_red"], vertices=12)
    add_cyl("ScrewdriverShaft", 0.028, 0.42, (0.55, 3.62, 0.64), M["shop_steel"], vertices=8)
    add_cyl("GearA", 0.24, 0.12, (1.25, 3.63, 0.95), M["shop_brass"], vertices=20, rot=(math.pi / 2, 0.0, 0.0))
    for k in range(8):
        a = k * math.pi / 4
        add_box(f"GearATooth{k}", (0.11, 0.12, 0.11), (1.25 + math.cos(a) * 0.27, 3.63, 0.95 + math.sin(a) * 0.27), M["shop_brass"], rot=(0.0, -a, 0.0))
    add_cyl("GearB", 0.15, 0.12, (1.66, 3.63, 0.62), M["shop_steel"], vertices=16, rot=(math.pi / 2, 0.0, 0.0))
    add_box("ShopHammerHandle", (0.08, 0.08, 0.55), (1.85, 3.63, 0.72), M["shop_wood"], bevel=0.02, rot=(0.0, 0.35, 0.0))
    add_box("ShopHammerHead", (0.36, 0.16, 0.18), (1.7, 3.63, 1.02), M["shop_steel"], bevel=0.04, rot=(0.0, 0.35, 0.0))
    # 左后：齿轮塔
    add_cyl("TowerBase", 0.5, 0.2, (-3.25, 3.05, 0.1), M["shop_dark"], vertices=20)
    add_cyl("TowerGearA", 0.4, 0.14, (-3.25, 3.05, 0.3), M["shop_brass"], vertices=22)
    for k in range(8):
        a = k * math.pi / 4
        add_box(f"TowerGearATooth{k}", (0.15, 0.15, 0.14), (-3.25 + math.cos(a) * 0.45, 3.05 + math.sin(a) * 0.45, 0.3), M["shop_brass"], rot=(0.0, 0.0, a))
    add_cyl("TowerAxle", 0.12, 0.75, (-3.25, 3.05, 0.66), M["shop_steel"], vertices=14)
    add_cyl("TowerGearB", 0.26, 0.12, (-3.25, 3.05, 0.98), M["shop_red"], vertices=18)
    add_ico("TowerLamp", 0.13, (-3.25, 3.05, 1.16), M["shop_glow"], subdiv=2)
    # 右后：工具箱
    add_box("ToolboxBody", (1.25, 0.7, 0.55), (3.15, 3.1, 0.28), M["shop_red"], bevel=0.08)
    add_box("ToolboxLid", (1.32, 0.76, 0.16), (3.15, 3.1, 0.6), M["shop_red"], bevel=0.06)
    add_box("ToolboxLatch", (0.22, 0.06, 0.18), (3.15, 2.7, 0.52), M["shop_brass"], bevel=0.03)
    add_torus("ToolboxHandle", 0.24, 0.045, (3.15, 3.1, 0.85), M["shop_steel"], rot=(math.pi / 2, 0.0, 0.0), major_seg=20, minor_seg=6)
    # 前角：油桶 + 木箱
    add_cyl("OilCanBody", 0.24, 0.4, (-3.2, -3.15, 0.2), M["shop_brass"], vertices=18)
    add_cone("OilCanSpout", 0.06, 0.02, 0.42, (-2.98, -3.15, 0.5), M["shop_steel"], vertices=8, rot=(0.0, 0.75, 0.0))
    add_torus("OilCanHandle", 0.16, 0.035, (-3.36, -3.15, 0.34), M["shop_steel"], rot=(math.pi / 2, 0.0, 0.0), major_seg=16, minor_seg=6)
    add_box("CrateBody", (0.8, 0.8, 0.55), (3.22, -3.12, 0.275), M["shop_wood"], bevel=0.05)
    for i, sx in enumerate((-1, 1)):
        add_box(f"CrateSlat{i}", (0.82, 0.1, 0.56), (3.22 + sx * 0.28, -3.12, 0.28), M["shop_dark"], bevel=0.025)
    add_ico("LooseGearA", 0.2, (3.2, -3.1, 0.62), M["shop_brass"], subdiv=2, scale=(1.0, 1.0, 0.4))


# ----------------------------------------------------------------------------- 资产表
CHARACTERS = {
    "char-mole": ("mole", "#a5612f", "#ffe0ac", build_char_mole),
    "char-sprout": ("sprout", "#f7e3bd", "#e9c8d8", build_char_sprout),
    "char-bun": ("bun", "#ffd68e", "#fff1d6", build_char_bun),
    "char-pepper": ("pepper", "#ff5c3a", "#ffc35a", build_char_pepper),
    "char-bolt": ("bolt", "#7d8ea6", "#e2ebf5", build_char_bolt),
    "char-spark": ("spark", "#4a4a8f", "#ffc46a", build_char_spark),
}

SIMPLE = {
    "hole": build_hole,
    "hammer": build_hammer,
    "bomb": build_bomb,
    "item-freeze": build_item_freeze,
    "item-double": build_item_double,
    "item-hammer": build_item_hammer,
    "env-garden": build_env_garden,
    "env-kitchen": build_env_kitchen,
    "env-workshop": build_env_workshop,
}

ORDER = list(CHARACTERS.keys()) + list(SIMPLE.keys())


def main():
    global BONE_OF
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--only", default="")
    args = parser.parse_args(argv)
    out_dir = os.path.abspath(args.out_dir)
    os.makedirs(out_dir, exist_ok=True)
    names = [n.strip() for n in args.only.split(",") if n.strip()] or list(ORDER)
    built = []
    for name in names:
        if name not in ORDER:
            raise SystemExit(f"unknown model: {name}")
        BONE_OF = {}
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        scene.name = f"WK_{name}"
        scene.unit_settings.system = "METRIC"
        scene.render.fps = FPS
        if name in CHARACTERS:
            prefix, body, belly, fn = CHARACTERS[name]
            build_character(name, prefix, body, belly, fn)
            objs = len(scene.objects)
        else:
            SIMPLE[name]()
            join_by_material()
            objs = len(scene.objects)
        path = os.path.join(out_dir, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        built.append({"name": name, "bytes": os.path.getsize(path), "objects": objs, "actions": len(bpy.data.actions)})
        print(f"[whack-blender:build] built {name} objects={objs} actions={len(bpy.data.actions)} bytes={os.path.getsize(path)}")
    print("[whack-blender] " + json.dumps({"ok": True, "built": built}, ensure_ascii=False))


if __name__ == "__main__":
    main()