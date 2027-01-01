// 旗舰 11 · 密室开门（Escape Room 3D）共享类型。
// 这里只放纯数据契约：不依赖 DOM / three / 平台层，Node 单测与浏览器内核共用同一份。

export type ThemeId = 'study' | 'lab' | 'cabin';
export type EscapeMode = 'story' | 'timed' | 'daily';
export type EscapePhase = 'menu' | 'playing' | 'escaped' | 'failed';
export type EndReason = 'escaped' | 'time' | 'quit';
export type HotspotKind = 'clue' | 'pickup' | 'use' | 'switch' | 'dial' | 'door';

export interface Condition {
  /** 必须已获得的旗帜（例如 saw-note / power-on / switches-done） */
  flags?: readonly string[];
  /** 必须持有的道具（不消耗） */
  items?: readonly string[];
  /** 必须尚未拥有的旗帜 */
  notFlags?: readonly string[];
}

export interface Effect {
  flags?: readonly string[];
  /** 线索 id（app 用 `clue.<id>.title` / `clue.<id>.text` 展示） */
  clue?: string;
  item?: string;
  /** 消耗道具（可同时要求多个道具，消耗其中一个） */
  consume?: string;
}

export interface HotspotDef {
  /** 必须与 Blender GLB 里 `HS_<id>__*` 对象前缀一致 */
  id: string;
  kind: HotspotKind;
  /** app 里的热点名称 i18n key */
  labelKey: string;
  requires?: Condition;
  grants?: Effect;
}

export interface LevelDef {
  id: string;
  theme: ThemeId;
  chapter: number;
  /** 3 位密码锁答案（三位数字，由三处线索各给出其中一位） */
  code: string;
  /** 三处机关的正确按压顺序（id 必须都是 kind='switch' 的热点） */
  switchOrder: readonly string[];
  /** 三处机关全部按对后发放的奖励 */
  switchReward: Effect;
  /** 密码盘热点 id（kind='dial'） */
  dialId: string;
  /** 出口门热点 id（kind='door'） */
  doorId: string;
  /** 三处线索各自揭示的密码位（clueId -> 0|1|2） */
  clueDigits: Readonly<Record<string, 0 | 1 | 2>>;
  /** 顺序提示里每个 switch id 的短标签 i18n key */
  hotspots: readonly HotspotDef[];
  /** [三星上限秒数, 二星上限秒数] */
  targetSeconds: readonly [number, number];
}

export interface EscapeResult {
  mode: EscapeMode;
  levelId: string;
  theme: ThemeId;
  escaped: boolean;
  reason: EndReason;
  elapsedMs: number;
  roomsCleared: number;
  score: number;
  stars: number;
  hintsUsed: number;
  wrongCodes: number;
  dateKey: string;
}

export type EscapeEvent =
  | { type: 'room-start'; levelId: string; theme: ThemeId }
  | { type: 'clue'; hotspotId: string; clue: string }
  | { type: 'item-picked'; hotspotId: string; item: string }
  | { type: 'item-used'; hotspotId: string; item: string }
  | { type: 'switch'; hotspotId: string; progress: number; total: number }
  | { type: 'switch-wrong'; hotspotId: string }
  | { type: 'switch-solved'; flags: string[] }
  | { type: 'dial-open'; hotspotId: string }
  | { type: 'code-ok'; hotspotId: string }
  | { type: 'code-wrong'; hotspotId: string }
  | { type: 'hint'; hotspotId: string; dial: boolean }
  | { type: 'door-locked'; hotspotId: string }
  | { type: 'blocked'; hotspotId: string; reason: 'requires' | 'done' | 'unknown' | 'not-in-level' | 'idle' }
  | {
      type: 'room-cleared';
      levelId: string;
      nextLevelId: string | null;
      scoreGain: number;
      stars: number;
      elapsedMs: number;
    }
  | { type: 'escaped'; result: EscapeResult }
  | { type: 'failed'; result: EscapeResult; reason: 'time' | 'quit' };

export interface StartEscapeOptions {
  mode: EscapeMode;
  /** story / daily 可显式指定关卡（调试、好友挑战）；timed 忽略 */
  levelId?: string;
  /** 每日谜题日期键 YYYY-MM-DD（缺省用本地当天；由调用方传入保证确定性） */
  dateKey?: string;
  /** timed 的房间顺序随机种子 */
  seed?: number;
  /** 限时逃脱总时长（秒，默认 90） */
  timedSeconds?: number;
  /** 每逃出一间房奖励时间（秒，默认 20） */
  bonusSeconds?: number;
  /** 卡关多久后出现提示（秒，默认 30） */
  hintDelaySeconds?: number;
}

export interface HintStatus {
  available: boolean;
  waitMs: number;
  hotspotId: string | null;
  dial: boolean;
}

export interface SolveAction {
  type: 'interact' | 'dial';
  hotspotId: string;
  code?: string;
}

export interface LevelValidation {
  ok: boolean;
  problems: string[];
}