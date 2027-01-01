/**
 * SpecForge 引擎适配层契约（与具体 UI / 引擎实现无关）。
 *
 * 设计目标：
 * - 工作台、GameSpec、素材工坊等上层只依赖这里的 EngineConfig / PreviewSpec / ExportResult，
 *   不直接 import 2D 或 3D 引擎的内部模块；
 * - 后续扩展到非游戏产线时，新增一个 adapter 即可复用同一套界面与导出管线；
 * - 适配器本身不碰 DOM（PWA 图标渲染等浏览器能力通过参数注入），可在 Node 单测里直接跑。
 */

/** 核心内置引擎 ID；EngineId 开放为任意字符串，供后续非游戏产线注册新 adapter。 */
export type CoreEngineId = '2d' | '3d' | 'web';
export type EngineId = string;

/** 应用工坊一级分类：游戏是一种应用，其余为非游戏应用。 */
export type AppKind = 'game' | 'app';
/** 应用家族：game 仅用于游戏；其余 10 类用于 Web 应用（工具 / 学习 / 活动与营销 / 展示 / 创意生活 / 数据 / 生成器 + 奇趣互动 / 生活仪式 / 模拟沙盘）。 */
export type AppFamily =
  | 'game'
  | 'tool'
  | 'learning'
  | 'marketing'
  | 'showcase'
  | 'creative'
  | 'data'
  | 'generator'
  | 'play'
  | 'ritual'
  | 'sim';

/** 跨引擎配置值：Web 应用新增列表 / 多选后允许 string[]。 */
export type OptionValue = string | number | boolean | string[];
export type WebOptionKind =
  | 'choice'
  | 'toggle'
  | 'number'
  | 'text'
  | 'textarea'
  | 'range'
  | 'color'
  | 'date'
  | 'list'
  | 'time'
  | 'url'
  | 'select-multi';

export interface CatalogChoice {
  value: string;
  label: string;
  labelEn?: string;
  note?: string;
}

export interface CatalogOption {
  key: string;
  kind: WebOptionKind;
  label: string;
  labelEn?: string;
  help?: string;
  helpEn?: string;
  default: OptionValue;
  /** 英文模式的默认值（缺省回落 default；文本/列表类避免英文界面残留中文） */
  defaultEn?: OptionValue;
  choices?: CatalogChoice[];
  /** number / range：范围 / 步长 / 单位（unit 为中文，unitEn 为英文） */
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  unitEn?: string;
  /** text / textarea：最大长度；list：最多条目数 */
  maxLength?: number;
  maxItems?: number;
}

export interface CatalogArtGlyph {
  kind: 'glyph';
  glyph: string;
  toneA: string;
  toneB: string;
}

export interface CatalogArtImage {
  kind: 'image';
  icon: string;
  shot: string;
}

export interface CatalogEntry {
  id: string;
  engine: EngineId;
  slug: string;
  order: number;
  /** 一级分类：游戏 / 应用（旧目录缺省时按 engine 推断：2d/3d → game，其余 → app）。 */
  appKind?: AppKind;
  /** 应用家族；游戏为 game，Web 应用为 10 类非游戏家族。 */
  appFamily?: AppFamily;
  /** 奇趣实验室属性：奇想 / 巧用、难度、招牌、季、带走物。 */
  curioType?: 'whimsy' | 'clever';
  difficulty?: 'S' | 'A' | 'B';
  flagship?: boolean;
  season?: 1 | 2 | 3 | 4;
  takeaway?: string;
  takeawayEn?: string;
  /** 应用能力声明（仅 Web 应用使用），如 offline / pwa / audio / storage / share-link / image-export / csv-export。 */
  capabilities?: string[];
  title: string;
  titleEn?: string;
  tagline: string;
  taglineEn?: string;
  summary: string;
  summaryEn?: string;
  category: { id: string; label: string; labelEn?: string };
  tags?: string[];
  sourceDir: string;
  /** 2D：runtimes 相对路径；3D 为 null */
  runtime?: string | null;
  /** 2D：示例 HTML 路径；3D 为 null */
  example?: string | null;
  art: CatalogArtGlyph | CatalogArtImage;
  options: CatalogOption[];
  optionCount: number;
  /** 3D 专属 */
  modes?: Array<{ id: string; label: string; labelEn?: string }>;
  previewMode?: string;
  defaults?: { theme: string; stylePack: string; accent: string; brand: { name: string; subtitle: string } };
  webZipMb?: number;
  license?: { code: string; assets: string; assetsEn?: string; models: string[] };
  engineMeta?: Record<string, unknown>;
}

