#!/usr/bin/env python3
"""room-decor（房间装扮 · Cozy Room）原创 Blender 资产：38 个 GLB。
- room-shell：6×5m 剖面小屋（地板 RoomFloor + 后墙 RoomBackWall + 左窗墙 RoomLeftWall + 踢脚线/顶线 RoomTrim + 窗框 + 发光窗玻璃 WindowGlass + 窗帘 Curtain）
- 37 件家具 / 灯具 / 墙饰 / 绿植 / 地毯（与 packages/kernel-room-decor/src/catalog.ts 的 id 一一对应）
材质命名约定：Palette = 可换色主体（app 按 item.color 上色）；Wood / WoodDark / Metal / MetalDark / Leaf / LeafLight / Glow / Fabric /
Art / Soil / ScreenDark / MirrorGlass / BookClay / BookSage / BookCream / BookNavy / BookGold / ThrowSage / Flower 为固定材质。
坐标约定：three (x, y-up, z) → Blender (x, -z, y)；地面家具中心在原点、底面 y=0、正面朝 +z；
墙面物品原点在其中心、贴墙 z≈0、朝 +z 凸出；房间后墙在 z=-2.5（内表面），左墙在 x=-3（内表面），地板顶面 y=0。
用法：blender -b --factory-startup --python assets-src/room-decor/blender/build_assets.py -- --out-dir assets-src/room-decor/blender [--only sofa-cozy,room-shell]
"""
import argparse
import json
import math
import os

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


def mat(name, base="#ffffff", metallic=0.0, roughness=0.55, emit=None, emit_strength=0.0):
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


def sphere(name, pos, radius, material, scale=(1, 1, 1), seg=16, rings=10, rx=0.0, ry=0.0, rz=0.0):
    loc = (pos[0], -pos[2], pos[1])
    rot = (rx, -rz, ry)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (scale[0], scale[2], scale[1])
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(name, material, smooth=True)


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


def M():
    """标准材质表（Palette 为唯一可换色材质）。"""
    return {
        "pal": mat("Palette", "#d9c7a6", roughness=0.72),
        "wood": mat("Wood", "#a9764c", roughness=0.55),
        "woodd": mat("WoodDark", "#6b4830", roughness=0.62),
        "metal": mat("Metal", "#c9a24b", metallic=0.85, roughness=0.28),
        "metald": mat("MetalDark", "#3c3835", metallic=0.55, roughness=0.42),
        "leaf": mat("Leaf", "#4d8a5c", roughness=0.62),
        "leaf2": mat("LeafLight", "#79ad70", roughness=0.6),
        "glow": mat("Glow", "#ffd894", roughness=0.4, emit="#ffd08a", emit_strength=2.4),
        "fabric": mat("Fabric", "#f3ead9", roughness=0.88),
        "art": mat("Art", "#e6d4b4", roughness=0.55),
        "soil": mat("Soil", "#4d3a2b", roughness=0.95),
        "screen": mat("ScreenDark", "#1c2430", roughness=0.18, metallic=0.25, emit="#3a5878", emit_strength=0.35),
        "mirror": mat("MirrorGlass", "#cfdbe6", metallic=0.92, roughness=0.06),
        "b1": mat("BookClay", "#c26a4a", roughness=0.8),
        "b2": mat("BookSage", "#6f8f72", roughness=0.8),
        "b3": mat("BookCream", "#e8d7b4", roughness=0.8),
        "b4": mat("BookNavy", "#3e4c6b", roughness=0.8),
        "b5": mat("BookGold", "#d6a444", roughness=0.75),
        "throw": mat("ThrowSage", "#8fa98c", roughness=0.9),
        "flower": mat("Flower", "#efa8a0", roughness=0.7),
        "flower2": mat("FlowerYellow", "#f2c96a", roughness=0.7),
    }


