// 32 位 FNV-1a（与 @games3d/core 的 fnv1a32 同算法）；本包零依赖，所以内联一份仅用于指纹。
export function fnv1a32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}