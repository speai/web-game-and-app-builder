#!/usr/bin/env node
// 0.18.0 旗舰 10 bowling（保龄球道 / Strike Lane 3D）截图矩阵（npm run shots:bowling [-- --sweep]）
// 真实画面、不摆拍玩法数据：主菜单、三球馆瞄准、出手滚行、结算、设置、玩法面板、横屏、平板、high 档。
// 产出：docs/shots/bowling/*.png ×12（其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/bowling-shots.mjs [--no-build] [--sweep]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const sweep = args.has('--sweep');
const appDir = join(root, 'apps', 'bowling');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'bowling');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;

const SAMPLE_STATS = `(() => {
  const c = document.querySelector('#app canvas');
  if (!c) return null;
  const S = 96;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(c, 0, 0, S, S);
  const d = ctx.getImageData(0, 0, S, S).data;
  let sum = 0, sum2 = 0, sat = 0, blown = 0; const n = S * S;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sum += y; sum2 += y * y;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat += mx > 0 ? (mx - mn) / mx : 0;
    if (r >= 250 && g >= 250 && b >= 250) blown += 1;
  }
  const mean = sum / n; const sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  return { mean: +mean.toFixed(1), sd: +sd.toFixed(1), saturation: +(sat / n).toFixed(3), blownPct: +((blown / n) * 100).toFixed(2) };
})()`;

