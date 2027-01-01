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
  KIDS_PUZZLE_THEMES,
  boardRemainingTray,
  createStateKidsPuzzle,
  currentBoardComplete,
  currentBoardPlaced,
  currentKidsPuzzleBoard,
  dispatchKidsPuzzle,
  kidsPuzzleSignature,
  kidsPuzzleStars,
  normalizeConfigKidsPuzzle,
  type KidsPuzzleAction,
  type KidsPuzzleConfig,
  type StateKidsPuzzle,
} from '@games/kernel-kids-puzzle';
import { puzzleIcon } from './art';

export interface GameKidsPuzzleOptions {
  theme?: string;
  pairs?: string | number;
}

export interface BootKidsPuzzleConfig {
  brand: BrandConfig;
  game?: GameKidsPuzzleOptions;
}

export function bootKidsPuzzle({ brand, game }: BootKidsPuzzleConfig): void {
  const cfg: KidsPuzzleConfig = normalizeConfigKidsPuzzle(game);
  const themeSpec = KIDS_PUZZLE_THEMES[cfg.theme];
  const itemMap: Record<string, { name: string; icon: string }> = {};
  for (const item of themeSpec.items) itemMap[item.id] = { name: item.name, icon: item.icon };
  const store = new SaveStore(platformStorage(brand.storagePrefix ?? 'games:'));
  const sfx = new AudioDirector({ music: 'calm' });
  const bestSlot = `kids-puzzle:best:${cfg.theme}:${cfg.pairs}`;
  const rawBest = store.load<unknown>(bestSlot, 0);
  let best = typeof rawBest === 'number' && Number.isFinite(rawBest) && rawBest > 0 ? Math.floor(rawBest) : 0;

  const stageEl = $('#stage');
  const cardEl = $('#kp-card');
  const scoreEl = $('#score');
  const matchedEl = $('#matched');
  const wrongEl = $('#wrong');
  const bestEl = $('#best');
  const statusEl = $('#status');
  const progressEl = $('#progress');
  const themeTagEl = $('#theme-tag');
  const pairsTagEl = $('#pairs-tag');
  const boardCountEl = $('#board-count');
  const slotsEl = $('#slots');
  const trayEl = $('#tray');
  const hintBtn = $<HTMLButtonElement>('#btn-hint');
  const nextBtn = $<HTMLButtonElement>('#btn-next');
  const hintBox = $('#hint-box');
  const modal = $('#modal');
  const modalEyebrow = $('#modal-eyebrow');
  const modalTitle = $('#modal-title');
  const modalStars = $('#modal-stars');
  const modalText = $('#modal-text');
  const modalScore = $('#modal-score');
  const modalBest = $('#modal-best');
  const modalRestart = $<HTMLButtonElement>('#modal-restart');

  themeTagEl.textContent = themeSpec.name;
  themeTagEl.setAttribute('title', themeSpec.subtitle);
  pairsTagEl.textContent = `每局 ${cfg.pairs} 对`;

  const dialog = new DialogController(modal, {
    onOpen: () => sfx.duck(true),
    onClose: () => sfx.duck(false),
  });

  let state: StateKidsPuzzle = createStateKidsPuzzle({ theme: cfg.theme, pairs: cfg.pairs }, newSeed());
  let roundEnded = false;

  const chrome = new GameChrome({
    brand,
    store,
    audio: sfx,
    bridge: { onRestart: () => newGame() },
  });

  function statusOf(): string {
    const board = currentKidsPuzzleBoard(state);
    if (!board) return '';
    if (state.status === 'done') return `全部配对成功！共配对 ${state.matched}/${state.total}`;
    if (currentBoardComplete(state)) {
      return state.boardIndex + 1 >= state.totalBoards
        ? '全部配对成功！点「查看成绩」领取星星'
        : '这一组全部配对成功！点「下一组」继续';
    }
    if (state.lastEvent === 'select' && state.selected) {
      const it = itemMap[state.selected];
      return `已选中「${it ? it.name : state.selected}」，点它的剪影槽位吧`;
    }
    if (state.lastEvent === 'deselect') return '取消选择了，重新挑一个彩色图形吧';
    if (state.lastEvent === 'hint' && state.hintId) {
      const it = itemMap[state.hintId];
      return `提示：高亮的是「${it ? it.name : state.hintId}」，把它放进同形状的槽位`;
    }
    if (state.lastEvent === 'place-wrong') return '形状不一样，没关系再试一次（不扣分）';
    if (state.lastEvent === 'place-correct') return `配对成功！+${state.lastPoints} 分`;
    if (state.lastEvent === 'next') return `第 ${state.boardIndex + 1} 组来啦，继续配对吧`;
    return '先点彩色图形，再点它的剪影槽位';
  }

  function renderSlots(): void {
    const board = currentKidsPuzzleBoard(state);
    if (!board) {
      slotsEl.innerHTML = '';
      slotsEl.dataset.key = '';
      return;
    }
    const key = `${state.boardIndex}:${board.slots.join('|')}`;
    if (slotsEl.dataset.key !== key) {
      slotsEl.dataset.key = key;
      slotsEl.innerHTML = '';
      board.slots.forEach((id, i) => {
        const meta = itemMap[id] ?? { name: id, icon: id };
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kp-slot';
        btn.dataset.slotIndex = String(i);
        btn.dataset.id = id;
        const art = document.createElement('span');
        art.className = 'kp-slot__art';
        art.innerHTML = puzzleIcon(meta.icon);
        const name = document.createElement('span');
        name.className = 'kp-slot__name';
        btn.append(art, name);
        slotsEl.appendChild(btn);
      });
      slotsEl.dataset.boardIndex = String(state.boardIndex);
    }
    const btns = slotsEl.querySelectorAll<HTMLButtonElement>('.kp-slot');
    btns.forEach((btn, i) => {
      const id = board.slots[i]!;
      const meta = itemMap[id] ?? { name: id, icon: id };
      const placed = board.placed.includes(id);
      const isHint = !!state.hintId && state.hintId === id && !placed;
      btn.disabled = placed || currentBoardComplete(state);
      btn.classList.toggle('is-placed', placed);
      btn.classList.toggle('is-silhouette', !placed);
      btn.classList.toggle('is-hint', isHint);
      btn.setAttribute('aria-label', placed ? `${meta.name}，已配对` : `第 ${i + 1} 个剪影槽位`);
      btn.setAttribute('aria-pressed', placed ? 'true' : 'false');
      btn.querySelector<HTMLElement>('.kp-slot__name')!.textContent = placed ? meta.name : '';
    });
  }

  function renderTray(): void {
    const board = currentKidsPuzzleBoard(state);
    if (!board) {
      trayEl.innerHTML = '';
      trayEl.dataset.key = '';
      return;
    }
    const remaining = [...boardRemainingTray(board)];
    const key = `${state.boardIndex}:${remaining.join('|')}`;
    if (!remaining.length) {
      trayEl.dataset.key = 'done';
      trayEl.innerHTML = '<p class="kp-tray__done">🎉 这一组全部配对成功！</p>';
      return;
    }
    if (trayEl.dataset.key !== key) {
      trayEl.dataset.key = key;
      trayEl.innerHTML = '';
      remaining.forEach((id) => {
        const meta = itemMap[id] ?? { name: id, icon: id };
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kp-traybtn';
        btn.dataset.id = id;
        btn.setAttribute('aria-label', `图形：${meta.name}`);
        btn.setAttribute('aria-pressed', 'false');
        const art = document.createElement('span');
        art.className = 'kp-traybtn__art';
        art.innerHTML = puzzleIcon(meta.icon);
        const name = document.createElement('span');
        name.className = 'kp-traybtn__name';
        name.textContent = meta.name;
        btn.append(art, name);
        trayEl.appendChild(btn);
      });
      trayEl.dataset.key = key;
    }
    const btns = trayEl.querySelectorAll<HTMLButtonElement>('.kp-traybtn');
    btns.forEach((btn) => {
      const id = btn.dataset.id!;
      const selected = state.selected === id;
      btn.classList.toggle('is-selected', selected);
      btn.classList.toggle('is-hint', !!state.hintId && state.hintId === id);
      btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
  }

  function render(): void {
    const board = currentKidsPuzzleBoard(state);
    setText(scoreEl, String(state.score));
    setText(matchedEl, `${state.matched}/${state.total}`);
    setText(wrongEl, String(state.wrong));
    setText(bestEl, String(best));
    setText(statusEl, statusOf());
    setText(progressEl, `第 ${Math.min(state.totalBoards, state.boardIndex + 1)}/${state.totalBoards} 组`);
    setText(boardCountEl, `${currentBoardPlaced(state)}/${state.perBoard}`);
    cardEl.dataset.pairs = String(state.pairs);
    slotsEl.dataset.pairs = String(state.pairs);
    trayEl.dataset.pairs = String(state.pairs);

    renderSlots();
    renderTray();

    hintBtn.disabled = !board || currentBoardComplete(state) || !!state.hintId || state.hintsThisBoard >= state.maxHints;
    setText(hintBtn, state.hintsThisBoard >= state.maxHints ? '提示已用' : '提示 · 本题 −25%');
    hintBox.hidden = !state.hintId;
    if (state.hintId) {
      const meta = itemMap[state.hintId];
      setText(hintBox, `提示：高亮的「${meta ? meta.name : state.hintId}」和正在闪的剪影是一对。`);
    }

    const complete = currentBoardComplete(state);
    const showNext = state.status === 'playing' && complete;
    nextBtn.hidden = !showNext;
    setText(nextBtn, state.boardIndex + 1 >= state.totalBoards ? '查看成绩 →' : '下一组 →');

    const slotsCsv = board ? board.slots.join(',') : '';
    const remaining = board ? boardRemainingTray(board) : [];
    stageEl.dataset.theme = state.theme;
    stageEl.dataset.pairs = String(state.pairs);
    stageEl.dataset.status = state.status;
    stageEl.dataset.endedReason = state.endedReason;
    stageEl.dataset.boardIndex = String(state.boardIndex);
    stageEl.dataset.totalBoards = String(state.totalBoards);
    stageEl.dataset.perBoard = String(state.perBoard);
    stageEl.dataset.total = String(state.total);
    stageEl.dataset.selected = state.selected ?? '';
    stageEl.dataset.hintId = state.hintId;
    stageEl.dataset.lastEvent = state.lastEvent;
    stageEl.dataset.lastPoints = String(state.lastPoints);
    stageEl.dataset.matched = String(state.matched);
    stageEl.dataset.wrong = String(state.wrong);
    stageEl.dataset.wrongTries = String(state.wrongTries);
    stageEl.dataset.attemptWrong = String(state.attemptWrong);
    stageEl.dataset.totalHints = String(state.totalHints);
    stageEl.dataset.hintsThisBoard = String(state.hintsThisBoard);
    stageEl.dataset.score = String(state.score);
    stageEl.dataset.boardComplete = complete ? '1' : '0';
    stageEl.dataset.placed = board ? board.placed.join(',') : '';
    stageEl.dataset.remaining = remaining.join(',');
    stageEl.dataset.slots = slotsCsv;
    stageEl.dataset.answer = slotsCsv;
    stageEl.dataset.elapsedMs = String(Math.round(state.elapsedMs));
    stageEl.dataset.best = String(best);
    stageEl.dataset.modalOpen = dialog.isOpen ? '1' : '0';
    stageEl.dataset.signature = kidsPuzzleSignature(cfg, state.seed);
  }

  function finishRound(): void {
    if (roundEnded) return;
    roundEnded = true;
    const isRecord = state.score > best;
    if (isRecord) {
      best = state.score;
      store.save(bestSlot, best);
    }
    const stars = kidsPuzzleStars(state);
    const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const secs = Math.max(1, Math.round(state.elapsedMs / 1000));
    setText(modalEyebrow, 'ALL DONE');
    setText(
      modalTitle,
      stars === 3 ? '太棒了，全部配对成功！' : stars === 2 ? '配得真不错，继续加油！' : '全部配对成功！',
    );
    setText(modalStars, starText);
    modalStars.setAttribute('aria-label', `本局 ${stars} 星`);
    setText(
      modalText,
      `${themeSpec.name} · ${state.pairs} 对 × ${state.totalBoards} 组 · 配对 ${state.matched}/${state.total} · 失误 ${state.wrong} 次 · 用时 ${secs} 秒${isRecord ? ' · 新纪录！' : ''}`,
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
    if (ev === 'select' || ev === 'deselect') {
      sfx.play('click');
    } else if (ev === 'hint') {
      sfx.play('click');
    } else if (ev === 'place-correct') {
      sfx.play('success', { semitone: Math.min(6, Math.floor(state.matched / 2)) });
      hapticCue('success');
      pulseClass(scoreEl, 'is-bumped');
      pulseClass($('#matched'), 'is-bumped');
    } else if (ev === 'place-wrong') {
      sfx.play('click');
      hapticCue('tap');
      pulseClass(cardEl, 'is-shake');
    } else if (ev === 'next') {
      sfx.play('click');
    }
    render();
    if (state.status === 'done' && !roundEnded) finishRound();
  }

  function act(action: KidsPuzzleAction): void {
    if (dialog.isOpen) return;
    sfx.unlock();
    const prev = state;
    const next = dispatchKidsPuzzle(state, action);
    if (next === prev) return;
    state = next;
    handleResult();
  }

  function newGame(): void {
    roundEnded = false;
    dialog.close();
    slotsEl.dataset.key = '';
    trayEl.dataset.key = '';
    state = createStateKidsPuzzle({ theme: cfg.theme, pairs: cfg.pairs }, newSeed());
    render();
    chrome.toast(`${themeSpec.name} · ${cfg.pairs} 对 × ${state.totalBoards} 组`, 1600);
  }

  trayEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.kp-traybtn');
    if (!btn || !btn.dataset.id) return;
    act({ type: 'select', id: btn.dataset.id });
  });
  slotsEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.kp-slot');
    if (!btn || btn.disabled) return;
    if (!state.selected) {
      sfx.play('click');
      chrome.toast('先点一个彩色图形，再点它的剪影槽位', 1500);
      return;
    }
    act({ type: 'place', slotIndex: Number(btn.dataset.slotIndex) });
  });
  hintBtn.addEventListener('click', () => act({ type: 'hint' }));
  nextBtn.addEventListener('click', () => {
    if (state.status === 'playing' && currentBoardComplete(state)) act({ type: 'next' });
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
    if (k === 'h' || k === 'H') {
      if (!e.repeat) act({ type: 'hint' });
    } else if (k === 'Enter' && currentBoardComplete(state) && !onButton) {
      e.preventDefault();
      if (!e.repeat) act({ type: 'next' });
    }
  });
  window.addEventListener('pointerdown', () => sfx.unlock(), { passive: true });

  const loop = new GameLoop(
    {
      update: (dtMs) => {
        if (state.status !== 'playing' || dialog.isOpen) return;
        const next = dispatchKidsPuzzle(state, { type: 'tick', ms: dtMs });
        if (next !== state) {
          state = next;
          stageEl.dataset.elapsedMs = String(Math.round(state.elapsedMs));
        }
      },
      render: () => {},
      onError: (error) => console.error('[kids-puzzle] loop error', error),
    },
    { fixedStepMs: 1000 / 4, maxFrameMs: 250, maxStepsPerFrame: 8 },
  );

  newGame();
  loop.start();
  bindVisibilityPause(loop);
}