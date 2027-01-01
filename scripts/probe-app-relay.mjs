// SpecForge 应用接力 App Relay 探针（docs/09 §3.5 / §12「至少 4 条跨应用接力链可用」）：
// 在真实构建的工作台里逐条点击「应用接力」按钮，确认载荷写入 sfweb:relay 临时槽、目标应用被选中、
// 目标配置按映射真实变化、预览重新进入 ready；输出报告 docs/probes/2027-01-01-app-relay.json。
// 用法：npm run workbench:build && node scripts/probe-app-relay.mjs
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { withEdge, openPage, sleep } from '../engines/3d/scripts/studio-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');
const PROBES = path.join(REPO_ROOT, 'docs', 'probes');
const REPORT = process.env.RELAY_REPORT ? path.resolve(process.env.RELAY_REPORT) : path.join(PROBES, '2027-01-01-app-relay.json');
const SHOT = path.join(PROBES, '2027-01-01-relay-monster-tailor.png');
if (!fs.existsSync(path.join(REPO_ROOT, 'apps', 'workbench', 'dist', 'index.html'))) {
  console.error('[probe-app-relay] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
  process.exit(2);
}
await fsp.mkdir(PROBES, { recursive: true });

const checks = [];
let failed = 0;
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail ?? '').slice(0, 800) });
  if (!ok) failed += 1;
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 260)}` : ''}`);
};

const server = await preview({
  configFile: path.join(REPO_ROOT, 'apps', 'workbench', 'vite.config.ts'),
  preview: { host: '127.0.0.1', port: 5194, strictPort: false, open: false },
});
const baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5194/';
const report = { startedAt: new Date().toISOString(), baseUrl, checks: [] };

function decodeSlot(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    const token = String(parsed.token || '');
    const payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    return { token, payload, bytes: Buffer.byteLength(JSON.stringify(payload)) };
  } catch {
    return null;
  }
}

/** 每条链：从来源打开 →（可选改一项）→ 点接力 → 校验槽载荷 + 选中 + 目标配置。 */
const CASES = [
  {
    from: 'color-palette', to: 'monster-tailor', kind: 'color',
    expect: `document.querySelector('[data-opt-color="body"]')?.value`,
    want: '#5b8def',
    expectText: 'body=#5b8def（color-palette 默认主色）',
  },
  {
    from: 'sound-garden', to: 'marble-records', kind: 'sound',
    pre: `document.querySelector('[data-opt-key="scale"][data-opt-value="minor"]')?.click(); true`,
    expect: `document.querySelector('[data-opt-range="bpm"]')?.value + '|' + document.querySelector('[data-opt-key="scale"].is-active')?.dataset.optValue`,
    want: '95|minor',
    expectText: 'bpm=95（tempo 96 → 70–140/5 档）· scale=minor',
  },
  {
    from: 'sound-garden', to: 'beat-blocks', kind: 'sound',
    expect: `document.querySelector('[data-opt-range="bpm"]')?.value`,
    want: '96',
    expectText: 'bpm=96（tempo 96 → 70–150/2 档）',
  },
  {
    from: 'flashcards', to: 'memory-palace', kind: 'deck',
    expect: `document.querySelector('[data-opt-list="items"]')?.value`,
    want: '标签\n样式表\n脚本\n链接\n按钮\n表单',
    expectText: 'items=web 牌组 6 个词',
  },
  {
    from: 'mood-weather', to: 'today-cinema', kind: 'mood',
    expect: `document.querySelector('[data-opt-key="mood"].is-active')?.dataset.optValue`,
    want: 'soft',
    expectText: 'mood=soft（cloudy → soft）',
  },
  {
    from: 'countdown', to: 'invitation', kind: 'date',
    expect: `document.querySelector('[data-opt-text="eventDate"]')?.value + '|' + document.querySelector('[data-opt-text="message"]')?.value`,
    want: '2027-12-31T23:59|诚挚邀请：Launch Day',
    expectText: 'eventDate=2027-12-31T23:59 · message=诚挚邀请：Launch Day',
  },
];

