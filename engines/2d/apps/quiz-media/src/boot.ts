import { GameLoop, SaveStore, bindVisibilityPause } from '@games/core';
import {
  $,
  setText,
  pulseClass,
  GameChrome,
  AudioDirector,
  DialogController,
  hapticCue,
  newSeed,
  platformStorage,
  type BrandConfig,
} from '@games/ui';
import {
  QUIZ_MEDIA_MODE_LABEL,
  QUIZ_MEDIA_PACKS,
  createStateQuizMedia,
  currentQuizMediaQuestion,
  dispatchQuizMedia,
  normalizeConfigQuizMedia,
  quizMediaSignature,
  quizMediaStars,
  type QuizMediaQuestion,
  type StateQuizMedia,
  type QuizMediaAction,
} from '@games/kernel-quiz-media';
import { quizMediaIcon } from './art';
import { QUIZ_MEDIA_MOTIFS, motifDurationMs } from './audio';

export interface GameQuizMediaOptions {
  pack?: string;
  mode?: string;
}

export interface BootQuizMediaConfig {
  brand: BrandConfig;
  game?: GameQuizMediaOptions;
}

export function bootQuizMedia({ brand, game }: BootQuizMediaConfig): void {
  const cfg = normalizeConfigQuizMedia(game);
  const packSpec = QUIZ_MEDIA_PACKS[cfg.pack];
  const store = new SaveStore(platformStorage(brand.storagePrefix ?? 'games:'));
  const sfx = new AudioDirector({ music: 'calm', library: QUIZ_MEDIA_MOTIFS });
  const bestSlot = `quiz-media:best:${cfg.pack}:${cfg.mode}`;
  const rawBest = store.load<unknown>(bestSlot, 0);
  let best = typeof rawBest === 'number' && Number.isFinite(rawBest) && rawBest > 0 ? Math.floor(rawBest) : 0;

  const stageEl = $('#stage');
  const cardEl = $('#qm-card');
  const scoreEl = $('#score');
  const streakEl = $('#streak');
  const livesEl = $('#lives');
  const bestEl = $('#best');
  const statusEl = $('#status');
  const progressEl = $('#progress');
  const packTagEl = $('#pack-tag');
  const clueTagEl = $('#clue-tag');
  const qIndexEl = $('#q-index');
  const clueStage = $('#clue-stage');
  const clueVisual = $('#clue-visual');
  const playBtn = $<HTMLButtonElement>('#btn-play-clue');
  const playLabel = $('#play-label');
  const promptEl = $('#prompt');
  const optionsEl = $('#options');
  const hintBtn = $<HTMLButtonElement>('#btn-hint');
  const nextBtn = $<HTMLButtonElement>('#btn-next');
  const hintBox = $('#hint-box');
  const explainEl = $('#explain');
  const modal = $('#modal');
  const modalEyebrow = $('#modal-eyebrow');
  const modalTitle = $('#modal-title');
  const modalStars = $('#modal-stars');
  const modalText = $('#modal-text');
  const modalScore = $('#modal-score');
  const modalBest = $('#modal-best');
  const modalRestart = $<HTMLButtonElement>('#modal-restart');

  packTagEl.textContent = packSpec.name;
  packTagEl.setAttribute('title', packSpec.subtitle);

  const dialog = new DialogController(modal, {
    onOpen: () => sfx.duck(true),
    onClose: () => sfx.duck(false),
  });

  let state: StateQuizMedia = createStateQuizMedia({ pack: cfg.pack, mode: cfg.mode }, newSeed());
  let roundEnded = false;
  let clueKey = '';
  let motifTimer = 0;
  let cluePlays = 0;

  const chrome = new GameChrome({
    brand,
    store,
    audio: sfx,
    bridge: { onRestart: () => newGame() },
  });

  function statusOf(): string {
    const q = currentQuizMediaQuestion(state);
    if (state.status === 'done') {
      return state.endedReason === 'out-of-lives'
        ? '爱心用完啦，下次再仔细听听看看～'
        : `全部解开！答对 ${state.correct}/${state.total} 题`;
    }
    if (state.lastEvent === 'pick-correct') {
      return `答对啦！+${state.lastPoints} 分${state.streak >= 2 ? ` · 连对 ${state.streak}` : ''}`;
    }
    if (state.lastEvent === 'pick-wrong' && q) {
      return `差一点，再想想（还剩 ${state.lives} 颗爱心）`;
    }
    if (state.lastEvent === 'hint') return '提示已揭晓，这次得分打 75 折';
    if (state.lastEvent === 'next') return `第 ${state.index + 1} 题来啦，仔细听一看`;
    return q?.item.clue === 'sound' ? '先点喇叭听旋律，再选出答案' : '先看剪影轮廓，再选出答案';
  }

  function renderClue(q: QuizMediaQuestion | null): void {
    if (!q) {
      clueKey = '';
      clueVisual.innerHTML = '';
      clueStage.dataset.clue = '';
      clueStage.dataset.itemId = '';
      clueStage.classList.remove('is-revealed', 'is-playing');
      playBtn.hidden = true;
      return;
    }
    const isSound = q.item.clue === 'sound';
    const revealed = state.answered;
    const key = `${q.item.id}:${revealed ? '1' : '0'}`;
    clueStage.dataset.clue = q.item.clue;
    clueStage.dataset.itemId = q.item.id;
    clueStage.classList.toggle('is-revealed', revealed);
    playBtn.hidden = !isSound;
    playLabel.textContent = revealed ? '再听一次' : '点我听一听';
    if (key !== clueKey) {
      clueKey = key;
      if (isSound) {
        if (revealed) {
          clueVisual.innerHTML = `<div class="qm-portrait qm-portrait--revealed">${quizMediaIcon(q.item.icon)}</div>`;
        } else {
          clueVisual.innerHTML = `<div class="qm-sound-orb" aria-hidden="true"><span class="qm-sound-orb__note">♪</span><span class="qm-sound-orb__ring"></span></div>`;
        }
      } else {
        clueVisual.innerHTML = `<div class="qm-portrait ${revealed ? 'is-color' : 'is-silhouette'}">${quizMediaIcon(q.item.icon)}</div>`;
      }
    }
    if (state.answered) {
      promptEl.textContent = `答案是「${q.item.name}」`;
    } else {
      promptEl.textContent = isSound ? '听一段旋律，猜猜它是谁？' : '看一个剪影，猜猜它是什么？';
    }
    clueTagEl.textContent = isSound ? '听音' : '剪影';
  }

  function renderOptions(q: QuizMediaQuestion | null): void {
    if (!q) {
      optionsEl.innerHTML = '';
      optionsEl.dataset.key = '';
      return;
    }
    const key = `${state.index}:${q.item.id}:${q.options.join('|')}`;
    if (optionsEl.dataset.key !== key) {
      optionsEl.dataset.key = key;
      optionsEl.innerHTML = '';
      q.options.forEach((text, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'qm-opt';
        btn.dataset.index = String(i);
        btn.dataset.option = text;
        btn.setAttribute('aria-label', `选项 ${i + 1}：${text}`);
        const badge = document.createElement('span');
        badge.className = 'qm-opt__key';
        badge.textContent = String(i + 1);
        badge.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.className = 'qm-opt__text';
        label.textContent = text;
        const mark = document.createElement('span');
        mark.className = 'qm-opt__mark';
        mark.setAttribute('aria-hidden', 'true');
        btn.append(badge, label, mark);
        optionsEl.appendChild(btn);
      });
    }
    const btns = optionsEl.querySelectorAll<HTMLButtonElement>('.qm-opt');
    btns.forEach((btn, i) => {
      const isAnswer = i === q.answer;
      const isTried = state.tried.includes(i);
      const isPicked = state.picked === i;
      btn.disabled = state.answered || isTried;
      btn.classList.toggle('is-correct', state.answered && isAnswer);
      btn.classList.toggle('is-wrong', isTried || (!state.answered && isPicked && state.lastEvent === 'pick-wrong'));
      btn.classList.toggle('is-faded', state.answered && !isAnswer);
      btn.querySelector<HTMLElement>('.qm-opt__mark')!.textContent = state.answered && isAnswer ? '✓' : isTried ? '✗' : '';
    });
  }

  function render(): void {
    const q = currentQuizMediaQuestion(state);
    setText(scoreEl, String(state.score));
    setText(streakEl, String(state.streak));
    setText(livesEl, '♥'.repeat(state.lives) + '♡'.repeat(Math.max(0, state.maxLives - state.lives)));
    setText(bestEl, String(best));
    setText(statusEl, statusOf());
    const shownIndex = state.status === 'done' ? state.total : Math.min(state.total, state.index + 1);
    setText(progressEl, `${shownIndex}/${state.total}`);
    if (q) {
      setText(qIndexEl, `第 ${state.index + 1} / ${state.total} 题`);
    } else {
      setText(qIndexEl, `共 ${state.total} 题`);
    }
    renderClue(q);
    renderOptions(q);

    const hintOpen = !!(q && state.revealed);
    hintBox.hidden = !hintOpen;
    if (hintOpen && q) setText(hintBox, `提示：${q.item.hint}`);
    hintBtn.disabled = !q || state.answered || state.revealed;
    setText(hintBtn, state.revealed ? '提示已用' : '提示 · 本题 −25%');

    if (state.answered && q) {
      setText(explainEl, `✓ ${q.item.explain}`);
      explainEl.classList.add('is-good');
      explainEl.classList.remove('is-bad');
    } else if (state.lastEvent === 'pick-wrong' && q) {
      setText(explainEl, '还不对，换一个选项试试；也可以点「提示」看看线索。');
      explainEl.classList.remove('is-good');
      explainEl.classList.add('is-bad');
    } else if (state.status === 'done') {
      setText(explainEl, '本局结束，点「再来一局」换一组题目。');
      explainEl.classList.remove('is-good', 'is-bad');
    } else {
      setText(explainEl, '听完或看完线索后，从四个选项里选出答案。');
      explainEl.classList.remove('is-good', 'is-bad');
    }

    nextBtn.hidden = !(state.status === 'playing' && state.answered);
    setText(nextBtn, state.index + 1 >= state.total ? '查看成绩 →' : '下一题 →');

    stageEl.dataset.pack = state.pack;
    stageEl.dataset.mode = state.mode;
    stageEl.dataset.status = state.status;
    stageEl.dataset.endedReason = state.endedReason;
    stageEl.dataset.index = String(state.index);
    stageEl.dataset.total = String(state.total);
    stageEl.dataset.answered = state.answered ? '1' : '0';
    stageEl.dataset.picked = String(state.picked);
    stageEl.dataset.tried = state.tried.join(',');
    stageEl.dataset.lastEvent = state.lastEvent;
    stageEl.dataset.lastPoints = String(state.lastPoints);
    stageEl.dataset.lastCorrect = state.answered ? (state.lastCorrect ? '1' : '0') : '';
    stageEl.dataset.lastAnswer = String(state.lastAnswer);
    stageEl.dataset.score = String(state.score);
    stageEl.dataset.streak = String(state.streak);
    stageEl.dataset.bestStreak = String(state.bestStreak);
    stageEl.dataset.correct = String(state.correct);
    stageEl.dataset.wrong = String(state.wrong);
    stageEl.dataset.lives = String(state.lives);
    stageEl.dataset.maxLives = String(state.maxLives);
    stageEl.dataset.revealed = state.revealed ? '1' : '0';
    stageEl.dataset.totalHints = String(state.totalHints);
    stageEl.dataset.questionId = q ? q.item.id : '';
    stageEl.dataset.clue = q ? q.item.clue : '';
    stageEl.dataset.motif = q?.item.motif ?? '';
    stageEl.dataset.answer = q ? String(q.answer) : '-1';
    stageEl.dataset.optionCount = q ? String(q.options.length) : '0';
    stageEl.dataset.cluePlays = String(cluePlays);
    stageEl.dataset.elapsedMs = String(Math.round(state.elapsedMs));
    stageEl.dataset.best = String(best);
    stageEl.dataset.modalOpen = dialog.isOpen ? '1' : '0';
    stageEl.dataset.signature = quizMediaSignature(cfg, state.seed);
  }

  function finishRound(): void {
    if (roundEnded) return;
    roundEnded = true;
    const isRecord = state.score > best;
    if (isRecord) {
      best = state.score;
      store.save(bestSlot, best);
    }
    const out = state.endedReason === 'out-of-lives';
    const stars = quizMediaStars(state);
    const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const secs = Math.max(1, Math.round(state.elapsedMs / 1000));
    setText(modalEyebrow, out ? 'OUT OF LIVES' : 'ALL DONE');
    setText(
      modalTitle,
      out ? '差一点点，再来一次！' : stars === 3 ? '全对！声画小侦探！' : stars === 2 ? '真不错，快全对啦！' : '线索全部解开！',
    );
    setText(modalStars, starText);
    modalStars.setAttribute('aria-label', `本局 ${stars} 星`);
    setText(
      modalText,
      `${packSpec.name} · ${QUIZ_MEDIA_MODE_LABEL[state.mode]} · 答对 ${state.correct}/${state.total} 题 · 最高连对 ${state.bestStreak} · 用时 ${secs} 秒${isRecord ? ' · 新纪录！' : ''}`,
    );
    setText(modalScore, String(state.score));
    setText(modalBest, String(best));
    render();
    dialog.open();
    stageEl.dataset.modalOpen = '1';
    if (out) {
      sfx.play('fail');
      hapticCue('fail');
    } else if (isRecord && state.score > 0) {
      sfx.play('record');
      hapticCue('record');
    } else {
      sfx.play('win');
    }
  }

  function handleResult(prev: StateQuizMedia): void {
    const ev = state.lastEvent;
    if (ev === 'pick-correct') {
      sfx.play('success', { semitone: Math.min(6, Math.max(0, state.streak - 1)) });
      hapticCue(state.streak >= 3 ? 'combo' : 'success');
      pulseClass(scoreEl, 'is-bumped');
      pulseClass(streakEl, 'is-bumped');
    } else if (ev === 'pick-wrong') {
      sfx.play('fail');
      hapticCue('fail');
      pulseClass(cardEl, 'is-shake');
    } else if (ev === 'out-of-lives') {
      sfx.play('fail');
      hapticCue('fail');
      pulseClass(cardEl, 'is-shake');
      clueStage.classList.remove('is-playing');
    } else if (ev === 'hint') {
      sfx.play('click');
    } else if (ev === 'next') {
      sfx.play('click');
      clueStage.classList.remove('is-playing');
    } else if (ev === 'done') {
      clueStage.classList.remove('is-playing');
    }
    void prev;
    render();
    if (state.status === 'done' && !roundEnded) finishRound();
  }

  function act(action: QuizMediaAction): void {
    if (dialog.isOpen) return;
    sfx.unlock();
    const prev = state;
    const next = dispatchQuizMedia(state, action);
    if (next === prev) return;
    state = next;
    handleResult(prev);
  }

  function playClue(): void {
    if (dialog.isOpen) return;
    const q = currentQuizMediaQuestion(state);
    if (!q || q.item.clue !== 'sound' || !q.item.motif) return;
    sfx.unlock();
    const ok = sfx.play(q.item.motif);
    cluePlays += 1;
    stageEl.dataset.cluePlays = String(cluePlays);
    if (!ok && sfx.muted) chrome.toast('音效已静音，点右上角小喇叭打开声音', 1700);
    clueStage.classList.remove('is-playing');
    // 强制重排以便连续点击也能重播动画。
    void clueStage.offsetWidth;
    clueStage.classList.add('is-playing');
    window.clearTimeout(motifTimer);
    motifTimer = window.setTimeout(() => clueStage.classList.remove('is-playing'), Math.max(900, motifDurationMs(q.item.motif)));
  }

  function newGame(): void {
    roundEnded = false;
    dialog.close();
    window.clearTimeout(motifTimer);
    cluePlays = 0;
    clueStage.classList.remove('is-playing');
    state = createStateQuizMedia({ pack: cfg.pack, mode: cfg.mode }, newSeed());
    clueKey = '';
    render();
    chrome.toast(`${packSpec.name} · ${QUIZ_MEDIA_MODE_LABEL[cfg.mode]} · ${state.total} 道线索`, 1600);
  }

  optionsEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.qm-opt');
    if (!btn || btn.disabled) return;
    act({ type: 'pick', option: Number(btn.dataset.index) });
  });
  playBtn.addEventListener('click', () => playClue());
  hintBtn.addEventListener('click', () => act({ type: 'hint' }));
  nextBtn.addEventListener('click', () => {
    if (state.status === 'playing' && state.answered) act({ type: 'next' });
  });
  modalRestart.addEventListener('click', () => {
    sfx.play('click');
    newGame();
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'r' || k === 'R') {
      if (!e.repeat) newGame();
      return;
    }
    if (dialog.isOpen) return;
    if (state.status !== 'playing') return;
    const onButton = (document.activeElement as HTMLElement | null)?.tagName === 'BUTTON';
    if (!state.answered && k >= '1' && k <= '4') {
      const idx = Number(k) - 1;
      const q = currentQuizMediaQuestion(state);
      if (q && idx < q.options.length) {
        e.preventDefault();
        act({ type: 'pick', option: idx });
      }
    } else if (k === 'h' || k === 'H') {
      if (!e.repeat) act({ type: 'hint' });
    } else if (k === 'p' || k === 'P') {
      if (!e.repeat) playClue();
    } else if (k === 'Enter' && state.answered && !onButton) {
      e.preventDefault();
      if (!e.repeat) act({ type: 'next' });
    }
  });
  window.addEventListener('pointerdown', () => sfx.unlock(), { passive: true });

  const loop = new GameLoop(
    {
      update: (dtMs) => {
        if (state.status !== 'playing' || dialog.isOpen) return;
        const next = dispatchQuizMedia(state, { type: 'tick', ms: dtMs });
        if (next !== state) {
          state = next;
          stageEl.dataset.elapsedMs = String(Math.round(state.elapsedMs));
        }
      },
      render: () => {},
      onError: (error) => console.error('[quiz-media] loop error', error),
    },
    { fixedStepMs: 1000 / 4, maxFrameMs: 250, maxStepsPerFrame: 8 },
  );

  newGame();
  loop.start();
  bindVisibilityPause(loop);
}