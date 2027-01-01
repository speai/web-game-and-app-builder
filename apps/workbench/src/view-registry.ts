/**
 * 统一工作台视图注册表（开放扩展面）。
 * 核心视图：工作台（逐项配置 + 实时预览 + 导出）、素材工坊（独立素材库浏览 / 下载 / 署名）。
 * 后续新增产线（如「拼搭画布」「视频工坊」「音乐工坊」「应用搭建器」）时在此追加视图定义，
 * 并在 main.ts 的 renderView 分派处挂载对应模块；引擎能力仍通过 EngineAdapter 契约接入。
 */
export type WorkbenchViewId = 'workbench' | 'assets' | (string & {});

export interface WorkbenchViewDef {
  id: WorkbenchViewId;
  /** 顶栏标签文案 */
  label: string;
  /** 视图承载内容：creator=按引擎配置并产出；library=跨引擎素材 / 资源库；canvas=后续图像化拼搭 */
  kind: 'creator' | 'library' | 'canvas';
  /** 是否在标签后显示素材总数徽标（id=mode-assets-count） */
  badge?: 'assets';
  /** 默认是否可见（false 时仅在满足条件 / 后续版本启用） */
  enabled: boolean;
}

export const WORKBENCH_VIEWS: readonly WorkbenchViewDef[] = [
  { id: 'workbench', label: '工作台', kind: 'creator', enabled: true },
  { id: 'assets', label: '素材工坊', kind: 'library', badge: 'assets', enabled: true },
];

export function enabledViews(): WorkbenchViewDef[] {
  return WORKBENCH_VIEWS.filter((v) => v.enabled);
}

export function viewById(id: WorkbenchViewId): WorkbenchViewDef | undefined {
  return WORKBENCH_VIEWS.find((v) => v.id === id);
}
