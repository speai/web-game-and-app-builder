// 高空跳台（hop-platform）3D 场景层：三世界氛围（花园 / 云海 / 星夜）+ 动态平台池 + 弹簧 / 星星 / 星门 + 骨骼角色（idle/jump/land）+ FollowCam 跟随 + 粒子 / 震动。
// 只依赖 @games3d/render；不直接 import three。玩法状态全部来自 @games3d/kernel-hop-platform。

import {
  CameraShake,
  CharacterAnimator,
  FollowCam,
  FxLayer3D,
  createSkyDome,
  createTexturedPlane,
  isNarrowAspect,
  type LoadedGlb,
  type SkyColors,
  type SkyDome,
  type Stage3D,
  type TexturedPlaneHandle,
} from '@games3d/render';
import type { HopEvent, HopMode, HopState } from '@games3d/kernel-hop-platform';

export interface HopAssets {
  player: LoadedGlb;
  platforms: [LoadedGlb, LoadedGlb, LoadedGlb];
  spring: LoadedGlb;
  star: LoadedGlb;
  goal: LoadedGlb;
  envs: [LoadedGlb, LoadedGlb, LoadedGlb];
}

type Obj = LoadedGlb['scene'];

interface WorldLook {
  bg: number;
  fog: number;
  fogDensity: number;
  key: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  rim: number;
  rimIntensity: number;
  rimPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  envIntensity: number;
  exposure: number;
  bloomStrength: number;
  sky: SkyColors;
}

export const WORLD_LOOKS: readonly WorldLook[] = [
  {
    // 0 花园 Garden：晴空暖阳 + 清新草绿（0.17.1 画质 2.1：加深天空 / 云海阴影，拉开通透度与前后景层次）
    bg: 0x2f7fdc,
    fog: 0x8cc4f4,
    fogDensity: 0.0017,
    key: 0xfff0c8,
    keyIntensity: 1.6,
    keyPos: [-6, 12, 9],
    rim: 0xffd28a,
    rimIntensity: 0.72,
    rimPos: [7, 6, 4],
    hemiSky: 0xc6e6ff,
    hemiGround: 0x3f7f4e,
    hemiIntensity: 0.36,
    envIntensity: 0.32,
    exposure: 1.0,
    bloomStrength: 0.04,
    sky: { top: 0x0e52c8, horizon: 0x7dc2ff, bottom: 0x2568c4, sun: 0xfff1c4, sunDir: [-0.45, 0.42, -0.78], glowStrength: 0.82, stars: 0.0, clouds: 0.55, cloudColor: 0xfff6e2 },
  },
  {
    // 1 云海 Cloudsea：通透天蓝 + 暖金地平线 + 立体云团（0.17.1 画质 2.1：深蓝底 + 高亮云顶，消除白雾）
    bg: 0x2577dc,
    fog: 0x7fbcf2,
    fogDensity: 0.0016,
    key: 0xfff2dc,
    keyIntensity: 1.62,
    keyPos: [5, 13, 9],
    rim: 0x6fc8ff,
    rimIntensity: 0.85,
    rimPos: [-7, 6, 3],
    hemiSky: 0xc2e4ff,
    hemiGround: 0x4f7fc0,
    hemiIntensity: 0.34,
    envIntensity: 0.32,
    exposure: 0.98,
    bloomStrength: 0.05,
    sky: { top: 0x0b46c6, horizon: 0x86c8ff, bottom: 0x1e5fbd, sun: 0xfff4d6, sunDir: [0.35, 0.5, -0.78], glowStrength: 0.9, stars: 0.05, clouds: 0.84, cloudColor: 0xffffff },
  },
  {
    // 2 星夜 Starry Night：深靛夜空 + 金紫霓虹（0.17.0 画质 2.0：减雾 + 星空）
    bg: 0x060a20,
    fog: 0x10163a,
    fogDensity: 0.0024,
    key: 0xdfe2ff,
    keyIntensity: 1.42,
    keyPos: [-5, 12, 8],
    rim: 0xffc86e,
    rimIntensity: 0.82,
    rimPos: [7, 6, 3],
    hemiSky: 0x9aa6ff,
    hemiGround: 0x201b4c,
    hemiIntensity: 0.45,
    envIntensity: 0.38,
    exposure: 1.04,
    bloomStrength: 0.18,
    sky: { top: 0x030616, horizon: 0x27287a, bottom: 0x05071c, sun: 0xffe2a0, sunDir: [0.42, 0.35, -0.82], glowStrength: 0.3, stars: 0.95, clouds: 0.28, cloudColor: 0x6e68c8 },
  },
];

