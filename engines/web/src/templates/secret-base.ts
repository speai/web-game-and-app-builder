import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderSecretBase(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to secret base pass studio', stamp: 'Stamp the steel seal', png: 'Pass PNG', print: 'Print pass', hint: 'Make a ridiculously official clearance card for your secret base: codename, role, level and expiry. Press to stamp the steel seal; print it for the door.', status: 'The card is printed but not stamped yet. A pass without a seal is just a bookmark.', scene: 'Secret base clearance pass', codename: 'Codename', role: 'Role', clearance: 'Clearance', expires: 'Expires', stamps: 'seals', roles: { builder: 'Base Builder', scout: 'Rooftop Scout', snack: 'Snack Keeper' }, levels: { A: 'Lights permitted', B: 'Lounge access', C: 'May bring friends' } }
    : { skip: '跳到秘密基地通行证工坊', stamp: '盖钢印', png: '通行证 PNG', print: '打印通行证', hint: '给秘密基地做一张一本正经的门禁卡：代号、职责、权限和有效期。按一下盖钢印，还可以直接打印出来贴门上。', status: '卡片已经印好，但还没盖钢印。没盖章的通行证只是一张书签。', scene: '秘密基地门禁卡', codename: '代号', role: '职责', clearance: '权限等级', expires: '有效期', stamps: '枚钢印', roles: { builder: '基地建造师', scout: '屋顶侦察员', snack: '零食管理员' }, levels: { A: '可开灯', B: '可进客厅', C: '可带朋友' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '⬢', '奇趣实验室 · 秘密基地通行证', 'Curio Lab · Secret Base Pass Studio')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◎ ${escapeHtml(S.stamp)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="pdf">⎙ ${escapeHtml(S.print)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-disclaimer" role="note">${en ? 'Fictional, just for fun — not an official credential or real-world document.' : '虚构内容，仅供娱乐——不是任何真实机构、门禁或官方证件。'}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="levelMetric">B</b><span>${escapeHtml(S.clearance)}</span></div><div class="sf-metric"><b id="stampMetric">0</b><span>${escapeHtml(S.stamps)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="serialBadge">SB-0000</span></div>
    <canvas id="passCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `@media print{body *{visibility:hidden}#passCanvas,#passCanvas *{visibility:visible}#passCanvas{position:fixed;left:0;top:0;width:100vw!important;height:auto!important}}`;
  const script = `
var codename=String(OPT.codename||'夜航员').slice(0,16);var role=String(OPT.role||'builder');var level=String(OPT.level||'B');if(['A','B','C'].indexOf(level)<0)level='B';if(['builder','scout','snack'].indexOf(role)<0)role='builder';var expires=String(OPT.expires||'2028-01-01');var stamps=storeGet('stamps',0);if(!Number.isFinite(stamps)||stamps<0)stamps=0;var cv=$('#passCanvas');
var ROLES={builder:EN?'BASE BUILDER':'基地建造师',scout:EN?'ROOFTOP SCOUT':'屋顶侦察员',snack:EN?'SNACK KEEPER':'零食管理员'};var LEVELS={A:EN?'Lights permitted':'可开灯',B:EN?'Lounge access':'可进客厅',C:EN?'May bring friends':'可带朋友'};
function wrap(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#0f172a');bg.addColorStop(1,'#020617');c.fillStyle=bg;c.fillRect(0,0,w,h);c.strokeStyle='rgba(56,189,248,.12)';c.lineWidth=1;for(var gx=0;gx<w;gx+=24){c.beginPath();c.moveTo(gx,0);c.lineTo(gx,h);c.stroke();}for(var gy=0;gy<h;gy+=24){c.beginPath();c.moveTo(0,gy);c.lineTo(w,gy);c.stroke();}
var bx=w*0.055,by=h*0.055,bw=w*0.89,bh=h*0.89;c.fillStyle='#0b1220';c.beginPath();c.roundRect(bx,by,bw,bh,20);c.fill();c.save();c.beginPath();c.roundRect(bx,by,bw,bh,20);c.clip();var stripe=w*0.028;for(var sx=-h;sx<w; sx+=stripe*2){c.fillStyle='#facc15';c.beginPath();c.moveTo(bx+sx,by);c.lineTo(bx+sx+stripe,by);c.lineTo(bx+sx+stripe-h*0.035,by+h*0.035);c.lineTo(bx+sx-h*0.035,by+h*0.035);c.closePath();c.fill();}c.fillStyle='#0f172a';c.fillRect(bx,by+h*0.035,bw,bh-h*0.07);c.restore();
c.fillStyle='#38bdf8';c.textAlign='left';c.font='800 '+Math.round(w*0.044)+'px "Noto Serif SC",serif';c.fillText(EN?'SECRET BASE CLEARANCE':'秘密基地 · 特别通行证',bx+w*0.045,by+h*0.135);c.fillStyle='rgba(148,163,184,.85)';c.font='600 '+Math.round(w*0.024)+'px monospace';c.fillText('ISSUED BY THE MINISTRY OF FORT BUILDING · NO EXPIRY EXCEPT THE DATE BELOW',bx+w*0.045,by+h*0.172);
c.fillStyle='#e2e8f0';c.font='600 '+Math.round(w*0.026)+'px sans-serif';c.fillText(EN?'HOLDER / 代号':'持卡人代号',bx+w*0.045,by+h*0.25);c.fillStyle='#f8fafc';c.font='900 '+Math.round(w*0.085)+'px "Noto Serif SC",Impact,serif';wrap(c,codename,bx+w*0.045,by+h*0.35,bw*0.6,h*0.085,2);
c.fillStyle='#38bdf8';c.font='700 '+Math.round(w*0.03)+'px sans-serif';c.fillText('ROLE · '+ROLES[role],bx+w*0.045,by+h*0.46);
c.fillStyle='rgba(148,163,184,.8)';c.font='600 '+Math.round(w*0.024)+'px sans-serif';c.fillText((EN?'Clearance ':'权限等级 ')+level+' · '+LEVELS[level],bx+w*0.045,by+h*0.5);c.fillText((EN?'Valid until ':'有效期至 ')+expires,bx+w*0.045,by+h*0.54);
var px=bx+bw*0.7,py=by+bh*0.37;c.fillStyle='#facc15';c.beginPath();c.arc(px,py,w*0.095,0,6.28);c.fill();c.strokeStyle='#0f172a';c.lineWidth=5;c.stroke();c.fillStyle='#0f172a';c.textAlign='center';c.font='900 '+Math.round(w*0.11)+'px Georgia,serif';c.fillText(level,px,py+w*0.04);
c.fillStyle='rgba(148,163,184,.55)';c.fillRect(bx+w*0.045,by+bh*0.6,bw*0.56,2);c.fillStyle='rgba(226,232,240,.78)';c.font='500 '+Math.round(w*0.023)+'px sans-serif';c.textAlign='left';
var rules=EN?['1. Knock three times, then say the password (which is also the password).','2. Snacks are shared; secrets are not.','3. The sofa is a fort. Respect the fort.']:['1. 进门前敲三下，并说出暗号（暗号就是暗号本身）。','2. 零食要分享，秘密不外传。','3. 沙发属于堡垒，请尊重堡垒。'];rules.forEach(function(t,i){c.fillText(t,bx+w*0.045,by+bh*0.65+i*h*0.037);});
var hx=bx+bw*0.69,hy=by+bh*0.69,hs=w*0.115;c.fillStyle='#f8fafc';c.fillRect(hx,hy,hs,hs);c.fillStyle='#0f172a';var rr=rng(codename+level+expires);for(var qy=0;qy<9;qy++)for(var qx=0;qx<9;qx++){if(rr()>0.52||qx===0&&qy===0||qx===8&&qy===0||qx===0&&qy===8)c.fillRect(hx+qx*hs/9+hs*0.02,hy+qy*hs/9+hs*0.02,hs/9*0.92,hs/9*0.92);}
c.strokeStyle='rgba(56,189,248,.65)';c.lineWidth=2;for(var f=0;f<4;f++){c.beginPath();c.ellipse(codename.length%3===1?px:bx+bw*0.62,f%2?by+bh*0.77:by+bh*0.75,w*(0.035+f*0.012),h*(0.012+f*0.012),0.2,0,6.28);c.stroke();}
if(stamps>0){c.save();c.translate(bx+bw*0.63,by+bh*0.55);c.rotate(-0.16);c.strokeStyle='rgba(248,113,113,.88)';c.lineWidth=4;c.beginPath();c.roundRect(-w*0.105,-h*0.05,w*0.21,h*0.1,8);c.stroke();c.fillStyle='rgba(248,113,113,.92)';c.textAlign='center';c.font='900 '+Math.round(w*0.04)+'px "Noto Serif SC",serif';c.fillText(EN?'SEALED ×'+stamps:'钢印 ×'+stamps,0,h*0.016);c.restore();}
c.fillStyle='rgba(148,163,184,.55)';c.textAlign='left';c.font='11px sans-serif';c.fillText(EN?'FICTIONAL, JUST FOR FUN — a silly clubhouse pass, not a real government or building credential.':'虚构内容，仅供娱乐——自制基地趣味通行证，不是任何真实机构或楼宇的凭证。',bx+w*0.045,h*0.975);
c.fillStyle='rgba(56,189,248,.7)';c.font='700 12px sans-serif';c.fillText('SPECIMEN · '+codename+' · '+level,12,h-12);$('#levelMetric').textContent=level;$('#stampMetric').textContent=String(stamps);$('#serialBadge').textContent='SB-'+String(1000+stamps).padStart(4,'0');}
on($('#primaryBtn'),'click',function(){stamps++;storeSet('stamps',stamps);draw();status(EN?'Steel seal stamped ×'+stamps+' — the door believes you now.':'钢印已盖 ×'+stamps+'——门现在相信你了。');});
on($('[data-export="png"]'),'click',function(){draw();savePng(cv,'secret-base-pass.png');});
on($('[data-export="pdf"]'),'click',function(){draw();savePdfFromCanvas(cv,'secret-base-pass.pdf');status(EN?'Pass PDF exported · print it for the clubhouse':'已导出通行证 PDF · 可以打印贴门上了');});
draw();
markReady(function(){return {codename:codename,role:role,level:level,expires:expires,stamps:stamps};});
`;
  return renderCurio(input, { slug: 'secret-base', css, body, script });
}
