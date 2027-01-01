import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderPaperTheater(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to paper theater', scene: 'Stage', play: 'Play 6s scene', webm: 'Record WebM (6s)', png: 'Poster PNG', json: 'Scene JSON', load: 'Load scene JSON', hint: 'Drag the three paper actors on stage. Press Play to see the six-second scene.', status: 'Curtain up. Move a paper actor, then press Play.', title: 'Play title' }
    : { skip: '跳到纸片剧场', scene: '舞台', play: '试演 6 秒', webm: '录制 WebM（6 秒）', png: '海报 PNG', json: '场景 JSON', load: '载入场景 JSON', hint: '直接在舞台上拖动三张纸片角色；按「试演」看六秒钟的一出小戏。', status: '幕布升起。挪动纸片角色，然后按试演。', title: '剧目' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '⌂', '奇趣实验室 · 纸片剧场', 'Curio Lab · Paper Theater')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.title)}</span><input id="playTitle" class="sf-input" maxlength="32" type="text"></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">▶ ${escapeHtml(S.play)}</button>
    <div class="sf-row">
      <button class="sf-btn" type="button" data-export="webm">● ${escapeHtml(S.webm)}</button>
      <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
      <button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button>
    </div>
    <label class="sf-label"><span>${escapeHtml(S.load)}</span><input id="importJson" type="file" accept=".json,application/json" data-import="json" class="sf-input"></label>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="takeBadge">take 0</span></div>
    <canvas id="stageCanvas" class="sf-canvas" style="aspect-ratio:16/9" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-canvas{cursor:grab}`;
  const script = `
