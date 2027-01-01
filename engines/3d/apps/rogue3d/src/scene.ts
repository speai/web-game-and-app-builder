// rogue3d 3D 场景：7×7 方块地牢房间（三主题）+ 原创 GLB 角色 / 道具 + 技能特效 + 相机自适应取景。
// 通过 @games3d/render 的 Stage3D 统一渲染（影棚 HDRI IBL + 后处理调色 / Bloom），只做表现，玩法状态全部来自 kernel-rogue3d。

import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Vector2,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  SphereGeometry,
  Texture,
  TextureLoader,
  TorusGeometry,
  Vector3,
  RepeatWrapping,
  SRGBColorSpace,
  type Material,
  type WebGLRenderer,
} from 'three';
import { FxLayer3D, type LoadedGlb, type Stage3D } from '@games3d/render';
import {
  GRID,
  createRogue,
  type RogueEvent,
  type RogueState,
  type ThemeId,
} from '@games3d/kernel-rogue3d';
import {
  CHAR_MODEL,
  FLOOR_MODEL,
  WALL_MODEL,
  assetUrl,
  floorTextureUrl,
  muralTextureUrl,
  wallNormalUrl,
  wallTextureUrl,
} from './options.js';

export type SceneView = 'menu' | 'play' | 'result';

export interface SceneFloater {
  x: number;
  y: number;
  text: string;
  kind: 'dmg' | 'crit' | 'hurt' | 'heal' | 'shield' | 'gold' | 'info';
  visible: boolean;
}

export interface EnemyAnchor {
  uid: number;
  x: number;
  y: number;
  ratio: number;
  visible: boolean;
  boss: boolean;
}

export interface SceneDebugStats {
  theme: ThemeId;
  calls: number;
  triangles: number;
  textures: number;
  geometries: number;
  props: number;
  lights: number;
  quality: string;
  dpr: number;
  postfx: boolean;
  cam: [number, number, number];
}

interface ThemeLook {
  bg: number;
  fog: number;
  fogDensity: number;
  exposure: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  keyColor: number;
  keyInt: number;
  keyPos: [number, number, number];
  rimColor: number;
  rimInt: number;
  rimPos: [number, number, number];
  bloom: { strength: number; radius: number; threshold: number };
  torch: number;
  ring: number;
}

const LOOKS: Record<ThemeId, ThemeLook> = {
  dungeon: {
    bg: 0x0a0705,
    fog: 0x170d09,
    fogDensity: 0.018,
    exposure: 1.1,
    hemiSky: 0x7088c8,
    hemiGround: 0x2c1a10,
    hemiInt: 0.5,
    keyColor: 0xffd9a8,
    keyInt: 2.05,
    keyPos: [4.5, 7.5, 5.5],
    rimColor: 0x5d8eff,
    rimInt: 1.15,
    rimPos: [-5, 4.5, -4],
    bloom: { strength: 0.34, radius: 0.62, threshold: 0.8 },
    torch: 0xff9a3d,
    ring: 0xffb347,
  },
  ice: {
    bg: 0x050b14,
    fog: 0x0b1a2a,
    fogDensity: 0.017,
    exposure: 0.98,
    hemiSky: 0xa8d2ff,
    hemiGround: 0x0f2033,
    hemiInt: 0.5,
    keyColor: 0xd8edff,
    keyInt: 1.68,
    keyPos: [4, 7.5, 5.5],
    rimColor: 0x4fa6ff,
    rimInt: 1.25,
    rimPos: [-5, 4.5, -4],
    bloom: { strength: 0.34, radius: 0.64, threshold: 0.84 },
    torch: 0x5fd4ff,
    ring: 0x8fe6ff,
  },
  library: {
    bg: 0x0d0905,
    fog: 0x1c1309,
    fogDensity: 0.017,
    exposure: 1.06,
    hemiSky: 0xffd9a8,
    hemiGround: 0x2e1e10,
    hemiInt: 0.5,
    keyColor: 0xffe1b2,
    keyInt: 2.0,
    keyPos: [4.5, 7.5, 5.5],
    rimColor: 0xff9d55,
    rimInt: 1.22,
    rimPos: [-5, 4.5, -4],
    bloom: { strength: 0.34, radius: 0.62, threshold: 0.8 },
    torch: 0xffc266,
    ring: 0xffd27a,
  },
};

const CELL = 1.0;
const WALL_TOP = 1.42;

function wx(x: number): number {
  return (x - 3) * CELL;
}
function wz(z: number): number {
  return (z - 3) * CELL;
}

const ENEMY_SCALE: Record<string, number> = {
  slime: 0.96,
  bat: 0.9,
  skeleton: 0.94,
  imp: 0.9,
  golem: 0.98,
  wraith: 0.96,
  mage: 0.94,
  'boss-cube': 1.02,
};

const ENEMY_HOVER: Record<string, number> = {
  bat: 0.42,
  wraith: 0.24,
  imp: 0.14,
};

interface Entity {
  uid: number;
  type: string;
  root: Group;
  x: number;
  z: number;
  tx: number;
  tz: number;
  baseY: number;
  scale: number;
  phase: number;
  hurtT: number;
  atkT: number;
  boss: boolean;
  materials: Material[];
}

interface ActiveFx {
  mesh: Object3D;
  t: number;
  dur: number;
  kind: 'ring' | 'slash' | 'whirl' | 'bubble-pop';
  from?: number;
  to?: number;
  vy?: number;
}

interface DecorPlacement {
  id: string;
  x: number;
  z: number;
  scale?: number;
  ry?: number;
  y?: number;
}

