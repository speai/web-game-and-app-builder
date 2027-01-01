import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderRubberBand(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to rubber band studio', riff: 'Pluck a riff', wav: 'Riff WAV', midi: 'Riff MIDI', hint: 'Click any rubber band to pluck it (Karplus-Strong physical model). Pluck a few bands, then record your riff.', status: 'Five rubber bands are strung. Tap one to hear it snap back.', scene: 'Rubber band instrument', bands: 'Bands', riffs: 'Riffs' }
    : { skip: '跳到橡皮筋琴房', riff: '拨一段 riff', wav: 'riff WAV', midi: 'riff MIDI', hint: '点击任意一根橡皮筋拨响它（Karplus-Strong 物理建模）；多拨几下，再录成一段 riff。', status: '五根橡皮筋已经绷好。点一根，听它弹回去。', scene: '橡皮筋琴房', bands: '皮筋', riffs: '已录' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '∿', '奇趣实验室 · 橡皮筋琴房', 'Curio Lab · Rubber Band Studio')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">∿ ${escapeHtml(S.riff)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="wav">♫ ${escapeHtml(S.wav)}</button><button class="sf-btn" type="button" data-export="midi">{} ${escapeHtml(S.midi)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="bandMetric">5</b><span>${escapeHtml(S.bands)}</span></div><div class="sf-metric"><b id="riffMetric">0</b><span>${escapeHtml(S.riffs)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="noteBadge">—</span></div>
    <canvas id="bandCanvas" class="sf-canvas" style="aspect-ratio:4/3;cursor:pointer" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var tunings={pentatonic:[60,62,64,67,69,72,74,76],major:[60,62,64,65,67,69,71,72],blues:[60,63,65,66,67,70,72,74]};
var scale=tunings[String(OPT.tuning)]||tunings.pentatonic;var bands=clamp(Math.round(Number(OPT.bands)||5),4,8);var tension=(Number(OPT.tension)||55)/100;
var midiNotes=scale.slice(0,bands);var recorded=storeGet('riff',[]);if(!Array.isArray(recorded))recorded=[];
var riffs=storeGet('riffs',0),plucks=0,vib=new Array(bands).fill(0),lastNote=0,cv=$('#bandCanvas');
function ks(freq,dur,sr){var n=Math.floor(dur*sr);var out=new Float32Array(n);var period=Math.max(2,Math.round(sr/freq));var buf=new Float32Array(period);for(var i=0;i<period;i++)buf[i]=Math.random()*2-1;var idx=0,decay=0.996-tension*0.002;for(var j=0;j<n;j++){var next=(idx+1)%period;var v=buf[idx];out[j]=v*Math.exp(-j/sr*3.2);buf[idx]=(buf[idx]+buf[next])*0.5*decay;idx=next;}return out;}
function playPluck(i){var f=noteFreq(midiNotes[i]);var c=ac();if(c){try{var data=ks(f,0.9,22050);var buf=c.createBuffer(1,data.length,22050);buf.copyToChannel(data,0);var src=c.createBufferSource();src.buffer=buf;var g=c.createGain();g.gain.value=0.6;src.connect(g);g.connect(c.destination);src.start();document.body.dataset.audio='1';}catch(e){playTone(f,0.6,'triangle',0.14);}}else{playTone(f,0.6,'triangle',0.14);}vib[i]=1;lastNote=midiNotes[i];$('#noteBadge').textContent=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][lastNote%12]+Math.floor(lastNote/12-1);recorded.push({pitch:lastNote,t:plucks*0.24,dur:0.22,vel:0.8});if(recorded.length>32)recorded.shift();plucks++;storeSet('riff',recorded);status(EN?'Band '+String.fromCharCode(65+i)+' plucks at '+f.toFixed(1)+' Hz':'第 '+(i+1)+' 根皮筋拨响，'+f.toFixed(1)+' Hz');draw();}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#3b1d1d');bg.addColorStop(1,'#130b1a');c.fillStyle=bg;c.fillRect(0,0,w,h);var x0=w*0.09,x1=w*0.91;c.fillStyle='#78350f';c.fillRect(x0-10,0,10,h);c.fillRect(x1,0,10,h);c.fillStyle='#fde68a';c.fillRect(x0-12,h*0.08,14,16);c.fillRect(x1-2,h*0.08,14,16);
var y0=h*0.17,gap=h*0.135;for(var i=0;i<bands;i++){var y=y0+i*gap;var amp=vib[i]*22*Math.sin(i*1.7+plucks);c.strokeStyle=['#fda4af','#fcd34d','#a7f3d0','#93c5fd','#c4b5fd','#fdba74','#f0abfc','#67e8f9'][i%8];c.lineWidth=4.5-i*0.25;c.beginPath();c.moveTo(x0,y);c.quadraticCurveTo(w/2,y+amp,x1,y);c.stroke();c.fillStyle='rgba(255,255,255,.7)';c.font='600 '+Math.round(w*0.028)+'px sans-serif';c.textAlign='left';c.fillText(String.fromCharCode(65+i)+' · '+['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][midiNotes[i]%12],x0+10,y-8);vib[i]*=0.9;}
c.fillStyle='rgba(255,255,255,.55)';c.font='11px sans-serif';c.fillText(EN?'Karplus-Strong rubber strings · click to pluck':'Karplus-Strong 物理建模橡皮筋 · 点击拨响',x0,h-15);$('#riffMetric').textContent=String(riffs);$('#bandMetric').textContent=String(bands);}
function recordRiff(){riffs++;var start=plucks;for(var k=0;k<4;k++){playPluck((k*2+riffs)%bands);}storeSet('riffs',riffs);storeSet('riff',recorded);status(EN?'A riff was plucked and kept · '+riffs+' total':'拨出了一段 riff，已记住 · 第 '+riffs+' 段');}
function renderWav(){var sr=22050,notes=recorded.slice(-16);if(!notes.length)notes=[{pitch:midiNotes[0],t:0,dur:0.4,vel:0.8},{pitch:midiNotes[2],t:0.3,dur:0.4,vel:0.8}];var total=0.9+notes[notes.length-1].t+0.5;var out=new Float32Array(Math.ceil(total*sr));notes.forEach(function(n){var f=noteFreq(n.pitch);var part=ks(f,0.9,sr);var st=Math.floor(n.t*sr);for(var i=0;i<part.length&&st+i<out.length;i++)out[st+i]+=part[i]*0.45;});for(var z=0;z<out.length;z++)out[z]=clamp(out[z],-1,1);return out;}
on($('#primaryBtn'),'click',recordRiff);
cv.addEventListener('click',function(e){var r=cv.getBoundingClientRect();var y=(e.clientY-r.top)/r.height;var idx=Math.round((y-0.17)/0.135);if(idx>=0&&idx<bands)playPluck(idx);else playPluck(0);});
on($('[data-export="wav"]'),'click',function(){saveWav(renderWav(),22050,'rubber-band-riff.wav');});
on($('[data-export="midi"]'),'click',function(){var notes=recorded.slice(-16);if(!notes.length)notes=[{pitch:midiNotes[0],t:0,dur:0.3,vel:0.8},{pitch:midiNotes[2],t:0.3,dur:0.3,vel:0.8}];saveMidi(notes,'rubber-band-riff.mid');});
var last=0;function loop(t){if(vib.some(function(v){return v>0.01;})){draw();}requestAnimationFrame(loop);}
draw();requestAnimationFrame(loop);
markReady(function(){return {riffs:riffs,plucks:plucks,recorded:recorded.length,lastNote:lastNote,bands:bands};});
`;
  return renderCurio(input, { slug: 'rubber-band', css, body, script });
}
