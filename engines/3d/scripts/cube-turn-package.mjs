#!/usr/bin/env node
// 旗舰 09 cube-turn（方块转面 / Cube Turn 3D）的 PWA 静态套件打包（npm run package:cube-turn）
// 产出：examples/cube-turn/diorama-<version>-web.zip（解压后任意 HTTPS 静态托管 / 上传 CDN / 作为 PWA 安装）
//      同目录旧版本 zip / 报告自动清理，保证 examples/cube-turn 下只留当前版本一份正式套件。
// 预算（docs/02 §3.2）：PWA 套件 zip ≤ 13 MB 目标 / ≤ 16 MB 硬上限（超出硬上限退出码 1）。
// 内容：apps/diorama/dist 全部文件（index.html、sw.js、sw-assets.json、manifest.webmanifest、icons/、assets/...）
//       + 顶层 README.md（部署与安装说明）+ 仓库 LICENSE 与 THIRD_PARTY_NOTICES.md（分发合规）。
// 纯 Node 实现 ZIP（deflate），不引入任何新依赖；固定时间戳 → 同一输入产出字节一致的 zip。
// 用法：node scripts/diorama-package.mjs [--no-build]（默认先跑 npm run build:cube-turn）

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const slug = 'cube-turn';
const appDir = join(root, 'apps', slug);
const distDir = join(appDir, 'dist');
const outDir = join(root, 'examples', slug);

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = pkg.version || '0.0.0';
const zipName = `${slug}-${version}-web.zip`;
const zipPath = join(outDir, zipName);
const ZIP_SOFT = 13 * 1024 * 1024;
const ZIP_HARD = 16 * 1024 * 1024;

// ---------------------------------------------------------------------------
// 最小 ZIP 实现（store / deflate，UTF-8 文件名，无 zip64 —— 套件 < 16MB 足够）
// ---------------------------------------------------------------------------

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

/**
 * @param {{ name: string, data: Buffer, mtime?: Date }[]} files
 * @returns {Buffer}
 */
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
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28); // extra len
    localParts.push(local, nameBuf, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4); // made by: unix, v3.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); // extra
    central.writeUInt16LE(0, 32); // comment
    central.writeUInt16LE(0, 34); // disk
    central.writeUInt16LE(0, 36); // int attrs
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38); // ext attrs: -rw-r--r--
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
  console.log('[package] building cube-turn（vite build）…');
  execSync('npm run build:cube-turn', { cwd: root, stdio: 'inherit' });
}
if (!existsSync(join(distDir, 'index.html'))) {
  console.error('[package] missing apps/cube-turn/dist/index.html');
  process.exit(1);
}
for (const required of ['sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
  if (!existsSync(join(distDir, required))) {
    console.error(`[package] dist 缺少 ${required}（构建未拷贝 public/？）`);
    process.exit(1);
  }
}

const distFiles = walk(distDir);
const readme = `# 方块转面 CUBE TURN 3D · v${version}（PWA 静态套件）

旗舰 09 · 3D 立体魔方转层益智游戏（限时复原 / 步数挑战 / 每日打乱 · 鎏金 / 胡桃木 / 冰水晶三展台主题 · 射线拾取点面转层 · 六面进度）。解压后在任意 HTTPS 静态服务器（或 localhost）托管本目录即可游玩；
首次打开后可「添加到主屏幕」，离线也能启动（Service Worker 预缓存全部 ${distFiles.length} 个文件）。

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

## 操作

- 触屏：底部 Dock 六面键（上 / 下 / 左 / 右 / 前 / 后）转动对应一层；点 Dock 上的「顺时针 / 逆时针」切换转向；也可直接点魔方上的贴纸面转层（射线拾取）；单指拖拽环绕魔方、双指捏合缩放；提示键给出下一步最优解并在魔方上亮环指路；全屏键进入沉浸全屏。
- 桌面：鼠标拖拽环绕、滚轮缩放、点击贴纸转层；键盘 U / D / L / R / F / B 转面对应一层（按住 Shift 或开启 CapsLock 反向）；H 提示、P / Esc 暂停、Esc 关闭面板。
- 模式：限时复原（60 / 90 / 120 秒内复原六面）· 步数挑战（24 / 28 / 34 步预算内复原）· 每日打乱（每天 0 点刷新，同一天全网同一题面）。
- 主题：鎏金（黄铜展台 + 小王冠）· 胡桃木（木作展台 + 小树苗）· 冰水晶（冰晶展台 + 水晶簇），主菜单可直接切换。

## 许可与来源

- 代码与原创资产（模型、贴图、音频、UI 图）以仓库 \`LICENSE\`（MIT）发布；见随包 \`LICENSE\`。
- 第三方依赖与素材许可见随包 \`THIRD_PARTY_NOTICES.md\`。
- 本地模型生产素材登记见仓库 \`docs/assets-ledger.csv\` 与 \`docs/data/model-licenses.csv\`（仅使用可完全免费商用、输出无限制的宽松许可模型）。
`;;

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
