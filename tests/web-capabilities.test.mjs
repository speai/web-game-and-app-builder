import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = join(ROOT, 'engines', 'web', 'templates');
const probe = readFileSync(join(ROOT, 'scripts', 'probe-webapps.mjs'), 'utf8');
const audit = readFileSync(join(ROOT, 'scripts', 'audit-web-capabilities.mjs'), 'utf8');

const manifests = readdirSync(TEMPLATES, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(TEMPLATES, d.name, 'manifest.json')))
  .map((d) => JSON.parse(readFileSync(join(TEMPLATES, d.name, 'manifest.json'), 'utf8')));

test('能力声明门禁：60 个 Web 应用（旧 12 + Curio 48）全部声明离线 / PWA 与至少一项可验证能力', () => {
  assert.equal(manifests.length, 60);
  for (const m of manifests) {
    assert.ok(Array.isArray(m.capabilities) && m.capabilities.length >= 3, `${m.slug} 能力声明过少`);
    assert.ok(m.capabilities.includes('offline'), `${m.slug} 缺 offline`);
    assert.ok(m.capabilities.includes('pwa'), `${m.slug} 缺 pwa`);
    assert.ok(m.capabilities.some((c) => c !== 'offline' && c !== 'pwa'), `${m.slug} 除交付基线外没有可验证能力`);
    assert.ok(existsSync(join(ROOT, 'engines', 'web', 'src', 'templates', `${m.slug}.ts`)), `${m.slug} 缺运行时模板`);
    if (m.curioType) {
      assert.ok(['whimsy', 'clever'].includes(m.curioType), `${m.slug} curioType 非法`);
      assert.ok(existsSync(join(ROOT, 'scripts', 'probes', 'webapps', `${m.slug}.mjs`)), `${m.slug} 缺独立探针契约`);
    } else {
      assert.ok(new RegExp(`slug:\\s*['"]${m.slug}['"]`).test(probe), `${m.slug} 未进入 probe-webapps APPS`);
      assert.ok(new RegExp(`['"]?${m.slug}['"]?\\s*:`).test(probe), `${m.slug} 未进入 probe-webapps INTERACTIONS`);
    }
  }
});

test('probe-webapps 与能力门禁脚本覆盖真实下载、存储与 15 项能力字典', () => {
  for (const needle of ['quiz-results.csv', 'invitation-poster.png', 'split-bill.csv', 'palette.svg', 'palette.png', '本地存储', 'audit-web-capabilities']) {
    assert.ok(probe.includes(needle) || audit.includes(needle), `探针缺少能力证据：${needle}`);
  }
  assert.ok(probe.includes('gates === 4') && probe.includes('gatePass === 4'), 'AppSpec 探针应校验 4 道门禁（含能力声明门禁）');
  for (const cap of ['json-export', 'json-import', 'file-import', 'webm-export', 'midi-export', 'print']) {
    assert.ok(audit.includes(`'${cap}'`), `能力门禁缺少新能力规则：${cap}`);
  }
});

test('能力声明门禁脚本执行通过（60/60）', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'audit-web-capabilities.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /60\/60 个 Web 应用通过能力声明门禁/);
  const report = JSON.parse(readFileSync(join(ROOT, 'docs', 'probes', '2027-01-01-web-capabilities.json'), 'utf8'));
  assert.equal(report.total, 60);
  assert.equal(report.failed, 0);
  assert.equal(report.passed, 60);
  assert.equal(report.legacy, 12);
  assert.equal(report.curio, 48);
  assert.equal(report.capabilityCount, 15);
});

