/**
 * SpecForge 站点级偏好与中英双语层。
 * - 偏好（语言 / 明暗主题 / 界面音效）保存在 localStorage，仅本机、不上传。
 * - 默认中文；切到 English 后，静态与动态界面文本通过 DOM 词典 + 正则规则翻译，
 *   模板 / 素材目录数据使用内置 titleEn / labelEn 字段，2D 缺失的选项词条由 i18n-catalog-extra.ts 补齐。
 */
import { CATALOG_EXTRA_ZH_EN } from './i18n-catalog-extra';

export type SiteLang = 'zh' | 'en';
export type SiteTheme = 'dark' | 'light';

export interface SitePrefs {
  lang: SiteLang;
  theme: SiteTheme;
  sound: boolean;
}

const PREFS_KEY = 'specforge:site:v1';
export const SITE_VERSION = 'v0.3.0-alpha.1';
export const SITE_RELEASE_YEAR = '2027';

function loadPrefs(): SitePrefs {
  let prefs: SitePrefs = { lang: 'zh', theme: 'dark', sound: true };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<SitePrefs> | null;
    if (raw?.lang === 'zh' || raw?.lang === 'en') prefs.lang = raw.lang;
    if (raw?.theme === 'dark' || raw?.theme === 'light') prefs.theme = raw.theme;
    if (typeof raw?.sound === 'boolean') prefs.sound = raw.sound;
  } catch {
    /* ignore */
  }
  // ?lang=en / ?lang=zh 便于分享与自动验收；读到后写入偏好并从地址栏移除，避免覆盖后续切换
  try {
    const url = new URL(location.href);
    const q = url.searchParams.get('lang');
    if (q === 'en' || q === 'zh') {
      prefs.lang = q;
      url.searchParams.delete('lang');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    }
  } catch {
    /* ignore */
  }
  return prefs;
}

let prefs: SitePrefs = loadPrefs();

export function getPrefs(): SitePrefs {
  return prefs;
}

export function setPrefs(patch: Partial<SitePrefs>): void {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* 隐私模式写不进去时忽略 */
  }
}

export function getLang(): SiteLang {
  return prefs.lang;
}

export function isEn(): boolean {
  return prefs.lang === 'en';
}

/** 内联双语：中文 / English，{name} 占位符替换。 */
export function t(zh: string, en: string, vars?: Record<string, string | number>): string {
  let out = prefs.lang === 'en' ? en : zh;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  }
  return out;
}

export function applyDocumentLang(): void {
  document.documentElement.lang = prefs.lang === 'en' ? 'en' : 'zh-CN';
}

export function applyDocumentTheme(): void {
  document.documentElement.dataset.theme = prefs.theme;
  document.documentElement.style.colorScheme = prefs.theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = prefs.theme === 'light' ? '#f4f1ea' : '#0d1016';
}

// ---------------------------------------------------------------------------
// 翻译词典
// ---------------------------------------------------------------------------
const EXACT = new Map<string, string>();

