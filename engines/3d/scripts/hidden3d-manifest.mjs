#!/usr/bin/env node
// 生成 apps/hidden3d/assets.manifest.json（39 个 Blender 原创 GLB / 9 张 ComfyUI 基色贴图 + 3 张派生法线 / 4 个图标 + 2 张启动屏 / 3 首原创 BGM + 16 个 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/hidden3d-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'hidden3d');
const CREATED = '2026-12-30';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/hidden3d/comfy/workflows/z-image-hidden3d.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/hidden3d/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/hidden3d/blender/build-stats.json');
const comfySpec = readJson('assets-src/hidden3d/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/hidden3d/comfy/jobs/jobs.json');
const audioManifest = readJson('apps/hidden3d/public/assets/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];
const addEntry = (e) => entries.push(e);

const notesByModel = {
  'attic-shell': '魔法阁楼房间壳：拼木地板 + 三面木墙 + 5 根屋架横梁 + 圆形月光阁楼窗 + 两侧壁挂搁板 + 铜吊灯（暖光）',
  'toys-shell': '玩具店房间壳：奶白条纹地板 + 三面墙 + 金色大橱窗 + 两侧壁挂搁板 + 彩旗串 + 三盏暖光吊灯',
  'sub-shell': '海底舱房间壳：钢制甲板 + 铆钉金属舱壁 + 中央大舷窗 + 两侧小舷窗 + 顶棚铜管 + 青色灯带',
  shelf: '通用木搁架：背板 + 双侧立柱 + 5 层搁板 + 顶冠（2.3×2.8×0.68）',
  rug: '圆形地毯：青绿底 + 奶油环 + 红心 + 金边 + 8 枚流苏',
  chest: '木宝箱：箱体 + 弧顶盖 + 黄铜箍带 + 金锁 + 钥匙孔 + 四足',
  'floor-lamp': '落地灯：黄铜圆座 + 立杆 + 奶油灯罩 + 金边 + 暖光灯泡',
  cushion: '圆坐垫：玫瑰色软垫 + 金滚边 + 中心扣 + 四角流苏',
  crate: '木条箱：箱体 + 交叉木条 + 铁角 + 米色标牌',
  spellbook: '魔法书：紫色封面 + 米色书页 + 深红书脊 + 金包角 + 发光符文环与紫晶 + 黄铜搭扣 + 红书签',
  'crystal-ball': '水晶球：桃花心木底座 + 金爪与金边 + 发光紫晶球体 + 内芯 + 光带 + 4 枚悬浮星屑',
  owl: '猫头鹰摆件：木底座 + 棕羽圆身 + 奶油肚 + 耳簇 + 金色大眼 + 喙 + 侧翼 + 金爪',
  potion: '魔药瓶：玻璃圆瓶 + 发光绿药水 + 瓶颈玻璃唇 + 软木塞 + 绳圈标签 + 气泡',
  candle: '黄铜烛台：金边托盘 + 环形把手 + 奶油蜡烛 + 蜡泪 + 双层火焰 + 暖光晕',
  key: '黄铜钥匙：斜放长柄 + 金色花柄圆环 + 青晶宝石 + 双齿 + 金箍 + 米色吊牌',
  'pocket-watch': '怀表：金色表壳 + 12 刻度米色表盘 + 时针分针 + 表冠吊环 + 4 节金链 + 掀开的表盖',
  mushroom: '发光蘑菇：奶油菌柄与菌环 + 红伞盖 + 6 个奶油斑点 + 暖光菌褶 + 两朵迷你紫粉小蘑菇',
  teapot: '花纹茶壶：青绿圆壶身 + 奶油壶盖 + 金钮 + 壶嘴 + 金提环 + 金色腰线 + 3 朵玫瑰小花',
  wand: '魔杖：深木杖身 + 紫金缠带 + 粉色星形杖尾 + 紫晶杖尖 + 星屑 + 桃花心木底座',
  teddy: '泰迪熊：坐姿棕熊 + 奶油肚与口鼻 + 圆耳 + 黑眼鼻 + 红蝴蝶结 + 四肢掌垫',
  robot: '铁皮机器人：天蓝躯干 + 奶油胸板 + 红表盘 + 黄方头 + 发光青眼 + 红耳 + 钳形手 + 铁脚 + 红球天线',
  rocket: '玩具火箭：白箭身 + 红鼻锥 + 蓝条纹 + 金边发光舷窗 + 三片红尾翼 + 钢喷口 + 金色尾焰',
  blocks: '字母积木：红 / 青 / 黄三块叠放 + 奶油面框 + 立体字形条',
  drum: '小军鼓：红色鼓身 + 奶油鼓面 + 金上下箍 + 10 组绳扣与金耳 + 金徽星 + 交叉鼓槌',
  top: '陀螺：蓝锥体 + 红盘 + 黄上层 + 奶油握柄 + 金球钮 + 青金双光环 + 白色波点',
  train: '发条小火车：蓝色锅炉 + 红驾驶室 + 金车顶 + 烟囱 + 金穹顶 + 暖光车灯 + 6 只车轮 + 黄色煤水车',
  kite: '菱形风筝：四色三角帆面 + 十字木骨 + 中心金结 + 5 节飘尾 + 木底座 + 风筝线轴',
  ball: '彩纹皮球：宝蓝球体 + 金白经纬环带 + 红色星斑 + 青色高光',
  dino: '恐龙玩偶：绿色圆身 + 黄肚 + 大头 + 奶油脚掌 + 橙色背刺 + 锥形尾 + 黑瞳',
  'dive-helmet': '潜水头盔：黄铜圆顶 + 金色前舷窗 + 青玻璃 + 双侧窗 + 铜胸甲 + 金颈环 + 钢气阀与金阀轮 + 铆钉',
  shell: '海螺：6 节渐变螺旋体 + 粉色开口与内芯 + 珊瑚棘刺 + 金环带 + 顶部珍珠',
  starfish: '海星：五条橙 / 珊瑚色腕 + 圆润末端 + 中心盘 + 奶油斑点与圆环',
  pearl: '发光珍珠：紫罗兰扇贝底座与掀开的贝壳 + 粉肋条 + 大珍珠（带粉光）+ 金铰链 + 3 颗小珍珠',
  anchor: '船锚：斜靠铁锚 + 顶环 + 横杆金帽 + 弧形锚冠 + 双侧锚爪与金尖 + 麻绳缠绕与绳圈',
  compass: '航海罗盘：黄铜圆壳 + 金边 + 米色刻度盘 + 红蓝罗盘玫瑰 + 指针 + 掀开的表盖 + 双提环 + 玻璃盖',
  'message-bottle': '漂流瓶：斜躺玻璃瓶 + 瓶颈与软木塞 + 瓶内奶油纸卷红丝带 + 青光水体与气泡 + 双木托',
  octopus: '小章鱼：紫色圆头 + 大眼与腮红 + 8 条双色触腕（带吸盘）+ 粉光顶珠',
  seahorse: '海马：青绿分节竖立身体 + 奶油腹环 + 长吻 + 发光青冠 + 青鳍 + 螺旋尾 + 沙底座',
  'bubble-lamp': '气泡灯：黄铜底座 + 铜柱 + 玻璃穹顶 + 发光青芯 + 金环 + 6 枚悬浮气泡 + 珊瑚水草',
};

for (const m of blenderStats.models) {
  const rel = `public/assets/models/${m.name}.glb`;
  const info = fileInfo(rel);
  addEntry({
    id: m.name,
    type: 'model',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: 'scripts/hidden3d-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；nodes=${(m.nodes ?? []).length}；materials=${m.materials ?? ''}；src=assets-src/hidden3d/blender/${m.name}.blend`,
  });
}

function addComfy({ id, type, publicRel, jobId, note, derived = false }) {
  const job = jobsById.get(jobId);
  const spec = specById.get(jobId);
  if (!job || job.ok !== true || !spec) throw new Error(`comfy job not ok: ${jobId}`);
  const rel = appFile(publicRel);
  const info = fileInfo(rel);
  addEntry({
    id,
    type,
    file: rel,
    bytes: info.bytes,
    sourceTool: 'comfyui',
    toolVersion: `ComfyUI 0.50.0${derived ? ' + Pillow 13.0.0' : ''}`,
    model: COMFY_MODEL,
    workflow: COMFY_WORKFLOW,
    prompt: String(spec.prompt).replace(/,/g, '，').replace(/\s+/g, ' '),
    seed: String(job.seed),
    license: 'Apache-2.0',
    createdAt: CREATED,
    note,
  });
}

const TEX_META = {
  'tex-hidden-attic-mural': '1024×512 魔法阁楼壁画（attic 菜单背景 / 场景卡）',
  'tex-hidden-toys-mural': '1024×512 玩具店壁画（toys 菜单背景 / 场景卡）',
  'tex-hidden-sub-mural': '1024×512 海底舱壁画（sub 菜单背景 / 场景卡）',
  'tex-hidden-attic-wall': '1024×1024 做旧实木木板墙 PBR 基色（可平铺）',
  'tex-hidden-toys-wall': '1024×1024 复古奶白青绿条纹墙纸 PBR 基色（可平铺）',
  'tex-hidden-sub-wall': '1024×1024 深海军蓝铆钉金属舱壁 PBR 基色（可平铺）',
  'tex-hidden-attic-floor': '1024×1024 做旧深色橡木地板 PBR 基色（可平铺）',
  'tex-hidden-toys-floor': '1024×1024 复古棋盘格地胶 PBR 基色（可平铺）',
  'tex-hidden-sub-floor': '1024×1024 钢制防滑甲板 PBR 基色（可平铺）',
};
for (const [id, note] of Object.entries(TEX_META)) {
  const derived = id.includes('-wall') || id.includes('-floor');
  addComfy({ id, type: 'texture', publicRel: `assets/textures/${id}.jpg`, jobId: id, derived, note: `${note}（PNG 母版归档 selected/，发布 JPEG）` });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170×2532 WebP；竖屏启动屏' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532×1170 WebP；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512×512 圆角 PWA 图标；由 icon-master 缩放派生' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192×192 圆角 PWA 图标' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512×512 maskable 全幅出血图标' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180×180 不透明方形 iOS 图标' });

for (const base of ['tex-hidden-attic-wall', 'tex-hidden-toys-wall', 'tex-hidden-sub-wall']) {
  const rel = appFile(`assets/textures/${base}-normal.jpg`);
  const info = fileInfo(rel);
  addEntry({
    id: `${base}-normal`,
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: PY_TOOL,
    model: '',
    workflow: 'assets-src/hidden3d/process_comfy.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `512×512 派生法线贴图（OpenGL Y+ JPEG）；由 ${base}.jpg 亮度高度场周期差分派生`,
  });
}

const BGM_META = {
  'bgm-attic-musicbox': '魔法阁楼原创循环曲：96 BPM，D 小调八音盒高音铃主旋律 + 柔拨弦 + 沙锤 + 空灵 pad',
  'bgm-toys-march': '玩具店原创循环曲：112 BPM，C 大调木琴方波主旋律 + 大号根音 + 小鼓拍手进行曲',
  'bgm-sub-dive': '海底舱原创循环曲：80 BPM，A 小调深潜 pad + 声呐铃音 + 缓慢底鼓',
};
const audioTool = 'Python 3.13.16 + numpy 2.5.5 + ffmpeg 9.0.1';
for (const [song, meta] of Object.entries(BGM_META)) {
  const info = fileInfo(`public/assets/audio/${song}.mp3`);
  const m = audioManifest.bgm?.[song];
  addEntry({
    id: song,
    type: 'bgm',
    file: `public/assets/audio/${song}.mp3`,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: 'assets-src/hidden3d/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${m?.seconds ?? '?'}s；${m?.bpm ?? '?'} BPM；${m?.bars ?? '?'} 小节；${meta}`,
  });
}
const CUE_USE = {
  tap: '轻触伙伴 / 物件',
  crit: '连击加成音',
  break: '找到目标（星屑爆开）',
  layer: '提示亮起',
  buy: '连击升级',
  deny: '无效操作 / 提示冷却',
  cart: '误点闷响',
  gem: '找到珍品清脆铃串',
  offline: '每日清单刷新',
  timeup: '倒计时结束',
  win: '通关',
  lose: '超时',
  'ui-tap': '按钮点击',
  'ui-confirm': '确认',
  'ui-cancel': '取消',
  star: '结算星级逐颗点亮',
};
for (const [cue, meta] of Object.entries(audioManifest.sfx)) {
  const info = fileInfo(`public/assets/audio/${meta.file}`);
  addEntry({
    id: `sfx-${cue}`,
    type: 'sfx',
    file: `public/assets/audio/${meta.file}`,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: 'assets-src/hidden3d/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}（${CUE_USE[cue] ?? '音效'}）；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('apps/hidden3d/package.json').version;
const manifest = {
  app: 'hidden3d',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '39 个原创 GLB、3 张派生法线贴图与 19 段音频（3 首原创循环 BGM + 16 个音效，Python 程序化合成）为本项目原创（CC0-1.0）；ComfyUI 出图（3 张场景壁画 + 3 张墙纸 + 3 张地板 + 图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
  entries,
};
writeFileSync(join(appDir, 'assets.manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

const HEADER = 'app,id,type,file,bytes,sourceTool,toolVersion,model,workflow,prompt,seed,license,createdAt,note';
const clean = (v) => String(v ?? '').replace(/,/g, '，').replace(/\r?\n/g, ' ').trim();
const rows = entries.map((e) =>
  [manifest.app, e.id, e.type, e.file, e.bytes, e.sourceTool, e.toolVersion, e.model, e.workflow, e.prompt, e.seed, e.license, e.createdAt, clean(e.note)]
    .map((v) => clean(v))
    .join(','),
);
const ledgerPath = join(root, 'docs', 'assets-ledger.csv');
let otherRows = [];
if (existsSync(ledgerPath)) {
  const lines = readFileSync(ledgerPath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1).filter((l) => l.trim() && !l.startsWith(`${manifest.app},`));
  otherRows = lines;
}
writeFileSync(ledgerPath, [HEADER, ...rows, ...otherRows].join('\n') + '\n', 'utf8');

const swAssets = entries
  .map((e) => e.file.replace(/^public\//, ''))
  .filter((rel) => rel.length > 0 && existsSync(join(appDir, 'public', rel)))
  .sort()
  .map((rel) => `./${rel}`);
writeFileSync(join(appDir, 'public', 'sw-assets.json'), `${JSON.stringify(swAssets, null, 2)}\n`, 'utf8');

const total = entries.reduce((a, e) => a + e.bytes, 0);
console.log(`[hidden3d-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/hidden3d/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[hidden3d-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);