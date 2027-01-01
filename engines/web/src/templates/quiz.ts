import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf, type WebTheme } from '../kit';

export interface QuizInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: {
    questionCount: number;
    shuffle: boolean;
    showExplain: boolean;
    passScore: number;
  };
}

export function renderQuiz(input: QuizInput): string {
  const en = input.lang === 'en';
  const theme: WebTheme = themeOf(input.theme);
  const o = input.options;
  const t = en
    ? {
        skip: 'Skip to quiz',
        kicker: 'Quiz builder',
        introTitle: 'Ready when you are',
        introBody: 'Each round draws from a built-in bank of five questions. You will see your score, a pass/fail verdict and a full answer review at the end.',
        introMeta: (o.questionCount) + ' questions · pass mark ' + o.passScore + '%',
        start: 'Start quiz',
        best: 'Best score so far',
        noBest: 'No attempts yet',
        question: 'Question',
        of: 'of',
        score: 'Score',
        next: 'Next question',
        finish: 'See results',
        correct: 'Correct!',
        wrong: 'Not quite.',
        yourAnswer: 'Your answer',
        hint: 'Choose the best answer.',
        correctLabel: 'Correct',
        reviewTitle: 'Answer review',
        pass: 'Passed',
        fail: 'Keep practicing',
        great: 'Great work!',
        close: 'Almost there — review the answers and try again.',
        detail: 'correct · pass mark',
        export: 'Export CSV',
        retry: 'Try again',
        exported: 'CSV exported',
        bestSaved: 'New best score saved',
        attempts: 'attempts',
        answerAria: 'Answer options',
        reviewEmpty: 'Answer at least one question to see a review.',
      }
    : {
        skip: '跳到测验',
        kicker: '随堂测验',
        introTitle: '准备好了就开始',
        introBody: '每轮从内置的 5 道题库中抽题，答完后给出百分制成绩、是否通过以及完整的答题回顾。',
        introMeta: o.questionCount + ' 题 · 及格线 ' + o.passScore + '%',
        start: '开始测验',
        best: '历史最佳',
        noBest: '还没有作答记录',
        question: '第',
        of: '/',
        score: '得分',
        next: '下一题',
        finish: '查看结果',
        correct: '回答正确！',
        wrong: '再想想。',
        yourAnswer: '你的选择',
        hint: '请选择一个最合适的答案。',
        correctLabel: '正确答案',
        reviewTitle: '答题回顾',
        pass: '已通过',
        fail: '继续加油',
        great: '完成得不错！',
        close: '差一点就通过了，看看解析再试一次。',
        detail: '题正确 · 及格线',
        export: '导出 CSV 成绩单',
        retry: '再来一轮',
        exported: '成绩单已导出',
        bestSaved: '已刷新历史最佳',
        attempts: '次作答',
        answerAria: '答案选项',
        reviewEmpty: '至少答完一题后才会生成回顾。',
      };

  const css = `
${creditCss()}
.wrap{width:min(100%,860px);margin:0 auto;padding:clamp(14px,3vw,30px) clamp(12px,3vw,24px) 0}
.kicker{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:8px}
.kicker::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--brand);box-shadow:0 0 0 4px color-mix(in srgb,var(--brand) 22%,transparent)}
h1{margin:6px 0 4px;font-size:clamp(26px,5vw,40px);line-height:1.1;letter-spacing:-.02em;overflow-wrap:anywhere}
.lead{margin:0 0 18px;color:var(--muted);font-size:clamp(13px,2vw,15px);overflow-wrap:anywhere}
.card{border:1px solid var(--line);border-radius:calc(var(--radius) + 6px);background:linear-gradient(150deg,color-mix(in srgb,var(--brand) 13%,var(--surface)),var(--surface) 55%);padding:clamp(16px,3.2vw,30px);box-shadow:0 24px 60px -44px rgba(0,0,0,.55)}
.card h2{margin:0 0 8px;font-size:clamp(19px,3vw,25px);letter-spacing:-.01em}
.card p{margin:0 0 14px;color:var(--muted);font-size:14px;overflow-wrap:anywhere}
.meta{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 18px}
.chip{font-size:12px;border:1px solid var(--line);border-radius:999px;padding:4px 10px;background:var(--bg);color:var(--ink)}
.chip.hot{border-color:var(--brand);background:color-mix(in srgb,var(--brand) 18%,transparent)}
.actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.btn{border:1px solid var(--line);border-radius:999px;padding:10px 17px;font-size:14px;font-weight:650;background:var(--surface);color:var(--ink);transition:transform .15s}
.btn:hover{transform:translateY(-1px)}
.btn.primary{background:var(--brand);color:var(--on-brand);border-color:transparent}
.btn:disabled{opacity:.45;transform:none}
.best{font-size:12.5px;color:var(--muted)}
.topbar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;font-size:12.5px;color:var(--muted)}
.progress{height:7px;border-radius:999px;background:var(--surface2);overflow:hidden;margin-bottom:16px}
.progress i{display:block;height:100%;width:0;background:var(--brand);border-radius:inherit;transition:width .25s}
.qhead{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:6px}
.qtext{margin:0 0 14px;font-size:clamp(17px,2.6vw,22px);font-weight:750;line-height:1.35;letter-spacing:-.01em;overflow-wrap:anywhere}
.opts{display:grid;gap:9px}
.opt{display:flex;align-items:center;gap:10px;text-align:left;width:100%;border:1px solid var(--line);border-radius:14px;background:var(--bg);padding:12px 14px;font-size:14.5px;line-height:1.35;color:var(--ink);transition:border-color .15s,background .15s,transform .15s;overflow-wrap:anywhere}
.opt:hover:not(:disabled){border-color:var(--brand);transform:translateY(-1px)}
.opt .key{flex:0 0 26px;height:26px;border-radius:8px;display:grid;place-items:center;font-size:12px;font-weight:800;background:var(--surface2);color:var(--ink)}
.opt.correct{border-color:#34d399;background:color-mix(in srgb,#34d399 16%,var(--bg))}
.opt.correct .key{background:#34d399;color:#052e1b}
.opt.wrong{border-color:#f87171;background:color-mix(in srgb,#f87171 14%,var(--bg))}
.opt.wrong .key{background:#f87171;color:#3a0b0b}
.feedback{margin-top:12px;border-left:3px solid var(--brand);padding:8px 0 8px 12px;font-size:13.5px;line-height:1.5;color:var(--ink);overflow-wrap:anywhere;min-height:20px}
.feedback.ok{border-color:#34d399}
.feedback.bad{border-color:#f87171}
.feedback small{display:block;color:var(--muted);margin-top:3px}
.foot{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:16px}
.scoreBox{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
.result .scoreBig{font-size:clamp(48px,12vw,84px);font-weight:850;letter-spacing:-.04em;line-height:1;margin:4px 0 6px;font-variant-numeric:tabular-nums}
.result .verdict{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;border-radius:999px;padding:4px 10px;margin-bottom:8px}
.verdict.pass{background:color-mix(in srgb,#34d399 22%,transparent);color:#34d399}
.verdict.fail{background:color-mix(in srgb,#f87171 20%,transparent);color:#f87171}
.review{margin-top:18px;border-top:1px solid var(--line);padding-top:14px}
.review h3{margin:0 0 8px;font-size:14px;letter-spacing:.02em}
.review ol{margin:0;padding:0;list-style:none;display:grid;gap:8px}
.review li{border:1px solid var(--line);border-radius:12px;background:var(--bg);padding:9px 11px;font-size:12.5px;line-height:1.45;overflow-wrap:anywhere}
.review li b{display:block;font-size:13px;margin-bottom:2px}
.review li span{color:var(--muted)}
.review li .ok{color:#34d399}
.review li .no{color:#f87171}
.toast{min-height:18px;font-size:12.5px;color:var(--muted);margin:10px 0 0;overflow-wrap:anywhere}
@media (max-width:480px){.btn{padding:10px 14px}.opt{padding:11px 12px}.foot{align-items:stretch}.foot .btn{width:100%;text-align:center}}
`;

  const body = `
<a class="skip-link" href="#quizCard">${escapeHtml(t.skip)}</a>
<div class="wrap">
  <div class="kicker">${escapeHtml(t.kicker)}</div>
  <h1>${escapeHtml(input.name)}</h1>
  <p class="lead">${escapeHtml(input.tagline)}</p>

  <section class="card" aria-labelledby="quizCardTitle" id="quizCard">
    <div id="startView">
      <h2 id="quizCardTitle">${escapeHtml(t.introTitle)}</h2>
      <p>${escapeHtml(t.introBody)}</p>
      <div class="meta"><span class="chip hot">${escapeHtml(t.introMeta)}</span><span class="chip" id="bestText"></span></div>
      <div class="actions"><button class="btn primary" id="startBtn" type="button">${escapeHtml(t.start)}</button></div>
    </div>

    <div id="quizView" hidden>
      <div class="topbar"><span id="qCounter"></span><span id="scoreText"></span></div>
      <div class="progress" aria-hidden="true"><i id="progressBar"></i></div>
      <div class="qhead" id="qHead"></div>
      <p class="qtext" id="qText"></p>
      <div class="opts" id="opts" role="radiogroup" aria-label="${escapeHtml(t.answerAria)}"></div>
      <div class="feedback" id="feedback" role="status" aria-live="polite"></div>
      <div class="foot">
        <span class="scoreBox" id="scoreBox"></span>
        <button class="btn primary" id="nextBtn" type="button" disabled>${escapeHtml(t.next)}</button>
      </div>
    </div>

    <div id="resultView" class="result" hidden>
      <span class="verdict" id="verdict"></span>
      <h2 id="resultTitle"></h2>
      <div class="scoreBig" id="scoreBig">0%</div>
      <p id="scoreDetail"></p>
      <div class="actions">
        <button class="btn primary" id="exportBtn" type="button">${escapeHtml(t.export)}</button>
        <button class="btn" id="retryBtn" type="button">${escapeHtml(t.retry)}</button>
      </div>
      <div class="review">
        <h3>${escapeHtml(t.reviewTitle)}</h3>
        <ol id="reviewList"></ol>
      </div>
    </div>
    <p class="toast" id="toast" role="status" aria-live="polite"></p>
  </section>
</div>
${creditLine(input.lang, input.name)}
`;

  const bank = [
    {
      id: 'q1',
      zh: { q: '在 HTML 中，哪个元素最适合包裹页面的主导航？', choices: ['<nav>', '<main>', '<div>', '<span>'], answer: 0, explain: '<nav> 表示导航区域，能让辅助技术快速识别页面导航。' },
      en: { q: 'Which HTML element is the most semantic wrapper for a page’s primary navigation?', choices: ['<nav>', '<main>', '<div>', '<span>'], answer: 0, explain: '<nav> marks a navigation landmark so assistive technology can jump straight to it.' },
    },
    {
      id: 'q2',
      zh: { q: '在 CSS Grid 或 Flexbox 中，gap 属性用来做什么？', choices: ['设置元素之间的间距', '设置元素的内边距', '改变字体粗细', '隐藏溢出的内容'], answer: 0, explain: 'gap 只控制项目之间的间距，不会在容器外侧额外增加留白。' },
      en: { q: 'What does the CSS gap property control in Grid or Flexbox?', choices: ['Space between items', 'Padding inside items', 'Font weight', 'Clipping overflow'], answer: 0, explain: 'gap sets spacing only between tracks or items, without adding outer margin.' },
    },
    {
      id: 'q3',
      zh: { q: 'HTTP 状态码 404 表示什么？', choices: ['请求成功', '永久重定向', '资源未找到', '服务器内部错误'], answer: 2, explain: '404 Not Found 表示服务器找不到请求的资源。' },
      en: { q: 'What does the HTTP status code 404 mean?', choices: ['Success', 'Permanent redirect', 'Resource not found', 'Server error'], answer: 2, explain: '404 Not Found means the server could not locate the requested resource.' },
    },
    {
      id: 'q4',
      zh: { q: 'JavaScript 中，哪个关键字声明块级作用域的常量？', choices: ['var', 'let', 'const', 'function'], answer: 2, explain: 'const 声明块级作用域常量，初始化后不能重新赋值。' },
      en: { q: 'In JavaScript, which keyword declares a block-scoped constant?', choices: ['var', 'let', 'const', 'function'], answer: 2, explain: 'const is block-scoped and cannot be reassigned after initialization.' },
    },
    {
      id: 'q5',
      zh: { q: '哪种数据格式由键值对与数组组成，并且是 JavaScript 原生支持的？', choices: ['XML', 'CSV', 'JSON', 'YAML'], answer: 2, explain: 'JSON 可以直接被 JSON.parse 解析，是 Web 中最常用的数据交换格式之一。' },
      en: { q: 'Which data format uses key–value pairs and arrays and is native to JavaScript?', choices: ['XML', 'CSV', 'JSON', 'YAML'], answer: 2, explain: 'JSON can be parsed directly with JSON.parse and is a cornerstone of web data exchange.' },
    },
  ];

  const localizedBank = bank.map((q) => ({ id: q.id, ...(en ? q.en : q.zh) }));
  const script = `
const cfg = ${jsonForScript(o)};
const APP_NAME = ${jsonForScript(input.name)};
const T = ${jsonForScript(t)};
const BANK = ${jsonForScript(localizedBank)};
const LANG = ${en ? "'en'" : "'zh'"};
const KEY = 'sfweb:quiz:quiz:' + APP_NAME;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  read() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } },
  write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
};
const saved = store.read() || {};
let best = typeof saved.best === 'number' ? saved.best : null;
let attempts = typeof saved.attempts === 'number' ? saved.attempts : 0;
let round = [];
let index = 0;
let correctCount = 0;
let answered = [];
let locked = false;

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}
function renderBest() {
  $('bestText').textContent = best === null ? T.noBest : T.best + ': ' + best + '% · ' + attempts + ' ' + T.attempts;
}
function buildRound() {
  let bank = BANK.slice(0, Math.max(1, Math.min(BANK.length, Math.round(cfg.questionCount))));
  if (cfg.shuffle) bank = shuffle(bank);
  round = bank.map((q, i) => ({ id: q.id + '-' + i, text: q }));
  index = 0;
  correctCount = 0;
  answered = [];
  locked = false;
}
function show(view) {
  $('startView').hidden = view !== 'start';
  $('quizView').hidden = view !== 'quiz';
  $('resultView').hidden = view !== 'result';
}
function renderQuestion() {
  const cur = round[index];
  const total = round.length;
  $('qCounter').textContent = T.question + ' ' + (index + 1) + ' ' + T.of + ' ' + total;
  $('scoreText').textContent = T.score + ': ' + (total ? Math.round((correctCount / total) * 100) : 0) + '%';
  $('scoreBox').textContent = T.score + ': ' + correctCount + ' / ' + (index + 1);
  $('qHead').textContent = T.question + ' ' + (index + 1);
  $('qText').textContent = cur.text.q;
  $('progressBar').style.width = Math.round(((index) / total) * 100) + '%';
  const opts = $('opts');
  opts.innerHTML = cur.text.choices.map((c, i) => {
    const key = String.fromCharCode(65 + i);
    const isRight = i === cur.text.answer;
    return '<button type="button" class="opt" role="radio" aria-checked="false" data-i="' + i + '" data-correct="' + (isRight ? 'true' : 'false') + '"><span class="key">' + key + '</span><span>' + esc(c) + '</span></button>';
  }).join('');
  const fb = $('feedback');
  fb.className = 'feedback';
  fb.textContent = T.hint;
  $('nextBtn').disabled = true;
  $('nextBtn').textContent = index === total - 1 ? T.finish : T.next;
  locked = false;
}
function start() {
  buildRound();
  show('quiz');
  renderQuestion();
}
function choose(i) {
  if (locked) return;
  const cur = round[index];
  const correct = i === cur.text.answer;
  locked = true;
  if (correct) correctCount += 1;
  answered.push({ q: cur.text.q, picked: cur.text.choices[i], correctText: cur.text.choices[cur.text.answer], correct: correct, explain: cur.text.explain });
  const buttons = Array.from($('opts').querySelectorAll('.opt'));
  buttons.forEach((b, bi) => {
    b.disabled = true;
    b.setAttribute('aria-checked', bi === i ? 'true' : 'false');
    if (bi === cur.text.answer) b.classList.add('correct');
    if (bi === i && !correct) b.classList.add('wrong');
  });
  const fb = $('feedback');
  fb.className = 'feedback ' + (correct ? 'ok' : 'bad');
  let html = '<strong>' + esc(correct ? T.correct : T.wrong) + '</strong>';
  if (!correct) html += ' ' + esc(T.correctLabel) + ': ' + esc(cur.text.choices[cur.text.answer]);
  if (cfg.showExplain && cur.text.explain) html += '<small>' + esc(cur.text.explain) + '</small>';
  fb.innerHTML = html;
  const total = round.length;
  $('scoreText').textContent = T.score + ': ' + Math.round((correctCount / total) * 100) + '%';
  $('scoreBox').textContent = T.score + ': ' + correctCount + ' / ' + (index + 1);
  $('nextBtn').disabled = false;
}
function finish() {
  const total = round.length;
  const pct = total ? Math.round((correctCount / total) * 100) : 0;
  const passed = pct >= cfg.passScore;
  show('result');
  $('scoreBig').textContent = pct + '%';
  $('verdict').textContent = passed ? T.pass : T.fail;
  $('verdict').className = 'verdict ' + (passed ? 'pass' : 'fail');
  $('resultTitle').textContent = passed ? T.great : T.close;
  $('scoreDetail').textContent = correctCount + ' / ' + total + ' ' + T.detail + ' ' + cfg.passScore + '%';
  const review = $('reviewList');
  if (!answered.length) review.innerHTML = '<li>' + esc(T.reviewEmpty) + '</li>';
  else review.innerHTML = answered.map((a) => '<li><b>' + esc(a.q) + '</b>' + esc(T.yourAnswer) + ': ' + esc(a.picked) + ' · <span class="' + (a.correct ? 'ok' : 'no') + '">' + (a.correct ? T.correct : T.correctLabel + ': ' + a.correctText) + '</span>' + (cfg.showExplain && a.explain ? '<br><span>' + esc(a.explain) + '</span>' : '') + '</li>').join('');
  attempts += 1;
  let msg = '';
  if (best === null || pct > best) { best = pct; store.write({ best: best, attempts: attempts }); msg = T.bestSaved; }
  else store.write({ best: best, attempts: attempts });
  $('toast').textContent = msg;
  renderBest();
}
function csvCell(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }
function exportCsv() {
  const rows = [['question', 'selected', 'correct', 'is_correct', 'explanation']];
  for (const a of answered) rows.push([a.q, a.picked, a.correctText, a.correct ? 'yes' : 'no', a.explain]);
  const body = '\\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\\r\\n');
  const blob = new Blob([body], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'quiz-results.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  $('toast').textContent = T.exported;
}
$('startBtn').addEventListener('click', start);
$('opts').addEventListener('click', (e) => {
  const b = e.target.closest('.opt');
  if (b && !b.disabled) choose(Number(b.getAttribute('data-i')));
});
$('nextBtn').addEventListener('click', () => {
  if ($('nextBtn').disabled) return;
  if (index >= round.length - 1) { finish(); return; }
  index += 1;
  renderQuestion();
});
$('retryBtn').addEventListener('click', () => { $('toast').textContent = ''; start(); });
$('exportBtn').addEventListener('click', exportCsv);
renderBest();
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
