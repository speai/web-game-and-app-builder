import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderInkObservatory(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to ink observatory', drop: 'Drop ink', png: 'Ink artwork PNG', json: 'Ink recipe JSON', load: 'Load recipe JSON', exposure: 'Long exposure (settle)', hint: 'Click the water to drop ink, drag to stir currents. Up to 700 particles; long exposure lets diffusion settle into a still image.', status: 'Clear water. Drop a little ink and watch it think.', scene: 'Ink in water', particles: 'Particles', drops: 'Drops' }
    : { skip: '跳到墨滴观察室', drop: '滴一滴墨', png: '墨图 PNG', json: '墨方 JSON', load: '载入墨方 JSON', exposure: '长时间曝光（定格）', hint: '点水面滴墨，按住拖动搅水流；粒子上限 700。开启长时间曝光，让扩散慢慢定格成一幅画。', status: '水还清着。滴一点墨，看它怎么想。', scene: '水中的墨', particles: '粒子', drops: '墨滴' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '◉', '奇趣实验室 · 墨滴观察室', 'Curio Lab · Ink Drop Observatory')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◉ ${escapeHtml(S.drop)}</button>
    <label class="sf-label" style="flex-direction:row;align-items:center;gap:8px"><input id="exposure" type="checkbox"> <span>${escapeHtml(S.exposure)}</span></label>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button></div>
    <label class="sf-label"><span>${escapeHtml(S.load)}</span><input id="importJson" class="sf-input" type="file" accept=".json,application/json" data-import="json"></label>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="pMetric">0</b><span>${escapeHtml(S.particles)}</span></div><div class="sf-metric"><b id="dMetric">0</b><span>${escapeHtml(S.drops)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="expBadge">live</span></div>
    <canvas id="inkCanvas" class="sf-canvas" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-canvas{cursor:crosshair}`;
  const script = `
var MAXP=700;var viscosity={light:1.25,medium:0.85,thick:0.55}[String(OPT.viscosity)]||0.85;
var baseColor=String(OPT.inkColor||'#2563eb');var drops=0,dropped=storeGet('drops',0),particles=[],exposure=false,stir={x:0,y:0,active:false},cv=$('#inkCanvas');
function hexToRgb(h){var v=/^#?([a-f\\d]{2})([a-f\\d]{2})([a-f\\d]{2})$/i.exec(h)||[0,'25','63','eb'];return [parseInt(v[1],16),parseInt(v[2],16),parseInt(v[3],16)];}
var rgb=hexToRgb(baseColor);
function addInk(x,y,count){var n=Math.min(count,MAXP-particles.length);for(var i=0;i<n;i++){var a=Math.random()*6.28,r=Math.random()*0.035;particles.push({x:clamp(x+Math.cos(a)*r,0.02,0.98),y:clamp(y+Math.sin(a)*r,0.02,0.98),vx:(Math.random()-.5)*0.003,vy:(Math.random()-.5)*0.003,age:0,hue:(Math.random()-.5)*22});}dropped++;$('#dMetric').textContent=String(dropped);$('#pMetric').textContent=String(particles.length);}
function initial(){for(var i=0;i<Math.min(Number(OPT.drops)||5,MAXP/60);i++){var r=rng(String(i)+String(OPT.inkColor));addInk(0.24+r()*0.52,0.24+r()*0.5,56);}drops=dropped;}
function step(){var w=cv.width||1,h=cv.height||1;if(!exposure){for(var i=0;i<particles.length;i++){var p=particles[i];p.age++;p.hue+=(Math.random()-.5)*0.25;var ang=Math.atan2(p.y-0.5,p.x-0.5)*3+Math.sin(p.x*9+p.y*7+p.age*0.004)*1.6;var vx=Math.cos(ang)*0.00025*p.hue*0.05;var vy=Math.sin(ang)*0.00025;if(stir.active){var dx=p.x-stir.x,dy=p.y-stir.y,d2=dx*dx+dy*dy;if(d2<0.02){var f=(0.02-d2)*0.55*viscosity;p.vx+=dy*2*f;p.vy-=dx*2*f;}}p.vx=p.vx*0.985+Math.cos(p.age*0.01+p.x*20)*0.000015; p.vy=p.vy*0.985+Math.sin(p.age*0.011+p.y*20)*0.000015; p.x+=p.vx*viscosity;p.y+=p.vy*viscosity;if(p.x<0.01||p.x>0.99){p.vx*=-1;p.x=clamp(p.x,0.01,0.99);}if(p.y<0.01||p.y>0.99){p.vy*=-1;p.y=clamp(p.y,0.01,0.99);}}}}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;if(exposure){c.fillStyle='#071018';c.fillRect(0,0,w,h);}else{c.fillStyle='rgba(7,16,24,0.16)';c.fillRect(0,0,w,h);}for(var i=0;i<particles.length;i++){var p=particles[i];var a=clamp(0.055,0.008,0.09)* (0.7+viscosity*0.3);var r=Math.max(.7,Math.sqrt(a)*w*0.055);var rr=clamp(rgb[0]+p.hue,0,255),gg=clamp(rgb[1]+p.hue*0.4,0,255),bb=clamp(rgb[2]-p.hue*0.3,0,255);c.fillStyle='rgba('+Math.round(rr)+','+Math.round(gg)+','+Math.round(bb)+',0.11)';c.beginPath();c.arc(p.x*w,p.y*h,r,0,6.28);c.fill();}
c.fillStyle='rgba(255,255,255,.5)';c.font='11px sans-serif';c.textAlign='left';c.fillText((EN?'long exposure · frozen':'长时间曝光 · 已定格')+' · '+particles.length+'p',12,18);}
var last=0;function loop(t){if(t-last>16){if(particles.length<MAXP&&!exposure&&Math.random()<0.16){var p=particles[Math.floor(Math.random()*particles.length)];particles.push({x:p.x+(Math.random()-.5)*0.005,y:p.y+(Math.random()-.5)*0.005,vx:p.vx,vy:p.vy,age:p.age,hue:p.hue});}$('#pMetric').textContent=String(particles.length);step();draw();last=t;}requestAnimationFrame(loop);}
function pos(e){var r=cv.getBoundingClientRect();return {x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)};}
cv.addEventListener('pointerdown',function(e){var p=pos(e);stir={x:p.x,y:p.y,active:true};addInk(p.x,p.y,40);storeSet('drops',dropped);status(EN?'Ink dropped — drag to stir':'墨滴落水了，拖动可以搅出水流');});
cv.addEventListener('pointermove',function(e){if(!stir.active)return;var p=pos(e);stir.x=p.x;stir.y=p.y;});
window.addEventListener('pointerup',function(){stir.active=false;});
on($('#exposure'),'change',function(){exposure=this.checked;$('#expBadge').textContent=exposure?'frozen':'live';storeSet('exposure',exposure);status(exposure?(EN?'Long exposure on — water settles into a still image':'长时间曝光开启，水流会慢慢定格'):(EN?'Live water again':'恢复流动'));});
on($('#primaryBtn'),'click',function(){if(particles.length>=MAXP){particles.splice(0,60);}addInk(0.25+Math.random()*0.5,0.25+Math.random()*0.5,72);storeSet('drops',dropped);status(EN?'A new drop blooms in the water':'又滴下一滴墨，在水中慢慢化开');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'ink-observatory.png');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,color:baseColor,viscosity:String(OPT.viscosity||'medium'),drops:dropped,exposure:exposure,particles:particles.slice(0,400).map(function(p){return [Number(p.x.toFixed(3)),Number(p.y.toFixed(3)),Number(p.hue.toFixed(1))];})},'ink-observatory.json');});
readJsonFile($('#importJson'),function(data){if(!data)return;if(typeof data.color==='string')rgb=hexToRgb(data.color);viscosity={light:1.25,medium:0.85,thick:0.55}[data.viscosity]||viscosity;particles=[];if(Array.isArray(data.particles)){data.particles.slice(0,MAXP).forEach(function(t){if(Array.isArray(t))particles.push({x:clamp(Number(t[0])||0.5,0.02,0.98),y:clamp(Number(t[1])||0.5,0.02,0.98),vx:0,vy:0,age:0,hue:Number(t[2])||0});});}dropped=Number(data.drops)||dropped;$('#dMetric').textContent=String(dropped);$('#pMetric').textContent=String(particles.length);status(EN?'Ink recipe loaded':'墨方已载入');});
if(storeGet('exposure',false)){exposure=true;$('#exposure').checked=true;$('#expBadge').textContent='frozen';}
initial();requestAnimationFrame(loop);
markReady(function(){return {drops:dropped,particles:particles.length,exposure:exposure};});
`;
  return renderCurio(input, { slug: 'ink-observatory', css, body, script });
}
