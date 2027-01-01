import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderStringArt(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to string art loom', weave: 'Wind one more layer', png: 'String art PNG', hint: 'Pins are fixed on the circle; each layer wraps a new family of threads according to the seed. Wind layer after layer and watch the envelope appear.', status: 'The frame is strung with bare pins. Wind the first layer.', scene: 'String art loom', pins: 'pins', layers: 'layers wound' }
    : { skip: '跳到绕线图钉画', weave: '再绕一层线', png: '绕线图 PNG', hint: '图钉固定在圆周上；每一层按随机种子绕出一组新的连线，多绕几层，包络线就慢慢浮现。', status: '画框上只钉着光秃秃的图钉。绕上第一层线吧。', scene: '绕线图钉画', pins: '枚图钉', layers: '层线' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '✳', '奇趣实验室 · 绕线图钉画', 'Curio Lab · String Art Loom')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✳ ${escapeHtml(S.weave)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="pinMetric">48</b><span>${escapeHtml(S.pins)}</span></div><div class="sf-metric"><b id="layerMetric">0</b><span>${escapeHtml(S.layers)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="seedBadge">woven</span></div>
    <canvas id="stringCanvas" class="sf-canvas" style="aspect-ratio:1/1" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var pins=clamp(Math.round(Number(OPT.pins)||48),24,96);var layerPlan=clamp(Math.round(Number(OPT.layers)||6),2,12);var seed=String(OPT.seed||'woven').slice(0,20);
var wound=storeGet('wound',0);if(!Number.isFinite(wound)||wound<0)wound=0;var cv=$('#stringCanvas');
var COLORS=['#f472b6','#38bdf8','#fde047','#4ade80','#c084fc','#fb923c','#f87171','#2dd4bf','#a3e635','#e879f9','#60a5fa','#fbbf24'];
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createRadialGradient(w/2,h/2,w*0.05,w/2,h/2,w*0.7);bg.addColorStop(0,'#1e1b4b');bg.addColorStop(1,'#07070f');c.fillStyle=bg;c.fillRect(0,0,w,h);var cx=w/2,cy=h/2,R=Math.min(w,h)*0.37;
c.strokeStyle='rgba(255,255,255,.08)';c.lineWidth=1;for(var ring=1;ring<=3;ring++){c.beginPath();c.arc(cx,cy,R*ring/3,0,6.28);c.stroke();}
var total=Math.min(24,wound+1);c.lineCap='round';for(var l=0;l<total;l++){var r=rng(seed+'#'+l);var step=5+Math.floor(r()*Math.max(4,Math.floor(pins*0.42)));var shift=Math.floor(r()*pins);var col=COLORS[(l+Math.floor(seed.length))%COLORS.length];c.strokeStyle=col;c.globalAlpha=l===total-1?0.72:Math.max(0.12,0.42-l*0.01);c.lineWidth=l===total-1?1.25:0.85;for(var i=0;i<pins;i++){var a1=-Math.PI/2+i*(Math.PI*2/pins);var j=(i*step+shift)%pins;var a2=-Math.PI/2+j*(Math.PI*2/pins);c.beginPath();c.moveTo(cx+Math.cos(a1)*R,cy+Math.sin(a1)*R);c.lineTo(cx+Math.cos(a2)*R,cy+Math.sin(a2)*R);c.stroke();}}
c.globalAlpha=1;for(var p=0;p<pins;p++){var a=-Math.PI/2+p*(Math.PI*2/pins);var px=cx+Math.cos(a)*R,py=cy+Math.sin(a)*R;c.fillStyle='#e7e5e4';c.beginPath();c.arc(px,py,2.4,0,6.28);c.fill();c.fillStyle='rgba(255,255,255,.55)';c.beginPath();c.arc(px-0.6,py-0.6,0.9,0,6.28);c.fill();}
c.strokeStyle='#78350f';c.lineWidth=7;c.strokeRect(w*0.035,h*0.035,w*0.93,h*0.93);c.strokeStyle='rgba(255,255,255,.08)';c.lineWidth=1;c.strokeRect(w*0.045,h*0.045,w*0.91,h*0.91);c.fillStyle='rgba(255,255,255,.5)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText((EN?'seed ':'种子 ')+seed+' · '+pins+' pins · '+wound+' layers',w*0.06,h*0.07);c.fillStyle='rgba(255,255,255,.35)';c.font='11px sans-serif';c.fillText(EN?'pins ' + pins + ' · procedural string art':'图钉绕线 · 程序化几何',w*0.06,h*0.95);$('#pinMetric').textContent=String(pins);$('#layerMetric').textContent=String(wound);$('#seedBadge').textContent=seed;}
on($('#primaryBtn'),'click',function(){wound++;storeSet('wound',wound);draw();status(EN?'Layer '+wound+' wound around '+pins+' pins':'第 '+wound+' 层线已绕上 '+pins+' 枚图钉');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'string-art.png');});
draw();
markReady(function(){return {wound:wound,pins:pins,seed:seed,planned:layerPlan};});
`;
  return renderCurio(input, { slug: 'string-art', css, body, script });
}
