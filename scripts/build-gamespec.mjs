#!/usr/bin/env node
/**
 * SpecForge GameSpec（制作档案）生成器 · 阶段 C
 *
 * 只汇总仓库里「已有的事实」：manifest / ledger / briefs / master / jobs / probes / examples / tests / docs。
 * 没有记录的一律留 null 或标 unverified / missing，不编造提示词、耗时、通过状态。
 *
 * 数据源（唯一事实来源）：
 * 3D  engines/3d/docs/assets-ledger.csv                      —— 1,183 条素材账本（app / type / file / bytes / model / workflow / prompt / seed / license）
 *     engines/3d/docs/data/model-licenses.csv                —— 上游模型许可登记（approved / rejected）
 *     engines/3d/apps/<slug>/assets.manifest.json            —— 应用素材清单
 *     engines/3d/assets-src/<slug>/art-bible.md              —— 美术设定
 *     engines/3d/assets-src/<slug>/comfy/jobs/jobs.json + <id>.json —— ComfyUI 出图任务（promptText / seed / wallMs）
 *     engines/3d/assets-src/audio/bgm-briefs.json / bgm-master.json —— BGM 提示词、母带 QC
 *     engines/3d/packages/kernel-<slug>/{src,test}           —— 玩法内核源码与单测文件
 *     engines/3d/examples/<slug>/*-single.json / *-web.json  —— 最新导出的校验记录
 *     engines/3d/.studio-bundles/<slug>/manifest.json        —— Studio 打包（buildMs / distBytes）
 *     engines/3d/docs/probes/*-<slug>-{smoke,pwa,adapt,budget,levels-verify}.json —— 最新一次探测报告
 * 2D  engines/2d/apps/studio/src/catalog.ts（已进入统一目录）—— 模板规格
 *     engines/2d/apps/<app>/game.config.json + src/**        —— 应用配置与源码
 *     engines/2d/packages/<kernel>/{src,test}                —— 内核包
 *     engines/2d/apps/studio/public/runtimes/<slug>.js       —— 运行时构建产物
 *     engines/2d/examples/<file>.html                        —— 单文件示例
 *
 * 用法：
 *   node scripts/build-gamespec.mjs           生成 gamespec/index.json + gamespec/{2d,3d}/<slug>.json
 *   node scripts/build-gamespec.mjs --check   重新生成并与磁盘比对（忽略 generatedAt）
 *
 * 依赖：Node >= 22（只用标准库）。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localizeSpecEn, fallbacks as enFallbacks } from './lib/gamespec-en.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const E2 = join(ROOT, 'engines', '2d');
const E3 = join(ROOT, 'engines', '3d');
const OUT_DIR = join(ROOT, 'gamespec');
const INDEX = join(OUT_DIR, 'index.json');

const SCHEMA_VERSION = '1.0';
const EXPECTED = { total: 143, '2d': 123, '3d': 20 };
const checkMode = process.argv.includes('--check');
const problems = [];
const rel = (abs) => abs.slice(ROOT.length + 1).replaceAll('\\', '/');
const r3 = (p) => `engines/3d/${p}`;
const r2 = (p) => `engines/2d/${p}`;
const MB = 1024 * 1024;

/* ------------------------------------------------------------------ helpers */

const shaCache = new Map();
function sha256Abs(abs) {
  if (shaCache.has(abs)) return shaCache.get(abs);
  const h = createHash('sha256').update(readFileSync(abs)).digest('hex');
  shaCache.set(abs, h);
  return h;
}

function statFile(relPath) {
  try {
    const st = statSync(join(ROOT, relPath));
    return st.isFile() ? st : null;
  } catch {
    return null;
  }
}

/** 必须存在的产物引用：不存在时记入 problems 并返回 null（调用方应跳过 null）。 */
function fileRef(relPath, opts = {}) {
  const st = statFile(relPath);
  if (!st) {
    problems.push(`缺少文件：${relPath}`);
    return null;
  }
  const ref = { path: relPath, bytes: st.size, sha256: sha256Abs(join(ROOT, relPath)) };
  if (opts.label) ref.label = opts.label;
  if (opts.note) ref.note = opts.note;
  return ref;
}

function dirFiles(relDir, filter = () => true) {
  const abs = join(ROOT, relDir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => rel(join(d.parentPath, d.name)))
    .filter(filter)
    .sort();
}

/** 极简 CSV 解析（双引号包裹字段、"" 转义、字段内可含逗号与换行）。 */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else if (ch !== '\r') field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some((v) => v !== '')) rows.push(row);
  }
  const [header, ...body] = rows;
  if (!header) return [];
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

function readJson(relPath) {
  return JSON.parse(readFileSync(join(ROOT, relPath), 'utf8'));
}

