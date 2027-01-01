/**
 * GameSpec 英文层（2D / 3D 静态档案的本地化转换）。
 *
 * 输入是 build-gamespec.mjs 已生成的规范中文档案（事实源）；本模块只做「等义英文化」：
 * - 不新增事实、不改状态与数字；从原 note / detail 中解析出的数值原样保留
 * - 覆盖范围：summary、licenseSummary.assetsEn/outboundEn、unverifiedEn、每个 node 的
 *   titleEn / toolEn / noteEn / promptEn、outputs[].noteEn、每个 gate 的 nameEn / detailEn、
 *   每个 source 的 noteEn
 * - 图片 / 视频生成提示词原文保留在中文规范档案中；英文层对未附原文的提示词不伪造翻译，
 *   由界面显示英文来源说明（promptEn 仅在原文本身已是英文时回填）
 * - 所有输出字段都断言不含 CJK；遇到未知模板会记入 fallbacks 供测试抓出并补规则
 */

const CJK = /[\u3400-\u9fff]/;

export const fallbacks = [];

function fb(kind, sample) {
  fallbacks.push({ kind, sample: String(sample ?? '').slice(0, 160) });
  return null;
}

const hasCjk = (s) => typeof s === 'string' && CJK.test(s);

/* ------------------------------------------------------------------ 工具 / 标题 */

function localizeTool(tool) {
  if (!tool) return tool;
  if (!hasCjk(tool)) return tool;
  const exact = {
    'SpecForge 统一目录 ← engines/2d/apps/studio/src/catalog.ts': 'SpecForge unified catalog ← engines/2d/apps/studio/src/catalog.ts',
    '2D 应用配置（品牌 / 皮肤配色 / 存储前缀）': '2D app config (brand / skin palette / storage prefix)',
    'TypeScript 内核包（纯逻辑，无渲染依赖）': 'TypeScript kernel package (pure logic, no rendering dependency)',
    'TypeScript 内核包（纯逻辑，不依赖渲染）': 'TypeScript kernel package (pure logic, no rendering dependency)',
    'scripts/build-runtimes.mjs → 单文件 runtime；Studio compose.ts 组装白名单 HTML': 'scripts/build-runtimes.mjs → single-file runtime; Studio compose.ts assembles allow-listed HTML',
    'Z-Image-Turbo（ComfyUI 0.50.0）→ WebP q82 1024×1024 → compose 运行时背景注入': 'Z-Image-Turbo (ComfyUI 0.50.0) → WebP q82 1024×1024 → compose runtime background injection',
    'Z-Image-Turbo（ComfyUI 0.50.0）→ WebP q78 512×512 → compose rich 档位背景叠层': 'Z-Image-Turbo (ComfyUI 0.50.0) → WebP q78 512×512 → compose rich-tier background overlay',
    '人工 + AI 辅助起草的设定文档': 'Art direction document drafted with human + AI assistance',
    'SpecForge 统一目录 + `@games3d/studio-core` 模板元数据': 'SpecForge unified catalog + `@games3d/studio-core` template metadata',
    'TypeScript + Three.js + Vite（@games3d/studio-core 白标配置）': 'TypeScript + Three.js + Vite (@games3d/studio-core white-label config)',
    'scripts/studio-bundles.mjs（app.js 内联全部 dist 资产）': 'scripts/studio-bundles.mjs (app.js with all dist assets inlined)',
    'ComfyUI 0.50.0 + Pillow 派生发布': 'ComfyUI 0.50.0 + Pillow release derivatives',
  };
  if (exact[tool]) return exact[tool];
  let m = tool.match(/^复用 3D 已入库 BGM（(.+?)）→ compose 运行时内联（standard 档位）$/);
  if (m) return `Reused published 3D BGM (${m[1]}) → inlined by compose at runtime (standard tier)`;
  fb('tool', tool);
  return 'Production tool recorded in the canonical archive';
}

function shortKind(node) {
  const k = node.id.split(':').slice(2).join(':');
  if (k.startsWith('bgm:')) return 'bgm:*';
  if (k.startsWith('comfy:tex-')) return 'comfy:tex-*';
  if (k.startsWith('comfy:concept-')) return 'comfy:concept-*';
  return k;
}

