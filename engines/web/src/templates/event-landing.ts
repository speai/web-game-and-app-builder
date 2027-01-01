import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf } from '../kit';

export interface EventLandingInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    eventDate: string;
    venue: string;
    ctaLabel: string;
    layout: string;
    showCountdown: boolean;
    showAgenda: boolean;
  };
}

export function renderEventLanding(input: EventLandingInput): string {
  const en = input.lang === 'en';
  const theme = themeOf(input.theme);
  const o = input.options;
  const ui = en
    ? {
        skip: 'Skip to event details',
        upcoming: 'Upcoming event',
        startsIn: 'Starts in',
        days: 'Days',
        hours: 'Hours',
        minutes: 'Minutes',
        seconds: 'Seconds',
        liveNow: 'Happening now',
        ended: 'Event has ended',
        dateLabel: 'Date & time',
        venueLabel: 'Venue',
        agendaLabel: 'Agenda',
        agenda: [
          ['18:30', 'Doors open & welcome drinks'],
          ['19:30', 'Keynote & live demo'],
          ['21:00', 'Networking & music'],
        ],
        addCalendar: 'Add to calendar',
        copyLink: 'Copy page link',
        exportPoster: 'Export poster PNG',
        dialogTitle: 'Share this event',
        dialogBody: 'This page is fully static and collects no personal data. Copy the link to invite others, or add the event to your calendar.',
        close: 'Close',
        copied: 'Link copied to clipboard',
        copyFailed: 'Could not copy the link',
        calendarSaved: 'Calendar file downloaded',
        posterSaved: 'Poster image downloaded',
        posterFailed: 'Poster export failed',
        posterFooter: 'You are invited',
        dateFallback: 'Date to be announced',
        venueFallback: 'Venue to be announced',
        rsvpHint: 'Save the date',
        ctaNote: 'Free entry · Seats are limited',
        countdownAria: 'Countdown to the event',
        detailsAria: 'Event information',
        langHint: '',
        ctaAria: 'Open sharing options',
      }
    : {
        skip: '跳到活动详情',
        upcoming: '即将开始',
        startsIn: '距开始还有',
        days: '天',
        hours: '时',
        minutes: '分',
        seconds: '秒',
        liveNow: '活动进行中',
        ended: '活动已结束',
        dateLabel: '时间',
        venueLabel: '地点',
        agendaLabel: '活动议程',
        agenda: [
          ['18:30', '签到入场与欢迎饮品'],
          ['19:30', '主题演讲与现场演示'],
          ['21:00', '自由交流与音乐'],
        ],
        addCalendar: '添加到日历',
        copyLink: '复制页面链接',
        exportPoster: '导出海报 PNG',
        dialogTitle: '分享这场活动',
        dialogBody: '本页面完全静态、不收集任何个人数据。可以复制链接邀请朋友，或把活动添加到日历。',
        close: '关闭',
        copied: '链接已复制到剪贴板',
        copyFailed: '链接复制失败',
        calendarSaved: '日历文件已下载',
        posterSaved: '海报图片已下载',
        posterFailed: '海报导出失败',
        posterFooter: '诚挚邀请',
        dateFallback: '时间待公布',
        venueFallback: '地点待公布',
        rsvpHint: '敬请预留时间',
        ctaNote: '免费入场 · 席位有限',
        countdownAria: '活动倒计时',
        detailsAria: '活动信息',
        langHint: '',
        ctaAria: '打开分享选项',
      };

  const dateDisplay = escapeHtml(o.eventDate || ui.dateFallback);
  const venueDisplay = escapeHtml(o.venue || ui.venueFallback);
  const layout = ['spotlight', 'split', 'minimal'].includes(o.layout) ? o.layout : 'spotlight';
  const agendaHtml = o.showAgenda
    ? `<section class="agenda" aria-label="${escapeHtml(ui.agendaLabel)}">
        <h2>${escapeHtml(ui.agendaLabel)}</h2>
        <ol>${(ui.agenda as string[][])
          .map((row) => `<li><time>${escapeHtml(row[0])}</time><span>${escapeHtml(row[1])}</span></li>`)
          .join('')}</ol>
      </section>`
    : '';
  const countdownHtml = o.showCountdown
    ? `<div class="countdown" id="countdown" role="timer" aria-label="${escapeHtml(ui.countdownAria)}">
        <p class="cd-label" id="cdLabel">${escapeHtml(ui.startsIn)}</p>
        <div class="cd-grid" id="cdGrid">
          <div><strong id="cdD">00</strong><span>${escapeHtml(ui.days)}</span></div>
          <div><strong id="cdH">00</strong><span>${escapeHtml(ui.hours)}</span></div>
          <div><strong id="cdM">00</strong><span>${escapeHtml(ui.minutes)}</span></div>
          <div><strong id="cdS">00</strong><span>${escapeHtml(ui.seconds)}</span></div>
        </div>
      </div>`
    : '';

  const css = `
${creditCss()}
body{background:var(--bg)}
.ev{position:relative;min-height:100vh;display:flex;flex-direction:column;overflow:hidden}
.ev-bg{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.ev-bg::before{content:"";position:absolute;width:min(760px,110vw);aspect-ratio:1;right:-22%;top:-26%;border-radius:50%;background:radial-gradient(circle at 40% 40%,color-mix(in srgb,var(--brand) 62%,transparent),transparent 68%);filter:blur(10px);opacity:.72}
.ev-bg::after{content:"";position:absolute;width:min(540px,90vw);aspect-ratio:1;left:-20%;bottom:-28%;border-radius:50%;background:radial-gradient(circle at 55% 45%,#f9c74f55,transparent 68%);filter:blur(8px);opacity:.7}
.ev-inner{position:relative;z-index:1;width:min(1080px,100%);margin:0 auto;padding:clamp(16px,3vw,26px) clamp(16px,4vw,36px) 0;flex:1;display:flex;flex-direction:column}
.ev-nav{display:flex;align-items:center;gap:10px;margin-bottom:clamp(20px,5vh,52px);flex-wrap:wrap}
.ev-tag{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:color-mix(in srgb,var(--surface) 72%,transparent);backdrop-filter:blur(10px)}
.ev-tag i{width:7px;height:7px;border-radius:50%;background:var(--brand);box-shadow:0 0 0 4px color-mix(in srgb,var(--brand) 26%,transparent)}
.ev-nav-actions{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}
.pill{min-height:38px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:color-mix(in srgb,var(--surface) 72%,transparent);backdrop-filter:blur(10px);font-size:12.5px;font-weight:640;display:inline-flex;align-items:center;gap:6px;transition:border-color .18s,transform .12s}
.pill:hover{border-color:var(--brand)}
.pill:active{transform:scale(.97)}
.ev-main{display:grid;gap:clamp(20px,4vh,38px);align-items:end;flex:1;align-content:center;padding-bottom:clamp(22px,5vh,48px)}
.ev-copy{max-width:820px;min-width:0}
.kicker{font-size:12.5px;font-weight:720;letter-spacing:.16em;text-transform:uppercase;color:var(--brand);margin:0 0 12px}
.ev h1{font-size:clamp(34px,7.4vw,72px);line-height:1.02;letter-spacing:-.035em;margin:0;font-weight:780;text-wrap:balance;overflow-wrap:anywhere}
.ev .tagline{font-size:clamp(17px,2.4vw,23px);line-height:1.4;color:var(--ink);opacity:.9;margin:16px 0 0;max-width:60ch;font-weight:500}
.ev .desc{font-size:14.5px;line-height:1.65;color:var(--muted);margin:14px 0 0;max-width:62ch}
.ev-facts{display:flex;gap:10px;flex-wrap:wrap;margin-top:22px}
.fact{display:flex;align-items:center;gap:10px;padding:11px 14px;border-radius:14px;background:color-mix(in srgb,var(--surface) 82%,transparent);border:1px solid var(--line);backdrop-filter:blur(10px);min-width:0}
.fact .ico{font-size:16px;line-height:1;opacity:.9}
.fact small{display:block;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-bottom:2px}
.fact strong{display:block;font-size:14px;font-weight:650;overflow-wrap:anywhere}
.ev-side{display:grid;gap:14px;min-width:0}
.countdown{padding:18px 18px 16px;border-radius:22px;border:1px solid var(--line);background:linear-gradient(160deg,color-mix(in srgb,var(--brand) 18%,var(--surface)),var(--surface));box-shadow:0 30px 70px rgba(0,0,0,.22);backdrop-filter:blur(14px)}
.cd-label{font-size:11.5px;font-weight:720;letter-spacing:.14em;text-transform:uppercase;color:var(--brand);margin:0 0 10px}
.cd-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.cd-grid strong{display:block;font-size:clamp(24px,4vw,34px);font-weight:760;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.cd-grid span{display:block;margin-top:5px;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.cta{min-height:56px;padding:0 26px;border-radius:999px;background:var(--brand);color:var(--on-brand);font-weight:720;font-size:16px;display:inline-flex;align-items:center;justify-content:center;gap:10px;box-shadow:0 16px 40px color-mix(in srgb,var(--brand) 36%,transparent);transition:transform .15s,filter .18s;width:fit-content;max-width:100%}
.cta:hover{filter:brightness(1.07)}
.cta:active{transform:scale(.98)}
.cta-note{font-size:12px;color:var(--muted);margin:8px 0 0;padding-left:6px}
.agenda{padding:16px 18px;border-radius:18px;border:1px solid var(--line);background:color-mix(in srgb,var(--surface) 76%,transparent);backdrop-filter:blur(10px)}
.agenda h2{font-size:11.5px;font-weight:720;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:0 0 10px}
.agenda ol{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.agenda li{display:flex;gap:12px;align-items:baseline;font-size:13.5px;line-height:1.4}
.agenda time{font-weight:720;font-variant-numeric:tabular-nums;color:var(--brand);flex:0 0 44px}
.ev.layout-split .ev-main{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);align-items:center}
.ev.layout-split .ev-side{align-self:center}
.ev.layout-minimal .ev-bg::after{display:none}
.ev.layout-minimal .ev-bg::before{opacity:.3}
.ev.layout-minimal .ev-main{grid-template-columns:1fr;max-width:760px}
.ev.layout-minimal .ev-side{grid-template-columns:1fr;max-width:420px}
.ev.layout-minimal .cta{background:var(--ink);color:var(--bg);box-shadow:none}
.ev.layout-minimal .ev-tag i{background:var(--ink)}
dialog.rsvp{border:1px solid var(--line);border-radius:22px;background:var(--surface);color:var(--ink);padding:0;width:min(440px,calc(100vw - 32px));box-shadow:0 40px 100px rgba(0,0,0,.45)}
dialog.rsvp::backdrop{background:rgba(4,6,14,.62);backdrop-filter:blur(4px)}
.rsvp-inner{padding:24px}
.rsvp-inner h2{margin:0 0 8px;font-size:19px;letter-spacing:-.01em}
.rsvp-inner p{margin:0 0 16px;color:var(--muted);font-size:13.5px;line-height:1.55}
.rsvp-actions{display:flex;gap:8px;flex-wrap:wrap}
.toast{position:fixed;left:50%;bottom:22px;transform:translate(-50%,16px);background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:999px;font-size:13px;font-weight:600;opacity:0;pointer-events:none;transition:all .25s;z-index:40;max-width:calc(100vw - 32px);text-align:center}
.toast.is-on{opacity:1;transform:translate(-50%,0)}
@media (max-width:760px){
  .ev.layout-split .ev-main{grid-template-columns:1fr}
  .ev-nav{margin-bottom:26px}
  .ev-nav-actions .pill span.long{display:none}
  .ev-main{align-content:start;padding-top:8px}
  .cta{width:100%}
}
@media (max-width:420px){.fact{width:100%}.cd-grid{gap:6px}.countdown{padding:14px}}
`;

  const body = `
<a class="skip-link" href="#event-main">${escapeHtml(ui.skip)}</a>
<div class="ev layout-${layout}">
  <div class="ev-bg" aria-hidden="true"></div>
  <div class="ev-inner">
    <nav class="ev-nav" aria-label="Event actions">
      <span class="ev-tag"><i aria-hidden="true"></i>${escapeHtml(ui.upcoming)}</span>
      <div class="ev-nav-actions">
        <button class="pill" id="posterBtn" type="button">⇩ <span class="long">${escapeHtml(ui.exportPoster)}</span></button>
        <button class="pill" id="calendarBtn" type="button">＋ <span class="long">${escapeHtml(ui.addCalendar)}</span></button>
      </div>
    </nav>
    <main class="ev-main" id="event-main">
      <div class="ev-copy">
        <p class="kicker">${escapeHtml(ui.rsvpHint)}</p>
        <h1>${escapeHtml(input.name)}</h1>
        <p class="tagline">${escapeHtml(input.tagline)}</p>
        <p class="desc">${escapeHtml(input.description)}</p>
        <div class="ev-facts" role="group" aria-label="${escapeHtml(ui.detailsAria)}">
          <div class="fact"><span class="ico" aria-hidden="true">◷</span><div><small>${escapeHtml(ui.dateLabel)}</small><strong>${dateDisplay}</strong></div></div>
          <div class="fact"><span class="ico" aria-hidden="true">⌖</span><div><small>${escapeHtml(ui.venueLabel)}</small><strong>${venueDisplay}</strong></div></div>
        </div>
      </div>
      <div class="ev-side">
        ${countdownHtml}
        <div>
          <button class="cta" id="ctaBtn" type="button" aria-label="${escapeHtml(ui.ctaAria)}">${escapeHtml(o.ctaLabel || ui.rsvpHint)} <span aria-hidden="true">→</span></button>
          <p class="cta-note">${escapeHtml(ui.ctaNote)}</p>
        </div>
        ${agendaHtml}
      </div>
    </main>
    ${creditLine(input.lang, input.name)}
  </div>
</div>
<dialog class="rsvp" id="rsvpDialog" aria-labelledby="rsvpTitle">
  <div class="rsvp-inner">
    <h2 id="rsvpTitle">${escapeHtml(ui.dialogTitle)}</h2>
    <p id="rsvpBody">${escapeHtml(ui.dialogBody)}</p>
    <div class="rsvp-actions">
      <button class="pill" id="copyLinkBtn" type="button">⧉ ${escapeHtml(ui.copyLink)}</button>
      <button class="pill" id="dialogCalendarBtn" type="button">＋ ${escapeHtml(ui.addCalendar)}</button>
      <button class="pill" id="closeDialogBtn" type="button">${escapeHtml(ui.close)}</button>
    </div>
  </div>
</dialog>
<div class="toast" id="toast" role="status" aria-live="polite"></div>`;

  const cfg = jsonForScript({
    name: input.name,
    tagline: input.tagline,
    date: o.eventDate,
    venue: o.venue,
    theme: { bg: theme.bg, ink: theme.ink, brand: theme.accent, dark: theme.dark },
    showCountdown: o.showCountdown,
  });
  const labels = jsonForScript(ui);

  const script = `
const CFG = ${cfg};
const UI = ${labels};
const $ = (id) => document.getElementById(id);
const toastEl = $('toast');
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-on');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('is-on'), 2300);
}
function parseDate(raw) {
  const m = String(raw || '').trim().match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})[ T](\\d{1,2}):(\\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), 0, 0);
  if (isNaN(d.getTime())) return null;
  return d;
}
function pad(n) { return String(Math.max(0, Math.floor(n))).padStart(2, '0'); }
function updateCountdown() {
  const wrap = $('countdown');
  if (!wrap) return;
  const target = parseDate(CFG.date);
  const label = $('cdLabel'), grid = $('cdGrid');
  if (!target) { label.textContent = UI.dateFallback; grid.hidden = true; return; }
  const now = Date.now();
  let diff = Math.floor((target.getTime() - now) / 1000);
  if (diff <= 0) {
    const elapsed = -diff;
    label.textContent = elapsed < 4 * 3600 ? UI.liveNow : UI.ended;
    grid.hidden = true;
    return;
  }
  grid.hidden = false;
  const d = Math.floor(diff / 86400); diff -= d * 86400;
  const h = Math.floor(diff / 3600); diff -= h * 3600;
  const m = Math.floor(diff / 60); const s = diff - m * 60;
  $('cdD').textContent = pad(d); $('cdH').textContent = pad(h); $('cdM').textContent = pad(m); $('cdS').textContent = pad(s);
}
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch (e) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}
function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function pad2(n) { return String(n).padStart(2, '0'); }
function icsStamp(d) {
  return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + pad2(d.getMinutes()) + '00';
}
function downloadIcs() {
  const start = parseDate(CFG.date);
  if (!start) { toast(UI.dateFallback); return; }
  const end = new Date(start.getTime() + 2 * 3600 * 1000);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SpecForge//Event Landing//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    'UID:' + Date.now() + '@specforge.web', 'DTSTAMP:' + icsStamp(new Date()),
    'DTSTART:' + icsStamp(start), 'DTEND:' + icsStamp(end),
    'SUMMARY:' + String(CFG.name).replace(/[\\r\\n]/g, ' '),
    'LOCATION:' + String(CFG.venue || '').replace(/[\\r\\n]/g, ' '),
    'DESCRIPTION:' + String(CFG.tagline || '').replace(/[\\r\\n]/g, ' '),
    'END:VEVENT', 'END:VCALENDAR'
  ];
  downloadBlob(new Blob([lines.join('\\r\\n')], { type: 'text/calendar;charset=utf-8' }), 'event.ics');
  toast(UI.calendarSaved);
}
function openDialog() {
  const d = $('rsvpDialog');
  if (d && typeof d.showModal === 'function') d.showModal();
  else if (d) d.setAttribute('open', '');
}
function closeDialog() {
  const d = $('rsvpDialog');
  if (d && typeof d.close === 'function') d.close();
  else if (d) d.removeAttribute('open');
}
function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = String(text).split(/\\s+/);
  let line = '', lines = [];
  const flush = () => { if (line) { lines.push(line); line = ''; } };
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) { flush(); line = word; }
    else line = test;
  }
  flush();
  if (!lines.length) lines = [String(text)];
  while (lines.length > maxLines) {
    const last = lines.pop();
    lines[lines.length - 1] = lines[lines.length - 1] + ' ' + last;
  }
  lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}
function exportPoster() {
  try {
    const W = 1080, H = 1350;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, CFG.theme.bg); g.addColorStop(1, '#101425');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.82, H * 0.16, 10, W * 0.82, H * 0.16, W * 0.75);
    glow.addColorStop(0, CFG.theme.brand + 'cc'); glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    const glow2 = ctx.createRadialGradient(W * 0.1, H * 0.92, 10, W * 0.1, H * 0.92, W * 0.6);
    glow2.addColorStop(0, '#f9c74f66'); glow2.addColorStop(1, 'transparent');
    ctx.fillStyle = glow2; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; ctx.strokeRect(48, 48, W - 96, H - 96);
    const text = CFG.theme.dark ? CFG.theme.ink : CFG.theme.ink;
    ctx.fillStyle = text;
    ctx.font = '700 28px ui-sans-serif, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(String(UI.posterFooter || '').toUpperCase(), 96, 150);
    ctx.fillStyle = CFG.theme.brand; ctx.fillRect(96, 178, 72, 6);
    ctx.fillStyle = text;
    let size = 112;
    ctx.font = '800 ' + size + 'px ui-sans-serif, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    while (ctx.measureText(String(CFG.name).split(/\\s+/)[0] || '').width > W - 200 && size > 56) {
      size -= 6; ctx.font = '800 ' + size + 'px ui-sans-serif, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    }
    let y = wrapCanvasText(ctx, CFG.name, 96, 420, W - 192, Math.round(size * 1.08), 4);
    y += 44;
    ctx.font = '500 40px ui-sans-serif, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = CFG.theme.dark ? 'rgba(255,255,255,.8)' : 'rgba(20,20,30,.8)';
    y = wrapCanvasText(ctx, CFG.tagline, 96, y, W - 192, 56, 4);
    ctx.fillStyle = CFG.theme.brand; ctx.fillRect(96, H - 330, W - 192, 2);
    ctx.fillStyle = text;
    ctx.font = '700 38px ui-sans-serif, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(String(CFG.date || UI.dateFallback), 96, H - 250);
    ctx.font = '500 32px ui-sans-serif, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = CFG.theme.dark ? 'rgba(255,255,255,.72)' : 'rgba(20,20,30,.72)';
    ctx.fillText(String(CFG.venue || ''), 96, H - 190);
    ctx.font = '600 26px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = CFG.theme.dark ? 'rgba(255,255,255,.5)' : 'rgba(20,20,30,.5)';
    ctx.fillText('SpecForge · Event Landing', 96, H - 100);
    c.toBlob((blob) => {
      if (!blob) { toast(UI.posterFailed); return; }
      downloadBlob(blob, 'event-poster.png');
      toast(UI.posterSaved);
    }, 'image/png');
  } catch (e) { toast(UI.posterFailed); }
}

$('ctaBtn').addEventListener('click', openDialog);
$('closeDialogBtn').addEventListener('click', closeDialog);
$('copyLinkBtn').addEventListener('click', async () => { const ok = await copyText(location.href); toast(ok ? UI.copied : UI.copyFailed); });
$('calendarBtn').addEventListener('click', downloadIcs);
$('dialogCalendarBtn').addEventListener('click', downloadIcs);
$('posterBtn').addEventListener('click', exportPoster);
$('rsvpDialog').addEventListener('click', (e) => { if (e.target === $('rsvpDialog')) closeDialog(); });

updateCountdown();
window.setInterval(updateCountdown, 1000);
`;

  return appShell({ lang: input.lang, title: input.name, theme, css, body, script });
}
