// tilt-maze 中英双语词典（zh / en），以及数字、时间格式化工具。

import type { Lang } from './options.js';

type Dict = Record<string, string>;

const ZH: Dict = {
  'brand.title': '倾斜迷宫',
  'brand.sub': 'TILT MAZE',
  'brand.tagline': '倾斜棋盘 · 滚动玻璃弹珠 · 收集星星 · 抵达金环',

  'boot.loading': '正在唤醒迷宫…',
  'boot.assets': '正在加载资产',
  'boot.ready': '准备就绪',
  'error.webgl': '无法初始化 WebGL，请换用支持 WebGL2 的浏览器。',
  'error.boot': '启动失败：{msg}',

  'mode.campaign': '战役',
  'mode.daily': '每日挑战',
  'mode.time': '限时挑战',
  'mode.campaign.desc': '12 关 · 三主题 · 逐关解锁',
  'mode.daily.desc': '每天一张全新迷宫 · 固定种子',
  'mode.time.desc': '45 秒起步 · 过关加时 · 落坑扣时',

  'menu.play': '继续挑战',
  'menu.playNew': '开始战役',
  'menu.playSub': '第 {n} / {total} 关 · {name}',
  'menu.daily': '每日挑战',
  'menu.dailySub': '{date} · 今日最佳 {score}',
  'menu.dailySubNone': '{date} · 今日还未挑战',
  'menu.time': '限时挑战',
  'menu.timeSub': '最佳 {score} · 最高 {n} 关',
  'menu.levels': '关卡选择',
  'menu.howto': '玩法说明',
  'menu.settings': '设置',
  'menu.stars': '★ {n} / {total}',

  'theme.0': '苔庭',
  'theme.1': '黄铜工坊',
  'theme.2': '星象台',

  'hud.level': '第 {n} 关 · {name}',
  'hud.daily': '每日挑战 · {date}',
  'hud.time': '限时挑战 · 第 {n} 关',
  'hud.score': '分数',
  'hud.best': '最佳',
  'hud.timeLeft': '剩余',
  'hud.falls': '落坑',
  'hud.stars': '星星',
  'hud.flipperOpen': '桥面',
  'hud.flipperHole': '翻洞',

  'countdown.ready': '准备',
  'countdown.go': '开始！',

  'pause.title': '已暂停',
  'pause.resume': '继续游戏',
  'pause.restart': '重玩本关',
  'pause.menu': '返回主菜单',
  'pause.settings': '设置',
  'pause.howto': '玩法说明',

  'clear.title': '过关！',
  'clear.allTitle': '全部通关！',
  'clear.next': '下一关',
  'clear.retry': '再玩一次',
  'clear.menu': '主菜单',
  'clear.starsEarned': '本关星数',
  'clear.timeBonus': '用时奖励',
  'clear.time': '用时 {t}',
  'clear.par': '标准 {t}',
  'clear.finalLevel': '已抵达最终关 · 查看结算',

  'result.title': '挑战结束',
  'result.timeup': '时间到！',
  'result.allClear': '战役通关！',
  'result.newRecord': '新纪录！',
  'result.score': '总分',
  'result.best': '最佳',
  'result.cleared': '通过关卡',
  'result.stars': '收集星星',
  'result.falls': '落坑次数',
  'result.again': '再来一局',
  'result.menu': '返回主菜单',
  'result.nextDaily': '明日再来',

  'levels.title': '关卡选择',
  'levels.locked': '通关上一关后解锁',
  'levels.best': '最佳 {score}',
  'levels.none': '尚未通过',
  'levels.close': '关闭',

  'howto.title': '玩法说明',
  'howto.p1': '拖动摇杆（或键盘方向键 / WASD）倾斜棋盘，弹珠会顺着坡度滚动。屏幕右方 = 棋盘 +X，屏幕下方 = +Z。',
  'howto.p2': '收集星星（最多 3 颗）：1 颗 1 星，2 颗 2 星，3 颗 3 星。星星越多过关得分越高。',
  'howto.p3': '红色警示灯的深坑会吞噬弹珠：战役/每日落坑需重试本关；限时挑战落坑扣 4 秒并原地重生。',
  'howto.p4': '传送带会沿箭头方向持续加速弹珠；移动挡板沿轨道往返，撞上会被弹开。',
  'howto.p5': '翻板桥会按节拍开合：桥面发亮时可通行，翻落成洞时必须等待它翻回来。',
  'howto.p6': '把弹珠滚进发光的金色圆环即可过关；到达终点时剩余时间越多，用时奖励越高。',
  'howto.close': '知道了',

  'settings.title': '设置',
  'settings.quality': '画质',
  'quality.auto': '自动',
  'quality.ultra': '极致',
  'quality.high': '高',
  'quality.smooth': '流畅',
  'settings.scheme': '操控方式',
  'scheme.drag': '拖拽倾斜',
  'scheme.pad': '固定摇杆',
  'scheme.both': '拖拽 + 摇杆',
  'settings.haptics': '触感反馈',
  'settings.language': '语言',
  'settings.music': '音乐音量',
  'settings.sfx': '音效音量',
  'settings.mute': '静音',
  'settings.fullscreen': '全屏',
  'settings.on': '开',
  'settings.off': '关',
  'settings.close': '完成',
  'lang.zh': '中文',
  'lang.en': 'English',

  'hud.pause': '暂停',

  'toast.newRecord': '新纪录！',
  'toast.timeWarn': '剩余 10 秒！',
  'toast.timeUp': '时间到！',
  'toast.levelUnlocked': '已解锁下一关',
  'toast.fullscreenUnsupported': '当前环境不支持全屏',
  'toast.allClear': '12 关全部通关，太强了！',
  'toast.dailyDone': '今日挑战完成！',

  'announce.countdown': '倒计时 {n}',
  'announce.go': '开始！',
  'announce.paused': '已暂停',
  'announce.resumed': '继续游戏',
  'announce.star': '收集星星 {n} / {total}',
  'announce.fall': '落坑',
  'announce.levelClear': '过关！获得 {stars} 星，得分 {score}',
  'announce.allClear': '战役全部通关！总分 {score}',
  'announce.timeUp': '时间到！得分 {score}',
  'announce.newRecord': '新纪录！得分 {score}',
  'announce.gameover': '挑战结束，得分 {score}',
  'announce.dailyDone': '今日挑战完成，得分 {score}',
  'announce.theme': '进入主题：{name}',
};