const DECOR: Record<ThemeId, DecorPlacement[]> = {
  dungeon: [
    { id: 'pillar', x: -3, z: -3, scale: 1.14, ry: 0.78 },
    { id: 'pillar', x: 3, z: -3, scale: 1.14, ry: 0.78 },
    { id: 'torch', x: -2, z: -3, scale: 1.12, y: 0.12 },
    { id: 'torch', x: 2, z: -3, scale: 1.12, y: 0.12 },
    { id: 'brazier', x: -3, z: 1, scale: 0.92, y: 0.1 },
    { id: 'banner', x: 0, z: -3, scale: 1.1, ry: 0.0, y: 0.28 },
    { id: 'barrel', x: 3, z: 2, scale: 0.96 },
    { id: 'crate', x: 3, z: 3, scale: 0.95, ry: 0.3 },
    { id: 'bones', x: -3, z: 3, scale: 1.05, ry: 0.6 },
    { id: 'statue', x: 3, z: -1, scale: 0.94, ry: -0.5 },
    { id: 'chest', x: -3, z: 2, scale: 0.96, ry: 0.55 },
    { id: 'cauldron', x: -3, z: -1, scale: 0.88 },
  ],
  ice: [
    { id: 'pillar', x: -3, z: -3, scale: 1.14, ry: 0.78 },
    { id: 'pillar', x: 3, z: -3, scale: 1.14, ry: 0.78 },
    { id: 'crystal-lamp', x: -2, z: -3, scale: 1.08, y: 0.1 },
    { id: 'crystal-lamp', x: 2, z: -3, scale: 1.08, y: 0.1 },
    { id: 'ice-crystal', x: -3, z: 2, scale: 1.02, ry: 0.4 },
    { id: 'ice-crystal', x: 3, z: 2, scale: 1.02, ry: 1.1 },
    { id: 'ice-crystal', x: -3, z: -1, scale: 0.9, ry: 0.1 },
    { id: 'brazier', x: -3, z: 3, scale: 0.9, y: 0.1 },
    { id: 'chest', x: 3, z: 3, scale: 0.96, ry: 0.5 },
    { id: 'statue', x: 3, z: -1, scale: 0.94, ry: -0.5 },
    { id: 'bones', x: -3, z: 1, scale: 1.0, ry: 0.4 },
    { id: 'candles', x: 0, z: -3, scale: 1.06, y: 0.12 },
  ],
  library: [
    { id: 'pillar', x: -3, z: -3, scale: 1.14, ry: 0.78 },
    { id: 'pillar', x: 3, z: -3, scale: 1.14, ry: 0.78 },
    { id: 'candles', x: -2, z: -3, scale: 1.1, y: 0.12 },
    { id: 'candles', x: 2, z: -3, scale: 1.1, y: 0.12 },
    { id: 'books', x: -3, z: 2, scale: 1.08, ry: 0.5 },
    { id: 'books', x: 3, z: 2, scale: 1.08, ry: -0.4 },
    { id: 'books', x: -3, z: -1, scale: 1.0, ry: 1.2 },
    { id: 'cauldron', x: 3, z: -1, scale: 0.86 },
    { id: 'statue', x: -3, z: 3, scale: 0.92, ry: 0.5 },
    { id: 'chest', x: 3, z: 3, scale: 0.94, ry: 0.5 },
    { id: 'banner', x: 0, z: -3, scale: 1.1, y: 0.28 },
    { id: 'crystal-lamp', x: -3, z: 1, scale: 0.95, y: 0.1 },
  ],
};

export class RogueScene {
  private readonly stage: Stage3D;
  private readonly renderer: WebGLRenderer;
  private readonly camera: PerspectiveCamera;
  private readonly assets: Map<string, LoadedGlb>;
  private readonly root = new Group();
  private readonly roomRoot = new Group();
  private readonly charRoot = new Group();
  private readonly fxRoot = new Group();
  private readonly fx: FxLayer3D;
  private readonly textures = new Map<string, Texture>();
  private readonly ownedTextures: Texture[] = [];
  private readonly ownedMaterials: Material[] = [];
  private pointLights: PointLight[] = [];

  private theme: ThemeId = 'dungeon';
  private gridKey = '';
  private view: SceneView = 'menu';
  private reducedMotion = false;
  private width: number;
  private height: number;
  private time = 0;
  private disposed = false;
  private roomToken = 0;
  private roomReady = false;
  private roomPropCount = 0;
  private roomEntityCount = 0;

  private hero: Entity | null = null;
  private heroShield = 0;
  private heroDead = false;
  private enemies = new Map<number, Entity>();
  private portalMesh: Group | null = null;
  private altarMesh: Group | null = null;
  private portalLight: PointLight | null = null;
  private portalActive = false;
  private portalPulse = 0;
  private bubble: Mesh | null = null;
  private bubbleMat: MeshBasicMaterial | null = null;
  private effects: ActiveFx[] = [];
  private floaters: SceneFloater[] = [];
  private anchorCache: EnemyAnchor[] = [];
  private portalPos: { x: number; z: number } = { x: 3, z: 3 };
  private runSeed = 0;

  // 相机
  private camAz = 0.16;
  private camEl = 0.92;
  private camDist = 24;
  private camTx = 0;
  private camTy = 0.5;
  private camTz = 0;
  private tAz = 0.16;
  private tEl = 0.92;
  private tDist = 24;
  private tTx = 0;
  private tTy = 0.5;
  private tTz = 0;
  private shake = 0;
  private readonly lookV = new Vector3();

