#!/usr/bin/env node
// 生成 apps/room-decor/assets.manifest.json（38 个 Blender 原创 GLB / 10 张 ComfyUI 基色贴图 + 图标与启动屏 + 6 张派生法线 / 3 首原创 BGM + 16 个 SFX）
// 并同步 docs/assets-ledger.csv 与 public/sw-assets.json。
// 用法：node scripts/room-decor-manifest.mjs

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'room-decor');
const CREATED = '2026-12-30';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/room-decor/comfy/workflows/z-image-roomdecor.json';
const PY_TOOL = 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/room-decor/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/room-decor/blender/build-stats.json');
const comfySpec = readJson('assets-src/room-decor/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/room-decor/comfy/jobs/jobs.json');
const audioManifest = readJson('apps/room-decor/public/assets/audio/sfx-manifest.json');
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));

const entries = [];
function addEntry(e) {
  entries.push(e);
}

const notesByModel = {
  'room-shell': '房间壳体：地板 RoomFloor + 后墙 RoomBackWall + 左窗墙 RoomLeftWall + 踢脚线 / 顶线 RoomTrim + 发光窗玻璃 WindowGlass + 窗帘杆与两片窗帘 Curtain + 窗外柔光 WindowHalo',
  'sofa-cozy': '云朵沙发（2×1）：圆润宽扶手三人位 + 双靠垫 + 双抱枕 + 搭毯 + 木脚',
  armchair: '单人扶手椅（1×1）：高背 + 双扶手 + 软垫 + 抱枕 + 木脚',
  beanbag: '懒人豆袋（1×1）：双层软糯球体 + 坐垫 + 顶扣',
  'dining-chair': '曲木餐椅（1×1）：曲木靠背 + 木腿 + 横撑',
  stool: '圆木凳（1×1）：三足圆凳 + 黄铜脚踏环',
  'bench-window': '窗边长凳（2×1）：软垫 + 双抱枕 + 下层搁板 + 藤篮',
  'coffee-table': '圆角茶几（1×1）：圆角木面 + 下层板 + 书与咖啡杯',
  'dining-table': '原木餐桌（2×1）：原木桌面 + 桌旗 + 果盘',
  'desk-study': '复古书桌（2×1）：三抽屉 + 黄铜拉手 + 小台灯 + 书与笔筒',
  'side-table': '小边几（1×1）：圆面 + 黄铜细杆 + 花瓶',
  bookshelf: '满墙书架（2×1）：五层隔板 + 36 本书 + 小盆栽与蜡烛',
  'tv-stand': '电视柜（2×1）：双门柜 + 平板电视 + 回音壁',
  'cabinet-low': '矮储物柜（2×1）：藤编嵌板双门 + 黄铜圆钮 + 书与花瓶',
  'cabinet-round': '圆角边柜（1×1）：大圆角柜体 + 圆形门板 + 小瓶',
  wardrobe: '双门衣柜（2×1）：顶线 + 双门嵌板 + 黄铜圆拉手 + 踢脚底座',
  'bed-cozy': '云感双人床（2×2）：软包床头 + 软垫 + 被子 + 双枕 + 搭毯',
  'rug-round': '圆形羊毛毯（3×3）：三层同心圆 + 织纹圈',
  'rug-rect': '几何长地毯（3×2）：奶油内框 + 三个菱形纹样',
  'rug-checker': '格纹小毯（2×2）：6×6 棋盘格 + 边条',
  monstera: '龟背竹（1×1）：陶盆 + 7 片大叶 + 茎秆',
  'fiddle-leaf': '琴叶榕（1×1）：高挑主干 + 9 片大叶 + 陶盆',
  cactus: '仙人掌小盆栽（1×1）：陶盆 + 球体 + 侧臂 + 小粉花',
  'flower-vase': '鲜花花瓶（1×1）：圆肚陶瓶 + 6 朵花 + 叶片',
  'floor-lamp': '钓鱼落地灯（1×1）：圆底座 + 弧形灯杆 + 锥形灯罩 + 发光灯泡',
  'table-lamp': '蘑菇台灯（1×1）：黄铜底座 + 蘑菇灯罩 + 发光灯泡',
  'pendant-lamp': '纸艺吊灯（1×1）：天花吸顶 + 吊线 + 纸灯笼罩 + 发光内芯',
  'candle-set': '香薰烛台（1×1）：黄铜托盘 + 三支高低蜡烛 + 烛焰 + 香薰瓶与藤条',
  'painting-a': '壁画·麦田暖阳（墙面下层，Art 材质绑定 ComfyUI 油画 tex-roomdecor-art-a）',
  'painting-b': '壁画·海岸清晨（墙面下层，Art 材质绑定 tex-roomdecor-art-b）',
  'painting-c': '壁画·静物花束（墙面下层，Art 材质绑定 tex-roomdecor-art-c）',
  'painting-d': '壁画·森林小径（墙面下层，Art 材质绑定 tex-roomdecor-art-d）',
  'wall-shelf': '壁挂搁板（墙面上层 2 列）：双层板 + 黄铜托架 + 书 / 多肉 / 蜡烛 / 小相框',
  'wall-clock': '木框挂钟（墙面上层）：圆环框 + 12 刻度 + 时针分针',
  'mirror-round': '黄铜圆镜（墙面下层）：圆环框 + 镜面 + 内圈亮边',
  'string-lights': '暖光串灯（墙面上层 2 列）：下垂电线 + 7 颗发光灯泡',
  'wall-sconce': '壁灯（墙面下层）：圆形底座 + 锥形灯罩 + 发光灯泡',
  'hanging-plant': '垂吊绿萝（墙面上层）：挂钩 + 麻绳 + 陶盆 + 4 条垂落藤蔓',
};

