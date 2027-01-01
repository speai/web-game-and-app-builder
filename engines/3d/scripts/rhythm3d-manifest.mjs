#!/usr/bin/env node
// 生成 apps/rhythm3d/assets.manifest.json（13 个 Blender 原创 GLB / 15 张 ComfyUI 主题基色与主视觉 + 9 张派生法线 / 图标与启动屏 / 3 首原创 BGM + 16 个 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/rhythm3d-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'rhythm3d');
const CREATED = '2026-12-30';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/rhythm3d/comfy/workflows/z-image-rhythm3d.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/rhythm3d/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/rhythm3d/blender/build-stats.json');
const comfySpec = readJson('assets-src/rhythm3d/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/rhythm3d/comfy/jobs/jobs.json');
const audioManifest = readJson('apps/rhythm3d/public/assets/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];

const notesByModel = {
  stage: '主舞台：双层台面（RhythmStageBody / RhythmStageFloor）+ 背墙与霓虹灯带（RhythmStageWall / RhythmTrim）+ 双侧桁架塔 + 大屏框体与发光玻璃（RhythmScreen）+ 四只摇头灯灯筒与灯片（SpotCan / SpotLens），app 按主题材质名换色并绑定舞台墙贴图',
  lane: '发光音轨面板：单轨道长条玻璃面板（RhythmLanePanel）+ 两侧霓虹边条（RhythmNeon / RhythmNeon2），app 在三条轨道各克隆一份并按主题换色、绑定音轨贴图',
  'judge-line': '判定线：贯穿三轨的金属横梁 + 中央发光判定条（RhythmJudgeHot）+ 外发光晕（RhythmJudgeGlow），命中瞬间放大脉冲',
  note: '常规音符：切面宝石体（RhythmNoteGem）+ 底部灯环（RhythmNoteGlow），三轨各克隆一份并按轨道着色',
  'gold-note': '金音符：镶金边的稀有宝石（RhythmGold + RhythmNoteGlow），额外 +500 分并触发金色粒子',
  speaker: '舞台音箱：箱体 + 低音与高音扬声器单元（RhythmSpeakerCone / RhythmSpeakerRing），舞台两侧各两只共四只',
  truss: '灯光桁架：交叉撑杆 + 灯架横梁（RhythmTruss + RhythmTrussGlow），舞台顶部与两侧',
  'eq-bar': '均衡器光柱单元：底座 + 发光柱体（RhythmEqGlow），舞台后方 8 根，随节拍起伏',
  ring: '命中光环：圆形光环（RhythmRing）+ 内圈亮边，命中时在判定点扩散（3 轨池 × 3 + 金色 3）',
  trophy: '冠军奖杯：金色杯身（RhythmTrophy）+ 底座与铭牌，结算画面在舞台中央展示',
  'env-neon': '霓虹夜店场景：镜面舞池地面（RhythmEnvFloor）+ 霓虹拱门 + 旋转迪斯科球（DiscoBall）+ 环绕灯柱与卡座（68 物件）',
  'env-cyber': '复古赛博场景：棕榈剪影 + 条纹落日（SunDisc）+ 霓虹网格墙 + 复古街机与灯牌（DiscoCut 动画部件），68 物件',
  'env-cosmic': '星门舞台场景：巨型星门环（StarGate0..2 三层旋转）+ 环绕行星与水晶柱（StationRing）+ 星尘粒子，83 物件',
};

function addEntry(e) {
  entries.push(e);
}

for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/rhythm3d\//, '');
  const info = fileInfo(appRel);
  addEntry({
    id: m.name,
    type: 'model',
    file: appRel,
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: 'scripts/rhythm3d-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；objects=${m.objects ?? ''}；src=assets-src/rhythm3d/blender/${m.name}.blend`,
  });
}

function addComfy({ id, type, publicRel, jobId, note, derived = false, license = 'Apache-2.0' }) {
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
    license,
    createdAt: CREATED,
    note,
  });
}

