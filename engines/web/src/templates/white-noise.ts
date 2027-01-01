import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf } from '../kit';

export interface WhiteNoiseInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    sound: string;
    layer: string;
    volume: string;
    timerMin: number;
    fadeOut: boolean;
  };
}

const SOUNDS = [
  { id: 'rain', zh: '雨声', en: 'Rain', glyph: '☂' },
  { id: 'ocean', zh: '海浪', en: 'Ocean', glyph: '≈' },
  { id: 'wind', zh: '风声', en: 'Wind', glyph: '〰' },
  { id: 'fire', zh: '炉火', en: 'Fire', glyph: '♨' },
  { id: 'brown', zh: '棕色噪音', en: 'Brown noise', glyph: '●' },
] as const;

export function renderWhiteNoise(input: WhiteNoiseInput): string {
  const en = input.lang === 'en';
  const theme = themeOf(input.theme);
  const o = input.options;
  const ui = en
    ? {
        skip: 'Skip to sound mixer',
        primary: 'Primary sound',
        layer: 'Layer',
        none: 'None',
        volume: 'Volume',
        low: 'Low',
        medium: 'Medium',
        high: 'High',
        play: 'Play',
        pause: 'Pause',
        timer: 'Sleep timer',
        noTimer: 'No timer',
        timerDone: 'Timer finished — sound faded out',
        playing: 'Playing',
        paused: 'Paused',
        hint: 'Use headphones for the best experience · Audio is synthesized live and never leaves your device',
        orbAria: 'Ambient sound visualizer',
        playAria: 'Play ambient sound',
        pauseAria: 'Pause ambient sound',
        soundAria: 'Choose primary sound',
        layerAria: 'Choose layer sound',
        volumeAria: 'Choose volume',
        timerNote: 'Fades out over 10 seconds',
        started: 'Ambient sound playing',
        stopped: 'Ambient sound paused',
        unsupported: 'Web Audio is not supported in this browser',
        mixed: 'Mix',
      }
    : {
        skip: '跳到声音混音器',
        primary: '主声源',
        layer: '叠层',
        none: '不叠加',
        volume: '音量',
        low: '轻',
        medium: '中',
        high: '高',
        play: '播放',
        pause: '暂停',
        timer: '定时关闭',
        noTimer: '不计时',
        timerDone: '定时结束，声音已淡出',
        playing: '播放中',
        paused: '已暂停',
        hint: '建议佩戴耳机 · 声音在浏览器本地实时合成，不会上传到任何地方',
        orbAria: '环境声律动',
        playAria: '播放环境声',
        pauseAria: '暂停环境声',
        soundAria: '选择主声源',
        layerAria: '选择叠层声源',
        volumeAria: '选择音量',
        timerNote: '最后 10 秒渐弱淡出',
        started: '环境声开始播放',
        stopped: '环境声已暂停',
        unsupported: '当前浏览器不支持 Web Audio',
        mixed: '混音',
      };

  const soundButtons = SOUNDS.map(
    (s) =>
      `<button class="snd" type="button" data-sound="${s.id}" aria-pressed="false"><span class="snd-ico" aria-hidden="true">${s.glyph}</span><span>${escapeHtml(en ? s.en : s.zh)}</span></button>`,
  ).join('');
  const layerOptions = [
    `<option value="none">${escapeHtml(ui.none)}</option>`,
    ...SOUNDS.map((s) => `<option value="${s.id}">${escapeHtml(en ? s.en : s.zh)}</option>`),
  ].join('');
  const volButtons = (['low', 'medium', 'high'] as const)
    .map((v) => `<button class="seg" type="button" data-vol="${v}" aria-pressed="false">${escapeHtml(ui[v])}</button>`)
    .join('');

  const css = `
${creditCss()}
.wn{width:min(960px,100%);margin:0 auto;padding:clamp(18px,4vw,40px) clamp(16px,4vw,32px) 8px;min-height:100vh;display:flex;flex-direction:column;justify-content:center}
.wn-top{display:flex;align-items:center;gap:14px;margin-bottom:clamp(16px,3vw,24px)}
.wn-mark{width:46px;height:46px;flex:0 0 46px;border-radius:14px;display:grid;place-items:center;font-size:22px;font-weight:700;background:linear-gradient(135deg,var(--brand),#60a5fa);color:var(--on-brand);box-shadow:0 10px 30px color-mix(in srgb,var(--brand) 28%,transparent)}
.wn-top h1{font-size:clamp(20px,3vw,26px);line-height:1.15;margin:0;letter-spacing:-.01em}
.wn-top p{margin:3px 0 0;color:var(--muted);font-size:13.5px;line-height:1.4}
.status-pill{margin-left:auto;font-size:12.5px;font-weight:650;letter-spacing:.04em;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:var(--surface);white-space:nowrap;display:inline-flex;align-items:center;gap:7px}
.status-pill i{width:7px;height:7px;border-radius:50%;background:var(--muted)}
body.is-playing .status-pill i{background:var(--brand);box-shadow:0 0 0 4px color-mix(in srgb,var(--brand) 24%,transparent);animation:breathe 2.4s ease-in-out infinite}
.wn-card{background:var(--surface);border:1px solid var(--line);border-radius:28px;box-shadow:0 30px 70px rgba(0,0,0,.24);padding:clamp(18px,3.6vw,34px);display:grid;gap:20px}
.hero{display:grid;grid-template-columns:auto 1fr;gap:clamp(16px,3vw,28px);align-items:center}
.orb{position:relative;width:clamp(92px,18vw,124px);aspect-ratio:1;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--brand) 85%,#fff 15%),color-mix(in srgb,var(--brand) 55%,#0b1020));box-shadow:0 18px 44px color-mix(in srgb,var(--brand) 34%,transparent)}
.orb::before,.orb::after{content:"";position:absolute;inset:-8%;border-radius:50%;border:1px solid color-mix(in srgb,var(--brand) 45%,transparent);opacity:0}
body.is-playing .orb::before{animation:ripple 3.2s ease-out infinite}
body.is-playing .orb::after{animation:ripple 3.2s ease-out 1.6s infinite}
.orb span{font-size:clamp(34px,7vw,46px);color:var(--on-brand);line-height:1;position:relative;z-index:1}
.orb-rings{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}
.bars{display:flex;align-items:flex-end;gap:4px;height:30px;position:absolute;bottom:-44px;left:50%;transform:translateX(-50%)}
.bars i{display:block;width:4px;height:8px;border-radius:4px;background:var(--brand);opacity:.5}
body.is-playing .bars i{animation:bar 1.1s ease-in-out infinite;opacity:.95}
body.is-playing .bars i:nth-child(2){animation-delay:.15s}
body.is-playing .bars i:nth-child(3){animation-delay:.32s}
body.is-playing .bars i:nth-child(4){animation-delay:.08s}
body.is-playing .bars i:nth-child(5){animation-delay:.24s}
.hero-info{min-width:0}
.hero-label{font-size:11.5px;font-weight:720;letter-spacing:.14em;text-transform:uppercase;color:var(--brand);margin:0 0 4px}
.hero-sound{font-size:clamp(24px,4.4vw,34px);font-weight:760;line-height:1.12;letter-spacing:-.02em;margin:0;overflow-wrap:anywhere}
.hero-mix{font-size:13.5px;color:var(--muted);margin:6px 0 0;line-height:1.45}
.hero-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:16px}
.play{min-height:56px;padding:0 26px;border-radius:999px;background:var(--brand);color:var(--on-brand);font-weight:720;font-size:16px;display:inline-flex;align-items:center;gap:10px;box-shadow:0 14px 36px color-mix(in srgb,var(--brand) 34%,transparent);transition:transform .14s,filter .18s}
.play:hover{filter:brightness(1.06)}
.play:active{transform:scale(.97)}
.timer-chip{display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border-radius:999px;border:1px solid var(--line);background:var(--surface2);font-size:13px;font-weight:620;font-variant-numeric:tabular-nums;white-space:nowrap}
.timer-chip small{font-weight:500;color:var(--muted)}
.block{display:grid;gap:9px;min-width:0}
.block-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.block-title{font-size:11.5px;font-weight:720;letter-spacing:.13em;text-transform:uppercase;color:var(--muted)}
.block-note{font-size:11.5px;color:var(--muted)}
.sounds{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.snd{min-height:76px;padding:10px 6px;border-radius:16px;border:1px solid var(--line);background:var(--surface2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;font-size:12.5px;font-weight:620;color:var(--muted);transition:all .16s;min-width:0;text-align:center;line-height:1.25}
.snd:hover{color:var(--ink);border-color:var(--brand)}
.snd[aria-pressed="true"]{background:color-mix(in srgb,var(--brand) 20%,var(--surface2));border-color:var(--brand);color:var(--ink)}
.snd-ico{font-size:22px;line-height:1}
.mix-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.select-shell{display:flex;align-items:center;gap:8px;background:var(--surface2);border:1px solid var(--line);border-radius:13px;padding:0 12px;min-height:46px;flex:1 1 180px;max-width:320px}
.select-shell label{font-size:12px;color:var(--muted);white-space:nowrap}
.select-shell select{flex:1;min-width:0;background:none;border:0;outline:none;font-size:13.5px;font-weight:620;padding:10px 2px;cursor:pointer}
.select-shell select option{background:var(--surface);color:var(--ink)}
.seg-group{display:inline-flex;padding:4px;border-radius:13px;background:var(--surface2);border:1px solid var(--line);gap:2px}
.seg{min-height:36px;padding:0 14px;border-radius:10px;font-size:13px;font-weight:620;color:var(--muted);transition:all .16s}
.seg:hover{color:var(--ink)}
.seg[aria-pressed="true"]{background:var(--brand);color:var(--on-brand)}
.hint{text-align:center;color:var(--muted);font-size:12px;margin:12px 0 0;line-height:1.5;padding:0 8px}
.toast{position:fixed;left:50%;bottom:22px;transform:translate(-50%,16px);background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:999px;font-size:13px;font-weight:600;opacity:0;pointer-events:none;transition:all .25s;z-index:30;max-width:calc(100vw - 32px);text-align:center}
.toast.is-on{opacity:1;transform:translate(-50%,0)}
@keyframes ripple{0%{transform:scale(.96);opacity:.7}100%{transform:scale(1.5);opacity:0}}
@keyframes bar{0%,100%{height:7px}50%{height:28px}}
@keyframes breathe{50%{transform:scale(1.18)}}
@media (max-width:620px){
  .sounds{grid-template-columns:repeat(3,minmax(0,1fr))}
  .hero{grid-template-columns:1fr;justify-items:center;text-align:center}
  .hero-actions{justify-content:center}
  .orb{margin-bottom:8px}
  .mix-row{justify-content:center}
  .wn-card{border-radius:22px}
}
`;

  const body = `
<a class="skip-link" href="#mixer">${escapeHtml(ui.skip)}</a>
<main class="wn" id="mixer">
  <header class="wn-top">
    <div class="wn-mark" aria-hidden="true">♪</div>
    <div>
      <h1>${escapeHtml(input.name)}</h1>
      <p>${escapeHtml(input.tagline)}</p>
    </div>
    <span class="status-pill" id="statusPill"><i aria-hidden="true"></i><span>${escapeHtml(ui.paused)}</span></span>
  </header>
  <section class="wn-card">
    <div class="hero">
      <div class="orb" role="img" aria-label="${escapeHtml(ui.orbAria)}">
        <div class="orb-rings"><span aria-hidden="true">♪</span></div>
        <div class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      </div>
      <div class="hero-info">
        <p class="hero-label">${escapeHtml(ui.primary)}</p>
        <p class="hero-sound" id="heroSound"></p>
        <p class="hero-mix" id="heroMix"></p>
        <div class="hero-actions">
          <button class="play" id="playBtn" type="button" aria-label="${escapeHtml(ui.playAria)}">▶ <span id="playLabel">${escapeHtml(ui.play)}</span></button>
          <span class="timer-chip" id="timerChip">⏱ <small>${escapeHtml(ui.timer)}</small> <span id="timerText"></span></span>
        </div>
      </div>
    </div>
    <div class="block">
      <div class="block-head"><span class="block-title" id="soundsLabel">${escapeHtml(ui.primary)}</span></div>
      <div class="sounds" id="sounds" role="group" aria-labelledby="soundsLabel">${soundButtons}</div>
    </div>
    <div class="mix-row">
      <div class="select-shell">
        <label for="layerSelect">${escapeHtml(ui.layer)}</label>
        <select id="layerSelect" aria-label="${escapeHtml(ui.layerAria)}">${layerOptions}</select>
      </div>
      <div class="seg-group" id="volGroup" role="group" aria-label="${escapeHtml(ui.volumeAria)}">${volButtons}</div>
    </div>
    <div id="live" class="sr-only" role="status" aria-live="polite"></div>
  </section>
  <p class="hint">${escapeHtml(ui.hint)}</p>
  ${creditLine(input.lang, input.name)}
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
</main>`;

  const soundMeta = SOUNDS.map((s) => ({ id: s.id, label: en ? s.en : s.zh }));
  const cfg = jsonForScript({
    sound: o.sound,
    layer: o.layer,
    volume: o.volume,
    timerMin: o.timerMin,
    fadeOut: o.fadeOut,
    sounds: soundMeta,
  });
  const labels = jsonForScript(ui);

  const script = `
const CFG = ${cfg};
const UI = ${labels};
const $ = (id) => document.getElementById(id);
const STORE_KEY = 'sfweb:white-noise:v1';
const soundIds = CFG.sounds.map((s) => s.id);
let currentSound = soundIds.indexOf(CFG.sound) !== -1 ? CFG.sound : 'rain';
let currentLayer = CFG.layer === 'none' || soundIds.indexOf(CFG.layer) !== -1 ? CFG.layer : 'none';
let currentVol = ['low', 'medium', 'high'].indexOf(CFG.volume) !== -1 ? CFG.volume : 'medium';
const VOL = { low: 0.16, medium: 0.3, high: 0.5 };
let ctx = null, master = null, activeNodes = [], whiteBuf = null, brownBuf = null;
let playing = false;
let timerLeft = CFG.timerMin > 0 ? CFG.timerMin * 60 : 0;
let timerId = null;
let toastTimer = null;

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('is-on');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('is-on'), 2200);
}
function labelOf(id) {
  const s = CFG.sounds.find((x) => x.id === id);
  return s ? s.label : id;
}
function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const p = JSON.parse(raw);
    if (p && typeof p === 'object') {
      if (typeof p.sound === 'string' && soundIds.indexOf(p.sound) !== -1) currentSound = p.sound;
      if (typeof p.layer === 'string' && (p.layer === 'none' || soundIds.indexOf(p.layer) !== -1)) currentLayer = p.layer;
      if (typeof p.volume === 'string' && VOL[p.volume]) currentVol = p.volume;
    }
  } catch (e) {}
}
function savePrefs() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ sound: currentSound, layer: currentLayer, volume: currentVol })); } catch (e) {}
}
function ensureCtx() {
  if (ctx) return true;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return false;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  return true;
}
function noiseBuffer(brown) {
  if (brown && brownBuf) return brownBuf;
  if (!brown && whiteBuf) return whiteBuf;
  const len = Math.floor(ctx.sampleRate * 3.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  if (brown) {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      data[i] = Math.max(-1, Math.min(1, last * 3.4));
    }
    brownBuf = buf;
  } else {
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    whiteBuf = buf;
  }
  return buf;
}
function addSource(node) {
  activeNodes.push(node);
  try { node.start(); } catch (e) {}
  return node;
}
function addLfo(param, rate, depth, base) {
  const lfo = ctx.createOscillator();
  const amp = ctx.createGain();
  lfo.frequency.value = rate;
  amp.gain.value = depth;
  param.value = base;
  lfo.connect(amp).connect(param);
  addSource(lfo);
  return { lfo, amp };
}
function buildSound(type) {
  const out = ctx.createGain();
  out.gain.value = 0.84;
  const src = addSource(ctx.createBufferSource());
  if (type === 'rain') {
    src.buffer = noiseBuffer(false); src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7200;
    const g = ctx.createGain();
    const mod = addLfo(g.gain, 0.17, 0.08, 0.5);
    src.connect(hp).connect(lp).connect(g).connect(out);
  } else if (type === 'ocean') {
    src.buffer = noiseBuffer(true); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g = ctx.createGain();
    addLfo(g.gain, 0.085, 0.3, 0.62);
    const g2 = ctx.createGain(); g2.gain.value = 0.9;
    src.connect(lp).connect(g).connect(g2).connect(out);
  } else if (type === 'wind') {
    src.buffer = noiseBuffer(false); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
    addLfo(bp.frequency, 0.11, 340, 520);
    const g = ctx.createGain();
    addLfo(g.gain, 0.13, 0.22, 0.44);
    src.connect(bp).connect(g).connect(out);
  } else if (type === 'fire') {
    src.buffer = noiseBuffer(true); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    const g = ctx.createGain(); g.gain.value = 0.62;
    src.connect(lp).connect(g).connect(out);
    const cr = addSource(ctx.createBufferSource());
    cr.buffer = noiseBuffer(false); cr.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2600; hp.Q.value = 1.8;
    const cg = ctx.createGain();
    addLfo(cg.gain, 6.3, 0.05, 0.1);
    cr.connect(hp).connect(cg).connect(out);
  } else {
    src.buffer = noiseBuffer(true); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300;
    const g = ctx.createGain(); g.gain.value = 0.9;
    src.connect(lp).connect(g).connect(out);
  }
  return out;
}
function stopGraph() {
  activeNodes.forEach((n) => { try { n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} });
  activeNodes = [];
}
function buildGraph() {
  stopGraph();
  if (!ctx) return;
  const primary = buildSound(currentSound);
  primary.gain.value = 0.84;
  primary.connect(master);
  if (currentLayer !== 'none') {
    const layerOut = ctx.createGain();
    layerOut.gain.value = 0.42;
    const layer = buildSound(currentLayer);
    layer.connect(layerOut).connect(master);
  }
}
async function start() {
  if (!ensureCtx()) { toast(UI.unsupported); return; }
  if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) {} }
  buildGraph();
  playing = true;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
  master.gain.linearRampToValueAtTime(VOL[currentVol] || 0.3, now + 0.45);
  if (CFG.timerMin > 0) timerLeft = CFG.timerMin * 60;
  startTimer();
  render();
  announce(UI.started);
}
function stop(quiet) {
  if (!playing) return;
  playing = false;
  stopTimer();
  if (ctx && master) {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
    master.gain.linearRampToValueAtTime(0.0001, now + 0.25);
  }
  window.setTimeout(() => { if (!playing) stopGraph(); }, 320);
  if (!quiet) announce(UI.stopped);
  render();
}
function startTimer() {
  stopTimer();
  if (!(CFG.timerMin > 0)) { timerLeft = 0; updateTimer(); return; }
  timerId = window.setInterval(() => {
    if (!playing) return;
    timerLeft -= 1;
    if (timerLeft <= 0) {
      timerLeft = 0;
      finishTimer();
      return;
    }
    updateTimer();
    if (CFG.fadeOut && timerLeft <= 10 && ctx && master) {
      const frac = Math.max(0.0001, timerLeft / 10);
      try { master.gain.setTargetAtTime((VOL[currentVol] || 0.3) * frac, ctx.currentTime, 0.25); } catch (e) {}
    }
  }, 1000);
  updateTimer();
}
function stopTimer() { if (timerId) { window.clearInterval(timerId); timerId = null; } }
function finishTimer() {
  stopTimer();
  playing = false;
  stopGraph();
  if (ctx && master) { try { master.gain.value = 0; } catch (e) {} }
  render();
  announce(UI.timerDone);
  toast(UI.timerDone);
}
function updateTimer() {
  const el = $('timerText');
  const chip = $('timerChip');
  if (!(CFG.timerMin > 0)) { el.textContent = UI.noTimer; chip.title = UI.noTimer; return; }
  const m = Math.floor(timerLeft / 60), s = timerLeft % 60;
  el.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  chip.title = UI.timerNote;
}
function announce(msg) {
  const live = $('live'); live.textContent = ''; window.setTimeout(() => { live.textContent = msg; }, 30);
}
function render() {
  document.body.classList.toggle('is-playing', playing);
  $('heroSound').textContent = labelOf(currentSound);
  $('heroMix').textContent = currentLayer === 'none' ? inputSafeTagline() : UI.mixed + ': ' + labelOf(currentSound) + ' + ' + labelOf(currentLayer);
  $('playBtn').setAttribute('aria-label', playing ? UI.pauseAria : UI.playAria);
  $('playBtn').innerHTML = (playing ? '❚❚ ' : '▶ ') + '<span id="playLabel"></span>';
  $('playLabel').textContent = playing ? UI.pause : UI.play;
  const pill = $('statusPill');
  pill.lastElementChild.textContent = playing ? UI.playing : UI.paused;
  document.querySelectorAll('.snd').forEach((b) => b.setAttribute('aria-pressed', b.dataset.sound === currentSound ? 'true' : 'false'));
  document.querySelectorAll('.seg').forEach((b) => b.setAttribute('aria-pressed', b.dataset.vol === currentVol ? 'true' : 'false'));
  $('layerSelect').value = currentLayer;
  updateTimer();
}
function inputSafeTagline() {
  return ${JSON.stringify(input.tagline)} || '';
}
function applyPrefs() {
  savePrefs();
  if (playing) { buildGraph(); }
  render();
}

loadPrefs();
$('sounds').addEventListener('click', (e) => {
  const b = e.target.closest ? e.target.closest('.snd') : null;
  if (!b) return;
  if (currentSound === b.dataset.sound) return;
  currentSound = b.dataset.sound;
  applyPrefs();
});
$('layerSelect').addEventListener('change', (e) => { currentLayer = e.target.value; applyPrefs(); });
$('volGroup').addEventListener('click', (e) => {
  const b = e.target.closest ? e.target.closest('.seg') : null;
  if (!b) return;
  currentVol = b.dataset.vol;
  savePrefs();
  if (playing && ctx && master) {
    try { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(VOL[currentVol], ctx.currentTime, 0.12); } catch (err) {}
  }
  render();
});
$('playBtn').addEventListener('click', () => { if (playing) stop(false); else start(); });
window.addEventListener('pagehide', () => { stopTimer(); stopGraph(); });
render();
`;

  return appShell({ lang: input.lang, title: input.name, theme, css, body, script });
}
