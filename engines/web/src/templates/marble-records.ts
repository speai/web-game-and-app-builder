import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderMarbleRecords(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to marble records', release: 'Release three marbles', png: 'Still PNG', wav: 'Recording WAV', midi: 'Recording MIDI', json: 'Take JSON', hint: 'Click the board to drop a marble, or release three at once. Each chime it strikes is recorded; export the take as WAV or MIDI.', status: 'The wooden run is quiet. Release a marble and listen to the chimes.', scene: 'Marble chime run', notes: 'notes', takes: 'takes', noteLabel: 'Notes' }
    : { skip: '跳到弹珠唱片行', release: '释放三颗弹珠', png: '静帧 PNG', wav: '录制 WAV', midi: '录制 MIDI', json: '录音 JSON', hint: '点击轨道任意位置放一颗弹珠，或一次释放三颗；弹珠撞到的每根音条都会被记成音符，可导出 WAV 或 MIDI。', status: '木质弹珠轨道静悄悄。放一颗弹珠，听音条响起来。', scene: '弹珠音条轨道', notes: '个音符', takes: '次录制', noteLabel: '音符' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '●', '奇趣实验室 · 弹珠唱片行', 'Curio Lab · Marble Records')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">● ${escapeHtml(S.release)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="wav">♫ ${escapeHtml(S.wav)}</button><button class="sf-btn" type="button" data-export="midi">{} ${escapeHtml(S.midi)}</button></div>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="noteMetric">0</b><span>${escapeHtml(S.notes)}</span></div><div class="sf-metric"><b id="takeMetric">0</b><span>${escapeHtml(S.takes)}</span></div></div>
    <p class="sf-title" style="margin-top:4px">${escapeHtml(S.noteLabel)}</p><p id="noteList" class="sf-note" style="word-break:break-all"></p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="scaleBadge">pentatonic</span></div>
    <canvas id="marbleCanvas" class="sf-canvas" style="aspect-ratio:4/3;cursor:crosshair" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var SCALES={pentatonic:[60,62,64,67,69,72,74,76,79,81,84,86],major:[60,62,64,65,67,69,71,72,74,76,77,79],minor:[60,62,63,65,67,68,70,72,74,75,77,79]};
var scaleKey=String(OPT.scale||'pentatonic');var scale=SCALES[scaleKey]||SCALES.pentatonic;var bpm=clamp(Math.round(Number(OPT.bpm)||100),70,140);var releaseX=clamp(Number(OPT.releaseX)||50,15,85)/100;
var notes=storeGet('notes',[]);if(!Array.isArray(notes))notes=[];var takes=storeGet('takes',0);var marbles=[],startedAt=performance.now(),noteLog=notes.slice(-12);
var cv=$('#marbleCanvas');var W=0,H=0;var COLORS=['#f472b6','#facc15','#38bdf8','#4ade80','#c084fc','#fb923c'];
function spawn(xFrac,delay){var g=cv.getBoundingClientRect();marbles.push({x:xFrac,y:0.08,vy:0.12,color:COLORS[(Math.floor(xFrac*12)+marbles.length+takes)%COLORS.length],hit:false,delay:delay||0});}
function hitNote(m){var lane=clamp(Math.floor(m.x*12),0,11);var pitch=scale[lane];var t=(performance.now()-startedAt)/1000;notes.push({pitch:pitch,t:Math.round(t*100)/100,dur:0.32,vel:Math.round((0.65+Math.random()*0.3)*100)/100});playTone(noteFreq(pitch),0.34,'triangle',0.2);if(notes.length>48)notes.shift();noteLog=notes.slice(-12);storeSet('notes',notes);playTone(noteFreq(pitch),0.42,'sine',0.18);playTone(noteFreq(pitch+12),0.26,'triangle',0.06,0.01);status((EN?'Chime ':'音条 ')+lane+' · '+['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][pitch%12]);}
function renderNotes(){var el=$('#noteList');if(!el)return;el.textContent=noteLog.length?noteLog.map(function(n){return ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][n.pitch%12]+(Math.floor(n.pitch/12)-1);}).join(' · '):(EN?'No notes recorded yet.':'还没有录到音符。');$('#noteMetric').textContent=String(notes.length);$('#takeMetric').textContent=String(takes);$('#scaleBadge').textContent=scaleKey;}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;W=w;H=h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#fef3c7');bg.addColorStop(1,'#fcd34d');c.fillStyle=bg;c.fillRect(0,0,w,h);
c.fillStyle='#92400e';c.fillRect(w*0.05,h*0.05,w*0.9,h*0.035);c.fillRect(w*0.05,h*0.05,h*0.035,h*0.88);c.fillRect(w*0.915,h*0.05,h*0.035,h*0.88);c.fillStyle='#78350f';c.fillRect(w*0.05,h*0.9,w*0.9,h*0.04);
var barX=w*0.08,bw=(w*0.84)/12,barY=h*0.72;for(var lane=0;lane<12;lane++){var x=barX+lane*bw;var glow=noteLog.length&&noteLog[noteLog.length-1].pitch===scale[lane];c.fillStyle=glow?'#fff':'#0f172a';c.fillRect(x+bw*0.12,barY,bw*0.76,h*0.025);c.fillStyle=glow?COLORS[lane%COLORS.length]:'rgba(15,23,42,.82)';c.fillRect(x+bw*0.18,barY+h*0.035,bw*0.64,h*0.085);c.fillStyle='rgba(255,255,255,.75)';c.font='600 10px sans-serif';c.textAlign='center';c.fillText(['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][scale[lane]%12],x+bw/2,barY+h*0.09);}
var rxp=w*0.05+releaseX*w*0.9;c.fillStyle='rgba(120,53,15,.65)';c.beginPath();c.moveTo(rxp,h*0.095);c.lineTo(rxp-7,h*0.07);c.lineTo(rxp+7,h*0.07);c.closePath();c.fill();
marbles.forEach(function(m){c.fillStyle='rgba(0,0,0,.18)';c.beginPath();c.ellipse(m.x*w,h*0.89,w*0.035,w*0.012,0,0,6.28);c.fill();var r=w*0.028;var grd=c.createRadialGradient(m.x*w-r*0.3,m.y*h-r*0.3,r*0.1,m.x*w,m.y*h,r);grd.addColorStop(0,'#fff');grd.addColorStop(0.35,m.color);grd.addColorStop(1,'rgba(0,0,0,.35)');c.fillStyle=grd;c.beginPath();c.arc(m.x*w,m.y*h,r,0,6.28);c.fill();c.strokeStyle='rgba(255,255,255,.5)';c.lineWidth=1;c.stroke();if(m.hit){c.strokeStyle='rgba(255,255,255,'+(1-m.after*1.2)+')';c.lineWidth=2;c.beginPath();c.arc(m.x*w,barY,h*0.02+m.after*h*0.1,0,6.28);c.stroke();}});
c.fillStyle='rgba(120,53,15,.7)';c.font='700 12px sans-serif';c.textAlign='left';c.fillText(EN?'marble chime run · '+bpm+' BPM · scale '+scaleKey+' · click to drop':'弹珠音条轨道 · '+bpm+' BPM · 音阶 '+scaleKey+' · 点击落珠',w*0.08,h*0.03);}
var lastT=0;function tick(now){var dt=Math.min(0.05,(now-lastT)/1000||0.016);lastT=now;var barY=0.735;marbles.forEach(function(m){if(m.delay>0){m.delay-=dt;return;}m.vy+=1.6*dt;m.y+=m.vy*dt;if(!m.hit&&m.y>=barY){m.hit=true;m.vy=-0.42;m.after=0;hitNote(m);}if(m.hit){m.after+=dt*1.8;m.x+= (m.after<0.4?0:(m.x<0.5?-0.05:0.05))*dt;}if(m.y>1.05)m.dead=true;});marbles=marbles.filter(function(m){return !m.dead;});draw();renderNotes();requestAnimationFrame(tick);}
function release(lane){spawn(lane==null?releaseX:(0.12+lane*0.32),0);}
function releaseThree(){takes++;storeSet('takes',takes);playTone(noteFreq(scale[0]),0.09,'sine',0.08);spawn(0.2,0);spawn(0.5,0.12);spawn(0.8,0.24);status(EN?'Three marbles away — take #'+takes:'三颗弹珠出发——第 '+takes+' 次录制');}
cv.addEventListener('click',function(e){var r=cv.getBoundingClientRect();var x=clamp((e.clientX-r.left)/r.width,0.1,0.9);spawn(x,0);});
function renderWav(){var seq=notes.slice(-24);if(!seq.length)seq=[{pitch:scale[0],t:0,dur:0.4,vel:0.8},{pitch:scale[4],t:0.3,dur:0.4,vel:0.8}];var sr=22050;var t0=seq[0].t;var total=Math.max.apply(null,seq.map(function(n){return n.t-t0+n.dur;}))+0.6;var out=new Float32Array(Math.ceil(total*sr));seq.forEach(function(n){var f=noteFreq(n.pitch);var st=Math.floor((n.t-t0)*sr);var len=Math.floor(n.dur*sr*1.6);for(var i=0;i<len&&st+i<out.length;i++){var env=Math.exp(-i/len*4);var v=(Math.sin(2*Math.PI*f*i/sr)+0.35*Math.sin(4*Math.PI*f*i/sr))*env*(n.vel||0.8)*0.35;out[st+i]+=v;}});for(var z=0;z<out.length;z++)out[z]=clamp(out[z],-1,1);return out;}
on($('#primaryBtn'),'click',releaseThree);
on($('[data-export="wav"]'),'click',function(){saveWav(renderWav(),22050,'marble-records.wav');});
on($('[data-export="midi"]'),'click',function(){var seq=notes.slice(-24);if(!seq.length)seq=[{pitch:scale[0],t:0,dur:0.3,vel:0.8},{pitch:scale[4],t:0.3,dur:0.3,vel:0.8}];saveMidi(seq,'marble-records.mid');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'marble-records.png');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,scale:scaleKey,bpm:bpm,releaseX:releaseX,takes:takes,notes:notes.slice(-24)},'marble-records.json');});
renderNotes();draw();requestAnimationFrame(tick);
markReady(function(){return {takes:takes,notes:notes.length,last:notes.length?notes[notes.length-1].pitch:0,scale:scaleKey,bpm:bpm};});
`;
  return renderCurio(input, { slug: 'marble-records', css, body, script });
}
