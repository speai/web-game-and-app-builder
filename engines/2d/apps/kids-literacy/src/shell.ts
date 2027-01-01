import { gameFrameHtml } from '@games/ui';

export const SHELL_KIDS_LITERACY = gameFrameHtml(
  'kl',
  /* html */ `
  <section class="stats stats--3" aria-label="儿童识字信息">
    <div class="stat">
      <span class="stat__label">得分</span>
      <span class="stat__value" id="score">0</span>
    </div>
    <div class="stat">
      <span class="stat__label">连对</span>
      <span class="stat__value" id="streak">0</span>
    </div>
    <div class="stat">
      <span class="stat__label">最高</span>
      <span class="stat__value" id="best">0</span>
    </div>
  </section>

  <div class="kl-bar">
    <span class="kl-pill" id="pack-tag">自然启蒙</span>
    <p class="kl-status" id="status" role="status" aria-live="polite">看看图，认一认这个字</p>
    <span class="kl-progress" id="progress">1/8</span>
  </div>

  <main id="stage" class="kl-wrap" aria-label="儿童识字游戏区">
    <section class="kl-card" id="kl-card" aria-label="识字卡">
      <div class="kl-card__top">
        <span class="kl-mode" id="mode-tag">拼音启蒙</span>
        <span class="kl-q-index" id="q-index">第 1 / 8 个字</span>
      </div>
      <div class="kl-picture">
        <div class="kl-art" id="kl-art" role="img" aria-label="图画"></div>
        <div class="kl-pinyinwrap">
          <p class="kl-pinyin" id="pinyin" aria-live="polite">rì</p>
          <p class="kl-question" id="question">这幅图里的字念什么？</p>
        </div>
      </div>
      <div class="kl-options" id="options" role="group" aria-label="三个汉字选项"></div>
      <div class="kl-hintrow">
        <button class="btn kl-hintbtn" id="btn-hint" type="button">提示 · 揭晓拼音</button>
        <button class="btn btn--primary kl-next" id="btn-next" type="button" hidden>下一题 →</button>
      </div>
      <div class="kl-hintbox" id="hint-box" hidden></div>
      <p class="kl-explain" id="explain" role="status" aria-live="polite">看一幅图，从三个大字里选出对应的那一个。</p>
    </section>
  </main>`,
  { hint: '1–3 选汉字 · H 提示 · Enter 下一题 · R 重开' },
) + /* html */ `
<div id="modal" class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-hidden="true">
  <div class="modal__card">
    <span class="modal__eyebrow" id="modal-eyebrow">ALL DONE</span>
    <h2 class="modal__title" id="modal-title">全部认对啦！</h2>
    <p class="kl-stars" id="modal-stars" aria-label="本局星级">★★★</p>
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
      <button id="modal-restart" class="btn btn--primary btn--block" type="button">再认一局</button>
    </div>
  </div>
</div>`;