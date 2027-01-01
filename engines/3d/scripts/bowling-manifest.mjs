#!/usr/bin/env node
// 生成 apps/bowling/assets.manifest.json（汇总 8 个 Blender 模型 / 程序化车道贴图与法线 / 图标与启动屏 / 程序化 BGM 与 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/bowling-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'bowling');
const CREATED = '2026-12-29';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/bowling/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/bowling/blender/build-stats.json');
const audioManifest = readJson('apps/bowling/public/assets/audio/sfx-manifest.json');

const entries = [];

// ---- Blender 模型（全部原创程序化建模，CC0-1.0） ----
const notesByModel = {
  ball: '保龄球：半径 0.1085m 球体 + 3 孔指洞 + 3 道发光环带（BallBody / BallHole / BallRingCyan|Gold|Magenta）；app 按位移滚动并随钩球旋进',
  pin: '标准 10 瓶保龄球瓶：原点在瓶底中心、高 0.381m，象牙白瓶身 + 双道红环 + 底圈（PinIvory / PinStripe）；app 克隆 10 瓶并做 0.34s 倒下动画',
  'guide-dot': '引导光点：低面数自发光小球（GuideGlow），app 克隆最多 24 枚沿内核 previewGuide 预测轨迹排布',
  'aim-arrow': '瞄准箭头：指向 three -Z 的自发光箭头（AimCyan），随 yaw 旋转并随蓄力拉伸',
  lane: '保龄球道总成（53 对象）：助走区（Approach）+ 球道面（LaneSurface，内嵌木纹贴图 + KHR_texture_transform）+ 两侧落沟与盖板 + 犯规线 + 球瓶台灯 + 回球机（BallReturn*）+ 记分台 + 球架（RackBall0-2）+ 座椅 + 侧墙 + 灯箱 + 顶部桁架（app 俯视机位隐藏桁架防遮挡）；程序化材质',
  'env-neon': '复古霓虹球馆：地毯 + 两侧墙板 + 霓虹灯带/灯管/拱架 + 街机柜 + 球形壁灯 + 霓虹顶灯；配霓虹蓝星轨球道贴图',
  'env-wood': '经典木纹球馆：橡木墙板/踢脚/顶梁 + 吊灯 ×N + 木质卡座 + 球架 + 木拱门；配蜂蜜橡木球道贴图',
  'env-space': '太空三球馆：太空甲板 + 舱壁板 + 星点 + 星球与行星环 + 紫晶柱饰 + 太空拱架；配蓝紫星云球道贴图',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/bowling\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: appRel,
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: 'scripts/bowling-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；objects=${m.objects ?? ''}；src=assets-src/bowling/blender/${m.name}.blend`,
  });
}

// ---- 程序化车道贴图（基色 + 派生法线，全部 CC0-1.0） ----
const texNotes = {
  wood: '经典木纹球馆车道：16 条蜂蜜橡木木板 + 木纹木节 + 清漆光泽，1024×1024 JPEG；由 apps/bowling/src/scene.ts 按主题替换 LaneSurface 材质 map/normalMap',
  neon: '复古霓虹球馆车道：深靛蓝星轨 + 霓虹青粉光斑 + 细闪星点，1024×1024 JPEG',
  space: '太空三球馆车道：蓝紫星云渐变 + 星尘 + 轨道光纹，1024×1024 JPEG',
};
for (const key of ['wood', 'neon', 'space']) {
  const baseId = `tex-bowling-lane-${key}`;
  const rel = appFile(`assets/textures/${baseId}.jpg`);
  const info = fileInfo(rel);
  entries.push({
    id: baseId,
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: PY_TOOL,
    model: '',
    workflow: 'assets-src/bowling/textures/make_textures.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `1024×1024 JPEG；${texNotes[key]}；原创程序化图形，无生成式模型`,
  });
  const nRel = appFile(`assets/textures/${baseId}-normal.jpg`);
  const nInfo = fileInfo(nRel);
  entries.push({
    id: `${baseId}-normal`,
    type: 'texture',
    file: nRel,
    bytes: nInfo.bytes,
    sourceTool: 'procedural',
    toolVersion: PY_TOOL,
    model: '',
    workflow: 'tools/comfy/derive_normal.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `512×512 派生法线贴图（OpenGL Y+）；由 ${baseId}.jpg 亮度高度场周期中心差分派生；src=tools/comfy/derive_normal.py --strength 7`,
  });
}

