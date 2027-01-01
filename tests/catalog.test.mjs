import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog', 'catalog.json'), 'utf8'));

test('catalog 基线数量：203 = 游戏 143（2D 123 + 3D 20）+ Web 应用 60（旧 12 + Curio 48）', () => {
  assert.equal(catalog.counts.total, 203);
  assert.equal(catalog.counts.byEngine['2d'], 123);
  assert.equal(catalog.counts.byEngine['3d'], 20);
  assert.equal(catalog.counts.byEngine.web, 60);
  assert.equal(catalog.counts.byKind.game, 143);
  assert.equal(catalog.counts.byKind.app, 60);
  assert.deepEqual(catalog.counts.byFamily, {
    game: 143,
    tool: 6,
    learning: 10,
    marketing: 4,
    showcase: 3,
    creative: 8,
    data: 4,
    generator: 6,
    play: 6,
    ritual: 7,
    sim: 6,
  });
  assert.equal(Object.keys(catalog.counts.byFamily).length, 11); // game + 10 个应用家族
  assert.equal(catalog.entries.length, 203);
  assert.equal(catalog.entries.filter((e) => e.engine === '2d').length, 123);
  assert.equal(catalog.entries.filter((e) => e.engine === '3d').length, 20);
  assert.equal(catalog.entries.filter((e) => e.engine === 'web').length, 60);
  for (const id of ['web:countdown', 'web:quiz', 'web:invitation', 'web:portfolio', 'web:split-bill', 'web:color-palette']) {
    assert.ok(catalog.entries.some((e) => e.id === id), `缺少旧基线 Web 应用：${id}`);
  }
  for (const id of ['web:sound-garden', 'web:paper-theater', 'web:secret-base', 'web:today-cinema']) {
    assert.ok(catalog.entries.some((e) => e.id === id), `缺少新增 Curio 应用：${id}`);
  }
  const web = catalog.entries.filter((e) => e.engine === 'web');
  const curio = web.filter((e) => e.curioType);
  assert.equal(curio.length, 48, 'Curio 新应用应为 48 个');
  assert.equal(curio.filter((e) => e.curioType === 'whimsy').length, 29, '奇想型应为 29 个');
  assert.equal(curio.filter((e) => e.curioType === 'clever').length, 19, '巧用型应为 19 个');
  assert.equal(curio.filter((e) => e.flagship).length, 12, '奇趣实验室招牌应为 12 个');
  assert.equal(curio.filter((e) => e.flagship && e.curioType !== 'whimsy').length, 0, '12 个招牌必须全为奇想型');
  for (const season of [1, 2, 3, 4]) {
    assert.equal(curio.filter((e) => e.season === season).length, 12, `第 ${season} 季应为 12 个`);
  }
  assert.equal(catalog.engines.web.capabilities.length, 15, '能力字典应为 15 项');
});

test('id 唯一且格式为 engine:slug', () => {
  const ids = new Set();
  for (const e of catalog.entries) {
    assert.match(e.id, /^(2d|3d|web):[a-z0-9][a-z0-9-]*$/);
    assert.equal(e.id, `${e.engine}:${e.slug}`);
    assert.ok(!ids.has(e.id), `重复 id: ${e.id}`);
    ids.add(e.id);
  }
  assert.equal(ids.size, 203);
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
      } else if (o.kind === 'number' || o.kind === 'range') {
        assert.equal(typeof o.default, 'number', `${e.id}.${o.key} ${o.kind} 默认值不是数字`);
        if (o.min !== undefined) assert.ok(o.default >= o.min, `${e.id}.${o.key} 默认值低于 min`);
        if (o.max !== undefined) assert.ok(o.default <= o.max, `${e.id}.${o.key} 默认值超过 max`);
      } else if (o.kind === 'text' || o.kind === 'textarea' || o.kind === 'url') {
        assert.equal(typeof o.default, 'string', `${e.id}.${o.key} ${o.kind} 默认值不是字符串`);
        assert.ok(Array.from(o.default).length <= (o.maxLength ?? 4000), `${e.id}.${o.key} 默认值超长`);
      } else if (o.kind === 'color') {
        assert.match(o.default, /^#[0-9a-fA-F]{6}$/, `${e.id}.${o.key} color 默认值应为 #rrggbb`);
      } else if (o.kind === 'date') {
        assert.match(o.default, /^\d{4}-\d{2}-\d{2}$/, `${e.id}.${o.key} date 默认值格式错误`);
      } else if (o.kind === 'time') {
        assert.match(o.default, /^\d{2}:\d{2}$/, `${e.id}.${o.key} time 默认值格式错误`);
      } else if (o.kind === 'list') {
        assert.ok(Array.isArray(o.default), `${e.id}.${o.key} list 默认值应为字符串数组`);
        for (const item of o.default) assert.equal(typeof item, 'string', `${e.id}.${o.key} list 项应为字符串`);
      } else if (o.kind === 'select-multi') {
        assert.ok(Array.isArray(o.default), `${e.id}.${o.key} select-multi 默认值应为数组`);
        const values = new Set((o.choices ?? []).map((c) => c.value));
        assert.ok(o.default.length >= 1, `${e.id}.${o.key} select-multi 默认值至少选一项`);
        for (const v of o.default) assert.ok(values.has(v), `${e.id}.${o.key} select-multi 默认值 ${v} 不在候选中`);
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
    assert.ok(catalog.counts.byFamily[e.appFamily] !== undefined, `${e.id} appFamily 不在 10 类中`);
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