function localizeTitle(node) {
  const k = shortKind(node);
  switch (k) {
    case 'brief':
      return node.title.includes('Art Bible') ? 'Art Bible' : 'Template spec (Studio catalog entry)';
    case 'spec':
      return node.title.startsWith('默认配置') ? 'Default configuration (game.config.json)' : 'Template spec & default configuration';
    case 'kernel': {
      const name = node.title.replace(/^玩法内核\s*·\s*/, '');
      return hasCjk(name) ? 'Gameplay kernel' : `Gameplay kernel · ${name}`;
    }
    case 'assembly':
      return node.title.includes('渲染界面') ? 'Gameplay app & rendering UI' : 'Gameplay app & white-label integration';
    case 'export':
      return 'Runtime build & single-file example';
    case 'ai-assets':
      return 'AI asset layer · L0 key art';
    case 'audio-bgm':
      return 'L1 loop BGM · reused published 3D track';
    case 'ai-texture':
      return 'L2 decorative texture · 512×512 low-contrast tile';
    case 'model-blender':
      return `Original Blender modeling (${node.outputs.length} assets)`;
    case 'audio-procedural':
      return `Procedural SFX / original synthesis (${node.outputs.length} items)`;
    case 'build-bundle':
      return 'Studio bundle (bundle + dist)';
    case 'export-example': {
      const v = node.title.match(/v[\d.]+/)?.[0] ?? 'latest';
      return `Official example export (${v} single-file + Web ZIP)`;
    }
    case 'video':
      return 'Cutscene video slots (intro fast + master / outro / opening transition · Wan2.2 I2V-A14B)';
    case 'assets-image':
      return `Published image assets (textures / icons / splash · ${node.outputs.length} items)`;
    case 'bgm:*':
      return hasCjk(node.title) ? `BGM · ${node.id.split(':').slice(3).join(':')}` : node.title;
    case 'comfy:concept-*': {
      if (node.id.endsWith(':concept-city')) return 'Art Bible mood board · Neon City theme';
      if (node.id.endsWith(':concept-canyon')) return 'Art Bible mood board · Red Rock Canyon theme';
      if (node.id.endsWith(':concept-snow')) return 'Art Bible mood board · Aurora Snowfield theme';
      return 'Art Bible mood board';
    }
    case 'comfy:icon-master':
      return 'App icon master (derived to 512 / 192 / maskable / apple-touch)';
    case 'comfy:splash-portrait':
      return 'Portrait splash key visual (WebP 1170×2532)';
    case 'comfy:splash-landscape':
      return 'Landscape splash key visual (WebP 2532×1170)';
    case 'comfy:tex-*':
      return `Texture / decal · ${node.id.split(':').slice(3).join(':').replace(/^tex-/, '')}`;
    default:
      fb('title', `${k} :: ${node.title}`);
      return `Production node · ${k}`;
  }
}

/* ------------------------------------------------------------------ 节点 note */