// ---- 图标与启动屏（程序化图形 CC0-1.0，Pillow 缩放导出） ----
const graphics = [
  ['icon-512', 'icon', 'icons/icon-512.png', '512×512 PWA 图标；由 icon-master 缩放的圆角图标'],
  ['icon-192', 'icon', 'icons/icon-192.png', '192×192 PWA 图标'],
  ['icon-maskable-512', 'icon', 'icons/icon-maskable-512.png', '512×512 maskable 全幅出血图标'],
  ['apple-touch-icon', 'icon', 'icons/apple-touch-icon.png', '180×180 不透明方形 iOS 图标'],
  ['splash-portrait', 'splash', 'assets/ui/splash-portrait.webp', '1170×2532 WebP 竖屏启动屏与主菜单底图'],
  ['splash-landscape', 'splash', 'assets/ui/splash-landscape.webp', '2532×1170 WebP 横屏启动屏'],
];
for (const [id, type, publicRel, note] of graphics) {
  const rel = appFile(publicRel);
  const info = fileInfo(rel);
  entries.push({
    id,
    type,
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: PY_TOOL,
    model: '',
    workflow: 'assets-src/bowling/textures/make_textures.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化图形（CC0-1.0）；${note}；母版 assets-src/bowling/selected/`,
  });
}

// ---- 程序化音频（3 BGM + 16 SFX，CC0-1.0） ----
const audioTool = 'Python 3.13.16 + numpy 2.5.5 + ffmpeg 9.0.1';
for (const [id, meta] of Object.entries(audioManifest.bgm)) {
  const rel = appFile(`assets/audio/${meta.file}`);
  const info = fileInfo(rel);
  entries.push({
    id,
    type: 'bgm',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: 'assets-src/bowling/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；peak=${meta.peak}；src=assets-src/bowling/audio/synth_audio.py`,
  });
}
for (const [cue, meta] of Object.entries(audioManifest.sfx)) {
  const rel = appFile(`assets/audio/${meta.file}`);
  const info = fileInfo(rel);
  entries.push({
    id: `sfx-${cue}`,
    type: 'sfx',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: 'assets-src/bowling/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('package.json').version;
const manifest = {
  app: 'bowling',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '本版全部模型（Blender 5.3.1 程序化建模）、贴图 / 法线 / 图标 / 启动屏（Python 程序化）与音频（Python 程序化合成）均为本项目原创，CC0-1.0 许可、可完全免费商用且输出无使用限制；未调用任何生成式图像 / 视频模型，无第三方受限素材。',
  entries,
};
const manifestPath = join(appDir, 'assets.manifest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

// ---- docs/assets-ledger.csv（表头固定 14 列；字段里的半角逗号/换行替换为全角，避免破坏逐行 split(',') 门禁） ----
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

// ---- public/sw-assets.json（Service Worker 预缓存清单：public/ 下全部发布资产，相对路径 './...'） ----
const swAssets = entries
  .map((e) => e.file.replace(/^public\//, ''))
  .filter((rel) => rel.length > 0 && existsSync(join(appDir, 'public', rel)))
  .sort()
  .map((rel) => `./${rel}`);
writeFileSync(join(appDir, 'public', 'sw-assets.json'), `${JSON.stringify(swAssets, null, 2)}\n`, 'utf8');

const total = entries.reduce((a, e) => a + e.bytes, 0);
console.log(`[bowling-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/bowling/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[bowling-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);