#!/usr/bin/env python3
"""lane-runner 程序化建模（Blender 5.3.1 无头）——把全部 .blend 源文件重建出来。

用法：
  blender -b --factory-startup --python assets-src/lane-runner/blender/build_assets.py -- \
      --out-dir assets-src/lane-runner/blender [--only char-runner,env-city]

之后由 scripts/lane-runner-blender.mjs 调用 tools/blender/export.py 把每个 .blend 导出成 GLB。
坐标约定：Blender 里 +Y 是前进方向（→ glTF -Z），+Z 向上（→ glTF +Y），角色 / 障碍原点在脚底中心（x=0,y=0,z=0）；
道具（金币 / 护盾 / 磁铁）原点在几何中心；场景块原点在块的起点中心（y=0..36m）。
"""
import argparse
import json
import math
import os
import random
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
TEX_DIR = os.path.join(ROOT, "apps", "lane-runner", "public", "assets", "textures")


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


def mat_pbr(name, base, metallic=0.0, roughness=0.6, emit=None, emit_strength=0.0):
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
    return m


def mat_emissive(name, base, emit, strength):
    return mat_pbr(name, base, metallic=0.15, roughness=0.35, emit=emit, emit_strength=strength)


def mat_textured(name, image_path, emit_strength=2.0):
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
    if "Emission Color" in bsdf.inputs:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    elif "Emission" in bsdf.inputs:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission"])
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    bsdf.inputs["Roughness"].default_value = 0.42
    bsdf.inputs["Metallic"].default_value = 0.0
    return m


def _activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def _finish(obj, name, mat=None, smooth=False):
    obj.name = name
    if mat is not None:
        obj.data.materials.append(mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def add_box(name, size, loc, mat=None, bevel=0.0, rot=(0.0, 0.0, 0.0), smooth=False, segments=2):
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
    return _finish(o, name, mat, smooth)


def add_cyl(name, radius, depth, loc, mat=None, vertices=12, rot=(0.0, 0.0, 0.0), smooth=True, radius2=None):
    if radius2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth)


def add_cone(name, r1, r2, depth, loc, mat=None, vertices=8, rot=(0.0, 0.0, 0.0), smooth=False):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth)


def add_ico(name, radius, loc, mat=None, subdiv=1, scale=(1.0, 1.0, 1.0), rot=(0.0, 0.0, 0.0), smooth=False):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, smooth)


def add_sphere(name, radius, loc, mat=None, segments=16, rings=10, scale=(1.0, 1.0, 1.0), rot=(0.0, 0.0, 0.0), smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, smooth)


def add_torus(name, major, minor, loc, mat=None, major_seg=20, minor_seg=8, rot=(0.0, 0.0, 0.0), smooth=True):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=major_seg, minor_segments=minor_seg, location=loc, rotation=rot
    )
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth)


def add_plane(name, size_x, size_z, loc, mat, rot=(math.radians(90.0), 0.0, 0.0)):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (size_x, size_z, 1.0)
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, False)


def join(objs, name, origin=None):
    objs = [o for o in objs if o is not None]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    out = bpy.context.active_object
    out.name = name
    if origin is not None:
        bpy.context.scene.cursor.location = Vector(origin)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return out


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"


def save(name, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, name + ".blend")
    bpy.ops.wm.save_as_mainfile(filepath=path, check_existing=False)
    return path