/** 中文 → English 的静态 UI 词条（键为中文原文，值为英文）。 */
const UI_ZH_EN: Record<string, string> = {
  // 品牌 / 顶栏 / 外壳
  '造游工坊 · 统一工作台': 'Unified Workbench',
  'Beta 测试版': 'Beta',
  '视图切换': 'Switch view',
  '引擎筛选': 'Filter by engine',
  '全部': 'All',
  '搜索模板 / 标签 / 内核…': 'Search templates, tags, kernels…',
  '搜索素材 / 模板 / 提示词 / 上游模型…': 'Search assets, templates, prompts, models…',
  '☆ 只看收藏': '☆ Favorites only',
  '★ 只看收藏': '★ Favorites only',
  '工作台': 'Workbench',
  '素材工坊': 'Asset Forge',
  '模板库': 'Template library',
  '素材筛选': 'Asset filters',
  '配置与导出': 'Configure & export',
  '素材详情': 'Asset details',
  '游戏实时预览': 'Live game preview',
  '从左侧模板库选一个模板开始': 'Pick a template from the library to start',
  '竖屏 390×844': 'Portrait 390×844',
  '横屏 844×390': 'Landscape 844×390',
  '↻ 重新载入预览': '↻ Reload preview',
  '↗ 新窗口打开': '↗ Open in new tab',
  '未选择模板': 'No template selected',
  '显示更多': 'Show more',
  '生成管线': 'Pipeline',
  '本次会话 0 条 · 正在读取制作档案…': '0 events this session · Loading production record…',
  '制作档案 GameSpec': 'Production Record · GameSpec',
  '全屏': 'Fullscreen',
  '退出全屏': 'Exit fullscreen',
  '界面音效：开（点击关闭）': 'UI sound: on (click to mute)',
  '界面音效：关（点击开启）': 'UI sound: off (click to unmute)',
  '切换为浅色主题': 'Switch to light theme',
  '切换为深色主题': 'Switch to dark theme',
  'Switch to English': 'Switch to English',
  '切换为中文': '切换为中文',
  '站点工具栏': 'Site toolbar',
  '← 返回': '← Back',
  '使用条款': 'Terms of Use',
  '隐私说明': 'Privacy Notice',
  '免责声明': 'Disclaimer',
  '版权与许可': 'Copyright & Licenses',
  '法律与版权信息': 'Legal & Copyright',
  '法律信息': 'Legal information',
  '测试版': 'Beta',
  '代码 MIT · 素材 CC BY 4.0 / CC0 1.0': 'Code MIT · Assets CC BY 4.0 / CC0 1.0',
  '本站为 Beta 测试版，按“现状”提供；完整条款见使用条款与免责声明。': 'This site is a beta release provided “as is”; see Terms of Use and Disclaimer for full terms.',

  // 模板库
  '缺少界面元素：': 'Missing UI element: ',
  '没有匹配的模板。': 'No matching templates.',
  '换个关键词，或切回「全部」。': 'Try another keyword or switch back to All.',
  '取消收藏': 'Remove from favorites',
  '收藏': 'Add to favorites',

  // 舞台
  '生成预览中…': 'Building preview…',
  '2D 单文件 HTML（srcdoc 实时预览，与导出成品同源）': '2D single-file HTML (live srcdoc preview, same source as the export)',
  '3D 旗舰 dist（iframe 实时预览，配置经 #c= 注入白标运行时）': '3D flagship dist (live iframe preview; config injected into the white-label runtime via #c=)',
  '3D 旗舰加载中…': 'Loading 3D flagship…',
  '预览失败：': 'Preview failed: ',
  '3D 旗舰已载入': '3D flagship ready',
  '没有可用预览。': 'No preview available.',

  // 配置面板
  '选择模板后，在这里调整名称、外观、玩法选项并导出。': 'Select a template to edit its name, look and gameplay options, then export.',
  '配置': 'Configure',
  '品牌': 'Brand',
  '游戏名称': 'Game name',
  '标语': 'Tagline',
  '副标题': 'Subtitle',
  '简介': 'Description',
  '外观': 'Look',
  '主题皮肤': 'Theme skin',
  '皮肤': 'Skin',
  '调色预设': 'Color preset',
  '品牌主色': 'Brand accent',
  '主色': 'Accent color',
  '素材档位': 'Asset tier',
  '图片 · 音乐模块': 'Images · Music modules',
  '玩法选项': 'Gameplay options',
  '导出': 'Export',
  '在本地浏览器内组装，不经过服务器；3D 导出附 licenses.html / licenses.json / README。':
    'Assembled locally in your browser — no server involved. 3D exports include licenses.html / licenses.json / README.',
  '许可': 'License',
  '代码许可': 'Code license',
  '上游模型（登记在案）': 'Upstream models (registered)',
  '上游模型（零附加条件准入）': 'Upstream models (zero-conditions admission)',
  '制作档案': 'Production record',
  '制作档案 ·': 'Production record ·',
  '正在读取制作档案…': 'Loading production record…',
  '已验证节点': 'verified nodes',
  '未验证 / 缺失': 'unverified / missing',
  '门禁通过': 'gates passed',
  '素材': 'assets',
  '查看完整制作档案': 'Open full production record',
  '在素材工坊查看': 'View in Asset Forge',
  '件素材': 'assets',
  '节点': 'nodes',
  '失败': 'failed',
  '项': 'items',
  '个': 'items',
  '条': 'items',

  // 2D 素材档位
  '典藏': 'Rich',
  '标准': 'Standard',
  '轻量': 'Light',
  '极简': 'Minimal',
  '主视觉 + 装饰底纹 + BGM': 'Key art + texture + BGM',
  '主视觉 + 循环 BGM': 'Key art + looping BGM',
  '256 小图主视觉': '256px key art thumbnail',
  '纯程序化（无外部素材）': 'Procedural only (no external assets)',
  '约 2.1–2.4 MB': '≈ 2.1–2.4 MB',
  '约 1.8–2.3 MB': '≈ 1.8–2.3 MB',
  '约 0.63 MB': '≈ 0.63 MB',
  '约 0.62 MB': '≈ 0.62 MB',
  '＋底纹': '+ texture',
  '默认': 'Default',
  '素材独立成库、可单独下载复用；典藏档在标准档之上叠加 L2 装饰底纹（仅作背景暗纹、不参与玩法）；标准档 BGM 跨引擎复用 3D 已入库曲目（CC BY 4.0 随包署名），轻量档只保留 256 小图。':
    'Assets live in a standalone library and can be downloaded and reused separately. Rich adds an L2 decorative texture on top of Standard (background only, never affects gameplay); Standard BGM reuses licensed 3D tracks across engines (CC BY 4.0, attributed in the bundle); Light keeps only the 256px key art.',
  '素材独立成库、可单独下载复用；典藏档在标准档之上叠加 L2 装饰底纹（grid 品类不加底纹，故不提供）；标准档 BGM 跨引擎复用 3D 已入库曲目（CC BY 4.0 随包署名），轻量档只保留 256 小图。':
    'Assets live in a standalone library and can be downloaded and reused separately. Rich adds an L2 decorative texture on top of Standard (not offered for the grid category); Standard BGM reuses licensed 3D tracks across engines (CC BY 4.0, attributed in the bundle); Light keeps only the 256px key art.',
  '素材档位 · 图片与音乐模块': 'Asset tier · image & music modules',

  // 导出
  '导出失败': 'Export failed',
  '正在导出…': 'Exporting…',
  '在本地浏览器内组装文件': 'Assembling files locally in your browser',
  '档位：': 'Tier: ',
  '达标': 'within budget',
  '超软目标（仍可导出）': 'over soft target (export allowed)',
  '超出硬上限': 'over hard limit',
  '无硬性上限': 'no hard limit',
  '配置有误，先修正校验提示再导出': 'Fix the validation issues before exporting.',
  '单文件 HTML': 'Single-file HTML',
  'PWA 安装套件 ZIP': 'PWA Install Kit ZIP',
  'PWA 套件 ZIP': 'PWA Kit ZIP',
  '静态站点 ZIP': 'Static Site ZIP',
  '2D 引擎': '2D Engine',
  '3D 引擎': '3D Engine',
  '3D 旗舰引擎': '3D Flagship Engine',
  '3D 旗舰': '3D Flagship',
  '导出失败：': 'Export failed: ',
  '已导出': 'Exported',

  // 生成管线 / 事件
  '本次会话事件': 'Session events',
  '模板事实': 'Template facts',
  '来自 catalog/catalog.json 与预生成的 GameSpec': 'From catalog/catalog.json and pre-generated GameSpec',
  '还没有事件：选模板、改配置、导出都会记录在这里。': 'No events yet — selecting templates, changing options and exporting will be logged here.',
  '提示': 'Tip',
  '选择模板后显示该模板的目录事实（内核 / 运行时 / 许可 / 产物路径）与制作档案摘要。':
    'Select a template to see its catalog facts (kernel / runtime / license / output paths) and production-record summary.',
  '引擎': 'Engine',
  '内核': 'Kernel',
  '运行时': 'Runtime',
  '官方示例': 'Official example',
  '素材路线': 'Asset pipeline',
  '镜头 / 钩子': 'Camera / hook',
  '调试钩子': 'Debug hook',
  '导出产物': 'Export artifacts',
  '程序化原创': 'Procedural original',
  '读取中…': 'Loading…',
  '选择模板': 'Select template',
  '生成预览': 'Build preview',

  // 制作档案弹窗
  '✕ 关闭': '✕ Close',
  '摘要与许可': 'Summary & license',
  '素材许可': 'Asset license',
  '对外口径': 'Public-use terms',
  '未验证边界 / 如实声明': 'Unverified boundaries / disclosures',
  '门禁（gates）': 'Gates',
  '通过': 'Passed',
  '未回放': 'Not replayed',
  '门禁': 'Gate',
  '类型': 'Type',
  '状态': 'Status',
  '结果说明': 'Result details',
  '证据 / 日期': 'Evidence / date',
  '制作节点（nodes）': 'Production nodes',
  '数据来源': 'Data sources',
  '个事实源': 'sources',
  '按阶段排序': 'ordered by stage',
  '已批准': 'Approved',
  '商用': 'Commercial',
  '输出': 'Output',
  '工具': 'Tool',
  '模型': 'Model',
  '耗时': 'Duration',
  '提示词 / 描述': 'Prompt / description',
  '产物': 'Outputs',
  '证据：': 'Evidence:',
  '字': 'chars',
  '已验证': 'Verified',
  '未验证': 'Unverified',
  '缺失': 'Missing',
  '单测': 'Unit test',
  '探测': 'Probe',
  '预算': 'Budget',
  '端到端': 'End-to-end',
  '审计': 'Audit',
  '示例': 'Example',
  '人工': 'Manual',
  '设定': 'Brief',
  '规格': 'Spec',
  '建模': 'Modeling',
  '贴图 / 图像': 'Texture / image',
  '音频': 'Audio',
  '视频': 'Video',
  '组装': 'Assembly',
  '适配': 'Adapt',
  '文档': 'Docs',
  '制作档案读取中，请稍候再试': 'Production record is still loading — please try again in a moment.',

  // 素材工坊
  '素材独立成库': 'Standalone asset library',
  '不挂在某个模板下：2D / 3D 共用、可单独下载。AI 生成与原创建模 CC BY 4.0（署名 SpecForge Contributors、注明是否改动）；程序化原创 CC0 1.0。':
    'Not tied to a single template: shared across 2D / 3D and downloadable on its own. AI-generated and original modeled assets are CC BY 4.0 (attribute SpecForge Contributors and indicate changes); procedural originals are CC0 1.0.',
  '↓ 全库署名清单 ATTRIBUTION.md': '↓ Full attribution list ATTRIBUTION.md',
  '类别': 'Category',
  '全部类型': 'All types',
  '过场视频槽位': 'Cutscene video slots',
  '全部视频': 'All videos',
  '对外许可': 'Public license',
  '来源': 'Origin',
  '来源模板': 'Source template',
  '按来源模板筛选': 'Filter by source template',
  'AI 生成': 'AI generated',
  'Blender 原创建模': 'Original Blender model',
  '片头 · 轻量 832×384': 'Intro · fast 832×384',
  '片头 · 母版 1280×592': 'Intro · master 1280×592',
  '片尾': 'Outro',
  '开局转场': 'Opening transition',
  '独立素材库 · 2D / 3D 共用 · 可单独下载 ·': 'Standalone asset library · shared by 2D / 3D · individual downloads ·',
  '读取目录中…': 'Loading catalog…',
  '件': 'assets',
  '素材目录读取失败': 'Failed to load asset catalog',
  '素材工坊 · 读取中…': 'Asset Forge · loading…',
  '素材目录读取失败：确认已运行 npm run assetforge:build，并通过 vite dev / preview 打开。':
    'Failed to load asset catalog: make sure `npm run assetforge:build` has run and open via vite dev / preview.',
  '正在读取素材工坊目录…': 'Loading Asset Forge catalog…',
  '没有匹配的素材。': 'No matching assets.',
  '换个关键词，或清空筛选。': 'Try another keyword or clear the filters.',
  'CC BY 4.0 · 需署名': 'CC BY 4.0 · attribution required',
  'CC0 1.0 · 无需署名': 'CC0 1.0 · no attribution required',
  '背景音乐（MP3）': 'Background music (MP3)',
  '程序化音效（MP3）': 'Procedural SFX (MP3)',
  '点击播放': 'click to play',
  '片头高清母版（MP4 · H.264 1280×592 · 无音轨）': 'Intro master (MP4 · H.264 1280×592 · no audio)',
  '片尾视频（MP4 · H.264 832×384 · 无音轨）': 'Outro video (MP4 · H.264 832×384 · no audio)',
  '开局转场视频（MP4 · H.264 832×384 · 无音轨）': 'Opening transition (MP4 · H.264 832×384 · no audio)',
  '片头视频（MP4 · H.264 832×384 · 无音轨）': 'Intro video (MP4 · H.264 832×384 · no audio)',
  '3D 模型原文件 · glTF 二进制': 'Original 3D model · glTF binary',
  '到 3D 模板查看渲染效果 →': 'Open the 3D template to see it rendered →',
  '件素材已独立成库：图片': 'assets in a standalone library: images',
  '3D 模型': '3D models',
  '音乐与音效': 'music & SFX',
  '过场视频': 'cutscene videos',
  '（片头轻量 / 片头母版 / 片尾 / 开局转场）。': ' (intro fast / intro master / outro / opening transition).',
  '点中间任意素材卡片查看大图 / 试听、上游模型与提示词，并下载原文件与署名文本。':
    'Pick any asset card in the middle to preview images or play audio, inspect upstream models and prompts, and download the original file with its attribution text.',
  '↓ 下载原文件': '↓ Download original',
  '↓ 下载 2D 循环母带': '↓ Download 2D loop master',
  '派生': 'derived',
  '↓ 下载署名 .txt': '↓ Download attribution .txt',
  '署名文本': 'Attribution text',
  '使用时请保留': 'Keep this when you publish',
  '无需署名，欢迎自愿保留': 'Not required — you may keep it voluntarily',
  '复制署名': 'Copy attribution',
  '元信息': 'Metadata',
  '创作方式': 'Creation method',
  '源文件': 'Source file',
  '上游许可': 'Upstream license',
  '（零附加条件）': ' (zero additional conditions)',
  '文件': 'File',
  '大小': 'Size',
  '字节': 'bytes',
  '2D 循环母带': '2D loop master',
  '等功率交叠': 'equal-power crossfade',
  '创建日期': 'Created',
  '均为零附加条件许可': 'All under zero-conditions licenses',
  '提示词': 'Prompt',
  '工作流 / 脚本': 'Workflow / script',
  '使用方': 'Used by',
  '当前被以下模板引用：': 'Referenced by these templates: ',
  '。2D / 3D 共用同一素材库，后续新增产线只需在 usedBy 追加。': '. 2D / 3D share this library; future pipelines only need to append to usedBy.',
  '在': 'Open in ',
  '模板中打开「': ' template: “',
  '」→': '” →',
  '已下载署名文本': 'Downloaded attribution file',
  '署名文本已复制': 'Attribution copied',
  '复制失败：请手动选择文本框内容复制': 'Copy failed — select the text and copy manually',

  // 主题 / 心情
  '奶油': 'Cream',
  '暗夜': 'Noir',
  '薄荷': 'Mint',
  '樱花': 'Sakura',
  '午夜': 'Midnight',
  '余烬': 'Ember',
  '暖白 · 柔和护眼': 'Warm white · gentle on the eyes',
  '深黑 · 霓虹高亮': 'Deep black · neon accents',
  '数字合并': 'Number Merge',
  '街机反应': 'Arcade Reflex',
  '网格益智': 'Grid Puzzle',
  '棋类对弈': 'Board & Strategy',
  '问答知识': 'Quiz & Trivia',
  '休闲创意': 'Casual & Creative',

  // 验证信息
  '游戏名称不能为空': 'Game name is required',
  '游戏名称不能包含控制字符': 'Game name cannot contain control characters',
  '标语为空': 'Tagline is empty',

  // 主题切换等
  'GitHub 仓库': 'GitHub repository',

  // 应用工坊（Web 应用）与一级标签 / 两级筛选
  '内容类型': 'Content type',
  '全部游戏': 'All games',
  '全部应用': 'All apps',
  '全部题材': 'All genres',
  '能力筛选': 'Capability filter',
  '清除筛选': 'Clear filters',
  '查看全部应用': 'View all apps',
  '应用选项': 'App options',
  '应用名称': 'App name',
  '应用实时预览': 'Live app preview',
  'Web 应用引擎': 'Web App Engine',
  'Web 应用单文件 HTML（srcdoc 实时预览，与导出成品同源）': 'Web app single-file HTML (live srcdoc preview, same source as the export)',
  '静态站点包 ZIP': 'Static Site Bundle ZIP',
  'Web 应用单文件目标 ≤ 300 KB（无外部素材、无远程依赖；纯前端可离线运行）': 'Web app single-file target ≤ 300 KB (no external assets or remote dependencies; runs offline in the browser)',
  'Web 应用 PWA 套件：index.html + manifest.webmanifest + sw.js + 图标 + README + ATTRIBUTION': 'Web app PWA kit: index.html + manifest.webmanifest + sw.js + icons + README + ATTRIBUTION',
  'Web 应用静态站点包：index.html + 静态资源 + README + ATTRIBUTION': 'Web app static bundle: index.html + static assets + README + ATTRIBUTION',
  'Web 应用单文件导出：内联全部 CSS / JS，无远程依赖': 'Web app single-file export: all CSS / JS inlined, no remote dependencies',
  '导出的 PWA / 静态包内已包含 README 与 ATTRIBUTION': 'Exported PWA / static bundles include README and ATTRIBUTION',
  '应用分类': 'App family',
  '能力': 'Capabilities',
  '纯前端程序化生成，无远程请求': 'Pure front-end procedural runtime, no remote requests',
  '浏览器内程序化原创（CC0-1.0）· 不使用外部素材': 'Procedural originals (CC0-1.0) generated in the browser · no external assets',
  '单文件 HTML · PWA 安装套件 ZIP · 静态站点包 ZIP': 'Single-file HTML · PWA install kit ZIP · static site bundle ZIP',
  '页面端内联样式与脚本，无远程字体 / 图片 / 音频请求': 'Inline styles and scripts with no remote font, image or audio requests',
};

