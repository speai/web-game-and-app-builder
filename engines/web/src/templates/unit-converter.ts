import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf } from '../kit';

export interface UnitConverterInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    defaultCategory: string;
    decimals: number;
    showFormula: boolean;
    quickValues: boolean;
  };
}

interface UnitDef {
  id: string;
  zh: string;
  en: string;
  factor?: number;
  symbol: string;
}
interface CategoryDef {
  id: string;
  zh: string;
  en: string;
  units: UnitDef[];
}

const CATEGORIES: CategoryDef[] = [
  {
    id: 'length',
    zh: '长度',
    en: 'Length',
    units: [
      { id: 'm', zh: '米', en: 'Meter', symbol: 'm', factor: 1 },
      { id: 'km', zh: '千米', en: 'Kilometer', symbol: 'km', factor: 1000 },
      { id: 'cm', zh: '厘米', en: 'Centimeter', symbol: 'cm', factor: 0.01 },
      { id: 'mm', zh: '毫米', en: 'Millimeter', symbol: 'mm', factor: 0.001 },
      { id: 'in', zh: '英寸', en: 'Inch', symbol: 'in', factor: 0.0254 },
      { id: 'ft', zh: '英尺', en: 'Foot', symbol: 'ft', factor: 0.3048 },
      { id: 'yd', zh: '码', en: 'Yard', symbol: 'yd', factor: 0.9144 },
      { id: 'mi', zh: '英里', en: 'Mile', symbol: 'mi', factor: 1609.344 },
      { id: 'nmi', zh: '海里', en: 'Nautical mile', symbol: 'nmi', factor: 1852 },
    ],
  },
  {
    id: 'mass',
    zh: '质量',
    en: 'Mass',
    units: [
      { id: 'kg', zh: '千克', en: 'Kilogram', symbol: 'kg', factor: 1 },
      { id: 'g', zh: '克', en: 'Gram', symbol: 'g', factor: 0.001 },
      { id: 'mg', zh: '毫克', en: 'Milligram', symbol: 'mg', factor: 0.000001 },
      { id: 't', zh: '吨', en: 'Metric ton', symbol: 't', factor: 1000 },
      { id: 'lb', zh: '磅', en: 'Pound', symbol: 'lb', factor: 0.45359237 },
      { id: 'oz', zh: '盎司', en: 'Ounce', symbol: 'oz', factor: 0.028349523125 },
    ],
  },
  {
    id: 'temperature',
    zh: '温度',
    en: 'Temperature',
    units: [
      { id: 'c', zh: '摄氏度', en: 'Celsius', symbol: '°C' },
      { id: 'f', zh: '华氏度', en: 'Fahrenheit', symbol: '°F' },
      { id: 'k', zh: '开尔文', en: 'Kelvin', symbol: 'K' },
    ],
  },
  {
    id: 'volume',
    zh: '体积',
    en: 'Volume',
    units: [
      { id: 'l', zh: '升', en: 'Liter', symbol: 'L', factor: 1 },
      { id: 'ml', zh: '毫升', en: 'Milliliter', symbol: 'mL', factor: 0.001 },
      { id: 'm3', zh: '立方米', en: 'Cubic meter', symbol: 'm³', factor: 1000 },
      { id: 'gal', zh: '美制加仑', en: 'US gallon', symbol: 'gal', factor: 3.785411784 },
      { id: 'qt', zh: '美制夸脱', en: 'US quart', symbol: 'qt', factor: 0.946352946 },
      { id: 'cup', zh: '美制杯', en: 'US cup', symbol: 'cup', factor: 0.2365882365 },
      { id: 'floz', zh: '液量盎司', en: 'Fluid ounce', symbol: 'fl oz', factor: 0.0295735295625 },
    ],
  },
  {
    id: 'data',
    zh: '数据',
    en: 'Data',
    units: [
      { id: 'b', zh: '字节', en: 'Byte', symbol: 'B', factor: 1 },
      { id: 'kb', zh: '千字节', en: 'Kilobyte', symbol: 'kB', factor: 1000 },
      { id: 'mb', zh: '兆字节', en: 'Megabyte', symbol: 'MB', factor: 1000000 },
      { id: 'gb', zh: '吉字节', en: 'Gigabyte', symbol: 'GB', factor: 1000000000 },
      { id: 'kib', zh: '千二进制字节', en: 'Kibibyte', symbol: 'KiB', factor: 1024 },
      { id: 'mib', zh: '兆二进制字节', en: 'Mebibyte', symbol: 'MiB', factor: 1048576 },
      { id: 'gib', zh: '吉二进制字节', en: 'Gibibyte', symbol: 'GiB', factor: 1073741824 },
    ],
  },
  {
    id: 'speed',
    zh: '速度',
    en: 'Speed',
    units: [
      { id: 'mps', zh: '米/秒', en: 'Meter / second', symbol: 'm/s', factor: 1 },
      { id: 'kmh', zh: '千米/时', en: 'Kilometer / hour', symbol: 'km/h', factor: 0.2777777777777778 },
      { id: 'mph', zh: '英里/时', en: 'Mile / hour', symbol: 'mph', factor: 0.44704 },
      { id: 'kn', zh: '节', en: 'Knot', symbol: 'kn', factor: 0.5144444444444445 },
      { id: 'fts', zh: '英尺/秒', en: 'Foot / second', symbol: 'ft/s', factor: 0.3048 },
    ],
  },
];