# ----------------------------------------------------------------------------- 角色
def build_char_runner():
    reset()
    jacket = mat_pbr("RunnerJacket", "#16406b", metallic=0.15, roughness=0.3)
    jacket_dark = mat_pbr("RunnerArmor", "#0d1a30", metallic=0.55, roughness=0.32)
    pants = mat_pbr("RunnerPants", "#141d38", metallic=0.05, roughness=0.62)
    cream = mat_pbr("RunnerHelmet", "#fff4e0", metallic=0.1, roughness=0.24)
    visor = mat_emissive("RunnerVisor", "#0c4654", "#38e8ff", 5.0)
    accent = mat_emissive("RunnerAccent", "#5a2a10", "#ff9a3d", 2.6)
    pink = mat_emissive("RunnerPink", "#5a1238", "#ff4fa3", 2.4)
    cyan = mat_emissive("RunnerCyan", "#0a3c48", "#38e8ff", 4.2)
    shoe = mat_pbr("RunnerShoe", "#fff4e0", metallic=0.0, roughness=0.45)
    skin = mat_pbr("RunnerGlove", "#1a2440", metallic=0.1, roughness=0.5)

    root = bpy.data.objects.new("Runner", None)
    bpy.context.scene.collection.objects.link(root)

    # --- 腿（原点在髋部 z=0.86，x=±0.16） ---
    for side, sx in (("L", -1.0), ("R", 1.0)):
        hip = (sx * 0.16, 0.0, 0.86)
        parts = [
            add_box("thigh", (0.19, 0.22, 0.42), (hip[0], 0.0, hip[2] - 0.2), pants, bevel=0.055),
            add_box("knee", (0.165, 0.19, 0.1), (hip[0], 0.03, hip[2] - 0.42), jacket_dark, bevel=0.03),
            add_box("shin", (0.155, 0.18, 0.38), (hip[0], 0.0, hip[2] - 0.62), pants, bevel=0.045),
            add_box("stripe", (0.03, 0.02, 0.3), (hip[0] + sx * 0.085, 0.0, hip[2] - 0.62), cyan, bevel=0.0),
            add_box("shoe", (0.2, 0.36, 0.14), (hip[0], 0.09, hip[2] - 0.79), shoe, bevel=0.05),
            add_box("sole", (0.21, 0.37, 0.045), (hip[0], 0.09, hip[2] - 0.845), accent, bevel=0.015),
        ]
        leg = join(parts, "Leg" + side, origin=hip)
        leg.parent = root

    # --- 躯干（原点在髋部 z=0.86） ---
    o = (0.0, 0.0, 0.86)
    torso_parts = [
        add_box("pelvis", (0.4, 0.25, 0.2), (0.0, 0.0, 0.08), pants, bevel=0.055),
        add_box("chest", (0.52, 0.32, 0.46), (0.0, 0.0, 0.42), jacket, bevel=0.09),
        add_box("chest_plate", (0.3, 0.08, 0.22), (0.0, 0.15, 0.45), jacket_dark, bevel=0.035),
        add_box("chest_light", (0.13, 0.035, 0.07), (0.0, 0.195, 0.48), cyan, bevel=0.012),
        add_box("belt", (0.48, 0.33, 0.07), (0.0, 0.0, 0.2), jacket_dark, bevel=0.02),
        add_box("buckle", (0.1, 0.03, 0.06), (0.0, 0.175, 0.2), accent, bevel=0.012),
        add_box("shoulder_l", (0.15, 0.3, 0.13), (-0.3, 0.0, 0.58), jacket_dark, bevel=0.04),
        add_box("shoulder_r", (0.15, 0.3, 0.13), (0.3, 0.0, 0.58), jacket_dark, bevel=0.04),
        # 背包：深色壳 + 青色能量柱 + 橙色指示灯
        add_box("pack", (0.36, 0.2, 0.44), (0.0, -0.24, 0.44), jacket_dark, bevel=0.06),
        add_box("pack_core", (0.11, 0.045, 0.28), (0.0, -0.355, 0.44), cyan, bevel=0.025),
        add_box("pack_dot_l", (0.035, 0.03, 0.035), (-0.11, -0.35, 0.62), accent, bevel=0.008),
        add_box("pack_dot_r", (0.035, 0.03, 0.035), (0.11, -0.35, 0.62), accent, bevel=0.008),
        add_box("pack_trim", (0.38, 0.03, 0.05), (0.0, -0.345, 0.24), pink, bevel=0.01),
    ]
    torso = join(torso_parts, "Torso", origin=o)
    torso.parent = root

    # --- 头（原点在脖子顶部 z=1.42） ---
    hp = (0.0, 0.0, 1.42)
    head_parts = [
        add_cyl("neck", 0.07, 0.12, (0.0, 0.0, 0.04), skin, vertices=10),
        add_sphere("helmet", 0.175, (0.0, 0.01, 0.17), cream, segments=18, rings=12, scale=(0.96, 1.06, 1.0)),
        add_box("helmet_stripe", (0.05, 0.26, 0.05), (0.0, 0.01, 0.335), jacket, bevel=0.02),
        add_box("visor", (0.28, 0.075, 0.095), (0.0, 0.145, 0.185), visor, bevel=0.035),
        add_box("visor_side_l", (0.05, 0.16, 0.085), (-0.155, 0.06, 0.175), visor, bevel=0.02),
        add_box("visor_side_r", (0.05, 0.16, 0.085), (0.155, 0.06, 0.175), visor, bevel=0.02),
        add_box("ear_l", (0.035, 0.1, 0.1), (-0.175, 0.0, 0.16), pink, bevel=0.015),
        add_box("ear_r", (0.035, 0.1, 0.1), (0.175, 0.0, 0.16), pink, bevel=0.015),
        add_box("mouth_guard", (0.19, 0.06, 0.07), (0.0, 0.15, 0.085), jacket_dark, bevel=0.02),
    ]
    head = join(head_parts, "Head", origin=hp)
    head.parent = root

    # --- 手臂（原点在肩 z=1.36，x=±0.31） ---
    for side, sx in (("L", -1.0), ("R", 1.0)):
        sh = (sx * 0.31, 0.0, 1.36)
        parts = [
            add_cyl("shoulder_ball", 0.1, 0.17, (sh[0], 0.0, sh[2]), jacket_dark, vertices=12, rot=(0.0, math.radians(90.0), 0.0)),
            add_box("upper_arm", (0.145, 0.16, 0.32), (sh[0] + sx * 0.02, 0.0, sh[2] - 0.17), jacket, bevel=0.048),
            add_box("elbow", (0.13, 0.14, 0.1), (sh[0] + sx * 0.02, 0.02, sh[2] - 0.35), jacket_dark, bevel=0.035),
            add_box("forearm", (0.125, 0.14, 0.3), (sh[0] + sx * 0.02, 0.06, sh[2] - 0.5), jacket_dark, bevel=0.04),
            add_box("cuff", (0.135, 0.15, 0.05), (sh[0] + sx * 0.02, 0.065, sh[2] - 0.63), cyan, bevel=0.012),
            add_ico("hand", 0.085, (sh[0] + sx * 0.02, 0.075, sh[2] - 0.7), skin, subdiv=1, scale=(0.9, 1.0, 1.05), smooth=False),
        ]
        arm = join(parts, "Arm" + side, origin=sh)
        arm.parent = root

    # --- 围巾（原点在后颈，向后飘） ---
    sp = (0.0, -0.14, 1.4)
    scarf_parts = [
        add_box("scarf_knot", (0.3, 0.14, 0.12), (0.0, -0.14, 1.38), pink, bevel=0.045),
        add_box("scarf_tail_a", (0.13, 0.56, 0.055), (-0.07, -0.45, 1.35), pink, bevel=0.02, rot=(math.radians(-8.0), 0.0, math.radians(6.0))),
        add_box("scarf_tail_b", (0.1, 0.44, 0.05), (0.09, -0.4, 1.32), accent, bevel=0.018, rot=(math.radians(-12.0), 0.0, math.radians(-8.0))),
    ]
    scarf = join(scarf_parts, "Scarf", origin=sp)
    scarf.parent = root

    return save("char-runner", OUT_DIR)


