import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderMemoryPalace(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to memory palace', walk: 'Start recall walk', png: 'Palace PNG', hint: 'Place each word in a room, then hide the labels and walk the route from memory. Click the canvas to reveal the current room.', status: 'Your route is ready. Start the recall walk when you are brave enough.', scene: 'Memory palace route', hidden: 'Hidden', shown: 'Shown', route: 'Route', walkDone: 'Room revealed — keep the picture in your mind.' }
    : { skip: '跳到记忆宫殿建造师', walk: '开始回访', png: '宫殿图 PNG', hint: '把词条摆进六间房，然后隐藏词条，凭记忆走一遍路线；点画布可揭开当前房间。', status: '路线已经排好。准备好了就开始回访。', scene: '记忆宫殿路线', hidden: '已隐藏', shown: '已显示', route: '路线', walkDone: '已揭开这个房间——把画面留在脑子里。' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '⌗', '奇趣实验室 · 记忆宫殿建造师', 'Curio Lab · Memory Palace Builder')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◎ ${escapeHtml(S.walk)}</button>
    <button id="revealBtn" class="sf-btn" type="button">${escapeHtml(S.shown)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <ul class="sf-list" id="routeList"></ul>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="stateBadge">${escapeHtml(S.shown)}</span></div>
    <canvas id="palaceCanvas" class="sf-canvas" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-canvas{cursor:pointer}`;
  const script = `
var items=(Array.isArray(OPT.items)?OPT.items:[]).slice(0,12).map(String);if(!items.length)items=EN?['Key','Whale','Lighthouse']:['钥匙','鲸鱼','灯塔'];
var style=String(OPT.theme||'attic');var hiddenNow=Boolean(OPT.hide),walks=storeGet('walks',0),step=0,revealed=-1;
var icons=['🔑','🐋','🗼','🍊','🌙','🪜','🕯️','📚','🪞','🪴','🧭','🎩'];
var rooms=[{z:'阁楼',e:'Attic'},{z:'书房',e:'Study'},{z:'厨房',e:'Kitchen'},{z:'走廊',e:'Hallway'},{z:'卧室',e:'Bedroom'},{z:'阳台',e:'Balcony'}];
var cv=$('#palaceCanvas');
function buildList(){var ul=$('#routeList');ul.innerHTML='';items.forEach(function(it,i){var li=document.createElement('li');li.textContent=(i+1)+'. '+(rooms[i%6][EN?'e':'z'])+' · '+(hiddenNow?'•••':it);ul.appendChild(li);});}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;var pal=style==='museum'?['#292524','#f5f5f4']:style==='garden'?['#052e16','#dcfce7']:['#1e1b4b','#e0e7ff'];c.clearRect(0,0,w,h);c.fillStyle=pal[0];c.fillRect(0,0,w,h);
var cols=3,rows=2,gap=w*0.035,rw=(w-gap*4)/3,rh=(h-gap*3)/2;c.font='700 '+Math.round(w*0.032)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';
for(var i=0;i<6;i++){var col=i%3,row=Math.floor(i/3),x=gap+col*(rw+gap),y=gap+row*(rh+gap);c.fillStyle=pal[1];c.globalAlpha=0.13;c.beginPath();c.roundRect(x,y,rw,rh,16);c.fill();c.globalAlpha=1;c.strokeStyle=i===revealed?'#fbbf24':'rgba(255,255,255,.24)';c.lineWidth=i===revealed?4:1.5;c.beginPath();c.roundRect(x,y,rw,rh,16);c.stroke();c.fillStyle='rgba(255,255,255,.72)';c.font='700 '+Math.round(w*0.028)+'px sans-serif';c.fillText((i+1)+' · '+rooms[i][EN?'e':'z'],x+rw/2,y+rh*0.15);
var it=items[i];if(it){var show=!hiddenNow||i===revealed;c.font=show?Math.round(w*0.085)+'px sans-serif':'800 '+Math.round(w*0.075)+'px sans-serif';c.fillStyle='#fff';c.fillText(show?(icons[i%icons.length]+' '):'?',x+rw/2,y+rh*0.45);if(show){c.font='700 '+Math.round(w*0.045)+'px sans-serif';c.fillText(it.length>5?it.slice(0,5)+'…':it,x+rw/2,y+rh*0.7);}else{c.fillStyle='rgba(255,255,255,.45)';c.font='600 '+Math.round(w*0.026)+'px sans-serif';c.fillText('•••',x+rw/2,y+rh*0.7);}}}
c.fillStyle='rgba(255,255,255,.52)';c.font='11px sans-serif';c.textAlign='left';c.fillText((EN?'walks: ':'回访：')+walks+' · '+(hiddenNow?(EN?'labels hidden':'词条隐藏'):(EN?'labels shown':'词条显示')),12,h-12);$('#stateBadge').textContent=hiddenNow?(EN?'Hidden':'已隐藏'):(EN?'Shown':'已显示');}
function walk(){walks++;hiddenNow=true;step=(step+1)%Math.max(1,items.length);revealed=-1;storeSet('walks',walks);storeSet('hidden',true);buildList();draw();status(EN?'Recall walk started — room '+(step+1)+' is next':'回访开始——下一间是第 '+(step+1)+' 间房');}
on($('#primaryBtn'),'click',walk);
on($('#revealBtn'),'click',function(){revealed=step%6;draw();status(EN?'Room '+(revealed+1)+' revealed for a moment':'第 '+(revealed+1)+' 间房短暂揭开');});
cv.addEventListener('click',function(){if(!hiddenNow)return;revealed=step%6;draw();status(EN?'Room '+(revealed+1)+' revealed for a moment':'第 '+(revealed+1)+' 间房短暂揭开');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'memory-palace.png');});
buildList();draw();
markReady(function(){return {walks:walks,hidden:hiddenNow,step:step,revealed:revealed,items:items.length};});
`;
  return renderCurio(input, { slug: 'memory-palace', css, body, script });
}
