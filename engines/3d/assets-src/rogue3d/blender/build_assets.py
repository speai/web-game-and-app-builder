#!/usr/bin/env python3
"""rogue3d（迷你肉鸽 · Rogue Cubes）原创 Blender 资产：32 个 GLB。
- 角色 9 件：hero / slime / bat / skeleton / imp / golem / wraith / mage / boss-cube
- 房间模块 24 件：三主题地砖 floor-dungeon/ice/library、三主题墙 wall-stone/ice/bookcase、pillar、torch、brazier、crystal-lamp、candles、portal、chest、altar、spike-trap、banner、barrel、crate、bones、ice-crystal、statue、cauldron、books
坐标约定：three (x, y-up, z) → Blender (x, -z, y)；正面朝 three +Z（朝向镜头）；底面 y=0。
用法：blender -b --factory-startup --python assets-src/rogue3d/blender/build_assets.py -- --out-dir assets-src/rogue3d/blender [--only hero,slime]
"""
import argparse
import json
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = HERE
ONLY = []
R90 = math.radians(90)
PI = math.pi


def hex_lin(h):
    h = h.lstrip('#')
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def c(u):
        return u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4

    return (c(r), c(g), c(b), 1.0)


def _set(bsdf, names, value):
    for n in names if isinstance(names, (list, tuple)) else [names]:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return


def mat(name, base='#ffffff', metallic=0.0, roughness=0.55, emit=None, emit_strength=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    _set(bsdf, 'Base Color', hex_lin(base))
    _set(bsdf, 'Metallic', metallic)
    _set(bsdf, 'Roughness', roughness)
    if emit:
        _set(bsdf, ['Emission Color', 'Emission'], hex_lin(emit))
        _set(bsdf, ['Emission Strength'], emit_strength)
    return m


def clear():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.lights, bpy.data.cameras, bpy.data.images):
        for b in list(block):
            if b.users == 0:
                block.remove(b)
    bpy.context.scene.cursor.location = (0.0, 0.0, 0.0)


def finish(name, material, smooth=False, bevel=0.0):
    o = bpy.context.active_object
    o.name = name
    if material:
        o.data.materials.append(material)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    if bevel > 0:
        mod = o.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = 'ANGLE'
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


def cyl(name, pos, radius, depth, material, axis='y', bevel=0.0, vertices=16, smooth=True, rx=0.0, ry=0.0, rz=0.0, r2=None):
    loc = (pos[0], -pos[2], pos[1])
    rot = (0.0, 0.0, 0.0)
    if axis == 'x':
        rot = (0.0, R90, 0.0)
    elif axis == 'z':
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


def ico(name, pos, radius, material, scale=(1, 1, 1), sub=2, rx=0.0, ry=0.0, rz=0.0, smooth=False):
    loc = (pos[0], -pos[2], pos[1])
    rot = (rx, -rz, ry)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (scale[0], scale[2], scale[1])
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(name, material, smooth=smooth)


def torus(name, pos, major, minor, material, axis='y', major_seg=20, minor_seg=8, rx=0.0, ry=0.0, rz=0.0):
    loc = (pos[0], -pos[2], pos[1])
    rot = (0.0, 0.0, 0.0)
    if axis == 'z':
        rot = (R90, 0.0, 0.0)
    elif axis == 'x':
        rot = (0.0, R90, 0.0)
    if rx or ry or rz:
        rot = (rot[0] + rx, rot[1] - rz, rot[2] + ry)
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=major_seg, minor_segments=minor_seg, location=loc, rotation=rot)
    return finish(name, material, smooth=True)


