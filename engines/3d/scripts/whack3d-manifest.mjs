#!/usr/bin/env node
// 生成 apps/whack3d/assets.manifest.json（汇总 Blender 模型 / ComfyUI 出图 / 程序化音频 / 图标与启动屏）并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/whack3d-manifest.mjs

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'whack3d');
const CREATED = '2026-12-27';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/whack3d/comfy/workflows/z-image-whack3d.json';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/whack3d/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/whack3d/blender/build-stats.json');
const comfySpec = readJson('assets-src/whack3d/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/whack3d/comfy/jobs/jobs.json');
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const audioManifest = readJson('assets-src/whack3d/audio/sfx-manifest.json');

const entries = [];

// ---- Blender 模型 ----
const notesByModel = {
  'char-mole': '花园·栗子地鼠 Q 版角色：7 骨骼（root/body/head/earL/earR/armL/armR）+ 3 段骨骼动画 idle/pop/hit（1.67s 循环 / 0.5s 冒头 / 0.58s 被敲晕）',
  'char-sprout': '花园·嫩芽精 Q 版角色：7 骨骼 + idle/pop/hit，头顶三片萝卜叶与雀斑',
  'char-bun': '厨房·奶黄包仔 Q 版角色：7 骨骼 + idle/pop/hit，厨师帽与红领巾',
  'char-pepper': '厨房·辣椒仔 Q 版角色：7 骨骼 + idle/pop/hit，绿萼与小火苗',
  'char-bolt': '工坊·齿轮鼠 Q 版角色：7 骨骼 + idle/pop/hit，黄铜齿轮大耳与蓝光护目镜',
  'char-spark': '工坊·焊光精灵 Q 版角色：7 骨骼 + idle/pop/hit，焊接头盔、琥珀面罩与发光天线',
  hole: '九洞地洞：暖木环 + 金环 + 金钉 + 深井吸光底 + 四角叶芽',
  hammer: '玩家玩具锤：木柄 + 珊瑚红锤头 + 奶油白箍 + 金钉（挥击动效由场景驱动）',
  bomb: '炸弹：铸铁球 + 金箍 + 引信火花（发光）+ 斜眉怒眼',
  'item-freeze': '冰冻道具：三层冰晶尖锥 + 冰环 + 发光核心',
  'item-double': '双倍道具：三颗金色五角星（大小错落）',
  'item-hammer': '重锤道具：纯金小锤 + 木环 + 金色光环',
  'env-garden': '花园场景台：草坪圆盘（嵌入 tex-garden-meadow 贴图）+ 奶油栅栏 + 四角花丛 + 蘑菇 + 踏脚石',
  'env-kitchen': '厨房场景台：奶油橙陶砖台面（嵌入 tex-kitchen-tile 贴图）+ 木框 + 小灶台红锅蓝水壶 + 砧板蔬菜 + 叠盘香草盆栽 + 盐胡椒瓶',
  'env-workshop': '工坊场景台：实木台面（嵌入 tex-workshop-wood 贴图）+ 钢框黄铜角栓 + 洞洞板挂工具 + 齿轮塔 + 红工具箱 + 油桶木箱',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/whack3d\//, '');
  const info = fileInfo(appRel);
  const anim = Array.isArray(m.animations) && m.animations.length ? `；anim=${m.animations.join('/')}；joints=${(m.joints ?? []).join('+')}` : '';
  entries.push({
    id: m.name,
    type: 'model',
    file: m.glb.replace(/^apps\/whack3d\//, ''),
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}${anim}；src=assets-src/whack3d/blender/${m.name}.blend`,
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

addComfy({ id: 'tex-garden-meadow', type: 'texture', publicRel: 'assets/textures/tex-garden-meadow.jpg', jobId: 'tex-garden-meadow', note: '1024x1024 JPEG；同时嵌入 env-garden.glb；模型全部 approved（宽松商用 输出无限制）' });
addComfy({ id: 'tex-kitchen-tile', type: 'texture', publicRel: 'assets/textures/tex-kitchen-tile.jpg', jobId: 'tex-kitchen-tile', note: '1024x1024 JPEG；同时嵌入 env-kitchen.glb；模型全部 approved（宽松商用 输出无限制）' });
addComfy({ id: 'tex-workshop-wood', type: 'texture', publicRel: 'assets/textures/tex-workshop-wood.jpg', jobId: 'tex-workshop-wood', note: '1024x1024 JPEG；同时嵌入 env-workshop.glb；模型全部 approved（宽松商用 输出无限制）' });
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170x2532 WebP（Pillow 缩放）；启动屏与主菜单背景' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532x1170 WebP（Pillow 缩放）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512x512 圆角透明角；由 icon-master 裁剪缩放加圆角蒙版' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192x192 圆角透明角' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512x512 全幅出血 maskable 安全区 80%' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180x180 不透明方形 iOS 自行切圆角' });

// ---- 程序化音频 ----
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
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；src=assets-src/whack3d/audio/synth_audio.py`,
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
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

// ---- 0.17.1 画质 2.1：程序化无缝厨房棋盘格瓷砖贴图（CC0-1.0 / procedural）----
{
  const rel = appFile('assets/textures/tex-kitchen-floor.jpg');
  const info = fileInfo(rel);
  entries.push({
    id: 'tex-kitchen-floor',
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0',
    model: 'tools/texture/make_kitchenfloor.py（8×8 奶油白/陶土红棋盘格瓷砖 + 细倒角 + 暖灰勾缝 + 周期噪声大理石纹与釉面斑点，四边无缝）',
    workflow: 'tools/texture/make_kitchenfloor.py',
    prompt: '',
    seed: '20261232',
    license: 'CC0-1.0',
    createdAt: '2026-12-29',
    note: '1024x1024 JPEG；四边无缝；厨房主题下层地景平铺（repeat 10），替换旧 4×4 橙心圆砖，更克制耐看',
  });
}

// ---- 0.16.0 视觉升级：派生法线贴图（<tex>-normal.jpg，512² OpenGL Y+，CC0-1.0 / procedural）----
const gameVersion = readJson('package.json').version;
const NORMAL_CREATED = '2026-12-29';
{
  const texDirAbs = join(appDir, 'public', 'assets', 'textures');
  if (existsSync(texDirAbs)) {
    for (const f of readdirSync(texDirAbs).filter((n) => n.endsWith('-normal.jpg')).sort()) {
      const base = f.replace(/-normal\.jpg$/, '');
      if (!entries.some((e) => e.id === base)) continue;
      const rel = appFile(`assets/textures/${f}`);
      const info = fileInfo(rel);
      entries.push({
        id: `${base}-normal`,
        type: 'texture',
        file: rel,
        bytes: info.bytes,
        sourceTool: 'procedural',
        toolVersion: 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0',
        model: 'tools/comfy/derive_normal.py（同源基色亮度高度场 → 周期中心差分切线法线）',
        workflow: 'assets-src/whack3d/process_comfy.py',
        prompt: '',
        seed: '',
        license: 'CC0-1.0',
        createdAt: NORMAL_CREATED,
        note: `派生法线贴图 512²（OpenGL Y+）；由 ${base}.jpg 亮度高度场派生，经 Blender Normal Map 节点嵌入 GLB；src=tools/comfy/derive_normal.py`,
      });
    }
  }
}

const manifest = {
  app: 'whack3d',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: 'Blender 模型（含 6 个骨骼动画角色）与程序化音频为本项目原创（CC0-1.0）；ComfyUI 出图全部由 docs/data/model-licenses.csv 中 approved 的宽松商用模型生成（Apache-2.0 等 输出无使用限制）。',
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
console.log(`[whack-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/whack3d/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[whack-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);