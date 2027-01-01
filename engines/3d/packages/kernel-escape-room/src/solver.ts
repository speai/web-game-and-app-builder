// 可解性求解器：BFS 搜索最短通关动作序列，用于单测门禁、卡关提示与自动托管。
// 求解空间很小（12 关最多 ~12 个热点、3 个机关），全量 BFS 毫秒级完成。

import { getLevel } from './levels.js';
import type { Condition, Effect, LevelDef, SolveAction } from './types.js';

export interface SolveState {
  flags: string[];
  items: string[];
  examined: string[];
  collected: string[];
  used: string[];
  switchProgress: string[];
  switchSolved: boolean;
  dialSolved: boolean;
}

export function emptySolveState(): SolveState {
  return { flags: [], items: [], examined: [], collected: [], used: [], switchProgress: [], switchSolved: false, dialSolved: false };
}

function cloneState(s: SolveState): SolveState {
  return {
    flags: [...s.flags],
    items: [...s.items],
    examined: [...s.examined],
    collected: [...s.collected],
    used: [...s.used],
    switchProgress: [...s.switchProgress],
    switchSolved: s.switchSolved,
    dialSolved: s.dialSolved,
  };
}

export function conditionMet(cond: Condition | undefined, flags: ReadonlySet<string>, items: ReadonlySet<string>): boolean {
  if (!cond) return true;
  if (cond.flags && cond.flags.some((f) => !flags.has(f))) return false;
  if (cond.items && cond.items.some((it) => !items.has(it))) return false;
  if (cond.notFlags && cond.notFlags.some((f) => flags.has(f))) return false;
  return true;
}

function addUnique(arr: string[], value: string): void {
  if (!arr.includes(value)) arr.push(value);
}

function removeOne(arr: string[], value: string): void {
  const idx = arr.indexOf(value);
  if (idx >= 0) arr.splice(idx, 1);
}

export function applySolveEffect(s: SolveState, eff: Effect | undefined): void {
  if (!eff) return;
  if (eff.consume) removeOne(s.items, eff.consume);
  if (eff.flags) for (const f of eff.flags) addUnique(s.flags, f);
  if (eff.item) addUnique(s.items, eff.item);
}

function stateKey(level: LevelDef, s: SolveState): string {
  return [
    [...s.flags].sort().join(','),
    [...s.items].sort().join(','),
    [...s.examined].sort().join(','),
    [...s.collected].sort().join(','),
    [...s.used].sort().join(','),
    s.switchProgress.join(','),
    s.switchSolved ? '1' : '0',
    s.dialSolved ? '1' : '0',
    level.id,
  ].join('|');
}

interface Node {
  state: SolveState;
  path: SolveAction[];
}

/**
 * 从给定状态求最短通关动作序列（含最后开门）。无解返回 null。
 * 不会尝试「按错机关」——错按只会重置进度，对可解性没有帮助。
 */
export function solveState(level: LevelDef, start: SolveState, maxVisited = 60000): SolveAction[] | null {
  const door = level.hotspots.find((h) => h.id === level.doorId);
  if (!door) return null;
  const queue: Node[] = [{ state: cloneState(start), path: [] }];
  const visited = new Set<string>([stateKey(level, start)]);
  let head = 0;
  while (head < queue.length) {
    const node = queue[head]!;
    head += 1;
    const s = node.state;
    const flags = new Set(s.flags);
    const items = new Set(s.items);
    if (conditionMet(door.requires, flags, items)) {
      return [...node.path, { type: 'interact', hotspotId: door.id }];
    }
    for (const h of level.hotspots) {
      let next: SolveState | null = null;
      let action: SolveAction | null = null;
      if (h.id === level.doorId) continue;
      if (h.kind === 'switch') {
        if (s.switchSolved) continue;
        if (level.switchOrder[s.switchProgress.length] !== h.id) continue;
        if (!conditionMet(h.requires, flags, items)) continue;
        next = cloneState(s);
        next.switchProgress.push(h.id);
        if (next.switchProgress.length === level.switchOrder.length) {
          next.switchSolved = true;
          applySolveEffect(next, level.switchReward);
        }
        action = { type: 'interact', hotspotId: h.id };
      } else if (h.kind === 'dial') {
        if (s.dialSolved || h.id !== level.dialId) continue;
        if (!conditionMet(h.requires, flags, items)) continue;
        next = cloneState(s);
        next.dialSolved = true;
        applySolveEffect(next, h.grants);
        action = { type: 'dial', hotspotId: h.id, code: level.code };
      } else if (h.kind === 'clue') {
        if (s.examined.includes(h.id)) continue;
        if (!conditionMet(h.requires, flags, items)) continue;
        next = cloneState(s);
        next.examined.push(h.id);
        applySolveEffect(next, h.grants);
        action = { type: 'interact', hotspotId: h.id };
      } else if (h.kind === 'pickup') {
        if (s.collected.includes(h.id)) continue;
        if (!conditionMet(h.requires, flags, items)) continue;
        next = cloneState(s);
        next.collected.push(h.id);
        applySolveEffect(next, h.grants);
        action = { type: 'interact', hotspotId: h.id };
      } else if (h.kind === 'use') {
        if (s.used.includes(h.id)) continue;
        if (!conditionMet(h.requires, flags, items)) continue;
        next = cloneState(s);
        next.used.push(h.id);
        applySolveEffect(next, h.grants);
        action = { type: 'interact', hotspotId: h.id };
      }
      if (!next || !action) continue;
      const key = stateKey(level, next);
      if (visited.has(key)) continue;
      visited.add(key);
      if (visited.size > maxVisited) return null;
      queue.push({ state: next, path: [...node.path, action] });
    }
  }
  return null;
}

