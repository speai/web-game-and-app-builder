import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 4277 },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});