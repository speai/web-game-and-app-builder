import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderNameLoom(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to name loom', weave: 'Weave one more length', png: 'Textile PNG', svg: 'Textile SVG', share: 'Share pattern', hint: 'Type a name, choose a weave and two yarn colors. The loom turns the letters into a woven swatch you can export as PNG or SVG.', status: 'The warp threads are tied. Press weave to throw the shuttle.', scene: 'Woven name textile', name: 'Name', weaveType: 'Weave', lengths: 'lengths woven', pattern: 'Pattern' }
    : { skip: '跳到名字织布机', weave: '再织一段', png: '织片 PNG', svg: '织片 SVG', share: '分享织法', hint: '输入名字，选平纹、斜纹或人字纹和两种线色；织机会把字织进布里，可导出 PNG 或 SVG。', status: '经线已经绷好。按“再织一段”，把梭子扔过去。', scene: '名字织片', name: '名字', weaveType: '织法', lengths: '已织段数', pattern: '纹样' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▩', '奇趣实验室 · 名字织布机', 'Curio Lab · Name Loom')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">▩ ${escapeHtml(S.weave)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="svg">◇ ${escapeHtml(S.svg)}</button></div>
    <button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="nameMetric">—</b><span>${escapeHtml(S.name)}</span></div><div class="sf-metric"><b id="lenMetric">0</b><span>${escapeHtml(S.lengths)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="weaveBadge">twill</span></div>
    <canvas id="loomCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-metric b{font-size:20px!important;word-break:break-all}`;
  const script = `
var name=String(OPT.name||'MOMO').slice(0,14);var weave=String(OPT.weave||'twill');if(['plain','twill','chevron'].indexOf(weave)<0)weave='twill';var colA=/^#[0-9a-fA-F]{3,8}$/.test(String(OPT.a))?String(OPT.a):'#fb7185';var colB=/^#[0-9a-fA-F]{3,8}$/.test(String(OPT.b))?String(OPT.b):'#fde68a';
var lengths=storeGet('lengths',0);if(!Number.isFinite(lengths))lengths=0;var cv=$('#loomCanvas');var COLS=48,ROWS=36,mask=null;
function buildMask(){var off=document.createElement('canvas');off.width=COLS;off.height=ROWS;var x=off.getContext('2d');x.clearRect(0,0,COLS,ROWS);var chars=Array.from(name);if(!chars.length)chars=[' '];var size=Math.min(30,Math.floor(COLS*0.95/Math.max(1,chars.length))*1.65);x.font='900 '+size+'px "Noto Serif SC",Georgia,serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#fff';x.fillText(name,COLS/2,ROWS/2);var data=x.getImageData(0,0,COLS,ROWS).data;mask=new Uint8Array(COLS*ROWS);for(var i=0;i<COLS*ROWS;i++)mask[i]=data[i*4+3]>60?1:0;}
function isWarp(r,c,phase){if(weave==='plain')return (r+c+phase)%2===0;if(weave==='twill')return ((r+phase)+c*2)%4<2;var m=c%12;var tri=m<6?m:11-m;return ((r+phase)+tri*2)%4<2;}
function cellColor(r,c,phase){var m=mask[r*COLS+c];if(m)return colA;return isWarp(r,c,phase)?colA:colB;}
function hexToRgba(hex,alpha){var h=hex.replace('#','');if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];var n=parseInt(h.slice(0,6),16);return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+alpha+')';}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#2a1a12');bg.addColorStop(1,'#140c09');c.fillStyle=bg;c.fillRect(0,0,w,h);
var padX=w*0.07,padY=h*0.12,tw=w-padX*2,th=h*0.74;c.fillStyle='#3f2a1c';c.fillRect(padX-10,padY-10,tw+20,th+20);c.strokeStyle='#78350f';c.lineWidth=4;c.strokeRect(padX-10,padY-10,tw+20,th+20);
var cw=tw/COLS,ch=th/ROWS;var phase=lengths;
for(var r=0;r<ROWS;r++){for(var col=0;col<COLS;col++){var cc=cellColor(r,col,phase);c.fillStyle=cc;c.fillRect(padX+col*cw,padY+r*ch,cw+0.6,ch+0.6);c.fillStyle=hexToRgba(cc,0.5);c.fillRect(padX+col*cw,padY+r*ch,cw+0.6,Math.max(1,ch*0.22));c.fillStyle='rgba(0,0,0,.12)';c.fillRect(padX+col*cw,padY+r*ch+ch*0.8,cw+0.6,ch*0.2);}}
c.strokeStyle='rgba(255,255,255,.12)';c.lineWidth=1;for(var col2=0;col2<=COLS;col2++){c.beginPath();c.moveTo(padX+col2*cw,padY);c.lineTo(padX+col2*cw,padY+th);c.stroke();}for(var r2=0;r2<=ROWS;r2+=2){c.beginPath();c.moveTo(padX,padY+r2*ch);c.lineTo(padX+tw,padY+r2*ch);c.stroke();}
c.fillStyle='#fef3c7';c.beginPath();c.arc(padX-10,padY-10,6,0,6.28);c.fill();c.beginPath();c.arc(padX+tw+10,padY-10,6,0,6.28);c.fill();c.beginPath();c.arc(padX-10,padY+th+10,6,0,6.28);c.fill();c.beginPath();c.arc(padX+tw+10,padY+th+10,6,0,6.28);c.fill();
c.fillStyle='rgba(255,255,255,.8)';c.font='700 '+Math.round(w*0.034)+'px sans-serif';c.textAlign='left';c.fillText((EN?'WOVEN BY ':'织于 ')+name+' · '+weave.toUpperCase()+' · +'+lengths+(EN?' lengths':' 段'),padX,h*0.07);c.fillStyle='rgba(255,255,255,.45)';c.font='11px sans-serif';c.fillText((EN?'warp ':'经线 ')+colA+' · '+(EN?'weft ':'纬线 ')+colB+' · '+(EN?'procedural weave':'程序化织纹'),padX,h-14);$('#nameMetric').textContent=name;$('#lenMetric').textContent=String(lengths);$('#weaveBadge').textContent=weave;}
function svgText(){var phase=lengths;var out='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+COLS+' '+ROWS+'" shape-rendering="crispEdges">';for(var r=0;r<ROWS;r++)for(var c=0;c<COLS;c++){out+='<rect x="'+c+'" y="'+r+'" width="1.02" height="1.02" fill="'+cellColor(r,c,phase)+'"/>';}return out+'</svg>';}
on($('#primaryBtn'),'click',function(){lengths++;storeSet('lengths',lengths);draw();status(EN?'Woven one more length · +'+lengths:'又织了一段 · 已织 '+lengths+' 段');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'name-loom.png');});
on($('[data-export="svg"]'),'click',function(){saveSvg(svgText(),'name-loom.svg');});
on($('[data-share]'),'click',function(){shareLink({name:name,weave:weave,a:colA,b:colB,lengths:lengths});status(EN?'Weave pattern link copied.':'织法分享链接已复制。');});
buildMask();draw();
markReady(function(){return {name:name,weave:weave,lengths:lengths,maskSum:mask.reduce(function(a,b){return a+b;},0)};});
`;
  return renderCurio(input, { slug: 'name-loom', css, body, script });
}
