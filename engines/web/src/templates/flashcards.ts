import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf } from '../kit';

export interface FlashcardsInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    deck: string;
    shuffle: boolean;
    dailyGoal: number;
    autoAdvance: boolean;
  };
}

interface Card {
  id: string;
  front: string;
  back: string;
}
interface Deck {
  id: string;
  zh: string;
  en: string;
  cards: Card[];
}

function buildDecks(en: boolean): Deck[] {
  const web: Card[] = en
    ? [
        { id: 'w1', front: 'What is HTML responsible for?', back: 'Marking up the content and structure of a web page.' },
        { id: 'w2', front: 'What does CSS control?', back: 'Visual presentation: colours, typography, spacing and layout.' },
        { id: 'w3', front: 'What is JavaScript used for in the browser?', back: 'Interactivity, logic, DOM updates and browser APIs.' },
        { id: 'w4', front: 'What is the DOM?', back: 'A live tree representation of the document that scripts can read and modify.' },
        { id: 'w5', front: 'What does an HTTP GET request do?', back: 'Asks a server to retrieve a representation of a resource.' },
        { id: 'w6', front: 'When does localStorage keep data?', back: 'After the tab closes — until the user or code clears it, scoped per origin.' },
        { id: 'w7', front: 'What is SVG?', back: 'An XML-based format for resolution-independent vector graphics.' },
        { id: 'w8', front: 'What does the Web Audio API enable?', back: 'Synthesizing, routing, processing and playing audio in the browser.' },
        { id: 'w9', front: 'What makes a PWA a progressive web app?', back: 'It can be installed, works offline and behaves like an app while staying on the web.' },
        { id: 'w10', front: 'What does accessibility (a11y) mean?', back: 'Designing products usable by people with diverse abilities.' },
        { id: 'w11', front: 'What is semantic HTML?', back: 'Using elements for their meaning (nav, main, button) rather than appearance.' },
        { id: 'w12', front: 'What is CSS Grid best for?', back: 'Two-dimensional layouts with rows and columns.' },
      ]
    : [
        { id: 'w1', front: 'HTML 负责什么？', back: '标记网页的内容与结构。' },
        { id: 'w2', front: 'CSS 控制什么？', back: '视觉表现：颜色、字体、间距与布局。' },
        { id: 'w3', front: 'JavaScript 在浏览器里用来做什么？', back: '交互逻辑、DOM 更新与调用浏览器 API。' },
        { id: 'w4', front: '什么是 DOM？', back: '文档的实时树状表示，脚本可以读取并修改它。' },
        { id: 'w5', front: 'HTTP GET 请求做什么？', back: '请服务器返回某个资源的表示。' },
        { id: 'w6', front: 'localStorage 的数据能保存多久？', back: '关闭标签页后仍然保留，直到用户或代码清除；按源隔离。' },
        { id: 'w7', front: '什么是 SVG？', back: '基于 XML、可无损缩放的矢量图形格式。' },
        { id: 'w8', front: 'Web Audio API 能做什么？', back: '在浏览器里合成、路由、处理与播放音频。' },
        { id: 'w9', front: '是什么让 PWA 成为渐进式 Web 应用？', back: '可安装、可离线、具备应用体验，同时保留 Web 的本质。' },
        { id: 'w10', front: '无障碍（a11y）是什么意思？', back: '让不同能力的人都能使用产品。' },
        { id: 'w11', front: '什么是语义化 HTML？', back: '按元素含义（nav、main、button）使用标签，而不是按外观。' },
        { id: 'w12', front: 'CSS Grid 最适合什么？', back: '同时处理行与列的二维布局。' },
      ];

  const words: Card[] = en
    ? [
        { id: 'a1', front: 'accomplish', back: 'to succeed in doing or completing something. “She accomplished the goal ahead of time.”' },
        { id: 'a2', front: 'benefit', back: 'an advantage or profit gained from something. “Regular breaks benefit your focus.”' },
        { id: 'a3', front: 'collaborate', back: 'to work together with others on a shared task. “We collaborate across time zones.”' },
        { id: 'a4', front: 'delicate', back: 'easily damaged; requiring careful handling. “The balance between speed and quality is delicate.”' },
        { id: 'a5', front: 'essential', back: 'absolutely necessary; extremely important. “Clear labels are essential for accessibility.”' },
        { id: 'a6', front: 'feasible', back: 'possible to do easily or conveniently. “The plan is feasible within two weeks.”' },
        { id: 'a7', front: 'genuine', back: 'real and authentic, not fake. “She showed genuine interest in the feedback.”' },
        { id: 'a8', front: 'hesitate', back: 'to pause before saying or doing something. “Do not hesitate to ask questions.”' },
        { id: 'a9', front: 'inspire', back: 'to fill someone with the desire or confidence to do something. “Good tools inspire better work.”' },
        { id: 'a10', front: 'maintain', back: 'to keep something in good condition or continue it. “We maintain the docs every release.”' },
        { id: 'a11', front: 'notable', back: 'worthy of attention; remarkable. “The release includes several notable improvements.”' },
        { id: 'a12', front: 'persuade', back: 'to cause someone to believe or do something through reasoning. “The demo persuaded the team.”' },
      ]
    : [
        { id: 'a1', front: 'accomplish', back: 'v. 完成，实现；“She accomplished the goal ahead of time.”' },
        { id: 'a2', front: 'benefit', back: 'n. 好处；v. 有益于；“Regular breaks benefit your focus.”' },
        { id: 'a3', front: 'collaborate', back: 'v. 合作，协作；“We collaborate across time zones.”' },
        { id: 'a4', front: 'delicate', back: 'adj. 微妙的；需要小心处理的；“The balance between speed and quality is delicate.”' },
        { id: 'a5', front: 'essential', back: 'adj. 必不可少的，本质的；“Clear labels are essential for accessibility.”' },
        { id: 'a6', front: 'feasible', back: 'adj. 可行的；“The plan is feasible within two weeks.”' },
        { id: 'a7', front: 'genuine', back: 'adj. 真正的，真诚的；“She showed genuine interest in the feedback.”' },
        { id: 'a8', front: 'hesitate', back: 'v. 犹豫；“Do not hesitate to ask questions.”' },
        { id: 'a9', front: 'inspire', back: 'v. 激励，启发；“Good tools inspire better work.”' },
        { id: 'a10', front: 'maintain', back: 'v. 维护，保持；“We maintain the docs every release.”' },
        { id: 'a11', front: 'notable', back: 'adj. 值得注意的，显著的；“The release includes several notable improvements.”' },
        { id: 'a12', front: 'persuade', back: 'v. 说服；“The demo persuaded the team.”' },
      ];

  const places: [string, string, string, string][] = [
    ['France', '法国', 'Paris', '巴黎'],
    ['Japan', '日本', 'Tokyo', '东京'],
    ['Australia', '澳大利亚', 'Canberra', '堪培拉'],
    ['Canada', '加拿大', 'Ottawa', '渥太华'],
    ['Brazil', '巴西', 'Brasília', '巴西利亚'],
    ['Kenya', '肯尼亚', 'Nairobi', '内罗毕'],
    ['Norway', '挪威', 'Oslo', '奥斯陆'],
    ['South Korea', '韩国', 'Seoul', '首尔'],
    ['Egypt', '埃及', 'Cairo', '开罗'],
    ['Finland', '芬兰', 'Helsinki', '赫尔辛基'],
    ['New Zealand', '新西兰', 'Wellington', '惠灵顿'],
    ['Mongolia', '蒙古', 'Ulaanbaatar', '乌兰巴托'],
  ];
  const capitals: Card[] = places.map(([countryEn, countryZh, capEn, capZh], i) =>
    en
      ? { id: 'c' + (i + 1), front: 'What is the capital of ' + countryEn + '?', back: capEn }
      : { id: 'c' + (i + 1), front: countryZh + '的首都是哪里？', back: capZh },
  );

  return [
    { id: 'web', zh: '网页基础', en: 'Web Basics', cards: web },
    { id: 'words', zh: '英语核心词', en: 'Core English Words', cards: words },
    { id: 'capitals', zh: '世界首都', en: 'World Capitals', cards: capitals },
  ];
}