# ----------------------------------------------------------------------------- 障碍
def obs_materials(prefix):
    return {
        "metal": mat_pbr(prefix + "Metal", "#2c3350", metallic=0.85, roughness=0.34),
        "dark": mat_pbr(prefix + "Dark", "#12162a", metallic=0.3, roughness=0.55),
        "orange": mat_emissive(prefix + "Orange", "#5a2508", "#ff7a2f", 4.4),
        "pink": mat_emissive(prefix + "Pink", "#561034", "#ff4fa3", 4.6),
        "cyan": mat_emissive(prefix + "Cyan", "#093b47", "#38e8ff", 4.6),
        "cream": mat_pbr(prefix + "Cream", "#fff4e0", metallic=0.2, roughness=0.3),
    }


def build_obstacle_block():
    reset()
    M = obs_materials("Block")
    parts = [
        add_box("body", (1.8, 0.8, 1.45), (0.0, 0.0, 0.725), M["dark"], bevel=0.09),
        add_box("frame_top", (1.86, 0.86, 0.12), (0.0, 0.0, 1.5), M["metal"], bevel=0.04),
        add_box("frame_bottom", (1.86, 0.86, 0.1), (0.0, 0.0, 0.06), M["metal"], bevel=0.035),
        add_box("stripe_a", (1.5, 0.03, 0.11), (0.0, -0.41, 1.12), M["orange"], bevel=0.02),
        add_box("stripe_b", (1.5, 0.03, 0.11), (0.0, -0.41, 0.74), M["pink"], bevel=0.02),
        add_box("stripe_c", (1.5, 0.03, 0.11), (0.0, 0.41, 1.12), M["orange"], bevel=0.02),
        add_box("stripe_d", (1.5, 0.03, 0.11), (0.0, 0.41, 0.74), M["pink"], bevel=0.02),
        add_box("side_a", (0.03, 0.56, 0.11), (-0.91, 0.0, 1.12), M["orange"], bevel=0.02),
        add_box("side_b", (0.03, 0.56, 0.11), (0.91, 0.0, 1.12), M["orange"], bevel=0.02),
        add_box("light_top", (0.5, 0.34, 0.07), (0.0, 0.0, 1.6), M["orange"], bevel=0.025),
        add_box("panel_l", (0.44, 0.04, 0.5), (-0.42, -0.405, 0.36), M["metal"], bevel=0.03),
        add_box("panel_r", (0.44, 0.04, 0.5), (0.42, -0.405, 0.36), M["metal"], bevel=0.03),
        add_box("panel_l2", (0.44, 0.04, 0.5), (-0.42, 0.405, 0.36), M["metal"], bevel=0.03),
        add_box("panel_r2", (0.44, 0.04, 0.5), (0.42, 0.405, 0.36), M["metal"], bevel=0.03),
    ]
    join(parts, "ObstacleBlock", origin=(0.0, 0.0, 0.0))
    return save("obstacle-block", OUT_DIR)


def build_obstacle_hurdle():
    reset()
    M = obs_materials("Hurdle")
    parts = []
    for sx in (-0.8, 0.8):
        parts.append(add_box("foot", (0.26, 0.62, 0.12), (sx, 0.0, 0.06), M["metal"], bevel=0.035))
        parts.append(add_box("leg", (0.16, 0.2, 0.62), (sx, 0.0, 0.36), M["dark"], bevel=0.04))
        parts.append(add_box("leg_glow", (0.05, 0.03, 0.42), (sx, -0.105, 0.4), M["cyan"], bevel=0.015))
    parts += [
        add_box("rail_top", (1.82, 0.26, 0.16), (0.0, 0.0, 0.68), M["metal"], bevel=0.05),
        add_box("rail_glow", (1.66, 0.045, 0.075), (0.0, -0.135, 0.69), M["cyan"], bevel=0.02),
        add_box("rail_glow_back", (1.66, 0.045, 0.075), (0.0, 0.135, 0.69), M["cyan"], bevel=0.02),
        add_box("rail_low", (1.6, 0.12, 0.09), (0.0, 0.0, 0.28), M["dark"], bevel=0.03),
        add_box("plate", (0.46, 0.05, 0.18), (0.0, -0.115, 0.68), M["cream"], bevel=0.02),
        add_box("plate_arrow", (0.3, 0.035, 0.06), (0.0, -0.15, 0.68), M["cyan"], bevel=0.015),
    ]
    join(parts, "ObstacleHurdle", origin=(0.0, 0.0, 0.0))
    return save("obstacle-hurdle", OUT_DIR)