function localizeNote(node, entry) {
  if (!node.note || !hasCjk(node.note)) return node.note ?? null;
  const note = node.note;
  const k = shortKind(node);
  const slug = entry.slug;

  if (k === 'brief') {
    if (entry.engine === '2d') {
      const m = note.match(/^模板 id (.+?) · 内核 (.+?) · (\d+) 项可调玩法 · 特性：/);
      if (m) return `Template id ${m[1]} · kernel ${m[2]} · ${m[3]} adjustable gameplay options · localized feature highlights are listed in the workbench inspector.`;
    } else {
      return 'Art direction, palette, asset inventory and reference sources.';
    }
  }
  if (k === 'spec') {
    if (entry.engine === '2d') {
      const m = note.match(/^应用 (.+?) · 默认主题 (.+?) · (\d+) 套皮肤配色 · 存储前缀 (.+?) · 包版本 (.+)$/);
      if (m) return `App ${m[1]} · default theme ${m[2]} · ${m[3]} skin palettes · storage prefix ${m[4]} · package version ${m[5]}`;
    } else {
      const m = note.match(/^玩法选项 (\d+) 项 · 模式 (\d+) 个（.*?）· 内核包 (.+)$/);
      if (m) return `Gameplay options ${m[1]} · modes ${m[2]} · kernel package ${m[3]}`;
    }
  }
  if (k === 'kernel') {
    const m = note.match(/^(\d+) 个源文件 · 单测 (\d+) 个文件 \/ (\d+) 行（测试文件存在，本轮未逐模板重放）$/);
    if (m) return `${m[1]} source files · ${m[2]} unit-test file(s) / ${m[3]} lines (test files present; not replayed per template in this record)`;
  }
  if (k === 'assembly') {
    if (entry.engine === '2d') {
      const m = note.match(/^(\d+) 个源文件（(.+?)）；提供默认皮肤与示例，Studio 换皮时只替换品牌与配色。$/);
      if (m) return `${m[1]} source files (${m[2]}); ships default skins and examples; re-skinning in Studio replaces only brand and palette.`;
    } else {
      const m = note.match(/^应用包 (.+?)（(\d+) 个源文件）；白标参数：/);
      if (m) return `App package ${m[1]} (${m[2]} source files); white-label parameters: brand name / tagline / theme / palette preset / brand color / gameplay options.`;
    }
  }
  if (k === 'export') {
    const m = note.match(/^runtime (.+?) · 示例 (.+?)（(.+?)）$/);
    if (m) return `runtime ${m[1]} · example ${m[2]} (${m[3]})`;
  }
  if (k === 'ai-assets') {
    const m = note.match(/^L0 主视觉 1024×1024 WebP（([\d.]+) KB，单件预算 ≤ 260,000 B，已达标）/);
    if (m) return `L0 key art 1024×1024 WebP (${m[1]} KB; per-asset budget ≤ 260,000 B, within budget) · upstream Z-Image-Turbo int8 / Qwen3-4B / FLUX.1 schnell VAE (all Apache-2.0, zero conditions) · public CC BY 4.0 (attribution: SpecForge Contributors) · used as start-screen / stage background layer and does not affect gameplay; a 256×256 light derivative keyart-sm.webp serves the light tier; L1 loop BGM is covered by the audio-bgm node (cross-engine reuse).`;
  }
  if (k === 'audio-bgm') {
    const m = note.match(/^L1 循环 BGM 跨引擎复用 (3d:\S+?)（([\d.]+) KB，(.+?)）；3D 源文件只保留一份、未重复生成；(.+?)；standard \/ rich 档位内联进导出 HTML/);
    if (m) {
      let desc;
      if (m[3].includes('程序化原创')) desc = 'procedural original · CC0 1.0';
      else if (m[3].includes('ACE-Step 1.5 XL Turbo')) desc = 'generated with ACE-Step 1.5 XL Turbo · MIT · public CC BY 4.0';
      else desc = 'public license as marked per asset in Asset Forge';
      const master = m[4].includes('2D 专属无缝循环母带')
        ? `the 2D runtime uses a 2D-exclusive seamless-loop master (${m[4].match(/([\d.]+) KB/)?.[1] ?? '?'} KB; exported attribution notes the edit)`
        : 'the source track is inlined directly after passing seam-energy and bitrate checks';
      return `L1 loop BGM reuses ${m[1]} cross-engine (${m[2]} KB, ${desc}); the 3D source is stored once and was not regenerated; ${master}; inlined into exported HTML for standard / rich tiers (unlock on first gesture / loop / persisted mute / pause when backgrounded); light and none tiers omit BGM; no human listening review (objective acoustic QC only).`;
    }
  }
  if (k === 'ai-texture') {
    const m = note.match(/^L2 装饰底纹 512×512 WebP（([\d.]+) KB，单件预算 ≤ 80,000 B，已达标）/);
    if (m) return `L2 decorative texture 512×512 WebP (${m[1]} KB; per-asset budget ≤ 80,000 B, within budget) · upstream Z-Image-Turbo int8 / Qwen3-4B / AE (Apache-2.0, zero conditions) · public CC BY 4.0 · overlaid only in the rich tier beneath the key art as a tiled low-contrast pattern; does not affect gameplay.`;
  }
  if (k === 'model-blender') {
    return `Scripted modeling plus hand refinement, exported as glTF (meshopt compression); .blend sources live in assets-src/${slug}/blender/. Blender is a tool (GPL); outputs are original CC0-1.0.`;
  }
  if (k === 'bgm:*') {
    const m = note.match(/^(\d+) BPM · (.+?) · 母带 (.+?) 无缝循环 · ([-\d.]+) LUFS · TP ([-\d.]+) dBTP · mp3 160 kbps 48000 Hz 2ch · AI 客观 QC 通过.*? · 母带时间 (.+)$/);
    if (m) return `${m[1]} BPM · ${m[2]} · ${m[3]} seamless-loop master · ${m[4]} LUFS · TP ${m[5]} dBTP · MP3 160 kbps 48 kHz stereo · objective AI QC passed · no human listening review · mastered ${m[6]}`;
  }
  if (k === 'audio-procedural') {
    return `Fully procedural code synthesis (no external models; CC0-1.0); synthesis scripts live in assets-src/${slug}/audio/ and scripts/.`;
  }
  if (k === 'build-bundle') {
    const m = note.match(/^bundle (v\S+) · 构建于 (.+?) · dist (\d+) 文件 \/ ([\d.]+) MB · app\.js ([\d,]+) B · app\.css ([\d,]+) B$/);
    if (m) return `bundle ${m[1]} · built ${m[2]} · dist ${m[3]} files / ${m[4]} MB · app.js ${m[5]} B · app.css ${m[6]} B`;
  }
  if (k === 'export-example') {
    const m = note.match(/^单文件 ([\d.]+) MB（软 (\d+) \/ 硬 (\d+) MB）· 内联 (\d+) 文件（(\d+) 个 gzip）· 导出校验 (通过|未通过)（file:\/\/ · ([^·]+) · 载入 (\d+) ms \/ 首屏 (\d+) ms） · Web ZIP (\d+) 条目$/);
    if (m) return `Single file ${m[1]} MB (soft ${m[2]} / hard ${m[3]} MB) · ${m[4]} files inlined (${m[5]} gzipped) · export verification ${m[6] === '通过' ? 'passed' : 'failed'} (file:// · ${m[7].trim()} · load ${m[8]} ms / first paint ${m[9]} ms) · Web ZIP ${m[10]} entries`;
  }
  if (k === 'video') {
    const m = note.match(/^过场视频四槽位全部入库：(.+?)。片头首帧 = 横屏启动屏（I2V 锚定），均无音轨；/);
    if (m) {
      let slots = m[1]
        .replace(/片头（fast 轻量档）/g, 'Intro (fast lightweight tier)')
        .replace(/片头（master 高清母版档）/g, 'Intro (master HD tier)')
        .replace(/片尾/g, 'Outro')
        .replace(/开局转场/g, 'Opening transition')
        .replace(/ 帧 @/g, ' frames @')
        .replace(/冻帧/g, 'frozen frames')
        .replace(/黑场/g, 'black frames')
        .replace(/；/g, '; ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!hasCjk(slots)) {
        return `All four cutscene video slots are published: ${slots}. Intro first frame = landscape splash screen (I2V anchor); all clips have no audio track. Wan2.2 I2V-A14B nvfp4 and all five models are zero-conditions (Apache-2.0; no revenue threshold / no regional exclusion / no output restrictions); public CC BY 4.0. Objective AI QC (ffprobe specs + freezedetect / blackdetect + first-frame SSIM) and 5-frame contact-sheet AI visual checks passed. The Studio asset library exposes appearance slots for intro (lightweight / HD), outro, opening transition, theme texture and 3D ornament; exports inject intro, opening-transition, outro, theme-texture and 3D-ornament layers. No human aesthetic review was performed.`;
      }
    }
  }
  if (k === 'assets-image') {
    return 'Published image assets are cropped / compressed / derived from ComfyUI originals to release specs (JPEG / WebP / PNG); per-asset details are in the asset ledger and generation-job nodes.';
  }
  if (k.startsWith('comfy:')) {
    const m = note.match(/^job (.+?) · (\d+×\d+) · 服务端 (\d+) ms · 工作流 (.+?)(?: · 母版出图（(.+?)）未入库，此处指向由母版派生的发布文件：(.+))?$/);
    if (m) {
      const master = m[5] ? ` · master original (${m[5]}) is not in the asset ledger; this points to the published derivative: ${m[6]}` : '';
      return `job ${m[1]} · ${m[2]} · server ${m[3]} ms · workflow ${m[4]}${master}`;
    }
  }
  fb(`note:${k}`, note);
  return 'See the canonical production record for the full annotation.';
}

