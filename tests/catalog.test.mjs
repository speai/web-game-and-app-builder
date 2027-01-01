import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog', 'catalog.json'), 'utf8'));

test('catalog 基线数量：155 = 游戏 143（2D 123 + 3D 20）+ Web 应用 12', () => {
  assert.equal(catalog.counts.total, 155);
  assert.equal(catalog.counts.byEngine['2d'], 123);
  assert.equal(catalog.counts.byEngine['3d'], 20);
  assert.equal(catalog.counts.byEngine.web, 12);
  assert.equal(catalog.counts.byKind.game, 143);
  assert.equal(catalog.counts.byKind.app, 12);
  assert.deepEqual(catalog.counts.byFamily, {
    game: 143,
    tool: 3,
    learning: 2,
    marketing: 2,
    showcase: 1,
    creative: 1,
    data: 1,
    generator: 2,
  });
  assert.equal(catalog.entries.length, 155);
  assert.equal(catalog.entries.filter((e) => e.engine === '2d').length, 123);
  assert.equal(catalog.entries.filter((e) => e.engine === '3d').length, 20);
  assert.equal(catalog.entries.filter((e) => e.engine === 'web').length, 12);
  for (const id of ['web:countdown', 'web:quiz', 'web:invitation', 'web:portfolio', 'web:split-bill', 'web:color-palette']) {
    assert.ok(catalog.entries.some((e) => e.id === id), `缺少新增 Web 应用：${id}`);
  }
});

test('id 唯一且格式为 engine:slug', () => {
  const ids = new Set();
  for (const e of catalog.entries) {
    assert.match(e.id, /^(2d|3d|web):[a-z0-9][a-z0-9-]*$/);
    assert.equal(e.id, `${e.engine}:${e.slug}`);
    assert.ok(!ids.has(e.id), `重复 id: ${e.id}`);
    ids.add(e.id);
  }
  assert.equal(ids.size, 155);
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
      } else if (o.kind === 'number') {
        assert.equal(typeof o.default, 'number', `${e.id}.${o.key} number 默认值不是数字`);
        assert.ok(o.default >= o.min && o.default <= o.max, `${e.id}.${o.key} 默认值越界`);
      } else if (o.kind === 'text') {
        assert.equal(typeof o.default, 'string', `${e.id}.${o.key} text 默认值不是字符串`);
        assert.ok(Array.from(o.default).length <= (o.maxLength ?? 120), `${e.id}.${o.key} 默认值超长`);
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
    assert.equal(e.appKind, 'game');
    assert.equal(e.appFamily, 'game');
    assert.ok(e.category.labelEn, `${e.id} 缺 category.labelEn`);
  }
  for (const e of catalog.entries.filter((x) => x.engine === '3d')) {
    assert.ok(existsSync(join(ROOT, e.art.icon)), `${e.id} icon 缺失：${e.art.icon}`);
    assert.ok(existsSync(join(ROOT, e.art.shot)), `${e.id} shot 缺失：${e.art.shot}`);
    assert.equal(e.appKind, 'game');
    assert.equal(e.appFamily, 'game');
    assert.ok(e.category.id && e.category.labelEn, `${e.id} 3D 分类缺 id/labelEn`);
  }
});

test('Web 应用条目：完整双语元信息、能力标签与 manifest，无静态 runtime/example', () => {
  const caps = new Set(catalog.engines.web.capabilities);
  for (const e of catalog.entries.filter((x) => x.engine === 'web')) {
    assert.equal(e.appKind, 'app');
    assert.ok(catalog.counts.byFamily[e.appFamily] !== undefined, `${e.id} appFamily 不在 7 类中`);
    assert.ok(Array.isArray(e.capabilities) && e.capabilities.length > 0, `${e.id} 缺 capabilities`);
    for (const c of e.capabilities) assert.ok(caps.has(c), `${e.id} 未知能力 ${c}`);
    for (const k of ['title', 'titleEn', 'tagline', 'taglineEn', 'summary', 'summaryEn']) {
      assert.equal(typeof e[k], 'string', `${e.id} 缺 ${k}`);
      assert.ok(e[k].length > 0, `${e.id} ${k} 为空`);
    }
    assert.equal(e.runtime, null);
    assert.equal(e.example, null);
    assert.equal(e.category.id, e.appFamily);
    assert.ok(e.category.label && e.category.labelEn);
    assert.ok(existsSync(join(ROOT, e.sourceDir, 'manifest.json')), `${e.id} manifest 缺失`);
    assert.ok(existsSync(join(ROOT, 'engines', 'web', 'src', 'templates', `${e.slug}.ts`)), `${e.id} 运行时模板缺失`);
    assert.equal(e.license.code, 'MIT');
    assert.ok(e.license.assets && e.license.assetsEn, `${e.id} 许可说明需双语`);
    for (const o of e.options) {
      assert.ok(o.label && o.labelEn, `${e.id}.${o.key} 选项缺双语 label`);
      if (o.help || o.helpEn) assert.ok(o.help && o.helpEn, `${e.id}.${o.key} 选项 help 需成对双语`);
      for (const c of o.choices ?? []) assert.ok(c.label && c.labelEn, `${e.id}.${o.key}.${c.value} 缺双语 label`);
    }
    assert.equal(e.engineMeta.family, e.appFamily);
    assert.equal(e.engineMeta.badge, 'Web');
  }
});

test('catalog.json 与两个引擎的当前数据源同步（--check）', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-catalog.mjs'), '--check'], {
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});
