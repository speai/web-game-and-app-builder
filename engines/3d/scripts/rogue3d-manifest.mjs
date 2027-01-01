#!/usr/bin/env node
// 生成 apps/rogue3d/assets.manifest.json（32 个 Blender 原创 GLB / 9 张 ComfyUI 基色贴图 + 3 张派生法线 / 4 个图标 + 2 张启动屏 / 3 首原创 BGM + 16 个 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/rogue3d-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'rogue3d');
const CREATED = '2026-12-30';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/rogue3d/comfy/workflows/z-image-rogue3d.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/rogue3d/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/rogue3d/blender/build-stats.json');
const comfySpec = readJson('assets-src/rogue3d/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/rogue3d/comfy/jobs/jobs.json');
const audioManifest = readJson('apps/rogue3d/public/assets/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];
const addEntry = (e) => entries.push(e);

const notesByModel = {
  hero: '方块骑士主角：蓝金铠甲 + 红色羽饰头盔 + 发光长剑 + 鸢盾 + 披风',
  slime: '史莱姆：半透明翠绿软团 + 大眼 + 高光内核 + 小水滴',
  bat: '洞穴蝙蝠：紫翼 + 圆身 + 尖耳 + 发光黄眼 + 小獠牙',
  skeleton: '骷髅兵：骨白方头 + 黑眼窝 + 肋骨甲 + 锈铁短剑 + 破盾',
  imp: '小恶魔：赤红皮肤 + 弯角 + 蝠翼 + 三叉小叉 + 卷尾',
  golem: '岩石魔像：垒石方躯 + 苔藓肩 + 发光琥珀核心 + 石拳',
  wraith: '幽魂法师：深紫兜帽斗篷 + 发光青面 + 悬浮下摆 + 魂火',
  mage: '邪术师：靛蓝法袍 + 金边尖帽 + 悬浮法杖 + 紫光宝珠',
  'boss-cube': '魔方领主（Boss）：熔金巨方体 + 尖刺王冠 + 燃烧双眼 + 铁链巨锤',
  'floor-dungeon': '地牢地砖（2×2 石砖 + 苔藓缝 + 倒角）',
  'floor-ice': '冰窖地砖（冰蓝半透砖 + 霜纹 + 裂纹）',
  'floor-library': '图书馆地砖（暖木拼花 + 黄铜嵌线 + 暗红花纹）',
  'wall-stone': '地牢石墙墙块（粗凿石块 + 火把托架 + 苔藓）',
  'wall-ice': '冰窖冰墙墙块（冰砖 + 霜柱 + 嵌晶）',
  'wall-bookcase': '图书馆书架墙块（三层书架 + 彩色书脊 + 木顶冠）',
  pillar: '地牢石柱（柱础 + 凹槽柱身 + 柱头）',
  torch: '壁挂火把（铁托 + 木柄 + 发光火焰）',
  brazier: '三脚火盆（铁盆 + 炭火 + 暖光）',
  'crystal-lamp': '冰晶灯（冰柱支架 + 发光冰晶球）',
  candles: '烛台组（三支高低蜡烛 + 融蜡 + 火苗）',
  portal: '传送门（石拱门框 + 紫蓝旋涡能量盘 + 悬浮符石）',
  chest: '宝箱（弧顶木箱 + 金箍 + 金锁）',
  altar: '祝福祭坛（石台 + 悬浮紫水晶魔方 + 金符文）',
  'spike-trap': '地刺陷阱（铁底板 + 六枚尖刺）',
  banner: '符文旗幡（木横杆 + 紫红流苏旗 + 金纹章）',
  barrel: '木桶（桶板 + 铁箍 + 桶盖）',
  crate: '木条箱（箱体 + 交叉木条 + 铁角）',
  bones: '骨堆（头骨 + 交叉腿骨 + 碎骨）',
  'ice-crystal': '冰晶簇（三簇半透蓝冰柱 + 雪底座）',
  statue: '石像（兜帽贤者像 + 石座 + 持书）',
  cauldron: '炼金坩埚（铁锅 + 绿泡药水 + 三脚架 + 火）',
  books: '书堆（五本叠放彩皮书 + 书签）',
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
    workflow: 'scripts/rogue3d-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles ?? '?'}；nodes=${(m.nodes ?? []).length}；materials=${m.materials ?? ''}；src=assets-src/rogue3d/blender/${m.name}.blend`,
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
  'tex-rogue-dungeon-mural': '1024×512 沉眠地牢房间全景壁画（dungeon 菜单 / 结算背景）',
  'tex-rogue-ice-mural': '1024×512 霜晶冰窖房间全景壁画（ice 菜单 / 结算背景）',
  'tex-rogue-library-mural': '1024×512 秘典图书馆房间全景壁画（library 菜单 / 结算背景）',
  'tex-rogue-dungeon-wall': '1024×1024 地牢粗凿石墙 PBR 基色（可平铺）',
  'tex-rogue-ice-wall': '1024×1024 冰窖冰砖墙 PBR 基色（可平铺）',
  'tex-rogue-library-wall': '1024×1024 图书馆深木书架墙 PBR 基色（可平铺）',
  'tex-rogue-dungeon-floor': '1024×1024 地牢石板地砖 PBR 基色（可平铺）',
  'tex-rogue-ice-floor': '1024×1024 冰窖冰砖地面 PBR 基色（可平铺）',
  'tex-rogue-library-floor': '1024×1024 图书馆木质拼花地板 PBR 基色（可平铺）',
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

for (const base of ['tex-rogue-dungeon-wall', 'tex-rogue-ice-wall', 'tex-rogue-library-wall']) {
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
    workflow: 'assets-src/rogue3d/process_comfy.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `512×512 派生法线贴图（OpenGL Y+ JPEG）；由 ${base}.jpg 亮度高度场周期差分派生`,
  });
}

const BGM_META = {
  'bgm-dungeon-march': '沉眠地牢原创循环曲：104 BPM，D 小调进行曲，铜管主旋律 + 战鼓 + 低音弦乐',
  'bgm-ice-chimes': '霜晶冰窖原创循环曲：88 BPM，A 小调冰铃琶音 + 玻璃风铃 + 冷色 pad',
  'bgm-library-secrets': '秘典图书馆原创循环曲：96 BPM，E 小调拨弦大键琴 + 低音提琴 + 神秘钟琴',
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
    workflow: 'assets-src/rogue3d/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${m?.seconds ?? '?'}s；${m?.bpm ?? '?'} BPM；${m?.bars ?? '?'} 小节；${meta}`,
  });
}
const CUE_USE = {
  step: '角色走位 / 待机',
  hit: '普攻命中',
  crit: '暴击',
  hurt: '主角受伤',
  shield: '护盾吸收',
  nova: '星爆新星',
  whirl: '回旋斩',
  guard: '圣盾守护',
  kill: '击杀敌人',
  coin: '拾取金币',
  clear: '清层奖励',
  portal: '传送门开启 / 下楼',
  blessing: '祝福三选一',
  select: '选择确认',
  win: '通关胜利',
  lose: '战败',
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
    workflow: 'assets-src/rogue3d/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}（${CUE_USE[cue] ?? '音效'}）；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('apps/rogue3d/package.json').version;
const manifest = {
  app: 'rogue3d',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '32 个原创 GLB、3 张派生法线贴图与 19 段音频（3 首原创循环 BGM + 16 个音效，Python 程序化合成）为本项目原创（CC0-1.0）；ComfyUI 出图（3 张场景壁画 + 3 张墙纸 + 3 张地砖 + 图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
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
console.log(`[rogue3d-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/rogue3d/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[rogue3d-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);