for (const [zh, en] of Object.entries(UI_ZH_EN)) EXACT.set(zh, en);
for (const [zh, en] of Object.entries(CATALOG_EXTRA_ZH_EN)) EXACT.set(zh, en);

/** 主程序注册 catalog 自带的英文字段（titleEn / taglineEn / summaryEn / option labelEn ...）。 */
export function registerTranslation(zh: string | null | undefined, en: string | null | undefined): void {
  if (!zh || !en || zh === en) return;
  if (hasCjk(zh)) EXACT.set(zh.trim(), en.trim());
}

/** 动态字符串翻译规则（顺序匹配，首个命中生效）。 */
const REGEX_RULES: Array<[RegExp, string]> = [
  [/^(\d+) \/ (\d+) 个模板$/, '$1 / $2 templates'],
  [/^(\d+) 个模板$/, '$1 templates'],
  [/^(\d+) 项$/, '$1 options'],
  [/^(.+) 项$/, '$1 options'],
  [/^更新于 (.+)$/, 'Updated $1'],
  [/^已更新 (.+) · (.+)$/, 'Updated $1 · $2'],
  [/^3D 旗舰已载入 (.+)$/, '3D flagship ready $1'],
  [/^预览失败：(.+)$/, 'Preview failed: $1'],
  [/^生成预览 · (.+)$/, 'Build preview · $1'],
  [/^预览失败 · (.+)$/, 'Preview failed · $1'],
  [/^导出(.+) · (.+)$/, 'Export $1 · $2'],
  [/^导出失败 · (.+)$/, 'Export failed · $1'],
  [/^导出失败：(.+)$/, 'Export failed: $1'],
  [/^已导出 (.+)$/, 'Exported $1'],
  [/^已导出 (.+)（(.+)）$/, 'Exported $1 ($2)'],
  [/^选择模板 · (.+)$/, 'Select template · $1'],
  [/^素材 · (.+)$/, 'Asset · $1'],
  [/^已下载署名文本 (.+)$/, 'Downloaded attribution $1'],
  [/^(.+) · 默认配置已载入$/, '$1 · default configuration loaded'],
  [/^游戏名称最多 (\d+) 个字$/, 'Game name can be at most $1 characters'],
  [/^应用名称最多 (\d+) 个字$/, 'App name can be at most $1 characters'],
  [/^游戏名称不能为空$/, 'Game name is required'],
  [/^应用名称不能为空$/, 'App name is required'],
  [/^游戏名称不能包含控制字符$/, 'Game name cannot contain control characters'],
  [/^应用名称不能包含控制字符$/, 'App name cannot contain control characters'],
  [/^标语最多 (\d+) 个字$/, 'Tagline can be at most $1 characters'],
  [/^副标题最多 (\d+) 个字$/, 'Subtitle can be at most $1 characters'],
  [/^简介最多 (\d+) 个字$/, 'Description can be at most $1 characters'],
  [/^(.+) 个字$/, '$1 characters'],
  [/^(.+) 字$/, '$1 characters'],
  [/^未知主题：(.+)$/, 'Unknown theme: $1'],
  [/^未知的 Web 应用模板：(.+)$/, 'Unknown web app template: $1'],
  [/^(.+) 需在 (.+)–(.+) 之间$/, '$1 must be between $2 and $3'],
  [/^(.+) 必须是数字$/, '$1 must be a number'],
  [/^(.+) 必须是开 \/ 关布尔值$/, '$1 must be a boolean value'],
  [/^(.+) 必须是文本$/, '$1 must be text'],
  [/^(.+) 最多 (\d+) 个字$/, '$1 can have at most $2 characters'],
  [/^未知皮肤：(.+)$/, 'Unknown skin: $1'],
  [/^未知素材档位：(.+)$/, 'Unknown asset tier: $1'],
  [/^(.+) 取值不合法：(.+)$/, '$1 has an invalid value: $2'],
  [/^工具 (.+)$/, 'Tool $1'],
  [/^模型 (.+)$/, 'Model $1'],
  [/^耗时 (.+)$/, 'Duration $1'],
  [/^许可 (.+)$/, 'License $1'],
  [/^证据：(.+)$/, 'Evidence: $1'],
  [/^提示词 \/ 描述（(.+) 字）$/, 'Prompt / description ($1 chars)'],
  [/^产物 (.+) 件$/, 'Outputs: $1'],
  [/^(\d+) 个已验证节点$/, '$1 verified nodes'],
  [/^(\d+) 个未验证节点$/, '$1 unverified nodes'],
  [/^(\d+) 个缺失节点$/, '$1 missing nodes'],
  [/^(\d+) 个事件$/, '$1 events'],
  [/^(\d+) 条$/, '$1 items'],
  [/^(\d+) 个$/, '$1 items'],
  [/^(\d+) 项 · 通过 (\d+) · 失败 (\d+) · 未回放 (\d+)$/, '$1 gates · $2 passed · $3 failed · $4 not replayed'],
  [/^(\d+) 个 · 按阶段排序$/, '$1 nodes · ordered by stage'],
  [/^(\d+) 个事实源$/, '$1 sources'],
  [/^(\d+) 件素材$/, '$1 assets'],
  [/^(\d+) 件素材已独立成库：图片 (.+)$/, '$1 assets in a standalone library: images $2'],
  [/^节点 (\d+) 个（verified (\d+) · unverified (\d+) · missing (\d+)）· 门禁 (\d+) 项，通过 (\d+)(?: \/ 失败 (\d+))? · 未验证声明 (\d+) 条$/,
    'Nodes: $1 (verified $2 · unverified $3 · missing $4) · Gates: $5, passed $6$7 · Unverified statements: $8'.replace('$7', '')],
  [/^查看完整制作档案（(\d+) 节点）$/, 'Open full production record ($1 nodes)'],
  [/^在素材工坊查看 (\d+) 件素材$/, 'View $1 assets in Asset Forge'],
  [/^(\d+) 件素材$/, '$1 assets'],
  [/^(\d+) 个上游模型全部零附加条件（无营收门槛 \/ 欧美可用 \/ 无输出限制）；已排除 (\d+) 个模型：(.+)。$/,
    '$1 upstream models, all zero-conditions (no revenue threshold / available in US & EU / no output restrictions); $2 models excluded: $3.'],
  [/^上游 (\d+) 个模型全部零附加条件（无营收门槛 \/ 欧美可用 \/ 无输出限制）；已排除 (\d+) 个模型：(.+)。$/,
    '$1 upstream models, all zero-conditions (no revenue threshold / available in US & EU / no output restrictions); $2 models excluded: $3.'],
  [/^全部模板（(\d+) 个）$/, 'All templates ($1)'],
  [/^(.+)（(\d+)）$/, '$1 ($2)'],
  [/^(\d+) 件 \/ (.+)$/, '$1 assets / $2'],
  [/^CC BY 4\.0 (\d+) 件 · CC0 1\.0 (\d+) 件$/, 'CC BY 4.0: $1 assets · CC0 1.0: $2 assets'],
  [/^显示更多（还有 (.+) 件）$/, 'Show more ($1 remaining)'],
  [/^(.+) 件素材$/, '$1 assets'],
  [/^(.+) \/ (.+) 件素材$/, '$1 / $2 assets'],
  [/^大小 \/ 校验：(\d+) 字节 · sha256 (.+)$/, 'Size / checksum: $1 bytes · sha256 $2'],
  [/^原始文件：(.+)$/, 'Original file: $1'],
  [/^许可链接：(.+)$/, 'License URL: $1'],
  [/^素材：(.+)（(.+) · (.+)）$/, 'Asset: $1 ($2 · $3)'],
  [/^2D 循环母带（派生）：(.+)$/, '2D loop master (derived): $1'],
  [/^母带大小 \/ 校验：(\d+) 字节 · sha256 (.+)$/, 'Master size / checksum: $1 bytes · sha256 $2'],
  [/^(\d+) 字节 · (.+)$/, '$1 bytes · $2'],
  [/^素材目录生成时间 (.+)$/, 'Catalog generated at $1'],
  [/^(.+) · 读取中…$/, '$1 · loading…'],
  [/^(.+) · 切换中…$/, '$1 · switching…'],
  [/^(\d+) 个事件$/, '$1 events'],
  [/^(.+) 个模板$/, '$1 templates'],
];

