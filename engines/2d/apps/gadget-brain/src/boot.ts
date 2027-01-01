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
  GADGET_BRAIN_MODE_LABEL,
  GADGET_BRAIN_PACKS,
  createStateGadgetBrain,
  currentGadgetBrainQuestion,
  dispatchGadgetBrain,
  gadgetBrainSignature,
  gadgetBrainStars,
  normalizeConfigGadgetBrain,
  type GadgetBrainAction,
  type GadgetBrainQuestion,
  type StateGadgetBrain,
} from '@games/kernel-gadget-brain';
import { brainEmblem } from './art';

export interface GameGadgetBrainOptions {
  pack?: string;
  mode?: string;
}

export interface BootGadgetBrainConfig {
  brand: BrandConfig;
  game?: GameGadgetBrainOptions;
}

export function bootGadgetBrain({ brand, game }: BootGadgetBrainConfig): void {
  const cfg = normalizeConfigGadgetBrain(game);
  const packSpec = GADGET_BRAIN_PACKS[cfg.pack];
  const store = new SaveStore(platformStorage(brand.storagePrefix ?? 'games:'));
  const sfx = new AudioDirector({ music: 'calm' });
  const bestSlot = `gadget-brain:best:${cfg.pack}:${cfg.mode}`;
  const rawBest = store.load<unknown>(bestSlot, 0);
  let best = typeof rawBest === 'number' && Number.isFinite(rawBest) && rawBest > 0 ? Math.floor(rawBest) : 0;

  const stageEl = $('#stage');
  const cardEl = $('#gb-card');
  const scoreEl = $('#score');
  const streakEl = $('#streak');
  const livesEl = $('#lives');
  const bestEl = $('#best');
  const statusEl = $('#status');
  const progressEl = $('#progress');
  const packTagEl = $('#pack-tag');
  const riddleTagEl = $('#riddle-tag');
  const qIndexEl = $('#q-index');
  const emblemEl = $('#emblem');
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
  emblemEl.innerHTML = brainEmblem(cfg.pack);

  const dialog = new DialogController(modal, {
    onOpen: () => sfx.duck(true),
    onClose: () => sfx.duck(false),
  });

  let state: StateGadgetBrain = createStateGadgetBrain({ pack: cfg.pack, mode: cfg.mode }, newSeed());
  let roundEnded = false;

  const chrome = new GameChrome({
    brand,
    store,
    audio: sfx,
    bridge: { onRestart: () => newGame() },
  });

  function statusOf(): string {
    if (state.status === 'done') {
      return state.endedReason === 'out-of-lives'
        ? '爱心用完啦，换个角度再想想～'
        : `脑洞全部解开！答对 ${state.correct}/${state.total} 题`;
    }
    if (state.lastEvent === 'pick-correct') {
      return `答对啦！+${state.lastPoints} 分${state.streak >= 2 ? ` · 连对 ${state.streak}` : ''}`;
    }
    if ((state.lastEvent === 'pick-wrong' || state.lastEvent === 'out-of-lives') && state.lives > 0) {
      return `脑筋急转弯没转过来（还剩 ${state.lives} 颗爱心）`;
    }
    if (state.lastEvent === 'hint') return '提示已揭晓，这次得分打 75 折';
    if (state.lastEvent === 'next') return `第 ${state.index + 1} 题来啦，继续开脑洞`;
    return '先读题，再开脑洞';
  }

  function renderEmblem(q: GadgetBrainQuestion | null): void {
    const key = q ? q.riddle.id : '';
    if (emblemEl.dataset.key === key) return;
    emblemEl.dataset.key = key;
    emblemEl.innerHTML = brainEmblem(cfg.pack);
  }

  function renderPrompt(q: GadgetBrainQuestion | null): void {
    if (!q) {
      promptEl.textContent = '';
      riddleTagEl.textContent = '完成';
      return;
    }
    riddleTagEl.textContent = q.riddle.tag;
    const key = `${state.index}:${q.riddle.id}:${state.status}`;
    if (promptEl.dataset.key !== key) {
      promptEl.dataset.key = key;
      promptEl.textContent = q.riddle.prompt;
    }
  }

  function renderOptions(q: GadgetBrainQuestion | null): void {
    if (!q) {
      optionsEl.innerHTML = '';
      optionsEl.dataset.key = '';
      return;
    }
    const key = `${state.index}:${q.riddle.id}:${q.options.join('|')}`;
    if (optionsEl.dataset.key !== key) {
      optionsEl.dataset.key = key;
      optionsEl.innerHTML = '';
      q.options.forEach((text, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gb-opt';
        btn.dataset.index = String(i);
        btn.dataset.option = text;
        btn.setAttribute('aria-label', `选项 ${i + 1}：${text}`);
        const badge = document.createElement('span');
        badge.className = 'gb-opt__key';
        badge.textContent = String(i + 1);
        badge.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.className = 'gb-opt__text';
        label.textContent = text;
        const mark = document.createElement('span');
        mark.className = 'gb-opt__mark';
        mark.setAttribute('aria-hidden', 'true');
        btn.append(badge, label, mark);
        optionsEl.appendChild(btn);
      });
    }
    const btns = optionsEl.querySelectorAll<HTMLButtonElement>('.gb-opt');
    btns.forEach((btn, i) => {
      const isAnswer = i === q.answer;
      const isTried = state.tried.includes(i);
      btn.disabled = state.answered || isTried;
      btn.classList.toggle('is-correct', state.answered && isAnswer);
      btn.classList.toggle('is-wrong', isTried || (!state.answered && state.lastEvent === 'out-of-lives' && state.picked === i));
      btn.classList.toggle('is-faded', state.answered && !isAnswer);
      btn.querySelector<HTMLElement>('.gb-opt__mark')!.textContent = state.answered && isAnswer ? '✓' : isTried ? '✗' : '';
    });
  }

  function render(): void {
    const q = currentGadgetBrainQuestion(state);
    setText(scoreEl, String(state.score));
    setText(streakEl, String(state.streak));
    setText(livesEl, '♥'.repeat(state.lives) + '♡'.repeat(Math.max(0, state.maxLives - state.lives)));
    setText(bestEl, String(best));
    setText(statusEl, statusOf());
    const shownIndex = state.status === 'done' ? state.total : Math.min(state.total, state.index + 1);
    setText(progressEl, `${shownIndex}/${state.total}`);
    setText(qIndexEl, q ? `第 ${state.index + 1} / ${state.total} 题` : `共 ${state.total} 题`);
    renderEmblem(q);
    renderPrompt(q);
    renderOptions(q);

    const hintOpen = !!(q && state.revealed);
    hintBox.hidden = !hintOpen;
    if (hintOpen && q) setText(hintBox, `提示：${q.riddle.hint}`);
    hintBtn.disabled = !q || state.answered || state.revealed;
    setText(hintBtn, state.revealed ? '提示已用' : '提示 · 本题 −25%');

    if (state.answered && q) {
      setText(explainEl, `✓ 谜底：${q.options[q.answer]}。${q.riddle.explain}`);
      explainEl.classList.add('is-good');
      explainEl.classList.remove('is-bad');
    } else if (q && (state.lastEvent === 'pick-wrong' || state.lastEvent === 'out-of-lives') && !state.answered) {
      setText(explainEl, state.lastEvent === 'out-of-lives' ? '爱心用完啦，本局结束。' : '这个答案不对，换一个选项再试试；也可以点「提示」。');
      explainEl.classList.remove('is-good');
      explainEl.classList.add('is-bad');
    } else if (state.status === 'done') {
      setText(explainEl, '本局结束，点「再来一局」换一组谜题。');
      explainEl.classList.remove('is-good', 'is-bad');
    } else {
      setText(explainEl, '读一读谜面，从四个选项里开个脑洞。');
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
    stageEl.dataset.questionId = q ? q.riddle.id : '';
    stageEl.dataset.riddleTag = q ? q.riddle.tag : '';
    stageEl.dataset.answer = q ? String(q.answer) : '-1';
    stageEl.dataset.optionCount = q ? String(q.options.length) : '0';
    stageEl.dataset.elapsedMs = String(Math.round(state.elapsedMs));
    stageEl.dataset.best = String(best);
    stageEl.dataset.modalOpen = dialog.isOpen ? '1' : '0';
    stageEl.dataset.signature = gadgetBrainSignature(cfg, state.seed);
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
    const stars = gadgetBrainStars(state);
    const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const secs = Math.max(1, Math.round(state.elapsedMs / 1000));
    setText(modalEyebrow, out ? 'OUT OF LIVES' : 'ALL DONE');
    setText(
      modalTitle,
      out ? '差一点点，再来一次！' : stars === 3 ? '脑洞全开！' : stars === 2 ? '脑回路很灵活！' : '谜题全部揭晓！',
    );
    setText(modalStars, starText);
    modalStars.setAttribute('aria-label', `本局 ${stars} 星`);
    setText(
      modalText,
      `${packSpec.name} · ${GADGET_BRAIN_MODE_LABEL[state.mode]} · 答对 ${state.correct}/${state.total} 题 · 最高连对 ${state.bestStreak} · 用时 ${secs} 秒${isRecord ? ' · 新纪录！' : ''}`,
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

  function handleResult(prev: StateGadgetBrain): void {
    void prev;
    const ev = state.lastEvent;
    if (ev === 'pick-correct') {
      sfx.play('success', { semitone: Math.min(6, Math.max(0, state.streak - 1)) });
      hapticCue(state.streak >= 3 ? 'combo' : 'success');
      pulseClass(scoreEl, 'is-bumped');
      pulseClass(streakEl, 'is-bumped');
    } else if (ev === 'pick-wrong' || ev === 'out-of-lives') {
      sfx.play('fail');
      hapticCue('fail');
      pulseClass(cardEl, 'is-shake');
    } else if (ev === 'hint') {
      sfx.play('click');
    } else if (ev === 'next') {
      sfx.play('click');
    }
    render();
    if (state.status === 'done' && !roundEnded) finishRound();
  }

  function act(action: GadgetBrainAction): void {
    if (dialog.isOpen) return;
    sfx.unlock();
    const prev = state;
    const next = dispatchGadgetBrain(state, action);
    if (next === prev) return;
    state = next;
    handleResult(prev);
  }

  function newGame(): void {
    roundEnded = false;
    dialog.close();
    state = createStateGadgetBrain({ pack: cfg.pack, mode: cfg.mode }, newSeed());
    render();
    chrome.toast(`${packSpec.name} · ${GADGET_BRAIN_MODE_LABEL[cfg.mode]} · ${state.total} 道脑洞`, 1600);
  }

  optionsEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.gb-opt');
    if (!btn || btn.disabled) return;
    act({ type: 'pick', option: Number(btn.dataset.index) });
  });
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
    if (dialog.isOpen || state.status !== 'playing') return;
    const onButton = (document.activeElement as HTMLElement | null)?.tagName === 'BUTTON';
    if (!state.answered && k >= '1' && k <= '4') {
      const q = currentGadgetBrainQuestion(state);
      const idx = Number(k) - 1;
      if (q && idx < q.options.length) {
        e.preventDefault();
        act({ type: 'pick', option: idx });
      }
    } else if (k === 'h' || k === 'H') {
      if (!e.repeat) act({ type: 'hint' });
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
        const next = dispatchGadgetBrain(state, { type: 'tick', ms: dtMs });
        if (next !== state) {
          state = next;
          stageEl.dataset.elapsedMs = String(Math.round(state.elapsedMs));
        }
      },
      render: () => {},
      onError: (error) => console.error('[gadget-brain] loop error', error),
    },
    { fixedStepMs: 1000 / 4, maxFrameMs: 250, maxStepsPerFrame: 8 },
  );

  newGame();
  loop.start();
  bindVisibilityPause(loop);
}