const INFO_EXPR = `(() => {
  const H = window.__bowling; const app = document.getElementById('app');
  const st = H.getState(); const stats = H.stageStats(); const ri = H.renderInfo();
  const lr = H.lastResult();
  return {
    state: st ? { phase: st.phase, mode: st.mode, score: st.score, frame: st.frame, ballInFrame: st.ballInFrame, strikes: st.strikes, spares: st.spares, pinsDown: st.pins.filter((p) => p.down).length, ballPhase: st.ball.phase, timeLeftMs: Math.round(st.timeLeftMs), elapsedMs: Math.round(st.elapsedMs) } : null,
    lastResult: lr ? { mode: lr.mode, reason: lr.reason, score: lr.score, stars: lr.stars, strikes: lr.strikes, spares: lr.spares, bestCombo: lr.bestCombo, balls: lr.balls, pins: lr.pins, accuracy: +lr.accuracy.toFixed(3) } : null,
    scene: ri.scene, frame: ri.frame, quality: stats.quality, dpr: stats.dpr, calls: stats.calls, triangles: stats.triangles, geometries: stats.geometries, textures: stats.textures, postfx: stats.postfx, flags: stats.postfxState?.flags ?? null,
    dataset: { quality: app.dataset.quality, vfit: app.dataset.vfit, phase: app.dataset.phase, theme: app.dataset.theme ?? null, mode: app.dataset.mode ?? null, result: app.dataset.result ?? null, sheetOpen: document.getElementById('sheet').hidden === false, popups: H.popupCount(), guideDots: H.guideCount() },
    errors: [...H.errors],
  };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[bowling-shots] vite build apps/bowling …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/bowling/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-bowling-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  try {
    const page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    let browser = null;
    try {
      browser = (await conn.send('Browser.getVersion')).product;
    } catch {
      /* ignore */
    }

    const results = [];
    const hideInstallBanner = async () => {
      await page.evaluate("document.getElementById('g3d-af')?.remove()");
    };
    const capture = async (def, name, extra = {}) => {
      await sleep(70);
      await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))', { awaitPromise: true });
      const info = await page.evalJson(INFO_EXPR);
      const pixels = await page.evalJson(SAMPLE_STATS);
      const file = join(outDir, name);
      await page.screenshot(file);
      const canvas = await page.evalJson("(() => { const c = document.querySelector('#app canvas'); return c ? { w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height) } : null; })()");
      const rec = { file: name, label: def.label, viewport: `${def.w}×${def.h} @${def.dpr}`, quality: info.quality, info, pixels, canvas, bytes: statSync(file).size, ...extra };
      results.push(rec);
      const s = info.state ?? {};
      console.log(`[bowling-shots] ✓ ${name} theme=${info.scene?.theme} phase=${info.dataset.phase} score=${s.score ?? '-'} frame=${s.frame ?? '-'} pinsDown=${s.pinsDown ?? '-'} calls=${info.calls} tris=${info.triangles} q=${info.quality} dpr=${info.dpr} frame=${info.frame?.ok} guide=${info.dataset.guideDots} pixels=${JSON.stringify(pixels)} bytes=${rec.bytes}`);
      if (info.errors.length > 0 || info.frame?.ok !== true || info.dataset.vfit !== 'ok') {
        console.warn(`[bowling-shots] ✗ ${name} errors=${JSON.stringify(info.errors)} frame=${JSON.stringify(info.frame)} vfit=${info.dataset.vfit}`);
        process.exitCode = 1;
      }
      return rec;
    };

    const openApp = async (def, quality) => {
      await page.setMetrics(def.w, def.h, def.dpr, true);
      await sleep(280);
      const t0 = Date.now();
      await page.navigate(`${url}?probe=1&capture=1&governor=0`);
      await page.waitFor("window.__bowling && window.__bowling.ready === true && document.getElementById('app')?.dataset.ready === '1'", 60000, `ready ${def.name}`);
      const loadMs = Date.now() - t0;
      await sleep(650);
      await page.evaluate(`window.__bowling.setQuality('${quality}')`);
      await page.waitFor(`document.getElementById('app')?.dataset.quality === '${quality}'`, 8000, `quality ${quality}`);
      await sleep(560);
      await hideInstallBanner();
      return loadMs;
    };

    const waitFor = async (predicate, timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const ok = await page.evaluate(`(() => { try { return !!(${predicate}); } catch (e) { return false; } })()`);
        if (ok) return true;
        await sleep(45);
      }
      throw new Error(`waitFor 超时：${label}`);
    };

    const startClassic = async (seed = 7) => {
      await page.evaluate(`window.__bowling.start('classic', { skipCountdown: true, seed: ${seed} })`);
      await page.waitFor("window.__bowling.getState()?.phase === 'playing'", 8000, 'playing');
      await waitFor("document.getElementById('countdown')?.hidden === true", 3000, 'countdown hidden').catch(() => undefined);
      await sleep(260);
      await hideInstallBanner();
    };

    // -----------------------------------------------------------------------
    // A. 竖屏 390×844 ultra：主菜单 + 三球馆瞄准 + 出手 + 结算 + 设置 + 玩法
    // -----------------------------------------------------------------------
    const defP = { w: 390, h: 844, dpr: 2 };
    const loadA = await openApp({ ...defP, name: 'A' }, 'ultra');
    await sleep(240);
    await capture({ ...defP, label: '竖屏 · 主菜单 · 三球馆切换 + 三模式卡（复古霓虹）· ultra（主菜单）' }, '01-390x844-ultra-menu.png', { loadMs: loadA });

    await startClassic(7);
    await page.evaluate("window.__bowling.aimTo(0.016, 0.64, -1)");
    await sleep(230);
    const recMain = await capture({ ...defP, label: '竖屏 · 复古霓虹球馆 · 首球右曲瞄准（18 枚引导光点 + 球道法线贴图）· classic · ultra（主参照）' }, '390x844-ultra.png', { loadMs: loadA });
    if (recMain.dataset?.guideDots < 12) {
      console.warn('[bowling-shots] ✗ 主图引导点不足');
      process.exitCode = 1;
    }

    await page.evaluate("window.__bowling.setTheme('wood')");
    await sleep(420);
    await page.evaluate("window.__bowling.aimTo(-0.014, 0.62, 1)");
    await sleep(220);
    await capture({ ...defP, label: '竖屏 · 经典木纹球馆 · 首球左曲瞄准 · classic · ultra' }, '02-390x844-ultra-wood-aim.png');

    await page.evaluate("window.__bowling.setTheme('space')");
    await sleep(420);
    await page.evaluate("window.__bowling.aimTo(0.010, 0.60, -1)");
    await sleep(220);
    await capture({ ...defP, label: '竖屏 · 太空三球馆 · 首球右曲瞄准 · classic · ultra' }, '03-390x844-ultra-space-aim.png');

    // 回霓虹、按内核 suggestThrow 真实出手：等球滚到球道中段拍滚行动态
    await page.evaluate('window.__bowling.setTheme("neon")');
    await sleep(360);
    const sol = await page.evalJson('window.__bowling.suggestAndThrow()');
    await waitFor("window.__bowling.shotInfo()?.z < -7500 && window.__bowling.shotInfo()?.phase === 'rolling'", 3000, 'A mid-roll');
    await capture({ ...defP, label: '竖屏 · 复古霓虹球馆 · 出手后球在球道中段滚行（引导线收起）· classic · ultra' }, '04-390x844-ultra-roll.png', { notes: { solution: sol } });

    // 等首球落定（求解器可能直接打出全中，球瓶立即复位），再拍一瓶未倒的残局 + 第二球引导
    await waitFor("window.__bowling.getState().ball.phase === 'ready' && window.__bowling.getState().rolls.length >= 1", 8000, 'A first roll settled');
    await sleep(380);
    // 若首球全中（站立瓶被复位）或洗沟（0 瓶倒），用固定偏线出手留出残局；最多 4 次，结果确定可复现
    for (const [yaw, power, spin] of [[0.036, 0.62, -1], [0.046, 0.56, 0], [0.03, 0.58, 1], [0.048, 0.5, -1]]) {
      const left = await page.evalJson('window.__bowling.getState().pins.filter((p) => p.down).length');
      if (left > 0) break;
      const before = await page.evalJson('window.__bowling.getState().rolls.length');
      await page.evaluate(`window.__bowling.aimTo(${yaw}, ${power}, ${spin})`);
      await sleep(90);
      await page.evaluate('window.__bowling.release()');
      await waitFor(`window.__bowling.getState().ball.phase === 'ready' && window.__bowling.getState().rolls.length > ${before}`, 8000, 'A leave roll settled');
      await sleep(280);
    }
    await page.evaluate('window.__bowling.aimTo(0.004, 0.62, 1)');
    await sleep(200);
    await capture({ ...defP, label: '竖屏 · 复古霓虹球馆 · 第 1 局第 2 球（首球击倒 8 瓶残局 + 补中瞄准）· classic · ultra' }, '05-390x844-ultra-spare-aim.png');

    // 经典模式结算面板（forceFinish('quit') 直达结算，数据来自真实本局）
    await page.evaluate("window.__bowling.forceFinish('quit')");
    await page.waitFor("document.getElementById('sheet-result')?.hidden === false", 5000, 'A result sheet');
    await sleep(520);
    await capture({ ...defP, label: '竖屏 · 经典 10 局结算面板（星级 / 最高分 / 六项数据）· ultra' }, '06-390x844-ultra-classic-result.png');
    await page.evaluate('window.__bowling.toMenu()');
    await sleep(520);
    await hideInstallBanner();

    // 设置面板与玩法面板（主菜单弹出）
    await page.evaluate("window.__bowling.openSheet('settings')");
    await sleep(420);
    await capture({ ...defP, label: '竖屏 · 设置面板（画质 / 语言 / 震动 / 音效音量 / 全屏）· ultra' }, '07-390x844-ultra-settings.png');
    await page.evaluate('window.__bowling.closeSheet()');
    await sleep(320);
    await page.evaluate("window.__bowling.openSheet('howto')");
    await sleep(420);
    await capture({ ...defP, label: '竖屏 · 玩法说明面板 · ultra' }, '08-390x844-ultra-howto.png');
    await page.evaluate('window.__bowling.closeSheet()');
    await sleep(260);

    // -----------------------------------------------------------------------
    // B. 横屏 844×390 ultra：主菜单 + 木馆瞄准
    // -----------------------------------------------------------------------
    const defL = { name: 'B', w: 844, h: 390, dpr: 2 };
    const loadL = await openApp(defL, 'ultra');
    await sleep(200);
    await capture({ ...defL, label: '横屏 · 主菜单（三主题 chips + 三模式卡三列）· ultra' }, '09-844x390-ultra-landscape-menu.png', { loadMs: loadL });
    await startClassic(11);
    await page.evaluate('window.__bowling.setTheme("wood")');
    await sleep(420);
    await page.evaluate('window.__bowling.aimTo(0.012, 0.62, -1)');
    await sleep(220);
    await capture({ ...defL, label: '横屏 · 经典木纹球馆 · 竖/横共用内核瞄准 · classic · ultra' }, '10-844x390-ultra-landscape-wood-aim.png');

    // -----------------------------------------------------------------------
    // C. 平板竖屏 820×1180 ultra：太空馆瞄准
    // -----------------------------------------------------------------------
    const defT = { name: 'C', w: 820, h: 1180, dpr: 2 };
    const loadT = await openApp(defT, 'ultra');
    await startClassic(19);
    await page.evaluate('window.__bowling.setTheme("space")');
    await sleep(420);
    await page.evaluate('window.__bowling.aimTo(0.008, 0.60, -1)');
    await sleep(220);
    await capture({ ...defT, label: '平板竖屏 · 太空三球馆 · 瞄准 · classic · ultra' }, '11-820x1180-ultra-tablet-space-aim.png', { loadMs: loadT });

    // -----------------------------------------------------------------------
    // D. 竖屏 390×844 high：霓虹馆瞄准（性能档对比）
    // -----------------------------------------------------------------------
    const defH = { name: 'D', w: 390, h: 844, dpr: 2 };
    const loadH = await openApp(defH, 'high');
    await startClassic(7);
    await page.evaluate('window.__bowling.aimTo(0.016, 0.64, -1)');
    await sleep(220);
    await capture({ ...defH, label: '竖屏 · 复古霓虹球馆 · high 画质档瞄准（无 SSAO/SMAA 降级对照）· ultra' }, '12-390x844-high-neon-aim.png', { loadMs: loadH });

    // -----------------------------------------------------------------------
    // 可选：三档画质扫掠
    // -----------------------------------------------------------------------
    const qualitySweep = [];
    if (sweep) {
      for (const q of ['ultra', 'high', 'smooth']) {
        const defQ = { name: `_sweep-390x844-${q}`, w: 390, h: 844, dpr: 2 };
        const loadQ = await openApp(defQ, q);
        await startClassic(7);
        await page.evaluate('window.__bowling.aimTo(0.016, 0.64, -1)');
        await sleep(200);
        const info = await page.evalJson(INFO_EXPR);
        const pixels = await page.evalJson(SAMPLE_STATS);
        await page.screenshot(join(root, 'docs', 'probes', `2026-12-29-bowling-shots-sweep-${q}.png`));
        qualitySweep.push({ quality: q, dpr: info.dpr, calls: info.calls, triangles: info.triangles, postfx: info.postfx, flags: info.flags, pixels, frameOk: info.frame?.ok === true, loadMs: loadQ });
        console.log(`[bowling-shots] sweep ${q}: dpr=${info.dpr} calls=${info.calls} tris=${info.triangles} postfx=${info.postfx} pixels=${JSON.stringify(pixels)}`);
      }
    }

    const metrics = {
      generatedAt: new Date().toISOString(),
      app: 'bowling',
      version: appVersion,
      browser,
      shots: results.map((r) => ({
        file: r.file,
        label: r.label,
        viewport: r.viewport,
        quality: r.quality,
        loadMs: r.loadMs,
        bytes: r.bytes,
        canvas: r.canvas,
        pixels: r.pixels,
        state: r.info.state,
        lastResult: r.info.lastResult,
        dataset: r.info.dataset,
        render: { calls: r.info.calls, triangles: r.info.triangles, geometries: r.info.geometries, textures: r.info.textures, dpr: r.info.dpr, postfx: r.info.postfx, flags: r.info.flags },
        frame: r.info.frame,
        scene: r.info.scene,
        notes: r.notes ?? null,
      })),
      qualitySweep,
      assets: { manifestEntries: (() => { try { const m = JSON.parse(readFileSync(join(appDir, 'assets.manifest.json'), 'utf8')); return (m.entries ?? []).length; } catch { return 0; } })() },
    };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[bowling-shots] OK shots=${results.length} → docs/shots/bowling/metrics.json`);
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[bowling-shots] FATAL', error?.stack ?? error);
  process.exit(1);
});