function localizeLicense(license) {
  if (!license || !hasCjk(license)) return license;
  if (license.startsWith('Apache-2.0（上游 Z-Image Turbo 系列')) {
    return 'Apache-2.0 (upstream Z-Image Turbo series, Apache-2.0; generated outputs have no usage restrictions)';
  }
  if (license.startsWith('Apache-2.0（上游 Wan2.2 I2V-A14B')) {
    return 'Apache-2.0 (upstream Wan2.2 I2V-A14B, Apache-2.0 zero-conditions) · public CC BY 4.0';
  }
  fb('license', license);
  return 'See the license registry in the canonical archive';
}

/* ------------------------------------------------------------------ outputs[].note */

function localizeOutputNote(note) {
  if (!note || !hasCjk(note)) return note;
  const m = note.match(/^改动说明：已由原曲派生 2D 无缝循环母带（裁去首尾淡入淡出至 (.+?)，(.+?) 等功率交叠循环，首尾 4ms 抗毛刺微坡，48 kHz 立体声 MP3 160 kbps）$/);
  if (m) return `Change note: a 2D seamless-loop master was derived from the source track (fade trim to ${m[1]}; ${m[2]} equal-power crossfade loop; 4 ms edge anti-click slope; 48 kHz stereo MP3 160 kbps).`;
  fb('output-note', note);
  return 'Derived master — edit details are recorded in the canonical production record.';
}

