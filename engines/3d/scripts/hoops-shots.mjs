#!/usr/bin/env node
// 0.7.0 旗舰 04 hoops（投篮机）截图矩阵（npm run shots:hoops [-- --sweep]）
// 10 张真实节拍画面（不摆拍、不跳时间）：一局完整的经典 60 秒（街头 0–20s → 游乐园 20–40s → 海滩 40–60s → 自然时间到结算）
// 用内核 suggestShot 自动托管逐球全空心，在真实时间轴上等到对应节拍再拍：
//   01 街头首球瞄准（12 枚冰青引导光点）· 02 第 5 球金球（金球 / 金环 / HUD 金球 ×2）· 03 游乐园动态篮筐偏移 + 摩天轮
//   04 海滩黄昏进球瞬间（飘字 + 粒子）· 05 60 秒自然结束结算面板
// 另加：横屏街道瞄准 / 横屏游乐园动态篮筐 / 平板竖屏海滩黄昏 / 竖屏 high 档街道 / 连中挑战 3 命 + 金球
// （setCourt 探针不参与截图；HUD 场地标签、环境、灯光 / 天空 / BGM 与内核 state.court 同一帧一致）。
// 产出：docs/shots/hoops/<name>.png ×10 + metrics.json。
// 用法：node scripts/hoops-shots.mjs [--no-build] [--sweep]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const sweep = args.has('--sweep');
const appDir = join(root, 'apps', 'hoops');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'hoops');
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
  const H = window.__hoops; const app = document.getElementById('app');
  const st = H.getState(); const stats = H.stageStats(); const ri = H.renderInfo();
  const lr = H.lastResult();
  return {
    state: st ? { phase: st.phase, mode: st.mode, score: st.score, combo: st.combo, bestCombo: st.bestCombo, shots: st.shots, hits: st.hits, swishes: st.swishes, lives: st.lives, golden: st.golden, court: st.court, hoopX: +st.hoopX.toFixed(3), ballPhase: st.ball.phase, timeLeftMs: Math.round(st.timeLeftMs), elapsedMs: Math.round(st.elapsedMs) } : null,
    lastResult: lr ? { mode: lr.mode, reason: lr.reason, score: lr.score, stars: lr.stars, bestCombo: lr.bestCombo, hits: lr.hits, shots: lr.shots, swishes: lr.swishes, threes: lr.threes, goldenHits: lr.goldenHits, accuracy: +lr.accuracy.toFixed(3) } : null,
    scene: ri.scene, frame: ri.frame, quality: stats.quality, dpr: stats.dpr, calls: stats.calls, triangles: stats.triangles, geometries: stats.geometries, textures: stats.textures, postfx: stats.postfx, flags: stats.postfxState?.flags ?? null,
    dataset: { quality: app.dataset.quality, vfit: app.dataset.vfit, phase: app.dataset.phase, mode: app.dataset.mode ?? null, court: app.dataset.court ?? null, score: app.dataset.score ?? null, golden: app.dataset.golden ?? null, result: app.dataset.result ?? null, hudHidden: document.getElementById('hud').hidden, livesHidden: document.getElementById('hud-lives').hidden, buffHidden: document.getElementById('hud-buff').hidden, comboHidden: document.getElementById('hud-combo').hidden, accHidden: document.getElementById('hud-acc').hidden, hintHidden: document.getElementById('aim-hint').hidden, sheetOpen: document.getElementById('sheet').hidden === false, popups: H.popupCount(), guideDots: H.guideCount() },
    errors: [...H.errors],
  };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[hoops-shots] vite build apps/hoops …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/hoops/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-hoops-shots-');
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
    const capture = async (def, name, extra = {}) => {
      await sleep(60);
      await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))', { awaitPromise: true });
      const info = await page.evalJson(INFO_EXPR);
      const pixels = await page.evalJson(SAMPLE_STATS);
      const file = join(outDir, name);
      await page.screenshot(file);
      const canvas = await page.evalJson("(() => { const c = document.querySelector('#app canvas'); return c ? { w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height) } : null; })()");
      const rec = { file: name, label: def.label, viewport: `${def.w}×${def.h} @${def.dpr}`, quality: info.quality, info, pixels, canvas, bytes: statSync(file).size, ...extra };
      results.push(rec);
      const s = info.state ?? {};
      console.log(`[hoops-shots] ✓ ${name} court=${s.court} golden=${s.golden} hoopX=${s.hoopX} score=${s.score} mode=${s.mode} phase=${info.dataset.phase} calls=${info.calls} tris=${info.triangles} q=${info.quality} dpr=${info.dpr} frame=${info.frame?.ok} guide=${info.dataset.guideDots} popups=${info.dataset.popups} pixels=${JSON.stringify(pixels)} bytes=${rec.bytes}`);
      if (info.errors.length > 0 || info.frame?.ok !== true || info.dataset.vfit !== 'ok') {
        console.warn(`[hoops-shots] ✗ ${name} errors=${JSON.stringify(info.errors)} frame=${JSON.stringify(info.frame)} vfit=${info.dataset.vfit}`);
        process.exitCode = 1;
      }
      return rec;
    };

    const openApp = async (def, quality) => {
      await page.setMetrics(def.w, def.h, def.dpr, true);
      await sleep(280);
      const t0 = Date.now();
      await page.navigate(`${url}?probe=1&capture=1&governor=0`);
      await page.waitFor("window.__hoops && window.__hoops.ready === true && document.getElementById('app')?.dataset.ready === '1'", 60000, `ready ${def.name}`);
      const loadMs = Date.now() - t0;
      await sleep(650);
      await page.evaluate(`window.__hoops.setQuality('${quality}')`);
      await page.waitFor(`document.getElementById('app')?.dataset.quality === '${quality}'`, 8000, `quality ${quality}`);
      await sleep(560);
      return loadMs;
    };

    // 轮询等待条件（page.evaluate 里执行 predicate 字符串，25-60ms 粒度）
    const waitFor = async (predicate, timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const ok = await page.evaluate(`(() => { try { return !!(${predicate}); } catch (e) { return false; } })()`);
        if (ok) return true;
        await sleep(45);
      }
      throw new Error(`waitFor 超时：${label}`);
    };

    const waitGo = async () => { await waitFor("document.getElementById('countdown')?.hidden === true", 3000, 'go overlay hidden').catch(() => undefined); };

    // -----------------------------------------------------------------------
    // A. 竖屏 390×844 ultra：一局真实经典 60 秒 → 01 / 02 / 03 / 04 / 05
    // -----------------------------------------------------------------------
    const defA = { name: '01-390x844-ultra-street-aim', label: '竖屏 · 街头球场 · 首球瞄准引导（12 枚冰青光点）· classic · ultra（主参照）', w: 390, h: 844, dpr: 2 };
    const loadA = await openApp(defA, 'ultra');
    await page.evaluate("window.__hoops.start('classic', { skipCountdown: true })");
    await page.waitFor("window.__hoops.getState()?.phase === 'playing'", 6000, 'A playing');
    await sleep(300);
    await waitGo();
    // 01 首球瞄准：显示 12 枚引导光点（真实 playing 状态，未改任何玩法数据）
    const dotsA = await page.evaluate('window.__hoops.aimTo(0.0, 0.55)');
    await capture(defA, '01-390x844-ultra-street-aim.png', { loadMs: loadA, notes: { guideDots: dotsA } });

    // 自动托管真实时间轴（逐球 solve → shoot）
    await page.evaluate("window.__hoops.autoInput('win')");
    // 02 金球：第 4 球出手后暂停自动托管，等第 5 球（金球）回到 ready → 瞄准引导 + 金球 / 金环 / HUD 金球 ×2
    await waitFor("window.__hoops.getState().shots >= 4 && window.__hoops.getState().ball.phase === 'dead'", 12000, 'A golden pause');
    await page.evaluate("window.__hoops.autoInput(null)");
    await waitFor("window.__hoops.getState().ball.phase === 'ready' && window.__hoops.getState().golden === true && window.__hoops.getState().court === 0", 9000, 'A golden ready');
    await sleep(200);
    const goldenInfo = await page.evalJson(INFO_EXPR);
    const dotsGolden = await page.evaluate('window.__hoops.aimTo(-0.04, 0.57)');
    const defG = { ...defA, label: '竖屏 · 街头球场 · 第 5 球金球（金球 + 金环 + HUD 金球 ×2 + 连中倍率）· classic · ultra' };
    await capture(defG, '02-390x844-ultra-street-golden.png', { loadMs: loadA, notes: { guideDots: dotsGolden, goldenBefore: goldenInfo.state, shotsAt: goldenInfo.state?.shots } });
    await page.evaluate("window.__hoops.autoInput('win')");

    // 03 游乐园（真实时间 ≈20s 切场）：暂停托管等球场过渡完成 + 动态篮筐明显偏移 + 下一球 ready
    await waitFor("window.__hoops.getState().elapsedMs >= 19900", 24000, 'A elapsed 19.9s');
    await page.evaluate("window.__hoops.autoInput(null)");
    await waitFor("window.__hoops.getState().court === 1 && window.__hoops.renderInfo().scene.courtMix === 1 && Math.abs(window.__hoops.getState().hoopX) >= 0.34 && window.__hoops.getState().ball.phase === 'ready'", 12000, 'A park moving');
    await sleep(140);
    const defP = { ...defA, label: '竖屏 · 游乐园 · 动态篮筐偏移（|hoopX| ≥ 0.34）+ 摩天轮 · classic · ultra' };
    await capture(defP, '03-390x844-ultra-park-moving.png', { loadMs: loadA });
    await page.evaluate("window.__hoops.autoInput('win')");

    // 04 海滩黄昏（真实时间 ≈40s 切场）：继续托管，等 next shot 得分瞬间（飘字 + 粒子）
    await waitFor("window.__hoops.getState().elapsedMs >= 39900", 26000, 'A elapsed 39.9s');
    await page.evaluate("window.__hoops.autoInput(null)");
    await waitFor("window.__hoops.getState().court === 2 && window.__hoops.renderInfo().scene.courtMix === 1 && window.__hoops.getState().ball.phase === 'ready' && Math.abs(window.__hoops.getState().hoopX) >= 0.16", 12000, 'A beach ready');
    const scoreBefore = await page.evaluate("window.__hoops.getState().score");
    await page.evaluate("window.__hoops.autoInput('win')");
    await waitFor(`window.__hoops.getState().score > ${scoreBefore} && window.__hoops.popupCount() > 0 && window.__hoops.getState().court === 2`, 9000, 'A beach score popup');
    const defB = { ...defA, label: '竖屏 · 海滩黄昏 · 进球瞬间（飘字 + 网兜脉冲 + 粒子）· classic · ultra' };
    await capture(defB, '04-390x844-ultra-beach-score.png', { loadMs: loadA, notes: { scoreBefore } });

    // 05 让经典 60 秒自然走到时间到 → 结算面板
    await page.evaluate("window.__hoops.autoInput('win')");
    await page.waitFor("document.getElementById('app')?.dataset.phase === 'result' && document.getElementById('sheet-result')?.hidden === false", 30000, 'A natural time-up result');
    await sleep(650);
    const defR = { ...defA, label: '竖屏 · 经典 60 秒自然时间到 · 结算面板（星级 / 最高分 / 六项数据）· ultra' };
    const recR = await capture(defR, '05-390x844-ultra-classic-result.png', { loadMs: loadA });
    if (!recR.info.lastResult || recR.info.lastResult.reason !== 'time' || recR.info.lastResult.mode !== 'classic') {
      console.warn(`[hoops-shots] ✗ 05 结算数据异常：${JSON.stringify(recR.info.lastResult)}`);
      process.exitCode = 1;
    }

    // -----------------------------------------------------------------------
    // B. 横屏 844×390 ultra：街头瞄准 → 游乐园动态篮筐（真实 ≈20s 切场）
    // -----------------------------------------------------------------------
    const defL = { name: '06-844x390-ultra-street-aim', label: '横屏 · 街头球场 · 首球瞄准引导 · classic · ultra', w: 844, h: 390, dpr: 2 };
    const loadL = await openApp(defL, 'ultra');
    await page.evaluate("window.__hoops.start('classic', { skipCountdown: true })");
    await page.waitFor("window.__hoops.getState()?.phase === 'playing'", 6000, 'B playing');
    await waitGo();
    await sleep(70);
    await page.evaluate('window.__hoops.aimTo(0.0, 0.55)');
    await sleep(140);
    await capture(defL, '06-844x390-ultra-street-aim.png', { loadMs: loadL });
    await page.evaluate("window.__hoops.autoInput('win')");
    await waitFor("window.__hoops.getState().elapsedMs >= 19900", 24000, 'B elapsed 19.9s');
    await page.evaluate("window.__hoops.autoInput(null)");
    await waitFor("window.__hoops.getState().court === 1 && window.__hoops.renderInfo().scene.courtMix === 1 && Math.abs(window.__hoops.getState().hoopX) >= 0.3 && window.__hoops.getState().ball.phase === 'ready'", 12000, 'B park moving');
    await sleep(140);
    const defLP = { ...defL, label: '横屏 · 游乐园 · 动态篮筐偏移 + 摩天轮 · classic · ultra' };
    await capture(defLP, '07-844x390-ultra-park-moving.png', { loadMs: loadL });

    // -----------------------------------------------------------------------
    // C. 平板竖屏 820×1180 ultra：海滩黄昏（真实 ≈40s 切场）
    // -----------------------------------------------------------------------
    const defT = { name: '08-820x1180-ultra-beach', label: '平板竖屏 · 海滩黄昏 · 动态篮筐 · classic · ultra', w: 820, h: 1180, dpr: 2 };
    const loadT = await openApp(defT, 'ultra');
    await page.evaluate("window.__hoops.start('classic', { skipCountdown: true })");
    await page.waitFor("window.__hoops.getState()?.phase === 'playing'", 6000, 'C playing');
    await page.evaluate("window.__hoops.autoInput('win')");
    await waitFor("window.__hoops.getState().elapsedMs >= 39900", 46000, 'C elapsed 39.9s');
    await page.evaluate("window.__hoops.autoInput(null)");
    await waitFor("window.__hoops.getState().court === 2 && window.__hoops.renderInfo().scene.courtMix === 1 && Math.abs(window.__hoops.getState().hoopX) >= 0.18 && window.__hoops.getState().ball.phase === 'ready'", 12000, 'C beach');
    await sleep(140);
    await page.evaluate('window.__hoops.aimTo(0.05, 0.58)');
    await capture(defT, '08-820x1180-ultra-beach.png', { loadMs: loadT });

    // -----------------------------------------------------------------------
    // D. 竖屏 390×844 high：街头动态篮筐 + 连中倍率
    // -----------------------------------------------------------------------
    const defH = { name: '09-390x844-high-street', label: '竖屏 · 街头球场 · 动态篮筐 + 连中倍率 · classic · high', w: 390, h: 844, dpr: 2 };
    const loadH = await openApp(defH, 'high');
    await page.evaluate("window.__hoops.start('classic', { skipCountdown: true })");
    await page.waitFor("window.__hoops.getState()?.phase === 'playing'", 6000, 'D playing');
    await page.evaluate("window.__hoops.autoInput('win')");
    await waitFor("window.__hoops.getState().shots >= 4 && window.__hoops.getState().ball.phase === 'dead'", 14000, 'D streak pause');
    await page.evaluate("window.__hoops.autoInput(null)");
    await waitFor("window.__hoops.getState().ball.phase === 'ready' && Math.abs(window.__hoops.getState().hoopX) >= 0.22 && window.__hoops.getState().court === 0", 9000, 'D moving streak ready');
    await sleep(140);
    await capture(defH, '09-390x844-high-street.png', { loadMs: loadH });

    // -----------------------------------------------------------------------
    // E. 竖屏 390×844 ultra · 连中挑战（3 条命 + 金球）
    // -----------------------------------------------------------------------
    const defS = { name: '10-390x844-ultra-streak-golden', label: '竖屏 · 连中挑战（3 条命）· 金球瞄准 · ultra', w: 390, h: 844, dpr: 2 };
    const loadS = await openApp(defS, 'ultra');
    await page.evaluate("window.__hoops.start('streak', { skipCountdown: true })");
    await page.waitFor("window.__hoops.getState()?.phase === 'playing' && window.__hoops.getState()?.mode === 'streak'", 6000, 'E playing');
    await page.evaluate("window.__hoops.autoInput('win')");
    await waitFor("window.__hoops.getState().shots >= 4 && window.__hoops.getState().ball.phase === 'dead'", 14000, 'E golden pause');
    await page.evaluate("window.__hoops.autoInput(null)");
    await waitFor("window.__hoops.getState().ball.phase === 'ready' && window.__hoops.getState().golden === true", 9000, 'E golden ready');
    await sleep(180);
    await page.evaluate('window.__hoops.aimTo(0.03, 0.57)');
    await capture(defS, '10-390x844-ultra-streak-golden.png', { loadMs: loadS });

    // -----------------------------------------------------------------------
    // 可选：三档画质扫掠（同视口 390×844 街头，暂停自动托管后摆第一球 ready 拍）
    // -----------------------------------------------------------------------
    let qualitySweep = null;
    if (sweep) {
      qualitySweep = [];
      for (const q of ['ultra', 'high', 'smooth']) {
        const defQ = { name: `_sweep-390x844-${q}`, label: `sweep ${q}`, w: 390, h: 844, dpr: 2 };
        const loadQ = await openApp(defQ, q);
        await page.evaluate("window.__hoops.start('classic', { skipCountdown: true })");
        await page.waitFor("window.__hoops.getState()?.phase === 'playing'", 6000, `sweep ${q} playing`);
        await waitGo();
        await sleep(70);
        await page.evaluate('window.__hoops.aimTo(0.0, 0.55)');
        await sleep(120);
        await sleep(120);
        const info = await page.evalJson(INFO_EXPR);
        const pixels = await page.evalJson(SAMPLE_STATS);
        await page.screenshot(join(root, 'docs', 'probes', `2026-12-28-hoops-shots-sweep-${q}.png`));
        qualitySweep.push({ quality: q, dpr: info.dpr, calls: info.calls, triangles: info.triangles, postfx: info.postfx, flags: info.flags, pixels, frameOk: info.frame?.ok === true, loadMs: loadQ });
        console.log(`[hoops-shots] sweep ${q}: dpr=${info.dpr} calls=${info.calls} tris=${info.triangles} postfx=${info.postfx} pixels=${JSON.stringify(pixels)}`);
      }
    }

    const metrics = {
      generatedAt: new Date().toISOString(),
      app: 'hoops',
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
    console.log(`[hoops-shots] OK shots=${results.length} → docs/shots/hoops/metrics.json`);
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[hoops-shots] FATAL', error?.stack ?? error);
  process.exit(1);
});