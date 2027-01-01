import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderHumanManual(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to human manual', owner: 'Human name', note: 'Special warning', issue: 'Print a new edition', png: 'Manual PNG', pdf: 'Manual PDF', hint: 'Fictional, just for fun — a pretend owner’s manual for a very human human.', status: 'First edition ready. Read the warnings before operating your human.', scene: 'Owner’s manual page', traits: 'Factory traits', names: { overthinking: 'Overthinking', naps: 'Instant naps', snacks: 'Snack powered', plants: 'Talks to plants' } }
    : { skip: '跳到人类使用说明书', owner: '人类名称', note: '特别警告', issue: '再印一版', png: '说明书 PNG', pdf: '说明书 PDF', hint: '给一个人类写一页正经又离谱的说明书。全部内容为虚构，仅供娱乐。', status: '第一版已印好。操作这个人类前，请先阅读警告。', scene: '说明书页面', traits: '出厂特性', names: { overthinking: '爱想太多', naps: '随时待机', snacks: '零食续航', plants: '会和植物说话' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '☰', '奇趣实验室 · 人类使用说明书', 'Curio Lab · Human Owner’s Manual')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.owner)}</span><input id="ownerInput" class="sf-input" maxlength="20" type="text"></label>
    <div class="sf-label"><span>${escapeHtml(S.traits)}</span><div class="sf-chips" id="traitChips">
      <button class="sf-chip" type="button" data-t="overthinking">${escapeHtml(S.names.overthinking)}</button>
      <button class="sf-chip" type="button" data-t="naps">${escapeHtml(S.names.naps)}</button>
      <button class="sf-chip" type="button" data-t="snacks">${escapeHtml(S.names.snacks)}</button>
      <button class="sf-chip" type="button" data-t="plants">${escapeHtml(S.names.plants)}</button>
    </div></div>
    <label class="sf-label"><span>${escapeHtml(S.note)}</span><textarea id="noteInput" class="sf-area" maxlength="140"></textarea></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">⎙ ${escapeHtml(S.issue)}</button>
    <div class="sf-row">
      <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
      <button class="sf-btn" type="button" data-export="pdf">⎙ ${escapeHtml(S.pdf)}</button>
    </div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="editionBadge">ED. 1</span></div>
    <canvas id="manualCanvas" class="sf-canvas" style="aspect-ratio:3/4" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var ownerEl=$('#ownerInput');ownerEl.value=String(OPT.owner||'Human');
