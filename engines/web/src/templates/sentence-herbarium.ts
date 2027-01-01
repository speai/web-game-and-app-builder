import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderSentenceHerbarium(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to sentence herbarium', press: 'Press a new specimen', png: 'Herbarium PNG', hint: 'Write a sentence you want to keep, choose a leaf shape and ink color. Each press mounts a new specimen sheet.', status: 'The blotting paper is clean. Write a sentence worth pressing.', scene: 'Herbarium specimen sheet', sentence: 'Sentence to keep', leaf: 'Leaf shape', ink: 'Specimen ink', sheets: 'sheets', leaves: { lance: 'Lance leaf', round: 'Round leaf', fern: 'Fern frond' } }
    : { skip: '跳到句子标本馆', press: '压制新标本', png: '标本图 PNG', hint: '写下想收藏的一句话，选叶片形状和墨色；每按一次，就多压出一张句子标本。', status: '吸水纸已经铺好。写一句值得压进书里的句子。', scene: '句子标本纸', sentence: '要收藏的句子', leaf: '叶片形状', ink: '标本墨色', sheets: '张标本', leaves: { lance: '披针形', round: '圆叶', fern: '羽状复叶' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '❧', '奇趣实验室 · 句子标本馆', 'Curio Lab · Sentence Herbarium')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">❧ ${escapeHtml(S.press)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="sheetsMetric">0</b><span>${escapeHtml(S.sheets)}</span></div><div class="sf-metric"><b id="leafMetric">—</b><span>${escapeHtml(S.leaf)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="sheetBadge">No. 0001</span></div>
    <canvas id="herbariumCanvas" class="sf-canvas" style="aspect-ratio:3/4" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var sentence=String(OPT.sentence||(EN?'The evening breeze blew the curtain into a little sail.':'傍晚的风把窗帘吹成了一面小帆。')).slice(0,120);var leaf=String(OPT.leaf||'lance');if(['lance','round','fern'].indexOf(leaf)<0)leaf='lance';var ink=/^#[0-9a-fA-F]{3,8}$/.test(String(OPT.ink))?String(OPT.ink):'#15803d';
var sheets=storeGet('sheets',0),variants=storeGet('variants',0),cv=$('#herbariumCanvas');var LEAF={lance:EN?'Lance leaf':'披针形',round:EN?'Round leaf':'圆叶',fern:EN?'Fern frond':'羽状复叶'};
function wrap(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function drawLeaf(c,x,y,len,rot,shape){c.save();c.translate(x,y);c.rotate(rot);c.fillStyle=ink;c.strokeStyle=ink;c.lineCap='round';
if(shape==='round'){c.globalAlpha=0.88;c.beginPath();c.arc(0,-len*0.32,len*0.32,0,6.28);c.fill();c.globalAlpha=0.35;c.beginPath();c.moveTo(0,0);c.lineTo(0,-len*0.64);c.stroke();for(var v=0;v<5;v++){var a=-Math.PI/2+(v-2)*0.5;c.beginPath();c.moveTo(0,-len*0.3);c.lineTo(Math.cos(a)*len*0.28,-len*0.3+Math.sin(a)*len*0.28);c.stroke();}}
else if(shape==='fern'){c.globalAlpha=0.9;c.lineWidth=2;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(len*0.14,-len*0.4,0,-len);c.stroke();for(var i2=0;i2<9;i2++){var t2=i2/9;var yy=-len*t2;var xx=len*0.09*Math.sin(t2*3);var w2=len*0.2*(1-t2*0.75);c.globalAlpha=0.72;[-1,1].forEach(function(sd){c.beginPath();c.ellipse(xx+sd*w2*0.6,yy-2,w2*0.62,len*0.035,sd*0.45,0,6.28);c.fill();});}}
else{c.globalAlpha=0.9;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-len*0.24,-len*0.45,0,-len);c.quadraticCurveTo(len*0.24,-len*0.45,0,0);c.fill();c.globalAlpha=0.35;c.lineWidth=1.5;c.beginPath();c.moveTo(0,0);c.lineTo(0,-len*0.92);c.stroke();for(var j=1;j<=4;j++){var ty=-len*j*0.18;c.beginPath();c.moveTo(0,ty);c.lineTo(-len*0.12,ty-len*0.07);c.moveTo(0,ty);c.lineTo(len*0.12,ty-len*0.07);c.stroke();}}
c.restore();c.globalAlpha=1;}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);c.fillStyle='#f5efe1';c.fillRect(0,0,w,h);c.strokeStyle='rgba(120,113,108,.15)';c.lineWidth=1;for(var i=0;i<w;i+=26){c.beginPath();c.moveTo(i,0);c.lineTo(i,h);c.stroke();}for(var j=0;j<h;j+=26){c.beginPath();c.moveTo(0,j);c.lineTo(w,j);c.stroke();}
c.strokeStyle='#3f3a33';c.lineWidth=3;c.strokeRect(w*0.06,h*0.05,w*0.88,h*0.9);c.strokeStyle='rgba(63,58,51,.25)';c.lineWidth=1;c.strokeRect(w*0.075,h*0.065,w*0.85,h*0.87);
c.fillStyle='#292524';c.textAlign='left';c.font='800 '+Math.round(w*0.052)+'px "Noto Serif SC",serif';c.fillText(EN?'HERBARIUM OF SENTENCES':'句子标本馆',w*0.1,h*0.115);c.fillStyle='#78716c';c.font='600 '+Math.round(w*0.03)+'px serif';c.fillText('HERB. NO. '+String(1001+sheets+variants)+' · '+(EN?LEAF[leaf]:LEAF[leaf]),w*0.1,h*0.15);
var r=rng('press'+(sheets+variants));var stemTop=h*0.27;c.strokeStyle=ink;c.lineWidth=3;c.beginPath();c.moveTo(w*0.68,h*0.67);c.quadraticCurveTo(w*0.72,h*0.5,w*0.66,h*0.28);c.stroke();c.save();c.shadowColor='rgba(0,0,0,.1)';c.shadowBlur=8;
for(var k=0;k<4;k++){var side=k%2?1:-1;var t3=0.2+k*0.19;drawLeaf(c,w*0.68-side*w*0.01,h*(0.67-t3*0.38)-h*0.0,w*(0.26-k*0.025),side*(0.8+k*0.08),leaf);}
drawLeaf(c,w*0.66,h*0.3,w*0.15,r()*0.2-0.1,leaf);c.restore();
c.strokeStyle=ink;c.lineWidth=2.5;c.beginPath();c.moveTo(w*0.68,h*0.67);c.lineTo(w*0.62,h*0.7);c.stroke();
c.fillStyle=ink;c.globalAlpha=0.8;c.beginPath();c.arc(w*0.71,h*0.44,w*0.012,0,6.28);c.fill();c.beginPath();c.arc(w*0.63,h*0.53,w*0.01,0,6.28);c.fill();c.globalAlpha=1;
c.fillStyle='#fdfbf6';c.beginPath();c.roundRect(w*0.1,h*0.68,w*0.47,h*0.22,6);c.fill();c.strokeStyle='#a8a29e';c.lineWidth=1;c.stroke();c.fillStyle='#1c1917';c.font='italic 600 '+Math.round(w*0.04)+'px "Noto Serif SC",serif';wrap(c,'“'+sentence+'”',w*0.125,h*0.725,w*0.42,w*0.046,4);
c.fillStyle='#57534e';c.font='500 '+Math.round(w*0.026)+'px sans-serif';c.textAlign='right';c.fillText(EN?'pressed with care · no specimen harmed':'压于书页之间 · 句子不会枯萎',w*0.91,h*0.91);$('#sheetsMetric').textContent=String(sheets);$('#leafMetric').textContent=EN?LEAF[leaf]:LEAF[leaf];$('#sheetBadge').textContent='No. '+String(1001+sheets+variants).padStart(4,'0');}
on($('#primaryBtn'),'click',function(){sheets++;variants++;storeSet('sheets',sheets);storeSet('variants',variants);draw();status(EN?'Specimen sheet #'+sheets+' pressed · '+(EN?LEAF[leaf]:LEAF[leaf]):'已压制第 '+sheets+' 张句子标本 · '+LEAF[leaf]);});
on($('[data-export="png"]'),'click',function(){savePng(cv,'sentence-herbarium.png');});
draw();
markReady(function(){return {sheets:sheets,variants:variants,leaf:leaf,ink:ink,sentenceLength:sentence.length};});
`;
  return renderCurio(input, { slug: 'sentence-herbarium', css, body, script });
}