/* ------------------------------------------------------------------ 门禁 */

const GATE_NAMES_EN = {
  unit: 'Kernel unit-test file',
  'catalog-sync': 'Unified catalog sync',
  example: 'Single-file example file',
  'video-qc': 'Intro video (fast lightweight tier) automated QC (ffprobe spec + freezedetect / blackdetect + first-frame SSIM)',
  'video-qc-master': 'Intro video master (HD tier) automated QC (ffprobe spec + freezedetect / blackdetect + first-frame SSIM)',
  'video-qc-outro': 'Outro video automated QC (ffprobe spec + freezedetect / blackdetect + first-frame SSIM)',
  'video-qc-transition': 'Opening transition video automated QC (ffprobe spec + freezedetect / blackdetect + first-frame SSIM)',
  smoke: 'Smoke test (headless browser load + play)',
  pwa: 'PWA offline & install check',
  adapt: 'Multi-viewport adaptation + safe area + AppFeel audit',
  budget: 'Size budget check',
  'single-verify': 'Single-file export verification (browser file:// run)',
  'levels-verify': 'Level solvability verification',
};

function localizeGateDetail(g) {
  const d = g.detail;
  if (!d || !hasCjk(d)) return d;
  if (g.id === 'unit') {
    let m = d.match(/^(\d+) 个测试文件 \/ (\d+) 行存在；阶段 A 搬入后实测 2D 引擎全量 ([\d,]+)\/([\d,]+) 通过，本档案未按模板逐条重放$/);
    if (m) return `${m[1]} test file(s) / ${m[2]} lines present; full 2D engine suite measured after the Phase A move (${m[3]}/${m[4]} passing); this record did not re-run tests per template.`;
    m = d.match(/^(\d+) 个测试文件 \/ (\d+) 行存在；(\d{4}-\d{2}-\d{2}) 实测 3D 引擎全量 ([\d,]+)\/([\d,]+) 通过，本档案未按模板逐条重放$/);
    if (m) return `${m[1]} test file(s) / ${m[2]} lines present; full 3D engine suite measured on ${m[3]} (${m[4]}/${m[5]} passing); this record did not re-run tests per template.`;
  }
  if (g.id === 'catalog-sync') {
    const m = d.match(/^catalog:check 通过（(\d+) 条与两引擎数据源同步）$/);
    if (m) return `catalog:check passed (${m[1]} entries in sync with both engines' sources).`;
  }
  if (g.id === 'example') {
    const m = d.match(/^(\S+) 存在 · ([\d,]+) B · sha256 ([a-f0-9…]+)$/);
    if (m) return `${m[1]} present · ${m[2]} B · sha256 ${m[3]}…`;
  }
  if (g.id.startsWith('video-qc')) {
    const m = d.match(/^(\d+×\d+) · h264 \/ yuv420p · (\d+) 帧 @(\d+)fps · ([\d.]+)s · 首帧 SSIM ([\d.]+)（门槛 ([\d.]+)）· 冻帧 (\d+) · 黑场 (\d+) · 5 帧拼版 AI 目检通过$/);
    if (m) return `${m[1]} · h264 / yuv420p · ${m[2]} frames @${m[3]}fps · ${m[4]}s · first-frame SSIM ${m[5]} (threshold ${m[6]}) · frozen frames ${m[7]} · black frames ${m[8]} · 5-frame contact-sheet AI visual check passed`;
  }
  if (g.id === 'smoke') {
    const m = d.match(/^(\d+)\/(\d+) 项通过 · app (v\S+) · 载入 (\d+) ms$/);
    if (m) return `${m[1]}/${m[2]} checks passed · app ${m[3]} · load ${m[4]} ms`;
  }
  if (g.id === 'pwa') {
    const m = d.match(/^(\d+)\/(\d+) 项通过 · app (v\S+)$/);
    if (m) return `${m[1]}/${m[2]} checks passed · app ${m[3]}`;
  }
  if (g.id === 'adapt') {
    let out = d;
    const rx = [
      [/检查 /g, 'checks '],
      [/矩阵 /g, 'matrix '],
      [/视口探测 /g, 'viewport probes '],
      [/视口 /g, 'viewports '],
      [/探针 /g, 'probes '],
      [/安全区 /g, 'safe area '],
      [/运行时 /g, 'runtime '],
      [/异常 /g, 'exceptions '],
      [/耗时 /g, 'duration '],
      [/项/g, ''],
    ];
    for (const [a, b] of rx) out = out.replace(a, b);
    if (!hasCjk(out)) return out.replace(/\s+/g, ' ').trim();
  }
  if (g.id === 'budget') {
    const m = d.match(/^(\d+) 项预算 · 软警告 (\d+) · 待补 (\d+)$/);
    if (m) return `${m[1]} budget checks · soft warnings ${m[2]} · pending ${m[3]}`;
  }
  if (g.id === 'single-verify') {
    const m = d.match(/^verify\.ok=(\w+) · (\S+) · 载入 (\d+) ms \/ 首屏 (\d+) ms · 内联 (\d+) 文件$/);
    if (m) return `verify.ok=${m[1]} · ${m[2]} · load ${m[3]} ms / first paint ${m[4]} ms · ${m[5]} files inlined`;
  }
  if (g.id === 'levels-verify') {
    const m = d.match(/^关卡 (\d+) 关 · 每日 (\d+) 天 · 失败 (\d+)$/);
    if (m) return `${m[1]} levels · ${m[2]} daily days · ${m[3]} failures`;
  }
  fb(`gate:${g.id}`, d);
  return g.status === 'pass' ? 'Passed — see the canonical record for details.' : g.status === 'fail' ? 'Failed — see the canonical record for details.' : 'Not replayed — see the canonical record for details.';
}

