#!/usr/bin/env node
// 0.6.0 旗舰 03 whack3d（地鼠三洞）截图矩阵（npm run shots:whack3d [-- --sweep]）
// 与 lane-runner / tilt-maze 同口径：4 张固定组合（竖屏主参照 / 横屏 / 平板 / 竖屏 high 档）+ 可选 --sweep（ultra/high/smooth 三档同视口对照）。
// 三主题按真实游玩节拍取景：内核每 20s 自动切场（0–20s 花园 / 20–40s 厨房 / 40–60s 工坊），脚本等待 state.theme 到位后再等一只「本主题角色池」完全冒头出图
// （不借调试钩子摆拍：HUD 场景标签、环境、角色池、灯光 / 天空 / 曝光 / Bloom 都是同一帧里的真实状态；setTheme 仅留给验收探针用）。
// 产出：docs/shots/whack3d/<name>.png ×4 + metrics.json；结尾打印每张首帧耗时、draw calls、三角面、亮度统计。
// 用法：node scripts/whack3d-shots.mjs [--no-build] [--sweep]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const sweep = args.has('--sweep');
const appDir = join(root, 'apps', 'whack3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'whack3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;

const SHOTS = [
  { name: '390x844-ultra.png', w: 390, h: 844, dpr: 2, quality: 'ultra', theme: 0, mode: 'classic', label: '竖屏 · 花园主题 · 经典 60 秒 · ultra（主参照）' },
  { name: '844x390-ultra.png', w: 844, h: 390, dpr: 2, quality: 'ultra', theme: 1, mode: 'classic', label: '横屏 · 厨房主题 · 经典 60 秒 · ultra' },
  { name: '820x1180-ultra.png', w: 820, h: 1180, dpr: 2, quality: 'ultra', theme: 2, mode: 'classic', label: '平板竖屏 · 工坊主题 · 经典 60 秒 · ultra' },
  { name: '390x844-high.png', w: 390, h: 844, dpr: 2, quality: 'high', theme: 0, mode: 'classic', label: '竖屏 · 花园主题 · 经典 60 秒 · high' },
];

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

async function main() {
  if (!noBuild) {
    console.log('[whack3d-shots] vite build apps/whack3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/whack3d/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-whack-shots-');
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

    const runShot = async (def, qualityOverride, filename) => {
      const quality = qualityOverride ?? def.quality;
      await page.setMetrics(def.w, def.h, def.dpr, true);
      await sleep(260);
      const t0 = Date.now();
      await page.navigate(`${url}?probe=1&capture=1&governor=0`);
      await page.waitFor("window.__whack3d && window.__whack3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 60000, `ready ${def.name}`);
      const loadMs = Date.now() - t0;
      await sleep(650);
      await page.evaluate(`window.__whack3d.setQuality('${quality}')`);
      await page.waitFor(`document.getElementById('app')?.dataset.quality === '${quality}'`, 8000, `quality ${quality}`);
      await sleep(620);
      await page.evaluate(`window.__whack3d.start('${def.mode}', { skipCountdown: true })`);
      await page.waitFor("window.__whack3d.getState()?.phase === 'playing'", 6000, 'playing');
      // 真实时间轴等主题到位：0 花园（立即）→ 1 厨房（≈20s）→ 2 工坊（≈40s），期间不干预玩法
      if (def.theme > 0) {
        await page.waitFor(`window.__whack3d.getState()?.theme === ${def.theme}`, def.theme === 2 ? 46000 : 26000, `theme=${def.theme}`);
      }
      // 等到一只本主题角色池（char 属于 [theme*2, theme*2+1]）完全冒头（rise ≥ 0.98 且已过 pop 进入 idle），再拍“角色出洞”的瞬间
      let target = null;
      for (let i = 0; i < 160; i += 1) {
        await sleep(60);
        const list = await page.evalJson('window.__whack3d.targetHoles()');
        const hit = list.find((t) => t.rise >= 0.98 && t.ageMs >= 520 && t.kind !== 'bomb' && t.char >= 0 && Math.floor(t.char / 2) === def.theme);
        if (hit) {
          target = hit;
          break;
        }
        const ph = await page.evalJson("JSON.stringify(window.__whack3d.getState()?.phase ?? 'ended')");
        if (ph !== 'playing') break;
      }
      await sleep(90);
      await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))', { awaitPromise: true });
      const info = await page.evalJson(`(() => {
        const H = window.__whack3d; const app = document.getElementById('app');
        const st = H.getState(); const stats = H.stageStats(); const ri = H.renderInfo();
        return { state: { phase: st.phase, mode: st.mode, score: st.score, combo: st.combo, lives: st.lives, timeLeftMs: Math.round(st.timeLeftMs), theme: st.theme }, sceneTheme: ri.scene.theme, quality: stats.quality, dpr: stats.dpr, calls: stats.calls, triangles: stats.triangles, geometries: stats.geometries, textures: stats.textures, postfx: stats.postfx, flags: stats.postfxState?.flags ?? null, frame: ri.frame, scene: ri.scene, dataset: { quality: app.dataset.quality, vfit: app.dataset.vfit, vframe: app.dataset.vframe, version: app.dataset.version, phase: app.dataset.phase }, errors: [...H.errors] };
      })()`);
      const pixels = await page.evalJson(SAMPLE_STATS);
      const file = filename ? join(root, 'docs', 'probes', filename) : join(outDir, def.name);
      await page.screenshot(file);
      const canvas = await page.evalJson("(() => { const c = document.querySelector('#app canvas'); return c ? { w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height) } : null; })()");
      return { file: filename ?? def.name, label: def.label, viewport: `${def.w}×${def.h} @${def.dpr}`, quality, theme: def.theme, target: target ? { hole: target.hole, kind: target.kind, char: target.char, rise: +target.rise.toFixed(2) } : null, loadMs, info, pixels, canvas, bytes: statSync(file).size };
    };

    const results = [];
    for (const def of SHOTS) {
      const r = await runShot(def);
      results.push(r);
      console.log(`[whack3d-shots] ✓ ${r.file} ${r.label} loadMs=${r.loadMs} calls=${r.info.calls} tris=${r.info.triangles} quality=${r.info.quality} dpr=${r.info.dpr} frame=${r.info.frame?.ok} target=${JSON.stringify(r.target)} pixels=${JSON.stringify(r.pixels)} bytes=${r.bytes}`);
      if (r.info.errors.length > 0 || r.info.frame?.ok !== true) {
        console.warn(`[whack3d-shots] ✗ ${r.file} errors=${JSON.stringify(r.info.errors)} frame=${JSON.stringify(r.info.frame)}`);
        process.exitCode = 1;
      }
    }

    let qualitySweep = null;
    if (sweep) {
      qualitySweep = [];
      const base = SHOTS[0];
      for (const q of ['ultra', 'high', 'smooth']) {
        const r = await runShot(base, q, `_sweep-390x844-${q}.png`);
        qualitySweep.push({ quality: q, dpr: r.info.dpr, calls: r.info.calls, triangles: r.info.triangles, postfx: r.info.postfx, flags: r.info.flags, pixels: r.pixels, frameOk: r.info.frame?.ok === true, loadMs: r.loadMs });
        console.log(`[whack3d-shots] sweep ${q}: dpr=${r.info.dpr} calls=${r.info.calls} tris=${r.info.triangles} postfx=${r.info.postfx} pixels=${JSON.stringify(r.pixels)}`);
      }
    }

    const metrics = {
      generatedAt: new Date().toISOString(),
      app: 'whack3d',
      version: appVersion,
      browser,
      shots: results.map((r) => ({ file: r.file, label: r.label, viewport: r.viewport, quality: r.quality, theme: r.theme, target: r.target, loadMs: r.loadMs, bytes: r.bytes, canvas: r.canvas, pixels: r.pixels, state: r.info.state, render: { calls: r.info.calls, triangles: r.info.triangles, geometries: r.info.geometries, textures: r.info.textures, dpr: r.info.dpr, postfx: r.info.postfx, flags: r.info.flags }, frame: r.info.frame, scene: r.info.scene, dataset: r.info.dataset })),
      qualitySweep,
      assets: { manifestEntries: (() => { try { const m = JSON.parse(readFileSync(join(appDir, 'assets.manifest.json'), 'utf8')); return (m.entries ?? []).length; } catch { return 0; } })() },
    };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[whack3d-shots] OK shots=${results.length} → docs/shots/whack3d/metrics.json`);
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[whack3d-shots] FATAL', error?.stack ?? error);
  process.exit(1);
});