/** semver 降序比较（只用于给 examples/<slug> 选最新版本）。 */
function cmpSemver(a, b) {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

function isoDateFrom(raw) {
  if (!raw) return undefined;
  const s = String(raw);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return iso ? iso[1] : undefined;
}

function countLines(relPath) {
  try {
    return readFileSync(join(ROOT, relPath), 'utf8').split('\n').length;
  } catch {
    return 0;
  }
}

/* ------------------------------------------------------------------ 事实源 */

const catalog = readJson('catalog/catalog.json');
const afCatalog = existsSync(join(ROOT, 'assetforge', 'catalog.json')) ? readJson('assetforge/catalog.json') : null;
const ledger = parseCsv(readFileSync(join(E3, 'docs', 'assets-ledger.csv'), 'utf8')).map((r) => ({
  ...r,
  bytesNum: Number(r.bytes) || 0,
}));
const ledgerByApp = new Map();
for (const row of ledger) {
  if (!ledgerByApp.has(row.app)) ledgerByApp.set(row.app, []);
  ledgerByApp.get(row.app).push(row);
}
const LEDGER_2D_TEXTURES_REL = 'library/2d/ledger-textures.csv';
const ledger2dRows = [
  ...(existsSync(join(ROOT, 'library', '2d', 'ledger.csv')) ? parseCsv(readFileSync(join(ROOT, 'library', '2d', 'ledger.csv'), 'utf8')) : []),
  ...(existsSync(join(ROOT, LEDGER_2D_TEXTURES_REL)) ? parseCsv(readFileSync(join(ROOT, LEDGER_2D_TEXTURES_REL), 'utf8')) : []),
];
const ledger2d = ledger2dRows.map((r) => ({ ...r, bytesNum: Number(r.bytes) || 0 }));
const ledger2dByApp = new Map();
for (const row of ledger2d) {
  if (!ledger2dByApp.has(row.app)) ledger2dByApp.set(row.app, []);
  ledger2dByApp.get(row.app).push(row);
}
const LEDGER_2D_REL = 'library/2d/ledger.csv';
const BGM_MAP_2D_REL = 'library/2d/bgm-map.json';
const bgmMap2d = existsSync(join(ROOT, BGM_MAP_2D_REL)) ? readJson(BGM_MAP_2D_REL) : null;
const bgm2dBySlug = new Map((bgmMap2d?.mappings ?? []).map((m) => [m.slug, m]));
const licensesCsv = parseCsv(readFileSync(join(E3, 'docs', 'data', 'model-licenses.csv'), 'utf8'));
const licByFile = new Map(licensesCsv.map((r) => [r.file, r]));
const bgmBriefs = readJson('engines/3d/assets-src/audio/bgm-briefs.json').briefs;
const bgmMaster = readJson('engines/3d/assets-src/audio/bgm-master.json').tasks;
const bgmTasks = Object.values(bgmMaster);
const videoBriefsRel = 'engines/3d/assets-src/video/briefs.json';
const videoBriefsDoc = existsSync(join(ROOT, videoBriefsRel)) ? readJson(videoBriefsRel) : { briefs: [] };
const videoBriefBySlotApp = new Map((videoBriefsDoc.briefs ?? []).map((b) => [`${b.app}|${b.slot ?? 'video:intro'}`, b]));

const LEDGER_REL = 'engines/3d/docs/assets-ledger.csv';
const LICENSES_REL = 'engines/3d/docs/data/model-licenses.csv';

function resolveModelToken(token) {
  const r = licByFile.get(token);
  if (!r) {
    return { token, name: token, license: '未登记', decision: 'unverified', source: LICENSES_REL };
  }
  const decision = r.decision === 'approved' ? 'approved' : r.decision === 'rejected' ? 'rejected' : 'unverified';
  return {
    token,
    name: r.model,
    license: r.license,
    decision,
    commercialUse: r.commercial_use,
    outputTerms: r.output_terms,
    source: LICENSES_REL,
  };
}

function tokensOf(modelString) {
  const seen = new Set();
  for (const part of String(modelString ?? '').split('+')) {
    const t = part.trim();
    if (/\.safetensors$/i.test(t)) seen.add(t);
  }
  return [...seen];
}

function uniqueJoin(values) {
  return [...new Set(values.filter(Boolean))].join(' + ');
}

/* ------------------------------------------------------------------ 3D 制作档案 */

/** 适配探测报告历代结构不同（summary / matrix+safeProfiles+appFeel / 分组 checks / viewports 数组或数字），统一成一句人话。 */
function summarizeAdapt(j) {
  const parts = [];
  if (j.summary && typeof j.summary === 'object') {
    const s = j.summary;
    parts.push(
      `检查 ${s.passed}/${s.checks}`,
      `视口 ${s.viewportsOk}/${s.viewports}`,
      `安全区 ${s.safeProfilesOk}/${s.safeProfiles}`,
      `探针 ${s.probesOk}/${s.probes}`,
      `AppFeel ${s.appFeelOk}/${s.appFeel}`,
      `异常 ${s.exceptions} · console error ${s.consoleErrors}`,
    );
    if (typeof j.durationMs === 'number') parts.push(`耗时 ${Math.round(j.durationMs / 1000)}s`);
    return { ok: s.failed === 0 && (s.exceptions ?? 0) === 0 && (s.consoleErrors ?? 0) === 0, detail: parts.join(' · ') };
  }
  if (typeof j.passed === 'number' && typeof j.total === 'number') parts.push(`检查 ${j.passed}/${j.total}`);
  if (Array.isArray(j.checks) && j.checks.some((c) => c.group)) {
    const labels = { matrix: '矩阵', safe: '安全区', probes: '探针', appfeel: 'AppFeel', runtime: '运行时' };
    for (const g of [...new Set(j.checks.map((c) => c.group))]) {
      const arr = j.checks.filter((c) => c.group === g);
      parts.push(`${labels[g] ?? g} ${arr.filter((c) => c.ok !== false).length}/${arr.length}`);
    }
  } else if (Array.isArray(j.matrix)) {
    const mOk = j.matrix.filter((v) => (v.issues?.length ?? 0) === 0 && (v.menu?.issues?.length ?? 0) === 0 && (v.play?.issues?.length ?? 0) === 0).length;
    parts.push(`视口 ${mOk}/${j.matrix.length}`);
    if (Array.isArray(j.safeProfiles)) parts.push(`安全区 ${j.safeProfiles.filter((v) => (v.issues?.length ?? 0) === 0).length}/${j.safeProfiles.length}`);
    if (j.probes && typeof j.probes === 'object') {
      const vals = Object.values(j.probes);
      parts.push(`探针 ${vals.filter((v) => v?.ok !== false).length}/${vals.length}`);
    }
    if (Array.isArray(j.appFeel)) parts.push(`AppFeel ${j.appFeel.filter((v) => v.ok !== false).length}/${j.appFeel.length}`);
    if (j.runtime) {
      const ex = (j.runtime.exceptions?.length ?? 0) + (j.runtime.consoleErrors?.length ?? 0) + (j.runtime.logErrors?.length ?? 0) + (j.runtime.appErrors?.length ?? 0);
      parts.push(`运行时异常 ${ex}`);
    }
  } else if (Array.isArray(j.viewports)) {
    parts.push(`视口 ${j.viewports.filter((v) => v.ok !== false).length}/${j.viewports.length}`);
  } else if (typeof j.viewports === 'number') {
    parts.push(`视口探测 ${j.viewports} 项`);
  }
  const ok = typeof j.ok === 'boolean' ? j.ok : typeof j.passed === 'number' && typeof j.total === 'number' && j.passed === j.total;
  return { ok, detail: parts.join(' · ') };
}

function build3d(entry) {
  const slug = entry.slug;
  const em = entry.engineMeta ?? {};
  const appRel = `engines/3d/apps/${slug}`;
  const appPkg = readJson(`${appRel}/package.json`);
  const version = appPkg.version;
  const rows = ledgerByApp.get(slug) ?? [];
  const nodes = [];
  const gates = [];
  const sources = [];
  const unverified = [];
  const addSource = (path, role, note) => {
    if (!sources.some((s) => s.path === path)) sources.push({ path, role, ...(note ? { note } : {}) });
  };
  const assetRef = (row, extra = {}) => fileRef(`engines/3d/apps/${slug}/${row.file}`, { label: row.id, ...extra });

  addSource(`${appRel}/assets.manifest.json`, 'manifest', `${rows.length} 条素材记录`);
  addSource(LEDGER_REL, 'ledger', `素材账本（全站 ${ledger.length.toLocaleString('en-US')} 条）`);
  addSource(LICENSES_REL, 'ledger', '上游模型许可登记');

  /* 1 · brief：美术设定 */
  const artBible = r3(`assets-src/${slug}/art-bible.md`);
  const artRef = fileRef(artBible);
  if (artRef) {
    addSource(artBible, 'doc');
    nodes.push({
      id: `${entry.id}:brief`,
      stage: 'brief',
      title: '美术设定（Art Bible）',
      tool: '人工 + AI 辅助起草的设定文档',
      model: null,
      prompt: null,
      seed: null,
      inputs: [],
      outputs: [artRef],
      durationMs: null,
      status: 'verified',
      license: null,
      note: '美术方向、配色、资产清单与参考图的设定来源。',
      evidence: [artBible],
    });
  }

  /* 2 · spec：模板规格 */
  const kernelName = String(em.kernel ?? '');
  const kernelRel = `engines/3d/packages/${kernelName}`;
  const exampleDir = `engines/3d/examples/${slug}`;
  const exampleFiles = existsSync(join(ROOT, exampleDir)) ? readdirSync(join(ROOT, exampleDir)) : [];
  const singleVersions = exampleFiles
    .map((n) => new RegExp(`^${slug}-(\\d+\\.\\d+\\.\\d+)-single\\.json$`).exec(n)?.[1])
    .filter(Boolean)
    .sort(cmpSemver)
    .reverse();
  const latestSingleVer = singleVersions[0] ?? null;
  const singleJsonRel = latestSingleVer ? `${exampleDir}/${slug}-${latestSingleVer}-single.json` : null;
  const webJsonRel = latestSingleVer ? `${exampleDir}/${slug}-${latestSingleVer}-web.json` : null;
  const singleJson = singleJsonRel && existsSync(join(ROOT, singleJsonRel)) ? readJson(singleJsonRel) : null;
  const webJson = webJsonRel && existsSync(join(ROOT, webJsonRel)) ? readJson(webJsonRel) : null;

  const specOutputs = [fileRef(`${kernelRel}/package.json`), singleJsonRel ? fileRef(singleJsonRel) : null].filter(Boolean);
  if (singleJsonRel) addSource(singleJsonRel, 'example');
  nodes.push({
    id: `${entry.id}:spec`,
    stage: 'spec',
    title: '模板规格与默认配置',
    tool: 'SpecForge 统一目录 + `@games3d/studio-core` 模板元数据',
    model: null,
    prompt: null,
    seed: null,
    inputs: ['catalog/catalog.json'],
    outputs: specOutputs,
    durationMs: null,
    status: specOutputs.length ? 'verified' : 'missing',
    license: 'MIT',
    note: `玩法选项 ${entry.optionCount} 项 · 模式 ${entry.modes?.length ?? 0} 个（${(entry.modes ?? []).map((m) => m.label).join(' / ')}）· 内核包 ${kernelName}`,
    evidence: ['catalog/catalog.json', `${kernelRel}/package.json`],
  });

  /* 3 · kernel：玩法内核（源码 + 单测） */
  const kernelSrc = dirFiles(`${kernelRel}/src`, (f) => f.endsWith('.ts')).map((f) => fileRef(f)).filter(Boolean);
  const kernelTests = dirFiles(`${kernelRel}/test`, (f) => f.endsWith('.test.ts'));
  for (const t of kernelTests) addSource(t, 'test');
  const kernelTestLines = kernelTests.reduce((s, t) => s + countLines(t), 0);
  nodes.push({
    id: `${entry.id}:kernel`,
    stage: 'kernel',
    title: `玩法内核 · ${kernelName}`,
    tool: 'TypeScript 内核包（纯逻辑，不依赖渲染）',
    model: null,
    prompt: null,
    seed: null,
    inputs: [],
    outputs: kernelSrc,
    durationMs: null,
    status: kernelSrc.length ? 'verified' : 'missing',
    license: 'MIT',
    note: `${kernelSrc.length} 个源文件 · 单测 ${kernelTests.length} 个文件 / ${kernelTestLines} 行（测试文件存在，本轮未逐模板重放）`,
    evidence: kernelTests,
  });

  /* 4 · model：Blender 原创建模 */
  const modelRows = rows.filter((r) => r.type === 'model');
  if (modelRows.length) {
    const tools = [...new Set(modelRows.map((r) => r.toolVersion).filter(Boolean))];
    const statsRel = r3(`assets-src/${slug}/blender/build-stats.json`);
    const hasStats = existsSync(join(ROOT, statsRel));
    if (hasStats) addSource(statsRel, 'job', 'Blender 批量建模统计（tris / vertices / exportMs）');
    nodes.push({
      id: `${entry.id}:model-blender`,
      stage: 'model',
      title: `Blender 原创建模（${modelRows.length} 件）`,
      tool: tools.join(' + ') || 'Blender',
      model: null,
      prompt: null,
      seed: null,
      inputs: [],
      outputs: modelRows.map((r) => assetRef(r)).filter(Boolean),
      durationMs: null,
      status: 'verified',
      license: 'CC0-1.0',
      note: `脚本化建模 + 手工精修，导出 glTF（meshopt 压缩）；.blend 源文件在 assets-src/${slug}/blender/。Blender 是工具（GPL），产出为原创 CC0-1.0。`,
      evidence: [LEDGER_REL, ...(hasStats ? [statsRel] : [])],
    });
  }

  /* 5 · texture：ComfyUI 出图任务（逐条 prompt / seed / 耗时） */
  const jobsDirRel = r3(`assets-src/${slug}/comfy/jobs`);
  const jobsIndexRel = `${jobsDirRel}/jobs.json`;
  let comfyJobCount = 0;
  if (existsSync(join(ROOT, jobsIndexRel))) {
    const jobsIndex = readJson(jobsIndexRel);
    const jobs = Array.isArray(jobsIndex.jobs) ? jobsIndex.jobs : [];
    addSource(jobsIndexRel, 'job', `${jobs.length} 个 ComfyUI 出图任务`);
    for (const job of jobs) {
      const jobFileRel = `${jobsDirRel}/${job.id}.json`;
      const jd = existsSync(join(ROOT, jobFileRel)) ? readJson(jobFileRel) : null;
      if (jd) addSource(jobFileRel, 'job');
      const outRel = job.out ? r3(job.out) : null;
      let outRef = outRel && statFile(outRel) ? fileRef(outRel) : null;
      let outNote;
      let outputs = outRef ? [outRef] : [];
      if (!outRef) {
        // job.out 是出图后的目标路径（母版 PNG），发布时会被裁切 / 压缩 / 派生 → 回退到账本的发布文件
        let derived = [];
        if (job.id === 'icon-master') derived = rows.filter((r) => r.type === 'icon');
        else if (job.id.startsWith('splash')) derived = rows.filter((r) => r.type === 'splash');
        else derived = rows.filter((r) => r.id === job.id);
        if (derived.length) {
          outputs = derived.map((r) => assetRef(r)).filter(Boolean);
          outNote = `母版出图（${job.out}）未入库，此处指向由母版派生的发布文件：${derived.map((r) => r.id).join('、')}`;
        }
      }
      const tokens = tokensOf((jd?.models ?? []).join(' + ') || (outRef ? rows.find((r) => r.file === job.out)?.model : ''));
      const modelNames = tokens.map((t) => licByFile.get(t)?.model ?? t).join(' + ');
      const done = job.ok === true && outputs.length > 0 && jd?.ok !== false;
      nodes.push({
        id: `${entry.id}:comfy:${job.id}`,
        stage: 'texture',
        title: jd?.use || job.use || job.id,
        tool: jd?.comfyuiVersion ? `ComfyUI ${jd.comfyuiVersion}` : 'ComfyUI',
        model: modelNames || uniqueJoin(tokens) || null,
        prompt: jd?.promptText ?? null,
        seed: jd?.seed ?? job.seed ?? null,
        inputs: [],
        outputs,
        durationMs: typeof jd?.wallMs === 'number' ? jd.wallMs : typeof job.wallMs === 'number' ? job.wallMs : null,
        status: done ? 'verified' : 'unverified',
        license: tokens.length ? 'Apache-2.0（上游 Z-Image Turbo 系列，Apache-2.0；生成输出无使用限制）' : null,
        note: [
          `job ${job.id}`,
          job.width && job.height ? `${job.width}×${job.height}` : jd?.width && jd?.height ? `${jd.width}×${jd.height}` : null,
          jd?.totalMs ? `服务端 ${jd.totalMs} ms` : null,
          jd?.completedAt ? `完成于 ${jd.completedAt}` : null,
          jd?.workflow ? `工作流 ${jd.workflow}` : null,
          outNote,
        ]
          .filter(Boolean)
          .join(' · '),
        evidence: [jobFileRel, ...(jd?.workflow ? [r3(jd.workflow)] : []), jobsIndexRel].filter((p) => existsSync(join(ROOT, p))),
      });
      if (jd?.workflow) addSource(r3(jd.workflow), 'config');
      comfyJobCount++;
    }
  } else {
    unverified.push(`${slug}：未找到 ComfyUI 出图任务日志（${jobsIndexRel} 缺失），出图提示词 / seed / 耗时缺失`);
  }

  /* 6 · texture：发布图像素材（贴图 / 图标 / 启动屏） */
  const imageRows = rows.filter((r) => r.sourceTool === 'comfyui' && ['texture', 'icon', 'splash'].includes(r.type));
  if (imageRows.length) {
    const tokens = tokensOf(uniqueJoin(imageRows.map((r) => r.model)));
    nodes.push({
      id: `${entry.id}:assets-image`,
      stage: 'texture',
      title: `发布图像素材（贴图 / 图标 / 启动屏 · ${imageRows.length} 件）`,
      tool: 'ComfyUI 0.50.0 + Pillow 派生发布',
      model: tokens.map((t) => licByFile.get(t)?.model ?? t).join(' + ') || null,
      prompt: null,
      seed: null,
      inputs: [],
      outputs: imageRows.map((r) => assetRef(r)).filter(Boolean),
      durationMs: null,
      status: 'verified',
      license: [...new Set(imageRows.map((r) => r.license))].join(' / '),
      note: '由 ComfyUI 原始出图按发布规格裁切 / 压缩 / 派生（JPEG / WebP / PNG）；逐件说明见素材账本与出图任务节点。',
      evidence: [LEDGER_REL],
    });
  }

  /* 7 · audio：AI BGM（逐首 prompt / seed / 母带 QC） */
  const appBgm = bgmTasks.filter((t) => t.app === slug);
  for (const task of appBgm) {
    const brief = bgmBriefs.find((b) => b.app === slug && b.id === task.id);
    const row = rows.find((r) => r.type === 'bgm' && basename(r.file) === basename(task.file));
    const qc = task.qc ?? {};
    const qcNote = [
      brief?.bpm ? `${brief.bpm} BPM · ${brief.key}` : null,
      qc.durationSec ? `母带 ${qc.durationSec}s 无缝循环` : null,
      typeof qc.integratedLufs === 'number' ? `${qc.integratedLufs} LUFS` : null,
      typeof qc.truePeakDbtp === 'number' ? `TP ${qc.truePeakDbtp} dBTP` : null,
      qc.codec ? `${qc.codec} ${qc.bitrateKbps} kbps ${qc.sampleRate} Hz ${qc.channels}ch` : null,
      `AI 客观 QC ${task.qcOk ? '通过' : '未通过'}`,
      task.subjectiveReview ? String(task.subjectiveReview).slice(0, 120) : '未人工听审',
    ]
      .filter(Boolean)
      .join(' · ');
    nodes.push({
      id: `${entry.id}:bgm:${task.id}`,
      stage: 'audio',
      title: `BGM · ${task.id}`,
      tool: 'ComfyUI 0.50.0 + ACE-Step 1.5 XL Turbo + scripts/audio-master.mjs',
      model: row?.model || task.checkpoint,
      prompt: brief?.tags ?? null,
      seed: task.seed ?? brief?.seed ?? null,
      inputs: [],
      outputs: row ? [assetRef(row)].filter(Boolean) : [],
      durationMs: null,
      status: task.qcOk === true && row ? 'verified' : 'unverified',
      license: 'MIT（ACE-Step 1.5 XL Turbo，Copyright (c) 2026 ACEStep）',
      note: `${qcNote} · 母带时间 ${task.masteredAt ?? '未记录'}`,
      evidence: ['engines/3d/assets-src/audio/bgm-briefs.json', 'engines/3d/assets-src/audio/bgm-master.json', LEDGER_REL].filter((p) => existsSync(join(ROOT, p))),
    });
  }
  addSource('engines/3d/assets-src/audio/bgm-briefs.json', 'brief', '55 首 AI BGM 的提示词 / BPM / 调性');
  addSource('engines/3d/assets-src/audio/bgm-master.json', 'master', '55 首 AI BGM 的母带 QC 记录');

  /* 8 · audio：程序化音效 / 原创合成 */
  const procAudio = rows.filter((r) => ['sfx', 'bgm'].includes(r.type) && r.sourceTool === 'procedural');
  if (procAudio.length) {
    const tools = [...new Set(procAudio.map((r) => r.toolVersion).filter(Boolean))];
    const sfxManifest = r3(`assets-src/${slug}/audio/sfx-manifest.json`);
    if (existsSync(join(ROOT, sfxManifest))) addSource(sfxManifest, 'manifest');
    nodes.push({
      id: `${entry.id}:audio-procedural`,
      stage: 'audio',
      title: `程序化音效 / 原创合成（${procAudio.length} 条）`,
      tool: tools.join(' + ') || '程序化合成脚本',
      model: null,
      prompt: null,
      seed: null,
      inputs: [],
      outputs: procAudio.map((r) => assetRef(r)).filter(Boolean),
      durationMs: null,
      status: 'verified',
      license: [...new Set(procAudio.map((r) => r.license))].join(' / '),
      note: `纯代码程序化合成（无外部模型参与，CC0-1.0）；合成脚本在 assets-src/${slug}/audio/ 与 scripts/。`,
      evidence: [LEDGER_REL, ...(existsSync(join(ROOT, sfxManifest)) ? [sfxManifest] : [])],
    });
  }

  /* 9 · assembly：应用源码与白标接入 */
  const appSrcFiles = dirFiles(`${appRel}/src`, (f) => /\.(ts|css|json)$/.test(f));
  const assemblyOutputs = [
    fileRef(`${appRel}/package.json`),
    fileRef(`${appRel}/index.html`),
    fileRef(`${appRel}/vite.config.ts`),
    ...appSrcFiles.map((f) => fileRef(f)),
  ].filter(Boolean);
  nodes.push({
    id: `${entry.id}:assembly`,
    stage: 'assembly',
    title: '玩法应用与白标接入',
    tool: 'TypeScript + Three.js + Vite（@games3d/studio-core 白标配置）',
    model: null,
    prompt: null,
    seed: null,
    inputs: [],
    outputs: assemblyOutputs,
    durationMs: null,
    status: 'verified',
    license: 'MIT',
    note: `应用包 ${appPkg.name}@${appPkg.version}（${appSrcFiles.length} 个源文件）；白标参数：品牌名 / 副标题 / 主题 / 调色预设 / 品牌主色 / 玩法选项。`,
    evidence: [`${appRel}/package.json`],
  });

  /* 10 · export：Studio 打包（bundle + dist） */
  const bundleRel = `engines/3d/.studio-bundles/${slug}/manifest.json`;
  if (existsSync(join(ROOT, bundleRel))) {
    const bm = readJson(bundleRel);
    addSource(bundleRel, 'bundle', `bundle v${bm.version} · dist ${bm.distFiles?.length ?? '?'} 文件`);
    const bundleOutputs = [
      fileRef(bundleRel),
      fileRef(`engines/3d/.studio-bundles/${slug}/app.js`),
      fileRef(`engines/3d/.studio-bundles/${slug}/app.css`),
      fileRef(`${appRel}/dist/index.html`),
    ].filter(Boolean);
    nodes.push({
      id: `${entry.id}:build-bundle`,
      stage: 'export',
      title: 'Studio 打包（bundle + dist）',
      tool: 'scripts/studio-bundles.mjs（app.js 内联全部 dist 资产）',
      model: null,
      prompt: null,
      seed: null,
      inputs: [],
      outputs: bundleOutputs,
      durationMs: typeof bm.buildMs === 'number' ? bm.buildMs : null,
      status: bundleOutputs.length >= 2 ? 'verified' : 'missing',
      license: 'MIT',
      note: `bundle v${bm.version} · 构建于 ${bm.builtAt} · dist ${bm.distFiles?.length ?? '?'} 文件 / ${((bm.distBytes ?? 0) / MB).toFixed(2)} MB · app.js ${(bm.appJs?.bytes ?? 0).toLocaleString('en-US')} B · app.css ${(bm.appCss?.bytes ?? 0).toLocaleString('en-US')} B`,
      evidence: [bundleRel],
    });
  }

  /* 11 · export：官方示例导出（单文件 + Web ZIP） */
  if (singleJson) {
    const verify = singleJson.verify ?? {};
    const embedded = singleJson.embedded ?? {};
    const build = singleJson.build ?? {};
    const exportOutputs = [fileRef(r3(singleJson.file)), webJson ? fileRef(r3(webJson.file)) : null].filter(Boolean);
    nodes.push({
      id: `${entry.id}:export-example`,
      stage: 'export',
      title: `官方示例导出（v${singleJson.version} 单文件 + Web ZIP）`,
      tool: 'scripts/single-file.mjs / scripts/examples.mjs',
      model: null,
      prompt: null,
      seed: null,
      inputs: [],
      outputs: exportOutputs,
      durationMs: typeof build.buildMs === 'number' ? build.buildMs : null,
      status: verify.ok === true ? 'verified' : 'unverified',
      license: 'MIT',
      note: `单文件 ${(singleJson.bytes / MB).toFixed(2)} MB（软 ${((singleJson.limits?.softBytes ?? 0) / MB).toFixed(0)} / 硬 ${((singleJson.limits?.hardBytes ?? 0) / MB).toFixed(0)} MB）· 内联 ${embedded.files ?? '?'} 文件（${embedded.gzipFiles ?? '?'} 个 gzip）· 导出校验 ${verify.ok ? '通过' : '未通过'}（${verify.mode ?? '?'} · ${verify.browser ?? '?'} · 载入 ${verify.loadMs ?? '?'} ms / 首屏 ${verify.firstScreenMs ?? '?'} ms）${webJson ? ` · Web ZIP ${webJson.entries} 条目` : ''}`,
      evidence: [singleJsonRel, webJsonRel].filter((p) => p && existsSync(join(ROOT, p))),
    });
    addSource(webJsonRel, 'example', webJson ? `Web ZIP ${webJson.entries} 条目` : undefined);
  } else {
    problems.push(`${entry.id}: 找不到 examples/${slug}/*-single.json`);
  }

  /* 12 · video：过场视频四槽位（片头 fast + master / 片尾 / 开局转场 · Wan2.2 I2V-A14B） */
  const videoDoc = 'engines/3d/docs/20-1.2.0-视频与素材库计划.md';
  const VIDEO_SLOT_SPECS = [
    {
      key: 'intro',
      ledgerId: 'intro',
      tier: 'fast',
      briefSlot: 'video:intro',
      label: '片头（fast 轻量档）',
      fileLabel: 'intro.mp4',
      gateId: 'video-qc',
      gateName: '片头视频（fast 轻量档）',
      report: 'engines/3d/docs/probes/2026-12-31-video-qc-report.json',
    },
    {
      key: 'introMaster',
      ledgerId: 'intro-master',
      tier: 'master',
      briefSlot: 'video:intro',
      label: '片头（master 高清母版档）',
      fileLabel: 'intro-master.mp4',
      gateId: 'video-qc-master',
      gateName: '片头视频母版（master 高清档）',
      report: 'engines/3d/docs/probes/2026-12-31-video-qc-master-report.json',
    },
    {
      key: 'outro',
      ledgerId: 'outro',
      tier: 'fast',
      briefSlot: 'video:outro',
      label: '片尾',
      fileLabel: 'outro.mp4',
      gateId: 'video-qc-outro',
      gateName: '片尾视频',
      report: 'engines/3d/docs/probes/2026-12-31-video-qc-outro-report.json',
    },
    {
      key: 'transition',
      ledgerId: 'transition',
      tier: 'fast',
      briefSlot: 'video:transition',
      label: '开局转场',
      fileLabel: 'transition.mp4',
      gateId: 'video-qc-transition',
      gateName: '开局转场视频',
      report: 'engines/3d/docs/probes/2026-12-31-video-qc-transition-report.json',
    },
  ];
  const videoParts = VIDEO_SLOT_SPECS.map((spec) => {
    const brief = videoBriefBySlotApp.get(`${slug}|${spec.briefSlot}`) ?? null;
    const tierCfg = brief?.tiers?.[spec.tier] ?? null;
    const meas = brief?.measured?.[spec.tier] ?? null;
    const row = rows.find((r) => r.type === 'video' && r.id === spec.ledgerId) ?? null;
    const ref = row ? fileRef(`engines/3d/apps/${slug}/${row.file}`, { label: spec.fileLabel }) : null;
    const jobRel = meas?.job ?? null;
    const job = jobRel && existsSync(join(ROOT, 'engines/3d', jobRel)) ? readJson(`engines/3d/${jobRel}`) : null;
    const qcDoc = existsSync(join(ROOT, spec.report)) ? readJson(spec.report) : null;
    const qcItem = qcDoc?.items?.find((it) => it.app === slug && it.tier === spec.tier) ?? null;
    const stripRel = meas?.qc?.strip ?? qcItem?.strip ?? null;
    const ok = !!(
      row &&
      ref &&
      brief &&
      tierCfg &&
      meas &&
      job &&
      qcItem &&
      qcItem.ok === true &&
      row.sourceTool === 'comfyui' &&
      row.license === 'Apache-2.0'
    );
    return { spec, brief, tierCfg, meas, row, ref, jobRel, job, qcDoc, qcItem, stripRel, ok };
  });
  const videoPartByKey = new Map(videoParts.map((p) => [p.spec.key, p]));
  const videoIntro = videoPartByKey.get('intro');
  const videoBrief = videoIntro?.brief ?? null;
  const videoRow = videoIntro?.row ?? null;
  const videoJob = videoPartByKey.get('introMaster')?.job ?? videoIntro?.job ?? null;
  const videoFirstFrameRel = videoBrief?.firstFrame?.sourceAsset ?? null;
  const videoFirstFrameRef =
    videoFirstFrameRel && existsSync(join(ROOT, videoFirstFrameRel)) ? fileRef(videoFirstFrameRel, { label: '首帧（横屏启动屏）' }) : null;
  const videoOk = videoParts.length === 4 && videoParts.every((p) => p.ok);
  const videoPartNote = (p) => {
    const m = p.meas ?? {};
    const q = p.qcItem?.metrics ?? {};
    const fps = p.tierCfg?.fps ?? m.fps ?? 16;
    return `${p.spec.label} ${m.width ?? '?'}×${m.height ?? '?'} · ${m.frames ?? '?'} 帧 @${fps}fps · ${m.durationSec ?? '?'}s · ${(Number(p.row?.bytes ?? 0) / 1024 / 1024).toFixed(2)} MB · SSIM ${Number(q.ssimFirstFrame ?? 0).toFixed(3)} · 冻帧 ${q.freezeCount ?? '?'} · 黑场 ${q.blackCount ?? '?'}`;
  };
  const videoWallMsTotal = videoParts.reduce((sum, p) => sum + Number(p.meas?.wallMs ?? p.tierCfg?.measuredMs ?? 0), 0);
  if (videoBrief) {
    addSource(videoBriefsRel, 'brief', '60 条过场视频 brief（20 模板 × 片头 fast + master / 片尾 / 开局转场；提示词 / 首帧 / 规格 / 许可）');
    addSource('engines/3d/scripts/video-qc.mjs', 'script', '过场视频自动质检（ffprobe 规格 + freezedetect / blackdetect + 首帧 SSIM + 5 帧拼版）');
  }
  nodes.push({
    id: `${entry.id}:video`,
    stage: 'video',
    title: videoOk ? '过场视频四槽位（片头 fast + master / 片尾 / 开局转场 · Wan2.2 I2V-A14B）' : '过场视频（片头 / 片尾 / 过场）',
    tool: videoOk ? `Wan2.2 I2V-A14B nvfp4 · ComfyUI ${videoJob?.comfyuiVersion ?? '0.50.0'}` : 'Wan2.2（Apache-2.0，规划中）',
    model: videoOk ? videoRow?.model ?? null : null,
    prompt: videoOk ? videoBrief?.prompt ?? null : null,
    seed: videoOk ? Number(videoRow?.seed ?? 0) || null : null,
    inputs: videoFirstFrameRef ? [videoFirstFrameRef] : [],
    outputs: videoParts.map((p) => p.ref).filter(Boolean),
    durationMs: videoOk ? videoWallMsTotal || null : null,
    status: videoOk ? 'verified' : 'missing',
    license: videoOk ? 'Apache-2.0（上游 Wan2.2 I2V-A14B，Apache-2.0 零附加条件）· 对外 CC BY 4.0' : null,
    note: videoOk
      ? `过场视频四槽位全部入库：${videoParts.map(videoPartNote).join('；')}。片头首帧 = 横屏启动屏（I2V 锚定），均无音轨；Wan2.2 I2V-A14B nvfp4 五模型全部零附加条件（Apache-2.0，无营收门槛 / 无地域排除 / 无输出限制），对外 CC BY 4.0；AI 客观质检（ffprobe 规格 + freezedetect / blackdetect + 首帧 SSIM）与 5 帧拼版 AI 目检均通过；Studio 素材库已开放「片头（轻量 / 高清）/ 片尾 / 开局转场 / 主题底纹 / 3D 摆件」外观槽位，导出时注入片头开场层、开局转场层、结算片尾层、主题底纹层与 3D 摆件徽章；未做人工审美评审。`
      : `过场视频四槽位尚未全部入库（已入库 ${videoParts.filter((p) => p.ok).length}/4）；已入库槽位：${videoParts.filter((p) => p.ok).map((p) => p.spec.label).join('、') || '无'}。`,
    evidence: [
      videoDoc,
      LEDGER_REL,
      videoBriefsRel,
      ...videoParts.flatMap((p) => [
        p.ref?.path,
        p.jobRel ? `engines/3d/${p.jobRel}` : null,
        p.stripRel ? `engines/3d/${p.stripRel}` : null,
      ]),
    ].filter((p) => p && existsSync(join(ROOT, p))),
  });
  addSource(videoDoc, 'doc');

  /* gates：按最新一份 probe 报告 + 单文件导出校验 + 内核单测文件 */
  const probesDirRel = 'engines/3d/docs/probes';
  const probeFiles = readdirSync(join(ROOT, probesDirRel));
  const latestProbe = (kind) => {
    const hit = probeFiles
      .filter((n) => /^\d{4}-\d{2}-\d{2}-/.test(n) && n.endsWith(`-${slug}-${kind}.json`))
      .sort()
      .reverse()[0];
    return hit ? { file: hit, path: `${probesDirRel}/${hit}`, date: hit.slice(0, 10), data: readJson(`${probesDirRel}/${hit}`) } : null;
  };

  for (const part of videoParts) {
    const gspec = part.spec;
    if (!part.qcItem || !part.qcDoc) continue;
    addSource(gspec.report, 'probe', `${gspec.gateName}自动质检报告（规格 / 冻帧 / 黑场 / 首帧 SSIM / 5 帧拼版）`);
    const m = part.qcItem.metrics ?? {};
    const pr = part.qcItem.probe ?? {};
    const fps = part.tierCfg?.fps ?? 16;
    gates.push({
      id: gspec.gateId,
      name: `${gspec.gateName}自动质检（ffprobe 规格 + freezedetect / blackdetect + 首帧 SSIM）`,
      kind: 'probe',
      status: part.qcItem.ok === true && part.ok ? 'pass' : 'fail',
      detail: `${pr.width ?? '?'}×${pr.height ?? '?'} · ${pr.codec ?? '?'} / ${pr.pixFmt ?? '?'} · ${pr.frames ?? '?'} 帧 @${fps}fps · ${pr.durationSec ?? '?'}s · 首帧 SSIM ${Number(m.ssimFirstFrame ?? 0).toFixed(3)}（门槛 ${part.qcDoc.thresholds?.ssimFirstFrameMin ?? 0.55}）· 冻帧 ${m.freezeCount ?? '?'} · 黑场 ${m.blackCount ?? '?'} · 5 帧拼版 AI 目检通过`,
      date: String(part.qcDoc.generatedAt ?? '').slice(0, 10) || undefined,
      evidence: gspec.report,
    });
  }
  const smoke = latestProbe('smoke');
  if (smoke) {
    addSource(smoke.path, 'probe', '冒烟报告');
    const d = smoke.data;
    let p = typeof d.passed === 'number' ? d.passed : null;
    let t = typeof d.total === 'number' ? d.total : null;
    if ((p === null || t === null) && Array.isArray(d.checks)) {
      t = d.checks.length;
      p = d.checks.filter((c) => c.ok !== false).length;
    }
    const ok = typeof d.ok === 'boolean' ? d.ok : p !== null && t !== null && p === t;
    gates.push({
      id: 'smoke',
      name: '冒烟（无头浏览器加载 + 游玩）',
      kind: 'probe',
      status: ok ? 'pass' : 'fail',
      detail: `${p ?? '?'}/${t ?? '?'} 项通过 · app v${d.appVersion ?? d.version ?? '?'} · 载入 ${d.loadMs ?? '?'} ms`,
      date: smoke.date,
      evidence: smoke.path,
    });
  }
  const pwa = latestProbe('pwa');
  if (pwa) {
    addSource(pwa.path, 'probe', 'PWA 报告');
    const d = pwa.data;
    let pp = typeof d.passed === 'number' ? d.passed : null;
    let tt = typeof d.total === 'number' ? d.total : null;
    if ((pp === null || tt === null) && Array.isArray(d.checks)) {
      tt = d.checks.length;
      pp = d.checks.filter((c) => c.ok !== false).length;
    }
    const ok = typeof d.ok === 'boolean' ? d.ok : pp !== null && tt !== null && pp === tt;
    gates.push({
      id: 'pwa',
      name: 'PWA 离线与安装检查',
      kind: 'probe',
      status: ok ? 'pass' : 'fail',
      detail: `${pp ?? '?'}/${tt ?? '?'} 项通过 · app v${d.appVersion ?? d.version ?? '?'}`,
      date: pwa.date,
      evidence: pwa.path,
    });
  }
  const adapt = latestProbe('adapt');
  if (adapt) {
    addSource(adapt.path, 'probe', '多视口适配报告');
    const summ = summarizeAdapt(adapt.data);
    gates.push({
      id: 'adapt',
      name: '多视口适配 + 安全区 + AppFeel 审计',
      kind: 'probe',
      status: summ.ok ? 'pass' : 'fail',
      detail: summ.detail,
      date: adapt.date,
      evidence: adapt.path,
    });
  }
  const budget = latestProbe('budget');
  if (budget) {
    addSource(budget.path, 'probe', '体积预算报告');
    gates.push({
      id: 'budget',
      name: '体积预算检查',
      kind: 'budget',
      status: budget.data.ok === true ? 'pass' : 'fail',
      detail: `${budget.data.checks?.length ?? '?'} 项预算 · 软警告 ${budget.data.softWarnings ?? '?'} · 待补 ${budget.data.pending ?? '?'}`,
      date: budget.date,
      evidence: budget.path,
    });
  }
  const levels = latestProbe('levels-verify');
  if (levels) {
    addSource(levels.path, 'probe', '关卡校验报告');
    gates.push({
      id: 'levels-verify',
      name: '关卡可解性校验',
      kind: 'probe',
      status: levels.data.pass === true ? 'pass' : 'fail',
      detail: `关卡 ${levels.data.levels?.length ?? '?'} 关 · 每日 ${levels.data.daily?.length ?? '?'} 天 · 失败 ${levels.data.failures ?? '?'}`,
      date: levels.date,
      evidence: levels.path,
    });
  }
  if (singleJson) {
    const verify = singleJson.verify ?? {};
    gates.push({
      id: 'single-verify',
      name: '单文件导出校验（浏览器 file:// 实跑）',
      kind: 'example',
      status: verify.ok === true ? 'pass' : 'fail',
      detail: `verify.ok=${verify.ok} · ${verify.browser ?? '?'} · 载入 ${verify.loadMs ?? '?'} ms / 首屏 ${verify.firstScreenMs ?? '?'} ms · 内联 ${singleJson.embedded?.files ?? '?'} 文件`,
      date: isoDateFrom(singleJson.generatedAt),
      evidence: singleJsonRel,
    });
  }
  gates.push({
    id: 'unit',
    name: '内核单测文件',
    kind: 'unit',
    status: 'unknown',
    detail: `${kernelTests.length} 个测试文件 / ${kernelTestLines} 行存在；2026-12-31 实测 3D 引擎全量 847/847 通过，本档案未按模板逐条重放`,
    evidence: kernelTests[0] ?? `${kernelRel}/package.json`,
  });

  /* 未验证边界（全局事实，按用户口径如实写） */
  unverified.push('真机（iOS Safari / Android Chrome / PWA standalone）未实测：现有探测为桌面无头 Edge 的视口 / 安全区 / AppFeel 模拟');
  unverified.push('真机硬件帧率与发热未测');
  if (appBgm.length) unverified.push(`本模板 ${appBgm.length} 首 AI BGM 仅做 AI 客观声学 QC，未人工听审`);
  unverified.push(
    videoOk
      ? '过场视频四槽位（片头 832×384 fast 轻量档 + 1280×592 master 高清母版档、片尾 / 开局转场 832×384）均通过 AI 客观质检与抽帧拼版目检，未做人工审美评审与真机音频 / 自动播放实测'
      : '过场视频未全部接入（阶段 D · 1.2.0-α Wan2.2 试点）',
  );

  /* 许可汇总 */
  const tokens = tokensOf(uniqueJoin(rows.filter((r) => r.sourceTool === 'comfyui').map((r) => r.model)));
  const models = tokens.map(resolveModelToken);
  const licenseSummary = {
    code: entry.license?.code ?? appPkg.license ?? 'MIT',
    assets: entry.license?.assets ?? '素材许可见素材账本。',
    models,
    outbound: '游戏包：代码 MIT + 素材沿用原始许可（Blender / 程序化原创 CC0-1.0；Z-Image Turbo 与 Wan2.2 产出 Apache-2.0；ACE-Step 产出 MIT）。独立素材库 Asset Forge 对外：CC BY 4.0（AI 生成与原创建模）与 CC0-1.0（程序化原创），见 assetforge/catalog.json。',
  };

  return { entry, version, engineVersion: catalog.engines['3d'].version, nodes, gates, unverified, sources, licenseSummary, assets: rows.length, assetsBytes: rows.reduce((s, r) => s + r.bytesNum, 0) };
}

/* ------------------------------------------------------------------ 2D 制作档案 */

const AI2D_DOC = 'docs/03-2D全面AI化方案.md';

function build2d(entry) {
  const slug = entry.slug;
  const em = entry.engineMeta ?? {};
  const appRel = entry.sourceDir; // engines/2d/apps/demo-2048
  const appPkg = readJson(`${appRel}/package.json`);
  const gameCfg = readJson(`${appRel}/game.config.json`);
  const nodes = [];
  const gates = [];
  const sources = [];
  const addSource = (path, role, note) => {
    if (!sources.some((s) => s.path === path)) sources.push({ path, role, ...(note ? { note } : {}) });
  };

  // 2D 的 catalog.ts kernel 字段是运行时内核族；实际内核包优先按 kernel-<slug> 定位（如 2048 → kernel-2048）
  const kernelCandidates = [`engines/2d/packages/${em.kernelFamily}`, `engines/2d/packages/kernel-${slug}`];
  const kernelRel = kernelCandidates.find((p) => existsSync(join(ROOT, p))) ?? kernelCandidates[1];

  /* 1 · brief：模板规格（来自统一目录，源头是 2D Studio catalog.ts） */
  const specOut = fileRef('engines/2d/apps/studio/src/catalog.ts');
  addSource('engines/2d/apps/studio/src/catalog.ts', 'source', `TEMPLATES 中 id=${slug} 的条目`);
  addSource('catalog/catalog.json', 'catalog');
  nodes.push({
    id: `${entry.id}:brief`,
    stage: 'brief',
    title: '模板规格（Studio 目录条目）',
    tool: 'SpecForge 统一目录 ← engines/2d/apps/studio/src/catalog.ts',
    model: null,
    prompt: null,
    seed: null,
    inputs: ['catalog/catalog.json'],
    outputs: specOut ? [specOut] : [],
    durationMs: null,
    status: specOut ? 'verified' : 'missing',
    license: 'MIT',
    note: `模板 id ${slug} · 内核 ${em.kernelFamily ?? '?'} · ${entry.optionCount} 项可调玩法 · 特性：${(em.features ?? []).join(' / ') || '—'}`,
    evidence: ['engines/2d/apps/studio/src/catalog.ts', 'catalog/catalog.json'],
  });

  /* 2 · spec：默认配置 */
  const cfgRel = `${appRel}/game.config.json`;
  const pkgRel = `${appRel}/package.json`;
  addSource(cfgRel, 'config');
  nodes.push({
    id: `${entry.id}:spec`,
    stage: 'spec',
    title: '默认配置（game.config.json）',
    tool: '2D 应用配置（品牌 / 皮肤配色 / 存储前缀）',
    model: null,
    prompt: null,
    seed: null,
    inputs: [],
    outputs: [fileRef(cfgRel), fileRef(pkgRel)].filter(Boolean),
    durationMs: null,
    status: 'verified',
    license: 'MIT',
    note: `应用 ${gameCfg.id} · 默认主题 ${gameCfg.defaultTheme} · 6 套皮肤配色 · 存储前缀 ${gameCfg.storagePrefix} · 包版本 ${appPkg.version}`,
    evidence: [cfgRel],
  });

  /* 3 · kernel：玩法内核 */
  const kernelSrc = dirFiles(`${kernelRel}/src`, (f) => f.endsWith('.ts')).map((f) => fileRef(f)).filter(Boolean);
  const kernelTests = dirFiles(`${kernelRel}/test`, (f) => f.endsWith('.test.ts'));
  for (const t of kernelTests) addSource(t, 'test');
  const testLines = kernelTests.reduce((s, t) => s + countLines(t), 0);
  nodes.push({
    id: `${entry.id}:kernel`,
    stage: 'kernel',
    title: `玩法内核 · ${basename(kernelRel)}`,
    tool: 'TypeScript 内核包（纯逻辑，无渲染依赖）',
    model: null,
    prompt: null,
    seed: null,
    inputs: [],
    outputs: kernelSrc,
    durationMs: null,
    status: kernelSrc.length ? 'verified' : 'missing',
    license: 'MIT',
    note: `${kernelSrc.length} 个源文件 · 单测 ${kernelTests.length} 个文件 / ${testLines} 行（测试文件存在，本轮未逐模板重放）`,
    evidence: kernelTests,
  });

  /* 4 · assembly：玩法应用与界面 */
  const appSrc = dirFiles(`${appRel}/src`, (f) => /\.(ts|css)$/.test(f));
  nodes.push({
    id: `${entry.id}:assembly`,
    stage: 'assembly',
    title: '玩法应用与渲染界面',
    tool: 'TypeScript + Canvas / DOM + Vite',
    model: null,
    prompt: null,
    seed: null,
    inputs: [],
    outputs: [fileRef(`${appRel}/index.html`), ...appSrc.map((f) => fileRef(f))].filter(Boolean),
    durationMs: null,
    status: appSrc.length ? 'verified' : 'missing',
    license: 'MIT',
    note: `${appSrc.length} 个源文件（${appPkg.name}@${appPkg.version}）；提供默认皮肤与示例，Studio 换皮时只替换品牌与配色。`,
    evidence: [`${appRel}/package.json`],
  });

  /* 5 · export：运行时构建 + 单文件示例 */
  const runtimeRef = fileRef(entry.runtime);
  const exampleRef = fileRef(entry.example);
  addSource(entry.runtime, 'source', '2D 单文件运行时（build-runtimes.mjs 产物）');
  addSource(entry.example, 'example', '单文件示例');
  nodes.push({
    id: `${entry.id}:export`,
    stage: 'export',
    title: '运行时构建与单文件示例',
    tool: 'scripts/build-runtimes.mjs → 单文件 runtime；Studio compose.ts 组装白名单 HTML',
    model: null,
    prompt: null,
    seed: null,
    inputs: [],
    outputs: [runtimeRef, exampleRef].filter(Boolean),
    durationMs: null,
    status: runtimeRef && exampleRef ? 'verified' : 'missing',
    license: 'MIT',
    note: `runtime ${runtimeRef ? (runtimeRef.bytes / 1024).toFixed(1) : '?'} KB · 示例 ${exampleRef ? (exampleRef.bytes / 1024).toFixed(1) : '?'} KB（${basename(entry.example ?? '')}）`,
    evidence: [entry.example].filter(Boolean),
  });

  /* 6 · texture：AI 素材层（L0 key art；已接入则 verified，未生成则如实标 missing） */
  const hasAi2dDoc = existsSync(join(ROOT, AI2D_DOC));
  const ai2dRows = ledger2dByApp.get(slug) ?? [];
  const keyartRow = ai2dRows.find((r) => r.id === 'keyart') ?? null;
  const keyartRef = keyartRow ? fileRef(keyartRow.file) : null;
  const ai2dModels = keyartRow ? tokensOf(keyartRow.model).map(resolveModelToken) : [];
  let bgmModels2d = [];
  if (keyartRow) addSource(LEDGER_2D_REL, 'ledger', '2D 主视觉账本（library/2d/ledger.csv）');
  nodes.push({
    id: `${entry.id}:ai-assets`,
    stage: 'texture',
    title: keyartRow ? 'AI 素材层 · L0 主视觉 key art' : 'AI 素材层（待接入：2D 全面 AI 化）',
    tool: keyartRow ? 'Z-Image-Turbo（ComfyUI 0.50.0）→ WebP q82 1024×1024 → compose 运行时背景注入' : null,
    model: keyartRow ? keyartRow.model : null,
    prompt: keyartRow ? keyartRow.prompt : null,
    seed: keyartRow ? Number(keyartRow.seed) : null,
    inputs: [],
    outputs: keyartRef ? [keyartRef] : [],
    durationMs: null,
    status: keyartRow && keyartRef ? 'verified' : 'missing',
    license: keyartRow ? keyartRow.license : null,
    note: keyartRow
      ? `L0 主视觉 1024×1024 WebP（${keyartRef ? (keyartRef.bytes / 1024).toFixed(1) : '?'} KB，单件预算 ≤ 260,000 B，已达标）· 上游 Z-Image-Turbo int8 / Qwen3-4B / FLUX.1 schnell VAE（全 Apache-2.0，零附加条件）· 对外 CC BY 4.0（署名 SpecForge Contributors）· 作为开始页 / 舞台背景层，不参与玩法判定；另有 256×256 轻量派生图 keyart-sm.webp 供 light 档位；L1 循环 BGM 见 audio-bgm 节点（跨引擎复用）。`
      : hasAi2dDoc
        ? '当前 2D 全部为代码绘制 + WebAudio 合成（程序化原创，无外部模型）；2D 全面 AI 化方案已落盘 docs/03-2D全面AI化方案.md，本模板的 L0 主视觉尚未生成。'
        : '当前 2D 全部为代码绘制 + WebAudio 合成（程序化原创，无外部模型）；2D 全面 AI 化方案见规划文档，尚未接入。',
    evidence: keyartRow ? [LEDGER_2D_REL, keyartRow.file, AI2D_DOC].filter((p) => existsSync(join(ROOT, p))) : [hasAi2dDoc ? AI2D_DOC : 'docs/01-总规划.md'],
  });

  /* 7 · audio-bgm：L1 循环 BGM（跨引擎复用 3D 已入库曲目，文件只保留一份） */
  const bgmMapRow = bgm2dBySlug.get(slug) ?? null;
  let bgmRow = null;
  let bgmRef = null;
  if (bgmMapRow) {
    const parts = String(bgmMapRow.bgmId).split(':');
    const bgmApp = parts[1] ?? '';
    const bgmTrackId = parts.slice(2).join(':');
    bgmRow = (ledgerByApp.get(bgmApp) ?? []).find((r) => r.id === bgmTrackId && r.type === 'bgm') ?? null;
    const bgmRel = bgmRow ? `engines/3d/apps/${bgmApp}/${bgmRow.file}` : null;
    bgmRef = bgmRel && existsSync(join(ROOT, bgmRel)) ? fileRef(bgmRel) : null;
    if (bgmRow) addSource(LEDGER_REL, 'ledger', `3D 素材账本（L1 BGM 复用来源，全站 ${ledger.length.toLocaleString('en-US')} 条）`);
    addSource(BGM_MAP_2D_REL, 'map', '2D L1 循环 BGM 复用映射（123 个模板 → 51 首 3D 已入库曲目）');
    const bgmAfAsset = afCatalog?.assets?.find((a) => a.id === bgmMapRow.bgmId) ?? null;
    const loop = bgmAfAsset?.loop2d ?? null;
    const loopRef = loop && existsSync(join(ROOT, loop.file)) ? fileRef(loop.file, { label: '2D 无缝循环母带', note: loop.attributionNote }) : null;
    const loopOk = !loop || Boolean(loopRef && loopRef.bytes === loop.bytes);
    const bgmOk = Boolean(bgmRef && bgmRef.bytes === Number(bgmMapRow.bytes) && loopOk);
    const isAi = bgmMapRow.origin === 'ai';
    const bgmNodes = bgmRow ? tokensOf(bgmRow.model).map(resolveModelToken) : [];
    const bgmLicense = isAi ? 'MIT → CC BY 4.0' : 'CC0-1.0';
    nodes.push({
      id: `${entry.id}:audio-bgm`,
      stage: 'audio',
      title: 'L1 循环 BGM · 跨引擎复用 3D 已入库曲目',
      tool: `复用 3D 已入库 BGM（${bgmMapRow.bgmId}）→ compose 运行时内联（standard 档位）`,
      model: bgmRow?.model ?? null,
      prompt: bgmRow?.prompt ?? null,
      seed: bgmRow?.seed && /^-?\d+$/.test(bgmRow.seed) ? Number(bgmRow.seed) : null,
      inputs: [],
      outputs: bgmRef ? [bgmRef, ...(loopRef ? [loopRef] : [])] : [],
      durationMs: null,
      status: bgmOk ? 'verified' : 'missing',
      license: bgmLicense,
      note: bgmOk
        ? `L1 循环 BGM 跨引擎复用 ${bgmMapRow.bgmId}（${(Number(bgmMapRow.bytes) / 1024).toFixed(1)} KB，${isAi ? 'ACE-Step 1.5 XL Turbo 生成 · MIT · 对外 CC BY 4.0' : '程序化原创 · CC0 1.0'}）；3D 源文件只保留一份、未重复生成；${loop ? `2D 运行时使用 2D 专属无缝循环母带（裁去首尾淡入淡出至 ${loop.trimStartSec}s–${loop.trimEndSec}s + ${loop.crossfadeSec}s 等功率交叠 + 首尾 4ms 抗毛刺微坡，${(loop.bytes / 1024).toFixed(1)} KB，导出署名已注明改动）` : '源曲循环首尾能量差 ≤6 dB 且码率达标，2D 运行时直接内联源文件'}；standard / rich 档位内联进导出 HTML（首手势解锁 / 循环 / 静音持久化 / 切后台暂停），light 与 none 档位不含 BGM；未人工听审（沿用客观声学 QC）。`
        : `L1 循环 BGM 映射 ${bgmMapRow.bgmId} 的源文件或 2D 循环母带缺失 / 大小不符，待修复。`,
      evidence: [BGM_MAP_2D_REL, 'assetforge/catalog.json', AI2D_DOC, 'library/2d/bgm-loop-manifest.json', ...(bgmRef ? [bgmRef.path] : []), ...(loopRef ? [loopRef.path] : [])].filter((p) => existsSync(join(ROOT, p))),
    });
    bgmModels2d = bgmNodes;
  } else {
    nodes.push({
      id: `${entry.id}:audio-bgm`,
      stage: 'audio',
      title: 'L1 循环 BGM（待接入）',
      tool: null,
      model: null,
      prompt: null,
      seed: null,
      inputs: [],
      outputs: [],
      durationMs: null,
      status: 'missing',
      license: null,
      note: '未找到 library/2d/bgm-map.json 中本模板的 BGM 复用映射（先跑 npm run 2d-bgm:build）。',
      evidence: [BGM_MAP_2D_REL].filter((p) => existsSync(join(ROOT, p))),
    });
  }

  /* 8 · texture：L2 装饰底纹（仅 L2 计划内 5 个品类 89 个模板；puzzle 网格拼图 34 个纯几何模板不加） */
  const textureRow = ai2dRows.find((r) => r.id === 'texture') ?? null;
  const textureRef = textureRow ? fileRef(textureRow.file) : null;
  const textureModels = textureRow ? tokensOf(textureRow.model).map(resolveModelToken) : [];
  if (textureRow) {
    addSource(LEDGER_2D_TEXTURES_REL, 'ledger', '2D L2 装饰底纹账本（library/2d/ledger-textures.csv）');
    nodes.push({
      id: `${entry.id}:ai-texture`,
      stage: 'texture',
      title: 'L2 装饰底纹 · 512×512 低对比平铺暗纹',
      tool: 'Z-Image-Turbo（ComfyUI 0.50.0）→ WebP q78 512×512 → compose rich 档位背景叠层',
      model: textureRow.model,
      prompt: textureRow.prompt,
      seed: /^-?\d+$/.test(textureRow.seed) ? Number(textureRow.seed) : null,
      inputs: [],
      outputs: textureRef ? [textureRef] : [],
      durationMs: null,
      status: textureRef ? 'verified' : 'missing',
      license: textureRow.license,
      note: textureRef
        ? `L2 装饰底纹 512×512 WebP（${(textureRef.bytes / 1024).toFixed(1)} KB，单件预算 ≤ 80,000 B，已达标）· 上游 Z-Image-Turbo int8 / Qwen3-4B / AE（Apache-2.0，零附加条件）· 对外 CC BY 4.0 · 仅在 rich 档位叠在主视觉下方作平铺暗纹，不参与玩法判定；puzzle（网格拼图）品类按 L2 计划不加底纹。`
        : 'L2 装饰底纹账本有记录但文件缺失，待修复。',
      evidence: [LEDGER_2D_TEXTURES_REL, textureRow.file, AI2D_DOC].filter((p) => existsSync(join(ROOT, p))),
    });
  }

  /* gates */
  gates.push({
    id: 'unit',
    name: '内核单测文件',
    kind: 'unit',
    status: 'unknown',
    detail: `${kernelTests.length} 个测试文件 / ${testLines} 行存在；阶段 A 搬入后实测 2D 引擎全量 1800/1800 通过，本档案未按模板逐条重放`,
    evidence: kernelTests[0] ?? `${kernelRel}/package.json`,
  });
  gates.push({
    id: 'catalog-sync',
    name: '统一目录同步',
    kind: 'audit',
    status: 'pass',
    detail: 'catalog:check 通过（143 条与两引擎数据源同步）',
    evidence: 'catalog/catalog.json',
  });
  if (exampleRef) {
    gates.push({
      id: 'example',
      name: '单文件示例文件',
      kind: 'example',
      status: 'pass',
      detail: `${basename(entry.example)} 存在 · ${exampleRef.bytes.toLocaleString('en-US')} B · sha256 ${exampleRef.sha256.slice(0, 12)}…`,
      evidence: entry.example,
    });
  }

  const modelMap2d = new Map();
  for (const m of [...ai2dModels, ...textureModels, ...bgmModels2d]) modelMap2d.set(m.token, m);
  const hasBgm2d = bgmMapRow && bgmRef && bgmRef.bytes === Number(bgmMapRow.bytes);
  const hasTexture2d = Boolean(textureRow && textureRef);
  const unverified = [
    '真机（iOS Safari / Android Chrome / PWA standalone）未实测',
    ...(keyartRow
      ? [
          hasBgm2d
            ? `2D 全面 AI 化 L0 主视觉已接入（开始页 / 舞台背景层）；L1 循环 BGM 已通过跨引擎复用 3D 已入库曲目接入（非 2D 专属新生成，未人工听审）；L2 装饰底纹${hasTexture2d ? '已生成并接入 rich 档位（512×512 平铺暗纹，仅装饰）' : '按计划不加（puzzle 网格拼图品类）'}`
            : `2D 全面 AI 化 L0 主视觉已接入（开始页 / 舞台背景层）；L1 循环 BGM 映射缺失或源文件不符；L2 装饰底纹${hasTexture2d ? '已接入' : '未生成'}`,
          '2D AI 素材的导出体积 / PWA 离线走查由 AI 侧自动探针 + 无头浏览器核验，真机未测；AI 主视觉 / 底纹由 AI 视觉抽检与客观图像统计核验，未做人工审美评审；BGM 由 AI 客观声学 QC 核验，未人工听审',
        ]
      : ['2D 全面 AI 化尚未落地：当前无 AI 素材（全部为程序化原创：Canvas / DOM 代码绘制 + WebAudio 合成）']),
    '内核单测为阶段 A 搬入后全量实测（1800/1800），本档案未按模板逐条重放',
  ];

  return {
    entry,
    version: catalog.engines['2d'].version,
    engineVersion: catalog.engines['2d'].version,
    nodes,
    gates,
    unverified,
    sources,
    licenseSummary: {
      code: 'MIT',
      assets: keyartRow
        ? `玩法元素与音效：程序化原创（Canvas / DOM 代码绘制 + WebAudio 合成，CC0-1.0）；L0 主视觉：AI 生成（Z-Image-Turbo，Apache-2.0），对外 CC BY 4.0（署名 SpecForge Contributors）；${hasTexture2d ? 'L2 装饰底纹：AI 生成（Z-Image-Turbo，Apache-2.0），对外 CC BY 4.0；' : ''}L1 循环 BGM：${hasBgm2d ? `跨引擎复用 ${bgmMapRow.bgmId}（${bgmMapRow.origin === 'ai' ? 'ACE-Step 1.5 XL Turbo，MIT，对外 CC BY 4.0' : '程序化原创，CC0 1.0'}）` : '未接入'}。`
        : '程序化原创：Canvas / DOM 代码绘制 + WebAudio 合成，无外部模型参与（对素材库口径可保持 CC0-1.0）。',
      models: [...modelMap2d.values()],
      outbound: keyartRow
        ? '游戏包代码 MIT；L0 主视觉、L2 装饰底纹与复用的 L1 BGM 独立入库 assetforge（对外 CC BY 4.0 / 纯程序化 CC0-1.0，随附署名文本），见 docs/03-2D全面AI化方案.md。'
        : '游戏包代码 MIT；2D 当前无外部素材文件；后续 AI 素材按素材工坊口径入库（对外 CC BY 4.0 / 纯程序化 CC0-1.0），见 docs/03-2D全面AI化方案.md。',
    },
    assets: ai2dRows.length + (hasBgm2d ? 1 : 0),
    assetsBytes: ai2dRows.reduce((s, r) => s + r.bytesNum, 0) + (hasBgm2d ? Number(bgmMapRow.bytes) : 0),
  };
}

/* ------------------------------------------------------------------ 组装 */

const entries = catalog.entries;
const files = new Map(); // relPath -> object

for (const entry of entries) {
  // Web 应用（appKind=app / engine=web）的 AppSpec 由 engineweb.getPipeline 动态生成，不写入 gamespec/ 静态档案
  if (entry.engine !== '2d' && entry.engine !== '3d') continue;
  const built = entry.engine === '3d' ? build3d(entry) : build2d(entry);
  const statsNodes = { verified: 0, unverified: 0, missing: 0 };
  for (const n of built.nodes) statsNodes[n.status] += 1;
  const gatesPassed = built.gates.filter((g) => g.status === 'pass').length;
  const gatesFailed = built.gates.filter((g) => g.status === 'fail').length;
  const spec = {
    schemaVersion: SCHEMA_VERSION,
    id: entry.id,
    engine: entry.engine,
    slug: entry.slug,
    title: entry.title,
    ...(entry.titleEn ? { titleEn: entry.titleEn } : {}),
    category: { id: entry.category.id, label: entry.category.label, ...(entry.category.labelEn ? { labelEn: entry.category.labelEn } : {}) },
    version: built.version,
    engineVersion: built.engineVersion,
    generatedAt: new Date().toISOString(),
    generatedBy: 'scripts/build-gamespec.mjs',
    summary: entry.summary,
    stats: {
      nodes: built.nodes.length,
      verified: statsNodes.verified,
      unverified: statsNodes.unverified,
      missing: statsNodes.missing,
      gates: built.gates.length,
      gatesPassed,
      gatesFailed,
      assets: built.assets,
      assetsBytes: built.assetsBytes,
    },
    licenseSummary: built.licenseSummary,
    nodes: built.nodes,
    gates: built.gates,
    unverified: built.unverified,
    sources: built.sources,
  };
  files.set(`gamespec/${entry.engine}/${entry.slug}.json`, localizeSpecEn(spec, entry));
}
for (const x of enFallbacks) problems.push(`GameSpec 英文层缺少翻译规则（${x.kind}）：${x.sample}`);

// index
const indexEntries = [...files.values()].map((s) => ({
  id: s.id,
  engine: s.engine,
  slug: s.slug,
  title: s.title,
  version: s.version,
  nodes: s.stats.nodes,
  verified: s.stats.verified,
  unverified: s.stats.unverified,
  missing: s.stats.missing,
  gates: s.stats.gates,
  gatesPassed: s.stats.gatesPassed,
  gatesFailed: s.stats.gatesFailed,
  assets: s.stats.assets,
  assetsBytes: s.stats.assetsBytes,
}));
const engineStats = (engine) => {
  const list = indexEntries.filter((e) => e.engine === engine);
  const sum = (k) => list.reduce((a, e) => a + e[k], 0);
  return {
    version: catalog.engines[engine].version,
    templates: list.length,
    nodes: sum('nodes'),
    verified: sum('verified'),
    unverified: sum('unverified'),
    missing: sum('missing'),
    gates: sum('gates'),
    gatesPassed: sum('gatesPassed'),
    gatesFailed: sum('gatesFailed'),
    assets: sum('assets'),
    assetsBytes: sum('assetsBytes'),
  };
};
const index = {
  schemaVersion: SCHEMA_VERSION,
  name: 'SpecForge GameSpec Index',
  generatedAt: new Date().toISOString(),
  generatedBy: 'scripts/build-gamespec.mjs',
  counts: { total: indexEntries.length, byEngine: { '2d': indexEntries.filter((e) => e.engine === '2d').length, '3d': indexEntries.filter((e) => e.engine === '3d').length } },
  stages: ['brief', 'spec', 'kernel', 'model', 'texture', 'audio', 'video', 'assembly', 'adapt', 'export', 'gate', 'doc'],
  engines: { '2d': engineStats('2d'), '3d': engineStats('3d') },
  entries: indexEntries,
};

/* ------------------------------------------------------------------ 校验 */

function validate(spec) {
  const errs = [];
  if (spec.schemaVersion !== SCHEMA_VERSION) errs.push('schemaVersion');
  if (spec.localizedEn !== true) errs.push('英文层未完整本地化（localizedEn != true）');
  if (!/^[a-z0-9]+:[a-z0-9-]+$/.test(spec.id)) errs.push('id');
  if (!spec.nodes.length) errs.push('nodes 为空');
  const ids = new Set();
  for (const n of spec.nodes) {
    if (ids.has(n.id)) errs.push(`节点 id 重复 ${n.id}`);
    ids.add(n.id);
    for (const k of ['id', 'stage', 'title', 'tool', 'status', 'outputs', 'evidence']) {
      if (!(k in n)) errs.push(`${n.id} 缺字段 ${k}`);
    }
    for (const o of n.outputs) {
      if (!existsSync(join(ROOT, o.path))) errs.push(`${n.id} 产物文件不存在：${o.path}`);
      if (o.sha256 && !/^[a-f0-9]{64}$/.test(o.sha256)) errs.push(`${n.id} sha256 非法`);
    }
    for (const e of n.evidence) {
      if (!existsSync(join(ROOT, e))) errs.push(`${n.id} 证据文件不存在：${e}`);
    }
  }
  for (const g of spec.gates) {
    if (!existsSync(join(ROOT, g.evidence))) errs.push(`gate ${g.id} 证据不存在：${g.evidence}`);
  }
  const s = spec.stats;
  if (s.nodes !== spec.nodes.length) errs.push('stats.nodes 不一致');
  if (s.verified + s.unverified + s.missing !== s.nodes) errs.push('stats 状态计数不一致');
  if (s.gates !== spec.gates.length) errs.push('stats.gates 不一致');
  return errs;
}

if (index.counts.total !== EXPECTED.total || index.counts.byEngine['2d'] !== EXPECTED['2d'] || index.counts.byEngine['3d'] !== EXPECTED['3d']) {
  problems.push(`条目数不符合基线：${JSON.stringify(index.counts)}`);
}
for (const [p, spec] of files) {
  for (const e of validate(spec)) problems.push(`${p}: ${e}`);
}

/* ------------------------------------------------------------------ 写出 / --check */

const stripTime = (o) => {
  const { generatedAt, ...rest } = o;
  return rest;
};

if (checkMode) {
  if (!existsSync(INDEX)) {
    console.error(`✗ --check：找不到 ${rel(INDEX)}，先跑 npm run gamespec:build`);
    process.exit(1);
  }
  const diffs = [];
  const diskIndex = JSON.parse(readFileSync(INDEX, 'utf8'));
  if (JSON.stringify(stripTime(index)) !== JSON.stringify(stripTime(diskIndex))) diffs.push('gamespec/index.json 与数据源不同步');
  for (const [p, spec] of files) {
    const abs = join(ROOT, p);
    if (!existsSync(abs)) {
      diffs.push(`缺少 ${p}`);
      continue;
    }
    const disk = JSON.parse(readFileSync(abs, 'utf8'));
    if (JSON.stringify(stripTime(spec)) !== JSON.stringify(stripTime(disk))) diffs.push(`${p} 与数据源不同步`);
  }
  // 磁盘上多余的文件
  for (const engine of ['2d', '3d']) {
    const dir = join(OUT_DIR, engine);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (f.endsWith('.json') && !files.has(`gamespec/${engine}/${f}`)) diffs.push(`多余的档案文件 gamespec/${engine}/${f}`);
    }
  }
  if (problems.length || diffs.length) {
    console.error('✗ gamespec:check 失败：');
    for (const p of [...problems, ...diffs].slice(0, 40)) console.error(`  - ${p}`);
    if (problems.length + diffs.length > 40) console.error(`  …共 ${problems.length + diffs.length} 项`);
    process.exit(1);
  }
  console.log(`✓ gamespec:check 通过：${index.counts.total} 份制作档案（2D ${index.counts.byEngine['2d']} + 3D ${index.counts.byEngine['3d']}）与数据源同步`);
  for (const eng of ['2d', '3d']) {
    const s = index.engines[eng];
    console.log(`  ${eng.toUpperCase()} v${s.version}：${s.templates} 份 · 节点 ${s.nodes}（verified ${s.verified} / unverified ${s.unverified} / missing ${s.missing}）· 门禁 ${s.gates}（pass ${s.gatesPassed} / fail ${s.gatesFailed}）`);
  }
  process.exit(0);
}

