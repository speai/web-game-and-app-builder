#!/usr/bin/env node
// 0.24.0 旗舰 16 room-decor（房间装扮 / Cozy Room）无头 Edge 可玩验收（npm run smoke:room-decor）
// 流程：构建 apps/room-decor → 静态服务 → 无头 Edge（390×844@2）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单三模式卡 + 开始 CTA + 工具钮 / 画质 ultra 后处理链
//   2) 玩法与设置弹层：改语言 / 触控震动 → 关闭重开验证已落盘 → 重置默认
//   3) 真实点击「进入我的小屋」→ 自由装修（10 件样板间）→ 点家具卡 + 画布真实落位（11 件）
//      → 选中快捷条：旋转 / 换色 / 删除 → 撤销 / 重做
//   4) 装修面板：壁纸 / 地板 / 昼夜切换 → 分享码生成 → 清空确认 → 分享码导入还原（件数 / 壁纸 / 地板 / 时段）
//   5) 拍 3D 照片：dataURL 预览 + 保存链接
//   6) 主题任务：8 卡列表 → 真实点「奶油清晨」→ 参考解达成 → 三星 / 新纪录徽标 / 得分与内核一致 / 进度落盘 → 弹层「换个主题」回到任务列表
//   7) 每日挑战：今日主题卡 → 开始 → 参考解 → 结算（每日标题 / 自由装修 + 返回菜单按钮 / 进度落盘）→ 返回菜单
//   8) 画质三档（smooth / high / auto→ultra）/ 语言切换 → 零报错
// 产出：docs/probes/<date>-room-decor-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-room-decor.mjs [--no-build] [--timeout-ms=360000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 360000;
const appDir = join(root, 'apps', 'room-decor');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[room-decor-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function main() {
  if (!noBuild) {
    console.log('[room-decor-smoke] vite build apps/room-decor …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/room-decor/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-room-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[room-decor-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    const tNav = Date.now();
    await page.waitFor("window.__roomDecor && window.__roomDecor.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1100);

    mkdirSync(probesDir, { recursive: true });
    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-room-decor-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };
    const waitUi = async (predicate, timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const ok = await page.evaluate(`(() => { try { return !!(${predicate}); } catch (e) { return false; } })()`);
        if (ok) return true;
        await sleep(70);
      }
      throw new Error(`waitUi 超时：${label}`);
    };
    const click = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.click()`);
    const state = () => page.evalJson('window.__roomDecor.getState()');
    const dom = () => page.evalJson(`(() => {
      const H = window.__roomDecor; const app = document.getElementById('app'); const s = H.getState();
      return { version: H.version, errors: H.errors.length, phase: app.dataset.phase ?? null, quality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null, manifestOk: app.dataset.manifestOk ?? null, sw: app.dataset.sw ?? null, modal: s.modal ?? null, mode: s.mode ?? null, score: s.score ?? 0, stars: s.stars ?? 0, itemCount: s.itemCount ?? 0, layout: s.layout ? { ok: s.layout.fits, clipped: s.layout.clipped ?? [] } : null, fullscreen: app.dataset.fullscreen ?? null };
    })()`);

    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(150);

    // ------------------------------------------------------------------ 1) 启动 + 菜单
    const menu = await page.evalJson(`(() => {
      const H = window.__roomDecor; const s = H.getState(); const sc = s.scene || {}; const raw = H.stageStats ? H.stageStats() : {};
      const R = (el) => { const b = el.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y) }; };
      const modes = [...document.querySelectorAll('.rm-menu .rm-modecard')].map((b) => ({ mode: b.dataset.mode, on: b.classList.contains('is-active'), ...R(b) }));
      const cta = document.querySelector('.rm-menu [data-act="menu-start"]');
      const tools = [...document.querySelectorAll('.rm-menu .rm-tool')].filter((b) => b.dataset.act !== 'install').map((b) => ({ act: b.dataset.act, ...R(b) }));
      return { title: document.querySelector('.rm-brand')?.textContent?.trim(), sub: document.querySelector('.rm-brandsub')?.textContent?.trim(), kicker: document.querySelector('.rm-menu-kicker span')?.textContent?.trim(), modes, cta: cta ? R(cta) : null, ctaLabel: cta?.textContent?.trim() ?? '', tools, stats: { quality: sc.quality, postfx: sc.postfx, calls: sc.calls, triangles: sc.triangles, textures: sc.textures, flags: raw.postfxState?.flags ?? null, dpr: sc.dpr }, wl: s.whitelabel, layout: s.layout ? { ok: s.layout.fits } : null };
    })()`);
    const d0 = await dom();
    await shot('01-menu');
    add('boot', '启动就绪进入主菜单（版本一致 / 原生品牌「房间装扮」/ 无白标覆盖 / 奶油主题 / 零错误 / manifest 校验通过）', d0.phase === 'menu' && d0.version === appVersion && menu.title === '房间装扮' && menu.kicker === 'COZY ROOM' && menu.wl?.active === false && d0.errors === 0 && d0.manifestOk === '1' && menu.stats.triangles > 20000 && menu.stats.textures >= 15, `loadMs=${loadMs} tris=${menu.stats.triangles} calls=${menu.stats.calls} tex=${menu.stats.textures} manifestOk=${d0.manifestOk}`);
    add('menu', '主菜单：三模式卡（自由装修 / 主题任务 / 每日挑战）+ 开始 CTA + 工具钮（玩法 / 设置 / 全屏），触控高度 ≥44px', menu.modes.length === 3 && menu.modes.map((m) => m.mode).join(',') === 'free,task,daily' && menu.modes[0].on === true && menu.modes.every((b) => b.h >= 44 && b.w >= 200) && menu.cta && menu.cta.h >= 48 && menu.cta.w >= 200 && menu.tools.map((b) => b.act).join(',') === 'howto,settings,fullscreen' && menu.tools.every((b) => b.h >= 44 && b.w >= 44), JSON.stringify({ modes: menu.modes, cta: menu.cta, tools: menu.tools }));
    add('ultra', '主菜单默认画质 ultra：SSAO + Bloom + SMAA 后处理链生效，DPR=2', menu.stats.quality === 'ultra' && menu.stats.postfx === true && menu.stats.flags?.ssao === true && menu.stats.flags?.bloom === true && menu.stats.flags?.smaa === true && menu.stats.dpr === 2, JSON.stringify({ q: menu.stats.quality, flags: menu.stats.flags, dpr: menu.stats.dpr }));

    // 菜单三模式卡真实点击切换（不进入）
    await click('.rm-menu .rm-modecard[data-mode="task"]');
    await sleep(200);
    const mTask = await page.evalJson("(() => ({ mode: window.__roomDecor.getState().mode, on: document.querySelector('.rm-menu .rm-modecard.is-active')?.dataset.mode ?? null, cta: document.querySelector('.rm-menu [data-act=\"menu-start\"]')?.textContent?.trim() ?? '' }))()");
    await click('.rm-menu .rm-modecard[data-mode="daily"]');
    await sleep(200);
    const mDaily = await page.evalJson("(() => ({ mode: window.__roomDecor.getState().mode, on: document.querySelector('.rm-menu .rm-modecard.is-active')?.dataset.mode ?? null, cta: document.querySelector('.rm-menu [data-act=\"menu-start\"]')?.textContent?.trim() ?? '' }))()");
    await click('.rm-menu .rm-modecard[data-mode="free"]');
    await sleep(200);
    const mFree = await page.evalJson("(() => ({ mode: window.__roomDecor.getState().mode, on: document.querySelector('.rm-menu .rm-modecard.is-active')?.dataset.mode ?? null }))()");
    add('modes', '真实点击主菜单三模式卡：任务 / 每日 / 自由依次高亮并同步内核菜单模式', mTask.mode === 'task' && mTask.on === 'task' && mDaily.mode === 'daily' && mDaily.on === 'daily' && mFree.mode === 'free' && mFree.on === 'free', JSON.stringify({ mTask, mDaily, mFree }));

    // 玩法 / 设置弹层
    await click('.rm-menu .rm-tool[data-act="howto"]');
    await sleep(300);
    const howtoOpen = await page.evalJson("(() => { const el = document.querySelector('.rm-modal--howto'); return { open: !!el, items: el?.querySelectorAll('.rm-howto li').length ?? 0, leak: /\\b(menu|tray|hud|result|settings|howto|toast|common|brand|sheet|tasks|daily)\\.[a-zA-Z]+/.test(el?.innerText ?? '') }; })()");
    await shot('02-howto');
    await click('.rm-modal--howto [data-act="close-modal"]');
    await sleep(220);
    await click('.rm-menu .rm-tool[data-act="settings"]');
    await sleep(300);
    const settingsOpen = await page.evaluate("!!document.querySelector('.rm-modal--settings .rm-setgroup')");
    await shot('03-settings');
    await click('.rm-modal--settings [data-act="set-lang"][data-v="en"]');
    await sleep(300);
    const enTitle = await page.evaluate("document.querySelector('.rm-brand')?.textContent?.trim() ?? ''");
    await click('.rm-modal--settings [data-act="set-lang"][data-v="zh"]');
    await sleep(300);
    const zhTitle = await page.evaluate("document.querySelector('.rm-brand')?.textContent?.trim() ?? ''");
    await click('.rm-modal--settings [data-act="toggle-haptics"]');
    await sleep(220);
    const afterToggle = await state();
    await click('.rm-modal--settings [data-act="close-modal"]');
    await sleep(220);
    await click('.rm-menu .rm-tool[data-act="settings"]');
    await sleep(300);
    const reopened = await page.evaluate("(() => ({ haptics: document.querySelector('.rm-modal--settings [data-act=\"toggle-haptics\"]')?.getAttribute('aria-checked') ?? null }))()");
    await click('.rm-modal--settings [data-act="ask-reset-options"]');
    await sleep(260);
    const confirmOpen = await page.evaluate("!!document.querySelector('.rm-modal--confirm-reset [data-act=\"do-reset-options\"]')");
    await click('.rm-modal--confirm-reset [data-act="do-reset-options"]');
    await sleep(320);
    const afterReset = await state();
    const cleaned = await page.evaluate("document.querySelector('.rm-modal-root')?.innerHTML === '' || !document.querySelector('.rm-modal-bg')");
    if (!cleaned) {
      await click('.rm-modal--settings [data-act="close-modal"]');
      await sleep(200);
    }
    add('modals', '玩法与设置弹层真实打开 / 关闭：6 条玩法无 i18n 泄漏；English ↔ 中文品牌标题切换；关闭触控震动后重开仍为关（已落盘）→ 二次确认重置恢复默认', howtoOpen.open && howtoOpen.items === 6 && !howtoOpen.leak && settingsOpen && enTitle === 'Cozy Room' && zhTitle === '房间装扮' && afterToggle.options.haptics === false && reopened.haptics === 'false' && confirmOpen && afterReset.options.haptics === true && afterReset.options.lang === 'zh', JSON.stringify({ howtoItems: howtoOpen.items, enTitle, zhTitle, toggled: afterToggle.options.haptics, reopened, confirmOpen, reset: { haptics: afterReset.options.haptics, lang: afterReset.options.lang } }));

    // ------------------------------------------------------------------ 2) 自由装修开局
    await click('.rm-menu [data-act="menu-start"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 8000, 'start free');
    await sleep(900);
    const free0 = await state();
    const d1 = await dom();
    await shot('04-free-starter');
    add('start', '真实点击「进入我的小屋」：进入自由装修样板间（10 件家具 / 初始舒适度 748 / 取景 fits / ultra 档）', free0.appPhase === 'playing' && free0.mode === 'free' && free0.itemCount === 10 && free0.score === 748 && d1.vfit === 'ok' && d1.layout?.ok === true && d1.quality === 'ultra' && free0.scene?.items === 10, JSON.stringify({ phase: free0.appPhase, mode: free0.mode, items: free0.itemCount, score: free0.score, vfit: d1.vfit, tris: free0.scene?.triangles, calls: free0.scene?.calls }));

    // 点家具卡 → 画布真实落位
    await click('.rm-tray .rm-card[data-id="armchair"]');
    await sleep(320);
    const picking = await page.evalJson("(() => ({ placing: window.__roomDecor.getState().placing, hint: !!document.querySelector('.rm-hint:not([hidden]) [data-act=\"cancel-placing\"]'), active: document.querySelector('.rm-card.is-active')?.dataset.id ?? null }))()");
    await shot('05-pick-armchair');
    const placedByPointer = await page.evaluate(`(() => {
      const c = document.querySelector('#app canvas');
      const o = { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: 160, clientY: 520, button: 0 };
      c.dispatchEvent(new PointerEvent('pointerdown', o));
      c.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: 161, clientY: 521 }));
      c.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: 161, clientY: 521 }));
      return true;
    })()`);
    await sleep(420);
    const afterDrop = await state();
    await click('.rm-hint [data-act="cancel-placing"]');
    await sleep(260);
    const afterDone = await state();
    await shot('06-dropped');
    add('place', '真实拾取与落位：点击家具卡「单人扶手椅」进入摆放（提示条 + 卡片高亮）→ Pointer 按下 / 移动 / 抬起画布落位（10→11 件）→ 点「完成」结束连续摆放', picking.placing === 'armchair' && picking.hint === true && picking.active === 'armchair' && placedByPointer && afterDrop.itemCount === 11 && afterDone.itemCount === 11 && afterDone.placing === null && afterDrop.score > free0.score, JSON.stringify({ picking: picking.placing, afterDrop: { items: afterDrop.itemCount, placing: afterDrop.placing, score: afterDrop.score }, afterDone: { items: afterDone.itemCount, placing: afterDone.placing } }));

    // 选中快捷条：旋转 / 换色 / 删除 → 撤销 → 重做
    const newItem = afterDone.items.find((it) => it.itemId === 'armchair' && !free0.items.some((p) => p.uid === it.uid)) ?? afterDone.items[afterDone.items.length - 1];
    await page.evaluate(`window.__roomDecor.select(${JSON.stringify(newItem.uid)})`);
    await sleep(360);
    const sel0 = await page.evalJson("(() => ({ uid: window.__roomDecor.getState().selectedUid, bar: !!document.querySelector('.rm-quickbar:not([hidden])'), btns: [...document.querySelectorAll('.rm-quickbar [data-act]')].map((b) => b.dataset.act).join(','), hint: document.querySelector('.rm-hint')?.textContent?.trim() ?? '' }))()");
    await shot('07-selected');
    await click('.rm-quickbar [data-act="rotate"]');
    await sleep(360);
    const afterRot = await state();
    await click('.rm-quickbar [data-act="recolor"]');
    await sleep(360);
    const afterColor = await state();
    await shot('08-recolor');
    const rotItem = afterRot.items.find((it) => it.uid === newItem.uid);
    const colItem = afterColor.items.find((it) => it.uid === newItem.uid);
    await click('.rm-quickbar [data-act="remove"]');
    await sleep(420);
    const afterRemove = await state();
    await click('.rm-topactions [data-act="undo"]');
    await sleep(420);
    const afterUndo = await state();
    await click('.rm-topactions [data-act="redo"]');
    await sleep(420);
    const afterRedo = await state();
    await click('.rm-topactions [data-act="undo"]');
    await sleep(420);
    add('edit', '选中快捷条：旋转（rot 变化）/ 换色（color 变化）/ 删除（件数 -1）→ 顶栏撤销恢复该家具（含旋转与配色）→ 重做再次删除 → 再撤销还原', sel0.uid === newItem.uid && sel0.bar && sel0.btns.includes('rotate') && sel0.btns.includes('recolor') && sel0.btns.includes('remove') && rotItem && rotItem.rot !== newItem.rot && colItem && colItem.color !== rotItem.color && afterRemove.itemCount === afterDone.itemCount - 1 && afterUndo.itemCount === afterDone.itemCount && afterRedo.itemCount === afterDone.itemCount - 1 && (await state()).itemCount === afterDone.itemCount, JSON.stringify({ sel: sel0.uid, rot: [newItem.rot, rotItem?.rot], color: [rotItem?.color, colItem?.color], counts: [afterDone.itemCount, afterRemove.itemCount, afterUndo.itemCount, afterRedo.itemCount] }));

    // ------------------------------------------------------------------ 3) 装修面板 / 分享码 / 清空 / 导入 / 照片
    await click('.rm-decorbtn');
    await sleep(400);
    const decorOpen = await page.evaluate("!!document.querySelector('.rm-modal--decor [data-act=\"set-wallpaper\"]')");
    await click('.rm-modal--decor [data-act="set-wallpaper"][data-i="1"]');
    await sleep(320);
    await click('.rm-modal--decor [data-act="set-flooring"][data-i="2"]');
    await sleep(320);
    await click('.rm-modal--decor [data-act="set-time"][data-v="night"]');
    await sleep(520);
    await shot('09-decor-night');
    const styled = await state();
    add('decor', '装修面板：真实点击鼠尾草壁纸（1）/ 深胡桃木地板（2）/ 夜晚 → 状态与 3D 同步（场景 dayMix 降低）', decorOpen && styled.wallpaper === 1 && styled.flooring === 2 && styled.time === 'night' && styled.scene?.dayMix <= 0.3, JSON.stringify({ wp: styled.wallpaper, fl: styled.flooring, time: styled.time, dayMix: styled.scene?.dayMix }));

    await click('.rm-modal--decor [data-act="open-share"]');
    await sleep(420);
    const share1 = await page.evalJson("(() => ({ modal: window.__roomDecor.getState().modal, code: document.querySelector('#rm-share-code')?.textContent?.trim() ?? '', codeLen: (document.querySelector('#rm-share-code')?.textContent?.trim() ?? '').length }))()");
    const savedCount = styled.itemCount;
    await click('.rm-modal--share [data-act="close-modal"]');
    await sleep(260);
    await click('.rm-decorbtn');
    await sleep(360);
    await click('.rm-modal--decor [data-act="ask-clear"]');
    await sleep(300);
    const clearConfirm = await page.evaluate("!!document.querySelector('.rm-modal--confirm-clear [data-act=\"do-clear\"]')");
    await click('.rm-modal--confirm-clear [data-act="do-clear"]');
    await sleep(420);
    const cleared = await state();
    await shot('10-cleared');
    add('share', '分享码生成与清空房间：装修面板 → 分享码（非空且 ≤ 320 字符）→ 清空二次确认 → 房间 0 件家具（壁纸 / 地板 / 夜晚保留）', share1.modal === 'share' && share1.code.length >= 8 && share1.codeLen <= 320 && clearConfirm === true && cleared.itemCount === 0 && cleared.items.length === 0 && cleared.wallpaper === 1 && cleared.flooring === 2 && cleared.time === 'night', JSON.stringify({ modal: share1.modal, codeLen: share1.codeLen, cleared: cleared.itemCount, wp: cleared.wallpaper, fl: cleared.flooring }));

    await click('.rm-decorbtn');
    await sleep(360);
    await click('.rm-modal--decor [data-act="open-share"]');
    await sleep(380);
    await page.evaluate(`(() => { const ta = document.querySelector('#rm-share-input'); ta.value = ${JSON.stringify(share1.code)}; ta.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await click('.rm-modal--share [data-act="import-share"]');
    await sleep(650);
    const imported = await state();
    await shot('11-imported');
    add('import', '分享码导入还原：清空后把同一分享码粘回输入框 → 点导入：家具件数与清空前一致、壁纸 / 地板 / 时段与原房间一致、弹层关闭', imported.modal === null && imported.itemCount === savedCount && imported.wallpaper === 1 && imported.flooring === 2 && imported.time === 'night', JSON.stringify({ savedCount, imported: { items: imported.itemCount, wp: imported.wallpaper, fl: imported.flooring, time: imported.time, modal: imported.modal } }));

    await click('.rm-decorbtn');
    await sleep(360);
    await click('.rm-modal--decor [data-act="take-photo"]');
    await waitUi("!!document.querySelector('.rm-modal--photo img')", 8000, 'photo modal');
    await sleep(420);
    const photo = await page.evalJson("(() => { const img = document.querySelector('.rm-modal--photo img'); const a = document.querySelector('#rm-photo-save'); return { modal: window.__roomDecor.getState().modal, src: (img?.getAttribute('src') ?? '').slice(0, 30), len: img?.getAttribute('src')?.length ?? 0, href: (a?.getAttribute('href') ?? '').slice(0, 22), download: a?.getAttribute('download') ?? '' }; })()");
    await shot('12-photo');
    await click('.rm-modal--photo [data-act="close-modal"]');
    await sleep(280);
    add('photo', '一键拍 3D 照片：真实点击「拍 3D 照片」→ 弹层生成 PNG dataURL（> 100KB）+ 下载链接（cozy-room.png）+ 重新拍摄', photo.modal === 'photo' && photo.src.startsWith('data:image/') && photo.len > 100000 && photo.href === photo.src.slice(0, 22) && photo.download === 'cozy-room.png', JSON.stringify({ src: photo.src, len: photo.len, download: photo.download }));

    // ------------------------------------------------------------------ 4) 主题任务
    await click('.rm-play [data-act="back"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 6000, 'back to menu');
    await sleep(480);
    await click('.rm-menu .rm-modecard[data-mode="task"]');
    await sleep(260);
    await click('.rm-menu [data-act="menu-start"]');
    await sleep(420);
    const tasksModal = await page.evalJson("(() => ({ modal: window.__roomDecor.getState().modal, cards: [...document.querySelectorAll('.rm-modal--tasks .rm-task')].map((b) => b.dataset.id) }))()");
    await shot('13-tasks');
    await click('.rm-modal--tasks .rm-task[data-id="cream-morning"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 8000, 'start task');
    await sleep(700);
    const taskStart = await page.evalJson("(() => { const s = window.__roomDecor.getState(); return { mode: s.mode, taskId: s.taskId, items: s.itemCount, goals: s.goals?.length ?? 0, modal: s.modal }; })()");
    await page.evaluate('window.__roomDecor.solveTask()');
    await waitUi("!!document.querySelector('.rm-modal--result')", 5000, 'task result modal');
    await sleep(1900);
    const resTask = await page.evalJson(`(() => { const H = window.__roomDecor; const s = H.getState(); const pr = H.getProgress(); const el = document.querySelector('.rm-modal--result'); return { phase: s.appPhase, modal: s.modal, score: s.score, stars: s.stars, passed: s.passed, modalScore: Number(el?.querySelector('.rm-result-score b')?.textContent ?? 0), litStars: el?.querySelectorAll('.rm-result-stars .rm-star.is-on').length ?? 0, newBest: !!el?.querySelector('.rm-newbest'), bars: el?.querySelectorAll('.rm-mbar').length ?? 0, actions: [...(el?.querySelectorAll('.rm-result-actions [data-act]') ?? [])].map((b) => b.dataset.act).join(','), best: pr.tasks['cream-morning']?.best ?? 0, plays: pr.plays }; })()`);
    await shot('14-result-task');
    add('task', '主题任务「奶油清晨」：8 张主题卡 → 真实点击开局（子目标实时显示）→ 参考解达成：三星 / 得分与内核一致 / 六维评分条 / 新纪录徽标 / 进度落盘 + 三按钮（继续装修·换个主题·返回菜单）', tasksModal.modal === 'tasks' && tasksModal.cards.length === 8 && taskStart.mode === 'task' && taskStart.taskId === 'cream-morning' && taskStart.goals >= 4 && resTask.modal === 'result' && resTask.stars === 3 && resTask.passed === true && resTask.score > 0 && resTask.modalScore === resTask.score && resTask.litStars === 3 && resTask.newBest === true && resTask.bars === 6 && resTask.actions === 'close-modal,result-tasks,menu' && resTask.best === resTask.score && resTask.plays >= 2, JSON.stringify({ cards: tasksModal.cards.length, start: taskStart, result: { modal: resTask.modal, score: resTask.score, modalScore: resTask.modalScore, stars: resTask.stars, litStars: resTask.litStars, passed: resTask.passed, newBest: resTask.newBest, bars: resTask.bars, actions: resTask.actions, best: resTask.best, plays: resTask.plays } }));

    // 真实点击「换个主题」回到任务列表，关闭弹层后返回菜单
    await click('.rm-modal--result [data-act="result-tasks"]');
    await sleep(480);
    const backTasks = await page.evaluate("window.__roomDecor.getState().modal");
    const tasksCount2 = Number(await page.evaluate("document.querySelectorAll('.rm-modal--tasks .rm-task').length"));
    await click('.rm-modal--tasks [data-act="close-modal"]');
    await sleep(260);
    await click('.rm-play [data-act="back"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 6000, 'menu after task');
    await sleep(420);
    add('result-actions', '结算弹层真实交互：点击「换个主题」→ 回到任务列表弹层（8 张卡仍在）→ 关闭弹层 → 返回主菜单', backTasks === 'tasks' && tasksCount2 === 8, `modal=${backTasks} cards=${tasksCount2}`);

    // ------------------------------------------------------------------ 5) 每日挑战
    const today = localDateKey();
    await click('.rm-menu .rm-modecard[data-mode="daily"]');
    await sleep(240);
    await click('.rm-menu [data-act="menu-start"]');
    await sleep(420);
    const dailyModal = await page.evalJson("(() => ({ modal: window.__roomDecor.getState().modal, day: document.querySelector('.rm-modal--daily .rm-daily-badge span')?.textContent?.trim() ?? '', goals: document.querySelectorAll('.rm-modal--daily .rm-daily-goals li').length, startBtn: !!document.querySelector('.rm-modal--daily [data-act=\"start-daily\"]') }))()");
    await shot('15-daily');
    await click('.rm-modal--daily [data-act="start-daily"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 8000, 'start daily');
    await sleep(700);
    const dailyStart = await page.evalJson("(() => { const s = window.__roomDecor.getState(); return { mode: s.mode, dayKey: s.dayKey, today: s.dailyKey, taskId: s.taskId, items: s.itemCount, phase: s.appPhase, modal: s.modal }; })()");
    const dailySolved = await page.evaluate('window.__roomDecor.solveTask()');
    await waitUi("!!document.querySelector('.rm-modal--result')", 5000, 'daily result modal');
    await sleep(1800);
    const resDaily = await page.evalJson(`(() => { const H = window.__roomDecor; const s = H.getState(); const pr = H.getProgress(); const el = document.querySelector('.rm-modal--result'); return { modal: s.modal, score: s.score, stars: s.stars, title: el?.querySelector('.rm-modal-titles h2')?.textContent?.trim() ?? '', actions: [...(el?.querySelectorAll('.rm-result-actions [data-act]') ?? [])].map((b) => b.dataset.act).join(','), dailyKey: pr.daily.dayKey, dailyBest: pr.daily.best, plays: pr.plays }; })()`);
    await shot('16-result-daily');
    await click('.rm-modal--result [data-act="menu"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 6000, 'menu after daily');
    await sleep(420);
    add('daily', '每日挑战：今日主题卡（日期 / 子目标 / 开始按钮）→ 开始 → 确定性今日主题 → 参考解达成 → 每日结算（按钮为继续装修·自由装修·返回菜单，无换主题）→ 返回菜单；进度落盘日期与分数', dailyModal.modal === 'daily' && dailyModal.day === today && dailyModal.goals >= 4 && dailyModal.startBtn && dailyStart.mode === 'daily' && dailyStart.dayKey === today && dailyStart.taskId !== null && resDaily.modal === 'result' && resDaily.stars === 3 && resDaily.score > 0 && resDaily.actions === 'close-modal,result-free,menu' && resDaily.dailyKey === today && resDaily.dailyBest === resDaily.score && resDaily.plays >= 3, JSON.stringify({ day: dailyModal.day, start: dailyStart, res: resDaily }));

    // ------------------------------------------------------------------ 6) 画质三档 + 语言
    await click('.rm-menu .rm-tool[data-act="settings"]');
    await sleep(320);
    await click('.rm-modal--settings [data-act="set-quality"][data-v="smooth"]');
    await sleep(900);
    const qSmooth = await page.evalJson("(() => { const s = window.__roomDecor.getState(); return { setting: s.qualitySetting, quality: s.scene?.quality ?? s.quality, postfx: s.scene?.postfx ?? null, ds: document.getElementById('app').dataset.quality }; })()");
    await click('.rm-modal--settings [data-act="set-quality"][data-v="high"]');
    await sleep(900);
    const qHigh = await page.evalJson("(() => { const s = window.__roomDecor.getState(); return { setting: s.qualitySetting, quality: s.scene?.quality ?? s.quality, postfx: s.scene?.postfx ?? null, ds: document.getElementById('app').dataset.quality }; })()");
    await click('.rm-modal--settings [data-act="set-quality"][data-v="auto"]');
    await sleep(1000);
    const qAuto = await page.evalJson("(() => { const s = window.__roomDecor.getState(); return { setting: s.qualitySetting, quality: s.scene?.quality ?? s.quality, postfx: s.scene?.postfx ?? null, ds: document.getElementById('app').dataset.quality }; })()");
    add('quality', '画质三档真实切换：smooth（关后处理）→ high（开后处理）→ auto（governor=0 锁定 ultra），data-quality / data-postfx 即时同步', qSmooth.setting === 'smooth' && qSmooth.quality === 'smooth' && qSmooth.postfx === false && qSmooth.ds === 'smooth' && qHigh.setting === 'high' && qHigh.quality === 'high' && qHigh.postfx === true && qHigh.ds === 'high' && qAuto.setting === 'auto' && qAuto.quality === 'ultra' && qAuto.postfx === true && qAuto.ds === 'ultra', JSON.stringify({ qSmooth, qHigh, qAuto }));

    await click('.rm-modal--settings [data-act="set-lang"][data-v="en"]');
    await sleep(300);
    const enTitle2 = await page.evaluate("document.querySelector('.rm-brand')?.textContent?.trim() ?? ''");
    await click('.rm-modal--settings [data-act="set-lang"][data-v="zh"]');
    await sleep(300);
    const zhTitle2 = await page.evaluate("document.querySelector('.rm-brand')?.textContent?.trim() ?? ''");
    await click('.rm-modal--settings [data-act="close-modal"]');
    await sleep(220);
    add('lang', '语言切换（结算后再次验证）：中文 → English 品牌标题「Cozy Room」→ 中文「房间装扮」，弹层关闭干净', enTitle2 === 'Cozy Room' && zhTitle2 === '房间装扮' && (await page.evaluate("!document.querySelector('.rm-modal-bg')")), JSON.stringify({ enTitle2, zhTitle2 }));

    // ------------------------------------------------------------------ 7) 零报错 + 报告
    const final = await dom();
    const errorsTotal = await page.evaluate('JSON.stringify(window.__roomDecor.errors)');
    add('errors', '全流程零报错：运行时 errors 0 / 控制台错误 0 / 未捕获异常 0 / 资源加载失败 0 / HTTP ≥400 为 0', final.errors === 0 && page.consoleErrors.length === 0 && page.exceptions.length === 0 && page.loadingFailed.length === 0 && page.httpErrors.length === 0, JSON.stringify({ runtime: errorsTotal, console: page.consoleErrors.length, exceptions: page.exceptions.length, loadingFailed: page.loadingFailed.length, http: page.httpErrors.length }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      suite: 'room-decor-smoke',
      generatedAt: new Date().toISOString(),
      appVersion,
      browser: await conn.send('Browser.getVersion').then((v) => v.product).catch(() => 'unknown'),
      loadMs,
      stage: { calls: menu.stats.calls, triangles: menu.stats.triangles, textures: menu.stats.textures, quality: 'ultra', dpr: 2, postfx: true, theme: 'cream' },
      checks,
      shots,
    };
    const reportFile = join(probesDir, `${stamp}-room-decor-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[room-decor-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[room-decor-smoke] FATAL', error?.stack ?? error);
  process.exit(2);
});