/** 目录 + 素材字段的兜底词条（各种类型 / 许可 / 来源）。 */
const ASSET_FALLBACK: Record<string, string> = {
  '图片': 'Images',
  '3D 模型': '3D models',
  '音乐与音效': 'Music & SFX',
  '片头 / 片尾 / 转场视频': 'Intro / outro / transition videos',
  '贴图': 'Texture',
  '图标': 'Icon',
  '启动屏': 'Splash',
  '音效': 'SFX',
  '背景音乐': 'Background music',
  '2D 主视觉': '2D key art',
  'AI 生成 · Z-Image-Turbo': 'AI generated · Z-Image-Turbo',
  '可免费商用、可改编、可再分发；必须署名 SpecForge Contributors、保留许可链接与来源、注明是否改动。':
    'Free for commercial use, adaptation and redistribution. You must credit SpecForge Contributors, keep the license link and source, and indicate any changes.',
  '作者放弃著作权，公有领域贡献；可免费商用，无需署名（欢迎自愿署名）。':
    'Dedicated to the public domain. Free for commercial use; no attribution required (voluntary credit welcome).',
  '零附加条件': 'zero additional conditions',
  '原始尺寸': 'Original size',
};
for (const [zh, en] of Object.entries(ASSET_FALLBACK)) if (!EXACT.has(zh)) EXACT.set(zh, en);

