// 兼容入口：元信息与运行时分层导出（工作台主包只静态引用 ./meta，运行时按需动态 import ./render）
export * from './meta';
export { renderWebApp } from './render';
