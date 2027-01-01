import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderSubscriptionMonsters(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to subscription monsters', renew: 'Renew one month', png: 'Ledger PNG', csv: 'CSV', json: 'JSON', hint: 'Every subscription is a little monster nibbling your wallet. Each renewal adds a month to the ledger so you can see the yearly damage.', status: 'The monsters are lined up on the ledger. Count them before you renew.', scene: 'Subscription monsters ledger', monthly: 'Monthly', yearly: 'Yearly', renewals: 'renewals', spent: 'renewed total', currencySymbols: { cny: '¥', usd: '$', eur: '€' }, none: 'No subscriptions parsed — add lines like “Video 25”.' }
    : { skip: '跳到订阅小怪兽', renew: '续费一个月', png: '账本 PNG', csv: 'CSV 表格', json: 'JSON 数据', hint: '每个订阅都是一只啃钱包的小怪兽。每点一次“续费一个月”，账本会累加一个月，让你看清一年到底被吃掉多少。', status: '小怪兽们已经在账本上排好队。续费前先数一数。', scene: '订阅小怪兽账本', monthly: '每月', yearly: '每年', renewals: '次续费', spent: '续费累计', currencySymbols: { cny: '¥', usd: '$', eur: '€' }, none: '还没有解析出订阅——按“视频会员 25”这样的格式写。' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '₪', '奇趣实验室 · 订阅小怪兽', 'Curio Lab · Subscription Monsters')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">₪ ${escapeHtml(S.renew)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="csv">▤ ${escapeHtml(S.csv)}</button><button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="monthMetric">0</b><span>${escapeHtml(S.monthly)}</span></div><div class="sf-metric"><b id="yearMetric">0</b><span>${escapeHtml(S.yearly)}</span></div><div class="sf-metric"><b id="renewMetric">0</b><span>${escapeHtml(S.renewals)}</span></div><div class="sf-metric"><b id="spentMetric">0</b><span>${escapeHtml(S.spent)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="countBadge">0 pets</span></div>
    <canvas id="monsterCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var cur=String(OPT.currency||'cny');if(['cny','usd','eur'].indexOf(cur)<0)cur='cny';var SYM={cny:'¥',usd:'$',eur:'€'};var cute=OPT.cute!==false;
var raw=(Array.isArray(OPT.subs)?OPT.subs:[]).map(String);var subs=[];
raw.forEach(function(line){var m=line.trim().match(/^(.*?)[\\s:：]+([0-9]+(?:\\.[0-9]+)?)\\s*$/);if(m&&m[1].trim())subs.push({name:m[1].trim(),price:Number(m[2])});else if(line.trim())subs.push({name:line.trim(),price:0});});
if(subs.length>8)subs=subs.slice(0,8);
var monthly=subs.reduce(function(a,s){return a+s.price;},0);var yearly=monthly*12;var renewals=storeGet('renewals',0);if(!Number.isFinite(renewals)||renewals<0)renewals=0;
var COLORS=['#f472b6','#38bdf8','#4ade80','#facc15','#c084fc','#fb923c','#f87171','#2dd4bf'];var cv=$('#monsterCanvas');
function fmt(n){return SYM[cur]+(Math.round(n*100)/100).toFixed(2);}
function wrap(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function drawMonster(c,x,y,r,color,idx){c.save();c.fillStyle=color;c.strokeStyle='#1c1917';c.lineWidth=3;if(cute){c.beginPath();c.arc(x,y,r,0,6.28);c.fill();c.stroke();c.beginPath();c.moveTo(x-r*0.75,y-r*0.55);c.lineTo(x-r*0.55,y-r*1.05);c.lineTo(x-r*0.2,y-r*0.86);c.closePath();c.fill();c.stroke();c.beginPath();c.moveTo(x+r*0.75,y-r*0.55);c.lineTo(x+r*0.55,y-r*1.05);c.lineTo(x+r*0.2,y-r*0.86);c.closePath();c.fill();c.stroke();}else{c.beginPath();c.roundRect(x-r,y-r,r*2,r*2,6);c.fill();c.stroke();c.beginPath();c.moveTo(x-r*0.7,y-r);c.lineTo(x-r*0.95,y-r*1.3);c.lineTo(x-r*0.25,y-r);c.closePath();c.fill();c.stroke();c.beginPath();c.moveTo(x+r*0.7,y-r);c.lineTo(x+r*0.95,y-r*1.3);c.lineTo(x+r*0.25,y-r);c.closePath();c.fill();c.stroke();}
c.fillStyle='#fff';[-0.35,0.35].forEach(function(d){c.beginPath();c.arc(x+d*r,y-r*0.12,r*0.22,0,6.28);c.fill();c.stroke();});c.fillStyle='#1c1917';[-0.35,0.35].forEach(function(d){c.beginPath();c.arc(x+d*r+idx*0.8-1,y-r*0.1,r*0.09,0,6.28);c.fill();});c.beginPath();c.arc(x,y+r*0.22,r*0.28,0.15,Math.PI-0.15);c.stroke();c.fillStyle='#fff';c.beginPath();c.moveTo(x-r*0.13,y+r*0.31);c.lineTo(x+r*0.13,y+r*0.31);c.lineTo(x,y+r*0.44);c.closePath();c.fill();c.stroke();c.restore();}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#fff7ed');bg.addColorStop(1,'#fde68a');c.fillStyle=bg;c.fillRect(0,0,w,h);
c.strokeStyle='rgba(120,53,15,.18)';c.lineWidth=1;for(var gy=0;gy<h;gy+=28){c.beginPath();c.moveTo(0,gy);c.lineTo(w,gy);c.stroke();}
c.fillStyle='#78350f';c.textAlign='left';c.font='800 '+Math.round(w*0.05)+'px "Noto Serif SC",serif';c.fillText(EN?'SUBSCRIPTION MONSTERS':'订阅小怪兽账本',w*0.06,h*0.11);c.fillStyle='#9a3412';c.font='600 '+Math.round(w*0.03)+'px sans-serif';c.fillText(EN?'they look cute. they eat monthly.':'它们看起来很可爱，啃起钱包来按月算。',w*0.06,h*0.16);
var n=subs.length;var maxPrice=Math.max(1,monthly);if(!n){c.fillStyle='#92400e';c.font='600 '+Math.round(w*0.04)+'px sans-serif';wrap(c,EN?'No subscriptions parsed — add lines like “Video 25”.':'还没有解析出订阅——按“视频会员 25”这样的格式写。',w*0.06,h*0.35,w*0.88,w*0.055,3);}
var areaX=w*0.06,areaY=h*0.2,areaW=w*0.88,areaH=h*0.54;
subs.forEach(function(s,i){var cols=Math.min(4,n);var cw=areaW/cols;var col=i%cols,row=Math.floor(i/cols);var cx=areaX+col*cw+cw/2,cy=areaY+row*(areaH/Math.ceil(n/4))+areaH/Math.ceil(n/4)*0.45;var r=Math.min(cw*0.2,(areaH/Math.ceil(n/4))*0.24)*(0.72+s.price/maxPrice*0.42);drawMonster(c,cx,cy,r,COLORS[i%COLORS.length],i);c.fillStyle='#431407';c.textAlign='center';c.font='700 '+Math.round(Math.min(w*0.03,17))+'px sans-serif';c.fillText(s.name.length>7?s.name.slice(0,7)+'…':s.name,cx,cy+r*1.65);c.fillStyle='#b45309';c.font='600 '+Math.round(Math.min(w*0.027,15))+'px sans-serif';c.fillText(fmt(s.price)+(EN?'/mo':'/月'),cx,cy+r*1.65+Math.round(w*0.034));});
c.fillStyle='rgba(120,53,15,.92)';c.beginPath();c.roundRect(w*0.06,h*0.77,w*0.88,h*0.17,16);c.fill();c.fillStyle='#fef3c7';c.textAlign='left';c.font='700 '+Math.round(w*0.032)+'px sans-serif';c.fillText(EN?'MONTHLY':'每月合计',w*0.09,h*0.815);c.font='800 '+Math.round(w*0.06)+'px sans-serif';c.fillText(fmt(monthly),w*0.09,h*0.875);c.fillStyle='#fde68a';c.font='700 '+Math.round(w*0.032)+'px sans-serif';c.fillText(EN?'YEARLY':'每年合计',w*0.42,h*0.815);c.font='800 '+Math.round(w*0.06)+'px sans-serif';c.fillText(fmt(yearly),w*0.42,h*0.875);c.fillStyle='#fdba74';c.font='700 '+Math.round(w*0.03)+'px sans-serif';c.textAlign='right';c.fillText((EN?'renewals ':'已续费 ')+renewals+(EN?' mo':' 个月'),w*0.91,h*0.825);c.fillText((EN?'renewed total ':'续费累计 ')+fmt(renewals*monthly),w*0.91,h*0.875);c.fillStyle='rgba(120,53,15,.55)';c.font='11px sans-serif';c.textAlign='left';c.fillText(EN?'procedural ledger monsters · currency '+cur:'程序化账本小怪兽 · 货币 '+cur,w*0.06,h*0.975);
$('#monthMetric').textContent=fmt(monthly);$('#yearMetric').textContent=fmt(yearly);$('#renewMetric').textContent=String(renewals);$('#spentMetric').textContent=fmt(renewals*monthly);$('#countBadge').textContent=n+' pets';}
on($('#primaryBtn'),'click',function(){renewals++;storeSet('renewals',renewals);draw();status(EN?'Renewed one month · '+renewals+' renewals · '+fmt(renewals*monthly)+' spent':'续费一个月 · 已续 '+renewals+' 个月 · 累计 '+fmt(renewals*monthly));});
on($('[data-export="png"]'),'click',function(){draw();savePng(cv,'subscription-monsters.png');});
on($('[data-export="csv"]'),'click',function(){var rows=[['name','monthly','yearly']];subs.forEach(function(s){rows.push([s.name,s.price,s.price*12]);});rows.push(['TOTAL',monthly,yearly]);saveCsv(rows,'subscription-monsters.csv');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,currency:cur,cute:cute,renewals:renewals,monthly:monthly,yearly:yearly,spent:renewals*monthly,subscriptions:subs},'subscription-monsters.json');});
draw();
markReady(function(){return {count:subs.length,monthly:monthly,yearly:yearly,renewals:renewals,spent:renewals*monthly,currency:cur};});
`;
  return renderCurio(input, { slug: 'subscription-monsters', css, body, script });
}
