import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderKaleido(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to kaleido mirror', burst: 'Scatter a symmetric bloom', png: 'Kaleido PNG', hint: 'Click or drag on the mirror to paint one stroke that repeats around every sector. Press the button to scatter a whole symmetric bloom.', status: 'The mirrors are clean. Draw a stroke and watch it repeat all around.', scene: 'Kaleidoscope mirror', sectors: 'Mirror sectors', brush: 'Brush', bursts: 'blooms' }
    : { skip: '跳到万花筒镜像', burst: '撒一把对称花瓣', png: '万花筒 PNG', hint: '在镜面上点击或拖动，一笔会被复制到所有对称扇区；按按钮还能撒出一整圈对称花瓣。', status: '镜面还很干净。画一笔，看它向四周重复。', scene: '万花筒镜面', sectors: '对称瓣数', brush: '笔触', bursts: '次撒花' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '✺', '奇趣实验室 · 万花筒镜像', 'Curio Lab · Kaleido Mirror')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✺ ${escapeHtml(S.burst)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="sectorMetric">8</b><span>${escapeHtml(S.sectors)}</span></div><div class="sf-metric"><b id="brushMetric">6</b><span>${escapeHtml(S.brush)}</span></div><div class="sf-metric"><b id="burstMetric">0</b><span>${escapeHtml(S.bursts)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="inkBadge">#f0abfc</span></div>
    <canvas id="kaleidoCanvas" class="sf-canvas" style="aspect-ratio:1/1;cursor:crosshair" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var sectors=clamp(Math.round(Number(OPT.sectors)||8),4,16);var brush=clamp(Math.round(Number(OPT.brush)||6),1,16);var ink=/^#[0-9a-fA-F]{3,8}$/.test(String(OPT.ink))?String(OPT.ink):'#f0abfc';
var COLORS=[ink,'#f472b6','#38bdf8','#fde047','#4ade80','#fb923c','#c084fc','#2dd4bf'];
var segs=storeGet('segs',[]);if(!Array.isArray(segs))segs=[];segs=segs.slice(-500);var bursts=storeGet('bursts',0),lastPt=null,drawing=false,cv=$('#kaleidoCanvas');
function norm(x,y){var r=cv.getBoundingClientRect();return {x:(x-r.left)/r.width-0.5,y:(y-r.top)/r.height-0.5};}
function drawSegs(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createRadialGradient(w/2,h/2,w*0.04,w/2,h/2,w*0.72);bg.addColorStop(0,'#1e1b4b');bg.addColorStop(1,'#050510');c.fillStyle=bg;c.fillRect(0,0,w,h);
var cx=w/2,cy=h/2,R=Math.min(w,h)*0.46;c.strokeStyle='rgba(255,255,255,.07)';c.lineWidth=1;for(var s=0;s<sectors;s++){var a=s*Math.PI/sectors;c.beginPath();c.moveTo(cx-Math.sin(a)*R,cy-Math.cos(a)*R);c.lineTo(cx+Math.sin(a)*R,cy+Math.cos(a)*R);c.stroke();}
c.beginPath();c.arc(cx,cy,R,0,6.28);c.strokeStyle='rgba(255,255,255,.12)';c.stroke();c.save();c.beginPath();c.arc(cx,cy,R,0,6.28);c.clip();c.globalCompositeOperation='lighter';c.lineCap='round';c.lineJoin='round';
var rotStep=Math.PI*2/sectors;
segs.forEach(function(sg){c.strokeStyle=sg.c;c.lineWidth=sg.w*c.globalAlpha;c.globalAlpha=1;for(var k=0;k<sectors;k++){var ang=k*rotStep;var cos=Math.cos(ang),sin=Math.sin(ang);for(var m=0;m<2;m++){var x1=sg.x1*(m?-1:1),x2=sg.x2*(m?-1:1),y1=sg.y1,y2=sg.y2;var px1=cx+(x1*cos-y1*sin)*R,py1=cy+(x1*sin+y1*cos)*R,px2=cx+(x2*cos-y2*sin)*R,py2=cy+(x2*sin+y2*cos)*R;c.globalAlpha=0.5;c.beginPath();c.moveTo(px1,py1);c.lineTo(px2,py2);c.stroke();c.globalAlpha=0.16;c.lineWidth=(sg.w+4);c.beginPath();c.moveTo(px1,py1);c.lineTo(px2,py2);c.stroke();c.lineWidth=sg.w;}}});
c.restore();c.globalAlpha=1;c.globalCompositeOperation='source-over';c.fillStyle='rgba(255,255,255,.42)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText(sectors+' '+(EN?'sectors · '+brush+' px brush · ':'瓣对称 · 笔触 '+brush+' px · ')+bursts+(EN?' blooms':' 次撒花'),w*0.05,h*0.055);c.textAlign='center';c.fillStyle='rgba(255,255,255,.32)';c.font='11px sans-serif';c.fillText(EN?'kaleidoscope mirror · procedural strokes':'万花筒镜面 · 程序化笔触',w/2,h-14);$('#sectorMetric').textContent=String(sectors);$('#brushMetric').textContent=String(brush);$('#burstMetric').textContent=String(bursts);$('#inkBadge').textContent=ink;}
function addSeg(x1,y1,x2,y2,color,width){segs.push({x1:x1,y1:y1,x2:x2,y2:y2,c:color||COLORS[0],w:width||brush});if(segs.length>500)segs.shift();}
cv.addEventListener('pointerdown',function(e){drawing=true;try{cv.setPointerCapture(e.pointerId);}catch(err){}lastPt=norm(e.clientX,e.clientY);addSeg(lastPt.x,lastPt.y,lastPt.x+0.002,lastPt.y+0.002);drawSegs();});
cv.addEventListener('pointermove',function(e){if(!drawing)return;var p=norm(e.clientX,e.clientY);addSeg(lastPt.x,lastPt.y,p.x,p.y);lastPt=p;drawSegs();});
cv.addEventListener('pointerup',function(){drawing=false;storeSet('segs',segs);});
cv.addEventListener('pointercancel',function(){drawing=false;});
function burst(){bursts++;var r=rng('bloom'+bursts+sectors);var n=Math.max(10,sectors*3);for(var i=0;i<n;i++){var a=r()*Math.PI*2;var r1=0.08+r()*0.22;var r2=r1+0.06+r()*0.16;var x1=Math.cos(a)*r1,y1=Math.sin(a)*r1,x2=Math.cos(a+0.12)*r2,y2=Math.sin(a+0.12)*r2;addSeg(x1,y1,x2,y2,COLORS[(i+bursts)%COLORS.length],1+r()*brush);}storeSet('segs',segs);storeSet('bursts',bursts);drawSegs();status(EN?'Scattered a symmetric bloom · '+bursts+' total':'撒出一圈对称花瓣 · 第 '+bursts+' 次');}
on($('#primaryBtn'),'click',burst);
on($('[data-export="png"]'),'click',function(){savePng(cv,'kaleido.png');});
drawSegs();
markReady(function(){return {bursts:bursts,segs:segs.length,sectors:sectors,brush:brush,ink:ink};});
`;
  return renderCurio(input, { slug: 'kaleido', css, body, script });
}