for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/room-decor\//, '');
  const info = fileInfo(appRel);
  addEntry({
    id: m.name,
    type: 'model',
    file: appRel,
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: 'scripts/room-decor-blender.mjs',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；objects=${m.objects ?? ''}；src=assets-src/room-decor/blender/${m.name}.blend`,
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

const TEX_META = {
  'tex-roomdecor-wall-cream': '1024×1024 奶油原木壁纸基色（RoomBackWall / RoomLeftWall），运行时绑定同名法线并重复平铺',
  'tex-roomdecor-wall-sage': '1024×1024 鼠尾草花园壁纸基色（RoomBackWall / RoomLeftWall），运行时绑定同名法线并重复平铺',
  'tex-roomdecor-wall-dusk': '1024×1024 暮色蓝调壁纸基色（RoomBackWall / RoomLeftWall），运行时绑定同名法线并重复平铺',
  'tex-roomdecor-floor-oak': '1024×1024 暖橡木人字拼地板基色（RoomFloor），运行时绑定同名法线并重复平铺',
  'tex-roomdecor-floor-terrazzo': '1024×1024 奶油水磨石地板基色（RoomFloor），运行时绑定同名法线并重复平铺',
  'tex-roomdecor-floor-walnut': '1024×1024 深胡桃木地板基色（RoomFloor），运行时绑定同名法线并重复平铺',
  'tex-roomdecor-art-a': '1024×1024 油画·麦田暖阳（裁除白边），painting-a 的 Art 材质 map + 菜单缩略图',
  'tex-roomdecor-art-b': '1024×1024 油画·海岸清晨（裁除白边），painting-b 的 Art 材质 map',
  'tex-roomdecor-art-c': '1024×1024 油画·静物花束（裁除白边），painting-c 的 Art 材质 map',
  'tex-roomdecor-art-d': '1024×1024 油画·森林小径（裁除白边），painting-d 的 Art 材质 map',
};
for (const [id, note] of Object.entries(TEX_META)) {
  addComfy({ id, type: 'texture', publicRel: `assets/textures/${id}.jpg`, jobId: id, derived: true, note });
}
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170×2532 WebP（Pillow 缩放）；竖屏启动屏' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532×1170 WebP（Pillow 缩放）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512×512 圆角 PWA 图标；由 icon-master 缩放派生' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192×192 圆角 PWA 图标' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512×512 maskable 全幅出血图标' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180×180 不透明方形 iOS 图标' });

for (const base of ['tex-roomdecor-wall-cream', 'tex-roomdecor-wall-sage', 'tex-roomdecor-wall-dusk', 'tex-roomdecor-floor-oak', 'tex-roomdecor-floor-terrazzo', 'tex-roomdecor-floor-walnut']) {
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
    workflow: 'assets-src/room-decor/process_comfy.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `512×512 派生法线贴图（OpenGL Y+ JPEG）；由 ${base}.jpg 亮度高度场周期差分派生；src=assets-src/room-decor/process_comfy.py`,
  });
}

const BGM_META = {
  'bgm-cream-morning': '奶油晨光原创循环曲：84 BPM，电钢琴暖色七和弦 + 卡林巴五声音阶旋律 + 轻沙锤 + pad 铺底，C 大调',
  'bgm-sage-garden': '鼠尾草花园原创循环曲：78 BPM，木吉他分解和弦 + 长笛感旋律 + 轻打击 + pad，G 大调',
  'bgm-dusk-lounge': '暮色小馆原创循环曲：72 BPM，爵士七和弦电钢琴切分 + 行走贝斯 + 刷子沙沙 + 稀疏旋律，F 大调',
};
const audioTool = 'Python 3.13.16 + numpy 2.5.5 + ffmpeg 9.0.1';
for (const [song, meta] of Object.entries(BGM_META)) {
  const rel = appFile(`assets/audio/bgm-${song.replace(/^bgm-/, '')}.mp3`);
  const info = fileInfo(rel);
  const m = audioManifest.bgm?.[song];
  addEntry({
    id: song,
    type: 'bgm',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: 'assets-src/room-decor/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${m?.seconds ?? '?'}s；${m?.bpm ?? '?'} BPM；${m?.bars ?? '?'} 小节；${meta}`,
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
    workflow: 'assets-src/room-decor/audio/compose_tracks.py',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

const gameVersion = readJson('package.json').version;
const manifest = {
  app: 'room-decor',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: '38 个原创 GLB（房间壳 + 37 件家具 / 灯具 / 墙饰 / 绿植 / 地毯，Blender 5.3.1 程序化建模）、6 张派生法线贴图与 19 段音频（3 首原创循环 BGM + 16 个音效，Python 程序化合成）为本项目原创（CC0-1.0）；ComfyUI 出图（3 张壁纸 + 3 张地板 + 4 张油画 + 图标母版与启动屏）全部由 docs/data/model-licenses.csv 中 approved 的 Z-Image Turbo 系列模型生成（Apache-2.0 等宽松许可，可完全免费商用且输出无使用限制）；无第三方受限素材。',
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
console.log(`[room-decor-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/room-decor/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
console.log(`[room-decor-manifest] ledger apps: ${[...new Set(readFileSync(ledgerPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]))].join(', ')}`);