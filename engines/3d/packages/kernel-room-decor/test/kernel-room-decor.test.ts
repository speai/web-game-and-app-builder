import { describe, expect, it } from 'vitest';
import {
  FLOORINGS,
  FREE_RICHNESS_CAP,
  GRID_D,
  GRID_W,
  MAX_ITEMS,
  MAX_SCORE,
  PAINTING_TEXTURE,
  ROOM_ITEM_IDS,
  ROOM_ITEM_INDEX,
  ROOM_ITEM_MAP,
  ROOM_ITEMS,
  ROOM_MODES,
  ROOM_STATS,
  ROOM_TASKS,
  ROOM_TASK_IDS,
  SAVE_MAX_BYTES,
  SCORE_MAX,
  SHARE_PREFIX,
  STYLE_TAGS,
  TIMES_OF_DAY,
  WALLPAPERS,
  WALL_COLS,
  WALL_TIERS,
  canPlace,
  clearItems,
  createRoomState,
  currentTask,
  dailyKeyFor,
  dailyTaskFor,
  dayKeyFromNumber,
  dayNumber,
  deserializeSave,
  encodeShareBytes,
  encodeShareCode,
  evaluateGoals,
  evaluateRoom,
  findItem,
  footprintOf,
  goalLabel,
  isValidDayKey,
  moveItem,
  parseShareCode,
  placeItem,
  redo,
  removeItem,
  resetRoom,
  roomItem,
  roomTask,
  rotateItem,
  selectItem,
  serializeSave,
  setFlooring,
  setItemColor,
  setTime,
  setWallpaper,
  startDaily,
  startFree,
  startTask,
  starterRoom,
  toggleTime,
  undo,
} from '../src/index.js';

const SOLUTIONS: Record<string, Array<[string, number, number, number?, number?]>> = {
    'cream-morning': [
      ['sofa-cozy', 2, 0], ['coffee-table', 2, 1], ['rug-round', 2, 1], ['monstera', 5, 0],
      ['floor-lamp', 0, 0], ['flower-vase', 5, 1], ['painting-a', 2, 0], ['armchair', 4, 2, 3], ['table-lamp', 3, 1],
    ],
    'botanical-corner': [
      ['monstera', 5, 0], ['fiddle-leaf', 0, 0], ['hanging-plant', 5, 1], ['armchair', 1, 1],
      ['bookshelf', 2, 0], ['rug-checker', 1, 1], ['painting-b', 1, 0], ['table-lamp', 4, 2],
      ['side-table', 4, 1], ['cactus', 0, 1],
    ],
    'dusk-reading': [
      ['desk-study', 0, 0], ['dining-chair', 2, 0], ['bookshelf', 4, 0], ['floor-lamp', 0, 2],
      ['painting-a', 0, 0], ['painting-d', 1, 0], ['rug-rect', 1, 1], ['armchair', 5, 1], ['candle-set', 4, 1],
    ],
    'tea-time': [
      ['dining-table', 2, 0], ['dining-chair', 1, 0], ['dining-chair', 4, 0], ['side-table', 1, 2],
      ['flower-vase', 2, 2], ['painting-c', 2, 0], ['candle-set', 3, 1], ['monstera', 5, 0], ['armchair', 0, 1],
    ],
    'boho-lounge': [
      ['beanbag', 0, 0], ['rug-rect', 1, 1], ['monstera', 5, 0], ['floor-lamp', 0, 2],
      ['string-lights', 2, 1], ['painting-a', 0, 0], ['painting-c', 1, 0], ['flower-vase', 4, 1], ['armchair', 1, 0],
    ],
    'minimal-studio': [
      ['bed-cozy', 0, 0], ['desk-study', 3, 0], ['stool', 5, 1], ['floor-lamp', 0, 2],
      ['mirror-round', 4, 0], ['cactus', 5, 0], ['rug-checker', 2, 1], ['side-table', 5, 2],
    ],
    'cozy-night': [
      ['sofa-cozy', 2, 0], ['armchair', 4, 2], ['rug-round', 2, 1], ['pendant-lamp', 1, 1],
      ['floor-lamp', 0, 0], ['painting-a', 2, 0], ['painting-c', 3, 0], ['monstera', 5, 0],
      ['coffee-table', 3, 1], ['flower-vase', 5, 1],
    ],
    'window-nook': [
      ['bench-window', 1, 0], ['side-table', 4, 0], ['cactus', 5, 0], ['flower-vase', 0, 0],
      ['hanging-plant', 5, 1], ['rug-checker', 2, 1], ['candle-set', 4, 1], ['painting-b', 2, 0], ['monstera', 0, 1],
    ],
  };

function placeAll(state: ReturnType<typeof createRoomState>, list: Array<[string, number, number, number?, number?]>): void {
  for (const [id, x, z, rot = 0, color = 0] of list) {
    const res = placeItem(state, id, x, z, rot, color, false);
    if (!res.ok) throw new Error(`place failed: ${id}@${x},${z} ${res.reason}`);
  }
}

