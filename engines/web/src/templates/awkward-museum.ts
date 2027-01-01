import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderAwkwardMuseum(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to museum of awkward moments', story: 'The awkward moment', year: 'Year', frame: 'Frame & accession', png: 'Exhibit label PNG', share: 'Share redacted link', hint: 'Write a small awkward moment, pick a gallery and year. Shared links never include your story text.', status: 'The gallery is quiet. Frame a small embarrassment and give it a wall.', scene: 'Museum exhibit label', gallery: 'Gallery', halls: { daily: 'Daily Mishaps', public: 'Public Places', digital: 'Internet Relics' }, redacted: 'Private story redacted in shared links.' }
    : { skip: '跳到社死博物馆', story: '那件小尴尬', year: '年份', frame: '装裱入馆', png: '展签 PNG', share: '分享脱敏链接', hint: '写下一件小尴尬，选展厅和年份。分享链接默认脱敏，不会带上你的原文。', status: '展厅很安静。把一件小尴尬装裱起来，给它一面墙。', scene: '博物馆展签', gallery: '展厅', halls: { daily: '日常失误厅', public: '公共场合厅', digital: '互联网考古厅' }, redacted: '分享链接已默认隐去原文。' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▧', '奇趣实验室 · 社死博物馆', 'Curio Lab · Museum of Awkward Moments')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.story)}</span><textarea id="storyInput" class="sf-area" maxlength="220"></textarea></label>
    <div class="sf-label"><span>${escapeHtml(S.gallery)}</span><div class="sf-chips" id="hallChips">
      <button class="sf-chip" type="button" data-h="daily">${escapeHtml(S.halls.daily)}</button>
      <button class="sf-chip" type="button" data-h="public">${escapeHtml(S.halls.public)}</button>
      <button class="sf-chip" type="button" data-h="digital">${escapeHtml(S.halls.digital)}</button>
    </div></div>
    <label class="sf-label"><span>${escapeHtml(S.year)}</span><input id="yearInput" class="sf-input" maxlength="8" type="text"></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">▣ ${escapeHtml(S.frame)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="accBadge">No. 0</span></div>
    <canvas id="museumCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var storyEl=$('#storyInput');storyEl.value=String(OPT.story||'');
var yearEl=$('#yearInput');yearEl.value=String(OPT.year||'2026');
var hall=String(OPT.hall||'daily');if(['daily','public','digital'].indexOf(hall)<0)hall='daily';
var shared=readShare();if(shared&&shared.year)yearEl.value=String(shared.year).slice(0,8);if(shared&&shared.hall)hall=shared.hall;
var accession=storeGet('accession',0);if(accession<1)accession=1;
var HALLS={daily:[EN?'Daily Mishaps':'日常失误厅','DAILY'],public:[EN?'Public Places':'公共场合厅','PUBLIC'],digital:[EN?'Internet Relics':'互联网考古厅','DIGITAL']};
function wrap(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas($('#museumCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#3f1d2e');bg.addColorStop(1,'#120c18');c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle='#f5ead7';c.beginPath();c.roundRect(w*0.08,h*0.12,w*0.84,h*0.76,8);c.fill();c.strokeStyle='#b45309';c.lineWidth=3;c.stroke();c.fillStyle='#b45309';c.textAlign='left';c.font='700 '+Math.round(w*0.035)+'px sans-serif';c.fillText((HALLS[hall]||HALLS.daily)[EN?1:0]+' · '+String(yearEl.value||''),w*0.14,h*0.22);c.fillStyle='#1c1917';c.font='800 '+Math.round(w*0.067)+'px Georgia,serif';c.fillText(EN?'Exhibit No. '+accession:'展品 No. '+accession,w*0.14,h*0.33);c.strokeStyle='#d6d3d1';c.lineWidth=1;c.beginPath();c.moveTo(w*0.14,h*0.37);c.lineTo(w*0.86,h*0.37);c.stroke();
c.font='italic 600 '+Math.round(w*0.058)+'px Georgia,"Noto Serif SC",serif';c.fillStyle='#292524';var text=String(storyEl.value||'');wrap(c,'“'+text+'”',w*0.14,h*0.49,w*0.72,w*0.075,3);c.font='600 '+Math.round(w*0.04)+'px sans-serif';c.fillStyle='#57534e';c.fillText(EN?'Curator’s note:':'策展人按语：',w*0.14,h*0.73);c.font='500 '+Math.round(w*0.038)+'px sans-serif';c.fillStyle='#44403c';wrap(c,EN?'Once framed and lit, even an embarrassment becomes a small sculpture.':'装进画框、打上灯以后，尴尬也会变成一件小雕塑。',w*0.14,h*0.79,w*0.72,w*0.055,2);$('#accBadge').textContent='No. '+accession;}
$$('.sf-chip',$('#hallChips')).forEach(function(b){b.setAttribute('aria-pressed',b.dataset.h===hall?'true':'false');b.addEventListener('click',function(){hall=b.dataset.h;$$('.sf-chip',$('#hallChips')).forEach(function(x){x.setAttribute('aria-pressed',x===hall?'true':'false');});storeSet('hall',hall);draw();status(EN?'Gallery changed':'展厅已更换');});});
storyEl.addEventListener('input',function(){storeSet('story',storyEl.value);draw();});
yearEl.addEventListener('input',function(){storeSet('year',yearEl.value);draw();});
on($('#primaryBtn'),'click',function(){accession++;storeSet('accession',accession);storeSet('hall',hall);draw();status(EN?'Exhibit No. '+accession+' is now on the wall':'展品 No. '+accession+' 已上墙');});
on($('[data-export="png"]'),'click',function(){savePng($('#museumCanvas'),'awkward-museum.png');});
on($('[data-share]'),'click',function(){shareLink({hall:hall,year:yearEl.value,redacted:true,note:EN?'story redacted':'原文已隐去'});status(EN?'Shared link hides your story.':'分享链接已默认隐去原文。');});
draw();
markReady(function(){return {accession:accession,hall:hall,year:yearEl.value,storyLength:storyEl.value.length};});
`;
  return renderCurio(input, { slug: 'awkward-museum', css, body, script });
}