def build_obstacle_beam():
    reset()
    M = obs_materials("Beam")
    parts = []
    for sx in (-0.86, 0.86):
        parts.append(add_box("post", (0.14, 0.4, 2.58), (sx, 0.0, 1.29), M["metal"], bevel=0.04))
        parts.append(add_box("post_base", (0.24, 0.56, 0.14), (sx, 0.0, 0.07), M["dark"], bevel=0.04))
        parts.append(add_box("post_glow", (0.045, 0.04, 0.5), (sx, -0.205, 1.12), M["pink"], bevel=0.015))
    parts += [
        add_box("top_beam", (1.86, 0.42, 0.42), (0.0, 0.0, 2.38), M["dark"], bevel=0.08),
        add_box("top_cap", (1.92, 0.48, 0.09), (0.0, 0.0, 2.61), M["metal"], bevel=0.035),
        add_box("hang_panel", (1.6, 0.12, 0.56), (0.0, 0.0, 1.52), M["dark"], bevel=0.05),
        add_box("warn_a", (1.46, 0.04, 0.085), (0.0, -0.075, 1.68), M["pink"], bevel=0.02),
        add_box("warn_b", (1.46, 0.04, 0.085), (0.0, -0.075, 1.4), M["pink"], bevel=0.02),
        add_box("warn_c", (1.46, 0.04, 0.085), (0.0, 0.075, 1.68), M["pink"], bevel=0.02),
        add_box("warn_d", (1.46, 0.04, 0.085), (0.0, 0.075, 1.4), M["pink"], bevel=0.02),
        add_box("lip", (1.7, 0.2, 0.1), (0.0, 0.0, 1.1), M["metal"], bevel=0.035),
        add_box("lip_glow", (1.5, 0.045, 0.055), (0.0, -0.105, 1.09), M["pink"], bevel=0.015),
        add_box("top_glow", (1.2, 0.04, 0.1), (0.0, -0.215, 2.38), M["pink"], bevel=0.02),
    ]
    join(parts, "ObstacleBeam", origin=(0.0, 0.0, 0.0))
    return save("obstacle-beam", OUT_DIR)


# ----------------------------------------------------------------------------- 道具
def build_pickup_coin():
    reset()
    gold = mat_pbr("CoinGold", "#ffb02e", metallic=0.9, roughness=0.22, emit="#ff9a3d", emit_strength=1.15)
    rim = mat_pbr("CoinRim", "#ffe08a", metallic=0.95, roughness=0.16, emit="#ffd27a", emit_strength=0.6)
    parts = [
        add_torus("ring", 0.225, 0.058, (0.0, 0.0, 0.0), gold, major_seg=6, minor_seg=8, rot=(math.radians(90.0), 0.0, 0.0), smooth=False),
        add_torus("rim", 0.225, 0.024, (0.0, 0.0, 0.0), rim, major_seg=6, minor_seg=4, rot=(math.radians(90.0), 0.0, 0.0), smooth=False),
        add_ico("gem", 0.115, (0.0, 0.0, 0.0), gold, subdiv=1, scale=(1.0, 0.42, 1.25), rot=(0.0, 0.0, 0.0)),
        add_box("slot", (0.035, 0.11, 0.13), (0.0, 0.0, 0.0), rim, bevel=0.01, rot=(0.0, math.radians(45.0), 0.0)),
    ]
    join(parts, "PickupCoin", origin=(0.0, 0.0, 0.0))
    return save("pickup-coin", OUT_DIR)


def build_pickup_shield():
    reset()
    green = mat_emissive("ShieldGreen", "#0f4a3a", "#4dffb8", 2.8)
    mint = mat_pbr("ShieldMint", "#d8fff2", metallic=0.15, roughness=0.22, emit="#4dffb8", emit_strength=1.1)
    dark = mat_pbr("ShieldDark", "#10243a", metallic=0.6, roughness=0.3)
    parts = [
        add_cyl("hex_outer", 0.38, 0.08, (0.0, 0.0, 0.0), dark, vertices=6, rot=(math.radians(90.0), 0.0, 0.0), smooth=False),
        add_cyl("hex_mid", 0.32, 0.1, (0.0, 0.0, 0.0), green, vertices=6, rot=(math.radians(90.0), 0.0, 0.0), smooth=False),
        add_cyl("hex_inner", 0.2, 0.115, (0.0, 0.0, 0.0), dark, vertices=6, rot=(math.radians(90.0), 0.0, 0.0), smooth=False),
        add_box("cross_h", (0.24, 0.035, 0.075), (0.0, -0.07, 0.0), mint, bevel=0.02),
        add_box("cross_v", (0.075, 0.035, 0.24), (0.0, -0.07, 0.0), mint, bevel=0.02),
        add_torus("halo", 0.44, 0.02, (0.0, 0.0, 0.0), mint, major_seg=6, minor_seg=4, rot=(math.radians(90.0), 0.0, 0.0), smooth=False),
    ]
    join(parts, "PickupShield", origin=(0.0, 0.0, 0.0))
    return save("pickup-shield", OUT_DIR)


def build_pickup_magnet():
    reset()
    pink = mat_emissive("MagnetPink", "#57103a", "#ff4fa3", 2.8)
    dark = mat_pbr("MagnetDark", "#1a2440", metallic=0.7, roughness=0.3)
    tip = mat_emissive("MagnetTip", "#5a2a0a", "#ff9a3d", 3.4)
    parts = [
        add_box("leg_l", (0.15, 0.16, 0.38), (-0.2, 0.0, 0.08), pink, bevel=0.055),
        add_box("leg_r", (0.15, 0.16, 0.38), (0.2, 0.0, 0.08), pink, bevel=0.055),
        add_box("base", (0.55, 0.16, 0.17), (0.0, 0.0, -0.15), pink, bevel=0.06),
        add_box("tip_l", (0.16, 0.17, 0.11), (-0.2, 0.0, 0.3), tip, bevel=0.035),
        add_box("tip_r", (0.16, 0.17, 0.11), (0.2, 0.0, 0.3), tip, bevel=0.035),
        add_box("core_l", (0.06, 0.03, 0.25), (-0.2, -0.09, 0.08), dark, bevel=0.02),
        add_box("core_r", (0.06, 0.03, 0.25), (0.2, -0.09, 0.08), dark, bevel=0.02),
        add_torus("halo", 0.44, 0.022, (0.0, 0.0, 0.04), tip, major_seg=20, minor_seg=6, rot=(math.radians(90.0), 0.0, 0.0)),
    ]
    join(parts, "PickupMagnet", origin=(0.0, 0.0, 0.0))
    return save("pickup-magnet", OUT_DIR)


