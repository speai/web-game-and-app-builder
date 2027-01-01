import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderLifeNutrition(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to life nutrition label', stamp: 'Generate & certify label', png: 'Label PNG', csv: 'CSV', json: 'JSON', hint: 'Each thing you did today becomes an ingredient on a nutrition label: focus protein, coffee caffeine, a walk vitamin D, scrolling sugar. Press to certify a fresh label.', status: 'Today’s ingredients are on the counter. Press the button to print a nutrition label.', scene: 'Daily life nutrition label', servings: 'labels certified', joy: 'Joy index', events: 'events', date: 'Date', ingredients: 'Ingredients', nutrients: 'Nutrients', joyCol: 'Joy', tags: { focus: 'Focus protein', caffeine: 'Coffee caffeine', sunlight: 'Vitamin D', meal: 'Warm carbs', sugar: 'Dopamine sugar', rest: 'Slow fiber', move: 'Oxygen walk' } }
    : { skip: '跳到今日生活营养成分表', stamp: '生成并盖章', png: '成分表 PNG', csv: 'CSV 表格', json: 'JSON 数据', hint: '把今天做过的事变成一张生活营养成分表：专注是蛋白质，咖啡是咖啡因，散步是维生素 D，刷手机是快乐糖。按一下生成并盖章。', status: '今天的原料都摆在台面上了。按一下，打出营养成分表。', scene: '今日生活营养成分表', servings: '张已盖章', joy: '快乐指数', events: '件事', date: '日期', ingredients: '配料（今天做过的事）', nutrients: '营养成分', joyCol: '快乐值', tags: { focus: '专注蛋白', caffeine: '咖啡提神因', sunlight: '散步维生素D', meal: '热碳水', sugar: '多巴胺快乐糖', rest: '慢生活纤维', move: '氧气步行盐' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, en ? '✦' : '皿', '奇趣实验室 · 今日生活营养成分表', 'Curio Lab · Life Nutrition Label')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">▣ ${escapeHtml(S.stamp)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="csv">▤ ${escapeHtml(S.csv)}</button><button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="joyMetric">60%</b><span>${escapeHtml(S.joy)}</span></div><div class="sf-metric"><b id="stampMetric">0</b><span>${escapeHtml(S.servings)}</span></div><div class="sf-metric"><b id="eventMetric">0</b><span>${escapeHtml(S.events)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="dateBadge">2027-01-01</span></div>
    <canvas id="labelCanvas" class="sf-canvas" style="aspect-ratio:3/4" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var raw=(Array.isArray(OPT.events)?OPT.events:[]).map(String).filter(Boolean).slice(0,12);if(!raw.length)raw=EN?['Coffee right after waking']:['早起喝了一杯咖啡'];var date=String(OPT.date||'2027-01-01');var baseJoy=clamp(Number(OPT.joy)||60,0,100);
var stamps=storeGet('stamps',0);if(!Number.isFinite(stamps)||stamps<0)stamps=0;var cv=$('#labelCanvas');
function classify(t){var s=t.toLowerCase();if(/咖啡|coffee|茶|tea|能量/.test(s))return {key:'caffeine',delta:6};if(/专注|工作|学习|写作|读书|focus|work|study/.test(s))return {key:'focus',delta:12};if(/早起|晨跑|跑步|运动|walk|散步|gym/.test(s))return {key:'sunlight',delta:14};if(/午饭|晚饭|早饭|吃|餐|meal|lunch|dinner|breakfast/.test(s))return {key:'meal',delta:9};if(/刷手机|短视频|游戏|熬夜|scroll|game/.test(s))return {key:'sugar',delta:-8};if(/睡|休息|发呆|nap|rest/.test(s))return {key:'rest',delta:7};return {key:'move',delta:4};}
var TAG={focus:EN?'Focus protein':'专注蛋白',caffeine:EN?'Coffee caffeine':'咖啡提神因',sunlight:EN?'Walk vitamin D':'散步维生素D',meal:EN?'Warm carbs':'热碳水',sugar:EN?'Dopamine sugar':'多巴胺快乐糖',rest:EN?'Slow-life fiber':'慢生活纤维',move:EN?'Oxygen salt':'氧气步行盐'};
var items=raw.map(function(t){var c=classify(t);return {text:t,key:c.key,tag:TAG[c.key],delta:c.delta};});var deltaSum=items.reduce(function(a,b){return a+b.delta;},0);var joy=clamp(baseJoy+deltaSum,0,100);
function wrap(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#f8fafc');bg.addColorStop(1,'#e2e8f0');c.fillStyle=bg;c.fillRect(0,0,w,h);var m=w*0.06;c.fillStyle='#0f172a';c.fillRect(m,m,w-m*2,h-m*2);c.fillStyle='#fffdf7';c.fillRect(m+8,m+8,w-m*2-16,h-m*2-16);
var x=m+w*0.045,ww=w-m*2-w*0.09;c.fillStyle='#0f172a';c.textAlign='left';c.font='900 '+Math.round(w*0.072)+'px "Noto Serif SC",Impact,sans-serif';c.fillText(EN?'LIFE NUTRITION':'生活营养成分表',x,m+h*0.075);c.font='700 '+Math.round(w*0.034)+'px sans-serif';c.fillText(EN?'DAILY LABEL · '+date:'每日一张 · '+date,x,m+h*0.105);
c.fillStyle='#0f172a';c.fillRect(x,m+h*0.12,ww,6);
c.fillStyle='#334155';c.font='600 '+Math.round(w*0.028)+'px sans-serif';c.fillText((EN?'Servings certified today: ':'今日已盖章：')+stamps+' · '+(EN?'Joy index ':'快乐指数 ')+joy+'%',x,m+h*0.15);
var y=m+h*0.185;c.fillStyle='#0f172a';c.font='800 '+Math.round(w*0.03)+'px sans-serif';c.fillText(EN?'INGREDIENTS — what you did today':'配料表——今天做过的事',x,y);y+=h*0.022;
var n=Math.max(1,items.length);var rowH1=Math.min(h*0.034,h*0.22/n);c.font='600 '+Math.round(Math.min(w*0.027,w*0.027*5/n))+'px sans-serif';
items.forEach(function(it){c.fillStyle='#475569';c.textAlign='left';var t=it.text;while(c.measureText('• '+t).width>ww*0.68&&t.length>2)t=t.slice(0,-2)+'…';c.fillText('• '+t,x,y);c.textAlign='right';c.fillStyle=it.delta>=0?'#15803d':'#be123c';c.font='700 '+Math.round(Math.min(w*0.026,w*0.026*5/n))+'px sans-serif';c.fillText((EN?'joy ':'快乐 ')+(it.delta>=0?'+':'')+it.delta+'%',x+ww,y);c.textAlign='left';c.font='600 '+Math.round(Math.min(w*0.027,w*0.027*5/n))+'px sans-serif';y+=rowH1;});
c.fillStyle='#0f172a';c.fillRect(x,y-h*0.008,ww,4);y+=h*0.032;c.font='800 '+Math.round(w*0.03)+'px sans-serif';c.fillText(EN?'NUTRIENTS — emotional value per event':'营养成分表——每件事的情绪含量',x,y);y+=h*0.034;
var rowH2=Math.min(h*0.034,h*0.23/n);var barW=ww*0.26;
items.forEach(function(it){c.fillStyle='#1f2937';c.textAlign='left';c.font='700 '+Math.round(Math.min(w*0.026,w*0.026*5/n))+'px sans-serif';c.fillText(it.tag,x,y);var pct=clamp((it.delta+12)/30,0.08,1);c.fillStyle='rgba(15,23,42,.1)';c.fillRect(x+ww*0.36,y-h*0.022,barW,h*0.02);c.fillStyle=it.delta>=0?'#16a34a':'#e11d48';c.fillRect(x+ww*0.36,y-h*0.022,barW*pct,h*0.02);c.fillStyle='#64748b';c.textAlign='right';c.font='600 '+Math.round(Math.min(w*0.024,w*0.024*5/n))+'px sans-serif';c.fillText((EN?'joy ':'快乐 ')+(it.delta>=0?'+':'')+it.delta+'%',x+ww,y);c.textAlign='left';y+=rowH2;});
var by=h*0.8;c.fillStyle='#0f172a';c.fillRect(x,by,ww,5);c.font='900 '+Math.round(w*0.045)+'px "Noto Serif SC",serif';c.fillText((EN?'JOY INDEX ':'今日快乐指数 ')+joy+'%',x,by+h*0.05);c.fillStyle='rgba(15,23,42,.12)';c.beginPath();c.roundRect(x,by+h*0.065,ww,h*0.035,8);c.fill();var grad=c.createLinearGradient(x,0,x+ww,0);grad.addColorStop(0,'#38bdf8');grad.addColorStop(0.6,'#facc15');grad.addColorStop(1,'#fb7185');c.fillStyle=grad;c.beginPath();c.roundRect(x,by+h*0.065,ww*joy/100,h*0.035,8);c.fill();
c.fillStyle='#64748b';c.font='500 '+Math.round(w*0.024)+'px sans-serif';wrap(c,EN?'A playful label: it is not medical or nutritional advice, just a way to notice what today felt like.':'一张好玩的标签：不是医学或营养建议，只是提醒自己今天过得是什么味道。',x,by+h*0.135,ww,h*0.03,2);
c.strokeStyle='#b91c1c';c.lineWidth=3;c.beginPath();c.arc(x+ww-w*0.055,by+h*0.035,w*0.055,0,6.28);c.stroke();c.fillStyle='#b91c1c';c.textAlign='center';c.font='800 '+Math.round(w*0.026)+'px sans-serif';c.fillText(EN?'CERTIFIED':'当日盖章',x+ww-w*0.055,by+h*0.043);c.textAlign='left';
$('#joyMetric').textContent=joy+'%';$('#stampMetric').textContent=String(stamps);$('#eventMetric').textContent=String(items.length);$('#dateBadge').textContent=date;}
on($('#primaryBtn'),'click',function(){stamps++;storeSet('stamps',stamps);draw();status(EN?'Label certified · '+stamps+' in the book · joy '+joy+'%':'成分表已盖章 · 第 '+stamps+' 张 · 快乐指数 '+joy+'%');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'life-nutrition.png');});
on($('[data-export="csv"]'),'click',function(){var rows=[['event','nutrient','joy_delta_percent']];items.forEach(function(it){rows.push([it.text,it.tag,it.delta]);});rows.push(['JOY_INDEX','',joy]);saveCsv(rows,'life-nutrition.csv');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,date:date,baseJoy:baseJoy,joy:joy,stamps:stamps,items:items},'life-nutrition.json');});
draw();
markReady(function(){return {joy:joy,stamps:stamps,count:items.length,date:date};});
`;
  return renderCurio(input, { slug: 'life-nutrition', css, body, script });
}