export function renderFlashcards(input: FlashcardsInput): string {
  const en = input.lang === 'en';
  const theme = themeOf(input.theme);
  const o = input.options;
  const ui = en
    ? {
        skip: 'Skip to flashcards',
        front: 'Prompt',
        back: 'Answer',
        flipHint: 'Click or press Enter to flip',
        again: 'Review again',
        known: 'Got it',
        knownBadge: 'Mastered',
        prev: 'Previous',
        next: 'Next',
        export: 'Export deck CSV',
        reset: 'Reset progress',
        shuffle: 'Shuffle',
        deck: 'Deck',
        card: 'Card',
        mastered: 'Mastered',
        daily: 'Daily goal',
        allDone: 'Every card in this deck is marked as mastered. Review again or reset progress.',
        empty: 'This deck has no cards.',
        reviewed: 'reviewed today',
        knownAnnounce: 'Marked as mastered',
        resetDone: 'Progress reset for this deck',
        exported: 'Deck exported as CSV',
        exportFailed: 'Export failed — please try again',
        flipLabel: 'Flashcard — activate to flip',
        cardAria: 'Flashcard',
        frontPrefix: 'Question: ',
        backPrefix: 'Answer: ',
        cardsWord: 'cards',
        ofWord: 'of',
        masteredWord: 'mastered',
      }
    : {
        skip: '跳到闪卡',
        front: '正面',
        back: '背面',
        flipHint: '点击或按回车翻面',
        again: '再练一次',
        known: '已掌握',
        knownBadge: '已掌握',
        prev: '上一张',
        next: '下一张',
        export: '导出卡组 CSV',
        reset: '重置进度',
        shuffle: '打乱顺序',
        deck: '卡组',
        card: '卡片',
        mastered: '已掌握',
        daily: '今日目标',
        allDone: '这套卡组已全部标记为“已掌握”，可以再练一次或重置进度。',
        empty: '这套卡组暂时没有卡片。',
        reviewed: '今日已复习',
        knownAnnounce: '已标记为掌握',
        resetDone: '已重置本卡组的进度',
        exported: '卡组已导出为 CSV',
        exportFailed: '导出失败，请重试',
        flipLabel: '闪卡，激活后翻面',
        cardAria: '闪卡',
        frontPrefix: '问题：',
        backPrefix: '答案：',
        cardsWord: '张',
        ofWord: '/',
        masteredWord: '已掌握',
      };

  const decks = buildDecks(en).map((d) => ({
    id: d.id,
    label: en ? d.en : d.zh,
    cards: d.cards,
  }));

  const css = `
${creditCss()}
.fc{width:min(960px,100%);margin:0 auto;padding:clamp(18px,4vw,40px) clamp(16px,4vw,32px) 8px;min-height:100vh;display:flex;flex-direction:column;justify-content:center}
.fc-top{display:flex;align-items:center;gap:14px;margin-bottom:clamp(14px,2.6vw,22px)}
.fc-mark{width:46px;height:46px;flex:0 0 46px;border-radius:14px;display:grid;place-items:center;font-size:22px;font-weight:700;background:linear-gradient(135deg,var(--brand),#f472b6);color:var(--on-brand);box-shadow:0 10px 30px color-mix(in srgb,var(--brand) 28%,transparent)}
.fc-top h1{font-size:clamp(20px,3vw,26px);line-height:1.15;margin:0;letter-spacing:-.01em}
.fc-top p{margin:3px 0 0;color:var(--muted);font-size:13.5px;line-height:1.4}
.fc-deck{margin-left:auto;font-size:12.5px;font-weight:650;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:var(--surface);white-space:nowrap;max-width:46vw;overflow:hidden;text-overflow:ellipsis}
.fc-meta{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
.meter{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:11px 14px;min-width:0}
.meter-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:12.5px;color:var(--muted);margin-bottom:7px}
.meter-top strong{color:var(--ink);font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
.bar{height:6px;border-radius:99px;background:var(--surface2);overflow:hidden}
.bar > i{display:block;height:100%;width:0;background:var(--brand);border-radius:99px;transition:width .3s ease}
.stage{position:relative;perspective:1400px;margin-bottom:14px}
.flashcard{width:100%;min-height:clamp(260px,42vh,360px);position:relative;transform-style:preserve-3d;transition:transform .5s cubic-bezier(.2,.75,.2,1);border-radius:26px;border:1px solid var(--line);background:var(--surface);box-shadow:0 30px 70px rgba(0,0,0,.24);display:block;text-align:left;padding:0}
.flashcard.is-flipped{transform:rotateY(180deg)}
.face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;padding:clamp(20px,4vw,34px);display:flex;flex-direction:column;justify-content:space-between;gap:14px;border-radius:26px;overflow:auto}
.face.back{transform:rotateY(180deg);background:linear-gradient(150deg,color-mix(in srgb,var(--brand) 18%,var(--surface)),var(--surface))}
.face-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.face-label{font-size:12px;font-weight:720;letter-spacing:.13em;text-transform:uppercase;color:var(--brand)}
.face.back .face-label{color:var(--ink)}
.face-badge{font-size:11.5px;font-weight:650;padding:4px 9px;border-radius:999px;background:color-mix(in srgb,var(--brand) 22%,transparent);color:var(--ink);white-space:nowrap}
.card-text{font-size:clamp(20px,4vw,31px);font-weight:680;line-height:1.3;letter-spacing:-.01em;overflow-wrap:anywhere}
.face.back .card-text{font-size:clamp(18px,3.2vw,25px);font-weight:560;line-height:1.45}
.face-foot{font-size:12px;color:var(--muted)}
.fc-controls{display:grid;grid-template-columns:auto 1fr 1fr auto;gap:10px;align-items:center}
.btn{min-height:48px;padding:0 18px;border-radius:999px;border:1px solid var(--line);background:var(--surface2);font-weight:650;font-size:14px;display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap;transition:transform .12s,border-color .18s}
.btn:hover{border-color:var(--brand)}
.btn:active{transform:scale(.97)}
.btn.primary{background:var(--brand);color:var(--on-brand);border-color:transparent}
.btn.icon{padding:0;width:48px;font-size:19px}
.btn:disabled{opacity:.4}
.fc-tools{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:14px}
.tool{min-height:36px;padding:0 13px;border-radius:10px;border:1px solid var(--line);background:transparent;font-size:12.5px;font-weight:600;color:var(--muted)}
.tool:hover{color:var(--ink);border-color:var(--brand)}
.fc-note{text-align:center;color:var(--muted);font-size:12.5px;margin:12px 0 0;min-height:1.2em}
@media (max-width:560px){
  .fc-meta{grid-template-columns:1fr 1fr;gap:8px}
  .fc-controls{grid-template-columns:auto 1fr 1fr auto;gap:8px}
  .btn{padding:0 12px;font-size:13.5px}
  .fc-deck{display:none}
}
`;

  const body = `
<a class="skip-link" href="#deck">${escapeHtml(ui.skip)}</a>
<main class="fc" id="deck">
  <header class="fc-top">
    <div class="fc-mark" aria-hidden="true">▣</div>
    <div>
      <h1>${escapeHtml(input.name)}</h1>
      <p>${escapeHtml(input.tagline)}</p>
    </div>
    <span class="fc-deck" id="deckBadge"></span>
  </header>
  <div class="fc-meta">
    <div class="meter">
      <div class="meter-top"><span>${escapeHtml(ui.mastered)}</span><strong id="masteryText">0 / 0</strong></div>
      <div class="bar" role="progressbar" aria-label="${escapeHtml(ui.mastered)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="masteryBar"><i></i></div>
    </div>
    <div class="meter">
      <div class="meter-top"><span>${escapeHtml(ui.daily)}</span><strong id="dailyText">0 / ${o.dailyGoal}</strong></div>
      <div class="bar" role="progressbar" aria-label="${escapeHtml(ui.daily)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="dailyBar"><i></i></div>
    </div>
  </div>
  <div class="stage">
    <button class="flashcard" id="card" type="button" aria-label="${escapeHtml(ui.flipLabel)}">
      <div class="face front">
        <div class="face-top"><span class="face-label">${escapeHtml(ui.front)}</span><span class="face-badge" id="masteredBadge" hidden>${escapeHtml(ui.knownBadge)}</span></div>
        <div class="card-text" id="frontText"></div>
        <div class="face-foot">${escapeHtml(ui.flipHint)}</div>
      </div>
      <div class="face back" aria-hidden="true">
        <div class="face-top"><span class="face-label">${escapeHtml(ui.back)}</span></div>
        <div class="card-text" id="backText"></div>
        <div class="face-foot">${escapeHtml(ui.flipHint)}</div>
      </div>
    </button>
  </div>
  <div class="fc-controls">
    <button class="btn icon" id="prev" type="button" aria-label="${escapeHtml(ui.prev)}" title="${escapeHtml(ui.prev)}">‹</button>
    <button class="btn" id="again" type="button">↺ ${escapeHtml(ui.again)}</button>
    <button class="btn primary" id="known" type="button">✓ ${escapeHtml(ui.known)}</button>
    <button class="btn icon" id="next" type="button" aria-label="${escapeHtml(ui.next)}" title="${escapeHtml(ui.next)}">›</button>
  </div>
  <div class="fc-tools">
    <button class="tool" id="shuffleBtn" type="button">⇄ ${escapeHtml(ui.shuffle)}</button>
    <button class="tool" id="exportBtn" type="button">⇩ ${escapeHtml(ui.export)}</button>
    <button class="tool" id="resetBtn" type="button">${escapeHtml(ui.reset)}</button>
  </div>
  <p class="fc-note" id="note" role="status" aria-live="polite"></p>
  ${creditLine(input.lang, input.name)}
</main>`;

  const cfg = jsonForScript({
    decks,
    deck: o.deck,
    shuffle: o.shuffle,
    dailyGoal: o.dailyGoal,
    autoAdvance: o.autoAdvance,
    lang: input.lang,
  });
  const labels = jsonForScript(ui);

  const script = `
const CFG = ${cfg};
const UI = ${labels};
const $ = (id) => document.getElementById(id);
const cardEl = $('card'), frontText = $('frontText'), backText = $('backText');
const masteryText = $('masteryText'), masteryBar = $('masteryBar'), dailyText = $('dailyText'), dailyBar = $('dailyBar');
const deckBadge = $('deckBadge'), noteEl = $('note'), masteredBadge = $('masteredBadge');
const prevBtn = $('prev'), nextBtn = $('next'), againBtn = $('again'), knownBtn = $('known');
const deckMeta = CFG.decks.find((d) => d.id === CFG.deck) || CFG.decks[0];
let cards = deckMeta ? deckMeta.cards.slice() : [];
let order = cards.map((_, i) => i);
let pos = 0;
let flipped = false;
let state = { date: todayKey(), reviewed: 0, known: [] };
let sessionCounted = new Set();

function todayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function storageKey() { return 'sfweb:flashcards:' + CFG.lang + ':' + (deckMeta ? deckMeta.id : 'none'); }
function loadState() {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return;
    state = { date: p.date === todayKey() ? p.date : todayKey(), reviewed: p.date === todayKey() ? (Number(p.reviewed) || 0) : 0, known: Array.isArray(p.known) ? p.known.filter((x) => cards.some((c) => c.id === x)) : [] };
  } catch (e) {}
}
function saveState() {
  try { localStorage.setItem(storageKey(), JSON.stringify(state)); } catch (e) {}
}
function isKnown(id) { return state.known.indexOf(id) !== -1; }
function shuffleOrder() {
  order = cards.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = order[i]; order[i] = order[j]; order[j] = t;
  }
}
function currentCard() {
  if (!order.length) return null;
  return cards[order[pos]];
}
function setFlipped(v) {
  flipped = v;
  cardEl.classList.toggle('is-flipped', flipped);
  cardEl.setAttribute('aria-pressed', flipped ? 'true' : 'false');
  cardEl.setAttribute('aria-label', flipped ? UI.backPrefix + (currentCard() ? currentCard().back : '') : UI.frontPrefix + (currentCard() ? currentCard().front : ''));
  const backFace = cardEl.querySelector('.face.back');
  if (backFace) backFace.setAttribute('aria-hidden', flipped ? 'false' : 'true');
  if (flipped) countReview();
}
function countReview() {
  const c = currentCard();
  if (!c) return;
  const token = pos + ':' + c.id;
  if (sessionCounted.has(token)) return;
  sessionCounted.add(token);
  state.date = todayKey();
  state.reviewed += 1;
  saveState();
  renderMeters();
}
function renderMeters() {
  const total = cards.length;
  const knownCount = cards.filter((c) => isKnown(c.id)).length;
  masteryText.textContent = knownCount + ' / ' + total;
  const mp = total ? Math.round(knownCount / total * 100) : 0;
  masteryBar.setAttribute('aria-valuenow', String(mp));
  masteryBar.firstElementChild.style.width = mp + '%';
  dailyText.textContent = state.reviewed + ' / ' + CFG.dailyGoal;
  dailyBar.setAttribute('aria-valuenow', String(Math.min(100, Math.round(state.reviewed / Math.max(1, CFG.dailyGoal) * 100))));
  dailyBar.firstElementChild.style.width = Math.min(100, Math.round(state.reviewed / Math.max(1, CFG.dailyGoal) * 100)) + '%';
}
function render() {
  if (deckBadge) deckBadge.textContent = deckMeta ? deckMeta.label : '';
  renderMeters();
  const c = currentCard();
  if (!c) {
    frontText.textContent = UI.empty;
    backText.textContent = UI.empty;
    prevBtn.disabled = true; nextBtn.disabled = true; againBtn.disabled = true; knownBtn.disabled = true;
    return;
  }
  const known = isKnown(c.id);
  frontText.textContent = c.front;
  backText.textContent = c.back;
  masteredBadge.hidden = !known;
  setFlipped(false);
  prevBtn.disabled = pos <= 0;
  nextBtn.disabled = pos >= order.length - 1;
  noteEl.textContent = (pos + 1) + ' ' + UI.ofWord + ' ' + order.length + (known ? ' · ' + UI.knownBadge : '');
  saveState();
}
function go(delta) {
  if (!order.length) return;
  const next = pos + delta;
  if (next < 0 || next >= order.length) return;
  pos = next;
  render();
}
function markKnown() {
  const c = currentCard();
  if (!c) return;
  if (!isKnown(c.id)) {
    state.known.push(c.id);
    saveState();
  }
  const allKnown = cards.every((x) => isKnown(x.id));
  if (allKnown) {
    noteEl.textContent = UI.allDone;
    renderMeters();
    masteredBadge.hidden = false;
    return;
  }
  if (CFG.autoAdvance) {
    if (pos < order.length - 1) { pos += 1; render(); }
    else {
      const nextIdx = order.findIndex((idx) => !isKnown(cards[idx].id));
      if (nextIdx !== -1) { pos = nextIdx; render(); }
      else { renderMeters(); noteEl.textContent = UI.allDone; }
    }
  } else {
    render();
    noteEl.textContent = UI.knownAnnounce;
  }
}
function exportCsv() {
  try {
    const header = ['id', 'front', 'back', 'mastered'];
    const esc = (v) => '"' + String(v).replace(/"/g, '""') + '"';
    const rows = [header.join(',')].concat(cards.map((c) => [c.id, c.front, c.back, isKnown(c.id) ? '1' : '0'].map(esc).join(',')));
    const blob = new Blob(['\\ufeff' + rows.join('\\r\\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'flashcards-' + (deckMeta ? deckMeta.id : 'deck') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    noteEl.textContent = UI.exported;
  } catch (e) { noteEl.textContent = UI.exportFailed; }
}
function resetProgress() {
  state = { date: todayKey(), reviewed: 0, known: [] };
  sessionCounted = new Set();
  saveState();
  render();
  noteEl.textContent = UI.resetDone;
}

cardEl.addEventListener('click', () => { if (currentCard()) setFlipped(!flipped); });
cardEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.code === 'Space') { e.preventDefault(); if (currentCard()) setFlipped(!flipped); }
});
prevBtn.addEventListener('click', () => go(-1));
nextBtn.addEventListener('click', () => go(1));
againBtn.addEventListener('click', () => { if (pos < order.length - 1) go(1); else { pos = 0; setFlipped(false); renderMeters(); } });
knownBtn.addEventListener('click', markKnown);
$('shuffleBtn').addEventListener('click', () => { shuffleOrder(); pos = 0; render(); });
$('exportBtn').addEventListener('click', exportCsv);
$('resetBtn').addEventListener('click', resetProgress);
window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  else if (e.key === ' ' && e.target !== cardEl) { e.preventDefault(); if (currentCard()) setFlipped(!flipped); }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.date !== todayKey()) {
    state.date = todayKey(); state.reviewed = 0; saveState(); renderMeters();
  }
});

loadState();
if (CFG.shuffle) shuffleOrder();
render();
`;

  return appShell({ lang: input.lang, title: input.name, theme, css, body, script });
}
