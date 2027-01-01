import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderMonsterTailor(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to monster tailor', resew: 'Re-sew with new fabric', png: 'Monster PNG', json: 'Pattern JSON', hint: 'Pick a name, fabric color, eyes, horns and a pattern. Every click re-cuts the plush and sews a new variant.', status: 'The tailor’s table is ready. Your monster is waiting for a first stitch.', scene: 'Plush monster pattern', name: 'Name', eyes: 'Eyes', horns: 'Horns & wings', pattern: 'Pattern', stitches: 'stitches', saved: 'saved' }
    : { skip: '跳到怪兽裁缝铺', resew: '换一块布重缝', png: '怪兽 PNG', json: '纸样 JSON', hint: '起个名字，选布色、眼睛、角和花纹；每点一次重缝，都会换布料、改花纹，缝出一只新怪兽。', status: '裁缝桌已经铺好。你的怪兽在等第一针。', scene: '绒布怪兽纸样', name: '名字', eyes: '眼睛', horns: '角与翅膀', pattern: '花纹', stitches: '针', saved: '只已收藏' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '✂', '奇趣实验室 · 怪兽裁缝铺', 'Curio Lab · Monster Tailor')}
<div class="sf-grid">
  <section class="sf-panel">
    <div class="sf-metrics"><div class="sf-metric"><b id="nameMetric">—</b><span>${escapeHtml(S.name)}</span></div><div class="sf-metric"><b id="stitchMetric">0</b><span>${escapeHtml(S.stitches)}</span></div></div>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✂ ${escapeHtml(S.resew)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <p class="sf-title">${escapeHtml(S.saved)} · <span id="savedCount">0</span></p>
    <ul class="sf-list" id="savedList"></ul>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="variantBadge">v1</span></div>
    <canvas id="monsterCanvas" class="sf-canvas" style="aspect-ratio:4/5" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-metric b{font-size:20px!important;word-break:break-all}`;
  const script = `
var baseName=String(OPT.name||(EN?'Fuzzball Awu':'毛球阿呜')).slice(0,24);var eyes=String(OPT.eyes||'three');var horns=String(OPT.horns||'wing-horn');var pattern=String(OPT.pattern||'spots');
var palette=['#8b5cf6','#f472b6','#38bdf8','#4ade80','#fb923c','#facc15','#f87171','#2dd4bf'];var baseBody=/^#[0-9a-fA-F]{3,8}$/.test(String(OPT.body))?String(OPT.body):palette[0];
var saved=storeGet('saved',[]);if(!Array.isArray(saved))saved=[];var variant=storeGet('variant',0),stitches=storeGet('stitches',0);
var EYES={two:[0.6,0.6,0],three:[0.65,0.45,0.2],sleepy:[0.55,0.55,0]};var cur=null;
function make(){var idx=variant;var body=palette[(palette.indexOf(baseBody)+idx)%palette.length];var eyeList=['two','three','sleepy'][(Math.max(0,['two','three','sleepy'].indexOf(eyes))+idx)%3];var hornList=['none','horn','wing-horn'][(Math.max(0,['none','horn','wing-horn'].indexOf(horns))+idx)%3];var patList=['plain','spots','stripes'][(Math.max(0,['plain','spots','stripes'].indexOf(pattern))+idx)%3];cur={name:baseName+(idx? ' '+String.fromCharCode(65+(idx-1)%26):''),body:body,eyes:eyeList,horns:hornList,pattern:patList,variant:idx+1};}
function eyesDraw(c,x,y,w,h,type){c.fillStyle='#fff';c.strokeStyle='#1c1917';c.lineWidth=3;if(type==='two'){[x-w*0.16,x+w*0.16].forEach(function(ex){c.beginPath();c.arc(ex,y,w*0.085,0,6.28);c.fill();c.stroke();c.fillStyle='#1c1917';c.beginPath();c.arc(ex+w*0.015,y+w*0.01,w*0.035,0,6.28);c.fill();c.fillStyle='#fff';c.beginPath();c.arc(ex-w*0.02,y-w*0.02,w*0.012,0,6.28);c.fill();c.fillStyle='#fff';});}else if(type==='three'){[-0.2,0,0.2].forEach(function(dx,i){c.beginPath();c.arc(x+dx*w,y+(i===1?-0.02*w:0.015*w),w*0.058,0,6.28);c.fill();c.stroke();c.fillStyle='#1c1917';c.beginPath();c.arc(x+dx*w+2,y+2,w*0.024,0,6.28);c.fill();c.fillStyle='#fff';});}else{[-0.17,0.17].forEach(function(dx){c.beginPath();c.arc(x+dx*w,y,w*0.075,0.1,Math.PI-0.1);c.stroke();c.beginPath();c.arc(x+dx*w,y+4,w*0.02,0,6.28);c.fill();});}}
function patternDraw(c,x,y,w,h,type,color){if(type==='plain')return;c.save();c.beginPath();c.ellipse(x,y,w,h,0,0,6.28);c.clip();if(type==='spots'){var r=rng(cur.name+cur.body);for(var i=0;i<14;i++){var sx=x+(r()-0.5)*w*1.7,sy=y+(r()-0.5)*h*1.7;c.fillStyle='rgba(255,255,255,.38)';c.beginPath();c.arc(sx,sy,w*0.07*(0.6+r()),0,6.28);c.fill();}}else{c.strokeStyle='rgba(255,255,255,.3)';c.lineWidth=w*0.09;for(var s=-1;s<1.2;s+=0.24){c.beginPath();c.moveTo(x+s*w*1.2,y-h*1.2);c.lineTo(x+s*w*1.2+w*0.8,y+h*1.2);c.stroke();}}c.restore();}
function wrap(c,text,x,y,maxW,lh){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;}else line=t;}c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas($('#monsterCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#fdf2f8');bg.addColorStop(1,'#e0f2fe');c.fillStyle=bg;c.fillRect(0,0,w,h);c.strokeStyle='rgba(120,113,108,.12)';c.lineWidth=1;for(var gy=0;gy<h;gy+=22){c.beginPath();c.moveTo(0,gy);c.lineTo(w,gy);c.stroke();}
var cx=w*0.5,cy=h*0.5,bw=w*0.28,bh=h*0.26;c.fillStyle='rgba(28,25,23,.13)';c.beginPath();c.ellipse(cx,cy+bh*1.2,bw*1.05,bh*0.2,0,0,6.28);c.fill();
if(cur.horns==='horn'||cur.horns==='wing-horn'){c.fillStyle='#fde68a';c.strokeStyle='#92400e';c.lineWidth=3;[-1,1].forEach(function(sd){c.beginPath();c.moveTo(cx+sd*bw*0.55,cy-bh*0.72);c.quadraticCurveTo(cx+sd*bw*1.05,cy-bh*1.55,cx+sd*bw*0.55,cy-bh*1.45);c.quadraticCurveTo(cx+sd*bw*0.5,cy-bh*1.05,cx+sd*bw*0.28,cy-bh*0.82);c.closePath();c.fill();c.stroke();});}
if(cur.horns==='wing-horn'){c.fillStyle='rgba(255,255,255,.55)';c.strokeStyle='#475569';c.lineWidth=3;[-1,1].forEach(function(sd){c.beginPath();c.moveTo(cx+sd*bw*0.7,cy-bh*0.15);c.quadraticCurveTo(cx+sd*bw*1.9,cy-bh*1.1,cx+sd*bw*1.75,cy-bh*0.1);c.quadraticCurveTo(cx+sd*bw*1.35,cy+bh*0.1,cx+sd*bw*0.8,cy+bh*0.35);c.closePath();c.fill();c.stroke();});}
c.fillStyle=cur.body;c.strokeStyle='#1c1917';c.lineWidth=4;c.beginPath();c.ellipse(cx,cy,bw,bh,0,0,6.28);c.fill();c.stroke();patternDraw(c,cx,cy,bw,bh,cur.pattern,cur.body);
c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=2;c.setLineDash([7,6]);c.beginPath();c.ellipse(cx,cy,bw-9,bh-9,0,0,6.28);c.stroke();c.setLineDash([]);
[-1,1].forEach(function(sd){c.fillStyle=cur.body;c.strokeStyle='#1c1917';c.lineWidth=3;c.beginPath();c.ellipse(cx+sd*bw*0.86,cy+bh*0.05,bw*0.26,bh*0.16,sd*0.35,0,6.28);c.fill();c.stroke();});
c.fillStyle=cur.body;c.strokeStyle='#1c1917';c.lineWidth=3;[-1,1].forEach(function(sd){c.beginPath();c.ellipse(cx+sd*bw*0.42,cy+bh*0.9,bw*0.28,bh*0.16,0,0,6.28);c.fill();c.stroke();});
eyesDraw(c,cx,cy-bh*0.18,w*0.32,h,cur.eyes);
c.strokeStyle='#1c1917';c.lineWidth=4;c.lineCap='round';c.beginPath();c.arc(cx,cy+bh*0.22,bw*0.34,0.15,Math.PI-0.15);c.stroke();c.fillStyle='#fff';[-0.12,0.12].forEach(function(dx){c.beginPath();c.moveTo(cx+dx*bw-6,cy+bh*0.31);c.lineTo(cx+dx*bw+6,cy+bh*0.31);c.lineTo(cx+dx*bw,cy+bh*0.4);c.closePath();c.fill();c.strokeStyle='#1c1917';c.lineWidth=2;c.stroke();});
c.fillStyle='rgba(255,255,255,.82)';c.beginPath();c.roundRect(w*0.14,h*0.08,w*0.72,h*0.1,14);c.fill();c.strokeStyle='#1c1917';c.lineWidth=2;c.stroke();c.fillStyle='#1c1917';c.textAlign='center';c.font='800 '+Math.round(Math.min(w*0.052,24))+'px "Noto Serif SC",serif';var title='“'+cur.name+'”';wrap(c,title,w/2,h*0.125,w*0.64,w*0.055);
c.font='600 12px sans-serif';c.fillStyle='rgba(28,25,23,.6)';c.textAlign='left';c.fillText(EN?'hand-sewn plush pattern · '+cur.pattern+' · '+cur.eyes+' eyes':'手缝绒布纸样 · '+cur.pattern+' · '+cur.eyes+' · '+cur.horns,w*0.1,h-16);$('#nameMetric').textContent=cur.name;$('#stitchMetric').textContent=String(stitches);$('#variantBadge').textContent='v'+cur.variant;$('#savedCount').textContent=String(saved.length);}
function renderSaved(){var ul=$('#savedList');ul.innerHTML='';saved.slice(-4).reverse().forEach(function(s){var li=document.createElement('li');li.textContent='✂ '+s.name+' · v'+s.variant+' · '+s.pattern;ul.appendChild(li);});}
function resew(){variant++;stitches+=7+Math.floor(Math.random()*6);make();saved.push({name:cur.name,body:cur.body,eyes:cur.eyes,horns:cur.horns,pattern:cur.pattern,variant:cur.variant});if(saved.length>12)saved.shift();storeSet('variant',variant);storeSet('stitches',stitches);storeSet('saved',saved);renderSaved();draw();status(EN?'New plush sewn: '+cur.name+' · '+cur.pattern+' · '+cur.eyes+' eyes':'缝好一只新怪兽：'+cur.name+' · '+cur.pattern+' · '+cur.eyes);}
on($('#primaryBtn'),'click',resew);
on($('[data-export="png"]'),'click',function(){savePng($('#monsterCanvas'),'monster-tailor.png');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,monster:cur,stitches:stitches,saved:saved.length,options:{name:baseName,body:baseBody,eyes:eyes,horns:horns,pattern:pattern}},'monster-tailor.json');});
make();renderSaved();draw();
markReady(function(){return {variant:cur.variant,name:cur.name,body:cur.body,eyes:cur.eyes,pattern:cur.pattern,stitches:stitches,saved:saved.length};});
`;
  return renderCurio(input, { slug: 'monster-tailor', css, body, script });
}