  constructor(opts: {
    stage: Stage3D;
    assets: Map<string, LoadedGlb>;
    width: number;
    height: number;
    reducedMotion?: boolean;
  }) {
    this.stage = opts.stage;
    this.renderer = opts.stage.renderer;
    this.camera = opts.stage.camera as PerspectiveCamera;
    this.assets = opts.assets;
    this.width = Math.max(1, opts.width);
    this.height = Math.max(1, opts.height);
    this.reducedMotion = opts.reducedMotion ?? false;

    this.root.name = 'rogue3d-world';
    this.roomRoot.name = 'rg-room';
    this.charRoot.name = 'rg-chars';
    this.fxRoot.name = 'rg-fx';
    this.root.add(this.roomRoot, this.charRoot, this.fxRoot);
    this.stage.scene.add(this.root);
    this.fx = new FxLayer3D(360);
    this.fx.points.name = 'rogue3d-fx';
    this.root.add(this.fx.points);

    this.bubbleMat = new MeshBasicMaterial({
      color: 0x6fd6ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
    this.bubble = new Mesh(new SphereGeometry(0.86, 24, 18), this.bubbleMat);
    this.bubble.visible = false;
    this.bubble.renderOrder = 5;
    this.root.add(this.bubble);

    this.applyAtmosphere(LOOKS[this.theme]);
    this.updateCamera(0, true);
  }

  setReducedMotion(v: boolean): void {
    this.reducedMotion = v;
  }

  onResize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.updateCamera(0, true);
  }

  /** 主菜单：按主题搭建展示房间（含骑士与 3 个展示魔物）。 */
  async setMenu(theme: ThemeId): Promise<void> {
    this.view = 'menu';
    this.theme = theme;
    this.heroDead = false;
    this.portalActive = false;
    this.heroShield = 0;
    this.applyAtmosphere(LOOKS[theme]);
    const demo = createRogue('adventure', theme, { seed: 20261230 + (theme === 'dungeon' ? 0 : theme === 'ice' ? 1 : 2) });
    // 展示：只保留 3 个近景小怪，集中摆放在右下 / 左上 → 直接利用内核首层布局更自然。
    await this.buildRoom(theme, demo.grid);
    if (this.disposed) return;
    this.clearCharacters();
    this.spawnHero(wx(demo.hero.x), wz(demo.hero.z), 2026, 0, 1);
    const show = demo.enemies.slice(0, 3);
    for (const e of show) {
      const ent = this.spawnEnemy(e.uid, e.type, e.x, e.z, false);
      if (ent) {
        ent.root.scale.setScalar(ent.scale * 0.96);
      }
    }
    this.portalActive = false;
    this.setPortal(false);
    this.setAltar(false);
    this.updateCamera(0, true);
  }

  /** 游玩 / 结算：把内核状态同步到 3D 场景（楼层变化时重建房间，角色按 uid 重建）。 */
  async syncState(state: RogueState, opts: { view?: SceneView; forceRoom?: boolean } = {}): Promise<void> {
    if (opts.view) this.view = opts.view;
    if (state.theme !== this.theme || this.gridKey !== state.grid.join('') || opts.forceRoom) {
      this.theme = state.theme;
      this.applyAtmosphere(LOOKS[state.theme]);
      await this.buildRoom(state.theme, state.grid);
      if (this.disposed) return;
      this.clearCharacters();
      this.spawnHero(wx(state.hero.x), wz(state.hero.z), state.turn * 0.13 + state.floor, state.hero.facingX, state.hero.facingZ);
      for (const e of state.enemies) this.spawnEnemy(e.uid, e.type, e.x, e.z, e.boss);
    } else {
      if (!this.hero) {
        this.spawnHero(wx(state.hero.x), wz(state.hero.z), 0, state.hero.facingX, state.hero.facingZ);
      }
      // 移除已不存在的敌人 / 补建新敌人（正常由事件增量驱动，这里兜底）
      const want = new Map(state.enemies.map((e) => [e.uid, e] as const));
      for (const uid of [...this.enemies.keys()]) if (!want.has(uid)) this.removeEnemy(uid, false);
      for (const e of state.enemies) {
        if (!this.enemies.has(e.uid)) this.spawnEnemy(e.uid, e.type, e.x, e.z, e.boss);
      }
      if (this.hero) {
        const dx = wx(state.hero.x) - this.hero.tx;
        const dz = wz(state.hero.z) - this.hero.tz;
        if (Math.abs(dx) + Math.abs(dz) > 0.01) {
          this.hero.x = wx(state.hero.x);
          this.hero.z = wz(state.hero.z);
          this.hero.tx = wx(state.hero.x);
          this.hero.tz = wz(state.hero.z);
          this.hero.root.position.set(this.hero.x, this.hero.baseY, this.hero.z);
        }
        this.faceHero(state.hero.facingX, state.hero.facingZ);
      }
      for (const e of state.enemies) {
        const ent = this.enemies.get(e.uid);
        if (ent) {
          ent.tx = wx(e.x);
          ent.tz = wz(e.z);
        }
      }
    }
    this.heroShield = state.hero.shield;
    this.heroDead = state.phase === 'defeat';
    this.portalPos = { x: state.portal.x, z: state.portal.z };
    this.setPortal(state.phase === 'cleared' || state.phase === 'victory');
    this.setAltar(state.phase === 'blessing');
    this.updateCamera(0, true);
  }

  // ------------------------------------------------------------------------- 场景构建

  private async loadTexture(url: string, srgb: boolean): Promise<Texture | null> {
    const key = `${srgb ? 's' : 'l'}:${url}`;
    const cached = this.textures.get(key);
    if (cached) return cached;
    try {
      const tex = await new TextureLoader().loadAsync(assetUrl(url));
      tex.colorSpace = srgb ? SRGBColorSpace : 'srgb-linear' as unknown as typeof tex.colorSpace;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.textures.set(key, tex);
      return tex;
    } catch {
      return null;
    }
  }

  private tiled(base: Texture | null, rx: number, ry: number): Texture | null {
    if (!base) return null;
    const t = base.clone();
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    this.ownedTextures.push(t);
    return t;
  }

  private applyAtmosphere(look: ThemeLook): void {
    this.stage.setAtmosphere({
      background: look.bg,
      fogColor: look.fog,
      fogDensity: look.fogDensity,
      exposure: look.exposure,
      hemi: { sky: look.hemiSky, ground: look.hemiGround, intensity: look.hemiInt },
      key: { color: look.keyColor, intensity: look.keyInt, position: look.keyPos },
      rim: { color: look.rimColor, intensity: look.rimInt, position: look.rimPos },
      bloom: look.bloom,
    });
  }

  private cloneModel(id: string, cast: boolean, receive: boolean): Group | null {
    const glb = this.assets.get(id);
    if (!glb) return null;
    const root = glb.scene.clone(true) as Group;
    root.traverse((o) => {
      if (o instanceof Mesh) {
        o.castShadow = cast;
        o.receiveShadow = receive;
      }
    });
    return root;
  }

  private clearRoom(): void {
    this.roomRoot.clear();
    for (const l of this.pointLights) this.roomRoot.remove(l);
    this.pointLights = [];
    for (const m of this.ownedMaterials) {
      try {
        m.dispose();
      } catch {
        /* ignore */
      }
    }
    this.ownedMaterials.length = 0;
    for (const t of this.ownedTextures) {
      try {
        t.dispose();
      } catch {
        /* ignore */
      }
    }
    this.ownedTextures.length = 0;
    this.portalMesh = null;
    this.altarMesh = null;
    this.portalLight = null;
    this.roomReady = false;
  }

  private clearCharacters(): void {
    this.charRoot.clear();
    this.hero = null;
    this.enemies.clear();
    this.clearEffects();
    if (this.bubble) this.bubble.visible = false;
  }

  private async buildRoom(theme: ThemeId, grid: number[]): Promise<void> {
    const token = ++this.roomToken;
    const key = grid.join('');
    this.gridKey = key;
    const look = LOOKS[theme];
    const [muralBase, wallBase, wallNBase, floorBase] = await Promise.all([
      this.loadTexture(muralTextureUrl(theme), true),
      this.loadTexture(wallTextureUrl(theme), true),
      this.loadTexture(wallNormalUrl(theme), false),
      this.loadTexture(floorTextureUrl(theme), true),
    ]);
    if (this.disposed || token !== this.roomToken) return;
    this.clearRoom();
    this.applyAtmosphere(look);

    // 地面 / 墙体模块
    const floorTex = this.tiled(floorBase, 1, 1);
    const floorMats = new Map<string, MeshStandardMaterial>();
    const floorMatFor = (name: string): MeshStandardMaterial => {
      const hit = floorMats.get(name);
      if (hit) return hit;
      const isIce = theme === 'ice';
      const mat = new MeshStandardMaterial({
        name: `rg-floor-${name}`,
        color: isIce ? 0xc9dcec : 0xffffff,
        roughness: isIce ? 0.4 : 0.72,
        metalness: isIce ? 0.12 : 0.06,
        map: floorTex,
        envMapIntensity: isIce ? 0.52 : 0.72,
      });
      this.ownedMaterials.push(mat);
      floorMats.set(name, mat);
      return mat;
    };
    const wallTileNames = new Set(theme === 'dungeon' ? ['R_Stone', 'DungeonTile', 'WallStone'] : theme === 'ice' ? ['R_IceDeep', 'IceTile', 'WallIce'] : ['R_WoodDark', 'WallBooks', 'WallBookcase']);
    const floorTileNames = new Set(['DungeonTile', 'IceTile', 'LibTile']);

    let props = 0;
    for (let z = 0; z < GRID; z += 1) {
      for (let x = 0; x < GRID; x += 1) {
        const cell = grid[z * GRID + x] ?? 1;
        const px = wx(x);
        const pz = wz(z);
        if (cell === 1) {
          const wall = this.cloneModel(WALL_MODEL[theme], true, true);
          if (!wall) continue;
          wall.position.set(px, 0, pz);
          const border = x === 0 || z === 0 || x === GRID - 1 || z === GRID - 1;
          if (border) {
            // 四周墙朝内
            if (x === 0) wall.rotation.y = Math.PI / 2;
            else if (x === GRID - 1) wall.rotation.y = -Math.PI / 2;
            else if (z === GRID - 1) wall.rotation.y = Math.PI;
          } else {
            wall.rotation.y = 0;
          }
          wall.traverse((o) => {
            if (!(o instanceof Mesh)) return;
            const m = o.material;
            if (m instanceof MeshStandardMaterial && (wallTileNames.has(m.name) || m.name.includes('WallBody'))) {
              // 墙体侧面增强轻微发光感，保留构件原色
              m.envMapIntensity = 0.9;
              m.roughness = Math.max(0.42, m.roughness - 0.08);
            }
          });
          this.roomRoot.add(wall);
          props += 1;
        } else {
          const tile = this.cloneModel(FLOOR_MODEL[theme], false, true);
          if (!tile) continue;
          tile.position.set(px, 0, pz);
          tile.rotation.y = ((x * 5 + z * 3) % 4) * (Math.PI / 2) * 0;
          tile.traverse((o) => {
            if (!(o instanceof Mesh)) return;
            o.castShadow = false;
            o.receiveShadow = true;
            const m = o.material;
            if (m instanceof MeshStandardMaterial && (floorTileNames.has(m.name) || m.name === 'Slab')) {
              o.material = floorMatFor(m.name);
            } else if (m instanceof MeshStandardMaterial) {
              m.envMapIntensity = 0.6;
            }
          });
          this.roomRoot.add(tile);
          props += 1;
        }
      }
    }

    // 背景墙：主题壁画（背后）+ 侧墙纹理（左右）+ 地毯式墙裙
    const darkMat = new MeshStandardMaterial({ color: look.fog, roughness: 0.95, metalness: 0 });
    this.ownedMaterials.push(darkMat);
    const muralMat = new MeshStandardMaterial({
      name: `rg-mural-${theme}`,
      color: 0xbfc4cc,
      roughness: 0.86,
      metalness: 0.02,
      map: muralBase,
      envMapIntensity: 0.3,
      emissive: new Color(look.fog),
      emissiveIntensity: 0.28,
    });
    this.ownedMaterials.push(muralMat);
    const back = new Mesh(new PlaneGeometry(11.6, 5.8), muralMat);
    back.position.set(0, 2.55, -4.05);
    back.receiveShadow = true;
    this.roomRoot.add(back);
    const sideMat = new MeshStandardMaterial({
      name: `rg-wall-${theme}`,
      color: 0xaab0ba,
      roughness: 0.88,
      metalness: 0.02,
      map: this.tiled(wallBase, 2, 1),
      normalMap: this.tiled(wallNBase, 2, 1),
      normalScale: new Vector2(0.8, 0.8),
      envMapIntensity: 0.4,
    });
    this.ownedMaterials.push(sideMat);
    const sideL = new Mesh(new PlaneGeometry(9.5, 5.4), sideMat);
    sideL.position.set(-4.35, 2.3, 0.2);
    sideL.rotation.y = Math.PI / 2;
    this.roomRoot.add(sideL);
    const sideR = new Mesh(new PlaneGeometry(9.5, 5.4), sideMat);
    sideR.position.set(4.35, 2.3, 0.2);
    sideR.rotation.y = -Math.PI / 2;
    this.roomRoot.add(sideR);
    const base = new Mesh(new PlaneGeometry(12.4, 12.4), darkMat);
    base.rotation.x = -Math.PI / 2;
    base.position.set(0, -0.14, 0);
    base.receiveShadow = true;
    this.roomRoot.add(base);

    // 主题装饰道具（只落在墙格上，不遮挡可走格）
    for (const d of DECOR[theme]) {
      const prop = this.cloneModel(d.id, true, true);
      if (!prop) continue;
      prop.position.set(wx(d.x), d.y ?? 0, wz(d.z));
      prop.scale.setScalar(d.scale ?? 1);
      prop.rotation.y = d.ry ?? 0;
      this.roomRoot.add(prop);
      props += 1;
    }

    // 主题点光源（火把 / 冰晶 / 烛火氛围）
    const pts: Array<[number, number, number, number, number]> = theme === 'ice'
      ? [[-2.1, 1.5, -2.7, 10, 5.5], [2.1, 1.5, -2.7, 10, 5.5], [0, 1.2, 2.6, 4.5, 4.5]]
      : [[-2.1, 1.6, -2.7, 11, 5.5], [2.1, 1.6, -2.7, 11, 5.5], [0, 1.2, 2.6, 4.5, 4.5]];
    for (const [px, py, pz, inten, dist] of pts) {
      const l = new PointLight(look.torch, inten, dist, 2);
      l.userData.baseIntensity = inten;
      l.position.set(px, py, pz);
      l.castShadow = false;
      this.roomRoot.add(l);
      this.pointLights.push(l);
    }

    this.roomPropCount = props;
    this.roomReady = true;
  }

  // ------------------------------------------------------------------------- 角色

  private spawnHero(px: number, pz: number, phase: number, fx: number, fz: number): Entity | null {
    const root = this.cloneModel(CHAR_MODEL.hero ?? 'hero', true, true);
    if (!root) return null;
    root.position.set(px, 0.04, pz);
    root.scale.setScalar(0.92);
    const mats: Material[] = [];
    root.traverse((o) => {
      if (o instanceof Mesh) {
        const m = o.material;
        if (m instanceof MeshStandardMaterial) mats.push(m);
      }
    });
    const ent: Entity = {
      uid: -1,
      type: 'hero',
      root,
      x: px,
      z: pz,
      tx: px,
      tz: pz,
      baseY: 0.04,
      scale: 0.92,
      phase,
      hurtT: 0,
      atkT: 0,
      boss: false,
      materials: mats,
    };
    this.hero = ent;
    this.charRoot.add(root);
    this.faceHero(fx, fz);
    return ent;
  }

  private spawnEnemy(uid: number, type: string, gx: number, gz: number, boss: boolean): Entity | null {
    const model = CHAR_MODEL[type] ?? 'slime';
    const root = this.cloneModel(model, true, true);
    if (!root) return null;
    const px = wx(gx);
    const pz = wz(gz);
    const scale = ENEMY_SCALE[type] ?? 0.94;
    const hover = ENEMY_HOVER[type] ?? 0;
    root.position.set(px, hover, pz);
    root.scale.setScalar(scale);
    const mats: Material[] = [];
    root.traverse((o) => {
      if (o instanceof Mesh) {
        const m = o.material;
        if (m instanceof MeshStandardMaterial) mats.push(m);
      }
    });
    const ent: Entity = {
      uid,
      type,
      root,
      x: px,
      z: pz,
      tx: px,
      tz: pz,
      baseY: hover,
      scale,
      phase: uid * 1.37,
      hurtT: 0,
      atkT: 0,
      boss,
      materials: mats,
    };
    this.enemies.set(uid, ent);
    this.charRoot.add(root);
    root.rotation.y = Math.PI * 0.02;
    return ent;
  }

  private removeEnemy(uid: number, burst: boolean): void {
    const ent = this.enemies.get(uid);
    if (!ent) return;
    this.enemies.delete(uid);
    this.charRoot.remove(ent.root);
    if (burst) {
      const look = LOOKS[this.theme];
      this.fx.emit({
        position: [ent.tx, 0.85, ent.tz],
        count: ent.boss ? 44 : 22,
        color: ent.boss ? 0xffb347 : look.ring,
        speed: ent.boss ? 4.2 : 3.1,
        spread: 0.85,
        lifeMs: 620,
        gravity: -4.2,
        size: ent.boss ? 0.24 : 0.17,
      });
    }
  }

  private faceHero(fx: number, fz: number): void {
    if (!this.hero) return;
    if (fx === 0 && fz === 0) return;
    const target = Math.atan2(fx, fz);
    this.hero.root.rotation.y = target;
  }

  private setPortal(on: boolean): void {
    this.portalActive = on;
    if (on && !this.portalMesh) {
      const g = this.cloneModel('portal', false, true);
      if (g) {
        g.scale.setScalar(0.92);
        g.position.set(wx(this.portalPos.x), 0.16, wz(this.portalPos.z));
        this.roomRoot.add(g);
        this.portalMesh = g;
        const l = new PointLight(this.theme === 'ice' ? 0x66ccff : this.theme === 'library' ? 0xffc46b : 0xb06bff, 14, 4.6, 2);
        l.position.set(wx(this.portalPos.x), 1.25, wz(this.portalPos.z));
        this.roomRoot.add(l);
        this.pointLights.push(l);
        this.portalLight = l;
      }
    }
    if (!on && this.portalMesh) {
      this.roomRoot.remove(this.portalMesh);
      if (this.portalLight) {
        this.roomRoot.remove(this.portalLight);
        this.pointLights = this.pointLights.filter((l) => l !== this.portalLight);
        this.portalLight = null;
      }
      this.portalMesh = null;
    }
    if (this.portalMesh) this.portalMesh.visible = on;
  }

  private setAltar(on: boolean): void {
    if (on && !this.altarMesh) {
      const g = this.cloneModel('altar', true, true);
      if (g) {
        g.scale.setScalar(0.94);
        g.position.set(wx(this.portalPos.x), 0.12, wz(this.portalPos.z));
        this.roomRoot.add(g);
        this.altarMesh = g;
      }
    }
    if (!on && this.altarMesh) {
      this.roomRoot.remove(this.altarMesh);
      this.altarMesh = null;
    }
    if (this.altarMesh) this.altarMesh.visible = on;
  }

  // ------------------------------------------------------------------------- 事件 → 视觉

  consumeEvents(events: RogueEvent[], state: RogueState): SceneFloater[] {
    const out: SceneFloater[] = [];
    const look = LOOKS[this.theme];
    for (const ev of events) {
      switch (ev.type) {
        case 'hero-move': {
          if (this.hero) {
            this.hero.tx = wx(ev.tx ?? state.hero.x);
            this.hero.tz = wz(ev.tz ?? state.hero.z);
            this.faceHero(state.hero.facingX, state.hero.facingZ);
          }
          break;
        }
        case 'enemy-move': {
          const ent = this.enemies.get(ev.enemy ?? -1);
          if (ent) {
            ent.tx = wx(ev.x ?? 0);
            ent.tz = wz(ev.z ?? 0);
          }
          break;
        }
        case 'hero-hit': {
          const px = wx(ev.x ?? 0);
          const pz = wz(ev.z ?? 0);
          const ent = this.enemies.get(ev.enemy ?? -1);
          if (ent) ent.hurtT = 0.22;
          this.spawnSlash(px, pz, this.hero ? Math.atan2(px - this.hero.tx, pz - this.hero.tz) : 0);
          if (this.hero) this.hero.atkT = 0.22;
          this.fx.emit({ position: [px, 0.95, pz], count: ev.crit ? 18 : 10, color: ev.crit ? 0xffd76a : 0xfff1cf, speed: ev.crit ? 3.4 : 2.4, spread: 0.8, lifeMs: 420, gravity: -5.5, size: ev.crit ? 0.19 : 0.14 });
          if (ev.crit) this.shake = Math.max(this.shake, 0.09);
          out.push({ ...this.projectWorld(px, 1.55, pz), text: `${ev.crit ? '✦ ' : ''}-${ev.amount ?? 0}`, kind: ev.crit ? 'crit' : 'dmg', visible: true });
          break;
        }
        case 'enemy-hit': {
          if (this.hero) this.hero.hurtT = 0.26;
          const absorbed = Number(ev.id ?? 0);
          const px = wx(ev.x ?? state.hero.x);
          const pz = wz(ev.z ?? state.hero.z);
          this.fx.emit({ position: [px, 1.0, pz], count: 12, color: absorbed > 0 ? 0x6fd6ff : 0xff5a4d, speed: 2.6, spread: 0.85, lifeMs: 450, gravity: -4, size: 0.16 });
          this.shake = Math.max(this.shake, absorbed > 0 ? 0.05 : 0.13);
          if (absorbed > 0) {
            out.push({ ...this.projectWorld(px, 1.7, pz), text: `🛡 ${absorbed}`, kind: 'shield', visible: true });
          } else {
            out.push({ ...this.projectWorld(px, 1.7, pz), text: `-${ev.amount ?? 0}`, kind: 'hurt', visible: true });
          }
          break;
        }
        case 'kill': {
          if (ev.enemy !== undefined) this.removeEnemy(ev.enemy, true);
          const px = wx(ev.x ?? 0);
          const pz = wz(ev.z ?? 0);
          out.push({ ...this.projectWorld(px, 1.5, pz), text: `+${ev.amount ?? 0}`, kind: 'info', visible: true });
          const gold = Number(ev.id ?? 0);
          if (gold > 0) {
            this.fx.emit({ position: [px, 0.6, pz], count: 6, color: 0xffd34d, speed: 2.2, spread: 0.7, lifeMs: 520, gravity: -3.2, size: 0.13 });
          }
          break;
        }
        case 'heal': {
          const px = wx(ev.x ?? state.hero.x);
          const pz = wz(ev.z ?? state.hero.z);
          this.fx.emit({ position: [px, 0.7, pz], count: 14, color: 0x67f08a, speed: 1.9, spread: 0.7, lifeMs: 620, gravity: 1.5, size: 0.16 });
          out.push({ ...this.projectWorld(px, 1.8, pz), text: `+${ev.amount ?? 0}`, kind: 'heal', visible: true });
          break;
        }
        case 'shield': {
          const px = wx(ev.x ?? state.hero.x);
          const pz = wz(ev.z ?? state.hero.z);
          this.spawnRingFx(px, pz, 0.2, 0.2, 1.15, 0x6fd6ff, 0.42);
          out.push({ ...this.projectWorld(px, 1.8, pz), text: `🛡 +${ev.amount ?? 0}`, kind: 'shield', visible: true });
          break;
        }
        case 'skill': {
          const hx = wx(state.hero.x);
          const hz = wz(state.hero.z);
          if (ev.skill === 'nova') {
            const radius = state.blessings.includes('frost-nova') ? 3.05 : 2.05;
            this.spawnRingFx(hx, hz, 0.18, 0.18, radius, 0x73dcff, 0.55);
            this.spawnRingFx(hx, hz, 0.22, 0.18, radius * 0.78, 0xc7a8ff, 0.45);
            this.fx.emit({ position: [hx, 0.9, hz], count: 36, color: 0x7fe4ff, speed: 4.2, spread: 0.9, lifeMs: 540, gravity: -1.2, size: 0.2 });
            this.shake = Math.max(this.shake, 0.16);
          } else if (ev.skill === 'whirl') {
            this.spawnWhirlFx(hx, hz);
            this.spawnRingFx(hx, hz, 0.9, 0.25, 1.45, 0xffd27a, 0.36);
            this.fx.emit({ position: [hx, 0.95, hz], count: 22, color: 0xffe1a0, speed: 3.6, spread: 0.92, lifeMs: 430, gravity: -3.2, size: 0.16 });
            this.shake = Math.max(this.shake, 0.1);
          } else {
            this.spawnRingFx(hx, hz, 0.2, 0.22, 1.35, 0xffe08a, 0.5);
            this.fx.emit({ position: [hx, 0.95, hz], count: 20, color: 0xffe9a8, speed: 2.2, spread: 0.65, lifeMs: 650, gravity: 1.0, size: 0.17 });
          }
          break;
        }
        case 'floor-clear': {
          for (let i = 0; i < 5; i += 1) {
            this.fx.emit({
              position: [((i % 3) - 1) * 1.6, 0.5, (Math.floor(i / 3) - 0.5) * 2.0],
              count: 10,
              color: look.ring,
              speed: 3.0,
              spread: 0.7,
              lifeMs: 760,
              gravity: 1.2,
              size: 0.17,
            });
          }
          out.push({ ...this.projectWorld(0, 2.1, 0), text: `+${ev.amount ?? 0}`, kind: 'gold', visible: true });
          break;
        }
        case 'floor': {
          if (this.hero) {
            this.hero.x = wx(state.hero.x);
            this.hero.z = wz(state.hero.z);
            this.hero.tx = this.hero.x;
            this.hero.tz = this.hero.z;
            this.hero.root.position.set(this.hero.x, this.hero.baseY, this.hero.z);
          }
          break;
        }
        case 'blessing-picked': {
          out.push({ ...this.projectWorld(0, 2.0, 0), text: '✦', kind: 'info', visible: true });
          break;
        }
        default:
          break;
      }
    }
    return out;
  }

  private spawnSlash(px: number, pz: number, angle: number): void {
    const mat = new MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.95, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    this.ownedMaterials.push(mat);
    const geo = new RingGeometry(0.26, 0.54, 22, 1, -Math.PI * 0.42, Math.PI * 0.84);
    const mesh = new Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -angle;
    mesh.position.set(px, 0.92, pz);
    mesh.renderOrder = 6;
    this.fxRoot.add(mesh);
    const fx: ActiveFx = { mesh, t: 0, dur: 0.24, kind: 'slash' };
    this.effects.push(fx);
    // 清理临时几何（特效结束后）
    const origUpdate = this.updateEffects.bind(this);
    void origUpdate;
    mesh.userData.disposeGeo = geo;
  }

  private spawnRingFx(px: number, pz: number, y: number, _unused: number, radius: number, color: number, dur: number): void {
    const geo = new RingGeometry(0.88, 1.0, 56);
    const mat = new MeshBasicMaterial({ color, transparent: true, opacity: 0.94, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    this.ownedMaterials.push(mat);
    const mesh = new Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(px, y, pz);
    mesh.scale.setScalar(0.2);
    mesh.renderOrder = 4;
    this.fxRoot.add(mesh);
    mesh.userData.disposeGeo = geo;
    this.effects.push({ mesh, t: 0, dur, kind: 'ring', from: 0.25, to: radius });
  }

  private spawnWhirlFx(hx: number, hz: number): void {
    const geo = new TorusGeometry(0.82, 0.055, 8, 44);
    const mat = new MeshBasicMaterial({ color: 0xffdf8a, transparent: true, opacity: 0.95, depthWrite: false, blending: AdditiveBlending });
    this.ownedMaterials.push(mat);
    const mesh = new Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(hx, 0.86, hz);
    mesh.renderOrder = 6;
    this.fxRoot.add(mesh);
    mesh.userData.disposeGeo = geo;
    this.effects.push({ mesh, t: 0, dur: 0.42, kind: 'whirl' });
  }

  private clearEffects(): void {
    for (const fx of this.effects) {
      this.fxRoot.remove(fx.mesh);
      const geo = fx.mesh.userData.disposeGeo as { dispose?: () => void } | undefined;
      geo?.dispose?.();
      const mat = (fx.mesh as Mesh).material as Material | undefined;
      if (mat && !this.ownedMaterials.includes(mat)) mat.dispose();
    }
    this.effects = [];
  }

  private updateEffects(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      const fx = this.effects[i]!;
      fx.t += dt;
      const k = Math.min(1, fx.t / fx.dur);
      const mat = (fx.mesh as Mesh).material as MeshBasicMaterial;
      if (fx.kind === 'ring') {
        const s = (fx.from ?? 0.2) + ((fx.to ?? 1) - (fx.from ?? 0.2)) * (1 - (1 - k) * (1 - k));
        fx.mesh.scale.setScalar(s);
        mat.opacity = 0.94 * (1 - k) * (1 - k);
      } else if (fx.kind === 'slash') {
        fx.mesh.scale.setScalar(0.8 + k * 0.55);
        mat.opacity = 0.95 * (1 - k);
      } else if (fx.kind === 'whirl') {
        fx.mesh.rotation.z = k * Math.PI * 4;
        const s = 0.7 + k * 0.75;
        fx.mesh.scale.set(s, s, 1);
        mat.opacity = 0.95 * (1 - k * k);
      }
      if (k >= 1) {
        this.fxRoot.remove(fx.mesh);
        const geo = fx.mesh.userData.disposeGeo as { dispose?: () => void } | undefined;
        geo?.dispose?.();
        this.effects.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------------------------- 每帧更新

  update(dt: number, view: SceneView, time: number): void {
    if (this.disposed) return;
    this.view = view;
    this.time = time;
    const moving = dt > 0;

    // 角色插值 / 呼吸 / 受击 / 攻击
    const ease = 1 - Math.exp(-dt * 16);
    if (this.hero) {
      const h = this.hero;
      h.x += (h.tx - h.x) * ease;
      h.z += (h.tz - h.z) * ease;
      const bob = this.reducedMotion ? 0 : Math.sin(time * 2.1 + h.phase) * 0.025;
      const atkPush = h.atkT > 0 ? Math.sin((1 - h.atkT / 0.22) * Math.PI) * 0.16 : 0;
      const fx = Math.sin(h.root.rotation.y);
      const fz = Math.cos(h.root.rotation.y);
      h.root.position.set(h.x + fx * atkPush, h.baseY + bob, h.z + fz * atkPush);
      h.root.scale.setScalar(h.scale * (1 + (h.atkT > 0 ? Math.sin((1 - h.atkT / 0.22) * Math.PI) * 0.06 : 0)));
      h.hurtT = Math.max(0, h.hurtT - dt);
      h.atkT = Math.max(0, h.atkT - dt);
      if (h.hurtT > 0) {
        h.root.rotation.z = Math.sin(h.hurtT * 60) * 0.06;
        h.root.position.y += Math.abs(Math.sin(h.hurtT * 50)) * 0.03;
      } else {
        h.root.rotation.z = 0;
      }
      if (this.heroDead) {
        // 失败姿态：骑士向侧翻倒
        h.root.rotation.z += (1.15 - h.root.rotation.z) * Math.min(1, dt * 6 || 1);
        h.root.position.y = Math.min(h.baseY, 0.32);
      }
    }
    for (const ent of this.enemies.values()) {
      ent.x += (ent.tx - ent.x) * ease;
      ent.z += (ent.tz - ent.z) * ease;
      const bob = this.reducedMotion ? 0 : Math.sin(time * 2.4 + ent.phase) * (ent.type === 'bat' || ent.type === 'wraith' ? 0.1 : 0.03);
      ent.root.position.set(ent.x, ent.baseY + bob + (ent.baseY > 0.05 ? Math.sin(time * 3 + ent.phase) * 0.05 : 0), ent.z);
      ent.hurtT = Math.max(0, ent.hurtT - dt);
      if (ent.hurtT > 0) {
        const k = ent.hurtT / 0.22;
        ent.root.scale.setScalar(ent.scale * (1 + 0.12 * Math.sin(k * Math.PI)));
        ent.root.position.x += Math.sin(k * 42) * 0.05;
        ent.root.rotation.z = Math.sin(k * 36) * 0.1;
      } else {
        ent.root.scale.setScalar(ent.scale);
        ent.root.rotation.z = 0;
      }
    }

    // 护盾气泡
    if (this.bubble && this.bubbleMat) {
      const on = this.heroShield > 0 && !!this.hero && !this.heroDead;
      this.bubble.visible = on;
      if (on && this.hero) {
        this.bubble.position.set(this.hero.tx, 0.98, this.hero.tz);
        const pulse = 0.24 + 0.06 * Math.sin(time * 3.4);
        this.bubbleMat.opacity += (pulse - this.bubbleMat.opacity) * Math.min(1, dt * 6 || 1);
        this.bubble.scale.setScalar(1 + Math.sin(time * 2.6) * 0.035);
      } else {
        this.bubbleMat.opacity = 0;
      }
    }

    // 传送门 / 祭坛动画与粒子
    if (this.portalMesh && this.portalActive) {
      this.portalMesh.rotation.y += dt * 0.7;
      this.portalMesh.position.y = 0.16 + (this.reducedMotion ? 0 : Math.sin(time * 2.2) * 0.06);
      if (this.portalLight) this.portalLight.intensity = 12 + Math.sin(time * 4) * 3;
      this.portalPulse += dt;
      if (moving && this.portalPulse > 0.12) {
        this.portalPulse = 0;
        const px = wx(this.portalPos.x);
        const pz = wz(this.portalPos.z);
        this.fx.emit({ position: [px + Math.sin(time * 5) * 0.35, 0.25, pz + Math.cos(time * 4) * 0.35], count: 2, color: LOOKS[this.theme].ring, speed: 1.5, spread: 0.5, lifeMs: 900, gravity: 1.6, size: 0.15 });
      }
    }
    if (this.altarMesh) {
      this.altarMesh.rotation.y += dt * 0.35;
      this.altarMesh.position.y = 0.12 + (this.reducedMotion ? 0 : Math.sin(time * 2.0) * 0.05);
    }

    // 火把闪烁
    for (let i = 0; i < this.pointLights.length; i += 1) {
      const l = this.pointLights[i]!;
      if (l === this.portalLight) continue;
      const base = typeof l.userData.baseIntensity === 'number' ? l.userData.baseIntensity : 10;
      l.intensity = base + Math.sin(time * 7.3 + i * 1.9) * base * 0.1 + Math.sin(time * 11.7 + i) * base * 0.045;
    }

    this.updateEffects(dt);
    this.fx.update(dt * 1000);
    this.updateCamera(dt, false);

    // 缓存敌人血条锚点
    const anchors: EnemyAnchor[] = [];
    for (const ent of this.enemies.values()) {
      const p = this.projectWorld(ent.tx, ent.baseY + (ent.boss ? 2.55 : 1.95) * ent.scale, ent.tz);
      anchors.push({ uid: ent.uid, x: p.x, y: p.y, ratio: 1, visible: p.visible, boss: ent.boss });
    }
    this.anchorCache = anchors;
  }

  setEnemyHp(uid: number, hp: number, maxHp: number): void {
    const a = this.anchorCache.find((x) => x.uid === uid);
    if (a) a.ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
    // 同步缓存比值（update 每帧重建，这里改持久 map 更稳）
    const ent = this.enemies.get(uid);
    if (ent) (ent as unknown as { hpRatio?: number }).hpRatio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
  }

  getEnemyAnchors(): EnemyAnchor[] {
    const out: EnemyAnchor[] = [];
    for (const a of this.anchorCache) {
      const ent = this.enemies.get(a.uid);
      const ratio = (ent as unknown as { hpRatio?: number } | undefined)?.hpRatio ?? 1;
      out.push({ ...a, ratio });
    }
    return out;
  }

  projectWorld(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const v = this.lookV.set(x, y, z).project(this.camera);
    const sx = (v.x * 0.5 + 0.5) * this.width;
    const sy = (-v.y * 0.5 + 0.5) * this.height;
    const visible = v.z > -1 && v.z < 1 && sx > -40 && sx < this.width + 40 && sy > -40 && sy < this.height + 40;
    return { x: sx, y: sy, visible };
  }

  drainFloaters(): SceneFloater[] {
    if (!this.floaters.length) return [];
    const out = this.floaters;
    this.floaters = [];
    return out;
  }

  // ------------------------------------------------------------------------- 相机

  private computeFit(): { dist: number; offsetZ: number } {
    const fov = (this.camera.fov * Math.PI) / 180;
    const tan = Math.tan(fov / 2);
    const aspect = this.width / this.height;
    const portrait = this.height >= this.width;
    const halfW = 3.98;
    const halfV = 3.45;
    let usableW: number;
    let usableH: number;
    if (this.view === 'menu') {
      usableW = portrait ? 0.96 : 0.5;
      usableH = portrait ? 0.54 : 0.9;
    } else if (this.view === 'result') {
      usableW = portrait ? 0.9 : 0.62;
      usableH = portrait ? 0.46 : 0.88;
    } else {
      usableW = portrait ? 0.96 : 0.94;
      usableH = portrait ? 0.62 : 0.86;
    }
    const distW = (halfW * this.width) / (tan * aspect * Math.max(0.05, usableW * this.width));
    const distH = (halfV * this.width) / (tan * aspect * Math.max(0.05, usableH * this.height));
    const dist = Math.max(distW, distH) * 1.02;
    const pxPerUnit = this.height * 0.5 / (tan * dist);
    const wantShiftPx = this.view === 'menu'
      ? (portrait ? -this.height * 0.13 : -this.height * 0.02)
      : this.view === 'play'
        ? (portrait ? -this.height * 0.075 : 0)
        : (portrait ? -this.height * 0.1 : 0);
    // 负的 shift 表示房间在屏幕中上移：相机看向屏幕更靠下（世界 +z）的点
    const offsetZ = -wantShiftPx / Math.max(8, pxPerUnit * 0.92);
    return { dist, offsetZ };
  }

  private updateCamera(dt: number, snap: boolean): void {
    const fit = this.computeFit();
    const portrait = this.height >= this.width;
    if (this.view === 'menu') {
      this.tAz = 0.17 + (this.reducedMotion ? 0 : Math.sin(this.time * 0.16) * 0.1);
      this.tEl = 0.9;
    } else if (this.view === 'result') {
      this.tAz = 0.12;
      this.tEl = 0.88;
    } else {
      this.tAz = 0.14;
      this.tEl = portrait ? 0.95 : 0.9;
    }
    this.tDist = fit.dist;
    this.tTx = 0;
    this.tTy = 0.45;
    this.tTz = fit.offsetZ;
    this.tEl = Math.min(1.15, Math.max(0.62, this.tEl));
    if (snap) {
      this.camAz = this.tAz;
      this.camEl = this.tEl;
      this.camDist = this.tDist;
      this.camTx = this.tTx;
      this.camTy = this.tTy;
      this.camTz = this.tTz;
    } else {
      const k = Math.min(1, dt * 4.5);
      this.camAz += (this.tAz - this.camAz) * k;
      this.camEl += (this.tEl - this.camEl) * k;
      this.camDist += (this.tDist - this.camDist) * k;
      this.camTx += (this.tTx - this.camTx) * k;
      this.camTy += (this.tTy - this.camTy) * k;
      this.camTz += (this.tTz - this.camTz) * k;
    }
    const ce = Math.cos(this.camEl);
    const se = Math.sin(this.camEl);
    let sx = 0;
    let sy = 0;
    if (this.shake > 0.001) {
      this.shake = Math.max(0, this.shake - dt * 0.6);
      if (!this.reducedMotion) {
        sx = Math.sin(this.time * 61) * this.shake;
        sy = Math.cos(this.time * 53) * this.shake * 0.7;
      }
    }
    const px = this.camTx + Math.sin(this.camAz) * ce * this.camDist + sx;
    const py = this.camTy + se * this.camDist + sy;
    const pz = this.camTz + Math.cos(this.camAz) * ce * this.camDist;
    this.camera.position.set(px, py, pz);
    this.camera.lookAt(this.camTx + sx * 0.3, this.camTy, this.camTz);
    this.camera.updateMatrixWorld();
  }

  // ------------------------------------------------------------------------- 调试卷点

  debugStats(): SceneDebugStats {
    const st = this.stage.getStats();
    const cam = this.camera.position;
    return {
      theme: this.theme,
      calls: st.calls,
      triangles: st.triangles,
      textures: st.textures,
      geometries: st.geometries,
      props: this.roomPropCount,
      lights: 3 + this.pointLights.length,
      quality: st.quality,
      dpr: st.dpr,
      postfx: st.postfx,
      cam: [Math.round(cam.x * 100) / 100, Math.round(cam.y * 100) / 100, Math.round(cam.z * 100) / 100],
    };
  }

  debugWorld(): Record<string, unknown> {
    return {
      scene: this.theme,
      view: this.view,
      roomReady: this.roomReady,
      props: this.roomPropCount,
      entities: this.charRoot.children.length,
      enemies: [...this.enemies.values()].map((e) => ({ uid: e.uid, type: e.type, x: Math.round(e.tx * 100) / 100, z: Math.round(e.tz * 100) / 100 })),
      hero: this.hero ? { x: Math.round(this.hero.tx * 100) / 100, z: Math.round(this.hero.tz * 100) / 100 } : null,
      portal: this.portalActive,
      shield: this.heroShield,
      effects: this.effects.length,
      grid: this.gridKey,
      cam: { az: Math.round(this.camAz * 100) / 100, el: Math.round(this.camEl * 100) / 100, dist: Math.round(this.camDist * 10) / 10, tz: Math.round(this.camTz * 100) / 100 },
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearCharacters();
    this.clearRoom();
    this.fx.dispose();
    this.stage.scene.remove(this.root);
    if (this.bubbleMat) this.bubbleMat.dispose();
    if (this.bubble) this.bubble.geometry.dispose();
    for (const t of this.textures.values()) {
      try {
        t.dispose();
      } catch {
        /* ignore */
      }
    }
    this.textures.clear();
  }
}