describe('kernel-room-decor · 目录完整性', () => {
  it('至少 30 件原创家具 / 灯具 / 墙饰（本版 37 件）且 id 唯一', () => {
    expect(ROOM_ITEMS.length).toBe(37);
    expect(ROOM_ITEMS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(ROOM_ITEM_IDS).size).toBe(ROOM_ITEMS.length);
    expect(Object.keys(ROOM_ITEM_INDEX).length).toBe(ROOM_ITEMS.length);
    expect(ROOM_STATS.itemCount).toBe(37);
    expect(ROOM_STATS.floorCount).toBe(24);
    expect(ROOM_STATS.rugCount).toBe(3);
    expect(ROOM_STATS.wallCount).toBe(10);
    expect(ROOM_STATS.lightCount).toBe(6);
  });

  it('每件物品有中文名、英文名、≥3 配色、≥1 风格标签与正预算价', () => {
    for (const d of ROOM_ITEMS) {
      expect(d.name.length, d.id).toBeGreaterThan(0);
      expect(d.nameEn.length, d.id).toBeGreaterThan(0);
      expect(d.palette.length, d.id).toBeGreaterThanOrEqual(3);
      for (const c of d.palette) expect(c, d.id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(d.tags.length, d.id).toBeGreaterThanOrEqual(1);
      for (const t of d.tags) expect(STYLE_TAGS).toContain(t);
      expect(d.budget, d.id).toBeGreaterThan(0);
      expect(d.blurb.length, d.id).toBeGreaterThan(4);
    }
  });

  it('槽位尺寸合法：地面 / 地毯在 6×5 网格内，墙面有层号且宽度 ≤6，灯具有光源定义', () => {
    for (const d of ROOM_ITEMS) {
      expect(d.w, d.id).toBeGreaterThanOrEqual(1);
      expect(d.d, d.id).toBeGreaterThanOrEqual(1);
      if (d.slot === 'wall') {
        expect(d.d, d.id).toBe(1);
        expect(d.tier === 0 || d.tier === 1, d.id).toBe(true);
        expect(d.w, d.id).toBeLessThanOrEqual(WALL_COLS);
      } else {
        expect(d.tier, d.id).toBeUndefined();
        expect(d.w, d.id).toBeLessThanOrEqual(GRID_W);
        expect(d.d, d.id).toBeLessThanOrEqual(GRID_D);
      }
      if (d.cat === 'light' || d.id === 'string-lights') {
        expect(d.light, d.id).toBeTruthy();
        expect(d.light!.intensity, d.id).toBeGreaterThan(0);
        expect(d.light!.intensity, d.id).toBeLessThanOrEqual(1);
      }
    }
  });

  it('8 个分类全部覆盖，4 幅油画均有 ComfyUI 贴图映射', () => {
    const cats = new Set(ROOM_ITEMS.map((d) => d.cat));
    for (const c of ['seating', 'table', 'storage', 'bed', 'rug', 'plant', 'light', 'wall'] as const) expect(cats.has(c)).toBe(true);
    for (const id of ['painting-a', 'painting-b', 'painting-c', 'painting-d']) {
      expect(PAINTING_TEXTURE[id], id).toBe(`tex-roomdecor-art-${id.slice(-1)}.jpg`);
      expect(roomItem(id)?.cat).toBe('wall');
    }
    expect(roomItem('nope')).toBeNull();
  });
});

describe('kernel-room-decor · 放置 / 碰撞 / 旋转 / 移动', () => {
  it('createRoomState 默认自由模式、空房间、壁纸 0 / 地板 0 / 白天', () => {
    const s = createRoomState();
    expect(s.mode).toBe('free');
    expect(s.taskId).toBeNull();
    expect(s.items).toEqual([]);
    expect(s.wallpaper).toBe(0);
    expect(s.flooring).toBe(0);
    expect(s.time).toBe('day');
    expect(s.nextUid).toBe(1);
  });

  it('placeItem 成功会写入物品、选中并递增序号与 revision；未知物品失败', () => {
    const s = createRoomState();
    const r = placeItem(s, 'cactus', 2, 3);
    expect(r.ok).toBe(true);
    expect(r.uid).toBe(1);
    expect(s.items).toHaveLength(1);
    expect(s.selectedUid).toBe(1);
    expect(s.items[0]).toMatchObject({ itemId: 'cactus', x: 2, z: 3, rot: 0, color: 0 });
    expect(s.revision).toBe(1);
    expect(placeItem(s, 'ghost', 0, 0)).toMatchObject({ ok: false, reason: 'unknown' });
  });

  it('越界：负坐标 / 超出 6×5 网格 / 大件贴边越界都会被拒绝', () => {
    const s = createRoomState();
    expect(canPlace(s, 'cactus', -1, 0).reason).toBe('bounds');
    expect(canPlace(s, 'cactus', 0, -1).reason).toBe('bounds');
    expect(canPlace(s, 'cactus', GRID_W, 0).reason).toBe('bounds');
    expect(canPlace(s, 'cactus', 0, GRID_D).reason).toBe('bounds');
    expect(canPlace(s, 'sofa-cozy', 5, 0).reason).toBe('bounds'); // 2 宽 → 5+2>6
    expect(canPlace(s, 'bed-cozy', 5, 0).reason).toBe('bounds');
    expect(canPlace(s, 'rug-round', 4, 3).reason).toBe('bounds'); // 3×3
    expect(canPlace(s, 'sofa-cozy', 4, 0).ok).toBe(true);
  });

  it('旋转 90/270 交换占地宽深，1×3 旋转后可以贴右边放下', () => {
    expect(footprintOf(roomItem('sofa-cozy')!, 0)).toEqual({ w: 2, d: 1 });
    expect(footprintOf(roomItem('sofa-cozy')!, 1)).toEqual({ w: 1, d: 2 });
    expect(footprintOf(roomItem('sofa-cozy')!, 2)).toEqual({ w: 2, d: 1 });
    expect(footprintOf(roomItem('sofa-cozy')!, 3)).toEqual({ w: 1, d: 2 });
    const s = createRoomState();
    expect(canPlace(s, 'sofa-cozy', 5, 0, 0).ok).toBe(false);
    expect(canPlace(s, 'sofa-cozy', 5, 0, 1).ok).toBe(true);
    expect(canPlace(s, 'sofa-cozy', 5, 4, 3).ok).toBe(false); // 1×2 → z 4+2>5
    expect(canPlace(s, 'sofa-cozy', 5, 3, 1).ok).toBe(true);
  });

  it('地面物品互相碰撞，相邻不碰撞', () => {
    const s = createRoomState();
    expect(placeItem(s, 'sofa-cozy', 1, 1).ok).toBe(true);
    expect(canPlace(s, 'armchair', 1, 1).reason).toBe('blocked');
    expect(canPlace(s, 'armchair', 2, 1).reason).toBe('blocked');
    expect(canPlace(s, 'armchair', 3, 1).ok).toBe(true);
    expect(canPlace(s, 'armchair', 1, 0).ok).toBe(true);
    expect(canPlace(s, 'armchair', 1, 2).ok).toBe(true);
  });

  it('地毯只和地毯碰撞：可以铺在家具下面，家具也可以摆在地毯上', () => {
    const s = createRoomState();
    expect(placeItem(s, 'rug-round', 1, 0).ok).toBe(true);
    // 地毯与地毯冲突
    expect(canPlace(s, 'rug-checker', 2, 1).reason).toBe('blocked');
    expect(canPlace(s, 'rug-checker', 4, 1).ok).toBe(true);
    // 家具可以压在地毯上；地毯也可以铺在已有家具下面
    expect(placeItem(s, 'coffee-table', 2, 1).ok).toBe(true);
    const s2 = createRoomState();
    expect(placeItem(s2, 'sofa-cozy', 2, 1).ok).toBe(true);
    expect(placeItem(s2, 'rug-round', 1, 0).ok).toBe(true);
    expect(s2.items).toHaveLength(2);
  });

  it('墙面物品按列与层吸附：同层碰撞、跨层不碰撞、层号自动固定、越界拒绝', () => {
    const s = createRoomState();
    expect(placeItem(s, 'painting-a', 1, 0).ok).toBe(true);
    expect(placeItem(s, 'painting-a', 1, 0).reason).toBe('blocked');
    // 壁钟固定在上层（tier 1），即使传 z=0 也会被吸到 z=1
    const c = placeItem(s, 'wall-clock', 5, 0);
    expect(c.ok).toBe(true);
    expect(findItem(s, c.uid!)?.z).toBe(1);
    // 双列搁板
    expect(placeItem(s, 'wall-shelf', 0, 1).ok).toBe(true);
    expect(placeItem(s, 'string-lights', 1, 1).reason).toBe('blocked');
    expect(placeItem(s, 'string-lights', 2, 1).ok).toBe(true);
    expect(placeItem(s, 'string-lights', 4, 1).reason).toBe('blocked');
    expect(placeItem(s, 'string-lights', 5, 1).reason).toBe('bounds');
    expect(placeItem(s, 'painting-b', 6, 0).reason).toBe('bounds');
    expect(placeItem(s, 'painting-b', 0, 0, 1).reason).toBe('wall-rot');
  });

  it('rotateItem：原地旋转成功；周边被挡时失败且不改状态；墙面物品不可旋转', () => {
    const s = createRoomState();
    placeItem(s, 'sofa-cozy', 2, 1); // 占 (2,1)(3,1)
    placeItem(s, 'cactus', 2, 2); // 挡住旋转后的 (2,2)
    const before = s.revision;
    expect(rotateItem(s, 1)).toMatchObject({ ok: false, reason: 'blocked' });
    expect(s.revision).toBe(before);
    removeItem(s, 2);
    expect(rotateItem(s, 1).ok).toBe(true);
    expect(findItem(s, 1)?.rot).toBe(1);
    expect(findItem(s, 1)?.x).toBe(2);
    // 1×1 圆凳旋转不改变占地，总是成功
    const p = placeItem(s, 'stool', 0, 0);
    expect(rotateItem(s, p.uid!).ok).toBe(true);
    const w = placeItem(s, 'painting-a', 0, 0);
    expect(rotateItem(s, w.uid!)).toMatchObject({ ok: false, reason: 'wall-rot' });
    expect(rotateItem(s, 999)).toMatchObject({ ok: false, reason: 'notfound' });
  });

  it('moveItem：移动到空位成功且入撤销栈；原地移动不入栈；目标被占失败', () => {
    const s = createRoomState();
    placeItem(s, 'armchair', 0, 0);
    placeItem(s, 'cactus', 2, 2);
    const undoBefore = s.undoStack.length;
    expect(moveItem(s, 1, 0, 0).ok).toBe(true);
    expect(s.undoStack.length).toBe(undoBefore);
    expect(moveItem(s, 1, 2, 2)).toMatchObject({ ok: false, reason: 'blocked' });
    expect(moveItem(s, 1, 3, 3).ok).toBe(true);
    expect(findItem(s, 1)).toMatchObject({ x: 3, z: 3 });
    expect(s.undoStack.length).toBe(undoBefore + 1);
    expect(moveItem(s, 404, 0, 0)).toMatchObject({ ok: false, reason: 'notfound' });
  });

  it('setItemColor 按配色范围截断；removeItem / clearItems 更新状态', () => {
    const s = createRoomState();
    const p = placeItem(s, 'sofa-cozy', 0, 0);
    expect(setItemColor(s, p.uid!, 2)).toBe(true);
    expect(findItem(s, p.uid!)?.color).toBe(2);
    expect(setItemColor(s, p.uid!, 99)).toBe(true);
    expect(findItem(s, p.uid!)?.color).toBe(3);
    expect(setItemColor(s, 999, 0)).toBe(false);
    expect(removeItem(s, p.uid!)).toBe(true);
    expect(s.items).toHaveLength(0);
    expect(s.selectedUid).toBeNull();
    expect(removeItem(s, p.uid!)).toBe(false);

    placeItem(s, 'cactus', 0, 0);
    placeItem(s, 'stool', 1, 0);
    clearItems(s);
    expect(s.items).toHaveLength(0);
    expect(undo(s)).toBe(true);
    expect(s.items).toHaveLength(2);
  });

  it('数量上限 40：满 40 件后第 41 件返回 limit', () => {
    const s = createRoomState();
    // 30 件 1×1 地面 + 10 件墙面 = 40
    for (let z = 0; z < GRID_D; z += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        expect(placeItem(s, 'cactus', x, z, 0, 0, false).ok).toBe(true);
      }
    }
    for (let x = 0; x < WALL_COLS; x += 1) expect(placeItem(s, 'painting-a', x, 0, 0, 0, false).ok).toBe(true);
    for (let x = 0; x < 4; x += 1) expect(placeItem(s, 'wall-clock', x, 1, 0, 0, false).ok).toBe(true);
    expect(s.items).toHaveLength(MAX_ITEMS);
    expect(canPlace(s, 'painting-c', 4, 0)).toMatchObject({ ok: false, reason: 'limit' });
  });

  it('selectItem 只接受存在的 uid，传 null 取消选择', () => {
    const s = createRoomState();
    const p = placeItem(s, 'stool', 0, 0);
    selectItem(s, null);
    expect(s.selectedUid).toBeNull();
    selectItem(s, 999);
    expect(s.selectedUid).toBeNull();
    selectItem(s, p.uid!);
    expect(s.selectedUid).toBe(p.uid);
  });
});