export interface CatalogFile {
  schemaVersion: number;
  name: string;
  generatedAt: string;
  generatedBy: string;
  counts: {
    total: number;
    byEngine: Record<EngineId, number>;
    byCategory: Record<string, Record<string, number>>;
    /** 一级分类计数：game = 2d + 3d，app = 非游戏应用 */
    byKind?: Record<string, number>;
    /** 应用家族计数（含 game） */
    byFamily?: Record<string, number>;
    /** 按 runtime 计数（与 byEngine 一致，语义更贴应用工坊） */
    byRuntime?: Record<EngineId, number>;
  };
  engines: Record<EngineId, Record<string, unknown>>;
  entries: CatalogEntry[];
}

/** 工作台统一配置（跨引擎）。引擎原生配置由适配器转换。 */
/** 2D 素材档位：rich = L0 主视觉 + L2 底纹 + L1 循环 BGM；standard = L0 主视觉 + L1 循环 BGM；light = 256px 主视觉；none = 纯程序化。 */
export type AssetMode2d = 'standard' | 'rich' | 'light' | 'none';

export interface EngineConfig {
  engine: EngineId;
  slug: string;
  /** 品牌 / 游戏名称（2D brand.name / 3D brand.name） */
  name: string;
  /** 2D brand.tagline / 3D brand.subtitle */
  tagline: string;
  /** 2D brand.description（3D 无此字段，留空） */
  description?: string;
  /** 2D 皮肤 id / 3D 主题 key */
  theme: string;
  /** 3D accent（#rrggbb）；2D 暂用皮肤自带主色，不传 */
  accent?: string;
  /** 3D 调色预设；2D 无 */
  stylePack?: string;
  /** 玩法选项：2D 全部为字符串取值；3D 可能是 string / number / boolean；Web 另含 string[]（list / select-multi） */
  options: Record<string, OptionValue>;
  /** 2D 素材档位（3D 无；缺省按 standard 处理，旧配置兼容） */
  assetMode?: AssetMode2d;
  /** 导出语言（2D 会写入 html lang / manifest lang；缺省按中文兼容） */
  lang?: 'zh' | 'en';
}

export interface ConfigIssue {
  path: string;
  message: string;
}

export interface ValidateResult {
  ok: boolean;
  errors: ConfigIssue[];
  warnings: ConfigIssue[];
}

export type PreviewSpec =
  | { kind: 'srcdoc'; html: string; note?: string }
  | { kind: 'url'; url: string; note?: string };

export type ExportForm = 'single' | 'pwa' | 'static';

export interface ExportFormatInfo {
  form: ExportForm;
  label: string;
  ext: string;
}

export interface ExportFile {
  filename: string;
  bytes: Uint8Array;
  mime: string;
}

export type SizeTier = 'ok' | 'warn' | 'fail' | 'n/a';

export interface ExportResult {
  files: ExportFile[];
  totalBytes: number;
  tier: SizeTier;
  /** 预算口径说明（如「单文件 soft 15 / hard 20 MB」） */
  budgetNote?: string;
  notes?: string[];
}

export interface LicenseInfo {
  code: string;
  assets: string;
  models: string[];
}

/* ---------------------------------------------------------------------------
 * 制作档案（GameSpec）· 阶段 C
 * 契约与 schemas/pipeline.schema.json 对齐；数据由 scripts/build-gamespec.mjs 从仓库事实生成。
 * ------------------------------------------------------------------------- */