/* ------------------------------------------------------------------ 来源 note */

function localizeSourceNote(note) {
  if (!note || !hasCjk(note)) return note;
  const m = note.match(/^TEMPLATES 中 id=(.+?) 的条目$/);
  if (m) return `Entry id=${m[1]} in TEMPLATES`;
  const exact = {
    '2D 单文件运行时（build-runtimes.mjs 产物）': '2D single-file runtime (built by build-runtimes.mjs)',
    '单文件示例': 'Single-file example',
    '2D 主视觉账本（library/2d/ledger.csv）': '2D key-art ledger (library/2d/ledger.csv)',
    '3D 素材账本（L1 BGM 复用来源，全站 1,243 条）': '3D asset ledger (L1 BGM reuse source; 1,243 entries site-wide)',
    '2D L1 循环 BGM 复用映射（123 个模板 → 51 首 3D 已入库曲目）': '2D L1 loop BGM reuse map (123 templates → 51 published 3D tracks)',
    '2D L2 装饰底纹账本（library/2d/ledger-textures.csv）': '2D L2 decorative-texture ledger (library/2d/ledger-textures.csv)',
    '素材账本（全站 1,243 条）': 'Asset ledger (1,243 entries site-wide)',
    '上游模型许可登记': 'Upstream model license registry',
    'Blender 批量建模统计（tris / vertices / exportMs）': 'Blender batch-modeling stats (tris / vertices / exportMs)',
    '55 首 AI BGM 的提示词 / BPM / 调性': 'Prompt / BPM / key for 55 AI BGM tracks',
    '55 首 AI BGM 的母带 QC 记录': 'Mastering QC records for 55 AI BGM tracks',
    '60 条过场视频 brief（20 模板 × 片头 fast + master / 片尾 / 开局转场；提示词 / 首帧 / 规格 / 许可）': '60 cutscene video briefs (20 templates × intro fast + master / outro / opening transition; prompt / first frame / spec / license)',
    '过场视频自动质检（ffprobe 规格 + freezedetect / blackdetect + 首帧 SSIM + 5 帧拼版）': 'Cutscene video automated QC (ffprobe specs + freezedetect / blackdetect + first-frame SSIM + 5-frame contact sheet)',
    '片头视频（fast 轻量档）自动质检报告（规格 / 冻帧 / 黑场 / 首帧 SSIM / 5 帧拼版）': 'Intro video (fast lightweight tier) automated QC report (specs / frozen frames / black frames / first-frame SSIM / 5-frame contact sheet)',
    '片头视频母版（master 高清档）自动质检报告（规格 / 冻帧 / 黑场 / 首帧 SSIM / 5 帧拼版）': 'Intro video master (HD tier) automated QC report (specs / frozen frames / black frames / first-frame SSIM / 5-frame contact sheet)',
    '片尾视频自动质检报告（规格 / 冻帧 / 黑场 / 首帧 SSIM / 5 帧拼版）': 'Outro video automated QC report (specs / frozen frames / black frames / first-frame SSIM / 5-frame contact sheet)',
    '开局转场视频自动质检报告（规格 / 冻帧 / 黑场 / 首帧 SSIM / 5 帧拼版）': 'Opening transition video automated QC report (specs / frozen frames / black frames / first-frame SSIM / 5-frame contact sheet)',
    '冒烟报告': 'Smoke-test report',
    'PWA 报告': 'PWA report',
    '多视口适配报告': 'Multi-viewport adaptation report',
    '体积预算报告': 'Size-budget report',
    '关卡校验报告': 'Level verification report',
  };
  if (exact[note]) return exact[note];
  let m2 = note.match(/^(\d+) 个 ComfyUI 出图任务$/);
  if (m2) return `${m2[1]} ComfyUI image-generation jobs`;
  m2 = note.match(/^(\d+) 条素材记录$/);
  if (m2) return `${m2[1]} asset records`;
  m2 = note.match(/^bundle (v\S+) · dist (\d+) 文件$/);
  if (m2) return `bundle ${m2[1]} · dist ${m2[2]} files`;
  m2 = note.match(/^Web ZIP (\d+) 条目$/);
  if (m2) return `Web ZIP · ${m2[1]} entries`;
  fb('source-note', note);
  return null;
}