export function hasCjk(value: string): boolean {
  return /[\u3400-\u9fff\uf900-\ufaff]/.test(value);
}

export function translateText(raw: string): string {
  if (!hasCjk(raw)) return raw;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
  if (!m) return raw;
  const lead = m[1] ?? '';
  const core = m[2] ?? '';
  const trail = m[3] ?? '';
  let out = core;
  const exact = EXACT.get(core);
  if (exact !== undefined) out = exact;
  else {
    for (const [re, repl] of REGEX_RULES) {
      if (re.test(core)) {
        out = core.replace(re, repl);
        break;
      }
    }
  }
  if (out === core) return raw;
  return lead + out + trail;
}

function translateAttr(el: Element, name: string): void {
  if (!el.hasAttribute(name)) return;
  const raw = el.getAttribute(name);
  if (!raw || !hasCjk(raw)) return;
  const out = translateText(raw);
  if (out !== raw) el.setAttribute(name, out);
}

/** 对一个子树应用双语翻译（en 模式才生效）。 */
export function applyI18n(root: ParentNode = document.body): void {
  if (!isEn()) return;
  const start = root instanceof Element ? root : document.body;
  if (start instanceof Element && start.closest('textarea, script, style, noscript, [data-no-i18n]')) return;
  // 文本节点
  const walker = document.createTreeWalker(start, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const p = node.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      if (p.closest('textarea, script, style, noscript, [data-no-i18n]')) return NodeFilter.FILTER_REJECT;
      const txt = node.nodeValue ?? '';
      return hasCjk(txt) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  let node: Node | null = walker.nextNode();
  const nodes: Text[] = [];
  while (node) {
    nodes.push(node as Text);
    node = walker.nextNode();
  }
  for (const tn of nodes) {
    const raw = tn.nodeValue ?? '';
    const out = translateText(raw);
    if (out !== raw) tn.nodeValue = out;
  }
  // 属性
  const els = start instanceof Element ? [start, ...start.querySelectorAll('*')] : [...(start as Document).querySelectorAll('*')];
  for (const el of els) {
    if (el.closest('textarea, script, style, noscript, [data-no-i18n]')) continue;
    translateAttr(el, 'placeholder');
    translateAttr(el, 'title');
    translateAttr(el, 'aria-label');
    translateAttr(el, 'alt');
  }
  // 英文模式下若 2D 选项没有英文帮助/备注，直接隐藏对应小字，避免中英混排
  for (const el of document.querySelectorAll<HTMLElement>('.opt-help, .asset-tier-note, .af-note')) {
    if (el.dataset.enNote === '1') continue;
    if (hasCjk(el.textContent ?? '') && !el.closest('[data-keep-cjk]')) {
      if (el.classList.contains('af-note')) el.dataset.keepCjk = '1';
      else el.style.display = 'none';
    }
  }
}

let observer: MutationObserver | null = null;
let scheduled = false;

/** 启动 DOM 翻译观察器：所有动态渲染（textContent / innerHTML）都会自动重译。 */
export function startI18nObserver(): void {
  if (!isEn() || observer) return;
  observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      applyI18n(document.body);
    });
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['placeholder', 'title', 'aria-label', 'alt'],
  });
  applyI18n(document.body);
}

