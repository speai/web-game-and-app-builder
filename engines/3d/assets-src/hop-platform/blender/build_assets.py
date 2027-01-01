#!/usr/bin/env python3
"""hop-platform（高空跳台 / Sky Hopper）0.10.0 原创资产：Blender 5.3 程序化建模。
模型清单（10 个 GLB）：player（Q 版骨骼角色 idle/jump/land）、platform-garden / platform-cloud / platform-night、
spring、star、goal、env-garden / env-cloud / env-night。
只使用 Blender 自带 bpy；角色与机关全部原创，贴图由本地 ComfyUI 生成后嵌入对应平台 GLB。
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
TEX_DIR = os.path.join(ROOT, "apps", "hop-platform", "public", "assets", "textures")
BONE_OF = {}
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


# ============================================================================
# 1) 角色：Q 版「星跃旅人」（骨骼动画 idle / jump / land）
# ============================================================================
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
    except Exception as exc:
        print("[hop-blender] action slot note:", exc)


def build_player():
    reset_scene()
    M = {
        "skin": mat_pbr("PlayerSkin", "#ffe0c2", roughness=0.5, coat=0.1),
        "suit": mat_pbr("PlayerSuit", "#2fa8ff", roughness=0.38, coat=0.35),
        "suit_deep": mat_pbr("PlayerSuitDeep", "#1557b8", roughness=0.45),
        "cream": mat_pbr("PlayerCream", "#fff6e2", roughness=0.5),
        "gold": mat_pbr("PlayerGold", "#ffcf5c", metallic=0.75, roughness=0.25, emit="#ffb733", emit_strength=0.45),
        "glow": mat_pbr("PlayerGlow", "#b8f2ff", roughness=0.2, emit="#62d8ff", emit_strength=2.4),
        "eye": mat_pbr("PlayerEye", "#1d2740", roughness=0.12, coat=0.9),
        "white": mat_pbr("PlayerWhite", "#ffffff", roughness=0.15, emit="#ffffff", emit_strength=0.5),
        "scarf": mat_pbr("PlayerScarf", "#ff7b5c", roughness=0.55),
        "cheek": mat_pbr("PlayerCheek", "#ff9e9e", roughness=0.6),
    }
    # 腿 / 靴
    for sx, tag in ((-1, "L"), (1, "R")):
        box(f"Leg{tag}", (0.19, 0.2, 0.2), (sx * 0.15, 0.0, 0.16), M["suit_deep"], bevel=0.05, bone=f"leg{tag}")
        box(f"Boot{tag}", (0.23, 0.33, 0.17), (sx * 0.15, -0.05, 0.085), M["cream"], bevel=0.06, bone=f"leg{tag}")
        box(f"BootTrim{tag}", (0.25, 0.1, 0.07), (sx * 0.15, -0.13, 0.13), M["gold"], bevel=0.025, bone=f"leg{tag}")
    # 身体（宇航毛绒连体服 + 腰带 + 星徽）
    sphere("Body", 0.34, (0, 0, 0.46), M["suit"], scale=(1.0, 0.9, 0.98), bone="body")
    sphere("Belly", 0.24, (0, -0.19, 0.43), M["cream"], scale=(0.95, 0.55, 0.95), bone="body")
    torus("Belt", 0.31, 0.035, (0, 0, 0.33), M["gold"], mseg=24, nseg=7, bone="body")
    star_mesh("ChestStar", 0.105, 0.048, 0.035, (0, -0.305, 0.5), M["gold"], bone="body")
    # 围巾（飘带）
    torus("ScarfRing", 0.24, 0.06, (0, 0, 0.7), M["scarf"], mseg=20, nseg=8, bone="body")
    box("ScarfTail", (0.14, 0.42, 0.07), (0.24, 0.24, 0.66), M["scarf"], rot=(0.4, 0.2, -0.35), bevel=0.025, bone="body")
    # 手臂
    for sx, tag in ((-1, "L"), (1, "R")):
        sphere(f"Arm{tag}", 0.13, (sx * 0.36, 0.0, 0.5), M["suit"], scale=(0.95, 0.95, 1.25), bone=f"arm{tag}")
        sphere(f"Hand{tag}", 0.11, (sx * 0.4, -0.04, 0.36), M["skin"], bone=f"arm{tag}")
        torus(f"Cuff{tag}", 0.105, 0.028, (sx * 0.4, -0.02, 0.4), M["gold"], mseg=16, nseg=6, bone=f"arm{tag}")
    # 头（大头 Q 版）
    sphere("Head", 0.42, (0, 0, 1.07), M["skin"], seg=24, rings=16, scale=(1.0, 0.94, 0.95), bone="head")
    # 兜帽 / 头发（深蓝头盔壳 + 金色边）
    sphere("Hood", 0.445, (0, 0.07, 1.1), M["suit_deep"], seg=24, rings=16, scale=(1.02, 0.95, 0.96), bone="head")
    torus("HoodRim", 0.4, 0.045, (0, -0.16, 1.12), M["gold"], rot=(0.22, 0, 0), mseg=24, nseg=7, bone="head")
    # 耳朵 / 星触角（左右各一，可随动作摆动）
    for sx, tag in ((-1, "L"), (1, "R")):
        cyl(f"Ear{tag}", 0.13, 0.34, (sx * 0.44, 0.02, 1.3), M["suit"], rot=(0, sx * 0.55, 0), verts=10, r2=0.03, bone=f"ear{tag}")
        sphere(f"EarTip{tag}", 0.085, (sx * 0.54, 0.02, 1.47), M["glow"], bone=f"ear{tag}")
    # 脸
    for sx in (-1, 1):
        sphere(f"Eye{sx}", 0.085, (sx * 0.16, -0.385, 1.07), M["eye"], scale=(0.9, 0.5, 1.15), bone="head")
        sphere(f"EyeGlint{sx}", 0.03, (sx * 0.15 - 0.025, -0.44, 1.115), M["white"], bone="head")
        sphere(f"Cheek{sx}", 0.06, (sx * 0.27, -0.33, 0.97), M["cheek"], scale=(1.2, 0.4, 0.75), bone="head")
    sphere("Nose", 0.025, (0, -0.43, 1.02), M["gold"], bone="head")
    # 嘴（弧形小微笑 → 用小圆角盒）
    box("Mouth", (0.12, 0.04, 0.035), (0, -0.395, 0.94), M["eye"], bevel=0.015, bone="head")
    # 小披风 / 背包星星
    box("Cape", (0.42, 0.1, 0.4), (0, 0.28, 0.52), M["scarf"], rot=(-0.2, 0, 0), bevel=0.04, bone="body")
    star_mesh("BackStar", 0.16, 0.07, 0.05, (0, 0.36, 0.58), M["glow"], bone="body")

    # 骨架
    arm_data = bpy.data.armatures.new("Rig")
    arm = bpy.data.objects.new("Rig", arm_data)
    bpy.context.collection.objects.link(arm)
    _activate(arm)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    root = eb.new("root"); root.head = (0, 0, 0); root.tail = (0, 0, 0.14)
    body = eb.new("body"); body.head = (0, 0, 0.14); body.tail = (0, 0, 0.68); body.parent = root
    head = eb.new("head"); head.head = (0, 0, 0.68); head.tail = (0, 0, 1.26); head.parent = body
    for name, sx in (("earL", -1), ("earR", 1)):
        b = eb.new(name); b.head = (sx * 0.36, 0, 1.18); b.tail = (sx * 0.56, 0, 1.48); b.parent = head
    for name, sx in (("armL", -1), ("armR", 1)):
        b = eb.new(name); b.head = (sx * 0.3, 0, 0.58); b.tail = (sx * 0.44, -0.04, 0.34); b.parent = body
    for name, sx in (("legL", -1), ("legR", 1)):
        b = eb.new(name); b.head = (sx * 0.15, 0, 0.26); b.tail = (sx * 0.15, 0, 0.02); b.parent = root
    bpy.ops.object.mode_set(mode="OBJECT")

    # 合并 + 顶点组绑定
    meshes = [o for o in list(bpy.context.scene.objects) if o.type == "MESH"]
    for o in meshes:
        bone = BONE_OF.get(o.name)
        if bone is None:
            raise RuntimeError("unmapped character part: " + o.name)
        vg = o.vertex_groups.new(name=bone)
        vg.add(list(range(len(o.data.vertices))), 1.0, "REPLACE")
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    mesh = bpy.context.view_layer.objects.active
    mesh.name = "BodyMesh"; mesh.data.name = "BodyMeshMesh"
    mesh.parent = arm
    mod = mesh.modifiers.new("Armature", "ARMATURE"); mod.object = arm

    # 三段动作：idle / jump / land（存入 NLA 轨道，glTF 导出为 animation）
    ad = arm.animation_data_create()
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"

    def reset_pose():
        for pb in arm.pose.bones:
            pb.location = (0, 0, 0); pb.rotation_euler = (0, 0, 0); pb.scale = (1, 1, 1)

    def key(frame, bone, loc=None, rot=None, scale=None):
        pb = arm.pose.bones[bone]
        if loc is not None:
            pb.location = loc; pb.keyframe_insert(data_path="location", frame=frame)
        if rot is not None:
            pb.rotation_euler = rot; pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if scale is not None:
            pb.scale = scale; pb.keyframe_insert(data_path="scale", frame=frame)

    def begin(name):
        reset_pose()
        act = bpy.data.actions.new(name)
        _bind_new_action(arm, act)
        return act

    def stash(act, name):
        slot = getattr(arm.animation_data, "action_slot", None)
        arm.animation_data.action = None
        track = arm.animation_data.nla_tracks.new(); track.name = name
        strip = track.strips.new(name, int(act.frame_range[0]), act); strip.name = name
        try:
            if slot is not None and hasattr(strip, "action_slot") and strip.action_slot is None:
                strip.action_slot = slot
        except Exception as exc:
            print("[hop-blender] strip slot note:", exc)

    # idle：1.5s 呼吸 + 手臂摆动 + 耳朵摇
    act = begin("idle")
    for fr, bz, hx, hz, eL, eR, aL, aR in (
        (1, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0),
        (10, 0.035, 0.06, 0.05, 0.2, -0.18, 0.22, -0.18),
        (19, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0),
        (28, -0.025, -0.05, -0.04, -0.16, 0.2, -0.16, 0.24),
        (37, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0),
    ):
        key(fr, "body", (0, 0, bz), (0, 0, 0))
        key(fr, "head", None, (hx, 0, hz))
        key(fr, "earL", None, (0, 0, eL)); key(fr, "earR", None, (0, 0, eR))
        key(fr, "armL", None, (aL, 0, 0.18)); key(fr, "armR", None, (aR, 0, -0.18))
        key(fr, "legL", None, (0, 0, 0)); key(fr, "legR", None, (0, 0, 0))
    stash(act, "idle")

    # jump：0.5s 蓄力 → 拉伸向上 → 收腿
    act = begin("jump")
    for fr, bz, bscale, hx, aL, aR, eL, eR in (
        (1, -0.08, (1.12, 1.12, 0.86), 0.2, 0.9, 0.9, -0.35, 0.35),
        (5, 0.08, (0.9, 0.9, 1.2), -0.12, -2.5, -2.5, 0.55, -0.55),
        (11, 0.04, (0.96, 0.96, 1.06), 0.06, -2.2, -2.2, 0.3, -0.3),
        (16, 0.0, (1.0, 1.0, 1.0), 0.0, -1.6, -1.6, 0.12, -0.12),
    ):
        key(fr, "body", (0, 0, bz), (0, 0, 0), bscale)
        key(fr, "head", None, (hx, 0, 0))
        key(fr, "armL", None, (aL, 0, 0.35)); key(fr, "armR", None, (aR, 0, -0.35))
        key(fr, "earL", None, (0, 0, eL)); key(fr, "earR", None, (0, 0, eR))
        key(fr, "legL", None, (0.35, 0, 0.05)); key(fr, "legR", None, (-0.25, 0, -0.05))
    stash(act, "jump")

    # land：0.4s 落地压缩回弹
    act = begin("land")
    for fr, bz, bscale, hx, aL, aR in (
        (1, -0.02, (0.92, 0.92, 1.12), 0.12, -0.9, -0.9),
        (4, -0.12, (1.2, 1.2, 0.78), 0.3, 0.45, 0.45),
        (8, 0.03, (0.95, 0.95, 1.06), -0.08, 0.1, 0.1),
        (12, 0.0, (1.0, 1.0, 1.0), 0.0, 0.0, 0.0),
    ):
        key(fr, "body", (0, 0, bz), (0, 0, 0), bscale)
        key(fr, "head", None, (hx, 0, 0))
        key(fr, "armL", None, (aL, 0, 0.3)); key(fr, "armR", None, (aL, 0, -0.3))
        key(fr, "earL", None, (0, 0, 0.25)); key(fr, "earR", None, (0, 0, -0.25))
        key(fr, "legL", None, (0.2, 0, 0)); key(fr, "legR", None, (0.2, 0, 0))
    stash(act, "land")
    reset_pose()
    arm.animation_data.action = None
    print(f"[hop-blender:build] player parts={len(BONE_OF)}")


# ============================================================================
# 2) 三种主题浮空平台（2.0m 基准宽，顶面 y=0，app 按平台宽度横向缩放）
# ============================================================================
def build_platform(theme):
    reset_scene()
    if theme == "garden":
        M = {
            "deck": mat_textured("DeckGarden", "tex-hop-platform-garden.jpg", roughness=0.62),
            "body": mat_pbr("PlatformStone", "#9a8f7c", roughness=0.75),
            "trim": mat_pbr("PlatformMoss", "#4cae5a", roughness=0.62),
            "accent": mat_pbr("PlatformBloom", "#ff93b4", roughness=0.45, emit="#ff7aa6", emit_strength=0.25),
            "glow": mat_pbr("PlatformPollen", "#fff2b0", roughness=0.3, emit="#ffe08a", emit_strength=1.8),
        }
    elif theme == "cloud":
        M = {
            "deck": mat_textured("DeckCloud", "tex-hop-platform-cloud.jpg", roughness=0.42, metallic=0.08),
            "body": mat_pbr("PlatformCloud", "#f4f8ff", roughness=0.62, emit="#cfe6ff", emit_strength=0.15),
            "trim": mat_pbr("PlatformMarble", "#a9e3ff", roughness=0.25, coat=0.5),
            "accent": mat_pbr("PlatformCrystal", "#7fe0ff", roughness=0.12, emit="#46c8ff", emit_strength=1.6),
            "glow": mat_pbr("PlatformAura", "#dff8ff", roughness=0.2, emit="#a6ecff", emit_strength=2.0),
        }
    else:
        M = {
            "deck": mat_textured("DeckNight", "tex-hop-platform-night.jpg", roughness=0.32, metallic=0.35),
            "body": mat_pbr("PlatformObsidian", "#1c2148", roughness=0.35, coat=0.35),
            "trim": mat_pbr("PlatformGold", "#ffd06a", metallic=0.88, roughness=0.22, emit="#ffb43a", emit_strength=0.35),
            "accent": mat_pbr("PlatformNebula", "#b388ff", roughness=0.2, emit="#8f5cff", emit_strength=1.6),
            "glow": mat_pbr("PlatformStarGlow", "#fff4c4", roughness=0.2, emit="#ffe08a", emit_strength=2.2),
        }
    # 顶面（贴图平面）与倒角石板
    plane("DeckTop", (1.96, 1.96), (0, 0, 0.006), M["deck"])
    box("Slab", (2.0, 2.0, 0.34), (0, 0, -0.17), M["body"], bevel=0.07)
    box("Trim", (2.08, 2.08, 0.1), (0, 0, -0.04), M["trim"], bevel=0.035)
    # 底部锥形岩体 / 云团
    if theme == "garden":
        cyl("RootRock", 0.82, 0.7, (0, 0, -0.62), M["body"], r2=0.18, verts=8, smooth=False, rot=(0, 0, math.pi / 8))
        for sx, sy in ((-0.95, -0.95), (0.95, 0.95), (0.95, -0.95), (-0.95, 0.95)):
            sphere(f"CornerMoss{sx}{sy}", 0.16, (sx, sy, 0.02), M["trim"], scale=(1.2, 1.2, 0.55))
        for i, (x, y) in enumerate(((-0.7, -0.55), (0.62, -0.62), (0.0, -0.78), (0.78, 0.2))):
            sphere(f"Flower{i}", 0.075, (x, y, 0.07), M["accent"], scale=(1.25, 1.25, 0.7))
            sphere(f"FlowerCore{i}", 0.035, (x, y, 0.1), M["glow"])
        # 下垂藤蔓
        for i, (x, y) in enumerate(((-0.82, 0.55), (0.8, -0.4))):
            box(f"Vine{i}", (0.06, 0.06, 0.62 + i * 0.16), (x, y, -0.38 - i * 0.08), M["trim"], bevel=0.02)
            sphere(f"VineLeaf{i}", 0.12, (x + 0.06, y, -0.7 - i * 0.08), M["trim"], scale=(1.3, 0.5, 0.8))
    elif theme == "cloud":
        for i, (x, y, z, r) in enumerate(((-0.66, -0.38, -0.42, 0.46), (0.64, -0.3, -0.44, 0.44), (-0.3, 0.55, -0.5, 0.5), (0.42, 0.5, -0.48, 0.46), (0.0, -0.1, -0.66, 0.52))):
            sphere(f"CloudPuff{i}", r, (x, y, z), M["body"], seg=16, rings=10, scale=(1.15, 1.15, 0.78))
        for sx, sy in ((-0.92, -0.92), (0.92, -0.92), (0.92, 0.92), (-0.92, 0.92)):
            cyl(f"Gem{sx}{sy}", 0.085, 0.34, (sx, sy, -0.1), M["accent"], verts=6, r2=0.02, rot=(math.pi, 0, 0))
        torus("HaloRing", 0.9, 0.025, (0, 0, -0.3), M["glow"], rot=(0, 0, 0), mseg=32, nseg=6)
    else:
        box("UnderKeep", (1.35, 1.35, 0.34), (0, 0, -0.48), M["body"], bevel=0.06, rot=(0, 0, math.pi / 4))
        star_mesh("UnderStar", 0.32, 0.14, 0.06, (0, 0, -0.66), M["glow"], rot=(math.pi / 2, 0, 0))
        for i, (x, y) in enumerate(((-0.72, -0.72), (0.72, -0.72), (0.72, 0.72), (-0.72, 0.72))):
            sphere(f"StarStud{i}", 0.075, (x, y, -0.02), M["accent"])
            cyl(f"Spire{i}", 0.06, 0.26, (x * 1.15, y * 1.15, -0.16), M["trim"], verts=6, r2=0.02, rot=(math.pi, 0, 0))
    mesh = join_all("PlatformMesh")
    print(f"[hop-blender:build] platform-{theme} tris~{sum(len(p.vertices) - 2 for p in mesh.data.polygons)}")


# ============================================================================
# 3) 机关：弹簧 / 星星 / 终点星门
# ============================================================================
def build_spring():
    reset_scene()
    M = {
        "spring_base": mat_pbr("SpringBase", "#3d5afe", roughness=0.35, coat=0.4),
        "spring_gold": mat_pbr("SpringRim", "#ffcf5c", metallic=0.85, roughness=0.24, emit="#ffb43a", emit_strength=0.4),
        "spring_coil": mat_pbr("SpringCoil", "#d9e6ff", metallic=0.55, roughness=0.28),
        "spring_pad": mat_pbr("SpringPad", "#ff6a8b", roughness=0.3, emit="#ff4d7a", emit_strength=1.4),
    }
    cyl("SpringBase", 0.62, 0.09, (0, 0, 0.045), M["spring_base"], verts=20)
    torus("SpringRim", 0.6, 0.055, (0, 0, 0.09), M["spring_gold"], mseg=28, nseg=7)
    # 螺旋弹簧（5 圈）
    for i in range(5):
        torus(f"Coil{i}", 0.34 - i * 0.02, 0.035, (0, 0, 0.16 + i * 0.055), M["spring_coil"], mseg=20, nseg=6)
    cyl("SpringPad", 0.52, 0.08, (0, 0, 0.46), M["spring_pad"], verts=20)
    torus("SpringPadRim", 0.48, 0.035, (0, 0, 0.5), M["spring_gold"], mseg=24, nseg=6)
    mesh = join_all("SpringMesh")
    print(f"[hop-blender:build] spring tris~{sum(len(p.vertices) - 2 for p in mesh.data.polygons)}")


def build_star():
    reset_scene()
    M = {
        "star_gold": mat_pbr("PickupStarGold", "#ffd44d", metallic=0.7, roughness=0.2, emit="#ffb01f", emit_strength=2.2),
        "star_core": mat_pbr("PickupStarCore", "#fffbe0", roughness=0.15, emit="#fff2a8", emit_strength=2.8),
        "star_halo": mat_pbr("PickupStarHalo", "#ffe98a", roughness=0.2, emit="#ffd84a", emit_strength=1.6),
    }
    star_mesh("StarBody", 0.4, 0.18, 0.14, (0, 0, 0), M["star_gold"])
    star_mesh("StarCore", 0.24, 0.11, 0.18, (0, 0, 0), M["star_core"])
    torus("StarHalo", 0.46, 0.022, (0, 0, 0), M["star_halo"], rot=(math.pi / 2, 0, 0), mseg=32, nseg=6)
    mesh = join_all("StarMesh")
    print(f"[hop-blender:build] star tris~{sum(len(p.vertices) - 2 for p in mesh.data.polygons)}")


def build_goal():
    reset_scene()
    M = {
        "goal_gold": mat_pbr("GoalGold", "#ffe08a", metallic=0.88, roughness=0.2, emit="#ffbf47", emit_strength=0.9),
        "goal_white": mat_pbr("GoalPearl", "#f4fbff", roughness=0.25, coat=0.6),
        "goal_glow": mat_pbr("GoalGlow", "#9df3ff", roughness=0.15, emit="#4fdcff", emit_strength=2.6),
        "goal_violet": mat_pbr("GoalViolet", "#a67cff", roughness=0.25, emit="#7d4dff", emit_strength=1.6),
    }
    # 竖直星门：主环 + 节点 + 双翼 + 中央星核
    torus("GateRing", 0.95, 0.1, (0, 0, 0.95), M["goal_gold"], rot=(math.pi / 2, 0, 0), mseg=36, nseg=10)
    torus("GateRingInner", 0.72, 0.045, (0, 0, 0.95), M["goal_glow"], rot=(math.pi / 2, 0, 0), mseg=30, nseg=7)
    for i in range(8):
        a = i * math.pi / 4
        sphere(f"GateGem{i}", 0.085, (math.cos(a) * 0.95, 0, 0.95 + math.sin(a) * 0.95), M["goal_violet"] if i % 2 else M["goal_white"])
    star_mesh("GateStar", 0.42, 0.19, 0.16, (0, 0, 0.95), M["goal_glow"])
    star_mesh("GateStarCore", 0.23, 0.1, 0.2, (0, 0, 0.95), M["goal_white"])
    # 侧翼 / 底座
    for sx in (-1, 1):
        cyl(f"Wing{sx}", 0.12, 1.1, (sx * 0.98, 0, 0.52), M["goal_white"], rot=(0, sx * 1.05, 0), verts=8, r2=0.03)
        sphere(f"WingTip{sx}", 0.14, (sx * 1.32, 0, 0.34), M["goal_gold"])
        box(f"BaseStep{sx}", (0.5, 0.5, 0.12), (sx * 0.28, 0, -0.22), M["goal_white"], bevel=0.04)
    mesh = join_all("GoalMesh")
    print(f"[hop-blender:build] goal tris~{sum(len(p.vertices) - 2 for p in mesh.data.polygons)}")


# ============================================================================
# 4) 三世界环境（远景浮空岛 / 云海 / 星夜，放在平台后方 z=-10..-18）
# ============================================================================
def build_env(theme):
    reset_scene()
    if theme == "garden":
        M = {
            "island": mat_pbr("EnvIslandRock", "#8a6a52", roughness=0.8),
            "grass": mat_pbr("EnvIslandGrass", "#4fbf63", roughness=0.68),
            "leaf": mat_pbr("EnvTreeLeaf", "#3d9e57", roughness=0.62),
            "leaf2": mat_pbr("EnvTreeLeafLight", "#8ddb6a", roughness=0.6),
            "trunk": mat_pbr("EnvTreeTrunk", "#7a4d35", roughness=0.75),
            "bloom": mat_pbr("EnvBloom", "#ff9fbe", roughness=0.5, emit="#ff7ca8", emit_strength=0.35),
            "sun": mat_pbr("EnvSun", "#fff0b8", roughness=0.2, emit="#ffd98a", emit_strength=2.2),
            "water": mat_pbr("EnvWater", "#7fdcff", roughness=0.12, emit="#5ac8ff", emit_strength=0.6),
        }
        sphere("GardenSun", 2.6, (-7.5, 14, -18), M["sun"], seg=24, rings=14)
        # 巨型藤蔓拱门
        for i in range(9):
            a = i / 8 * math.pi
            cyl(f"VineArch{i}", 0.36, 1.7, (math.cos(a) * 7.5, 1.0, 6.5 + math.sin(a) * 6.0), M["trunk"], rot=(0, 1.57 - a, 0), verts=8)
        # 浮空岛
        for i, (x, y, z, s) in enumerate(((-8.5, 2.5, -11, 1.5), (8.8, 5.0, -12, 1.8), (-6.8, 10.5, -14, 1.3), (7.2, -1.5, -9.5, 1.1), (0.5, 15.5, -17, 2.2))):
            cyl(f"IslandRock{i}", 2.1 * s, 1.5 * s, (x, y, z - 0.6 * s), M["island"], r2=0.35 * s, verts=9, smooth=False, rot=(0, 0, i))
            cyl(f"IslandGrass{i}", 2.3 * s, 0.28 * s, (x, y, z + 0.1 * s), M["grass"], verts=12)
            if i < 4:
                th = 1.9 * s
                cyl(f"TreeTrunk{i}", 0.16 * s, th, (x - 0.4 * s, y, z + 0.2 * s + th / 2), M["trunk"], verts=8)
                for k in range(3):
                    ico(f"TreeCrown{i}-{k}", (0.95 - k * 0.12) * s, (x - 0.4 * s + (k - 1) * 0.45 * s, y + (k % 2) * 0.15, z + 0.4 * s + th + k * 0.35 * s), M["leaf"] if k % 2 == 0 else M["leaf2"], sub=1)
                for k in range(3):
                    sphere(f"Bloom{i}-{k}", 0.14 * s, (x + (k - 1) * 0.8 * s, y - 0.9 * s, z + 0.35 * s), M["bloom"], scale=(1.2, 1.2, 0.7))
                if i == 1:
                    box(f"Waterfall{i}", (0.55 * s, 0.12, 3.4 * s), (x + 0.2, y - 0.6, z - 1.7 * s), M["water"], bevel=0.04)
        # 漂浮花瓣光点
        for i in range(10):
            a = i * 0.9
            sphere(f"Petal{i}", 0.11, (math.sin(a) * (5.0 + i * 0.7), 1.5 + i * 1.1, -7.5 - (i % 3)), M["bloom"], scale=(1.5, 0.6, 0.8), rot=(0.4, 0, a))
    elif theme == "cloud":
        M = {
            "cloud": mat_pbr("EnvCloud", "#f6f9ff", roughness=0.65, emit="#d7e9ff", emit_strength=0.22),
            "cloud2": mat_pbr("EnvCloudShade", "#c9dbff", roughness=0.65, emit="#aac8ff", emit_strength=0.15),
            "marble": mat_pbr("EnvMarble", "#eaf4ff", roughness=0.3, coat=0.4),
            "gold": mat_pbr("EnvCloudGold", "#ffd978", metallic=0.85, roughness=0.24, emit="#ffbe4a", emit_strength=0.4),
            "crystal": mat_pbr("EnvCloudCrystal", "#8fe8ff", roughness=0.15, emit="#55d0ff", emit_strength=1.5),
            "balloon": mat_pbr("EnvBalloon", "#ff8a9e", roughness=0.45, emit="#ff6e8a", emit_strength=0.2),
            "rainbow": mat_pbr("EnvRainbow", "#ffe3a0", roughness=0.4, emit="#ffd08a", emit_strength=0.8),
        }
        # 云海层
        for i, (x, y, z, r) in enumerate((
            (-9, -3.5, -10, 3.4), (9, -4.0, -11, 3.8), (-8, 3.5, -13, 3.0), (8.5, 4.5, -13, 3.2),
            (-4.5, 10.5, -16, 3.4), (5, 11.5, -16, 3.6), (0, 16, -18, 4.5), (-11, 8, -15, 2.6), (11, 9, -15, 2.8),
            (-6, -6, -8.5, 2.8), (6, -6.5, -8.5, 3.0), (0, -7, -12, 3.3),
        )):
            ico(f"CloudBank{i}", r, (x, y, z), M["cloud"] if i % 2 == 0 else M["cloud2"], sub=2, scale=(1.25, 0.85, 0.75))
        # 远处天宫拱门与柱子
        for sx in (-1, 1):
            cyl(f"TemplePillar{sx}", 0.6, 5.5, (sx * 4.2, 7.5, -14), M["marble"], verts=10)
            sphere(f"TempleCap{sx}", 0.75, (sx * 4.2, 7.5, 2.9), M["gold"])
            torus(f"TempleTorus{sx}", 1.0, 0.14, (sx * 4.2, 7.5, 5.6), M["gold"], rot=(math.pi / 2, 0, 0), mseg=20, nseg=8)
        box("TempleArch", (9.2, 0.8, 0.9), (0, 7.5, 5.5), M["marble"], bevel=0.2)
        star_mesh("TempleStar", 0.9, 0.42, 0.3, (0, 7.1, 5.2), M["gold"])
        # 水晶簇
        for i, (x, y, z, s) in enumerate(((-7, 1.0, -9.5, 1.2), (7.5, 0.5, -9.5, 1.5), (-5.5, 9.0, -13, 1.0), (6.0, 10.0, -13, 1.3))):
            cyl(f"Crystal{i}a", 0.35 * s, 2.2 * s, (x, y, z), M["crystal"], verts=6, r2=0.06, rot=(0.15, 0.2, i))
            cyl(f"Crystal{i}b", 0.22 * s, 1.5 * s, (x + 0.5 * s, y, z - 0.3), M["crystal"], verts=6, r2=0.04, rot=(-0.25, 0.35, i))
        # 热气球
        for i, (x, y, z, s) in enumerate(((-3.5, 13.5, -15, 1.4), (5.5, 15.0, -17, 1.1))):
            sphere(f"Balloon{i}", 1.1 * s, (x, y, z + 1.4 * s), M["balloon"], scale=(0.9, 0.9, 1.15))
            cyl(f"BalloonNeck{i}", 0.35 * s, 0.4 * s, (x, y, z + 0.2 * s), M["gold"], verts=10, r2=0.22 * s)
            box(f"BalloonBasket{i}", (0.6 * s, 0.6 * s, 0.45 * s), (x, y, z - 0.55 * s), M["gold"], bevel=0.08 * s)
        # 彩虹弧（用 5 段圆柱近似）
        for k in range(5):
            rr = 8.4 - k * 0.38
            for i in range(7):
                a0 = math.pi * (0.12 + i * 0.108)
                a1 = math.pi * (0.12 + (i + 1) * 0.108)
                mx = math.cos((a0 + a1) / 2) * rr
                mz = math.sin((a0 + a1) / 2) * rr
                cyl(f"Rainbow{k}-{i}", 0.17, rr * 0.34, (mx, 6.5, -17 + mz), M["rainbow"] if k % 2 == 0 else M["cloud2"], rot=(0, 1.57 - (a0 + a1) / 2, 0), verts=6)
    else:
        M = {
            "sky_stone": mat_pbr("EnvNightStone", "#2a2f63", roughness=0.55),
            "sky_edge": mat_pbr("EnvNightEdge", "#4a3f9c", roughness=0.5),
            "moon": mat_pbr("EnvMoon", "#fff3c4", roughness=0.35, emit="#ffe9a8", emit_strength=1.5),
            "gold": mat_pbr("EnvNightGold", "#ffd374", metallic=0.85, roughness=0.25, emit="#ffb647", emit_strength=0.6),
            "nebula": mat_pbr("EnvNebula", "#7a5cff", roughness=0.3, emit="#6a4dff", emit_strength=1.2),
            "pink": mat_pbr("EnvAuroraPink", "#ff8fd8", roughness=0.3, emit="#ff6bcb", emit_strength=1.1),
            "cyan": mat_pbr("EnvAuroraCyan", "#7ff0ff", roughness=0.3, emit="#4fdcff", emit_strength=1.3),
            "star": mat_pbr("EnvStarWhite", "#ffffff", roughness=0.2, emit="#fff6d0", emit_strength=2.8),
        }
        # 弯月（大圆 + 偏移遮挡球体产生月牙感 → 直接做满月 + 光晕环更稳）
        sphere("Moon", 2.5, (-7.8, 14.8, -19), M["moon"], seg=28, rings=16)
        torus("MoonHalo", 3.3, 0.12, (-7.8, 14.8, -19), M["gold"], rot=(math.pi / 2, 0, 0), mseg=36, nseg=8)
        # 极光飘带（多条）
        for k in range(3):
            for i in range(10):
                x = -11 + i * 2.4
                y = 13 + k * 1.3 + math.sin(i * 0.7 + k) * 1.2
                z = -18 - k * 2
                s = 0.9 + math.sin(i * 0.9 + k * 1.7) * 0.35
                box(f"Aurora{k}-{i}", (2.5, 0.08, 1.5 * s), (x, y, z + math.sin(i * 0.55 + k) * 2.2), M["cyan"] if k % 2 == 0 else M["pink"], rot=(0, 0.55, 0.25 * math.sin(i + k)), bevel=0.04)
        # 浮空星夜岛 + 远处尖塔
        for i, (x, y, z, s) in enumerate(((-8.6, 3.0, -11.5, 1.5), (8.8, 5.5, -12.5, 1.8), (-7.0, 10.5, -15, 1.4), (7.4, -1.0, -10, 1.2))):
            cyl(f"NightIsleRock{i}", 2.0 * s, 1.8 * s, (x, y, z - 0.8 * s), M["sky_stone"], r2=0.25 * s, verts=7, smooth=False, rot=(0, 0, 0.4 * i))
            cyl(f"NightIsleTop{i}", 2.2 * s, 0.22 * s, (x, y, z + 0.05 * s), M["sky_edge"], verts=8)
            # 尖塔 + 金色顶
            th = 2.6 * s
            cyl(f"Spire{i}", 0.55 * s, th, (x, y, z + 0.15 * s + th / 2), M["sky_edge"], verts=8, r2=0.25 * s)
            cyl(f"SpireRoof{i}", 0.8 * s, 1.5 * s, (x, y, z + 0.15 * s + th + 0.7 * s), M["gold"], verts=8, r2=0.04)
            sphere(f"SpireCore{i}", 0.28 * s, (x, y, z + 0.15 * s + th * 0.7), M["cyan"])
        # 星座连线 + 星星
        pts = [(-10, 6.5, -14), (-6.5, 8.2, -15), (-3.2, 7.0, -14.5), (0.2, 9.0, -16), (3.6, 7.6, -15), (7.2, 9.5, -16), (10.2, 7.4, -14)]
        for i, p in enumerate(pts):
            ico(f"ConstStar{i}", 0.22 if i % 2 == 0 else 0.16, p, M["star"], sub=1)
            if i + 1 < len(pts):
                p2 = pts[i + 1]
                mid = ((p[0] + p2[0]) / 2, (p[1] + p2[1]) / 2, (p[2] + p2[2]) / 2)
                dx, dy = p2[0] - p[0], p2[1] - p[1]
                L = math.hypot(dx, dy)
                box(f"ConstLine{i}", (L, 0.05, 0.05), mid, M["gold"], rot=(0, 0, math.atan2(dy, dx)))
        for i in range(18):
            a = i * 2.399
            rr = 6.5 + (i % 4) * 2.2
            ico(f"Sparkle{i}", 0.1 + (i % 3) * 0.05, (math.cos(a) * rr, 2 + (i * 0.83) % 13, -9 - (i % 4) * 2.4), M["star"] if i % 2 else M["cyan"], sub=1)
    mesh = join_all("EnvMesh")
    print(f"[hop-blender:build] env-{theme} tris~{sum(len(p.vertices) - 2 for p in mesh.data.polygons)}")


BUILDERS = {
    "player": build_player,
    "platform-garden": lambda: build_platform("garden"),
    "platform-cloud": lambda: build_platform("cloud"),
    "platform-night": lambda: build_platform("night"),
    "spring": build_spring,
    "star": build_star,
    "goal": build_goal,
    "env-garden": lambda: build_env("garden"),
    "env-cloud": lambda: build_env("cloud"),
    "env-night": lambda: build_env("night"),
}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    names = ONLY or list(BUILDERS.keys())
    built = []
    for name in names:
        if name not in BUILDERS:
            raise SystemExit(f"unknown model: {name}")
        BUILDERS[name]()
        bpy.context.scene.name = f"hop_{name}"
        path = os.path.join(OUT_DIR, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        built.append({"name": name, "bytes": os.path.getsize(path)})
        print(f"[hop-blender] built {name} ({os.path.getsize(path)} B)")
    print("[hop-blender] " + json.dumps({"built": built}))


if __name__ == "__main__":
    main()