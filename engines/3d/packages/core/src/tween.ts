// 纯数值补间管理器：给定一串 dtMs 序列，结果完全确定（不读时钟、不用 rAF）。
// 只用于表现层（渲染 / UI 动画），不进内核状态。

import { easeOutCubic, type EasingFn } from './easing';

export interface TweenOptions {
  from: number;
  to: number;
  durationMs: number;
  delayMs?: number;
  easing?: EasingFn;
  onUpdate?: (value: number, t: number) => void;
  onComplete?: () => void;
}

export interface TweenHandle {
  readonly id: number;
  readonly value: number;
  readonly done: boolean;
  cancel(): void;
}

interface TweenRecord {
  id: number;
  from: number;
  to: number;
  durationMs: number;
  delayMs: number;
  easing: EasingFn;
  elapsedMs: number;
  onUpdate?: (value: number, t: number) => void;
  onComplete?: () => void;
  done: boolean;
  cancelled: boolean;
}

function progressOf(record: TweenRecord): number {
  if (record.elapsedMs < record.delayMs) return 0;
  if (record.durationMs === 0) return 1;
  const t = (record.elapsedMs - record.delayMs) / record.durationMs;
  return t >= 1 ? 1 : t;
}

function valueOf(record: TweenRecord): number {
  const t = progressOf(record);
  return record.from + (record.to - record.from) * record.easing(t);
}

export class Tweens {
  private records: TweenRecord[] = [];
  private nextId = 1;

  add(options: TweenOptions): TweenHandle {
    const { from, to, durationMs, delayMs = 0, easing = easeOutCubic, onUpdate, onComplete } = options;
    if (!Number.isFinite(from) || !Number.isFinite(to)) throw new RangeError('from/to must be finite');
    if (!Number.isFinite(durationMs) || durationMs < 0) throw new RangeError('durationMs must be finite and >= 0');
    if (!Number.isFinite(delayMs) || delayMs < 0) throw new RangeError('delayMs must be finite and >= 0');

    const record: TweenRecord = {
      id: this.nextId,
      from,
      to,
      durationMs,
      delayMs,
      easing,
      elapsedMs: 0,
      onUpdate,
      onComplete,
      done: false,
      cancelled: false,
    };
    this.nextId += 1;
    this.records.push(record);

    return {
      id: record.id,
      get value() {
        return valueOf(record);
      },
      get done() {
        return record.done || record.cancelled;
      },
      cancel() {
        record.cancelled = true;
      },
    };
  }

  update(dtMs: number): void {
    if (!Number.isFinite(dtMs) || dtMs < 0) throw new RangeError('dtMs must be finite and >= 0');
    const snapshot = this.records.slice();
    for (const record of snapshot) {
      if (record.done || record.cancelled) continue;
      record.elapsedMs += dtMs;
      const t = progressOf(record);
      const value = valueOf(record);
      record.onUpdate?.(value, t);
      if (t >= 1) {
        record.done = true;
        record.onComplete?.();
      }
    }
    this.records = this.records.filter((r) => !r.done && !r.cancelled);
  }

  clear(): void {
    for (const record of this.records) record.cancelled = true;
    this.records = [];
  }

  get activeCount(): number {
    let n = 0;
    for (const record of this.records) {
      if (!record.done && !record.cancelled) n += 1;
    }
    return n;
  }
}