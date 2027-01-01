import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf, type WebTheme } from '../kit';

export interface PortfolioInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    owner: string;
    role: string;
    layout: string;
    accent: string;
    showContact: boolean;
  };
}

export function renderPortfolio(input: PortfolioInput): string {
  const en = input.lang === 'en';
  const theme: WebTheme = themeOf(input.theme);
  const o = input.options;
  const t = en
    ? {
        skip: 'Skip to portfolio',
        kicker: 'Selected work',
        available: 'Open to new projects',
        intro: 'I design and build calm, useful digital products — from first sketch to shipped interface.',
        filters: 'Filter projects',
        all: 'All',
        product: 'Product',
        system: 'System',
        brand: 'Brand',
        showing: 'Showing {a} of {b} projects',
        view: 'View case study',
        save: 'Save project',
        saved: 'Saved',
        savedCount: '{n} saved',
        share: 'Copy page summary',
        shareDone: 'Summary copied to clipboard',
        shareFail: 'Summary ready:',
        contact: 'Let’s work together',
        contactBody: 'Have a product idea or a team that needs a design partner? Drop a line.',
        copyEmail: 'Copy email',
        emailCopied: 'Email copied',
        savedToast: 'Project saved locally',
        removedToast: 'Removed from saved',
        close: 'Close',
        role: 'Role',
        year: 'Year',
        outcomes: 'Outcomes',
        savedHeading: 'Saved projects',
        empty: 'No projects match this filter yet.',
        modalAria: 'Project details',
        cardAria: 'Project',
        introAria: 'About',
      }
    : {
        skip: '跳到作品集',
        kicker: '精选作品',
        available: '可承接新项目',
        intro: '我设计与开发克制、好用的数字产品——从第一张草图到最终上线的界面。',
        filters: '筛选项目',
        all: '全部',
        product: '产品',
        system: '系统',
        brand: '品牌',
        showing: '显示 {a} / {b} 个项目',
        view: '查看案例',
        save: '收藏项目',
        saved: '已收藏',
        savedCount: '{n} 个收藏',
        share: '复制主页简介',
        shareDone: '简介已复制到剪贴板',
        shareFail: '简介已生成：',
        contact: '一起做点好东西',
        contactBody: '有产品想法，或者团队正需要设计伙伴？欢迎来信。',
        copyEmail: '复制邮箱',
        emailCopied: '邮箱已复制',
        savedToast: '已收藏到本地',
        removedToast: '已取消收藏',
        close: '关闭',
        role: '角色',
        year: '年份',
        outcomes: '成果',
        savedHeading: '已收藏项目',
        empty: '这个筛选条件下暂时没有项目。',
        modalAria: '项目详情',
        cardAria: '项目',
        introAria: '关于',
      };

  const projects = [
    {
      id: 'northwind',
      tag: 'product',
      year: '2026',
      name: { en: 'Northwind Banking App', zh: 'Northwind 银行 App' },
      blurb: {
        en: 'A calm mobile banking experience that turns six scattered tools into one clear daily flow.',
        zh: '一套克制的移动银行体验，把六个分散的工具合并成一个清晰的日常流程。',
      },
      role: { en: 'Product design · Prototyping', zh: '产品设计 · 原型验证' },
      detail: {
        en: 'Starting from twelve customer interviews, I mapped the weekly money rituals people actually repeat, then rebuilt the information architecture around them. A tokenized component set kept design and engineering aligned through three releases.',
        zh: '从 12 场用户访谈出发，我梳理了人们每周真实重复的财务习惯，并据此重构信息架构；一套令牌化的组件库让设计与工程在三个版本中保持一致。',
      },
      outcomes: {
        en: ['38% faster bill payments', '4.7 average app rating', '12 reusable flow templates'],
        zh: ['账单支付提速 38%', '应用评分 4.7', '沉淀 12 套可复用流程模板'],
      },
      grad: 'linear-gradient(135deg,#1e3a8a,#3b82f6 55%,#93c5fd)',
    },
    {
      id: 'atlas',
      tag: 'system',
      year: '2025',
      name: { en: 'Atlas Design System', zh: 'Atlas 设计系统' },
      blurb: {
        en: 'A 70-component system and living documentation that lets four squads ship consistent interfaces.',
        zh: '包含 70 个组件与动态文档的设计系统，帮助四个团队交付一致的界面。',
      },
      role: { en: 'Design systems lead', zh: '设计系统负责人' },
      detail: {
        en: 'Atlas began as an audit of 140 inconsistent buttons. It grew into shared tokens, accessible component recipes and a contribution guide, with every pattern documented in both English and Chinese.',
        zh: 'Atlas 始于对 140 个不一致按钮的盘点，随后发展为共享令牌、无障碍组件规范与贡献指南，每个模式都提供中英双语文档。',
      },
      outcomes: {
        en: ['70 documented components', 'AA contrast across themes', '40% less UI rework'],
        zh: ['70 个组件全部文档化', '主题全面达到 AA 对比度', '界面返工减少 40%'],
      },
      grad: 'linear-gradient(135deg,#0f766e,#14b8a6 55%,#99f6e4)',
    },
    {
      id: 'harbor',
      tag: 'brand',
      year: '2026',
      name: { en: 'Harbor Film Festival', zh: '海港电影节' },
      blurb: {
        en: 'Identity, motion toolkit and ticketing microsite for an independent seaside film festival.',
        zh: '为独立海边电影节打造的品牌识别、动态工具包与票务微站。',
      },
      role: { en: 'Brand & motion direction', zh: '品牌与动态指导' },
      detail: {
        en: 'A restless tide mark became the festival’s anchor: one shape that stretches into posters, stings and ticket stubs. The system stays legible on a phone screen at midnight.',
        zh: '一道起伏的潮汐符号成为电影节的视觉锚点：同一个形状延展成海报、片头与票根，在深夜的手机屏幕上也清晰可辨。',
      },
      outcomes: {
        en: ['120k festival visitors', '28-piece motion kit', 'Sold out opening night'],
        zh: ['12 万电影节观众', '28 件动态素材包', '开幕夜售罄'],
      },
      grad: 'linear-gradient(135deg,#9d174d,#f43f5e 55%,#fdba74)',
    },
  ];

  const css = `
${creditCss()}
.wrap{width:min(100%,1000px);margin:0 auto;padding:clamp(14px,3vw,32px) clamp(12px,3vw,24px) 0}
.wrap[data-accent="cobalt"]{--acc:#60a5fa;--acc-soft:rgba(96,165,250,.16)}
.wrap[data-accent="ember"]{--acc:#fb923c;--acc-soft:rgba(251,146,60,.16)}
.wrap[data-accent="mint"]{--acc:#34d399;--acc-soft:rgba(52,211,153,.16)}
.hero{border:1px solid var(--line);border-radius:calc(var(--radius) + 8px);background:linear-gradient(145deg,var(--acc-soft),var(--surface) 55%);padding:clamp(18px,4vw,38px);box-shadow:0 26px 60px -48px rgba(0,0,0,.55)}
.heroTop{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:clamp(12px,2.6vw,20px)}
.kicker{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:8px}
.kicker::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--acc);box-shadow:0 0 0 4px var(--acc-soft)}
.pill{font-size:11.5px;font-weight:650;border-radius:999px;padding:4px 10px;background:color-mix(in srgb,var(--acc) 20%,transparent);border:1px solid color-mix(in srgb,var(--acc) 42%,var(--line));white-space:nowrap}
h1{margin:0 0 6px;font-size:clamp(32px,7vw,58px);line-height:1.02;letter-spacing:-.035em;overflow-wrap:anywhere}
.role{margin:0 0 10px;font-size:clamp(14px,2.2vw,17px);font-weight:650;color:var(--acc);overflow-wrap:anywhere}
.intro{margin:0;max-width:38em;color:var(--muted);font-size:clamp(13.5px,2vw,15.5px);line-height:1.6;overflow-wrap:anywhere}
.heroActions{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}
.btn{border:1px solid var(--line);border-radius:999px;padding:9px 15px;font-size:13px;font-weight:650;background:var(--surface);color:var(--ink);transition:transform .15s}
.btn:hover{transform:translateY(-1px)}
.btn.primary{background:var(--acc);color:#08101f;border-color:transparent}
.sectionHead{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin:clamp(18px,3.4vw,28px) 0 10px}
.sectionHead h2{margin:0;font-size:clamp(18px,2.8vw,22px);letter-spacing:-.01em}
.count{font-size:12px;color:var(--muted)}
.filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.chip{border:1px solid var(--line);border-radius:999px;padding:7px 13px;font-size:12.5px;font-weight:650;background:var(--surface);color:var(--ink)}
.chip[aria-pressed="true"]{background:var(--acc);color:#08101f;border-color:transparent}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.grid.editorial{grid-template-columns:1fr;gap:14px}
.proj{position:relative;display:flex;flex-direction:column;border:1px solid var(--line);border-radius:calc(var(--radius) + 2px);background:var(--surface);overflow:hidden;min-width:0}
.grid.editorial .proj{flex-direction:row;align-items:stretch}
.cover{height:130px;background:var(--grad);position:relative;flex:0 0 auto}
.cover::after{content:'';position:absolute;inset:0;background:linear-gradient(120deg,rgba(255,255,255,.16),transparent 45%),repeating-linear-gradient(135deg,rgba(255,255,255,.08) 0 2px,transparent 2px 12px)}
.grid.editorial .cover{width:34%;min-width:112px;height:auto;min-height:150px}
.pbody{padding:14px;display:flex;flex-direction:column;flex:1;min-width:0}
.ptop{display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:4px}
.pname{margin:0;font-size:16px;line-height:1.25;letter-spacing:-.01em;overflow-wrap:anywhere}
.pyear{font-size:11px;color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}
.pblurb{margin:0 0 12px;font-size:12.5px;line-height:1.5;color:var(--muted);overflow-wrap:anywhere;flex:1}
.pfoot{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.link{border:1px solid var(--line);border-radius:999px;padding:6px 11px;font-size:12px;font-weight:650;background:var(--bg);color:var(--ink)}
.link:hover{border-color:var(--acc)}
.save{width:32px;height:32px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;font-size:15px;background:var(--surface);color:var(--muted);line-height:1}
.save[aria-pressed="true"]{color:var(--acc);border-color:var(--acc);background:var(--acc-soft)}
.contact{margin-top:20px;border:1px solid var(--line);border-radius:calc(var(--radius) + 2px);background:var(--surface);padding:clamp(16px,3vw,24px);display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}
.contact h2{margin:0 0 4px;font-size:clamp(17px,2.6vw,20px)}
.contact p{margin:0;font-size:13px;color:var(--muted);max-width:36em;overflow-wrap:anywhere}
.email{font-weight:650;color:var(--acc)}
.toast{min-height:18px;font-size:12.5px;color:var(--muted);margin:10px 0 0;overflow-wrap:anywhere}
.modal{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:14px;background:rgba(5,8,18,.62);backdrop-filter:blur(4px)}
.modal[hidden]{display:none}
.dialog{width:min(560px,100%);max-height:86vh;overflow:auto;border:1px solid var(--line);border-radius:calc(var(--radius) + 4px);background:var(--surface);padding:clamp(16px,3.4vw,26px);box-shadow:0 30px 80px -30px rgba(0,0,0,.65)}
.dialogHead{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;margin-bottom:8px}
.dialog h2{margin:0;font-size:clamp(20px,4vw,26px);line-height:1.15;letter-spacing:-.02em;overflow-wrap:anywhere}
.close{width:34px;height:34px;border-radius:50%;border:1px solid var(--line);font-size:18px;line-height:1;flex:0 0 auto;background:var(--bg);color:var(--ink)}
.dialog .meta{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px}
.tag{font-size:11.5px;border-radius:999px;border:1px solid var(--line);padding:3px 9px;color:var(--muted)}
.dialog p{margin:0 0 12px;font-size:13.5px;line-height:1.65;color:var(--muted);overflow-wrap:anywhere}
.dialog ul{margin:0;padding-left:18px;display:grid;gap:5px;font-size:13px;line-height:1.5}
.band{height:90px;border-radius:14px;background:var(--grad);margin-bottom:14px}
.emptyState{border:1px dashed var(--line);border-radius:16px;padding:22px;text-align:center;font-size:13px;color:var(--muted)}
@media (max-width:760px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.editorial{grid-template-columns:1fr}}
@media (max-width:520px){.grid{grid-template-columns:1fr}.grid.editorial .proj{flex-direction:column}.grid.editorial .cover{width:auto;min-height:100px;height:100px}.contact{align-items:flex-start}}
`;

  const body = `
<a class="skip-link" href="#portfolioMain">${escapeHtml(t.skip)}</a>
<div class="wrap" data-accent="${escapeHtml(o.accent)}" id="portfolioMain">
  <section class="hero" aria-labelledby="ownerName">
    <div class="heroTop">
      <div class="kicker">${escapeHtml(t.kicker)}</div>
      <span class="pill">${escapeHtml(t.available)}</span>
    </div>
    <h1 id="ownerName">${escapeHtml(o.owner)}</h1>
    <p class="role">${escapeHtml(o.role)}</p>
    <p class="intro">${escapeHtml(t.intro)}</p>
    <div class="heroActions">
      <button class="btn primary" id="shareBtn" type="button">${escapeHtml(t.share)}</button>
      <span class="count" id="savedCount" aria-live="polite" style="align-self:center"></span>
    </div>
  </section>

  <div class="sectionHead">
    <h2>${escapeHtml(t.kicker)}</h2>
    <span class="count" id="resultCount" aria-live="polite"></span>
  </div>
  <div class="filters" role="group" aria-label="${escapeHtml(t.filters)}">
    <button class="chip" type="button" data-filter="all" aria-pressed="true">${escapeHtml(t.all)}</button>
    <button class="chip" type="button" data-filter="product" aria-pressed="false">${escapeHtml(t.product)}</button>
    <button class="chip" type="button" data-filter="system" aria-pressed="false">${escapeHtml(t.system)}</button>
    <button class="chip" type="button" data-filter="brand" aria-pressed="false">${escapeHtml(t.brand)}</button>
  </div>
  <div class="grid${o.layout === 'editorial' ? ' editorial' : ''}" id="projectGrid"></div>
  <p class="emptyState" id="emptyState" hidden>${escapeHtml(t.empty)}</p>

  ${o.showContact ? `<section class="contact" aria-labelledby="contactTitle">
    <div>
      <h2 id="contactTitle">${escapeHtml(t.contact)}</h2>
      <p>${escapeHtml(t.contactBody)} <span class="email" id="emailText">hello@averychen.design</span></p>
    </div>
    <button class="btn" id="copyEmail" type="button">${escapeHtml(t.copyEmail)}</button>
  </section>` : ''}
  <p class="toast" id="toast" role="status" aria-live="polite"></p>
</div>

<div class="modal" id="projectModal" hidden>
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="modalTitle" tabindex="-1">
    <div class="dialogHead">
      <h2 id="modalTitle"></h2>
      <button class="close" id="modalClose" type="button" aria-label="${escapeHtml(t.close)}">×</button>
    </div>
    <div class="band" id="modalBand" aria-hidden="true"></div>
    <div class="meta" id="modalMeta"></div>
    <p id="modalDetail"></p>
    <h3 style="margin:0 0 6px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)">${escapeHtml(t.outcomes)}</h3>
    <ul id="modalOutcomes"></ul>
  </div>
</div>
${creditLine(input.lang, input.name)}
`;

  const localizedProjects = projects.map((p) => ({
    id: p.id,
    tag: p.tag,
    year: p.year,
    name: en ? p.name.en : p.name.zh,
    blurb: en ? p.blurb.en : p.blurb.zh,
    role: en ? p.role.en : p.role.zh,
    detail: en ? p.detail.en : p.detail.zh,
    outcomes: en ? p.outcomes.en : p.outcomes.zh,
    grad: p.grad,
  }));
  const script = `
const cfg = ${jsonForScript(o)};
const APP_NAME = ${jsonForScript(input.name)};
const T = ${jsonForScript(t)};
const LANG = ${en ? "'en'" : "'zh'"};
const PROJECTS = ${jsonForScript(localizedProjects)};
const KEY = 'sfweb:portfolio:portfolio:' + APP_NAME;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  read() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } },
  write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
};
const saved = store.read();
let savedIds = saved && Array.isArray(saved.saved) ? saved.saved.filter((x) => typeof x === 'string') : [];
let filter = 'all';
let lastFocus = null;
function saveState() { store.write({ saved: savedIds }); }
function updateSavedCount() {
  $('savedCount').textContent = T.savedCount.replace('{n}', String(savedIds.length));
}
function renderProjects() {
  const list = PROJECTS.filter((p) => filter === 'all' || p.tag === filter);
  $('resultCount').textContent = T.showing.replace('{a}', String(list.length)).replace('{b}', String(PROJECTS.length));
  const grid = $('projectGrid');
  if (!list.length) { grid.innerHTML = ''; $('emptyState').hidden = false; return; }
  $('emptyState').hidden = true;
  grid.innerHTML = list.map((p) => {
    const isSaved = savedIds.indexOf(p.id) !== -1;
    return '<article class="proj" data-id="' + esc(p.id) + '" aria-label="' + esc(T.cardAria) + '">' +
      '<div class="cover" style="--grad:' + esc(p.grad) + '" aria-hidden="true"></div>' +
      '<div class="pbody"><div class="ptop"><h3 class="pname">' + esc(p.name) + '</h3><span class="pyear">' + esc(p.year) + '</span></div>' +
      '<p class="pblurb">' + esc(p.blurb) + '</p>' +
      '<div class="pfoot"><button class="link" type="button" data-open="' + esc(p.id) + '">' + esc(T.view) + '</button>' +
      '<button class="save" type="button" data-save="' + esc(p.id) + '" aria-pressed="' + (isSaved ? 'true' : 'false') + '" aria-label="' + esc(T.save) + '" title="' + esc(isSaved ? T.saved : T.save) + '">' + (isSaved ? '★' : '☆') + '</button></div></div></article>';
  }).join('');
}
function openProject(id) {
  const p = PROJECTS.find((x) => x.id === id);
  if (!p) return;
  lastFocus = document.activeElement;
  $('modalTitle').textContent = p.name;
  $('modalBand').style.background = p.grad;
  $('modalMeta').innerHTML = '<span class="tag">' + esc(T.role) + ': ' + esc(p.role) + '</span><span class="tag">' + esc(T.year) + ': ' + esc(p.year) + '</span><span class="tag">' + esc(T[p.tag] || p.tag) + '</span>';
  $('modalDetail').textContent = p.detail;
  $('modalOutcomes').innerHTML = p.outcomes.map((x) => '<li>' + esc(x) + '</li>').join('');
  $('projectModal').hidden = false;
  document.body.style.overflow = 'hidden';
  const dialog = $('projectModal').querySelector('.dialog');
  if (dialog) dialog.focus();
}
function closeModal() {
  if ($('projectModal').hidden) return;
  $('projectModal').hidden = true;
  document.body.style.overflow = '';
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
$('projectGrid').addEventListener('click', (e) => {
  const open = e.target.closest('[data-open]');
  if (open) { openProject(open.getAttribute('data-open')); return; }
  const sv = e.target.closest('[data-save]');
  if (sv) {
    const id = sv.getAttribute('data-save');
    const idx = savedIds.indexOf(id);
    if (idx === -1) { savedIds.push(id); $('toast').textContent = T.savedToast; }
    else { savedIds.splice(idx, 1); $('toast').textContent = T.removedToast; }
    saveState(); renderProjects(); updateSavedCount();
  }
});
document.querySelector('.filters').addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b) return;
  filter = b.getAttribute('data-filter');
  document.querySelectorAll('.filters .chip').forEach((c) => c.setAttribute('aria-pressed', c === b ? 'true' : 'false'));
  renderProjects();
});
$('modalClose').addEventListener('click', closeModal);
$('projectModal').addEventListener('click', (e) => { if (e.target === $('projectModal')) closeModal(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
  if (e.key === 'Tab' && !$('projectModal').hidden) {
    const focusables = $('projectModal').querySelectorAll('button, [href], input, select, textarea');
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
$('shareBtn').addEventListener('click', () => {
  const text = cfg.owner + ' — ' + cfg.role + ' · ' + T.intro;
  const done = () => { $('toast').textContent = T.shareDone; };
  const fail = () => { $('toast').textContent = T.shareFail + ' ' + text; };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fail);
    else fail();
  } catch (e) { fail(); }
});
if ($('copyEmail')) {
  $('copyEmail').addEventListener('click', () => {
    const email = $('emailText').textContent.trim();
    const done = () => { $('toast').textContent = T.emailCopied + ': ' + email; };
    const fail = () => { $('toast').textContent = email; };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(email).then(done).catch(fail);
      else fail();
    } catch (e) { fail(); }
  });
}
renderProjects();
updateSavedCount();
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