def save(name):
    out = os.path.join(OUT_DIR, f"{name}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=out)
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris = 0
    for o in objects:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    info = {"name": name, "blend": out, "bytes": os.path.getsize(out), "objects": len(objects), "triangles": tris, "materials": len(bpy.data.materials)}
    print("[room-decor-blender] " + json.dumps(info, ensure_ascii=False))
    return info


# ===========================================================================
# room-shell：房间壳体（地板 + 后墙 + 左窗墙 + 踢脚线 / 顶线 + 窗 + 窗帘）
# ===========================================================================
def build_room_shell():
    m_floor = mat("RoomFloor", "#c79a68", roughness=0.5)
    m_back = mat("RoomBackWall", "#efe3cf", roughness=0.86)
    m_left = mat("RoomLeftWall", "#efe3cf", roughness=0.86)
    m_trim = mat("RoomTrim", "#f6efe2", roughness=0.55)
    m_glass = mat("WindowGlass", "#ffeccb", roughness=0.12, emit="#ffe2b8", emit_strength=1.6)
    m_curt = mat("Curtain", "#f4ecd9", roughness=0.92)
    m_metal = mat("Metal", "#c9a24b", metallic=0.85, roughness=0.28)

    # 地板（顶面 y=0，向镜头 / 右侧多出 0.18 的剖面台沿，更有沙盘模型感）
    box("Floor", (0.06, -0.11, 0.06), (6.36, 0.22, 5.36), m_floor, bevel=0.035)
    # 后墙与左墙（内表面分别在 z=-2.5、x=-3.0）
    box("BackWall", (0.06, 1.5, -2.57), (6.36, 3.0, 0.14), m_back)
    box("LeftWall", (-3.07, 1.5, 0.02), (0.14, 3.0, 5.04), m_left)
    # 踢脚线 / 顶线 / 转角柱
    box("BackBaseboard", (0.02, 0.09, -2.48), (6.02, 0.18, 0.05), m_trim, bevel=0.012)
    box("LeftBaseboard", (-2.975, 0.09, 0.0), (0.05, 0.18, 5.0), m_trim, bevel=0.012)
    box("BackCrown", (0.06, 2.96, -2.47), (6.36, 0.09, 0.24), m_trim, bevel=0.02)
    box("LeftCrown", (-2.97, 2.96, 0.02), (0.24, 0.09, 5.04), m_trim, bevel=0.02)
    box("CornerPost", (-2.94, 1.5, -2.45), (0.11, 3.0, 0.11), m_trim, bevel=0.025)
    box("RightEdgePost", (3.04, 1.5, -2.5), (0.08, 3.02, 0.2), m_trim, bevel=0.02)
    # 左侧窗（发光玻璃 + 十字窗棂 + 窗台 + 窗帘杆 + 两片窗帘）
    wx, wz, wy, ww, wh = -2.935, 0.15, 1.85, 1.9, 1.56
    box("WindowGlass", (wx - 0.01, wy, wz), (0.03, wh, ww), m_glass)
    box("WindowFrameTop", (-2.9, wy + wh / 2 + 0.06, wz), (0.12, 0.12, ww + 0.24), m_trim, bevel=0.02)
    box("WindowFrameBottom", (-2.9, wy - wh / 2 - 0.06, wz), (0.12, 0.12, ww + 0.24), m_trim, bevel=0.02)
    box("WindowFrameA", (-2.9, wy, wz - ww / 2 - 0.06), (0.12, wh + 0.02, 0.12), m_trim, bevel=0.02)
    box("WindowFrameB", (-2.9, wy, wz + ww / 2 + 0.06), (0.12, wh + 0.02, 0.12), m_trim, bevel=0.02)
    box("WindowMullionV", (-2.885, wy, wz), (0.06, wh, 0.055), m_trim)
    box("WindowMullionH", (-2.885, wy, wz), (0.06, 0.055, ww), m_trim)
    box("WindowSill", (-2.83, wy - wh / 2 - 0.12, wz), (0.3, 0.08, ww + 0.38), m_trim, bevel=0.025)
    cyl("CurtainRod", (-2.82, 2.76, wz), 0.032, 3.0, m_metal, axis="z", vertices=12)
    sphere("CurtainFinialA", (-2.82, 2.76, wz - 1.52), 0.07, m_metal, seg=12, rings=8)
    sphere("CurtainFinialB", (-2.82, 2.76, wz + 1.52), 0.07, m_metal, seg=12, rings=8)
    for i, (pz, tag) in enumerate(((wz - 1.18, "L"), (wz + 1.48, "R"))):
        box(f"CurtainPanel{tag}", (-2.8, 1.58, pz), (0.14, 2.3, 0.46), m_curt, bevel=0.05)
        for j in range(3):
            box(f"CurtainPleat{tag}{j}", (-2.71, 1.58, pz - 0.15 + j * 0.15), (0.07, 2.24, 0.075), m_curt, bevel=0.03)
    # 窗外远景天空板（夜景 / 白天由 app 调 WindowGlass 自发光，这里给一层柔光晕）
    box("WindowBloom", (-2.965, wy, wz), (0.01, wh + 0.3, ww + 0.3), mat("WindowHalo", "#fff1d6", emit="#ffe0b0", emit_strength=0.8))
    return save("room-shell")


# ===========================================================================
# 座椅 6
# ===========================================================================
def build_sofa_cozy():
    m = M()
    pal, wood, fab, metal = m["pal"], m["wood"], m["fabric"], m["metal"]
    # 底座与靠背（宽 1.8 深 0.86，面朝 +z）
    box("SofaBase", (0, 0.28, 0.0), (1.72, 0.32, 0.8), pal, bevel=0.1)
    box("SofaBack", (0, 0.78, -0.31), (1.72, 0.66, 0.22), pal, bevel=0.09)
    for sx in (-1, 1):
        box(f"Arm{sx}", (sx * 0.8, 0.5, 0.02), (0.16, 0.58, 0.84), pal, bevel=0.075)
        box(f"BackCushion{sx}", (sx * 0.42, 0.76, -0.15), (0.78, 0.46, 0.16), pal, bevel=0.075)
        box(f"SeatCushion{sx}", (sx * 0.42, 0.49, 0.08), (0.78, 0.2, 0.62), pal, bevel=0.085)
        cyl(f"Leg{sx}a", (sx * 0.68, 0.06, 0.3), 0.04, 0.12, wood, vertices=10, r2=0.028)
        cyl(f"Leg{sx}b", (sx * 0.68, 0.06, -0.3), 0.04, 0.12, wood, vertices=10, r2=0.028)
    # 抱枕与搭毯
    box("PillowA", (-0.56, 0.74, -0.02), (0.3, 0.3, 0.13), fab, bevel=0.06, rz=0.18, rx=-0.12)
    box("PillowB", (0.55, 0.73, -0.02), (0.28, 0.28, 0.12), m["b5"], bevel=0.06, rz=-0.2, rx=-0.12)
    box("ThrowBlanket", (0.18, 0.6, 0.28), (0.42, 0.06, 0.34), m["throw"], bevel=0.03)
    return save("sofa-cozy")


def build_armchair():
    m = M()
    pal, wood, fab = m["pal"], m["wood"], m["fabric"]
    box("Seat", (0, 0.37, 0.0), (0.78, 0.26, 0.76), pal, bevel=0.075)
    box("Back", (0, 0.8, -0.32), (0.78, 0.64, 0.16), pal, bevel=0.08)
    for sx in (-1, 1):
        box(f"Arm{sx}", (sx * 0.37, 0.6, 0.0), (0.14, 0.42, 0.7), pal, bevel=0.06)
        cyl(f"LegF{sx}", (sx * 0.29, 0.09, 0.27), 0.032, 0.18, wood, vertices=10, r2=0.024)
        cyl(f"LegB{sx}", (sx * 0.29, 0.09, -0.27), 0.032, 0.18, wood, vertices=10, r2=0.024)
    box("Cushion", (0, 0.53, 0.05), (0.58, 0.14, 0.56), pal, bevel=0.065)
    box("Pillow", (0.02, 0.68, -0.14), (0.34, 0.3, 0.12), fab, bevel=0.06, rx=-0.18)
    return save("armchair")


def build_beanbag():
    m = M()
    pal, fab = m["pal"], m["fabric"]
    sphere("BagBase", (0, 0.09, 0), 0.44, pal, scale=(1.0, 0.26, 1.0))
    sphere("BagMain", (0, 0.3, 0), 0.42, pal, scale=(1.0, 0.72, 1.0))
    sphere("BagBack", (0, 0.45, -0.14), 0.34, pal, scale=(1.05, 0.7, 0.78))
    sphere("BagSeat", (0, 0.34, 0.14), 0.3, fab, scale=(1.0, 0.3, 0.8))
    sphere("BagButton", (0, 0.61, -0.14), 0.055, fab, scale=(1, 0.5, 1))
    return save("beanbag")


def build_dining_chair():
    m = M()
    pal, wood = m["pal"], m["wood"]
    box("Seat", (0, 0.46, 0.02), (0.44, 0.06, 0.44), pal, bevel=0.045)
    for sx in (-1, 1):
        cyl(f"FrontLeg{sx}", (sx * 0.18, 0.23, 0.18), 0.026, 0.46, wood, vertices=10, r2=0.02)
        cyl(f"BackLeg{sx}", (sx * 0.18, 0.47, -0.18), 0.027, 0.94, wood, vertices=10, r2=0.022, rx=-0.05)
    box("BackRest", (0, 0.82, -0.2), (0.44, 0.17, 0.05), pal, bevel=0.03)
    box("BackTop", (0, 0.93, -0.21), (0.48, 0.06, 0.06), wood, bevel=0.02)
    cyl("Stretcher", (0, 0.2, 0.18), 0.018, 0.36, wood, axis="x", vertices=8)
    return save("dining-chair")


def build_stool():
    m = M()
    pal, wood, metal = m["pal"], m["wood"], m["metal"]
    cyl("Seat", (0, 0.46, 0), 0.22, 0.07, pal, vertices=24, bevel=0.025)
    for i in range(3):
        a = PI * 2 / 3 * i + 0.3
        cyl(f"Leg{i}", (0.14 * math.cos(a), 0.23, 0.14 * math.sin(a)), 0.026, 0.46, wood, vertices=10, r2=0.02, rx=0.14 * math.sin(a), ry=-0.14 * math.cos(a))
    torus("FootRing", (0, 0.17, 0), 0.16, 0.016, metal, major_seg=24, minor_seg=6)
    return save("stool")


def build_bench_window():
    m = M()
    pal, wood, fab = m["pal"], m["wood"], m["fabric"]
    box("BenchTop", (0, 0.44, 0), (1.76, 0.09, 0.7), wood, bevel=0.025)
    box("Cushion", (0, 0.55, 0), (1.66, 0.13, 0.62), pal, bevel=0.065)
    for sx in (-1, 1):
        box(f"LegA{sx}", (sx * 0.78, 0.21, 0.26), (0.08, 0.42, 0.08), wood, bevel=0.015)
        box(f"LegB{sx}", (sx * 0.78, 0.21, -0.26), (0.08, 0.42, 0.08), wood, bevel=0.015)
        box(f"Pillow{sx}", (sx * 0.58, 0.74, -0.2), (0.32, 0.3, 0.11), fab if sx < 0 else m["b2"], bevel=0.06, rx=-0.22, rz=sx * 0.15)
    box("LowerShelf", (0, 0.15, 0), (1.64, 0.05, 0.56), wood, bevel=0.015)
    box("Basket", (-0.45, 0.29, 0), (0.42, 0.22, 0.36), m["throw"], bevel=0.04)
    return save("bench-window")


# ===========================================================================
# 桌几 / 收纳 / 床具
# ===========================================================================
def build_coffee_table():
    m = M()
    pal, wood, fab, b1 = m["pal"], m["wood"], m["fabric"], m["b1"]
    box("Top", (0, 0.44, 0), (0.78, 0.07, 0.78), wood, bevel=0.07)
    box("LowerShelf", (0, 0.17, 0), (0.58, 0.045, 0.58), pal, bevel=0.035)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(f"Leg{sx}{sz}", (sx * 0.3, 0.21, sz * 0.3), 0.036, 0.42, wood, vertices=12, r2=0.028)
    box("BookA", (-0.16, 0.5, 0.08), (0.3, 0.035, 0.22), b1, bevel=0.008, rz=0.25)
    box("BookB", (-0.14, 0.53, 0.09), (0.27, 0.03, 0.2), m["b3"], bevel=0.008, rz=0.05)
    cyl("Cup", (0.2, 0.53, -0.1), 0.05, 0.09, fab, vertices=16, bevel=0.012)
    cyl("CupTop", (0.2, 0.575, -0.1), 0.042, 0.008, m["woodd"], vertices=16)
    return save("coffee-table")


def build_dining_table():
    m = M()
    pal, wood, fab, metal = m["pal"], m["wood"], m["fabric"], m["metal"]
    box("Top", (0, 0.75, 0), (1.82, 0.09, 0.82), pal, bevel=0.04)
    box("Apron", (0, 0.66, 0), (1.58, 0.1, 0.62), wood)
    box("Runner", (0, 0.8, 0), (0.52, 0.012, 0.7), fab)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(f"Leg{sx}{sz}", (sx * 0.78, 0.36, sz * 0.3), 0.05, 0.72, wood, vertices=12, r2=0.04)
    cyl("Bowl", (0, 0.87, 0), 0.14, 0.09, metal, vertices=20, r2=0.18)
    sphere("BreadA", (-0.04, 0.93, 0.02), 0.06, m["b3"], scale=(1.1, 0.8, 1))
    sphere("BreadB", (0.06, 0.93, -0.03), 0.055, m["b5"], scale=(1.1, 0.8, 1))
    return save("dining-table")


def build_desk_study():
    m = M()
    pal, wood, metal, fab = m["pal"], m["wood"], m["metal"], m["fabric"]
    box("DeskTop", (0, 0.77, 0), (1.82, 0.08, 0.76), pal, bevel=0.03)
    box("DrawerBlock", (0.6, 0.48, 0.0), (0.5, 0.46, 0.62), pal, bevel=0.025)
    for i in range(3):
        box(f"Drawer{i}", (0.6, 0.32 + i * 0.16, 0.315), (0.4, 0.12, 0.025), wood, bevel=0.012)
        sphere(f"Knob{i}", (0.6, 0.32 + i * 0.16, 0.34), 0.03, metal, seg=10, rings=6)
    for sx in (-1, 1):
        box(f"Leg{sx}", (sx * 0.8, 0.37, 0.26), (0.08, 0.74, 0.08), wood, bevel=0.015)
        box(f"LegB{sx}", (sx * 0.8, 0.37, -0.26), (0.08, 0.74, 0.08), wood, bevel=0.015)
    box("Modesty", (0, 0.52, -0.31), (1.54, 0.36, 0.04), wood)
    # 桌面小物：小台灯 / 书 / 笔筒
    cyl("LampBase", (-0.62, 0.825, -0.1), 0.1, 0.03, metal, vertices=16)
    cyl("LampStem", (-0.62, 0.93, -0.1), 0.018, 0.2, metal, vertices=10)
    cyl("LampShade", (-0.62, 1.05, -0.06), 0.12, 0.16, pal, vertices=16, r2=0.07)
    sphere("LampBulb", (-0.62, 1.02, -0.06), 0.05, m["glow"], seg=10, rings=6)
    box("BookA", (0.05, 0.84, 0.1), (0.36, 0.05, 0.26), m["b4"], bevel=0.01, rz=-0.12)
    box("BookB", (0.08, 0.885, 0.1), (0.32, 0.04, 0.23), fab, bevel=0.01, rz=0.08)
    cyl("PencilCup", (0.42, 0.88, -0.12), 0.055, 0.12, m["b2"], vertices=14)
    for i in range(3):
        cyl(f"Pencil{i}", (0.4 + i * 0.025, 0.97, -0.12 - i * 0.01), 0.008, 0.16, m["b5"], vertices=6)
    return save("desk-study")


def build_side_table():
    m = M()
    pal, metal, wood, fab = m["pal"], m["metal"], m["wood"], m["fabric"]
    cyl("Top", (0, 0.52, 0), 0.28, 0.055, pal, vertices=24, bevel=0.02)
    cyl("Stem", (0, 0.27, 0), 0.028, 0.5, metal, vertices=12)
    cyl("Base", (0, 0.025, 0), 0.19, 0.045, metal, vertices=24, bevel=0.015)
    sphere("Vase", (0.05, 0.64, 0.02), 0.085, fab, scale=(1, 1.15, 1))
    cyl("VaseNeck", (0.05, 0.73, 0.02), 0.035, 0.06, fab, vertices=12)
    box("Book", (-0.11, 0.565, -0.08), (0.2, 0.03, 0.26), m["b1"], bevel=0.008, rz=0.3)
    return save("side-table")


def build_bookshelf():
    m = M()
    pal, wood, woodd = m["pal"], m["wood"], m["woodd"]
    for sx in (-1, 1):
        box(f"Side{sx}", (sx * 0.87, 0.97, 0), (0.06, 1.94, 0.42), pal, bevel=0.015)
    box("BackPanel", (0, 0.97, -0.2), (1.7, 1.94, 0.035), woodd)
    shelves = [0.06, 0.5, 0.94, 1.38, 1.8]
    for i, y in enumerate(shelves):
        box(f"Shelf{i}", (0, y, 0.0), (1.7, 0.05, 0.4), wood, bevel=0.01)
    book_mats = [m["b1"], m["b2"], m["b3"], m["b4"], m["b5"], pal]
    # 4 层书：每层 9 本，宽度 / 高度 / 倾角略不同
    for row in range(4):
        by = shelves[row] + 0.025 + 0.06
        x = -0.76
        for k in range(9):
            w = 0.1 + ((row * 7 + k * 3) % 5) * 0.015
            h = 0.26 + ((row * 5 + k * 2) % 4) * 0.035
            mm = book_mats[(row * 3 + k) % len(book_mats)]
            box(f"Book{row}{k}", (x + w / 2, by + h / 2, 0.0), (w, h, 0.26), mm, bevel=0.008, rz=0.0 if (k % 6) else 0.12)
            x += w + 0.012
            if x > 0.6:
                break
    # 顶层小摆件
    cyl("TopPot", (-0.45, 1.92, 0.0), 0.08, 0.14, pal, vertices=14, r2=0.11)
    for i in range(4):
        a = PI / 2 * i + 0.4
        sphere(f"TopLeaf{i}", (-0.45 + 0.1 * math.cos(a), 2.07, 0.1 * math.sin(a)), 0.075, m["leaf"] if i % 2 else m["leaf2"], scale=(1, 0.7, 0.8))
    cyl("TopCandle", (0.4, 1.9, 0), 0.05, 0.16, m["fabric"], vertices=14)
    sphere("TopFlame", (0.4, 2.0, 0), 0.035, m["glow"], scale=(1, 1.4, 1), seg=10, rings=6)
    return save("bookshelf")


def build_tv_stand():
    m = M()
    pal, wood, metal, metald = m["pal"], m["wood"], m["metal"], m["metald"]
    box("Cabinet", (0, 0.4, 0), (1.78, 0.44, 0.48), pal, bevel=0.03)
    box("TopSlab", (0, 0.65, 0), (1.84, 0.055, 0.52), wood, bevel=0.02)
    for sx in (-1, 1):
        box(f"Front{sx}", (sx * 0.44, 0.4, 0.25), (0.82, 0.32, 0.03), wood, bevel=0.015)
        sphere(f"Knob{sx}", (sx * 0.22, 0.4, 0.275), 0.025, metal, seg=10, rings=6)
        cyl(f"Foot{sx}a", (sx * 0.74, 0.09, 0.16), 0.03, 0.18, metal, vertices=10)
        cyl(f"Foot{sx}b", (sx * 0.74, 0.09, -0.16), 0.03, 0.18, metal, vertices=10)
    box("TVStand", (0, 0.69, -0.02), (0.34, 0.03, 0.2), metald, bevel=0.01)
    box("TVNeck", (0, 0.77, -0.06), (0.07, 0.16, 0.05), metald)
    box("TVFrame", (0, 1.16, -0.06), (1.32, 0.74, 0.05), metald, bevel=0.025)
    box("TVScreen", (0, 1.16, -0.03), (1.24, 0.66, 0.02), m["screen"])
    box("Soundbar", (0, 0.705, 0.17), (0.86, 0.07, 0.09), metald, bevel=0.02)
    return save("tv-stand")


def build_cabinet_low():
    m = M()
    pal, wood, fab, metal = m["pal"], m["wood"], m["fabric"], m["metal"]
    box("Body", (0, 0.52, 0), (1.76, 0.72, 0.46), pal, bevel=0.035)
    box("Top", (0, 0.91, 0), (1.82, 0.055, 0.5), wood, bevel=0.02)
    for sx in (-1, 1):
        box(f"DoorFrame{sx}", (sx * 0.44, 0.52, 0.24), (0.8, 0.58, 0.03), pal, bevel=0.02)
        box(f"DoorInset{sx}", (sx * 0.44, 0.52, 0.258), (0.66, 0.44, 0.02), fab, bevel=0.01)
        sphere(f"Knob{sx}", (sx * 0.1, 0.56, 0.28), 0.028, metal, seg=10, rings=6)
        cyl(f"Leg{sx}a", (sx * 0.74, 0.08, 0.16), 0.032, 0.16, wood, vertices=10, r2=0.024)
        cyl(f"Leg{sx}b", (sx * 0.74, 0.08, -0.16), 0.032, 0.16, wood, vertices=10, r2=0.024)
    box("BookA", (-0.46, 0.975, 0.02), (0.32, 0.04, 0.24), m["b2"], bevel=0.008, rz=0.1)
    box("BookB", (-0.45, 1.02, 0.02), (0.28, 0.035, 0.21), m["b3"], bevel=0.008, rz=-0.06)
    sphere("Vase", (0.42, 1.03, 0), 0.11, m["throw"], scale=(1, 1.2, 1))
    return save("cabinet-low")


def build_cabinet_round():
    m = M()
    pal, wood, fab, metal = m["pal"], m["wood"], m["fabric"], m["metal"]
    box("Body", (0, 0.52, 0), (0.72, 0.72, 0.62), pal, bevel=0.13)
    box("Top", (0, 0.9, 0), (0.76, 0.05, 0.66), wood, bevel=0.08)
    cyl("DoorDisc", (0, 0.54, 0.31), 0.23, 0.03, fab, axis="z", vertices=24, bevel=0.01)
    sphere("DoorKnob", (0.13, 0.54, 0.34), 0.03, metal, seg=10, rings=6)
    for sx in (-1, 1):
        cyl(f"LegF{sx}", (sx * 0.26, 0.08, 0.22), 0.03, 0.16, wood, vertices=10, r2=0.022)
        cyl(f"LegB{sx}", (sx * 0.26, 0.08, -0.22), 0.03, 0.16, wood, vertices=10, r2=0.022)
    sphere("Vase", (-0.1, 1.0, 0.02), 0.075, m["b1"], scale=(1, 1.25, 1))
    cyl("VaseNeck", (-0.1, 1.1, 0.02), 0.032, 0.06, m["b1"], vertices=12)
    return save("cabinet-round")


def build_wardrobe():
    m = M()
    pal, woodd, metal, wood = m["pal"], m["woodd"], m["metal"], m["wood"]
    box("Body", (0, 1.05, 0), (1.76, 1.86, 0.54), pal, bevel=0.03)
    box("Crown", (0, 2.0, 0), (1.86, 0.11, 0.62), pal, bevel=0.025)
    box("Plinth", (0, 0.07, 0), (1.8, 0.14, 0.58), woodd)
    for sx in (-1, 1):
        box(f"Door{sx}", (sx * 0.43, 1.06, 0.28), (0.84, 1.68, 0.035), pal, bevel=0.02)
        for j in (-1, 1):
            box(f"Panel{sx}{j}", (sx * 0.43 + j * 0.21, 1.06, 0.3), (0.32, 1.46, 0.015), pal, bevel=0.02)
        sphere(f"Knob{sx}", (sx * 0.06, 1.06, 0.32), 0.038, metal, seg=12, rings=8)
    box("Seam", (0, 1.06, 0.295), (0.03, 1.66, 0.02), woodd)
    return save("wardrobe")


def build_bed_cozy():
    m = M()
    pal, wood, fab, woodd = m["pal"], m["wood"], m["fabric"], m["woodd"]
    box("Frame", (0, 0.28, 0), (1.8, 0.26, 1.8), pal, bevel=0.055)
    box("Headboard", (0, 0.72, -0.83), (1.8, 0.9, 0.14), pal, bevel=0.07)
    for i in range(5):
        box(f"Tuft{i}", (-0.72 + i * 0.36, 0.74, -0.755), (0.035, 0.68, 0.02), woodd)
    box("Mattress", (0, 0.52, 0.02), (1.68, 0.22, 1.68), fab, bevel=0.075)
    box("Duvet", (0, 0.66, 0.28), (1.7, 0.17, 1.14), pal, bevel=0.085)
    box("DuvetFold", (0, 0.74, -0.26), (1.68, 0.09, 0.26), fab, bevel=0.045)
    for sx in (-1, 1):
        box(f"Pillow{sx}", (sx * 0.42, 0.71, -0.58), (0.7, 0.17, 0.42), fab, bevel=0.08, rx=-0.12)
        cyl(f"Leg{sx}a", (sx * 0.78, 0.075, 0.76), 0.04, 0.15, wood, vertices=10, r2=0.03)
        cyl(f"Leg{sx}b", (sx * 0.78, 0.075, -0.76), 0.04, 0.15, wood, vertices=10, r2=0.03)
    box("Throw", (0.48, 0.76, 0.5), (0.52, 0.055, 0.66), m["throw"], bevel=0.03)
    return save("bed-cozy")


# ===========================================================================
# 地毯 3
# ===========================================================================
def build_rug_round():
    m = M()
    pal, fab, wood = m["pal"], m["fabric"], m["wood"]
    cyl("RugBase", (0, 0.018, 0), 1.4, 0.036, pal, vertices=48, bevel=0.012)
    cyl("RugMid", (0, 0.04, 0), 1.06, 0.012, fab, vertices=48)
    cyl("RugCenter", (0, 0.047, 0), 0.56, 0.012, pal, vertices=40)
    torus("RugRing", (0, 0.05, 0), 0.8, 0.022, fab, major_seg=48, minor_seg=6)
    return save("rug-round")


def build_rug_rect():
    m = M()
    pal, fab = m["pal"], m["fabric"]
    box("RugBase", (0, 0.018, 0), (2.78, 0.036, 1.78), pal, bevel=0.02)
    # 奶油色内框（四条细边）
    box("BorderA", (0, 0.04, 0.72), (2.42, 0.012, 0.075), fab)
    box("BorderB", (0, 0.04, -0.72), (2.42, 0.012, 0.075), fab)
    box("BorderC", (-1.2, 0.04, 0), (0.075, 0.012, 1.36), fab)
    box("BorderD", (1.2, 0.04, 0), (0.075, 0.012, 1.36), fab)
    for i, x in enumerate((-0.7, 0, 0.7)):
        box(f"Diamond{i}", (x, 0.04, 0), (0.4, 0.012, 0.4), fab, rz=PI / 4)
        box(f"DiamondCore{i}", (x, 0.048, 0), (0.18, 0.01, 0.18), pal, rz=PI / 4)
    return save("rug-rect")


def build_rug_checker():
    m = M()
    pal, fab = m["pal"], m["fabric"]
    box("RugBase", (0, 0.015, 0), (1.8, 0.03, 1.8), fab, bevel=0.015)
    n = 6
    cell = 0.25
    start = -(n * cell) / 2 + cell / 2
    for r in range(n):
        for c in range(n):
            if (r + c) % 2 == 0:
                box(f"Sq{r}{c}", (start + c * cell, 0.032, start + r * cell), (cell, 0.012, cell), pal)
    box("EdgeA", (0, 0.036, 0.86), (1.7, 0.012, 0.05), pal)
    box("EdgeB", (0, 0.036, -0.86), (1.7, 0.012, 0.05), pal)
    return save("rug-checker")


# ===========================================================================
# 绿植 4
# ===========================================================================
def build_monstera():
    m = M()
    pal, soil, leaf, leaf2, wood = m["pal"], m["soil"], m["leaf"], m["leaf2"], m["wood"]
    cyl("Pot", (0, 0.17, 0), 0.18, 0.34, pal, vertices=24, bevel=0.025, r2=0.24)
    torus("PotRim", (0, 0.34, 0), 0.235, 0.022, pal, major_seg=24, minor_seg=6)
    cyl("Soil", (0, 0.335, 0), 0.215, 0.03, soil, vertices=24)
    specs = [(-0.26, 1.05, 0.1, 0.34, 0.3, 0.35), (0.22, 1.18, -0.08, 0.36, 0.3, -0.4), (-0.02, 1.32, -0.18, 0.32, 0.28, 0.1), (0.34, 0.86, 0.14, 0.3, 0.27, -0.55), (-0.36, 0.72, -0.06, 0.28, 0.25, 0.5), (0.06, 0.94, 0.3, 0.3, 0.26, 0.15), (-0.12, 0.62, 0.26, 0.24, 0.22, 0.4)]
    for i, (x, y, z, sx, sz, rz) in enumerate(specs):
        cyl(f"Stem{i}", (x * 0.45, y * 0.55, z * 0.45), 0.018, y, m["leaf"], vertices=8, rx=z * 0.55, rz=-x * 0.55)
        sphere(f"Leaf{i}", (x, y, z), 0.5, leaf if i % 2 == 0 else leaf2, scale=(sx, 0.06, sz), seg=14, rings=8)
    return save("monstera")


def build_fiddle_leaf():
    m = M()
    pal, soil, leaf, leaf2, wood = m["pal"], m["soil"], m["leaf"], m["leaf2"], m["wood"]
    cyl("Pot", (0, 0.2, 0), 0.2, 0.4, pal, vertices=24, bevel=0.025, r2=0.25)
    cyl("Soil", (0, 0.395, 0), 0.22, 0.03, soil, vertices=24)
    cyl("Trunk", (0, 0.87, 0), 0.04, 1.05, wood, vertices=10, r2=0.028)
    levels = [(0.72, 0.3, 0.0), (0.86, -0.32, 0.12), (1.02, 0.24, 0.28), (1.16, -0.26, -0.22), (1.3, 0.34, -0.08), (1.44, -0.14, 0.18), (1.55, 0.1, -0.12), (1.22, 0.05, 0.36), (0.98, 0.42, -0.24)]
    for i, (y, ox, oz) in enumerate(levels):
        cyl(f"Branch{i}", (ox * 0.4, y + 0.05, oz * 0.4), 0.014, 0.26, wood, vertices=8, rz=ox * 1.6)
        sphere(f"Leaf{i}", (ox, y, oz), 0.5, leaf if i % 2 == 0 else leaf2, scale=(0.26, 0.045, 0.21), seg=14, rings=8, rz=ox * 0.9)
    return save("fiddle-leaf")


def build_cactus():
    m = M()
    pal, soil, leaf, leaf2, fl = m["pal"], m["soil"], m["leaf"], m["leaf2"], m["flower"]
    cyl("Pot", (0, 0.12, 0), 0.15, 0.24, pal, vertices=20, bevel=0.02, r2=0.18)
    torus("PotRim", (0, 0.24, 0), 0.18, 0.018, pal, major_seg=20, minor_seg=6)
    cyl("Soil", (0, 0.245, 0), 0.165, 0.025, soil, vertices=20)
    cyl("Body", (0, 0.42, 0), 0.105, 0.34, leaf, vertices=16)
    sphere("Top", (0, 0.59, 0), 0.105, leaf)
    cyl("ArmA", (0.16, 0.47, 0), 0.05, 0.18, leaf2, vertices=12)
    sphere("ArmATop", (0.16, 0.56, 0), 0.05, leaf2)
    sphere("RibA", (0.1, 0.43, 0), 0.02, leaf2, scale=(0.4, 1.4, 0.7))
    sphere("Flower", (0, 0.7, 0), 0.055, fl, scale=(1, 0.7, 1), seg=12, rings=8)
    sphere("FlowerCore", (0, 0.73, 0), 0.025, m["flower2"], seg=10, rings=6)
    return save("cactus")


def build_flower_vase():
    m = M()
    pal, fabric, leaf, leaf2, fl, fl2, wood = m["pal"], m["fabric"], m["leaf"], m["leaf2"], m["flower"], m["flower2"], m["wood"]
    sphere("VaseBody", (0, 0.26, 0), 0.2, pal, scale=(1, 1.25, 1))
    cyl("VaseNeck", (0, 0.52, 0), 0.075, 0.14, pal, vertices=16, r2=0.095)
    torus("VaseLip", (0, 0.59, 0), 0.085, 0.016, pal, major_seg=18, minor_seg=6)
    flowers = [(-0.1, 0.86, 0.05), (0.08, 0.92, -0.04), (0.0, 0.82, 0.12), (0.14, 0.8, 0.06), (-0.05, 0.98, -0.06), (-0.14, 0.78, -0.08)]
    for i, (x, y, z) in enumerate(flowers):
        cyl(f"Stem{i}", (x * 0.5, y * 0.72, z * 0.5), 0.012, y * 0.62, leaf, vertices=8, rx=z * 1.2, rz=-x * 1.2)
        sphere(f"Bloom{i}", (x, y, z), 0.075 if i % 2 == 0 else 0.065, fl if i % 3 else fl2, scale=(1, 0.75, 1), seg=12, rings=8)
        sphere(f"Core{i}", (x, y + 0.01, z + 0.048), 0.028, fl2 if i % 3 else fl, seg=8, rings=6)
    for i, (x, y, z) in enumerate(((-0.16, 0.7, 0.06), (0.16, 0.72, -0.04), (0.02, 0.66, -0.12))):
        sphere(f"Leaf{i}", (x, y, z), 0.5, leaf2, scale=(0.2, 0.035, 0.12), seg=10, rings=6, rz=i * 1.1)
    return save("flower-vase")


# ===========================================================================
# 灯具 4（落地灯 / 台灯 / 吊灯 / 烛台）
# ===========================================================================
def build_floor_lamp():
    m = M()
    pal, metal, glow = m["pal"], m["metal"], m["glow"]
    cyl("Base", (0, 0.03, 0), 0.23, 0.06, metal, vertices=24, bevel=0.015)
    cyl("Pole", (0, 0.88, 0), 0.022, 1.7, metal, vertices=12)
    # 弧形灯杆（两段斜杆）
    cyl("ArcA", (0.16, 1.82, 0.04), 0.02, 0.42, metal, vertices=10, rz=-1.05)
    cyl("ArcB", (0.4, 1.9, 0.08), 0.02, 0.2, metal, vertices=10, rz=-1.4)
    cyl("Shade", (0.42, 1.76, 0.09), 0.27, 0.3, pal, vertices=24, r2=0.12)
    torus("ShadeRim", (0.42, 1.61, 0.09), 0.27, 0.02, pal, major_seg=24, minor_seg=6)
    sphere("Bulb", (0.42, 1.62, 0.09), 0.11, glow, scale=(1, 0.8, 1), seg=14, rings=10)
    return save("floor-lamp")


def build_table_lamp():
    m = M()
    pal, metal, glow = m["pal"], m["metal"], m["glow"]
    cyl("Base", (0, 0.025, 0), 0.13, 0.05, metal, vertices=20, bevel=0.015)
    cyl("Stem", (0, 0.13, 0), 0.028, 0.18, metal, vertices=12)
    sphere("Bulb", (0, 0.3, 0), 0.11, glow, scale=(1, 0.75, 1), seg=14, rings=8)
    cyl("Shade", (0, 0.39, 0), 0.23, 0.17, pal, vertices=24, r2=0.21)
    sphere("ShadeCap", (0, 0.475, 0), 0.225, pal, scale=(1, 0.42, 1), seg=20, rings=10)
    torus("ShadeRim", (0, 0.305, 0), 0.225, 0.018, pal, major_seg=24, minor_seg=6)
    sphere("Knob", (0.1, 0.06, 0.06), 0.025, metal, seg=10, rings=6)
    return save("table-lamp")


def build_pendant_lamp():
    m = M()
    pal, metal, metald, glow = m["pal"], m["metal"], m["metald"], m["glow"]
    cyl("Rose", (0, 2.97, 0), 0.11, 0.05, metal, vertices=16, bevel=0.012)
    cyl("Cord", (0, 2.54, 0), 0.016, 0.86, metald, vertices=8)
    sphere("Shade", (0, 2.02, 0), 0.31, pal, scale=(1, 0.72, 1), seg=24, rings=14)
    torus("ShadeRim", (0, 1.87, 0), 0.29, 0.025, pal, major_seg=28, minor_seg=6)
    sphere("GlowCore", (0, 1.96, 0), 0.22, glow, scale=(1, 0.55, 1), seg=18, rings=10)
    sphere("Finial", (0, 2.26, 0), 0.05, metal, seg=10, rings=8)
    return save("pendant-lamp")


def build_candle_set():
    m = M()
    pal, metal, fabric, metald, glow = m["pal"], m["metal"], m["fabric"], m["metald"], m["glow"]
    cyl("Tray", (0, 0.02, 0), 0.24, 0.035, metal, vertices=24, bevel=0.012)
    candles = [(-0.1, 0.16, 0.06, 0.05), (0.02, 0.26, -0.07, 0.045), (0.12, 0.12, 0.07, 0.055)]
    for i, (x, h, z, r) in enumerate(candles):
        cyl(f"Candle{i}", (x, 0.04 + h / 2, z), r, h, fabric, vertices=14, bevel=0.015)
        cyl(f"Wick{i}", (x, 0.04 + h + 0.015, z), 0.006, 0.03, metald, vertices=6)
        sphere(f"Flame{i}", (x, 0.04 + h + 0.06, z), 0.038, glow, scale=(0.75, 1.35, 0.75), seg=10, rings=8)
    sphere("Diffuser", (-0.05, 0.14, -0.14), 0.075, pal, scale=(1, 1.15, 1))
    cyl("DiffuserNeck", (-0.05, 0.22, -0.14), 0.028, 0.05, pal, vertices=12)
    for i in range(4):
        a = 0.7 * i
        cyl(f"Reed{i}", (-0.05 + 0.05 * math.cos(a), 0.32, -0.14 + 0.05 * math.sin(a)), 0.006, 0.24, m["wood"], vertices=6, rz=0.28 * math.cos(a), rx=0.28 * math.sin(a))
    return save("candle-set")


# ===========================================================================
# 墙面 10（挂画 4 / 搁板 / 挂钟 / 圆镜 / 串灯 / 壁灯 / 吊绿萝）
# ===========================================================================
def wall_painting(name):
    m = M()
    pal, fab = m["pal"], m["fabric"]
    box("Frame", (0, 0, 0.035), (0.84, 0.84, 0.07), pal, bevel=0.022)
    box("Mat", (0, 0, 0.072), (0.72, 0.72, 0.015), m["art"])
    box("Canvas", (0, 0, 0.08), (0.62, 0.62, 0.012), m["art"])
    sphere("Nail", (0, 0.45, 0.02), 0.02, m["metal"], seg=8, rings=6)
    return save(name)


def build_wall_shelf():
    m = M()
    pal, metal, wood = m["pal"], m["metal"], m["wood"]
    box("ShelfLow", (0, 0.16, 0.14), (1.8, 0.05, 0.26), pal, bevel=0.015)
    box("ShelfHigh", (-0.45, -0.2, 0.14), (0.86, 0.05, 0.26), pal, bevel=0.015)
    for x in (-0.7, 0.0, 0.7):
        box(f"Bracket{x}", (x, 0.08, 0.03), (0.05, 0.18, 0.05), metal, bevel=0.01)
    # 下层摆件：书 3 本 + 小盆栽 + 蜡烛
    for i, (x, w, h, mm) in enumerate(((-0.66, 0.09, 0.22, m["b1"]), (-0.55, 0.1, 0.2, m["b3"]), (-0.43, 0.08, 0.24, m["b4"]))):
        box(f"Book{i}", (x, 0.185 + h / 2, 0.14), (w, h, 0.18), mm, bevel=0.008)
    cyl("Pot", (-0.05, 0.25, 0.14), 0.07, 0.13, m["throw"], vertices=14, r2=0.09)
    for i in range(5):
        a = PI * 2 / 5 * i
        sphere(f"Succ{i}", (-0.05 + 0.06 * math.cos(a), 0.34, 0.14 + 0.06 * math.sin(a)), 0.06, m["leaf"] if i % 2 else m["leaf2"], scale=(1, 0.8, 1), seg=10, rings=6)
    cyl("Candle", (0.42, 0.25, 0.14), 0.045, 0.14, m["fabric"], vertices=12)
    sphere("Flame", (0.42, 0.35, 0.14), 0.032, m["glow"], scale=(0.8, 1.4, 0.8), seg=8, rings=6)
    # 上层：小相框 + 小书
    box("FrameSmall", (-0.6, -0.14, 0.13), (0.24, 0.3, 0.03), wood, bevel=0.012)
    box("FramePic", (-0.6, -0.14, 0.15), (0.17, 0.23, 0.012), m["b2"])
    box("TopBook", (-0.2, -0.135, 0.14), (0.26, 0.06, 0.18), m["b3"], bevel=0.01, rz=0.05)
    return save("wall-shelf")


def build_wall_clock():
    m = M()
    pal, fab, metal, metald = m["pal"], m["fabric"], m["metal"], m["metald"]
    torus("Ring", (0, 0, 0.05), 0.36, 0.055, pal, axis="z", major_seg=36, minor_seg=10)
    cyl("Face", (0, 0, 0.04), 0.33, 0.045, fab, axis="z", vertices=32)
    for i in range(12):
        a = PI / 6 * i
        big = i % 3 == 0
        box(f"Tick{i}", (0.27 * math.cos(a), 0.27 * math.sin(a), 0.07), (0.045 if big else 0.02, 0.08 if big else 0.035, 0.02), metald, rz=a, bevel=0.004)
    box("HandHour", (0.07, 0.03, 0.08), (0.012, 0.2, 0.016), metald, rz=-2.1)
    box("HandMin", (-0.04, 0.12, 0.085), (0.01, 0.28, 0.014), metald, rz=0.5)
    sphere("Hub", (0, 0, 0.1), 0.035, metal, seg=12, rings=8)
    return save("wall-clock")


def build_mirror_round():
    m = M()
    pal, metal = m["pal"], m["metal"]
    torus("Frame", (0, 0, 0.045), 0.36, 0.04, pal, axis="z", major_seg=40, minor_seg=10)
    cyl("Glass", (0, 0, 0.03), 0.345, 0.025, m["mirror"], axis="z", vertices=40)
    torus("InnerRim", (0, 0, 0.05), 0.325, 0.012, metal, axis="z", major_seg=40, minor_seg=6)
    box("Hook", (0, 0.42, 0.02), (0.08, 0.09, 0.03), metal, bevel=0.01)
    return save("mirror-round")


def build_string_lights():
    m = M()
    metald, glow = m["metald"], m["glow"]
    # 沿 1.8 宽自然下垂的两段电线（5 段折线）
    pts = [(-0.92, 0.3), (-0.46, 0.06), (0.0, -0.08), (0.46, 0.06), (0.92, 0.3)]
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        ang = math.atan2(y1 - y0, x1 - x0)
        box(f"Wire{i}", (mx, my, 0.05), (math.hypot(x1 - x0, y1 - y0) + 0.02, 0.018, 0.018), metald, rz=ang)
    # 7 颗暖光灯泡沿弧线分布
    bulbs = [-0.8, -0.53, -0.27, 0.0, 0.27, 0.53, 0.8]
    for i, bx in enumerate(bulbs):
        t = abs(bx) / 0.92
        by = 0.3 - 0.38 * (1 - t * t) + 0.0
        cyl(f"Socket{i}", (bx, by - 0.05, 0.06), 0.028, 0.07, metald, vertices=8)
        sphere(f"Bulb{i}", (bx, by - 0.15, 0.065), 0.068, glow, scale=(1, 1.2, 1), seg=12, rings=8)
    return save("string-lights")


def build_wall_sconce():
    m = M()
    pal, metal, glow, metald = m["pal"], m["metal"], m["glow"], m["metald"]
    cyl("Plate", (0, 0, 0.025), 0.12, 0.045, metal, axis="z", vertices=20, bevel=0.012)
    box("Arm", (0, -0.02, 0.11), (0.04, 0.04, 0.16), metal)
    cyl("Shade", (0, 0.06, 0.18), 0.17, 0.24, pal, vertices=22, r2=0.1)
    torus("ShadeRim", (0, -0.055, 0.18), 0.17, 0.018, pal, major_seg=22, minor_seg=6)
    sphere("Bulb", (0, 0.02, 0.18), 0.09, glow, seg=12, rings=8)
    cyl("Cap", (0, 0.19, 0.18), 0.055, 0.04, metald, vertices=12)
    return save("wall-sconce")


def build_hanging_plant():
    m = M()
    pal, metal, soil, leaf, leaf2 = m["pal"], m["metal"], m["soil"], m["leaf"], m["leaf2"]
    torus("Hook", (0, 0.46, 0.05), 0.055, 0.014, metal, axis="z", major_seg=18, minor_seg=6)
    for i in range(3):
        a = PI * 2 / 3 * i
        cyl(f"Rope{i}", (0.1 * math.cos(a), 0.22, 0.07 + 0.02 * math.sin(a)), 0.011, 0.44, m["wood"], vertices=6, rx=0.24, rz=-0.24 * math.cos(a))
    cyl("Pot", (0, -0.05, 0.08), 0.13, 0.24, pal, vertices=20, r2=0.18, bevel=0.02)
    cyl("Soil", (0, 0.065, 0.08), 0.16, 0.02, soil, vertices=20)
    # 顶部叶冠
    for i in range(5):
        a = PI * 2 / 5 * i + 0.2
        sphere(f"TopLeaf{i}", (0.14 * math.cos(a), 0.12, 0.08 + 0.09 * math.sin(a)), 0.5, leaf if i % 2 else leaf2, scale=(0.15, 0.05, 0.13), seg=10, rings=6)
    # 4 条垂落藤蔓
    for s, (ox, length) in enumerate(((-0.16, 0.62), (-0.05, 0.78), (0.08, 0.7), (0.18, 0.52))):
        for k in range(5):
            y = -0.1 - length * (k + 1) / 5
            x = ox + 0.03 * math.sin(k * 1.3 + s)
            cyl(f"Vine{s}{k}", (x, y + length / 10, 0.1), 0.008, length / 5, leaf, vertices=6)
            sphere(f"VLeaf{s}{k}", (x + (0.055 if k % 2 else -0.055), y, 0.115), 0.5, leaf if (s + k) % 2 else leaf2, scale=(0.11, 0.035, 0.095), seg=8, rings=5, rz=(0.5 if k % 2 else -0.5))
    return save("hanging-plant")


# ===========================================================================
BUILDERS = {
    "room-shell": build_room_shell,
    "sofa-cozy": build_sofa_cozy,
    "armchair": build_armchair,
    "beanbag": build_beanbag,
    "dining-chair": build_dining_chair,
    "stool": build_stool,
    "bench-window": build_bench_window,
    "coffee-table": build_coffee_table,
    "dining-table": build_dining_table,
    "desk-study": build_desk_study,
    "side-table": build_side_table,
    "bookshelf": build_bookshelf,
    "tv-stand": build_tv_stand,
    "cabinet-low": build_cabinet_low,
    "cabinet-round": build_cabinet_round,
    "wardrobe": build_wardrobe,
    "bed-cozy": build_bed_cozy,
    "rug-round": build_rug_round,
    "rug-rect": build_rug_rect,
    "rug-checker": build_rug_checker,
    "monstera": build_monstera,
    "fiddle-leaf": build_fiddle_leaf,
    "cactus": build_cactus,
    "flower-vase": build_flower_vase,
    "floor-lamp": build_floor_lamp,
    "table-lamp": build_table_lamp,
    "pendant-lamp": build_pendant_lamp,
    "candle-set": build_candle_set,
    "painting-a": lambda: wall_painting("painting-a"),
    "painting-b": lambda: wall_painting("painting-b"),
    "painting-c": lambda: wall_painting("painting-c"),
    "painting-d": lambda: wall_painting("painting-d"),
    "wall-shelf": build_wall_shelf,
    "wall-clock": build_wall_clock,
    "mirror-round": build_mirror_round,
    "string-lights": build_string_lights,
    "wall-sconce": build_wall_sconce,
    "hanging-plant": build_hanging_plant,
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
    print("[room-decor-blender] " + json.dumps({"built": built}, ensure_ascii=False))


if __name__ == "__main__":
    main()