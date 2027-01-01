#!/usr/bin/env node
// 生成 apps/sokoban3d/assets.manifest.json（汇总 Blender 模型 / ComfyUI 出图 / 程序化音频 / 图标与启动屏）并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/sokoban3d-manifest.mjs

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'sokoban3d');
const CREATED = '2026-12-28';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/sokoban3d/comfy/workflows/z-image-sokoban3d.json';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/sokoban3d/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/sokoban3d/blender/build-stats.json');
const comfySpec = readJson('assets-src/sokoban3d/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/sokoban3d/comfy/jobs/jobs.json');
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const audioManifest = readJson('assets-src/sokoban3d/audio/sfx-manifest.json');

const entries = [];

// ---- Blender 模型 ----
const notesByModel = {
  hero: '主角「小推」发条木偶机器人：桦木身体 + 青绿针织帽 + 橘色围巾 + 发光青色眼 + 背后黄铜发条钥匙',
  crate: '木箱：松木芯体贴 tex-sokoban3d-wood-crate，12 条边框木条 + X 交叉撑 + 铜包角 + 麻绳提手',
  'crate-gold': '归位宝箱：胡桃木芯 + 鎏金边框与包角 + 顶面发光符文 + 正面青色宝石锁',
  'goal-pad': '目标垫：黄铜外环 + 发光暖金圆盘 + 四枚星钉',
  'arrow-tile': '提示箭头（指向 three.js +Z）：青金自发光 V 形箭头',
  plinth: '通用房间基座板（1x1x0.28，场景按棋盘尺寸拉伸并套主题色）：承载棋盘外沿陈设',
  'floor-cabin': '炉火木屋 1x1 地板砖：顶面嵌入 tex-sokoban3d-wood-planks 贴图，厚实倒角积木',
  'wall-cabin': '炉火木屋墙块：灰泥木框（tex-sokoban3d-cabin-wall）+ 石质柱脚 + 深木压顶',
  fireplace: '石砌壁炉：石纹贴图炉体 + 橡木壁炉台 + 拱形炉膛 + 发光柴火火焰 + 壁炉台烛台陶罐',
  bookshelf: '书架：木纹层板 + 彩色书脊 + 顶层小地球仪与金球',
  armchair: '红丝绒扶手椅：卷曲扶手 + 木质椅脚 + 奶油色抱枕',
  lantern: '立式提灯：铁艺灯架 + 暖黄发光玻璃罩 + 四坡小顶',
  rug: '编织地毯：嵌入 tex-sokoban3d-rug-weave 贴图 + 红边 + 奶油流苏',
  'floor-garden': '苔石庭院 1x1 地板砖：嵌入 tex-sokoban3d-stone-cobble 贴图 + 角落青苔',
  'wall-garden': '苔石庭院树篱墙块：石花槽 + 修剪树篱（tex-sokoban3d-hedge-leaf）+ 粉黄白小花瓣点缀',
  fountain: '石喷泉：石纹外池 + 双层水盘 + 发光水面 + 喷泉水柱与水花',
  bench: '花园长椅：木条座面与靠背 + 铁艺椅腿 + 木扶手',
  'lantern-post': '石灯笼：六角石座 + 发光灯室 + 四坡石顶',
  planter: '花箱：木箱体 + 泥土 + 8 株带叶花茎与多彩花朵',
  'floor-ice': '极光冰屋 1x1 地板砖：嵌入 tex-sokoban3d-ice-slab 贴图 + 轻微自发光',
  'wall-ice': '极光冰屋冰砖墙块：冰砖贴图（tex-sokoban3d-ice-block）+ 深冰柱脚 + 积雪压顶',
  'ice-crystal': '发光冰晶簇：深冰岩座 + 6 根六棱冰晶（青色微发光）',
  'snow-pile': '雪堆：三团柔和雪丘 + 冰晶闪点',
  'ice-lantern': '冰灯：六角冰座 + 青白发光灯芯 + 雪顶',
  'igloo-dome': '冰屋穹顶：四层雪砖阶梯穹顶 + 冰环 + 拱形入口隧道 + 暖光门灯',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/sokoban3d\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: m.glb.replace(/^apps\/sokoban3d\//, ''),
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；src=assets-src/sokoban3d/blender/${m.name}.blend`,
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
  ['wood-planks', 'floor-cabin.glb、bookshelf.glb'],
  ['wood-crate', 'crate.glb'],
  ['cabin-wall', 'wall-cabin.glb'],
  ['stone-hearth', 'fireplace.glb'],
  ['stone-cobble', 'floor-garden.glb、fountain.glb'],
  ['hedge-leaf', 'wall-garden.glb'],
  ['ice-slab', 'floor-ice.glb'],
  ['ice-block', 'wall-ice.glb'],
  ['rug-weave', 'rug.glb'],
];
for (const [key, embed] of TEX) {
  addComfy({ id: `tex-sokoban3d-${key}`, type: 'texture', publicRel: `assets/textures/tex-sokoban3d-${key}.jpg`, jobId: `tex-sokoban3d-${key}`, note: `1024x1024 JPEG；嵌入 ${embed}；模型全部 approved（宽松商用 输出无限制）` });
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
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；src=assets-src/sokoban3d/audio/synth_audio.py`,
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
        workflow: 'assets-src/sokoban3d/process_comfy.py',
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
  app: 'sokoban3d',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: 'Blender 原创模型（共享棋子 6、木屋 7、庭院 6、冰屋 6，共 25 个模型）与程序化音频为本项目原创（CC0-1.0）；ComfyUI 出图全部由 docs/data/model-licenses.csv 中 approved 的宽松商用模型生成（Apache-2.0 等 输出无使用限制）。',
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
console.log(`[sokoban3d-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/sokoban3d/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[sokoban3d-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);