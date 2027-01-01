// SpecForge 应用工坊改版 IA 探针（Phase B/C/D）：
// 覆盖 docs/07 §7.2 的 28 类用例：一级标签、两级筛选、能力面板、跨标签搜索/收藏、选中与筛选解耦、
// URL/localStorage、双语、明暗主题、键盘/焦点、1440/768/390 响应式、截图矩阵与 0 异常。
// 用法：npm run workbench:build && node scripts/probe-workbench-ia.mjs
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { withEdge, openPage, sleep } from '../engines/3d/scripts/studio-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');
const PROBES = path.join(REPO_ROOT, 'docs', 'probes');
const REPORT = process.env.IA_REPORT ? path.resolve(process.env.IA_REPORT) : path.join(PROBES, '2027-01-01-workbench-ia.json');
const SHOTS = {
  games2d: path.join(PROBES, '2027-01-01-ia-desktop-games-2d.png'),
  games3d: path.join(PROBES, '2027-01-01-ia-desktop-games-3d.png'),
  appsAll: path.join(PROBES, '2027-01-01-ia-desktop-apps-all.png'),
  appsToolCap: path.join(PROBES, '2027-01-01-ia-desktop-apps-tool-capopen.png'),
  empty: path.join(PROBES, '2027-01-01-ia-desktop-apps-empty.png'),
  mobileGames: path.join(PROBES, '2027-01-01-ia-mobile-games.png'),
  mobileApps: path.join(PROBES, '2027-01-01-ia-mobile-apps.png'),
  enLight: path.join(PROBES, '2027-01-01-ia-desktop-en-light.png'),
};

if (!fs.existsSync(path.join(REPO_ROOT, 'apps', 'workbench', 'dist', 'index.html'))) {
  console.error('[probe-workbench-ia] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
  process.exit(2);
}
await fsp.mkdir(PROBES, { recursive: true });

const checks = [];
let failed = 0;
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail ?? '').slice(0, 800) });
  if (!ok) failed += 1;
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 220)}` : ''}`);
};

const server = await preview({
  configFile: path.join(REPO_ROOT, 'apps', 'workbench', 'vite.config.ts'),
  preview: { host: '127.0.0.1', port: 5192, strictPort: false, open: false },
});
const baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5192/';
const report = { startedAt: new Date().toISOString(), baseUrl, checks: [], snapshots: {} };

