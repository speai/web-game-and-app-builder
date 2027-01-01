import { defineConfig } from 'vite';

// 单文件 IIFE runtime：供 Studio 导出器内联注入，不依赖外部 chunk。
export default defineConfig({
  build: {
    target: 'es2022',
    outDir: '../studio/public/runtimes',
    emptyOutDir: false,
    cssCodeSplit: false,
    sourcemap: false,
    lib: {
      entry: 'src/runtime.ts',
      name: 'GameKidsLiteracyRuntime',
      formats: ['iife'],
      fileName: () => 'kids-literacy.js',
    },
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
});