#!/usr/bin/env node
/**
 * SpecForge Web 应用「能力声明门禁」2.0（2027-01-01 扩容：能力字典 9 → 15，60 个应用）
 *
 * 目标：manifest 里声明的每一项能力，都必须在运行时源码里有实现证据，并在自动探针里有覆盖证据；
 *      防止新应用"只写标签不做事"或"做了事忘了声明"。
 *
 * 3 层校验：
 *   1. 声明层：能力 key 必须来自统一字典（15 项）；离线 / PWA / 至少一种输出能力为必选基线；
 *   2. 实现层：
 *      - 旧 12 个应用（手写运行时）：沿用逐项静态规则核对模板源码；
 *      - 新 48 个 Curio 应用（共享 Curio Kit 2.0 prelude）：模板源码必须真实调用对应 helper（usage 规则），
 *        且该 helper 在 engines/web/src/curio.ts 里的实现证据必须命中（impl 规则），缺一不可；
 *   3. 探针层：
 *      - 旧 12 个应用：probe-webapps.mjs 的 APPS + INTERACTIONS 登记（原逻辑不变）；
 *      - 新 48 个应用：scripts/probes/webapps/<slug>.mjs 契约必须存在，且声明的每项能力在契约里都有
 *        对应 exports 项或布尔开关（禁止空声明）。
 *   通用基线（无障碍、双语、三视口离线、主题、零远程）由 probe-webapps 逐应用覆盖。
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
const CURIO_RUNTIME = path.join(ROOT, 'engines', 'web', 'src', 'curio.ts');
const PROBE = path.join(ROOT, 'scripts', 'probe-webapps.mjs');
const CURIO_PROBE_DIR = path.join(ROOT, 'scripts', 'probes', 'webapps');
const ADAPTER = path.join(ROOT, 'packages', 'engine-adapters', 'src', 'engineweb.ts');
const OUT = path.join(ROOT, 'docs', 'probes', '2027-01-01-web-capabilities.json');

export const KNOWN_CAPS = [
  'offline',
  'pwa',
  'audio',
  'image-export',
  'svg-export',
  'audio-export',
  'storage',
  'share-link',
  'csv-export',
  'json-export',
  'json-import',
  'file-import',
  'webm-export',
  'midi-export',
  'print',
];
const REQUIRED_CAPS = ['offline', 'pwa'];

/** 旧 12 个应用：每项能力在模板源码里的实现证据（正则全部命中才算通过）。 */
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

