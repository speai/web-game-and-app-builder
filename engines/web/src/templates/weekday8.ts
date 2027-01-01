import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderWeekday8(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to weekday eight bank', deposit: 'Deposit (minutes)', memo: 'Deposit note', save: 'Deposit & mint one hour', png: 'Passbook PNG', share: 'Share passbook', hint: 'Deposit minutes into your weekday-eight account. Every 60 minutes mints one hour that only exists outside the seven-day week.', status: 'Your weekday-eight account is open. Deposit a few minutes of rest.', scene: 'Weekday 8 passbook', balance: 'Credits', tx: 'entries', today: 'Today is weekday 7. The eighth day is yours to mint.', weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', '8th'], zhWeek: ['一', '二', '三', '四', '五', '六', '日', '八'] }
    : { skip: '跳到星期八银行', deposit: '本次存入（分钟）', memo: '存入备注', save: '存入并铸一小时', png: '存折 PNG', share: '分享存折', hint: '把零碎时间存进星期八账户：每满 60 分钟，就能铸出一个只属于你的“星期八”。', status: '星期八账户已开立。先存一点休息时间吧。', scene: '星期八存折', balance: '额度', tx: '笔', today: '今天是一周的第 7 天，第 8 天由你自己铸。', weekdays: ['周一', '周二', '周三', '周四', '周五', '周六', '周日', '星期八'], zhWeek: ['一', '二', '三', '四', '五', '六', '日', '八'] };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '⑧', '奇趣实验室 · 星期八银行', 'Curio Lab · Weekday Eight Bank')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.deposit)} <b id="depositVal">30</b></span><input id="depositRange" type="range" min="5" max="120" step="5"></label>
    <label class="sf-label"><span>${escapeHtml(S.memo)}</span><input id="memoInput" class="sf-input" type="text" maxlength="32"></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">⑧ ${escapeHtml(S.save)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="balanceMetric">0</b><span>${escapeHtml(S.balance)}</span></div><div class="sf-metric"><b id="txMetric">0</b><span>${escapeHtml(S.tx)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="savedBadge">+0 min</span></div>
    <canvas id="weekdayCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-label input[type="range"]{width:100%;accent-color:var(--brand);padding:0;min-height:28px}`;
  const script = `
var dR=$('#depositRange'),memoEl=$('#memoInput');dR.value=String(clamp(Math.round(Number(OPT.deposit)||30),5,120));memoEl.value=String(OPT.memo||'');
var balance=storeGet('balance',Number(OPT.balance)||0);if(typeof balance!=='number'||!Number.isFinite(balance))balance=Number(OPT.balance)||0;
var tx=storeGet('tx',0),entries=storeGet('entries',[]);if(!Array.isArray(entries))entries=[];var lastDeposit=0;
function draw(){var g=fitCanvas($('#weekdayCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#1e1b4b');bg.addColorStop(1,'#0f172a');c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle='#fef3c7';c.beginPath();c.roundRect(w*0.08,h*0.08,w*0.84,h*0.84,18);c.fill();c.strokeStyle='#b45309';c.lineWidth=3;c.stroke();c.fillStyle='#78350f';c.textAlign='center';c.font='800 '+Math.round(w*0.058)+'px sans-serif';c.fillText(EN?'WEEKDAY 8 PASSBOOK':'星期八银行 · 存折',w/2,h*0.17);
var days=EN?['Mon','Tue','Wed','Thu','Fri','Sat','Sun','8th']:['周一','周二','周三','周四','周五','周六','周日','星期八'];for(var i=0;i<8;i++){var cw=w*0.092,gap=w*0.012,x=w*0.11+i*(cw+gap);var eighth=i===7;c.fillStyle=eighth?'#7c3aed':i===6?'rgba(217,119,6,.18)':'rgba(120,53,15,.08)';c.beginPath();c.roundRect(x,h*0.24,cw,h*0.15,8);c.fill();c.fillStyle=eighth?'#fff':'#78350f';c.font='700 '+Math.round(Math.min(w*0.026,13))+'px sans-serif';c.fillText(days[i],x+cw/2,h*0.33);if(eighth){c.fillStyle='#fde68a';c.font='800 '+Math.round(w*0.034)+'px sans-serif';c.fillText('★',x+cw/2,h*0.29);}}
c.fillStyle='#78350f';c.font='700 '+Math.round(w*0.05)+'px sans-serif';c.textAlign='left';c.fillText((EN?'Balance: ':'可用额度：')+balance.toFixed(1)+(EN?' h':' 小时'),w*0.13,h*0.53);c.fillStyle='#57534e';c.font='600 '+Math.round(w*0.04)+'px sans-serif';c.fillText((EN?'Latest deposit: ':'最近存入：')+lastDeposit+(EN?' min':' 分钟')+(memoEl.value?' · '+memoEl.value:''),w*0.13,h*0.62);c.fillStyle='#7c3aed';c.font='800 '+Math.round(w*0.06)+'px sans-serif';c.fillText('+'+(lastDeposit/60).toFixed(1)+' h → 8th',w*0.13,h*0.73);c.fillStyle='#78716c';c.font='500 '+Math.round(w*0.034)+'px sans-serif';c.fillText(EN?'Today is only weekday 7 — the 8th day is yours to mint.':'今天才第 7 天，第 8 天由你铸。',w*0.13,h*0.82);c.fillStyle='#a16207';c.font='600 11px sans-serif';c.fillText((EN?'entries: ':'交易笔数：')+tx+' · '+(entries[entries.length-1]?(EN?'last: ':'最近：')+entries[entries.length-1].memo:''),w*0.13,h*0.88);$('#balanceMetric').textContent=balance.toFixed(1);$('#txMetric').textContent=String(tx);$('#savedBadge').textContent='+'+lastDeposit+' min';$('#depositVal').textContent=dR.value;}
dR.addEventListener('input',draw);
on($('#primaryBtn'),'click',function(){var min=Number(dR.value);var credit=min/60;balance=Math.round((balance+credit)*100)/100;tx++;lastDeposit=min;var e={min:min,credit:credit,memo:String(memoEl.value||'').trim()||String(OPT.memo||'')};entries.push(e);if(entries.length>24)entries.shift();storeSet('balance',balance);storeSet('tx',tx);storeSet('entries',entries);playTone(523,0.1,'triangle',0.05);playTone(784,0.16,'triangle',0.05,0.09);draw();status(EN?'Minted +'+credit.toFixed(2)+' hours · balance '+balance.toFixed(2)+' h':'已铸入 +'+credit.toFixed(2)+' 小时 · 账户余额 '+balance.toFixed(2)+' 小时');});
on($('[data-export="png"]'),'click',function(){savePng($('#weekdayCanvas'),'weekday8.png');});
on($('[data-share]'),'click',function(){shareLink({balance:balance,tx:tx,last:lastDeposit,memo:lastDeposit?String(memoEl.value||''):''});});
draw();
markReady(function(){return {balance:balance,tx:tx,lastDeposit:lastDeposit,deposit:Number(dR.value),memo:memoEl.value};});
`;
  return renderCurio(input, { slug: 'weekday8', css, body, script });
}