const MAX_PLATFORMS = 28;
const MAX_STARS = 14;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export class HopScene {
  private readonly stage: Stage3D;
  private readonly sky: SkyDome;
  private readonly envs: Obj[];
  private readonly platformSets: { root: Obj; spring: Obj }[][] = [[], [], []];
  private readonly starNodes: Obj[] = [];
  private readonly goalNode: Obj;
  private readonly player: Obj;
  private readonly anim: CharacterAnimator;
  private readonly cam = new FollowCam({ followDown: false });
  private readonly fx: FxLayer3D;
  private readonly shake = new CameraShake();

  private viewW = 390;
  private viewH = 844;
  private aspect = 0.46;
  private narrow = true;
  private dist = 16;
  private fov = 56;
  private focusY = 3;
  private camX = 0;
  private lookIndex = -1;
  private menuMode = false;
  private menuT = 0;
  private lastAnim = '';
  private qualityKey = '';
  private disposed = false;
  /** 0.17.0 画质 2.0：三世界下层地景 / 云海（现有主题贴图平铺，替代空底） */
  private grounds: TexturedPlaneHandle[] = [];

  constructor(stage: Stage3D, assets: HopAssets) {
    this.stage = stage;
    const scene = stage.scene as unknown as { add: (o: Obj) => void };
    this.fx = new FxLayer3D(260);
    this.shake = new CameraShake();

    this.sky = createSkyDome(WORLD_LOOKS[0].sky);
    stage.track(this.sky.mesh as never);
    scene.add(this.sky.mesh as never);

    this.envs = assets.envs.map((e) => {
      const env = e.scene.clone(true);
      stage.track(env);
      scene.add(env);
      return env;
    });

    // 每个世界独立一套平台节点（12 个 + 弹簧挂件），按当前世界切换可见性
    for (let w = 0; w < 3; w += 1) {
      for (let i = 0; i < MAX_PLATFORMS; i += 1) {
        const root = assets.platforms[w].scene.clone(true);
        root.visible = false;
        stage.track(root);
        scene.add(root);
        const spring = assets.spring.scene.clone(true);
        spring.visible = false;
        stage.track(spring);
        scene.add(spring);
        this.platformSets[w].push({ root, spring });
      }
    }
    for (let i = 0; i < MAX_STARS; i += 1) {
      const s = assets.star.scene.clone(true);
      s.visible = false;
      stage.track(s);
      scene.add(s);
      this.starNodes.push(s);
    }
    this.goalNode = assets.goal.scene.clone(true);
    this.goalNode.visible = false;
    stage.track(this.goalNode);
    scene.add(this.goalNode);

    this.player = assets.player.scene;
    stage.track(this.player);
    scene.add(this.player);
    this.anim = new CharacterAnimator(this.player as never, assets.player.animations);
    if (this.anim.has('idle')) this.anim.play('idle', { loop: true, fadeMs: 120 });

    this.setWorld(0);
    this.setViewport(390, 844, true);
    this.applyQuality();
  }

  private get fovBase(): number {
    return this.narrow ? 56 : 42;
  }

  setViewport(w: number, h: number, menu = false): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.aspect = this.viewW / this.viewH;
    this.narrow = isNarrowAspect(this.aspect);
    this.dist = this.narrow ? 16 : 21.5;
    this.fov = this.narrow ? 56 + clamp((0.62 - this.aspect) / 0.22, 0, 1) * 6 : 42;
    this.menuMode = menu;
    this.cam.setAspect(this.aspect);
    this.stage.setBaseFov(this.fov);
    this.applyCamera(0, true);
  }

  onQualityChanged(): void {
    this.applyQuality();
  }

  private applyQuality(): void {
    const q = this.stage.qualityPreset.key;
    if (q === this.qualityKey) return;
    this.qualityKey = q;
    this.fx.setMaxParticles(q === 'ultra' ? 320 : q === 'high' ? 220 : 120);
  }

  setMenuMode(on: boolean): void {
    this.menuMode = on;
    if (on) this.camX = 0;
  }

  reset(subjectY = 2.4): void {
    this.cam.reset(subjectY + 1.2);
    this.focusY = subjectY - 1.15;
    this.camX = 0;
    this.menuT = 0;
    this.lastAnim = '';
    for (const set of this.platformSets) {
      for (const p of set) {
        p.root.visible = false;
        p.spring.visible = false;
      }
    }
    for (const s of this.starNodes) s.visible = false;
    this.goalNode.visible = false;
  }

  private setWorld(w: number): void {
    const world = clamp(Math.floor(w), 0, 2);
    if (world === this.lookIndex) return;
    this.lookIndex = world;
    const look = WORLD_LOOKS[world];
    this.sky.setColors(look.sky);
    this.envs.forEach((e, i) => {
      e.visible = i === world;
    });
    for (let i = 0; i < this.grounds.length; i += 1) this.grounds[i]!.mesh.visible = i === world;
  }

  /**
   * 0.17.0 画质 2.0：挂载三世界下层地景 / 云海（大尺寸平铺贴图平面，位于跳台群下方）。
   * 需在资产加载完成后、首帧前 await 调用。
   */
  async initBackdrop(): Promise<void> {
    const scene = this.stage.scene as unknown as { add: (o: Obj) => void };
    const specs: Array<{ url: string; color: number; opacity: number }> = [
      { url: './assets/textures/tex-hop-platform-mist.png', color: 0xcfe4ff, opacity: 0.9 },
      { url: './assets/textures/tex-hop-platform-mist.png', color: 0xffffff, opacity: 0.96 },
      { url: './assets/textures/tex-hop-platform-mist.png', color: 0x5566d0, opacity: 0.62 },
    ];
    const planes = await Promise.all(
      specs.map((spec, i) =>
        createTexturedPlane({
          ...spec,
          name: `HopGround-${i}`,
          width: 150,
          height: 150,
          repeatX: 2.4,
          repeatY: 2.4,
          unlit: true,
          transparent: true,
          depthWrite: false,
          fog: false,
          toneMapped: true,
          position: [0, -9, -10],
        }),
      ),
    );
    this.grounds = planes;
    const idx = clamp(this.lookIndex < 0 ? 0 : this.lookIndex, 0, 2);
    for (let i = 0; i < planes.length; i += 1) {
      planes[i]!.mesh.visible = i === idx;
      scene.add(planes[i]!.mesh as unknown as Obj);
    }
  }

  private applyLook(): void {
    const look = WORLD_LOOKS[this.lookIndex] ?? WORLD_LOOKS[0];
    this.stage.setAtmosphere({
      background: look.bg,
      fogColor: look.fog,
      fogDensity: look.fogDensity,
      exposure: look.exposure,
      environmentIntensity: look.envIntensity,
      hemi: { sky: look.hemiSky, ground: look.hemiGround, intensity: look.hemiIntensity },
      key: { color: look.key, intensity: look.keyIntensity, position: look.keyPos },
      rim: { color: look.rim, intensity: look.rimIntensity, position: look.rimPos },
      bloom: { strength: look.bloomStrength },
    });
  }

  /** 根据当前状态把内核的平台 / 星星 / 终点映射到节点（仅在集合变化时重建）。 */
  private syncEntities(state: HopState): void {
    const world = clamp(state.world, 0, 2);
    this.setWorld(world);
    this.applyLook();
    // 平台：只显示当前世界的节点集
    for (let w = 0; w < 3; w += 1) {
      const set = this.platformSets[w];
      for (let i = 0; i < MAX_PLATFORMS; i += 1) {
        const slot = set[i];
        const def = w === world ? state.platforms[i] : undefined;
        if (!def) {
          slot.root.visible = false;
          slot.spring.visible = false;
          continue;
        }
        slot.root.visible = true;
        const sx = Math.max(0.45, def.w / 2.0);
        const sy = def.kind === 'moving' ? 0.86 : 1.0;
        const bob = def.kind === 'moving' ? Math.sin(state.elapsedMs * 0.006 + i) * 0.03 : 0;
        slot.root.position.set(def.x, def.y + bob, 0);
        slot.root.scale.set(sx, sy, 0.96);
        if (def.kind === 'spring') {
          slot.spring.visible = true;
          slot.spring.position.set(def.x, def.y + bob, 0);
          slot.spring.scale.set(0.9, 0.9, 0.9);
        } else {
          slot.spring.visible = false;
        }
      }
    }
    // 星星
    for (let i = 0; i < MAX_STARS; i += 1) {
      const node = this.starNodes[i];
      const star = state.stars[i];
      if (!node) continue;
      if (!star || star.collected) {
        node.visible = false;
        continue;
      }
      node.visible = true;
      const bob = Math.sin(state.elapsedMs * 0.004 + i * 1.3) * 0.09;
      node.position.set(star.x, star.y + bob, 0.35);
      const s = 0.9;
      node.scale.set(s, s, s);
      node.rotation.y = state.elapsedMs * 0.0022 + i;
    }
    // 终点星门
    if (state.goal) {
      this.goalNode.visible = true;
      const g = state.goal;
      const bob = Math.sin(state.elapsedMs * 0.003) * 0.08;
      this.goalNode.position.set(g.x, g.y - 0.92 + bob, 0.2);
      const s = 0.98 + Math.sin(state.elapsedMs * 0.005) * 0.03;
      this.goalNode.scale.set(s, s, s);
    } else {
      this.goalNode.visible = false;
    }
  }

  private animFor(state: HopState): string {
    if (state.player.anim === 'jump' || state.player.anim === 'fall') return 'jump';
    if (state.player.anim === 'land') return 'land';
    return 'idle';
  }

  sync(state: HopState, dtMs: number, opts: { reducedMotion: boolean } = { reducedMotion: false }): void {
    if (this.disposed) return;
    const world = clamp(state.world, 0, 2);
    this.setWorld(world);
    this.applyLook();
    this.syncEntities(state);
    // 用世界对应模板的克隆重建有差异的平台节点（简化：在 setWorld 变化时重新克隆一次由 main 调 refreshWorld）
    const p = state.player;
    this.player.position.set(p.x, p.y, 0.45);
    const s = 1.12;
    this.player.scale.set(p.facing >= 0 ? s : -s, s, s);
    this.player.rotation.y = 0;
    const want = this.animFor(state);
    if (want !== this.lastAnim) {
      this.lastAnim = want;
      if (want === 'jump') this.anim.play('jump', { loop: false, clamp: true, fadeMs: 50, timeScale: 1.15 });
      else if (want === 'land') this.anim.play('land', { loop: false, clamp: true, fadeMs: 40 });
      else this.anim.play('idle', { loop: true, fadeMs: 140 });
    }
    this.anim.update(dtMs);

    // 相机
    const anchor = state.highestY + 1.2;
    this.cam.update(anchor, dtMs, { reducedMotion: opts.reducedMotion, aspect: this.aspect });
    const targetFocus = this.menuMode ? 3.6 : this.cam.snapshot().focusY;
    if (this.focusY === 3 && !this.menuMode) this.focusY = targetFocus;
    const k = Math.min(1, dtMs / 1000 * 7.5);
    this.focusY += (targetFocus - this.focusY) * (this.menuMode ? 1 : k);
    if (this.menuMode) {
      this.menuT += dtMs;
      this.camX = Math.sin(this.menuT * 0.00035) * 2.2;
    } else {
      const halfW = this.visibleHalfWidth();
      const wantX = clamp(p.x * 0.62, -(9.6 - halfW) >= 0 ? 0 : -(9.6 - halfW), 9.6 - halfW);
      this.camX += (wantX - this.camX) * Math.min(1, dtMs / 1000 * 6);
    }
    this.applyCamera(dtMs, false, opts.reducedMotion);

    // 环境视差
    const env = this.envs[world];
    if (env) {
      env.position.y = (this.focusY - 3) * 0.55;
      env.position.x = -this.camX * 0.22 + Math.sin(state.elapsedMs * 0.0003 + world) * 0.35;
    }
    this.fx.update(dtMs);
    void this.shake;
  }

  private visibleHalfWidth(): number {
    return this.dist * Math.tan((this.fov * Math.PI) / 360) * this.aspect;
  }

  private applyCamera(dtMs: number, snap = false, reducedMotion = false): void {
    const lookY = this.focusY - 0.7;
    const camY = this.focusY + 1.1;
    const cam = this.stage.camera;
    if (snap) {
      this.camX = this.menuMode ? 0 : this.camX;
    }
    cam.position.set(this.camX, camY, this.dist);
    cam.lookAt(this.camX, lookY, 0);
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    const [sx, sy, sz] = this.shake.update(dtMs, reducedMotion);
    if (sx || sy) {
      cam.position.x += sx;
      cam.position.y += sy;
      cam.position.z += sz;
    }
  }

  onEvent(ev: HopEvent, reducedMotion = false): void {
    switch (ev.type) {
      case 'jump':
        this.fx.emit({ position: [ev.x, ev.y - 0.1, 0.5], count: ev.double ? 12 : 6, color: ev.double ? 0x9fecff : 0xfff6d8, speed: 2.2, spread: 0.8, lifeMs: 380, gravity: -3, size: 10 });
        break;
      case 'land':
        if (ev.impact > 4) this.fx.emit({ position: [ev.x, ev.y, 0.5], count: 8, color: 0xffffff, speed: 1.6, spread: 1, lifeMs: 300, gravity: -1, size: 8 });
        if (ev.impact > 13) this.shake.add(0.12, reducedMotion);
        break;
      case 'spring':
        this.fx.emit({ position: [ev.x, ev.y, 0.5], count: 16, color: 0xff8fb0, speed: 3.4, spread: 0.7, lifeMs: 480, gravity: -4, size: 11 });
        this.shake.add(0.1, reducedMotion);
        break;
      case 'star':
        this.fx.emit({ position: [ev.x, ev.y, 0.5], count: 16, color: 0xffd95a, speed: 2.8, spread: 1, lifeMs: 520, gravity: -2, size: 12 });
        break;
      case 'goal':
        this.fx.emit({ position: [ev.x, ev.y, 0.5], count: 42, color: 0x8feaff, speed: 5, spread: 1, lifeMs: 900, gravity: -1.5, size: 14 });
        this.fx.emit({ position: [ev.x, ev.y, 0.5], count: 26, color: 0xffd95a, speed: 3.6, spread: 1, lifeMs: 900, gravity: -1, size: 13 });
        this.shake.add(0.16, reducedMotion);
        break;
      case 'fall':
        this.fx.emit({ position: [ev.x, Math.max(ev.y, this.focusY - 4), 0.5], count: 12, color: 0xaad4ff, speed: 1.4, spread: 1, lifeMs: 420, gravity: -2, size: 9 });
        break;
      case 'respawn':
        this.fx.emit({ position: [ev.x, ev.y + 0.4, 0.5], count: 18, color: 0xb8f2ff, speed: 2.6, spread: 1, lifeMs: 520, gravity: 1, size: 11 });
        break;
      default:
        break;
    }
  }

  projectWorld(x: number, y: number, z = 0.4): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(x, y, z);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  info(): { world: number; platforms: number; stars: number; animations: string[]; calls: number; triangles: number; narrow: boolean; fov: number; dist: number } {
    const st = this.stage.getStats();
    return {
      world: this.lookIndex,
      platforms: this.platformSets[this.lookIndex]?.filter((p) => p.root.visible).length ?? 0,
      stars: this.starNodes.filter((s) => s.visible).length,
      animations: this.anim.names(),
      calls: st.calls,
      triangles: st.triangles,
      narrow: this.narrow,
      fov: Math.round(this.fov * 10) / 10,
      dist: this.dist,
    };
  }

  /** 取景自检：当前可见横向范围 [camX-halfW, camX+halfW] 的两端投影必须落在视口安全边距内，主角必须可见。 */
  frameReport(): { ok: boolean; safe: { x: number; y: number; width: number; height: number }; box: { left: number; right: number; halfW: number }; focusY: number; narrow: boolean } {
    const halfW = this.visibleHalfWidth();
    const left = this.camX - halfW * 0.92;
    const right = this.camX + halfW * 0.92;
    const pl = this.projectWorld(left, this.focusY - 0.7, 0);
    const pr = this.projectWorld(right, this.focusY - 0.7, 0);
    const cx = Math.max(0, Math.min(this.viewW, pl.x));
    const cw = Math.max(2, Math.min(this.viewW, pr.x) - cx);
    const topY = Math.max(0, this.viewH * 0.1);
    const safe = { x: Math.round(cx), y: Math.round(topY), width: Math.round(cw), height: Math.round(this.viewH * 0.8) };
    const ok = pl.visible && pr.visible && pl.x >= -2 && pr.x <= this.viewW + 2 && cw > this.viewW * 0.45;
    return { ok, safe, box: { left, right, halfW }, focusY: this.focusY, narrow: this.narrow };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sky.dispose();
    for (const g of this.grounds) g.dispose();
    this.grounds = [];
    this.anim.dispose();
    this.fx.dispose();
  }
}