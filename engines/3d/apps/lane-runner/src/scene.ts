// LaneScene：把 kernel 状态映射成 3D 画面（三主题世界块、跑者程序动画、InstancedPool 障碍 / 金币、道具、粒子、镜头）。
// 本文件不直接 import three：所有 three 能力通过 @games3d/render 的导出对象完成。

import {
  CameraShake,
  FxLayer3D,
  InstancedPool,
  InstancedSceneBatch,
  createBlobShadow,
  createGlowPlane,
  createGlowTexture,
  createSkyDome,
  extractMeshTemplate,
  type LoadedGlb,
  type MeshTemplate,
  type SkyColors,
  type Stage3D,
} from '@games3d/render';
import {
  LANE_X,
  MODE_PARAMS,
  type LaneRunnerEvent,
  type LaneRunnerState,
  type ObstacleKind,
  type ThemeIndex,
} from '@games3d/kernel-lane-runner';

type Obj3D = NonNullable<ReturnType<LoadedGlb['scene']['getObjectByName']>>;

/**
 * 玩法取景包围盒（世界坐标，玩家在原点、朝 −z 前进）：
 * 三条车道中心 ±2.2m + 0.25m 余量 × 角色 / 障碍高度 1.85m × 玩家平面(z=0)至前方 5.5m。
 * 契约（docs/10）：竖屏常规 aspect ≥ 0.5 用 FOV 67 即可全部入镜；aspect < 0.45 的折叠屏外屏按比例放宽 FOV。
 */
export const GAMEPLAY_BOX = { halfWidth: 2.45, height: 1.85, zFar: -5.5, zNear: 0.0 } as const;

export interface LaneAssets {
  char: LoadedGlb;
  block: LoadedGlb;
  hurdle: LoadedGlb;
  beam: LoadedGlb;
  coin: LoadedGlb;
  shield: LoadedGlb;
  magnet: LoadedGlb;
  env: readonly [LoadedGlb, LoadedGlb, LoadedGlb];
}

// ---------------------------------------------------------------------------
// 三主题光影调色板（Art Bible §1 / §3）
// ---------------------------------------------------------------------------

interface ThemeLook {
  sky: SkyColors;
  background: number;
  fog: number;
  fogDensity: number;
  exposure: number;
  environmentIntensity: number;
  key: { color: number; intensity: number; position: readonly [number, number, number] };
  rim: { color: number; intensity: number; position: readonly [number, number, number] };
  hemi: { sky: number; ground: number; intensity: number };
  glow: number;
  dust: readonly [number, number];
  /** 主题专属 Bloom（覆盖 StylePack 默认值）：0.4.0 实测标定，只让霓虹灯带 / 晶体 / 极光溢光，不让整帧发白（docs/10 §画质档一致性） */
  bloom: { strength: number; radius: number; threshold: number };
}

export const THEME_LOOKS: readonly ThemeLook[] = [
  {
    // 霓虹城：深暮紫夜空 + 橙色落日，冷青主光 / 品红轮廓光，雾更薄更暗让霓虹灯带跳出来
    sky: { top: 0x050814, horizon: 0x4a2088, bottom: 0x2b1b4d, sun: 0xff9a3d, sunDir: [0.22, 0.11, -1], sunSharpness: 1100, glowStrength: 0.85, stars: 0.82, clouds: 0.34, cloudColor: 0x6d4bd8 },
    background: 0x050814,
    fog: 0x150f36,
    fogDensity: 0.013,
    exposure: 1.0,
    environmentIntensity: 0.7,
    key: { color: 0x9fe9ff, intensity: 2.3, position: [6, 7, 3] },
    rim: { color: 0xff4fa3, intensity: 2.2, position: [-5, 5, -7] },
    hemi: { sky: 0x5a4ae8, ground: 0x1e1030, intensity: 0.62 },
    glow: 0x38e8ff,
    dust: [0x38e8ff, 0xff4fa3],
    bloom: { strength: 0.15, radius: 0.38, threshold: 2.2 },
  },
  {
    // 赤岩峡谷：低垂巨大落日，暖橙主光 + 紫罗兰轮廓光，雾偏暗红避免整屏发白
    sky: { top: 0x1c0a18, horizon: 0xe0562a, bottom: 0x4a1a12, sun: 0xffd27a, sunDir: [0.16, 0.12, -1], sunSharpness: 820, glowStrength: 0.8, stars: 0.3, clouds: 0.55, cloudColor: 0xffa06a },
    background: 0x1c0a18,
    fog: 0x4e211c,
    fogDensity: 0.0115,
    exposure: 0.92,
    environmentIntensity: 0.55,
    key: { color: 0xffb066, intensity: 2.3, position: [6, 5.5, 3] },
    rim: { color: 0xa05cff, intensity: 1.9, position: [-5, 4, -7] },
    hemi: { sky: 0xd9875c, ground: 0x2e120e, intensity: 0.55 },
    glow: 0xff9a3d,
    dust: [0xff9a3d, 0xff4fa3],
    bloom: { strength: 0.2, radius: 0.4, threshold: 1.6 },
  },
  {
    // 极光雪原：极夜深蓝夜空 + 青绿极光辉光，压低曝光与环境光让雪面保留蓝调而不是一片白
    sky: { top: 0x040a1c, horizon: 0x143a66, bottom: 0x0c2238, sun: 0xd6efff, sunDir: [-0.18, 0.14, -1], sunSharpness: 1000, glowStrength: 0.38, stars: 0.62, clouds: 0.46, cloudColor: 0x8fd8f0 },
    background: 0x040a1c,
    fog: 0x132b47,
    fogDensity: 0.0125,
    exposure: 0.78,
    environmentIntensity: 0.46,
    key: { color: 0xcfe6ff, intensity: 1.7, position: [6, 6, 3] },
    rim: { color: 0x4dffb8, intensity: 1.7, position: [-5, 4, -7] },
    hemi: { sky: 0x7ea6d8, ground: 0x23344a, intensity: 0.42 },
    glow: 0x4dffb8,
    dust: [0x4dffb8, 0x38e8ff],
    bloom: { strength: 0.12, radius: 0.34, threshold: 2.6 },
  },
];

