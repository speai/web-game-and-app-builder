import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderBeatBlocks(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to beat blocks', play: 'Play & loop one bar', wav: 'Loop WAV', hint: 'Tap cells to toggle kick, snare, hat and clap on a 16-step grid. Press play to hear one bar, then export the loop as WAV.', status: 'A 16-step pattern is loaded. Tap steps to edit, then press play.', scene: 'Step sequencer', kick: 'Kick', snare: 'Snare', hat: 'Hat', clap: 'Clap', plays: 'plays', steps: 'active steps', tempo: 'Tempo', kit: 'Kit', swing: 'Swing' }
    : { skip: '跳到节拍积木', play: '播放并循环一小节', wav: '循环 WAV', hint: '在 16 步网格里点亮底鼓、军鼓、踩镲和拍手；按播放听一小节，还能把循环导出成 WAV。', status: '16 步节奏已经装好。点格子修改，再按播放。', scene: '步进音序器', kick: '底鼓', snare: '军鼓', hat: '踩镲', clap: '拍手', plays: '次播放', steps: '个激活步', tempo: '速度', kit: '鼓组', swing: '摇摆' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▦', '奇趣实验室 · 节拍积木', 'Curio Lab · Beat Blocks')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">▶ ${escapeHtml(S.play)}</button>
    <button class="sf-btn" type="button" data-export="wav">♫ ${escapeHtml(S.wav)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="playMetric">0</b><span>${escapeHtml(S.plays)}</span></div><div class="sf-metric"><b id="stepMetric">0</b><span>${escapeHtml(S.steps)}</span></div></div>
    <div class="seq" id="seqGrid" role="group" aria-label="${escapeHtml(S.scene)}"></div>
    <p class="sf-note">${escapeHtml(S.tempo)} <b id="bpmVal">104</b> · ${escapeHtml(S.kit)} <b id="kitVal">lofi</b> · ${escapeHtml(S.swing)} <b id="swingVal">10%</b></p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="barBadge">1 bar</span></div>
    <canvas id="beatCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.seq{display:grid;grid-template-columns:repeat(16,1fr);gap:4px;margin-top:4px}
.seq button{height:30px;border-radius:7px;border:1px solid var(--line);background:var(--surface2);padding:0;cursor:pointer}
.seq button.on{background:var(--brand);border-color:var(--brand);box-shadow:0 0 0 2px rgba(255,255,255,.15) inset}
.seq button.beat{outline:1px dashed rgba(255,255,255,.18);outline-offset:1px}
.seq button.playing{filter:brightness(1.5);transform:scale(1.05)}`;
  const script = `
var bpm=clamp(Math.round(Number(OPT.bpm)||104),70,150);var kit=String(OPT.kit||'lofi');if(['lofi','electro','toy'].indexOf(kit)<0)kit='lofi';var swing=clamp(Math.round(Number(OPT.swing)||10),0,40)/100;
var TRACKS=['kick','snare','hat','clap'];var PRESETS={lofi:['1000001000001000','0000100000001000','1010101010101010','0000000000100000'],electro:['1000100010001000','0000100000001000','0010001000100010','0000000010000000'],toy:['1000000010000000','0000000000000000','0101010101010101','0000000000000100']};
var saved=storeGet('pattern',null);var pattern=(saved&&saved.rows&&saved.rows.length===4)?saved.rows.map(function(r){return String(r).padEnd(16,'0').slice(0,16);}):PRESETS[kit].slice();
var plays=storeGet('plays',0),timers=[],activeRow=-1,cv=$('#beatCanvas');
function countActive(){var n=0;pattern.forEach(function(row){for(var i=0;i<16;i++)if(row[i]==='1')n++;});return n;}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#111827');bg.addColorStop(1,'#0b1120');c.fillStyle=bg;c.fillRect(0,0,w,h);var cols={'#f472b6':'#f472b6'};var colors={kick:'#38bdf8',snare:'#f472b6',hat:'#fde047',clap:'#4ade80'};var padL=w*0.14,padT=h*0.15,padR=w*0.04,padB=h*0.1;var cw=(w-padL-padR)/16,rh=(h-padT-padB)/4;
c.font='700 '+Math.round(Math.min(13,w*0.028))+'px sans-serif';c.textAlign='left';for(var t=0;t<4;t++){var name=TRACKS[t];c.fillStyle=colors[name];c.fillText(EN?({kick:'KICK',snare:'SNARE',hat:'HAT',clap:'CLAP'})[name]:({kick:'底鼓',snare:'军鼓',hat:'踩镲',clap:'拍手'})[name],w*0.03,padT+t*rh+rh*0.55);for(var s=0;s<16;s++){var on=pattern[t][s]==='1';var x=padL+s*cw+2,y=padT+t*rh+4;c.fillStyle=on?colors[name]:(s%4===0?'rgba(255,255,255,.10)':'rgba(255,255,255,.045)');c.beginPath();c.roundRect(x,y,cw-4,rh-8,6);c.fill();if(activeRow===s&&plays>0){c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=2;c.stroke();}}}
for(var b=0;b<16;b+=4){c.fillStyle='rgba(255,255,255,.4)';c.font='600 10px sans-serif';c.textAlign='center';c.fillText(String(b/4+1),padL+b*cw+cw*2,h*0.1);}
c.fillStyle='rgba(255,255,255,.55)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText(bpm+' BPM · '+kit+' · '+(EN?'swing ':'摇摆 ')+Math.round(swing*100)+'% · '+(EN?'active steps ':'激活步 ')+countActive(),w*0.04,h-14);$('#playMetric').textContent=String(plays);$('#stepMetric').textContent=String(countActive());$('#bpmVal').textContent=String(bpm);$('#kitVal').textContent=kit;$('#swingVal').textContent=Math.round(swing*100)+'%';}
function buildSeq(){var box=$('#seqGrid');box.innerHTML='';TRACKS.forEach(function(name,t){for(var s=0;s<16;s++){var b=document.createElement('button');b.type='button';b.className='cell'+(pattern[t][s]==='1'?' on':'')+(s%4===0?' beat':'');b.dataset.t=String(t);b.dataset.s=String(s);b.setAttribute('aria-label',name+' step '+(s+1));b.setAttribute('aria-pressed',pattern[t][s]==='1'?'true':'false');b.addEventListener('click',function(){var tt=Number(b.dataset.t),ss=Number(b.dataset.s);var row=pattern[tt];pattern[tt]=row.slice(0,ss)+(row[ss]==='1'?'0':'1')+row.slice(ss+1);storeSet('pattern',{rows:pattern});buildSeq();draw();status(EN?'Step '+(ss+1)+' '+(pattern[tt][ss]==='1'?'on':'off')+' · '+name:'第 '+(ss+1)+' 步 '+(pattern[tt][ss]==='1'?'点亮':'熄灭')+' · '+name);});box.appendChild(b);}});}
function voices(step){var t=step;if(pattern[0][t]==='1'){if(kit==='toy'){playTone(330,0.09,'triangle',0.16);}else{playTone(kit==='electro'?120:95,0.16,'sine',0.3);}}
if(pattern[1][t]==='1'){if(kit==='toy')playTone(880,0.05,'square',0.06);else playNoise(0.12,0.14);}
if(pattern[2][t]==='1'){playNoise(0.035,kit==='electro'?0.08:0.06);}
if(pattern[3][t]==='1'){playNoise(0.09,0.12);setTimeout(function(){playNoise(0.07,0.09);},70);}}
function playBar(){plays++;storeSet('plays',plays);clearTimers();var stepMs=60000/bpm/4;var total=0;for(var s=0;s<16;s++){var delay=Math.round(total*1000);(function(ss){timers.push(setTimeout(function(){activeRow=ss;var cells=$$('.cell');cells.forEach(function(el){if(el.dataset.s===String(ss))el.classList.add('playing');else el.classList.remove('playing');});voices(ss);draw();},delay));})(s);total+=stepMs*(s%2===1?(1-swing):(1+swing*0.35));}
timers.push(setTimeout(function(){activeRow=-1;$$('.cell').forEach(function(el){el.classList.remove('playing');});draw();},Math.round(total*1000)));draw();status(EN?'Playing one bar · '+bpm+' BPM · step '+(plays%16):'正在播放一小节 · '+bpm+' BPM · 第 '+plays+' 次');}
function clearTimers(){timers.forEach(function(t){clearTimeout(t);});timers=[];}
function renderWav(){var sr=22050;var step=60/bpm/4;var bars=2;var total=bars*16*step+0.4;var out=new Float32Array(Math.ceil(total*sr));var r=rng('beat'+kit+bpm);function addKick(st,gain){var f0=kit==='electro'?150:110,f1=kit==='toy'?260:45,len=0.2;for(var i=0;i<len*sr;i++){var t=i/sr;var f=f1+(f0-f1)*Math.exp(-t*30);var env=Math.exp(-t*14);if(st+i<out.length)out[st+i]+=Math.sin(2*Math.PI*f*t)*env*gain;}}
function addNoise(st,len,decay,gain){for(var i=0;i<len*sr;i++){if(st+i<out.length)out[st+i]+=(r()*2-1)*Math.exp(-i/sr*decay)*gain;}}
for(var bar=0;bar<bars;bar++){var base=bar*16*step;for(var s=0;s<16;s++){var st=Math.floor((base+s*step+(s%2?swing*step*0.5:0))*sr);if(pattern[0][s]==='1')addKick(st,0.55);if(pattern[1][s]==='1')addNoise(st,0.14,22,0.32);if(pattern[2][s]==='1')addNoise(st,0.04,70,0.16);if(pattern[3][s]==='1'){addNoise(st,0.06,35,0.22);addNoise(st+Math.floor(0.045*sr),0.05,35,0.16);}}}for(var z=0;z<out.length;z++)out[z]=clamp(out[z],-0.98,0.98);return out;}
on($('#primaryBtn'),'click',playBar);
on($('[data-export="wav"]'),'click',function(){saveWav(renderWav(),22050,'beat-blocks-loop.wav');});
buildSeq();draw();
markReady(function(){return {plays:plays,bpm:bpm,kit:kit,swing:swing,active:countActive(),pattern:pattern.join('/')};});
`;
  return renderCurio(input, { slug: 'beat-blocks', css, body, script });
}
