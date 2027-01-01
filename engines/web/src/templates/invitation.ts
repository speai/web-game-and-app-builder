import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf, type WebTheme } from '../kit';

export interface InvitationInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    hostNames: string;
    eventDate: string;
    venue: string;
    message: string;
    style: string;
    showRsvp: boolean;
  };
}

export function renderInvitation(input: InvitationInput): string {
  const en = input.lang === 'en';
  const theme: WebTheme = themeOf(input.theme);
  const o = input.options;
  const t = en
    ? {
        skip: 'Skip to invitation',
        kicker: 'You are invited',
        defaultHosts: 'Our Celebration',
        countdown: 'days to go',
        today: 'Today is the day',
        passed: 'Thank you for celebrating with us',
        rsvpTitle: 'Will you join us?',
        rsvpIntro: 'Leave your reply — it is stored only in this browser.',
        name: 'Your name',
        namePh: 'e.g. Ada Lovelace',
        guests: 'Guests',
        guestOne: 'guest',
        guestMany: 'guests',
        attend: 'Attendance',
        yes: 'Joyfully accepts',
        no: 'Regretfully declines',
        send: 'Send RSVP',
        nameError: 'Please tell us your name',
        savedYes: 'Thank you, {name} — we can’t wait to celebrate with you ({n}).',
        savedNo: 'Thank you, {name} — you will be missed.',
        savedBadge: 'Reply saved locally',
        poster: 'Save PNG poster',
        share: 'Copy invite text',
        posterDone: 'Poster saved as invitation-poster.png',
        posterFail: 'Could not build the poster in this browser',
        shared: 'Invite text copied',
        shareFail: 'Invite text ready:',
        shareMsg: 'You are warmly invited',
        dateFallback: 'Date to be announced',
        venueFallback: 'Venue to be announced',
        cardAria: 'Invitation card',
        formAria: 'RSVP form',
      }
    : {
        skip: '跳到邀请函',
        kicker: '诚挚邀请',
        defaultHosts: '我们的庆典',
        countdown: '天后相见',
        today: '今天就是好日子',
        passed: '感谢与我们共度美好时光',
        rsvpTitle: '你会来吗？',
        rsvpIntro: '留下你的回复，信息只保存在当前浏览器。',
        name: '你的姓名',
        namePh: '例如：林小满',
        guests: '出席人数',
        guestOne: '位宾客',
        guestMany: '位宾客',
        attend: '是否出席',
        yes: '欣然前往',
        no: '遗憾缺席',
        send: '提交回复',
        nameError: '请先填写你的姓名',
        savedYes: '谢谢你，{name}！期待与你见面（{n}）。',
        savedNo: '谢谢你，{name}，期待下次相聚。',
        savedBadge: '回复已保存在本地',
        poster: '保存 PNG 海报',
        share: '复制邀请文案',
        posterDone: '海报已保存为 invitation-poster.png',
        posterFail: '当前浏览器无法生成海报',
        shared: '邀请文案已复制',
        shareFail: '邀请文案已生成：',
        shareMsg: '诚挚邀请你参加',
        dateFallback: '时间待定',
        venueFallback: '地点待定',
        cardAria: '邀请函卡片',
        formAria: '出席回复表单',
      };

  const css = `
${creditCss()}
.wrap{width:min(100%,760px);margin:0 auto;padding:clamp(14px,3vw,30px) clamp(12px,3vw,24px) 0}
.topline{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.kicker{font-size:11.5px;letter-spacing:.22em;text-transform:uppercase;color:var(--muted)}
.appTitle{font-size:12px;color:var(--muted)}
.invite{position:relative;overflow:hidden;border-radius:calc(var(--radius) + 12px);padding:clamp(28px,7vw,64px) clamp(18px,5vw,48px);text-align:center;border:1px solid rgba(255,255,255,.16);box-shadow:0 30px 70px -48px rgba(0,0,0,.6);color:#fff8ee;background:linear-gradient(160deg,#243b53,#0f1f2e 55%,#251b33)}
.invite[data-style="floral"]{background:radial-gradient(120% 90% at 10% 0%,#ffd9e4 0%,#f7b6c8 34%,#fde6c8 100%);color:#4a1d2c;border-color:rgba(120,30,60,.16)}
.invite[data-style="midnight"]{background:radial-gradient(110% 90% at 50% 0%,#26365f 0%,#0d1530 58%,#070b1c 100%);color:#f7e8c3}
.invite[data-style="minimal"]{background:#fbf8f2;color:#1f1b16;border-color:rgba(31,27,22,.12);box-shadow:0 18px 50px -42px rgba(0,0,0,.4)}
.invite::before,.invite::after{content:'';position:absolute;width:220px;height:220px;border-radius:50%;pointer-events:none;opacity:.55}
.invite::before{left:-110px;top:-110px;border:1px solid currentColor;box-shadow:0 0 0 22px color-mix(in srgb,currentColor 8%,transparent),0 0 0 46px color-mix(in srgb,currentColor 5%,transparent)}
.invite::after{right:-100px;bottom:-100px;border:1px solid currentColor;box-shadow:0 0 0 22px color-mix(in srgb,currentColor 8%,transparent),0 0 0 46px color-mix(in srgb,currentColor 5%,transparent)}
.orn{position:relative;z-index:1;font-size:12px;letter-spacing:.28em;text-transform:uppercase;opacity:.72;margin-bottom:clamp(16px,4vw,26px)}
.names{position:relative;z-index:1;margin:0;font-family:Georgia,'Times New Roman',ui-serif,serif;font-weight:500;font-size:clamp(38px,9vw,70px);line-height:1.04;letter-spacing:-.02em;overflow-wrap:anywhere}
.rule{position:relative;z-index:1;width:60px;height:1px;background:currentColor;opacity:.4;margin:clamp(14px,3vw,22px) auto}
.msg{position:relative;z-index:1;margin:0 auto;max-width:32em;font-size:clamp(13.5px,2.2vw,16px);line-height:1.65;opacity:.88;overflow-wrap:anywhere;white-space:pre-line}
.when{position:relative;z-index:1;display:flex;gap:clamp(10px,2.4vw,22px);justify-content:center;flex-wrap:wrap;margin-top:clamp(18px,4vw,28px)}
.when div{flex:1 1 160px;max-width:250px;border-top:1px solid currentColor;border-bottom:1px solid currentColor;padding:9px 6px;font-size:clamp(12.5px,2vw,14.5px);line-height:1.4;overflow-wrap:anywhere}
.when small{display:block;font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;opacity:.66;margin-bottom:2px}
.count{position:relative;z-index:1;display:inline-block;margin-top:clamp(16px,3.4vw,24px);border:1px solid currentColor;border-radius:999px;padding:5px 14px;font-size:12.5px;font-weight:650;letter-spacing:.02em}
.tools{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:16px}
.btn{border:1px solid var(--line);border-radius:999px;padding:10px 16px;font-size:13.5px;font-weight:650;background:var(--surface);color:var(--ink);transition:transform .15s}
.btn:hover{transform:translateY(-1px)}
.btn.primary{background:var(--brand);color:var(--on-brand);border-color:transparent}
.panel{margin-top:16px;border:1px solid var(--line);border-radius:calc(var(--radius) + 4px);background:var(--surface);padding:clamp(14px,3vw,24px)}
.panel h2{margin:0 0 4px;font-size:clamp(18px,3vw,22px);letter-spacing:-.01em}
.panel .sub{margin:0 0 14px;font-size:12.5px;color:var(--muted)}
.form{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.7fr) auto;gap:10px;align-items:end}
.field{min-width:0}
label{display:block;font-size:12px;font-weight:600;color:var(--muted);margin-bottom:5px}
input,select{width:100%;min-width:0;background:var(--bg);border:1px solid var(--line);border-radius:11px;padding:10px 11px;font-size:14px;color:var(--ink)}
input:focus,select:focus{border-color:var(--brand)}
.seg{display:flex;gap:6px;background:var(--bg);border:1px solid var(--line);border-radius:11px;padding:3px}
.seg label{flex:1;margin:0;position:relative;display:block}
.seg input{position:absolute;opacity:0;pointer-events:none}
.seg span{display:block;text-align:center;padding:7px 8px;border-radius:8px;font-size:12.5px;font-weight:650;color:var(--muted);cursor:pointer;white-space:nowrap}
.seg input:checked + span{background:var(--brand);color:var(--on-brand)}
.result{margin-top:12px;border-radius:12px;background:color-mix(in srgb,var(--brand) 14%,var(--bg));border:1px solid color-mix(in srgb,var(--brand) 40%,var(--line));padding:10px 12px;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.result b{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:2px}
.err{color:#f87171}
.toast{min-height:18px;margin:10px 0 0;text-align:center;font-size:12.5px;color:var(--muted);overflow-wrap:anywhere}
.rsvpGrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.8fr);gap:10px}
.rsvpGrid .full{grid-column:1/-1}
@media (max-width:620px){.form{grid-template-columns:1fr}.rsvpGrid{grid-template-columns:1fr}.btn{flex:1 1 auto;text-align:center}}
`;

  const body = `
<a class="skip-link" href="#inviteCard">${escapeHtml(t.skip)}</a>
<div class="wrap">
  <div class="topline">
    <div class="kicker">${escapeHtml(t.kicker)}</div>
    <div class="appTitle">${escapeHtml(input.name)}</div>
  </div>

  <section class="invite" id="inviteCard" data-style="${escapeHtml(o.style)}" aria-label="${escapeHtml(t.cardAria)}">
    <div class="orn">${escapeHtml(t.kicker)}</div>
    <h1 class="names" id="inviteNames">${escapeHtml(o.hostNames || t.defaultHosts)}</h1>
    <div class="rule" aria-hidden="true"></div>
    <p class="msg" id="inviteMessage">${escapeHtml(o.message)}</p>
    <div class="when">
      <div><small>${escapeHtml(en ? 'When' : '时间')}</small><span id="inviteDate">${escapeHtml(o.eventDate.replace('T', ' '))}</span></div>
      <div><small>${escapeHtml(en ? 'Where' : '地点')}</small><span id="inviteVenue">${escapeHtml(o.venue || t.venueFallback)}</span></div>
    </div>
    <div class="count" id="daysLeft">${escapeHtml(t.today)}</div>
  </section>

  <div class="tools">
    <button class="btn primary" id="posterBtn" type="button">${escapeHtml(t.poster)}</button>
    <button class="btn" id="shareBtn" type="button">${escapeHtml(t.share)}</button>
  </div>
  <p class="toast" id="toast" role="status" aria-live="polite"></p>

  ${o.showRsvp ? `<section class="panel" aria-labelledby="rsvpTitle">
    <h2 id="rsvpTitle">${escapeHtml(t.rsvpTitle)}</h2>
    <p class="sub">${escapeHtml(t.rsvpIntro)}</p>
    <form class="rsvpGrid" id="rsvpForm" aria-label="${escapeHtml(t.formAria)}" novalidate>
      <div class="field">
        <label for="rsvpName">${escapeHtml(t.name)}</label>
        <input id="rsvpName" name="rsvpName" type="text" maxlength="40" placeholder="${escapeHtml(t.namePh)}" autocomplete="name" />
      </div>
      <div class="field">
        <label for="rsvpGuests">${escapeHtml(t.guests)}</label>
        <select id="rsvpGuests" name="rsvpGuests">
          <option value="1">1 ${escapeHtml(t.guestOne)}</option>
          <option value="2">2 ${escapeHtml(t.guestMany)}</option>
          <option value="3">3 ${escapeHtml(t.guestMany)}</option>
          <option value="4">4 ${escapeHtml(t.guestMany)}</option>
          <option value="5">5 ${escapeHtml(t.guestMany)}</option>
          <option value="6">6 ${escapeHtml(t.guestMany)}</option>
        </select>
      </div>
      <div class="field full">
        <label>${escapeHtml(t.attend)}</label>
        <div class="seg" role="radiogroup" aria-label="${escapeHtml(t.attend)}">
          <label><input type="radio" name="rsvpAttend" value="yes" checked /><span>${escapeHtml(t.yes)}</span></label>
          <label><input type="radio" name="rsvpAttend" value="no" /><span>${escapeHtml(t.no)}</span></label>
        </div>
      </div>
      <div class="field full">
        <button class="btn primary" id="rsvpBtn" type="submit" style="width:100%">${escapeHtml(t.send)}</button>
      </div>
    </form>
    <div class="result" id="rsvpResult" hidden></div>
  </section>` : ''}
</div>
${creditLine(input.lang, input.name)}
`;

  const script = `
const cfg = ${jsonForScript(o)};
const APP_NAME = ${jsonForScript(input.name)};
const T = ${jsonForScript(t)};
const LANG = ${en ? "'en'" : "'zh'"};
const KEY = 'sfweb:invitation:invitation:' + APP_NAME;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  read() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } },
  write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
};
function parseDate(s) {
  if (typeof s !== 'string') return null;
  const d = new Date(s.replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
}
const target = parseDate(cfg.eventDate);
function fmtDate(d) {
  if (!d) return T.dateFallback;
  try { return d.toLocaleString(LANG === 'en' ? 'en-US' : 'zh-CN', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return cfg.eventDate.replace('T', ' '); }
}
function updateCountdown() {
  if (!target) { $('daysLeft').textContent = T.dateFallback; return; }
  const diff = target.getTime() - Date.now();
  if (diff <= 0) {
    const sameDay = new Date().toDateString() === target.toDateString();
    $('daysLeft').textContent = sameDay ? T.today : T.passed;
    return;
  }
  const days = Math.ceil(diff / 86400000);
  $('daysLeft').textContent = LANG === 'en' ? days + ' ' + T.countdown : days + ' ' + T.countdown;
}
$('inviteDate').textContent = fmtDate(target);
$('inviteVenue').textContent = cfg.venue || T.venueFallback;
updateCountdown();
setInterval(updateCountdown, 60000);

function saveReply(reply) { store.write(reply); }
function renderReply(reply) {
  const box = $('rsvpResult');
  if (!box || !reply) return;
  box.hidden = false;
  const msg = (reply.attend === 'yes' ? T.savedYes : T.savedNo).replace('{name}', reply.name).replace('{n}', String(reply.guests) + ' ' + (reply.guests === 1 ? T.guestOne : T.guestMany));
  box.innerHTML = '<b>' + esc(T.savedBadge) + '</b>' + esc(msg);
}
if ($('rsvpForm')) {
  $('rsvpForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('rsvpName').value.trim();
    if (!name) { $('toast').textContent = T.nameError; $('rsvpName').focus(); return; }
    const guests = Number($('rsvpGuests').value) || 1;
    const picked = document.querySelector('input[name="rsvpAttend"]:checked');
    const reply = { name: name.slice(0, 40), guests: guests, attend: picked && picked.value === 'no' ? 'no' : 'yes' };
    saveReply(reply);
    renderReply(reply);
    $('toast').textContent = '';
  });
  const old = store.read();
  if (old && typeof old.name === 'string') {
    $('rsvpName').value = old.name;
    if (old.guests >= 1 && old.guests <= 6) $('rsvpGuests').value = String(old.guests);
    const radio = document.querySelector('input[name="rsvpAttend"][value="' + (old.attend === 'no' ? 'no' : 'yes') + '"]');
    if (radio) radio.checked = true;
    renderReply(old);
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = String(text || '').split(/\\s+/);
  let line = '';
  let lines = [];
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = words[i]; }
    else line = test;
  }
  if (line) lines.push(line);
  if (LANG !== 'en' && lines.length === 1 && ctx.measureText(String(text)).width > maxWidth) {
    lines = [];
    const chars = Array.from(String(text));
    let cur = '';
    for (let i = 0; i < chars.length; i++) {
      if (ctx.measureText(cur + chars[i]).width > maxWidth && cur) { lines.push(cur); cur = chars[i]; }
      else cur += chars[i];
    }
    if (cur) lines.push(cur);
  }
  const shown = lines.slice(0, maxLines || 4);
  shown.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return shown.length;
}
function buildPoster() {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const pal = cfg.style === 'midnight'
    ? { bg1: '#1a2a52', bg2: '#080d20', ink: '#f7e8c3', soft: 'rgba(247,232,195,.65)', line: 'rgba(247,232,195,.35)' }
    : cfg.style === 'minimal'
      ? { bg1: '#fbf8f2', bg2: '#f1e9db', ink: '#1f1b16', soft: 'rgba(31,27,22,.62)', line: 'rgba(31,27,22,.22)' }
      : { bg1: '#f7b6c8', bg2: '#fde6c8', ink: '#4a1d2c', soft: 'rgba(74,29,44,.7)', line: 'rgba(74,29,44,.28)' };
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, pal.bg1); g.addColorStop(1, pal.bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = pal.line; ctx.lineWidth = 2;
  ctx.strokeRect(54, 54, W - 108, H - 108);
  ctx.strokeStyle = pal.soft; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(90, 90, 150, 0, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(W - 90, H - 90, 150, Math.PI, Math.PI * 2.5); ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = pal.soft;
  ctx.font = '600 26px Georgia, serif';
  ctx.fillText(T.kicker.toUpperCase(), W / 2, 220);
  ctx.fillStyle = pal.ink;
  let nameSize = 112;
  ctx.font = '500 ' + nameSize + 'px Georgia, serif';
  while (ctx.measureText(cfg.hostNames || T.defaultHosts).width > W - 180 && nameSize > 54) { nameSize -= 4; ctx.font = '500 ' + nameSize + 'px Georgia, serif'; }
  ctx.fillText(cfg.hostNames || T.defaultHosts, W / 2, 420);
  ctx.strokeStyle = pal.line; ctx.beginPath(); ctx.moveTo(W / 2 - 48, 478); ctx.lineTo(W / 2 + 48, 478); ctx.stroke();
  ctx.fillStyle = pal.soft; ctx.font = '400 34px system-ui, sans-serif';
  wrapText(ctx, cfg.message, W / 2, 560, W - 220, 50, 4);
  ctx.fillStyle = pal.ink; ctx.font = '600 38px system-ui, sans-serif';
  wrapText(ctx, fmtDate(target), W / 2, 860, W - 200, 48, 2);
  ctx.fillStyle = pal.soft; ctx.font = '400 34px system-ui, sans-serif';
  wrapText(ctx, cfg.venue || T.venueFallback, W / 2, 990, W - 220, 46, 2);
  ctx.fillStyle = pal.soft; ctx.font = '500 24px system-ui, sans-serif';
  ctx.fillText('SpecForge · ' + T.shareMsg, W / 2, H - 116);
  return c;
}
$('posterBtn').addEventListener('click', () => {
  const c = buildPoster();
  if (!c) { $('toast').textContent = T.posterFail; return; }
  try {
    c.toBlob((blob) => {
      if (!blob) { $('toast').textContent = T.posterFail; return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'invitation-poster.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      $('toast').textContent = T.posterDone;
    }, 'image/png');
  } catch (e) { $('toast').textContent = T.posterFail; }
});
$('shareBtn').addEventListener('click', () => {
  const text = T.shareMsg + ' — ' + (cfg.hostNames || T.defaultHosts) + ' · ' + fmtDate(target) + ' · ' + (cfg.venue || T.venueFallback);
  const done = () => { $('toast').textContent = T.shared; };
  const fail = () => { $('toast').textContent = T.shareFail + ' ' + text; };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fail);
    else fail();
  } catch (e) { fail(); }
});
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
