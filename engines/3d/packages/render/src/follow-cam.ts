// 0.11.0 FollowCam：竖向攀爬 / 跳跃类玩法的跟随相机控制器（纯数学，不依赖 three/DOM）。
// 设计目标（docs/07 适配 #6 §5）：
//   - 竖直向上为主：镜头只追「历史最高点」，下落时不跟下去（避免坠落时镜头俯冲造成眩晕）；
//   - 高速上升防抖：软死区 + 临界阻尼 + 最大跟随速度；
//   - 窄屏 / 宽屏 FOV 自适应：竖屏给更广视角保证横向平台完整可见；
//   - 镜头震动可叠加、reducedMotion 时归零；全部状态可 snap/reset，便于口径可复现。

export interface FollowCamOptions {
  /** 目标（角色）在屏幕上的锚点：镜头聚焦高度 = 角色 y - anchorY（默认 2.35m：角色位于画面下 1/3） */
  anchorY?: number;
  /** 向上软死区：角色高出当前聚焦多少米后镜头才开始跟（默认 0.15m） */
  deadzoneUp?: number;
  /** 向下软死区（仅在向下跟随模式下用，默认 1.2m） */
  deadzoneDown?: number;
  /** 向上跟随阻尼（1/s，越大越紧；默认 6.5） */
  dampingUp?: number;
  /** 向下跟随阻尼（1/s；默认 4.2） */
  dampingDown?: number;
  /** 最大跟随速度（m/s，防高速弹射时镜头猛追；默认 14） */
  maxSpeed?: number;
  /** 基础视场角（度；默认 48） */
  baseFov?: number;
  /** 窄屏（宽高比 < 0.62）额外视场角（度；默认 10） */
  narrowFovBoost?: number;
  /** 宽屏（宽高比 > 1.2）FOV 缩减（度；默认 4） */
  wideFovCut?: number;
  /** 是否允许向下跟随（默认 false：只向上追历史最高） */
  followDown?: boolean;
}

export interface FollowCamStepOptions {
  reducedMotion?: boolean;
  /** 宽高比（w/h）；不传则沿用上次 setAspect 或 0.46 */
  aspect?: number;
}

export interface FollowCamPose {
  /** 镜头聚焦高度（lookAt y） */
  focusY: number;
  /** 相机 y（focusY + 竖向偏移由场景层决定，这里给 focusY 供 rig 使用） */
  fov: number;
  /** 本帧震动偏移（已乘衰减；reducedMotion 时为 0） */
  shakeX: number;
  shakeY: number;
  /** 本帧是否实际向上推进（探针用） */
  climbing: boolean;
  /** 当前是否处于窄屏 FOV 补偿 */
  narrow: boolean;
}

export interface FollowCamSnapshot {
  focusY: number;
  targetY: number;
  highestY: number;
  fov: number;
  aspect: number;
  shakeAmp: number;
  climbing: boolean;
  narrow: boolean;
}

const DEFAULTS = {
  anchorY: 2.35,
  deadzoneUp: 0.15,
  deadzoneDown: 1.2,
  dampingUp: 6.5,
  dampingDown: 4.2,
  maxSpeed: 14,
  baseFov: 48,
  narrowFovBoost: 10,
  wideFovCut: 4,
  followDown: false,
} as const;

export class FollowCam {
  private opts: Required<FollowCamOptions>;
  private focusY = 0;
  private targetY = 0;
  private highestY = 0;
  private fov: number;
  private aspect = 0.462;
  private shakeAmp = 0;
  private shakePhase = 0;
  private climbingFlag = false;
  private narrowFlag = true;
  private snapped = false;

  constructor(options: FollowCamOptions = {}) {
    this.opts = { ...DEFAULTS, ...options };
    this.fov = this.opts.baseFov;
  }

  /** 重置所有状态（新一轮 / 重新开局 / dispose 前）。 */
  reset(initialY = 0): void {
    this.focusY = initialY - this.opts.anchorY;
    this.targetY = this.focusY;
    this.highestY = initialY;
    this.fov = this.computeFov(this.aspect);
    this.shakeAmp = 0;
    this.shakePhase = 0;
    this.climbingFlag = false;
    this.snapped = true;
  }

  /** 立即对齐到某个角色高度（开局 / 切关 / 传送后调用，跳过缓动）。 */
  snap(subjectY: number): void {
    this.highestY = subjectY;
    this.focusY = subjectY - this.opts.anchorY;
    this.targetY = this.focusY;
    this.shakeAmp = 0;
    this.shakePhase = 0;
    this.climbingFlag = false;
    this.snapped = true;
  }

