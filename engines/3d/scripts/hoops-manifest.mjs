#!/usr/bin/env node
// 生成 apps/hoops/assets.manifest.json（汇总 Blender 模型 / ComfyUI 出图 / 程序化音频 / 图标与启动屏）并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/hoops-manifest.mjs

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'hoops');
const CREATED = '2026-12-28';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/hoops/comfy/workflows/z-image-hoops.json';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/hoops/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/hoops/blender/build-stats.json');
const comfySpec = readJson('assets-src/hoops/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/hoops/comfy/jobs/jobs.json');
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const audioManifest = readJson('assets-src/hoops/audio/sfx-manifest.json');

const entries = [];

// ---- Blender 模型 ----
const notesByModel = {
  ball: '篮球：半径 0.17m 橙色皮革球体（清漆皮质）+ 赤道/经线/两条侧弧共 4 道黑色接缝环；场景内原地旋转与挤压',
  'guide-dot': '抛物线引导光点：0.07m 自发光暖白小球（app 克隆 12 枚沿 guideArc 排布）',
  'target-ring': '投篮点地面光环：外环 0.56 + 内环 0.40 + 8 径向刻度 + 4 角括标 + 中心点（金球时由 app 染金）',
  hoop: '篮筐总成（原点在三分线地面，筐心 (0,3.05,-6.0)）：筐 0.48/管 0.04 + 篮板 1.9×1.22 白框投篮框 + 护垫 + 支撑臂 + 立柱 + 底座；独立子对象 Net（12 股×5 层双击螺旋篮网，供空心球摆动）',
  'env-street': '街头球场：15×15 柏油地面（嵌入 tex-hoops-street-asphalt）+ 白线/三秒区/三分弧 + 霓虹涂鸦墙（圆徽/金星/条纹）+ 铁丝网围栏（后+两侧）+ 双臂路灯 + 双串灯 + 木长椅 + 录音机音箱 + 路锥 + 垃圾桶',
  'env-park': '游乐园嘉年华：15×15 彩绘木板地面（嵌入 tex-hoops-park-confetti）+ 摩天轮（独立对象 Wheel 可旋转：半径 4.15 双圈 + 8 辐条 + 8 吊舱 + 16 轮缘灯）+ 糖果灯柱 ×2 + 彩旗灯泡串 + 奖品摊 + 条纹帐篷亭 + 气球束 + 漂浮金星 + 远山',
  'env-beach': '海滩黄昏：15×15 木栈道（嵌入 tex-hoops-beach-boardwalk）+ 沙滩 + 海面 + 4 道浪花 + 三棵棕榈（叶片双面）+ 救生员塔 + 三块冲浪板架 + 4 支提基火把 + 木桩麻绳栏 + 棕榈串灯 + 远处帆船',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/hoops\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: m.glb.replace(/^apps\/hoops\//, ''),
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；src=assets-src/hoops/blender/${m.name}.blend`,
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

addComfy({ id: 'tex-hoops-street-asphalt', type: 'texture', publicRel: 'assets/textures/tex-hoops-street-asphalt.jpg', jobId: 'tex-hoops-street-asphalt', note: '1024x1024 JPEG；同时嵌入 env-street.glb；模型全部 approved（宽松商用 输出无限制）' });
addComfy({ id: 'tex-hoops-park-confetti', type: 'texture', publicRel: 'assets/textures/tex-hoops-park-confetti.jpg', jobId: 'tex-hoops-park-confetti', note: '1024x1024 JPEG；同时嵌入 env-park.glb；模型全部 approved（宽松商用 输出无限制）' });
addComfy({ id: 'tex-hoops-beach-boardwalk', type: 'texture', publicRel: 'assets/textures/tex-hoops-beach-boardwalk.jpg', jobId: 'tex-hoops-beach-boardwalk', note: '1024x1024 JPEG；同时嵌入 env-beach.glb；模型全部 approved（宽松商用 输出无限制）' });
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
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；src=assets-src/hoops/audio/synth_audio.py`,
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

// ---- 0.16.0 视觉升级：派生法线贴图（<tex>-normal.jpg，512² OpenGL Y+，CC0-1.0 / procedural）----
const gameVersion = readJson('package.json').version;
const NORMAL_CREATED = '2026-12-29';
// 0.16.0 视觉升级：篮板原创程序化贴图（CC0-1.0 / procedural），嵌入 hoop.glb 的 BoardAcrylic 材质
{
  const rel = appFile('assets/textures/tex-hoops-backboard.jpg');
  const info = fileInfo(rel);
  entries.push({
    id: 'tex-hoops-backboard',
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0',
    model: 'tools/texture/make_backboard.py（磨砂冰蓝亚克力渐变 + 两侧街球涂鸦斜纹 + HOOPS 字标，2× 超采样）',
    workflow: 'tools/texture/make_backboard.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: NORMAL_CREATED,
    note: '1024x1024 JPEG；嵌入 hoop.glb 的 BoardAcrylic 材质（篮板正面）；原创程序化图形',
  });
}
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
        workflow: 'assets-src/hoops/process_comfy.py',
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
  app: 'hoops',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: 'Blender 模型（含动态摩天轮 Wheel 与独立篮网 Net）与程序化音频为本项目原创（CC0-1.0）；ComfyUI 出图全部由 docs/data/model-licenses.csv 中 approved 的宽松商用模型生成（Apache-2.0 等 输出无使用限制）。',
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
console.log(`[hoops-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/hoops/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[hoops-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);