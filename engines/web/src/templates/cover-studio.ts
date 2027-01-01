import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf } from '../kit';

export interface CoverStudioInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    ratio: string;
    kicker: string;
    palette: string;
    style: string;
    align: string;
    texture: boolean;
  };
}

interface Palette {
  id: string;
  bg1: string;
  bg2: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  dark: boolean;
}

const PALETTES: Record<string, Palette> = {
  aurora: { id: 'aurora', bg1: '#080d22', bg2: '#182a63', ink: '#f6f9ff', muted: '#b7c3e6', accent: '#7cf7d4', accent2: '#8aa4ff', dark: true },
  sunset: { id: 'sunset', bg1: '#240d1c', bg2: '#7c2f29', ink: '#fff7ee', muted: '#f0c9b8', accent: '#ffb36b', accent2: '#ff6f91', dark: true },
  mono: { id: 'mono', bg1: '#0f0f10', bg2: '#26262a', ink: '#f5f4ee', muted: '#b9b7ae', accent: '#f5f4ee', accent2: '#b9b7ae', dark: true },
  forest: { id: 'forest', bg1: '#07150f', bg2: '#1d3a2c', ink: '#f2fbf5', muted: '#a8c9b7', accent: '#96e6a6', accent2: '#e8d77e', dark: true },
};

const RATIOS: Record<string, { w: number; h: number; label: string; maxLines: number }> = {
  '1:1': { w: 1080, h: 1080, label: '1:1', maxLines: 4 },
  '4:5': { w: 1080, h: 1350, label: '4:5', maxLines: 4 },
  '16:9': { w: 1600, h: 900, label: '16:9', maxLines: 3 },
  '9:16': { w: 1080, h: 1920, label: '9:16', maxLines: 5 },
};

function isWide(ch: string): boolean {
  return /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(ch);
}

