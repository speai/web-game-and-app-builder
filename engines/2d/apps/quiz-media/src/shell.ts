import { gameFrameHtml } from '@games/ui';

export const SHELL_QUIZ_MEDIA = gameFrameHtml(
  'qm',
  /* html */ `
  <section class="stats stats--4" aria-label="声画猜谜信息">
    <div class="stat">
      <span class="stat__label">得分</span>
      <span class="stat__value" id="score">0</span>
    </div>
    <div class="stat">
      <span class="stat__label">连对</span>
      <span class="stat__value" id="streak">0</span>
    </div>
    <div class="stat">
      <span class="stat__label">爱心</span>
      <span class="stat__value qm-hearts" id="lives" aria-label="剩余爱心">♥♥♥</span>
    </div>
    <div class="stat">
      <span class="stat__label">最高</span>
      <span class="stat__value" id="best">0</span>
    </div>
  </section>

  <div class="qm-bar">
    <span class="qm-pill" id="pack-tag">晨间森林</span>
    <p class="qm-status" id="status" role="status" aria-live="polite">先听一听，再猜一猜</p>
    <span class="qm-progress" id="progress">1/8</span>
  </div>

  <main id="stage" class="qm-wrap" aria-label="声画猜谜游戏区">
    <section class="qm-card" id="qm-card" aria-label="线索">
      <div class="qm-card__top">
        <span class="qm-clue-tag" id="clue-tag">听音</span>
        <span class="qm-q-index" id="q-index">第 1 / 8 题</span>
      </div>
      <div class="qm-clue" id="clue-stage" data-clue="">
        <div class="qm-clue__visual" id="clue-visual"></div>
        <button class="qm-play" id="btn-play-clue" type="button" aria-label="播放旋律">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5q3 3.5 0 7M18.5 5.5q5 6.5 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <span id="play-label">点我听一听</span>
        </button>
        <div class="qm-waves" id="qm-waves" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      </div>
      <p class="qm-prompt" id="prompt">听一段旋律，猜猜它是谁？</p>
      <div class="qm-options" id="options" role="group" aria-label="四个选项"></div>
      <div class="qm-hintrow">
        <button class="btn qm-hintbtn" id="btn-hint" type="button">提示 · 本题 −25%</button>
        <button class="btn btn--primary qm-next" id="btn-next" type="button" hidden>下一题 →</button>
      </div>
      <div class="qm-hintbox" id="hint-box" hidden></div>
      <p class="qm-explain" id="explain" role="status" aria-live="polite">听完或看完线索后，从四个选项里选出答案。</p>
    </section>
  </main>`,
  { hint: '1–4 选答案 · P 重播 · H 提示 · Enter 下一题 · R 重开' },
) + /* html */ `
<div id="modal" class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-hidden="true">
  <div class="modal__card">
    <span class="modal__eyebrow" id="modal-eyebrow">ALL DONE</span>
    <h2 class="modal__title" id="modal-title">线索全部解开！</h2>
    <p class="qm-stars" id="modal-stars" aria-label="本局星级">★★★</p>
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
      <button id="modal-restart" class="btn btn--primary btn--block" type="button">再来一局</button>
    </div>
  </div>
</div>`;