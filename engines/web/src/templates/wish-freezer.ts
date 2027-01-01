import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderWishFreezer(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to wish freezer', wish: 'Wish to freeze', days: 'Cooling days', unlock: 'Thaw date', freeze: 'Freeze this wish', png: 'Freezer PNG', hint: 'Freeze a wish for a few days. On the thaw date, open the freezer and decide whether you still want it.', status: 'The freezer hums. Write a wish and seal it in ice.', scene: 'Wish freezer', blocks: 'frozen wishes', today: 'Today', empty: 'The freezer is empty. Your wish can be the first block of ice.' }
    : { skip: '跳到愿望冷冻柜', wish: '想冻住的愿望', days: '冷静天数', unlock: '解冻日期', freeze: '把愿望放进冷冻柜', png: '冷冻柜 PNG', hint: '把一个愿望冻上几天；到解冻日再打开，看看自己还想不想要。', status: '冷冻柜嗡嗡作响。写一个愿望，把它封进冰里。', scene: '愿望冷冻柜', blocks: '个冻住的愿望', today: '今天', empty: '冷冻柜空空的，你的愿望可以成为第一块冰。' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '❄', '奇趣实验室 · 愿望冷冻柜', 'Curio Lab · Wish Freezer')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.wish)}</span><textarea id="wishInput" class="sf-area" maxlength="160"></textarea></label>
    <label class="sf-label"><span>${escapeHtml(S.days)} <b id="daysVal">3</b></span><input id="daysRange" type="range" min="1" max="14" step="1"></label>
    <label class="sf-label"><span>${escapeHtml(S.unlock)}</span><input id="unlockInput" class="sf-input" type="date"></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">❄ ${escapeHtml(S.freeze)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <ul class="sf-list" id="wishList"></ul>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="countBadge">0 ❄</span></div>
    <canvas id="freezerCanvas" class="sf-canvas" style="aspect-ratio:4/5" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-label input[type="range"]{width:100%;accent-color:var(--brand);padding:0;min-height:28px}`;
  const script = `
var wishEl=$('#wishInput');wishEl.value=String(OPT.wish||'买一台只会做吐司的机器。');
var daysEl=$('#daysRange');daysEl.value=String(clamp(Math.round(Number(OPT.days)||3),1,14));
var unlockEl=$('#unlockInput');unlockEl.value=String(OPT.unlock||'2027-01-04');
var blocks=storeGet('blocks',[]);if(!Array.isArray(blocks))blocks=[];
function pad(n){return n<10?'0'+n:String(n);}
function iso(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function renderList(){var ul=$('#wishList');ul.innerHTML='';if(!blocks.length){var li=document.createElement('li');li.textContent=EN?'No wishes on ice yet.':'还没有冻住的愿望。';ul.appendChild(li);return;}blocks.forEach(function(b){var li=document.createElement('li');li.textContent='❄ '+b.wish+' · '+b.days+(EN?'d · thaw ':' 天 · 解冻 ')+b.unlock;ul.appendChild(li);});}
function wrap(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas($('#freezerCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#0c4a6e');bg.addColorStop(1,'#082f49');c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle='rgba(224,242,254,.1)';c.beginPath();c.roundRect(w*0.08,h*0.07,w*0.84,h*0.86,24);c.fill();c.strokeStyle='#7dd3fc';c.lineWidth=3;c.stroke();c.fillStyle='#e0f2fe';c.textAlign='center';c.font='800 '+Math.round(w*0.06)+'px sans-serif';c.fillText(EN?'WISH FREEZER':'愿望冷冻柜',w/2,h*0.145);
if(!blocks.length){c.fillStyle='rgba(224,242,254,.65)';c.font='600 '+Math.round(w*0.04)+'px sans-serif';wrap(c,EN?'The freezer is empty. Your wish can be the first block of ice.':'空空的，等待第一块冰。',w/2,h*0.46,w*0.68,w*0.065,4);}
else{blocks.slice(-5).forEach(function(b,i){var bw=w*0.68,bh=h*0.115,bx=(w-bw)/2,by=h*0.23+i*(bh+14);c.fillStyle='rgba(125,211,252,.25)';c.beginPath();c.roundRect(bx,by,bw,bh,14);c.fill();c.strokeStyle='rgba(186,230,253,.7)';c.lineWidth=1.5;c.stroke();c.fillStyle='#f0f9ff';c.font='700 '+Math.round(w*0.042)+'px sans-serif';c.textAlign='left';wrap(c,'❄ '+b.wish,bx+16,by+bh*0.42,bw-32,w*0.05,1);c.fillStyle='rgba(186,230,253,.85)';c.font='600 '+Math.round(w*0.032)+'px sans-serif';c.fillText(b.days+(EN?' days · thaw ':' 天 · 解冻 ')+b.unlock,bx+16,by+bh*0.82);});}
c.textAlign='center';c.fillStyle='#7dd3fc';c.font='700 '+Math.round(w*0.038)+'px sans-serif';c.fillText(blocks.length+' '+(EN?'wishes on ice':'个愿望冻着')+' · '+(EN?'today ':'今天 ')+iso(),w/2,h*0.93);$('#countBadge').textContent=blocks.length+' ❄';$('#daysVal').textContent=daysEl.value;}
daysEl.addEventListener('input',draw);
on($('#primaryBtn'),'click',function(){var text=String(wishEl.value||'').trim()||String(OPT.wish||'');var b={wish:text,days:Number(daysEl.value),unlock:unlockEl.value||iso(),frozen:true};blocks.push(b);storeSet('blocks',blocks);renderList();draw();status(EN?'Wish sealed in ice · '+blocks.length+' on ice':'愿望已封进冰里 · 现在冻着 '+blocks.length+' 个');});
on($('[data-export="png"]'),'click',function(){savePng($('#freezerCanvas'),'wish-freezer.png');});
renderList();draw();
markReady(function(){return {blocks:blocks.length,lastWish:blocks.length?blocks[blocks.length-1].wish:'',days:Number(daysEl.value),unlock:unlockEl.value};});
`;
  return renderCurio(input, { slug: 'wish-freezer', css, body, script });
}