const THEMES = ['neon', 'cyber', 'cosmic'];
const KINDS = ['floor', 'lane', 'wall'];
const texUse = {
  floor: '舞台环境地面基色；运行时贴到 RhythmEnvFloor 材质并绑定同名法线，重复平铺',
  lane: '音轨面板基色；运行时贴到 RhythmLanePanel 材质并绑定同名法线',
  wall: '舞台背墙基色；运行时贴到 RhythmStageWall 材质并绑定同名法线',
};
const themeName = { neon: '霓虹夜店', cyber: '复古赛博', cosmic: '星门' };
for (const theme of THEMES) {
  for (const kind of KINDS) {
    const id = `tex-rhythm3d-${theme}-${kind}`;
    addComfy({
      id,
      type: 'texture',
      publicRel: `assets/textures/${id}.jpg`,
      jobId: id,
      derived: true,
      note: `1024×1024 基色 JPEG（Pillow 由 selected PNG 转换）；${themeName[theme]} · ${texUse[kind]}`,
    });
  }
  const artId = `tex-rhythm3d-art-${theme}`;
  addComfy({
    id: artId,
    type: 'texture',
    publicRel: `assets/textures/${artId}.jpg`,
    jobId: artId,
    derived: true,
    note: `1024×1024 主题主视觉 JPEG（Pillow 转换）；${themeName[theme]} 舞台大屏 RhythmScreen 的 map + emissiveMap 与菜单歌曲缩略图`,
  });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170×2532 WebP（Pillow 缩放）；竖屏启动屏' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532×1170 WebP（Pillow 缩放）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512×512 圆角 PWA 图标；由 icon-master 缩放派生' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192×192 圆角 PWA 图标' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512×512 maskable 全幅出血图标' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180×180 不透明方形 iOS 图标' });

for (const theme of THEMES) {
  for (const kind of KINDS) {
    const base = `tex-rhythm3d-${theme}-${kind}`;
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
      workflow: 'assets-src/rhythm3d/process_comfy.py',
      prompt: '',
      seed: '',
      license: 'CC0-1.0',
      createdAt: CREATED,
      note: `512×512 派生法线贴图（OpenGL Y+ JPEG）；由 ${base}.jpg 亮度高度场周期差分派生；src=assets-src/rhythm3d/process_comfy.py`,
    });
  }
}

const BGM_META = {
  'neon-pulse': { note: '霓虹夜店原创曲目：128 BPM 四踩迪斯科鼓 + 放克贝斯 + 合成铜管切分 + 琶音，大调明快' },
  'cyber-drift': { note: '复古赛博原创曲目：140 BPM 合成波鼓机 + 驱动贝斯线 + 复古主音锯齿 + 宽 pad，小调推进' },
  'starlight-rush': { note: '星门原创曲目：152 BPM 高速电子鼓 + 星光铃音琶音 + 和声铺底 + 副歌高扬，收官曲' },
};
const audioTool = 'Python 3.13.16 + numpy 2.5.5 + ffmpeg 9.0.1';
for (const [song, meta] of Object.entries(BGM_META)) {
  const rel = appFile(`assets/audio/bgm-${song}.mp3`);
  const info = fileInfo(rel);
  const m = audioManifest.bgm?.[`bgm-${song}`];
  addEntry({
    id: `bgm-${song}`,
    type: 'bgm',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: 'assets-src/rhythm3d/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${m?.seconds ?? '?'}s；${m?.bpm ?? '?'} BPM；${m?.bars ?? '?'} 小节；${m?.notes ?? '?'} 音符谱面；${meta.note}；src=assets-src/rhythm3d/audio/compose_tracks.py`,
  });
}
for (const [cue, meta] of Object.entries(audioManifest.sfx)) {
  const rel = appFile(`assets/audio/${meta.file}`);
  const info = fileInfo(rel);
  addEntry({
    id: `sfx-${cue}`,
    type: 'sfx',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: 'assets-src/rhythm3d/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('package.json').version;
const manifest = {
  app: 'rhythm3d',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '13 个原创 GLB（主舞台 / 音轨面板 / 判定线 / 音符 / 金音符 / 音箱 / 灯光桁架 / 均衡器光柱 / 命中光环 / 奖杯 / 三主题舞台环境，Blender 5.3.1 程序化建模）、9 张法线贴图与 19 段音频（3 首原创曲目 BGM + 16 个音效，Python 程序化合成）为本项目原创（CC0-1.0）；ComfyUI 出图（9 张 1024² 主题基色 + 3 张主题主视觉、图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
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
console.log(`[rhythm3d-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/rhythm3d/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[rhythm3d-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);