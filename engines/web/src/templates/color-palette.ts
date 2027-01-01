import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf, type WebTheme } from '../kit';

export interface ColorPaletteInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    baseColor: string;
    harmony: string;
    count: number;
    format: string;
    showContrast: boolean;
  };
}

export function renderColorPalette(input: ColorPaletteInput): string {
  const en = input.lang === 'en';
  const theme: WebTheme = themeOf(input.theme);
  const o = input.options;
  const t = en
    ? {
        skip: 'Skip to palette',
        kicker: 'Color palette generator',
        base: 'Base color',
        baseAria: 'Base color hex value',
        shuffle: 'Shuffle base color',
        apply: 'Apply',
        invalid: 'Enter a hex color such as #5b8def — keeping the previous one',
        harmonyLabel: 'Harmony',
        countLabel: 'colors',
        formatLabel: 'Format',
        harmony: { analogous: 'Analogous', complementary: 'Complementary', triadic: 'Triadic', monochrome: 'Monochrome' },
        copied: 'Copied {v}',
        copyFail: 'Value: {v}',
        svg: 'Export SVG',
        png: 'Export PNG',
        share: 'Copy share link',
        svgDone: 'Saved palette.svg',
        pngDone: 'Saved palette.png',
        shareDone: 'Share link copied',
        shareFail: 'Share link ready:',
        exportFail: 'Export is not available in this browser',
        vsWhite: 'on white',
        vsBlack: 'on black',
        swatchAria: 'Copy color {v}',
        paletteAria: 'Generated color palette',
        contrastNote: 'Contrast ratio',
      }
    : {
        skip: '跳到配色生成器',
        kicker: '配色生成器',
        base: '基础色',
        baseAria: '基础色十六进制值',
        shuffle: '随机换色',
        apply: '应用',
        invalid: '请输入十六进制色值，例如 #5b8def，已保留上一个颜色',
        harmonyLabel: '配色规则',
        countLabel: '色',
        formatLabel: '格式',
        harmony: { analogous: '邻近色', complementary: '互补色', triadic: '三角配色', monochrome: '单色阶' },
        copied: '已复制 {v}',
        copyFail: '色值：{v}',
        svg: '导出 SVG',
        png: '导出 PNG',
        share: '复制分享链接',
        svgDone: '已保存 palette.svg',
        pngDone: '已保存 palette.png',
        shareDone: '分享链接已复制',
        shareFail: '分享链接已生成：',
        exportFail: '当前浏览器无法导出',
        vsWhite: '对白',
        vsBlack: '对黑',
        swatchAria: '复制颜色 {v}',
        paletteAria: '生成的色板',
        contrastNote: '对比度参考',
      };

  const css = `
${creditCss()}
.wrap{width:min(100%,1020px);margin:0 auto;padding:clamp(14px,3vw,30px) clamp(12px,3vw,24px) 0}
.kicker{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:8px}
.kicker::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--brand);box-shadow:0 0 0 4px color-mix(in srgb,var(--brand) 22%,transparent)}
h1{margin:6px 0 4px;font-size:clamp(26px,5vw,40px);line-height:1.1;letter-spacing:-.02em;overflow-wrap:anywhere}
.lead{margin:0 0 18px;color:var(--muted);font-size:clamp(13px,2vw,15px);overflow-wrap:anywhere}
.panel{border:1px solid var(--line);border-radius:calc(var(--radius) + 6px);background:linear-gradient(150deg,color-mix(in srgb,var(--brand) 12%,var(--surface)),var(--surface) 55%);padding:clamp(14px,2.8vw,24px);box-shadow:0 24px 60px -46px rgba(0,0,0,.55)}
.controls{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;margin-bottom:14px}
.baseBox{flex:1 1 250px;min-width:0}
.baseBox label,.ctlLabel{display:block;font-size:12px;font-weight:650;color:var(--muted);margin-bottom:5px}
.baseRow{display:flex;gap:8px;align-items:center;min-width:0}
.preview{width:38px;height:38px;flex:0 0 38px;border-radius:11px;border:1px solid var(--line);box-shadow:inset 0 0 0 2px rgba(255,255,255,.25)}
input[type=text]{flex:1;min-width:0;width:100%;background:var(--bg);border:1px solid var(--line);border-radius:11px;padding:9px 11px;font-size:14px;color:var(--ink);font-variant-numeric:tabular-nums;text-transform:uppercase}
input[type=text]:focus{border-color:var(--brand)}
.btn{border:1px solid var(--line);border-radius:999px;padding:9px 14px;font-size:13px;font-weight:650;background:var(--surface);color:var(--ink);transition:transform .15s;white-space:nowrap}
.btn:hover{transform:translateY(-1px)}
.btn.primary{background:var(--brand);color:var(--on-brand);border-color:transparent}
.meta{flex:0 1 auto;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.chip{font-size:11.5px;border:1px solid var(--line);border-radius:999px;padding:4px 10px;background:var(--bg);color:var(--ink);white-space:nowrap}
.palette{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:10px}
.swatch{display:flex;flex-direction:column;text-align:left;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--surface);padding:0;min-width:0;transition:transform .15s,box-shadow .15s;color:var(--ink)}
.swatch:hover{transform:translateY(-2px);box-shadow:0 16px 36px -24px rgba(0,0,0,.55)}
.swatch .fill{height:120px;width:100%;position:relative}
.swatch .fill span{position:absolute;right:8px;bottom:8px;font-size:10.5px;font-weight:700;border-radius:999px;padding:2px 7px;background:rgba(8,12,24,.55);color:#fff;letter-spacing:.02em}
.swatch .info{padding:9px 10px;display:flex;flex-direction:column;gap:3px;min-width:0}
.swatch .val{font-size:13.5px;font-weight:750;font-variant-numeric:tabular-nums;letter-spacing:.02em;overflow-wrap:anywhere}
.swatch .name{font-size:11px;color:var(--muted);overflow-wrap:anywhere}
.swatch .cr{display:flex;gap:8px;flex-wrap:wrap;font-size:10.5px;color:var(--muted);font-variant-numeric:tabular-nums}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}
.toast{min-height:18px;font-size:12.5px;color:var(--muted);margin:10px 0 0;overflow-wrap:anywhere}
.err{color:#f87171}
@media (max-width:480px){.controls{align-items:stretch}.baseBox{flex-basis:100%}.btn{flex:1 1 auto;text-align:center}.swatch .fill{height:96px}}
`;

  const body = `
<a class="skip-link" href="#palettePanel">${escapeHtml(t.skip)}</a>
<div class="wrap">
  <div class="kicker">${escapeHtml(t.kicker)}</div>
  <h1>${escapeHtml(input.name)}</h1>
  <p class="lead">${escapeHtml(input.tagline)}</p>

  <section class="panel" id="palettePanel" aria-label="${escapeHtml(t.kicker)}">
    <div class="controls">
      <div class="baseBox">
        <label for="baseInput">${escapeHtml(t.base)}</label>
        <div class="baseRow">
          <span class="preview" id="basePreview" aria-hidden="true"></span>
          <input id="baseInput" type="text" maxlength="7" spellcheck="false" autocomplete="off" aria-label="${escapeHtml(t.baseAria)}" value="${escapeHtml(o.baseColor)}" />
          <button class="btn" id="applyBtn" type="button">${escapeHtml(t.apply)}</button>
          <button class="btn primary" id="shuffleBtn" type="button">${escapeHtml(t.shuffle)}</button>
        </div>
      </div>
      <div class="meta">
        <span class="chip" id="harmonyChip"></span>
        <span class="chip" id="countChip"></span>
        <span class="chip" id="formatChip"></span>
      </div>
    </div>
    <div class="palette" id="palette" role="list" aria-label="${escapeHtml(t.paletteAria)}"></div>
    <div class="actions">
      <button class="btn primary" id="svgBtn" type="button">${escapeHtml(t.svg)}</button>
      <button class="btn" id="pngBtn" type="button">${escapeHtml(t.png)}</button>
      <button class="btn" id="shareBtn" type="button">${escapeHtml(t.share)}</button>
    </div>
    <p class="toast" id="toast" role="status" aria-live="polite"></p>
  </section>
</div>
${creditLine(input.lang, input.name)}
`;

  const script = `
const cfg = ${jsonForScript(o)};
const T = ${jsonForScript(t)};
const LANG = ${en ? "'en'" : "'zh'"};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function parseHex(input) {
  let s = String(input || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
}
function toHex(c) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return ('#' + h(c.r) + h(c.g) + h(c.b)).toUpperCase();
}
function toRgbString(c) { return 'rgb(' + Math.round(c.r) + ', ' + Math.round(c.g) + ', ' + Math.round(c.b) + ')'; }
function rgbToHsl(c) {
  const r = c.r / 255, g = c.g / 255, b = c.b / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h: h, s: s, l: l };
}
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}
function luminance(c) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function contrast(c) {
  const L = luminance(c);
  const w = (1.05) / (L + 0.05);
  const b = (L + 0.05) / 0.05;
  return { white: w, black: b };
}
function clamp01(v) { return Math.max(0, Math.min(1, v)); }
const DEFAULT_HEX = '#5B8DEF';
let baseRgb = parseHex(cfg.baseColor) || parseHex(DEFAULT_HEX);
let palette = [];

function buildPalette(rgb) {
  const base = rgbToHsl(rgb);
  const n = Math.max(3, Math.min(6, Math.round(cfg.count)));
  const s = Math.max(0.34, Math.min(0.86, base.s || 0.55));
  const mid = (n - 1) / 2;
  const out = [];
  for (let i = 0; i < n; i++) {
    let h = base.h, ss = s, l = base.l;
    let exact = false;
    if (cfg.harmony === 'analogous' && i === Math.floor(n / 2)) exact = true;
    if ((cfg.harmony === 'complementary' || cfg.harmony === 'triadic') && i === 0) exact = true;
    if (cfg.harmony === 'monochrome' && n % 2 === 1 && i === Math.floor(n / 2)) exact = true;
    if (cfg.harmony === 'complementary') {
      const partner = i % 2 === 1;
      h = base.h + (partner ? 180 : 0);
      const step = Math.floor(i / 2);
      if (i === 0) { h = base.h; ss = s; l = base.l; }
      else if (i === 1) { h = base.h + 180; ss = s; l = base.l; }
      else { ss = Math.max(0.3, Math.min(0.9, s + (step % 2 ? 0.08 : -0.08))); l = clamp01(partner ? base.l + 0.13 : base.l - 0.12); }
    } else if (cfg.harmony === 'triadic') {
      const angles = [0, 120, 240];
      h = base.h + angles[i % 3];
      const step = Math.floor(i / 3);
      ss = s;
      l = step === 0 ? base.l : clamp01(base.l + (i % 2 ? 0.14 : -0.14));
    } else if (cfg.harmony === 'monochrome') {
      h = base.h; ss = s;
      const span = 0.56;
      const minL = Math.max(0.12, base.l - span / 2);
      const maxL = Math.min(0.9, base.l + span / 2);
      l = n === 1 ? base.l : minL + (maxL - minL) * (i / (n - 1));
    } else {
      const spread = Math.min(75, 18 * (n - 1));
      const off = n === 1 ? 0 : -spread / 2 + spread * (i / (n - 1));
      h = base.h + off;
      l = clamp01(base.l + (i % 2 === 0 ? 0.03 : -0.03));
    }
    out.push(exact ? { r: rgb.r, g: rgb.g, b: rgb.b } : hslToRgb(h, ss, clamp01(l)));
  }
  return out;
}
function formatValue(c) {
  return cfg.format === 'rgb' ? toRgbString(c) : toHex(c);
}
function renderPalette() {
  $('basePreview').style.background = toHex(baseRgb);
  $('baseInput').value = toHex(baseRgb);
  $('harmonyChip').textContent = T.harmonyLabel + ': ' + (T.harmony[cfg.harmony] || cfg.harmony);
  $('countChip').textContent = palette.length + ' ' + T.countLabel;
  $('formatChip').textContent = T.formatLabel + ': ' + String(cfg.format).toUpperCase();
  const box = $('palette');
  box.innerHTML = palette.map((c, i) => {
    const hex = toHex(c);
    const val = formatValue(c);
    const cr = contrast(c);
    const label = cfg.format === 'rgb' ? val : hex;
    return '<button class="swatch" type="button" role="listitem" data-hex="' + esc(hex) + '" data-value="' + esc(val) + '" data-i="' + i + '" aria-label="' + esc(T.swatchAria.replace('{v}', val)) + '">' +
      '<span class="fill" style="background:' + esc(hex) + '"><span>' + esc(hex) + '</span></span>' +
      '<span class="info"><span class="val">' + esc(label) + '</span><span class="name">' + esc(T.harmony[cfg.harmony] || cfg.harmony) + ' ' + (i + 1) + '</span>' +
      (cfg.showContrast ? '<span class="cr"><span>' + esc(T.vsWhite) + ' ' + cr.white.toFixed(1) + '</span><span>' + esc(T.vsBlack) + ' ' + cr.black.toFixed(1) + '</span></span>' : '') +
      '</span></button>';
  }).join('');
}
function setBase(hex) {
  const rgb = parseHex(hex);
  if (!rgb) { $('toast').textContent = T.invalid; $('toast').className = 'toast err'; return false; }
  baseRgb = rgb;
  palette = buildPalette(baseRgb);
  $('toast').textContent = '';
  $('toast').className = 'toast';
  renderPalette();
  return true;
}
$('applyBtn').addEventListener('click', () => { setBase($('baseInput').value); });
$('baseInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); setBase($('baseInput').value); } });
$('baseInput').addEventListener('change', () => { setBase($('baseInput').value); });
$('shuffleBtn').addEventListener('click', () => {
  const h = Math.floor(Math.random() * 360);
  const s = 0.52 + Math.random() * 0.32;
  const l = 0.42 + Math.random() * 0.2;
  setBase(toHex(hslToRgb(h, s, l)));
});
$('palette').addEventListener('click', (e) => {
  const b = e.target.closest('.swatch');
  if (!b) return;
  const val = b.getAttribute('data-value') || b.getAttribute('data-hex');
  const done = () => { $('toast').textContent = T.copied.replace('{v}', val); };
  const fail = () => { $('toast').textContent = T.copyFail.replace('{v}', val); };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(val).then(done).catch(fail);
    else fail();
  } catch (err) { fail(); }
});
function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function buildSvg() {
  const n = palette.length;
  const W = 1200, H = 460, pad = 36, gap = 12;
  const sw = (W - pad * 2 - gap * (n - 1)) / n;
  let s = '<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="1200" height="460" viewBox="0 0 1200 460">';
  s += '<rect width="1200" height="460" fill="#0f1324"/>';
  palette.forEach((c, i) => {
    const x = pad + i * (sw + gap);
    const hex = toHex(c);
    const lum = luminance(c);
    const textFill = lum > 0.35 ? '#101425' : '#ffffff';
    s += '<rect x="' + x + '" y="' + pad + '" width="' + sw + '" height="300" rx="20" fill="' + hex + '"/>';
    s += '<text x="' + (x + 18) + '" y="' + (pad + 50) + '" font-family="ui-sans-serif,system-ui,sans-serif" font-size="24" font-weight="700" fill="' + textFill + '">' + hex + '</text>';
    s += '<text x="' + x + '" y="' + (pad + 340) + '" font-family="ui-sans-serif,system-ui,sans-serif" font-size="20" fill="#c7cde6">' + toRgbString(c) + '</text>';
  });
  s += '<text x="' + pad + '" y="' + (H - 18) + '" font-family="ui-sans-serif,system-ui,sans-serif" font-size="16" fill="#8d96b8">SpecForge · ' + esc(T.kicker) + ' · ' + esc(T.harmony[cfg.harmony] || cfg.harmony) + '</text></svg>';
  return s;
}
$('svgBtn').addEventListener('click', () => {
  try {
    const blob = new Blob([buildSvg()], { type: 'image/svg+xml;charset=utf-8' });
    download(blob, 'palette.svg');
    $('toast').textContent = T.svgDone;
  } catch (err) { $('toast').textContent = T.exportFail; }
});
$('pngBtn').addEventListener('click', () => {
  try {
    const W = 1200, H = 460, pad = 36, gap = 12;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    if (!ctx) { $('toast').textContent = T.exportFail; return; }
    ctx.fillStyle = '#0f1324'; ctx.fillRect(0, 0, W, H);
    const n = palette.length;
    const sw = (W - pad * 2 - gap * (n - 1)) / n;
    ctx.textBaseline = 'alphabetic';
    palette.forEach((col, i) => {
      const x = pad + i * (sw + gap);
      const hex = toHex(col);
      const lum = luminance(col);
      ctx.fillStyle = hex;
      const r = 20, y = pad, h = 300, w = sw;
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = lum > 0.35 ? '#101425' : '#ffffff';
      ctx.font = '700 24px system-ui, sans-serif';
      ctx.fillText(hex, x + 18, pad + 46);
      ctx.fillStyle = '#c7cde6';
      ctx.font = '400 19px system-ui, sans-serif';
      ctx.fillText(toRgbString(col), x, pad + 340);
    });
    ctx.fillStyle = '#8d96b8'; ctx.font = '400 16px system-ui, sans-serif';
    ctx.fillText('SpecForge · ' + T.kicker + ' · ' + (T.harmony[cfg.harmony] || cfg.harmony), pad, H - 18);
    c.toBlob((blob) => {
      if (!blob) { $('toast').textContent = T.exportFail; return; }
      download(blob, 'palette.png');
      $('toast').textContent = T.pngDone;
    }, 'image/png');
  } catch (err) { $('toast').textContent = T.exportFail; }
});
$('shareBtn').addEventListener('click', () => {
  const hash = '#palette=' + encodeURIComponent([toHex(baseRgb), cfg.harmony, palette.length, cfg.format].join('|'));
  let link = hash;
  try { if (location.protocol === 'http:' || location.protocol === 'https:') link = location.href.split('#')[0] + hash; } catch (err) {}
  const done = () => { $('toast').textContent = T.shareDone + ' · ' + link; };
  const fail = () => { $('toast').textContent = T.shareFail + ' ' + link; };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done).catch(fail);
    else fail();
  } catch (err) { fail(); }
});
palette = buildPalette(baseRgb);
renderPalette();
`;

  return appShell({
    lang: en ? 'en' : 'zh',
    title: input.name,
    theme,
    css,
    body,
    script,
  });
}
