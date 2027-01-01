import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderBreathConductor(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to breath conductor', start: 'Start a breathing phrase', stop: 'Pause', png: 'Breath score PNG', hint: 'Follow the orb: expand on inhale, hold, contract on exhale. A soft tone marks each turn.', status: 'Ready when you are. One breath at a time.', scene: 'Breath orb', patterns: { inhale: 'Inhale', hold: 'Hold', exhale: 'Exhale', rest: 'Rest', idle: 'Ready' } }
    : { skip: '跳到呼吸指挥家', start: '开始一轮呼吸', stop: '暂停', png: '呼吸谱卡 PNG', hint: '跟着圆环：放大时吸气，停住时屏息，缩小时呼气；每次换相会有一声轻声提示。', status: '准备好了就开始，一次只数一口气。', scene: '呼吸圆环', patterns: { inhale: '吸气', hold: '屏息', exhale: '呼气', rest: '停留', idle: '就绪' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '◯', '奇趣实验室 · 呼吸指挥家', 'Curio Lab · Breath Conductor')}
<div class="sf-grid">
  <section class="sf-panel">
    <div class="sf-row"><button id="primaryBtn" class="sf-btn primary" type="button">◯ ${escapeHtml(S.start)}</button><button id="stopBtn" class="sf-btn" type="button">${escapeHtml(S.stop)}</button></div>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="phaseMetric">—</b><span>${en ? 'Phase' : '阶段'}</span></div><div class="sf-metric"><b id="sessionMetric">0</b><span>${en ? 'Sessions' : '完成轮数'}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="patternBadge">4-7-8</span></div>
    <canvas id="breathCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var pat=String(OPT.pattern||'478');
var phases=pat==='box'?[['inhale',4],['hold',4],['exhale',4],['rest',4]]:pat==='custom'?[['inhale',Number(OPT.inhale)||4],['hold',2],['exhale',Number(OPT.exhale)||6],['rest',1]]:[['inhale',4],['hold',7],['exhale',8]];
var cycles=Math.max(2,Math.round(Number(OPT.cycles)||4));
var cycleIdx=0,phaseIdx=0,phaseStart=0,running=false,sessions=storeGet('sessions',0),displaySessions=sessions;
var labels={inhale:'吸气',hold:'屏息',exhale:'呼气',rest:'停留',idle:'就绪'};
var enLabels={inhale:'Inhale',hold:'Hold',exhale:'Exhale',rest:'Rest',idle:'Ready'};
function label(k){return (EN?enLabels:labels)[k]||k;}
$('#patternBadge').textContent=pat==='478'?'4-7-8':pat==='box'?'4-4-4-4':phases.map(function(p){return p[1];}).join('-');
$('#sessionMetric').textContent=String(displaySessions);
var cv=$('#breathCanvas');
function draw(now,override){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createRadialGradient(w/2,h/2,10,w/2,h/2,w*0.7);bg.addColorStop(0,'#0f2a2a');bg.addColorStop(1,'#061014');c.fillStyle=bg;c.fillRect(0,0,w,h);
var curPhase=phases[phaseIdx],p=0;if(running&&!override){var elapsed=(now-phaseStart)/1000;p=Math.min(1,elapsed/curPhase[1]);}else if(override!=null){p=override;}
var scale=0.72;if(curPhase[0]==='inhale')scale=0.58+0.36*p;else if(curPhase[0]==='exhale')scale=0.94-0.36*p;else if(curPhase[0]==='hold')scale=0.94;else scale=0.58;
var R=Math.min(w,h)*0.32*scale;c.strokeStyle='rgba(94,234,212,.22)';c.lineWidth=2;for(var k=0;k<3;k++){c.beginPath();c.arc(w/2,h/2,Math.min(w,h)*0.32*(0.58+k*0.18),0,6.28);c.stroke();}
var og=c.createRadialGradient(w/2-R*0.2,h/2-R*0.25,2,w/2,h/2,R);og.addColorStop(0,'#ccfbf1');og.addColorStop(0.55,'#5eead4');og.addColorStop(1,'#0f766e');c.fillStyle=og;c.beginPath();c.arc(w/2,h/2,R,0,6.28);c.fill();c.fillStyle='rgba(255,255,255,.86)';c.textAlign='center';c.font='800 '+Math.round(w*0.065)+'px sans-serif';c.fillText(label(running?curPhase[0]:'idle'),w/2,h/2+Math.round(w*0.022));
c.font='600 '+Math.round(w*0.036)+'px sans-serif';c.fillStyle='rgba(255,255,255,.68)';c.fillText(running?String(Math.max(0,Math.ceil(curPhase[1]-(now-phaseStart)/1000)))+'s':(EN?'press start':'按开始'),w/2,h/2+Math.round(w*0.08));
c.textAlign='left';c.fillStyle='rgba(255,255,255,.55)';c.font='12px sans-serif';c.fillText((EN?'cycle ':'第 ')+(Math.min(cycles,cycleIdx+1))+' / '+cycles,14,22);
for(var i=0;i<phases.length;i++){var bw=w*0.15,x=14+i*(bw+6),y=h-20;c.fillStyle=i===phaseIdx&&running?'#5eead4':'rgba(255,255,255,.16)';c.fillRect(x,y,bw,4);}}
function start(){running=true;cycleIdx=0;phaseIdx=0;phaseStart=performance.now();displaySessions++;storeSet('started',storeGet('started',0)+1);storeSet('pattern',pat);$('#phaseMetric').textContent=label(phases[0][0]);playTone(396,0.22,'sine',0.07);status(EN?'Follow the orb · inhale':'跟着圆环 · 吸气');}
function stop(){running=false;status(EN?'Paused — return when ready':'已暂停，准备好再回来');}
function loop(now){if(running){var cur=phases[phaseIdx];var elapsed=(now-phaseStart)/1000;if(elapsed>=cur[1]){phaseIdx++;phaseStart=now;playTone(phaseIdx>=phases.length?330:phaseIdx===1?440:phaseIdx===2?392:523,0.16,'sine',0.05);if(phaseIdx>=phases.length){phaseIdx=0;cycleIdx++;if(cycleIdx>=cycles){running=false;sessions++;storeSet('sessions',sessions);status(EN?'Breath phrase complete · '+sessions+' total':'这一组呼吸完成了 · 累计 '+sessions+' 轮');}else{status(EN?'Cycle '+(cycleIdx+1)+' of '+cycles:'第 '+(cycleIdx+1)+' / '+cycles+' 轮');}}else{status(EN?'Phase: '+label(phases[phaseIdx][0]):'现在：'+label(phases[phaseIdx][0]));}}$('#phaseMetric').textContent=label(phases[phaseIdx][0]);}draw(now);requestAnimationFrame(loop);}
function drawScore(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.fillStyle='#071e1b';c.fillRect(0,0,w,h);c.fillStyle='#ccfbf1';c.textAlign='center';c.font='800 '+Math.round(w*0.07)+'px sans-serif';c.fillText(EN?'BREATH SCORE':'呼吸谱卡',w/2,h*0.18);c.font='600 '+Math.round(w*0.042)+'px sans-serif';c.fillStyle='#5eead4';c.fillText(phases.map(function(p){return label(p[0])+' '+p[1]+'s';}).join(pat==='box'?' · ':' — ')+' × '+cycles,w/2,h*0.28);c.strokeStyle='#5eead4';c.lineWidth=3;c.beginPath();for(var i=0;i<=100;i++){var x=w*0.12+i/100*w*0.76;var y=h*0.55+Math.sin(i*0.17)*h*0.08;if(i===0)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();c.fillStyle='#99f6e4';c.font='600 '+Math.round(w*0.038)+'px sans-serif';c.fillText((EN?'Sessions completed: ':'已完成：')+sessions+' · '+(EN?'just a tiny pause, not medical advice':'只是一次小停顿，不构成医疗建议'),w/2,h*0.84);}
draw(0,0);
on($('#primaryBtn'),'click',start);on($('#stopBtn'),'click',stop);
on($('[data-export="png"]'),'click',function(){savePng(cv,'breath-conductor.png');});
requestAnimationFrame(loop);
markReady(function(){return {running:running,sessions:sessions,displaySessions:displaySessions,cycle:cycleIdx,phase:phases[phaseIdx][0]};});
`;
  return renderCurio(input, { slug: 'breath-conductor', css, body, script });
}
