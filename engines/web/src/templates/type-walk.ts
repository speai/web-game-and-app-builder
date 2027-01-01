import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderTypeWalk(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to type walk', walk: 'Walk again', webm: 'Walk WebM / fallback', png: 'Still PNG', json: 'State JSON', hint: 'Give a short line of text legs and a slow walking speed. Watch each character stroll across the paper hills at its own pace.', status: 'The characters are stretching their legs. Click walk again to send them off.', scene: 'Type on a walk', speed: 'Speed' }
    : { skip: '跳到字在散步', walk: '重新出发', webm: '散步 WebM（自动回退）', png: '静帧 PNG', json: '状态 JSON', hint: '给一句话安上腿，让每个字按自己的步态在纸山坡上慢慢走；可以录成一小段 WebM，环境不支持时自动回退成 PNG + JSON。', status: '字们正在活动腿脚。点“重新出发”让它们再走一遍。', scene: '字在散步', speed: '速度' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, en ? '✦' : '彳', '奇趣实验室 · 字在散步', 'Curio Lab · Type Walk')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">➜ ${escapeHtml(S.walk)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="webm">● ${escapeHtml(S.webm)}</button><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="walksMetric">0</b><span>${en ? 'Walks' : '出发次数'}</span></div><div class="sf-metric"><b id="speedMetric">45%</b><span>${escapeHtml(S.speed)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="phaseBadge">t=0.0s</span></div>
    <canvas id="walkCanvas" class="sf-canvas" style="aspect-ratio:16/9" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var text=String(OPT.text||'今天也慢慢走').slice(0,18);var chars=Array.from(text);var speed=clamp(Number(OPT.walkSpeed)||45,15,90)/100;var ink=/^#[0-9a-fA-F]{3,8}$/.test(String(OPT.ink))?String(OPT.ink):'#fef3c7';
var walks=storeGet('walks',0),walkStart=performance.now(),cv=$('#walkCanvas'),W=0,H=0,acc=0;
function drawFrame(t,progress){var g=fitCanvas(cv);var c=g.ctx,w=g.w,h=g.h;W=w;H=h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#f4e6c8');bg.addColorStop(1,'#e9d3ae');c.fillStyle=bg;c.fillRect(0,0,w,h);
c.fillStyle='rgba(120,113,108,.22)';c.beginPath();c.ellipse(w*0.5,h*0.86,w*0.62,h*0.1,0,0,6.28);c.fill();for(var hill=0;hill<2;hill++){c.fillStyle=hill===0?'rgba(180,83,9,.16)':'rgba(21,128,61,.14)';c.beginPath();c.moveTo(0,h*0.72);c.bezierCurveTo(w*0.25,h*(0.52+hill*0.08),w*0.5,h*(0.78-hill*0.05),w,h*(0.62+hill*0.1));c.lineTo(w,h);c.lineTo(0,h);c.closePath();c.fill();}
var n=chars.length;var baseY=h*0.7;var walkLen=w*0.92;var startX=w*0.04;
for(var i=0;i<n;i++){var phase=(t*(0.55+speed*0.9)+i*0.19)%1.35;var x=startX+Math.min(1,phase/1.1)*walkLen;var bob=Math.abs(Math.sin(phase*24+i))*6;var y=baseY+bob+ (progress!=null?0:0);var stride=Math.sin(phase*24+i)*8;c.strokeStyle='rgba(40,30,20,.75)';c.lineWidth=3;c.lineCap='round';c.beginPath();c.moveTo(x-w*0.022,y+22);c.lineTo(x-w*0.022+stride,y+44);c.moveTo(x+w*0.022,y+22);c.lineTo(x+w*0.022-stride,y+44);c.stroke();c.fillStyle='rgba(0,0,0,.14)';c.beginPath();c.ellipse(x,y+47,18,5,0,0,6.28);c.fill();c.fillStyle=ink;c.strokeStyle='#1c1917';c.lineWidth=4;c.font='800 '+Math.round(Math.min(w*0.105,72))+'px "Noto Serif SC",serif';c.textAlign='center';c.fillText(chars[i],x,y);c.fillRect(x-14,y-6,28,4);}
c.fillStyle='rgba(41,37,36,.62)';c.font='600 13px sans-serif';c.textAlign='left';c.fillText(EN?'once upon a slow afternoon, words learned to walk':'某个慢吞吞的下午，字决定自己走一走',w*0.04,h*0.12);c.fillStyle='rgba(41,37,36,.45)';c.font='12px sans-serif';c.fillText(EN?'procedural illustration · no external image assets':'纯程序化插画 · 无外部图片素材',w*0.04,h-18);return g;}
function draw(){var t=(performance.now()-walkStart)/1000;var g=drawFrame(t);$('#phaseBadge').textContent='t='+t.toFixed(1)+'s';}
function recordWebm(){var canvas=$('#walkCanvas');saveWebm(canvas,2400,function(p){var g=fitCanvas(canvas);var c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);c.fillStyle='#1c1917';c.fillRect(0,0,w,h);var fps=12;var total=Math.max(1,Math.round(2.4*fps));var idx=Math.min(total-1,Math.floor(p*total));var t=idx/fps;for(var k=0;k<idx+1;k++){/* pre-rolled motion is deterministic */}var g2=drawFrame(t+walks*0.7,p);/* overlay recipe */c.fillStyle='rgba(0,0,0,.4)';c.fillRect(0,h-30,w,30);c.fillStyle='#fff';c.font='12px sans-serif';c.textAlign='left';c.fillText('type-walk · '+t.toFixed(1)+'s · '+(EN?'procedural':'程序化')+' · '+NPROC+'',10,h-10);} ,'type-walk.webm',function(){var g=drawFrame(1.3,p);savePng($('#walkCanvas'),'type-walk-fallback.png');saveJson({schemaVersion:1,text:text,speed:speed,ink:ink,walks:walks,fallback:true},'type-walk-fallback.json');});
}
var NPROC=chars.length;
function reset(){walks++;walkStart=performance.now();storeSet('walks',walks);storeSet('text',text);$('#walksMetric').textContent=String(walks);status(EN?'Off they go — walk #'+walks:'出发——第 '+walks+' 次散步');}
on($('#primaryBtn'),'click',reset);
on($('[data-export="png"]'),'click',function(){draw();savePng($('#walkCanvas'),'type-walk.png');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,text:text,chars:chars.length,speed:speed,ink:ink,walks:walks},'type-walk.json');});
on($('[data-export="webm"]'),'click',recordWebm);
$('#speedMetric').textContent=Math.round(speed*100)+'%';$('#walksMetric').textContent=String(walks);
function loop(){acc++;if(acc%2===0)draw();requestAnimationFrame(loop);}requestAnimationFrame(loop);draw();
markReady(function(){return {walks:walks,text:text,chars:chars.length,speed:speed,ink:ink};});
`;
  return renderCurio(input, { slug: 'type-walk', css, body, script });
}
