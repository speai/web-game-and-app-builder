import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

const MOODS: Record<string, { zh: string; en: string; films: { t: [string, string]; b: [string, string] }[] }> = {
  calm: { zh: '平静', en: 'Calm', films: [
    { t: ['风停在第三排', 'The Wind Stops at Row Three'], b: ['一个下午没有发生任何事，除了光慢慢换了一个座位。', 'Nothing happens for one afternoon, except the light slowly changes its seat.'] },
    { t: ['湖面没有回信', 'No Reply from the Lake'], b: ['有人往湖里寄了一封信，湖用一整个黄昏来读。', 'Someone mails a letter to the lake; the lake spends the whole dusk reading it.'] },
    { t: ['白云修理铺', 'The Cloud Repair Shop'], b: ['修伞的人今天只修云，一把一把撑开，再放回天上。', 'The umbrella mender fixes only clouds today: opens each one and returns it to the sky.'] } ] },
  restless: { zh: '躁动', en: 'Restless', films: [
    { t: ['末班地铁不靠站', 'The Last Train Skips This Stop'], b: ['他决定今晚不下车，让城市在窗外倒着播完。', 'Tonight he decides not to get off and lets the city rewind outside the window.'] },
    { t: ['鞋子想先走', 'The Shoes Want to Leave First'], b: ['凌晨两点，玄关的鞋带自己系好，门把手轻轻响了一声。', 'At 2 a.m. the laces tie themselves and the doorknob clicks once.'] },
    { t: ['一百个未接来电都是风', 'A Hundred Missed Calls, All Wind'], b: ['手机在口袋里震动了一整夜，打开时只有一窗风声。', 'The phone buzzes all night; when opened, only wind in the window.'] } ] },
  soft: { zh: '柔软', en: 'Soft', films: [
    { t: ['云朵借给你一晚', 'A Cloud on Loan for One Night'], b: ['你把它放在床头，它把整个房间下成一场小雨。', 'You set it by the bed; it rains gently over the whole room.'] },
    { t: ['毛衣上的旧阳光', 'Old Sunshine on a Sweater'], b: ['外婆织的袖口里，藏着十年前某个下午的温度。', 'In the cuff grandma knitted lies the warmth of an afternoon ten years ago.'] },
    { t: ['给刺猬的抱抱券', 'A Hug Coupon for a Hedgehog'], b: ['它小心地收好，说今晚先抱抱月亮。', 'It tucks the coupon away and says it will hug the moon first tonight.'] } ] },
  brave: { zh: '想冒险', en: 'Brave', films: [
    { t: ['翻过屋顶的鲸', 'The Whale That Climbed the Roof'], b: ['整座城市都在等潮水，只有它决定先翻过屋脊。', 'The whole city waits for the tide; it decides to climb the ridge first.'] },
    { t: ['向森林借一盏灯', 'Borrowing a Lamp from the Forest'], b: ['出口不知道在哪里，但萤火虫说可以先走三步。', 'The exit is unknown, but the fireflies say: just walk three steps first.'] },
    { t: ['明天从后门出发', 'Tomorrow Leaves by the Back Door'], b: ['她把地图折成纸飞机，决定先飞过第一条街。', 'She folds the map into a plane and decides to fly past the first street.'] } ] },
};