export function renderUnitConverter(input: UnitConverterInput): string {
  const en = input.lang === 'en';
  const theme = themeOf(input.theme);
  const o = input.options;
  const ui = en
    ? {
        skip: 'Skip to converter',
        from: 'From',
        to: 'To',
        value: 'Value',
        swap: 'Swap units',
        swapLabel: 'Swap from and to units',
        result: 'Result',
        copy: 'Copy result',
        copied: 'Result copied to clipboard',
        copyFailed: 'Could not copy — select the result manually',
        share: 'Copy share link',
        shared: 'Share link copied',
        shareFailed: 'Could not copy the share link',
        formula: 'Formula',
        quick: 'Quick fill',
        categories: 'Conversion category',
        inputAria: 'Value to convert',
        precisionHint: 'Precision',
        invalid: 'Enter a number to convert',
        unitNames: 'units',
      }
    : {
        skip: '跳到换算器',
        from: '从',
        to: '到',
        value: '数值',
        swap: '互换单位',
        swapLabel: '交换源单位与目标单位',
        result: '换算结果',
        copy: '复制结果',
        copied: '结果已复制到剪贴板',
        copyFailed: '复制失败，请手动选择结果',
        share: '复制分享链接',
        shared: '分享链接已复制',
        shareFailed: '分享链接复制失败',
        formula: '换算公式',
        quick: '快捷填入',
        categories: '换算类别',
        inputAria: '要换算的数值',
        precisionHint: '精度',
        invalid: '请输入数字后再换算',
        unitNames: '单位',
      };

  const data = CATEGORIES.map((c) => ({
    id: c.id,
    label: en ? c.en : c.zh,
    units: c.units.map((u) => ({ id: u.id, label: en ? u.en : u.zh, symbol: u.symbol, factor: u.factor ?? null })),
  }));

  const css = `
${creditCss()}
.uc{width:min(920px,100%);margin:0 auto;padding:clamp(18px,4vw,44px) clamp(16px,4vw,32px) 8px;min-height:100vh;display:flex;flex-direction:column;justify-content:center}
.uc-top{display:flex;align-items:center;gap:14px;margin-bottom:clamp(16px,3vw,26px)}
.uc-mark{width:46px;height:46px;flex:0 0 46px;border-radius:14px;display:grid;place-items:center;font-size:22px;font-weight:700;background:linear-gradient(135deg,var(--brand),#4ecdc4);color:var(--on-brand);box-shadow:0 10px 30px color-mix(in srgb,var(--brand) 28%,transparent)}
.uc-top h1{font-size:clamp(20px,3vw,26px);line-height:1.15;margin:0;letter-spacing:-.01em}
.uc-top p{margin:3px 0 0;color:var(--muted);font-size:13.5px;line-height:1.4}
.uc-card{background:var(--surface);border:1px solid var(--line);border-radius:26px;box-shadow:0 30px 70px rgba(0,0,0,.22);padding:clamp(16px,3.4vw,30px);display:grid;gap:18px}
.cats{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.cats::-webkit-scrollbar{display:none}
.cat{flex:0 0 auto;min-height:40px;padding:0 16px;border-radius:999px;border:1px solid var(--line);background:var(--surface2);font-weight:620;font-size:13.5px;color:var(--muted);white-space:nowrap;transition:all .18s}
.cat:hover{color:var(--ink);border-color:var(--brand)}
.cat.is-active{background:var(--brand);color:var(--on-brand);border-color:transparent}
.convert-grid{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:end}
.field{display:grid;gap:7px;min-width:0}
.field label{font-size:12px;font-weight:650;color:var(--muted);letter-spacing:.05em;text-transform:uppercase}
.input-shell{display:flex;align-items:center;gap:8px;background:var(--surface2);border:1px solid var(--line);border-radius:14px;padding:0 12px;min-height:54px;transition:border-color .18s}
.input-shell:focus-within{border-color:var(--brand);box-shadow:0 0 0 3px color-mix(in srgb,var(--brand) 22%,transparent)}
.input-shell input{width:100%;min-width:0;background:none;border:0;outline:none;font-size:20px;font-weight:650;font-variant-numeric:tabular-nums;padding:10px 0}
.input-shell input::-webkit-outer-spin-button,.input-shell input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.input-shell input[type=number]{-moz-appearance:textfield;appearance:textfield}
.input-shell select{width:100%;background:none;border:0;outline:none;font-size:14.5px;font-weight:600;padding:12px 4px;min-height:50px;cursor:pointer}
.input-shell select option{background:var(--surface);color:var(--ink)}
.swap{width:46px;height:46px;margin-bottom:4px;border-radius:50%;border:1px solid var(--line);background:var(--surface2);display:grid;place-items:center;font-size:19px;line-height:1;transition:transform .25s,border-color .2s}
.swap:hover{border-color:var(--brand);transform:rotate(180deg)}
.result-box{background:linear-gradient(135deg,color-mix(in srgb,var(--brand) 16%,var(--surface2)),var(--surface2));border:1px solid color-mix(in srgb,var(--brand) 32%,var(--line));border-radius:20px;padding:18px 20px;display:grid;gap:4px;min-width:0}
.result-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.result-label{font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--brand)}
.result-line{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;min-width:0}
.result-value{font-size:clamp(28px,6vw,44px);font-weight:760;line-height:1.12;letter-spacing:-.025em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.result-unit{font-size:15px;color:var(--muted);font-weight:600}
.formula{margin:0;color:var(--muted);font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.formula code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;background:color-mix(in srgb,var(--surface) 70%,transparent);padding:2px 6px;border-radius:6px;color:var(--ink)}
.actions{display:flex;gap:10px;flex-wrap:wrap}
.btn{min-height:42px;padding:0 16px;border-radius:999px;border:1px solid var(--line);background:var(--surface2);font-weight:640;font-size:13.5px;display:inline-flex;align-items:center;gap:7px;transition:border-color .18s,transform .12s}
.btn:hover{border-color:var(--brand)}
.btn:active{transform:scale(.97)}
.btn.primary{background:var(--brand);color:var(--on-brand);border-color:transparent}
.quick{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.quick-label{font-size:12.5px;color:var(--muted);margin-right:2px}
.quick button{min-height:34px;padding:0 12px;border-radius:10px;border:1px solid var(--line);background:transparent;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums}
.quick button:hover{border-color:var(--brand);color:var(--brand)}
.toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,16px);background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:999px;font-size:13px;font-weight:600;opacity:0;pointer-events:none;transition:all .25s;z-index:20;box-shadow:0 12px 30px rgba(0,0,0,.3);max-width:calc(100vw - 32px);text-align:center}
.toast.is-on{opacity:1;transform:translate(-50%,0)}
.err{color:#ff8a8a;font-size:12.5px;min-height:1em;margin:0}
@media (max-width:600px){
  .convert-grid{grid-template-columns:1fr;gap:10px}
  .swap{justify-self:center;margin:0;transform:rotate(90deg)}
  .swap:hover{transform:rotate(270deg)}
  .uc-card{border-radius:22px}
  .result-top{flex-direction:column;align-items:flex-start}
}
`;

  const body = `
<a class="skip-link" href="#converter">${escapeHtml(ui.skip)}</a>
<main class="uc" id="converter">
  <header class="uc-top">
    <div class="uc-mark" aria-hidden="true">⇄</div>
    <div>
      <h1>${escapeHtml(input.name)}</h1>
      <p>${escapeHtml(input.tagline)}</p>
    </div>
  </header>
  <section class="uc-card">
    <div class="cats" id="cats" role="tablist" aria-label="${escapeHtml(ui.categories)}"></div>
    <div class="convert-grid">
      <div class="field">
        <label for="amount">${escapeHtml(ui.value)}</label>
        <div class="input-shell">
          <input id="amount" type="number" inputmode="decimal" step="any" autocomplete="off" value="1" aria-label="${escapeHtml(ui.inputAria)}" />
        </div>
      </div>
      <button class="swap" id="swap" type="button" aria-label="${escapeHtml(ui.swapLabel)}" title="${escapeHtml(ui.swapLabel)}">⇄</button>
      <div class="field">
        <label for="toSelect">${escapeHtml(ui.to)}</label>
        <div class="input-shell"><select id="toSelect" aria-label="${escapeHtml(ui.to)}"></select></div>
      </div>
    </div>
    <div class="field">
      <label for="fromSelect">${escapeHtml(ui.from)}</label>
      <div class="input-shell"><select id="fromSelect" aria-label="${escapeHtml(ui.from)}"></select></div>
    </div>
    <p class="err" id="err" role="alert" hidden></p>
    <div class="result-box" role="region" aria-label="${escapeHtml(ui.result)}" aria-live="polite">
      <div class="result-top">
        <span class="result-label">${escapeHtml(ui.result)}</span>
        <div class="actions">
          <button class="btn" id="copy" type="button">⧉ ${escapeHtml(ui.copy)}</button>
          <button class="btn" id="share" type="button">↗ ${escapeHtml(ui.share)}</button>
        </div>
      </div>
      <div class="result-line">
        <span class="result-value" id="resultValue">1</span>
        <span class="result-unit" id="resultUnit"></span>
      </div>
      <p class="formula" id="formula"></p>
    </div>
    <div class="quick" id="quick"></div>
  </section>
  ${creditLine(input.lang, input.name)}
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
</main>`;

  const cfg = jsonForScript({
    categories: data,
    defaultCategory: o.defaultCategory,
    decimals: o.decimals,
    showFormula: o.showFormula,
    quickValues: o.quickValues,
  });
  const labels = jsonForScript(ui);

  const script = `
const CFG = ${cfg};
const UI = ${labels};
const $ = (id) => document.getElementById(id);
const catsEl = $('cats'), amountEl = $('amount'), fromEl = $('fromSelect'), toEl = $('toSelect');
const resultValue = $('resultValue'), resultUnit = $('resultUnit'), formulaEl = $('formula');
const errEl = $('err'), quickEl = $('quick'), toastEl = $('toast');
let categoryId = CFG.categories.some((c) => c.id === CFG.defaultCategory) ? CFG.defaultCategory : CFG.categories[0].id;
let fromId = '', toId = '';
let toastTimer = null;

function cat() { return CFG.categories.find((c) => c.id === categoryId) || CFG.categories[0]; }
function unit(id) { return cat().units.find((u) => u.id === id) || cat().units[0]; }
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-on');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('is-on'), 2200);
}
function defaultPair(c) {
  if (c.id === 'temperature') return ['c', 'f'];
  return [c.units[0].id, c.units[1] ? c.units[1].id : c.units[0].id];
}
function convertTemp(v, from, to) {
  let c;
  if (from === 'c') c = v;
  else if (from === 'f') c = (v - 32) * 5 / 9;
  else c = v - 273.15;
  if (to === 'c') return c;
  if (to === 'f') return c * 9 / 5 + 32;
  return c + 273.15;
}
function convert(v) {
  const f = unit(fromId), t = unit(toId);
  if (categoryId === 'temperature') return convertTemp(v, f.id, t.id);
  return v * f.factor / t.factor;
}
function formatNumber(v) {
  if (!isFinite(v)) return '—';
  const d = Math.max(0, Math.min(8, Number(CFG.decimals) || 0));
  const abs = Math.abs(v);
  if (abs !== 0 && (abs >= 1e13 || abs < 1e-7)) {
    return v.toExponential(Math.min(d, 6)).replace(/(\\.\\d*?)0+e/, '$1e').replace(/\\.e/, 'e');
  }
  try {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: d, useGrouping: true }).format(v);
  } catch (e) {
    return String(Number(v.toFixed(d)));
  }
}
function factorText() {
  const f = unit(fromId), t = unit(toId);
  if (categoryId === 'temperature') {
    if (f.id === t.id) return f.symbol + ' → ' + t.symbol;
    if (f.id === 'c' && t.id === 'f') return '°F = °C × 9/5 + 32';
    if (f.id === 'f' && t.id === 'c') return '°C = (°F − 32) × 5/9';
    if (f.id === 'c' && t.id === 'k') return 'K = °C + 273.15';
    if (f.id === 'k' && t.id === 'c') return '°C = K − 273.15';
    if (f.id === 'f' && t.id === 'k') return 'K = (°F − 32) × 5/9 + 273.15';
    if (f.id === 'k' && t.id === 'f') return '°F = (K − 273.15) × 9/5 + 32';
    return '';
  }
  const ratio = f.factor / t.factor;
  const ratioText = String(Number(ratio.toPrecision(8)));
  return '1 ' + f.symbol + ' = ' + ratioText + ' ' + t.symbol;
}
function fillUnits() {
  const c = cat();
  const opts = c.units.map((u) => '<option value="' + u.id + '">' + u.label + ' (' + u.symbol + ')</option>').join('');
  fromEl.innerHTML = opts;
  toEl.innerHTML = opts;
  fromEl.value = fromId;
  toEl.value = toId;
}
function renderCats() {
  catsEl.innerHTML = '';
  CFG.categories.forEach((c) => {
    const b = document.createElement('button');
    b.className = 'cat' + (c.id === categoryId ? ' is-active' : '');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', c.id === categoryId ? 'true' : 'false');
    b.dataset.cat = c.id;
    b.textContent = c.label;
    b.addEventListener('click', () => {
      if (categoryId === c.id) return;
      categoryId = c.id;
      const pair = defaultPair(c);
      fromId = pair[0]; toId = pair[1];
      renderCats(); fillUnits(); renderQuick(); update(false);
    });
    catsEl.appendChild(b);
  });
}
function renderQuick() {
  quickEl.innerHTML = '';
  if (!CFG.quickValues) { quickEl.hidden = true; return; }
  quickEl.hidden = false;
  const lab = document.createElement('span');
  lab.className = 'quick-label';
  lab.textContent = UI.quick + ':';
  quickEl.appendChild(lab);
  [1, 10, 100, 1000].forEach((v) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = String(v);
    b.addEventListener('click', () => { amountEl.value = String(v); update(true); });
    quickEl.appendChild(b);
  });
}
function update(updateHash) {
  const raw = amountEl.value.trim();
  const v = Number(raw);
  const invalid = raw === '' || !isFinite(v);
  errEl.hidden = !invalid;
  errEl.textContent = invalid ? UI.invalid : '';
  if (invalid) {
    resultValue.textContent = '—';
    resultUnit.textContent = unit(toId).symbol;
    formulaEl.textContent = '';
  } else {
    const out = convert(v);
    resultValue.textContent = formatNumber(out);
    resultUnit.textContent = unit(toId).symbol;
    formulaEl.hidden = !CFG.showFormula;
    formulaEl.innerHTML = '';
    if (CFG.showFormula) {
      const code = document.createElement('code');
      code.textContent = factorText();
      formulaEl.appendChild(document.createTextNode(UI.formula + ': '));
      formulaEl.appendChild(code);
    }
  }
  if (updateHash) writeHash(v);
}
function writeHash(v) {
  try {
    const p = new URLSearchParams();
    p.set('cat', categoryId);
    p.set('from', fromId);
    p.set('to', toId);
    if (isFinite(v) && amountEl.value.trim() !== '') p.set('v', String(v));
    history.replaceState(null, '', '#' + p.toString());
  } catch (e) {}
}
function readHash() {
  try {
    const raw = location.hash.replace(/^#/, '');
    if (!raw) return false;
    const p = new URLSearchParams(raw);
    const c = CFG.categories.find((x) => x.id === p.get('cat'));
    if (!c) return false;
    const f = c.units.find((u) => u.id === p.get('from'));
    const t = c.units.find((u) => u.id === p.get('to'));
    if (!f || !t) return false;
    categoryId = c.id; fromId = f.id; toId = t.id;
    if (p.get('v') !== null && p.get('v') !== '' && isFinite(Number(p.get('v')))) amountEl.value = p.get('v');
    return true;
  } catch (e) { return false; }
}
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}

catsEl.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const items = Array.from(catsEl.querySelectorAll('.cat'));
  const idx = items.findIndex((x) => x.classList.contains('is-active'));
  const next = items[(idx + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length];
  if (next) { next.focus(); next.click(); }
});
amountEl.addEventListener('input', () => update(true));
fromEl.addEventListener('change', () => { fromId = fromEl.value; update(true); });
toEl.addEventListener('change', () => { toId = toEl.value; update(true); });
$('swap').addEventListener('click', () => {
  const a = fromId; fromId = toId; toId = a;
  fromEl.value = fromId; toEl.value = toId;
  update(true);
});
$('copy').addEventListener('click', async () => {
  const ok = await copyText(resultValue.textContent + ' ' + unit(toId).symbol);
  toast(ok ? UI.copied : UI.copyFailed);
});
$('share').addEventListener('click', async () => {
  const v = Number(amountEl.value);
  if (isFinite(v) && amountEl.value.trim() !== '') writeHash(v);
  const url = location.href;
  const ok = await copyText(url);
  toast(ok ? UI.shared : UI.shareFailed);
});
window.addEventListener('hashchange', () => { if (readHash()) { renderCats(); fillUnits(); renderQuick(); update(false); } });

const hasHash = readHash();
if (!hasHash) {
  const pair = defaultPair(cat());
  fromId = pair[0]; toId = pair[1];
}
if (!fromId) { const pair = defaultPair(cat()); fromId = pair[0]; toId = pair[1]; }
renderCats(); fillUnits(); renderQuick(); update(false);
`;

  return appShell({ lang: input.lang, title: input.name, theme, css, body, script });
}
