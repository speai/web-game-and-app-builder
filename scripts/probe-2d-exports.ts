/**
 * SpecForge · 2D 全模板导出探针（P3）
 * 对 123 个 2D 模板 × 4 个素材档位（standard / rich / light / none）逐一调用统一适配器导出单文件，
 * 并对全部 123 个模板导出 PWA 套件（standard，另对 89 个有 L2 底纹的模板导出 rich），
 * 校验素材引用、b64 去重、外置 assets/、SW 预缓存、README 署名与体积门限（建议门限见 thresholds）。
 *
 * 运行：npm run probe:2d（esbuild 打包后 node 执行）
 * 产物：docs/probes/2026-12-31-2d-export-probe.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdapter2d, clearRuntimeCache2d, type CatalogFile, type PwaIconRenderer, type EngineAdapter } from '../packages/engine-adapters/src/index';
import { createNodeSource } from '../packages/engine-adapters/src/source-node';
import { readStoredZip } from '../engines/2d/apps/studio/src/zip';

const ROOT = process.env.SPECFORGE_ROOT || process.cwd();
const OUT = path.join(ROOT, 'docs', 'probes', '2026-12-31-2d-export-probe.json');
const MB = 1024 * 1024;
const KB = 1024;
const catalog = JSON.parse(readFileSync(path.join(ROOT, 'catalog', 'catalog.json'), 'utf8')) as CatalogFile;
const src = createNodeSource(ROOT);
const adapter: EngineAdapter = createAdapter2d(catalog);
const stubIcons: PwaIconRenderer = {
  render: async (_glyph, _look, size) => {
    const b = new Uint8Array(512);
    b[0] = 0x89; b[1] = 0x50; b[2] = 0x4e; b[3] = 0x47; b[4] = size & 0xff; b[5] = (size >> 8) & 0xff;
    return b;
  },
};
const thresholds = {
  note: '建议门限（docs/03 待拍板项的建议值，本探针按此核验）：standard 软 2.5 MB / 硬 4 MB；rich 软 2.6 MB / 硬 4.2 MB；light 0.8 MB；none 0.75 MB；PWA standard 软 2.2 MB；PWA rich 软 2.3 MB；PWA 硬 3 MB',
  singleStandardSoft: 2.5 * MB,
  singleStandardHard: 4.0 * MB,
  singleRichSoft: 2.6 * MB,
  singleRichHard: 4.2 * MB,
  singleLightMax: 0.8 * MB,
  singleNoneMax: 0.75 * MB,
  pwaStandardSoft: 2.2 * MB,
  pwaRichSoft: 2.3 * MB,
  pwaHard: 3.0 * MB,
};

const failures: string[] = [];
const fail = (slug: string, msg: string) => failures.push(`${slug}: ${msg}`);
const countOf = (s: string, re: RegExp) => (s.match(re) ?? []).length;
const stats = (arr: number[]) => {
  const s = [...arr].sort((a, b) => a - b);
  const sum = s.reduce((a, b) => a + b, 0);
  return { n: s.length, min: s[0], median: s[Math.floor(s.length / 2)], max: s[s.length - 1], mean: Math.round(sum / s.length), total: sum };
};
const fmt = (o: { min: number; median: number; max: number; total: number; mean: number }) => ({
  ...o,
  minKB: +(o.min / KB).toFixed(1),
  medianKB: +(o.median / KB).toFixed(1),
  maxKB: +(o.max / KB).toFixed(1),
  meanKB: +(o.mean / KB).toFixed(1),
  totalMB: +(o.total / MB).toFixed(2),
});

async function main() {
  const entries = adapter.listTemplates();
  if (entries.length !== 123) throw new Error(`期望 123 个 2D 模板，实际 ${entries.length}`);
  const startedAt = new Date().toISOString();
  const perTemplate: Array<Record<string, unknown>> = [];
  const sizes: Record<'standard' | 'rich' | 'light' | 'none', number[]> = { standard: [], rich: [], light: [], none: [] };
  const pwaSizes: { standard: number[]; rich: number[] } = { standard: [], rich: [] };
  const pwaFileStats = { keyart: [] as number[], bgm: [] as number[], texture: [] as number[], html: [] as number[] };

  for (const entry of entries) {
    const slug = entry.slug;
    const base = adapter.getDefaultConfig(entry);
    const hasTexture = entry.category.id !== 'puzzle';
    const row: Record<string, unknown> = { slug, category: entry.category.id, hasTexture };
    // 单文件 4 档
    for (const mode of ['standard', 'rich', 'light', 'none'] as const) {
      const cfg = { ...base, assetMode: mode };
      const valid = adapter.validateConfig(entry, cfg);
      if (!valid.ok) fail(slug, `${mode} 配置校验失败：${valid.errors.map((e) => e.message).join('; ')}`);
      const res = await adapter.exportSingle(entry, cfg, src);
      const bytes = res.totalBytes;
      const html = new TextDecoder().decode(res.files[0]!.bytes);
      sizes[mode].push(bytes);
      row[mode] = { bytes, kb: +(bytes / KB).toFixed(1) };
      if (mode === 'none') {
        if (html.includes('id="sf-keyart"')) fail(slug, 'none 档不应含 #sf-keyart');
        if (html.includes('id="sf-bgm"')) fail(slug, 'none 档不应含 #sf-bgm');
        if (html.includes('"assets":')) fail(slug, 'none 档不应含 assets 字段');
        if (bytes > thresholds.singleNoneMax) fail(slug, `none 档 ${(bytes / KB).toFixed(0)} KB 超建议门限 ${thresholds.singleNoneMax / KB} KB`);
      } else if (mode === 'light') {
        if (!html.includes('id="sf-keyart"')) fail(slug, 'light 档缺 #sf-keyart');
        if (countOf(html, /data:image\/webp;base64,/g) !== 1) fail(slug, `light 档应仅 1 份内联图（实际 ${countOf(html, /data:image\/webp;base64,/g)}）`);
        if (html.includes('id="sf-bgm"') || html.includes('data:audio/mpeg;base64,')) fail(slug, 'light 档不应含 BGM');
        if (!html.includes(`"mode":"light"`)) fail(slug, 'light 档缺 mode 标记');
        if (bytes > thresholds.singleLightMax) fail(slug, `light 档 ${(bytes / KB).toFixed(0)} KB 超建议门限 ${thresholds.singleLightMax / KB} KB`);
      } else {
        const images = countOf(html, /data:image\/webp;base64,/g);
        const audios = countOf(html, /data:audio\/mpeg;base64,/g);
        const expectImages = mode === 'rich' && hasTexture ? 2 : 1;
        if (!html.includes('id="sf-keyart"')) fail(slug, `${mode} 档缺 #sf-keyart`);
        if (!html.includes('id="sf-bgm"') || !html.includes('id="sf-bgm-ctl"')) fail(slug, `${mode} 档缺 BGM/控制器`);
        if (images !== expectImages) fail(slug, `${mode} 档内联图 ${images} 份，期望 ${expectImages}`);
        if (audios !== 1) fail(slug, `${mode} 档内联 BGM ${audios} 份，期望 1（base64 只内联一份）`);
        if (html.includes('"keyArt":"data:') || html.includes('"bgm":"data:') || html.includes('"texture":"data:')) fail(slug, `${mode} 档 __GAME_CONFIG__ 重复内联 base64`);
        if (!html.includes(`2d:${slug}:keyart`)) fail(slug, `${mode} 档缺 keyart 署名`);
        if (!html.includes(`"mode":"${mode}"`)) fail(slug, `${mode} 档缺 mode 标记`);
        if (!html.includes('SpecForge Asset Forge ·')) fail(slug, `${mode} 档缺 Asset Forge 署名注释`);
        if (mode === 'rich') {
          if (hasTexture) {
            if (!html.includes(`2d:${slug}:texture`)) fail(slug, 'rich 档缺 L2 底纹署名');
            if (!html.includes('center/512px repeat')) fail(slug, 'rich 档背景缺 512px 平铺层');
            if (bytes <= (row.standard as { bytes: number }).bytes) fail(slug, 'rich 档应大于 standard 档');
          } else if (images !== 1 || html.includes(`2d:${slug}:texture`)) {
            fail(slug, 'puzzle 模板不应含 L2 底纹');
          }
        }
        if (mode === 'standard' && bytes > thresholds.singleStandardHard) fail(slug, `standard 档 ${(bytes / MB).toFixed(2)} MB 超硬门限 4 MB`);
        if (mode === 'standard' && bytes > thresholds.singleStandardSoft) fail(slug, `standard 档 ${(bytes / MB).toFixed(2)} MB 超软门限 2.5 MB`);
        if (mode === 'rich' && bytes > thresholds.singleRichHard) fail(slug, `rich 档 ${(bytes / MB).toFixed(2)} MB 超硬门限 4.2 MB`);
        if (mode === 'rich' && bytes > thresholds.singleRichSoft) fail(slug, `rich 档 ${(bytes / MB).toFixed(2)} MB 超软门限 2.6 MB`);
      }
    }
    // PWA standard（全部 123）
    const pwaStd = await adapter.exportZip(entry, base, src, 'pwa', stubIcons);
    const zipBytes = pwaStd.totalBytes;
    pwaSizes.standard.push(zipBytes);
    const files = readStoredZip(pwaStd.files[0]!.bytes);
    const names = files.map((f) => f.name);
    const get = (n: string) => files.find((f) => f.name === n)?.data;
    const html = new TextDecoder().decode(get('index.html'));
    const sw = new TextDecoder().decode(get('sw.js'));
    const readme = new TextDecoder().decode(get('README.txt'));
    const key = get('assets/keyart.webp');
    const bgm = get('assets/bgm.mp3');
    for (const req of ['index.html', 'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png', 'assets/keyart.webp', 'assets/bgm.mp3', 'README.txt']) {
      if (!names.includes(req)) fail(slug, `PWA standard 缺 ${req}`);
    }
    if (!key || !bgm) fail(slug, 'PWA standard 缺外置素材字节');
    if (html.includes('data:image/webp;base64,') || html.includes('data:audio/mpeg;base64,')) fail(slug, 'PWA index 仍含内联素材 data URL');
    if (!html.includes('assets/keyart.webp') || !html.includes('assets/bgm.mp3')) fail(slug, 'PWA index 未引用外置素材');
    if (!sw.includes("'./assets/keyart.webp'") || !sw.includes("'./assets/bgm.mp3'")) fail(slug, 'SW 未预缓存外置素材');
    if (!readme.includes('CC BY 4.0') || !readme.includes('SpecForge Contributors') || !readme.includes('assets/bgm.mp3')) fail(slug, 'README 缺署名或外置素材清单');
    if (zipBytes > thresholds.pwaStandardSoft) fail(slug, `PWA standard ${(zipBytes / KB).toFixed(0)} KB 超软门限 ${thresholds.pwaStandardSoft / KB} KB`);
    pwaFileStats.keyart.push(key?.length ?? 0);
    pwaFileStats.bgm.push(bgm?.length ?? 0);
    pwaFileStats.html.push(html.length);
    row.pwaStandard = { bytes: zipBytes, kb: +(zipBytes / KB).toFixed(1), files: names.length, keyartBytes: key?.length ?? 0, bgmBytes: bgm?.length ?? 0, htmlBytes: html.length };
    // PWA rich（89 个有 L2 底纹的模板）
    if (hasTexture) {
      const pwaRich = await adapter.exportZip(entry, { ...base, assetMode: 'rich' }, src, 'pwa', stubIcons);
      const rfiles = readStoredZip(pwaRich.files[0]!.bytes);
      const rnames = rfiles.map((f) => f.name);
      const rsw = new TextDecoder().decode(rfiles.find((f) => f.name === 'sw.js')!.data);
      const rhtml = new TextDecoder().decode(rfiles.find((f) => f.name === 'index.html')!.data);
      if (!rnames.includes('assets/texture.webp')) fail(slug, 'PWA rich 缺 assets/texture.webp');
      if (!rsw.includes("'./assets/texture.webp'")) fail(slug, 'SW 未预缓存 texture');
      if (!rhtml.includes('assets/texture.webp')) fail(slug, 'PWA rich index 未引用 texture');
      if (pwaRich.totalBytes > thresholds.pwaRichSoft) fail(slug, `PWA rich ${(pwaRich.totalBytes / KB).toFixed(0)} KB 超软门限 ${thresholds.pwaRichSoft / KB} KB`);
      if (pwaRich.totalBytes > thresholds.pwaHard) fail(slug, `PWA rich ${(pwaRich.totalBytes / MB).toFixed(2)} MB 超硬门限 3 MB`);
      pwaSizes.rich.push(pwaRich.totalBytes);
      pwaFileStats.texture.push(rfiles.find((f) => f.name === 'assets/texture.webp')!.data.length);
      if (pwaRich.totalBytes <= zipBytes) fail(slug, 'PWA rich 应大于 PWA standard');
      row.pwaRich = { bytes: pwaRich.totalBytes, kb: +(pwaRich.totalBytes / KB).toFixed(1), files: rnames.length };
    }
    perTemplate.push(row);
  }

  const report = {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    startedAt,
    generatedBy: 'scripts/probe-2d-exports.ts（npm run probe:2d）',
    engine: '2d',
    engineVersion: catalog.engines['2d'].version,
    templates: entries.length,
    modes: ['standard', 'rich', 'light', 'none'],
    thresholds,
    summary: {
      single: {
        standard: fmt(stats(sizes.standard)),
        rich: fmt(stats(sizes.rich)),
        light: fmt(stats(sizes.light)),
        none: fmt(stats(sizes.none)),
      },
      pwa: {
        standard: fmt(stats(pwaSizes.standard)),
        rich: fmt(stats(pwaSizes.rich)),
        zipFileBytes: {
          keyart: fmt(stats(pwaFileStats.keyart)),
          bgm: fmt(stats(pwaFileStats.bgm)),
          texture: fmt(stats(pwaFileStats.texture)),
          indexHtml: fmt(stats(pwaFileStats.html)),
        },
      },
    },
    checks: {
      totalTemplates: entries.length,
      singleExports: entries.length * 4,
      pwaExports: entries.length + pwaSizes.rich.length,
      failures: failures.length,
    },
    failures: failures.slice(0, 100),
    perTemplate,
    related: {
      bgmQc: 'docs/probes/2026-12-31-2d-bgm-qc.json',
      imageQc: 'docs/probes/2026-12-31-2d-image-qc.json',
    },
  };
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  clearRuntimeCache2d();
  console.log(`[probe-2d] 模板 ${entries.length} · 单文件 ${entries.length * 4} 份 · PWA ${entries.length + pwaSizes.rich.length} 份 · failures=${failures.length}`);
  console.log(`[probe-2d] 单文件 standard ${report.summary.single.standard.minKB}–${report.summary.single.standard.maxKB} KB（中位 ${report.summary.single.standard.medianKB}）`);
  console.log(`[probe-2d] 单文件 rich     ${report.summary.single.rich.minKB}–${report.summary.single.rich.maxKB} KB（中位 ${report.summary.single.rich.medianKB}）`);
  console.log(`[probe-2d] 单文件 light    ${report.summary.single.light.minKB}–${report.summary.single.light.maxKB} KB · none ${report.summary.single.none.minKB}–${report.summary.single.none.maxKB} KB`);
  console.log(`[probe-2d] PWA standard   ${report.summary.pwa.standard.minKB}–${report.summary.pwa.standard.maxKB} KB（中位 ${report.summary.pwa.standard.medianKB}）`);
  console.log(`[probe-2d] PWA rich       ${report.summary.pwa.rich.minKB}–${report.summary.pwa.rich.maxKB} KB（中位 ${report.summary.pwa.rich.medianKB}）`);
  if (failures.length) {
    console.error(`[probe-2d] 失败项前 10：\n  - ${failures.slice(0, 10).join('\n  - ')}`);
    process.exitCode = 1;
  } else {
    console.log('✓ 2D 全模板 4 档单文件 + PWA 外置套件探针全部通过');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
