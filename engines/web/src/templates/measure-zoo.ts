import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

const ANIMALS: Record<string, { zh: string; en: string; mw: string[]; emoji: string; num: string }> = {
  cat: { zh: '猫', en: 'cat', mw: ['只'], emoji: '🐱', num: '一' },
  horse: { zh: '马', en: 'horse', mw: ['匹'], emoji: '🐴', num: '一' },
  fish: { zh: '鱼', en: 'fish', mw: ['尾', '条'], emoji: '🐟', num: '一' },
  camel: { zh: '骆驼', en: 'camel', mw: ['峰'], emoji: '🐫', num: '一' },
  bird: { zh: '鸟', en: 'bird', mw: ['只'], emoji: '🐦', num: '一' },
};

export function renderMeasureZoo(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to measure-word zoo', question: 'Fill in the measure word', check: 'Submit measure word', png: 'Zoo ticket PNG', share: 'Share ticket', hint: 'Choose the right Chinese measure word for the animal and number to welcome it into the zoo.', status: 'The zoo gate is open. Which measure word lets this animal in?', scene: 'Zoo ticket', ticket: 'Admit one', correct: 'Correct! The gate swings open.', wrong: 'The animal protests. Try another measure word.' }
    : { skip: '跳到量词动物园', question: '请选择量词', check: '提交量词', png: '动物园门票 PNG', share: '分享门票', hint: '选对量词才能把动物请进园区；选错的话，动物会抗议哦。', status: '园区大门开着。这只动物该用哪个量词？', scene: '量词动物园门票', ticket: '入园券', correct: '答对了！大门为它打开。', wrong: '动物抗议了，换一个量词试试。' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '☺', '奇趣实验室 · 量词动物园', 'Curio Lab · Measure-Word Zoo')}
<div class="sf-grid">
  <section class="sf-panel">
    <p class="sf-title">${escapeHtml(S.question)}</p>
    <p id="questionText" style="font-size:24px;font-weight:800;margin:0;letter-spacing:.03em"></p>
    <div class="sf-chips" id="mwChips" role="group" aria-label="${escapeHtml(S.question)}">
      <button class="sf-chip" type="button" data-mw="只">只</button>
      <button class="sf-chip" type="button" data-mw="匹">匹</button>
      <button class="sf-chip" type="button" data-mw="尾">尾</button>
      <button class="sf-chip" type="button" data-mw="条">条</button>
      <button class="sf-chip" type="button" data-mw="峰">峰</button>
    </div>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✓ ${escapeHtml(S.check)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="stampBadge">★ 0</span></div>
    <canvas id="zooCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var DATA=${JSON.stringify(ANIMALS)};
var animal=String(OPT.animal||'cat');if(!DATA[animal])animal='cat';var count=clamp(Math.round(Number(OPT.count)||1),1,9);
var selected=null,attempts=0,stamps=storeGet('stamps',0),correctNow=false;
$$('.sf-chip',$('#mwChips')).forEach(function(b){b.addEventListener('click',function(){selected=b.dataset.mw;$$('.sf-chip',$('#mwChips')).forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false');});status(EN?'Measure word picked: '+selected:'已选量词：'+selected);});});
function numText(n){var zh=['零','一','二','三','四','五','六','七','八','九'];return zh[Math.min(9,n)]; }
function draw(){var a=DATA[animal],g=fitCanvas($('#zooCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#fb923c');bg.addColorStop(1,'#bef264');c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle='#fef3c7';c.beginPath();c.roundRect(w*0.07,h*0.08,w*0.86,h*0.84,22);c.fill();c.strokeStyle='#78350f';c.lineWidth=3;c.stroke();c.fillStyle='#78350f';c.textAlign='center';c.font='800 '+Math.round(w*0.06)+'px sans-serif';c.fillText(EN?'MEASURE-WORD ZOO':'量词动物园 · 入园券',w/2,h*0.17);
c.font=Math.round(w*0.17)+'px sans-serif';var shown=Math.min(count,5);var emo='';for(var i=0;i<shown;i++)emo+=a.emoji;c.fillText(emo,w/2,h*0.42);c.fillStyle='#1c1917';c.font='800 '+Math.round(w*0.085)+'px "Noto Serif SC",sans-serif';var full=numText(count)+' '+String(selected||'___')+' '+a.zh;c.fillText(full,w/2,h*0.62);c.fillStyle=correctNow?'#15803d':'#57534e';c.font='600 '+Math.round(w*0.042)+'px sans-serif';c.fillText(EN?(correctNow?'A perfect '+count+' '+a.en+' ticket!':'Choose a measure word'):(correctNow?'量词正确，欢迎入园！':'选一个量词，把它请进来'),w/2,h*0.72);c.fillStyle='#78350f';c.font='600 '+Math.round(w*0.036)+'px sans-serif';c.fillText(EN?'One animal, one proper measure word.':'一只动物，也要有它体面的量词。',w/2,h*0.82);c.fillStyle='#b45309';c.font='700 '+Math.round(w*0.045)+'px sans-serif';c.fillText('★ '+stamps,w/2,h*0.89);$('#stampBadge').textContent='★ '+stamps;}
function showQuestion(){var a=DATA[animal];$('#questionText').textContent=numText(count)+' ___ '+a.zh+(EN?' ('+count+' '+a.en+')':'');}
function check(){attempts++;storeSet('attempts',attempts);var a=DATA[animal];if(!selected){status(EN?'Pick a measure word first':'先选一个量词');return;}correctNow=a.mw.indexOf(selected)>=0;if(correctNow){stamps++;storeSet('stamps',stamps);status(EN?'Correct! '+count+' '+a.en+' → '+numText(count)+selected+a.zh:'答对了！'+numText(count)+selected+a.zh);playTone(659,0.12,'triangle',0.05);}else{status(EN?'Wrong measure word — '+a.zh+' says no.':'量词不对，'+a.zh+'表示抗议。');}storeSet('attempts',attempts);draw();}
on($('#primaryBtn'),'click',check);
on($('[data-export="png"]'),'click',function(){savePng($('#zooCanvas'),'measure-zoo.png');});
on($('[data-share]'),'click',function(){shareLink({animal:animal,count:count,mw:selected||'',correct:correctNow});});
showQuestion();draw();
markReady(function(){return {animal:animal,count:count,selected:selected,attempts:attempts,correct:correctNow,stamps:stamps};});
`;
  return renderCurio(input, { slug: 'measure-zoo', css, body, script });
}
