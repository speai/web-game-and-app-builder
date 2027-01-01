import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderSoundGarden(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to sound garden', panel: 'Garden tools', plant: 'Plant notes', hint: 'Tap plots to plant a note. Each tap grows the plant and plays its pitch.', grow: 'Grow & play', wav: 'Export WAV', png: 'Garden PNG', share: 'Seed link', status: 'A quiet garden waiting for its first note.', scene: 'Garden canvas' }
    : { skip: '跳到声音花园', panel: '花园工具', plant: '音符种子', hint: '点格子种下一枚音符；再点会让它长高并响一声。', grow: '生长并播放', wav: '导出 WAV', png: '花园 PNG', share: '种子链接', status: '一座安静的花园，等你种下第一个音。', scene: '花园画布' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '✿', '奇趣实验室 · 声音花园', 'Curio Lab · Sound Garden')}
<div class="sf-grid">
  <section class="sf-panel" aria-label="${escapeHtml(S.panel)}">
    <p class="sf-title">${escapeHtml(S.plant)}</p>
    <div id="gardenGrid" class="garden-grid" role="group" aria-label="${escapeHtml(S.plant)}"></div>
    <div class="sf-row"><button id="primaryBtn" class="sf-btn primary" type="button">✦ ${escapeHtml(S.grow)}</button></div>
    <div class="sf-row">
      <button class="sf-btn" type="button" data-export="wav">♫ ${escapeHtml(S.wav)}</button>
      <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
      <button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button>
    </div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="counter">0 / 0</span></div>
    <canvas id="gardenCanvas" class="sf-canvas" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.garden-grid{display:grid;grid-template-columns:repeat(var(--n,5),minmax(0,1fr));gap:6px}
.gcell{aspect-ratio:1;border-radius:14px;border:1px solid var(--line);background:linear-gradient(160deg,color-mix(in srgb,var(--brand) 8%,var(--surface2)),var(--surface2));display:grid;place-items:center;font-size:clamp(16px,2.6vw,24px);transition:transform .16s,background .16s}
.gcell:hover{border-color:var(--brand)}.gcell[data-lv="1"]{background:color-mix(in srgb,var(--brand) 15%,var(--surface2))}.gcell[data-lv="2"]{background:color-mix(in srgb,var(--brand) 28%,var(--surface2))}.gcell[data-lv="3"]{background:color-mix(in srgb,var(--brand) 44%,var(--surface2));box-shadow:inset 0 0 0 1px var(--brand)}`;
  const script = `