var titleEl=$('#playTitle');titleEl.value=String(OPT.playTitle||'Paper Moon');
var paper=String(OPT.paperTone||'#f4d8a8');var curtainCol={crimson:'#7f1d1d',midnight:'#1e3a5f',moss:'#14532d'}[String(OPT.curtain)]||'#7f1d1d';
var actors=[{x:0.25,y:0.68,r:-0.1,shape:0,label:'☾'},{x:0.5,y:0.56,r:0.06,shape:1,label:'✿'},{x:0.74,y:0.7,r:-0.04,shape:2,label:'⌂'}];
var shared=readShare();if(shared&&Array.isArray(shared.actors))actors=shared.actors;
var takes=storeGet('takes',0),plays=0,playing=0,playStart=0,playingState=false,drag=-1;
function drawScene(t){var cv=$('#stageCanvas'),g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);c.fillStyle='#0b1020';c.fillRect(0,0,w,h);
var cur=curtainCol;c.fillStyle=cur;c.fillRect(0,0,w*0.13,h);c.fillRect(w*0.87,0,w*0.13,h);c.fillStyle='rgba(0,0,0,.22)';for(var k=0;k<4;k++){c.fillRect(w*0.13-k*3,0,3,h);c.fillRect(w*0.87+k*3,0,3,h);}
c.fillStyle='#1e293b';c.fillRect(0,h*0.78,w,h*0.22);c.fillStyle='rgba(255,255,255,.05)';for(var q=0;q<8;q++)c.fillRect(w*q/8,h*0.78,1,h*0.22);
c.fillStyle='#fef3c7';c.globalAlpha=0.25;c.beginPath();c.arc(w*0.72,h*0.2,h*0.09,0,Math.PI*2);c.fill();c.globalAlpha=1;
for(var i=0;i<actors.length;i++){var a=actors[i],px=a.x*w,py=a.y*h;var off=playingState?Math.sin(t*0.003+i*2)*w*0.07:0;px+=off;c.save();c.translate(px,py);c.rotate(a.r+Math.sin(t*0.002+i)*0.04);var s=h*0.14;c.fillStyle=paper;c.strokeStyle='rgba(0,0,0,.35)';c.lineWidth=2;c.beginPath();if(a.shape===0){c.moveTo(0,-s);c.lineTo(s*0.85,0);c.lineTo(s*0.5,s*0.9);c.lineTo(-s*0.5,s*0.9);c.lineTo(-s*0.85,0);c.closePath();}else if(a.shape===1){for(var p=0;p<8;p++){var an=p*Math.PI/4;var rr=p%2?s*0.42:s*0.85;c.lineTo(Math.cos(an)*rr,Math.sin(an)*rr);}c.closePath();}else{c.rect(-s*0.6,-s*0.6,s*1.2,s*1.2);}c.fill();c.stroke();c.fillStyle='#111827';c.font='700 '+Math.round(s*0.55)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(a.label||'?',0,0);c.restore();}
c.fillStyle='#fff';c.font='700 13px sans-serif';c.textAlign='left';c.fillText(String(titleEl.value||'')+' · '+(t%6000/1000).toFixed(1)+'s',12,h-12);}
function loop(t){if(!playStart)playStart=t;if(playingState&&t-playStart>=6000){playingState=false;takes++;storeSet('takes',takes);$('#takeBadge').textContent='take '+takes;status(EN?'Scene played · take '+takes:'试演完成 · 第 '+takes+' 条');}drawScene(playingState?t-playStart:0);requestAnimationFrame(loop);}
function actorAt(x,y){var cv=$('#stageCanvas'),r=cv.getBoundingClientRect();var fx=(x-r.left)/r.width,fy=(y-r.top)/r.height;for(var i=actors.length-1;i>=0;i--){var a=actors[i];if(Math.hypot(fx-a.x,fy-a.y)<0.18)return i;}return -1;}
function pointerPos(e){return {x:(e.touches?e.touches[0].clientX:e.clientX),y:(e.touches?e.touches[0].clientY:e.clientY)};}
var cvEl=$('#stageCanvas');
cvEl.addEventListener('pointerdown',function(e){var p=pointerPos(e);drag=actorAt(p.x,p.y);if(drag>=0){cvEl.setPointerCapture&&cvEl.setPointerCapture(e.pointerId);cvEl.style.cursor='grabbing';}});
cvEl.addEventListener('pointermove',function(e){if(drag<0)return;var p=pointerPos(e),r=cvEl.getBoundingClientRect();actors[drag].x=clamp((p.x-r.left)/r.width,0.14,0.86);actors[drag].y=clamp((p.y-r.top)/r.height,0.24,0.78);});
cvEl.addEventListener('pointerup',function(){if(drag>=0){drag=-1;cvEl.style.cursor='grab';storeSet('actors',actors);status(EN?'Actor moved — save or record when ready':'纸片角色已挪动，可以保存或录制');}});
on($('#primaryBtn'),'click',function(){playingState=true;playStart=0;plays++;storeSet('plays',plays);playTone(523,0.18,'triangle',0.08);playTone(659,0.2,'triangle',0.07,0.16);status(EN?'Playing a 6-second paper scene…':'正在试演 6 秒纸偶戏……');});
function exportJson(){saveJson({schemaVersion:1,title:String(titleEl.value||''),duration:6,actors:actors,paper:paper,curtain:String(OPT.curtain||'crimson')},'paper-theater-scene.json');}
function exportPoster(){var cv=$('#stageCanvas');savePng(cv,'paper-theater-poster.png');}
on($('[data-export="png"]'),'click',exportPoster);
on($('[data-export="json"]'),'click',exportJson);
on($('[data-export="webm"]'),'click',function(){var cv=$('#stageCanvas');status(EN?'Recording 6 seconds…':'正在录制 6 秒……');saveWebm(cv,6000,function(p){playingState=true;drawScene(p*6000);},'paper-theater.webm',function(){playingState=false;drawScene(0);savePng(cv,'paper-theater-keyframe-1.png');drawScene(3000);savePng(cv,'paper-theater-keyframe-2.png');drawScene(6000);savePng(cv,'paper-theater-keyframe-3.png');exportJson();status(EN?'Recording unavailable — saved 3 keyframes + scene JSON':'当前浏览器不支持录制，已降级保存 3 张关键帧 + 场景 JSON');});});
readJsonFile($('#importJson'),function(data){if(data&&Array.isArray(data.actors)){actors=data.actors;if(data.title)titleEl.value=String(data.title).slice(0,32);storeSet('actors',actors);status(EN?'Scene imported from JSON':'场景 JSON 已载入');}});
titleEl.addEventListener('input',function(){status(EN?'Play title updated':'剧目名已更新');});
on($('[data-share]'),'click',function(){shareLink({actors:actors,title:titleEl.value});});
document.body.addEventListener('pointerup',function(){document.body.dataset.pulse=String(takes+1);});
requestAnimationFrame(loop);
markReady(function(){return {takes:takes,plays:plays,playing:playingState,actors:actors.map(function(a){return [Number(a.x.toFixed(4)),Number(a.y.toFixed(4))];}),title:titleEl.value};});
`;
  return renderCurio(input, { slug: 'paper-theater', css, body, script });
}
