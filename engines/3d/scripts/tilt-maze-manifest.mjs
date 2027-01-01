#!/usr/bin/env node
// 生成 apps/tilt-maze/assets.manifest.json（汇总 Blender 模型 / ComfyUI 出图 / 程序化音频 / 图标与启动屏）并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/tilt-maze-manifest.mjs

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'tilt-maze');
const CREATED = '2026-12-27';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/tilt-maze/comfy/workflows/z-image-tilt-maze.json';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/tilt-maze/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/tilt-maze/blender/build-stats.json');
const comfySpec = readJson('assets-src/tilt-maze/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/tilt-maze/comfy/jobs/jobs.json');
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const audioManifest = readJson('assets-src/tilt-maze/audio/sfx-manifest.json');

const entries = [];

// ---- Blender 模型 ----
const notesByModel = {
  'tile-floor': '棋盘地砖 0.92² 倒角石板 + 镶金内嵌板 顶点色 AO（COLOR_0）InstancedSceneBatch 实例化',
  'tile-wall': '迷宫墙体 深玉色倒角块 + 浅石压顶 + 四角金钉 顶点色 AO',
  'tile-pit': '深坑 金属坑框 + 深渊底板 + 四角红色警示灯（坠落后扣时/扣分）',
  'tile-flipper': '翻板桥 黄铜桥板 + 发光条 + 铰链 相位窗口内可通行 关闭时绕铰链翻落',
  'tile-conveyor': '传送带 深色履带 + 三组发光人字箭头（默认指向 +X 由 rotY 转向）',
  'tile-goal': '终点金环台座 石座 + 发光圆心 + 金色圆环 + 四角金珠',
  star: '可收集五角星（X-Z 面立起 厚度 0.09）金属金 + 自发光 运行时绕 Y 旋转',
  ball: '玩家玻璃弹珠 R=0.32 翡翠清漆球（Coat 1.0）+ 赤道/子午金环 + 顶部宝石 运行时按速度滚动',
  mover: '移动挡板 0.34×0.74 枪灰金属 + 顶部/两侧橙色警示发光条 + 四角金钉（axis=z 时场景 rotY=90°）',
  'env-garden': '花园主题基座 苔石玉盘（嵌入 tex-garden-stone 贴图）+ 金环 + 四角灯柱球 + 四向修剪树',
  'env-machine': '机械主题基座 黄铜铭牌盘（嵌入 tex-machine-brass 贴图）+ 四角双层齿轮塔 + 四向管道灯带',
  'env-celestial': '星象主题基座 星空大理石盘（嵌入 tex-celestial-marble 贴图）+ 金环 + 四角蓝晶方尖碑 + 两道倾斜星轨环',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/tilt-maze\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: m.glb.replace(/^apps\/tilt-maze\//, ''),
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；src=assets-src/tilt-maze/blender/${m.name}.blend`,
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

addComfy({ id: 'tex-garden-stone', type: 'texture', publicRel: 'assets/textures/tex-garden-stone.jpg', jobId: 'tex-garden-stone', note: '1024x1024 JPEG；同时嵌入 env-garden.glb；模型全部 approved（宽松商用 输出无限制）' });
addComfy({ id: 'tex-machine-brass', type: 'texture', publicRel: 'assets/textures/tex-machine-brass.jpg', jobId: 'tex-machine-brass', note: '1024x1024 JPEG；同时嵌入 env-machine.glb；模型全部 approved（宽松商用 输出无限制）' });
addComfy({ id: 'tex-celestial-marble', type: 'texture', publicRel: 'assets/textures/tex-celestial-marble.jpg', jobId: 'tex-celestial-marble', note: '1024x1024 JPEG；同时嵌入 env-celestial.glb；模型全部 approved（宽松商用 输出无限制）' });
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
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；src=assets-src/tilt-maze/audio/synth_audio.py`,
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

// ---- 0.17.1 画质 2.1：程序化无缝黄铜甲板贴图（CC0-1.0 / procedural）----
{
  const rel = appFile('assets/textures/tex-machine-floor.jpg');
  const info = fileInfo(rel);
  entries.push({
    id: 'tex-machine-floor',
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0',
    model: 'tools/texture/make_brassfloor.py（4×4 倒角黄铜板 + 铆钉 + 低对比同心车削纹 + 铜绿斑 + 周期噪声细拉丝，四边无缝）',
    workflow: 'tools/texture/make_brassfloor.py',
    prompt: '',
    seed: '20261231',
    license: 'CC0-1.0',
    createdAt: '2026-12-29',
    note: '1024x1024 JPEG；四边无缝；机械主题下层地景平铺（repeat 8，金属度 0.62），替换旧单块铜板平铺造成的风车重复',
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
        workflow: 'assets-src/tilt-maze/process_comfy.py',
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
  app: 'tilt-maze',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: 'Blender 模型与程序化音频为本项目原创（CC0-1.0）；ComfyUI 出图全部由 docs/data/model-licenses.csv 中 approved 的宽松商用模型生成（Apache-2.0 等 输出无使用限制）。',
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
// 保留其它 app 的旧行（lane-runner 等），按 app 前缀去重后本 app 行在前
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
console.log(`[tilt-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/tilt-maze/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[tilt-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);