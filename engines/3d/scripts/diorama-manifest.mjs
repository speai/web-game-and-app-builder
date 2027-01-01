#!/usr/bin/env node
// 生成 apps/diorama/assets.manifest.json（汇总 Blender 模型 / ComfyUI 出图 / 程序化音频 / 图标与启动屏）并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/diorama-manifest.mjs

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'diorama');
const CREATED = '2026-12-28';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/diorama/comfy/workflows/z-image-diorama.json';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/diorama/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/diorama/blender/build-stats.json');
const comfySpec = readJson('assets-src/diorama/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/diorama/comfy/jobs/jobs.json');
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const audioManifest = readJson('assets-src/diorama/audio/sfx-manifest.json');

const entries = [];

// ---- Blender 模型 ----
const notesByModel = {
  'base-island': '木质展示底座单元（1×1×0.20，黄铜护角；app 按 (size+0.9)² 拉伸铺在地形砖下方）',
  'tile-grass': '草地地形砖 1×1×0.46：土体 + tex-diorama-grass 草顶 + 草绿包边',
  'tile-sand': '沙滩地形砖：暖砂石侧壁 + tex-diorama-sand 顶面',
  'tile-water': '海水地形砖：深青水体 + 下沉 0.055 的 tex-diorama-water 发光水面 + 四边白色浪花线',
  'tile-rock': '岩石地形砖：灰岩侧壁 + tex-diorama-rock 顶面 + 四角小岩包与青苔斑',
  'tile-path': '小路地形砖：砂土侧壁 + tex-diorama-path 鹅卵石顶面',
  'house-cottage': '奶油小屋：灰泥墙 + 珊瑚瓦四坡顶 + 烟囱 + 暖光窗与花箱 + 木门台阶',
  'house-cabin': '尖顶木屋：木板 A 字陡屋面 + 三角山墙大暖窗 + 门廊平台 + 铁烟囱管 + 柴堆',
  'windmill': '风车：石基座 + 灰泥锥塔 + 珊瑚瓦帽顶；独立节点 Blades（轮毂为原点，四臂白帆带珊瑚帆缘，app 绕本地 Z 轴旋转）',
  'lighthouse': '灯塔：石基座 + 白红相间锥塔 + 环形外廊栏杆 + 三连发光灯室 + 红顶与黄铜顶珠',
  'tower-stone': '石塔：石砖圆塔 + 八角垛口 + 内平台 + 旗杆珊瑚旗 + 暖光窗与木门',
  'chapel': '小教堂：灰泥中殿 + 珊瑚双坡瓦顶 + 钟楼尖顶十字架 + 玫瑰窗 + 两侧高窗 + 拱门',
  'cafe': '咖啡屋：平屋顶珊瑚女儿墙 + 条纹遮阳篷 + 售卖大窗 + 屋顶招牌/烟囱/盆栽 + 露天圆桌与条纹遮阳伞',
  'barn': '谷仓：红色墙体 + 灰蓝折线屋顶 + 白色 X 叉门 + 阁楼干草窗 + 白筒仓（珊瑚穹顶）',
  'tree-pine': '松树：三层圆锥松枝（深/中/浅绿）+ 棕干 + 松果点缀',
  'tree-oak': '橡树：粗干分枝 + 四团球冠（深浅绿）+ 5 颗红苹果',
  'tree-sakura': '樱花树：弯枝 + 四团粉冠（深/中/浅粉）+ 花团高光 + 地面落瓣',
  'tree-palm': '棕榈：四段弯干 + 8 片羽状叶 + 顶芽 + 3 颗椰果（只种沙滩）',
  'tree-birch': '白桦：白干黑环纹 + 分枝 + 四团鹅黄嫩叶冠 + 地面落叶',
  'bush': '灌木丛：三团叠翠 + 顶团亮绿 + 粉黄小花点',
  'flowers': '花丛：土台 + 7 片宽叶 + 7 株五瓣花（7 色）+ 2 朵花苞',
  'reeds': '芦苇：水面涟漪环 + 5 根香蒲（棕色蒲棒）+ 5 片长叶',
  'dock': '栈桥：5 块木板桥面 + 纵梁 + 4 根木桩桩帽 + 缆绳 + 救生圈 + 系船柱 + 小木桶',
  'boat': '小帆船：珊瑚/白分色船体 + 甲板 + 船尾暖光小舱 + 桅杆 + 主帆/前帆（珊瑚横条）+ 桅顶旗 + 船头灯',
  'rock-s': '礁石：三块低矮礁岩 + 白色浪花环与浪沫',
  'rock-l': '巨石：主石 + 两块伴石 + 顶部青苔毯 + 三朵小白花',
  'fence': '栅栏：两根立柱柱帽 + 双横档 + 6 根尖头栅栏板 + 木踏板',
  'bench': '长椅：3 条木板座面 + 2 条后仰靠背 + 铁艺椅脚/扶手（左右两榀）',
  'lamp': '路灯：圆形底座 + 锥形灯杆 + 黄铜环 + 发光玻璃灯笼（四角铁框）+ 四坡小顶顶珠',
  'well': '水井：石砖井圈 + 水面 + 井沿 + 双立柱 + 横轴摇把 + 绳与木桶 + 珊瑚双坡瓦顶 + 井边小花',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/diorama\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: m.glb.replace(/^apps\/diorama\//, ''),
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；src=assets-src/diorama/blender/${m.name}.blend`,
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

const TEX = [
  ['grass', 'tile-grass.glb'],
  ['sand', 'tile-sand.glb'],
  ['water', 'tile-water.glb'],
  ['rock', 'tile-rock.glb'],
  ['path', 'tile-path.glb'],
  ['plaster', 'house-cottage / chapel / cafe / house-cabin / windmill 等建筑'],
  ['roof', 'house-cottage / chapel / barn 之外的珊瑚瓦建筑（cottage / chapel / cafe 等）'],
  ['wood', 'base-island / house-cabin / dock / bench 等'],
  ['stone', 'tower-stone / well / barn 筒仓等'],
];
for (const [key, embed] of TEX) {
  addComfy({ id: `tex-diorama-${key}`, type: 'texture', publicRel: `assets/textures/tex-diorama-${key}.jpg`, jobId: `tex-diorama-${key}`, note: `1024x1024 JPEG；嵌入 ${embed}；模型全部 approved（宽松商用 输出无限制）` });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170x2532 WebP（Pillow 缩放）；启动屏与主菜单背景' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532x1170 WebP（Pillow 缩放）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512x512 圆角透明角；由 icon-master 裁剪缩放加圆角蒙版' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192x192 圆角透明角' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512x512 全幅出血 maskable 安全区 80%' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180x180 不透明方形 iOS 自行切圆角' });

// ---- 程序化音频 ----
const audioTool = 'Python 3.13.16 + numpy 2.5.5 + ffmpeg 9.0.1';
for (const [id, meta] of Object.entries(audioManifest.bgm)) {
  const rel = appFile(meta.file);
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
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；src=assets-src/diorama/audio/synth_audio.py`,
  });
}
for (const [cue, meta] of Object.entries(audioManifest.sfx)) {
  const rel = appFile(meta.file);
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

// ---- 0.17.0 画质 2.0：程序化云海贴图（CC0-1.0 / procedural），浮空沙盘下方云海层 ----
{
  const rel = appFile('assets/textures/tex-diorama-cloudsea.png');
  const info = fileInfo(rel);
  entries.push({
    id: 'tex-diorama-cloudsea',
    type: 'texture',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0',
    model: 'tools/texture/make_cloudsea.py（周期 value-noise fbm 域扭曲 + 阈值塑形 + 冷蓝云谷/亮白云顶渐变，四边无缝）',
    workflow: 'tools/texture/make_cloudsea.py',
    prompt: '',
    seed: '20261229',
    license: 'CC0-1.0',
    createdAt: '2026-12-29',
    note: '1024x1024 RGBA PNG；四边无缝；浮空沙盘下方半透明云海层（unlit 平面三向平铺，随昼夜/天气换色）',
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
        workflow: 'assets-src/diorama/process_comfy.py',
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
  app: 'diorama',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: 'Blender 原创模型（地形 6、建筑 8、植被 8、装饰 8，共 30 个模型）与程序化音频为本项目原创（CC0-1.0）；ComfyUI 出图（9 张贴图 + 图标 + 2 张启动屏）全部由 docs/data/model-licenses.csv 中 approved 的宽松商用模型生成（Apache-2.0 等 输出无使用限制）。',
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
console.log(`[diorama-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/diorama/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[diorama-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);