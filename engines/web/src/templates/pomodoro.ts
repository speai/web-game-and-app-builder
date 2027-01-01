import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf, type WebTheme } from '../kit';

export interface PomodoroInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    focusMin: number;
    shortBreak: number;
    longBreak: number;
    rounds: number;
    chime: boolean;
    chimeStyle: string;
    autoStart: boolean;
  };
}

export function renderPomodoro(input: PomodoroInput): string {
  const en = input.lang === 'en';
  const theme: WebTheme = themeOf(input.theme);
  const o = input.options;
  const ui = en
    ? {
        skip: 'Skip to timer',
        focus: 'Focus',
        short: 'Short break',
        long: 'Long break',
        start: 'Start',
        pause: 'Pause',
        reset: 'Reset',
        skipPhase: 'Skip',
        today: 'Sessions today',
        focusTime: 'Focus time today',
        round: 'Round',
        of: 'of',
        hint: 'Space: start / pause · R: reset · S: skip',
        timerAria: 'Countdown timer',
        startAria: 'Start timer',
        pauseAria: 'Pause timer',
        resetAria: 'Reset current phase',
        skipAria: 'Skip to next phase',
        doneFocus: 'Focus session complete. Time for a break.',
        doneBreak: 'Break complete. Ready for the next focus round?',
        minShort: 'min',
        roundWord: 'Round',
        started: 'Timer started',
        paused: 'Timer paused',
        resetDone: 'Phase reset',
        skipped: 'Skipped to next phase',
      }
    : {
        skip: '跳到计时器',
        focus: '专注',
        short: '短休息',
        long: '长休息',
        start: '开始',
        pause: '暂停',
        reset: '重置',
        skipPhase: '跳过',
        today: '今日完成',
        focusTime: '今日专注',
        round: '轮次',
        of: '/',
        hint: '空格：开始 / 暂停 · R：重置 · S：跳过',
        timerAria: '倒计时',
        startAria: '开始计时',
        pauseAria: '暂停计时',
        resetAria: '重置当前阶段',
        skipAria: '跳到下一阶段',
        doneFocus: '专注结束，休息一下。',
        doneBreak: '休息结束，准备进入下一轮专注。',
        minShort: '分钟',
        roundWord: '轮',
        started: '计时开始',
        paused: '已暂停',
        resetDone: '当前阶段已重置',
        skipped: '已跳到下一阶段',
      };

  const css = `
${creditCss()}
.pomo{width:min(980px,100%);margin:0 auto;padding:clamp(18px,4vw,44px) clamp(16px,4vw,32px) 8px;min-height:100vh;display:flex;flex-direction:column;justify-content:center}
.pomo-top{display:flex;align-items:center;gap:14px;margin-bottom:clamp(18px,3vw,30px)}
.brand-mark{width:46px;height:46px;flex:0 0 46px;border-radius:14px;display:grid;place-items:center;font-size:24px;font-weight:700;background:linear-gradient(135deg,var(--brand),color-mix(in srgb,var(--brand) 45%,#ff7a59));color:var(--on-brand);box-shadow:0 10px 30px color-mix(in srgb,var(--brand) 28%,transparent)}
.pomo-top h1{font-size:clamp(20px,3vw,26px);line-height:1.15;margin:0;letter-spacing:-.01em}
.pomo-top p{margin:3px 0 0;color:var(--muted);font-size:13.5px;line-height:1.4}
.phase-pill{margin-left:auto;font-size:12.5px;font-weight:650;letter-spacing:.04em;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:var(--surface);white-space:nowrap}
.dial-card{background:linear-gradient(180deg,color-mix(in srgb,var(--surface) 92%,transparent),var(--surface));border:1px solid var(--line);border-radius:28px;padding:clamp(20px,4vw,40px) clamp(18px,4vw,44px);box-shadow:0 30px 70px rgba(0,0,0,.22);display:grid;justify-items:center;gap:20px}
.dial-wrap{position:relative;width:min(260px,68vw);aspect-ratio:1}
.dial-wrap svg{width:100%;height:100%;display:block;transform:rotate(-90deg)}
.track{fill:none;stroke:var(--surface2);stroke-width:10}
.ring{fill:none;stroke:var(--brand);stroke-width:10;stroke-linecap:round;transition:stroke-dashoffset .35s linear,stroke .3s}
.dial-center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:2px}
.phase-label{font-size:12.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--brand)}
.time{font-size:clamp(46px,12vw,64px);font-weight:750;line-height:1;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.round-label{font-size:12.5px;color:var(--muted);margin-top:2px}
.dots{display:flex;gap:8px;min-height:10px}
.dot{width:9px;height:9px;border-radius:50%;background:var(--surface2);transition:background .25s,transform .25s}
.dot.is-done{background:var(--brand)}
.dot.is-now{transform:scale(1.35);background:color-mix(in srgb,var(--brand) 55%,var(--ink))}
.controls{display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;width:100%}
.btn{min-height:48px;padding:0 22px;border-radius:999px;font-weight:650;font-size:15px;border:1px solid var(--line);transition:transform .15s,background .2s,border-color .2s;display:inline-flex;align-items:center;justify-content:center;gap:8px}
.btn:active{transform:scale(.97)}
.btn.primary{min-width:152px;background:var(--brand);color:var(--on-brand);border-color:transparent;box-shadow:0 12px 30px color-mix(in srgb,var(--brand) 32%,transparent)}
.btn.primary:hover{filter:brightness(1.06)}
.btn.ghost{background:var(--surface2)}
.btn.ghost:hover{border-color:var(--brand)}
.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;width:100%;max-width:560px}
.stat{background:color-mix(in srgb,var(--surface2) 70%,transparent);border:1px solid var(--line);border-radius:16px;padding:12px 10px;text-align:center;min-width:0}
.stat strong{display:block;font-size:clamp(17px,3vw,21px);font-weight:720;line-height:1.2;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stat span{display:block;margin-top:4px;font-size:11.5px;color:var(--muted);letter-spacing:.02em}
.hint{text-align:center;color:var(--muted);font-size:12px;margin:14px 0 0;letter-spacing:.02em}
body[data-phase="short"] .ring,body[data-phase="long"] .ring{stroke:var(--rest,var(--brand))}
body[data-phase="short"] .phase-label,body[data-phase="long"] .phase-label{color:var(--rest,var(--brand))}
@media (max-width:520px){.dial-card{border-radius:22px;gap:16px}.btn{padding:0 18px}.stats{gap:8px}}
@media (max-height:640px){.pomo{justify-content:flex-start}.dial-wrap{width:min(200px,58vw)}}
`;

  const body = `
<a class="skip-link" href="#timer">${escapeHtml(ui.skip)}</a>
<main class="pomo" id="timer">
  <header class="pomo-top">
    <div class="brand-mark" aria-hidden="true">◷</div>
    <div>
      <h1>${escapeHtml(input.name)}</h1>
      <p>${escapeHtml(input.tagline)}</p>
    </div>
    <span class="phase-pill" id="phasePill">${escapeHtml(ui.focus)}</span>
  </header>
  <section class="dial-card" aria-label="${escapeHtml(ui.timerAria)}">
    <div class="dial-wrap">
      <svg viewBox="0 0 240 240" role="img" aria-hidden="true">
        <circle class="track" cx="120" cy="120" r="104"></circle>
        <circle class="ring" id="ring" cx="120" cy="120" r="104" stroke-dasharray="653.45" stroke-dashoffset="0"></circle>
      </svg>
      <div class="dial-center">
        <div class="phase-label" id="phaseLabel">${escapeHtml(ui.focus)}</div>
        <div class="time" id="time" role="timer">${String(o.focusMin).padStart(2, '0')}:00</div>
        <div class="round-label" id="roundLabel"></div>
      </div>
    </div>
    <div class="dots" id="dots" aria-hidden="true"></div>
    <div class="controls">
      <button class="btn ghost" id="reset" type="button" aria-label="${escapeHtml(ui.resetAria)}">${escapeHtml(ui.reset)}</button>
      <button class="btn primary" id="toggle" type="button" aria-label="${escapeHtml(ui.startAria)}">${escapeHtml(ui.start)}</button>
      <button class="btn ghost" id="skip" type="button" aria-label="${escapeHtml(ui.skipAria)}">${escapeHtml(ui.skipPhase)}</button>
    </div>
    <div class="stats">
      <div class="stat"><strong id="todayCount">0</strong><span>${escapeHtml(ui.today)}</span></div>
      <div class="stat"><strong id="focusTime">0 ${escapeHtml(ui.minShort)}</strong><span>${escapeHtml(ui.focusTime)}</span></div>
      <div class="stat"><strong id="roundStat">1 / ${o.rounds}</strong><span>${escapeHtml(ui.round)}</span></div>
    </div>
    <div id="live" class="sr-only" aria-live="polite"></div>
  </section>
  <p class="hint">${escapeHtml(ui.hint)}</p>
  ${creditLine(input.lang, input.name)}
</main>`;

  const cfg = jsonForScript({
    focus: o.focusMin * 60,
    short: o.shortBreak * 60,
    long: o.longBreak * 60,
    rounds: o.rounds,
    chime: o.chime,
    chimeStyle: o.chimeStyle,
    autoStart: o.autoStart,
    name: input.name,
    slug: 'pomodoro',
  });
  const labels = jsonForScript(ui);

  const script = `
const CFG = ${cfg};
const UI = ${labels};
const KEY = 'sfweb:pomodoro:' + CFG.slug + ':' + CFG.name;
const $ = (id) => document.getElementById(id);
const ring = $('ring'), timeEl = $('time'), phaseLabel = $('phaseLabel'), phasePill = $('phasePill');
const toggleBtn = $('toggle'), resetBtn = $('reset'), skipBtn = $('skip'), dotsEl = $('dots');
const liveEl = $('live'), roundLabel = $('roundLabel'), roundStat = $('roundStat');
const todayCountEl = $('todayCount'), focusTimeEl = $('focusTime');
const CIRC = 2 * Math.PI * 104;
let phase = 'focus';
let round = 1;
let remaining = CFG.focus;
let running = false;
let endAt = 0;
let timerId = null;
let audioCtx = null;
let stats = { date: todayKey(), sessions: 0, focusSec: 0 };

function todayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function loadStats() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.date === todayKey()) {
      stats = { date: parsed.date, sessions: Number(parsed.sessions) || 0, focusSec: Number(parsed.focusSec) || 0 };
    }
  } catch (e) {}
}
function saveStats() {
  try { localStorage.setItem(KEY, JSON.stringify(stats)); } catch (e) {}
}
function phaseLabelText() {
  return phase === 'focus' ? UI.focus : phase === 'short' ? UI.short : UI.long;
}
function phaseTotal() {
  return phase === 'focus' ? CFG.focus : phase === 'short' ? CFG.short : CFG.long;
}
function fmt(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
function announce(msg) {
  liveEl.textContent = '';
  window.setTimeout(() => { liveEl.textContent = msg; }, 30);
}
function renderDots() {
  dotsEl.innerHTML = '';
  for (let i = 1; i <= CFG.rounds; i++) {
    const d = document.createElement('span');
    d.className = 'dot' + (i < round ? ' is-done' : i === round ? ' is-now' : '');
    dotsEl.appendChild(d);
  }
}
function render() {
  const total = phaseTotal();
  const frac = total > 0 ? Math.min(1, Math.max(0, remaining / total)) : 0;
  ring.style.strokeDashoffset = String(CIRC * (1 - frac));
  timeEl.textContent = fmt(remaining);
  const lab = phaseLabelText();
  phaseLabel.textContent = lab;
  phasePill.textContent = lab;
  document.body.dataset.phase = phase;
  if (CFG.rounds > 1) {
    roundLabel.textContent = UI.roundWord + ' ' + round + ' ' + UI.of + ' ' + CFG.rounds;
    roundStat.textContent = round + ' / ' + CFG.rounds;
  } else {
    roundLabel.textContent = '';
    roundStat.textContent = '1 / 1';
  }
  toggleBtn.textContent = running ? UI.pause : UI.start;
  toggleBtn.setAttribute('aria-label', running ? UI.pauseAria : UI.startAria);
  todayCountEl.textContent = String(stats.sessions);
  const mins = Math.round(stats.focusSec / 60);
  focusTimeEl.textContent = mins + ' ' + UI.minShort;
  renderDots();
  document.title = running ? fmt(remaining) + ' · ' + lab + ' · ' + CFG.name : CFG.name;
}
function tick() {
  if (!running) return;
  remaining = Math.max(0, (endAt - Date.now()) / 1000);
  if (remaining <= 0.02) {
    completePhase();
    return;
  }
  render();
}
function start() {
  if (running) return;
  running = true;
  endAt = Date.now() + remaining * 1000;
  if (timerId) window.clearInterval(timerId);
  timerId = window.setInterval(tick, 200);
  saveStats();
  announce(UI.started);
  render();
}
function pause(quiet) {
  if (!running) return;
  running = false;
  if (timerId) { window.clearInterval(timerId); timerId = null; }
  remaining = Math.max(0, (endAt - Date.now()) / 1000);
  if (!quiet) announce(UI.paused);
  render();
}
function setPhase(next, keepRunning) {
  phase = next;
  remaining = phaseTotal();
  if (keepRunning) {
    running = true;
    endAt = Date.now() + remaining * 1000;
    if (timerId) window.clearInterval(timerId);
    timerId = window.setInterval(tick, 200);
  }
  render();
}
function advance(countCredit) {
  const wasFocus = phase === 'focus';
  let next;
  if (wasFocus) {
    if (countCredit) {
      stats.sessions += 1;
      stats.focusSec += CFG.focus;
      saveStats();
    }
    next = round >= CFG.rounds ? 'long' : 'short';
  } else {
    round = round >= CFG.rounds ? 1 : round + 1;
    next = 'focus';
  }
  const shouldAuto = CFG.autoStart || countCredit;
  running = false;
  if (timerId) { window.clearInterval(timerId); timerId = null; }
  phase = next;
  remaining = phaseTotal();
  if (shouldAuto) {
    start();
  } else {
    render();
  }
}
function completePhase() {
  pause(true);
  remaining = 0;
  render();
  if (CFG.chime) playChime();
  announce(phase === 'focus' ? UI.doneFocus : UI.doneBreak);
  const wasFocus = phase === 'focus';
  let next;
  if (wasFocus) {
    stats.sessions += 1;
    stats.focusSec += CFG.focus;
    saveStats();
    next = round >= CFG.rounds ? 'long' : 'short';
  } else {
    round = round >= CFG.rounds ? 1 : round + 1;
    next = 'focus';
  }
  phase = next;
  remaining = phaseTotal();
  if (CFG.autoStart) {
    start();
  } else {
    render();
  }
}
function checkMidnight() {
  if (stats.date !== todayKey()) {
    stats = { date: todayKey(), sessions: 0, focusSec: 0 };
    saveStats();
    render();
  }
}
function playChime() {
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const tones = { bell: [880, 1318.5], soft: [523.25, 659.25], digital: [990, 990] };
    const pair = tones[CFG.chimeStyle] || tones.bell;
    if (CFG.chimeStyle === 'digital') {
      for (let i = 0; i < 3; i++) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.value = pair[0];
        gain.gain.setValueAtTime(0.0001, now + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.18 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.14);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(now + i * 0.18);
        osc.stop(now + i * 0.18 + 0.16);
      }
      return;
    }
    pair.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      const peak = CFG.chimeStyle === 'soft' ? 0.08 : 0.12;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak / (idx + 1), now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 1.1 : 1.8));
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 2);
    });
  } catch (e) {}
}

toggleBtn.addEventListener('click', () => {
  checkMidnight();
  if (running) pause(false); else start();
});
resetBtn.addEventListener('click', () => {
  pause(true);
  remaining = phaseTotal();
  announce(UI.resetDone);
  render();
});
skipBtn.addEventListener('click', () => {
  pause(true);
  announce(UI.skipped);
  advance(false);
});
window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space') { e.preventDefault(); toggleBtn.click(); }
  else if (e.key === 'r' || e.key === 'R') resetBtn.click();
  else if (e.key === 's' || e.key === 'S') skipBtn.click();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkMidnight();
    if (running) tick(); else render();
  }
});

loadStats();
render();
`;

  return appShell({ lang: input.lang, title: input.name, theme, css, body, script });
}
