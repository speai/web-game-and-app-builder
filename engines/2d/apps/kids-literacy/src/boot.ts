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
  KIDS_LITERACY_MODE_LABEL,
  KIDS_LITERACY_PACKS,
  createStateKidsLiteracy,
  currentKidsLiteracyQuestion,
  dispatchKidsLiteracy,
  kidsLiteracySignature,
  literacyPinyinVisible,
  literacyStars,
  normalizeConfigKidsLiteracy,
  type KidsLiteracyAction,
  type KidsLiteracyQuestion,
  type StateKidsLiteracy,
} from '@games/kernel-kids-literacy';
import { literacyIcon } from './art';

export interface GameKidsLiteracyOptions {
  pack?: string;
  mode?: string;
}

export interface BootKidsLiteracyConfig {
  brand: BrandConfig;
  game?: GameKidsLiteracyOptions;
}

export function bootKidsLiteracy({ brand, game }: BootKidsLiteracyConfig): void {
  const cfg = normalizeConfigKidsLiteracy(game);
  const packSpec = KIDS_LITERACY_PACKS[cfg.pack];
  const store = new SaveStore(platformStorage(brand.storagePrefix ?? 'games:'));
  const sfx = new AudioDirector({ music: 'calm' });
  const bestSlot = `kids-literacy:best:${cfg.pack}:${cfg.mode}`;
  const rawBest = store.load<unknown>(bestSlot, 0);
  let best = typeof rawBest === 'number' && Number.isFinite(rawBest) && rawBest > 0 ? Math.floor(rawBest) : 0;

  const stageEl = $('#stage');
  const cardEl = $('#kl-card');
  const scoreEl = $('#score');
  const streakEl = $('#streak');
  const bestEl = $('#best');
  const statusEl = $('#status');
  const progressEl = $('#progress');
  const packTagEl = $('#pack-tag');
  const modeTagEl = $('#mode-tag');
  const qIndexEl = $('#q-index');
  const artEl = $('#kl-art');
  const pinyinEl = $('#pinyin');
  const questionEl = $('#question');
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
  modeTagEl.textContent = KIDS_LITERACY_MODE_LABEL[cfg.mode];

  const dialog = new DialogController(modal, {
    onOpen: () => sfx.duck(true),
    onClose: () => sfx.duck(false),
  });

  let state: StateKidsLiteracy = createStateKidsLiteracy({ pack: cfg.pack, mode: cfg.mode }, newSeed());
  let roundEnded = false;

  const chrome = new GameChrome({
    brand,
    store,
    audio: sfx,
    bridge: { onRestart: () => newGame() },
  });

  function statusOf(): string {
    if (state.status === 'done') return `全部认完啦！答对 ${state.correct}/${state.total} 个字`;
    const q = currentKidsLiteracyQuestion(state);
    if (state.lastEvent === 'pick-correct') {
      return `认对啦！+${state.lastPoints} 分${state.streak >= 2 ? ` · 连对 ${state.streak}` : ''}`;
    }
    if (state.lastEvent === 'pick-wrong' && q) return '这个字不对，再认一认～';
    if (state.lastEvent === 'hint') return '拼音揭晓啦，再选一选';
    if (state.lastEvent === 'next') return `第 ${state.index + 1} 个字来啦`;
    return '看看图，认一认这个字';
  }

  function renderPicture(q: KidsLiteracyQuestion | null): void {
    if (!q) {
      artEl.innerHTML = '';
      artEl.dataset.key = '';
      artEl.removeAttribute('aria-label');
      pinyinEl.textContent = '';
      questionEl.textContent = '';
      return;
    }
    const item = q.item;
    const key = `${item.id}:${state.answered ? '1' : '0'}:${literacyPinyinVisible(state) ? '1' : '0'}`;
    if (artEl.dataset.key !== key) {
      artEl.dataset.key = key;
      artEl.innerHTML = literacyIcon(item.icon);
      artEl.setAttribute('aria-label', `图画：${item.word}`);
      pinyinEl.textContent = literacyPinyinVisible(state) ? item.pinyin : '？';
      pinyinEl.classList.toggle('is-hidden', !literacyPinyinVisible(state));
      const revealKey = `${item.id}:${state.answered ? '1' : '0'}`;
      if (questionEl.dataset.key !== revealKey) {
        questionEl.dataset.key = revealKey;
        questionEl.textContent = state.answered ? `${item.word} · ${item.meaning}` : '这幅图里的字念什么？';
      }
    }
  }

  function renderOptions(q: KidsLiteracyQuestion | null): void {
    if (!q) {
      optionsEl.innerHTML = '';
      optionsEl.dataset.key = '';
      return;
    }
    const key = `${state.index}:${q.item.id}:${q.options.join('')}`;
    if (optionsEl.dataset.key !== key) {
      optionsEl.dataset.key = key;
      optionsEl.innerHTML = '';
      q.options.forEach((ch, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kl-opt';
        btn.dataset.index = String(i);
        btn.dataset.option = ch;
        btn.setAttribute('aria-label', `选项 ${i + 1}：${ch}`);
        const glyph = document.createElement('span');
        glyph.className = 'kl-opt__char';
        glyph.textContent = ch;
        const badge = document.createElement('span');
        badge.className = 'kl-opt__key';
        badge.textContent = String(i + 1);
        badge.setAttribute('aria-hidden', 'true');
        const mark = document.createElement('span');
        mark.className = 'kl-opt__mark';
        mark.setAttribute('aria-hidden', 'true');
        btn.append(glyph, badge, mark);
        optionsEl.appendChild(btn);
      });
    }
    const btns = optionsEl.querySelectorAll<HTMLButtonElement>('.kl-opt');
    btns.forEach((btn, i) => {
      const isAnswer = i === q.answer;
      const isTried = state.tried.includes(i);
      btn.disabled = state.answered || isTried;
      btn.classList.toggle('is-correct', state.answered && isAnswer);
      btn.classList.toggle('is-wrong', isTried);
      btn.classList.toggle('is-faded', state.answered && !isAnswer);
      btn.querySelector<HTMLElement>('.kl-opt__mark')!.textContent = state.answered && isAnswer ? '✓' : isTried ? '✗' : '';
    });
  }

  function render(): void {
    const q = currentKidsLiteracyQuestion(state);
    setText(scoreEl, String(state.score));
    setText(streakEl, String(state.streak));
    setText(bestEl, String(best));
    setText(statusEl, statusOf());
    const shownIndex = state.status === 'done' ? state.total : Math.min(state.total, state.index + 1);
    setText(progressEl, `${shownIndex}/${state.total}`);
    setText(qIndexEl, q ? `第 ${state.index + 1} / ${state.total} 个字` : `共 ${state.total} 个字`);
    renderPicture(q);
    renderOptions(q);

    const guided = cfg.mode === 'guided';
    const hintOpen = !!(q && !guided && state.revealed && !state.answered);
    hintBox.hidden = !hintOpen;
    if (hintOpen && q) setText(hintBox, `小提示：这个字读作「${q.item.pinyin}」，再选一选。`);
    hintBtn.hidden = guided;
    hintBtn.disabled = !q || state.answered || state.revealed;
    setText(hintBtn, state.revealed ? '拼音已揭晓' : '提示 · 揭晓拼音');

    if (state.answered && q) {
      setText(explainEl, `✓ ${q.item.char} · ${q.item.word}：${q.item.meaning}`);
      explainEl.classList.add('is-good');
      explainEl.classList.remove('is-bad');
    } else if (state.lastEvent === 'pick-wrong' && q) {
      setText(explainEl, '这个字不对，再认一认；也可以点「提示」看看拼音。');
      explainEl.classList.remove('is-good');
      explainEl.classList.add('is-bad');
    } else if (state.status === 'done') {
      setText(explainEl, '这组字全部认完啦，点「再认一局」换一组。');
      explainEl.classList.remove('is-good', 'is-bad');
    } else {
      setText(explainEl, guided ? '拼音在旁边帮忙，看图选出对应的字。' : '先自己认一认，需要时再点提示揭晓拼音。');
      explainEl.classList.remove('is-good', 'is-bad');
    }

    nextBtn.hidden = !(state.status === 'playing' && state.answered);
    setText(nextBtn, state.index + 1 >= state.total ? '查看成绩 →' : '下一个字 →');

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
    stageEl.dataset.firstTryCorrect = String(state.firstTryCorrect);
    stageEl.dataset.totalHints = String(state.totalHints);
    stageEl.dataset.revealed = state.revealed ? '1' : '0';
    stageEl.dataset.pinyinVisible = literacyPinyinVisible(state) ? '1' : '0';
    stageEl.dataset.questionId = q ? q.item.id : '';
    stageEl.dataset.char = q ? q.item.char : '';
    stageEl.dataset.pinyin = q ? q.item.pinyin : '';
    stageEl.dataset.answer = q ? String(q.answer) : '-1';
    stageEl.dataset.optionCount = q ? String(q.options.length) : '0';
    stageEl.dataset.elapsedMs = String(Math.round(state.elapsedMs));
    stageEl.dataset.best = String(best);
    stageEl.dataset.modalOpen = dialog.isOpen ? '1' : '0';
    stageEl.dataset.signature = kidsLiteracySignature(cfg, state.seed);
  }

  function finishRound(): void {
    if (roundEnded) return;
    roundEnded = true;
    const isRecord = state.score > best;
    if (isRecord) {
      best = state.score;
      store.save(bestSlot, best);
    }
    const stars = literacyStars(state);
    const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const secs = Math.max(1, Math.round(state.elapsedMs / 1000));
    setText(modalEyebrow, 'ALL DONE');
    setText(
      modalTitle,
      stars === 3 ? '太棒了，识字小达人！' : stars === 2 ? '认得真好，继续加油！' : '全部认完啦！',
    );
    setText(modalStars, starText);
    modalStars.setAttribute('aria-label', `本局 ${stars} 星`);
    setText(
      modalText,
      `${packSpec.name} · ${KIDS_LITERACY_MODE_LABEL[state.mode]} · 答对 ${state.correct}/${state.total} 个字 · 一次认对 ${state.firstTryCorrect} 个 · 用时 ${secs} 秒${isRecord ? ' · 新纪录！' : ''}`,
    );
    setText(modalScore, String(state.score));
    setText(modalBest, String(best));
    render();
    dialog.open();
    stageEl.dataset.modalOpen = '1';
    if (isRecord && state.score > 0) {
      sfx.play('record');
      hapticCue('record');
    } else {
      sfx.play('win');
    }
  }

  function handleResult(): void {
    const ev = state.lastEvent;
    if (ev === 'pick-correct') {
      sfx.play('success', { semitone: Math.min(6, Math.max(0, state.streak - 1)) });
      hapticCue(state.streak >= 3 ? 'combo' : 'success');
      pulseClass(scoreEl, 'is-bumped');
      pulseClass(streakEl, 'is-bumped');
    } else if (ev === 'pick-wrong') {
      sfx.play('click');
      pulseClass(cardEl, 'is-shake');
    } else if (ev === 'hint') {
      sfx.play('click');
    } else if (ev === 'next') {
      sfx.play('click');
    }
    render();
    if (state.status === 'done' && !roundEnded) finishRound();
  }

  function act(action: KidsLiteracyAction): void {
    if (dialog.isOpen) return;
    sfx.unlock();
    const prev = state;
    const next = dispatchKidsLiteracy(state, action);
    if (next === prev) return;
    state = next;
    handleResult();
  }

  function newGame(): void {
    roundEnded = false;
    dialog.close();
    state = createStateKidsLiteracy({ pack: cfg.pack, mode: cfg.mode }, newSeed());
    render();
    chrome.toast(`${packSpec.name} · ${KIDS_LITERACY_MODE_LABEL[cfg.mode]} · ${state.total} 个字`, 1600);
  }

  optionsEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.kl-opt');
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
    if (!state.answered && k >= '1' && k <= '3') {
      const q = currentKidsLiteracyQuestion(state);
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
        const next = dispatchKidsLiteracy(state, { type: 'tick', ms: dtMs });
        if (next !== state) {
          state = next;
          stageEl.dataset.elapsedMs = String(Math.round(state.elapsedMs));
        }
      },
      render: () => {},
      onError: (error) => console.error('[kids-literacy] loop error', error),
    },
    { fixedStepMs: 1000 / 4, maxFrameMs: 250, maxStepsPerFrame: 8 },
  );

  newGame();
  loop.start();
  bindVisibilityPause(loop);
}