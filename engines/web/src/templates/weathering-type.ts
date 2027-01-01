import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderWeatheringType(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to weathering type studio', weather: 'Weather it one more round', png: 'Stone PNG', hint: 'Pick a word and a weather. Each press applies one more round of rain, wind, rust or moss to the carved letters.', status: 'The stone is fresh from the workshop. Weather it round by round.', scene: 'Weathered inscription', rounds: 'rounds', target: 'planned' }
    : { skip: '跳到风化字工坊', weather: '再风化一轮', png: '风化图 PNG', hint: '输入要风化的字，选雨蚀、风磨、铁锈或青苔；每按一次就多风化一轮，看字慢慢被时间磨旧。', status: '石板刚出工坊。一轮一轮让它经历天气。', scene: '风化石刻', rounds: '已风化', target: '计划' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▥', '奇趣实验室 · 风化字工坊', 'Curio Lab · Weathering Type Studio')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">☂ ${escapeHtml(S.weather)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="roundMetric">0</b><span>${escapeHtml(S.rounds)}</span></div><div class="sf-metric"><b id="targetMetric">12</b><span>${escapeHtml(S.target)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="weatherBadge">rain</span></div>
    <canvas id="weatherCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var text=String(OPT.text||'SHIGURE').slice(0,12);var weather=String(OPT.weather||'rain');if(['rain','wind','rust','moss'].indexOf(weather)<0)weather='rain';var maxRounds=clamp(Math.round(Number(OPT.rounds)||12),4,24);
var done=storeGet('done',0);if(!Number.isFinite(done))done=0;if(done>240)done=0;
var cv=$('#weatherCanvas');
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var p=clamp(done/Math.max(1,maxRounds),0,1);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#3f3f46');bg.addColorStop(1,'#18181b');c.fillStyle=bg;c.fillRect(0,0,w,h);
c.fillStyle='#57534e';c.strokeStyle='#27272a';c.lineWidth=6;c.beginPath();c.roundRect(w*0.08,h*0.12,w*0.84,h*0.76,18);c.fill();c.stroke();c.fillStyle='rgba(255,255,255,.05)';c.beginPath();c.roundRect(w*0.1,h*0.14,w*0.8,h*0.72,14);c.fill();
c.save();c.textAlign='center';c.textBaseline='middle';var fs=Math.min(w*0.19,(w*0.8)/Math.max(1,text.length)*1.45);c.font='900 '+Math.round(fs)+'px Georgia,"Noto Serif SC",serif';
c.fillStyle='rgba(0,0,0,.45)';c.fillText(text,w/2+4,h*0.5+5);c.fillStyle='rgba(231,229,228,'+(0.92-p*0.36)+')';c.fillText(text,w/2,h*0.5);
if(p>0.35){c.globalCompositeOperation='destination-out';var r=rng(text+weather+'erode');var n=Math.floor(p*p*520);for(var i=0;i<n;i++){var x=w*0.1+r()*w*0.8,y=h*0.25+r()*h*0.5,rad=1+r()*fs*0.08;c.beginPath();c.arc(x,y,rad,0,6.28);c.fill();}c.globalCompositeOperation='source-over';}
c.restore();
var r2=rng(text+weather+done);
if(weather==='rain'){for(var a=0;a<18+done*2;a++){var x2=w*0.08+r2()*w*0.84,y2=h*0.12+r2()*h*0.3,len=h*(0.08+r2()*0.32)*p;var grd=c.createLinearGradient(x2,y2,x2,y2+len);grd.addColorStop(0,'rgba(186,230,253,.35)');grd.addColorStop(1,'rgba(186,230,253,0)');c.strokeStyle=grd;c.lineWidth=1+r2()*2.5;c.beginPath();c.moveTo(x2,y2);c.lineTo(x2,y2+len);c.stroke();}for(var d=0;d<done*3;d++){var dx=w*0.08+r2()*w*0.84,dy=h*0.88+r2()*h*0.07;c.fillStyle='rgba(125,211,252,'+(0.18+r2()*0.3)+')';c.beginPath();c.ellipse(dx,dy,3+r2()*10,1.5+r2()*3,0,0,6.28);c.fill();}}
else if(weather==='wind'){for(var s=0;s<20+done*4;s++){var yy=h*0.14+r2()*h*0.72;c.strokeStyle='rgba(214,211,209,'+(0.05+r2()*0.14)+')';c.lineWidth=0.6+r2()*1.8;c.beginPath();c.moveTo(w*0.08+r2()*w*0.15,yy);c.bezierCurveTo(w*0.35,yy+(r2()-0.5)*10,w*0.65,yy+(r2()-0.5)*10,w*0.92-r2()*w*0.1,yy);c.stroke();}for(var dust=0;dust<done*6;dust++){c.fillStyle='rgba(250,204,21,'+(0.12+r2()*0.25)+')';c.fillRect(w*0.1+r2()*w*0.8,h*0.14+r2()*h*0.72,2+r2()*4,2);}}
else if(weather==='rust'){for(var k=0;k<10+done*5;k++){var px=w*0.12+r2()*w*0.76,py=h*0.2+r2()*h*0.6,rr=4+r2()*fs*0.16;var gr=c.createRadialGradient(px,py,0,px,py,rr);gr.addColorStop(0,'rgba(180,83,9,'+(0.18+r2()*0.35)+')');gr.addColorStop(1,'rgba(180,83,9,0)');c.fillStyle=gr;c.beginPath();c.arc(px,py,rr,0,6.28);c.fill();}for(var rk=0;rk<done*4;rk++){c.fillStyle='rgba(124,45,18,'+(0.1+r2()*0.3)+')';c.fillRect(w*0.1+r2()*w*0.8,h*0.14+r2()*h*0.7,1.5+r2()*3,1.5+r2()*3);}}
else{for(var m=0;m<12+done*4;m++){var mx=w*0.09+r2()*w*0.82,my=h*0.78+r2()*h*0.1+(r2()-0.5)*h*0.03,rad2=3+r2()*fs*0.13;c.fillStyle='rgba(21,128,61,'+(0.18+r2()*0.4)+')';c.beginPath();c.arc(mx,my,rad2,0,6.28);c.fill();c.fillStyle='rgba(134,239,172,'+(0.12+r2()*0.25)+')';c.beginPath();c.arc(mx-rad2*0.25,my-rad2*0.25,rad2*0.45,0,6.28);c.fill();}for(var st=0;st<done*2;st++){var sx=w*0.1+r2()*w*0.8;c.strokeStyle='rgba(74,222,128,.3)';c.lineWidth=1;c.beginPath();c.moveTo(sx,h*0.8);c.quadraticCurveTo(sx+8,h*0.7,sx-4,h*0.62);c.stroke();}}
c.fillStyle='rgba(255,255,255,.55)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText((EN?'weather: ':'风化方式：')+weather+' · '+(EN?'round ':'第 ')+done+' / '+maxRounds+(EN?' rounds':' 轮'),w*0.1,h*0.07);c.textAlign='center';c.fillStyle='rgba(255,255,255,.4)';c.font='11px sans-serif';c.fillText(EN?'stone inscription · procedural erosion':'石雕铭文 · 程序化侵蚀',w/2,h-12);$('#roundMetric').textContent=String(done);$('#targetMetric').textContent=String(maxRounds);$('#weatherBadge').textContent=weather;}
on($('#primaryBtn'),'click',function(){done++;storeSet('done',done);draw();status(EN?'Weathering round '+done+' applied':'已风化第 '+done+' 轮');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'weathering-type.png');});
draw();
markReady(function(){return {done:done,text:text,weather:weather,planned:maxRounds,erosion:Math.round(clamp(done/Math.max(1,maxRounds),0,1)*100)};});
`;
  return renderCurio(input, { slug: 'weathering-type', css, body, script });
}
