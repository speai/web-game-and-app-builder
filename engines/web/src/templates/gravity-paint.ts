import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderGravityPaint(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to gravity paint studio', drop: 'Drop three more blobs', png: 'Painting PNG', hint: 'Click anywhere on the canvas to drop a glossy paint blob. Gravity pulls it down, viscosity decides how fat it spreads; press the button to drop a trio.', status: 'The canvas is primed. Drop a blob and watch gravity paint for you.', scene: 'Gravity paint canvas', drops: 'drops', viscosity: 'Viscosity', gravity: 'Gravity', blobs: 'falling', palette: 'Palette' }
    : { skip: '跳到重力颜料工作室', drop: '再落三滴颜料', png: '颜料画 PNG', hint: '在画布任意位置点击就能滴下一颗颜料；重力把它往下拉，黏稠度决定它摊得多开。按按钮一次落三滴。', status: '画布已经打底。滴一颗颜料，让重力替你画。', scene: '重力颜料画布', drops: '滴', viscosity: '黏稠度', gravity: '重力', blobs: '下落中', palette: '色盘' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '◍', '奇趣实验室 · 重力颜料工作室', 'Curio Lab · Gravity Paint Studio')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◍ ${escapeHtml(S.drop)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="dropMetric">0</b><span>${escapeHtml(S.drops)}</span></div><div class="sf-metric"><b id="viscMetric">55%</b><span>${escapeHtml(S.viscosity)}</span></div><div class="sf-metric"><b id="gravMetric">65%</b><span>${escapeHtml(S.gravity)}</span></div><div class="sf-metric"><b id="blobMetric">0</b><span>${escapeHtml(S.blobs)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="paletteBadge">candy</span></div>
    <canvas id="gravityCanvas" class="sf-canvas" style="aspect-ratio:4/3;cursor:crosshair" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var PALETTES={candy:['#f472b6','#facc15','#38bdf8','#4ade80','#c084fc','#fb923c'],ocean:['#0ea5e9','#22d3ee','#2563eb','#14b8a6','#a5f3fc','#818cf8'],ember:['#f97316','#ef4444','#facc15','#fb7185','#f59e0b','#9a3412']};
var paletteKey=String(OPT.palette||'candy');if(!PALETTES[paletteKey])paletteKey='candy';var palette=PALETTES[paletteKey];var viscosity=clamp(Number(OPT.viscosity)||55,20,90)/100;var gravity=clamp(Number(OPT.gravity)||65,30,100)/100;
var drops=storeGet('drops',0);if(!Number.isFinite(drops)||drops<0)drops=0;var ops=storeGet('ops',null);if(!Array.isArray(ops)||!ops.length){ops=[];var baseR=rng('gravity-base-'+paletteKey);for(var i=0;i<14;i++){ops.push({x:0.1+baseR()*0.8,y:0.66+baseR()*0.24,r:0.026+baseR()*0.022,c:palette[i%palette.length],d:baseR()});}storeSet('ops',ops);}
var blobs=[],cv=$('#gravityCanvas');var lastT=0;
function addOp(x,r,color){var seed=Math.random();ops.push({x:clamp(x,0.04,0.96),y:0.86-seed*0.1,r:r,c:color,d:seed});if(ops.length>140)ops.shift();storeSet('ops',ops);}
function drawOp(c,x,y,r,color,seed){var px=x*c.__w,py=y*c.__h,pr=r*c.__w;c.save();var grad=c.createLinearGradient(px-pr*0.4,py-pr*3,px+pr*0.4,py+pr);grad.addColorStop(0,color);grad.addColorStop(1,'rgba(0,0,0,0)');c.globalAlpha=0.42;c.fillStyle=grad;c.beginPath();c.moveTo(px-pr*0.42,py-pr*(2.2+seed*1.6));c.quadraticCurveTo(px-pr*0.1,py-pr*0.6,px-pr*0.6,py);c.lineTo(px+pr*0.6,py);c.quadraticCurveTo(px+pr*0.12,py-pr*0.6,px+pr*0.42,py-pr*(2.2+seed*1.6));c.closePath();c.fill();c.globalAlpha=1;
var rg=c.createRadialGradient(px-pr*0.32,py-pr*0.34,pr*0.08,px,py,pr);rg.addColorStop(0,'#ffffff');rg.addColorStop(0.18,color);rg.addColorStop(0.82,color);rg.addColorStop(1,'rgba(0,0,0,.55)');c.fillStyle=rg;c.beginPath();c.ellipse(px,py,pr,pr*0.9,0,0,6.28);c.fill();c.fillStyle='rgba(255,255,255,.32)';c.beginPath();c.ellipse(px-pr*0.32,py-pr*0.36,pr*0.22,pr*0.11,-0.5,0,6.28);c.fill();
for(var s=0;s<3;s++){var a=seed*6.28+s*2.1;c.globalAlpha=0.6;c.fillStyle=color;c.beginPath();c.arc(px+Math.cos(a)*pr*(0.9+seed*0.5),py+pr*0.55+Math.sin(a)*pr*0.35,pr*(0.08+seed*0.06),0,6.28);c.fill();}c.restore();}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.__w=w;c.__h=h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#0f172a');bg.addColorStop(0.72,'#1e1b4b');bg.addColorStop(1,'#0b1020');c.fillStyle=bg;c.fillRect(0,0,w,h);
c.fillStyle='rgba(255,255,255,.05)';for(var d=0;d<8;d++){c.beginPath();c.ellipse(w*(0.12+d*0.11),h*0.94,w*0.055,18,0,0,6.28);c.fill();}
c.fillStyle='rgba(255,255,255,.04)';c.fillRect(0,h*0.88,w,h*0.12);
ops.forEach(function(o){drawOp(c,o.x,o.y,o.r,o.c,o.d);});
blobs.forEach(function(b){var px=b.x*w,py=b.y*h,pr=b.r*w;var rg=c.createRadialGradient(px-pr*0.35,py-pr*0.35,pr*0.08,px,py,pr);rg.addColorStop(0,'#fff');rg.addColorStop(0.25,b.c);rg.addColorStop(1,'rgba(0,0,0,.4)');c.fillStyle=rg;c.beginPath();c.ellipse(px,py,pr*0.82,pr,0,0,6.28);c.fill();c.fillStyle='rgba(255,255,255,.5)';c.beginPath();c.ellipse(px-pr*0.25,py-pr*0.35,pr*0.18,pr*0.1,-0.5,0,6.28);c.fill();});
c.fillStyle='rgba(255,255,255,.55)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText(paletteKey+' · '+(EN?'viscosity ':'黏稠 ')+Math.round(viscosity*100)+'% · '+(EN?'gravity ':'重力 ')+Math.round(gravity*100)+'% · '+drops+(EN?' drops':' 滴')+' · '+ops.length+' ops',w*0.05,h*0.06);c.fillStyle='rgba(255,255,255,.38)';c.font='11px sans-serif';c.fillText(EN?'gravity + viscosity paint · procedural glossy blobs':'重力 + 黏稠度颜料 · 程序化釉面颜料滴',w*0.05,h-14);
$('#dropMetric').textContent=String(drops);$('#viscMetric').textContent=Math.round(viscosity*100)+'%';$('#gravMetric').textContent=Math.round(gravity*100)+'%';$('#blobMetric').textContent=String(blobs.length);$('#paletteBadge').textContent=paletteKey;}
function spawn(x,r,color){blobs.push({x:clamp(x,0.05,0.95),y:0.06+Math.random()*0.08,vy:0.05,r:r,c:color});}
function dropOne(x){var r=(0.024+Math.random()*0.022)*(1.15-viscosity*0.4);spawn(x==null?0.12+Math.random()*0.76:x,r,palette[Math.floor(Math.random()*palette.length)]);}
function dropThree(){drops++;storeSet('drops',drops);var rr=rng('drop'+drops+paletteKey);for(var k=0;k<3;k++){spawn(0.18+k*0.31+(rr()-0.5)*0.08,0.024+rr()*0.022,palette[Math.floor(rr()*palette.length)]);}storeSet('drops',drops);draw();status(EN?'Three glossy blobs released · drops '+drops:'三滴釉面颜料落下 · 第 '+drops+' 滴');}
cv.addEventListener('click',function(e){var r=cv.getBoundingClientRect();dropOne((e.clientX-r.left)/r.width);status(EN?'A blob is on its way down':'一颗颜料正往下落');});
function tick(now){var dt=Math.min(0.05,(now-lastT)/1000||0.016);lastT=now;for(var i=blobs.length-1;i>=0;i--){var b=blobs[i];b.vy+=(0.4+gravity*1.2)*dt;var drag=1-(0.5+viscosity*1.4)*dt;b.vy*=Math.max(0.7,drag);b.y+=b.vy*dt;if(b.y>=0.86){var spread=b.r*(1.6-viscosity*0.8);addOp(b.x+(Math.random()-0.5)*spread*0.4,b.r*spread*10,b.c);blobs.splice(i,1);}}draw();requestAnimationFrame(tick);}
on($('#primaryBtn'),'click',dropThree);
on($('[data-export="png"]'),'click',function(){draw();savePng(cv,'gravity-paint.png');});
draw();requestAnimationFrame(tick);
markReady(function(){return {drops:drops,ops:ops.length,blobs:blobs.length,gravity:gravity,viscosity:viscosity,palette:paletteKey};});
`;
  return renderCurio(input, { slug: 'gravity-paint', css, body, script });
}
