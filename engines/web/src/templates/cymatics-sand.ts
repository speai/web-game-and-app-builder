import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderCymaticsSand(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to cymatics sand table', strike: 'Strike the plate', png: 'Pattern PNG', json: 'Pattern JSON', hint: 'A vibrating plate pushes sand toward nodal lines. Choose a frequency, amplitude and drive point; strike the plate to scatter the grains and let them resettle.', status: 'The plate is still. Tap once and let the sand find its pattern.', scene: 'Cymatics sand plate', freq: 'Frequency', amp: 'Amplitude', drive: 'Drive point', strikes: 'strikes', grains: 'grains', driveNames: { center: 'Center', edge: 'Edge', corner: 'Corner' } }
    : { skip: '跳到声波沙盘', strike: '敲一下共振', png: '花纹 PNG', json: '花纹 JSON', hint: '振动的金属板会把沙粒赶向节线。调好频率、振幅和激励点，敲一下让沙粒弹起，再慢慢落成克拉尼花纹。', status: '金属板很安静。敲一下，等沙粒自己排好队。', scene: '声波沙盘', freq: '频率', amp: '振幅', drive: '激励点', strikes: '次敲击', grains: '粒沙', driveNames: { center: '中心', edge: '边缘', corner: '角落' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '≈', '奇趣实验室 · 声波沙盘', 'Curio Lab · Cymatics Sand Table')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">♪ ${escapeHtml(S.strike)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="freqMetric">432</b><span>Hz</span></div><div class="sf-metric"><b id="ampMetric">70%</b><span>${escapeHtml(S.amp)}</span></div><div class="sf-metric"><b id="strikeMetric">0</b><span>${escapeHtml(S.strikes)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="modeBadge">mode —</span></div>
    <canvas id="cymaticCanvas" class="sf-canvas" style="aspect-ratio:1/1" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var freq=clamp(Math.round(Number(OPT.freq)||432),110,880);var amp=clamp(Number(OPT.amp)||70,20,100);var drive=String(OPT.drive||'center');if(['center','edge','corner'].indexOf(drive)<0)drive='center';
var strikes=storeGet('strikes',0);if(!Number.isFinite(strikes)||strikes<0)strikes=0;var cv=$('#cymaticCanvas');var NP=1400;var parts=[];var mode=null;
function pickMode(f){var modes=[[1,2],[2,3],[1,4],[3,4],[2,5],[3,5],[4,5],[1,6],[5,6],[2,7]];var idx=Math.floor((f-110)/(881-110)*modes.length)%modes.length;return {n:modes[idx][0],m:modes[idx][1]};}
mode=pickMode(freq);
function shape(x,y){var n=mode.n,m=mode.m;var v=Math.cos(n*Math.PI*x)*Math.cos(m*Math.PI*y)-Math.cos(m*Math.PI*x)*Math.cos(n*Math.PI*y);if(drive==='edge')v+=0.28*Math.cos(Math.PI*x);else if(drive==='corner')v+=0.32*x*y;else v*=1-0.18*(x*x+y*y);return v;}
function resetParts(scatter){parts=[];for(var i=0;i<NP;i++){var a=Math.random()*6.28,rr=Math.sqrt(Math.random())*(scatter?0.44:0.5);parts.push({x:0.5+Math.cos(a)*rr,y:0.5+Math.sin(a)*rr,vx:scatter?(Math.random()-0.5)*0.03:0,vy:scatter?(Math.random()-0.5)*0.03:0});}}
resetParts(false);
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#0b0f19');bg.addColorStop(1,'#020617');c.fillStyle=bg;c.fillRect(0,0,w,h);var pad=w*0.06,size=Math.min(w,h)-pad*2,px=(w-size)/2,py=(h-size)/2;
c.fillStyle='#111827';c.beginPath();c.roundRect(px,py,size,size,18);c.fill();var grd=c.createLinearGradient(px,py,px+size,py+size);grd.addColorStop(0,'rgba(56,189,248,.16)');grd.addColorStop(0.5,'rgba(15,23,42,.2)');grd.addColorStop(1,'rgba(244,114,182,.14)');c.fillStyle=grd;c.fillRect(px+4,py+4,size-8,size-8);
c.strokeStyle='rgba(250,204,21,.35)';c.lineWidth=2;c.strokeRect(px,py,size,size);
c.save();c.beginPath();c.rect(px,py,size,size);c.clip();c.globalCompositeOperation='lighter';
for(var i=0;i<parts.length;i++){var p=parts[i];var sx=px+p.x*size,sy=py+p.y*size;c.fillStyle=i%7===0?'rgba(253,230,138,.95)':'rgba(254,243,199,.72)';c.beginPath();c.arc(sx,sy,1.5,0,6.28);c.fill();}
c.restore();c.globalCompositeOperation='source-over';
var dp=drive==='edge'?[0.5,0.06]:drive==='corner'?[0.08,0.08]:[0.5,0.5];c.strokeStyle='#f472b6';c.lineWidth=2;c.beginPath();c.arc(px+dp[0]*size,py+dp[1]*size,7,0,6.28);c.stroke();c.fillStyle='rgba(244,114,182,.6)';c.beginPath();c.arc(px+dp[0]*size,py+dp[1]*size,2.5,0,6.28);c.fill();
c.fillStyle='rgba(255,255,255,.55)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText(freq+' Hz · '+mode.n+':'+mode.m+' · '+amp+'% · '+(EN?'drive ':'激励 ')+(EN?({center:'center',edge:'edge',corner:'corner'})[drive]:({center:'中心',edge:'边缘',corner:'角落'})[drive]),w*0.06,h*0.055);c.fillStyle='rgba(255,255,255,.36)';c.font='11px sans-serif';c.fillText(EN?'Chladni plate · procedural sand':'克拉尼沙盘 · 程序化沙粒',w*0.06,h-14);$('#freqMetric').textContent=String(freq);$('#ampMetric').textContent=amp+'%';$('#strikeMetric').textContent=String(strikes);$('#modeBadge').textContent='mode '+mode.n+':'+mode.m;}
function step(){var strength=0.00006+amp/100*0.00016;for(var i=0;i<parts.length;i++){var p=parts[i];var e=0.004;var v=shape(p.x,p.y);var gx=(shape(p.x+e,p.y)-shape(p.x-e,p.y))/(2*e);var gy=(shape(p.x,p.y+e)-shape(p.x,p.y-e))/(2*e);var len=Math.hypot(gx,gy)+0.0001;var f=Math.min(0.012,Math.abs(v)*0.35+0.0015);p.vx+=(-gx/len)*f*strength*60-p.vx*0.08+(Math.random()-0.5)*0.0006;p.vy+=(-gy/len)*f*strength*60-p.vy*0.08+(Math.random()-0.5)*0.0006;p.x+=p.vx;p.y+=p.vy;if(p.x<0.01){p.x=0.01;p.vx=Math.abs(p.vx)*0.5;}if(p.x>0.99){p.x=0.99;p.vx=-Math.abs(p.vx)*0.5;}if(p.y<0.01){p.y=0.01;p.vy=Math.abs(p.vy)*0.5;}if(p.y>0.99){p.y=0.99;p.vy=-Math.abs(p.vy)*0.5;}}}
function strike(){strikes++;storeSet('strikes',strikes);resetParts(true);for(var i=0;i<parts.length;i++){parts[i].vx=(Math.random()-0.5)*0.06;parts[i].vy=(Math.random()-0.5)*0.06;}playTone(freq,0.35,'sine',0.12);playTone(freq*2,0.18,'triangle',0.04,0.01);draw();status(EN?'Plate struck at '+freq+' Hz · round '+strikes:'敲击 '+freq+' Hz · 第 '+strikes+' 次共振');}
on($('#primaryBtn'),'click',strike);
on($('[data-export="png"]'),'click',function(){savePng(cv,'cymatics-sand.png');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,freq:freq,amp:amp,drive:drive,mode:[mode.n,mode.m],strikes:strikes,grains:NP,positions:parts.filter(function(p,i){return i%20===0;}).map(function(p){return [Math.round(p.x*1000)/1000,Math.round(p.y*1000)/1000];})},'cymatics-sand.json');});
var acc=0;function loop(){acc++;step();if(acc%2===0)draw();requestAnimationFrame(loop);}
draw();requestAnimationFrame(loop);
markReady(function(){return {strikes:strikes,freq:freq,amp:amp,drive:drive,mode:mode.n+':'+mode.m,grains:NP};});
`;
  return renderCurio(input, { slug: 'cymatics-sand', css, body, script });
}
