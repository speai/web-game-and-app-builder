import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderNonsenseBureau(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to deadpan bureau', matter: 'Matter', signer: 'Signer', stamp: 'Stamp & issue', png: 'Notice PNG', pdf: 'Notice PDF', share: 'Share notice', hint: 'Fictional, just for fun — everything issued here is invented. No real organization is represented.', status: 'Counter ready. State the tiny matter you wish to make official.', scene: 'Official-looking notice', typeLabel: 'Document type', types: { notice: 'Notice', certificate: 'Curiosity certificate', permit: 'Temporary permit' } }
    : { skip: '跳到一本正经办事处', matter: '事由', signer: '签发人', stamp: '盖章签发', png: '公文 PNG', pdf: '公文 PDF', share: '分享公文', hint: '这里出具的全部是虚构公文，仅供娱乐，不冒用任何真实机构、公章或证件。', status: '窗口就绪。请说出你想“正式办理”的那件小事。', scene: '一本正经公文', typeLabel: '公文类型', types: { notice: '关于……的通知', certificate: '奇想资格证书', permit: '临时准许证' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▤', '奇趣实验室 · 一本正经办事处', 'Curio Lab · Deadpan Nonsense Bureau')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.matter)}</span><textarea id="matterInput" class="sf-area" maxlength="50"></textarea></label>
    <label class="sf-label"><span>${escapeHtml(S.signer)}</span><input id="signerInput" class="sf-input" maxlength="30" type="text"></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◎ ${escapeHtml(S.stamp)}</button>
    <div class="sf-row">
      <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
      <button class="sf-btn" type="button" data-export="pdf">⎙ ${escapeHtml(S.pdf)}</button>
      <button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button>
    </div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="docBadge">NO. 0001</span></div>
    <canvas id="noticeCanvas" class="sf-canvas" style="aspect-ratio:3/4" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var matterEl=$('#matterInput');matterEl.value=String(OPT.matter||'');
var signerEl=$('#signerInput');signerEl.value=String(OPT.signer||'');
var types={notice:[EN?'NOTICE':'关于……的通知',EN?'Notice concerning the following matter':'关于以下事项的通知'],certificate:['CERTIFICATE','奇想资格证书'],permit:['TEMPORARY PERMIT','临时准许证']};
var docType=String(OPT.docType||'notice');var stamps=storeGet('stamps',0);
function serial(){return 'XW-'+String(2027)+'-'+String(1000+stamps);}
function draw(){var g=fitCanvas($('#noticeCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);c.fillStyle='#e7e5e4';c.fillRect(0,0,w,h);var mx=w*0.07,my=h*0.05,mw=w*0.86,mh=h*0.9;c.fillStyle='#fffdf8';c.fillRect(mx,my,mw,mh);c.strokeStyle='#b91c1c';c.lineWidth=3;c.strokeRect(mx+7,my+7,mw-14,mh-14);var pad=mw*0.09;
c.fillStyle='#b91c1c';c.font='800 '+Math.round(mw*0.095)+'px "Noto Serif SC",Georgia,serif';c.textAlign='center';c.fillText(EN?(types[docType]||types.notice)[0]:(types[docType]||types.notice)[1],w/2,my+mh*0.14);
c.fillStyle='#292524';c.font='600 '+Math.round(mw*0.04)+'px monospace';c.fillText('XW-BUREAU · '+serial(),w/2,my+mh*0.2);
c.strokeStyle='#b91c1c';c.lineWidth=2;c.beginPath();c.moveTo(mx+pad,my+mh*0.235);c.lineTo(mx+mw-pad,my+mh*0.235);c.stroke();
c.textAlign='left';c.fillStyle='#292524';c.font='600 '+Math.round(mw*0.058)+'px "Noto Serif SC",Georgia,serif';c.fillText(EN?'Re: ':'事由：',mx+pad,my+mh*0.31);var txt=String(matterEl.value||'');var line='',row=0;for(var i=0;i<txt.length;i++){var t=line+txt[i];if(c.measureText(t).width>mw-pad*2&&line){c.fillText(line,mx+pad,my+mh*0.36+row*mw*0.075);line=txt[i];row++;if(row>=3)break;}else line=t;}if(row<3&&line)c.fillText(line,mx+pad,my+mh*0.36+row*mw*0.075);
c.font='500 '+Math.round(mw*0.045)+'px "Noto Serif SC",Georgia,serif';c.fillStyle='#44403c';c.fillText(EN?'The bureau has reviewed this matter with great seriousness and':'本办事处已对此事进行了十分严肃的考虑，现决定：',mx+pad,my+mh*0.54);c.font='700 '+Math.round(mw*0.052)+'px "Noto Serif SC",Georgia,serif';c.fillStyle='#292524';c.fillText(EN?'— Approved, for the sake of a better tiny day.':'——予以批准，以便度过更可爱的一天。',mx+pad,my+mh*0.595);
c.font='500 '+Math.round(mw*0.04)+'px sans-serif';c.fillStyle='#57534e';c.fillText((EN?'Valid until: ':'有效期至：')+String(OPT.deadline||''),mx+pad,my+mh*0.66);c.fillText((EN?'Issued by: ':'签发人：')+String(signerEl.value||''),mx+pad,my+mh*0.705);
c.save();c.translate(w/2,my+mh*0.44);c.rotate(-0.24);c.strokeStyle='rgba(185,28,28,.35)';c.lineWidth=4;c.strokeRect(-mw*0.33,-mh*0.055,mw*0.66,mh*0.11);c.fillStyle='rgba(185,28,28,.35)';c.font='800 '+Math.round(mw*0.075)+'px sans-serif';c.textAlign='center';c.fillText(EN?'FICTIONAL, JUST FOR FUN':'虚构 · 仅供娱乐',0,Math.round(mw*0.026));c.restore();
c.fillStyle='#b91c1c';c.beginPath();c.arc(mx+mw-pad*1.25,my+mh*0.82,mw*0.095,0,6.28);c.lineWidth=4;c.stroke();c.font='700 '+Math.round(mw*0.037)+'px sans-serif';c.textAlign='center';c.fillText(EN?'BUREAU':'办事处',mx+mw-pad*1.25,my+mh*0.82);c.font='600 '+Math.round(mw*0.032)+'px sans-serif';c.fillText(EN?'FICTIONAL':'虚构专用',mx+mw-pad*1.25,my+mh*0.85);
c.fillStyle='#78716c';c.font='600 '+Math.round(mw*0.035)+'px sans-serif';c.textAlign='center';c.fillText(EN?'This document is a piece of fiction. It has no legal effect.':'本公文纯属虚构，不具备任何法律效力。',w/2,my+mh*0.94);$('#docBadge').textContent='NO. '+(stamps+1);}
function issue(){stamps++;storeSet('stamps',stamps);draw();status(EN?'Stamped and issued · '+serial():'已盖章签发 · 文号 '+serial());}
matterEl.addEventListener('input',function(){storeSet('matter',matterEl.value);draw();});
signerEl.addEventListener('input',function(){storeSet('signer',signerEl.value);draw();});
on($('#primaryBtn'),'click',issue);
on($('[data-export="png"]'),'click',function(){savePng($('#noticeCanvas'),'nonsense-bureau.png');});
on($('[data-export="pdf"]'),'click',function(){savePdfFromCanvas($('#noticeCanvas'),'nonsense-bureau.pdf');});
on($('[data-share]'),'click',function(){shareLink({matter:matterEl.value,signer:signerEl.value,docType:docType,deadline:String(OPT.deadline||'')});});
draw();
markReady(function(){return {stamps:stamps,matter:matterEl.value,signer:signerEl.value,docNo:serial()};});
`;
  return renderCurio(input, { slug: 'nonsense-bureau', css, body, script });
}
