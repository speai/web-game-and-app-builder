import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf, type WebTheme } from '../kit';

export interface SplitBillInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    currency: string;
    total: number;
    tipPct: number;
    people: number;
    roundUp: boolean;
  };
}

export function renderSplitBill(input: SplitBillInput): string {
  const en = input.lang === 'en';
  const theme: WebTheme = themeOf(input.theme);
  const o = input.options;
  const t = en
    ? {
        skip: 'Skip to split bill',
        kicker: 'Split bill',
        bill: 'Bill total',
        tip: 'Tip',
        people: 'People',
        fewer: 'Remove one person',
        more: 'Add one person',
        round: 'Round each share up',
        roundHint: 'Handy for cash; any extra stays in the group pot.',
        names: 'Names',
        person: 'Person',
        summary: 'Summary',
        totalWithTip: 'Total with tip',
        tipAmount: 'Tip',
        eachPays: 'Each person pays',
        roundNote: 'Rounding adds {x} to the pot',
        noRoundNote: 'Even split, no rounding',
        shares: 'Individual shares',
        copy: 'Copy summary',
        copied: 'Summary copied',
        copyFail: 'Summary ready:',
        csv: 'Export CSV',
        exported: 'CSV exported as split-bill.csv',
        reset: 'Reset',
        resetDone: 'Reset to the starting bill',
        step: 'people',
        billAria: 'Bill total',
        tipAria: 'Tip percentage',
        namesAria: 'Names of people sharing',
        sharesAria: 'Share per person',
      }
    : {
        skip: '跳到分账器',
        kicker: '分账器',
        bill: '账单总额',
        tip: '小费比例',
        people: '人数',
        fewer: '减少一人',
        more: '增加一人',
        round: '每人金额向上取整',
        roundHint: '方便线下收款，多出的部分留作下次聚餐基金。',
        names: '成员姓名',
        person: '成员',
        summary: '结算摘要',
        totalWithTip: '含小费总额',
        tipAmount: '小费',
        eachPays: '每人应付',
        roundNote: '取整多收 {x} 计入聚餐基金',
        noRoundNote: '平均分摊，不取整',
        shares: '每人明细',
        copy: '复制摘要',
        copied: '摘要已复制',
        copyFail: '摘要已生成：',
        csv: '导出 CSV',
        exported: '已导出 split-bill.csv',
        reset: '重置',
        resetDone: '已恢复到初始账单',
        step: '人',
        billAria: '账单总额',
        tipAria: '小费比例',
        namesAria: '分摊成员姓名',
        sharesAria: '每人应付金额',
      };

  const css = `
${creditCss()}
.wrap{width:min(100%,980px);margin:0 auto;padding:clamp(14px,3vw,30px) clamp(12px,3vw,24px) 0}
.kicker{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:8px}
.kicker::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--brand);box-shadow:0 0 0 4px color-mix(in srgb,var(--brand) 22%,transparent)}
h1{margin:6px 0 4px;font-size:clamp(26px,5vw,40px);line-height:1.1;letter-spacing:-.02em;overflow-wrap:anywhere}
.lead{margin:0 0 18px;color:var(--muted);font-size:clamp(13px,2vw,15px);overflow-wrap:anywhere}
.cols{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:14px;align-items:start}
.card{border:1px solid var(--line);border-radius:calc(var(--radius) + 4px);background:var(--surface);padding:clamp(14px,2.6vw,22px);min-width:0}
.card h2{margin:0 0 12px;font-size:15px;letter-spacing:.01em;color:var(--muted);font-weight:700;text-transform:uppercase}
.field{margin-bottom:14px;min-width:0}
.field>label{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:12.5px;font-weight:650;color:var(--muted);margin-bottom:6px}
.inputWrap{position:relative;display:flex;align-items:center}
.inputWrap .sym{position:absolute;left:12px;font-weight:700;color:var(--muted);pointer-events:none}
.inputWrap .suf{position:absolute;right:12px;font-size:12px;color:var(--muted);pointer-events:none}
input[type=number],input[type=text]{width:100%;min-width:0;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:11px 12px;font-size:15px;color:var(--ink);font-variant-numeric:tabular-nums}
.inputWrap input[type=number],.inputWrap input[type=text]{padding-left:30px;padding-right:44px}
input:focus{border-color:var(--brand)}
.stepper{display:flex;align-items:center;gap:10px;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:5px;width:fit-content;max-width:100%}
.stepper button{width:36px;height:36px;border-radius:9px;background:var(--surface);border:1px solid var(--line);font-size:19px;font-weight:700;line-height:1;color:var(--ink)}
.stepper strong{min-width:74px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums}
.toggleRow{display:flex;align-items:flex-start;gap:10px;border:1px solid var(--line);border-radius:12px;background:var(--bg);padding:10px 12px;margin-bottom:14px}
.toggleRow input{width:18px;height:18px;margin:2px 0 0;accent-color:var(--brand);flex:0 0 auto}
.toggleRow label{font-size:13.5px;font-weight:650;cursor:pointer}
.toggleRow small{display:block;font-weight:400;color:var(--muted);font-size:12px;line-height:1.4;margin-top:1px}
.names{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.nameRow{display:flex;align-items:center;gap:6px;min-width:0}
.nameRow span{flex:0 0 22px;font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.nameRow input{padding:9px 10px;font-size:13.5px}
.resultCard{background:linear-gradient(155deg,color-mix(in srgb,var(--brand) 17%,var(--surface)),var(--surface) 56%);position:sticky;top:14px}
.bigLabel{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0}
.big{font-size:clamp(34px,8vw,52px);font-weight:850;letter-spacing:-.03em;line-height:1.08;margin:2px 0 4px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.subStat{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);border-top:1px dashed var(--line);padding-top:10px;margin-top:10px}
.subStat b{color:var(--ink);font-variant-numeric:tabular-nums}
.note{font-size:12px;color:var(--muted);margin:6px 0 0;overflow-wrap:anywhere}
.shares{list-style:none;margin:14px 0 0;padding:0;display:grid;gap:6px;max-height:230px;overflow:auto}
.shares li{display:flex;justify-content:space-between;gap:10px;align-items:center;border:1px solid var(--line);border-radius:11px;background:var(--bg);padding:8px 11px;font-size:13px;min-width:0}
.shares .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.shares .amt{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.btn{border:1px solid var(--line);border-radius:999px;padding:9px 14px;font-size:13px;font-weight:650;background:var(--surface);color:var(--ink);transition:transform .15s}
.btn:hover{transform:translateY(-1px)}
.btn.primary{background:var(--brand);color:var(--on-brand);border-color:transparent}
.toast{min-height:18px;font-size:12.5px;color:var(--muted);margin:10px 0 0;overflow-wrap:anywhere}
@media (max-width:760px){.cols{grid-template-columns:1fr}.resultCard{position:static}}
@media (max-width:400px){.names{grid-template-columns:1fr}.stepper button{width:40px;height:40px}.btn{flex:1 1 auto;text-align:center}}
`;

  const body = `
<a class="skip-link" href="#billCard">${escapeHtml(t.skip)}</a>
<div class="wrap">
  <div class="kicker">${escapeHtml(t.kicker)}</div>
  <h1>${escapeHtml(input.name)}</h1>
  <p class="lead">${escapeHtml(input.tagline)}</p>

  <div class="cols">
    <section class="card" aria-labelledby="billTitle">
      <h2 id="billTitle">${escapeHtml(t.kicker)}</h2>
      <div class="field">
        <label for="billTotal">${escapeHtml(t.bill)}</label>
        <div class="inputWrap"><span class="sym" id="sym1">¥</span><input id="billTotal" type="number" inputmode="decimal" min="0" max="99999" step="0.01" aria-label="${escapeHtml(t.billAria)}" /></div>
      </div>
      <div class="field">
        <label for="tipInput">${escapeHtml(t.tip)} <span id="tipReadout">10%</span></label>
        <div class="inputWrap"><input id="tipInput" type="number" inputmode="numeric" min="0" max="30" step="1" aria-label="${escapeHtml(t.tipAria)}" style="padding-left:12px" /><span class="suf">%</span></div>
      </div>
      <div class="field">
        <label>${escapeHtml(t.people)}</label>
        <div class="stepper">
          <button id="minusPerson" type="button" aria-label="${escapeHtml(t.fewer)}">−</button>
          <strong id="peopleCount" aria-live="polite"></strong>
          <button id="plusPerson" type="button" aria-label="${escapeHtml(t.more)}">+</button>
        </div>
      </div>
      <div class="toggleRow">
        <input id="roundToggle" type="checkbox" />
        <label for="roundToggle">${escapeHtml(t.round)}<small>${escapeHtml(t.roundHint)}</small></label>
      </div>
      <div class="field" style="margin-bottom:0">
        <label>${escapeHtml(t.names)}</label>
        <div class="names" id="namesList" aria-label="${escapeHtml(t.namesAria)}"></div>
      </div>
    </section>

    <section class="card resultCard" id="billCard" aria-live="polite">
      <h2>${escapeHtml(t.summary)}</h2>
      <p class="bigLabel">${escapeHtml(t.eachPays)}</p>
      <div class="big" id="perPerson" data-value="0">—</div>
      <p class="note" id="roundNote"></p>
      <div class="subStat">
        <span>${escapeHtml(t.totalWithTip)} <b id="grandTotal">—</b></span>
        <span>${escapeHtml(t.tipAmount)} <b id="tipAmount">—</b></span>
      </div>
      <ul class="shares" id="shareList" aria-label="${escapeHtml(t.sharesAria)}"></ul>
      <div class="actions">
        <button class="btn primary" id="copyBtn" type="button">${escapeHtml(t.copy)}</button>
        <button class="btn" id="csvBtn" type="button">${escapeHtml(t.csv)}</button>
        <button class="btn" id="resetBtn" type="button">${escapeHtml(t.reset)}</button>
      </div>
      <p class="toast" id="toast" role="status" aria-live="polite"></p>
    </section>
  </div>
</div>
${creditLine(input.lang, input.name)}
`;

  const script = `
const cfg = ${jsonForScript(o)};
const APP_NAME = ${jsonForScript(input.name)};
const T = ${jsonForScript(t)};
const LANG = ${en ? "'en'" : "'zh'"};
const CURRENCIES = { cny: { code: 'CNY', symbol: '¥' }, usd: { code: 'USD', symbol: '$' }, eur: { code: 'EUR', symbol: '€' } };
const cur = CURRENCIES[cfg.currency] || CURRENCIES.cny;
const KEY = 'sfweb:split-bill:split-bill:' + APP_NAME + ':' + cfg.total + ':' + cfg.tipPct + ':' + cfg.people + ':' + (cfg.roundUp ? '1' : '0') + ':' + cfg.currency;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  read() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } },
  write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
};
const GUEST_WORD = ${jsonForScript(en ? 'Guest' : '成员')};
function defaultName(i) { return GUEST_WORD + ' ' + (i + 1); }
let state = {
  total: Number(cfg.total) || 0,
  tipPct: Number(cfg.tipPct) || 0,
  people: Math.max(2, Math.min(12, Math.round(Number(cfg.people) || 2))),
  names: [],
  roundUp: Boolean(cfg.roundUp)
};
for (let i = 0; i < state.people; i++) state.names.push(defaultName(i));
const saved = store.read();
if (saved && typeof saved === 'object' && Array.isArray(saved.names)) {
  if (typeof saved.total === 'number' && isFinite(saved.total)) state.total = Math.max(0, Math.min(99999, saved.total));
  if (typeof saved.tipPct === 'number' && isFinite(saved.tipPct)) state.tipPct = Math.max(0, Math.min(30, saved.tipPct));
  if (typeof saved.people === 'number' && isFinite(saved.people)) state.people = Math.max(2, Math.min(12, Math.round(saved.people)));
  if (typeof saved.roundUp === 'boolean') state.roundUp = saved.roundUp;
  state.names = saved.names.map((n, i) => typeof n === 'string' && n.trim() ? n.slice(0, 30) : defaultName(i));
  while (state.names.length < state.people) state.names.push(defaultName(state.names.length));
  state.names = state.names.slice(0, state.people);
}
function fmt(v) {
  try { return new Intl.NumberFormat(LANG === 'en' ? 'en-US' : 'zh-CN', { style: 'currency', currency: cur.code, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v); }
  catch (e) { return cur.symbol + Number(v).toFixed(2); }
}
function compute() {
  const total = Math.max(0, Number(state.total) || 0);
  const tipPct = Math.max(0, Math.min(30, Number(state.tipPct) || 0));
  const tip = total * tipPct / 100;
  const grand = total + tip;
  const exact = grand / state.people;
  const share = state.roundUp ? Math.ceil(exact - 1e-9) : Math.round(exact * 100) / 100;
  return { total: total, tipPct: tipPct, tip: tip, grand: grand, exact: exact, share: share, collected: Math.round(share * state.people * 100) / 100 };
}
function save() { store.write(state); }
function renderNames() {
  const box = $('namesList');
  const active = document.activeElement;
  let focusIdx = -1;
  if (active && active.classList && active.classList.contains('personName')) focusIdx = Number(active.getAttribute('data-i'));
  box.innerHTML = state.names.map((n, i) => '<div class="nameRow"><span>' + (i + 1) + '</span><input class="personName" data-i="' + i + '" type="text" maxlength="30" value="' + esc(n) + '" aria-label="' + esc(T.person + ' ' + (i + 1)) + '" /></div>').join('');
  if (focusIdx >= 0) { const el = box.querySelector('.personName[data-i="' + focusIdx + '"]'); if (el) el.focus(); }
}
function renderResult() {
  const r = compute();
  $('peopleCount').textContent = state.people + ' ' + T.step;
  $('tipReadout').textContent = (Math.round(state.tipPct * 10) / 10) + '%';
  $('perPerson').textContent = fmt(r.share);
  $('perPerson').setAttribute('data-value', r.share.toFixed(2));
  $('grandTotal').textContent = fmt(r.grand);
  $('tipAmount').textContent = fmt(r.tip);
  if (state.roundUp) $('roundNote').textContent = T.roundNote.replace('{x}', fmt(Math.max(0, r.collected - r.grand)));
  else $('roundNote').textContent = T.noRoundNote;
  $('shareList').innerHTML = state.names.map((n, i) => '<li><span class="nm">' + esc(n || defaultName(i)) + '</span><span class="amt" data-share="' + r.share.toFixed(2) + '">' + esc(fmt(r.share)) + '</span></li>').join('');
  $('minusPerson').disabled = state.people <= 2;
  $('plusPerson').disabled = state.people >= 12;
  save();
}
function syncInputs() {
  $('billTotal').value = String(Math.round(state.total * 100) / 100);
  $('tipInput').value = String(Math.round(state.tipPct * 100) / 100);
  $('roundToggle').checked = state.roundUp;
  $('sym1').textContent = cur.symbol;
}
$('billTotal').addEventListener('input', () => {
  const v = Number($('billTotal').value);
  state.total = isFinite(v) ? Math.max(0, Math.min(99999, v)) : 0;
  renderResult();
});
$('tipInput').addEventListener('input', () => {
  const v = Number($('tipInput').value);
  state.tipPct = isFinite(v) ? Math.max(0, Math.min(30, v)) : 0;
  renderResult();
});
$('plusPerson').addEventListener('click', () => {
  if (state.people >= 12) return;
  state.people += 1;
  state.names.push(defaultName(state.names.length));
  renderNames(); renderResult();
});
$('minusPerson').addEventListener('click', () => {
  if (state.people <= 2) return;
  state.people -= 1;
  state.names = state.names.slice(0, state.people);
  renderNames(); renderResult();
});
$('namesList').addEventListener('input', (e) => {
  const el = e.target.closest('.personName');
  if (!el) return;
  const i = Number(el.getAttribute('data-i'));
  if (i >= 0 && i < state.names.length) { state.names[i] = el.value.slice(0, 30); save(); }
});
$('namesList').addEventListener('change', (e) => {
  const el = e.target.closest('.personName');
  if (!el) return;
  const i = Number(el.getAttribute('data-i'));
  if (i >= 0 && i < state.names.length) { state.names[i] = (el.value.trim() || defaultName(i)).slice(0, 30); el.value = state.names[i]; save(); renderResult(); }
});
$('roundToggle').addEventListener('change', () => { state.roundUp = $('roundToggle').checked; renderResult(); });
$('copyBtn').addEventListener('click', () => {
  const r = compute();
  const lines = state.names.map((n, i) => (n || defaultName(i)) + ': ' + fmt(r.share)).join(' | ');
  const text = T.totalWithTip + ': ' + fmt(r.grand) + ' · ' + T.eachPays + ': ' + fmt(r.share) + ' · ' + lines;
  const done = () => { $('toast').textContent = T.copied; };
  const fail = () => { $('toast').textContent = T.copyFail + ' ' + text; };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fail);
    else fail();
  } catch (e) { fail(); }
});
$('csvBtn').addEventListener('click', () => {
  const r = compute();
  const cell = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const rows = [['name', 'share', 'currency', 'total_with_tip', 'tip_percent']];
  state.names.forEach((n, i) => rows.push([n || defaultName(i), r.share.toFixed(2), cur.code, r.grand.toFixed(2), String(r.tipPct)]));
  const body = '\\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\\r\\n');
  const blob = new Blob([body], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'split-bill.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  $('toast').textContent = T.exported;
});
$('resetBtn').addEventListener('click', () => {
  state = { total: Number(cfg.total) || 0, tipPct: Number(cfg.tipPct) || 0, people: Math.max(2, Math.min(12, Math.round(Number(cfg.people) || 2))), names: [], roundUp: Boolean(cfg.roundUp) };
  for (let i = 0; i < state.people; i++) state.names.push(defaultName(i));
  syncInputs(); renderNames(); renderResult();
  $('toast').textContent = T.resetDone;
});
syncInputs();
renderNames();
renderResult();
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
