/**
 * Node 侧：把 /forge-assets/... URL 解析成磁盘文件（开发服务器中间件与 Node 测试源共用）。
 * 只暴露白名单目录，并拦截路径穿越。
 */
import path from 'node:path';
import { ASSET_PREFIX } from './asset-urls';

const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;

export function resolveAssetFile(repoRoot: string, urlPath: string): string | null {
  let clean = urlPath.split('?')[0]!.split('#')[0]!;
  try {
    clean = decodeURIComponent(clean);
  } catch {
    return null;
  }
  const prefix = `${ASSET_PREFIX}/`;
  if (!clean.startsWith(prefix)) return null;
  const parts = clean.slice(prefix.length).split('/').filter(Boolean);
  if (parts.length === 0 || parts.some((p) => p === '.' || p === '..' || p.includes('\\'))) return null;

  const engines = path.join(repoRoot, 'engines');
  let base: string;
  let rel: string[];
  if (parts[0] === '2d' && parts[1] === 'runtimes' && parts.length === 3 && SAFE_SEGMENT.test(parts[2]!)) {
    base = path.join(engines, '2d', 'apps', 'studio', 'public', 'runtimes');
    rel = [parts[2]!];
  } else if (parts[0] === '3d' && parts[1] === 'games' && parts.length >= 4 && SAFE_SEGMENT.test(parts[2]!)) {
    // games/<slug>/<rel...>：其余段允许为空（目录不允许）
    base = path.join(engines, '3d', 'apps', parts[2]!, 'dist');
    rel = parts.slice(3);
  } else if (parts[0] === '3d' && parts[1] === 'bundles' && parts.length === 4 && SAFE_SEGMENT.test(parts[2]!) && SAFE_SEGMENT.test(parts[3]!)) {
    base = path.join(engines, '3d', '.studio-bundles', parts[2]!);
    rel = [parts[3]!];
  } else if (parts[0] === '3d' && parts[1] === 'legal' && parts.length === 3 && (parts[2] === 'LICENSE' || parts[2] === 'THIRD_PARTY_NOTICES.md')) {
    base = path.join(engines, '3d');
    rel = [parts[2]!];
  } else if (parts[0] === '3d' && parts[1] === 'shots' && parts.length === 3 && SAFE_SEGMENT.test(parts[2]!)) {
    base = path.join(engines, '3d', 'apps', 'studio', 'dist', 'shots');
    rel = [parts[2]!];
  } else if (parts[0] === 'gamespec' && parts.length === 3 && (parts[1] === '2d' || parts[1] === '3d') && SAFE_SEGMENT.test(parts[2]!)) {
    // 制作档案：gamespec/<engine>/<slug>.json
    base = path.join(repoRoot, 'gamespec', parts[1]!);
    rel = [parts[2]!];
  } else if (parts[0] === 'assetforge' && parts.length === 2 && (parts[1] === 'catalog.json' || parts[1] === 'ATTRIBUTION.md')) {
    // 素材独立库总目录与署名清单
    base = path.join(repoRoot, 'assetforge');
    rel = [parts[1]!];
  } else if (parts[0] === 'assetforge' && parts[1] === 'file' && parts.length >= 5 && parts[2] === '2d' && SAFE_SEGMENT.test(parts[3]!)) {
    // 2D 素材独立库：library/2d/<app>/<rel...>（不写进 engines/2d，2D 仓 0.34.0 改动保持原样）
    base = path.join(repoRoot, 'library', '2d', parts[3]!);
    rel = parts.slice(4);
  } else if (parts[0] === 'assetforge' && parts[1] === 'file' && parts.length >= 4 && SAFE_SEGMENT.test(parts[2]!) && parts[2] !== '2d') {
    // 素材独立库文件下载：assetforge/file/<app>/<public 下的相对路径>（3D app）
    base = path.join(engines, '3d', 'apps', parts[2]!, 'public');
    rel = parts.slice(3);
  } else {
    return null;
  }

  const resolvedBase = path.resolve(base);
  const resolved = path.resolve(resolvedBase, ...rel);
  const back = path.relative(resolvedBase, resolved);
  if (back.startsWith('..') || path.isAbsolute(back)) return null;
  return resolved;
}
