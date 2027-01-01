import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderMoodWeather(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to mood bottle', moods: 'Weather inside', sunny: 'Sunny', cloudy: 'Cloudy', rainy: 'Rainy', storm: 'Storm', snow: 'Snow', shake: 'Shake the bottle', png: 'Postcard PNG', share: 'Share postcard', note: 'A note on the glass', status: 'Choose a weather, then shake gently.', scene: 'Mood bottle' }
    : { skip: '跳到心情天气瓶', moods: '瓶里的天气', sunny: '晴', cloudy: '多云', rainy: '小雨', storm: '雷雨', snow: '初雪', shake: '摇一摇瓶子', png: '明信片 PNG', share: '分享明信片', note: '瓶身备注', status: '选一种天气，然后轻轻摇一摇。', scene: '心情天气瓶' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '☁', '奇趣实验室 · 心情天气瓶', 'Curio Lab · Mood Weather Bottle')}
<div class="sf-grid">
  <section class="sf-panel">
    <p class="sf-title">${escapeHtml(S.moods)}</p>
    <div class="sf-chips" id="moodChips" role="group" aria-label="${escapeHtml(S.moods)}">
      <button class="sf-chip" type="button" data-mood="sunny">☀ ${escapeHtml(S.sunny)}</button>
      <button class="sf-chip" type="button" data-mood="cloudy">☁ ${escapeHtml(S.cloudy)}</button>
      <button class="sf-chip" type="button" data-mood="rainy">☂ ${escapeHtml(S.rainy)}</button>
      <button class="sf-chip" type="button" data-mood="storm">ϟ ${escapeHtml(S.storm)}</button>
      <button class="sf-chip" type="button" data-mood="snow">❄ ${escapeHtml(S.snow)}</button>
    </div>
    <label class="sf-label"><span>✎ ${escapeHtml(S.note)}</span><textarea id="noteInput" class="sf-area" maxlength="180"></textarea></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◌ ${escapeHtml(S.shake)}</button>
    <div class="sf-row">
      <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
      <button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button>
    </div>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="shakeBadge">0</span></div>
    <canvas id="bottleCanvas" class="sf-canvas" style="aspect-ratio:4/5" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-chips .sf-chip{flex:1 1 86px;justify-content:center;text-align:center}`;
  const script = `