/* ------------------------------------------------------------------ 未验证声明 */

function localizeUnverified(u) {
  if (!u || !hasCjk(u)) return u;
  const exact = {
    '真机（iOS Safari / Android Chrome / PWA standalone）未实测': 'Real devices (iOS Safari / Android Chrome / PWA standalone) have not been physically tested.',
    '真机（iOS Safari / Android Chrome / PWA standalone）未实测：现有探测为桌面无头 Edge 的视口 / 安全区 / AppFeel 模拟': 'Real devices (iOS Safari / Android Chrome / PWA standalone) have not been physically tested; current probes simulate viewports / safe areas / AppFeel in desktop headless Edge.',
    '真机硬件帧率与发热未测': 'Frame rate and thermal behavior on physical devices have not been measured.',
    '过场视频四槽位（片头 832×384 fast 轻量档 + 1280×592 master 高清母版档、片尾 / 开局转场 832×384）均通过 AI 客观质检与抽帧拼版目检，未做人工审美评审与真机音频 / 自动播放实测': 'All four cutscene video slots (intro 832×384 fast lightweight tier + 1280×592 master HD tier; outro / opening transition 832×384) passed objective AI QC and contact-sheet visual checks; no human aesthetic review or real-device audio / autoplay testing was performed.',
    '2D AI 素材的导出体积 / PWA 离线走查由 AI 侧自动探针 + 无头浏览器核验，真机未测；AI 主视觉 / 底纹由 AI 视觉抽检与客观图像统计核验，未做人工审美评审；BGM 由 AI 客观声学 QC 核验，未人工听审': '2D AI asset export size / PWA offline walks were verified by AI-side automated probes and a headless browser, not on physical devices; AI key art / textures were checked by AI visual sampling and objective image statistics, not human aesthetic review; BGM was checked by objective AI acoustic QC, not human listening review.',
    '2D 全面 AI 化 L0 主视觉已接入（开始页 / 舞台背景层）；L1 循环 BGM 已通过跨引擎复用 3D 已入库曲目接入（非 2D 专属新生成，未人工听审）；L2 装饰底纹已生成并接入 rich 档位（512×512 平铺暗纹，仅装饰）': '2D AI overhaul: L0 key art is integrated (start screen / stage background layer); L1 loop BGM is reused cross-engine from published 3D tracks (not newly generated for 2D; no human listening review); L2 decorative textures are generated and integrated in the rich tier (512×512 tiled dark pattern, decorative only).',
    '2D 全面 AI 化 L0 主视觉已接入（开始页 / 舞台背景层）；L1 循环 BGM 已通过跨引擎复用 3D 已入库曲目接入（非 2D 专属新生成，未人工听审）；L2 装饰底纹按计划不加（puzzle 网格拼图品类）': '2D AI overhaul: L0 key art is integrated (start screen / stage background layer); L1 loop BGM is reused cross-engine from published 3D tracks (not newly generated for 2D; no human listening review); L2 decorative textures are intentionally omitted for the puzzle grid category.',
    '内核单测为阶段 A 搬入后全量实测（1800/1800），本档案未按模板逐条重放': 'Kernel unit tests were measured as a full suite after the Phase A move (1,800/1,800); this record did not replay them template by template.',
  };
  if (exact[u]) return exact[u];
  let m = u.match(/^本模板 (\d+) 首 AI BGM 仅做 AI 客观声学 QC，未人工听审$/);
  if (m) return `The ${m[1]} AI BGM tracks for this template underwent objective AI acoustic QC only; no human listening review was performed.`;
  m = u.match(/^(.+?)：未找到 ComfyUI 出图任务日志（(.+?) 缺失），出图提示词 \/ seed \/ 耗时缺失$/);
  if (m) return `${m[1]}: no ComfyUI image-generation job log was found (${m[2]} missing); prompt / seed / duration are not recorded.`;
  fb('unverified', u);
  return 'An unverified boundary is recorded in the canonical production record.';
}