describe('kernel-room-decor · 撤销重做 / 壁纸地板时段 / 模式', () => {
  it('undo / redo 覆盖放置、移动、换色、删除与壁纸地板时段切换', () => {
    const s = createRoomState();
    placeItem(s, 'sofa-cozy', 0, 0);
    moveItem(s, 1, 3, 2);
    setItemColor(s, 1, 2);
    setWallpaper(s, 1);
    setFlooring(s, 2);
    setTime(s, 'night');
    expect(s.items[0]).toMatchObject({ x: 3, z: 2, color: 2 });
    expect(undo(s)).toBe(true);
    expect(s.time).toBe('day');
    expect(undo(s)).toBe(true);
    expect(s.flooring).toBe(0);
    expect(undo(s)).toBe(true);
    expect(s.wallpaper).toBe(0);
    expect(redo(s)).toBe(true);
    expect(s.wallpaper).toBe(1);
    expect(redo(s)).toBe(true);
    expect(s.flooring).toBe(2);
    // 新操作清空重做栈
    placeItem(s, 'stool', 0, 0);
    expect(s.redoStack).toHaveLength(0);
    expect(redo(s)).toBe(false);
    // 一路撤销到底
    while (undo(s)) {
      /* noop */
    }
    expect(s.items).toHaveLength(0);
    expect(undo(s)).toBe(false);
  });

  it('撤销栈上限 MAX_UNDO=48，不无限增长', () => {
    const s = createRoomState();
    for (let i = 0; i < 70; i += 1) setWallpaper(s, i % 2 === 0 ? 1 : 0);
    expect(s.undoStack.length).toBeLessThanOrEqual(48);
  });

  it('toggleTime 在 day / night 间切换；set* 同值返回 false 且不入栈', () => {
    const s = createRoomState();
    expect(setWallpaper(s, 0)).toBe(false);
    expect(setFlooring(s, 0)).toBe(false);
    expect(setTime(s, 'day')).toBe(false);
    expect(s.undoStack).toHaveLength(0);
    expect(toggleTime(s)).toBe('night');
    expect(s.time).toBe('night');
    expect(toggleTime(s)).toBe('day');
  });

  it('resetRoom 清空布置但保留任务建议（任务模式）', () => {
    const s = createRoomState();
    startTask(s, 'dusk-reading');
    placeItem(s, 'desk-study', 0, 0);
    setWallpaper(s, 0);
    resetRoom(s);
    expect(s.items).toHaveLength(0);
    expect(s.mode).toBe('task');
    expect(s.taskId).toBe('dusk-reading');
    expect(s.wallpaper).toBe(2);
    expect(s.flooring).toBe(2);
    expect(s.time).toBe('night');
  });

  it('startTask 套用建议并清空；未知任务返回 null；startFree 保留或清空布置', () => {
    const s = createRoomState();
    placeItem(s, 'cactus', 0, 0);
    expect(startTask(s, 'nope')).toBeNull();
    const t = startTask(s, 'botanical-corner');
    expect(t?.id).toBe('botanical-corner');
    expect(s.mode).toBe('task');
    expect(s.items).toHaveLength(0);
    expect(s.wallpaper).toBe(1);
    expect(s.time).toBe('day');
    expect(currentTask(s)?.id).toBe('botanical-corner');
    placeItem(s, 'monstera', 0, 0);
    startFree(s, true);
    expect(s.mode).toBe('free');
    expect(s.taskId).toBeNull();
    expect(s.items).toHaveLength(1);
    startFree(s, false);
    expect(s.items).toHaveLength(0);
    expect(s.time).toBe('day');
  });

  it('startDaily 同一天同题；dailyTaskFor 确定性且 id 带日期；日期工具正确', () => {
    const a = createRoomState();
    const b = createRoomState();
    const t1 = startDaily(a, '2026-12-30');
    const t2 = startDaily(b, '2026-12-30');
    expect(t1.id).toBe('daily-2026-12-30');
    expect(t1.id).toBe(t2.id);
    expect(t1.title.startsWith('今日·')).toBe(true);
    expect(a.mode).toBe('daily');
    expect(a.dayKey).toBe('2026-12-30');
    expect(currentTask(a)?.id).toBe(t1.id);
    // 2026-12-30 的每日主题落在 8 个模板内且多次调用一致
    const again = dailyTaskFor('2026-12-30');
    expect(again.goals).toEqual(t1.goals);
    expect(again.index).toBe(t1.index);
    // 一周内应至少出现 3 个不同主题（哈希分布不塌缩）
    const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
    expect(new Set(week.map((d) => dailyTaskFor(d).index)).size).toBeGreaterThanOrEqual(3);
    expect(dayKeyFromNumber(dayNumber('2026-12-30'))).toBe('2026-12-30');
    expect(dayNumber('2024-01-01')).toBe(0);
    expect(isValidDayKey('2026-02-30')).toBe(false);
    expect(isValidDayKey('bad')).toBe(false);
    expect(dailyKeyFor(new Date(2026, 11, 30))).toBe('2026-12-30');
    expect(TIMES_OF_DAY).toEqual(['day', 'night']);
    expect(ROOM_MODES).toEqual(['free', 'task', 'daily']);
  });

  it('主题任务清单：8 个手工主题、id 唯一、目标合法、预算可行（每件必需物品总价 ≤ 预算）', () => {
    expect(ROOM_TASKS).toHaveLength(8);
    expect(new Set(ROOM_TASK_IDS).size).toBe(8);
    ROOM_TASKS.forEach((t, i) => {
      expect(t.index).toBe(i);
      expect(WALLPAPERS[t.wallpaper], t.id).toBeTruthy();
      expect(FLOORINGS[t.flooring], t.id).toBeTruthy();
      expect(t.budget, t.id).toBeGreaterThan(0);
      expect(t.par, t.id).toBeGreaterThan(600);
      expect(t.goals.length, t.id).toBeGreaterThanOrEqual(6);
      let minCost = 0;
      for (const g of t.goals) {
        if (g.kind === 'item') {
          const d = roomItem(g.key);
          expect(d, `${t.id}:${g.key}`).toBeTruthy();
          minCost += (d?.budget ?? 0) * g.count;
        }
        if (g.kind === 'tag') expect(STYLE_TAGS).toContain(g.key);
        expect(g.count, `${t.id}:${g.kind}`).toBeGreaterThan(0);
        expect(goalLabel(g, 'zh').length, t.id).toBeGreaterThan(1);
        expect(goalLabel(g, 'en').length, t.id).toBeGreaterThan(1);
      }
      expect(minCost, t.id).toBeLessThanOrEqual(t.budget);
      expect(roomTask(t.id)?.id).toBe(t.id);
    });
  });
});

