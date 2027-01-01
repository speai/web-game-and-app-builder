import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderWordAquarium(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to word aquarium', tank: 'Tank', feed: 'Feed the fish', png: 'Aquarium PNG', json: 'Word library JSON', share: 'Share tank', load: 'Import word list (.txt)', hint: 'Each word becomes a letter-fish shaped by its own hash. Feed them, plant kelp, collect a field guide.', status: 'The water is still. Drop a few words and wake the fish.', scene: 'Word aquarium canvas' }
    : { skip: '跳到词海水族馆', tank: '鱼缸', feed: '投喂鱼群', png: '水族馆 PNG', json: '词库 JSON', share: '分享鱼缸', load: '导入词表（.txt）', hint: '每个词会按自己的哈希长成一条字母鱼；可以投喂、种水草、翻图鉴。', status: '水还是静的。放几个词，把鱼群叫醒。', scene: '词海水族馆画布' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '◈', '奇趣实验室 · 词海水族馆', 'Curio Lab · Word Aquarium')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">● ${escapeHtml(S.feed)}</button>
    <div class="sf-row">
      <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
      <button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button>
      <button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button>
    </div>
    <label class="sf-label"><span>${escapeHtml(S.load)}</span><input id="importFile" class="sf-input" type="file" accept=".txt,.csv,text/plain" data-import="file"></label>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <ul class="sf-list" id="fishList" aria-label="${escapeHtml(S.tank)}"></ul>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="fishBadge">0 fish</span></div>
    <canvas id="tankCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-list li b{color:var(--brand)}`;
  const script = `
var words=(Array.isArray(OPT.words)?OPT.words:[]).slice(0,16).map(String);if(!words.length)words=['月光的背面','会飞的鲸'];
var shared=readShare();if(shared&&Array.isArray(shared.words)&&shared.words.length)words=shared.words.slice(0,16).map(String);
var water=String(OPT.tone||'#0ea5e9');
var fishes=[],foods=[],feeds=0,kelp=3;
function mkFish(w,i){var h=hashStr(w);var r=rng(h);var hue=(h%360);var len=22+Math.min(26,w.length*4);return {word:w,len:len,hue:hue,x:0.12+r()*0.76,y:0.18+r()*0.62,vx:(r()<.5?-1:1)*(0.018+r()*0.016),vy:(r()-.5)*0.012,phase:r()*6.28,letters:Array.from(w).slice(0,8)};}
function resetFish(){fishes=words.map(mkFish);var ul=$('#fishList');ul.innerHTML='';fishes.forEach(function(f){var li=document.createElement('li');li.innerHTML='<b>'+String(f.letters.join('')).replace(/</g,'&lt;')+'</b> · '+f.len+' cm';ul.appendChild(li);});$('#fishBadge').textContent=fishes.length+' fish';}
resetFish();
function draw(t){var g=fitCanvas($('#tankCanvas')),c=g.ctx,w=g.w,h=g.h;var grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,water);grad.addColorStop(1,'#041424');c.fillStyle=grad;c.fillRect(0,0,w,h);c.fillStyle='rgba(255,255,255,.06)';for(var b=0;b<14;b++){c.beginPath();c.arc((b*97+w*0.2+t*0.01)%w,(b*53+h*0.7-t*0.02+h*2)%h,2+b%4,0,6.28);c.fill();}
for(var k=0;k<kelp;k++){var kx=w*(0.18+k*0.32);c.strokeStyle='rgba(45,212,191,.55)';c.lineWidth=5;c.beginPath();c.moveTo(kx,h);for(var y=h;y>h*0.55;y-=12)c.lineTo(kx+Math.sin(y*0.05+t*0.001+k)*16,y);c.stroke();}
for(var fi=0;fi<foods.length;fi++){var fd=foods[fi];c.fillStyle='#fde68a';c.beginPath();c.arc(fd.x*w,fd.y*h,3.5,0,6.28);c.fill();}
for(var i=0;i<fishes.length;i++){var f=fishes[i];var target=null,best=9;for(var j=0;j<foods.length;j++){var dx=foods[j].x-f.x,dy=foods[j].y-f.y,d2=dx*dx+dy*dy;if(d2<best){best=d2;target=foods[j];if(d2<0.004){foods.splice(j,1);j--;}}}if(target){f.vx+=(target.x-f.x)*0.0005;f.vy+=(target.y-f.y)*0.0005;}else{f.vx+=Math.sin(t*0.001+f.phase)*0.00015;f.vy+=Math.cos(t*0.0012+f.phase)*0.00015;}f.vx=clamp(f.vx,-0.035,0.035);f.vy=clamp(f.vy,-0.025,0.025);f.x+=f.vx;f.y+=f.vy;if(f.x<0.06||f.x>0.94)f.vx*=-1;if(f.y<0.1||f.y>0.9)f.vy*=-1;f.x=clamp(f.x,0.06,0.94);f.y=clamp(f.y,0.1,0.9);
var px=f.x*w,py=f.y*h,dir=f.vx>=0?1:-1;c.save();c.translate(px,py);c.scale(dir,1);c.fillStyle='hsl('+f.hue+',72%,62%)';c.beginPath();c.ellipse(0,0,f.len,f.len*0.44,0,0,6.28);c.fill();c.beginPath();c.moveTo(-f.len*0.9,0);c.lineTo(-f.len*1.55,-f.len*0.38);c.lineTo(-f.len*1.55,f.len*0.38);c.closePath();c.fill();c.fillStyle='#0b1220';c.beginPath();c.arc(f.len*0.55,-f.len*0.1,3,0,6.28);c.fill();c.fillStyle='rgba(255,255,255,.82)';c.font='700 '+Math.max(8,Math.round(f.len*0.36))+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(f.letters.join(''),-f.len*0.12,0);c.restore();}
c.fillStyle='rgba(255,255,255,.65)';c.font='12px sans-serif';c.textAlign='left';c.fillText(EN?'Feed '+(feeds):'已投喂 '+feeds+' 次',12,20);}
function loop(t){draw(t);requestAnimationFrame(loop);}
on($('#primaryBtn'),'click',function(){feeds++;for(var i=0;i<(Number(OPT.feed)||3);i++)foods.push({x:0.2+Math.random()*0.6,y:0.15+Math.random()*0.5});storeSet('words',words);status(EN?'Food dropped — '+fishes.length+' fish are curious':'鱼食落水了，'+fishes.length+' 条鱼围了过来');});
on($('[data-export="png"]'),'click',function(){savePng($('#tankCanvas'),'word-aquarium.png');toast(EN?'Aquarium PNG saved':'水族馆图已保存');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,words:words,feeds:feeds,fish:fishes.map(function(f){return {word:f.word,hue:f.hue,len:f.len};})},'word-aquarium.json');});
on($('[data-share]'),'click',function(){shareLink({words:words});});
readTextFile($('#importFile'),function(text,name){var lines=String(text).split(/\\r?\\n|,/).map(function(s){return s.trim();}).filter(Boolean).slice(0,16);if(lines.length){words=lines;resetFish();storeSet('words',words);status(EN?'Imported '+words.length+' words from '+name:'已从 '+name+' 导入 '+words.length+' 个词');}});
requestAnimationFrame(loop);
markReady(function(){return {feeds:feeds,words:words.join('|'),food:foods.length,fish:fishes.length};});
`;
  return renderCurio(input, { slug: 'word-aquarium', css, body, script });
}
