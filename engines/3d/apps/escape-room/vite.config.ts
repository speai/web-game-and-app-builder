import { defineConfig } from 'vite';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 过场视频（片头 intro / 高清母版 intro-master / 片尾 outro / 开局转场 transition）是素材库资产，
// 位于 apps/<slug>/public/assets/video/，不是模板默认运行时负载：构建后从 dist 剔除，避免每款 app
// 的默认包无谓增大；Studio 会按需从 public 拷入素材库分发目录，导出时只带用户自选的那几条。
const LIBRARY_ONLY_VIDEOS = ['intro.mp4', 'intro-master.mp4', 'outro.mp4', 'transition.mp4'].map((name) =>
  fileURLToPath(new URL(`./dist/assets/video/${name}`, import.meta.url)),
);

// 以 app 目录为根构建：base './' 保证任意子路径部署（含 PWA zip 解压）都能加载相对资源。
export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'g3d-exclude-library-video',
      apply: 'build',
      closeBundle() {
        for (const file of LIBRARY_ONLY_VIDEOS) rmSync(file, { force: true });
      },
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5177,
  },
  preview: {
    host: '127.0.0.1',
    port: 4177,
  },
});