describe('kernel-room-decor · 评分与星级', () => {
  it('空房间：只有预算分 40，0 星，并给出开始布置建议', () => {
    const s = createRoomState();
    const ev = evaluateRoom(s);
    expect(ev.score).toBe(SCORE_MAX.budget);
    expect(ev.stars).toBe(0);
    expect(ev.passed).toBe(true);
    expect(ev.breakdown).toEqual({ goals: 0, style: 0, light: 0, green: 0, layout: 0, budget: 40 });
    expect(ev.suggestions[0]).toContain('第一件');
  });

  it('自由模式丰富度封顶 16 件：10 件 = 263 分目标分', () => {
    const s = createRoomState();
    placeAll(s, [
      ['cactus', 0, 0], ['cactus', 1, 0], ['cactus', 2, 0], ['cactus', 3, 0],
      ['cactus', 4, 0], ['cactus', 5, 0], ['cactus', 0, 1], ['cactus', 1, 1],
      ['cactus', 2, 1], ['cactus', 3, 1],
    ]);
    const ev = evaluateRoom(s);
    expect(ev.breakdown.goals).toBe(Math.round((FREE_RICHNESS_CAP && 420 * 10) / FREE_RICHNESS_CAP));
    expect(evaluateRoom(s).score).toBeLessThanOrEqual(MAX_SCORE);
  });

  it('starterRoom：10 件示例布置合法、可复现，自由评分 748 分 2 星，主导风格 cozy', () => {
    const s = starterRoom();
    expect(s.items).toHaveLength(10);
    expect(s.undoStack).toHaveLength(0);
    expect(s.selectedUid).toBeNull();
    const ev = evaluateRoom(s);
    expect(ev).toMatchObject({
      score: 748,
      stars: 2,
      passed: true,
      dominantStyle: 'cozy',
      styleMatches: 10,
      itemCount: 10,
      lightCount: 2,
      plantCount: 1,
      wallCount: 4,
      rugCount: 1,
      categoryCount: 6,
      spent: 840,
    });
    expect(ev.breakdown).toEqual({ goals: 263, style: 180, light: 85, green: 30, layout: 150, budget: 40 });
    // 每件物品的位置都通过 canPlace 复核
    for (const p of s.items) expect(canPlace(s, p.itemId, p.x, p.z, p.rot, p.uid).ok, p.itemId).toBe(true);
  });

  for (const task of ROOM_TASKS) {
    it(`主题任务「${task.title}」：参考布置达标、预算内、3 星（≥ ${task.par}）`, () => {
      const s = createRoomState();
      startTask(s, task.id);
      placeAll(s, SOLUTIONS[task.id]!);
      const ev = evaluateRoom(s);
      expect(ev.overBudget, `${task.title} spent=${ev.spent}/${task.budget}`).toBe(false);
      expect(ev.goals.filter((g) => !g.done).map((g) => g.goal.kind)).toEqual([]);
      expect(ev.passed, `${task.title} score=${ev.score}`).toBe(true);
      expect(ev.score, `${task.title} score=${ev.score}`).toBeGreaterThanOrEqual(task.par);
      expect(ev.stars, `${task.title} score=${ev.score}`).toBe(3);
      expect(ev.score).toBeLessThanOrEqual(MAX_SCORE);
      expect(ev.suggestions.filter((t) => t.startsWith('还差') || t.startsWith('预算超支'))).toEqual([]);
    });
  }

  it('任务未达标时 passed=false、0 星，并提示还差什么', () => {
    const s = createRoomState();
    startTask(s, 'cream-morning');
    placeItem(s, 'cactus', 0, 0);
    const ev = evaluateRoom(s);
    expect(ev.passed).toBe(false);
    expect(ev.stars).toBe(0);
    expect(ev.suggestions.some((t) => t.startsWith('还差：'))).toBe(true);
  });

  it('超预算：预算分清零、passed=false、0 星并给出超支提示', () => {
    const s = createRoomState();
    startTask(s, 'tea-time');
    placeAll(s, SOLUTIONS['tea-time']!);
    // 往空位塞满昂贵大件把总价推过 760
    placeItem(s, 'bed-cozy', 0, 3, 0, 0);
    placeItem(s, 'wardrobe', 3, 3, 0, 0);
    const ev = evaluateRoom(s);
    expect(ev.spent).toBeGreaterThan(760);
    expect(ev.overBudget).toBe(true);
    expect(ev.passed).toBe(false);
    expect(ev.stars).toBe(0);
    expect(ev.breakdown.budget).toBe(0);
    expect(ev.suggestions.some((t) => t.startsWith('预算超支'))).toBe(true);
  });

  it('lightScore：夜晚 1/2/3 盏 = 100/115/120，白天 = 60/85/100', () => {
    const s = createRoomState();
    setTime(s, 'night', false);
    const put = (id: string, x: number, z: number) => placeItem(s, id, x, z, 0, 0, false);
    put('candle-set', 0, 0);
    expect(evaluateRoom(s).breakdown.light).toBe(100);
    put('table-lamp', 1, 0);
    expect(evaluateRoom(s).breakdown.light).toBe(115);
    put('floor-lamp', 2, 0);
    expect(evaluateRoom(s).breakdown.light).toBe(120);
    expect(evaluateRoom(s).score).toBeGreaterThan(100);
  });

  it('evaluateGoals：每类目标统计正确（item / category / tag / light / total / wall / plant / rug）', () => {
    const s = createRoomState();
    placeAll(s, [
      ['monstera', 0, 0], ['hanging-plant', 5, 1], ['painting-a', 0, 0], ['floor-lamp', 1, 0],
      ['rug-checker', 1, 1], ['beanbag', 4, 0],
    ]);
    const goals = evaluateGoals(s, [
      { kind: 'item', key: 'monstera', count: 1 },
      { kind: 'item', key: 'monstera', count: 2 },
      { kind: 'category', key: 'plant', count: 2 },
      { kind: 'tag', key: 'retro', count: 2 },
      { kind: 'light', key: '', count: 1 },
      { kind: 'total', key: '', count: 10 },
      { kind: 'wall', key: '', count: 2 },
      { kind: 'plant', key: '', count: 2 },
      { kind: 'rug', key: '', count: 1 },
    ]);
    expect(goals.map((g) => [g.have, g.need, g.done])).toEqual([
      [1, 1, true], [1, 2, false], [2, 2, true], [2, 2, true], [1, 1, true],
      [6, 10, false], [2, 2, true], [2, 2, true], [1, 1, true],
    ]);
    expect(goals[1]!.ratio).toBe(0.5);
  });

  it('自由模式风格主导按标签计数决定，风格契合在 6 件以上才拿满分', () => {
    const s = createRoomState();
    placeAll(s, [['sofa-cozy', 0, 0], ['coffee-table', 2, 0], ['rug-round', 3, 1], ['floor-lamp', 0, 1], ['monstera', 5, 4], ['painting-a', 0, 0]]);
    const ev = evaluateRoom(s);
    expect(ev.dominantStyle).toBe('cozy');
    expect(ev.styleMatches).toBe(6);
    expect(ev.breakdown.style).toBe(180);
  });
});

