#!/usr/bin/env node
// 生成 apps/idle-mine3d/assets.manifest.json（22 个 Blender 原创 GLB / 9 张 ComfyUI 基色贴图 + 4 个图标 + 2 张启动屏 + 3 张派生法线 / 3 首原创 BGM + 16 个 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/idle-mine3d-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'idle-mine3d');
const CREATED = '2026-12-30';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/idle-mine3d/comfy/workflows/z-image-idlemine.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/idle-mine3d/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/idle-mine3d/blender/build-stats.json');
const comfySpec = readJson('assets-src/idle-mine3d/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/idle-mine3d/comfy/jobs/jobs.json');
const audioManifest = readJson('apps/idle-mine3d/public/assets/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];
const addEntry = (e) => entries.push(e);

const notesByModel = {
  'mine-cart': '矿车：木车斗 + 钢包边 + 铆钉 + 金矿石堆 + 前灯 Glow；四轮独立节点 Wheel_FL/FR/RL/RR（原点轮心）',
  'rail-segment': '3m 矿轨：双钢轨 + 6 根木枕 + 道钉 + 石砟（沿 Z 方向可平铺）',
  pickaxe: '矿镐：木柄 + 握把缠带 + 双尖钢镐头（原点柄底）',
  miner: 'Q 版矿工：大头 + 黄色安全帽 + 发光矿灯 + 红胡子背带裤；Arm_L / Arm_R 以肩为原点可摆动，右手持镐',
  'crystal-cluster': '巨型水晶簇地标：7 根高低错落紫蓝发光六棱晶柱 + 母岩碎石',
  'ore-vein-crystal': '水晶矿脉：母岩 + 8 根发光六棱晶柱（Crystal0-7 节点）+ 碎石',
  'ore-vein-gold': '金矿脉：母岩 + 9 块金块簇 + 3 条石英脉 + 碎石',
  'ore-vein-lava': '熔岩矿脉：黑曜岩 + 5 个熔核 + 6 条发光熔岩裂纹 + 碎石',
  'support-frame': '矿道木支架：双立柱 + 横梁 + 铁箍 + 斜撑 + 角码 + 挂钩铁环',
  lantern: '矿灯：底座 + 燃油罐 + 玻璃罩发光芯 + 护丝 + 顶盖 + 提环',
  crate: '木箱：箱体 + 三层条板 + 铁角 + 箱盖 + 白色标牌',
  barrel: '木桶：鼓形多段桶身 + 4 道铁箍 + 桶盖 + 木塞',
  stalagmite: '石笋簇：5 根高低错落锥形石笋 + 基座',
  'rock-a': '棱角岩块 A：主岩 + 侧岩 + 小块暖色石',
  'rock-b': '层状岩块 B：三层扁岩叠放',
  ladder: '矿道梯：双木梁 + 8 根横档 + 铁箍',
  signpost: '木路牌：立柱 + 箭头牌 + 告示板 + 顶灯',
  'track-stop': '轨道止挡：双钢柱 + 斜撑 + 横梁 + 缓冲木 + 红色反光片 + 警示条',
  lift: '矿井升降笼：底台 + 四立柱 + 三层围栏 + 栅条 + 顶轮 + 缆绳 + 内灯 + 木箱',
  'gold-pile': '金堆：金块丘 + 5 块狗头金 + 8 枚金币 + 小宝箱',
  torch: '壁挂火把：铁托 + 木柄 + 绳缠 + 双层发光火焰 + 火星',
  'cave-post': '矿道灯柱：粗木柱 + 铁环 + 挑臂 + 斜撑 + 链吊矿灯',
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
    workflow: 'scripts/idle-mine3d-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；nodes=${(m.nodes ?? []).join('/')}；materials=${m.materials ?? ''}；src=assets-src/idle-mine3d/blender/${m.name}.blend`,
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
  'tex-idlemine-cave-crystal': '1024×512 水晶洞窟背景壁画（crystal 主题远墙 / 菜单背景）',
  'tex-idlemine-cave-gold': '1024×512 金矿峡谷背景壁画（gold 主题远墙 / 菜单背景）',
  'tex-idlemine-cave-lava': '1024×512 熔岩深井背景壁画（lava 主题远墙 / 菜单背景）',
  'tex-idlemine-gem-crystal': '1024×1024 水晶主题矿石特写（主题卡 / 结算徽章）',
  'tex-idlemine-gem-gold': '1024×1024 金矿主题矿石特写（主题卡 / 结算徽章）',
  'tex-idlemine-gem-lava': '1024×1024 熔岩主题矿石特写（主题卡 / 结算徽章）',
  'tex-idlemine-wall-crystal': '1024×1024 水晶洞岩壁 PBR 基色（可平铺）',
  'tex-idlemine-wall-gold': '1024×1024 金矿岩壁 PBR 基色（可平铺）',
  'tex-idlemine-wall-lava': '1024×1024 熔岩黑曜岩壁 PBR 基色（可平铺）',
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

for (const base of ['tex-idlemine-wall-crystal', 'tex-idlemine-wall-gold', 'tex-idlemine-wall-lava']) {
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
    workflow: 'assets-src/idle-mine3d/process_comfy.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `512×512 派生法线贴图（OpenGL Y+ JPEG）；由 ${base}.jpg 亮度高度场周期差分派生`,
  });
}

const BGM_META = {
  'bgm-crystal-cavern': '水晶洞原创循环曲：92 BPM，空灵 FM 铃音主旋律 + 冷色 pad + 轻鼓',
  'bgm-gold-gulch': '金矿谷原创循环曲：108 BPM，明亮锯齿拨弦主旋律 + 八分贝斯 + 拍手',
  'bgm-magma-deep': '熔岩井原创循环曲：84 BPM，沉重底鼓 + 低音锯齿 + 暗流铃音',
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
    workflow: 'assets-src/idle-mine3d/audio/compose_tracks.py',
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
    workflow: 'assets-src/idle-mine3d/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('apps/idle-mine3d/package.json').version;
const manifest = {
  app: 'idle-mine3d',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '22 个原创 GLB、3 张派生法线贴图与 19 段音频（3 首原创循环 BGM + 16 个音效，Python 程序化合成）为本项目原创（CC0-1.0）；ComfyUI 出图（3 张洞窟壁画 + 3 张岩壁 + 3 张主题矿石 + 图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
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
console.log(`[idle-mine3d-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/idle-mine3d/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[idle-mine3d-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);