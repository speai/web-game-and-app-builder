import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

const THEMES: Record<string, { zh: string; en: string; lines: string[] }> = {
  night: { zh: '夜色', en: 'Night', lines: ['月亮把窗台擦成一小块银', '失眠的钟数着远处的灯', '夜里风翻过屋顶的旧瓦', '星星在杯底慢慢融化', '梦从门缝里递进来一张纸条', '城市把呼吸调成了静音', '影子在墙上练习迟到', '午夜给每个路口盖了一枚邮戳'] },
  city: { zh: '城市', en: 'City', lines: ['地铁把人群折成一张车票', '霓虹在雨里给影子让路', '红绿灯交换着彼此的秘密', '便利店收留了最后一个哈欠', '高架桥把黄昏绕了三圈', '电梯里飘着面包房的地图', '广告牌今晚只写了一个字', '斑马线把匆忙缝成了队伍'] },
  sea: { zh: '海风', en: 'Sea', lines: ['潮水把脚印抄了一遍又一遍', '海风翻到写着你名字的那页', '灯塔把夜色削成一支铅笔', '贝壳在口袋里偷偷涨潮', '渔船把黎明拖回岸边', '盐粒在窗台学会了发光', '浪花把告别折成一封信', '远方的岛正在慢慢靠岸'] },
  absurd: { zh: '荒诞', en: 'Absurd', lines: ['一只会迟到的闹钟坚持给云朵请假', '星期一决定从第八天开始', '袜子们在洗衣机里选举船长', '影子申请了带薪休假', '冰箱里的灯在写一部长篇', '楼梯商量着要不要通向天台', '橡皮擦把昨天的错误养成了宠物', '月亮今晚换了一份兼职'] },
};