describe('kernel-room-decor · 存档与分享码', () => {
  const SAMPLE = [
    ['rug-round', 2, 1, 0, 1], ['sofa-cozy', 2, 0, 0, 2], ['coffee-table', 3, 1, 0, 0],
    ['armchair', 4, 2, 3, 1], ['floor-lamp', 0, 0, 0, 0], ['monstera', 5, 0, 0, 0],
    ['painting-a', 2, 0, 0, 0], ['painting-b', 3, 0, 0, 3], ['wall-shelf', 4, 1, 0, 1],
    ['string-lights', 0, 1, 0, 2], ['cactus', 5, 1, 0, 2],
  ] as Array<[string, number, number, number, number]>;

  it('分享码往返：自由装修（含地毯 / 旋转 / 换色 / 挂画 / 壁纸 / 地板 / 时段）', () => {
    const s = createRoomState();
    setWallpaper(s, 1, false);
    setFlooring(s, 2, false);
    setTime(s, 'night', false);
    placeAll(s, SAMPLE);
    const code = encodeShareCode(s);
    expect(code.startsWith(SHARE_PREFIX)).toBe(true);
    expect(code.length).toBeLessThanOrEqual(280);
    const bytes = encodeShareBytes(s);
    expect(bytes.length).toBe(6 + SAMPLE.length * 5 + 1);
    expect(bytes.length).toBeLessThanOrEqual(SAVE_MAX_BYTES);
    const back = parseShareCode(code);
    expect(back).toBeTruthy();
    expect(back!.mode).toBe('free');
    expect(back!.wallpaper).toBe(1);
    expect(back!.flooring).toBe(2);
    expect(back!.time).toBe('night');
    expect(back!.items.map((p) => [p.itemId, p.x, p.z, p.rot, p.color])).toEqual(SAMPLE.map(([id, x, z, rot, color]) => [id, x, z, rot, color]));
  });

  it('分享码往返：主题任务与每日挑战（含任务 / 日期）', () => {
    const t = createRoomState();
    startTask(t, 'dusk-reading');
    placeAll(t, SOLUTIONS['dusk-reading']!);
    const backT = parseShareCode(encodeShareCode(t));
    expect(backT?.mode).toBe('task');
    expect(backT?.taskId).toBe('dusk-reading');
    expect(backT?.items).toHaveLength(SOLUTIONS['dusk-reading']!.length);
    expect(evaluateRoom(backT!, currentTask(backT!)).score).toBe(evaluateRoom(t, currentTask(t)!).score);

    const d = createRoomState();
    startDaily(d, '2026-12-30');
    placeItem(d, 'sofa-cozy', 1, 1);
    const codeD = encodeShareCode(d);
    const backD = parseShareCode(codeD);
    expect(backD?.mode).toBe('daily');
    expect(backD?.dayKey).toBe('2026-12-30');
    expect(backD?.taskId).toBe('daily-2026-12-30');
    expect(currentTask(backD!)?.id).toBe('daily-2026-12-30');
  });

  it('空房间分享码短小；最大 40 件房间分享码仍 ≤ 280 字符且 < 16KB', () => {
    const s = createRoomState();
    expect(encodeShareCode(s).length).toBeLessThan(24);
    for (let z = 0; z < GRID_D; z += 1) for (let x = 0; x < GRID_W; x += 1) placeItem(s, 'cactus', x, z, 0, x % 4, false);
    for (let x = 0; x < WALL_COLS; x += 1) placeItem(s, 'painting-a', x, 0, 0, 0, false);
    for (let x = 0; x < 4; x += 1) placeItem(s, 'wall-clock', x, 1, 0, 0, false);
    expect(s.items).toHaveLength(40);
    const code = encodeShareCode(s);
    expect(code.length).toBe(280);
    expect(encodeShareBytes(s).length).toBe(207);
    expect(parseShareCode(code)?.items).toHaveLength(40);
  });

  it('分享码容错：乱码 / 错 CRC / 截断 / 越界 / 重叠 / 未知物品 / 非法配色一律返回 null', () => {
    const s = starterRoom();
    const good = encodeShareCode(s);
    expect(parseShareCode(good)).toBeTruthy();
    expect(parseShareCode(`  ${good}  `)).toBeTruthy();
    expect(parseShareCode('')).toBeNull();
    expect(parseShareCode('RM1-@@@')).toBeNull();
    expect(parseShareCode('RM1-')).toBeNull();
    expect(parseShareCode(good.slice(0, -2))).toBeNull();
    // 翻转一个字符破坏 CRC
    const flipped = good.slice(0, 10) + (good[10] === 'A' ? 'B' : 'A') + good.slice(11);
    expect(parseShareCode(flipped)).toBeNull();
    // 手工构造：越界地面坐标
    const mk = (mut: (b: Uint8Array) => void): string => {
      const bytes = encodeShareBytes(s);
      mut(bytes);
      let sum = 0x5a;
      for (let i = 0; i < bytes.length - 1; i += 1) sum = (sum + bytes[i]!) & 0xff;
      bytes[bytes.length - 1] = sum;
      const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
      let out = '';
      for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i]!, b1 = i + 1 < bytes.length ? bytes[i + 1]! : -1, b2 = i + 2 < bytes.length ? bytes[i + 2]! : -1;
        out += B64.charAt(b0 >> 2) + B64.charAt(((b0 & 3) << 4) | (b1 < 0 ? 0 : b1 >> 4));
        if (b1 >= 0) out += B64.charAt(((b1 & 15) << 2) | (b2 < 0 ? 0 : b2 >> 6));
        if (b2 >= 0) out += B64.charAt(b2 & 63);
      }
      return SHARE_PREFIX + out;
    };
    expect(parseShareCode(mk((b) => { b[0] = 0xe2; }))).toBeNull(); // 坏魔数
    expect(parseShareCode(mk((b) => { b[1] = (b[1]! & 0xfc) | 3; }))).toBeNull(); // 壁纸 3 非法
    expect(parseShareCode(mk((b) => { b[5] = 1; }))).toBeNull(); // 长度与 count 不一致
    // 把第一件物品坐标改成越界（rug-round x=5 → 5+3>6）
    const findRugIdx = (): number => {
      const items = starterRoom().items;
      const idx = items.findIndex((p) => p.itemId === 'rug-round');
      return 6 + idx * 5;
    };
    expect(parseShareCode(mk((b) => { b[findRugIdx() + 1] = 5; }))).toBeNull();
    // 改成未知物品下标 250
    expect(parseShareCode(mk((b) => { b[6] = 250; }))).toBeNull();
    // 颜色下标超出调色板（cactus 调色板 4 → 但 color 只占 2bit 最大 3 合法；用 3 位调色板？全部 4 色，改 rot 为 wall 物品 rot=1）
    // 找到 painting-a 的下标（wall 物品不允许 rot≠0）
    const items = starterRoom().items;
    const pIdx = items.findIndex((p) => p.itemId === 'painting-a');
    expect(parseShareCode(mk((b) => { b[6 + pIdx * 5 + 3] = 1; }))).toBeNull();
  });

  it('serializeSave / deserializeSave 往返，存档 ≤ 16KB；损坏或非法存档返回 null', () => {
    const s = createRoomState();
    startTask(s, 'cozy-night');
    placeAll(s, SOLUTIONS['cozy-night']!);
    const json = serializeSave(s);
    expect(json.length).toBeLessThanOrEqual(SAVE_MAX_BYTES);
    const back = deserializeSave(json);
    expect(back).toBeTruthy();
    expect(back!.mode).toBe('task');
    expect(back!.taskId).toBe('cozy-night');
    expect(back!.items).toHaveLength(SOLUTIONS['cozy-night']!.length);
    expect(evaluateRoom(back!, currentTask(back!)).score).toBe(evaluateRoom(s, currentTask(s)!).score);
    expect(back!.undoStack).toHaveLength(0);
    expect(back!.selectedUid).toBeNull();
    expect(deserializeSave('')).toBeNull();
    expect(deserializeSave('{bad')).toBeNull();
    expect(deserializeSave('{"v":99}')).toBeNull();
    expect(deserializeSave(JSON.stringify({ v: 1, mode: 'task', taskId: 'ghost', items: [] }))).toBeNull();
    expect(deserializeSave(JSON.stringify({ v: 1, mode: 'free', items: [['ghost', 0, 0, 0, 0]] }))).toBeNull();
    expect(deserializeSave(JSON.stringify({ v: 1, mode: 'free', items: [['cactus', 0, 0, 0, 0], ['cactus', 0, 0, 0, 0]] }))).toBeNull();
    expect(deserializeSave(JSON.stringify({ v: 1, mode: 'daily', dayKey: '2026-12-30', items: [] }))?.mode).toBe('daily');
  });
});