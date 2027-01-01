// 生成 0.2.0 无头冒烟用的确定性测试资产（fixtures/render/）：
//   - smoke-probe.glb：复制 0.1.0 Blender 探针导出的 GLB（真实 Blender 产物，MIT 自有资产）
//   - smoke-texture.ktx2：用 three 自带 ktx-parse 写出的未压缩 RGBA8 SRGB KTX2（64×64 程序化棋盘渐变，自有内容）
// 依赖：three（dev/运行时依赖已安装）。可重复运行，输出字节级确定。

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  KHR_DF_CHANNEL_RGBSDA_ALPHA,
  KHR_DF_CHANNEL_RGBSDA_BLUE,
  KHR_DF_CHANNEL_RGBSDA_GREEN,
  KHR_DF_CHANNEL_RGBSDA_RED,
  KHR_DF_MODEL_RGBSDA,
  KHR_DF_PRIMARIES_BT709,
  KHR_DF_TRANSFER_SRGB,
  VK_FORMAT_R8G8B8A8_SRGB,
  createDefaultContainer,
  write as writeKtx2,
} from 'three/addons/libs/ktx-parse.module.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outDir = path.join(root, 'fixtures', 'render');
mkdirSync(outDir, { recursive: true });

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

// ---------- 1) GLB：来自 0.1.0 Blender 探针 ----------
const probeGlb = path.join(root, 'docs', 'probes', '2026-12-27-blender-probe.glb');
const glbOut = path.join(outDir, 'smoke-probe.glb');
if (!existsSync(probeGlb)) {
  throw new Error(`missing Blender probe GLB: ${probeGlb} (先运行 0.1.0 的 Blender 探针或恢复该文件)`);
}
copyFileSync(probeGlb, glbOut);
const glbBytes = readFileSync(glbOut);

// ---------- 2) KTX2：未压缩 RGBA8 SRGB 64×64 棋盘渐变 ----------
const SIZE = 64;
function buildPixels(size) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / (size - 1);
      const v = y / (size - 1);
      const checker = ((x >> 3) + (y >> 3)) % 2 === 0 ? 1 : 0;
      const band = checker ? 1 : 0.78;
      const line = x % 8 === 0 || y % 8 === 0 ? 0.72 : 1;
      const r = Math.round((0.08 + 0.72 * u * band + 0.1 * v) * 255 * line);
      const g = Math.round((0.12 + 0.62 * (1 - v) * band + 0.18 * checker) * 255 * line);
      const b = Math.round((0.28 + 0.6 * (1 - u) * band + 0.12 * v) * 255);
      const i = (y * size + x) * 4;
      data[i] = Math.min(255, r);
      data[i + 1] = Math.min(255, g);
      data[i + 2] = Math.min(255, b);
      data[i + 3] = 255;
    }
  }
  return data;
}

function buildKtx2() {
  const pixels = buildPixels(SIZE);
  const container = createDefaultContainer();
  container.vkFormat = VK_FORMAT_R8G8B8A8_SRGB;
  container.typeSize = 1;
  container.pixelWidth = SIZE;
  container.pixelHeight = SIZE;
  container.pixelDepth = 0;
  container.layerCount = 0;
  container.faceCount = 1;
  container.levelCount = 1;
  container.supercompressionScheme = 0; // KHR_SUPERCOMPRESSION_NONE
  container.levels = [{ levelData: pixels, uncompressedByteLength: pixels.byteLength }];
  container.dataFormatDescriptor = [
    {
      vendorId: 0,
      descriptorType: 0,
      versionNumber: 2,
      colorModel: KHR_DF_MODEL_RGBSDA,
      colorPrimaries: KHR_DF_PRIMARIES_BT709,
      transferFunction: KHR_DF_TRANSFER_SRGB,
      flags: 0,
      texelBlockDimension: [0, 0, 0, 0],
      bytesPlane: [4, 0, 0, 0, 0, 0, 0, 0],
      samples: [
        { bitOffset: 0, bitLength: 7, channelType: KHR_DF_CHANNEL_RGBSDA_RED, samplePosition: [0, 0, 0, 0], sampleLower: 0, sampleUpper: 255 },
        { bitOffset: 8, bitLength: 7, channelType: KHR_DF_CHANNEL_RGBSDA_GREEN, samplePosition: [0, 0, 0, 0], sampleLower: 0, sampleUpper: 255 },
        { bitOffset: 16, bitLength: 7, channelType: KHR_DF_CHANNEL_RGBSDA_BLUE, samplePosition: [0, 0, 0, 0], sampleLower: 0, sampleUpper: 255 },
        { bitOffset: 24, bitLength: 7, channelType: KHR_DF_CHANNEL_RGBSDA_ALPHA, samplePosition: [0, 0, 0, 0], sampleLower: 0, sampleUpper: 255 },
      ],
    },
  ];
  const out = writeKtx2(container);
  if (!(out instanceof Uint8Array)) throw new Error('ktx-parse write() 未返回 Uint8Array');
  return out;
}

const ktxOut = path.join(outDir, 'smoke-texture.ktx2');
const ktxBytes = buildKtx2();
writeFileSync(ktxOut, ktxBytes);

// ---------- 3) 说明文件 ----------
const readme = `# fixtures/render

无头冒烟（\`npm run smoke:render\`）与 KTX2 / GLB 加载路径使用的确定性测试资产，全部为项目自有内容，无第三方版权素材。

| 文件 | 字节 | sha256 | 来源 |
| --- | ---: | --- | --- |
| \`smoke-probe.glb\` | ${glbBytes.byteLength} | \`${sha256(glbBytes)}\` | 复制自 \`docs/probes/2026-12-27-blender-probe.glb\`（Blender 5.3.1 探针场景，自有几何与材质） |
| \`smoke-texture.ktx2\` | ${ktxBytes.byteLength} | \`${sha256(ktxBytes)}\` | \`scripts/make-fixtures.mjs\` 生成：未压缩 RGBA8 SRGB 64×64 棋盘渐变 KTX2（KTX2 容器头 + DFD 由 three 的 ktx-parse 写出） |

重新生成：\`npm run fixtures\`（输出字节级确定）。
`;
writeFileSync(path.join(outDir, 'README.md'), readme);

console.log(`[fixtures] OK smoke-probe.glb=${statSync(glbOut).size}B smoke-texture.ktx2=${statSync(ktxOut).size}B -> ${path.relative(root, outDir)}`);