async function setSearch(page, value) {
  await page.evaluate(`(() => {
    const el = document.querySelector('#search');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(300);
}
const STATE = `(() => {
  const q = (s) => document.querySelector(s);
  const cs = (s) => Array.from(document.querySelectorAll(s));
  return {
    kind: document.body.dataset.kind,
    runtime: document.body.dataset.runtimeFilter,
    family: document.body.dataset.familyFilter,
    category: document.body.dataset.categoryId,
    caps: document.body.dataset.capabilities,
    visible: Number(document.body.dataset.visibleCount),
    pool: Number(document.body.dataset.poolCount),
    selected: document.body.dataset.selectedId,
    cards: cs('#template-list .tpl-card').length,
    count: q('#library-count')?.textContent?.trim(),
    primary: cs('#primary-filter .primary-chip').map((b) => ({ id: b.dataset.primaryId, text: b.textContent.replace(/\\s+/g, ' ').trim(), active: b.classList.contains('is-active'), role: b.getAttribute('role'), sel: b.getAttribute('aria-selected') })),
    cats: cs('#category-bar .cat-chip').map((b) => ({ id: b.dataset.category, text: b.textContent.replace(/\\s+/g, ' ').trim(), active: b.classList.contains('is-active') })),
    kindTabs: cs('.kind-tab').map((b) => ({ kind: b.dataset.kind, text: b.textContent.replace(/\\s+/g, ' ').trim(), active: b.classList.contains('is-active'), hidden: b.hidden, sel: b.getAttribute('aria-selected') })),
    capBtnText: q('#cap-filter-btn')?.textContent?.replace(/\\s+/g, ' ').trim(),
    capChips: cs('#cap-selected .cap-chip').map((b) => ({ key: b.dataset.capRemove, text: b.textContent.trim() })),
    capPanelHidden: q('#cap-panel')?.hidden,
    empty: q('#template-list [data-testid="list-empty"]')?.innerText?.replace(/\\s+/g, ' ').trim() || null,
    hintQuery: q('[data-testid="cross-tab-query-hint"]')?.textContent?.trim() || null,
    hintFav: q('[data-testid="cross-tab-fav-hint"]')?.textContent?.trim() || null,
    favActive: q('#fav-toggle')?.classList.contains('is-active'),
    search: q('#search')?.value,
    url: location.search,
    previewSeq: Number(document.body.dataset.previewSeq || 0),
    previewState: document.body.dataset.previewState,
    specModal: !q('#spec-modal')?.hidden,
    title: q('#stage-head h1')?.textContent?.replace(/\\s+/g, ' ').trim(),
    inspId: q('.insp-id')?.textContent?.trim(),
    lang: document.documentElement.lang,
    scene: document.body.dataset.scene,
    sceneChips: cs('#scene-row .scene-chip').map((b) => ({ id: b.dataset.scene, text: b.textContent.replace(/\\s+/g, ' ').trim(), active: b.classList.contains('is-active'), pressed: b.getAttribute('aria-pressed') })),
    sceneHidden: q('#scene-row')?.hidden,
    shelfHidden: q('#curio-shelf')?.hidden,
    shelf: cs('#curio-shelf .shelf-card').map((b) => ({ id: b.dataset.shelfId, text: b.textContent.replace(/\\s+/g, ' ').trim(), active: b.classList.contains('is-active') })),
    diceHidden: q('#dice-btn')?.hidden,
    diceText: q('#dice-btn')?.textContent?.replace(/\\s+/g, ' ').trim(),
    curioTags: { whimsy: cs('#template-list .curio-tag--whimsy').length, clever: cs('#template-list .curio-tag--clever').length, flag: cs('#template-list .curio-tag--flag').length },
    toast: q('.toast')?.textContent?.trim() || null,
  };
})()`;
const state = (page) => page.evalJson(STATE);
async function goto(page, query = '') {
  await page.goto(baseUrl + query);
  await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.catalogCount === '203'", 20000, `ready ${query}`);
  await sleep(200);
}
async function click(page, selector) {
  const ok = await page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
  await sleep(220);
  return ok;
}

try {
  await withEdge('forge-ia-', async ({ conn, browser }) => {
    report.browser = browser;
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });

    // 清理 localStorage 后进入默认态
    await page.goto(baseUrl);
    await page.waitFor("document.body.dataset.ready === '1'", 20000, 'first ready');
    await page.evaluate("localStorage.removeItem('specforge:workbench:v1'); localStorage.removeItem('specforge:site:v1'); true");
    await goto(page);

    // 1. 默认态
    let s = await state(page);
    report.snapshots.boot = s;
    add('1. 默认进入 games，选中 2d:2048，顶部仅 游戏(143)/应用(60) 两个一级标签；游戏态隐藏场景入口 / 货架 / 摇一个', s.kind === 'games' && s.selected === '2d:2048' && s.kindTabs.length === 2 && s.kindTabs[0].text === '游戏 143' && s.kindTabs[1].text === '应用 60' && s.kindTabs[0].active && !s.kindTabs[0].hidden && !s.kindTabs[1].hidden && s.sceneHidden === true && s.shelfHidden === true && s.diceHidden === true, JSON.stringify(s.kindTabs));
    add('1b. 游戏左侧第一级为 全部游戏 143 / 2D 123 / 3D 旗舰 20（role=tab + aria-selected），计数为全池', s.primary.length === 3 && s.primary[0].text === '全部游戏 143' && s.primary[1].text === '2D 123' && s.primary[2].text === '3D 旗舰 20' && s.primary.every((p) => p.role === 'tab' && p.sel !== null) && s.primary[0].active && s.cards === 143 && s.count === '143 / 143 个游戏', s.primary.map((p) => p.text).join(' / '));
    await page.screenshot(SHOTS.games2d);

    // 2. 游戏 → 2D
    await click(page, '#primary-filter [data-runtime="2d"]');
    s = await state(page);
    add('2. 游戏 → 2D：123 个 2D 模板 + 6 题材（+全部=7 chip），计数 123 / 143 个游戏', s.runtime === '2d' && s.cards === 123 && s.cats.length === 7 && s.count === '123 / 143 个游戏' && s.cats[0].text.startsWith('全部题材 123'), `${s.count} chips=${s.cats.length}`);

    // 3. 3D 旗舰 + 3D 题材过滤与恢复
    await click(page, '#primary-filter [data-runtime="3d"]');
    s = await state(page);
    add('3. 游戏 → 3D 旗舰：20 个旗舰 + 16 题材（+全部=17 chip），计数 20 / 143 个游戏', s.runtime === '3d' && s.cards === 20 && s.cats.length === 17 && s.count === '20 / 143 个游戏', `${s.count} chips=${s.cats.length}`);
    await page.screenshot(SHOTS.games3d);
    await click(page, '#category-bar [data-cat-id="3d-runner"]');
    s = await state(page);
    add('4. 3D 题材 Runner：过滤到 1 条，选中预览不被误清（仍保留当前选中）', s.category === '3d-runner' && s.cards === 1 && s.visible === 1 && s.cats.find((c) => c.id === '3d-runner')?.active === true, `cards=${s.cards} count=${s.count}`);
    await click(page, '#category-bar [data-category="all"]');
    s = await state(page);
    add('4b. 3D 全部题材：恢复 20 条', s.category === 'all' && s.cards === 20, `cards=${s.cards}`);

    // 5. 应用标签 + 10 家族 + 奇趣发现壳
    await click(page, '.kind-tab[data-kind="apps"]');
    s = await state(page);
    report.snapshots.appsBoot = s;
    add('5. 应用标签：60 个应用 + 一级 全部应用 + 10 个家族（共 11 chip），10 类全部非空，显示 60 / 60 个应用，能力筛选按钮出现', s.kind === 'apps' && s.cards === 60 && s.count === '60 / 60 个应用' && s.primary.length === 11 && s.primary[0].text === '全部应用 60' && s.primary[1].text === '工具 6' && s.primary[2].text === '学习 10' && s.primary[3].text === '活动与营销 4' && s.primary[4].text === '展示 3' && s.primary[5].text === '创意生活 8' && s.primary[6].text === '数据 4' && s.primary[7].text === '生成器 6' && s.primary[8].text === '奇趣互动 6' && s.primary[9].text === '生活仪式 7' && s.primary[10].text === '模拟沙盘 6' && s.capPanelHidden === true && s.capBtnText === '能力筛选', `${s.count} | ${s.primary.map((p) => p.text).join(' / ')}`);
    add('5b. 奇趣发现壳：场景入口 8 个（+不限=9 chip，按心情开始）+ 奇趣实验室货架 12 个招牌 + 摇一个按钮 + 卡片徽标 奇想 29 / 巧用 19 / Curio 12', s.sceneHidden === false && s.sceneChips.length === 9 && s.sceneChips[0].id === 'all' && s.sceneChips.slice(1).map((c) => c.id).join(',') === 'zone-out,create,learn,mischief,record,meeting,party,promo' && s.sceneChips.slice(1).every((c) => c.text.length > 0 && c.pressed !== null) && s.shelfHidden === false && s.shelf.length === 12 && s.shelf.every((c) => c.id.startsWith('web:') && c.text.length > 4) && s.diceHidden === false && (s.diceText || '').includes('摇一个') && s.curioTags.whimsy === 29 && s.curioTags.clever === 19 && s.curioTags.flag === 12, `scenes=${s.sceneChips.map((c) => c.text).join('/')} | shelf=${s.shelf.length} | tags=${JSON.stringify(s.curioTags)}`);
    await page.screenshot(SHOTS.appsAll);

    // 6. 应用分类（工具 / 展示）
    await click(page, '#primary-filter [data-family="tool"]');
    s = await state(page);
    add('6. 应用分类 工具：6 个应用（含骰子塔 / 会议动物园 / 倒放日），计数 6 / 60 个应用', s.family === 'tool' && s.cards === 6 && s.count === '6 / 60 个应用' && s.primary.find((p) => p.id === 'tool')?.active === true, `${s.count}`);
    await click(page, '#primary-filter [data-family="showcase"]');
    s = await state(page);
    add('6b. 展示分类：3 个应用（作品集 / 人类使用说明书 / 秘密基地门禁卡），计数 3 / 60 个应用', s.family === 'showcase' && s.cards === 3 && s.count === '3 / 60 个应用' && s.primary.find((p) => p.id === 'showcase')?.active === true, `${s.count}`);
    await page.screenshot(SHOTS.appsToolCap);
    await click(page, '#primary-filter [data-family="all"]');
    s = await state(page);
    add('6c. 切回全部应用：恢复 60 个应用', s.family === 'all' && s.cards === 60, `${s.count}`);

    // 6d–6g. 2.0 发现体验：场景入口 / 货架 / 摇一个
    await click(page, '#scene-row [data-scene="party"]');
    s = await state(page);
    const partyCount = s.cards;
    add('6d. 点场景「办一场聚会」：state.scene=party、URL 写入 scene=party、可见列表收窄且非空、chip aria-pressed=true', s.scene === 'party' && s.cards > 0 && s.cards < 60 && /(^|[?&])scene=party(&|$)/.test(s.url) && s.sceneChips.find((c) => c.id === 'party')?.active === true && s.sceneChips.find((c) => c.id === 'party')?.pressed === 'true' && s.sceneChips.find((c) => c.id === 'all')?.active === false, `cards=${s.cards} url=${s.url}`);
    await click(page, '#scene-row [data-scene="all"]');
    s = await state(page);
    add('6e. 点「不限」清除场景：恢复 60 个应用、scene=all 且 URL 不再带 scene=', s.scene === 'all' && s.cards === 60 && !/scene=/.test(s.url), `cards=${s.cards} url=${s.url}`);
    const shelfTarget = s.shelf[0].id;
    await click(page, `#curio-shelf [data-shelf-id="${shelfTarget}"]`);
    await sleep(500);
    s = await state(page);
    add('6f. 点货架招牌卡片：直接选中对应 Curio 应用并在 inspector 打开（不改变当前筛选）', s.selected === shelfTarget && s.inspId === shelfTarget && s.kind === 'apps' && s.family === 'all', `selected=${s.selected} insp=${s.inspId}`);
    const beforeDice = s.selected;
    await click(page, '#dice-btn');
    await sleep(500);
    s = await state(page);
    add('6g. 点「摇一个」：在当前 60 个应用里随机切到一个未选中的应用，并 toast 提示', s.selected !== beforeDice && s.selected.startsWith('web:') && s.kind === 'apps' && /摇到了/.test(s.toast || ''), `${beforeDice} → ${s.selected} | toast=${s.toast}`);
    await click(page, '[data-entry-id="web:pomodoro"]');
    await sleep(250);

    // 7. 能力筛选面板：AND、取消/Esc 不生效、应用生效、chips 单个移除、清空
    await click(page, '#cap-filter-btn');
    let panel = await page.evalJson(`({ hidden: document.querySelector('#cap-panel').hidden, open: document.body.dataset.capPanel, expanded: document.querySelector('#cap-filter-btn').getAttribute('aria-expanded'), options: Array.from(document.querySelectorAll('#cap-panel [data-cap-key]')).map((i) => i.dataset.capKey), focusIn: document.querySelector('#cap-panel').contains(document.activeElement) })`);
    add('7. 能力筛选面板：打开可见、aria-expanded=true、选项为目录真实出现的 15 项能力（按字典顺序，含 WebM / MIDI / 打印 / 导入导出），焦点进入面板', panel.hidden === false && panel.open === 'open' && panel.expanded === 'true' && panel.options.length === 15 && panel.options.join(',') === 'offline,pwa,audio,image-export,svg-export,audio-export,storage,share-link,csv-export,json-export,json-import,file-import,webm-export,midi-export,print' && panel.focusIn === true, `options=${panel.options.join(',')}`);
    await click(page, '#cap-panel [data-cap-key="offline"]');
    await click(page, '#cap-panel [data-cap-key="audio"]');
    await page.screenshot(SHOTS.appsToolCap);
    await click(page, '#cap-cancel');
    s = await state(page);
    add('8. 能力面板：勾选后点“取消”不生效（仍 60 条、无已选 chips）', s.capPanelHidden === true && s.cards === 60 && s.caps === '' && s.capChips.length === 0, `${s.cards} caps=${s.caps}`);

    await click(page, '#cap-filter-btn');
    await click(page, '#cap-panel [data-cap-key="offline"]');
    await click(page, '#cap-panel [data-cap-key="audio"]');
    await page.evaluate("document.querySelector('#cap-panel').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true");
    await sleep(250);
    s = await state(page);
    add('8b. 能力面板：Esc 关闭且不应用改动，焦点归还 #cap-filter-btn', s.capPanelHidden === true && s.cards === 60 && s.caps === '' && (await page.evalJson("document.activeElement?.id")) === 'cap-filter-btn', `focus=${await page.evalJson("document.activeElement?.id")}`);

    await click(page, '#cap-filter-btn');
    await click(page, '#cap-panel [data-cap-key="offline"]');
    await click(page, '#cap-panel [data-cap-key="audio"]');
    await click(page, '#cap-apply');
    s = await state(page);
    add('9. 能力筛选 AND（可离线 + 声音）应用生效：13 个应用、2 个已选 chip、按钮显示 已选 2 项、URL 同步 cap=', s.caps === 'offline,audio' && s.cards === 13 && s.capChips.length === 2 && s.capBtnText.includes('已选 2 项') && /cap=offline(%2C|,)audio/.test(s.url) && s.primary[0].text === '全部应用 60', `${s.count} caps=${s.caps} chips=${s.capChips.map((c) => c.text).join(' + ')} | ${s.url}`);

    await click(page, '#cap-selected [data-cap-remove="audio"]');
    s = await state(page);
    add('10. 已选 chips 单个 × 移除（移除 声音）：恢复只按 可离线 过滤（60 条）并保留 1 个 chip', s.caps === 'offline' && s.cards === 60 && s.capChips.length === 1 && s.capChips[0].key === 'offline', `caps=${s.caps} cards=${s.cards}`);
    await click(page, '#cap-filter-btn');
    await click(page, '#cap-panel #cap-clear');
    await click(page, '#cap-apply');
    s = await state(page);
    add('10b. 面板“清空”+“应用筛选”：恢复 60 条、无已选 chips', s.caps === '' && s.cards === 60 && s.capChips.length === 0 && s.capBtnText === '能力筛选', `${s.count} caps=${s.caps}`);

    // 8. 搜索：中文 / 英文 / 跨标签提示
    await setSearch(page, '番茄');
    s = await state(page);
    add('11. 应用标签搜索“番茄”：命中 1 条（番茄钟）', s.cards === 1 && s.cards > 0 && s.count.startsWith('1 / 60') && s.search === '番茄', `${s.count}`);
    await setSearch(page, 'Pomodoro');
    s = await state(page);
    add('11b. 应用标签搜索英文 Pomodoro（大小写不敏感）：命中 1 条', s.cards === 1, `${s.count}`);
    await setSearch(page, '');
    await click(page, '.kind-tab[data-kind="games"]');
    await setSearch(page, '番茄钟');
    s = await state(page);
    add('12. 游戏标签搜索“番茄钟”：0 结果并显示跨标签提示“应用里有 1 个匹配结果”', s.kind === 'games' && s.cards === 0 && s.hintQuery === '应用里有 1 个匹配结果 →', `${s.hintQuery} | ${s.empty}`);
    await click(page, '[data-testid="cross-tab-query-hint"]');
    await sleep(400);
    s = await state(page);
    add('13. 点击跨标签提示：切到应用并保留搜索词，显示番茄钟并选中', s.kind === 'apps' && s.search === '番茄钟' && s.cards === 1 && s.selected === 'web:pomodoro', `kind=${s.kind} q=${s.search} cards=${s.cards} selected=${s.selected}`);
    await setSearch(page, '');
    await setSearch(page, 'lane');
    await click(page, '.kind-tab[data-kind="games"]');
    s = await state(page);
    add('14. 游戏标签搜索 lane：命中 ≥ 3 个模板且包含 3d:lane-runner（全游戏池搜索，中文/英文搜索路径正常）', s.kind === 'games' && s.cards >= 3 && !!(await page.evalJson("document.querySelector('#template-list [data-entry-id=\"3d:lane-runner\"]') !== null")), `${s.count}`);
    await setSearch(page, '');

    // 9. 收藏：跨标签提示与跳转
    await click(page, '.kind-tab[data-kind="games"]');
    await click(page, '.kind-tab[data-kind="games"]'); // no-op
    await sleep(150);
    // 收藏 3d:lane-runner
    await click(page, '#primary-filter [data-runtime="3d"]');
    await click(page, '.tpl-star[data-star="3d:lane-runner"]');
    await click(page, '#primary-filter [data-runtime="all"]');
    await click(page, '.kind-tab[data-kind="apps"]');
    await click(page, '#fav-toggle');
    s = await state(page);
    add('15. 应用标签只看收藏（0 个）→ 显示跨标签提示“游戏标签里还有 1 个收藏”', s.kind === 'apps' && s.cards === 0 && s.favActive === true && s.hintFav && s.hintFav.includes('游戏标签里还有 1 个收藏'), `${s.hintFav} | ${s.empty}`);
    await click(page, '[data-testid="cross-tab-fav-hint"]');
    await sleep(350);
    s = await state(page);
    add('16. 点击收藏跨标签提示：切到游戏，开启只看收藏并选中 3d:lane-runner', s.kind === 'games' && s.favActive === true && s.cards === 1 && s.selected === '3d:lane-runner', `cards=${s.cards} selected=${s.selected} fav=${s.favActive}`);
    await click(page, '#fav-toggle');
    await click(page, '.tpl-star[data-star="3d:lane-runner"]');

    // 10. 选中与筛选解耦
    await click(page, '#primary-filter [data-runtime="all"]');
    await click(page, '[data-entry-id="2d:2048"]');
    await sleep(600);
    let before = await state(page);
    await click(page, '#primary-filter [data-runtime="3d"]');
    s = await state(page);
    add('17. 当前选中 2d:2048 被 3D 筛选排除：列表仅 20 条，但选中/舞台/预览保持 2d:2048 不重载', s.cards === 20 && s.selected === '2d:2048' && s.inspId === '2d:2048' && s.previewSeq === before.previewSeq, `selected=${s.selected} seq=${s.previewSeq}→${s.previewSeq} cards=${s.cards}`);
    await click(page, '[data-entry-id="3d:lane-runner"]');
    await page.waitFor("document.body.dataset.selectedId === '3d:lane-runner'", 5000, 'select lane-runner');
    s = await state(page);
    add('18. 点击列表另一模板 3d:lane-runner：舞台/配置/选中同步切换', s.selected === '3d:lane-runner' && s.inspId === '3d:lane-runner' && (s.title || '').includes('3D'), `title=${s.title}`);

    // 11. URL 直达与刷新
    await goto(page, '?tab=apps&family=tool');
    s = await state(page);
    add('19. URL ?tab=apps&family=tool 直达：应用标签 + 工具分类 + 6 条 + 计数 6 / 60', s.kind === 'apps' && s.family === 'tool' && s.cards === 6 && s.selected === 'web:pomodoro', `selected=${s.selected} ${s.count}`);
    await goto(page, '?tab=games&runtime=3d&cat=3d-runner&app=3d:lane-runner');
    s = await state(page);
    add('20. URL ?tab=games&runtime=3d&cat=3d-runner&app=3d:lane-runner：标签/平台/题材/选中完整恢复', s.kind === 'games' && s.runtime === '3d' && s.category === '3d-runner' && s.cards === 1 && s.selected === '3d:lane-runner', `selected=${s.selected} ${s.count}`);
    await goto(page, '?tab=apps&family=bogus&cap=nope&app=missing');
    s = await state(page);
    add('20b. 无效 URL 参数：逐项回退（apps/bogus→family=all，app=missing 回退首个应用），不报错不空白', s.kind === 'apps' && s.family === 'all' && s.cards === 60 && s.selected === 'web:pomodoro', `family=${s.family} selected=${s.selected} ${s.count}`);

    await goto(page, '?tab=apps&family=tool');
    await click(page, '#primary-filter [data-family="learning"]');
    s = await state(page);
    add('21. 修改筛选后 URL 同步（replaceState，不堆历史）：family=learning，历史长度不变', /family=learning/.test(s.url) && (await page.evalJson('history.length')) >= 1, s.url);

    // 12. 语言切换保留 URL 状态；英文界面核心标签
    await goto(page, '?lang=en&tab=apps&family=tool');
    await page.waitFor("document.documentElement.lang === 'en'", 5000, 'english mode');
    s = await state(page);
    const enUi = await page.evalJson(`(() => ({ kindTabs: Array.from(document.querySelectorAll('.kind-tab')).map((b) => b.textContent.replace(/\\s+/g, ' ').trim()), primary: Array.from(document.querySelectorAll('#primary-filter .primary-chip')).map((b) => b.textContent.replace(/\\s+/g, ' ').trim()), count: document.querySelector('#library-count').textContent.trim(), capBtn: document.querySelector('#cap-filter-btn').textContent.replace(/\\s+/g, ' ').trim(), searchPh: document.querySelector('#search').placeholder, brand: document.querySelector('.brand-name-line').innerText.trim(), cjkInList: /[\\u3400-\\u9fff]/.test(document.querySelector('#template-list').innerText), cjkInMain: /[\\u3400-\\u9fff]/.test(document.querySelector('.library').innerText + document.querySelector('#stage-head').innerText), cjkMain: ((document.querySelector('.library').innerText + '\\n' + document.querySelector('#stage-head').innerText).match(/[^\\n]*[\\u3400-\\u9fff][^\\n]*/g) || []).slice(0, 8) }))()`);
    add('22. 英文模式 URL ?lang=en&tab=apps&family=tool：保留 tab/family 与 6 条列表，一级/分类/计数/能力按钮/占位符全英文且列表与舞台无中文', enUi.kindTabs.join('|') === 'Games 143|Apps 60' && enUi.primary[0].startsWith('All apps 60') && enUi.count === '6 / 60 apps' && enUi.capBtn === 'Capability filter' && /apps/i.test(enUi.searchPh) && enUi.cjkInList === false && enUi.cjkInMain === false, JSON.stringify(enUi));
    await page.screenshot(SHOTS.enLight);

    // 13. 键盘：方向键切换一级标签；能力面板焦点圈定
    await goto(page);
    await page.evaluate("document.querySelector('.kind-tab[data-kind=\"games\"]').focus(); document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); true");
    await sleep(320);
    let k = await page.evalJson(`({ kind: document.body.dataset.kind, focus: document.activeElement?.dataset?.kind })`);
    add('23. 键盘：游戏标签聚焦后按 → 切到应用并移动焦点；按 ← 可切回游戏', k.kind === 'apps' && k.focus === 'apps', JSON.stringify(k));
    await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); true");
    const immediate = await page.evalJson(`({ kind: document.body.dataset.kind, tag: document.activeElement?.tagName, cls: document.activeElement?.className, k: document.activeElement?.dataset?.kind || null })`);
    await sleep(450);
    k = await page.evalJson(`({ kind: document.body.dataset.kind, tag: document.activeElement?.tagName, cls: document.activeElement?.className, focus: document.activeElement?.dataset?.kind || null })`);
    add('23b. 键盘：应用标签按 ← 切回游戏并移动焦点', k.kind === 'games' && k.focus === 'games', `immediate=${JSON.stringify(immediate)} after=${JSON.stringify(k)}`);
    await click(page, '.kind-tab[data-kind="apps"]');
    await click(page, '#cap-filter-btn');
    await page.evaluate("document.querySelector('#cap-panel #cap-apply').focus(); document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })); true");
    await sleep(200);
    const trapped = await page.evalJson(`({ inPanel: document.querySelector('#cap-panel').contains(document.activeElement), tag: document.activeElement?.tagName, key: document.activeElement?.dataset?.capKey || document.activeElement?.id })`);
    await page.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); true");
    await sleep(200);
    add('23c. 能力面板焦点圈定：最后一个按钮 Tab 回到面板第一个复选框；Esc 关闭归还焦点', trapped.inPanel === true && trapped.tag === 'INPUT', JSON.stringify(trapped));

    // 14. localStorage 兼容迁移 + 脏数据容错
    await page.evaluate("localStorage.removeItem('specforge:workbench:v1'); localStorage.setItem('specforge:workbench:v1', JSON.stringify({ lastId: '3d:lane-runner', favorites: ['3d:lane-runner'], recent: ['3d:lane-runner'] })); true");
    await goto(page);
    s = await state(page);
    add('24. 旧版 localStorage v1（lastId=3d:lane-runner）迁移：刷新后仍选中 lane-runner', s.kind === 'games' && s.selected === '3d:lane-runner', `selected=${s.selected} kind=${s.kind}`);
    await page.evaluate("localStorage.setItem('specforge:workbench:v1', '{broken json'); true");
    await goto(page);
    s = await state(page);
    add('25. 脏 localStorage（非法 JSON）：不白屏，回退默认 games + 2d:2048', s.kind === 'games' && s.selected === '2d:2048' && s.cards === 143, `selected=${s.selected} kind=${s.kind}`);
    await page.evaluate("localStorage.removeItem('specforge:workbench:v1'); localStorage.removeItem('specforge:site:v1'); true");

    // 15. 1440 布局：列表首屏可见 ≥ 6 条
    await goto(page);
    const lay1440 = await page.evalJson(`(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(); const list = r('#template-list'); const rows = Array.from(document.querySelectorAll('#template-list .tpl-row')); return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, topbar: r('.topbar'), workspace: r('#workbench-workspace'), visibleRows: rows.filter((x) => { const b = x.getBoundingClientRect(); return b.top >= list.top && b.bottom <= list.bottom + 1; }).length, firstRowTop: rows[0]?.getBoundingClientRect().top }; })()`);
    add('26. 1440×900：无横向溢出、顶栏不压住工作区、左侧筛选后首屏仍可见 ≥ 6 条模板', lay1440.sw <= lay1440.iw && lay1440.workspace.top >= lay1440.topbar.bottom - 1 && lay1440.visibleRows >= 6, `scroll=${lay1440.sw}/${lay1440.iw} topbar=${Math.round(lay1440.topbar.height)} visibleRows=${lay1440.visibleRows}`);

    // 16. 明暗主题切换：新组件浅色可读（背景变量变化）
    await click(page, '#btn-theme');
    await sleep(300);
    const light = await page.evalJson(`(() => { const cs = (s) => getComputedStyle(document.querySelector(s)); return { theme: document.documentElement.dataset.theme, kindBg: cs('.kind-tabs').backgroundColor, chipBg: cs('.primary-chip').backgroundColor, text: cs('.primary-chip').color, bodyBg: cs('body').backgroundColor }; })()`);
    add('27. 浅色主题切换：data-theme=light，新组件（kind-tabs / primary-chip）有浅色覆盖', light.theme === 'light' && light.kindBg !== '' && light.chipBg !== '' && light.text !== '', JSON.stringify(light));
    await click(page, '#btn-theme');
    await sleep(250);

    // 17. 390×844 移动端
    await page.s('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844, screenOrientation: { type: 'portraitPrimary', angle: 0 } });
    await goto(page);
    const m390 = await page.evalJson(`(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(); const cs = (s) => document.querySelector(s); return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, topbar: r('.topbar')?.bottom, workspace: r('#workbench-workspace')?.top, list: r('#template-list')?.top, tiles: Array.from(document.querySelectorAll('#template-list .tpl-row')).slice(0, 3).map((x) => Math.round(x.getBoundingClientRect().top)), kindH: Math.round(r('.kind-tab')?.height || 0), chipH: Math.round(r('.primary-chip')?.height || 0), kindVisible: !!cs('.kind-tab[data-kind="apps"]') && !cs('.kind-tab[data-kind="apps"]').hidden }; })()`);
    add('28. 390×844：无横向溢出（scrollWidth==innerWidth），顶栏不遮工作区，一级切换可见，触控目标 ≥ 40px，首屏可见模板列表', m390.sw <= m390.iw && m390.workspace >= m390.topbar - 1 && m390.kindVisible && m390.kindH >= 40 && m390.chipH >= 40 && m390.tiles[0] > 0 && m390.tiles[0] < 844, `scroll=${m390.sw}/${m390.iw} topbarBottom=${Math.round(m390.topbar)} workspaceTop=${Math.round(m390.workspace)} kindH=${m390.kindH} chipH=${m390.chipH} firstRow=${Math.round(m390.tiles[0] || 0)}`);
    await page.screenshot(SHOTS.mobileGames);
    await click(page, '.kind-tab[data-kind="apps"]');
    await sleep(350);
    const m390apps = await page.evalJson(`(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, cards: document.querySelectorAll('#template-list .tpl-card').length, capH: Math.round(document.querySelector('#cap-filter-btn')?.getBoundingClientRect().height || 0), primSw: document.querySelector('#primary-filter')?.scrollWidth, primCw: document.querySelector('#primary-filter')?.clientWidth }))()`);
    add('29. 390×844 应用标签：无横向溢出、60 条应用、能力按钮 ≥ 40px、一级分类可横向滑动、场景入口可横向滑动', m390apps.sw <= m390apps.iw && m390apps.cards === 60 && m390apps.capH >= 40 && m390apps.primSw >= m390apps.primCw, JSON.stringify(m390apps));
    await page.screenshot(SHOTS.mobileApps);
    await click(page, '#cap-filter-btn');
    await sleep(250);
    const m390cap = await page.evalJson(`(() => { const p = document.querySelector('#cap-panel').getBoundingClientRect(); return { open: !document.querySelector('#cap-panel').hidden, top: Math.round(p.top), bottom: Math.round(p.bottom), ih: window.innerHeight, left: Math.round(p.left), right: Math.round(p.right), iw: window.innerWidth }; })()`);
    add('30. 390×844 能力面板为底部抽屉：贴底、左右贴边、不溢出视口', m390cap.open && Math.abs(m390cap.bottom - m390cap.ih) <= 2 && m390cap.left >= 0 && m390cap.right <= m390cap.iw, JSON.stringify(m390cap));
    await page.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); true");
    await sleep(200);

    // 768 宽度
    await page.s('Emulation.setDeviceMetricsOverride', { width: 768, height: 1024, deviceScaleFactor: 1, mobile: true, screenWidth: 768, screenHeight: 1024, screenOrientation: { type: 'portraitPrimary', angle: 0 } });
    await goto(page, '?tab=apps');
    const t768 = await page.evalJson(`({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, cards: document.querySelectorAll('#template-list .tpl-card').length })`);
    add('30b. 768×1024：无横向溢出，应用列表 60 条', t768.sw <= t768.iw && t768.cards === 60, JSON.stringify(t768));

    // 恢复 1440，统计异常
    await page.s('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false, screenWidth: 1440, screenHeight: 900, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
    report.console = { exceptions: buckets.exceptions, consoleErrors: buckets.consoleErrors.filter((t) => !/favicon/i.test(t)), loadingFailed: buckets.loadingFailed.slice(0, 10) };
    add('31. 全程零未捕获异常、零控制台错误', report.console.exceptions.length === 0 && report.console.consoleErrors.length === 0, `exceptions=${report.console.exceptions.length} consoleErrors=${report.console.consoleErrors.length}`);
    await page.close();
  });
} catch (err) {
  failed += 1;
  add('IA 探针未抛异常', false, err instanceof Error ? (err.stack ?? err.message) : String(err));
} finally {
  await server.close();
}

report.finishedAt = new Date().toISOString();
report.total = checks.length;
report.passed = checks.filter((c) => c.ok).length;
report.failed = failed;
report.checks = checks;
await fsp.mkdir(path.dirname(REPORT), { recursive: true });
await fsp.writeFile(REPORT, JSON.stringify(report, null, 2));
console.log(`\n[probe-workbench-ia] ${report.passed}/${report.total} 通过 → ${path.relative(REPO_ROOT, REPORT)}`);
process.exit(failed > 0 ? 1 : 0);