var noteEl=$('#noteInput');noteEl.value=String(OPT.note||'');
var modelMap={'night-owl':['夜猫型 N-7','Night Owl N-7'],sunny:['晨光型 S-2','Sunny S-2'],snack:['零食驱动型 E-9','Snack-powered E-9']};
var model=modelMap[String(OPT.model)]||modelMap['night-owl'];
var traits=(Array.isArray(OPT.traits)?OPT.traits:[]).slice();if(!traits.length)traits=['snacks'];
var edition=storeGet('edition',1);
function lines(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas($('#manualCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);c.fillStyle='#1c1917';c.fillRect(0,0,w,h);var mx=w*0.07,my=h*0.05,mw=w*0.86,mh=h*0.9;c.fillStyle='#f5efe2';c.fillRect(mx,my,mw,mh);c.strokeStyle='#292524';c.lineWidth=2;c.strokeRect(mx,my,mw,mh);var pad=mw*0.08;
c.fillStyle='#b91c1c';c.font='800 '+Math.round(mw*0.085)+'px Georgia,serif';c.textAlign='center';c.fillText(EN?'OWNER’S MANUAL':'人类使用说明书',w/2,my+mh*0.11);c.fillStyle='#292524';c.font='600 '+Math.round(mw*0.048)+'px sans-serif';c.fillText((EN?model[1]:model[0])+' · ED. '+edition,w/2,my+mh*0.16);
c.strokeStyle='#292524';c.lineWidth=1;c.beginPath();c.moveTo(mx+pad,my+mh*0.185);c.lineTo(mx+mw-pad,my+mh*0.185);c.stroke();
c.textAlign='left';c.fillStyle='#292524';c.font='700 '+Math.round(mw*0.055)+'px sans-serif';c.fillText((EN?'Human: ':'使用人：')+String(ownerEl.value||''),mx+pad,my+mh*0.24);
c.font='600 '+Math.round(mw*0.045)+'px sans-serif';c.fillStyle='#9a3412';c.fillText(EN?'FACTORY TRAITS':'出厂特性',mx+pad,my+mh*0.3);
c.fillStyle='#292524';c.font='500 '+Math.round(mw*0.045)+'px sans-serif';traits.forEach(function(t,i){var nm={overthinking:EN?'Overthinking':'爱想太多',naps:EN?'Instant naps':'随时待机',snacks:EN?'Snack powered':'零食续航',plants:EN?'Talks to plants':'会和植物说话'}[t]||t;c.fillText('· '+nm,mx+pad,my+mh*0.345+i*mh*0.048);});
var y0=my+mh*0.57;c.fillStyle='#9a3412';c.font='700 '+Math.round(mw*0.045)+'px sans-serif';c.fillText(EN?'WARNING':'特别警告',mx+pad,y0);c.fillStyle='#292524';c.font='500 '+Math.round(mw*0.045)+'px sans-serif';lines(c,String(noteEl.value||(EN?'Do not open shopping apps after 2 a.m.':'请勿在凌晨两点打开购物软件。')),mx+pad,y0+mh*0.05,mw-pad*2,mw*0.065,4);
c.fillStyle='#78716c';c.font='600 '+Math.round(mw*0.04)+'px sans-serif';lines(c,EN?'Care: water, snacks, sunlight, and one small pointless hobby.':'保养：适量水、零食、日光，以及一项没什么用的小爱好。',mx+pad,my+mh*0.8,mw-pad*2,mw*0.06,3);
c.fillStyle='#b91c1c';c.font='700 '+Math.round(mw*0.037)+'px sans-serif';c.textAlign='center';c.fillText(EN?'FICTIONAL, JUST FOR FUN':'虚构内容 · 仅供娱乐',w/2,my+mh*0.935);
c.strokeStyle='#b91c1c';c.lineWidth=3;c.beginPath();c.arc(mx+mw-pad*1.1,my+mh*0.86,mw*0.085,0,6.28);c.stroke();c.font='700 '+Math.round(mw*0.035)+'px sans-serif';c.fillText(EN?'PASS':'已阅',mx+mw-pad*1.1,my+mh*0.865);$('#editionBadge').textContent='ED. '+edition;}
$$('.sf-chip',$('#traitChips')).forEach(function(b){b.setAttribute('aria-pressed',traits.indexOf(b.dataset.t)>=0?'true':'false');b.addEventListener('click',function(){var t=b.dataset.t;var i=traits.indexOf(t);if(i>=0)traits.splice(i,1);else traits.push(t);if(!traits.length)traits.push(t);b.setAttribute('aria-pressed',traits.indexOf(t)>=0?'true':'false');storeSet('traits',traits);draw();});});
ownerEl.addEventListener('input',function(){storeSet('owner',ownerEl.value);draw();});
noteEl.addEventListener('input',function(){storeSet('note',noteEl.value);draw();});
on($('#primaryBtn'),'click',function(){edition++;storeSet('edition',edition);draw();status(EN?'Edition '+edition+' printed — please read the warning again':'第 '+edition+' 版已印好，请再读一遍警告');});
on($('[data-export="png"]'),'click',function(){savePng($('#manualCanvas'),'human-manual.png');});
on($('[data-export="pdf"]'),'click',function(){savePdfFromCanvas($('#manualCanvas'),'human-manual.pdf');});
draw();
markReady(function(){return {edition:edition,owner:ownerEl.value,traits:traits.slice().sort().join(',')};});
`;
  return renderCurio(input, { slug: 'human-manual', css, body, script });
}