export type GameSpecStage =
  | 'brief'
  | 'spec'
  | 'kernel'
  | 'model'
  | 'texture'
  | 'audio'
  | 'video'
  | 'assembly'
  | 'adapt'
  | 'export'
  | 'gate'
  | 'doc';

export type GameSpecNodeStatus = 'verified' | 'unverified' | 'missing';

export interface GameSpecFileRef {
  path: string;
  bytes: number;
  sha256?: string;
  label?: string;
  note?: string;
  noteEn?: string;
}

export interface GameSpecNode {
  id: string;
  stage: GameSpecStage;
  title: string;
  titleEn?: string;
  tool: string | null;
  toolEn?: string | null;
  model: string | null;
  prompt: string | null;
  promptEn?: string | null;
  seed: number | string | null;
  inputs?: string[];
  outputs: GameSpecFileRef[];
  durationMs: number | null;
  status: GameSpecNodeStatus;
  license: string | null;
  licenseEn?: string | null;
  note: string | null;
  noteEn?: string | null;
  evidence: string[];
}

export interface GameSpecGate {
  id: string;
  name: string;
  nameEn?: string;
  kind: 'unit' | 'probe' | 'budget' | 'e2e' | 'audit' | 'example' | 'manual' | string;
  status: 'pass' | 'fail' | 'unknown' | 'missing';
  detail: string;
  detailEn?: string;
  date?: string;
  evidence: string;
}

export interface GameSpecModel {
  token: string;
  name: string;
  license: string;
  decision: 'approved' | 'rejected' | 'unverified';
  commercialUse?: string;
  outputTerms?: string;
  source?: string;
}

export interface GameSpec {
  schemaVersion: string;
  id: string;
  engine: EngineId;
  slug: string;
  title: string;
  titleEn?: string;
  category: { id: string; label: string; labelEn?: string };
  version: string;
  engineVersion: string;
  generatedAt: string;
  generatedBy: string;
  summary: string;
  summaryEn?: string;
  /** 当所有说明性字段（节点 / 门禁 / 来源 / 未验证声明）都已提供英文时置 true，英文界面可省略“归档保留原文”提示。 */
  localizedEn?: boolean;
  stats: {
    nodes: number;
    verified: number;
    unverified: number;
    missing: number;
    gates: number;
    gatesPassed: number;
    gatesFailed: number;
    assets: number;
    assetsBytes: number;
  };
  licenseSummary: { code: string; assets: string; assetsEn?: string; models: GameSpecModel[]; outbound: string; outboundEn?: string };
  nodes: GameSpecNode[];
  gates: GameSpecGate[];
  unverified: string[];
  unverifiedEn?: string[];
  sources: Array<{ path: string; role: string; note?: string; noteEn?: string }>;
}

/* ---------------------------------------------------------------------------
 * 素材独立库（Asset Forge）· 阶段 D
 * 契约与 schemas/asset-catalog.schema.json 对齐；数据由 scripts/build-assetforge.mjs 生成。
 * ------------------------------------------------------------------------- */

export type AssetKind = 'image' | 'model' | 'audio' | 'video';
export type AssetType = 'keyart' | 'texture' | 'icon' | 'splash' | 'model' | 'sfx' | 'bgm' | 'video';

export interface AssetModelRef {
  token: string;
  name: string;
  license: string;
}

