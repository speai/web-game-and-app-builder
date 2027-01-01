#!/usr/bin/env python3
"""hoops 程序化建模（Blender 5.3.1 无头）——把全部 .blend 源文件重建出来。

用法：
  blender -b --factory-startup --python assets-src/hoops/blender/build_assets.py -- \
      --out-dir assets-src/hoops/blender [--only ball,hoop]

坐标约定：本脚本所有公开参数均为「three 坐标」(x, y-up, z)；内部换算成 Blender：
  three (x, y, z) → Blender (x, -z, y)；Blender +Z 向上（→ three +Y），Blender -Y 朝向屏幕里（→ three +Z）。
关键锚点（three）：篮筐中心 (0, 3.05, -6.0)；篮板面 z=-6.62；球半径 0.17；筐半径 0.48（管半径 0.04）。
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
TEX_DIR = os.path.join(ROOT, "apps", "hoops", "public", "assets", "textures")

CUR_BUCKET = None  # 非 None 时，新建对象追加到该列表（用于 Ferris 轮分组）


# ----------------------------------------------------------------------------- 基础工具
def hex_lin(h):
    h = h.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def c(u):
        return u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4

    return (c(r), c(g), c(b), 1.0)


def T(p):
    return (p[0], -p[2], p[1])


def S(s):
    return (s[0], s[2], s[1])


def _set_input(bsdf, names, value):
    for n in names if isinstance(names, (list, tuple)) else [names]:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return True
    return False


def mat_pbr(name, base, metallic=0.0, roughness=0.6, emit=None, emit_strength=0.0, coat=0.0, coat_rough=0.05, alpha=1.0, double_sided=False):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = None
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
    if alpha < 1.0:
        _set_input(bsdf, "Alpha", alpha)
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            pass
    if double_sided:
        m.use_backface_culling = False
    return m


def mat_textured(name, image_path, roughness=0.6, metallic=0.0):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    if not os.path.exists(image_path):
        raise RuntimeError("texture missing: " + image_path)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = None
    for n in nt.nodes:
        if n.type == "BSDF_PRINCIPLED":
            bsdf = n
            break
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


def _track(o):
    if CUR_BUCKET is not None:
        CUR_BUCKET.append(o)
    return o


def _activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def _finish(obj, name, mat=None, smooth=False):
    obj.name = name
    if mat is not None:
        obj.data.materials.append(mat)
    if smooth and obj.type == "MESH":
        for p in obj.data.polygons:
            p.use_smooth = True
    return _track(obj)


# ---- three 坐标包装 ----
def tbox(name, loc3, size3, mat=None, bevel=0.0, rot=(0.0, 0.0, 0.0), smooth=False, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=T(loc3), rotation=rot)
    o = bpy.context.active_object
    o.scale = S(size3)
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


def tcyl(name, loc3, radius, depth, mat=None, vertices=16, rot=(0.0, 0.0, 0.0), smooth=True, radius2=None):
    if radius2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=T(loc3), rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius2, depth=depth, location=T(loc3), rotation=rot)
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth)


def tcyl_between(name, p1, p2, radius, mat=None, vertices=8, smooth=True, radius2=None):
    a = Vector(T(p1))
    b = Vector(T(p2))
    d = b - a
    length = d.length
    mid = (a + b) * 0.5
    if radius2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=length, location=mid)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius2, depth=length, location=mid)
    o = bpy.context.active_object
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    o.rotation_mode = "XYZ"
    return _finish(o, name, mat, smooth)


def tsphere(name, loc3, radius, mat=None, seg=20, rings=12, scale3=(1.0, 1.0, 1.0), rot=(0.0, 0.0, 0.0), smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=radius, location=T(loc3), rotation=rot)
    o = bpy.context.active_object
    o.scale = (scale3[0], scale3[2], scale3[1])
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, smooth)


def tico(name, loc3, radius, mat=None, subdiv=1, scale3=(1.0, 1.0, 1.0), rot=(0.0, 0.0, 0.0), smooth=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=T(loc3), rotation=rot)
    o = bpy.context.active_object
    o.scale = (scale3[0], scale3[2], scale3[1])
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, smooth)


def tcone(name, loc3, r1, r2, depth, mat=None, vertices=12, rot=(0.0, 0.0, 0.0), smooth=True):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=T(loc3), rotation=rot)
    o = bpy.context.active_object
    return _finish(o, name, mat, smooth)


def ttorus(name, loc3, major, minor, mat=None, rot=(0.0, 0.0, 0.0), major_seg=32, minor_seg=8, flat=1.0, smooth=True):
    """水平圆环（Blender XY 平面 = three 地面）。flat<1 则沿竖直方向压扁。rot=(pi/2,0,0) 立起来朝向 +z 镜头。"""
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=major_seg, minor_segments=minor_seg, location=T(loc3), rotation=rot
    )
    o = bpy.context.active_object
    if flat != 1.0:
        o.scale = (1.0, 1.0, flat)
        _activate(o)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, mat, smooth)


def tstar(name, loc3, outer, inner, thickness, mat=None, rot=(0.0, 0.0, 0.0)):
    """五角星：立在竖直平面（three X-Y，面向 +z 镜头），厚度沿 three Z。"""
    pts = []
    for k in range(10):
        a = math.pi / 2 + k * math.pi / 5.0
        r = outer if k % 2 == 0 else inner
        pts.append((math.cos(a) * r, math.sin(a) * r))
    th = thickness * 0.5
    # Blender: star 在 XZ 平面，厚度沿 Y（-Y 为 three +Z）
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
    o.location = T(loc3)
    o.rotation_euler = rot
    return _finish(o, name, mat, smooth=False)


def tplane_tiled(name, center3, w, d, tiles_x, tiles_y, mat):
    """水平贴图平面（three XZ），UV 按 tiles 平铺。"""
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=T(center3))
    o = bpy.context.active_object
    o.scale = (w, d, 1.0)
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    uv_layer = o.data.uv_layers.active.data
    verts = o.data.vertices
    for loop in o.data.loops:
        v = verts[loop.vertex_index].co
        uv_layer[loop.index].uv = ((v.x / w + 0.5) * tiles_x, (v.y / d + 0.5) * tiles_y)
    return _finish(o, name, mat, smooth=False)


def tpoly(name, verts3, faces, mat=None, smooth=False):
    """直接按 three 坐标给顶点建网格（静态装饰用）。"""
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata([T(v) for v in verts3], [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    return _finish(o, name, mat, smooth)


def join_group(objs, base_name):
    """把一组对象按材质合并，返回合并后的对象列表（单材质时名字即 base_name）。"""
    objs = [o for o in objs if o is not None and o.name in bpy.data.objects and o.type == "MESH"]
    if not objs:
        return []
    groups = {}
    for o in objs:
        mat = o.data.materials[0].name if o.data.materials and o.data.materials[0] is not None else "__none__"
        groups.setdefault(mat, []).append(o)
    merged = []
    for mat, lst in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in lst:
            o.select_set(True)
        bpy.context.view_layer.objects.active = lst[0]
        if len(lst) > 1:
            bpy.ops.object.join()
        m = bpy.context.view_layer.objects.active
        m.name = base_name if len(groups) == 1 else f"{base_name}_{mat}"
        m.data.name = m.name + "Mesh"
        merged.append(m)
    return merged


def join_by_material(skip=None):
    groups = {}
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        if skip is not None and skip(obj):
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


# ----------------------------------------------------------------------------- 材质
def common_mats():
    return {
        "steel": mat_pbr("SteelBlue", "#4d5f85", metallic=0.72, roughness=0.32),
        "steel_dark": mat_pbr("SteelDark", "#28324a", metallic=0.6, roughness=0.42),
        "rim": mat_pbr("RimOrange", "#ff5a1f", metallic=0.72, roughness=0.28, emit="#ff4a10", emit_strength=0.35, coat=0.4),
        "glass": mat_textured("BoardAcrylic", os.path.join(TEX_DIR, "tex-hoops-backboard.jpg"), roughness=0.22, metallic=0.12),
        "frame": mat_pbr("BoardFrame", "#ffffff", metallic=0.1, roughness=0.35, emit="#ffffff", emit_strength=0.18),
        "pad": mat_pbr("BoardPad", "#1c2a4a", metallic=0.0, roughness=0.62),
        "net": mat_pbr("NetCord", "#fffaf0", metallic=0.0, roughness=0.82, emit="#fff2d0", emit_strength=0.28, double_sided=True),
    }


# ----------------------------------------------------------------------------- 1. ball
def build_ball():
    R = 0.17
    leather = mat_pbr("BallLeather", "#f26a1b", metallic=0.0, roughness=0.6, coat=0.28, coat_rough=0.32)
    seam = mat_pbr("BallSeam", "#1a1210", metallic=0.0, roughness=0.5)
    tsphere("BallShell", (0, 0, 0), R, leather, seg=36, rings=24)
    ttorus("SeamEq", (0, 0, 0), R * 0.992, 0.0062, seam, major_seg=40, minor_seg=6)
    # 竖直大经线（面向镜头的 X-Y 平面 → 立起绕 Blender X 转 90°，环在 Blender XZ = three X-Y 平面）
    ttorus("SeamMeridian", (0, 0, 0), R * 0.992, 0.0062, seam, rot=(math.pi / 2, 0, 0), major_seg=40, minor_seg=6)
    # 两条侧弧（绕 three X 轴的圆：位于 x=±0.55R 的竖直平面）
    dx = 0.55 * R
    rr = math.sqrt(R * R - dx * dx) * 0.992
    for sx in (-1, 1):
        ttorus(f"SeamSide{sx}", (sx * dx, 0, 0), rr, 0.0060, seam, rot=(0, math.pi / 2, 0), major_seg=32, minor_seg=6)
    join_by_material()


# ----------------------------------------------------------------------------- 2. guide-dot
def build_guide_dot():
    glow = mat_pbr("GuideGlow", "#ffe28a", metallic=0.0, roughness=0.25, emit="#fff0b8", emit_strength=2.6)
    tsphere("GuideDot", (0, 0, 0), 0.07, glow, seg=16, rings=10)


# ----------------------------------------------------------------------------- 3. target-ring
def build_target_ring():
    ring = mat_pbr("TargetRing", "#ffb347", metallic=0.25, roughness=0.3, emit="#ff9d2e", emit_strength=1.7)
    glow = mat_pbr("TargetGlow", "#fff3d0", metallic=0.0, roughness=0.25, emit="#fff1c2", emit_strength=2.4)
    ttorus("RingOuter", (0, 0.03, 0), 0.56, 0.035, ring, major_seg=36, minor_seg=8, flat=0.55)
    ttorus("RingInner", (0, 0.024, 0), 0.40, 0.012, glow, major_seg=32, minor_seg=6, flat=0.4)
    tcyl("RingCore", (0, 0.02, 0), 0.10, 0.02, glow, vertices=16)
    # 8 个径向刻度
    for k in range(8):
        a = k * math.pi / 4.0
        c, s = math.cos(a), math.sin(a)
        tbox(f"RingTick{k}", (c * 0.63, 0.024, s * 0.63), (0.13, 0.02, 0.045) if True else None, ring, bevel=0, rot=(0, 0, a + math.pi / 2))
    # 4 个外角括标
    for sx in (-1, 1):
        for sz in (-1, 1):
            tbox(f"RingCorner{sx}{sz}", (sx * 0.74, 0.022, sz * 0.74), (0.16, 0.018, 0.05), ring, bevel=0, rot=(0, 0, sx * sz * math.pi / 4))
    join_by_material()


# ----------------------------------------------------------------------------- 4. hoop（原点 = three (0,0,0)，篮筐中心在 (0,3.05,-6.0)）
RIM_Y = 3.05
RIM_Z = -6.0
RIM_R = 0.48
RIM_TUBE = 0.04
BOARD_Z = -6.62


def build_hoop():
    global CUR_BUCKET
    M = common_mats()

    # 篮筐
    ttorus("Rim", (0, RIM_Y, RIM_Z), RIM_R, RIM_TUBE, M["rim"], major_seg=40, minor_seg=10)
    tbox("RimNeck", (0, RIM_Y - 0.01, -6.54), (0.22, 0.075, 0.15), M["rim"], bevel=0.015)
    for sx in (-1, 1):
        tcyl_between(f"RimBrace{sx}", (sx * 0.09, RIM_Y - 0.12, -6.52), (sx * 0.09, 3.34, BOARD_Z - 0.02), 0.022, M["steel"], vertices=8)

    # 篮板（磨砂玻璃拟真：高光清漆 + 白框 + 白色投篮框 + 护垫）
    bb = tbox("Backboard", (0, 3.47, BOARD_Z), (1.9, 1.22, 0.06), M["glass"], bevel=0.02)
    # 篮板贴图：默认立方体 UV 是跨面图集，会把整张图切开；改为按板面 XZ 平面投影占满 0..1（正面完整显示字标与涂鸦色带）
    _uvl = bb.data.uv_layers.active
    for _poly in bb.data.polygons:
        for _li in _poly.loop_indices:
            _co = bb.data.vertices[bb.data.loops[_li].vertex_index].co
            _uvl.data[_li].uv = (_co.x / 1.9 + 0.5, _co.z / 1.22 + 0.5)
    tbox("FrameTop", (0, 4.055, BOARD_Z + 0.035), (1.96, 0.09, 0.075), M["frame"], bevel=0.015)
    tbox("FrameBottom", (0, 2.885, BOARD_Z + 0.035), (1.96, 0.09, 0.075), M["frame"], bevel=0.015)
    for sx in (-1, 1):
        tbox(f"FrameSide{sx}", (sx * 0.935, 3.47, BOARD_Z + 0.035), (0.09, 1.26, 0.075), M["frame"], bevel=0.015)
    # 投篮小框：宽 0.59 × 高 0.45，下沿 y=3.22
    tbox("ShooterTop", (0, 3.6675, BOARD_Z + 0.038), (0.59, 0.04, 0.022), M["frame"], bevel=0)
    tbox("ShooterBottom", (0, 3.2225, BOARD_Z + 0.038), (0.59, 0.04, 0.022), M["frame"], bevel=0)
    for sx in (-1, 1):
        tbox(f"ShooterSide{sx}", (sx * 0.275, 3.445, BOARD_Z + 0.038), (0.04, 0.45, 0.022), M["frame"], bevel=0)
    tbox("BoardPad", (0, 2.82, BOARD_Z + 0.012), (1.86, 0.11, 0.12), M["pad"], bevel=0.03)
    tbox("BoardCap", (0, 4.105, BOARD_Z), (1.5, 0.07, 0.10), M["steel"], bevel=0.02)

    # 支撑臂 + 立柱 + 底座
    tbox("ArmMain", (0, 3.90, -7.02), (0.16, 0.15, 0.78), M["steel"], bevel=0.025)
    tcyl_between("ArmBrace", (0, 3.06, BOARD_Z - 0.03), (0, 3.66, -7.42), 0.042, M["steel"], vertices=10)
    tcyl("Pole", (0, 1.92, -7.45), 0.10, 3.84, M["steel"], vertices=16)
    tcyl("PoleCollarTop", (0, 3.78, -7.45), 0.135, 0.14, M["steel_dark"], vertices=16)
    tcyl("PoleCollarLow", (0, 1.05, -7.45), 0.125, 0.10, M["steel_dark"], vertices=16)
    tbox("BasePlinth", (0, 0.12, -7.45), (1.16, 0.24, 0.94), M["steel_dark"], bevel=0.05)
    tbox("BaseTrim", (0, 0.255, -7.45), (1.06, 0.035, 0.84), M["rim"], bevel=0.012)
    for sx in (-1, 1):
        for sz in (-1, 1):
            tcyl(f"BaseBolt{sx}{sz}", (sx * 0.46, 0.28, -7.45 + sz * 0.36), 0.035, 0.05, M["rim"], vertices=8)

    # 篮网：12 股 × 5 层双击螺旋，合并为独立对象 Net（app 可驱动摆动）
    CUR_BUCKET = []
    levels = 6
    y_levels = [3.005, 2.94, 2.80, 2.66, 2.52, 2.39]
    r_levels = [0.455, 0.438, 0.392, 0.345, 0.30, 0.262]
    strand = 0.0115
    for i in range(12):
        for fam in (0, 1):
            pts = []
            for k in range(levels):
                ang = i * math.pi / 6.0 + (fam * math.pi / 12.0) + (1 if fam == 0 else -1) * k * (math.pi / 12.0)
                r = r_levels[k]
                pts.append((r * math.cos(ang), y_levels[k], RIM_Z + r * math.sin(ang)))
            for k in range(levels - 1):
                tcyl_between(f"NetStrand{i}{fam}{k}", pts[k], pts[k + 1], strand, M["net"], vertices=5)
    net_objs = CUR_BUCKET
    CUR_BUCKET = None
    join_group(net_objs, "Net")

    join_by_material(skip=lambda o: o.name == "Net")


# ----------------------------------------------------------------------------- 5. env-street 街头球场（黄昏霓虹）
def build_env_street():
    tex = mat_textured("StreetAsphalt", os.path.join(TEX_DIR, "tex-hoops-street-asphalt.jpg"), roughness=0.82, metallic=0.04)
    concrete = mat_pbr("StreetConcrete", "#2b2f3f", roughness=0.9)
    paint = mat_pbr("LinePaint", "#f4efe2", roughness=0.72, emit="#ffffff", emit_strength=0.07)
    keyfill = mat_pbr("KeyPaint", "#b9482a", roughness=0.8, emit="#7a2a14", emit_strength=0.05)
    wire = mat_pbr("FenceWire", "#9aa7ba", metallic=0.82, roughness=0.34)
    post = mat_pbr("FencePost", "#34405c", metallic=0.7, roughness=0.38)
    wall = mat_pbr("WallDeep", "#232e4c", roughness=0.72)
    c_coral = mat_pbr("MuralCoral", "#ff5f4a", roughness=0.6, emit="#ff4a30", emit_strength=0.18)
    c_teal = mat_pbr("MuralTeal", "#20c7b8", roughness=0.55, emit="#10a89a", emit_strength=0.2)
    c_gold = mat_pbr("MuralGold", "#ffc93c", roughness=0.5, emit="#ffab1a", emit_strength=0.22)
    c_violet = mat_pbr("MuralViolet", "#8a5cf6", roughness=0.55, emit="#6c3ae0", emit_strength=0.2)
    c_cream = mat_pbr("CreamWhite", "#fff3dc", roughness=0.6)
    lamp_glow = mat_pbr("LampWarm", "#ffd49a", metallic=0.0, roughness=0.3, emit="#ff9d3c", emit_strength=4.2)
    bulb = mat_pbr("BulbWarm", "#ffd27a", metallic=0.0, roughness=0.25, emit="#ffb347", emit_strength=3.0)
    wood = mat_pbr("BenchWood", "#b8703c", roughness=0.62)
    boom = mat_pbr("BoomDark", "#23283a", metallic=0.25, roughness=0.45)
    boom_c = mat_pbr("BoomCone", "#ffc247", metallic=0.3, roughness=0.4, emit="#ff9d2e", emit_strength=0.8)
    cone_o = mat_pbr("ConeOrange", "#ff6a1a", roughness=0.5, emit="#ff5500", emit_strength=0.15)
    bin_g = mat_pbr("BinGreen", "#2f7d5b", metallic=0.3, roughness=0.5)

    # 地面：15×15 柏油（tiling 5×5 → 3m 一个贴图周期）+ 混凝土裙边
    tplane_tiled("FloorAsphalt", (0, 0.012, -2.2), 15.0, 15.0, 5, 5, tex)
    tbox("FloorSlab", (0, -0.17, -2.2), (15.2, 0.36, 15.2), concrete)

    # 球场线（抬到 y=0.02，不产生 z-fight）
    LY = 0.024
    # 边界矩形
    tbox("LineBaseBack", (0, LY, -7.8), (13.6, 0.012, 0.09), paint)
    tbox("LineBaseFront", (0, LY, 4.6), (13.6, 0.012, 0.09), paint)
    for sx in (-1, 1):
        tbox(f"LineSideline{sx}", (sx * 6.8, LY, -1.6), (0.09, 0.012, 12.4), paint)
    # 三秒区填充 + 边线
    tbox("KeyFill", (0, 0.017, -3.9), (4.9, 0.008, 4.2), keyfill)
    for sx in (-1, 1):
        tbox(f"KeySide{sx}", (sx * 2.45, LY, -3.9), (0.09, 0.012, 4.2), paint)
    tbox("FreeThrowLine", (0, LY, -1.8), (4.9, 0.012, 0.09), paint)
    # 罚球圈、合理冲撞弧、三分弧（压扁圆环）
    ttorus("FreeThrowCircle", (0, LY, -1.8), 1.8, 0.045, paint, flat=0.14, major_seg=48, minor_seg=6)
    ttorus("RestrictedArc", (0, LY, RIM_Z), 1.25, 0.045, paint, flat=0.14, major_seg=36, minor_seg=6)
    ttorus("ThreePointArc", (0, LY, RIM_Z), 6.35, 0.045, paint, flat=0.14, major_seg=64, minor_seg=6)
    # 中圈
    ttorus("CenterCircle", (0, LY, 2.4), 1.15, 0.042, paint, flat=0.14, major_seg=36, minor_seg=6)

    # 后侧涂鸦墙（z=-10.4）+ 围墙
    tbox("WallBase", (0, 2.3, -10.45), (16.4, 4.6, 0.35), wall, bevel=0.04)
    tbox("WallCap", (0, 4.68, -10.42), (16.6, 0.16, 0.5), post, bevel=0.03)
    WZ = -10.24
    tbox("MuralCoral", (-4.7, 2.1, WZ), (2.7, 3.0, 0.05), c_coral, bevel=0.03)
    tbox("MuralTeal", (-1.7, 2.0, WZ), (2.5, 3.2, 0.05), c_teal, bevel=0.03)
    tbox("MuralGold", (1.1, 1.9, WZ), (2.4, 2.5, 0.05), c_gold, bevel=0.03)
    tbox("MuralViolet", (4.4, 2.35, WZ), (3.4, 3.5, 0.05), c_violet, bevel=0.03)
    # 涂鸦：白色圆徽 + 金色星星 + 条纹
    tcyl("MuralDisc", (-5.0, 2.45, WZ - 0.02), 0.62, 0.06, c_cream, vertices=24, rot=(math.pi / 2, 0, 0))
    tbox("MuralStripeA", (-4.7, 0.9, WZ - 0.02), (2.3, 0.22, 0.06), c_cream)
    tbox("MuralStripeB", (1.1, 0.95, WZ - 0.02), (2.0, 0.2, 0.06), c_violet)
    for i, (sx, sy, sr) in enumerate([(-2.6, 2.9, 0.42), (0.1, 3.5, 0.36), (3.2, 2.0, 0.55), (5.6, 3.4, 0.4), (4.9, 1.2, 0.3)]):
        tstar(f"MuralStar{i}", (sx, sy, WZ - 0.035), sr, sr * 0.42, 0.06, c_gold)
    for i, sx in enumerate([-5.9, -5.6, -5.3]):
        tbox(f"MuralVStripe{i}", (sx, 1.7, WZ - 0.02), (0.12, 1.9, 0.06), c_gold, rot=(0, 0, 0.35))

    # 铁丝网围栏：后侧 z=-9.3，两侧 x=±7.3；立柱 + 横梁 + 细网
    FZ = -9.3
    FH = 3.25
    for x in (-7.3, -4.85, -2.4, 0.05, 2.5, 4.95, 7.3):
        tcyl(f"FencePostB{x}", (x, FH * 0.5, FZ), 0.07, FH + 0.1, post, vertices=10)
    tcyl_between("FenceRailTopB", (-7.3, FH, FZ), (7.3, FH, FZ), 0.055, post, vertices=8)
    for z in (-9.3, -6.5, -3.7, -0.9, 1.9, 4.7):
        for sx in (-1, 1):
            tcyl(f"FencePostS{sx}{z}", (sx * 7.3, FH * 0.5, z), 0.07, FH + 0.1, post, vertices=10)
        tcyl_between(f"FenceRailTopS{sx}{z}", (sx * 7.3 if False else sx * 7.3, FH, z - 2.8), (sx * 7.3, FH, z), 0.05, post, vertices=8)
    # 后侧网：横向钢丝 12 道 + 纵向钢丝 34 道（细杆）
    for k in range(12):
        y = 0.3 + k * 0.25
        tcyl_between(f"WireBH{k}", (-7.3, y, FZ), (7.3, y, FZ), 0.011, wire, vertices=4, smooth=False)
    for k in range(34):
        x = -7.2 + k * 0.436
        tcyl_between(f"WireBV{k}", (x, 0.1, FZ), (x, FH, FZ), 0.011, wire, vertices=4, smooth=False)
    # 两侧网
    for sx in (-1, 1):
        for k in range(12):
            y = 0.3 + k * 0.25
            tcyl_between(f"WireSH{sx}{k}", (sx * 7.3, y, FZ), (sx * 7.3, y, 4.7), 0.011, wire, vertices=4, smooth=False)
        for k in range(30):
            z = FZ + 0.25 + k * 0.475
            tcyl_between(f"WireSV{sx}{k}", (sx * 7.3, 0.1, z), (sx * 7.3, FH, z), 0.011, wire, vertices=4, smooth=False)

    # 路灯 ×2（带悬臂 + 发光灯头）
    for sx in (-1, 1):
        px = sx * 6.55
        tcyl(f"LampPole{sx}", (px, 2.7, -8.55), 0.09, 5.4, post, vertices=12)
        tcyl_between(f"LampArm{sx}", (px, 5.36, -8.55), (px - sx * 0.95, 5.36, -8.55), 0.06, post, vertices=8)
        tbox(f"LampHead{sx}", (px - sx * 1.05, 5.28, -8.55), (0.62, 0.16, 0.34), post, bevel=0.05)
        tbox(f"LampBulb{sx}", (px - sx * 1.05, 5.17, -8.55), (0.46, 0.06, 0.24), lamp_glow, bevel=0.02)

    # 顶部串灯：两灯杆之间 + 斜拉一串
    def garland(tag, a, b, sag, n, r=0.07):
        pts = []
        for k in range(n + 1):
            t = k / n
            x = a[0] + (b[0] - a[0]) * t
            z = a[2] + (b[2] - a[2]) * t
            y = a[1] + (b[1] - a[1]) * t - sag * math.sin(math.pi * t)
            pts.append((x, y, z))
        for k in range(n):
            tcyl_between(f"{tag}Cable{k}", pts[k], pts[k + 1], 0.012, post, vertices=4, smooth=False)
        for k in range(1, n):
            tsphere(f"{tag}Bulb{k}", (pts[k][0], pts[k][1] - 0.07, pts[k][2]), r, bulb, seg=10, rings=6)

    garland("GarlandA", (-5.5, 5.34, -8.55), (5.5, 5.34, -8.55), 0.95, 14)
    garland("GarlandB", (-7.3, 4.5, -9.3), (7.3, 4.9, 4.7), 0.55, 18, r=0.06)

    # 右侧长椅
    tbox("BenchSeat", (6.35, 0.56, -3.2), (0.58, 0.09, 2.9), wood, bevel=0.025)
    tbox("BenchBack", (6.68, 0.92, -3.2), (0.09, 0.56, 2.9), wood, bevel=0.025)
    for dz in (-1.15, 1.15):
        tbox(f"BenchLegA{dz}", (6.2, 0.27, -3.2 + dz), (0.5, 0.54, 0.08), post, bevel=0.015)
        tbox(f"BenchLegB{dz}", (6.68, 0.45, -3.2 + dz), (0.08, 0.9, 0.08), post, bevel=0.015)
    for dz in (-1.2, 0.0, 1.2):
        tbox(f"BenchSlat{dz}", (6.7, 1.02, -3.2 + dz), (0.12, 0.1, 0.55), wood, bevel=0.02)

    # 左侧录音机音箱（面向镜头）
    tbox("BoomboxBody", (-5.9, 0.62, -6.05), (1.05, 1.2, 0.56), boom, bevel=0.07)
    tbox("BoomboxHandle", (-5.9, 1.3, -6.05), (0.72, 0.1, 0.12), post, bevel=0.03)
    for dx in (-0.29, 0.29):
        tcyl(f"BoomboxWoofer{dx}", (-5.9 + dx, 0.56, -5.75), 0.22, 0.06, boom_c, vertices=18, rot=(math.pi / 2, 0, 0))
        tcyl(f"BoomboxDust{dx}", (-5.9 + dx, 0.56, -5.72), 0.09, 0.03, boom, vertices=14, rot=(math.pi / 2, 0, 0))
    tbox("BoomboxDeck", (-5.9, 0.98, -5.75), (0.5, 0.16, 0.05), c_teal, bevel=0.015)
    tcyl("BoomboxAntenna", (-5.42, 1.52, -6.05), 0.018, 0.8, post, vertices=6, rot=(0, 0.25, 0))

    # 路锥 + 垃圾桶
    tcyl("TrafficConeBase", (3.7, 0.04, -7.3), 0.26, 0.08, cone_o, vertices=16)
    tcone("TrafficConeBody", (3.7, 0.36, -7.3), 0.2, 0.045, 0.62, cone_o, vertices=16)
    tcyl("TrafficConeBand", (3.7, 0.4, -7.3), 0.135, 0.11, c_cream, vertices=16)
    tcyl("TrashCan", (5.55, 0.48, -7.55), 0.3, 0.95, bin_g, vertices=16)
    tcyl("TrashCanLid", (5.55, 0.99, -7.55), 0.33, 0.09, post, vertices=16)

    join_by_material()


# ----------------------------------------------------------------------------- 6. env-park 游乐园（嘉年华彩灯）
def build_env_park():
    global CUR_BUCKET
    tex = mat_textured("ParkConfetti", os.path.join(TEX_DIR, "tex-hoops-park-confetti.jpg"), roughness=0.5, metallic=0.04)
    concrete = mat_pbr("ParkEdge", "#3a2a4a", roughness=0.85)
    ground = mat_pbr("ParkGround", "#2a6b58", roughness=0.92)
    hill_a = mat_pbr("HillGreen", "#2f8a68", roughness=0.9)
    hill_b = mat_pbr("HillDeep", "#246b58", roughness=0.9)
    paint = mat_pbr("LinePaintPark", "#fff7e0", roughness=0.6, emit="#ffffff", emit_strength=0.08)
    w_steel = mat_pbr("WheelSteel", "#eef4ff", metallic=0.6, roughness=0.3, emit="#9fd0ff", emit_strength=0.22)
    w_dark = mat_pbr("WheelSteelDark", "#3b4a6b", metallic=0.6, roughness=0.42)
    g_coral = mat_pbr("GondolaCoral", "#ff5f6d", metallic=0.1, roughness=0.4, emit="#ff3d50", emit_strength=0.2)
    g_gold = mat_pbr("GondolaGold", "#ffc247", metallic=0.25, roughness=0.35, emit="#ffab1a", emit_strength=0.25)
    g_teal = mat_pbr("GondolaTeal", "#22c7b8", metallic=0.1, roughness=0.4, emit="#10a89a", emit_strength=0.22)
    cream = mat_pbr("CreamWhite", "#fff3dc", roughness=0.55)
    win = mat_pbr("WindowGlow", "#fff2b8", metallic=0.0, roughness=0.3, emit="#ffcf6b", emit_strength=1.8)
    w_bulb = mat_pbr("WheelBulb", "#ffe08a", metallic=0.0, roughness=0.25, emit="#ffe08a", emit_strength=2.6)
    bulb = mat_pbr("BulbWarm", "#ffd27a", metallic=0.0, roughness=0.25, emit="#ffb347", emit_strength=3.0)
    pole = mat_pbr("CandyCoral", "#ff6b7a", roughness=0.45, emit="#ff4a5e", emit_strength=0.12)
    tent = mat_pbr("TentStripe", "#ff7a59", roughness=0.55, emit="#ff5a3a", emit_strength=0.15)
    tent_t = mat_pbr("TentTeal", "#1fb3a6", roughness=0.55, emit="#0f9a8e", emit_strength=0.15)
    balloon_c = mat_pbr("BalloonCoral", "#ff5f6d", roughness=0.22, coat=0.6, emit="#ff3d50", emit_strength=0.18)
    balloon_g = mat_pbr("BalloonGold", "#ffc247", roughness=0.22, coat=0.6, emit="#ffab1a", emit_strength=0.18)
    balloon_t = mat_pbr("BalloonTeal", "#22c7b8", roughness=0.22, coat=0.6, emit="#10a89a", emit_strength=0.18)
    wood = mat_pbr("BoothWood", "#a5603a", roughness=0.6)
    dark = mat_pbr("ParkDark", "#2a2238", roughness=0.7)

    # 地面与远景
    tplane_tiled("FloorPark", (0, 0.012, -2.2), 15.0, 15.0, 4, 4, tex)
    tbox("FloorSlab", (0, -0.17, -2.2), (15.2, 0.36, 15.2), concrete)
    tbox("ParkBackGround", (0, -0.26, -16.0), (46.0, 0.3, 26.0), ground)
    tsphere("HillA", (7.0, -1.6, -19.0), 9.0, hill_a, seg=18, rings=10, scale3=(1.25, 1.0, 0.22))
    tsphere("HillB", (-4.0, -1.2, -21.0), 10.0, hill_b, seg=18, rings=10, scale3=(1.35, 1.0, 0.2))

    # 场地线
    LY = 0.024
    tbox("LineBaseBack", (0, LY, -7.8), (13.6, 0.012, 0.09), paint)
    tbox("LineBaseFront", (0, LY, 4.6), (13.6, 0.012, 0.09), paint)
    for sx in (-1, 1):
        tbox(f"LineSideline{sx}", (sx * 6.8, LY, -1.6), (0.09, 0.012, 12.4), paint)
    ttorus("ThreePointArc", (0, LY, RIM_Z), 6.3, 0.045, paint, flat=0.14, major_seg=64, minor_seg=6)
    ttorus("FreeThrowCircle", (0, LY, -1.8), 1.7, 0.045, paint, flat=0.14, major_seg=40, minor_seg=6)
    ttorus("CenterCircle", (0, LY, 2.4), 1.1, 0.042, paint, flat=0.14, major_seg=36, minor_seg=6)

    # ---- 摩天轮：旋转部件收集到 WHEEL_OBJS，静态支架建在外层 ----
    HX, HY, HZ = -4.55, 5.15, -11.35
    WR = 4.15
    WHEEL_OBJS = []
    CUR_BUCKET = WHEEL_OBJS
    # 前后两圈 + 轮毂
    for dz in (-0.34, 0.34):
        ttorus(f"WheelRim{dz}", (HX, HY, HZ + dz), WR, 0.085, w_steel, rot=(math.pi / 2, 0, 0), major_seg=48, minor_seg=8)
    tcyl("WheelHub", (HX, HY, HZ), 0.3, 0.95, g_coral, vertices=18, rot=(math.pi / 2, 0, 0))
    for dz in (-0.4, 0.4):
        tcyl(f"WheelHubCap{dz}", (HX, HY, HZ + dz), 0.42, 0.12, w_steel, vertices=18, rot=(math.pi / 2, 0, 0))
    # 辐条 8 根 × 前后
    for k in range(8):
        a = k * math.pi / 4.0
        ex, ey = HX + WR * math.cos(a), HY + WR * math.sin(a)
        for dz in (-0.34, 0.34):
            tcyl_between(f"WheelSpoke{k}{dz}", (HX, HY, HZ + dz), (ex, ey, HZ + dz), 0.045, w_steel, vertices=6)
    # 吊舱 8 个（不随轮转地保持竖直——app 里只转轮体，吊舱挂在外圈上也跟着转；视觉上仍成立）
    g_mats = [g_coral, g_gold, g_teal]
    for k in range(8):
        a = k * math.pi / 4.0 + math.pi / 8.0
        gx, gy = HX + WR * math.cos(a), HY + WR * math.sin(a)
        tcyl_between(f"GondolaHanger{k}", (gx, gy, HZ), (gx, gy - 0.34, HZ), 0.042, w_steel, vertices=6)
        gm = g_mats[k % 3]
        tbox(f"GondolaCabin{k}", (gx, gy - 0.78, HZ), (0.74, 0.72, 0.58), gm, bevel=0.14, segments=3)
        tbox(f"GondolaRoof{k}", (gx, gy - 0.4, HZ), (0.82, 0.1, 0.66), cream, bevel=0.04)
        tbox(f"GondolaWindow{k}", (gx, gy - 0.76, HZ + 0.3), (0.42, 0.3, 0.05), win, bevel=0.04)
    # 轮缘彩灯 16 颗（前圈）
    for k in range(16):
        a = k * math.pi / 8.0
        tsphere(f"WheelBulb{k}", (HX + WR * math.cos(a), HY + WR * math.sin(a), HZ + 0.44), 0.1, w_bulb, seg=10, rings=6)
    CUR_BUCKET = None

    # 罩一个 Empty「Wheel」在轮毂处，把旋转部件按材质合并后挂上去
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=T((HX, HY, HZ)))
    wheel_root = bpy.context.active_object
    wheel_root.name = "Wheel"
    wheel_merged = join_group(WHEEL_OBJS, "WheelMesh")
    bpy.context.view_layer.update()
    for child in wheel_merged:
        mw = child.matrix_world.copy()
        child.parent = wheel_root
        child.matrix_parent_inverse = wheel_root.matrix_world.inverted()
        child.matrix_world = mw

    # 摩天轮静态支架（A 字腿 + 底梁）
    for dz in (-0.62, 0.62):
        for sx in (-1, 1):
            tcyl_between(f"WheelLeg{sx}{dz}", (HX + sx * 2.2, 0.0, HZ + dz), (HX, HY, HZ + dz * 0.75), 0.14, w_dark, vertices=10)
        tbox(f"WheelBase{dz}", (HX, 0.14, HZ + dz), (5.2, 0.28, 0.55), w_dark, bevel=0.05)
    for sx in (-1, 1):
        tcyl_between(f"WheelTie{sx}", (HX + sx * 1.1, 2.4, HZ - 0.62), (HX + sx * 1.1, 2.4, HZ + 0.62), 0.07, w_dark, vertices=8)

    # 条纹糖果灯柱 ×2（左右后角）
    for sx in (-1, 1):
        px = sx * 6.85
        for k in range(6):
            tcyl(f"CandyPole{sx}{k}", (px, 0.5 + k * 0.92, -8.6), 0.11, 0.92, pole if k % 2 == 0 else cream, vertices=14)
        tsphere(f"CandyPoleTop{sx}", (px, 5.75, -8.6), 0.24, w_bulb, seg=14, rings=8)

    # 彩旗串（横跨后场）+ 灯泡串
    def bunting(a, b, sag, n):
        pts = []
        for k in range(n + 1):
            t = k / n
            x = a[0] + (b[0] - a[0]) * t
            z = a[2] + (b[2] - a[2]) * t
            y = a[1] + (b[1] - a[1]) * t - sag * math.sin(math.pi * t)
            pts.append((x, y, z))
        for k in range(n):
            tcyl_between(f"BuntCable{k}", pts[k], pts[k + 1], 0.012, dark, vertices=4, smooth=False)
        flag_mats = [g_coral, g_gold, g_teal, cream]
        for k in range(1, n):
            mx = (pts[k][0] + pts[k + 1][0]) * 0.5
            mz = (pts[k][2] + pts[k + 1][2]) * 0.5
            my = (pts[k][1] + pts[k + 1][1]) * 0.5
            tbox(f"BuntFlag{k}", (mx, my - 0.2, mz), (0.30, 0.30, 0.025), flag_mats[k % 4], rot=(0, math.radians(45), 0))
        return pts

    pts = bunting((-6.85, 5.6, -8.6), (6.85, 5.6, -8.6), 1.0, 19)
    for k in (3, 7, 11, 15):
        tsphere(f"BuntBulb{k}", (pts[k][0], pts[k][1] - 0.14, pts[k][2]), 0.085, bulb, seg=10, rings=6)
    pts2 = bunting((-6.85, 5.55, -8.6), (0.0, 5.0, -4.6), 0.45, 10)
    for k in (2, 5, 8):
        tsphere(f"BuntBulb2{k}", (pts2[k][0], pts2[k][1] - 0.12, pts2[k][2]), 0.08, bulb, seg=10, rings=6)

    # 左侧奖品摊位（朝向镜头）
    BX, BZ = -5.45, -7.75
    tbox("BoothCounter", (BX, 0.58, BZ), (2.5, 1.16, 1.1), wood, bevel=0.04)
    tbox("BoothTop", (BX, 1.2, BZ), (2.7, 0.09, 1.28), cream, bevel=0.03)
    for sx in (-1.12, 1.12):
        tbox(f"BoothPost{sx}", (BX + sx, 1.95, BZ - 0.42), (0.12, 1.5, 0.12), pole, bevel=0.02)
    tbox("BoothSign", (BX, 2.78, BZ - 0.35), (2.55, 0.5, 0.12), tent, bevel=0.04)
    for k in range(7):
        tsphere(f"BoothSignBulb{k}", (BX - 1.02 + k * 0.34, 2.78, BZ - 0.27), 0.075, bulb, seg=10, rings=6)
    # 斜条纹雨棚：5 块倾斜板
    for k in range(5):
        tbox(f"BoothAwning{k}", (BX - 1.0 + k * 0.5, 3.1, BZ + 0.06), (0.5, 0.08, 1.35), g_coral if k % 2 == 0 else cream, rot=(math.radians(-18), 0, 0), bevel=0.02)
    # 柜台上的奖品：三颗彩球 + 小奖杯
    tsphere("PrizeBallA", (BX - 0.7, 1.5, BZ + 0.05), 0.25, balloon_c, seg=16, rings=10)
    tsphere("PrizeBallB", (BX - 0.15, 1.47, BZ + 0.12), 0.22, balloon_g, seg=16, rings=10)
    tsphere("PrizeBallC", (BX + 0.42, 1.5, BZ + 0.02), 0.25, balloon_t, seg=16, rings=10)
    tstar("PrizeStar", (BX + 0.95, 1.55, BZ + 0.05), 0.22, 0.095, 0.07, g_gold)

    # 右侧条纹帐篷亭
    TX, TZ = 5.7, -9.0
    for sx in (-1, 1):
        for sz in (-1, 1):
            tcyl(f"TentPost{sx}{sz}", (TX + sx * 0.95, 1.15, TZ + sz * 0.95), 0.07, 2.3, cream, vertices=10)
    tbox("TentCounter", (TX, 0.5, TZ), (2.2, 1.0, 2.2), tent_t, bevel=0.06)
    tcone("TentRoof", (TX, 2.95, TZ), 2.15, 0.12, 1.45, tent, vertices=8)
    ttorus("TentRoofRing", (TX, 2.34, TZ), 2.02, 0.07, cream, major_seg=8, minor_seg=6)
    tsphere("TentFinial", (TX, 3.78, TZ), 0.16, g_gold, seg=12, rings=8)
    for k in range(8):
        a = k * math.pi / 4.0
        tsphere(f"TentBulb{k}", (TX + 1.98 * math.cos(a), 2.33, TZ + 1.98 * math.sin(a)), 0.08, bulb, seg=10, rings=6)

    # 气球束（右侧）
    for i, (bx, by, bz, bm) in enumerate([(6.35, 2.75, -1.0, balloon_c), (6.7, 3.1, -1.25, balloon_g), (6.05, 3.25, -1.3, balloon_t), (6.5, 3.6, -0.9, balloon_c)]):
        tsphere(f"Balloon{i}", (bx, by, bz), 0.32, bm, seg=16, rings=12, scale3=(1.0, 1.18, 1.0))
        tcyl_between(f"BalloonString{i}", (bx, by - 0.38, bz), (6.45, 0.25, -1.05), 0.012, cream, vertices=4, smooth=False)
    tbox("BalloonWeight", (6.45, 0.12, -1.05), (0.36, 0.24, 0.36), wood, bevel=0.05)

    # 漂浮金星装饰
    for i, (sx, sy, sz, sr) in enumerate([(3.9, 4.5, -7.2, 0.42), (-2.9, 4.7, -8.6, 0.36), (2.6, 5.3, -8.2, 0.3), (-5.6, 4.4, -4.0, 0.28)]):
        tstar(f"AirStar{i}", (sx, sy, sz), sr, sr * 0.42, 0.08, g_gold)

    join_by_material(skip=lambda o: o.parent is not None or o.name.startswith("WheelMesh"))


# ----------------------------------------------------------------------------- 7. env-beach 海滩黄昏
def build_env_beach():
    tex = mat_textured("BeachBoardwalk", os.path.join(TEX_DIR, "tex-hoops-beach-boardwalk.jpg"), roughness=0.78, metallic=0.02)
    sand = mat_pbr("SandWarm", "#e9bd7c", roughness=0.92)
    sand_l = mat_pbr("SandLight", "#f3d197", roughness=0.9)
    deck_e = mat_pbr("DeckEdge", "#6b4a2e", roughness=0.75)
    paint = mat_pbr("LinePaintBeach", "#fff7e0", roughness=0.6, emit="#ffffff", emit_strength=0.08)
    keyfill = mat_pbr("KeyFillBeach", "#1f8a9a", roughness=0.65, emit="#0f6a7a", emit_strength=0.1)
    ocean = mat_pbr("OceanTeal", "#1789a3", metallic=0.15, roughness=0.08, coat=0.9, emit="#0d5a75", emit_strength=0.22)
    foam = mat_pbr("SeaFoam", "#fff7e6", roughness=0.5, emit="#fff2d6", emit_strength=0.45)
    trunk = mat_pbr("PalmTrunk", "#a06c3f", roughness=0.82)
    leaf = mat_pbr("PalmLeaf", "#2f9e5e", roughness=0.62, emit="#1f7a44", emit_strength=0.12, double_sided=True)
    coco = mat_pbr("Coconut", "#5a3a22", roughness=0.7)
    tower_w = mat_pbr("TowerCream", "#fff1d6", roughness=0.6)
    tower_r = mat_pbr("TowerCoral", "#e85d4a", roughness=0.55, emit="#d04a38", emit_strength=0.12)
    tower_t = mat_pbr("TowerTeal", "#2a9d9a", roughness=0.55)
    win = mat_pbr("WindowGlow", "#fff2b8", metallic=0.0, roughness=0.3, emit="#ffcf6b", emit_strength=1.6)
    board_c = mat_pbr("BoardCoral", "#ff6f61", roughness=0.3, coat=0.6)
    board_t = mat_pbr("BoardTeal", "#22c7b8", roughness=0.3, coat=0.6)
    board_g = mat_pbr("BoardGold", "#ffc247", roughness=0.3, coat=0.6)
    bamboo = mat_pbr("Bamboo", "#c99a58", roughness=0.65)
    flame = mat_pbr("Flame", "#ffd27a", roughness=0.3, emit="#ff9a2e", emit_strength=3.8)
    flame_c = mat_pbr("FlameCore", "#fff2b0", roughness=0.3, emit="#fff0a0", emit_strength=5.0)
    bulb = mat_pbr("BulbWarm", "#ffd27a", metallic=0.0, roughness=0.25, emit="#ffb347", emit_strength=3.0)
    wood = mat_pbr("RopePostWood", "#8a5a36", roughness=0.7)
    sail = mat_pbr("SailWhite", "#fff4e0", roughness=0.6, double_sided=True)
    hull = mat_pbr("HullDark", "#26435a", roughness=0.5)
    cream = mat_pbr("CreamWhite", "#fff3dc", roughness=0.55)

    # 沙滩 + 海面 + 浪花
    tbox("SandGround", (0, -0.14, -0.75), (60.0, 0.3, 29.5), sand)
    for i, (x, z, r, sx) in enumerate([(-11.5, -9.0, 3.2, 1.6), (10.5, -11.0, 3.6, 1.8), (9.5, 2.5, 2.6, 1.4), (-10.5, 4.0, 2.4, 1.3)]):
        tsphere(f"SandDune{i}", (x, -0.35, z), r, sand_l, seg=16, rings=8, scale3=(sx, 0.28, 1.0))
    tbox("Ocean", (0, -0.32, -34.0), (140.0, 0.12, 36.0), ocean)
    for i, (z, w, th) in enumerate([(-16.2, 70.0, 0.26), (-17.1, 58.0, 0.2), (-18.4, 44.0, 0.16), (-20.2, 30.0, 0.12)]):
        tbox(f"Foam{i}", ((-1) ** i * 1.5, -0.24, z), (w, 0.05, th), foam)

    # 木栈道平台：14 × 15 中心 (0,0,-2.2) → z +5.3..-9.7
    tplane_tiled("FloorDeck", (0, 0.062, -2.2), 14.0, 15.0, 4, 4, tex)
    tbox("DeckSlab", (0, -0.1, -2.2), (14.2, 0.32, 15.2), deck_e)

    # 场地线
    LY = 0.075
    tbox("LineBaseBack", (0, LY, -9.2), (12.6, 0.012, 0.09), paint)
    tbox("LineBaseFront", (0, LY, 4.6), (12.6, 0.012, 0.09), paint)
    for sx in (-1, 1):
        tbox(f"LineSideline{sx}", (sx * 6.3, LY, -2.3), (0.09, 0.012, 13.8), paint)
    tbox("KeyFill", (0, 0.068, -3.9), (4.6, 0.008, 4.2), keyfill)
    for sx in (-1, 1):
        tbox(f"KeySide{sx}", (sx * 2.3, LY, -3.9), (0.09, 0.012, 4.2), paint)
    tbox("FreeThrowLine", (0, LY, -1.8), (4.6, 0.012, 0.09), paint)
    ttorus("FreeThrowCircle", (0, LY, -1.8), 1.7, 0.045, paint, flat=0.14, major_seg=40, minor_seg=6)
    ttorus("ThreePointArc", (0, LY, RIM_Z), 6.1, 0.045, paint, flat=0.14, major_seg=64, minor_seg=6)
    ttorus("CenterCircle", (0, LY, 2.6), 1.05, 0.042, paint, flat=0.14, major_seg=36, minor_seg=6)

    # 棕榈树
    def palm(tag, bx, bz, height, lean, yaw0):
        n = 6
        pts = []
        for k in range(n + 1):
            t = k / n
            pts.append((bx + lean * t * t, height * t, bz))
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n
            tcyl_between(f"{tag}Trunk{k}", pts[k], pts[k + 1], 0.19 - 0.06 * t0, trunk, vertices=10, radius2=0.19 - 0.06 * t1)
        cx, cy, cz = pts[-1]
        for k in range(9):
            a = yaw0 + k * 2 * math.pi / 9.0
            L = 2.1 + 0.35 * math.sin(k * 1.7)
            lift = 0.95
            droop = 1.55
            segs = 5
            rows = []
            for s in range(segs + 1):
                t = s / segs
                r = L * t
                y = lift * math.sin(math.pi * t) * 0.55 + 0.45 * t - droop * t * t
                w = 0.44 * math.sin(math.pi * (0.12 + 0.88 * t)) * (1.0 - 0.35 * t)
                px, pz = cx + r * math.cos(a), cz + r * math.sin(a)
                qx, qz = -math.sin(a), math.cos(a)
                rows.append(((px + qx * w * 0.5, cy + y, pz + qz * w * 0.5), (px - qx * w * 0.5, cy + y, pz - qz * w * 0.5)))
            verts = []
            for l, r_ in rows:
                verts.append(l)
                verts.append(r_)
            faces = []
            for s in range(segs):
                i0 = s * 2
                faces.append((i0, i0 + 1, i0 + 3, i0 + 2))
            tpoly(f"{tag}Frond{k}", verts, faces, leaf, smooth=True)
        tsphere(f"{tag}CocoA", (cx - 0.14, cy - 0.02, cz + 0.12), 0.15, coco, seg=10, rings=8)
        tsphere(f"{tag}CocoB", (cx + 0.14, cy - 0.05, cz - 0.1), 0.14, coco, seg=10, rings=8)

    palm("PalmL", -6.6, -8.9, 4.4, 0.85, 0.4)
    palm("PalmR", 6.7, -8.4, 4.8, -0.9, 1.1)
    palm("PalmFar", -8.6, -5.6, 3.6, 0.55, 2.2)

    # 救生员塔（左后沙地）
    LX, LZ = -6.5, -11.3
    for sx in (-1, 1):
        for sz in (-1, 1):
            tbox(f"TowerLeg{sx}{sz}", (LX + sx * 0.82, 1.15, LZ + sz * 0.82), (0.16, 2.3, 0.16), tower_w, bevel=0.025)
    tbox("TowerBraceA", (LX, 1.0, LZ), (2.1, 0.14, 0.14), tower_t, rot=(0.0, 0.0, 0.7))
    tbox("TowerPlatform", (LX, 2.36, LZ), (2.2, 0.14, 2.2), tower_t, bevel=0.03)
    tbox("TowerCabin", (LX, 3.08, LZ), (1.55, 1.3, 1.5), tower_w, bevel=0.05)
    tbox("TowerWindow", (LX, 3.2, LZ + 0.77), (0.9, 0.55, 0.05), win, bevel=0.03)
    tbox("TowerBand", (LX, 2.62, LZ), (1.62, 0.14, 1.57), tower_r, bevel=0.03)
    tcone("TowerRoof", (LX, 4.03, LZ), 1.35, 0.14, 0.72, tower_r, vertices=4)
    tcyl("TowerFlagPole", (LX, 4.7, LZ), 0.03, 0.9, tower_w, vertices=6)
    tbox("TowerFlag", (LX + 0.3, 4.9, LZ), (0.6, 0.34, 0.03), tower_r)
    # 梯子（朝镜头）
    for sx in (-0.28, 0.28):
        tcyl_between(f"TowerRail{sx}", (LX + sx, 0.05, LZ + 0.95), (LX + sx, 2.42, LZ + 1.02), 0.035, tower_w, vertices=6)
    for k in range(5):
        y = 0.32 + k * 0.44
        tcyl_between(f"TowerRung{k}", (LX - 0.28, y, LZ + 0.96 + (y / 2.4) * 0.07), (LX + 0.28, y, LZ + 0.96 + (y / 2.4) * 0.07), 0.025, tower_w, vertices=6)

    # 冲浪板架（右后，deck 上）
    RX, RZ = 5.55, -8.35
    for i, (dx, mat, tilt) in enumerate([(-0.5, board_c, 0.16), (0.0, board_t, 0.02), (0.5, board_g, -0.14)]):
        tsphere(f"Surfboard{i}", (RX + dx, 1.12, RZ), 1.0, mat, seg=18, rings=12, scale3=(0.33, 1.04, 0.06), rot=(0, tilt, 0))
        tbox(f"SurfStripe{i}", (RX + dx, 1.12, RZ + 0.045), (0.05, 1.5, 0.03), cream, rot=(0, tilt, 0))
    tbox("SurfRackTop", (RX, 1.35, RZ - 0.08), (1.7, 0.09, 0.09), wood, bevel=0.02)
    tbox("SurfRackLow", (RX, 0.5, RZ - 0.08), (1.7, 0.09, 0.09), wood, bevel=0.02)
    for sx in (-0.72, 0.72):
        tbox(f"SurfRackLeg{sx}", (RX + sx, 0.7, RZ - 0.08), (0.1, 1.4, 0.1), wood, bevel=0.02)

    # 提基火把 ×4（木栈道四角）
    torches = [(-4.9, 4.3), (4.9, 4.3), (-4.9, -8.8), (4.9, -8.8)]
    for i, (tx, tz) in enumerate(torches):
        tcyl(f"TorchPost{i}", (tx, 0.85, tz), 0.065, 1.7, bamboo, vertices=10)
        for k in range(3):
            ttorus(f"TorchBand{i}{k}", (tx, 0.5 + k * 0.42, tz), 0.075, 0.018, trunk, major_seg=12, minor_seg=5)
        tcone(f"TorchCup{i}", (tx, 1.75, tz), 0.1, 0.17, 0.22, trunk, vertices=12)
        tico(f"TorchFlame{i}", (tx, 2.0, tz), 0.17, flame, subdiv=1, scale3=(1.0, 1.55, 1.0))
        tico(f"TorchCore{i}", (tx, 1.96, tz), 0.09, flame_c, subdiv=1, scale3=(1.0, 1.5, 1.0))

    # 后排木桩 + 麻绳护栏（deck 后沿）
    for k in range(6):
        px = -5.0 + k * 2.0
        tcyl(f"RopePost{k}", (px, 0.5, -9.75), 0.07, 1.0, wood, vertices=10)
    for k in range(5):
        a = (-5.0 + k * 2.0, 0.88, -9.75)
        b = (-5.0 + (k + 1) * 2.0, 0.88, -9.75)
        mid = ((a[0] + b[0]) / 2, 0.74, -9.75)
        tcyl_between(f"RopeA{k}", a, mid, 0.028, bamboo, vertices=6)
        tcyl_between(f"RopeB{k}", mid, b, 0.028, bamboo, vertices=6)

    # 棕榈间的串灯
    a = (-6.1, 4.35, -8.85)
    b = (6.25, 4.55, -8.35)
    n = 16
    pts = []
    for k in range(n + 1):
        t = k / n
        pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 0.75 * math.sin(math.pi * t), a[2] + (b[2] - a[2]) * t))
    for k in range(n):
        tcyl_between(f"SeaCable{k}", pts[k], pts[k + 1], 0.011, wood, vertices=4, smooth=False)
    for k in range(1, n):
        tsphere(f"SeaBulb{k}", (pts[k][0], pts[k][1] - 0.07, pts[k][2]), 0.075, bulb, seg=10, rings=6)

    # 远处帆船剪影
    SX, SZ = 8.5, -26.0
    tbox("SailHull", (SX, 0.1, SZ), (2.0, 0.3, 0.55), hull, bevel=0.06)
    tcyl("SailMast", (SX, 1.45, SZ), 0.035, 2.6, hull, vertices=6)
    tpoly("SailMain", [(SX + 0.08, 4.35 * 0.62 + 0.1, SZ), (SX + 0.08, 0.55, SZ), (SX + 1.05, 0.55, SZ)], [(0, 1, 2)], sail)
    tpoly("SailJib", [(SX - 0.08, 3.4, SZ), (SX - 0.08, 0.45, SZ), (SX - 0.85, 0.45, SZ)], [(0, 1, 2)], sail)
    fo = 0.01

    join_by_material()


# ----------------------------------------------------------------------------- 资产表
SIMPLE = {
    "ball": build_ball,
    "guide-dot": build_guide_dot,
    "target-ring": build_target_ring,
    "hoop": build_hoop,
    "env-street": build_env_street,
    "env-park": build_env_park,
    "env-beach": build_env_beach,
}
ORDER = list(SIMPLE.keys())


def main():
    global CUR_BUCKET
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
        CUR_BUCKET = None
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        scene.name = f"HP_{name}"
        scene.unit_settings.system = "METRIC"
        SIMPLE[name]()
        # 统一应用旋转/缩放（合并后的对象也处理），便于 GLB 层级干净
        bpy.context.view_layer.update()
        path = os.path.join(out_dir, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path)
        objs = [o for o in scene.objects if o.type == "MESH" and o.name != "Wheel"]
        built.append({"name": name, "bytes": os.path.getsize(path), "objects": len(scene.objects)})
        print(f"[hoops-blender:build] built {name} objects={len(scene.objects)} bytes={os.path.getsize(path)}")
    print("[hoops-blender] " + json.dumps({"ok": True, "built": built}, ensure_ascii=False))


if __name__ == "__main__":
    main()