const EN: Dict = {
  'brand.title': 'Tilt Maze',
  'brand.sub': 'TILT MAZE',
  'brand.tagline': 'Tilt the board · roll the glass marble · collect stars · reach the golden ring',

  'boot.loading': 'Waking the labyrinth…',
  'boot.assets': 'Loading assets',
  'boot.ready': 'Ready',
  'error.webgl': 'Unable to initialise WebGL. Please use a browser with WebGL2 support.',
  'error.boot': 'Boot failed: {msg}',

  'mode.campaign': 'Campaign',
  'mode.daily': 'Daily',
  'mode.time': 'Time Attack',
  'mode.campaign.desc': '12 levels · 3 themes · unlock as you go',
  'mode.daily.desc': 'A fresh maze every day · fixed seed',
  'mode.time.desc': '45s to start · +time per level · pits cost 4s',

  'menu.play': 'Continue',
  'menu.playNew': 'Start Campaign',
  'menu.playSub': 'Level {n} / {total} · {name}',
  'menu.daily': 'Daily Challenge',
  'menu.dailySub': '{date} · today best {score}',
  'menu.dailySubNone': '{date} · not played yet',
  'menu.time': 'Time Attack',
  'menu.timeSub': 'Best {score} · {n} levels',
  'menu.levels': 'Level Select',
  'menu.howto': 'How to Play',
  'menu.settings': 'Settings',
  'menu.stars': '★ {n} / {total}',

  'theme.0': 'Moss Garden',
  'theme.1': 'Brass Foundry',
  'theme.2': 'Orrery',

  'hud.level': 'Level {n} · {name}',
  'hud.daily': 'Daily · {date}',
  'hud.time': 'Time Attack · Level {n}',
  'hud.score': 'Score',
  'hud.best': 'Best',
  'hud.timeLeft': 'Left',
  'hud.falls': 'Falls',
  'hud.stars': 'Stars',
  'hud.flipperOpen': 'Bridge',
  'hud.flipperHole': 'Hole',

  'countdown.ready': 'Ready',
  'countdown.go': 'Go!',

  'pause.title': 'Paused',
  'pause.resume': 'Resume',
  'pause.restart': 'Restart Level',
  'pause.menu': 'Main Menu',
  'pause.settings': 'Settings',
  'pause.howto': 'How to Play',

  'clear.title': 'Level Clear!',
  'clear.allTitle': 'All Clear!',
  'clear.next': 'Next Level',
  'clear.retry': 'Play Again',
  'clear.menu': 'Main Menu',
  'clear.starsEarned': 'Stars earned',
  'clear.timeBonus': 'Time bonus',
  'clear.time': 'Time {t}',
  'clear.par': 'Par {t}',
  'clear.finalLevel': 'Final level reached · see results',

  'result.title': 'Run Over',
  'result.timeup': "Time's Up!",
  'result.allClear': 'Campaign Clear!',
  'result.newRecord': 'New Record!',
  'result.score': 'Score',
  'result.best': 'Best',
  'result.cleared': 'Levels Cleared',
  'result.stars': 'Stars Collected',
  'result.falls': 'Falls',
  'result.again': 'Play Again',
  'result.menu': 'Main Menu',
  'result.nextDaily': 'Come Back Tomorrow',

  'levels.title': 'Level Select',
  'levels.locked': 'Clear the previous level to unlock',
  'levels.best': 'Best {score}',
  'levels.none': 'Not cleared',
  'levels.close': 'Close',

  'howto.title': 'How to Play',
  'howto.p1': 'Drag to tilt (or use arrow keys / WASD). The marble rolls downhill. Screen right = board +X, screen down = +Z.',
  'howto.p2': 'Collect stars (up to 3): 1 star = 1★, 2 = 2★, 3 = 3★. More stars means a bigger clear score.',
  'howto.p3': 'Pits with red warning lights swallow the marble: in Campaign and Daily you retry the level; in Time Attack a fall costs 4s and respawns in place.',
  'howto.p4': 'Conveyors keep pushing along the arrow direction; moving barriers patrol their track and knock the marble back.',
  'howto.p5': 'Flipper bridges open and close on a rhythm: cross while the bridge glows, wait when it flips into a gap.',
  'howto.p6': 'Roll into the glowing golden ring to clear the level. More time left at the goal means a higher time bonus.',
  'howto.close': 'Got it',

  'settings.title': 'Settings',
  'settings.quality': 'Quality',
  'quality.auto': 'Auto',
  'quality.ultra': 'Ultra',
  'quality.high': 'High',
  'quality.smooth': 'Smooth',
  'settings.scheme': 'Controls',
  'scheme.drag': 'Drag tilt',
  'scheme.pad': 'Fixed pad',
  'scheme.both': 'Drag + Pad',
  'settings.haptics': 'Haptics',
  'settings.language': 'Language',
  'settings.music': 'Music',
  'settings.sfx': 'Sound FX',
  'settings.mute': 'Mute',
  'settings.fullscreen': 'Fullscreen',
  'settings.on': 'On',
  'settings.off': 'Off',
  'settings.close': 'Done',
  'lang.zh': '中文',
  'lang.en': 'English',

  'hud.pause': 'Pause',

  'toast.newRecord': 'New record!',
  'toast.timeWarn': '10 seconds left!',
  'toast.timeUp': "Time's up!",
  'toast.levelUnlocked': 'Next level unlocked',
  'toast.fullscreenUnsupported': 'Fullscreen is not supported here',
  'toast.allClear': 'All 12 levels cleared. Amazing!',
  'toast.dailyDone': 'Daily challenge complete!',

  'announce.countdown': 'Countdown {n}',
  'announce.go': 'Go!',
  'announce.paused': 'Paused',
  'announce.resumed': 'Resumed',
  'announce.star': 'Star {n} of {total}',
  'announce.fall': 'Fell into a pit',
  'announce.levelClear': 'Level clear! {stars} stars, score {score}',
  'announce.allClear': 'Campaign clear! Total score {score}',
  'announce.timeUp': "Time's up! Score {score}",
  'announce.newRecord': 'New record! Score {score}',
  'announce.gameover': 'Run over. Score {score}',
  'announce.dailyDone': 'Daily complete. Score {score}',
  'announce.theme': 'Entering theme: {name}',
};

export function translate(lang: Lang, key: string, params: Record<string, string | number> = {}): string {
  const dict = lang === 'en' ? EN : ZH;
  let text = dict[key] ?? ZH[key] ?? key;
  for (const [k, v] of Object.entries(params)) {
    text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}

export function formatScore(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function formatTime(ms: number): string {
  const totalSec = Math.max(0, ms) / 1000;
  const m = Math.floor(totalSec / 60);
  const s = totalSec - m * 60;
  if (m > 0) return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  return `${s.toFixed(1)}s`;
}

export function formatDate(lang: Lang, key: string): string {
  const parts = key.split('-');
  const m = Number(parts[1] ?? 0);
  const d = Number(parts[2] ?? 0);
  if (lang === 'zh') return `${m}月${d}日`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Math.max(0, Math.min(11, m - 1))]} ${d}`;
}