/* ------------------------------------------------------------------ 主入口 */

export function localizeSpecEn(spec, entry) {
  const out = structuredClone(spec);
  delete out.summaryEn;
  if (entry?.summaryEn && !hasCjk(entry.summaryEn)) out.summaryEn = entry.summaryEn;

  out.licenseSummary.assetsEn =
    spec.engine === '2d'
      ? 'Gameplay elements and SFX are procedural originals (CC0-1.0); L0 key art and L2 decorative textures are AI-generated (Z-Image-Turbo, Apache-2.0; released as CC BY 4.0); L1 looping BGM reuses licensed 3D tracks (AI-generated ACE-Step 1.5 XL Turbo, MIT, released as CC BY 4.0; or procedural originals CC0-1.0). Every asset is indexed independently in Asset Forge. Single-file exports inline attribution; PWA kits ship external assets/ with attribution in README and HTML comments.'
      : 'Original assets, distributed with the repository under MIT. Textures, icons and splash screens are generated with local ComfyUI (models under Apache-2.0); 3D models are original Blender 5.3 creations; audio is procedurally synthesized. Individual released assets are CC BY 4.0 or CC0 1.0 as marked in Asset Forge.';
  out.licenseSummary.outboundEn =
    'Game bundle code is MIT; L0 key art, L2 decorative textures and reused L1 BGM are independently stored in assetforge (public CC BY 4.0 or CC0-1.0 as marked per asset). Keep bundled attribution and license files with any redistribution.';

  out.unverifiedEn = (spec.unverified ?? []).map(localizeUnverified);

  for (const n of out.nodes) {
    n.titleEn = localizeTitle(n);
    n.toolEn = localizeTool(n.tool);
    n.noteEn = localizeNote(n, entry);
    if (n.license && hasCjk(n.license)) n.licenseEn = localizeLicense(n.license);
    if (n.prompt && !n.promptEn) {
      n.promptEn = hasCjk(n.prompt) ? null : n.prompt;
    }
    for (const o of n.outputs ?? []) {
      if (o.note && hasCjk(o.note)) o.noteEn = localizeOutputNote(o.note);
    }
  }

  for (const g of out.gates) {
    g.nameEn = GATE_NAMES_EN[g.id] ?? (hasCjk(g.name) ? 'Production gate' : g.name);
    g.detailEn = localizeGateDetail(g);
  }

  for (const s of out.sources) {
    if (s.note && hasCjk(s.note)) {
      const en = localizeSourceNote(s.note);
      if (en) s.noteEn = en;
    }
  }

  // 检查所有英文层字段均不含 CJK（防止漏网）
  const cjkFields = [];
  const check = (name, v) => {
    if (typeof v === 'string' && hasCjk(v)) cjkFields.push(`${spec.id}:${name}`);
  };
  check('summaryEn', out.summaryEn);
  check('assetsEn', out.licenseSummary.assetsEn);
  check('outboundEn', out.licenseSummary.outboundEn);
  for (const u of out.unverifiedEn ?? []) check('unverifiedEn', u);
  for (const n of out.nodes) {
    check(`node:${n.id}:titleEn`, n.titleEn);
    check(`node:${n.id}:toolEn`, n.toolEn);
    check(`node:${n.id}:noteEn`, n.noteEn);
    check(`node:${n.id}:promptEn`, n.promptEn);
    check(`node:${n.id}:licenseEn`, n.licenseEn);
    for (const o of n.outputs ?? []) check(`output:${o.path}:noteEn`, o.noteEn);
  }
  for (const g of out.gates) {
    check(`gate:${g.id}:nameEn`, g.nameEn);
    check(`gate:${g.id}:detailEn`, g.detailEn);
  }
  for (const s of out.sources) check(`source:${s.path}:noteEn`, s.noteEn);

  out.localizedEn = cjkFields.length === 0 && !!out.summaryEn && !!out.licenseSummary.assetsEn;
  if (cjkFields.length) fallbacks.push({ kind: 'cjk-leak', sample: cjkFields.slice(0, 12).join(', ') });
  return out;
}