// ---------------------------------------------------------------------------
// 颜色插值小工具（纯数值 hex → hex）
// ---------------------------------------------------------------------------

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function rgbToHex(rgb: readonly [number, number, number]): number {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0])));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1])));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2])));
  return (r << 16) | (g << 8) | b;
}

function mixHex(a: number, b: number, t: number): number {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex([ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t]);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ---------------------------------------------------------------------------
// 场景常量
// ---------------------------------------------------------------------------

const SLOT_COUNT = 5;
const BLOCK_LEN = 36;
const SLOT_BEHIND_MARGIN = 12;
const SLOT_FIRST_BEHIND = 16;
const SPAWN_FAR = 78;
const COIN_FLOAT_Y = 0.95;
const POWER_FLOAT_Y = 1.05;

const POOL_CAPS: Record<ObstacleKind, number> = { block: 14, hurdle: 16, beam: 16 };
const COIN_POOL_CAP = 96;
const POWER_CLONES = 3;

type LimbName = 'ArmL' | 'ArmR' | 'LegL' | 'LegR' | 'Scarf' | 'Torso' | 'Head';

interface LimbState {
  obj: Obj3D;
  baseX: number;
  baseY: number;
  baseZ: number;
  curX: number;
  curY: number;
  curZ: number;
}

interface EnvSlot {
  startAt: number;
  theme: ThemeIndex;
}

export interface SyncOptions {
  reducedMotion?: boolean;
}

export class LaneScene {
  private readonly stage: Stage3D;
  private readonly assets: LaneAssets;
  private readonly sky = createSkyDome(THEME_LOOKS[0]!.sky);
  private readonly glowTexture = createGlowTexture(128);
  private readonly playerGlow = createGlowPlane({ texture: this.glowTexture, color: 0x38e8ff, width: 3.2, depth: 5.8, opacity: 0.22 });
  /** 跑者接触阴影（贴地 blob）：不参与实时投影的躯干 / 头部也有落地点（docs/10 走查 #2 / #5） */
  private readonly playerShadow = createBlobShadow({ texture: this.glowTexture, width: 2.1, depth: 2.9, opacity: 0.52 });
  /** 参与实时阴影投射的主角肢体（躯干 + 头，high / ultra 开；smooth 只留接触阴影，守 60 call 预算） */
  private readonly shadowLimbMeshes: Array<{ castShadow: boolean }> = [];
  private readonly glowMat: { opacity: number; color: { set(hex: number): void } };
  private themeLenOverride: number | null = null;
  private readonly fx = new FxLayer3D(360);
  private readonly shake = new CameraShake({ maxOffset: 0.34, decayPerSecond: 2.3 });
  private readonly pools: Record<ObstacleKind, InstancedPool>;
  private readonly coinPool: InstancedPool;
  /** 5 个世界块 × 3 主题：每主题一份 InstancedSceneBatch（每 primitive 一个 InstancedMesh，实例 = 使用该主题的槽位） */
  private readonly envBatches: readonly [InstancedSceneBatch, InstancedSceneBatch, InstancedSceneBatch];
  private readonly slots: EnvSlot[] = [];
  private readonly rig: Obj3D;
  private readonly runner: Obj3D;
  private readonly runnerBaseY: number;
  private readonly limbs = new Map<LimbName, LimbState>();
  /** 道具拾取物（护盾 / 磁铁）：每类一份 InstancedSceneBatch（3 实例），替代逐克隆（最多 9 draw → 3 draw） */
  private readonly shieldPickups: InstancedSceneBatch;
  private readonly magnetPickups: InstancedSceneBatch;
  private readonly shieldBadge: Obj3D;
  private readonly magnetBadge: Obj3D;

  private playerX = LANE_X[1];
  private runPhase = 0;
  private curRunnerPitch = 0;
  private curRunnerLean = 0;
  private curFov = 62;
  private baseFov = 62;
  private portrait = true;
  private curTheme: ThemeLook = THEME_LOOKS[0]!;
  private curDust: [number, number] = [0x38e8ff, 0xff4fa3];
  private elapsed = 0;
  private trailAccumulator = 0;
  private lastViewW = 390;
  private lastViewH = 844;
  private menuMode = false;

  constructor(stage: Stage3D, assets: LaneAssets) {
    this.stage = stage;
    this.assets = assets;
    this.glowMat = this.playerGlow.material as unknown as { opacity: number; color: { set(hex: number): void } };

    // 资源登记：加载的 GLB 场景（克隆共享 geometry / material）
    for (const glb of [assets.char, assets.block, assets.hurdle, assets.beam, assets.coin, assets.shield, assets.magnet, ...assets.env]) {
      stage.track(glb.scene);
    }

    stage.scene.add(this.sky.mesh);
    stage.track(this.sky.mesh);
    stage.trackTexture(this.glowTexture);
    stage.track(this.playerGlow);
    stage.scene.add(this.playerGlow);
    stage.track(this.playerShadow);
    stage.scene.add(this.playerShadow);

    // 粒子层
    stage.scene.add(this.fx.points);
    stage.track(this.fx.points);
    this.fx.setMaxParticles(stage.qualityPreset.maxParticles);

    // 障碍 / 金币实例池
    this.pools = {
      block: this.makePool(assets.block.scene, POOL_CAPS.block, true),
      hurdle: this.makePool(assets.hurdle.scene, POOL_CAPS.hurdle, true),
      beam: this.makePool(assets.beam.scene, POOL_CAPS.beam, true),
    };
    const coinTpl = extractMeshTemplate(assets.coin.scene);
    if (!coinTpl) throw new Error('pickup-coin.glb has no mesh');
    this.coinPool = new InstancedPool({ capacity: COIN_POOL_CAP, geometry: coinTpl.geometry, material: coinTpl.material, castShadow: true, receiveShadow: true });
    this.coinPool.mesh.name = 'CoinPool';
    stage.scene.add(this.coinPool.mesh);

    // 环境块：5 个槽位共享 3 个主题 GLB —— 不再克隆 5×3 份 Mesh（5 块 × 13 primitive = 65 次 draw call），
    // 改为每主题一份 InstancedSceneBatch（同一主题的多个槽位 = 同一批 InstancedMesh 的不同实例）。
    this.envBatches = [
      new InstancedSceneBatch(assets.env[0].scene, SLOT_COUNT, 'EnvCity'),
      new InstancedSceneBatch(assets.env[1].scene, SLOT_COUNT, 'EnvCanyon'),
      new InstancedSceneBatch(assets.env[2].scene, SLOT_COUNT, 'EnvSnow'),
    ];
    for (const batch of this.envBatches) {
      for (const mesh of batch.meshes) {
        mesh.receiveShadow = true; // 路面 / 场景接住障碍与金币的实时投影（0.4.0：此前环境不接收阴影，投影落地不可见）
        stage.scene.add(mesh);
      }
    }
    for (let i = 0; i < SLOT_COUNT; i += 1) {
      this.slots.push({ startAt: -SLOT_FIRST_BEHIND + i * BLOCK_LEN, theme: 0 });
    }

    // 主角
    this.rig = assets.char.scene.clone(true);
    this.rig.position.set(LANE_X[1], 0, 0);
    stage.scene.add(this.rig);
    // 只有躯干（6 个 primitive）开启实时投影（high / ultra）；头 / 四肢由贴地 blob 阴影承担，
    // 这样 32 个 primitive 全部进阴影通道的代价被压到 6 call，high 档留出 ≥8 call 余量（docs/10）
    for (const partName of ['Torso'] as const) {
      const part = this.rig.getObjectByName(partName);
      part?.traverse((o) => {
        const mesh = o as unknown as { isMesh?: boolean; castShadow?: boolean };
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        this.shadowLimbMeshes.push(mesh as { castShadow: boolean });
      });
    }
    this.runner = this.rig.getObjectByName('Runner') ?? this.rig;
    this.runnerBaseY = this.runner.position.y;
    const limbNames: LimbName[] = ['ArmL', 'ArmR', 'LegL', 'LegR', 'Scarf', 'Torso', 'Head'];
    for (const name of limbNames) {
      const obj = this.rig.getObjectByName(name);
      if (!obj) continue;
      this.limbs.set(name, {
        obj,
        baseX: obj.rotation.x,
        baseY: obj.rotation.y,
        baseZ: obj.rotation.z,
        curX: obj.rotation.x,
        curY: obj.rotation.y,
        curZ: obj.rotation.z,
      });
    }

    // 道具拾取物：3 份克隆改为 InstancedSceneBatch（见类字段注释）
    this.shieldPickups = new InstancedSceneBatch(assets.shield.scene, POWER_CLONES, 'PickupShield');
    this.magnetPickups = new InstancedSceneBatch(assets.magnet.scene, POWER_CLONES, 'PickupMagnet');
    for (const batch of [this.shieldPickups, this.magnetPickups]) {
      for (const mesh of batch.meshes) stage.scene.add(mesh);
    }

    // 角色外圈：护盾徽章 / 磁铁光环
    this.shieldBadge = assets.shield.scene.clone(true);
    this.shieldBadge.visible = false;
    this.shieldBadge.scale.setScalar(1.75);
    stage.scene.add(this.shieldBadge);
    this.magnetBadge = assets.magnet.scene.clone(true);
    this.magnetBadge.visible = false;
    this.magnetBadge.scale.setScalar(0.85);
    stage.scene.add(this.magnetBadge);

    this.setViewport(390, 844);
    this.snapTheme(0);
    // 环境块初始布局
    for (const slot of this.slots) this.assignSlotTheme(slot, 0, 0);
    this.positionSlots(0);
  }

  private makePool(root: Obj3D, capacity: number, castShadow: boolean): InstancedPool {
    const tpl: MeshTemplate | null = extractMeshTemplate(root);
    if (!tpl) throw new Error('obstacle GLB has no mesh');
    const pool = new InstancedPool({ capacity, geometry: tpl.geometry, material: tpl.material, castShadow, receiveShadow: true });
    pool.mesh.name = `Pool_${tpl.name}`;
    this.stage.scene.add(pool.mesh);
    return pool;
  }

  /** 视口变化：竖屏把机位稍微抬高拉远，保证三条车道在画面底部完整入镜；menuMode 下机位更高更远，让跑者落在画面中上部给菜单卡片留出空间 */
  setViewport(width: number, height: number, menuMode = this.menuMode): void {
    this.lastViewW = width;
    this.lastViewH = height;
    this.menuMode = menuMode;
    const aspect = width / Math.max(1, height);
    this.portrait = aspect < 0.8;
    if (this.menuMode) {
      this.baseFov = this.portrait ? 64 : 58;
      this.stage.setRig({
        kind: 'follow',
        offset: this.portrait ? [0, 5.6, 9.8] : [0, 4.3, 8.4],
        lookAhead: this.portrait ? 15 : 13,
        height: 0.2,
        damping: 7,
        fov: this.baseFov,
      });
    } else {
      // 超窄长屏（折叠屏外屏，aspect < 0.45）按比例放宽竖屏 FOV，让三条车道在玩家平面完整入镜（docs/10 §取景契约）
      const narrowBoost = this.portrait && aspect < 0.45 ? (0.45 - aspect) * 170 : 0;
      this.baseFov = this.portrait ? 67 + narrowBoost : 62;
      this.stage.setRig({
        kind: 'follow',
        offset: this.portrait ? [0, 4.15, 8.0] : [0, 3.25, 6.4],
        lookAhead: this.portrait ? 8.6 : 7.0,
        height: this.portrait ? 0.9 : 1.15,
        damping: 7,
        fov: this.baseFov,
      });
    }
    this.curFov = this.baseFov;
    this.stage.setBaseFov(this.curFov);
  }

  setMenuMode(on: boolean): void {
    this.setViewport(this.lastViewW, this.lastViewH, on);
  }

  /** 画质切换后同步粒子上限与主角实时投影开关（smooth 只保留贴地接触阴影） */
  onQualityChanged(): void {
    this.fx.setMaxParticles(this.stage.qualityPreset.maxParticles);
    const cast = this.stage.qualityPreset.key !== 'smooth';
    for (const mesh of this.shadowLimbMeshes) mesh.castShadow = cast;
  }

  // -------------------------------------------------------------------------
  // 主题
  // -------------------------------------------------------------------------

  private themeLook(theme: ThemeIndex): ThemeLook {
    return THEME_LOOKS[theme] ?? THEME_LOOKS[0]!;
  }

  private applyThemeLook(look: ThemeLook, dust: readonly [number, number]): void {
    this.stage.setAtmosphere({
      background: look.background,
      fogColor: look.fog,
      fogDensity: look.fogDensity,
      exposure: look.exposure,
      environmentIntensity: look.environmentIntensity,
      hemi: look.hemi,
      key: look.key,
      rim: look.rim,
      bloom: look.bloom,
    });
    this.sky.setColors(look.sky);
    this.glowMat.color.set(look.glow);
    this.curTheme = look;
    this.curDust = [dust[0], dust[1]];
  }

  /** 覆盖世界块的主题切换距离（仅菜单吸引模式用，让三主题轮换更快；传 null 恢复按模式配置） */
  setThemeLenOverride(len: number | null): void {
    this.themeLenOverride = len;
  }

  /** 直接贴到某个主题（开局 / 重开时调用，不做 1.2 秒过渡） */
  snapTheme(theme: ThemeIndex): void {
    const look = this.themeLook(theme);
    this.applyThemeLook(look, look.dust);
  }

  private lerpTheme(theme: ThemeIndex, dtSec: number): void {
    const target = this.themeLook(theme);
    const cur = this.curTheme;
    const t = 1 - Math.exp(-dtSec * 2.6);
    if (t <= 0.0001) return;
    const mixed: ThemeLook = {
      sky: {
        top: mixHex(cur.sky.top as number, target.sky.top as number, t),
        horizon: mixHex(cur.sky.horizon as number, target.sky.horizon as number, t),
        bottom: mixHex(cur.sky.bottom as number, target.sky.bottom as number, t),
        sun: mixHex(cur.sky.sun as number, target.sky.sun as number, t),
        sunDir: target.sky.sunDir,
        sunSharpness: mix(cur.sky.sunSharpness ?? 1000, target.sky.sunSharpness ?? 1000, t),
        glowStrength: mix(cur.sky.glowStrength ?? 1, target.sky.glowStrength ?? 1, t),
        stars: mix(cur.sky.stars ?? 0, target.sky.stars ?? 0, t),
        clouds: mix(cur.sky.clouds ?? 0, target.sky.clouds ?? 0, t),
        cloudColor: mixHex(
          typeof cur.sky.cloudColor === 'number' ? cur.sky.cloudColor : 0xffffff,
          typeof target.sky.cloudColor === 'number' ? target.sky.cloudColor : 0xffffff,
          t,
        ),
      },
      background: mixHex(cur.background, target.background, t),
      fog: mixHex(cur.fog, target.fog, t),
      fogDensity: mix(cur.fogDensity, target.fogDensity, t),
      exposure: mix(cur.exposure, target.exposure, t),
      environmentIntensity: mix(cur.environmentIntensity, target.environmentIntensity, t),
      key: { color: mixHex(cur.key.color, target.key.color, t), intensity: mix(cur.key.intensity, target.key.intensity, t), position: target.key.position },
      rim: { color: mixHex(cur.rim.color, target.rim.color, t), intensity: mix(cur.rim.intensity, target.rim.intensity, t), position: target.rim.position },
      hemi: { sky: mixHex(cur.hemi.sky, target.hemi.sky, t), ground: mixHex(cur.hemi.ground, target.hemi.ground, t), intensity: mix(cur.hemi.intensity, target.hemi.intensity, t) },
      glow: mixHex(cur.glow, target.glow, t),
      dust: target.dust,
      bloom: {
        strength: mix(cur.bloom.strength, target.bloom.strength, t),
        radius: mix(cur.bloom.radius, target.bloom.radius, t),
        threshold: mix(cur.bloom.threshold, target.bloom.threshold, t),
      },
    };
    const dust: [number, number] = [
      mixHex(this.curDust[0], target.dust[0], t),
      mixHex(this.curDust[1], target.dust[1], t),
    ];
    this.applyThemeLook(mixed, dust);
  }

  private themeIndexAt(at: number, themeLen: number, startTheme: ThemeIndex): ThemeIndex {
    const idx = Math.floor((at + BLOCK_LEN * 0.5) / Math.max(1, themeLen));
    return ((((startTheme + idx) % 3) + 3) % 3) as ThemeIndex;
  }

  private assignSlotTheme(slot: EnvSlot, theme: ThemeIndex, _dist: number): void {
    slot.theme = theme;
  }

  /** 槽位 → 主题批次实例：同一帧内每个主题按出现顺序写入实例 0..n，再提交 count（0 则整批隐藏） */
  private positionSlots(dist: number): void {
    const counts: [number, number, number] = [0, 0, 0];
    for (const slot of this.slots) {
      const t = slot.theme;
      const index = counts[t]!;
      if (index >= SLOT_COUNT) continue;
      this.envBatches[t]!.setInstance(index, 0, 0, dist - slot.startAt);
      counts[t] = index + 1;
    }
    for (let t = 0; t < 3; t += 1) this.envBatches[t]!.commit(counts[t]!);
  }

  /** 验收用：报告环境块对玩家（z=0）与镜头（玩家后方 8m）的覆盖情况，防止出现「脚下空洞」回归 */
  slotReport(dist: number): { startAts: number[]; coveredPlayer: boolean; coveredCamera: boolean } {
    const startAts = this.slots.map((s) => s.startAt);
    const covers = (offset: number): boolean =>
      startAts.some((s) => s <= dist + offset + 0.001 && dist + offset <= s + BLOCK_LEN - 0.001);
    return { startAts, coveredPlayer: covers(0), coveredCamera: covers(8) };
  }

  /**
   * 验收用：把「玩法必须可见」的取景包围盒 8 个角投影到视口 CSS 像素，逐角检查是否落在安全取景矩形（FrameBox）内。
   * 包围盒含义：三条车道全宽（±2.6m）× 角色 / 障碍高度（0–2.0m）× 玩家前后近景（z −5.5m … +0.35m）。
   * adapt:smoke 会独立调用本方法复核（不信任页面自报的 data-vfit）。
   */
  frameReport(): {
    ok: boolean;
    outside: number;
    corners: Array<{ x: number; y: number; ndcX: number; ndcY: number; visible: boolean; inside: boolean }>;
    view: { width: number; height: number };
    safe: { x: number; y: number; width: number; height: number };
    box: { halfWidth: number; height: number; zNear: number; zFar: number };
    fov: number;
  } {
    const safeBox = this.stage.box;
    const corners: Array<{ x: number; y: number; ndcX: number; ndcY: number; visible: boolean; inside: boolean }> = [];
    let outside = 0;
    for (const x of [-GAMEPLAY_BOX.halfWidth, GAMEPLAY_BOX.halfWidth]) {
      for (const y of [0, GAMEPLAY_BOX.height]) {
        for (const z of [GAMEPLAY_BOX.zFar, GAMEPLAY_BOX.zNear]) {
          const p = this.stage.projectToView(x, y, z);
          const inside =
            p.visible &&
            p.x >= safeBox.x - 0.5 &&
            p.x <= safeBox.x + safeBox.width + 0.5 &&
            p.y >= safeBox.y - 0.5 &&
            p.y <= safeBox.y + safeBox.height + 0.5;
          if (!inside) outside += 1;
          corners.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, ndcX: Math.round(p.ndcX * 1e4) / 1e4, ndcY: Math.round(p.ndcY * 1e4) / 1e4, visible: p.visible, inside });
        }
      }
    }
    return {
      ok: outside === 0,
      outside,
      corners,
      view: { width: this.lastViewW, height: this.lastViewH },
      safe: { x: safeBox.x, y: safeBox.y, width: safeBox.width, height: safeBox.height },
      box: { ...GAMEPLAY_BOX },
      fov: Math.round(this.stage.camera.fov * 100) / 100,
    };
  }

  // -------------------------------------------------------------------------
  // 每帧同步
  // -------------------------------------------------------------------------

  reset(): void {
    this.playerX = LANE_X[1];
    this.runPhase = 0;
    this.curRunnerPitch = 0;
    this.curRunnerLean = 0;
    this.curFov = this.baseFov;
    this.elapsed = 0;
    this.shake.update(0, true);
    this.trailAccumulator = 0;
    // 环境槽位回到初始布局：否则长距离跑完回到菜单 / 开新局时，槽位仍留在远处（startAt 只增不减）→ 场景块整段消失在镜头后方
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i]!;
      slot.startAt = -SLOT_FIRST_BEHIND + i * BLOCK_LEN;
    }
  }

  sync(state: LaneRunnerState, dtSec: number, options: SyncOptions = {}): void {
    const dt = clamp(dtSec, 0, 0.1);
    const reduced = options.reducedMotion === true;
    this.elapsed += dt;

    const mode = MODE_PARAMS[state.config.mode];
    const themeLen = this.themeLenOverride ?? mode.themeLen;
    const startTheme = state.config.startTheme;

    // 1. 主题过渡
    this.lerpTheme(state.theme, dt);

    // 2. 环境块滚动 / 回收：必须等整块完全落到镜头后方（startAt + 36 + 12 < dist）再 +180m 回收，
    //    这样 5 块 36m 的序列始终首尾相接（回收后落在 −132..−168m），玩家脚下不会出现 0..18m 的空洞；
    //    回收过早（只看半块）会在每 36m 周期里抽掉镜头与前方 18m 之间的地面。
    for (const slot of this.slots) {
      if (slot.startAt < state.dist - BLOCK_LEN - SLOT_BEHIND_MARGIN) {
        slot.startAt += SLOT_COUNT * BLOCK_LEN;
      }
      const want = this.themeIndexAt(slot.startAt, themeLen, startTheme);
      if (want !== slot.theme) this.assignSlotTheme(slot, want, state.dist);
    }
    this.positionSlots(state.dist);

    // 3. 主角
    const targetX = LANE_X[state.lane];
    const prevX = this.playerX;
    const followK = 1 - Math.exp(-19 * dt);
    this.playerX += (targetX - this.playerX) * followK;
    const lateralVel = dt > 0 ? (this.playerX - prevX) / dt : 0;

    const sliding = state.sliding && state.grounded;
    const grounded = state.grounded;
    this.runPhase += dt * (5.2 + state.speed * 0.42);

    const pitchTarget = sliding ? 1.05 : !grounded ? -0.1 : 0;
    const leanTarget = clamp(-lateralVel * 0.045, -0.32, 0.32);
    const kPose = 1 - Math.exp(-15 * dt);
    this.curRunnerPitch += (pitchTarget - this.curRunnerPitch) * kPose;
    this.curRunnerLean += (leanTarget - this.curRunnerLean) * kPose;

    const bob = grounded && !sliding ? Math.abs(Math.sin(this.runPhase)) * 0.055 : 0;
    this.rig.position.set(this.playerX, state.y, 0);
    this.runner.position.y = this.runnerBaseY + bob - (sliding ? 0.05 : 0);
    this.runner.rotation.x = this.curRunnerPitch;
    this.runner.rotation.z = this.curRunnerLean;

    const sin = Math.sin(this.runPhase);
    const air = !grounded ? 1 : 0;
    for (const name of ['ArmL', 'ArmR', 'LegL', 'LegR', 'Torso', 'Head', 'Scarf'] as const) {
      const limb = this.limbs.get(name);
      if (!limb) continue;
      let tx = limb.baseX;
      let ty = limb.baseY;
      let tz = limb.baseZ;
      if (name === 'ArmL' || name === 'ArmR') {
        const sign = name === 'ArmL' ? 1 : -1;
        const runX = limb.baseX + sin * 0.95 * sign;
        const airX = limb.baseX - 1.15;
        const slideX = limb.baseX + 1.25;
        tx = sliding ? slideX : air ? airX : runX;
        tz = limb.baseZ + (name === 'ArmL' ? -0.08 : 0.08) * (sliding ? 1.6 : 1);
      } else if (name === 'LegL' || name === 'LegR') {
        const sign = name === 'LegL' ? -1 : 1;
        const runX = limb.baseX + sin * 1.0 * sign;
        const airX = limb.baseX + (name === 'LegL' ? -0.85 : -0.35);
        const slideX = limb.baseX + (name === 'LegL' ? 0.18 : -0.12);
        tx = sliding ? slideX : air ? airX : runX;
      } else if (name === 'Torso') {
        ty = limb.baseY + (grounded && !sliding ? sin * 0.13 : 0);
        tx = limb.baseX + (sliding ? -0.25 : 0) + (air ? 0.1 : 0);
      } else if (name === 'Head') {
        ty = limb.baseY - (grounded && !sliding ? sin * 0.09 : 0);
        tx = limb.baseX + (sliding ? -0.7 : 0);
      } else if (name === 'Scarf') {
        const wave = reduced ? 0 : 1;
        tx = limb.baseX + wave * (Math.sin(this.runPhase * 1.7) * 0.22 - 0.12) + clamp(state.speed * 0.008, 0.05, 0.3);
        tz = limb.baseZ + wave * Math.sin(this.runPhase * 1.15 + 1.3) * 0.2;
        ty = limb.baseY + wave * Math.sin(this.runPhase * 0.9) * 0.12;
      }
      limb.curX += (tx - limb.curX) * kPose;
      limb.curY += (ty - limb.curY) * kPose;
      limb.curZ += (tz - limb.curZ) * kPose;
      limb.obj.rotation.x = limb.curX;
      limb.obj.rotation.y = limb.curY;
      limb.obj.rotation.z = limb.curZ;
    }

    // 4. 障碍实例池
    for (const kind of ['block', 'hurdle', 'beam'] as const) this.pools[kind].releaseAll();
    for (const ob of state.obstacles) {
      const rel = ob.at - state.dist;
      if (rel < -4 || rel > SPAWN_FAR) continue;
      if (ob.resolved && rel <= 0) continue;
      const pool = this.pools[ob.kind];
      const idx = pool.acquire();
      if (idx === null) continue;
      const x = LANE_X[ob.lane];
      const y = 0;
      pool.setTransform(idx, { position: [x, y, -rel], rotationY: 0, scale: 1 });
    }
    for (const kind of ['block', 'hurdle', 'beam'] as const) this.pools[kind].commit();

    // 5. 金币实例池
    this.coinPool.releaseAll();
    const magnetActive = state.magnetMs > 0;
    const surgeActive = state.surgeMs > 0;
    for (const c of state.coinItems) {
      const rel = c.at - state.dist;
      if (rel < -2.5 || rel > SPAWN_FAR) continue;
      const idx = this.coinPool.acquire();
      if (idx === null) continue;
      let x = LANE_X[c.lane];
      let y = COIN_FLOAT_Y + c.y + Math.sin(this.elapsed * 4 + c.id) * 0.05;
      let z = -rel;
      if ((magnetActive || surgeActive) && rel < 9 && rel > -2) {
        const pull = clamp(1 - Math.abs(rel) / 9, 0, 1) * 0.75;
        x = mix(x, this.playerX, pull);
        y = mix(y, 1.05 + state.y * 0.6, pull);
        z = mix(z, 0, pull * 0.55);
      }
      const scale = 1 + Math.sin(this.elapsed * 5 + c.id * 1.3) * 0.06;
      this.coinPool.setTransform(idx, { position: [x, y, z], rotationY: this.elapsed * 2.6 + c.id * 0.7, scale });
    }
    this.coinPool.commit();

    // 6. 道具（护盾 / 磁铁）：拾取物按主题批次写实例，commit 控制可见数量
    let shieldI = 0;
    let magnetI = 0;
    for (const p of state.powerItems) {
      const rel = p.at - state.dist;
      if (rel < -2.5 || rel > SPAWN_FAR) continue;
      const x = LANE_X[p.lane];
      const y = POWER_FLOAT_Y + Math.sin(this.elapsed * 3.2 + p.id) * 0.1;
      const rot = this.elapsed * 1.9 + p.id;
      if (p.kind === 'shield') {
        if (shieldI < POWER_CLONES) { this.shieldPickups.setInstance(shieldI, x, y, -rel, rot); shieldI += 1; }
      } else if (magnetI < POWER_CLONES) {
        this.magnetPickups.setInstance(magnetI, x, y, -rel, rot); magnetI += 1;
      }
    }
    this.shieldPickups.commit(shieldI);
    this.magnetPickups.commit(magnetI);

    // 7. 护盾 / 磁铁外圈
    if (state.shield > 0) {
      this.shieldBadge.visible = true;
      const a = this.elapsed * 2.4;
      this.shieldBadge.position.set(this.playerX + Math.cos(a) * 1.2, 1.15 + state.y + Math.sin(this.elapsed * 3.1) * 0.12, Math.sin(a) * 0.42);
      this.shieldBadge.rotation.y = a * 1.4;
    } else {
      this.shieldBadge.visible = false;
    }
    if (state.magnetMs > 0) {
      this.magnetBadge.visible = true;
      this.magnetBadge.position.set(this.playerX - 0.85, 2.0 + state.y + Math.sin(this.elapsed * 4.2) * 0.08, 0.3);
      this.magnetBadge.rotation.y = this.elapsed * 3.4;
    } else {
      this.magnetBadge.visible = false;
    }

    // 8. 地面光池
    this.playerGlow.position.set(this.playerX, 0.06, 0.2);
    // 接触阴影始终贴地跟随 X；跳起时缩小并变淡，落地恢复
    const jumpH = Math.max(0, state.y);
    this.playerShadow.position.set(this.playerX, 0.025, 0.05);
    const shadowMat = this.playerShadow.material as unknown as { opacity: number };
    shadowMat.opacity = 0.52 * clamp(1 - jumpH * 0.42, 0.32, 1);
    this.glowMat.color.set(surgeActive ? 0xffc04d : this.curTheme.glow);
    this.glowMat.opacity = 0.15 + (surgeActive ? 0.17 : 0) + Math.sin(this.elapsed * 3) * 0.025;

    // 9. 粒子：疾风拖尾 / 滑铲火花
    if (state.surgeMs > 0 && !reduced) {
      this.trailAccumulator += dt * 90;
      const n = Math.min(6, Math.floor(this.trailAccumulator));
      if (n > 0) {
        this.trailAccumulator -= n;
        for (let i = 0; i < n; i += 1) {
          this.fx.emit({
            position: [this.playerX + (Math.random() - 0.5) * 0.9, 0.35 + Math.random() * 1.3 + state.y * 0.5, 0.35 + Math.random() * 0.5],
            count: 1,
            color: i % 2 === 0 ? 0x38e8ff : 0xff4fa3,
            speed: 1.6,
            spread: 0.5,
            lifeMs: 380,
            gravity: 0.6,
            size: 0.16,
          });
        }
      }
    }
    if (sliding && !reduced && dt > 0) {
      this.fx.emit({
        position: [this.playerX + (Math.random() - 0.5) * 0.5, 0.12, 0.3],
        count: 1,
        color: this.curDust[0],
        speed: 2.2,
        spread: 0.5,
        lifeMs: 260,
        gravity: 2.5,
        size: 0.1,
      });
    }
    this.fx.update(dt * 1000);

    // 10. 相机（跟随 + 震动 + 速度 FOV）
    const [sx, sy, sz] = this.shake.update(dt * 1000, reduced);
    const camX = this.playerX * 0.58;
    this.stage.updateCamera({ position: [camX + sx, sy, sz * 0.3], forward: [0, 0, -1] }, dt * 1000);
    const speed01 = clamp((state.speed - 16) / 22, 0, 1);
    const fovTarget = clamp(this.baseFov + speed01 * (this.portrait ? 3.5 : 5) + (surgeActive ? 8 : 0), 55, 80);
    this.curFov += (fovTarget - this.curFov) * (1 - Math.exp(-6 * dt));
    this.stage.setBaseFov(this.curFov);
  }

  /** 处理内核事件：粒子爆发 / 镜头震动（音效与 HUD 由 app 负责） */
  onEvent(event: LaneRunnerEvent): void {
    const at = event.at ?? [0, 1, 0];
    const pos: readonly [number, number, number] = [at[0], at[1], 0.1];
    const dustA = this.curDust[0];
    const dustB = this.curDust[1];
    switch (event.type) {
      case 'coin':
        this.fx.emit({ position: pos, count: 6, color: 0xffb347, speed: 2.6, spread: 0.85, lifeMs: 360, gravity: -2.5, size: 0.12 });
        break;
      case 'near-miss':
        this.fx.emit({ position: pos, count: 12, color: 0xff8ac6, speed: 4.6, spread: 0.9, lifeMs: 460, gravity: -1.5, size: 0.14 });
        this.shake.add(0.12);
        break;
      case 'dodge':
        this.fx.emit({ position: pos, count: 7, color: dustA, speed: 2.6, spread: 0.8, lifeMs: 360, gravity: -1, size: 0.12 });
        break;
      case 'smash':
        this.fx.emit({ position: pos, count: 16, color: 0xcfd6e6, speed: 5.2, spread: 0.95, lifeMs: 560, gravity: -7, size: 0.16 });
        this.fx.emit({ position: pos, count: 10, color: 0xff9a3d, speed: 4.2, spread: 0.95, lifeMs: 480, gravity: -4, size: 0.15 });
        this.shake.add(0.38);
        break;
      case 'shield-break':
        this.fx.emit({ position: pos, count: 22, color: 0x4dffb8, speed: 5.6, spread: 1, lifeMs: 620, gravity: -3, size: 0.17 });
        this.shake.add(0.52);
        break;
      case 'hit':
        this.fx.emit({ position: pos, count: 26, color: 0xff4fa3, speed: 6.2, spread: 1, lifeMs: 700, gravity: -5, size: 0.19 });
        this.fx.emit({ position: pos, count: 14, color: 0xffe0a8, speed: 4.4, spread: 1, lifeMs: 520, gravity: -3, size: 0.16 });
        this.shake.add(0.78);
        break;
      case 'jump':
        this.fx.emit({ position: [pos[0], 0.1, 0.1], count: 5, color: 0xffffff, speed: 1.8, spread: 0.5, lifeMs: 260, gravity: -1, size: 0.09 });
        break;
      case 'land':
        this.fx.emit({ position: [pos[0], 0.08, 0.1], count: 9, color: dustA, speed: 2.4, spread: 0.7, lifeMs: 320, gravity: 1.5, size: 0.11 });
        break;
      case 'slide':
        this.fx.emit({ position: [pos[0], 0.1, 0.2], count: 8, color: dustA, speed: 2.8, spread: 0.7, lifeMs: 300, gravity: 2, size: 0.1 });
        break;
      case 'surge-start':
        this.fx.emit({ position: [this.playerX, 1.1, 0.2], count: 30, color: 0x38e8ff, speed: 6.4, spread: 1, lifeMs: 620, gravity: 0, size: 0.18 });
        this.fx.emit({ position: [this.playerX, 1.1, 0.2], count: 18, color: 0xff4fa3, speed: 5.2, spread: 1, lifeMs: 560, gravity: 0, size: 0.16 });
        this.shake.add(0.3);
        break;
      case 'shield-gain':
        this.fx.emit({ position: pos, count: 14, color: 0x4dffb8, speed: 3.4, spread: 0.9, lifeMs: 480, gravity: -1, size: 0.14 });
        break;
      case 'magnet-start':
        this.fx.emit({ position: pos, count: 16, color: 0xff4fa3, speed: 3.8, spread: 0.95, lifeMs: 520, gravity: -1, size: 0.14 });
        break;
      case 'combo-milestone':
        this.fx.emit({ position: [this.playerX, 1.4, 0.2], count: 10, color: 0xffe08a, speed: 3.0, spread: 0.8, lifeMs: 420, gravity: -1, size: 0.12 });
        break;
      default:
        void dustB;
        break;
    }
  }

  dispose(): void {
    this.fx.dispose();
    this.coinPool.dispose();
    for (const kind of ['block', 'hurdle', 'beam'] as const) this.pools[kind].dispose();
    for (const batch of this.envBatches) batch.dispose();
    this.shieldPickups.dispose();
    this.magnetPickups.dispose();
  }
}