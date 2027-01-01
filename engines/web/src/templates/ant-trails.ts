import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderAntTrails(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to ant trails sandbox', feed: 'Drop a food cluster', png: 'Trails PNG', json: 'Colony JSON', hint: 'Paint walls, food, nests or erase with the brush chips. Ants lay pheromone trails, find food, and carry it back to the nest. Drop food to watch new trails form.', status: 'The colony is waking up. Choose a brush, or drop some food.', scene: 'Ant trails sandbox', brush: 'Brush', wall: 'Wall', food: 'Food', nest: 'Nest', erase: 'Erase', delivered: 'delivered', feeds: 'feeds', tools: { wall: 'Wall', food: 'Food', nest: 'Nest', erase: 'Erase' } }
    : { skip: '跳到蚂蚁信息素沙盘', feed: '撒一片食物', png: '沙盘 PNG', json: '蚁群 JSON', hint: '先用画笔选“画墙 / 放食物 / 搬蚁巢 / 擦除”，在沙盘上点击或拖动；蚂蚁会沿信息素找路、把食物搬回巢。撒一片食物，看新路线慢慢长出来。', status: '蚁群正在醒来。选一支画笔，或者先撒点食物。', scene: '蚂蚁信息素沙盘', brush: '画笔', wall: '画墙', food: '放食物', nest: '搬蚁巢', erase: '擦除', delivered: '已搬运', feeds: '次投喂', tools: { wall: '画墙', food: '放食物', nest: '搬蚁巢', erase: '擦除' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, en ? '✦' : '蚁', '奇趣实验室 · 蚂蚁信息素沙盘', 'Curio Lab · Ant Trails Sandbox')}
<div class="sf-grid">
  <section class="sf-panel">
    <div class="sf-label"><span>${escapeHtml(S.brush)}</span><div class="sf-chips" id="toolChips">
      <button class="sf-chip" type="button" data-tool="wall">${escapeHtml(S.tools.wall)}</button>
      <button class="sf-chip" type="button" data-tool="food">${escapeHtml(S.tools.food)}</button>
      <button class="sf-chip" type="button" data-tool="nest">${escapeHtml(S.tools.nest)}</button>
      <button class="sf-chip" type="button" data-tool="erase">${escapeHtml(S.tools.erase)}</button>
    </div></div>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✿ ${escapeHtml(S.feed)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="deliverMetric">0</b><span>${escapeHtml(S.delivered)}</span></div><div class="sf-metric"><b id="feedMetric">0</b><span>${escapeHtml(S.feeds)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="antBadge">120 ants</span></div>
    <canvas id="antCanvas" class="sf-canvas" style="aspect-ratio:4/3;cursor:crosshair" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var GW=64,GH=48;var tool=String(OPT.tool||'wall');if(['wall','food','nest','erase'].indexOf(tool)<0)tool='wall';var antCount=clamp(Math.round(Number(OPT.ants)||120),20,300);var speed=clamp(Number(OPT.speed)||3,1,6);
var walls=new Uint8Array(GW*GH),food=new Float32Array(GW*GH),phero=new Float32Array(GW*GH);
var nest={x:10.5,y:36.5},ants=[],delivered=storeGet('delivered',0),feeds=storeGet('feeds',0),cv=$('#antCanvas');
var seedRng=rng('colony-v1');function idx(x,y){return y*GW+x;}function isWall(x,y){x=Math.floor(x);y=Math.floor(y);if(x<0||y<0||x>=GW||y>=GH)return true;return walls[idx(x,y)]===1;}
for(var wy=0;wy<GH;wy++){for(var wx=0;wx<GW;wx++){if(wx===0||wy===0||wx===GW-1||wy===GH-1)walls[idx(wx,wy)]=1;}}
for(var b=0;b<9;b++){var rw=4+Math.floor(seedRng()*10),rh=3+Math.floor(seedRng()*6),rx=4+Math.floor(seedRng()*(GW-rw-8)),ry=4+Math.floor(seedRng()*(GH-rh-12));for(var yy=ry;yy<ry+rh;yy++)for(var xx=rx;xx<rx+rw;xx++)walls[idx(xx,yy)]=1;}
function addFood(cx,cy,rad,amt){for(var y=Math.floor(cy-rad);y<=cy+rad;y++)for(var x=Math.floor(cx-rad);x<=cx+rad;x++){if(x<1||y<1||x>=GW-1||y>=GH-1)continue;var d=Math.hypot(x-cx,y-cy);if(d<=rad&&!walls[idx(x,y)])food[idx(x,y)]+=amt*(1-d/(rad+1)*0.5);}}
addFood(50,14,2.6,3);addFood(34,9,2.2,3);addFood(22,22,2,3);addFood(54,34,2.4,3);
function spawnAnts(){ants=[];var r=rng('ants'+antCount);for(var i=0;i<antCount;i++){var a=r()*6.28,rr=r()*1.8;var ax=nest.x+Math.cos(a)*rr,ay=nest.y+Math.sin(a)*rr;if(isWall(ax,ay)){ax=nest.x;ay=nest.y;}ants.push({x:ax,y:ay,a:r()*6.28,carry:false});}}
spawnAnts();
function cellAt(px,py){var r=cv.getBoundingClientRect();return {x:Math.floor((px-r.left)/r.width*GW),y:Math.floor((py-r.top)/r.height*GH)};}
function applyTool(cx,cy){if(cx<1||cy<1||cx>=GW-1||cy>=GH-1)return;if(tool==='wall'){walls[idx(cx,cy)]=1;food[idx(cx,cy)]=0;}else if(tool==='erase'){walls[idx(cx,cy)]=0;}else if(tool==='food'){addFood(cx,cy,1.7,2.5);}else{if(cx<2||cy<2||cx>GW-3||cy>GH-3)return;nest={x:cx+0.5,y:cy+0.5};walls[idx(cx,cy)]=0;}}
var down=false,lastCell={x:-1,y:-1};
cv.addEventListener('pointerdown',function(e){down=true;try{cv.setPointerCapture(e.pointerId);}catch(err){}var c=cellAt(e.clientX,e.clientY);lastCell=c;applyTool(c.x,c.y);});
cv.addEventListener('pointermove',function(e){if(!down)return;var c=cellAt(e.clientX,e.clientY);if(c.x===lastCell.x&&c.y===lastCell.y)return;lastCell=c;var steps=Math.max(Math.abs(c.x-lastCell.x),Math.abs(c.y-lastCell.y));for(var s=1;s<=steps;s++){applyTool(Math.round(lastCell.x+(c.x-lastCell.x)*s/steps),Math.round(lastCell.y+(c.y-lastCell.y)*s/steps));}});
cv.addEventListener('pointerup',function(){down=false;});
cv.addEventListener('pointercancel',function(){down=false;});
$$('.sf-chip',$('#toolChips')).forEach(function(b){if(b.dataset.tool===tool)b.setAttribute('aria-pressed','true');b.addEventListener('click',function(){tool=b.dataset.tool;$$('.sf-chip',$('#toolChips')).forEach(function(x){x.setAttribute('aria-pressed',x===tool?'true':'false');});status((EN?'Brush: ':'画笔：')+({wall:EN?'Wall':'画墙',food:EN?'Food':'放食物',nest:EN?'Nest':'搬蚁巢',erase:EN?'Erase':'擦除'}[tool]));});});
function wrap(c,text,x,y,maxW,lh){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;}else line=t;}c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#1c1917');bg.addColorStop(1,'#0c0a09');c.fillStyle=bg;c.fillRect(0,0,w,h);var sx=w/GW,sy=h/GH;
for(var y=0;y<GH;y++){for(var x=0;x<GW;x++){var i=idx(x,y);if(walls[i]===1){c.fillStyle='#44403c';c.fillRect(x*sx,y*sy,sx+0.6,sy+0.6);c.fillStyle='rgba(255,255,255,.08)';c.fillRect(x*sx,y*sy,sx+0.6,sy*0.25);}else{var ph=phero[i];if(ph>0.08){c.fillStyle='rgba(251,191,36,'+Math.min(0.42,ph*0.12)+')';c.fillRect(x*sx,y*sy,sx+0.6,sy+0.6);}if(food[i]>0.15){var fr=Math.sqrt(food[i])*sx*0.36;c.fillStyle='#4ade80';c.beginPath();c.arc(x*sx+sx/2,y*sy+sy/2,Math.min(sx*0.62,fr),0,6.28);c.fill();c.fillStyle='rgba(255,255,255,.35)';c.beginPath();c.arc(x*sx+sx*0.42,y*sy+sy*0.42,Math.min(sx*0.24,fr*0.4),0,6.28);c.fill();}}}}
c.fillStyle='rgba(251,146,60,.22)';c.beginPath();c.arc(nest.x*sx,nest.y*sy,Math.max(sx,sy)*2.2,0,6.28);c.fill();c.fillStyle='#fb923c';c.beginPath();c.arc(nest.x*sx,nest.y*sy,Math.max(sx,sy)*1.15,0,6.28);c.fill();c.fillStyle='#7c2d12';c.beginPath();c.arc(nest.x*sx,nest.y*sy,Math.max(sx,sy)*0.42,0,6.28);c.fill();
ants.forEach(function(a){var px=a.x*sx,py=a.y*sy;c.fillStyle=a.carry?'#fde047':'#fafaf9';c.save();c.translate(px,py);c.rotate(a.a);c.beginPath();c.ellipse(0,0,Math.max(1.8,sx*0.42),Math.max(1.1,sx*0.24),0,0,6.28);c.fill();c.beginPath();c.arc(Math.max(1.8,sx*0.42),0,Math.max(1,sx*0.2),0,6.28);c.fill();c.restore();if(a.carry){c.fillStyle='#86efac';c.beginPath();c.arc(px,py-Math.max(2,sx*0.42),Math.max(1.5,sx*0.32),0,6.28);c.fill();}});
c.fillStyle='rgba(255,255,255,.55)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText(EN?'procedural ant colony · '+antCount+' ants · '+delivered+' delivered':'程序化蚁群 · '+antCount+' 只蚂蚁 · 已搬运 '+delivered+' 份',w*0.05,h-14);$('#deliverMetric').textContent=String(delivered);$('#feedMetric').textContent=String(feeds);$('#antBadge').textContent=antCount+' ants';}
var tick=0;function sim(){tick++;for(var i=0;i<ants.length;i++){var a=ants[i];var nx=a.x+Math.cos(a.a)*0.14,ny=a.y+Math.sin(a.a)*0.14;if(isWall(nx,ny)){a.a+=1.2+Math.random()*1.8;continue;}
if(a.carry){var dx=nest.x-a.x,dy=nest.y-a.y;var want=Math.atan2(dy,dx);var diff=Math.atan2(Math.sin(want-a.a),Math.cos(want-a.a));a.a+=clamp(diff,-0.35,0.35)+(Math.random()-0.5)*0.3;if(Math.hypot(dx,dy)<1.7){a.carry=false;delivered++;if(delivered%5===0){$('#deliverMetric').textContent=String(delivered);}}}
else{a.x=nx;a.y=ny;var ci=idx(Math.floor(a.x),Math.floor(a.y));if(food[ci]>0.2){food[ci]-=0.8;a.carry=true;phero[ci]+=2.5;continue;}var lx=a.x+Math.cos(a.a-0.7)*0.9,ly=a.y+Math.sin(a.a-0.7)*0.9,rx=a.x+Math.cos(a.a+0.7)*0.9,ry=a.y+Math.sin(a.a+0.7)*0.9;var lv=isWall(lx,ly)?-1:phero[idx(Math.floor(lx),Math.floor(ly))];var rv=isWall(rx,ry)?-1:phero[idx(Math.floor(rx),Math.floor(ry))];if(lv>rv+0.05)a.a-=0.28;else if(rv>lv+0.05)a.a+=0.28;else a.a+=(Math.random()-0.5)*0.62;a.x+=Math.cos(a.a)*0.14;a.y+=Math.sin(a.a)*0.14;if(isWall(a.x,a.y)){a.x-=Math.cos(a.a)*0.14;a.y-=Math.sin(a.a)*0.14;a.a+=1.5;}var pi=idx(Math.floor(a.x),Math.floor(a.y));if(!walls[pi])phero[pi]=Math.min(12,phero[pi]+0.22);continue;}
if(!isWall(nx,ny)){a.x=nx;a.y=ny;}var pi2=idx(Math.floor(a.x),Math.floor(a.y));if(!walls[pi2])phero[pi2]=Math.min(12,phero[pi2]+0.16);}
if(tick%12===0){for(var p=0;p<phero.length;p++){if(phero[p]>0.02)phero[p]*=0.985;}}}
$$('.sf-chip',$('#toolChips')).forEach(function(b){if(b.dataset.tool===tool)b.setAttribute('aria-pressed','true');else b.setAttribute('aria-pressed','false');});
function feed(){feeds++;var r=rng('feed'+feeds);for(var k=0;k<3;k++){var fx=10+Math.floor(r()*(GW-22)),fy=6+Math.floor(r()*(GH-16));for(var tries=0;tries<20&&walls[idx(fx,fy)];tries++){fx=10+Math.floor(r()*(GW-22));fy=6+Math.floor(r()*(GH-16));}if(!walls[idx(fx,fy)])addFood(fx,fy,2.2,3.2);}storeSet('feeds',feeds);storeSet('delivered',delivered);status(EN?'Food dropped from the sky · '+feeds+' feeds':'天降食物 · 第 '+feeds+' 次投喂');}
on($('#primaryBtn'),'click',feed);
on($('[data-export="png"]'),'click',function(){savePng(cv,'ant-trails.png');});
on($('[data-export="json"]'),'click',function(){var wallsArr=[],foodArr=[];for(var i=0;i<walls.length;i++){if(walls[i])wallsArr.push(i);if(food[i]>0.1)foodArr.push([i,Math.round(food[i]*10)/10]);}saveJson({schemaVersion:1,grid:[GW,GH],nest:nest,ants:antCount,delivered:delivered,feeds:feeds,walls:wallsArr,food:foodArr,tool:tool},'ant-trails.json');});
var acc=0;function loop(){acc++;sim();if(acc%2===0)draw();requestAnimationFrame(loop);}
draw();requestAnimationFrame(loop);
markReady(function(){return {delivered:delivered,feeds:feeds,tool:tool,ants:antCount,foodCells:(function(){var n=0;for(var i=0;i<food.length;i++)if(food[i]>0.1)n++;return n;})(),nest:nest};});
`;
  return renderCurio(input, { slug: 'ant-trails', css, body, script });
}