var mood=String(OPT.mood||'cloudy');if(['sunny','cloudy','rainy','storm','snow'].indexOf(mood)<0)mood='cloudy';
var intensity=Number(OPT.intensity)||55;
var noteEl=$('#noteInput');noteEl.value=String(OPT.note||'');
var shared=readShare();if(shared){if(shared.mood)mood=shared.mood;if(shared.note)noteEl.value=String(shared.note).slice(0,180);}
var particles=[],shakes=storeGet('shakes',0),seedR=rng(String(OPT.seed||'bottle')+String(shakes));
function buildParticles(){particles=[];var count=Math.round(10+intensity*0.45);for(var i=0;i<count;i++){particles.push({x:seedR(),y:seedR(),vx:(seedR()-.5)*0.02,vy:(seedR()-.5)*0.02,s:0.5+seedR()*1.5});}}
buildParticles();
function draw(t){var cv=$('#bottleCanvas'),g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bgcol={sunny:'#7dd3fc',cloudy:'#94a3b8',rainy:'#60a5fa',storm:'#475569',snow:'#c4b5fd'}[mood]||'#94a3b8';var grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#0b1220');grad.addColorStop(1,bgcol);c.fillStyle=grad;c.fillRect(0,0,w,h);
var bx=w*0.24,by=h*0.16,bw=w*0.52,bh=h*0.66;c.fillStyle='rgba(255,255,255,.08)';c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=3;c.beginPath();c.roundRect(bx,by,bw,bh,28);c.fill();c.stroke();c.fillStyle='rgba(255,255,255,.14)';c.fillRect(bx+bw*0.3,by-h*0.09,bw*0.4,h*0.1);c.strokeRect(bx+bw*0.3,by-h*0.09,bw*0.4,h*0.1);c.fillStyle='rgba(255,255,255,.25)';c.beginPath();c.roundRect(bx+bw*0.16,by+bh*0.12,bw*0.12,bh*0.46,10);c.fill();
for(var i=0;i<particles.length;i++){var p=particles[i];p.x+=(p.vx+Math.sin(t*0.001+i)*0.0006);p.y+=(p.vy+0.002)*(mood==='rainy'||mood==='storm'?1.9:mood==='snow'?0.7:0.5);if(p.x<0.08||p.x>0.92)p.vx*=-1;if(p.y>0.92){p.y=0.12;p.x=0.12+seedR()*0.76;}if(p.x<0.08)p.x=0.08;if(p.x>0.92)p.x=0.92;
var px=bx+bw*p.x,py=by+bh*p.y;c.globalAlpha=0.55+0.25*Math.sin(i);if(mood==='sunny'){c.fillStyle='#fde047';c.beginPath();c.arc(px,py,p.s*2.2,0,Math.PI*2);c.fill();}else if(mood==='snow'){c.fillStyle='#fff';c.beginPath();c.arc(px,py,p.s*1.8,0,Math.PI*2);c.fill();}else if(mood==='rainy'||mood==='storm'){c.strokeStyle=mood==='storm'?'#e2e8f0':'#dbeafe';c.lineWidth=1.7;c.beginPath();c.moveTo(px,py);c.lineTo(px-3,py+9);c.stroke();}else{c.fillStyle='rgba(255,255,255,.78)';c.beginPath();c.ellipse(px,py,p.s*5,p.s*2.4,0,0,Math.PI*2);c.fill();}}
c.globalAlpha=1;if(mood==='storm'&&Math.sin(t*0.012)>0.94){c.fillStyle='rgba(255,255,255,.75)';c.fillRect(0,0,w,h);}c.fillStyle='#fff';c.font='700 14px sans-serif';c.textAlign='center';var lines=String(noteEl.value||'').match(/.{1,14}/g)||[''];lines.slice(0,3).forEach(function(ln,i){c.fillText(ln,w/2,by+bh+26+i*18);});c.textAlign='left';}
function loop(t){draw(t);requestAnimationFrame(loop);}
function refreshChips(){$$('.sf-chip',$('#moodChips')).forEach(function(b){b.setAttribute('aria-pressed',b.dataset.mood===mood?'true':'false');});$('#shakeBadge').textContent=String(shakes);}
$$('.sf-chip',$('#moodChips')).forEach(function(b){b.addEventListener('click',function(){mood=b.dataset.mood;refreshChips();storeSet('mood',mood);status(EN?'Weather changed to '+mood:'瓶里换成了「'+this.textContent.trim()+'」');});});
noteEl.addEventListener('input',function(){storeSet('note',noteEl.value);});
on($('#primaryBtn'),'click',function(){shakes++;seedR=rng(mood+String(shakes));for(var i=0;i<particles.length;i++){particles[i].vx=(seedR()-.5)*0.1;particles[i].vy=(seedR()-.5)*0.1;}playNoise(0.16,0.08);storeSet('shakes',shakes);refreshChips();status(EN?'Bottle shaken · '+shakes+' times':'瓶子晃了晃 · 第 '+shakes+' 次');});
on($('[data-export="png"]'),'click',function(){savePng($('#bottleCanvas'),'mood-weather.png');toast(EN?'Postcard PNG saved':'明信片已保存');});
on($('[data-share]'),'click',function(){shareLink({mood:mood,note:noteEl.value.slice(0,80)});});
refreshChips();requestAnimationFrame(loop);
markReady(function(){return {mood:mood,shakes:shakes,intensity:intensity,noteLength:noteEl.value.length};});
`;
  return renderCurio(input, { slug: 'mood-weather', css, body, script });
}
