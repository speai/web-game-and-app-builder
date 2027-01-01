import { gameFrameHtml } from '@games/ui';

export const SHELL_GADGET_BRAIN = gameFrameHtml(
  'gb',
  /* html */ `
  <section class="stats stats--4" aria-label="脑洞解谜信息">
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
      <span class="stat__value gb-hearts" id="lives" aria-label="剩余爱心">♥♥♥</span>
    </div>
    <div class="stat">
      <span class="stat__label">最高</span>
      <span class="stat__value" id="best">0</span>
    </div>
  </section>

  <div class="gb-bar">
    <span class="gb-pill" id="pack-tag">生活脑洞</span>
    <p class="gb-status" id="status" role="status" aria-live="polite">先读题，再开脑洞</p>
    <span class="gb-progress" id="progress">1/8</span>
  </div>

  <main id="stage" class="gb-wrap" aria-label="脑洞解谜游戏区">
    <section class="gb-card" id="gb-card" aria-label="谜题">
      <div class="gb-card__top">
        <span class="gb-tag" id="riddle-tag">生活</span>
        <span class="gb-q-index" id="q-index">第 1 / 8 题</span>
      </div>
      <div class="gb-riddle">
        <div class="gb-emblem" id="emblem" aria-hidden="true"></div>
        <p class="gb-prompt" id="prompt">什么东西越洗越脏？</p>
      </div>
      <div class="gb-options" id="options" role="group" aria-label="四个选项"></div>
      <div class="gb-hintrow">
        <button class="btn gb-hintbtn" id="btn-hint" type="button">提示 · 本题 −25%</button>
        <button class="btn btn--primary gb-next" id="btn-next" type="button" hidden>下一题 →</button>
      </div>
      <div class="gb-hintbox" id="hint-box" hidden></div>
      <p class="gb-explain" id="explain" role="status" aria-live="polite">读一读谜面，从四个选项里开个脑洞。</p>
    </section>
  </main>`,
  { hint: '1–4 选答案 · H 提示 · Enter 下一题 · R 重开' },
) + /* html */ `
<div id="modal" class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-hidden="true">
  <div class="modal__card">
    <span class="modal__eyebrow" id="modal-eyebrow">ALL DONE</span>
    <h2 class="modal__title" id="modal-title">脑洞全开！</h2>
    <p class="gb-stars" id="modal-stars" aria-label="本局星级">★★★</p>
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