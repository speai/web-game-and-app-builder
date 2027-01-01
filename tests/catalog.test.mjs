import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog', 'catalog.json'), 'utf8'));

test('catalog 基线数量：143 = 2D 123 + 3D 20', () => {
  assert.equal(catalog.counts.total, 143);
  assert.equal(catalog.counts.byEngine['2d'], 123);
  assert.equal(catalog.counts.byEngine['3d'], 20);
  assert.equal(catalog.entries.length, 143);
  assert.equal(catalog.entries.filter((e) => e.engine === '2d').length, 123);
  assert.equal(catalog.entries.filter((e) => e.engine === '3d').length, 20);
});

test('id 唯一且格式为 engine:slug', () => {
  const ids = new Set();
  for (const e of catalog.entries) {
    assert.match(e.id, /^(2d|3d):[a-z0-9][a-z0-9-]*$/);
    assert.equal(e.id, `${e.engine}:${e.slug}`);
    assert.ok(!ids.has(e.id), `重复 id: ${e.id}`);
    ids.add(e.id);
  }
  assert.equal(ids.size, 143);
});

test('每条都能定位到真实源码目录', () => {
  for (const e of catalog.entries) {
    assert.ok(e.sourceDir, `${e.id} 缺 sourceDir`);
    assert.ok(existsSync(join(ROOT, e.sourceDir)), `${e.id} 的 sourceDir 不存在：${e.sourceDir}`);
  }
});

test('每条都有可调选项且默认值合法', () => {
  for (const e of catalog.entries) {
    assert.ok(Array.isArray(e.options) && e.options.length > 0, `${e.id} 没有 options`);
    for (const o of e.options) {
      if (o.kind === 'choice') {
        assert.ok(o.choices.some((c) => c.value === o.default), `${e.id}.${o.key} 默认值不在候选中`);
      } else if (o.kind === 'toggle') {
        assert.equal(typeof o.default, 'boolean', `${e.id}.${o.key} toggle 默认值不是布尔`);
      } else {
        assert.fail(`${e.id}.${o.key} 未知 option kind: ${o.kind}`);
      }
    }
  }
});

test('2D 条目带真实 runtime 与 example；3D 条目带真实 icon 与 shot', () => {
  for (const e of catalog.entries.filter((x) => x.engine === '2d')) {
    assert.ok(existsSync(join(ROOT, e.runtime)), `${e.id} runtime 缺失：${e.runtime}`);
    assert.ok(existsSync(join(ROOT, e.example)), `${e.id} example 缺失：${e.example}`);
    assert.equal(e.art.kind, 'glyph');
  }
  for (const e of catalog.entries.filter((x) => x.engine === '3d')) {
    assert.ok(existsSync(join(ROOT, e.art.icon)), `${e.id} icon 缺失：${e.art.icon}`);
    assert.ok(existsSync(join(ROOT, e.art.shot)), `${e.id} shot 缺失：${e.art.shot}`);
  }
});

test('catalog.json 与两个引擎的当前数据源同步（--check）', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-catalog.mjs'), '--check'], {
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});
