import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderPocketGalaxy(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to pocket galaxy', launch: 'Launch a wandering planet', png: 'Galaxy PNG', hint: 'Drag stars to stir orbits. Click empty space to add a planet. Trails remember where everything has been.', status: 'Gravity is on. Drag a star and watch the orbits lean in.', scene: 'Pocket galaxy simulation' }
    : { skip: '跳到指尖星系', launch: '放一颗流浪行星', png: '星系 PNG', hint: '拖动恒星扰动轨道；点空白处添一颗行星。尾迹会记住它们走过的路。', status: '引力已开启。拖一下恒星，看轨道向它倾斜。', scene: '指尖星系模拟' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '◌', '奇趣实验室 · 指尖星系', 'Curio Lab · Pocket Galaxy')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✦ ${escapeHtml(S.launch)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="bodyCount">0</b><span>${en ? 'Bodies' : '天体'}</span></div><div class="sf-metric"><b id="launchCount">0</b><span>${en ? 'Launched' : '已发射'}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge">G ≤ 100%</span></div>
    <canvas id="galaxyCanvas" class="sf-canvas" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-canvas{cursor:crosshair}`;
  const script = `
var G=0.55*(Number(OPT.gravity)||60)/60;var showTrails=OPT.trails!==false;
var bodies=[],launches=0,drag=-1,cv=$('#galaxyCanvas');
function seedSystem(name){bodies=[];if(name==='ring'){bodies.push({x:0.5,y:0.5,m:1400,c:'#fde68a',r:13,fixed:true});for(var i=0;i<5;i++){var a=i*1.256;var rr=0.13+i*0.045;bodies.push({x:0.5+Math.cos(a)*rr,y:0.5+Math.sin(a)*rr*0.8,m:12,c:'#93c5fd',r:4,vx:0,vy:Math.sqrt(G*1400/(rr))*(0.22)});}}else if(name==='solo'){bodies.push({x:0.35,y:0.5,m:1700,c:'#fde68a',r:14,fixed:true});bodies.push({x:0.64,y:0.42,m:16,c:'#a7f3d0',r:4,vx:0.001,vy:0.15});}else{bodies.push({x:0.42,y:0.5,m:1200,c:'#fde68a',r:12,fixed:true});bodies.push({x:0.6,y:0.5,m:900,c:'#f9a8d4',r:10,fixed:true});bodies.push({x:0.51,y:0.24,m:8,c:'#93c5fd',r:3,vx:0.09,vy:0.02});bodies.push({x:0.35,y:0.72,m:10,c:'#86efac',r:3,vx:-0.04,vy:-0.065});}}
seedSystem(String(OPT.preset||'binary'));
function world(){var r=cv.getBoundingClientRect();return {w:Math.max(240,r.width||600),h:Math.max(180,r.height||450)};}
function step(){var w=world().w,h=world().h;for(var i=0;i<bodies.length;i++){var a=bodies[i];if(a.fixed)continue;for(var j=0;j<bodies.length;j++){if(i===j)continue;var b=bodies[j];var dx=(b.x-a.x)*w,dy=(b.y-a.y)*h;var d2=dx*dx+dy*dy+900;var d=Math.sqrt(d2);var f=G*b.m/d2;var af=f/900*0.00055*d;var acc=f*0.00000055;var at=a.ax||0; a.vx=(a.vx||0)+dx/d*acc; a.vy=(a.vy||0)+dy/d*acc;} }
for(var k=0;k<bodies.length;k++){var p=bodies[k];if(p.fixed)continue;p.x+=p.vx;p.y+=p.vy;p.tr=p.tr||[];p.tr.push([p.x,p.y]);if(p.tr.length>90)p.tr.shift();if(p.x<-0.2||p.x>1.2||p.y<-0.2||p.y>1.2){p.x=0.5+(Math.random()-.5)*0.3;p.y=0.5+(Math.random()-.5)*0.3;p.vx=0;p.vy=0;p.tr=[];}}}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createRadialGradient(w/2,h/2,10,w/2,h/2,w*0.75);bg.addColorStop(0,'#1e1b4b');bg.addColorStop(1,'#050816');c.fillStyle=bg;c.fillRect(0,0,w,h);for(var s=0;s<70;s++){c.fillStyle='rgba(255,255,255,'+(0.12+((s*37)%50)/160)+')';c.fillRect((s*131)%w,(s*79)%h,1.2,1.2);}
for(var i=0;i<bodies.length;i++){var b=bodies[i];if(showTrails&&b.tr){c.strokeStyle=b.c;c.globalAlpha=0.28;c.lineWidth=1.4;c.beginPath();b.tr.forEach(function(p,idx){if(idx===0)c.moveTo(p[0]*w,p[1]*h);else c.lineTo(p[0]*w,p[1]*h);});c.stroke();c.globalAlpha=1;}var rg=c.createRadialGradient(b.x*w,b.y*h,1,b.x*w,b.y*h,b.r*2.4);rg.addColorStop(0,b.c);rg.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=rg;c.beginPath();c.arc(b.x*w,b.y*h,b.r*2.4,0,6.28);c.fill();c.fillStyle=b.c;c.beginPath();c.arc(b.x*w,b.y*h,b.r,0,6.28);c.fill();}}
var last=0;function loop(t){if(t-last>16){step();draw();last=t;}$('#bodyCount').textContent=String(bodies.length);$('#launchCount').textContent=String(launches);requestAnimationFrame(loop);}
function toNorm(e){var r=cv.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};}
function hit(p){var w=world();for(var i=bodies.length-1;i>=0;i--){var b=bodies[i];if(Math.hypot((p.x-b.x)*w.w,(p.y-b.y)*w.h)<Math.max(22,b.r*2))return i;}return -1;}
cv.addEventListener('pointerdown',function(e){var p=toNorm(e);drag=hit(p);if(drag<0){bodies.push({x:p.x,y:p.y,m:5,c:'#fca5a5',r:2.6,vx:(Math.random()-.5)*0.02,vy:(Math.random()-.5)*0.02});status(EN?'Added a small planet':'添了一颗小行星');}});
cv.addEventListener('pointermove',function(e){if(drag<0)return;var p=toNorm(e);var b=bodies[drag];b.x=clamp(p.x,0.02,0.98);b.y=clamp(p.y,0.02,0.98);b.vx=0;b.vy=0;b.fixed=true;});
cv.addEventListener('pointerup',function(){drag=-1;});
on($('#primaryBtn'),'click',function(){launches++;var a=Math.random()*6.28;bodies.push({x:0.5+Math.cos(a)*0.36,y:0.5+Math.sin(a)*0.3,m:6,c:['#fca5a5','#a7f3d0','#c4b5fd','#fdba74'][launches%4],r:3,vx:-Math.sin(a)*0.035,vy:Math.cos(a)*0.03});storeSet('launches',launches);status(EN?'A wandering planet joined the system · '+launches:'一颗流浪行星加入了星系 · 第 '+launches+' 颗');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'pocket-galaxy.png');});
if(String(OPT.preset)==='binary'){for(var i=0;i<40;i++)step();}
requestAnimationFrame(loop);
markReady(function(){return {bodies:bodies.length,launches:launches,preset:String(OPT.preset||'binary')};});
`;
  return renderCurio(input, { slug: 'pocket-galaxy', css, body, script });
}
