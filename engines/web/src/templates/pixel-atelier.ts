import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderPixelAtelier(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to pixel atelier', stamp: 'Stamp a symmetric motif', png: 'PNG', svg: 'SVG', hint: 'Pick a palette chip, then click or drag on the grid to paint pixels. Toggle mirror strokes to paint in symmetry, or stamp a generated motif.', status: 'The grid is waiting. Pick a color and place a first pixel.', scene: 'Pixel canvas', colors: 'Ink colors', stamps: 'stamps' }
    : { skip: '跳到像素画工坊', stamp: '对称盖印', png: 'PNG 图', svg: 'SVG 矢量', hint: '选一个色块，在网格上点击或拖动落笔；图案会左右镜像，也可以一键盖印对称纹样。', status: '网格已经铺好。选个颜色，放下第一格像素。', scene: '像素画布', colors: '落笔颜色', stamps: '已盖印' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▦', '奇趣实验室 · 像素画工坊', 'Curio Lab · Pixel Atelier')}
<div class="sf-grid">
  <section class="sf-panel">
    <div class="sf-label"><span>${escapeHtml(S.colors)}</span><div class="sf-chips" id="paletteChips"></div></div>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◆ ${escapeHtml(S.stamp)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="svg">◇ ${escapeHtml(S.svg)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="fillMetric">0</b><span>${en ? 'Painted' : '已画格'}</span></div><div class="sf-metric"><b id="stampMetric">0</b><span>${escapeHtml(S.stamps)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="sizeBadge">16×16</span></div>
    <canvas id="pixelCanvas" class="sf-canvas" style="aspect-ratio:1/1;cursor:crosshair" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.pal-dot{width:30px;height:30px;border-radius:8px;border:2px solid var(--line);cursor:pointer;padding:0}
.pal-dot[aria-pressed="true"]{outline:3px solid var(--brand);outline-offset:2px}`;
  const script = `
var palette=(Array.isArray(OPT.palette)?OPT.palette:[]).map(String).filter(function(x){return /^#[0-9a-fA-F]{3,8}$/.test(x);});if(!palette.length)palette=['#f472b6','#38bdf8','#facc15','#4ade80','#111827'];
var mirror=Boolean(OPT.mirror);var N=clamp(Math.round(Number(OPT.grid)||16),8,24);
var saved=storeGet('pixels',null);var grid=[];
if(saved&&saved.n===N&&Array.isArray(saved.cells)&&saved.cells.length===N*N){grid=saved.cells.slice();}else{for(var i=0;i<N*N;i++)grid.push(-1);}
var stamps=storeGet('stamps',0),active=0,painting=false,stampRng=rng('px'+N);
var cv=$('#pixelCanvas');
function renderPalette(){var box=$('#paletteChips');box.innerHTML='';palette.forEach(function(c,i){var b=document.createElement('button');b.type='button';b.className='pal-dot';b.style.background=c;b.title=c;b.setAttribute('aria-label',(EN?'Ink ':'颜色 ')+c);b.setAttribute('aria-pressed',i===active?'true':'false');b.addEventListener('click',function(){active=i;renderPalette();status(EN?'Ink changed to '+c:'当前颜色 '+c);});box.appendChild(b);});}
function filled(){var n=0;for(var i=0;i<grid.length;i++)if(grid[i]>=0)n++;return n;}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);c.fillStyle='#f8fafc';c.fillRect(0,0,w,h);var pad=w*0.04,cell=(w-pad*2)/N;for(var y=0;y<N;y++){for(var x=0;x<N;x++){var v=grid[y*N+x];c.fillStyle=v>=0?palette[v%palette.length]:((x+y)%2?'#eef2f7':'#f1f5f9');c.fillRect(pad+x*cell,pad+y*cell,Math.ceil(cell)+0.5,Math.ceil(cell)+0.5);}}
c.strokeStyle='rgba(15,23,42,.10)';c.lineWidth=1;for(var k=0;k<=N;k++){c.beginPath();c.moveTo(pad+k*cell,pad);c.lineTo(pad+k*cell,h-pad);c.stroke();c.beginPath();c.moveTo(pad,pad+k*cell);c.lineTo(w-pad,pad+k*cell);c.stroke();}
c.strokeStyle='#0f172a';c.lineWidth=3;c.strokeRect(pad,pad,w-pad*2,h-pad*2);$('#fillMetric').textContent=String(filled());$('#stampMetric').textContent=String(stamps);$('#sizeBadge').textContent=N+'×'+N;}
function paintAt(ev){var r=cv.getBoundingClientRect();var pad=r.width*0.04;var cell=(r.width-pad*2)/N;var x=Math.floor((ev.clientX-r.left-pad)/cell),y=Math.floor((ev.clientY-r.top-pad)/cell);if(x<0||y<0||x>=N||y>=N)return;grid[y*N+x]=active;if(mirror){var mx=N-1-x;grid[y*N+mx]=active;}storeSet('pixels',{n:N,cells:grid});draw();}
cv.addEventListener('pointerdown',function(e){painting=true;try{cv.setPointerCapture(e.pointerId);}catch(err){}paintAt(e);});
cv.addEventListener('pointermove',function(e){if(painting)paintAt(e);});
cv.addEventListener('pointerup',function(){painting=false;});
cv.addEventListener('pointercancel',function(){painting=false;});
function stampMotif(){stamps++;var r=rng('motif'+stamps+N);var cx=Math.floor(N/2),cy=Math.floor(N/2);var rows=Math.max(3,Math.floor(N/4));for(var yy=0;yy<rows;yy++){for(var xx=0;xx<rows;xx++){if(r()<0.42)continue;var px=cx-rows+xx+Math.floor(r()*2),py=cy-rows+yy+Math.floor(r()*2);if(px<0||py<0||px>=N||py>=N)continue;var col=(stamps+xx+yy)%palette.length;grid[py*N+px]=col;if(mirror||stamps%2===0)grid[py*N+(N-1-px)]=col;if(r()<0.22){var p2=Math.max(0,py-1);grid[p2*N+px]=col;}}}
storeSet('pixels',{n:N,cells:grid});storeSet('stamps',stamps);draw();status(EN?'Stamped motif #'+stamps+' · '+filled()+' pixels painted':'盖印第 '+stamps+' 号对称纹样 · 已画 '+filled()+' 格');}
function svgText(){var size=16;var out='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(N*size)+' '+(N*size)+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#f8fafc"/>';for(var y=0;y<N;y++)for(var x=0;x<N;x++){var v=grid[y*N+x];if(v>=0)out+='<rect x="'+(x*size)+'" y="'+(y*size)+'" width="'+size+'" height="'+size+'" fill="'+palette[v%palette.length]+'"/>';}return out+'</svg>';}
on($('#primaryBtn'),'click',stampMotif);
on($('[data-export="png"]'),'click',function(){savePng(cv,'pixel-atelier.png');});
on($('[data-export="svg"]'),'click',function(){saveSvg(svgText(),'pixel-atelier.svg');});
renderPalette();draw();
markReady(function(){return {stamps:stamps,filled:filled(),grid:N,active:active,mirror:mirror};});
`;
  return renderCurio(input, { slug: 'pixel-atelier', css, body, script });
}