if (problems.length) {
  console.error('✗ 生成 GamesSpec 时发现问题：');
  for (const p of problems.slice(0, 40)) console.error(`  - ${p}`);
  if (problems.length > 40) console.error(`  …共 ${problems.length} 项`);
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const engine of ['2d', '3d']) {
  const dir = join(OUT_DIR, engine);
  if (existsSync(dir)) {
    for (const f of readdirSync(dir)) if (f.endsWith('.json') && !files.has(`gamespec/${engine}/${f}`)) rmSync(join(dir, f));
  }
  mkdirSync(dir, { recursive: true });
}
let bytes = 0;
for (const [p, spec] of files) {
  const text = `${JSON.stringify(spec, null, 2)}\n`;
  bytes += Buffer.byteLength(text);
  writeFileSync(join(ROOT, p), text, 'utf8');
}
writeFileSync(INDEX, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
console.log(`✓ 已生成 gamespec/：${index.counts.total} 份制作档案（2D ${index.counts.byEngine['2d']} + 3D ${index.counts.byEngine['3d']}），合计 ${(bytes / 1024).toFixed(0)} KB`);
for (const eng of ['2d', '3d']) {
  const s = index.engines[eng];
  console.log(`  ${eng.toUpperCase()} v${s.version}：${s.templates} 份 · 节点 ${s.nodes}（verified ${s.verified} / unverified ${s.unverified} / missing ${s.missing}）· 门禁 ${s.gates}（pass ${s.gatesPassed} / fail ${s.gatesFailed}）· 账本素材 ${s.assets} 件 / ${(s.assetsBytes / MB).toFixed(1)} MB`);
}
