#!/usr/bin/env node
// 生成 apps/escape-room/assets.manifest.json（3 间 Blender 原创房 / ComfyUI 主题 PBR 贴图 / 图标与启动屏 / 派生法线 / 程序化 BGM 与 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/escape-room-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'escape-room');
const CREATED = '2026-12-29';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/escape-room/comfy/workflows/z-image-escape-room.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/escape-room/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/escape-room/blender/build-stats.json');
const comfySpec = readJson('assets-src/escape-room/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/escape-room/comfy/jobs/jobs.json');
const audioManifest = readJson('assets-src/escape-room/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];

// ---- Blender 原创房间（3 间房各 1 个 GLB，CC0-1.0） ----
const notesByModel = {
  'room-study': '烛影书房：整间 6.2m 室内场景（书架/扶手椅/书桌/窗/吊灯/门/保险箱/地球仪/蜡烛组/挂钟/油画与全部 HS_<hotspot> 机关网格；25 种程序化材质；391 对象静态按材质合批）',
  'room-lab': '量子实验室：整间科幻实验室（反应堆/控制台/服务器机柜/断路器/显微镜/白板/防爆门与全部 HS_<hotspot> 网格；17 种程序化材质；294 对象静态合批）',
  'room-cabin': '幽灵船舱：整间木质船舱（舷窗/海图桌/罗盘/无线电/阀门/提灯/密码箱/舱门与全部 HS_<hotspot> 网格；22 种程序化材质；335 对象静态合批）',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/escape-room\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: appRel,
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: 'scripts/escape-room-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创室内场景模型'}；tris=${m.triangles}；objects=${m.objects ?? ''}；src=assets-src/escape-room/blender/${m.name}.blend`,
  });
}

// ---- ComfyUI 出图（主题 PBR 基色 / 图标 / 启动屏；模型全部 approved：Apache-2.0 等宽松许可 输出无限制） ----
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

const texUse = {
  study: ['wall', '书房墙面维多利亚大马士革壁纸（运行时贴到 StudyWallPaper 材质）'],
  lab: ['wall', '量子实验室拉丝金属墙板（运行时贴到 LabWallPanel 材质）'],
  cabin: ['wall', '幽灵船舱斑驳铆接铁板墙（运行时贴到 CabinWall 材质）'],
};
void texUse;
const texNotes = {
  'tex-escape-study-wall': '1024×1024 基色 JPEG（Pillow 转码自 ComfyUI 母版）；书房墙面大马士革壁纸（运行时贴到 StudyWallPaper 材质）；模型全部 approved（宽松商用 输出无限制）',
  'tex-escape-study-floor': '1024×1024 基色 JPEG；书房深胡桃鱼骨拼木地板（运行时贴到 StudyFloor 材质）；模型全部 approved（宽松商用 输出无限制）',
  'tex-escape-lab-wall': '1024×1024 基色 JPEG；量子实验室拉丝金属墙板（运行时贴到 LabWallPanel 材质）；模型全部 approved（宽松商用 输出无限制）',
  'tex-escape-lab-floor': '1024×1024 基色 JPEG；量子实验室深色环氧地面（运行时贴到 LabFloor 材质）；模型全部 approved（宽松商用 输出无限制）',
  'tex-escape-cabin-wall': '1024×1024 基色 JPEG；幽灵船舱铆接铁板墙（运行时贴到 CabinWall 材质）；模型全部 approved（宽松商用 输出无限制）',
  'tex-escape-cabin-floor': '1024×1024 基色 JPEG；幽灵船舱风化橡木甲板（运行时贴到 CabinFloor 材质）；模型全部 approved（宽松商用 输出无限制）',
};
for (const id of Object.keys(texNotes)) {
  addComfy({ id, type: 'texture', publicRel: `assets/textures/${id}.jpg`, jobId: id, derived: true, note: texNotes[id] });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170×2532 WebP（Pillow 缩放）；启动屏与主菜单底图' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532×1170 WebP（Pillow 缩放）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512×512 PWA 图标；由 icon-master 缩放派生' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192×192 PWA 图标' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512×512 maskable 全幅出血图标' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180×180 不透明方形 iOS 图标' });

// ---- 派生法线贴图（由基色亮度高度场周期中心差分派生，CC0-1.0） ----
for (const name of ['study-wall', 'study-floor', 'lab-wall', 'lab-floor', 'cabin-wall', 'cabin-floor']) {
  const rel = appFile(`assets/textures/tex-escape-${name}-normal.png`);
  const info = fileInfo(rel);
  entries.push({
    id: `tex-escape-${name}-normal`,
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: PY_TOOL,
    model: '',
    workflow: 'assets-src/escape-room/process_comfy.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `512×512 派生法线贴图（OpenGL Y+）；由 tex-escape-${name}.jpg 亮度高度场周期中心差分派生；src=tools/comfy/derive_normal.py`,
  });
}

// ---- 程序化音频（3 BGM + 25 SFX，CC0-1.0） ----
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
    workflow: 'assets-src/escape-room/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；peak=${meta.peak}；src=assets-src/escape-room/audio/synth_audio.py`,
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
    workflow: 'assets-src/escape-room/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('package.json').version;
const manifest = {
  app: 'escape-room',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '三间原创密室模型（Blender 5.3.1 程序化建模）、法线贴图与音频（Python 程序化）为本项目原创（CC0-1.0）；ComfyUI 出图（6 张主题 PBR 基色、图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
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
console.log(`[escape-room-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/escape-room/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[escape-room-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);
