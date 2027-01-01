import { defineConfig } from 'vitest/config';

// 根仓只跑「统一层」的测试（packages/* 与 apps/*）；engines 下两套引擎各自用 vitest 跑自己的 1800 / 840 个用例。
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
    environment: 'node',
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