/** 从零状态求解整关（含开门动作）。 */
export function solveLevel(level: LevelDef): SolveAction[] | null {
  return solveState(level, emptySolveState());
}

/** 求解器结果里最后一步是否是开门（用于校验）。 */
export function solutionEscapes(level: LevelDef, actions: readonly SolveAction[]): boolean {
  const last = actions[actions.length - 1];
  return !!last && last.type === 'interact' && last.hotspotId === level.doorId;
}

/** 从关卡 id 查定义后求解（便捷包装）。 */
export function solveLevelById(id: string): SolveAction[] | null {
  const l = getLevel(id);
  return l ? solveLevel(l) : null;
}

/** 校验关卡定义的静态一致性 + 可解性。 */
export function validateLevel(level: LevelDef): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  if (!/^\d{3}$/.test(level.code)) problems.push(`${level.id}: code must be exactly 3 digits, got "${level.code}"`);
  const ids = new Set<string>();
  for (const h of level.hotspots) {
    if (ids.has(h.id)) problems.push(`${level.id}: duplicate hotspot id "${h.id}"`);
    ids.add(h.id);
  }
  if (!ids.has(level.doorId)) problems.push(`${level.id}: door id "${level.doorId}" not found`);
  else if (level.hotspots.find((h) => h.id === level.doorId)?.kind !== 'door') problems.push(`${level.id}: door "${level.doorId}" must be kind=door`);
  if (!ids.has(level.dialId)) problems.push(`${level.id}: dial id "${level.dialId}" not found`);
  else if (level.hotspots.find((h) => h.id === level.dialId)?.kind !== 'dial') problems.push(`${level.id}: dial "${level.dialId}" must be kind=dial`);
  if (level.switchOrder.length === 0) problems.push(`${level.id}: switchOrder is empty`);
  if (new Set(level.switchOrder).size !== level.switchOrder.length) problems.push(`${level.id}: switchOrder contains duplicates`);
  for (const sid of level.switchOrder) {
    const sw = level.hotspots.find((h) => h.id === sid);
    if (!sw) problems.push(`${level.id}: switch "${sid}" not found`);
    else if (sw.kind !== 'switch') problems.push(`${level.id}: "${sid}" must be kind=switch`);
  }
  const clueIds = Object.keys(level.clueDigits);
  const usedDigits = new Set<number>();
  for (const cid of clueIds) {
    const h = level.hotspots.find((x) => x.id === cid);
    if (!h) problems.push(`${level.id}: clueDigits references missing hotspot "${cid}"`);
    else if (h.kind !== 'clue') problems.push(`${level.id}: clueDigits "${cid}" must be kind=clue`);
    const d = level.clueDigits[cid]!;
    if (![0, 1, 2].includes(d)) problems.push(`${level.id}: clueDigits["${cid}"] must be 0|1|2`);
    usedDigits.add(d);
  }
  for (const h of level.hotspots) {
    if (h.kind === 'clue' && !(h.id in level.clueDigits)) problems.push(`${level.id}: clue hotspot "${h.id}" is missing from clueDigits`);
  }
  if (usedDigits.size !== 3 || !usedDigits.has(0) || !usedDigits.has(1) || !usedDigits.has(2)) problems.push(`${level.id}: clueDigits must cover digit positions 0,1,2`);
  if (level.targetSeconds[0] >= level.targetSeconds[1]) problems.push(`${level.id}: targetSeconds must be [3star < 2star]`);
  const sol = solveLevel(level);
  if (!sol) problems.push(`${level.id}: unsolvable (BFS found no escape sequence)`);
  else if (!solutionEscapes(level, sol)) problems.push(`${level.id}: solution does not end with door`);
  return { ok: problems.length === 0, problems };
}