/** 新 48 个 Curio 应用：模板源码必须真实调用对应 helper（usage） */
const CURIO_USAGE_RULES = {
  offline: /renderCurio\s*\(/,
  pwa: /renderCurio\s*\(/,
  storage: /store(Get|Set|Del)\s*\(|localStorage/,
  'image-export': /savePng\s*\(|savePdfFromCanvas\s*\(|canvasBlob\s*\(/,
  'svg-export': /saveSvg\s*\(/,
  'audio-export': /saveWav\s*\(/,
  'csv-export': /saveCsv\s*\(/,
  'share-link': /shareLink\s*\(|readShare\s*\(|copyText\s*\(/,
  audio: /playTone\s*\(|playNoise\s*\(|AudioContext|new Audio\s*\(/,
  'json-export': /saveJson\s*\(/,
  'json-import': /readJsonFile\s*\(/,
  'file-import': /readJsonFile\s*\(|readTextFile\s*\(|type=["']file["']/,
  'webm-export': /saveWebm\s*\(/,
  'midi-export': /saveMidi\s*\(/,
  print: /window\.print\s*\(|@media\s+print|savePdfFromCanvas\s*\(|savePdf\s*\(/,
};

/** 新 48 个 Curio 应用：共享 Curio Kit 2.0 prelude 里的实现证据（impl，全部命中才算通过） */
const CURIO_IMPL_RULES = {
  offline: [
    { label: 'renderCurio 经 appShell 输出自包含单文件', re: /appShell\s*\(/ },
    { label: 'Curio 运行时无远程脚本 / 远程样式 / 远程 fetch', re: /^(?![\s\S]*<script[^>]+src\s*=)(?![\s\S]*<link[^>]+href\s*=\s*["']https?:)(?![\s\S]*fetch\s*\(\s*["']https?:)(?![\s\S]*url\s*\(\s*["']?https?:)/ },
  ],
  pwa: [{ label: 'renderCurio 经 appShell 输出完整 HTML（PWA 套件复用同一成品）', re: /appShell\s*\(/ }],
  storage: [
    { label: 'localStorage 持久化', re: /localStorage/ },
    { label: 'sfweb:<slug>: 命名空间', re: /sfweb:/ },
  ],
  'image-export': [
    { label: 'Canvas 生成位图 / 读取像素', re: /createElement\(['"]canvas['"]\)|canvasBlob\s*\(/ },
    { label: 'toBlob / toDataURL 输出图片', re: /toBlob\s*\(|toDataURL\s*\(/ },
    { label: 'image/png MIME', re: /image\/png/ },
  ],
  'svg-export': [{ label: 'image/svg+xml MIME', re: /image\/svg\+xml/ }],
  'audio-export': [{ label: 'WAV / 音频 Blob 输出', re: /audio\/wav/ }],
  'csv-export': [{ label: 'text/csv MIME', re: /text\/csv/ }],
  'share-link': [{ label: '剪贴板复制 / hash 分享', re: /navigator\.clipboard|location\.hash|history\.replaceState/ }],
  audio: [{ label: 'Web Audio（AudioContext）', re: /AudioContext/ }],
  'json-export': [{ label: 'application/json MIME', re: /application\/json/ }],
  'json-import': [{ label: 'FileReader + JSON.parse 本地读取', re: /FileReader[\s\S]*JSON\.parse|JSON\.parse[\s\S]*FileReader/ }],
  'file-import': [{ label: 'FileReader 本地读取 + 文件 input', re: /FileReader/ }, { label: '读取用户选择的文件', re: /input\.files|type=["']file["']/ }],
  'webm-export': [
    { label: 'MediaRecorder + canvas.captureStream', re: /MediaRecorder[\s\S]*captureStream|captureStream[\s\S]*MediaRecorder/ },
    { label: 'video/webm MIME', re: /video\/webm/ },
  ],
  'midi-export': [{ label: '标准 MIDI 文件（MThd 头 / audio/midi）', re: /0x4D,\s*0x54,\s*0x68,\s*0x64|audio\/midi/ }],
  print: [
    { label: 'PDF 导出（savePdfFromCanvas / application/pdf）', re: /application\/pdf/ },
  ],
};

/** 旧 12 个应用：探针层证据（probe-webapps 必须出现的能力相关检查片段） */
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
const curioSrc = fs.readFileSync(CURIO_RUNTIME, 'utf8');

if (!/withServiceWorker/.test(adapterSrc) || !/serviceWorkerJs/.test(adapterSrc) || !/manifest\.webmanifest/.test(adapterSrc)) {
  problems.push('adapter 缺少 PWA 导出链路（withServiceWorker / serviceWorkerJs / manifest.webmanifest）');
}
if (!/exportSingle/.test(adapterSrc) || !/exportZip/.test(adapterSrc)) problems.push('adapter 缺少 single / zip 导出实现');

const report = {
  generatedAt: new Date().toISOString(),
  total: manifests.length,
  passed: 0,
  failed: 0,
  capabilityCount: KNOWN_CAPS.length,
  legacy: 0,
  curio: 0,
  apps: [],
  problems,
};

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
  const isCurio = Boolean(m.curioType);
  if (isCurio) report.curio += 1;
  else report.legacy += 1;
  const caps = Array.isArray(m.capabilities) ? m.capabilities : [];
  if (!caps.length) appProblems.push('manifest 未声明任何能力');
  for (const c of caps) {
    if (!KNOWN_CAPS.includes(c)) appProblems.push(`未知能力 key：${c}`);
    if (isCurio) {
      const usage = CURIO_USAGE_RULES[c];
      const impl = CURIO_IMPL_RULES[c];
      if (!usage) continue;
      if (!usage.test(src)) appProblems.push(`能力 ${c} 在模板源码里没有真实调用对应 helper / 字段（usage 规则未命中）`);
      for (const rule of impl || []) {
        if (!rule.re.test(curioSrc)) appProblems.push(`能力 ${c} 共享 Curio Kit 缺少实现证据：${rule.label}`);
      }
    } else {
      const rules = IMPL_RULES[c];
      if (!rules) {
        // 旧 12 个应用只允许原 9 项能力字典（新能力只能给新应用使用）
        appProblems.push(`旧应用声明了 2.0 新能力 ${c}（请改用 Curio 运行时或移除声明）`);
        continue;
      }
      for (const rule of rules) {
        if (!rule.re.test(src)) appProblems.push(`能力 ${c} 缺少实现证据：${rule.label}`);
      }
    }
  }
  for (const req of REQUIRED_CAPS) {
    if (!caps.includes(req)) appProblems.push(`缺少必选基线能力声明：${req}`);
  }
  if (!caps.some((c) => !REQUIRED_CAPS.includes(c))) {
    appProblems.push('除 offline / pwa 外至少声明一项可验证能力（音频 / 存储 / 导出 / 分享）');
  }
  if (!/lang\s*===\s*['"]en['"]|en\s*=\s*input\.lang\s*===\s*['"]en['"]/.test(src)) {
    appProblems.push('缺少双语运行时分支（en = input.lang === "en"）');
  }
  if (!/[\u3400-\u9fff]/.test(src)) appProblems.push('缺少中文文案字典（双语不完整）');
  if (!/class="skip-link"/.test(src) || !/<h1[\s>]/.test(src)) {
    if (!isCurio) appProblems.push('缺少无障碍基线（skip-link 与唯一 h1）');
  }
  if (!/@media/.test(src) && !isCurio) appProblems.push('缺少响应式 @media 规则');
  if (!/prefers-reduced-motion/.test(src) && !/prefers-reduced-motion/.test(fs.readFileSync(path.join(ROOT, 'engines/web/src/kit.ts'), 'utf8')) && !/prefers-reduced-motion/.test(curioSrc)) {
    appProblems.push('缺少 prefers-reduced-motion 降级（由 kit / 模板提供）');
  }
  // manifest 双语字段
  for (const k of ['title', 'titleEn', 'tagline', 'taglineEn', 'summary', 'summaryEn']) {
    if (typeof m[k] !== 'string' || !m[k].trim()) appProblems.push(`manifest 缺少或为空的字段：${k}`);
  }
  if (!m.license || !m.license.code || !m.license.assets || !m.license.assetsEn) appProblems.push('manifest 许可说明缺少双语字段');

  if (isCurio) {
    // ---- 新 48 个应用：独立契约模块 scripts/probes/webapps/<slug>.mjs ----
    const probePath = path.join(CURIO_PROBE_DIR, `${slug}.mjs`);
    if (!fs.existsSync(probePath)) {
      appProblems.push(`缺少独立探针契约 scripts/probes/webapps/${slug}.mjs`);
    } else {
      const contract = fs.readFileSync(probePath, 'utf8');
      if (!new RegExp(`slug:\\s*["']${slug}["']`).test(contract)) appProblems.push('探针契约 slug 不一致');
      for (const c of caps) {
        if (c === 'offline') {
          if (!/offline:\s*true/.test(contract)) appProblems.push('探针契约缺少 offline: true');
        } else if (c === 'pwa') {
          if (!/pwa:\s*true/.test(contract)) appProblems.push('探针契约缺少 pwa: true');
        } else if (c === 'storage') {
          if (!/storage:\s*true/.test(contract)) appProblems.push('探针契约缺少 storage: true');
        } else if (c === 'audio') {
          if (!/audio:\s*true/.test(contract)) appProblems.push('探针契约缺少 audio: true');
        } else if (c === 'share-link') {
          if (!/share:\s*true/.test(contract)) appProblems.push('探针契约缺少 share: true');
        } else if (!new RegExp(`["']cap["']\\s*:\\s*["']${c}["']`).test(contract)) {
          appProblems.push(`探针契约缺少能力 ${c} 的导出 / 输入项（exports[].cap）`);
        }
      }
      // 契约里出现的每个导出项，也必须在 manifest 里声明过（反向一致）
      for (const mm of contract.matchAll(/["']cap["']\s*:\s*["']([a-z-]+)["']/g)) {
        if (!caps.includes(mm[1])) appProblems.push(`探针契约声明了能力 ${mm[1]}，但 manifest 未声明`);
      }
    }
  } else {
    // ---- 旧 12 个应用：沿用 APPS + INTERACTIONS 登记检查 ----
    if (!/APPS/.test(probeSrc) || (!probeSrc.includes(`slug: '${slug}'`) && !probeSrc.includes(`slug: "${slug}"`) && !new RegExp(`slug:\\s*['"]${slug}['"]`).test(probeSrc))) {
      appProblems.push('probe-webapps APPS 未登记该应用');
    }
    const interPatterns = [new RegExp(`['"]?${slug}['"]?\\s*:`), new RegExp(`slug\\s*===\\s*['"]${slug}['"]`)];
    if (!interPatterns.some((re) => re.test(probeSrc))) appProblems.push('probe-webapps 缺少该应用的交互或专项断言');
    for (const c of caps) {
      const needles = PROBE_RULES[c] || [];
      if (needles.length && !needles.some((n) => probeSrc.includes(n))) {
        appProblems.push(`能力 ${c} 缺少探针证据（probe-webapps 未出现：${needles.join(' / ')}）`);
      }
    }
  }

  if (appProblems.length) problems.push(`${slug}: ${appProblems.join('；')}`);
  const ok = appProblems.length === 0;
  if (ok) report.passed += 1;
  else report.failed += 1;
  report.apps.push({ slug, kind: isCurio ? 'curio' : 'legacy', ok, capabilities: caps, problems: appProblems });
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`\n[audit-web-capabilities] ${report.passed}/${report.total} 个 Web 应用通过能力声明门禁（old ${report.legacy} + curio ${report.curio} · ${report.capabilityCount} 项能力）`);
  for (const a of report.apps) {
    if (!a.ok || process.argv.includes('--verbose')) console.log(`  ${a.ok ? '✓' : '✗'} ${a.slug.padEnd(22)} ${a.ok ? a.capabilities.join(', ') : a.problems.join('；')}`);
  }
  console.log(`  ✓ 通过 ${report.passed} 个应用（--verbose 查看逐项能力）；报告 → ${rel(OUT)}`);
}
if (report.failed > 0) {
  console.error(`\n能力声明门禁失败：${report.failed} 个应用存在问题`);
  process.exit(1);
}
