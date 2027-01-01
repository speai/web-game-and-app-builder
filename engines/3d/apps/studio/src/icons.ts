// 本地上传图标 → 生成 PWA 所需 4 张 PNG（192 / 512 / maskable-512 / apple-touch 180）。
// 全程 Canvas，不上传。限制：图片 ≤ 200 KB（与 docs/01 §7 约定一致）。

import type { IconOverride } from '@games3d/studio-core';

export const MAX_ICON_UPLOAD_BYTES = 200 * 1024;

export interface GeneratedIcon {
  key: keyof IconOverride;
  label: string;
  size: number;
  bytes: number;
  url: string;
  data: Uint8Array;
}

export interface IconBuildResult {
  icons: IconOverride;
  items: GeneratedIcon[];
  source: { name: string; bytes: number; type: string; width: number; height: number };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('无法解码这张图片，请换一张 PNG / JPG / WebP / SVG'));
    };
    img.src = url;
  });
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number): void {
  const iw = img.naturalWidth || img.width || 512;
  const ih = img.naturalHeight || img.height || 512;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, dx, dy, dw, dh);
}

async function canvasToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  if (!blob) throw new Error('浏览器无法编码 PNG');
  return new Uint8Array(await blob.arrayBuffer());
}

export async function buildIconsFromFile(file: File, backgroundHex: string): Promise<IconBuildResult> {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件（PNG / JPG / WebP / SVG）');
  if (file.size > MAX_ICON_UPLOAD_BYTES) {
    throw new Error(`图标源文件 ${(file.size / 1024).toFixed(0)} KB，超过 200 KB 上限；请先压缩后再上传`);
  }
  const img = await loadImage(file);
  const iw = img.naturalWidth || img.width || 512;
  const ih = img.naturalHeight || img.height || 512;
  const defs: Array<{ key: keyof IconOverride; label: string; size: number; maskable: boolean }> = [
    { key: 'icons/icon-192.png', label: '主图标 192', size: 192, maskable: false },
    { key: 'icons/icon-512.png', label: '主图标 512', size: 512, maskable: false },
    { key: 'icons/icon-maskable-512.png', label: 'Maskable 512', size: 512, maskable: true },
    { key: 'icons/apple-touch-icon.png', label: 'Apple Touch 180', size: 180, maskable: false },
  ];
  const items: GeneratedIcon[] = [];
  for (const def of defs) {
    const canvas = document.createElement('canvas');
    canvas.width = def.size;
    canvas.height = def.size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D 不可用');
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = backgroundHex;
    ctx.fillRect(0, 0, def.size, def.size);
    if (def.maskable) {
      // Android maskable：内容缩进到中心 80% 安全区，外圈由主题背景色填满
      const inset = Math.round(def.size * 0.1);
      const box = def.size - inset * 2;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(inset, inset, box, box, Math.round(box * 0.22));
      ctx.clip();
      drawCover(ctx, img, inset, inset, box, box);
      ctx.restore();
    } else {
      drawCover(ctx, img, 0, 0, def.size, def.size);
    }
    const data = await canvasToPng(canvas);
    const blob = new Blob([data as unknown as BlobPart], { type: 'image/png' });
    items.push({ key: def.key, label: def.label, size: def.size, bytes: data.length, url: URL.createObjectURL(blob), data });
  }
  const icons: IconOverride = {};
  for (const it of items) icons[it.key] = it.data;
  return { icons, items, source: { name: file.name, bytes: file.size, type: file.type, width: iw, height: ih } };
}

export function revokeIconUrls(items: readonly GeneratedIcon[] | null): void {
  if (!items) return;
  for (const it of items) {
    try {
      URL.revokeObjectURL(it.url);
    } catch {
      /* ignore */
    }
  }
}