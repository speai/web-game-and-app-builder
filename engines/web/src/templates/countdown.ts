import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf, type WebTheme } from '../kit';

export interface CountdownInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    label: string;
    targetDate: string;
    style: string;
    showSeconds: boolean;
  };
}

export function renderCountdown(input: CountdownInput): string {
  const en = input.lang === 'en';
  const theme: WebTheme = themeOf(input.theme);
  const o = input.options;
  const t = en
    ? {
        skip: 'Skip to countdown',
        kicker: 'Countdown & milestones',
        days: 'Days',
        hours: 'Hours',
        minutes: 'Minutes',
        seconds: 'Seconds',
        upcoming: 'Counting down',
        done: 'The day has arrived',
        invalid: 'Invalid date — using the default in 30 days',
        share: 'Copy share text',
        shared: 'Share text copied',
        shareFail: 'Share text ready — copy it from the toast below',
        milestones: 'Your milestones',
        formName: 'Milestone name',
        formNamePh: 'e.g. Summer trip',
        formDate: 'Date and time',
        add: 'Add milestone',
        added: 'Milestone added',
        nameRequired: 'Give this milestone a name first',
        dateRequired: 'Choose a valid date and time',
        active: 'Active',
        makeActive: 'Set as active',
        remove: 'Remove',
        primary: 'Primary date',
        empty: 'No extra milestones yet — add one above.',
        target: 'Target',
        reset: 'Back to primary date',
        shareIntro: 'is coming up in',
        noShare: 'No milestones to share yet',
        listAria: 'Saved milestones',
        countdownAria: 'Time remaining',
      }
    : {
        skip: '跳到倒计时',
        kicker: '倒计时与纪念日',
        days: '天',
        hours: '时',
        minutes: '分',
        seconds: '秒',
        upcoming: '正在倒数',
        done: '这一天已经到来',
        invalid: '日期格式无效，已使用 30 天后的默认时间',
        share: '复制分享文案',
        shared: '分享文案已复制',
        shareFail: '分享文案已生成，请从下方提示中复制',
        milestones: '我的纪念日',
        formName: '纪念日名称',
        formNamePh: '例如：暑假出发',
        formDate: '日期与时间',
        add: '添加纪念日',
        added: '已添加纪念日',
        nameRequired: '请先填写纪念日名称',
        dateRequired: '请选择有效的日期与时间',
        active: '当前',
        makeActive: '设为当前',
        remove: '删除',
        primary: '主日期',
        empty: '还没有额外的纪念日，在上方添加一个吧。',
        target: '目标时间',
        reset: '回到主日期',
        shareIntro: '还有',
        noShare: '暂时没有可分享的纪念日',
        listAria: '已保存的纪念日',
        countdownAria: '剩余时间',
      };

  const css = `
${creditCss()}
body{display:flex;flex-direction:column}
.wrap{width:min(100%,980px);margin:0 auto;padding:clamp(14px,3vw,30px) clamp(12px,3vw,24px) 0;flex:1}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:clamp(12px,2.4vw,20px)}
.kicker{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:8px}
.kicker::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--brand);box-shadow:0 0 0 4px color-mix(in srgb,var(--brand) 22%,transparent)}
h1{margin:4px 0 0;font-size:clamp(25px,5vw,42px);line-height:1.12;letter-spacing:-.02em;overflow-wrap:anywhere}
.hero{position:relative;overflow:hidden;border:1px solid var(--line);border-radius:calc(var(--radius) + 6px);background:linear-gradient(145deg,color-mix(in srgb,var(--brand) 16%,var(--surface)),var(--surface) 58%);padding:clamp(16px,3.4vw,34px);box-shadow:0 24px 60px -42px rgba(0,0,0,.55)}
.hero::after{content:'';position:absolute;inset:auto -20% -55% auto;width:70%;height:120%;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--brand) 28%,transparent),transparent 68%);pointer-events:none}
.hero[data-style="calm"]{background:var(--surface);box-shadow:none}
.hero[data-style="bold"]{background:var(--brand);color:var(--on-brand);border-color:transparent}
.hero[data-style="bold"] .sub,.hero[data-style="bold"] .pill{color:inherit;opacity:.82}
.hero[data-style="bold"] .unit{background:color-mix(in srgb,var(--on-brand) 14%,transparent);border-color:color-mix(in srgb,var(--on-brand) 26%,transparent)}
.status{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px;position:relative;z-index:1}
.pill{font-size:12px;border:1px solid currentColor;border-radius:999px;padding:3px 10px;opacity:.8}
.sub{font-size:clamp(12px,2vw,14px);color:var(--muted);margin:0;overflow-wrap:anywhere}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(8px,1.6vw,14px);position:relative;z-index:1}
.grid.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.unit{border:1px solid var(--line);border-radius:var(--radius);background:color-mix(in srgb,var(--surface) 76%,transparent);padding:clamp(10px,2vw,20px) clamp(6px,1.4vw,14px);text-align:center;min-width:0}
.hero[data-style="calm"] .unit{background:var(--surface2)}
.hero[data-style="digital"] .unit{border-radius:14px;background:color-mix(in srgb,var(--bg) 55%,transparent)}
.num{display:block;font-variant-numeric:tabular-nums;font-weight:800;font-size:clamp(28px,7vw,64px);line-height:1.05;letter-spacing:-.03em}
.unit small{display:block;margin-top:6px;font-size:clamp(11px,1.6vw,13px);letter-spacing:.08em;text-transform:uppercase;opacity:.75}
.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px;position:relative;z-index:1}
.btn{border:1px solid var(--line);border-radius:999px;padding:9px 15px;font-size:13.5px;font-weight:650;background:var(--surface);color:var(--ink);transition:transform .15s,background .15s}
.btn:hover{transform:translateY(-1px)}
.btn.primary{background:var(--brand);color:var(--on-brand);border-color:transparent}
.hero[data-style="bold"] .btn{background:var(--on-brand);color:var(--brand);border-color:transparent}
.toast{margin-top:12px;min-height:20px;font-size:12.5px;color:var(--muted);position:relative;z-index:1;overflow-wrap:anywhere}
.panel{margin-top:clamp(16px,3vw,24px);border:1px solid var(--line);border-radius:calc(var(--radius) + 4px);background:var(--surface);padding:clamp(14px,2.6vw,24px)}
.panel h2{margin:0 0 12px;font-size:clamp(17px,2.6vw,21px);letter-spacing:-.01em}
.form{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) auto;gap:10px;align-items:end}
label{display:block;font-size:12px;color:var(--muted);margin-bottom:5px;font-weight:600}
input{width:100%;min-width:0;background:var(--bg);border:1px solid var(--line);border-radius:11px;padding:10px 12px;font-size:14px;color:var(--ink)}
input:focus{border-color:var(--brand)}
.msg{min-height:18px;font-size:12px;color:var(--muted);margin:8px 0 0}
.msg.err{color:#f87171}
.list{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:8px}
.item{display:flex;align-items:center;gap:10px;flex-wrap:wrap;border:1px solid var(--line);border-radius:14px;background:var(--bg);padding:10px 12px}
.item.active{border-color:var(--brand);box-shadow:inset 3px 0 0 var(--brand)}
.item-main{flex:1 1 180px;min-width:0}
.item-name{font-size:14px;font-weight:700;overflow-wrap:anywhere}
.item-date{font-size:12px;color:var(--muted);overflow-wrap:anywhere}
.badge{font-size:11px;border-radius:999px;padding:2px 8px;background:color-mix(in srgb,var(--brand) 22%,transparent);color:var(--ink);white-space:nowrap}
.item button{font-size:12px;padding:6px 10px;border-radius:9px;border:1px solid var(--line);background:var(--surface);color:var(--ink)}
.item button.danger{color:#f87171}
.empty{font-size:13px;color:var(--muted);margin:8px 0 0}
@media (max-width:620px){.form{grid-template-columns:1fr}.form .btn{width:100%}.grid{gap:8px}.num{font-size:clamp(24px,9vw,40px)}.unit{padding:10px 4px}}
@media (max-width:420px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.three{grid-template-columns:repeat(3,minmax(0,1fr))}.grid.three .num{font-size:24px}}
`;

  const secondsBlock = o.showSeconds
    ? `<div class="unit"><span class="num" id="cdSeconds">00</span><small>${escapeHtml(t.seconds)}</small></div>`
    : '';

  const body = `
<a class="skip-link" href="#countdown">${escapeHtml(t.skip)}</a>
<div class="wrap">
  <div class="top">
    <div>
      <div class="kicker">${escapeHtml(t.kicker)}</div>
      <h1 id="eventLabel">${escapeHtml(o.label)}</h1>
    </div>
  </div>

  <section class="hero" data-style="${escapeHtml(o.style)}" aria-label="${escapeHtml(t.countdownAria)}">
    <div class="status">
      <p class="sub" id="targetText"></p>
      <span class="pill" id="statusPill">${escapeHtml(t.upcoming)}</span>
    </div>
    <div class="grid${o.showSeconds ? '' : ' three'}" id="countdown" role="timer" aria-live="off">
      <div class="unit"><span class="num" id="cdDays">00</span><small>${escapeHtml(t.days)}</small></div>
      <div class="unit"><span class="num" id="cdHours">00</span><small>${escapeHtml(t.hours)}</small></div>
      <div class="unit"><span class="num" id="cdMinutes">00</span><small>${escapeHtml(t.minutes)}</small></div>
      ${secondsBlock}
    </div>
    <div class="actions">
      <button class="btn primary" id="shareBtn" type="button">${escapeHtml(t.share)}</button>
      <button class="btn" id="resetBtn" type="button">${escapeHtml(t.reset)}</button>
    </div>
    <p class="toast" id="toast" role="status" aria-live="polite"></p>
  </section>

  <section class="panel" aria-labelledby="msTitle">
    <h2 id="msTitle">${escapeHtml(t.milestones)}</h2>
    <form class="form" id="eventForm" novalidate>
      <div>
        <label for="evName">${escapeHtml(t.formName)}</label>
        <input id="evName" name="evName" type="text" maxlength="40" placeholder="${escapeHtml(t.formNamePh)}" autocomplete="off" />
      </div>
      <div>
        <label for="evDate">${escapeHtml(t.formDate)}</label>
        <input id="evDate" name="evDate" type="datetime-local" />
      </div>
      <button class="btn primary" id="addEvent" type="submit">${escapeHtml(t.add)}</button>
    </form>
    <p class="msg" id="formMsg" role="status" aria-live="polite"></p>
    <ul class="list" id="eventList" aria-label="${escapeHtml(t.listAria)}"></ul>
    <p class="empty" id="emptyHint" hidden>${escapeHtml(t.empty)}</p>
  </section>
</div>
${creditLine(input.lang, input.name)}
`;

  const script = `
const cfg = ${jsonForScript(o)};
const APP_NAME = ${jsonForScript(input.name)};
const T = ${jsonForScript(t)};
const KEY = 'sfweb:countdown:countdown:' + APP_NAME;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = (n) => (n < 10 ? '0' : '') + n;
const store = {
  read() { try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } },
  write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
};
const defaultTarget = /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(cfg.targetDate) ? cfg.targetDate : '2027-12-31T23:59';
let state = { activeId: 'primary', extra: [] };
const saved = store.read();
if (saved && Array.isArray(saved.extra)) {
  state.extra = saved.extra.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string' && typeof x.date === 'string').slice(0, 24);
  state.activeId = saved.activeId === 'primary' || state.extra.some((x) => x.id === saved.activeId) ? saved.activeId : 'primary';
}
let invalidTarget = false;
let activeLabel = cfg.label;
let activeDate = defaultTarget;

function parseDate(s) {
  if (typeof s !== 'string') return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
function allEvents() {
  const list = [{ id: 'primary', name: cfg.label || defaultTarget, date: defaultTarget, primary: true }];
  for (const x of state.extra) list.push({ id: x.id, name: x.name, date: x.date, primary: false });
  return list;
}
function activeEvent() {
  const list = allEvents();
  return list.find((x) => x.id === state.activeId) || list[0];
}
function fmtDate(s) {
  const d = parseDate(s);
  if (!d) return s;
  try { return d.toLocaleString(document.documentElement.lang || 'en', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return s.replace('T', ' '); }
}
function save() { store.write({ activeId: state.activeId, extra: state.extra }); }
function renderList() {
  const list = allEvents();
  const ul = $('eventList');
  ul.innerHTML = list.map((x) => {
    const active = x.id === state.activeId;
    const btns = x.primary
      ? (active ? '<span class="badge">' + esc(T.primary) + '</span>' : '<button type="button" data-pick="primary">' + esc(T.makeActive) + '</button>')
      : (active ? '<span class="badge">' + esc(T.active) + '</span>' + '<button type="button" class="danger" data-del="' + esc(x.id) + '">' + esc(T.remove) + '</button>' : '<button type="button" data-pick="' + esc(x.id) + '">' + esc(T.makeActive) + '</button><button type="button" class="danger" data-del="' + esc(x.id) + '">' + esc(T.remove) + '</button>');
    return '<li class="item' + (active ? ' active' : '') + '" data-id="' + esc(x.id) + '"><div class="item-main"><div class="item-name">' + esc(x.name || x.date) + '</div><div class="item-date">' + esc(fmtDate(x.date)) + '</div></div>' + btns + '</li>';
  }).join('');
  $('emptyHint').hidden = state.extra.length > 0;
}
function tick() {
  const ev = activeEvent();
  activeLabel = ev.name;
  activeDate = ev.date;
  const target = parseDate(ev.date);
  $('eventLabel').textContent = activeLabel;
  $('targetText').textContent = T.target + ': ' + fmtDate(ev.date) + (invalidTarget ? ' · ' + T.invalid : '');
  if (!target) {
    $('statusPill').textContent = T.invalid;
    ['cdDays','cdHours','cdMinutes','cdSeconds'].forEach((id) => { const el = $(id); if (el) el.textContent = '00'; });
    return;
  }
  const diff = Math.max(0, target.getTime() - Date.now());
  const sec = Math.floor(diff / 1000);
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = sec % 60;
  $('cdDays').textContent = String(days);
  $('cdHours').textContent = pad(hours);
  $('cdMinutes').textContent = pad(mins);
  const se = $('cdSeconds');
  if (se) se.textContent = pad(secs);
  $('statusPill').textContent = diff <= 0 ? T.done : T.upcoming;
}
function setActive(id) {
  state.activeId = id;
  save();
  renderList();
  tick();
}
$('eventForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('evName').value.trim();
  const date = $('evDate').value;
  const msg = $('formMsg');
  msg.className = 'msg';
  if (!name) { msg.className = 'msg err'; msg.textContent = T.nameRequired; $('evName').focus(); return; }
  if (!parseDate(date)) { msg.className = 'msg err'; msg.textContent = T.dateRequired; $('evDate').focus(); return; }
  const id = 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36);
  state.extra.push({ id: id, name: name.slice(0, 40), date: date });
  state.activeId = id;
  save();
  $('evName').value = '';
  msg.textContent = T.added;
  renderList();
  tick();
});
$('eventList').addEventListener('click', (e) => {
  const pick = e.target.closest('[data-pick]');
  if (pick) { setActive(pick.getAttribute('data-pick')); return; }
  const del = e.target.closest('[data-del]');
  if (del) {
    const id = del.getAttribute('data-del');
    state.extra = state.extra.filter((x) => x.id !== id);
    if (state.activeId === id) state.activeId = 'primary';
    save(); renderList(); tick();
  }
});
$('resetBtn').addEventListener('click', () => { setActive('primary'); $('toast').textContent = ''; });
$('shareBtn').addEventListener('click', () => {
  const ev = activeEvent();
  const target = parseDate(ev.date);
  const diff = target ? Math.max(0, target.getTime() - Date.now()) : 0;
  const days = Math.floor(diff / 86400000);
  const text = ev.name + ' — ' + fmtDate(ev.date) + ' · ' + (target && diff > 0 ? T.shareIntro + ' ' + days + ' ' + T.days : T.done);
  const done = () => { $('toast').textContent = T.shared + ': ' + text; };
  const fail = () => { $('toast').textContent = T.shareFail + ': ' + text; };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fail);
    else fail();
  } catch (e) { fail(); }
});
if (typeof cfg.targetDate === 'string' && parseDate(cfg.targetDate) === null) invalidTarget = true;
$('evDate').value = defaultTarget;
renderList();
tick();
setInterval(tick, 1000);
`;

  return appShell({
    lang: en ? 'en' : 'zh',
    title: o.label || input.name,
    theme,
    css,
    body,
    script,
  });
}
