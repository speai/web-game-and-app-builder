import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderDiceTower(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to dice tower', count: 'Dice', sides: 'Faces', question: 'Question to decide', roll: 'Roll & stack the tower', png: 'Tower PNG', hint: 'Roll the dice, stack every result into a wobbling tower, and keep your tallest record.', status: 'The tower is waiting for its first roll.', best: 'Tallest tower', scene: 'Dice tower blueprint' }
    : { skip: '跳到骰子塔', count: '骰子数量', sides: '面数', question: '待决定的问题', roll: '掷骰并叠塔', png: '骰塔 PNG', hint: '掷出骰子，把每一个点数叠成摇摇欲坠的塔；本地会记住最高塔纪录。', status: '骰塔空着，等第一掷。', best: '最高塔', scene: '骰塔结构图' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '⚄', '奇趣实验室 · 骰子塔', 'Curio Lab · Dice Tower')}
<div class="sf-grid">
  <section class="sf-panel">
    <div class="sf-metrics"><div class="sf-metric"><b id="totalMetric">0</b><span>${escapeHtml(S.count)}</span></div><div class="sf-metric"><b id="bestMetric">0</b><span>${escapeHtml(S.best)}</span></div></div>
    <label class="sf-label"><span>${escapeHtml(S.question)}</span><input id="questionInput" class="sf-input" maxlength="40" type="text"></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">⚄ ${escapeHtml(S.roll)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="rollBadge">0 rolls</span></div>
    <canvas id="towerCanvas" class="sf-canvas" style="aspect-ratio:4/5" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var qEl=$('#questionInput');qEl.value=String(OPT.question||'');
var sidesMap={d6:6,d8:8,d12:12,d20:20};var sides=sidesMap[String(OPT.sides)]||6;var diceCount=Math.round(Number(OPT.dice)||5);
var tower=[],rolls=storeGet('rolls',0),best=storeGet('best',0);
function draw(){var g=fitCanvas($('#towerCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#1e1b4b');bg.addColorStop(1,'#0b1020');c.fillStyle=bg;c.fillRect(0,0,w,h);c.strokeStyle='rgba(255,255,255,.08)';for(var gx=0;gx<w;gx+=30){c.beginPath();c.moveTo(gx,0);c.lineTo(gx,h);c.stroke();}for(var gy=0;gy<h;gy+=30){c.beginPath();c.moveTo(0,gy);c.lineTo(w,gy);c.stroke();}
var baseY=h*0.88,blockH=Math.min(74,h*0.12),bw=w*0.42;c.fillStyle='#0f172a';c.fillRect(w/2-bw*0.62,baseY,bw*1.24,14);
for(var i=0;i<tower.length;i++){var v=tower[i];var y=baseY-(i+1)*blockH;var wob=Math.sin(i*2.1+rolls)*bw*0.05;c.save();c.translate(w/2+wob,y+blockH/2);c.rotate(Math.sin(i*1.7+rolls)*0.07);c.fillStyle='#fde68a';c.strokeStyle='#78350f';c.lineWidth=2;c.beginPath();c.roundRect(-bw/2,-blockH/2+4,bw,blockH-8,10);c.fill();c.stroke();c.fillStyle='#78350f';c.font='800 '+Math.round(blockH*0.44)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(v),0,0);c.restore();}
if(!tower.length){c.fillStyle='rgba(255,255,255,.35)';c.font='600 14px sans-serif';c.textAlign='center';c.fillText(EN?'Roll to raise the tower':'掷一次，塔就会长出来',w/2,h*0.5);}
c.fillStyle='rgba(255,255,255,.75)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText(String(qEl.value||'').slice(0,30),14,24);}
function roll(){var arr=[];var total=0;for(var i=0;i<diceCount;i++){var v=1+Math.floor(Math.random()*sides);arr.push(v);total+=v;}tower=arr;rolls++;if(total>best){best=total;storeSet('best',best);}storeSet('rolls',rolls);$('#totalMetric').textContent=String(total);$('#bestMetric').textContent=String(best);$('#rollBadge').textContent=rolls+' rolls';draw();playTone(220+total*8,0.14,'square',0.05);playNoise(0.25,0.06);status(EN?'Rolled '+diceCount+'d'+sides+' → total '+total+(total>=best?' · new record!':''):'掷出 '+diceCount+' 颗 d'+sides+' → 总点数 '+total+(total>=best?' · 新纪录！':''));}
qEl.addEventListener('input',function(){storeSet('question',qEl.value);draw();});
on($('#primaryBtn'),'click',roll);
on($('[data-export="png"]'),'click',function(){savePng($('#towerCanvas'),'dice-tower.png');});
$('#bestMetric').textContent=String(best);$('#rollBadge').textContent=rolls+' rolls';draw();
markReady(function(){return {rolls:rolls,total:tower.reduce(function(a,b){return a+b;},0),tower:tower.join(','),best:best};});
`;
  return renderCurio(input, { slug: 'dice-tower', css, body, script });
}
