import { gameFrameHtml } from '@games/ui';

export const SHELL_KIDS_PUZZLE = gameFrameHtml(
  'kp',
  /* html */ `
  <section class="stats stats--4" aria-label="形状配对信息">
    <div class="stat">
      <span class="stat__label">得分</span>
      <span class="stat__value" id="score">0</span>
    </div>
    <div class="stat">
      <span class="stat__label">已配对</span>
      <span class="stat__value" id="matched">0/8</span>
    </div>
    <div class="stat">
      <span class="stat__label">失误</span>
      <span class="stat__value" id="wrong">0</span>
    </div>
    <div class="stat">
      <span class="stat__label">最高</span>
      <span class="stat__value" id="best">0</span>
    </div>
  </section>

  <div class="kp-bar">
    <span class="kp-pill" id="theme-tag">形状乐园</span>
    <p class="kp-status" id="status" role="status" aria-live="polite">先点图形，再点剪影</p>
    <span class="kp-progress" id="progress">第 1/2 组</span>
  </div>

  <main id="stage" class="kp-wrap" aria-label="儿童形状配对游戏区">
    <section class="kp-card" id="kp-card" aria-label="配对板">
      <div class="kp-card__top">
        <span class="kp-pairs" id="pairs-tag">每局 4 对</span>
        <span class="kp-counter" id="board-count">0/4</span>
      </div>
      <div class="kp-slots" id="slots" role="group" aria-label="剪影槽位"></div>
      <div class="kp-tray" id="tray" role="group" aria-label="彩色图形"></div>
      <div class="kp-hintrow">
        <button class="btn kp-hintbtn" id="btn-hint" type="button">提示 · 本题 −25%</button>
        <button class="btn btn--primary kp-next" id="btn-next" type="button" hidden>下一组 →</button>
      </div>
      <div class="kp-hintbox" id="hint-box" hidden></div>
    </section>
  </main>`,
  { hint: '先点彩色图形，再点对应剪影 · H 提示 · Enter 下一组 · R 重开' },
) + /* html */ `
<div id="modal" class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-hidden="true">
  <div class="modal__card">
    <span class="modal__eyebrow" id="modal-eyebrow">ALL DONE</span>
    <h2 class="modal__title" id="modal-title">全部配对成功！</h2>
    <p class="kp-stars" id="modal-stars" aria-label="本局星级">★★★</p>
    <p class="modal__text" id="modal-text"></p>
    <div class="modal__scores">
      <div class="stat">
        <span class="stat__label">本局得分</span>
        <span class="stat__value" id="modal-score">0</span>
      </div>
      <div class="stat">
        <span class="stat__label">最高得分</span>
        <span class="stat__value" id="modal-best">0</span>
      </div>
    </div>
    <div class="modal__actions">
      <button id="modal-restart" class="btn btn--primary btn--block" type="button">再配一局</button>
    </div>
  </div>
</div>`;