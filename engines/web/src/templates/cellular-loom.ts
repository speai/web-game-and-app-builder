import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderCellularLoom(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to cellular loom', rain: 'Rain random seeds', png: 'Loom PNG', hint: 'Pick a rule and press rain to sprinkle new living cells into the grid. Watch the pattern evolve on its own; the speed slider in the config changes the pace.', status: 'The first generation is alive. Let it grow, or rain new seeds.', scene: 'Cellular loom', rule: 'Rule', cells: 'cells', alive: 'alive', generations: 'generations', rains: 'rains', ruleNames: { life: 'Conway Life', coral: 'Coral growth', weave: 'Woven grid' } }
    : { skip: '跳到细胞织机', rain: '撒一把随机种子', png: '织机图 PNG', hint: '选好规则后按“撒一把随机种子”，给网格添一些新细胞；图案会自己按规则演化，速度可在配置里调。', status: '第一代细胞已经醒来。让它自己长，或者撒一把新种子。', scene: '细胞织机', rule: '规则', cells: '网格', alive: '存活', generations: '代', rains: '次撒种', ruleNames: { life: '生命游戏', coral: '珊瑚生长', weave: '织物网格' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▩', '奇趣实验室 · 细胞织机', 'Curio Lab · Cellular Loom')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✦ ${escapeHtml(S.rain)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="ruleMetric">life</b><span>${escapeHtml(S.rule)}</span></div><div class="sf-metric"><b id="aliveMetric">0</b><span>${escapeHtml(S.alive)}</span></div><div class="sf-metric"><b id="genMetric">0</b><span>${escapeHtml(S.generations)}</span></div><div class="sf-metric"><b id="rainMetric">0</b><span>${escapeHtml(S.rains)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="gridBadge">52×35</span></div>
    <canvas id="cellCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var rule=String(OPT.rule||'life');if(['life','coral','weave'].indexOf(rule)<0)rule='life';var cellSize=clamp(Math.round(Number(OPT.cell)||10),6,16);var speed=clamp(Number(OPT.speed)||6,2,12);
var cols=clamp(Math.round(640/cellSize),28,64),rows=Math.round(cols*0.68);var cells=new Uint8Array(cols*rows),age=new Uint8Array(cols*rows);
var rains=storeGet('rains',0),gens=0,alive=0,last=0,cv=$('#cellCanvas');
var RULES={life:[3,false,23,false],coral:[3,false,45678,false],weave:[3,false,12345,false]};
function survives(n,ruleKey){if(ruleKey==='life')return n===2||n===3;if(ruleKey==='coral')return n>=4&&n<=8;return n>=2&&n<=5;}
function born(n,ruleKey){if(ruleKey==='life'||ruleKey==='coral')return n===3;return n===2||n===3||n===5||n===6;}
function seedInitial(){var r=rng('loom-'+rule);for(var y=0;y<rows;y++)for(var x=0;x<cols;x++){var cx=x-cols/2,cy=y-rows/2;var d=Math.hypot(cx/cols,cy/rows*1.6);var p=0.16*Math.max(0,1-d*2.4)+0.045;if(r()<p){cells[y*cols+x]=1;age[y*cols+x]=1;}}}
seedInitial();aliveCount();
function aliveCount(){var n=0;for(var i=0;i<cells.length;i++)if(cells[i])n++;alive=n;return n;}
function step(){var next=new Uint8Array(cols*rows);for(var y=0;y<rows;y++)for(var x=0;x<cols;x++){var i=y*cols+x;var n=0;for(var dy=-1;dy<=1;dy++)for(var dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;var nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=cols||ny>=rows)continue;if(cells[ny*cols+nx])n++;}var aliveNow=cells[i]===1;next[i]=(aliveNow?survives(n,rule):born(n,rule))?1:0;}var newAge=new Uint8Array(cols*rows);for(var k=0;k<cells.length;k++){if(next[k])newAge[k]=Math.min(255,cells[k]?age[k]+1:1);}cells=next;age=newAge;gens++;if(gens%4===0)storeSet('generations',gens);}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var pal=rule==='coral'?['#fb7185','#fb923c','#fde047','#f472b6']:rule==='weave'?['#c084fc','#f0abfc','#fde68a','#a78bfa']:['#34d399','#22d3ee','#a7f3d0','#60a5fa'];var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#06121a');bg.addColorStop(1,'#020617');c.fillStyle=bg;c.fillRect(0,0,w,h);var pad=w*0.03,gw=w-pad*2,gh=h-pad*2,cw=gw/cols,ch=gh/rows;
for(var y=0;y<rows;y++)for(var x=0;x<cols;x++){var i=y*cols+x;c.fillStyle='rgba(255,255,255,.035)';c.fillRect(pad+x*cw,pad+y*ch,cw*0.32,ch*0.32);if(cells[i]){var a=age[i];c.fillStyle=pal[(x+y+a)%pal.length];c.globalAlpha=0.62+Math.min(0.38,a*0.04);c.beginPath();c.roundRect(pad+x*cw+cw*0.1,pad+y*ch+ch*0.1,cw*0.8,ch*0.8,Math.min(cw,ch)*0.28);c.fill();c.globalAlpha=1;if(a<=2){c.fillStyle='rgba(255,255,255,.75)';c.beginPath();c.arc(pad+x*cw+cw*0.5,pad+y*ch+ch*0.5,Math.max(1,cw*0.12),0,6.28);c.fill();}}}
c.strokeStyle='rgba(255,255,255,.07)';c.lineWidth=1;c.strokeRect(pad,pad,gw,gh);c.fillStyle='rgba(255,255,255,.55)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText(rule+' · gen '+gens+' · '+alive+' alive · '+cols+'×'+rows+' · '+speed+'/s',pad+6,pad+16);
c.fillStyle='rgba(255,255,255,.35)';c.font='11px sans-serif';c.fillText(EN?'cell grid · procedural automaton · click the canvas to toggle a cell':'细胞网格 · 程序化自动机 · 点击画布可手动点亮一格',pad+6,h-10);
$('#ruleMetric').textContent=rule;$('#aliveMetric').textContent=String(alive);$('#genMetric').textContent=String(gens);$('#rainMetric').textContent=String(rains);$('#gridBadge').textContent=cols+'×'+rows;}
cv.addEventListener('click',function(e){var r=cv.getBoundingClientRect();var pad=r.width*0.03;var x=Math.floor((e.clientX-r.left-pad)/((r.width-pad*2)/cols));var y=Math.floor((e.clientY-r.top-pad)/((r.height-pad*2)/rows));if(x>=0&&y>=0&&x<cols&&y<rows){var i=y*cols+x;cells[i]=cells[i]?0:1;age[i]=1;aliveCount();draw();}});
function rain(){rains++;var r=rng('rain'+rains+rule);var added=0;for(var k=0;k<Math.floor(cols*rows*0.06);k++){var x=Math.floor(r()*cols),y=Math.floor(r()*rows);if(!cells[y*cols+x]){cells[y*cols+x]=1;age[y*cols+x]=1;added++;}}storeSet('rains',rains);storeSet('generations',gens);aliveCount();draw();status(EN?'Rain added '+added+' seeds · '+alive+' cells alive':'撒下 '+added+' 颗种子 · 现在存活 '+alive+' 个细胞');}
on($('#primaryBtn'),'click',rain);
on($('[data-export="png"]'),'click',function(){draw();savePng(cv,'cellular-loom.png');});
function loop(now){if(!last)last=now;var dt=now-last;var interval=1000/Math.max(2,speed*1.6);if(dt>=interval){last=now;step();if(gens%3===0)draw();}requestAnimationFrame(loop);}
draw();requestAnimationFrame(loop);
markReady(function(){return {rule:rule,cols:cols,rows:rows,alive:alive,gens:gens,rains:rains};});
`;
  return renderCurio(input, { slug: 'cellular-loom', css, body, script });
}
