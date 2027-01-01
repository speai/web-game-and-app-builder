import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderPartyBadge(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to party badge maker', reprint: 'Reprint with new confetti', png: 'Badge PNG', svg: 'Badge SVG', share: 'Share badge', hint: 'Type the guest’s name, pick a party role, add a slogan and an accent color. Press to reprint a new edition with fresh confetti.', status: 'The badge press is warm. Print a badge for tonight’s guest of honor.', scene: 'Party badge', guest: 'Guest', role: 'Role', slogan: 'Slogan', editions: 'editions', roles: { dj: 'DJ / Song Request Desk', chef: 'Snack Chief', host: 'Vibe Captain', photographer: 'Candid Photographer' } }
    : { skip: '跳到派对徽章制造所', reprint: '换一版彩纸重印', png: '徽章 PNG', svg: '徽章 SVG', share: '分享徽章', hint: '写下来宾名字、选一个派对角色、来一句口号和主色；每按一次都会重印一版，换一批彩纸。', status: '徽章机已经热好。给今晚的主角印一枚吧。', scene: '派对徽章', guest: '来宾', role: '角色', slogan: '口号', editions: '版', roles: { dj: '点歌台台长', chef: '冷盘指挥', host: '气氛组组长', photographer: '抓拍摄影师' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '❂', '奇趣实验室 · 派对徽章制造所', 'Curio Lab · Party Badge Maker')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">❂ ${escapeHtml(S.reprint)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="svg">◇ ${escapeHtml(S.svg)}</button></div>
    <button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-disclaimer" role="note">${en ? 'Fictional, just for fun — a party keepsake, not a real event credential or official badge.' : '虚构内容，仅供娱乐——派对纪念徽章，不是任何真实活动证件或官方徽章。'}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="guestMetric">—</b><span>${escapeHtml(S.guest)}</span></div><div class="sf-metric"><b id="edMetric">1</b><span>${escapeHtml(S.editions)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="toneBadge">#fb923c</span></div>
    <canvas id="badgeCanvas" class="sf-canvas" style="aspect-ratio:1/1" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-metric b{font-size:20px!important;word-break:break-all}`;
  const script = `
var guest=String(OPT.guest||'小满').slice(0,18);var role=String(OPT.role||'dj');var slogan=String(OPT.slogan||'今晚不许早退').slice(0,30);var tone=/^#[0-9a-fA-F]{3,8}$/.test(String(OPT.tone))?String(OPT.tone):'#fb923c';
if(['dj','chef','host','photographer'].indexOf(role)<0)role='dj';var ROLE={dj:EN?'DJ · SONG REQUEST DESK':'点歌台台长',chef:EN?'SNACK CHIEF':'冷盘指挥',host:EN?'VIBE CAPTAIN':'气氛组组长',photographer:EN?'CANDID PHOTOGRAPHER':'抓拍摄影师'};
var editions=storeGet('editions',1);if(!Number.isFinite(editions)||editions<1)editions=1;var cv=$('#badgeCanvas');var CONF=['#f472b6','#fde047','#38bdf8','#4ade80','#c084fc','#fb923c','#f87171'];
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function wrap(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createRadialGradient(w/2,h/2,w*0.1,w/2,h/2,w*0.75);bg.addColorStop(0,'#1e1b4b');bg.addColorStop(1,'#09090f');c.fillStyle=bg;c.fillRect(0,0,w,h);
var r=rng('confetti'+editions+guest);for(var i=0;i<70;i++){var x=r()*w,y=r()*h,sz=3+r()*7,a=r()*6.28;c.save();c.translate(x,y);c.rotate(a);c.globalAlpha=0.35+r()*0.55;c.fillStyle=CONF[Math.floor(r()*CONF.length)];if(i%3===0){c.beginPath();c.arc(0,0,sz*0.55,0,6.28);c.fill();}else c.fillRect(-sz,-sz*0.4,sz*2,sz*0.8);c.restore();}c.globalAlpha=1;
var cx=w/2,cy=h*0.5,R=Math.min(w,h)*0.35;c.fillStyle='rgba(0,0,0,.35)';c.beginPath();c.arc(cx+4,cy+8,R*1.16,0,6.28);c.fill();
c.fillStyle='#fdf2f8';c.beginPath();c.arc(cx,cy,R*1.16,0,6.28);c.fill();c.strokeStyle=tone;c.lineWidth=Math.max(6,w*0.018);c.beginPath();c.arc(cx,cy,R*1.16,0,6.28);c.stroke();c.strokeStyle='rgba(28,25,23,.12)';c.lineWidth=1.5;c.setLineDash([4,5]);c.beginPath();c.arc(cx,cy,R*1.08,0,6.28);c.stroke();c.setLineDash([]);
var rg=c.createRadialGradient(cx-R*0.3,cy-R*0.35,R*0.1,cx,cy,R);rg.addColorStop(0,'#fff');rg.addColorStop(0.25,tone);rg.addColorStop(1,'rgba(0,0,0,.25)');c.fillStyle=tone;c.beginPath();c.arc(cx,cy-R*0.08,R,0,6.28);c.fill();var gloss=c.createLinearGradient(cx,cy-R*1.08,cx,cy+R*0.8);gloss.addColorStop(0,'rgba(255,255,255,.38)');gloss.addColorStop(0.45,'rgba(255,255,255,.06)');gloss.addColorStop(1,'rgba(0,0,0,.25)');c.fillStyle=gloss;c.beginPath();c.arc(cx,cy-R*0.08,R,0,6.28);c.fill();
c.fillStyle='#1c1917';c.textAlign='center';c.font='700 '+Math.round(w*0.032)+'px "Noto Serif SC",sans-serif';c.fillText('★ PARTY GUEST ★',cx,cy-R*0.68);c.fillStyle='#fff';c.font='900 '+Math.round(Math.min(w*0.115,w*0.95/Math.max(2,guest.length)*1.5))+'px "Noto Serif SC",Impact,sans-serif';wrap(c,guest,cx,cy-R*0.33,R*1.5,h*0.1,2);c.fillStyle='#fff7ed';c.font='700 '+Math.round(w*0.036)+'px sans-serif';c.fillText(ROLE[role],cx,cy+R*0.23);
c.strokeStyle='rgba(255,255,255,.5)';c.lineWidth=1.5;c.beginPath();c.moveTo(cx-R*0.5,cy+R*0.33);c.lineTo(cx+R*0.5,cy+R*0.33);c.stroke();
c.fillStyle='#1c1917';c.beginPath();var rw=R*1.7,rh=h*0.12,rx=cx-rw/2,ry=cy+R*0.52;c.moveTo(rx,ry+rh/2);c.lineTo(rx+rw,ry+rh/2);c.lineTo(rx+rw-14,ry+rh);c.lineTo(rx+14,ry+rh);c.closePath();c.fill();c.fillStyle='#fef3c7';c.font='800 '+Math.round(Math.min(w*0.04,w*0.04*12/Math.max(4,slogan.length)))+'px "Noto Serif SC",serif';c.textAlign='center';c.fillText('“'+slogan+'”',cx,ry+rh*0.84);
c.fillStyle='rgba(255,255,255,.5)';c.font='600 11px sans-serif';c.textAlign='left';c.fillText('EDITION '+String(editions).padStart(2,'0')+' · PARTY BADGE PRESS',w*0.035,h-14);c.textAlign='right';c.fillText(EN?'FICTIONAL, JUST FOR FUN · procedural badge':'虚构内容，仅供娱乐 · 程序化徽章',w-w*0.035,h-14);
$('#guestMetric').textContent=guest;$('#edMetric').textContent=String(editions);$('#toneBadge').textContent=tone;}
function svgText(){var r=rng('confetti'+editions+guest);var parts=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">','<defs><radialGradient id="g" cx="50%" cy="46%" r="62%"><stop offset="0" stop-color="#1e1b4b"/><stop offset="1" stop-color="#09090f"/></radialGradient></defs>','<rect width="600" height="600" fill="url(#g)"/>'];for(var i=0;i<70;i++){var x=(r()*600).toFixed(1),y=(r()*600).toFixed(1),sz=(3+r()*7).toFixed(1),col=CONF[Math.floor(r()*CONF.length)];if(i%3===0)parts.push('<circle cx="'+x+'" cy="'+y+'" r="'+(sz*0.55)+'" fill="'+col+'" opacity="0.7"/>');else parts.push('<rect x="'+x+'" y="'+y+'" width="'+(sz*2)+'" height="'+(sz*0.8)+'" fill="'+col+'" opacity="0.7" transform="rotate('+Math.round(r()*360)+' '+x+' '+y+')"/>');}
parts.push('<circle cx="304" cy="308" r="222" fill="rgba(0,0,0,.35)"/>','<circle cx="300" cy="300" r="222" fill="#fdf2f8"/>','<circle cx="300" cy="300" r="222" fill="none" stroke="'+tone+'" stroke-width="11"/>','<circle cx="300" cy="274" r="186" fill="'+tone+'"/>','<circle cx="300" cy="274" r="186" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2"/>','<text x="300" y="150" text-anchor="middle" font-family="Georgia,serif" font-size="19" font-weight="700" fill="#1c1917">★ PARTY GUEST ★</text>','<text x="300" y="258" text-anchor="middle" font-family="Georgia,Noto Serif SC,serif" font-size="62" font-weight="900" fill="#ffffff">'+esc(guest)+'</text>','<text x="300" y="322" text-anchor="middle" font-family="sans-serif" font-size="21" font-weight="700" fill="#fff7ed">'+esc(ROLE[role])+'</text>','<rect x="92" y="375" width="416" height="58" rx="3" fill="#1c1917"/>','<text x="300" y="412" text-anchor="middle" font-family="Georgia,Noto Serif SC,serif" font-size="24" font-weight="800" fill="#fef3c7">“'+esc(slogan)+'”</text>','<text x="24" y="584" font-family="sans-serif" font-size="11" fill="rgba(255,255,255,.5)">EDITION '+String(editions).padStart(2,'0')+' · PARTY BADGE PRESS</text>','<text x="576" y="584" text-anchor="end" font-family="sans-serif" font-size="11" font-weight="700" fill="rgba(255,255,255,.62)">'+(EN?'FICTIONAL, JUST FOR FUN':'虚构内容，仅供娱乐')+'</text>','</svg>');return parts.join('');}
on($('#primaryBtn'),'click',function(){editions++;storeSet('editions',editions);draw();status(EN?'Reprinted edition '+editions+' with fresh confetti':'已重印第 '+editions+' 版，换了一批彩纸');});
on($('[data-export="png"]'),'click',function(){draw();savePng(cv,'party-badge.png');});
on($('[data-export="svg"]'),'click',function(){saveSvg(svgText(),'party-badge.svg');});
on($('[data-share]'),'click',function(){shareLink({guest:guest,role:role,slogan:slogan,tone:tone,editions:editions});status(EN?'Badge link copied.':'徽章分享链接已复制。');});
draw();
markReady(function(){return {guest:guest,role:role,slogan:slogan,tone:tone,editions:editions};});
`;
  return renderCurio(input, { slug: 'party-badge', css, body, script });
}
