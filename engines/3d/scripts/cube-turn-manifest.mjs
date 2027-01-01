#!/usr/bin/env node
// 生成 apps/cube-turn/assets.manifest.json（汇总 Blender 模型 / ComfyUI 出图 / 程序化音频 / 图标与启动屏）并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/cube-turn-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'cube-turn');
const CREATED = '2026-12-29';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/cube-turn/comfy/workflows/z-image-cube-turn.json';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/cube-turn/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/cube-turn/blender/build-stats.json');
const comfySpec = readJson('assets-src/cube-turn/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/cube-turn/comfy/jobs/jobs.json');
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const audioManifest = readJson('assets-src/cube-turn/audio/sfx-manifest.json');

const entries = [];

// ---- Blender 模型 ----
const notesByModel = {
  'cubie': '0.94³ 倒角方块主体（倒角 0.085 三段，188 面）；app 克隆 26 份并按主题覆写金属/木蜡/水晶材质',
  'sticker': '0.76×0.76×0.05 圆角贴纸片（+Z 朝外，188 面）；app 克隆 54 张并按面着色 + 乘 tex-cube-sticker',
  'plinth-gold': '金主题展台：三层圆台（2.7/2.42/2.14）+ 黄铜顶环/底环 + 12 颗铆钉球 + 4 个兽首脚座，嵌入 tex-cube-gold',
  'plinth-wood': '木主题展台：双层倒角胡桃木方台（4.5/4.2）+ 4 短脚 + 4 黄铜包角与铆钉 + 顶面铜线框，嵌入 tex-cube-wood',
  'plinth-crystal': '水晶主题展台：六边形双层冰台 + 冰环 + 六角水晶簇（每角 3 根六棱晶柱），嵌入 tex-cube-crystal',
  'crown': '金色小王冠：冠环 + 6 尖角 + 红蓝宝珠 + 中心宝石（金主题展示台角饰 / 复原时加冕特效）',
  'sprout': '木台小树苗：陶盆 + 弯曲树干 + 五片叶 + 浆果（木主题展示台角饰）',
  'crystal-a': '高水晶簇：五根六棱晶柱 + 六颗底座碎晶（水晶主题展台角饰）',
  'crystal-b': '矮水晶簇：四根六棱晶柱 + 六颗底座碎晶（水晶主题展台角饰）',
  'ring': '提示光环：torus 主半径 0.56 + 四枚菱形刻点，环面法线朝 +Z（贴在提示贴纸上脉冲发光）',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/cube-turn\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: m.glb.replace(/^apps\/cube-turn\//, ''),
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；src=assets-src/cube-turn/blender/${m.name}.blend`,
  });
}

// ---- ComfyUI 生成（主题贴图 / 启动屏 / 图标） ----
function addComfy({ id, type, publicRel, jobId, note, derived = false, license = 'Apache-2.0' }) {
  const job = jobsById.get(jobId);
  const spec = specById.get(jobId);
  if (!job || job.ok !== true || !spec) throw new Error(`comfy job not ok: ${jobId}`);
  const rel = appFile(publicRel);
  const info = fileInfo(rel);
  entries.push({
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
    license,
    createdAt: CREATED,
    note,
  });
}

const TEX = [
  ['gold', 'plinth-gold.glb'],
  ['wood', 'plinth-wood.glb'],
  ['crystal', 'plinth-crystal.glb / crystal-a.glb / crystal-b.glb'],
  ['sticker', '运行时贴纸材质（乘色，提供细腻斜纹磨砂质感）'],
];
for (const [key, embed] of TEX) {
  addComfy({ id: `tex-cube-${key}`, type: 'texture', publicRel: `assets/textures/tex-cube-${key}.jpg`, jobId: `tex-cube-${key}`, note: `1024x1024 JPEG（0.15.0 画质攻坚）；嵌入 ${embed}；模型全部 approved（宽松商用 输出无限制）` });
}

// ---- 0.15.0 画质攻坚：同源派生法线贴图（tools/comfy/derive_normal.py，512² 切线空间微起伏） ----
const NORMAL_STRENGTH = { gold: 4.0, wood: 8.0, crystal: 5.5, sticker: 9.0 };
const NORMAL_EMBED = {
  gold: 'plinth-gold.glb（normalTexture）',
  wood: 'plinth-wood.glb（normalTexture）',
  crystal: 'plinth-crystal.glb / crystal-a.glb / crystal-b.glb（normalTexture）',
  sticker: '运行时贴纸材质 normalMap（0.85 倍率）',
};
for (const [key, embed] of TEX) {
  const rel = appFile(`assets/textures/tex-cube-${key}-normal.jpg`);
  const info = fileInfo(rel);
  entries.push({
    id: `tex-cube-${key}-normal`,
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0',
    model: 'tools/comfy/derive_normal.py（同源基色亮度高度场 → 周期中心差分切线法线）',
    workflow: 'assets-src/cube-turn/process_comfy.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `1024x1024 JPEG 法线贴图（strength=${NORMAL_STRENGTH[key]}）；嵌入 ${embed}；由 tex-cube-${key}.jpg 本地派生，无第三方素材`,
  });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170x2532 WebP（Pillow 缩放）；启动屏与主菜单背景' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532x1170 WebP（Pillow 缩放）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512x512 圆角透明角；由 icon-master 裁剪缩放加圆角蒙版' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192x192 圆角透明角' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512x512 全幅出血 maskable 安全区 80%' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180x180 不透明方形 iOS 自行切圆角' });

// ---- 程序化音频 ----
const audioTool = 'Python 3.13.16 + numpy 2.5.5 + ffmpeg 9.0.1';
for (const [id, meta] of Object.entries(audioManifest.bgm)) {
  const rel = appFile(meta.file);
  const info = fileInfo(rel);
  entries.push({
    id,
    type: 'bgm',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；src=assets-src/cube-turn/audio/synth_audio.py`,
  });
}
for (const [cue, meta] of Object.entries(audioManifest.sfx)) {
  const rel = appFile(meta.file);
  const info = fileInfo(rel);
  entries.push({
    id: `sfx-${cue}`,
    type: 'sfx',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const manifest = {
  app: 'cube-turn',
  gameVersion: readJson('package.json').version,
  generatedAt: CREATED,
  licenseNote: 'Blender 原创模型（核心 2：cubie/sticker；展台 3：plinth-gold/wood/crystal；装饰 4：crown/sprout/crystal-a/crystal-b；特效 1：ring，共 10 个模型）与程序化音频为本项目原创（CC0-1.0）；ComfyUI 出图（4 张贴图 + 图标 + 2 张启动屏）全部由 docs/data/model-licenses.csv 中 approved 的宽松商用模型生成（Apache-2.0 等 输出无使用限制）。',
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
// 保留其它 app 的旧行，按 app 前缀去重后本 app 行在前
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
console.log(`[cube-turn-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/cube-turn/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[cube-turn-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);