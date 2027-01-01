import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderFunctionGarden(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to function garden', grow: 'Grow a new bloom', png: 'Garden PNG', hint: 'Drag a, b and c: the curve grows like a plant and new petals bloom along it.', status: 'A quadratic seedling is ready. Tune a, b, c and watch it grow.', scene: 'Function garden plot', a: 'a', b: 'b', c: 'c' }
    : { skip: '跳到函数花园', grow: '开一朵新花', png: '花园图 PNG', hint: '拖动 a、b、c，函数曲线会像植物一样舒展，并在曲线上开出新的花瓣。', status: '一棵二次函数小苗已经就位。调调 a、b、c，看它长高。', scene: '函数花园图像', a: '参数 a', b: '参数 b', c: '参数 c' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, 'ƒ', '奇趣实验室 · 函数花园', 'Curio Lab · Function Garden')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.a)} <b id="aVal">1</b></span><input id="aRange" type="range" min="-3" max="3" step="0.1"></label>
    <label class="sf-label"><span>${escapeHtml(S.b)} <b id="bVal">0</b></span><input id="bRange" type="range" min="-3" max="3" step="0.1"></label>
    <label class="sf-label"><span>${escapeHtml(S.c)} <b id="cVal">0</b></span><input id="cRange" type="range" min="-3" max="3" step="0.1"></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✿ ${escapeHtml(S.grow)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="bloomBadge">0 blooms</span></div>
    <canvas id="gardenCanvas" class="sf-canvas" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-label input[type="range"]{width:100%;accent-color:var(--brand);padding:0;min-height:28px}`;
  const script = `
var fnType=String(OPT.fn||'poly');var a=Number(OPT.a)||1,b=Number(OPT.b)||0,c0=Number(OPT.c)||0;
var aR=$('#aRange'),bR=$('#bRange'),cR=$('#cRange');aR.value=String(a);bR.value=String(b);cR.value=String(c0);
var blooms=storeGet('blooms',[]);if(!Array.isArray(blooms))blooms=[];
var cv=$('#gardenCanvas');var R=rng(String(fnType)+String(a)+String(b)+String(c0));
function f(x){if(fnType==='sin')return a*Math.sin(b*x+c0);if(fnType==='exp')return a*Math.exp(b*0.45*x)*0.4+c0*0.3;if(fnType==='abs')return a*Math.abs(x-b)+c0;return a*x*x+b*x+c0;}
function sync(){a=Number(aR.value);b=Number(bR.value);c0=Number(cR.value);$('#aVal').textContent=a.toFixed(1);$('#bVal').textContent=b.toFixed(1);$('#cVal').textContent=c0.toFixed(1);storeSet('abc',[a,b,c0]);draw();}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#052e16');bg.addColorStop(1,'#0b1220');c.fillStyle=bg;c.fillRect(0,0,w,h);var ox=w*0.5,oy=h*0.62,sx=w*0.17,sy=h*0.18;c.strokeStyle='rgba(255,255,255,.16)';c.lineWidth=1;for(var x=-3;x<=3;x++){c.beginPath();c.moveTo(ox+x*sx,0);c.lineTo(ox+x*sx,h);c.stroke();}for(var y=-3;y<=3;y++){c.beginPath();c.moveTo(0,oy-y*sy);c.lineTo(w,oy-y*sy);c.stroke();}c.strokeStyle='rgba(255,255,255,.4)';c.beginPath();c.moveTo(0,oy);c.lineTo(w,oy);c.moveTo(ox,0);c.lineTo(ox,h);c.stroke();
var pts=[];for(var i=0;i<=240;i++){var xv=-3+6*i/240;var yv=f(xv);if(Math.abs(yv)<4)pts.push([ox+xv*sx,oy-yv*sy]);}
c.strokeStyle='#4ade80';c.lineWidth=4;c.lineCap='round';c.beginPath();pts.forEach(function(p,i){if(i===0)c.moveTo(p[0],p[1]);else c.lineTo(p[0],p[1]);});c.stroke();c.strokeStyle='rgba(134,239,172,.35)';c.lineWidth=1.5;c.stroke();
for(var k=0;k<pts.length;k+=14){var p=pts[k];c.fillStyle='#86efac';c.beginPath();c.ellipse(p[0]-7,p[1]+2,9,4,-0.5,0,6.28);c.fill();c.beginPath();c.ellipse(p[0]+7,p[1]-2,9,4,0.5,0,6.28);c.fill();}
var all=blooms.concat([{x:0.5,y:0.4,seed:'demo'}]);all.forEach(function(bl,i){var xv=-2.4+bl.x*4.8;var yv=f(xv);if(Math.abs(yv)>3.8)return;var px=ox+xv*sx,py=oy-yv*sy;var r2=rng(bl.seed||String(i));var col=['#f472b6','#fde047','#f0abfc','#fdba74'][Math.floor(r2()*4)];for(var p2=0;p2<6;p2++){var ang=p2*Math.PI/3+r2()*0.2;c.fillStyle=col;c.beginPath();c.arc(px+Math.cos(ang)*9,py+Math.sin(ang)*9,6,0,6.28);c.fill();}c.fillStyle='#fef08a';c.beginPath();c.arc(px,py,5,0,6.28);c.fill();});
c.fillStyle='rgba(255,255,255,.8)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText('y = '+({poly:'a·x² + b·x + c',sin:'a·sin(bx + c)',exp:'a·e^(0.45bx) + 0.3c',abs:'a·|x − b| + c'}[fnType]||'a·x² + b·x + c'),12,20);$('#bloomBadge').textContent=(blooms.length+1)+' blooms';}
[aR,bR,cR].forEach(function(el){el.addEventListener('input',sync);});
on($('#primaryBtn'),'click',function(){var seed=String(R()).slice(2,8);blooms.push({x:Math.round(R()*1000)/1000,seed:seed});storeSet('blooms',blooms);R=rng(seed);draw();status(EN?'A new petal bloomed on the curve · '+blooms.length+' planted':'曲线上开出一朵新花 · 已种下 '+blooms.length+' 朵');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'function-garden.png');});
sync();
markReady(function(){return {fn:fnType,a:a,b:b,c:c0,blooms:blooms.length};});
`;
  return renderCurio(input, { slug: 'function-garden', css, body, script });
}