function emWidth(text: string): number {
  let total = 0;
  for (const ch of Array.from(text)) {
    if (isWide(ch)) total += 1;
    else if (ch === ' ') total += 0.28;
    else if (/[ilI.,'!|:;]/.test(ch)) total += 0.3;
    else if (/[mwMW@#%]/.test(ch)) total += 0.84;
    else if (/[A-Z]/.test(ch)) total += 0.68;
    else total += 0.56;
  }
  return total;
}

function wrapByEm(text: string, maxEm: number): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const tokens = clean.match(/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]|[^\s\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]+|\s+/g) ?? [];
  const lines: string[] = [];
  let line = '';
  let lineEm = 0;
  const pushLine = () => {
    if (line.trim()) lines.push(line.trim());
    line = '';
    lineEm = 0;
  };
  for (const raw of tokens) {
    const token = raw;
    if (/^\s+$/.test(token)) {
      if (line && !line.endsWith(' ')) {
        line += ' ';
        lineEm += 0.28;
      }
      continue;
    }
    const tw = emWidth(token);
    if (lineEm + tw > maxEm && line.trim()) {
      pushLine();
      // 单个超长英文单词：按字符拆开
      if (tw > maxEm) {
        let chunk = '';
        let cw = 0;
        for (const ch of Array.from(token)) {
          const w = emWidth(ch);
          if (cw + w > maxEm && chunk) {
            lines.push(chunk);
            chunk = '';
            cw = 0;
          }
          chunk += ch;
          cw += w;
        }
        line = chunk;
        lineEm = cw;
        continue;
      }
    }
    line += token;
    lineEm += tw;
  }
  pushLine();
  return lines;
}

function fitText(
  text: string,
  contentWidth: number,
  baseSize: number,
  minSize: number,
  maxLines: number,
): { size: number; lines: string[]; lineHeight: number } {
  for (let size = Math.round(baseSize); size >= minSize; size -= 2) {
    const maxEm = contentWidth / size;
    const lines = wrapByEm(text, maxEm);
    if (lines.length <= maxLines && lines.every((l) => emWidth(l) * size <= contentWidth + 1)) {
      return { size, lines: lines.length ? lines : [''], lineHeight: Math.round(size * 1.08) };
    }
  }
  const size = minSize;
  const lines = wrapByEm(text, contentWidth / size);
  while (lines.length > maxLines) lines.pop();
  return { size, lines, lineHeight: Math.round(size * 1.08) };
}

function paletteFor(id: string): Palette {
  return PALETTES[id] ?? PALETTES.aurora!;
}

function sizeFor(id: string) {
  return RATIOS[id] ?? RATIOS['4:5']!;
}

export function renderCoverStudio(input: CoverStudioInput): string {
  const en = input.lang === 'en';
  const theme = themeOf(input.theme);
  const o = input.options;
  const ui = en
    ? {
        skip: 'Skip to cover preview',
        png: 'Download PNG',
        svg: 'Download SVG',
        pngSaved: 'PNG image downloaded',
        svgSaved: 'SVG file downloaded',
        pngFailed: 'PNG export failed — please try again',
        svgFailed: 'SVG export failed — please try again',
        sizeLabel: 'Canvas',
        styleLabel: 'Style',
        paletteLabel: 'Palette',
        coverAria: 'Cover preview',
        hint: 'The preview is vector-crisp at any size · PNG is rendered locally at full resolution',
        styleNames: { editorial: 'Editorial', bold: 'Bold', minimal: 'Minimal' },
        paletteNames: { aurora: 'Aurora', sunset: 'Sunset', mono: 'Mono', forest: 'Forest' },
      }
    : {
        skip: '跳到封面预览',
        png: '下载 PNG',
        svg: '下载 SVG',
        pngSaved: 'PNG 图片已下载',
        svgSaved: 'SVG 文件已下载',
        pngFailed: 'PNG 导出失败，请重试',
        svgFailed: 'SVG 导出失败，请重试',
        sizeLabel: '画布',
        styleLabel: '风格',
        paletteLabel: '配色',
        coverAria: '封面预览',
        hint: '预览为矢量渲染，任意尺寸都清晰 · PNG 在本地按全分辨率生成',
        styleNames: { editorial: '杂志', bold: '醒目', minimal: '极简' },
        paletteNames: { aurora: '极光', sunset: '落日', mono: '黑白', forest: '森林' },
      };

  const pal = paletteFor(o.palette);
  const dim = sizeFor(o.ratio);
  const style = ['editorial', 'bold', 'minimal'].includes(o.style) ? o.style : 'editorial';
  const alignCenter = o.align === 'center';
  const W = dim.w;
  const H = dim.h;
  const min = Math.min(W, H);
  const P = Math.round(min * 0.085);
  const contentW = W - P * 2;
  const title = input.name || (en ? 'Untitled' : '未命名');
  const subtitle = input.tagline || '';
  const kicker = (o.kicker || '').trim();
  // 标题与副标题：按文字长度自动选字号与折行
  const titleBase = min * (style === 'bold' ? 0.155 : style === 'minimal' ? 0.108 : 0.13);
  const titleMin = Math.max(38, Math.round(min * 0.056));
  const titleFit = fitText(title, contentW, titleBase, titleMin, dim.maxLines);
  const subBase = min * (style === 'bold' ? 0.052 : 0.046);
  const subMin = Math.max(24, Math.round(min * 0.03));
  const subFit = subtitle ? fitText(subtitle, contentW, subBase, subMin, 3) : { size: subMin, lines: [], lineHeight: 0 };
  const titleLH = titleFit.lineHeight;
  const subLH = subFit.lineHeight;
  const gap = subFit.lines.length ? Math.round(min * 0.04) : 0;
  const blockH = titleFit.lines.length * titleLH + gap + (subFit.lines.length ? subFit.lines.length * subLH : 0);
  const blockBottom = H - P - Math.round(min * 0.13);
  let y = blockBottom - blockH + Math.round(titleFit.size * 0.82);
  const titleBaselines: number[] = [];
  for (let i = 0; i < titleFit.lines.length; i++) {
    titleBaselines.push(y + i * titleLH);
  }
  const subStart = blockBottom - (subFit.lines.length ? subFit.lines.length * subLH : 0) + Math.round(subFit.size * 0.8);
  const anchor = alignCenter ? 'middle' : 'start';
  const tx = alignCenter ? Math.round(W / 2) : P;
  const titleFamily =
    style === 'editorial'
      ? "Georgia, 'Times New Roman', 'Songti SC', 'SimSun', serif"
      : "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif";
  const titleWeight = style === 'bold' ? 900 : style === 'minimal' ? 300 : 700;
  const titleSpacing = style === 'minimal' ? '-1' : style === 'bold' ? '-2' : '-1.5';

  // 底部与顶部坐标
  const footerLineY = H - P - Math.round(min * 0.032);
  const footerY = H - P;
  const kickerY = P + Math.round(min * 0.064);
  const accentBarW = Math.round(min * 0.055);
  const accentBarH = Math.max(4, Math.round(min * 0.006));
  const accentBarY = P + Math.round(min * 0.016);
  const ruleY = kickerY + Math.round(min * 0.028);
  const cornerR = Math.round(min * 0.022);

  const titleSvg = titleFit.lines
    .map(
      (line, i) =>
        `<text x="${tx}" y="${titleBaselines[i]}" text-anchor="${anchor}" font-family="${titleFamily}" font-size="${titleFit.size}" font-weight="${titleWeight}" letter-spacing="${titleSpacing}" fill="${pal.ink}">${escapeHtml(line)}</text>`,
    )
    .join('\n    ');
  const subSvg = subFit.lines
    .map(
      (line, i) =>
        `<text x="${tx}" y="${subStart + i * subLH}" text-anchor="${anchor}" font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif" font-size="${subFit.size}" font-weight="500" fill="${pal.muted}">${escapeHtml(line)}</text>`,
    )
    .join('\n    ');

  const kickerSvg = kicker
    ? `<text x="${tx}" y="${kickerY}" text-anchor="${anchor}" font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', 'PingFang SC', sans-serif" font-size="${Math.round(min * 0.026)}" font-weight="700" letter-spacing="${Math.round(min * 0.0042)}" fill="${pal.accent}">${escapeHtml(kicker.toUpperCase())}</text>`
    : '';

  const decor =
    style === 'bold'
      ? `
    <g opacity="0.92">
      <circle cx="${Math.round(W * 0.84)}" cy="${Math.round(H * 0.16)}" r="${Math.round(min * 0.26)}" fill="url(#accentGrad)"/>
      <rect x="${Math.round(W * 0.62)}" y="${Math.round(H * 0.39)}" width="${Math.round(W * 0.5)}" height="${Math.round(min * 0.085)}" rx="${Math.round(min * 0.012)}" fill="${pal.accent2}" opacity="0.86" transform="rotate(-13 ${Math.round(W * 0.86)} ${Math.round(H * 0.43)})"/>
      <circle cx="${Math.round(W * 0.08)}" cy="${Math.round(H * 0.9)}" r="${Math.round(min * 0.22)}" fill="${pal.accent}" opacity="0.14"/>
    </g>`
      : style === 'minimal'
        ? `
    <g fill="none" stroke="${pal.muted}" stroke-opacity="0.3" stroke-width="2">
      <rect x="${P - 20}" y="${P - 20}" width="${W - (P - 20) * 2}" height="${H - (P - 20) * 2}" rx="${cornerR + 6}"/>
    </g>
    <circle cx="${Math.round(W * 0.84)}" cy="${Math.round(H * 0.15)}" r="${Math.round(min * 0.09)}" fill="${pal.accent}" opacity="0.9"/>
    <circle cx="${Math.round(W * 0.84)}" cy="${Math.round(H * 0.15)}" r="${Math.round(min * 0.15)}" fill="none" stroke="${pal.accent}" stroke-opacity="0.35" stroke-width="2"/>`
        : `
    <g fill="none">
      <circle cx="${Math.round(W * 0.84)}" cy="${Math.round(H * 0.14)}" r="${Math.round(min * 0.3)}" stroke="${pal.accent}" stroke-opacity="0.34" stroke-width="${Math.round(min * 0.004)}"/>
      <circle cx="${Math.round(W * 0.84)}" cy="${Math.round(H * 0.14)}" r="${Math.round(min * 0.4)}" stroke="${pal.accent2}" stroke-opacity="0.18" stroke-width="2"/>
      <circle cx="${Math.round(W * 0.84)}" cy="${Math.round(H * 0.14)}" r="${Math.round(min * 0.5)}" stroke="${pal.accent}" stroke-opacity="0.1" stroke-width="2" stroke-dasharray="4 14"/>
    </g>
    <rect x="${Math.round(W * 0.84)}" y="${Math.round(H * 0.14)}" width="${Math.round(min * 0.3)}" height="${Math.round(min * 0.3)}" rx="${Math.round(min * 0.03)}" fill="${pal.accent}" opacity="0.09" transform="rotate(18 ${Math.round(W * 0.84)} ${Math.round(H * 0.14)})"/>`;

  const textureLayer = o.texture
    ? `
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#dots)" opacity="${style === 'minimal' ? '0.22' : '0.5'}"/>
  <path d="M ${P} ${ruleY + 14} L ${W - P} ${ruleY + 14}" stroke="${pal.ink}" stroke-opacity="0.12" stroke-width="1.5" stroke-dasharray="1 0"/>
  <g opacity="0.5" fill="none" stroke="${pal.ink}" stroke-opacity="0.16" stroke-width="2">
    <path d="M ${W - P - 120} ${P + 10} l 120 0 l 0 120"/>
    <path d="M ${P + 120} ${H - P - 8} l -120 0 l 0 -120"/>
  </g>`
    : '';

  const svg = `<svg id="coverSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeHtml(ui.coverAria)}" data-w="${W}" data-h="${H}" data-ratio="${dim.label}">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${pal.bg1}"/>
      <stop offset="1" stop-color="${pal.bg2}"/>
    </linearGradient>
    <radialGradient id="glowA" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${pal.accent}" stop-opacity="0.72"/>
      <stop offset="1" stop-color="${pal.accent}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowB" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${pal.accent2}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${pal.accent2}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${pal.accent}"/>
      <stop offset="1" stop-color="${pal.accent2}"/>
    </linearGradient>
    <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.35" fill="${pal.ink}" opacity="0.2"/>
    </pattern>
  </defs>
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#bgGrad)"/>
  <circle cx="${Math.round(W * 0.86)}" cy="${Math.round(H * 0.13)}" r="${Math.round(min * 0.62)}" fill="url(#glowA)"/>
  <circle cx="${Math.round(W * 0.08)}" cy="${Math.round(H * 0.94)}" r="${Math.round(min * 0.5)}" fill="url(#glowB)"/>
  ${decor}
  ${textureLayer}
  <g>
    <rect x="${alignCenter ? Math.round(W / 2 - accentBarW / 2) : P}" y="${accentBarY}" width="${accentBarW}" height="${accentBarH}" rx="${accentBarH / 2}" fill="${pal.accent}"/>
    ${kickerSvg}
  </g>
  <g>
    ${titleSvg}
    ${subSvg}
  </g>
  <g>
    <line x1="${P}" y1="${footerLineY}" x2="${W - P}" y2="${footerLineY}" stroke="${pal.ink}" stroke-opacity="0.24" stroke-width="1.5"/>
    <text x="${P}" y="${footerY}" font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${Math.round(min * 0.021)}" font-weight="650" letter-spacing="${Math.round(min * 0.003)}" fill="${pal.muted}">SPECFORGE · COVER STUDIO</text>
    <text x="${W - P}" y="${footerY}" text-anchor="end" font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${Math.round(min * 0.021)}" font-weight="600" fill="${pal.muted}">${dim.label} · ${W}×${H}</text>
  </g>
</svg>`;

  const css = `
${creditCss()}
.cs{width:min(1040px,100%);margin:0 auto;padding:clamp(16px,3.4vw,34px) clamp(14px,3.6vw,30px) 8px;min-height:100vh;display:flex;flex-direction:column}
.cs-top{display:flex;align-items:center;gap:14px;margin-bottom:16px;flex-wrap:wrap}
.cs-mark{width:46px;height:46px;flex:0 0 46px;border-radius:14px;display:grid;place-items:center;font-size:22px;font-weight:700;background:linear-gradient(135deg,var(--brand),#8aa4ff);color:var(--on-brand);box-shadow:0 10px 30px color-mix(in srgb,var(--brand) 28%,transparent)}
.cs-title{min-width:0}
.cs-top h1{font-size:clamp(19px,2.8vw,25px);line-height:1.15;margin:0;letter-spacing:-.01em;overflow-wrap:anywhere}
.cs-top p{margin:3px 0 0;color:var(--muted);font-size:13px;line-height:1.4}
.cs-actions{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}
.cs-btn{min-height:44px;padding:0 18px;border-radius:999px;border:1px solid var(--line);background:var(--surface2);font-weight:660;font-size:13.5px;display:inline-flex;align-items:center;gap:8px;transition:transform .12s,border-color .18s,filter .18s}
.cs-btn:hover{border-color:var(--brand)}
.cs-btn:active{transform:scale(.97)}
.cs-btn.primary{background:var(--brand);color:var(--on-brand);border-color:transparent;box-shadow:0 12px 30px color-mix(in srgb,var(--brand) 30%,transparent)}
.cs-btn.primary:hover{filter:brightness(1.06)}
.cs-stage{flex:1;display:flex;align-items:center;justify-content:center;padding:clamp(14px,2.6vw,26px);border-radius:26px;border:1px solid var(--line);background:radial-gradient(900px 500px at 50% 0%,color-mix(in srgb,var(--brand) 10%,transparent),transparent 70%),color-mix(in srgb,var(--surface) 82%,var(--bg));min-height:360px;position:relative;overflow:hidden}
.cs-stage::before{content:"";position:absolute;inset:0;background-image:linear-gradient(color-mix(in srgb,var(--ink) 5%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--ink) 5%,transparent) 1px,transparent 1px);background-size:32px 32px;mask-image:radial-gradient(ellipse at center,#000 30%,transparent 78%);pointer-events:none}
.cover-frame{position:relative;z-index:1;max-width:100%;border-radius:14px;overflow:hidden;box-shadow:0 34px 80px rgba(0,0,0,.45),0 4px 14px rgba(0,0,0,.25);line-height:0}
.cover-frame svg{display:block;width:auto;height:auto;max-width:100%;max-height:min(64vh,760px);border-radius:14px}
body[data-ratio="1:1"] .cover-frame svg{max-height:min(60vh,680px)}
body[data-ratio="16:9"] .cover-frame svg{max-height:min(52vh,560px)}
.cs-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px;padding:0 4px}
.cs-chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{font-size:11.5px;font-weight:640;padding:5px 10px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--muted);white-space:nowrap}
.cs-hint{font-size:12px;color:var(--muted);margin:0}
.toast{position:fixed;left:50%;bottom:22px;transform:translate(-50%,16px);background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:999px;font-size:13px;font-weight:600;opacity:0;pointer-events:none;transition:all .25s;z-index:30;max-width:calc(100vw - 32px);text-align:center}
.toast.is-on{opacity:1;transform:translate(-50%,0)}
@media (max-width:620px){
  .cs-actions{margin-left:0;width:100%}
  .cs-btn{flex:1;justify-content:center;padding:0 12px}
  .cs-stage{border-radius:20px;padding:12px}
  .cover-frame svg{max-height:56vh}
}
`;

  const chips = [
    `${dim.w} × ${dim.h}`,
    `${ui.styleNames[style as keyof typeof ui.styleNames] ?? style}`,
    `${ui.paletteNames[pal.id as keyof typeof ui.paletteNames] ?? pal.id}`,
  ];

  const body = `
<a class="skip-link" href="#cover-stage">${escapeHtml(ui.skip)}</a>
<main class="cs">
  <header class="cs-top">
    <div class="cs-mark" aria-hidden="true">▤</div>
    <div class="cs-title">
      <h1>${escapeHtml(input.name)}</h1>
      <p>${escapeHtml(input.tagline)}</p>
    </div>
    <div class="cs-actions">
      <button class="cs-btn" id="svgBtn" type="button">⌗ ${escapeHtml(ui.svg)}</button>
      <button class="cs-btn primary" id="pngBtn" type="button">⇩ ${escapeHtml(ui.png)}</button>
    </div>
  </header>
  <section class="cs-stage" id="cover-stage" aria-label="${escapeHtml(ui.coverAria)}">
    <div class="cover-frame" id="coverFrame">
      ${svg}
    </div>
  </section>
  <div class="cs-meta">
    <div class="cs-chips">
      <span class="chip">${escapeHtml(ui.sizeLabel)} ${escapeHtml(chips[0] ?? '')}</span>
      <span class="chip">${escapeHtml(ui.styleLabel)} ${escapeHtml(chips[1] ?? '')}</span>
      <span class="chip">${escapeHtml(ui.paletteLabel)} ${escapeHtml(chips[2] ?? '')}</span>
    </div>
    <p class="cs-hint">${escapeHtml(ui.hint)}</p>
  </div>
  ${creditLine(input.lang, input.name)}
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
</main>`;

  const cfg = jsonForScript({
    filename: 'cover-' + dim.label.replace(':', 'x') + '-' + style,
    width: W,
    height: H,
  });
  const labels = jsonForScript(ui);

  const script = `
const CFG = ${cfg};
const UI = ${labels};
document.body.dataset.ratio = ${JSON.stringify(dim.label)};
const svgEl = document.getElementById('coverSvg');
const toastEl = document.getElementById('toast');
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg; toastEl.classList.add('is-on');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('is-on'), 2300);
}
function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function serializeSvg() {
  const clone = svgEl.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(CFG.width));
  clone.setAttribute('height', String(CFG.height));
  return '<?xml version="1.0" encoding="UTF-8"?>\\n' + new XMLSerializer().serializeToString(clone);
}
function exportSvg() {
  try {
    const text = serializeSvg();
    downloadBlob(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }), CFG.filename + '.svg');
    toast(UI.svgSaved);
  } catch (e) { toast(UI.svgFailed); }
}
function exportPng() {
  try {
    const text = serializeSvg();
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = CFG.width; canvas.height = CFG.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('no 2d context');
        ctx.drawImage(img, 0, 0, CFG.width, CFG.height);
        canvas.toBlob((blob) => {
          if (!blob) { toast(UI.pngFailed); return; }
          downloadBlob(blob, CFG.filename + '.png');
          toast(UI.pngSaved);
        }, 'image/png');
      } catch (e) { toast(UI.pngFailed); }
    };
    img.onerror = () => { toast(UI.pngFailed); };
    img.src = url;
  } catch (e) { toast(UI.pngFailed); }
}
document.getElementById('pngBtn').addEventListener('click', exportPng);
document.getElementById('svgBtn').addEventListener('click', exportSvg);
`;

  return appShell({ lang: input.lang, title: input.name, theme, css, body, script });
}

export const COVER_RATIO_IDS = Object.keys(RATIOS);
export const COVER_PALETTE_IDS = Object.keys(PALETTES);