export function renderPoemVending(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to poem vending machine', vend: 'Insert coin, vend a poem', png: 'Receipt PNG', share: 'Share poem', hint: 'Pick a theme, choose how many lines, then press the button. Every coin prints a new small poem on a receipt.', status: 'The machine hums softly. Press the button to vend a poem.', scene: 'Poem receipt', coins: 'coins inserted', theme: 'Theme', lines: 'Lines' }
    : { skip: '跳到自动写诗贩卖机', vend: '投币出诗', png: '小票 PNG', share: '分享这首诗', hint: '选主题、选行数，按一下按钮；每次投币都会摇出一首新的小诗，印在热敏小票上。', status: '机器轻轻嗡嗡响。按一下，吐出一首诗。', scene: '写诗小票', coins: '已投币', theme: '主题', lines: '行数' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▤', '奇趣实验室 · 自动写诗贩卖机', 'Curio Lab · Poem Vending Machine')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◎ ${escapeHtml(S.vend)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="coinMetric">0</b><span>${escapeHtml(S.coins)}</span></div><div class="sf-metric"><b id="lineMetric">4</b><span>${escapeHtml(S.lines)}</span></div></div>
    <ul class="sf-list" id="historyList"></ul>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="serialBadge">No. 0000</span></div>
    <canvas id="receiptCanvas" class="sf-canvas" style="aspect-ratio:3/5" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var THEMES=${JSON.stringify(THEMES)};
var themeKey=String(OPT.theme||'night');if(!THEMES[themeKey])themeKey='night';var lines=clamp(Math.round(Number(OPT.lines)||4),2,6);var seedCode=String(OPT.seed||'A-1027').slice(0,16);
var coins=storeGet('coins',0),history=storeGet('history',[]);if(!Array.isArray(history))history=[];
var poem=null,cv=$('#receiptCanvas'),serial=coins;
function compose(c){var bank=THEMES[themeKey].lines;var r=rng(seedCode+'#'+c+'#'+themeKey);var pool=bank.slice();var picks=[];while(picks.length<lines){if(!pool.length)pool=bank.slice();var idx=Math.floor(r()*pool.length);picks.push(pool.splice(idx,1)[0]);}
if(lines>4){picks.push(themeKey==='absurd'?'——请凭此票在明天之前作废':'——此诗由机器在夜里代笔');picks=picks.slice(0,lines);}return picks;}
function wrap(c,text,x,y,maxW,lh){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;}else line=t;}c.fillText(line,x,y+row*lh);return row+1;}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);c.fillStyle='#1f2937';c.fillRect(0,0,w,h);var mg=w*0.08,rx=mg,ry=h*0.05,rw=w-mg*2,rh=h*0.9;c.fillStyle='#fefce8';c.beginPath();c.moveTo(rx,ry);c.lineTo(rx+rw,ry);c.lineTo(rx+rw,ry+rh-18);var teeth=14;for(var t=0;t<teeth;t++){var x2=rx+rw-(t*(rw/teeth));c.lineTo(x2,ry+rh-(t%2?0:10));}c.lineTo(rx,ry+rh-10);c.closePath();c.fill();c.strokeStyle='rgba(120,113,108,.35)';c.lineWidth=1;c.stroke();
c.fillStyle='#78716c';c.textAlign='center';c.font='700 '+Math.round(w*0.042)+'px monospace';c.fillText('★ POEM-O-MATIC 24H ★',w/2,ry+h*0.07);c.font='600 '+Math.round(w*0.032)+'px monospace';c.fillText('No. '+String(serial).padStart(4,'0')+' · '+(EN?THEMES[themeKey].en:THEMES[themeKey].zh)+' · '+seedCode,w/2,ry+h*0.1);
c.strokeStyle='#a8a29e';c.setLineDash([4,4]);c.beginPath();c.moveTo(rx+10,ry+h*0.115);c.lineTo(rx+rw-10,ry+h*0.115);c.stroke();c.setLineDash([]);
if(poem){c.fillStyle='#1c1917';c.font='700 '+Math.round(w*0.06)+'px "Noto Serif SC","Songti SC",serif';c.textAlign='left';var y=ry+h*0.175;poem.forEach(function(ln,i){var rows=wrap(c,ln,rx+rw*0.1,y+i*h*0.07+ (i>3?h*0.015:0),rw*0.8,h*0.058);});c.fillStyle='#b45309';c.font='700 '+Math.round(w*0.04)+'px serif';c.textAlign='center';c.fillText('— '+(EN?THEMES[themeKey].en:THEMES[themeKey].zh)+' · '+(EN?'machine verse':'机器代笔')+' —',w/2,ry+h*0.62);c.fillStyle='#57534e';c.font='500 '+Math.round(w*0.03)+'px monospace';c.fillText('THANK YOU · 请保留小票',w/2,ry+h*0.72);c.fillText('COIN '+String(coins).padStart(4,'0')+' · '+new Date().getFullYear(),w/2,ry+h*0.76);}
c.fillStyle='#a8a29e';c.font='600 11px monospace';c.fillText('[ ▮▮▮ | ▮▮ | ▮▮▮▮ ]',w/2,ry+h*0.82);c.fillStyle='rgba(255,255,255,.55)';c.font='11px sans-serif';c.fillText(EN?'receipt paper · procedural poetry':'热敏小票 · 程序化拼诗',w/2,h-14);$('#coinMetric').textContent=String(coins);$('#lineMetric').textContent=String(lines);$('#serialBadge').textContent='No. '+String(serial).padStart(4,'0');}
function renderHistory(){var ul=$('#historyList');ul.innerHTML='';history.slice(-3).reverse().forEach(function(h){var li=document.createElement('li');li.textContent='▤ '+h;ul.appendChild(li);});}
function vend(){coins++;serial=coins;poem=compose(coins);storeSet('coins',coins);history.push(poem.join(' / '));if(history.length>12)history.shift();storeSet('history',history);playTone(196,0.08,'square',0.05);playTone(392,0.12,'triangle',0.06,0.09);playTone(659,0.2,'sine',0.06,0.2);draw();renderHistory();status(EN?'A poem drops into the tray · coin '+coins:'小票吐出来了 · 第 '+coins+' 枚硬币');}
on($('#primaryBtn'),'click',vend);
on($('[data-export="png"]'),'click',function(){savePng(cv,'poem-vending.png');});
on($('[data-share]'),'click',function(){if(!poem){poem=compose(coins+1);serial=coins+1;}shareLink({theme:themeKey,lines:lines,seed:seedCode,coins:coins,poem:poem});status(EN?'Poem link copied.':'小诗分享链接已复制。');});
poem=compose(coins||1);draw();renderHistory();
markReady(function(){return {coins:coins,theme:themeKey,lines:lines,serial:serial,poem:poem.join('|')};});
`;
  return renderCurio(input, { slug: 'poem-vending', css, body, script });
}
