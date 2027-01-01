// 奇趣实验室虚构类应用免责声明门禁：6 个虚构类应用必须在模板内同时带中文与英文固定免责声明。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FICTIONAL = ['nonsense-bureau', 'secret-base', 'cosmic-lost-found', 'human-manual', 'today-cinema', 'party-badge'];

test('虚构类 Curio 应用 100% 带中英文固定免责声明', () => {
  for (const slug of FICTIONAL) {
    const src = fs.readFileSync(path.join(ROOT, 'engines', 'web', 'src', 'templates', `${slug}.ts`), 'utf8');
    assert.match(src, /虚构/, `${slug} 缺少中文「虚构」声明`);
    assert.match(src, /仅供娱乐/, `${slug} 缺少中文「仅供娱乐」`);
    assert.match(src, /fictional/i, `${slug} 缺少英文 Fictional 声明`);
    assert.match(src, /just for fun/i, `${slug} 缺少英文 Just for fun 声明`);
  }
});
