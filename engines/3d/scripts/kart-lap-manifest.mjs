#!/usr/bin/env node
// 生成 apps/kart-lap/assets.manifest.json（22 个 Blender 原创 GLB / 12 张 ComfyUI 基色贴图 + 4 个图标 + 2 张启动屏 + 3 张派生法线 / 3 首原创 BGM + 16 个 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/kart-lap-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'kart-lap');
const CREATED = '2026-12-30';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/kart-lap/comfy/workflows/z-image-kartlap.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/kart-lap/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/kart-lap/blender/build-stats.json');
const comfySpec = readJson('assets-src/kart-lap/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/kart-lap/comfy/jobs/jobs.json');
const audioManifest = readJson('apps/kart-lap/public/assets/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];
function addEntry(e) {
  entries.push(e);
}

const notesByModel = {
  kart: '卡丁车：Paint 可换色车身 + 四轮独立节点 Wheel_FL/FR/RL/RR + 车手头盔与号码牌 + 前灯 Glow / 尾灯 GlowRed + 尾翼与排气管',
  'start-arch': '起点拱门：双柱 + 横梁 + 4.9m 高霓虹灯带 + 五灯发车信号 + Banner 横幅面板（运行时绑定主题横幅贴图）',
  grandstand: '观众看台：四级看台 + 座椅 + 观众 + 立柱顶棚 + 灯带',
  palm: '棕榈树：弯曲树干 + 7 片双层棕榈叶 + 椰果',
  lighthouse: '灯塔：红白条纹塔身 + 观景台栏杆 + 发光灯室 + 尖顶',
  'beach-umbrella': '沙滩遮阳伞：条纹伞面 + 伞杆 + 石墩',
  surfboard: '冲浪板：竖立彩绘板 + 白色中线条纹',
  cone: '路锥：橙色锥体 + 白色反光带 + 底座',
  'tire-stack': '轮胎堆：三层轮胎 + 轮毂',
  'neon-tower-a': '霓虹塔 A：18m 主楼 + 青粉霓虹腰线 + 亮窗 + 天线红灯',
  'neon-tower-b': '霓虹塔 B：24m 玻璃塔 + 四角霓虹竖条 + 全息招牌板',
  'neon-arch': '霓虹拱门：双柱 + 横梁 + 青粉紫灯带',
  streetlight: '路灯：灯杆 + 悬臂 + 发光灯头',
  'holo-sign': '全息招牌：灯杆 + 双面 Banner 展板 + 青粉紫霓虹边框',
  'snow-pine': '雪松：三层松枝 + 三层积雪',
  'snow-rock': '雪石：灰岩 + 侧石 + 雪帽',
  'snow-crystal': '冰晶：四根六棱冰柱（Ice 自发光）',
  'snow-lodge': '雪地木屋：石基 + 木墙 + 人字屋顶 + 积雪 + 暖窗 + 烟囱 + 门灯',
  snowman: '雪人：三球身体 + 胡萝卜鼻 + 礼帽 + 围巾 + 树枝手臂',
  flag: '旗杆：白杆 + 三角彩旗',
  billboard: '广告牌：双柱 + Banner 展板 + 金属框 + 顶灯',
  mountain: '远山：主峰 + 雪顶 + 侧峰',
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
    workflow: 'scripts/kart-lap-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；nodes=${(m.nodes ?? []).join('/')}；materials=${m.materials ?? ''}；src=assets-src/kart-lap/blender/${m.name}.blend`,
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
  'tex-kartlap-sky-coast': '1024×512 金湾海岸落日天空全景（coast 主题天穹 / 菜单背景）',
  'tex-kartlap-sky-neon': '1024×512 霓虹都市夜空全景（neon 主题天穹 / 菜单背景）',
  'tex-kartlap-sky-snow': '1024×512 雪山回环清晨天空全景（snow 主题天穹 / 菜单背景）',
  'tex-kartlap-banner-coast': '1024×512 金湾海岸赛事横幅（起点拱门 / 广告牌 / 菜单缩略）',
  'tex-kartlap-banner-neon': '1024×512 霓虹都市赛事横幅（起点拱门 / 全息招牌 / 菜单缩略）',
  'tex-kartlap-banner-snow': '1024×512 雪山回环赛事横幅（起点拱门 / 广告牌 / 菜单缩略）',
  'tex-kartlap-road-coast': '1024×1024 金湾海岸沥青路面基色（可平铺）',
  'tex-kartlap-road-neon': '1024×1024 霓虹都市湿沥青路面基色（可平铺）',
  'tex-kartlap-road-snow': '1024×1024 雪山回环压实雪面基色（可平铺）',
};
for (const [id, note] of Object.entries(TEX_META)) {
  addComfy({ id, type: 'texture', publicRel: `assets/textures/${id}.jpg`, jobId: id, derived: true, note: `${note}（PNG 母版归档 selected/，发布 JPEG）` });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170×2532 WebP；竖屏启动屏' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532×1170 WebP；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512×512 圆角 PWA 图标；由 icon-master 缩放派生' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192×192 圆角 PWA 图标' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512×512 maskable 全幅出血图标' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180×180 不透明方形 iOS 图标' });

for (const base of ['tex-kartlap-road-coast', 'tex-kartlap-road-neon', 'tex-kartlap-road-snow']) {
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
    workflow: 'assets-src/kart-lap/process_comfy.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `512×512 派生法线贴图（OpenGL Y+ JPEG）；由 ${base}.jpg 亮度高度场周期差分派生`,
  });
}

const BGM_META = {
  'bgm-coast-breeze': '金湾海岸原创循环曲：124 BPM，明亮大调 saw 主旋律 + 八分贝斯 + 四拍鼓',
  'bgm-neon-pulse': '霓虹都市原创循环曲：132 BPM，小调 square/saw 合成器主音 + 强拍底鼓 + 八度叠奏',
  'bgm-frost-drift': '雪山回环原创循环曲：118 BPM，铃音主旋律 + 方形贝斯 + 空灵 pad',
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
    workflow: 'assets-src/kart-lap/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${m?.seconds ?? '?'}s；${m?.bpm ?? '?'} BPM；${m?.bars ?? '?'} 小节；${meta}`,
  });
}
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
    workflow: 'assets-src/kart-lap/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('package.json').version;
const manifest = {
  app: 'kart-lap',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '22 个原创 GLB、3 张派生法线贴图与 19 段音频（3 首原创循环 BGM + 16 个音效，Python 程序化合成）为本项目原创（CC0-1.0）；ComfyUI 出图（3 张天空 + 3 张路面 + 3 张横幅 + 图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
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
console.log(`[kart-lap-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/kart-lap/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[kart-lap-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);