# ----------------------------------------------------------------------------- 场景套件
LEN = 36.0
ROAD_W = 7.4


def road_base(M):
    parts = [
        add_box("road", (ROAD_W, LEN, 0.3), (0.0, LEN / 2, -0.15), M["road"]),
        add_box("ground_l", (34.0, LEN, 0.3), (-ROAD_W / 2 - 17.0, LEN / 2, -0.24), M["ground"]),
        add_box("ground_r", (34.0, LEN, 0.3), (ROAD_W / 2 + 17.0, LEN / 2, -0.24), M["ground"]),
    ]
    for sx in (-1, 1):
        parts.append(add_box("curb", (0.46, LEN, 0.24), (sx * (ROAD_W / 2 + 0.23), LEN / 2, 0.02), M["curb"]))
        parts.append(add_box("curb_strip", (0.14, LEN, 0.06), (sx * (ROAD_W / 2 - 0.22), LEN / 2, 0.04), M["strip"]))
        parts.append(add_box("shoulder_edge", (0.09, LEN, 0.045), (sx * (ROAD_W / 2 - 0.09), LEN / 2, 0.03), M["dash"]))
    y = 0.6
    while y < LEN - 2.2:
        for lx in (-1.1, 1.1):
            parts.append(add_box("dash", (0.11, 2.0, 0.022), (lx, y + 1.0, 0.012), M["dash"]))
        y += 4.4
    return parts


