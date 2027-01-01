import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderGamePressKit(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to game press kit maker', edition: 'Re-layout next edition', png: 'Press kit PNG', print: 'Print press kit', hint: 'Fill in the game title, genre, platforms, hook and website in the config; press to set a fresh edition and export a one-page press kit.', status: 'The press kit sheet is ready. Print it or export a PNG for media.', scene: 'One-page game press kit', editionLabel: 'editions', platforms: 'Platforms', website: 'Website', genre: 'Genre', game: 'Game', hook: 'One-line hook', fact: 'Fact sheet', platformNames: { web: 'Web', pc: 'PC', mobile: 'Mobile' } }
    : { skip: '跳到游戏 Press Kit 工坊', edition: '重排下一版', png: 'Press Kit PNG', print: '打印 Press Kit', hint: '在配置里填游戏名、类型、平台、一句话卖点和官网；按一下重新排版，导出标准一页式媒体资料包。', status: '资料页已经铺好。打印出来，或导出 PNG 发给媒体。', scene: '一页式游戏 Press Kit', editionLabel: '版', platforms: '平台', website: '官网', genre: '类型', game: '游戏名', hook: '一句话卖点', fact: '资料栏', platformNames: { web: 'Web', pc: 'PC', mobile: 'Mobile' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▣', '奇趣实验室 · 游戏 Press Kit 工坊', 'Curio Lab · Game Press Kit Maker')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">▣ ${escapeHtml(S.edition)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="pdf">⎙ ${escapeHtml(S.print)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="edMetric">1</b><span>${escapeHtml(S.editionLabel)}</span></div><div class="sf-metric"><b id="platMetric">—</b><span>${escapeHtml(S.platforms)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="themeBadge">A</span></div>
    <canvas id="pressCanvas" class="sf-canvas" style="aspect-ratio:4/5" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `@media print{body *{visibility:hidden}#pressCanvas,#pressCanvas *{visibility:visible}#pressCanvas{position:fixed;left:0;top:0;width:100vw!important;height:auto!important}}
.sf-metric b{font-size:20px!important;word-break:break-all}`;
  const script = `
var title=String(OPT.title||'纸月亮快递').slice(0,30);var genre=String(OPT.genre||'治愈系纸艺平台跳跃').slice(0,40);var hook=String(OPT.hook||'把一封迟到了十年的信，送到月亮背面。').slice(0,120);var site=String(OPT.site||'https://example.com/paper-moon').slice(0,120);
var plats=OPT.platforms;if(typeof plats==='string')plats=plats.split(',');if(!Array.isArray(plats))plats=['web','pc'];plats=plats.map(String);if(!plats.length)plats=['web'];
var PLAT={web:EN?'Web':'网页',pc:'PC',mobile:EN?'Mobile':'手机'};var editions=storeGet('editions',1);if(!Number.isFinite(editions)||editions<1)editions=1;var cv=$('#pressCanvas');
var THEMES=[['#6366f1','#22d3ee','#0f172a'],['#f97316','#f43f5e','#1c1917'],['#10b981','#84cc16','#052e16']];
function wrapLines(c,text,maxW){var lines=[],line='';for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){lines.push(line);line=text[i];}else line=t;}if(line)lines.push(line);return lines;}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var th=THEMES[(editions-1)%THEMES.length];var c1=th[0],c2=th[1],dark=th[2];var bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,dark);bg.addColorStop(1,'#020617');c.fillStyle=bg;c.fillRect(0,0,w,h);
var b1=c.createRadialGradient(w*0.85,h*0.12,10,w*0.85,h*0.12,w*0.55);b1.addColorStop(0,c1);b1.addColorStop(1,'rgba(0,0,0,0)');c.globalAlpha=0.55;c.fillStyle=b1;c.fillRect(0,0,w,h*0.6);var b2=c.createRadialGradient(w*0.1,h*0.55,10,w*0.1,h*0.55,w*0.4);b2.addColorStop(0,c2);b2.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=b2;c.fillRect(0,0,w,h*0.85);c.globalAlpha=1;
var m=w*0.075,inner=w-m*2;c.strokeStyle='rgba(255,255,255,.16)';c.lineWidth=1.5;c.strokeRect(m*0.55,m*0.55,w-m*1.1,h-m*1.1);
c.fillStyle=c2;c.font='800 '+Math.round(w*0.03)+'px monospace';c.textAlign='left';c.fillText('PRESS KIT · 媒体资料包',m+m*0.4,m*1.55);c.textAlign='right';c.fillStyle='rgba(255,255,255,.6)';c.fillText('EDITION '+String(editions).padStart(2,'0')+' · '+(EN?'ONE PAGE':'一页式'),w-m-m*0.4,m*1.55);
c.textAlign='left';c.fillStyle='#fff';var fs=Math.min(w*0.13,w*0.112*8/Math.max(4,title.length));c.font='900 '+Math.round(fs)+'px "Noto Serif SC",Impact,serif';var tl=wrapLines(c,title,inner);if(tl.length>2){tl=tl.slice(0,2);tl[1]=tl[1].slice(0,-1)+'…';}var ty=h*0.19;tl.forEach(function(ln,i){c.fillText(ln,m,ty+i*fs*1.12);});var afterTitle=ty+(tl.length-1)*fs*1.12+fs*0.55;
c.fillStyle=c2;c.font='700 '+Math.round(w*0.038)+'px "Noto Serif SC",sans-serif';c.fillText(genre,m,afterTitle);
var px=m,py=afterTitle+h*0.035;c.font='700 '+Math.round(w*0.028)+'px sans-serif';plats.forEach(function(p){var label=PLAT[p]||p.toUpperCase();var tw2=c.measureText(label).width+w*0.045;c.fillStyle='rgba(255,255,255,.1)';c.beginPath();c.roundRect(px,py,tw2,h*0.042,20);c.fill();c.strokeStyle='rgba(255,255,255,.35)';c.lineWidth=1.5;c.stroke();c.fillStyle='#fff';c.fillText(label,px+w*0.0225,py+h*0.03);px+=tw2+w*0.018;});
var qy=h*0.49;c.fillStyle='rgba(255,255,255,.07)';c.beginPath();c.roundRect(m,qy,inner,h*0.17,16);c.fill();c.strokeStyle=c1;c.lineWidth=3;c.stroke();c.fillStyle=c2;c.font='800 '+Math.round(w*0.026)+'px sans-serif';c.fillText(EN?'ONE-LINE HOOK':'一句话卖点',m+w*0.035,qy+h*0.04);c.fillStyle='#f8fafc';c.font='italic 700 '+Math.round(w*0.042)+'px "Noto Serif SC",serif';var hlines=wrapLines(c,'“'+hook+'”',inner-w*0.07);hlines.slice(0,3).forEach(function(ln,i){c.fillText(ln,m+w*0.035,qy+h*0.085+i*h*0.042);});
var fy=h*0.7;c.fillStyle='#fff';c.font='800 '+Math.round(w*0.032)+'px sans-serif';c.fillText(EN?'FACT SHEET':'资料栏 / FACT SHEET',m,fy);c.fillStyle=c2;c.fillRect(m,fy+h*0.012,inner,2);
var rows=[[EN?'Game':'游戏名',title],[EN?'Genre':'类型',genre],[EN?'Platforms':'平台',plats.map(function(p){return PLAT[p]||p;}).join(' / ')],[EN?'Website':'官网',site]];
var ry=fy+h*0.055;rows.forEach(function(r){c.fillStyle='rgba(255,255,255,.55)';c.font='600 '+Math.round(w*0.027)+'px sans-serif';c.fillText(r[0],m,ry);c.fillStyle='#e2e8f0';c.font='600 '+Math.round(w*0.029)+'px sans-serif';c.textAlign='right';var v=r[1];while(c.measureText(v).width>inner*0.7&&v.length>4)v=v.slice(0,-2)+'…';c.fillText(v,w-m,ry);c.textAlign='left';c.strokeStyle='rgba(255,255,255,.1)';c.lineWidth=1;c.beginPath();c.moveTo(m,ry+h*0.014);c.lineTo(w-m,ry+h*0.014);c.stroke();ry+=h*0.043;});
c.fillStyle='rgba(255,255,255,.42)';c.font='600 11px sans-serif';c.fillText(EN?'One-page press kit generated locally · press assets placeholder · no external images':'一页式媒体资料包 · 本地生成 · 媒体素材占位 · 无外部图片',m,h-m*0.45);
c.fillStyle='rgba(255,255,255,.3)';c.textAlign='right';c.fillText('SPECFORGE PRESS',w-m,h-m*0.45);c.textAlign='left';
$('#edMetric').textContent=String(editions);$('#platMetric').textContent=plats.join('+');$('#themeBadge').textContent=['A','B','C'][(editions-1)%3];}
on($('#primaryBtn'),'click',function(){editions++;storeSet('editions',editions);draw();status(EN?'Press kit edition '+editions+' laid out':'Press Kit 已重排到第 '+editions+' 版');});
on($('[data-export="png"]'),'click',function(){draw();savePng(cv,'game-press-kit.png');});
on($('[data-export="pdf"]'),'click',function(){draw();savePdfFromCanvas(cv,'game-press-kit.pdf');status(EN?'Press kit PDF exported — send it to the press':'已导出 Press Kit PDF · 可以直接发给媒体了');});
draw();
markReady(function(){return {editions:editions,title:title,platforms:plats.join(','),theme:['A','B','C'][(editions-1)%3]};});
`;
  return renderCurio(input, { slug: 'game-press-kit', css, body, script });
}