try {
  await withEdge('forge-relay-', async ({ conn, browser }) => {
    report.browser = browser;
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });

    for (const c of CASES) {
      await page.goto(`${baseUrl}?tab=apps&app=web%3A${c.from}&lang=zh`);
      await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.selectedId === 'web:" + c.from + "'", 20000, `open ${c.from}`);
      await page.waitFor("document.body.dataset.previewState === 'ready'", 20000, `ready ${c.from}`);
      await sleep(250);
      const hasBtn = await page.evaluate(`!!document.querySelector('[data-relay-to="${c.to}"]')`);
      add(`${c.from} → ${c.to}：右侧出现「应用接力」按钮`, hasBtn);
      if (!hasBtn) continue;
      if (c.pre) {
        await page.evaluate(c.pre);
        await sleep(300);
      }
      await page.evaluate(`document.querySelector('[data-relay-to="${c.to}"]').click(); true`);
      let selected = false;
      try {
        await page.waitFor(`document.body.dataset.selectedId === 'web:${c.to}'`, 10000, `select ${c.to}`);
        selected = true;
      } catch { /* handled below */ }
      add(`${c.to}：点击后被选中并进入预览`, selected, `selected=${await page.evaluate('document.body.dataset.selectedId')}`);
      if (!selected) continue;
      try { await page.waitFor("document.body.dataset.previewState === 'ready'", 20000, `preview ${c.to}`); } catch { /* reported below */ }
      await sleep(300);
      const got = await page.evaluate(c.expect);
      const rawSlot = await page.evaluate("localStorage.getItem('sfweb:relay')");
      const slot = decodeSlot(rawSlot);
      add(`${c.to}：载荷写入 sfweb:relay 并通过 schema/大小校验（v=1 · from=${c.from} · kind=${c.kind} · ≤4 KB）`,
        !!slot && slot.payload?.v === 1 && slot.payload?.from === c.from && slot.payload?.kind === c.kind && slot.bytes <= 4096,
        slot ? `bytes=${slot.bytes} tokenLen=${slot.token.length} payload=${JSON.stringify(slot.payload).slice(0, 180)}` : `raw=${String(rawSlot).slice(0, 120)}`);
      add(`${c.to}：目标配置按映射真实变化（${c.expectText}）`, String(got) === c.want, `got=${JSON.stringify(got)} want=${JSON.stringify(c.want)}`);
      const pstate = await page.evaluate("document.body.dataset.previewState + '|' + (document.querySelector('#preview-frame')?.getAttribute('title') || '')");
      add(`${c.to}：预览重新 ready 且无校验错误`, String(pstate).startsWith('ready|') && !(await page.evaluate(`!!document.querySelector('#validation:not([hidden]) .validation-error')`)), pstate);
      if (c.to === 'monster-tailor') await page.screenshot(SHOT);
    }

    report.console = { exceptions: buckets.exceptions, consoleErrors: buckets.consoleErrors.filter((t) => !/favicon/i.test(t)) };
    add('接力探针全程零未捕获异常 / 零控制台错误', report.console.exceptions.length === 0 && report.console.consoleErrors.length === 0, `ex=${report.console.exceptions.length} ce=${report.console.consoleErrors.length}`);
  }, { timeoutMs: 180000 });
} finally {
  await server.close();
}

report.finishedAt = new Date().toISOString();
report.total = checks.length;
report.passed = checks.filter((c) => c.ok).length;
report.failed = failed;
report.checks = checks;
await fsp.writeFile(REPORT, JSON.stringify(report, null, 2));
console.log(`\n[probe-app-relay] ${report.passed}/${report.total} 通过 → ${path.relative(REPO_ROOT, REPORT)}`);
process.exit(report.passed === report.total ? 0 : 1);
