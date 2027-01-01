#!/usr/bin/env node
// 生成 apps/td3d/assets.manifest.json（16 个 Blender 原创 GLB / 6 张 ComfyUI 主题基色 + 6 张派生法线 / 图标与启动屏 / 程序化 BGM 与 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/td3d-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'td3d');
const CREATED = '2026-12-29';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/td3d/comfy/workflows/z-image-td3d.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/td3d/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/td3d/blender/build-stats.json');
const comfySpec = readJson('assets-src/td3d/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/td3d/comfy/jobs/jobs.json');
const audioManifest = readJson('assets-src/td3d/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];

const notesByModel = {
  'env-grass': '翠风草原浮岛环境和风浮岛：13×9 网格外的四边装饰带（阔叶树/灌木/花丛/小水池/岩石）+ 阶梯浮岩底座 + 待机小浮岩 + 出生石拱传送门 + 终点蓝水晶神龛',
  'env-snow': '霜峰雪原浮岛环境：积雪松林/雪帽冰晶尖塔/冰湖 + 蓝灰岩阶梯底座 + 冰霜拱门与寒蓝终点水晶',
  'env-lava': '熔心火山浮岛环境：黑曜石尖柱/余烬焦树/熔岩池与地缝 + 暗红玄武岩底座 + 符文拱门与烈焰终点水晶',
  'tower-arrow': '穿云箭塔：象牙石基座 + 青蓝木塔身 + 四立柱平台 + 可旋转弩炮头 TdHead + 发光弩箭',
  'tower-cannon': '震地炮台：加固石掩体 + 青铜护板 + 可旋转臼炮头 TdHead（斜仰炮管/炮口余烬/弹药堆）',
  'tower-frost': '霜华冰塔：雪石基座 + 冰晶花瓣 + 可旋转主晶簇 TdHead（蓝水晶 + 寒光环）',
  'tower-tesla': '雷霆线圈：暗石基座 + 铜线圈叠环 + 可旋转放电球 TdHead（双轨道环 + 三电极）',
  'tower-flame': '烈焰熔炉：暗石基座 + 铁箍炉体 + 可旋转火焰盆 TdHead（三簇火焰 + 熔核）',
  'enemy-slime': '青团史莱姆：Q 版半透明翠绿果冻球 + 浅色肚皮 + 水滴叶芽 + 大眼腮红',
  'enemy-runner': '疾影幼狼：靛蓝 Q 版小狼 + 亮青发光耳内与锐眼 + 奶白胸毛/爪 + 蓬尾 + 项圈',
  'enemy-brute': '岩甲巨像：灰石圆胖魔像 + 苔藓斑块 + 琥珀发光眼与胸口熔核 + 巨石拳',
  'enemy-shield': '铁盾卫士：圆胖重甲身躯 + 蓝钢头盔红羽饰 + 正面大盾（金十字/盾心）+ 短剑与披风',
  'enemy-wisp': '幽光精灵：半透明青蓝光球体 + 亮核 + 侧翼光鳍 + 三滴光尾 + 小光冠与发光大眼（飞行怪）',
  'enemy-splitter': '裂变凝胶：紫色大果冻 + 三个分叶与气泡 + 内部两枚金色细胞核 + 大眼笑嘴',
  'enemy-shaman': '萨满祭司：青绿长袍兜帽 + 鹿角木面具（发光眼洞）+ 弯钩法杖与翠绿光球 + 叶片',
  'enemy-titan': '远古泰坦（首领）：黑曜石巨型躯体 + 熔岩胸核/裂纹/脊晶 + 双角王冠 + 巨石肩甲与熔核巨拳',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/td3d\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: appRel,
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: 'scripts/td3d-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；objects=${m.objects ?? ''}；src=assets-src/td3d/blender/${m.name}.blend`,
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

const texNotes = {
  'tex-td3d-grass-ground': '1024×1024 基色 JPEG；翠风草原卡通草地（三叶草/小野花/微缩沙盘质感）；运行时贴到 TdGround 材质',
  'tex-td3d-grass-path': '1024×1024 基色 JPEG；暖米色鹅卵石/青石板小路；运行时贴到流场路径地砖',
  'tex-td3d-snow-ground': '1024×1024 基色 JPEG；雪原风纹雪地与冰晶；运行时贴到 TdGround 材质',
  'tex-td3d-snow-path': '1024×1024 基色 JPEG；冰封蓝灰石板路；运行时贴到流场路径地砖',
  'tex-td3d-lava-ground': '1024×1024 基色 JPEG；深色玄武岩地面 + 细窄熔岩裂缝微光；运行时贴到 TdGround 材质',
  'tex-td3d-lava-path': '1024×1024 基色 JPEG；黑曜石熔岩地砖 + 橙黄发光砖缝；运行时贴到流场路径地砖',
};
for (const id of Object.keys(texNotes)) {
  addComfy({ id, type: 'texture', publicRel: `assets/textures/${id}.jpg`, jobId: id, derived: true, note: texNotes[id] });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170×2532 WebP（Pillow 缩放）；竖屏启动屏' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532×1170 WebP（Pillow 缩放）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512×512 PWA 图标；由 icon-master 缩放派生' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192×192 PWA 图标' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512×512 maskable 全幅出血图标' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180×180 不透明方形 iOS 图标' });

for (const name of ['grass-ground', 'grass-path', 'snow-ground', 'snow-path', 'lava-ground', 'lava-path']) {
  const rel = appFile(`assets/textures/tex-td3d-${name}-normal.jpg`);
  const info = fileInfo(rel);
  entries.push({
    id: `tex-td3d-${name}-normal`,
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: PY_TOOL,
    model: '',
    workflow: 'assets-src/td3d/process_comfy.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `512×512 派生法线贴图（OpenGL Y+ JPEG q90）；由 tex-td3d-${name}.jpg 亮度高度场周期中心差分派生；src=assets-src/td3d/process_comfy.py`,
  });
}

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
    workflow: 'assets-src/td3d/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；peak=${meta.peak}；src=assets-src/td3d/audio/synth_audio.py`,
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
    workflow: 'assets-src/td3d/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('package.json').version;
const manifest = {
  app: 'td3d',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '16 个原创 GLB（3 主题浮岛环境 / 5 塔 / 8 怪，Blender 5.3.1 程序化建模）、法线贴图与 25 段音频（Python 程序化）为本项目原创（CC0-1.0）；ComfyUI 出图（6 张主题地面/路径基色、图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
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
console.log(`[td3d-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/td3d/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[td3d-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);