// Studio 导出内核懒加载入口：单文件 / zip 组装、白标文本与体积档位只在点击「导出」时才需要，
// 单独作为子路径 chunk 加载，避免把导出代码（whitelabel / export / zip）打进入口首屏包（首屏 JS gzip 预算 ≤64KB）。
export {
  EXPORT_LIMITS,
  STUDIO_SELECTED_INTRO_PATH,
  STUDIO_SELECTED_OUTRO_PATH,
  STUDIO_SELECTED_TRANSITION_PATH,
  STUDIO_SELECTED_THEME_TEXTURE_PATH,
  STUDIO_SELECTED_MODEL_PREVIEW_PATH,
  STUDIO_SELECTED_MODEL_PATH,
  buildSingleHtmlFromBundle,
  buildZipExport,
  injectAppearanceLayers,
  injectIntroLayer,
  injectOutroLayer,
  injectTransitionLayer,
  injectThemeLayer,
  injectModelBadge,
  sizeTier,
} from './export.js';
