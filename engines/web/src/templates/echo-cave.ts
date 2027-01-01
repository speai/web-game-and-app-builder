import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderEchoCave(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to echo cave', pulse: 'Send an echo pulse', png: 'Cave map PNG', share: 'Share expedition', hint: 'You are lost in the dark. Press the button to send an echo pulse that lights nearby walls, then click or use WASD / arrow keys to walk toward the violet exit. Reach it to log a rescue.', status: 'Pitch dark. Send an echo pulse to see the cave around you.', scene: 'Echo cave map', pulses: 'pulses', wins: 'rescues', layoutNames: { spiral: 'Spiral cave', fork: 'Forking cave', lake: 'Underground lake' }, compass: 'Compass hint is on — the exit is marked by a violet glow.', found: 'You found the exit! Rescue logged.' }
    : { skip: '跳到回声洞穴', pulse: '发出回声', png: '洞窟地图 PNG', share: '分享探险', hint: '你被困在黑暗洞穴里。按“发出回声”照亮附近的岩壁，再用点击或方向键 / WASD 走向紫色出口；走到出口就算一次脱险。', status: '四周一片漆黑。先发一声回声，看看身边的洞壁。', scene: '回声洞穴地图', pulses: '次回声', wins: '次脱险', layoutNames: { spiral: '回旋洞', fork: '岔路洞', lake: '地下湖' }, compass: '罗盘提示已开——紫色微光就是出口方向。', found: '找到出口了！已记一次脱险。' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '◐', '奇趣实验室 · 回声洞穴', 'Curio Lab · Echo Cave')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◉ ${escapeHtml(S.pulse)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="pulseMetric">0</b><span>${escapeHtml(S.pulses)}</span></div><div class="sf-metric"><b id="winMetric">0</b><span>${escapeHtml(S.wins)}</span></div><div class="sf-metric"><b id="revealMetric">0%</b><span>${en ? 'lit' : '已照亮'}</span></div></div>
    <p class="sf-note" id="compassNote">${escapeHtml(S.compass)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="layoutBadge">spiral</span></div>
    <canvas id="caveCanvas" class="sf-canvas" style="aspect-ratio:4/3;cursor:pointer" tabindex="0" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var MW=33,MH=25;var layout=String(OPT.layout||'spiral');if(['spiral','fork','lake'].indexOf(layout)<0)layout='spiral';var pct=clamp(Number(OPT.pulseRadius)||55,35,80);var showHint=OPT.showMapHint!==false;
var R=Math.round(pct/100*16)+2;var floor=new Uint8Array(MW*MH),revealed=new Uint8Array(MW*MH);var pulses=storeGet('pulses',0),wins=storeGet('wins',0);
function id(x,y){return y*MW+x;}function fl(x,y){return x>=0&&y>=0&&x<MW&&y<MH&&floor[id(x,y)]===1;}
var rngSeed='echo-'+layout+'-v2';var r=rng(rngSeed);
var CW=16,CH=12;var seen=new Uint8Array(CW*CH);var stack=[[0,0]];seen[0]=1;floor[id(1,1)]=1;
var dirs=[[1,0],[-1,0],[0,1],[0,-1]];
while(stack.length){var cur=stack[stack.length-1];var cx=cur[0],cy=cur[1];var opts=[];for(var d=0;d<4;d++){var nx=cx+dirs[d][0],ny=cy+dirs[d][1];if(nx>=0&&ny>=0&&nx<CW&&ny<CH&&!seen[ny*CW+nx])opts.push([nx,ny,dirs[d][0],dirs[d][1]]);}if(!opts.length){stack.pop();continue;}var pick=opts[Math.floor(r()*opts.length)];seen[pick[1]*CW+pick[0]]=1;floor[id(2*pick[0]+1,2*pick[1]+1)]=1;floor[id(2*cx+1+pick[2],2*cy+1+pick[3])]=1;stack.push([pick[0],pick[1]]);}
if(layout==='fork'){for(var k=0;k<26;k++){var wx=2+Math.floor(r()*(MW-4)),wy=2+Math.floor(r()*(MH-4));if((floor[id(wx-1,wy)]&&floor[id(wx+1,wy)])||(floor[id(wx,wy-1)]&&floor[id(wx,wy+1)]))floor[id(wx,wy)]=1;}}
if(layout==='lake'){for(var ly=9;ly<=15;ly++)for(var lx=10;lx<=22;lx++)floor[id(lx,ly)]=1;for(var s2=0;s2<6;s2++){floor[id(1+s2,11)]=1;floor[id(9,9+s2)]=1;}}
var start={x:1,y:1},exit={x:31,y:23};floor[id(start.x,start.y)]=1;floor[id(exit.x,exit.y)]=1;
for(var loop2=0;loop2<8;loop2++){var px2=exit.x-loop2,py2=exit.y;if(fl(px2,py2))break;floor[id(px2,py2)]=1;px2=exit.x;py2=exit.y-loop2;if(py2>=0&&fl(px2,py2))break;if(py2>=0)floor[id(px2,py2)]=1;}
var player={x:start.x,y:start.y},echo=null,flash=0,cv=$('#caveCanvas');
function litCount(){var n=0;for(var i=0;i<revealed.length;i++)if(revealed[i])n++;return n;}
function reveal(px,py,rad){var r2=Math.ceil(rad);for(var y=Math.max(0,py-r2);y<=Math.min(MH-1,py+r2);y++)for(var x=Math.max(0,px-r2);x<=Math.min(MW-1,px+r2);x++){if(Math.hypot(x-px,y-py)<=rad)revealed[id(x,y)]=1;}}
reveal(player.x,player.y,2.5);
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);c.fillStyle='#02030a';c.fillRect(0,0,w,h);var s=Math.min(w/MW,h/MH),ox=(w-s*MW)/2,oy=(h-s*MH)/2;
for(var y=0;y<MH;y++){for(var x=0;x<MW;x++){var i=id(x,y);if(!revealed[i])continue;if(floor[i]){c.fillStyle=(x+y)%2?'#0b1220':'#0d1526';c.fillRect(ox+x*s,oy+y*s,s+0.6,s+0.6);}else{c.fillStyle='#3b4a63';c.fillRect(ox+x*s,oy+y*s,s+0.6,s+0.6);c.fillStyle='rgba(255,255,255,.1)';c.fillRect(ox+x*s,oy+y*s,s+0.6,s*0.22);}}}
for(var y2=0;y2<=MH;y2+=4){c.strokeStyle='rgba(148,163,184,.05)';c.lineWidth=1;c.beginPath();c.moveTo(ox,oy+y2*s);c.lineTo(ox+MW*s,oy+y2*s);c.stroke();}
if(echo){var age=(performance.now()-echo.t)/850;if(age<1){var rr=age*R*s;c.strokeStyle='rgba(251,191,36,'+(0.75*(1-age))+')';c.lineWidth=3;c.beginPath();c.arc(ox+(echo.x+0.5)*s,oy+(echo.y+0.5)*s,rr,0,6.28);c.stroke();c.strokeStyle='rgba(251,191,36,'+(0.3*(1-age))+')';c.lineWidth=1.5;c.beginPath();c.arc(ox+(echo.x+0.5)*s,oy+(echo.y+0.5)*s,rr*0.62,0,6.28);c.stroke();}else echo=null;}
if(revealed[id(exit.x,exit.y)]){var ex=ox+(exit.x+0.5)*s,ey=oy+(exit.y+0.5)*s;var gg=c.createRadialGradient(ex,ey,1,ex,ey,s*2.2);gg.addColorStop(0,'rgba(196,181,253,.95)');gg.addColorStop(1,'rgba(139,92,246,0)');c.fillStyle=gg;c.beginPath();c.arc(ex,ey,s*2.2,0,6.28);c.fill();c.fillStyle='#ede9fe';c.font='700 '+Math.round(s*1.3)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('✦',ex,ey);}
if(showHint){var a=Math.atan2(exit.y-player.y,exit.x-player.x);var px3=ox+(player.x+0.5)*s,py3=oy+(player.y+0.5)*s;c.strokeStyle='rgba(196,181,253,.45)';c.lineWidth=2;c.setLineDash([4,4]);c.beginPath();c.moveTo(px3,py3);c.lineTo(px3+Math.cos(a)*s*2.6,py3+Math.sin(a)*s*2.6);c.stroke();c.setLineDash([]);}
var pxx=ox+(player.x+0.5)*s,pyy=oy+(player.y+0.5)*s;if(flash>0){c.strokeStyle='rgba(251,191,36,'+flash+')';c.lineWidth=2;c.beginPath();c.arc(pxx,pyy,s*(1.5+flash*2),0,6.28);c.stroke();flash-=0.04;}
var pg=c.createRadialGradient(pxx,pyy,1,pxx,pyy,s*2);pg.addColorStop(0,'rgba(251,191,36,.5)');pg.addColorStop(1,'rgba(251,191,36,0)');c.fillStyle=pg;c.beginPath();c.arc(pxx,pyy,s*2,0,6.28);c.fill();c.fillStyle='#fde68a';c.beginPath();c.arc(pxx,pyy,s*0.55,0,6.28);c.fill();c.fillStyle='#78350f';c.beginPath();c.arc(pxx,pyy,s*0.22,0,6.28);c.fill();
c.textBaseline='alphabetic';c.fillStyle='rgba(226,232,240,.62)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText((EN?'pulse ':'回声 ')+pulses+' · '+(EN?'radius ':'半径 ')+R+' · '+(EN?'exit lit ':'出口照亮 ')+(revealed[id(exit.x,exit.y)]?'yes':'no'),ox+8,oy+16);
c.fillStyle='rgba(255,255,255,.4)';c.font='11px sans-serif';c.fillText(EN?'echo cave · procedural maze · click / WASD to walk':'回声洞穴 · 程序化迷宫 · 点击 / WASD 移动',ox+8,oy+MH*s-8);
$('#pulseMetric').textContent=String(pulses);$('#winMetric').textContent=String(wins);$('#revealMetric').textContent=Math.round(litCount()/(MW*MH)*100)+'%';$('#layoutBadge').textContent=layout;}
function pulse(){pulses++;echo={x:player.x,y:player.y,t:performance.now()};reveal(player.x,player.y,R);flash=1;storeSet('pulses',pulses);draw();status(EN?'Echo sent · radius '+R+' cells · pulse '+pulses:'回声发出 · 照亮半径 '+R+' 格 · 第 '+pulses+' 次');}
function move(dx,dy){var nx=player.x+dx,ny=player.y+dy;if(!fl(nx,ny))return false;player.x=nx;player.y=ny;reveal(nx,ny,1.8);flash=1;if(nx===exit.x&&ny===exit.y){wins++;storeSet('wins',wins);status(EN?'You found the exit! Rescue #'+wins+' logged.':'找到出口了！已记第 '+wins+' 次脱险。');draw();return true;}draw();return true;}
on($('#primaryBtn'),'click',pulse);
cv.addEventListener('click',function(e){var r=cv.getBoundingClientRect();var s=Math.min(r.width/MW,r.height/MH);var ox=(r.width-s*MW)/2,oy=(r.height-s*MH)/2;var cx=Math.floor((e.clientX-r.left-ox)/s),cy=Math.floor((e.clientY-r.top-oy)/s);var dx=cx-player.x,dy=cy-player.y;if(Math.abs(dx)>=Math.abs(dy)&&Math.abs(dx)>0)move(dx>0?1:-1,0);else if(Math.abs(dy)>0)move(0,dy>0?1:-1);});
window.addEventListener('keydown',function(e){var k=e.key;if(k==='ArrowLeft'||k==='a'||k==='A'){move(-1,0);}else if(k==='ArrowRight'||k==='d'||k==='D'){move(1,0);}else if(k==='ArrowUp'||k==='w'||k==='W'){move(0,-1);}else if(k==='ArrowDown'||k==='s'||k==='S'){move(0,1);}});
on($('[data-export="png"]'),'click',function(){draw();savePng(cv,'echo-cave.png');});
on($('[data-share]'),'click',function(){shareLink({layout:layout,radius:pct,pulses:pulses,wins:wins,seed:rngSeed});status(EN?'Expedition link copied.':'探险链接已复制。');});
(function loop(){if(echo||flash>0)draw();requestAnimationFrame(loop);})();draw();
markReady(function(){return {pulses:pulses,wins:wins,lit:litCount(),player:player.x+','+player.y,exit:exit.x+','+exit.y,layout:layout,radius:R};});
`;
  return renderCurio(input, { slug: 'echo-cave', css, body, script });
}
