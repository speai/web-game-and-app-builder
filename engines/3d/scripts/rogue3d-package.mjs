#!/usr/bin/env node
// 0.28.0 旗舰 20 rogue3d（迷你肉鸽 / Rogue Cubes）的 PWA 静态套件打包（npm run package:rogue3d）
// 产出：examples/rogue3d/rogue3d-<version>-web.zip（解压后任意 HTTPS 静态托管 / 上传 CDN / 作为 PWA 安装）
//      同目录旧版本 zip / 报告自动清理，保证 examples/rogue3d 下只留当前版本一份正式套件。
// 预算（docs/02 §3.2）：PWA 套件 zip ≤ 11 MB 目标 / ≤ 14 MB 硬上限（超出硬上限退出码 1）。
// 内容：apps/rogue3d/dist 全部文件（index.html、sw.js、sw-assets.json、manifest.webmanifest、icons/、assets/...）
//       + 顶层 README.md（部署与安装说明）+ 仓库 LICENSE 与 THIRD_PARTY_NOTICES.md（分发合规）。
// 纯 Node 实现 ZIP（deflate），不引入任何新依赖；固定时间戳 → 同一输入产出字节一致的 zip。
// 用法：node scripts/rogue3d-package.mjs [--no-build]（默认先跑 npm run build:rogue3d）

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const slug = 'rogue3d';
const appDir = join(root, 'apps', slug);
const distDir = join(appDir, 'dist');
const outDir = join(root, 'examples', slug);

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = pkg.version || '0.0.0';
const zipName = `${slug}-${version}-web.zip`;
const zipPath = join(outDir, zipName);
const ZIP_SOFT = 11 * 1024 * 1024;
const ZIP_HARD = 14 * 1024 * 1024;

function dosDateTime(date) {
  const year = Math.max(1980, date.getUTCFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
  const dosTime = (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | Math.floor(date.getUTCSeconds() / 2);
  return { dosDate, dosTime };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const file of files) {
    const nameBuf = Buffer.from(file.name.replaceAll('\\', '/'), 'utf8');
    const raw = file.data;
    const crc = crc32(raw);
    const deflated = deflateRawSync(raw, { level: 9 });
    const useDeflate = deflated.length < raw.length;
    const body = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const { dosDate, dosTime } = dosDateTime(file.mtime ?? new Date(Date.UTC(2026, 0, 1)));

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);

    offset += local.length + nameBuf.length + body.length;
  }
  const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, ...centralParts, end]);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