var N=Math.max(4,Math.min(7,Math.round(OPT.gridSize||5)));
var GRID_ROOT=$('#gardenGrid');GRID_ROOT.style.setProperty('--n',N);
var cells=storeGet('cells',null);
if(!Array.isArray(cells)||cells.length!==N*N)cells=new Array(N*N).fill(0);
var seed=String(OPT.scale||'pentatonic')+'|'+String(OPT.seed||'moon');
var shared=readShare();if(shared&&Array.isArray(shared.cells)&&shared.cells.length===N*N)cells=shared.cells;
var SCALES={pentatonic:[60,62,64,67,69,72,74,76],major:[60,62,64,65,67,69,71,72],minor:[60,62,63,65,67,68,70,72]};
var scale=SCALES[String(OPT.scale)]||SCALES.pentatonic;
var palette=['#7dd3fc','#86efac','#fde68a','#f9a8d4','#c4b5fd','#fdba74'];
var growCount=0,playCount=0;
var cv=$('#gardenCanvas');
function makeBtns(){GRID_ROOT.innerHTML='';for(var i=0;i<N*N;i++){var b=document.createElement('button');b.type='button';b.className='gcell';b.dataset.i=i;b.setAttribute('aria-label','plot '+(i+1));b.addEventListener('click',function(){var k=Number(this.dataset.i);cells[k]=cells[k]>=3?0:cells[k]+1;if(cells[k])playTone(noteFreq(scale[cells[k]%scale.length]),0.28,'triangle',0.16);storeSet('cells',cells);paint();status(EN?'Planted plot '+(k+1)+' · level '+cells[k]:'第 '+(k+1)+' 格 · 生长等级 '+cells[k]);});GRID_ROOT.appendChild(b);}}
function paint(){var bs=$$('.gcell',GRID_ROOT);for(var i=0;i<bs.length;i++){var lv=cells[i];bs[i].dataset.lv=lv;bs[i].textContent=lv?['','🌱','🌿','✿'][lv]:'·';}var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);c.fillStyle=String(OPT.bg||'#101a2c');c.fillRect(0,0,w,h);var gx=w/N,gy=h/N;for(var r=0;r<N;r++){for(var q=0;q<N;q++){var idx=r*N+q,xx=q*gx+gx/2,yy=r*gy+gy/2;c.strokeStyle='rgba(255,255,255,.07)';c.strokeRect(q*gx,r*gy,gx,gy);var lv=cells[idx];if(!lv)continue;var col=palette[(r*N+q)%palette.length];c.strokeStyle='#65a30d';c.lineWidth=Math.max(2,gx*0.05);c.beginPath();c.moveTo(xx,yy+gy*0.3);c.lineTo(xx,yy+gy*0.2-lv*gy*0.18);c.stroke();var pr=Math.max(4,gx*(0.06+lv*0.04)),cy=yy+gy*0.2-lv*gy*0.2;for(var p=0;p<5;p++){var a=-Math.PI/2+p*Math.PI*2/5;c.fillStyle=col;c.beginPath();c.arc(xx+Math.cos(a)*pr,cy+Math.sin(a)*pr,pr*0.72,0,Math.PI*2);c.fill();}c.fillStyle='#fef08a';c.beginPath();c.arc(xx,cy,pr*0.6,0,Math.PI*2);c.fill();}}
var planted=cells.filter(Boolean).length;var cEl=$('#counter');if(cEl)cEl.textContent=planted+' / '+(N*N);}
function grow(){growCount++;var any=false;for(var i=0;i<cells.length;i++){if(cells[i]){cells[i]=cells[i]>=3?1:cells[i]+1;any=true;}}if(!any){for(var j=0;j<Math.min(5,cells.length);j++)cells[(j*3+1)%cells.length]=1;}storeSet('cells',cells);paint();var notes=[];for(var k=0;k<cells.length;k++)if(cells[k])notes.push(scale[(k+cells[k])%scale.length]);for(var n=0;n<Math.min(8,notes.length);n++)playTone(noteFreq(notes[n]),0.24,'sine',0.14,n*0.13);playCount++;status(EN?'Garden grew and played '+Math.min(8,notes.length)+' notes':'花园长高了一轮，奏响 '+Math.min(8,notes.length)+' 个音');}
function buildLoop(){var bpm=Number(OPT.tempo)||96;var beat=60/bpm;var bars=8,beatsPerBar=4;var sr=22050;var total=Math.floor(bars*beatsPerBar*beat*sr);var out=new Float32Array(total);var notes=[];for(var i=0;i<cells.length;i++)if(cells[i])notes.push({m:scale[(i+cells[i])%scale.length],lv:cells[i]});if(!notes.length)notes=[{m:60,lv:2},{m:64,lv:2},{m:67,lv:3},{m:72,lv:1}];var step=beat*0.5;var count=Math.floor(total/sr/step);for(var s=0;s<count;s++){var n=notes[s%notes.length];var f=noteFreq(n.m);var st=Math.floor(s*step*sr);var len=Math.floor(step*sr*1.5);for(var j=0;j<len&&st+j<total;j++){var t=j/sr;var env=Math.exp(-t*4.2)*(0.55+0.12*n.lv);out[st+j]+=Math.sin(2*Math.PI*f*t)*env*0.42+Math.sin(2*Math.PI*f*2*t)*env*0.09;}}var mx=0;for(var z=0;z<total;z++)if(Math.abs(out[z])>mx)mx=Math.abs(out[z]);if(mx>0.92)for(var z2=0;z2<total;z2++)out[z2]*=0.92/mx;return out;}
makeBtns();paint();
on($('#primaryBtn'),'click',grow);
on($('[data-export="png"]'),'click',function(){savePng(cv,'sound-garden.png');toast(EN?'Garden PNG saved':'花园图已保存');});
on($('[data-export="wav"]'),'click',function(){var bpm=Number(OPT.tempo)||96;var buf=buildLoop();saveWav(buf,22050,'sound-garden.wav');status(EN?'8-bar loop rendered at '+bpm+' BPM':'8 小节循环已合成（'+bpm+' BPM）');});
on($('[data-share]'),'click',function(){shareLink({cells:cells,n:N});});
window.addEventListener('resize',paint);
window.__sfApp={ready:true,slug:'sound-garden',lang:LANG,options:OPT,snapshot:function(){return {growCount:growCount,playCount:playCount,planted:cells.filter(Boolean).length,levels:cells.join('')};}};
markReady(function(){return {growCount:growCount,playCount:playCount,planted:cells.filter(Boolean).length,levels:cells.join('')};});
`;
  return renderCurio(input, { slug: 'sound-garden', css, body, script });
}
