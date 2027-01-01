#!/usr/bin/env node
// 生成 apps/golf3d/assets.manifest.json（14 个 Blender 原创 GLB / 15 张 ComfyUI 主题基色 + 12 张派生法线 + 高尔夫球凹坑法线 / 图标与启动屏 / 3 首 BGM + 16 个 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/golf3d-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'golf3d');
const CREATED = '2026-12-30';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/golf3d/comfy/workflows/z-image-golf3d.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/golf3d/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/golf3d/blender/build-stats.json');
const comfySpec = readJson('assets-src/golf3d/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/golf3d/comfy/jobs/jobs.json');
const audioManifest = readJson('apps/golf3d/public/assets/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];

const notesByModel = {
  green: '球道基座：4.4×6.0 圆角果岭草皮顶面（GolfFairway）+ 象牙白收边（GolfRailTrim）+ 三层石质底座（GolfGround）+ 四角金包角与底脚，app 按球道宽深缩放',
  rail: '围栏单元：1.0 长象牙护栏体（GolfRail）+ 金色压顶与端头嵌条（GolfRailCap），app 沿墙长拉伸拼接',
  corner: '围栏角柱：方柱底座 + 金压顶 + 球形柱头，围栏转角与端头收口',
  windmill: '旋转风车障碍：固定柱座（WindmillBase / Shaft / Collar / Ring / Cap）+ 可绕 y 轴旋转的贯穿横杆转子（WindmillRotor + RotorStripe + RotorHub），app 按 len/width 缩放、按 period 旋转',
  mover: '移动光墙：金属框体（GolfRail）+ 发光核心条（GolfGlow）+ 两端金属端帽，app 沿 x 拉伸并按 amp/period 往复移动',
  bumper: '弹力柱：金色底盘 + 红色弹性柱体（GolfBumper）+ 双圈白环 + 金色球冠，基准半径 0.30，app 按弹力柱半径缩放',
  boost: '加速带：深蓝底板 + 发光 V 形箭头（GolfGlow）+ 金属边条，箭头指向 -z，app 按加速带尺寸缩放并旋转到加速方向',
  'cup-flag': '球洞与旗杆：黑洞杯 + 金杯环（GolfAccent）+ 白色旗杆（GolfPole）+ 红黄三角旗（GolfFlag / FlagHi）+ 金顶珠',
  ball: '高尔夫球：半径 0.055 的 48×24 段 UV 球（GolfBall 白漆清漆），运行时绑定程序化凹坑法线贴图并旋转滚动',
  putter: '推杆：金属杆头 + 深色击球面 + 金色杆底 + 镀铬杆身 + 黑色握把与金环，菜单主视觉与瞄准提示',
  trophy: '冠军奖杯：大理石底座 + 金色铭牌 + 车削杯身与双耳 + 杯口高尔夫球，结算画面',
  'env-garden': '庄园花园场景：两侧修剪绿篱与花簇、四角大树、四盏暖光石灯笼、三层喷泉、踏脚石与玫瑰拱门（130 物件）',
  'env-island': '热带海岛场景：四棵弯斜椰子树与椰果、礁石群、提基火把、冲浪板、海星贝壳、茅草遮阳伞与漂流木（131 物件）',
  'env-space': '太空站场景：四角霓虹能量柱、雷达天线阵、悬浮能量水晶与光环、陨石群、蓝紫行星与星环、着陆坪、太阳能翼板（83 物件）',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/golf3d\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: appRel,
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: 'scripts/golf3d-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；objects=${m.objects ?? ''}；src=assets-src/golf3d/blender/${m.name}.blend`,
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

const WORLDS = ['garden', 'island', 'space'];
const KINDS = ['fairway', 'rail', 'ground', 'sand'];
const texUse = {
  fairway: '果岭草皮基色；运行时贴到 GolfFairway 材质并绑定同名法线，重复平铺',
  rail: '围栏饰面基色；运行时贴到 GolfRail / GolfRailCap 材质并绑定同名法线',
  ground: '球场外地面基色；运行时贴到 GolfGround 材质并绑定同名法线',
  sand: '沙坑基色；运行时贴到沙坑平面材质并绑定同名法线',
};
for (const world of WORLDS) {
  for (const kind of KINDS) {
    const id = `tex-golf3d-${world}-${kind}`;
    addComfy({ id, type: 'texture', publicRel: `assets/textures/${id}.jpg`, jobId: id, derived: true, note: `1024×1024 基色 JPEG（Pillow 由 selected PNG 转换 q88）；${world} · ${texUse[kind]}` });
  }
  const artId = `tex-golf3d-art-${world}`;
  addComfy({ id: artId, type: 'texture', publicRel: `assets/textures/${artId}.jpg`, jobId: artId, derived: true, note: `1024×1024 主题主视觉 JPEG（Pillow 转换 q88）；${world} 世界选择卡与菜单背景画` });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170×2532 WebP（Pillow 缩放 q78）；竖屏启动屏' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532×1170 WebP（Pillow 缩放 q78）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512×512 圆角 PWA 图标；由 icon-master 缩放派生' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192×192 圆角 PWA 图标' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512×512 maskable 全幅出血图标' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180×180 不透明方形 iOS 图标' });

for (const world of WORLDS) {
  for (const kind of KINDS) {
    const base = `tex-golf3d-${world}-${kind}`;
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
      workflow: 'assets-src/golf3d/process_comfy.py',
      prompt: '',
      seed: '',
      license: 'CC0-1.0',
      createdAt: CREATED,
      note: `512×512 派生法线贴图（OpenGL Y+ JPEG q90）；由 ${base}.jpg 亮度高度场 Sobel 周期差分派生；src=assets-src/golf3d/process_comfy.py`,
    });
  }
}

{
  const rel = appFile('assets/textures/golf-ball-normal.jpg');
  const info = fileInfo(rel);
  entries.push({
    id: 'golf-ball-normal',
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: PY_TOOL,
    model: '',
    workflow: 'assets-src/golf3d/textures/make_ball_normal.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: '512×512 高尔夫球凹坑法线贴图（OpenGL Y+ JPEG q92）；四方连续六边形晶格 196 个凹坑高度场周期差分；运行时绑定 GolfBall 材质并重复 2×，src=assets-src/golf3d/textures/make_ball_normal.py',
  });
}

const BGM_META = {
  garden: { note: '庄园花园原创 BGM：3/4 圆舞曲，竖琴分解和弦 + 弦乐铺底 + 长笛旋律 + 铃声，黄金时刻花园氛围' },
  island: { note: '热带海岛原创 BGM：尤克里里反拍扫弦 + 马林巴旋律 + 轻柔贝斯 + 沙锤，阳光海滩雷鬼氛围' },
  space: { note: '太空站原创 BGM：宽 pad 铺底 + 16 分立体声合成器琶音 + 低频脉冲 + 星铃，科幻轨道站氛围' },
};
const audioTool = 'Python 3.13.16 + numpy 2.5.5 + ffmpeg 9.0.1';
for (const [world, meta] of Object.entries(BGM_META)) {
  const rel = appFile(`assets/audio/bgm-${world}.mp3`);
  const info = fileInfo(rel);
  const m = audioManifest.bgm?.[`bgm-${world}`];
  entries.push({
    id: `bgm-${world}`,
    type: 'bgm',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: 'assets-src/golf3d/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${m?.seconds ?? '?'}s 循环；${meta.note}；src=assets-src/golf3d/audio/synth_audio.py`,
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
    workflow: 'assets-src/golf3d/audio/synth_audio.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('package.json').version;
const manifest = {
  app: 'golf3d',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '14 个原创 GLB（球道基座 / 围栏 / 角柱 / 风车 / 移动光墙 / 弹力柱 / 加速带 / 球洞旗杆 / 高尔夫球 / 推杆 / 奖杯 / 三世界环境道具，Blender 5.3.1 程序化建模）、12 张法线贴图、1 张高尔夫球凹坑法线贴图与 19 段音频（Python 程序化）为本项目原创（CC0-1.0）；ComfyUI 出图（15 张 1024² 世界基色与主视觉、图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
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
console.log(`[golf3d-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/golf3d/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[golf3d-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);