export interface AssetRecord {
  id: string;
  sourceId: string;
  engine: EngineId | string;
  app: string;
  appTitle: string;
  kind: AssetKind;
  type: AssetType;
  kindLabel: string;
  typeLabel: string;
  title: string;
  file: string;
  url: string;
  bytes: number;
  sha256: string;
  license: 'CC-BY-4.0' | 'CC0-1.0';
  licenseUrl: string;
  upstreamLicense: string;
  origin: 'ai' | 'blender' | 'procedural';
  originLabel: string;
  tool: string;
  model: string | null;
  aiModels: AssetModelRef[];
  workflow: string | null;
  prompt: string | null;
  seed: number | null;
  createdAt: string | null;
  note: string;
  attribution: string;
  tags: string[];
  usedBy: string[];
  /** 2D 专属无缝循环母带（派生层，仅 2D 运行时使用；原文件 / bytes / url 保持不变）。 */
  loop2d?: {
    file: string;
    url: string;
    bytes: number;
    sha256: string;
    durationSec: number;
    bitRate: number;
    sampleRate: number;
    channels: number;
    trimStartSec: number;
    trimEndSec: number;
    crossfadeSec: number;
    method: string;
    license: 'CC-BY-4.0';
    sourceSha256: string;
    attributionNote: string;
  };
}

export interface AssetCatalog {
  schemaVersion: string;
  name: string;
  generatedAt: string;
  generatedBy: string;
  policy: {
    upstream: string;
    outbound: string;
    attribution: string;
    excludedModels: Array<{ token: string; name: string; license: string; decision: string; reason: string }>;
  };
  counts: {
    total: number;
    published: number;
    excluded: number;
    bytes: number;
    byKind: Record<string, number>;
    byType: Record<string, number>;
    byLicense: Record<string, number>;
    byOrigin: Record<string, number>;
    byApp: Record<string, number>;
  };
  kinds: Array<{ id: AssetKind; label: string }>;
  types: Array<{ id: AssetType; kind: AssetKind; label: string }>;
  licenses: Record<'CC-BY-4.0' | 'CC0-1.0', { id: string; label: string; url: string; summary: string; requiresAttribution: boolean }>;
  upstreamModels: Array<{
    token: string;
    name: string;
    role: string;
    license: string;
    decision: string;
    commercialUse: string;
    outputTerms: string;
    source: string;
    sourceUrl: string;
    verifiedOn: string;
    usedByAssets: number;
    usedByKinds: string[];
  }>;
  apps: Record<string, { slug: string; engine: string; title: string; category: string; assets: number; bytes: number }>;
  assets: AssetRecord[];
}

/** 资源来源抽象：浏览器 fetch；Node 单测直接读磁盘。 */
export interface AssetSource {
  fetchBytes(url: string): Promise<Uint8Array>;
  fetchText(url: string): Promise<string>;
}

/** 2D PWA 图标渲染（浏览器里是 canvas → PNG，单测可注入假实现）。 */
export interface PwaIconRenderer {
  render(glyph: string, look: { accent: string; ink: string }, size: number): Promise<Uint8Array>;
}

export interface PreviewOptions {
  /** 用于强制刷新 iframe（3D 预览靠 URL 上的 stamp 触发重载） */
  stamp?: number;
}

export interface EngineAdapter {
  readonly id: EngineId;
  readonly label: string;
  listTemplates(): CatalogEntry[];
  getTemplate(entryId: string): CatalogEntry | undefined;
  getDefaultConfig(entry: CatalogEntry): EngineConfig;
  validateConfig(entry: CatalogEntry, config: EngineConfig): ValidateResult;
  buildPreview(entry: CatalogEntry, config: EngineConfig, src: AssetSource, opts?: PreviewOptions): Promise<PreviewSpec>;
  exportFormats(entry: CatalogEntry): ExportFormatInfo[];
  exportSingle(entry: CatalogEntry, config: EngineConfig, src: AssetSource): Promise<ExportResult>;
  exportZip(entry: CatalogEntry, config: EngineConfig, src: AssetSource, form: 'pwa' | 'static', icons?: PwaIconRenderer): Promise<ExportResult>;
  getLicenseInfo(entry: CatalogEntry): LicenseInfo;
  /** 读取该模板的制作档案（GameSpec，含节点 / 门禁 / 未验证边界）；档案缺失时返回 null。 */
  getPipeline(entry: CatalogEntry, src: AssetSource): Promise<GameSpec | null>;
}
