#!/usr/bin/env node
/**
 * SpecForge Web 应用「能力声明门禁」
 *
 * 目标：manifest 里声明的每一项能力，都必须在运行时源码里有实现证据，并在自动探针里有覆盖证据；
 *      防止新应用"只写标签不做事"或"做了事忘了声明"。
 *
 * 三层校验：
 *   1. 声明层：能力 key 必须来自统一字典；离线 / PWA / 至少一种输出能力为必选基线；
 *   2. 实现层：逐项能力用静态规则核对运行时模板（localStorage、Canvas/PNG、SVG、CSV、音频、分享等）；
 *   3. 探针层：probe-webapps 必须登记该应用（APPS + INTERACTIONS），并对导出的能力有真实下载 / 交互检查；
 *      通用基线（无障碍、双语、三视口离线、主题、零远程）由 probe-webapps 逐应用覆盖。
 *
 * 用法：
 *   node scripts/audit-web-capabilities.mjs
 *   node scripts/audit-web-capabilities.mjs --json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TEMPLATES = path.join(ROOT, 'engines', 'web', 'templates');
const RUNTIME = path.join(ROOT, 'engines', 'web', 'src', 'templates');
const PROBE = path.join(ROOT, 'scripts', 'probe-webapps.mjs');
const ADAPTER = path.join(ROOT, 'packages', 'engine-adapters', 'src', 'engineweb.ts');
const OUT = path.join(ROOT, 'docs', 'probes', '2027-01-01-web-capabilities.json');

const KNOWN_CAPS = ['offline', 'pwa', 'audio', 'image-export', 'svg-export', 'audio-export', 'storage', 'share-link', 'csv-export'];
const REQUIRED_CAPS = ['offline', 'pwa'];

/** 每项能力在运行时源码里的实现证据（正则全部命中才算通过）。 */
const IMPL_RULES = {
  offline: [
    { label: '调用 appShell 生成自包含单文件', re: /appShell\s*\(/ },
    { label: '无远程脚本 / 样式 / 导入', re: /^(?![\s\S]*<script[^>]+src\s*=)(?![\s\S]*<link[^>]+href\s*=\s*["']https?:)(?![\s\S]*fetch\s*\(\s*["']https?:)(?![\s\S]*url\s*\(\s*["']?https?:)/ },
  ],
  pwa: [
    { label: '模板由 appShell 输出完整 HTML（PWA 套件复用同一成品）', re: /appShell\s*\(/ },
  ],
  storage: [
    { label: '使用 localStorage 持久化', re: /localStorage/ },
    { label: '存储 key 使用 sfweb:<slug> 命名空间', re: /sfweb:/ },
  ],
  'image-export': [
    { label: '使用 Canvas 生成位图', re: /createElement\(['"]canvas['"]\)/ },
    { label: '通过 toBlob / toDataURL 输出图片', re: /toBlob\s*\(|toDataURL\s*\(/ },
    { label: '下载 PNG 文件', re: /\.png['"]/ },
  ],
  'svg-export': [
    { label: '生成 SVG 字符串', re: /<svg[\s>]/ },
    { label: '以 image/svg+xml 导出', re: /image\/svg\+xml/ },
    { label: '下载 SVG 文件', re: /\.svg['"]/ },
  ],
  'audio-export': [
    { label: '输出音频 Blob 或数据', re: /audio\/(wav|mpeg|webm|ogg)|\.wav['"]|\.mp3['"]/ },
  ],
  'csv-export': [
    { label: '构造 CSV 文本', re: /text\/csv/ },
    { label: '下载 .csv 文件', re: /\.csv['"]/ },
  ],
  'share-link': [
    { label: '复制 / 生成分享文本或链接', re: /clipboard|location\.hash|shareBtn|navigator\.share/i },
  ],
  audio: [
    { label: '使用 Web Audio 或 <audio> 播放声音', re: /AudioContext|<audio/ },
  ],
};

/** 探针层证据：probe-webapps 必须出现的能力相关检查片段（全局覆盖 + 每应用登记）。 */
const PROBE_RULES = {
  offline: ['导出单文件离线 file:// 三视口'],
  pwa: ['PWA 套件 ZIP'],
  storage: ['本地存储'],
  'image-export': ['PNG 导出', 'poster.png', 'palette.png'],
  'svg-export': ['palette.svg', '.svg'],
  'csv-export': ['split-bill.csv', 'quiz-results.csv', '.csv'],
  'share-link': ['复制', 'share'],
  audio: ['播放', 'AudioContext'].filter(Boolean),
};

const problems = [];
const rel = (p) => p.slice(ROOT.length + 1).replaceAll('\\', '/');
const manifests = fs
  .readdirSync(TEMPLATES, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(TEMPLATES, d.name, 'manifest.json')))
  .map((d) => JSON.parse(fs.readFileSync(path.join(TEMPLATES, d.name, 'manifest.json'), 'utf8')))
  .sort((a, b) => a.slug.localeCompare(b.slug));

const probeSrc = fs.readFileSync(PROBE, 'utf8');
const adapterSrc = fs.readFileSync(ADAPTER, 'utf8');

if (!/withServiceWorker/.test(adapterSrc) || !/serviceWorkerJs/.test(adapterSrc) || !/manifest\.webmanifest/.test(adapterSrc)) {
  problems.push('adapter 缺少 PWA 导出链路（withServiceWorker / serviceWorkerJs / manifest.webmanifest）');
}
if (!/exportSingle/.test(adapterSrc) || !/exportZip/.test(adapterSrc)) problems.push('adapter 缺少 single / zip 导出实现');

const report = { generatedAt: new Date().toISOString(), total: manifests.length, passed: 0, failed: 0, apps: [], problems };

for (const m of manifests) {
  const slug = m.slug;
  const appProblems = [];
  const runtimePath = path.join(RUNTIME, `${slug}.ts`);
  if (!fs.existsSync(runtimePath)) {
    appProblems.push(`缺少运行时模板 engines/web/src/templates/${slug}.ts`);
    report.apps.push({ slug, ok: false, problems: appProblems });
    continue;
  }
  if (m.slug !== path.basename(path.dirname(path.join(TEMPLATES, slug, 'manifest.json')))) {
    appProblems.push('manifest slug 与目录名不一致');
  }
  const src = fs.readFileSync(runtimePath, 'utf8');
  const caps = Array.isArray(m.capabilities) ? m.capabilities : [];
  if (!caps.length) appProblems.push('manifest 未声明任何能力');
  for (const c of caps) {
    if (!KNOWN_CAPS.includes(c)) appProblems.push(`未知能力 key：${c}`);
    const rules = IMPL_RULES[c];
    if (!rules) continue;
    for (const rule of rules) {
      if (!rule.re.test(src)) appProblems.push(`能力 ${c} 缺少实现证据：${rule.label}`);
    }
  }
  for (const req of REQUIRED_CAPS) {
    if (!caps.includes(req)) appProblems.push(`缺少必选基线能力声明：${req}`);
  }
  if (!caps.some((c) => !REQUIRED_CAPS.includes(c))) {
    appProblems.push('除 offline / pwa 外至少声明一项可验证能力（音频 / 存储 / 导出 / 分享）');
  }
  if (caps.includes('storage') && !/sfweb:/.test(src)) appProblems.push('声明了 storage 但未使用 sfweb: 命名空间');
  if (!/lang\s*===\s*['"]en['"]|en\s*=\s*input\.lang\s*===\s*['"]en['"]/.test(src)) {
    appProblems.push('缺少双语运行时分支（en = input.lang === "en"）');
  }
  if (!/[\u3400-\u9fff]/.test(src)) appProblems.push('缺少中文文案字典（双语不完整）');
  if (!/class="skip-link"/.test(src) || !/<h1[\s>]/.test(src)) appProblems.push('缺少无障碍基线（skip-link 与唯一 h1）');
  if (!/@media/.test(src)) appProblems.push('缺少响应式 @media 规则');
  if (!/prefers-reduced-motion/.test(src) && !/prefers-reduced-motion/.test(fs.readFileSync(path.join(ROOT, 'engines/web/src/kit.ts'), 'utf8'))) {
    appProblems.push('缺少 prefers-reduced-motion 降级（由 kit / 模板提供）');
  }
  // manifest 双语字段
  for (const k of ['title', 'titleEn', 'tagline', 'taglineEn', 'summary', 'summaryEn']) {
    if (typeof m[k] !== 'string' || !m[k].trim()) appProblems.push(`manifest 缺少或为空的字段：${k}`);
  }
  if (!m.license || !m.license.code || !m.license.assets || !m.license.assetsEn) appProblems.push('manifest 许可说明缺少双语字段');
  // 探针登记
  if (!new RegExp(`['"]?${slug}['"]?\\s*:`).test(probeSrc) || !probeSrc.includes(`slug: '${slug}'`) && !probeSrc.includes(`slug: "${slug}"`)) {
    // APPS 条目使用 { slug: 'xxx' } 形式
    if (!new RegExp(`slug:\\s*['"]${slug}['"]`).test(probeSrc)) appProblems.push('probe-webapps APPS 未登记该应用');
  }
  const interPatterns = [
    new RegExp(`['"]?${slug}['"]?\\s*:`),
    new RegExp(`slug\\s*===\\s*['"]${slug}['"]`),
  ];
  if (!interPatterns.some((re) => re.test(probeSrc))) appProblems.push('probe-webapps 缺少该应用的交互或专项断言');
  // 能力 ↔ 探针证据（对导出的每项能力：探针文件里要有对应真实检查线索）
  for (const c of caps) {
    const needles = PROBE_RULES[c] || [];
    if (needles.length && !needles.some((n) => probeSrc.includes(n))) {
      appProblems.push(`能力 ${c} 缺少探针证据（probe-webapps 未出现：${needles.join(' / ')}）`);
    }
  }
  if (appProblems.length) problems.push(`${slug}: ${appProblems.join('；')}`);
  const ok = appProblems.length === 0;
  if (ok) report.passed += 1;
  else report.failed += 1;
  report.apps.push({ slug, ok, capabilities: caps, problems: appProblems });
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`\n[audit-web-capabilities] ${report.passed}/${report.total} 个 Web 应用通过能力声明门禁`);
  for (const a of report.apps) {
    console.log(`  ${a.ok ? '✓' : '✗'} ${a.slug.padEnd(15)} ${a.ok ? a.capabilities.join(', ') : a.problems.join('；')}`);
  }
  console.log(`  报告 → ${rel(OUT)}`);
}
if (report.failed > 0) {
  console.error(`\n能力声明门禁失败：${report.failed} 个应用存在问题`);
  process.exit(1);
}
