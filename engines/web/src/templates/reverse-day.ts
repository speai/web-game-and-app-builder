import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderReverseDay(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to reverse-day player', reverse: 'Play it backwards', png: 'Timeline PNG', hint: 'Read today’s schedule forward once, then play it backwards and notice which moments shrink when seen from the end.', status: 'This is your day, start to finish. Press play backwards when you are ready.', scene: 'Reverse-day timeline', now: 'Now playing backwards', forward: 'Forward', muted: 'Rewind sound off' }
    : { skip: '跳到倒放今天播放器', reverse: '倒放一遍', png: '时间轴 PNG', hint: '先把今天的日程顺着读一遍，再倒放它：从结尾往前看，哪些事其实没那么重要？', status: '这是一天的日程。准备好了就倒放一遍。', scene: '倒放时间轴', now: '正在倒放', forward: '正向', muted: '倒退提示音已关' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '◀', '奇趣实验室 · 倒放今天播放器', 'Curio Lab · Reverse-Day Player')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◀ ${escapeHtml(S.reverse)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <ol class="sf-list" id="dayList" reversed></ol>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="dirBadge">${escapeHtml(S.forward)}</span></div>
    <canvas id="reverseCanvas" class="sf-canvas" style="aspect-ratio:16/10" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `#dayList{margin:0}`;
  const script = `
var original=(Array.isArray(OPT.items)?OPT.items:[]).map(String).filter(Boolean);if(!original.length)original=EN?['09:00 Meeting','14:00 Coffee break']:['09:00 开会','14:00 喝咖啡'];
var sound=OPT.sound!==false;var startTime=String(OPT.startTime||'09:00');
var order=storeGet('order',null);if(!Array.isArray(order)||order.length!==original.length)order=original.slice();
var runs=storeGet('runs',0),reversedNow=storeGet('reversed',false);
function renderList(){var ol=$('#dayList');ol.innerHTML='';order.forEach(function(it,i){var li=document.createElement('li');li.textContent=it;ol.appendChild(li);});ol.reversed=reversedNow;}
function wrap(c,text,x,y,maxW){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*20);line=text[i];row++;}else line=t;}c.fillText(line,x,y+row*20);}
function draw(){var g=fitCanvas($('#reverseCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#111827');bg.addColorStop(1,'#1e1b4b');c.fillStyle=bg;c.fillRect(0,0,w,h);var pad=w*0.08,top=h*0.14,lineY=h*0.53;c.strokeStyle='rgba(255,255,255,.25)';c.lineWidth=3;c.beginPath();c.moveTo(pad,lineY);c.lineTo(w-pad,lineY);c.stroke();
if(reversedNow){var head=pad+ (w-pad*2)*0.08;c.fillStyle='#f472b6';c.beginPath();c.moveTo(head+24,lineY);c.lineTo(head,lineY-12);c.lineTo(head,lineY+12);c.closePath();c.fill();}
var n=order.length;var gap=(w-pad*2)/Math.max(1,n-1);order.forEach(function(it,i){var x=n===1?w/2:pad+i*gap;var up=i%2===0;c.strokeStyle='rgba(255,255,255,.28)';c.lineWidth=1.5;c.beginPath();c.moveTo(x,lineY);c.lineTo(x,up?lineY-h*0.12:lineY+h*0.12);c.stroke();c.fillStyle=reversedNow?'#f472b6':'#38bdf8';c.beginPath();c.arc(x,lineY,8,0,6.28);c.fill();c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=2;c.stroke();c.textAlign='center';c.fillStyle='#fff';c.font='700 '+Math.round(Math.min(15,w*0.028))+'px sans-serif';c.fillText('#'+(i+1),x,up?lineY-h*0.15:lineY+h*0.17);c.font='600 '+Math.round(Math.min(15,w*0.028))+'px sans-serif';c.fillStyle='rgba(255,255,255,.92)';c.fillText(it.length>9?it.slice(0,9)+'…':it,x,up?lineY-h*0.21:lineY+h*0.23);});
c.textAlign='left';c.fillStyle='rgba(255,255,255,.8)';c.font='700 '+Math.round(w*0.036)+'px sans-serif';c.fillText((EN?'start ':'开始 ')+startTime+' · '+(reversedNow?(EN?'PLAYING BACKWARDS':'正在倒放'):(EN?'FORWARD':'正向')),pad,h*0.12);c.fillStyle='rgba(255,255,255,.5)';c.font='11px sans-serif';c.fillText(EN?'data reviewed: schedule lines are user options · procedural audio':'数据审校：日程来自用户选项 · 程序化提示音',pad,h-14);$('#dirBadge').textContent=reversedNow?(EN?'Backwards':'倒放中'):(EN?'Forward':'正向');}
function rewindSound(){if(!sound){status(EN?'Rewind sound off':'倒退提示音已关');return;}var seq=[660,550,440,330];seq.forEach(function(f,i){playTone(f,0.16,'triangle',0.06,i*0.11);});}
on($('#primaryBtn'),'click',function(){order.reverse();reversedNow=!reversedNow;runs++;storeSet('order',order);storeSet('reversed',reversedNow);storeSet('runs',runs);rewindSound();renderList();draw();status(EN?'Played backwards · '+runs+' runs · now '+(reversedNow?'reversed':'forward'):'倒放了一遍 · 第 '+runs+' 次 · 现在'+(reversedNow?'倒着放':'正着放'));});
on($('[data-export="png"]'),'click',function(){savePng($('#reverseCanvas'),'reverse-day.png');});
renderList();draw();
markReady(function(){return {runs:runs,reversed:reversedNow,first:order[0]||'',last:order[order.length-1]||'',count:order.length};});
`;
  return renderCurio(input, { slug: 'reverse-day', css, body, script });
}