export function renderTodayCinema(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to today’s cinema', admit: 'Admit me — tear the ticket', png: 'Ticket PNG', share: 'Share ticket', hint: 'Pick today’s mood, date, showtime and ticket code in the config. The cinema invents a one-night film plus a hand-drawn ticket.', status: 'The projectionist is threading tonight’s film. Check the ticket at the door.', scene: 'Open-air ticket stub', hall: 'Open-air Hall 1', showtime: 'Showtime', date: 'Date', seat: 'Seat', admits: 'admitted', moods: { calm: 'Calm', restless: 'Restless', soft: 'Soft', brave: 'Brave' } }
    : { skip: '跳到今日放映厅', admit: '检票入场', png: '电影票 PNG', share: '分享电影票', hint: '在配置里选今日心情、日期、开映时间和票根编号；放映厅会为这一天排一场只映一次的电影，并画一张手写票根。', status: '放映员正在穿今晚的胶片。到门口出示票根吧。', scene: '露天电影票根', hall: '露天电影 1 号厅', showtime: '开映', date: '日期', seat: '座位', admits: '已入场', moods: { calm: '平静', restless: '躁动', soft: '柔软', brave: '想冒险' } };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '▭', '奇趣实验室 · 今日放映厅', 'Curio Lab · Today’s Cinema')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✂ ${escapeHtml(S.admit)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-disclaimer" role="note">${en ? 'Fictional, just for fun — all films and tickets here are invented; no real cinema is involved.' : '虚构内容，仅供娱乐——片名、场次与票根均为虚构，与任何真实影院无关。'}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="moodMetric">—</b><span>${en ? 'Mood' : '心情'}</span></div><div class="sf-metric"><b id="admitMetric">0</b><span>${escapeHtml(S.admits)}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="showBadge">19:30</span></div>
    <canvas id="cinemaCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var MOODS=${JSON.stringify(MOODS)};var mood=String(OPT.mood||'calm');if(!MOODS[mood])mood='calm';var date=String(OPT.date||'2027-01-01');var time=String(OPT.time||'19:30');var seed=String(OPT.seed||'0101').slice(0,12);
var admits=storeGet('admits',0);if(!Number.isFinite(admits)||admits<0)admits=0;var cv=$('#cinemaCanvas');
var hseed=hashStr(mood+date+seed);var film=MOODS[mood].films[hseed%MOODS[mood].films.length];var title=film.t[EN?1:0];var blurb=film.b[EN?1:0];var hall=(EN?'OPEN-AIR HALL ':'露天电影 ')+String(1+hseed%3)+(EN?'':' 号厅');var row=String.fromCharCode(65+hseed%8);var seat=String(1+hseed%24);var serial=String(1000+hseed%9000);
function wrap(c,text,x,y,maxW,lh,max){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;if(row>=max)break;}else line=t;}if(row<max&&line)c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#2e1065');bg.addColorStop(0.6,'#1e1b4b');bg.addColorStop(1,'#09090b');c.fillStyle=bg;c.fillRect(0,0,w,h);var rs=rng('cinema'+seed);for(var i=0;i<46;i++){c.globalAlpha=0.15+rs()*0.4;c.fillStyle='#fff';c.beginPath();c.arc(rs()*w,rs()*h*0.45,0.5+rs()*1.2,0,6.28);c.fill();}c.globalAlpha=1;
var tx=w*0.065,ty=h*0.12,tw=w*0.87,th=h*0.76;c.fillStyle='rgba(0,0,0,.4)';c.beginPath();c.roundRect(tx+5,ty+9,tw,th,22);c.fill();var tg=c.createLinearGradient(tx,ty,tx+tw,ty+th);tg.addColorStop(0,'#fff7ed');tg.addColorStop(1,'#fde68a');c.fillStyle=tg;c.beginPath();c.roundRect(tx,ty,tw,th,22);c.fill();c.strokeStyle='#7c2d12';c.lineWidth=3;c.stroke();
var tear=tx+tw*0.72;c.strokeStyle='rgba(124,45,18,.45)';c.lineWidth=2;c.setLineDash([5,6]);c.beginPath();c.moveTo(tear,ty+8);c.lineTo(tear,ty+th-8);c.stroke();c.setLineDash([]);c.fillStyle='#1e1b4b';c.beginPath();c.arc(tear,ty,w*0.026,0,6.28);c.fill();c.beginPath();c.arc(tear,ty+th,w*0.026,0,6.28);c.fill();
c.fillStyle='#7c2d12';c.textAlign='left';c.font='800 '+Math.round(w*0.035)+'px "Noto Serif SC",serif';c.fillText('今日放映厅 · TODAY’S CINEMA',tx+w*0.04,ty+h*0.085);c.fillStyle='#9a3412';c.font='600 '+Math.round(w*0.024)+'px monospace';c.fillText('ONE NIGHT ONLY · NO. '+serial,tx+w*0.04,ty+h*0.115);
c.fillStyle='#1c1917';var fs=Math.min(w*0.075,w*0.42/Math.max(3,title.length)*1.7);c.font='900 '+Math.round(fs)+'px "Noto Serif SC",Georgia,serif';wrap(c,'《'+title+'》',tx+w*0.04,ty+h*0.22,tw*0.64,h*0.085,2);
c.fillStyle='#57534e';c.font='italic 600 '+Math.round(w*0.031)+'px "Noto Serif SC",Georgia,serif';wrap(c,blurb,tx+w*0.04,ty+h*0.4,tw*0.63,h*0.042,3);
c.fillStyle='#7c2d12';c.fillRect(tx+w*0.04,ty+h*0.55,tw*0.62,2);c.fillStyle='#292524';c.font='700 '+Math.round(w*0.03)+'px sans-serif';c.fillText((EN?'MOOD ':'心情 ')+(EN?MOODS[mood].en:MOODS[mood].zh),tx+w*0.04,ty+h*0.6);c.fillText((EN?'DATE ':'日期 ')+date,tx+w*0.04,ty+h*0.645);c.fillText((EN?'SHOWTIME ':'开映 ')+time,tx+w*0.04,ty+h*0.69);
c.fillStyle='#b45309';c.font='800 '+Math.round(w*0.036)+'px "Noto Serif SC",serif';c.fillText(hall,tx+w*0.04,ty+h*0.75);c.fillStyle='#78350f';c.font='700 '+Math.round(w*0.032)+'px monospace';c.fillText((EN?'SEAT ':'座位 ')+row+'-'+seat+' · '+(EN?'ADMIT ONE':'一人一票'),tx+w*0.04,ty+h*0.8);
c.fillStyle='rgba(124,45,18,.6)';c.font='600 11px sans-serif';c.fillText(EN?'hand-drawn ticket · procedural one-night film':'手绘票根 · 程序化只映一次的电影',tx+w*0.04,ty+h*0.93);
var sx=tear+tw*0.035,sw=tx+tw-sx-w*0.025;c.textAlign='center';c.fillStyle='#7c2d12';c.font='800 '+Math.round(w*0.032)+'px sans-serif';c.fillText('ADMIT',sx+sw/2,ty+h*0.09);c.fillText('ONE',sx+sw/2,ty+h*0.12);
c.save();c.translate(sx+sw/2,ty+h*0.24);c.rotate(Math.PI/2);c.textAlign='center';c.font='800 '+Math.round(w*0.038)+'px monospace';c.fillStyle='#1c1917';c.fillText('CINEMA '+serial,0,0);c.restore();
c.save();c.translate(sx+sw/2,ty+h*0.55);c.rotate(-Math.PI/2);c.textAlign='center';c.fillStyle='#1c1917';c.font='900 '+Math.round(w*0.05)+'px "Noto Serif SC",serif';c.fillText(time+' · '+row+'-'+seat,0,0);c.restore();
var br=rng('barcode'+serial);for(var b=0;b<sw;b+=3){var bw=1+Math.floor(br()*3);if(br()>0.32){c.fillStyle='#1c1917';c.fillRect(sx+b,ty+th-h*0.16,bw,h*0.075);}}
if(admits>0){c.save();c.translate(sx+sw*0.52,ty+h*0.4);c.rotate(-0.2);c.strokeStyle='rgba(185,28,28,.85)';c.lineWidth=3;c.beginPath();c.arc(0,0,sw*0.42,0,6.28);c.stroke();c.fillStyle='rgba(185,28,28,.9)';c.textAlign='center';c.font='900 '+Math.round(w*0.034)+'px "Noto Serif SC",serif';c.fillText(EN?'ADMITTED':'已检票',0,-2);c.font='700 '+Math.round(w*0.024)+'px monospace';c.fillText('×'+admits,0,w*0.034);c.restore();}
c.textAlign='left';c.fillStyle='rgba(255,255,255,.5)';c.font='600 12px sans-serif';c.fillText(EN?'FICTIONAL, JUST FOR FUN · Today’s Cinema · ticket '+seed+' · procedurally typeset':'虚构内容，仅供娱乐 · 今日放映厅 · 票根编号 '+seed+' · 程序化排版',w*0.065,h*0.045);
$('#moodMetric').textContent=EN?MOODS[mood].en:MOODS[mood].zh;$('#admitMetric').textContent=String(admits);$('#showBadge').textContent=time;}
on($('#primaryBtn'),'click',function(){admits++;storeSet('admits',admits);draw();status(EN?'Ticket torn — admitted ×'+admits+'. Enjoy 《'+title+'》.':'票根已撕——第 '+admits+' 次入场。请欣赏《'+title+'》。');});
on($('[data-export="png"]'),'click',function(){draw();savePng(cv,'today-cinema.png');});
on($('[data-share]'),'click',function(){shareLink({mood:mood,title:title,date:date,time:time,seed:seed,admits:admits});status(EN?'Ticket link copied.':'电影票链接已复制。');});
draw();
markReady(function(){return {mood:mood,title:title,date:date,time:time,seed:seed,admits:admits,seat:row+'-'+seat};});
`;
  return renderCurio(input, { slug: 'today-cinema', css, body, script });
}