def join_all(name):
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    bpy.context.scene.cursor.location = (0.0, 0.0, 0.0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    o.select_set(False)
    return o


def M():
    return {
        # 通用
        'Iron': mat('R_Iron', '#3e4654', 0.8, 0.35),
        'Steel': mat('R_Steel', '#b8c4d4', 0.88, 0.26),
        'Gold': mat('R_Gold', '#ffc94a', 1.0, 0.2),
        'Brass': mat('R_Brass', '#d99a3e', 0.9, 0.28),
        'Stone': mat('R_Stone', '#7c8799', 0.05, 0.78),
        'StoneDark': mat('R_StoneDark', '#454e60', 0.05, 0.82),
        'StoneWarm': mat('R_StoneWarm', '#9c8d7a', 0.0, 0.8),
        'Wood': mat('R_Wood', '#8a5a36', 0.0, 0.72),
        'WoodDark': mat('R_WoodDark', '#553722', 0.0, 0.8),
        'Leather': mat('R_Leather', '#73452a', 0.0, 0.7),
        'Bone': mat('R_Bone', '#ede3cf', 0.0, 0.6),
        'ClothRed': mat('R_ClothRed', '#c9333d', 0.0, 0.62),
        'ClothBlue': mat('R_ClothBlue', '#3f63d6', 0.0, 0.6),
        'ClothPurple': mat('R_ClothPurple', '#6a3fb5', 0.0, 0.58),
        'ClothGreen': mat('R_ClothGreen', '#2f9a63', 0.0, 0.62),
        'Skin': mat('R_Skin', '#f0c29c', 0.0, 0.62),
        'Black': mat('R_Black', '#171922', 0.1, 0.42),
        # 发光
        'GlowGold': mat('R_GlowGold', '#ffd45a', 0.0, 0.3, emit='#ffb52e', emit_strength=3.4),
        'GlowCyan': mat('R_GlowCyan', '#7fe9ff', 0.0, 0.25, emit='#4fdcff', emit_strength=3.2),
        'GlowBlue': mat('R_GlowBlue', '#6da8ff', 0.0, 0.25, emit='#3f7fff', emit_strength=3.2),
        'GlowViolet': mat('R_GlowViolet', '#b388ff', 0.0, 0.25, emit='#8a5cff', emit_strength=3.4),
        'GlowGreen': mat('R_GlowGreen', '#7dffb0', 0.0, 0.25, emit='#3dff8e', emit_strength=3.0),
        'GlowRed': mat('R_GlowRed', '#ff6a4a', 0.0, 0.3, emit='#ff3d22', emit_strength=3.2),
        'GlowOrange': mat('R_GlowOrange', '#ffb45a', 0.0, 0.3, emit='#ff8a1e', emit_strength=3.5),
        # 主题材质
        'DungeonTile': mat('R_DungeonTile', '#5d6778', 0.08, 0.74),
        'DungeonMoss': mat('R_DungeonMoss', '#3f7a4a', 0.0, 0.8),
        'IceTile': mat('R_IceTile', '#8fd3ee', 0.18, 0.22),
        'IceDeep': mat('R_IceDeep', '#2f7fb0', 0.12, 0.28),
        'IceWhite': mat('R_IceWhite', '#d9f4ff', 0.1, 0.16, emit='#9fe4ff', emit_strength=0.8),
        'LibTile': mat('R_LibTile', '#7a5a3e', 0.02, 0.58),
        'LibBrass': mat('R_LibBrass', '#c9923e', 0.86, 0.3),
        'LibGreen': mat('R_LibGreen', '#2d7a5f', 0.0, 0.6),
        'Slime': mat('R_Slime', '#48d67a', 0.0, 0.18, emit='#2bd06a', emit_strength=0.45),
        'BatPurple': mat('R_BatPurple', '#5b3f96', 0.0, 0.55),
        'ImpRed': mat('R_ImpRed', '#d43d32', 0.0, 0.5),
        'GolemGrey': mat('R_GolemGrey', '#6e7686', 0.1, 0.76),
        'WraithCloak': mat('R_WraithCloak', '#274a7c', 0.0, 0.48, emit='#1f6fb8', emit_strength=0.55),
        'MageRobe': mat('R_MageRobe', '#4b2f8f', 0.0, 0.54),
    }


# ============================================================ 角色

def build_hero(M):
    # 方块骑士：蓝金铠甲 + 红羽饰 + 长剑 + 鸢盾
    box('Body', (0, 0.92, 0), (0.74, 0.68, 0.56), M['ClothBlue'], bevel=0.09)
    box('ChestPlate', (0, 0.98, 0.29), (0.5, 0.36, 0.08), M['Steel'], bevel=0.03)
    box('Belt', (0, 0.6, 0), (0.8, 0.11, 0.62), M['Leather'], bevel=0.03)
    box('Buckle', (0, 0.6, 0.32), (0.16, 0.14, 0.06), M['Gold'], bevel=0.025)
    # 头与头盔
    box('Head', (0, 1.52, 0), (0.62, 0.56, 0.56), M['Steel'], bevel=0.08)
    box('Visor', (0, 1.5, 0.3), (0.46, 0.13, 0.05), M['Black'], bevel=0.02)
    box('EyeL', (-0.13, 1.5, 0.335), (0.08, 0.055, 0.03), M['GlowCyan'], bevel=0.01)
    box('EyeR', (0.13, 1.5, 0.335), (0.08, 0.055, 0.03), M['GlowCyan'], bevel=0.01)
    box('HelmCrest', (0, 1.84, 0.02), (0.12, 0.16, 0.56), M['Gold'], bevel=0.035)
    for i, z in enumerate((-0.22, -0.04, 0.14)):
        box(f'Plume{i}', (0, 2.0 + i * 0.07, z), (0.1, 0.16, 0.22), M['ClothRed'], bevel=0.045)
    # 肩甲 + 手臂
    for side in (-1, 1):
        box(f'Pauldron{side}', (side * 0.5, 1.22, 0), (0.26, 0.22, 0.5), M['Gold'], bevel=0.06)
        box(f'Arm{side}', (side * 0.51, 0.9, 0.02), (0.19, 0.42, 0.24), M['Steel'], bevel=0.05)
        box(f'Glove{side}', (side * 0.51, 0.66, 0.06), (0.22, 0.18, 0.28), M['Leather'], bevel=0.05)
        box(f'Boot{side}', (side * 0.22, 0.2, 0.04), (0.27, 0.4, 0.42), M['Leather'], bevel=0.07)
        box(f'BootTrim{side}', (side * 0.22, 0.38, 0.04), (0.29, 0.08, 0.44), M['Gold'], bevel=0.025)
    # 右手长剑（朝上）
    box('Blade', (0.65, 1.22, 0.14), (0.11, 1.0, 0.05), M['Steel'], bevel=0.02)
    box('BladeTip', (0.65, 1.82, 0.14), (0.075, 0.26, 0.045), M['Steel'], bevel=0.02)
    box('Fuller', (0.65, 1.24, 0.168), (0.035, 0.82, 0.015), M['GlowCyan'])
    box('Guard', (0.65, 0.7, 0.14), (0.38, 0.09, 0.12), M['Gold'], bevel=0.035)
    box('Grip', (0.65, 0.5, 0.14), (0.1, 0.3, 0.1), M['Leather'], bevel=0.025)
    sphere('Pommel', (0.65, 0.33, 0.14), 0.09, M['Gold'])
    # 左手鸢盾
    cyl('Shield', (-0.63, 0.92, 0.26), 0.42, 0.1, M['ClothBlue'], axis='z', vertices=8, smooth=False, bevel=0.03, rx=R90)
    cyl('ShieldRim', (-0.63, 0.92, 0.24), 0.47, 0.07, M['Gold'], axis='z', vertices=8, smooth=False, bevel=0.02, rx=R90)
    sphere('ShieldBoss', (-0.63, 0.92, 0.33), 0.13, M['Gold'])
    box('ShieldStripe', (-0.63, 0.92, 0.335), (0.08, 0.6, 0.03), M['Gold'])


def build_slime(M):
    # 果冻史莱姆方块：圆角半透明身体 + 内核 + 大眼睛
    sphere('Body', (0, 0.42, 0), 0.52, M['Slime'], scale=(1.12, 0.8, 1.0), seg=20, rings=14)
    box('Core', (0, 0.38, 0), (0.34, 0.3, 0.34), M['GlowGreen'], bevel=0.1)
    for side in (-1, 1):
        sphere(f'Eye{side}', (side * 0.2, 0.52, 0.4), 0.115, M['Black'])
        sphere(f'Glint{side}', (side * 0.165, 0.565, 0.49), 0.042, M['IceWhite'])
    box('Mouth', (0, 0.33, 0.44), (0.18, 0.06, 0.05), M['Black'], bevel=0.02)
    for i, (x, z) in enumerate(((-0.36, 0.2), (0.34, 0.12), (0.18, -0.28))):
        sphere(f'Bubble{i}', (x, 0.16, z), 0.085, M['GlowGreen'])
    torus('BaseRing', (0, 0.04, 0), 0.38, 0.055, M['GlowGreen'], axis='y')


def build_bat(M):
    # 洞穴魔蝠：紫翼 + 尖耳 + 獠牙
    sphere('Body', (0, 0.78, 0), 0.32, M['BatPurple'], scale=(0.9, 1.0, 0.85), seg=16, rings=10)
    box('Head', (0, 1.06, 0.1), (0.4, 0.32, 0.36), M['BatPurple'], bevel=0.1)
    for side in (-1, 1):
        cyl(f'Ear{side}', (side * 0.18, 1.36, 0.06), 0.13, 0.34, M['BatPurple'], axis='y', vertices=4, smooth=False, r2=0.0, rz=0.2 * side)
        sphere(f'Eye{side}', (side * 0.11, 1.1, 0.27), 0.06, M['GlowOrange'])
        sphere(f'Pupil{side}', (side * 0.11, 1.1, 0.32), 0.026, M['Black'])
        cyl(f'Fang{side}', (side * 0.08, 0.94, 0.27), 0.035, 0.12, M['Bone'], axis='y', vertices=4, smooth=False, r2=0.0)
        # 翅膀：三段羽翼
        box(f'WingIn{side}', (side * 0.52, 0.88, -0.02), (0.62, 0.1, 0.42), M['BatPurple'], bevel=0.04, rz=side * 0.28)
        box(f'WingMid{side}', (side * 0.9, 0.68, -0.08), (0.56, 0.09, 0.34), M['BatPurple'], bevel=0.04, rz=side * 0.5)
        box(f'WingTip{side}', (side * 1.18, 0.46, -0.14), (0.42, 0.08, 0.26), M['BatPurple'], bevel=0.035, rz=side * 0.75)
        box(f'WingBone{side}', (side * 0.6, 0.92, 0.08), (0.72, 0.07, 0.07), M['StoneDark'], bevel=0.025, rz=side * 0.35)
    box('Chest', (0, 0.66, 0.06), (0.34, 0.24, 0.3), M['Stone'], bevel=0.08)
    sphere('Tail', (0, 0.5, -0.2), 0.12, M['BatPurple'])


def build_skeleton(M):
    # 骷髅卫士：头骨 + 肋骨 + 锈剑 + 圆盾
    box('Skull', (0, 1.36, 0.02), (0.46, 0.42, 0.42), M['Bone'], bevel=0.11)
    box('Jaw', (0, 1.14, 0.08), (0.34, 0.16, 0.32), M['Bone'], bevel=0.06)
    for side in (-1, 1):
        box(f'EyeSocket{side}', (side * 0.12, 1.38, 0.22), (0.11, 0.11, 0.05), M['Black'], bevel=0.02)
        sphere(f'EyeGlow{side}', (side * 0.12, 1.38, 0.25), 0.036, M['GlowRed'])
        box(f'Tooth{side}', (side * 0.06, 1.16, 0.235), (0.05, 0.11, 0.04), M['Bone'], bevel=0.012)
    box('Spine', (0, 0.86, -0.02), (0.12, 0.62, 0.14), M['Bone'], bevel=0.03)
    for i in range(3):
        box(f'RibL{i}', (-0.17, 1.0 - i * 0.14, 0.02), (0.24, 0.06, 0.3), M['Bone'], bevel=0.025, rz=-0.16)
        box(f'RibR{i}', (0.17, 1.0 - i * 0.14, 0.02), (0.24, 0.06, 0.3), M['Bone'], bevel=0.025, rz=0.16)
    box('Pelvis', (0, 0.48, 0), (0.38, 0.16, 0.3), M['Bone'], bevel=0.06)
    for side in (-1, 1):
        box(f'LegUpper{side}', (side * 0.14, 0.3, 0), (0.1, 0.36, 0.12), M['Bone'], bevel=0.03)
        box(f'Foot{side}', (side * 0.14, 0.08, 0.06), (0.17, 0.14, 0.3), M['Bone'], bevel=0.04)
        box(f'Arm{side}', (side * 0.36, 0.9, 0.04), (0.1, 0.44, 0.12), M['Bone'], bevel=0.035, rz=side * 0.2)
    # 锈剑
    box('RustBlade', (0.58, 1.12, 0.16), (0.13, 0.86, 0.05), M['Iron'], bevel=0.02, rz=-0.1)
    box('RustEdge', (0.58, 1.12, 0.19), (0.035, 0.7, 0.015), M['GlowOrange'])
    box('CrossGuard', (0.54, 0.66, 0.14), (0.34, 0.08, 0.1), M['Brass'], bevel=0.03)
    box('Hilt', (0.53, 0.5, 0.14), (0.08, 0.26, 0.09), M['Leather'], bevel=0.02)
    # 圆盾
    cyl('Targe', (-0.5, 0.92, 0.24), 0.36, 0.09, M['WoodDark'], axis='z', vertices=12, rx=R90, bevel=0.03)
    cyl('TargeBoss', (-0.5, 0.92, 0.32), 0.12, 0.08, M['Iron'], axis='z', vertices=10, rx=R90)
    torus('TargeRim', (-0.5, 0.92, 0.3), 0.36, 0.045, M['Iron'], axis='z', major_seg=14, minor_seg=6)


def build_imp(M):
    # 顽劣小恶魔：红方块 + 双角 + 尾巴 + 草叉
    box('Body', (0, 0.74, 0), (0.6, 0.62, 0.52), M['ImpRed'], bevel=0.12)
    box('Belly', (0, 0.7, 0.25), (0.32, 0.32, 0.07), M['GlowOrange'], bevel=0.04)
    box('Head', (0, 1.24, 0.04), (0.56, 0.44, 0.48), M['ImpRed'], bevel=0.12)
    for side in (-1, 1):
        cyl(f'Horn{side}', (side * 0.2, 1.56, 0.02), 0.11, 0.3, M['Bone'], axis='y', vertices=8, r2=0.0, rz=side * 0.35)
        sphere(f'Eye{side}', (side * 0.14, 1.28, 0.28), 0.085, M['GlowGold'])
        sphere(f'Pupil{side}', (side * 0.14, 1.28, 0.34), 0.036, M['Black'])
        box(f'Leg{side}', (side * 0.18, 0.28, 0), (0.2, 0.34, 0.26), M['ImpRed'], bevel=0.07)
        box(f'Hoof{side}', (side * 0.18, 0.08, 0.04), (0.22, 0.14, 0.32), M['Black'], bevel=0.04)
        box(f'Arm{side}', (side * 0.4, 0.8, 0.02), (0.16, 0.38, 0.2), M['ImpRed'], bevel=0.06)
    box('Grin', (0, 1.12, 0.265), (0.26, 0.07, 0.04), M['Black'], bevel=0.02)
    for i in range(3):
        box(f'Tooth{i}', (-0.08 + i * 0.08, 1.12, 0.295), (0.045, 0.06, 0.03), M['Bone'], bevel=0.01)
    # 草叉
    cyl('PitchShaft', (0.55, 0.92, 0.12), 0.045, 1.5, M['WoodDark'], axis='y', vertices=8)
    for i, x in enumerate((0.43, 0.55, 0.67)):
        cyl(f'Prong{i}', (x, 1.76, 0.12), 0.035, 0.32, M['Steel'], axis='y', vertices=6, r2=0.0)
    box('PitchBar', (0.55, 1.6, 0.12), (0.34, 0.06, 0.08), M['Steel'], bevel=0.02)
    # 尾巴
    cyl('Tail1', (0.18, 0.5, -0.34), 0.06, 0.36, M['ImpRed'], axis='z', vertices=8)
    cyl('Tail2', (0.34, 0.62, -0.38), 0.05, 0.28, M['ImpRed'], axis='y', vertices=8, r2=0.03, rz=0.5)
    cyl('TailTip', (0.46, 0.78, -0.38), 0.11, 0.16, M['ImpRed'], axis='y', vertices=5, smooth=False, r2=0.0)


def build_golem(M):
    # 符文石像：厚重石块 + 发光符文
    box('Torso', (0, 1.02, 0), (1.0, 0.86, 0.68), M['GolemGrey'], bevel=0.12)
    box('TorsoTop', (0, 1.48, 0.02), (0.82, 0.22, 0.6), M['StoneDark'], bevel=0.08)
    box('Head', (0, 1.72, 0.08), (0.5, 0.4, 0.46), M['Stone'], bevel=0.1)
    box('Brow', (0, 1.84, 0.31), (0.46, 0.09, 0.09), M['StoneDark'], bevel=0.03)
    for side in (-1, 1):
        box(f'Eye{side}', (side * 0.13, 1.74, 0.32), (0.1, 0.06, 0.04), M['GlowCyan'], bevel=0.015)
    # 胸口大符文
    box('RuneV', (0, 1.08, 0.355), (0.1, 0.44, 0.04), M['GlowCyan'], bevel=0.02)
    box('RuneH', (0, 1.14, 0.36), (0.36, 0.1, 0.04), M['GlowCyan'], bevel=0.02)
    box('RuneTop', (0, 1.42, 0.36), (0.22, 0.08, 0.04), M['GlowCyan'], bevel=0.02)
    for side in (-1, 1):
        box(f'Shoulder{side}', (side * 0.7, 1.32, 0), (0.42, 0.42, 0.62), M['Stone'], bevel=0.11)
        box(f'ArmUpper{side}', (side * 0.78, 0.92, 0.02), (0.34, 0.44, 0.4), M['GolemGrey'], bevel=0.09)
        box(f'Forearm{side}', (side * 0.82, 0.58, 0.08), (0.42, 0.42, 0.48), M['Stone'], bevel=0.11)
        box(f'Fist{side}', (side * 0.84, 0.36, 0.14), (0.46, 0.3, 0.52), M['StoneDark'], bevel=0.1)
        box(f'Leg{side}', (side * 0.3, 0.3, 0), (0.36, 0.52, 0.46), M['StoneDark'], bevel=0.09)
        box(f'Foot{side}', (side * 0.3, 0.11, 0.08), (0.42, 0.22, 0.62), M['GolemGrey'], bevel=0.09)
        box(f'KneeRune{side}', (side * 0.3, 0.34, 0.25), (0.13, 0.13, 0.04), M['GlowCyan'], bevel=0.02)
    for i, x in enumerate((-0.38, 0.0, 0.38)):
        box(f'Belt{i}', (x, 0.62, 0.02), (0.26, 0.16, 0.72), M['StoneDark'], bevel=0.04)
    for i, (x, y) in enumerate(((-0.3, 1.2), (0.32, 1.24), (0.26, 0.9))):
        box(f'Crack{i}', (x, y, 0.35), (0.14, 0.04, 0.025), M['StoneDark'], rz=0.4 * (1 if i % 2 else -1))


def build_wraith(M):
    # 霜雾幽魂：兜帽斗篷 + 幽蓝眼睛 + 雾尾
    cyl('Cloak', (0, 0.72, 0), 0.5, 1.1, M['WraithCloak'], axis='y', vertices=10, r2=0.26)
    cyl('Hood', (0, 1.3, 0), 0.36, 0.46, M['WraithCloak'], axis='y', vertices=10, r2=0.2)
    sphere('FaceVoid', (0, 1.3, 0.2), 0.2, M['Black'], scale=(1.0, 1.1, 0.55))
    for side in (-1, 1):
        sphere(f'Eye{side}', (side * 0.085, 1.32, 0.3), 0.052, M['GlowCyan'])
        box(f'Sleeve{side}', (side * 0.44, 0.94, 0.08), (0.22, 0.5, 0.32), M['WraithCloak'], bevel=0.1, rz=side * 0.3)
        sphere(f'Wisp{side}', (side * 0.56, 0.7, 0.22), 0.085, M['GlowCyan'])
    torus('Collar', (0, 1.06, 0), 0.3, 0.06, M['GlowBlue'], axis='y')
    for i, x in enumerate((-0.26, 0.0, 0.26)):
        cyl(f'Tail{i}', (x, 0.22, -0.06 * i), 0.22, 0.4, M['WraithCloak'], axis='y', vertices=8, r2=0.03)
        sphere(f'TailWisp{i}', (x, 0.05, -0.06 * i), 0.07, M['GlowCyan'])
    sphere('ChestCore', (0, 1.0, 0.33), 0.085, M['GlowBlue'])


def build_mage(M):
    # 禁书术士：紫袍 + 兜帽 + 悬浮魔导书 + 法杖
    cyl('Robe', (0, 0.62, 0), 0.52, 1.12, M['MageRobe'], axis='y', vertices=10, r2=0.3)
    box('RobeTrim', (0, 0.16, 0.05), (0.74, 0.12, 0.6), M['Gold'], bevel=0.04)
    box('Stole', (0, 0.9, 0.33), (0.18, 0.72, 0.05), M['Gold'], bevel=0.025)
    sphere('Head', (0, 1.42, 0.04), 0.26, M['Skin'], seg=14, rings=10)
    cyl('Hood', (0, 1.52, -0.08), 0.4, 0.52, M['MageRobe'], axis='y', vertices=10, r2=0.18)
    torus('HoodRim', (0, 1.44, 0.12), 0.27, 0.05, M['Gold'], axis='y', major_seg=14)
    for side in (-1, 1):
        sphere(f'Eye{side}', (side * 0.1, 1.45, 0.28), 0.047, M['GlowViolet'])
    box('Beard', (0, 1.2, 0.25), (0.24, 0.3, 0.14), M['Bone'], bevel=0.07)
    # 法杖
    cyl('Staff', (0.58, 1.0, 0.1), 0.055, 1.9, M['WoodDark'], axis='y', vertices=8)
    torus('StaffRing', (0.58, 1.92, 0.1), 0.17, 0.045, M['Gold'], axis='z', major_seg=16)
    sphere('StaffOrb', (0.58, 1.92, 0.1), 0.13, M['GlowViolet'])
    # 悬浮魔导书
    box('BookCover', (-0.55, 1.12, 0.28), (0.46, 0.58, 0.11), M['ClothPurple'], bevel=0.03, ry=0.22)
    box('BookPages', (-0.55, 1.12, 0.35), (0.39, 0.5, 0.04), M['Bone'], ry=0.22)
    box('BookClasp', (-0.55, 1.12, 0.42), (0.1, 0.5, 0.04), M['Gold'], ry=0.22)
    for i, y in enumerate((0.6, 0.9, 1.2)):
        box(f'RuneGlyph{i}', (-0.5 + i * 0.03, y, 0.41), (0.13, 0.04, 0.02), M['GlowViolet'])


def build_boss_cube(M):
    # 魔方领主：巨型黑曜石立方 + 金冠 + 双角 + 熔核 + 浮游拳
    box('Body', (0, 1.12, 0), (1.3, 1.2, 1.1), M['StoneDark'], bevel=0.16)
    box('ArmorFront', (0, 1.14, 0.56), (0.92, 0.84, 0.12), M['Iron'], bevel=0.08)
    box('ArmorGold', (0, 1.14, 0.62), (0.34, 0.72, 0.08), M['Gold'], bevel=0.05)
    # 熔核
    ico('Core', (0, 1.18, 0.67), 0.24, M['GlowOrange'], sub=1, smooth=False)
    torus('CoreRing', (0, 1.18, 0.7), 0.31, 0.055, M['Gold'], axis='z', major_seg=16)
    # 头
    box('Head', (0, 2.02, 0.06), (0.78, 0.58, 0.66), M['StoneDark'], bevel=0.14)
    box('Visor', (0, 2.0, 0.4), (0.56, 0.16, 0.06), M['Black'], bevel=0.03)
    for side in (-1, 1):
        box(f'Eye{side}', (side * 0.17, 2.02, 0.44), (0.14, 0.08, 0.04), M['GlowOrange'], bevel=0.015)
        cyl(f'Horn{side}', (side * 0.38, 2.45, 0.02), 0.16, 0.52, M['Gold'], axis='y', vertices=8, r2=0.02, rz=side * 0.45)
        box(f'Shoulder{side}', (side * 0.88, 1.52, 0), (0.44, 0.36, 0.8), M['StoneDark'], bevel=0.11)
        # 浮游护手
        box(f'Fist{side}', (side * 1.08, 0.72, 0.22), (0.42, 0.4, 0.44), M['Iron'], bevel=0.11)
        box(f'FistRune{side}', (side * 1.08, 0.74, 0.45), (0.16, 0.16, 0.04), M['GlowOrange'], bevel=0.02)
        box(f'Leg{side}', (side * 0.38, 0.34, 0), (0.4, 0.44, 0.5), M['Black'], bevel=0.1)
        box(f'Foot{side}', (side * 0.38, 0.12, 0.08), (0.46, 0.24, 0.68), M['Iron'], bevel=0.09)
    # 金冠
    torus('CrownBase', (0, 2.38, 0.06), 0.36, 0.09, M['Gold'], axis='y', major_seg=12)
    for i in range(5):
        a = -0.8 + i * 0.4
        x = math.sin(a) * 0.34
        z = 0.06 + math.cos(a) * 0.34
        cyl(f'CrownSpike{i}', (x, 2.62, z), 0.085, 0.28, M['Gold'], axis='y', vertices=4, smooth=False, r2=0.0)
        sphere(f'CrownGem{i}', (x, 2.77, z), 0.045, M['GlowRed'] if i % 2 == 0 else M['GlowOrange'])
    # 背部披风
    box('Cape', (0, 1.24, -0.62), (1.18, 1.1, 0.08), M['ClothRed'], bevel=0.04)
    for i, x in enumerate((-0.42, 0.0, 0.42)):
        box(f'CapeStripe{i}', (x, 1.22, -0.67), (0.08, 1.0, 0.03), M['Gold'])


# ============================================================ 三主题地砖 / 墙

def build_floor_tile(name, M, kind):
    # 1×1 地砖：底座 + 倒角边 + 中心镶片 + 四角铆钉
    if kind == 'dungeon':
        base, inlay, glow = M['DungeonTile'], M['StoneDark'], M['DungeonMoss']
    elif kind == 'ice':
        base, inlay, glow = M['IceTile'], M['IceDeep'], M['IceWhite']
    else:
        base, inlay, glow = M['LibTile'], M['WoodDark'], M['LibBrass']
    box('Slab', (0, 0.06, 0), (0.98, 0.12, 0.98), base, bevel=0.05)
    box('Under', (0, -0.04, 0), (0.92, 0.08, 0.92), M['StoneDark'], bevel=0.03)
    if kind == 'dungeon':
        box('GrooveA', (0, 0.125, 0.3), (0.8, 0.015, 0.04), M['Black'])
        box('GrooveB', (0, 0.125, -0.3), (0.8, 0.015, 0.04), M['Black'])
        box('Moss1', (-0.32, 0.128, 0.1), (0.18, 0.02, 0.24), glow, bevel=0.01)
        box('Moss2', (0.34, 0.128, -0.18), (0.13, 0.02, 0.2), glow, bevel=0.01)
    elif kind == 'ice':
        cyl('Inlay', (0, 0.126, 0), 0.26, 0.025, inlay, axis='y', vertices=6, smooth=False)
        cyl('Core', (0, 0.135, 0), 0.12, 0.025, glow, axis='y', vertices=6, smooth=False)
        for i, (x, z) in enumerate(((-0.34, 0.34), (0.34, 0.34), (-0.34, -0.34), (0.34, -0.34))):
            box(f'Frost{i}', (x, 0.132, z), (0.14, 0.025, 0.14), glow, bevel=0.02, ry=0.3)
    else:
        for i in range(4):
            z = -0.33 + i * 0.22
            box(f'Plank{i}', (0, 0.128, z), (0.86, 0.02, 0.19), M['Wood'] if i % 2 == 0 else M['LibTile'], bevel=0.012)
        box('InlayFrame', (0, 0.145, 0), (0.42, 0.02, 0.42), M['LibBrass'], bevel=0.02)
        box('InlayCore', (0, 0.155, 0), (0.3, 0.02, 0.3), M['LibGreen'], bevel=0.02)
        box('RuneLine', (0, 0.162, 0), (0.2, 0.015, 0.04), M['GlowGold'])
    for i, (x, z) in enumerate(((-0.4, 0.4), (0.4, 0.4), (-0.4, -0.4), (0.4, -0.4))):
        cyl(f'Stud{i}', (x, 0.13, z), 0.045, 0.035, M['Steel'] if kind != 'ice' else M['IceWhite'], axis='y', vertices=6, bevel=0.012)


def build_wall(name, M, kind):
    # 1 格宽墙模块：底座 + 墙身 + 压顶 + 主题细节
    if kind == 'stone':
        body, trim = M['Stone'], M['StoneDark']
    elif kind == 'ice':
        body, trim = M['IceDeep'], M['IceTile']
    else:
        body, trim = M['WoodDark'], M['LibBrass']
    box('WallBody', (0, 0.66, 0), (0.98, 1.3, 0.46), body, bevel=0.06)
    box('WallCap', (0, 1.36, 0), (1.02, 0.14, 0.56), trim, bevel=0.05)
    box('WallBase', (0, 0.08, 0), (1.0, 0.16, 0.52), trim, bevel=0.04)
    if kind == 'stone':
        for row in range(3):
            for i in range(3):
                x = -0.3 + i * 0.3 + (0.15 if row % 2 else 0)
                if x > 0.42:
                    continue
                box(f'Brick{row}{i}', (x, 0.34 + row * 0.36, 0.24), (0.26, 0.28, 0.05), M['StoneWarm'] if (row + i) % 2 else M['Stone'], bevel=0.025)
        box('Crack', (0.2, 0.9, 0.265), (0.2, 0.06, 0.035), M['Black'], rz=0.45)
        box('Moss', (-0.24, 1.32, 0.24), (0.34, 0.08, 0.08), M['DungeonMoss'], bevel=0.03)
    elif kind == 'ice':
        for i, (x, y) in enumerate(((-0.26, 0.42), (0.22, 0.7), (-0.05, 1.02))):
            ico(f'IceBlock{i}', (x, y, 0.24), 0.17, M['IceTile'] if i % 2 else M['IceWhite'], scale=(1.15, 1.2, 0.55), sub=1, smooth=False, rz=0.2 * i)
        for i, x in enumerate((-0.3, 0.0, 0.3)):
            cyl(f'Icicle{i}', (x, 1.16, 0.26), 0.07, 0.32, M['IceWhite'], axis='y', vertices=5, smooth=False, r2=0.0)
        sphere('FrostCore', (0, 0.7, 0.25), 0.07, M['GlowCyan'])
    else:
        # 书架上两排书 + 顶灯
        for row in range(2):
            box(f'Shelf{row}', (0, 0.42 + row * 0.44, 0.24), (0.88, 0.06, 0.12), M['LibBrass'], bevel=0.02)
            colors = [M['ClothRed'], M['ClothBlue'], M['ClothPurple'], M['ClothGreen'], M['Leather'], M['Gold']]
            for i in range(6):
                h = 0.24 + (i % 3) * 0.045
                box(f'Book{row}{i}', (-0.34 + i * 0.135, 0.42 + row * 0.44 + 0.03 + h / 2, 0.2), (0.1, h, 0.22), colors[(i + row * 2) % len(colors)], bevel=0.015)
        box('TopLamp', (0, 1.28, 0.25), (0.2, 0.12, 0.1), M['GlowGold'], bevel=0.03)


# ============================================================ 房间道具

def build_pillar(M):
    box('Base', (0, 0.12, 0), (0.62, 0.24, 0.62), M['StoneDark'], bevel=0.06)
    cyl('Shaft', (0, 1.02, 0), 0.22, 1.56, M['Stone'], axis='y', vertices=10, bevel=0.03)
    for i, y in enumerate((0.36, 1.0, 1.56)):
        torus(f'Band{i}', (0, y, 0), 0.24, 0.055, M['StoneDark'], axis='y', major_seg=12, minor_seg=6)
    box('Capital', (0, 1.92, 0), (0.6, 0.24, 0.6), M['StoneDark'], bevel=0.07)
    box('Rune', (0, 1.02, 0.225), (0.12, 0.42, 0.04), M['GlowCyan'], bevel=0.02)
    sphere('TopOrb', (0, 2.14, 0), 0.14, M['GlowGold'])


def build_torch(M):
    cyl('Stand', (0, 0.5, 0), 0.07, 1.0, M['Iron'], axis='y', vertices=8)
    cyl('Base', (0, 0.06, 0), 0.24, 0.12, M['StoneDark'], axis='y', vertices=10, bevel=0.03)
    cyl('Cup', (0, 1.04, 0), 0.24, 0.2, M['Brass'], axis='y', vertices=10, r2=0.34, bevel=0.03)
    box('Coals', (0, 1.12, 0), (0.38, 0.08, 0.38), M['Black'], bevel=0.05)
    cyl('FlameOuter', (0, 1.38, 0), 0.23, 0.5, M['GlowOrange'], axis='y', vertices=7, smooth=False, r2=0.02)
    cyl('FlameMid', (0, 1.34, 0), 0.15, 0.38, M['GlowGold'], axis='y', vertices=7, smooth=False, r2=0.01)
    cyl('FlameCore', (0, 1.28, 0), 0.08, 0.26, M['GlowCyan'], axis='y', vertices=5, smooth=False, r2=0.01)
    for i, a in enumerate((0.0, 1.57, 3.14, 4.71)):
        box(f'Ring{i}', (math.cos(a) * 0.29, 1.07, math.sin(a) * 0.29), (0.16, 0.08, 0.08), M['Brass'], bevel=0.03)


def build_brazier(M):
    cyl('Foot', (0, 0.08, 0), 0.32, 0.16, M['Iron'], axis='y', vertices=10, bevel=0.04)
    cyl('Stem', (0, 0.4, 0), 0.11, 0.52, M['Iron'], axis='y', vertices=8)
    cyl('Bowl', (0, 0.76, 0), 0.3, 0.28, M['Brass'], axis='y', vertices=12, r2=0.56, bevel=0.04)
    torus('BowlRim', (0, 0.9, 0), 0.56, 0.055, M['Gold'], axis='y', major_seg=16, minor_seg=6)
    box('Coals', (0, 0.9, 0), (0.74, 0.12, 0.74), M['Black'], bevel=0.08)
    cyl('FlameA', (0, 1.3, 0), 0.32, 0.72, M['GlowOrange'], axis='y', vertices=7, smooth=False, r2=0.02)
    cyl('FlameB', (0.16, 1.24, 0.08), 0.2, 0.5, M['GlowGold'], axis='y', vertices=6, smooth=False, r2=0.01)
    cyl('FlameC', (-0.17, 1.22, -0.06), 0.18, 0.46, M['GlowGold'], axis='y', vertices=6, smooth=False, r2=0.01)
    for i, a in enumerate((0.5, 2.2, 3.9, 5.5)):
        sphere(f'Spark{i}', (math.cos(a) * 0.36, 1.66 + (i % 2) * 0.18, math.sin(a) * 0.36), 0.055, M['GlowGold'])


def build_crystal_lamp(M):
    cyl('Base', (0, 0.08, 0), 0.34, 0.16, M['IceDeep'], axis='y', vertices=8, bevel=0.04)
    cyl('Stem', (0, 0.46, 0), 0.09, 0.72, M['IceDeep'], axis='y', vertices=8)
    torus('Ring', (0, 0.86, 0), 0.26, 0.05, M['Steel'], axis='y', major_seg=14, minor_seg=6)
    for i, (x, z, h, tilt) in enumerate(((0, 0, 0.9, 0), (-0.22, 0.06, 0.62, -0.28), (0.24, 0.02, 0.7, 0.24), (0.04, -0.2, 0.56, 0.25))):
        cyl(f'Crystal{i}', (x, 0.86 + h / 2, z), 0.13, h, M['GlowCyan'] if i == 0 else M['IceWhite'], axis='y', vertices=6, smooth=False, r2=0.02, rz=tilt if i != 3 else 0, rx=tilt if i == 3 else 0)
    sphere('Core', (0, 1.16, 0), 0.12, M['GlowBlue'])
    for i in range(3):
        sphere(f'Mote{i}', (-0.18 + i * 0.18, 1.32 + (i % 2) * 0.12, 0.16 - i * 0.1), 0.04, M['GlowCyan'])


def build_candles(M):
    # 悬浮烛台群（图书馆）
    cyl('BaseRing', (0, 0.06, 0), 0.28, 0.1, M['LibBrass'], axis='y', vertices=10, bevel=0.03)
    for i, (x, y, z, h) in enumerate(((0, 0.86, 0, 0.5), (-0.3, 0.7, 0.08, 0.38), (0.3, 0.74, -0.06, 0.42), (0.08, 1.08, -0.22, 0.3))):
        cyl(f'Wick{i}', (x, y + h / 2, z), 0.012, 0.1, M['Black'], axis='y', vertices=4)
        cyl(f'Flame{i}', (x, y + h / 2 + 0.17, z), 0.075, 0.2, M['GlowGold'], axis='y', vertices=6, smooth=False, r2=0.0)
        sphere(f'Halo{i}', (x, y + h / 2 + 0.16, z), 0.14, M['GlowOrange'], scale=(1, 0.65, 1))
    for i, (x, y, z) in enumerate(((-0.16, 0.48, 0.16), (0.2, 0.56, -0.14), (0.0, 0.64, 0.24))):
        cyl(f'Candle{i}', (x, y, z), 0.11, 0.32 + i * 0.08, M['Bone'], axis='y', vertices=10, bevel=0.03)
        sphere(f'Drip{i}', (x + 0.08, y + 0.08, z + 0.06), 0.045, M['Bone'])


def build_portal(M):
    torus('ArchOuter', (0, 1.06, 0), 0.82, 0.15, M['StoneDark'], axis='z', major_seg=28, minor_seg=8, rx=R90)
    torus('ArchRune', (0, 1.06, 0.12), 0.82, 0.055, M['GlowViolet'], axis='z', major_seg=28, minor_seg=6, rx=R90)
    for i, a in enumerate((-0.9, -0.3, 0.3, 0.9)):
        x = math.sin(a) * 0.82
        y = 1.06 + math.cos(a) * 0.82
        box(f'Keystone{i}', (x, y, 0.15), (0.16, 0.16, 0.12), M['Gold'], bevel=0.03, rz=-a)
    cyl('Swirl', (0, 1.06, -0.02), 0.68, 0.08, M['GlowViolet'], axis='z', vertices=24, rx=R90)
    cyl('SwirlInner', (0, 1.06, 0.03), 0.44, 0.06, M['GlowBlue'], axis='z', vertices=20, rx=R90)
    for i in range(3):
        a = i * 2.1
        torus(f'Spiral{i}', (math.cos(a) * 0.18, 1.06 + math.sin(a) * 0.18, 0.08), 0.22, 0.03, M['GlowCyan'], axis='z', major_seg=16, minor_seg=5, rx=R90)
    box('StepA', (0, 0.1, 0.22), (1.5, 0.2, 0.66), M['Stone'], bevel=0.05)
    box('StepB', (0, 0.28, 0.14), (1.14, 0.18, 0.5), M['StoneDark'], bevel=0.04)
    for i, (x, z) in enumerate(((-0.65, 0.42), (0.65, 0.42))):
        sphere(f'Anchor{i}', (x, 0.42, z), 0.13, M['GlowViolet'])


def build_chest(M):
    box('Base', (0, 0.34, 0), (1.02, 0.62, 0.68), M['Wood'], bevel=0.07)
    box('Lid', (0, 0.72, -0.02), (1.06, 0.28, 0.7), M['WoodDark'], bevel=0.09)
    box('BandL', (-0.34, 0.52, 0), (0.12, 0.82, 0.72), M['Gold'], bevel=0.03)
    box('BandR', (0.34, 0.52, 0), (0.12, 0.82, 0.72), M['Gold'], bevel=0.03)
    box('Lock', (0, 0.54, 0.37), (0.2, 0.26, 0.09), M['Brass'], bevel=0.035)
    sphere('LockGem', (0, 0.55, 0.43), 0.055, M['GlowCyan'])
    for i, (x, z) in enumerate(((-0.48, 0.3), (0.48, 0.3), (-0.48, -0.3), (0.48, -0.3))):
        box(f'Rivet{i}', (x, 0.16, z), (0.12, 0.12, 0.12), M['Brass'], bevel=0.03)
    # 溢出的金币
    for i, (x, z) in enumerate(((-0.2, 0.14), (0.06, 0.26), (0.26, 0.08))):
        cyl(f'Coin{i}', (x, 0.4 + i * 0.04, z + 0.22), 0.1, 0.035, M['Gold'], axis='y', vertices=10, bevel=0.01)


def build_altar(M):
    box('Step', (0, 0.09, 0), (1.1, 0.18, 1.0), M['StoneDark'], bevel=0.05)
    box('Base', (0, 0.42, 0), (0.8, 0.5, 0.7), M['Stone'], bevel=0.07)
    box('Top', (0, 0.76, 0), (0.94, 0.16, 0.82), M['StoneDark'], bevel=0.06)
    box('Cloth', (-0.02, 0.85, 0.08), (0.5, 0.045, 0.66), M['ClothPurple'], bevel=0.02)
    box('ClothRune', (-0.02, 0.875, 0.08), (0.2, 0.02, 0.2), M['GlowGold'], bevel=0.01, ry=0.785)
    ico('FloatingCube', (0, 1.38, 0), 0.27, M['GlowViolet'], sub=1, smooth=False, rx=0.45, ry=0.6)
    torus('Orbit', (0, 1.38, 0), 0.42, 0.04, M['Gold'], axis='y', major_seg=20, minor_seg=6, rz=0.2)
    for side in (-1, 1):
        cyl(f'Candle{side}', (side * 0.34, 1.0, 0.28), 0.055, 0.36, M['Bone'], axis='y', vertices=8)
        sphere(f'Flame{side}', (side * 0.34, 1.26, 0.28), 0.065, M['GlowGold'])
    for i in range(4):
        box(f'Glyph{i}', (-0.3 + i * 0.2, 0.42, 0.36), (0.08, 0.2, 0.025), M['GlowCyan'])


def build_spike_trap(M):
    box('Plate', (0, 0.05, 0), (0.92, 0.1, 0.92), M['Iron'], bevel=0.04)
    torus('PlateRim', (0, 0.11, 0), 0.4, 0.03, M['Brass'], axis='y', major_seg=16, minor_seg=5)
    for i, (x, z) in enumerate(((-0.22, -0.22), (0.22, -0.22), (-0.22, 0.22), (0.22, 0.22), (0, 0))):
        cyl(f'Spike{i}', (x, 0.42, z), 0.085, 0.62, M['Steel'], axis='y', vertices=5, smooth=False, r2=0.0)
        sphere(f'TipGlow{i}', (x, 0.74, z), 0.045, M['GlowRed'])


def build_banner(M):
    cyl('Rod', (0, 1.9, 0), 0.055, 1.3, M['WoodDark'], axis='x', vertices=8)
    sphere('FinialL', (-0.68, 1.9, 0), 0.08, M['Gold'])
    sphere('FinialR', (0.68, 1.9, 0), 0.08, M['Gold'])
    box('Cloth', (0, 1.28, 0), (0.94, 1.16, 0.06), M['ClothRed'], bevel=0.02)
    box('ClothStripe', (0, 1.28, 0.04), (0.16, 1.06, 0.03), M['Gold'])
    box('ClothHem', (0, 0.74, 0), (0.86, 0.12, 0.065), M['Gold'], bevel=0.02)
    # 徽记菱形
    box('Crest', (0, 1.36, 0.075), (0.26, 0.26, 0.035), M['Gold'], bevel=0.02, ry=0.785)
    sphere('CrestGem', (0, 1.36, 0.11), 0.07, M['GlowCyan'])
    box('Tail', (0, 0.56, 0), (0.32, 0.34, 0.05), M['ClothRed'], bevel=0.02, ry=0.785)


def build_barrel(M):
    cyl('Body', (0, 0.52, 0), 0.4, 0.9, M['Wood'], axis='y', vertices=14, r2=0.34, bevel=0.04)
    for y in (0.22, 0.52, 0.82):
        torus(f'Hoop{y}', (0, y, 0), 0.4, 0.045, M['Iron'], axis='y', major_seg=16, minor_seg=6)
    cyl('Lid', (0, 0.99, 0), 0.35, 0.07, M['WoodDark'], axis='y', vertices=14, bevel=0.03)
    box('Tap', (0, 0.3, 0.4), (0.12, 0.16, 0.16), M['Brass'], bevel=0.03)
    for i in range(4):
        box(f'Stave{i}', (0, 0.52, 0), (0.03, 0.88, 0.82), M['WoodDark'], rz=0.0)


def build_crate(M):
    box('Body', (0, 0.42, 0), (0.78, 0.78, 0.78), M['Wood'], bevel=0.05)
    for axis in ('x', 'z'):
        for side in (-1, 1):
            if axis == 'x':
                box(f'Side{axis}{side}', (side * 0.36, 0.42, 0), (0.09, 0.84, 0.86), M['WoodDark'], bevel=0.03)
            else:
                box(f'Side{axis}{side}', (0, 0.42, side * 0.36), (0.86, 0.84, 0.09), M['WoodDark'], bevel=0.03)
    box('BraceA', (0, 0.42, 0.405), (0.86, 0.11, 0.06), M['WoodDark'], bevel=0.02, ry=0.785)
    box('BraceB', (0, 0.42, 0.405), (0.86, 0.11, 0.06), M['WoodDark'], bevel=0.02, ry=-0.785)
    for i, (x, z) in enumerate(((-0.36, 0.36), (0.36, 0.36), (-0.36, -0.36), (0.36, -0.36))):
        box(f'Corner{i}', (x, 0.72, z), (0.12, 0.12, 0.12), M['Brass'], bevel=0.03)


def build_bones(M):
    torus('SkullRing', (0, 0.04, 0), 0.32, 0.05, M['StoneDark'], axis='y', major_seg=14, minor_seg=5)
    sphere('Skull', (-0.12, 0.22, 0.08), 0.24, M['Bone'], scale=(1.0, 0.86, 1.12), seg=14, rings=10)
    box('Jaw', (-0.12, 0.1, 0.24), (0.22, 0.11, 0.2), M['Bone'], bevel=0.04)
    for side in (-1, 1):
        sphere(f'Eye{side}', (-0.12 + side * 0.085, 0.25, 0.28), 0.05, M['Black'])
    for i in range(3):
        box(f'BoneA{i}', (0.26 + i * 0.11, 0.08, -0.16 + i * 0.17), (0.48, 0.07, 0.09), M['Bone'], bevel=0.03, ry=0.4 * (i - 1))
    for side in (-1, 1):
        sphere(f'Knob{side}', (0.42, 0.08, -0.24 + side * 0.08), 0.075, M['Bone'])
    box('SwordBlade', (-0.34, 0.08, -0.24), (0.14, 0.06, 0.74), M['Iron'], bevel=0.025, ry=0.44)
    box('SwordHilt', (-0.1, 0.13, -0.02), (0.3, 0.08, 0.1), M['Brass'], bevel=0.02, ry=0.44)


def build_ice_crystal(M):
    ico('Rock', (0, 0.12, 0), 0.3, M['StoneDark'], scale=(1.25, 0.55, 1.0), sub=1, smooth=False)
    for i, (x, z, h, tilt, rx) in enumerate(((0, 0, 1.1, 0, 0), (-0.28, 0.12, 0.72, -0.34, 0), (0.3, -0.04, 0.86, 0.3, 0), (0.08, 0.26, 0.6, 0.12, 0.36), (-0.12, -0.24, 0.54, 0.15, -0.34))):
        cyl(f'Shard{i}', (x, 0.16 + h / 2, z), 0.16 if i == 0 else 0.11, h, M['GlowCyan'] if i == 0 else M['IceTile'], axis='y', vertices=6, smooth=False, r2=0.015, rz=tilt, rx=rx)
    for i in range(3):
        sphere(f'Snow{i}', (0.2 - i * 0.2, 0.98 + (i % 2) * 0.2, 0.16 - i * 0.08), 0.045, M['IceWhite'])


def build_statue(M):
    box('Pedestal', (0, 0.2, 0), (0.74, 0.4, 0.74), M['StoneDark'], bevel=0.06)
    box('PedestalTop', (0, 0.44, 0), (0.62, 0.1, 0.62), M['Stone'], bevel=0.04)
    # 小骑士石像（简化 hero）
    box('Legs', (0, 0.72, 0), (0.38, 0.44, 0.34), M['Stone'], bevel=0.06)
    box('Body', (0, 1.14, 0), (0.46, 0.44, 0.36), M['StoneWarm'], bevel=0.07)
    box('Head', (0, 1.58, 0), (0.36, 0.34, 0.34), M['Stone'], bevel=0.07)
    box('Visor', (0, 1.56, 0.18), (0.26, 0.06, 0.04), M['StoneDark'], bevel=0.015)
    box('Crest', (0, 1.82, 0), (0.1, 0.16, 0.3), M['StoneWarm'], bevel=0.04)
    box('Sword', (0.34, 1.36, 0.06), (0.09, 0.92, 0.09), M['Stone'], bevel=0.025)
    box('Guard', (0.34, 0.9, 0.06), (0.3, 0.08, 0.12), M['StoneDark'], bevel=0.03)
    cyl('Shield', (-0.34, 1.12, 0.16), 0.26, 0.07, M['StoneDark'], axis='z', vertices=8, smooth=False, rx=R90, bevel=0.03)
    box('Moss', (-0.26, 0.5, 0.26), (0.24, 0.08, 0.14), M['DungeonMoss'], bevel=0.03)
    sphere('Orb', (0, 1.86, 0), 0.13, M['GlowCyan'])


def build_cauldron(M):
    cyl('Feet', (0, 0.1, 0), 0.36, 0.2, M['Iron'], axis='y', vertices=10, bevel=0.04)
    sphere('Pot', (0, 0.52, 0), 0.56, M['Black'], scale=(1.0, 0.78, 1.0), seg=20, rings=12)
    torus('Rim', (0, 0.86, 0), 0.5, 0.075, M['Iron'], axis='y', major_seg=20, minor_seg=8)
    cyl('Brew', (0, 0.93, 0), 0.43, 0.05, M['GlowGreen'], axis='y', vertices=20)
    for i, (x, z, r) in enumerate(((-0.16, 0.1, 0.11), (0.18, -0.08, 0.085), (0.02, 0.24, 0.06), (-0.08, -0.22, 0.05))):
        sphere(f'Bubble{i}', (x, 0.98 + r * 0.5, z), r, M['GlowGreen'])
    for side in (-1, 1):
        torus(f'Handle{side}', (side * 0.56, 0.64, 0), 0.17, 0.045, M['Brass'], axis='z', major_seg=14, minor_seg=6, rx=R90)
    for i in range(3):
        sphere(f'Wisp{i}', (-0.2 + i * 0.2, 1.3 + (i % 2) * 0.18, 0.08 - i * 0.06), 0.07, M['GlowGreen'])


def build_books(M):
    box('BookA', (0, 0.09, 0.02), (0.72, 0.18, 0.54), M['ClothRed'], bevel=0.035, ry=0.14)
    box('PagesA', (0, 0.09, 0.06), (0.64, 0.12, 0.48), M['Bone'], bevel=0.02, ry=0.14)
    box('BookB', (0.05, 0.27, -0.04), (0.66, 0.16, 0.5), M['ClothBlue'], bevel=0.035, ry=-0.22)
    box('PagesB', (0.05, 0.27, 0.0), (0.58, 0.1, 0.44), M['Bone'], bevel=0.02, ry=-0.22)
    box('BookC', (-0.02, 0.43, 0.02), (0.58, 0.14, 0.44), M['ClothPurple'], bevel=0.03, ry=0.3)
    box('ClaspC', (-0.02, 0.43, 0.24), (0.1, 0.1, 0.04), M['Gold'], bevel=0.02, ry=0.3)
    cyl('Candle', (0.34, 0.68, -0.16), 0.095, 0.34, M['Bone'], axis='y', vertices=10, bevel=0.03)
    sphere('Flame', (0.34, 0.94, -0.16), 0.085, M['GlowGold'], scale=(1.0, 1.25, 1.0))
    torus('FlameHalo', (0.34, 0.94, -0.16), 0.13, 0.025, M['GlowOrange'], axis='y', major_seg=14, minor_seg=5)


# ============================================================ 注册表 / 主流程

BUILDERS = [
    ('hero', build_hero),
    ('slime', build_slime),
    ('bat', build_bat),
    ('skeleton', build_skeleton),
    ('imp', build_imp),
    ('golem', build_golem),
    ('wraith', build_wraith),
    ('mage', build_mage),
    ('boss-cube', build_boss_cube),
    ('floor-dungeon', lambda M: build_floor_tile('floor-dungeon', M, 'dungeon')),
    ('floor-ice', lambda M: build_floor_tile('floor-ice', M, 'ice')),
    ('floor-library', lambda M: build_floor_tile('floor-library', M, 'library')),
    ('wall-stone', lambda M: build_wall('wall-stone', M, 'stone')),
    ('wall-ice', lambda M: build_wall('wall-ice', M, 'ice')),
    ('wall-bookcase', lambda M: build_wall('wall-bookcase', M, 'books')),
    ('pillar', build_pillar),
    ('torch', build_torch),
    ('brazier', build_brazier),
    ('crystal-lamp', build_crystal_lamp),
    ('candles', build_candles),
    ('portal', build_portal),
    ('chest', build_chest),
    ('altar', build_altar),
    ('spike-trap', build_spike_trap),
    ('banner', build_banner),
    ('barrel', build_barrel),
    ('crate', build_crate),
    ('bones', build_bones),
    ('ice-crystal', build_ice_crystal),
    ('statue', build_statue),
    ('cauldron', build_cauldron),
    ('books', build_books),
]


def main():
    global OUT_DIR, ONLY
    ap = argparse.ArgumentParser()
    ap.add_argument('--out-dir', default=OUT_DIR)
    ap.add_argument('--only', default='')
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else sys.argv[1:])
    OUT_DIR = args.out_dir
    os.makedirs(OUT_DIR, exist_ok=True)
    ONLY = [s for s in args.only.split(',') if s]
    built = []
    for name, fn in BUILDERS:
        if ONLY and name not in ONLY:
            continue
        clear()
        M = globals()['M']()
        fn(M)
        join_all(name)
        blend = os.path.join(OUT_DIR, f'{name}.blend')
        bpy.ops.wm.save_as_mainfile(filepath=blend)
        built.append(name)
        print(f'[rogue3d-blender] built {name}')
    print('[rogue3d-blender] ' + json.dumps({'built': built}, ensure_ascii=False))


if __name__ == '__main__':
    main()