const noBuild = process.argv.includes('--no-build');
if (!noBuild) {
  console.log('[package] building rogue3d（vite build）…');
  execSync('npm run build:rogue3d', { cwd: root, stdio: 'inherit' });
}
if (!existsSync(join(distDir, 'index.html'))) {
  console.error('[package] missing apps/rogue3d/dist/index.html');
  process.exit(1);
}
for (const required of ['sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
  if (!existsSync(join(distDir, required))) {
    console.error(`[package] dist 缺少 ${required}（构建未拷贝 public/？）`);
    process.exit(1);
  }
}

const distFiles = walk(distDir);
const readme = `# 迷你肉鸽 · Rogue Cubes · v${version}（PWA 静态套件）

旗舰 20 · 旗舰级 3D 回合肉鸽（3 个 Blender + ComfyUI 原创 3D 地牢主题：沉眠地牢 dungeon / 霜晶冰窖 ice / 秘典图书馆 library · 冒险十层试炼 / 每日挑战固定种子与主题 ×1.2 倍分 / 无尽冲层三模式 · 回合走位、自动普攻、三选一祝福与 14 种 Build 流派 · 32 件 Blender 原创 GLB 模型与三主题 PBR 贴图 / 壁画 / 法线 · Stage3D HDRI 2.0 + SSAO / Bloom / SMAA + ACES · 3 首原创循环 BGM 与 16 个音效）。
解压后在任意 HTTPS 静态服务器（或 localhost）托管本目录即可游玩；首次打开后可「添加到主屏幕」，离线也能启动（Service Worker 预缓存全部 ${distFiles.length} 个文件）。

## 本地试跑

\`\`\`bash
# 在解压后的目录（含 index.html）执行：
python -m http.server 8080
# 浏览器打开 http://localhost:8080/
\`\`\`

> Service Worker 需要 HTTPS 或 localhost；不要用 file:// 直接双击打开（模块脚本与 fetch 会被浏览器拦截）。

## 部署

- 整个目录原样上传到任意静态托管（对象存储 + CDN、Netlify、Cloudflare Pages、Nginx…），无需后端。
- 需保证 \`sw.js\` 位于站点根路径（或与 \`index.html\` 同级），首次访问注册后即离线可用。
- 升级发布时替换全部文件即可；\`sw.js\` 内 \`VERSION\` 变化会触发客户端缓存更新。
- 画质自适应：默认 auto（ultra → high → smooth 自动降档，帧率低于 45fps 持续触发）；URL 加 \`?governor=0\` 可锁定不降档。
- 白标：编辑 \`game-config.js\` 可替换品牌名 / 配色 / 文案 / 玩法参数（或由 Studio 导出包直接写入）。

## 操作

- 触屏：方向键十字盘走位（支持按住连走与滑动）；右下技能区为星爆 / 回旋 / 圣盾；左下「自动」可开关自动战斗；左上为楼层 / 血量 / 护盾 / 属性，右上为得分与暂停 / 全屏。
- 桌面：方向键或 WASD 走位，空格原地待机，1 / 2 / 3 释放技能，Esc 暂停。
- 模式：冒险十层试炼（沉眠地牢 → 霜晶冰窖 → 秘典图书馆 · 三层一换主题 · 第 10 层魔王）· 每日挑战（每日固定种子与主题，同一起点冲分 ×1.2）· 无尽冲层（不限层数，挑战最高分）。
- 主题：沉眠地牢（火光与紫蓝传送门）· 霜晶冰窖（冰晶与冷青霜雾）· 秘典图书馆（暖金烛光与悬浮魔法书）。

## 许可与来源

- 代码以仓库 \`LICENSE\`（MIT）发布；32 个 Blender 原创 GLB 模型与 19 段程序化音频（3 BGM + 16 SFX）为 CC0-1.0 原创。
- ComfyUI 出图（三主题壁画 / 墙面与地板 PBR 贴图 / 法线 / 图标 / 启动屏）由 approved 的 Apache-2.0 等宽松许可模型生成，输出可免费商用、无使用限制。
- 第三方依赖与素材许可见随包 \`THIRD_PARTY_NOTICES.md\`；资产登记见仓库 \`docs/assets-ledger.csv\`。`;

const files = [];
files.push({ name: `${slug}-${version}/README.md`, data: Buffer.from(readme, 'utf8') });
for (const extra of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  const p = join(root, extra);
  if (existsSync(p)) files.push({ name: `${slug}-${version}/${extra}`, data: readFileSync(p) });
}
for (const full of distFiles) {
  const rel = relative(distDir, full).split(sep).join('/');
  files.push({ name: `${slug}-${version}/${rel}`, data: readFileSync(full) });
}

const zip = buildZip(files);
mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) {
  const staleZip = f.endsWith('.zip') && f !== zipName;
  const staleReport = new RegExp(`^${slug}-.*-web\\.json$`).test(f) && f !== `${slug}-${version}-web.json`;
  if (staleZip || staleReport) {
    console.warn(`[package] removing stale file: ${f}`);
    rmSync(join(outDir, f), { force: true });
  }
}
writeFileSync(zipPath, zip);

const sha256 = createHash('sha256').update(zip).digest('hex');
const report = {
  generatedAt: new Date().toISOString(),
  version,
  file: relative(root, zipPath).replaceAll('\\', '/'),
  bytes: zip.length,
  sha256,
  entries: files.length,
  distFiles: distFiles.length,
};
writeFileSync(join(outDir, `${slug}-${version}-web.json`), `${JSON.stringify(report, null, 2)}\n`);

const MB = 1024 * 1024;
const zipStatus = zip.length > ZIP_HARD ? 'FAIL' : zip.length > ZIP_SOFT ? 'WARN' : 'OK';
console.log(`[package] ${report.file}  ${(zip.length / MB).toFixed(2)} MB  entries=${files.length}  sha256=${sha256.slice(0, 16)}…`);
console.log(`[package] ${zipStatus} 预算（soft ${(ZIP_SOFT / MB).toFixed(0)} MB / hard ${(ZIP_HARD / MB).toFixed(0)} MB，docs/02 §3.2）`);
if (zip.length > ZIP_HARD) process.exitCode = 1;