def build_env_city():
    reset()
    M = {
        "road": mat_pbr("CityRoad", "#1a2542", metallic=0.5, roughness=0.27),
        "ground": mat_pbr("CityGround", "#0e1328", metallic=0.2, roughness=0.7),
        "curb": mat_pbr("CityCurb", "#2b3a68", metallic=0.3, roughness=0.5),
        "strip": mat_emissive("CityStrip", "#093c48", "#38e8ff", 3.6),
        "dash": mat_pbr("CityDash", "#fff4e0", metallic=0.0, roughness=0.5, emit="#fff4e0", emit_strength=0.55),
        "bldg": mat_pbr("CityBuilding", "#191c45", metallic=0.25, roughness=0.62),
        "bldg_dark": mat_pbr("CityBuildingDark", "#0f1233", metallic=0.2, roughness=0.7),
        "neon_cyan": mat_emissive("CityNeonCyan", "#0a3c48", "#38e8ff", 3.8),
        "neon_pink": mat_emissive("CityNeonPink", "#4c0f32", "#ff4fa3", 4.2),
        "neon_orange": mat_emissive("CityNeonOrange", "#55250a", "#ff9a3d", 3.6),
        "window": mat_emissive("CityWindow", "#3a2a18", "#ffcf8a", 1.3),
        "sign_a": mat_textured("CitySignA", os.path.join(TEX_DIR, "tex-neon-sign-a.jpg"), 2.1),
        "sign_b": mat_textured("CitySignB", os.path.join(TEX_DIR, "tex-neon-sign-b.jpg"), 2.1),
    }
    rnd = random.Random(4201)
    parts = road_base(M)

    # 两侧楼群：深紫 + 霓虹腰线 + 窗格
    for i in range(7):
        sx = -1.0 if i % 2 == 0 else 1.0
        w = rnd.uniform(5.0, 8.0)  # 沿 y 的宽度
        d = rnd.uniform(6.0, 9.0)  # 沿 x 的进深
        h = rnd.uniform(11.0, 23.0)
        cy = 2.5 + i * (LEN / 7.0) + rnd.uniform(-0.6, 0.6)
        cx = sx * (ROAD_W / 2 + 1.6 + d / 2)
        mat = M["bldg"] if i % 3 else M["bldg_dark"]
        parts.append(add_box("bldg", (d, w, h), (cx, cy, h / 2), mat, bevel=0.22))
        inner_x = cx - sx * (d / 2 + 0.04)
        # 霓虹腰线（朝路一侧）
        band_mat = (M["neon_cyan"], M["neon_pink"], M["neon_orange"])[i % 3]
        for j in range(2):
            bz = rnd.uniform(4.5, h - 2.5)
            parts.append(add_box("band", (0.07, w * 0.86, 0.16), (inner_x, cy, bz), band_mat))
        # 竖向灯带
        parts.append(add_box("vstrip", (0.07, 0.14, h * rnd.uniform(0.45, 0.75)), (inner_x, cy + rnd.uniform(-w * 0.32, w * 0.32), h * 0.45), band_mat))
        # 窗格（2 列 × 3~5 行）
        cols = 2
        rows = rnd.randint(3, 5)
        for c in range(cols):
            for r in range(rows):
                wy = cy + (c - (cols - 1) / 2) * (w * 0.34)
                wz = 3.2 + r * ((h - 4.6) / max(1, rows - 1)) if rows > 1 else h * 0.5
                parts.append(add_box("win", (0.05, w * 0.18, 0.62), (inner_x, wy, wz), M["window"]))

    # 远景剪影楼群
    for i, (x, y, w, d, h) in enumerate(
        [(-24, 6, 7, 6, 32), (-27, 20, 9, 6, 40), (25, 10, 8, 6, 36), (28, 26, 9, 6, 44), (22, 33, 6, 5, 26)]
    ):
        parts.append(add_box("far_bldg", (d, w, h), (x, y, h / 2), M["bldg_dark"]))

    # 路灯 4 盏（左右交替）
    for i, y in enumerate((5.0, 13.5, 22.5, 31.0)):
        sx = -1.0 if i % 2 == 0 else 1.0
        px = sx * (ROAD_W / 2 + 0.85)
        mat_l = M["neon_orange"] if i % 2 == 0 else M["neon_cyan"]
        parts.append(add_cyl("pole", 0.075, 4.6, (px, y, 2.3), M["bldg_dark"], vertices=8))
        parts.append(add_box("arm", (0.14, 0.14, 0.86), (px - sx * 0.06, y, 4.72), M["bldg_dark"], bevel=0.04))
        parts.append(add_box("lamp", (0.5, 0.2, 0.1), (px - sx * 0.36, y, 5.08), mat_l, bevel=0.035))

    # 龙门霓虹灯架（y=19）
    gy = 19.0
    for sx in (-1.0, 1.0):
        parts.append(add_box("gate_pylon", (0.42, 0.48, 6.2), (sx * 5.15, gy, 3.1), M["bldg_dark"], bevel=0.08))
        parts.append(add_box("gate_pylon_glow", (0.1, 0.06, 5.4), (sx * 5.15, gy - 0.27, 3.1), M["neon_cyan"]))
    parts.append(add_box("gate_beam", (10.74, 0.5, 0.5), (0.0, gy, 6.25), M["bldg_dark"], bevel=0.09))
    parts.append(add_box("gate_beam_glow", (10.0, 0.09, 0.12), (0.0, gy - 0.26, 6.05), M["neon_cyan"]))
    parts.append(add_box("gate_beam_glow2", (10.0, 0.09, 0.07), (0.0, gy - 0.26, 6.42), M["neon_pink"]))

    # 两块霓虹招牌（朝向迎面跑来的玩家，法线 -Y）
    for (sx, sy, sz, mat_s) in ((-1, 12.0, 6.8, M["sign_a"]), (1, 28.5, 7.0, M["sign_b"])):
        bx = sx * (ROAD_W / 2 + 3.6)
        parts.append(add_box("sign_frame", (4.7, 0.24, 4.7), (bx, sy + 0.16, sz), M["bldg_dark"], bevel=0.08))
        parts.append(add_box("sign_brace", (0.3, 0.3, sz - 0.4), (bx, sy + 0.3, (sz - 0.4) / 2), M["bldg_dark"], bevel=0.05))
        sign = add_plane("sign_face", 4.4, 4.4, (bx, sy, sz), mat_s)
        parts.append(sign)
        # 招牌下方的光池（贴地发光片）
    mesh = join(parts, "EnvCity", origin=(0.0, 0.0, 0.0))
    return save("env-city", OUT_DIR)