/** 英文模式下生成素材的英文署名（逐字数据字段在英文界面下本地化）。 */
export function localizeAttribution(raw: string): string {
  if (!isEn()) return raw;
  // 把素材档案里的中文署名转成英文模板；保留作者、许可链接、模型名与 ID
  let out = raw
    .replace(/^「(.+?)」© SpecForge Contributors · CC BY 4\.0（(.+?)）· 来源：SpecForge 素材工坊（(.+?)）· 未改动 · 上游模型 (.+)$/,
      '“$1” © SpecForge Contributors · CC BY 4.0 ($2) · Source: SpecForge Asset Forge ($3) · Unmodified · Upstream models: $4')
    .replace(/^「(.+?)」© SpecForge Contributors · CC BY 4\.0（(.+?)）· 来源：SpecForge 素材工坊（(.+?)）· 未改动 · 原创 Blender 脚本建模，无外部生成模型$/,
      '“$1” © SpecForge Contributors · CC BY 4.0 ($2) · Source: SpecForge Asset Forge ($3) · Unmodified · Original Blender script modeling, no external generative model')
    .replace(/^「(.+?)」© SpecForge Contributors · CC0 1\.0（(.+?)）· 来源：SpecForge 素材工坊（(.+?)）· 未改动 · 纯程序化原创合成，无外部模型$/,
      '“$1” © SpecForge Contributors · CC0 1.0 ($2) · Source: SpecForge Asset Forge ($3) · Unmodified · Pure procedural original synthesis, no external model')
    .replace(/^「(.+?)」© SpecForge Contributors · CC BY 4\.0（(.+?)）· 来源：SpecForge 素材工坊（(.+?)）· 未改动 · CC BY 4\.0（(.+?)）· (.+)$/,
      '“$1” © SpecForge Contributors · CC BY 4.0 ($2) · Source: SpecForge Asset Forge ($3) · Unmodified · CC BY 4.0 ($4) · $5');
  if (EXACT.has(out)) out = EXACT.get(out)!;
  return out.replace(/（/g, ' (').replace(/）/g, ')').replace(/· 来源：/g, '· Source: ').replace(/· 未改动 · /g, '· Unmodified · ').replace(/上游模型 /g, 'Upstream models: ');
}