  /** 更新视口宽高比；窄屏自动抬 FOV，宽屏略收 FOV。 */
  setAspect(aspect: number): number {
    if (Number.isFinite(aspect) && aspect > 0) this.aspect = aspect;
    this.narrowFlag = this.aspect < 0.62;
    const f = this.computeFov(this.aspect);
    this.fov = f;
    return f;
  }

  private computeFov(aspect: number): number {
    let f = this.opts.baseFov;
    if (aspect < 0.62) {
      // 越窄补得越多：0.62 → 0，0.40 → full boost
      const t = Math.min(1, (0.62 - aspect) / 0.22);
      f += this.opts.narrowFovBoost * t;
    } else if (aspect > 1.2) {
      const t = Math.min(1, (aspect - 1.2) / 0.6);
      f -= this.opts.wideFovCut * t;
    }
    return Math.round(f * 100) / 100;
  }

  /** 叠加镜头震动（幅度 m；与 CameraShake 独立，固定频率衰减）。 */
  addShake(amp: number): void {
    if (!(amp > 0)) return;
    this.shakeAmp = Math.min(0.28, Math.max(this.shakeAmp, amp));
  }

  /**
   * 每帧推进：返回镜头聚焦高度 / FOV / 震动偏移。
   * @param subjectY 角色当前 y
   * @param dtMs 帧间隔毫秒
   * @param opts 可选：reducedMotion（震动清零）、aspect（同步视口）
   */
  update(subjectY: number, dtMs: number, opts: FollowCamStepOptions = {}): FollowCamPose {
    const dt = Math.max(0, Math.min(0.1, dtMs / 1000));
    if (opts.aspect !== undefined) this.setAspect(opts.aspect);
    if (!this.snapped) this.snap(subjectY);
    const reduced = opts.reducedMotion === true;

    if (subjectY > this.highestY) this.highestY = subjectY;
    // 期望聚焦：只追历史最高点（或向下跟随时追当前点）
    const desiredFocus = (this.opts.followDown ? subjectY : this.highestY) - this.opts.anchorY;
    const dz = desiredFocus - this.targetY;
    if (dz > this.opts.deadzoneUp) this.targetY = desiredFocus - this.opts.deadzoneUp;
    else if (dz < -this.opts.deadzoneDown) this.targetY = desiredFocus + this.opts.deadzoneDown;
    // 向上只进不退（除非 followDown）
    if (!this.opts.followDown && this.targetY < this.focusY) this.targetY = this.focusY;

    const prevFocus = this.focusY;
    const diff = this.targetY - this.focusY;
    const climbing = diff > 1e-4;
    if (Math.abs(diff) > 1e-4 && dt > 0) {
      const damping = diff > 0 ? this.opts.dampingUp : this.opts.dampingDown;
      const k = 1 - Math.exp(-damping * dt);
      let step = diff * k;
      const maxStep = this.opts.maxSpeed * dt;
      if (step > maxStep) step = maxStep;
      else if (step < -maxStep) step = -maxStep;
      this.focusY += step;
    } else if (Math.abs(diff) <= 1e-4) {
      this.focusY = this.targetY;
    }
    this.climbingFlag = climbing && this.focusY > prevFocus + 1e-6;

    let sx = 0;
    let sy = 0;
    if (reduced) {
      this.shakeAmp = 0;
    } else {
      if (this.shakeAmp > 0.0005) {
        this.shakePhase += dt * 62;
        sx = Math.sin(this.shakePhase * 1.7) * this.shakeAmp;
        sy = Math.cos(this.shakePhase * 2.3) * this.shakeAmp * 0.8;
        this.shakeAmp *= Math.exp(-9.5 * dt);
        if (this.shakeAmp < 0.0005) this.shakeAmp = 0;
      } else {
        this.shakeAmp = 0;
      }
    }

    return {
      focusY: this.focusY,
      fov: this.fov,
      shakeX: sx,
      shakeY: sy,
      climbing: this.climbingFlag,
      narrow: this.narrowFlag,
    };
  }

  /** 取当前快照（调试 / 探针）。 */
  snapshot(): FollowCamSnapshot {
    return {
      focusY: this.focusY,
      targetY: this.targetY,
      highestY: this.highestY,
      fov: this.fov,
      aspect: this.aspect,
      shakeAmp: this.shakeAmp,
      climbing: this.climbingFlag,
      narrow: this.narrowFlag,
    };
  }
}

/** 宽高比 → 是否窄屏（与 FollowCam.setAspect 口径一致，供场景 fit 计算用）。 */
export function isNarrowAspect(aspect: number): boolean {
  return aspect < 0.62;
}