def build_env_canyon():
    reset()
    M = {
        "road": mat_pbr("CanyonRoad", "#3a2420", metallic=0.35, roughness=0.38),
        "ground": mat_pbr("CanyonGround", "#7a3620", metallic=0.0, roughness=0.92),
        "curb": mat_pbr("CanyonCurb", "#8f3d24", metallic=0.0, roughness=0.88),
        "strip": mat_emissive("CanyonStrip", "#5a2508", "#ff9a3d", 3.4),
        "dash": mat_pbr("CanyonDash", "#ffe0b0", metallic=0.0, roughness=0.5, emit="#ffd08a", emit_strength=0.55),
        "rock_a": mat_pbr("CanyonRockA", "#b04c2a", metallic=0.0, roughness=0.92),
        "rock_b": mat_pbr("CanyonRockB", "#7a2f1c", metallic=0.0, roughness=0.94),
        "rock_c": mat_pbr("CanyonRockC", "#d97a3e", metallic=0.0, roughness=0.9),
        "crystal": mat_emissive("CanyonCrystal", "#0d4b56", "#38e8ff", 3.2),
        "crystal_warm": mat_emissive("CanyonCrystalWarm", "#5a2208", "#ffb347", 2.4),
    }
    rnd = random.Random(4202)
    parts = road_base(M)

    # 两侧台地 / 岩柱 / 巨石
    for i in range(9):
        sx = -1.0 if i % 2 == 0 else 1.0
        y = 1.5 + i * 4.1 + rnd.uniform(-0.8, 0.8)
        kind = i % 3
        if kind == 0:
            # 层叠台地
            h = rnd.uniform(7.0, 13.0)
            x = sx * rnd.uniform(9.5, 13.0)
            for lvl in range(3):
                rr = 3.6 - lvl * 0.85
                parts.append(add_cyl("mesa", rr, h / 3 + 0.4, (x + rnd.uniform(-0.4, 0.4), y, (h / 3) * (lvl + 0.5)), M["rock_a"] if lvl % 2 == 0 else M["rock_b"], vertices=7, smooth=False))
        elif kind == 1:
            # 石柱
            h = rnd.uniform(6.0, 11.0)
            x = sx * rnd.uniform(6.2, 8.4)
            r = rnd.uniform(1.0, 1.7)
            parts.append(add_cyl("pillar", r, h, (x, y, h / 2), M["rock_c"] if i % 2 else M["rock_a"], vertices=7, radius2=r * 0.72, smooth=False))
            parts.append(add_ico("cap", r * 1.05, (x, y, h + 0.3), M["rock_b"], subdiv=1, scale=(1.0, 1.0, 0.5)))
        else:
            # 近路巨石堆
            for b in range(3):
                bx = sx * rnd.uniform(5.2, 7.4)
                by = y + rnd.uniform(-1.6, 1.6)
                s = rnd.uniform(0.7, 1.6)
                parts.append(add_ico("boulder", s, (bx, by, s * 0.55), (M["rock_a"], M["rock_b"], M["rock_c"])[b % 3], subdiv=1, scale=(1.2, 1.0, 0.8), rot=(rnd.uniform(-0.3, 0.3), rnd.uniform(0, 3.1), rnd.uniform(-0.3, 0.3))))

    # 发光水晶簇（近路两侧，6 簇）
    for i, (sx, y) in enumerate(((-1, 6.5), (1, 10.5), (-1, 17.5), (1, 23.0), (-1, 29.5), (1, 33.0))):
        bx = sx * rnd.uniform(5.0, 6.0)
        mat_c = M["crystal"] if i % 4 != 2 else M["crystal_warm"]
        for k in range(4):
            h = rnd.uniform(0.9, 2.3)
            ox = rnd.uniform(-0.45, 0.45)
            oy = rnd.uniform(-0.45, 0.45)
            rot = (rnd.uniform(-0.35, 0.35), rnd.uniform(-0.35, 0.35), 0.0)
            parts.append(add_cone("crystal", 0.24, 0.02, h, (bx + ox, y + oy, h * 0.45), mat_c, vertices=5, rot=rot))

    # 石拱门（y=19.5，横跨路面）
    for k in range(7):
        ang = math.radians(18.0 + k * 24.0)
        ax = math.cos(ang) * 5.4
        az = 6.4 + math.sin(ang) * 4.6
        parts.append(add_box("arch_stone", (1.05, 1.2, 0.85), (ax, 19.5, az), M["rock_c"] if k % 2 else M["rock_a"], bevel=0.12, rot=(0.0, -ang + math.radians(90.0), 0.0)))
    for sx in (-1.0, 1.0):
        parts.append(add_cyl("arch_base", 0.75, 7.2, (sx * 5.4, 19.5, 3.6), M["rock_b"], vertices=7, radius2=0.55, smooth=False))

    # 远景台地剪影
    for (x, y, w, h) in [(-20, 8, 8, 16), (-24, 24, 10, 22), (21, 14, 9, 19), (24, 30, 10, 24)]:
        parts.append(add_box("far_mesa", (w, 7.0, h), (x, y, h / 2 - 0.5), M["rock_b"], bevel=0.5))

    join(parts, "EnvCanyon", origin=(0.0, 0.0, 0.0))
    return save("env-canyon", OUT_DIR)


