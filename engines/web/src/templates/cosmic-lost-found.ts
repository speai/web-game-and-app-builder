import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderCosmicLostFound(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to cosmic lost and found', pair: 'Match with a galaxy', png: 'Lost-poster PNG', share: 'Share cosmic notice', hint: 'Every lost thing has a matching galaxy. Fill in what vanished and where it was last seen; press to file a cosmic notice.', status: 'The observatory desk is open. What have you lost today?', scene: 'Cosmic lost & found notice', item: 'Lost item', place: 'Last seen', galaxy: 'Galaxy match', filings: 'filings' }
    : { skip: '跳到宇宙失物招领处', pair: '配对星系', png: '失物启事 PNG', share: '分享宇宙启事', hint: '每件走丢的东西，都在宇宙里对应着一个星系。填上丢了什么、最后在哪见过，按一下即可挂失。', status: '天文台失物窗口开着了。今天丢了什么？', scene: '宇宙失物启事', item: '丢失物品', place: '最后出现', galaxy: '匹配星系', filings: '份启事' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '✧', '奇趣实验室 · 宇宙失物招领处', 'Curio Lab · Cosmic Lost & Found')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✧ ${escapeHtml(S.pair)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-disclaimer" role="note">${en ? 'Fictional, just for fun — a whimsical cosmic notice, not a real lost-property record.' : '虚构内容，仅供娱乐——这是一张奇想宇宙启事，不是真实失物招领记录。'}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="filingMetric">0</b><span>${escapeHtml(S.filings)}</span></div><div class="sf-metric"><b id="galaxyMetric">—</b><span>${escapeHtml(S.galaxy)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="galaxyBadge">pinwheel</span></div>
    <canvas id="cosmicCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var item=String(OPT.item||'一只总也找不到的袜子').slice(0,40);var place=String(OPT.place||'洗衣机深处').slice(0,40);var galaxy=String(OPT.galaxy||'orb');if(['orb','whirl','dust'].indexOf(galaxy)<0)galaxy='orb';
var filings=storeGet('filings',0),phase=storeGet('phase',0),cv=$('#cosmicCanvas');var GAL={orb:[EN?'Pinwheel Galaxy':'风车星系',EN?'Pinwheel':'风车'],whirl:[EN?'Whirlpool Galaxy':'旋涡星系',EN?'Whirlpool':'旋涡'],dust:[EN?'Dust Lane Galaxy':'尘埃带星系',EN?'Dust lane':'尘埃带']};
var shared=readShare();if(shared&&shared.item)item=String(shared.item).slice(0,40);if(shared&&shared.place)place=String(shared.place).slice(0,40);if(shared&&shared.galaxy&&GAL[shared.galaxy])galaxy=shared.galaxy;
function wrap(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function drawGalaxy(c,cx,cy,R){var r=rng('cosmos'+(phase+filings));var bg=c.createRadialGradient(cx,cy,2,cx,cy,R*1.4);bg.addColorStop(0,'rgba(167,139,250,.35)');bg.addColorStop(0.5,'rgba(59,130,246,.12)');bg.addColorStop(1,'rgba(2,6,23,0)');c.fillStyle=bg;c.fillRect(cx-R*1.5,cy-R*1.5,R*3,R*3);c.fillStyle='#fff';for(var s=0;s<90;s++){var a=r()*6.28,d=Math.sqrt(r())*R*1.35;c.globalAlpha=0.25+r()*0.75;c.beginPath();c.arc(cx+Math.cos(a)*d,cy+Math.sin(a)*d*0.7,0.5+r()*1.6,0,6.28);c.fill();}c.globalAlpha=1;
var arms=galaxy==='dust'?2:galaxy==='whirl'?3:4;var tint=galaxy==='dust'?['#fde68a','#fb923c','#f472b6']:galaxy==='whirl'?['#93c5fd','#c4b5fd','#f0abfc']:['#67e8f9','#a7f3d0','#fbcfe8'];
for(var arm=0;arm<arms;arm++){for(var p=0;p<160;p++){var t=p/160;var ang=arm*6.28/arms+t*(galaxy==='whirl'?4.6:3.4)+r()*0.12;var dist=t*R*(0.95+r()*0.1);var x=cx+Math.cos(ang)*dist,y=cy+Math.sin(ang)*dist*0.62;c.fillStyle=tint[(arm+p)%tint.length];c.globalAlpha=0.16+(1-t)*0.5;c.beginPath();c.arc(x,y,0.8+r()*2.2*(1-t*0.5),0,6.28);c.fill();}}c.globalAlpha=1;c.fillStyle='#fff7ed';c.beginPath();c.arc(cx,cy,R*0.075,0,6.28);c.fill();var core=c.createRadialGradient(cx,cy,0,cx,cy,R*0.35);core.addColorStop(0,'rgba(255,255,255,.8)');core.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=core;c.beginPath();c.arc(cx,cy,R*0.35,0,6.28);c.fill();if(galaxy==='dust'){c.save();c.translate(cx,cy);c.rotate(0.45);c.fillStyle='rgba(2,6,23,.55)';c.beginPath();c.ellipse(0,0,R*0.9,R*0.12,0,0,6.28);c.fill();c.restore();}}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#050816');bg.addColorStop(1,'#111827');c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle='rgba(255,255,255,.6)';var rs=rng('stars');for(var i=0;i<70;i++){c.globalAlpha=0.2+rs()*0.7;c.beginPath();c.arc(rs()*w,rs()*h*0.62,0.5+rs()*1.3,0,6.28);c.fill();}c.globalAlpha=1;drawGalaxy(c,w*0.68,h*0.4,Math.min(w*0.25,h*0.32));
c.fillStyle='#f8fafc';c.textAlign='left';c.font='800 '+Math.round(w*0.045)+'px sans-serif';c.fillText(EN?'COSMIC LOST & FOUND':'宇宙失物招领启事',w*0.06,h*0.1);c.fillStyle='#a5b4fc';c.font='600 '+Math.round(w*0.026)+'px sans-serif';c.fillText('NOTICE NO. '+String(1000+filings+phase).padStart(4,'0'),w*0.06,h*0.145);
c.fillStyle='rgba(15,23,42,.82)';c.beginPath();c.roundRect(w*0.06,h*0.62,w*0.88,h*0.31,14);c.fill();c.strokeStyle='rgba(165,180,252,.35)';c.lineWidth=1.5;c.stroke();
c.fillStyle='#c7d2fe';c.font='700 '+Math.round(w*0.028)+'px sans-serif';c.fillText(EN?'LOST ITEM':'丢失物品',w*0.09,h*0.675);c.fillStyle='#fff';c.font='700 '+Math.round(w*0.04)+'px "Noto Serif SC",serif';wrap(c,item,w*0.09,h*0.715,w*0.82,w*0.045,2);
c.fillStyle='#c7d2fe';c.font='700 '+Math.round(w*0.028)+'px sans-serif';c.fillText(EN?'LAST SEEN':'最后出现',w*0.09,h*0.78);c.fillStyle='#e0e7ff';c.font='600 '+Math.round(w*0.034)+'px "Noto Serif SC",serif';wrap(c,place,w*0.09,h*0.815,w*0.56,w*0.04,1);
c.fillStyle='#fde68a';c.font='700 '+Math.round(w*0.03)+'px sans-serif';c.textAlign='right';c.fillText('→ '+(EN?GAL[galaxy][0]:GAL[galaxy][0]),w*0.91,h*0.82);c.fillStyle='rgba(199,210,254,.6)';c.font='11px sans-serif';c.textAlign='left';c.fillText(EN?'FICTIONAL, JUST FOR FUN · a whimsical cosmic notice · procedural illustration':'虚构内容，仅供娱乐 · 奇想宇宙启事 · 纯程序化插画',w*0.06,h-14);$('#filingMetric').textContent=String(filings);$('#galaxyMetric').textContent=EN?GAL[galaxy][1]:GAL[galaxy][0];$('#galaxyBadge').textContent=galaxy;}
on($('#primaryBtn'),'click',function(){filings++;phase++;storeSet('filings',filings);storeSet('phase',phase);draw();status(EN?'Filed cosmic notice No. '+String(1000+filings+phase).padStart(4,'0')+' → matched '+(EN?GAL[galaxy][1]:GAL[galaxy][0]):'已挂失第 '+filings+' 份 · 配对：'+GAL[galaxy][0]);});
on($('[data-export="png"]'),'click',function(){savePng(cv,'cosmic-lost-found.png');});
on($('[data-share]'),'click',function(){shareLink({item:item,place:place,galaxy:galaxy,filings:filings});status(EN?'Cosmic notice link copied.':'宇宙启事链接已复制。');});
draw();
markReady(function(){return {filings:filings,phase:phase,item:item,place:place,galaxy:galaxy};});
`;
  return renderCurio(input, { slug: 'cosmic-lost-found', css, body, script });
}
