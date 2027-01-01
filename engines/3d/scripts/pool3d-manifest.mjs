#!/usr/bin/env node
// 生成 apps/pool3d/assets.manifest.json（8 个 Blender 原创 GLB / 15 张 ComfyUI 主题基色 + 12 张派生法线 + 16 张程序化球贴图 / 图标与启动屏 / 3 首 BGM + 15 个 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/pool3d-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'pool3d');
const CREATED = '2026-12-29';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/pool3d/comfy/workflows/z-image-pool3d.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/pool3d/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/pool3d/blender/build-stats.json');
const comfySpec = readJson('assets-src/pool3d/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/pool3d/comfy/jobs/jobs.json');
const audioManifest = readJson('apps/pool3d/public/assets/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];

const notesByModel = {
  table: '清漆台球桌：6 袋口黄铜圈 + 胡桃木/碳纤/黑漆描金三主题共用桌体、拉绒台呢床面、菱形嵌点、青石桌板、6 腿与脚套、铭牌宝石',
  'env-classic': '英伦球房环境：胡桃木护墙板、深绿墙纸、人字拼橡木地板、皮革沙发、书架与台球灯罩、挂画框、奖杯柜等整间装饰',
  'env-neon': '赛博霓虹球房环境：暗色金属墙板、发光网格地板、霓虹灯带与吧台、金属座椅、赛博挂画框等整间装饰',
  'env-royal': '皇室酒红球房环境：酒红丝绒墙布、黑白大理石拼花地板、红色皮沙发、金饰壁柱、宫廷挂画框与烛台等整间装饰',
  cue: '枫木台球杆：黑/彩色握把、铜箍、皮头与尾环，随力度后拉',
  rack: '三角摆球框：木质边框 + 黄铜包角，菜单展示摆球',
  chalk: '巧粉块：蓝色巧粉 + 深色包装，菜单展示',
  trophy: '冠军奖杯：金色杯身 + 双耳 + 黑曜石底座，清台结算装饰',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/pool3d\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: appRel,
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: 'scripts/pool3d-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；objects=${m.objects ?? ''}；src=assets-src/pool3d/blender/${m.name}.blend`,
  });
}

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
  cloth: '台呢基色；运行时贴到 PoolCloth 材质（重复 2.2×1.1）',
  wood: '台球桌与护墙板饰面基色；运行时贴到 PoolWood / EnvWood 材质',
  floor: '球房地板基色；运行时贴到 EnvFloor 材质',
  wall: '球房墙面基色；运行时贴到 EnvWall 材质',
};
for (const theme of ['classic', 'neon', 'royal']) {
  for (const kind of ['cloth', 'wood', 'floor', 'wall']) {
    const id = `tex-pool3d-${theme}-${kind}`;
    addComfy({ id, type: 'texture', publicRel: `assets/textures/${id}.jpg`, jobId: id, derived: true, note: `1024×1024 基色 JPEG（Pillow 由 selected PNG 转换 q88）；${theme} · ${texUse[kind]}` });
  }
  const artId = `tex-pool3d-art-${theme}`;
  addComfy({ id: artId, type: 'texture', publicRel: `assets/textures/${artId}.jpg`, jobId: artId, derived: true, note: `1024×1024 挂画基色 JPEG（Pillow 转换 q88）；${theme} 主题墙面装框挂画，运行时贴到 EnvArt1/2/3 材质` });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170×2532 WebP（Pillow 缩放 q82）；竖屏启动屏' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532×1170 WebP（Pillow 缩放 q82）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512×512 圆角 PWA 图标；由 icon-master 缩放派生' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192×192 圆角 PWA 图标' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512×512 maskable 全幅出血图标' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180×180 不透明方形 iOS 图标' });

for (const theme of ['classic', 'neon', 'royal']) {
  for (const kind of ['cloth', 'wood', 'floor', 'wall']) {
    const base = `tex-pool3d-${theme}-${kind}`;
    const rel = appFile(`assets/textures/${base}-normal.jpg`);
    const info = fileInfo(rel);
    entries.push({
      id: `${base}-normal`,
      type: 'texture',
      file: rel,
      bytes: info.bytes,
      sourceTool: 'procedural',
      toolVersion: PY_TOOL,
      model: '',
      workflow: 'assets-src/pool3d/process_comfy.py',
      prompt: '',
      seed: '',
      license: 'CC0-1.0',
      createdAt: CREATED,
      note: `512×512 派生法线贴图（OpenGL Y+ JPEG q90）；由 ${base}.jpg 亮度高度场 Sobel 周期差分派生；src=assets-src/pool3d/process_comfy.py`,
    });
  }
}

for (let id = 0; id < 16; id += 1) {
  const rel = appFile(`assets/textures/ball-${id}.png`);
  const info = fileInfo(rel);
  entries.push({
    id: `ball-${id}`,
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: PY_TOOL,
    model: '',
    workflow: 'assets-src/pool3d/textures/make_balls.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `512×256 等距柱状球贴图；${id === 0 ? '母球（象牙白 + 红点）' : id <= 8 ? `${id} 号全色球（白底号码斑）` : `${id} 号花色球（白腰带 + 号码斑）`}；src=assets-src/pool3d/textures/make_balls.py`,
  });
}

const BGM_META = {
  classic: { seconds: 32, note: '英伦球房原创 BGM：低音提琴拨奏 + 爵士钢琴 + 轻刷鼓，温暖酒廊氛围' },
  neon: { seconds: 32, note: '赛博霓虹原创 BGM：合成器琶音 + 复古鼓机 + 低频脉冲，霓虹夜场氛围' },
  royal: { seconds: 32, note: '皇室酒红原创 BGM：弦乐铺底 + 竖琴分解和弦 + 定音鼓，宫廷酒会氛围' },
};
const audioTool = 'Python 3.13.16 + numpy 2.5.5 + ffmpeg 9.0.1';
for (const [theme, meta] of Object.entries(BGM_META)) {
  const rel = appFile(`assets/audio/bgm-${theme}.mp3`);
  const info = fileInfo(rel);
  entries.push({
    id: `bgm-${theme}`,
    type: 'bgm',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: 'assets-src/pool3d/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；约 ${meta.seconds}s 循环；${meta.note}；src=assets-src/pool3d/audio/synth_audio.py`,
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
    workflow: 'assets-src/pool3d/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('package.json').version;
const manifest = {
  app: 'pool3d',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '8 个原创 GLB（台球桌 / 三主题球房环境 / 球杆 / 三角框 / 巧粉 / 奖杯，Blender 5.3.1 程序化建模）、16 张球体贴图、12 张法线贴图与 18 段音频（Python 程序化）为本项目原创（CC0-1.0）；ComfyUI 出图（15 张 1024² 主题基色、图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
  entries,
};
const manifestPath = join(appDir, 'assets.manifest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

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
console.log(`[pool3d-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/pool3d/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[pool3d-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);