def build_env_snow():
    reset()
    M = {
        "road": mat_pbr("SnowRoad", "#1d3352", metallic=0.42, roughness=0.2),
        "ground": mat_pbr("SnowGround", "#dfeefc", metallic=0.0, roughness=0.86),
        "curb": mat_pbr("SnowCurb", "#d5e9fb", metallic=0.0, roughness=0.8),
        "strip": mat_emissive("SnowStrip", "#0a3f4a", "#38e8ff", 3.4),
        "dash": mat_pbr("SnowDash", "#f4fbff", metallic=0.0, roughness=0.45, emit="#cfe8ff", emit_strength=0.6),
        "ice": mat_pbr("SnowIce", "#6fc9f2", metallic=0.15, roughness=0.14, emit="#38e8ff", emit_strength=0.55),
        "ice_dark": mat_pbr("SnowIceDark", "#2c6a9e", metallic=0.25, roughness=0.2, emit="#38e8ff", emit_strength=0.3),
        "pine": mat_pbr("SnowPine", "#0f4034", metallic=0.0, roughness=0.82),
        "snow": mat_pbr("SnowCap", "#fff8ee", metallic=0.0, roughness=0.85),
        "bark": mat_pbr("SnowBark", "#3d2a22", metallic=0.0, roughness=0.85),
        "aurora": mat_emissive("SnowAurora", "#0f4a3c", "#4dffb8", 2.6),
        "flag_purple": mat_emissive("SnowFlagPurple", "#2a1455", "#a05cff", 1.9),
        "flag_orange": mat_emissive("SnowFlagOrange", "#5a2a0a", "#ff9a3d", 2.2),
    }
    rnd = random.Random(4203)
    parts = road_base(M)

    # 雪堆（路缘外的起伏雪丘）
    for i in range(10):
        sx = -1.0 if i % 2 == 0 else 1.0
        y = 1.8 + i * 3.6
        parts.append(add_ico("snow_mound", rnd.uniform(1.6, 2.6), (sx * rnd.uniform(6.2, 8.6), y, 0.05), M["snow"], subdiv=1, scale=(1.4, 1.8, 0.42)))
        parts.append(add_ico("snow_mound2", rnd.uniform(1.0, 1.6), (sx * rnd.uniform(5.2, 6.0), y + 1.5, 0.0), M["snow"], subdiv=1, scale=(1.3, 1.5, 0.35)))

    # 雪松（3 层锥体 + 雪帽）
    for i in range(8):
        sx = -1.0 if i % 2 == 0 else 1.0
        x = sx * rnd.uniform(7.8, 11.5)
        y = 2.2 + i * 4.3 + rnd.uniform(-0.7, 0.7)
        h = rnd.uniform(4.6, 7.6)
        parts.append(add_cyl("trunk", 0.17, h * 0.3, (x, y, h * 0.15), M["bark"], vertices=6))
        for tier in range(3):
            r = (1.5 - tier * 0.38) * (h / 6.0)
            z = h * (0.26 + tier * 0.22)
            th = h * 0.34
            parts.append(add_cone("pine", r, 0.02, th, (x, y, z + th * 0.2), M["pine"], vertices=7, rot=(0.0, 0.0, rnd.uniform(0, 1.0))))
            parts.append(add_cone("pine_snow", r * 0.82, 0.01, th * 0.46, (x, y, z + th * 0.46), M["snow"], vertices=7, rot=(0.0, 0.0, rnd.uniform(0, 1.0))))

    # 冰晶柱（4 根，两侧交替）
    for i, (sx, y) in enumerate(((-1, 7.5), (1, 14.0), (-1, 25.0), (1, 30.5))):
        x = sx * rnd.uniform(6.0, 7.2)
        h = rnd.uniform(6.2, 9.8)
        mat = M["ice"] if i % 2 == 0 else M["ice_dark"]
        parts.append(add_cyl("ice_col", 0.72, h, (x, y, h / 2), mat, vertices=6, radius2=0.5, smooth=False))
        parts.append(add_cyl("ice_col2", 0.44, h * 0.62, (x + sx * 0.9, y + 0.9, h * 0.31), M["ice_dark"], vertices=6, radius2=0.3, smooth=False))
        parts.append(add_ico("ice_top", 0.62, (x, y, h + 0.1), M["ice"], subdiv=1, scale=(1.0, 1.0, 0.5)))

    # 冰拱门（y=19.5）
    for sx in (-1.0, 1.0):
        parts.append(add_box("ice_pylon", (0.62, 0.72, 5.8), (sx * 5.05, 19.5, 2.9), M["ice_dark"], bevel=0.12))
        parts.append(add_box("ice_pylon_glow", (0.12, 0.06, 5.0), (sx * 5.05, 19.1, 2.9), M["aurora"]))
    parts.append(add_box("ice_beam", (10.6, 0.78, 0.66), (0.0, 19.5, 5.95), M["ice"], bevel=0.16))
    parts.append(add_box("ice_beam_cap", (8.6, 0.6, 0.24), (0.0, 19.5, 6.4), M["snow"], bevel=0.1))
    for k in range(5):
        parts.append(add_cyl("icicle", 0.11, rnd.uniform(0.5, 1.2), (-3.2 + k * 1.6, 19.5, 5.35), M["ice"], vertices=5, radius2=0.0, rot=(math.pi, 0.0, 0.0), smooth=False))

    # 极光旗幡（4 面）
    for i, (sx, y, mat_f) in enumerate(((-1, 4.0, M["flag_orange"]), (1, 10.0, M["aurora"]), (-1, 22.0, M["flag_purple"]), (1, 29.0, M["flag_orange"]))):
        px = sx * (ROAD_W / 2 + 0.95)
        parts.append(add_cyl("flag_pole", 0.06, 4.4, (px, y, 2.2), M["ice_dark"], vertices=6))
        parts.append(add_box("flag", (0.05, 0.9, 1.3), (px, y - 0.45, 3.65), mat_f, bevel=0.02))

    # 远山剪影
    for (x, y, r, h) in [(-18, 8, 9, 15), (-23, 25, 11, 20), (19, 12, 9, 17), (23, 30, 12, 22)]:
        parts.append(add_cone("far_mtn", r, 0.2, h, (x, y, h / 2 - 0.6), M["ice_dark"], vertices=5, smooth=False))
        parts.append(add_cone("far_mtn_snow", r * 0.44, 0.1, h * 0.4, (x, y, h * 0.8 - 0.6), M["snow"], vertices=5, smooth=False))

    join(parts, "EnvSnow", origin=(0.0, 0.0, 0.0))
    return save("env-snow", OUT_DIR)


BUILDERS = {
    "char-runner": build_char_runner,
    "obstacle-block": build_obstacle_block,
    "obstacle-hurdle": build_obstacle_hurdle,
    "obstacle-beam": build_obstacle_beam,
    "pickup-coin": build_pickup_coin,
    "pickup-shield": build_pickup_shield,
    "pickup-magnet": build_pickup_magnet,
    "env-city": build_env_city,
    "env-canyon": build_env_canyon,
    "env-snow": build_env_snow,
}


def main():
    global OUT_DIR
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", default=HERE)
    parser.add_argument("--only", default="")
    args = parser.parse_args(argv)
    OUT_DIR = os.path.abspath(args.out_dir)
    names = [n.strip() for n in args.only.split(",") if n.strip()] or list(BUILDERS.keys())
    results = []
    for name in names:
        if name not in BUILDERS:
            raise SystemExit("unknown asset builder: " + name)
        path = BUILDERS[name]()
        results.append({"name": name, "blend": os.path.relpath(path, ROOT).replace("\\", "/"), "bytes": os.path.getsize(path)})
    print("[lane-blender] " + json.dumps({"ok": True, "built": results}, ensure_ascii=False))


if __name__ == "__main__":
    main()