import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderDreamLuggage(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to dream left-luggage', dream: 'The dream', weather: 'Dream weather', seal: 'Seal as luggage tag', png: 'Tag PNG', pdf: 'Print / PDF', json: 'Dream JSON', pickup: 'Pick up', back: 'What did you bring back?', hint: 'Pick up tomorrow by local date and write what came back. Sharing views are redacted by default.', status: 'Counter open. Write last night’s dream and seal it.', scene: 'Luggage tag preview', list: 'Left luggage', weathers: { fog: 'Fog', star: 'Star rain', wind: 'Headwind', snow: 'Silent snow' } }
    : { skip: '跳到梦境寄存处', dream: '昨晚的梦', weather: '梦境天气', seal: '封存为行李牌', png: '行李牌 PNG', pdf: '打印 / PDF', json: '梦境 JSON', pickup: '取件', back: '带回了什么', hint: '次日按本地日期取件，并写一句“带回了什么”。分享默认脱敏。', status: '柜台开张。写下昨晚的梦，把它存起来。', scene: '行李牌预览', list: '寄存中', weathers: { fog: '起雾', star: '星雨', wind: '逆风', snow: '无声雪' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▣', '奇趣实验室 · 梦境寄存处', 'Curio Lab · Dream Left-Luggage')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.dream)}</span><textarea id="dreamInput" class="sf-area" maxlength="300"></textarea></label>
    <div class="sf-label"><span>${escapeHtml(S.weather)}</span><div class="sf-chips" id="weatherChips">
      <button class="sf-chip" type="button" data-w="fog">${escapeHtml(S.weathers.fog)}</button>
      <button class="sf-chip" type="button" data-w="star">${escapeHtml(S.weathers.star)}</button>
      <button class="sf-chip" type="button" data-w="wind">${escapeHtml(S.weathers.wind)}</button>
      <button class="sf-chip" type="button" data-w="snow">${escapeHtml(S.weathers.snow)}</button>
    </div></div>
    <label class="sf-label"><span>${escapeHtml(S.back)}</span><input id="returnNote" class="sf-input" maxlength="120" type="text" placeholder="…"></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✦ ${escapeHtml(S.seal)}</button>
    <div class="sf-row">
      <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
      <button class="sf-btn" type="button" data-export="pdf">⎙ ${escapeHtml(S.pdf)}</button>
      <button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button>
    </div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <p class="sf-title">${escapeHtml(S.list)}</p>
    <ul class="sf-list" id="entryList"></ul>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="tagBadge">0</span></div>
    <canvas id="tagCanvas" class="sf-canvas" style="aspect-ratio:4/5" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-list .entry{display:grid;gap:6px}.sf-list .entry .sf-row{gap:6px}.sf-picked{opacity:.72}`;
  const script = `
var dreamEl=$('#dreamInput');var DEF_DREAM='我坐着一辆由鲸鱼拉的夜班车，穿过一条会呼吸的隧道。';var DEF_DREAM_EN='I rode a night bus pulled by whales through a breathing tunnel.';var dreamSeed=String(OPT.dream||'');if(!EN&&dreamSeed===DEF_DREAM_EN)dreamSeed=DEF_DREAM;if(EN&&dreamSeed===DEF_DREAM)dreamSeed=DEF_DREAM_EN;dreamEl.value=dreamSeed;
var weather=String(OPT.weather||'fog');if(['fog','star','wind','snow'].indexOf(weather)<0)weather='fog';
var today=function(){var d=new Date();return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());};
function addDay(s){var d=new Date(s+'T00:00:00');d.setDate(d.getDate()+1);return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());}
var entries=storeGet('entries',[]);if(!Array.isArray(entries))entries=[];
var selected=0;
function current(){return entries[selected]||entries[entries.length-1]||{dream:dreamEl.value,weather:weather,dropDate:today(),pickupDate:addDay(today()),picked:false,returned:''};}
function wrap(c,text,x,y,maxW,lh,maxLines){var line='',lines=0;for(var i=0;i<text.length;i++){var test=line+text[i];if(c.measureText(test).width>maxW&&line){c.fillText(line,x,y+lines*lh);line=text[i];lines++;if(lines>=maxLines)break;}else line=test;}if(lines<maxLines&&line)c.fillText(line,x,y+lines*lh);}
function drawTag(){var g=fitCanvas($('#tagCanvas')),c=g.ctx,w=g.w,h=g.h;var e=current();c.clearRect(0,0,w,h);var grad=c.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#241b4d');grad.addColorStop(1,'#0b1020');c.fillStyle=grad;c.fillRect(0,0,w,h);c.save();c.translate(w*0.5,h*0.5);c.rotate(-0.06);var tw=w*0.78,th=h*0.7;c.fillStyle='#f6ead7';c.strokeStyle='#2b1c12';c.lineWidth=2;c.beginPath();c.roundRect(-tw/2,-th/2,tw,th,24);c.fill();c.stroke();c.fillStyle='#2b1c12';c.beginPath();c.arc(0,-th/2+22,9,0,6.28);c.fill();c.strokeStyle='#2b1c12';c.lineWidth=2;c.beginPath();c.moveTo(0,-th/2+30);c.lineTo(0,-th/2+50);c.stroke();c.fillStyle='#2b1c12';c.textAlign='center';c.font='700 '+Math.round(tw*0.085)+'px Georgia,serif';c.fillText(EN?'DREAM LEFT-LUGGAGE':'梦境寄存处',0,-th/2+82);c.font='600 '+Math.round(tw*0.052)+'px sans-serif';c.fillStyle='#7c2d12';c.fillText((String(e.weather||weather).toUpperCase())+' · '+String(e.dropDate||today()),0,-th/2+112);c.fillStyle='#2b1c12';c.textAlign='left';c.font='600 '+Math.round(tw*0.07)+'px Georgia,serif';wrap(c,String(e.dream||dreamEl.value||''),-tw*0.38,-th*0.05,tw*0.76,tw*0.1,6);if(e.returned){c.fillStyle='#9a3412';c.font='600 '+Math.round(tw*0.055)+'px sans-serif';c.fillText(EN?'Brought back: ':'带回了：',-tw*0.38,th*0.29);wrap(c,String(e.returned),-tw*0.38+tw*0.24,th*0.29,tw*0.52,tw*0.075,2);}c.fillStyle='#2b1c12';c.font='600 '+Math.round(tw*0.048)+'px monospace';c.textAlign='center';c.fillText('NO. '+String(entries.length).padStart(4,'0')+' · '+String(e.pickupDate||addDay(today())),0,th/2-30);c.strokeStyle='#2b1c12';c.lineWidth=1;c.setLineDash([4,4]);c.beginPath();c.moveTo(-tw*0.42,th/2-54);c.lineTo(tw*0.42,th/2-54);c.stroke();c.setLineDash([]);c.restore();c.fillStyle='rgba(255,255,255,.55)';c.font='11px sans-serif';c.textAlign='center';c.fillText(OPT.mask? (EN?'Local preview · shared copies are redacted':'本地预览 · 分享版本默认脱敏') : (EN?'Local preview':'本地预览'),w/2,h-14);$('#tagBadge').textContent=String(entries.length);}
function renderList(){var ul=$('#entryList');ul.innerHTML='';if(!entries.length){var li=document.createElement('li');li.textContent=EN?'No luggage yet. Seal your first dream.':'还没有行李牌，先封存第一个梦。';ul.appendChild(li);return;}entries.slice().reverse().forEach(function(e,ri){var idx=entries.length-1-ri;var li=document.createElement('li');li.className='entry'+(e.picked?' sf-picked':'');var ready=e.pickupDate<=today();var label=String(e.dream||'').slice(0,34);var head=document.createElement('div');head.textContent=(e.picked?'✓ ':'▢ ')+label+' · '+e.pickupDate;li.appendChild(head);var row=document.createElement('div');row.className='sf-row';var btn=document.createElement('button');btn.type='button';btn.className='sf-btn small';btn.textContent=e.picked?(EN?'Picked up':'已取件'):(ready?(EN?'Pick up':'取件'):(EN?'Thaws '+e.pickupDate:'待 '+e.pickupDate+' 解冻'));btn.disabled=!ready&&!e.picked;btn.addEventListener('click',function(){selected=idx;e.picked=true;e.returned=$('#returnNote').value.slice(0,120);storeSet('entries',entries);renderList();drawTag();status(EN?'Picked up and sealed what came back':'已取件，并写下带回了什么');});row.appendChild(btn);var view=document.createElement('button');view.type='button';view.className='sf-btn small ghost';view.textContent=EN?'View':'查看';view.addEventListener('click',function(){selected=idx;drawTag();});row.appendChild(view);li.appendChild(row);if(e.returned){var back=document.createElement('div');back.className='sf-note';back.textContent=(EN?'Brought back: ':'带回了：')+e.returned;li.appendChild(back);}ul.appendChild(li);});}
function seal(){var d=$('#dreamInput').value.trim()||(EN?DEF_DREAM_EN:DEF_DREAM);var e={id:Date.now(),dream:d,weather:weather,dropDate:today(),pickupDate:addDay(today()),picked:false,returned:''};entries.push(e);selected=entries.length-1;storeSet('entries',entries);renderList();drawTag();status(EN?'Sealed. Pick it up tomorrow ('+e.pickupDate+').':'已封存，明天（'+e.pickupDate+'）来取件。');}
$$('.sf-chip',$('#weatherChips')).forEach(function(b){b.addEventListener('click',function(){weather=b.dataset.w;$$('.sf-chip',$('#weatherChips')).forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false');});status(EN?'Dream weather: '+weather:'梦境天气已换好');});});
dreamEl.addEventListener('input',function(){drawTag();});
on($('#primaryBtn'),'click',seal);
on($('[data-export="png"]'),'click',function(){savePng($('#tagCanvas'),'dream-luggage.png');});
on($('[data-export="pdf"]'),'click',function(){savePdfFromCanvas($('#tagCanvas'),'dream-luggage.pdf');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,entries:entries,current:current(),redactOnShare:Boolean(OPT.mask)},'dream-luggage.json');});
var startW=String(OPT.weather||'fog');$$('.sf-chip',$('#weatherChips')).forEach(function(x){x.setAttribute('aria-pressed',x.dataset.w===startW?'true':'false');});
if(!entries.length){entries.push({id:Date.now(),dream:dreamEl.value||(EN?DEF_DREAM_EN:DEF_DREAM),weather:weather,dropDate:today(),pickupDate:addDay(today()),picked:false,returned:''});storeSet('entries',entries);}
selected=entries.length-1;renderList();drawTag();
markReady(function(){return {entries:entries.length,selected:selected,sealed:entries.length,latest:entries[entries.length-1]&&entries[entries.length-1].pickupDate};});
`;
  return renderCurio(input, { slug: 'dream-luggage', css, body, script });
}
