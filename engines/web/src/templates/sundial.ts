import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderSundial(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to shadow sundial studio', tick: 'Advance fifteen minutes', png: 'Dial PNG', hint: 'Set latitude, date and time in the config. The bronze dial computes the sun’s altitude and draws the gnomon shadow; press to advance time by a quarter hour.', status: 'The dial waits for the sun. Advance time and watch the shadow travel.', scene: 'Bronze horizontal sundial', altitude: 'Sun altitude', azimuth: 'Azimuth', shadow: 'Shadow ratio', sunrise: 'Sunrise', sunset: 'Sunset', night: 'The sun is below the horizon — starlight only.', time: 'Solar time', daylight: 'Daylight' }
    : { skip: '跳到日晷光影台', tick: '拨快一刻钟', png: '日晷图 PNG', hint: '在配置里设纬度、日期和时间；青铜日晷会计算太阳高度角并画出晷针影子。按一下按钮，时间拨快 15 分钟。', status: '日晷在等太阳。拨快时间，看影子慢慢走。', scene: '青铜地平式日晷', altitude: '太阳高度', azimuth: '方位角', shadow: '影长比', sunrise: '日出', sunset: '日落', night: '太阳在地平线以下，只剩星光。', time: '真太阳时', daylight: '昼长' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '☼', '奇趣实验室 · 日晷光影台', 'Curio Lab · Sundial & Shadow')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">◷ ${escapeHtml(S.tick)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="timeMetric">14:30</b><span>${escapeHtml(S.time)}</span></div><div class="sf-metric"><b id="altMetric">—</b><span>${escapeHtml(S.altitude)}</span></div><div class="sf-metric"><b id="shadowMetric">—</b><span>${escapeHtml(S.shadow)}</span></div></div>
    <p class="sf-note" id="sunTimes"></p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="dateBadge">2027-06-21</span></div>
    <canvas id="sundialCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var lat=clamp(Number(OPT.latitude)||31,-60,60);var date=String(OPT.date||'2027-06-21');var time=String(OPT.time||'14:30');var ticks=storeGet('ticks',0);if(!Number.isFinite(ticks)||ticks<0)ticks=0;var cv=$('#sundialCanvas');
function parseDate(s){var p=String(s).split('-').map(Number);if(p.length!==3||!p[0])return new Date(Date.UTC(2027,0,1));return new Date(Date.UTC(p[0],p[1]-1,p[2]));}function parseTime(s){var p=String(s).split(':').map(Number);return (isNaN(p[0])?14:p[0])*60+(p[1]||0);}
var baseMinutes=parseTime(time);var curMin=(baseMinutes+ticks*15)%1440;if(curMin<0)curMin+=1440;
function doy(d){return Math.floor((d-Date.UTC(d.getUTCFullYear(),0,0))/86400000);}
function solar(min){var d=parseDate(date);var N=doy(d);var decl=23.44*Math.sin((2*Math.PI/365)*(N-81));var hr=min/60;var H=(hr-12)*15;var phi=lat, dec=decl;var rad=Math.PI/180;var sinAlt=Math.sin(phi*rad)*Math.sin(dec*rad)+Math.cos(phi*rad)*Math.cos(dec*rad)*Math.cos(H*rad);var alt=Math.asin(clamp(sinAlt,-1,1))/rad;var cosAz=(Math.sin(dec*rad)-Math.sin(phi*rad)*sinAlt)/(Math.cos(phi*rad)*Math.cos(alt*rad)||1e-6);var az=Math.acos(clamp(cosAz,-1,1))/rad;if(H>0)az=360-az;return {alt:alt,az:az,decl:decl};}
function fmtMin(m){m=((m%1440)+1440)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(Math.round(m%60)).padStart(2,'0');}
function sunTimes(){var rad=Math.PI/180;var d=parseDate(date);var decl=23.44*Math.sin((2*Math.PI/365)*(doy(d)-81));var x=-Math.tan(lat*rad)*Math.tan(decl*rad);if(x<=-1)return {rise:0,set:1440,polar:'day'};if(x>=1)return {rise:null,set:null,polar:'night'};var h0=Math.acos(x)/rad;var half=h0/15*60;return {rise:720-half,set:720+half,polar:null};}
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var s=solar(curMin);var st=sunTimes();var day=s.alt>0;var top=c.createLinearGradient(0,0,0,h);if(day){var warm=clamp(1-s.alt/60,0,1);top.addColorStop(0,'rgb('+Math.round(30+80*warm)+','+Math.round(58+90*(1-warm))+','+Math.round(138-40*warm)+')');top.addColorStop(0.55,'rgb('+Math.round(180+60*(1-warm))+','+Math.round(120+60*warm)+',110)');top.addColorStop(0.56,'#1c1917');top.addColorStop(1,'#0c0a09');}else{top.addColorStop(0,'#020617');top.addColorStop(0.56,'#1e1b4b');top.addColorStop(0.57,'#1c1917');top.addColorStop(1,'#0c0a09');}c.fillStyle=top;c.fillRect(0,0,w,h);
if(day){var sunX=w*0.5+Math.sin((curMin-720)/720*Math.PI)*w*0.36;var sunY=h*0.56-Math.sin(clamp(s.alt/70,0,1)*Math.PI/2)*h*0.42;var sg=c.createRadialGradient(sunX,sunY,2,sunX,sunY,w*0.13);sg.addColorStop(0,'rgba(255,244,200,1)');sg.addColorStop(0.25,'rgba(253,224,71,.85)');sg.addColorStop(1,'rgba(253,224,71,0)');c.fillStyle=sg;c.beginPath();c.arc(sunX,sunY,w*0.13,0,6.28);c.fill();}
else{c.fillStyle='#e2e8f0';for(var st2=0;st2<46;st2++){var rr=rng('stars'+st2);c.globalAlpha=0.25+rr()*0.7;c.beginPath();c.arc(rr()*w,rr()*h*0.52,0.5+rr()*1.4,0,6.28);c.fill();}c.globalAlpha=1;c.fillStyle='#fef3c7';c.beginPath();c.arc(w*0.78,h*0.18,w*0.045,0,6.28);c.fill();c.fillStyle='#1e293b';c.beginPath();c.arc(w*0.79,h*0.17,w*0.04,0,6.28);c.fill();}
var cx=w*0.5,cy=h*0.775,R=Math.min(w,h)*0.3;
c.fillStyle='#0f0c0a';c.beginPath();c.ellipse(cx,cy+h*0.035,R*1.06,R*0.48,0,0,6.28);c.fill();var bronze=c.createRadialGradient(cx-R*0.3,cy-R*0.3,R*0.1,cx,cy,R*1.05);bronze.addColorStop(0,'#fde68a');bronze.addColorStop(0.35,'#d97706');bronze.addColorStop(0.75,'#92400e');bronze.addColorStop(1,'#451a03');c.fillStyle=bronze;c.beginPath();c.ellipse(cx,cy,R*1.02,R*0.47,0,0,6.28);c.fill();c.strokeStyle='#fbbf24';c.lineWidth=2;c.beginPath();c.ellipse(cx,cy,R*1.02,R*0.47,0,0,6.28);c.stroke();
for(var hr=6;hr<=18;hr++){var a=(hr-12)/6*(Math.PI*0.4);var x0=cx+Math.sin(a)*R*0.72,y0=cy+Math.cos(a)*R*0.33;var x1=cx+Math.sin(a)*R*0.93,y1=cy+Math.cos(a)*R*0.43;c.strokeStyle='rgba(69,26,3,.8)';c.lineWidth=hr%3===0?2.5:1.2;c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();if(hr%3===0){c.fillStyle='#451a03';c.font='700 '+Math.round(w*0.026)+'px serif';c.textAlign='center';c.fillText(String(hr),cx+Math.sin(a)*R*0.98,cy+Math.cos(a)*R*0.5+4);}}
if(day){var azr=s.az*Math.PI/180;var shadowLen=clamp(1/Math.tan(Math.max(1,s.alt)*Math.PI/180),0.05,3.2);var dirX=-Math.sin(azr);var dirY=Math.cos(azr);var maxL=R*0.9;var sl=Math.min(maxL,shadowLen*R*0.28+8);c.save();c.strokeStyle='rgba(20,10,3,.78)';c.lineWidth=Math.max(7,R*0.055);c.lineCap='round';c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+dirX*sl,cy+dirY*sl*0.46);c.stroke();c.restore();c.fillStyle='#fde68a';c.beginPath();c.arc(cx,cy,7,0,6.28);c.fill();c.fillStyle='#78350f';c.beginPath();c.arc(cx,cy,3,0,6.28);c.fill();}
else{c.strokeStyle='rgba(255,255,255,.12)';c.lineWidth=2;c.setLineDash([5,6]);c.beginPath();c.moveTo(cx,cy);c.lineTo(cx,cy-R*0.3);c.stroke();c.setLineDash([]);}
c.fillStyle='rgba(255,255,255,.82)';c.font='700 '+Math.round(w*0.032)+'px sans-serif';c.textAlign='left';c.fillText((EN?'lat ':'纬度 ')+lat+'° · '+(EN?'declination ':'赤纬 ')+s.decl.toFixed(1)+'° · '+(EN?'time ':'时刻 ')+fmtMin(curMin),w*0.05,h*0.08);c.textAlign='right';c.fillStyle='rgba(255,255,255,.7)';c.font='600 '+Math.round(w*0.028)+'px sans-serif';c.fillText(day?(EN?'sun altitude ':'太阳高度 ')+s.alt.toFixed(1)+'° · '+(EN?'azimuth ':'方位 ')+s.az.toFixed(1)+'°':(EN?'sun below horizon':'太阳在地平线以下'),w*0.95,h*0.08);
c.textAlign='left';c.fillStyle='rgba(255,255,255,.4)';c.font='11px sans-serif';c.fillText(EN?'horizontal sundial · computed from latitude, declination & hour angle · procedural bronze':'地平式日晷 · 按纬度、赤纬、时角计算 · 程序化青铜',w*0.05,h-12);
$('#timeMetric').textContent=fmtMin(curMin);$('#altMetric').textContent=day?s.alt.toFixed(1)+'°':(EN?'night':'夜晚');$('#shadowMetric').textContent=day?(1/Math.tan(Math.max(1,s.alt)*Math.PI/180)).toFixed(2)+'×':'—';$('#dateBadge').textContent=date;var info=st.polar==='day'?(EN?'Midnight sun: the sun never sets today.':'极昼：今天太阳不落。'):st.polar==='night'?(EN?'Polar night: the sun never rises today.':'极夜：今天太阳不升起。'):(EN?'Sunrise ':'日出 ')+fmtMin(st.rise)+' · '+(EN?'Sunset ':'日落 ')+fmtMin(st.set)+' · '+(EN?'daylight ':'昼长 ')+((st.set-st.rise)/60).toFixed(1)+' h';$('#sunTimes').textContent=info;status(day?(EN?'Sun altitude ':'太阳高度 ')+s.alt.toFixed(1)+'° · '+(EN?'shadow ':'影长 ')+(1/Math.tan(Math.max(1,s.alt)*Math.PI/180)).toFixed(2)+'×':(EN?'The sun is down — starlight only.':'太阳已落山，只剩星光。'));}
on($('#primaryBtn'),'click',function(){ticks++;curMin=(baseMinutes+ticks*15)%1440;storeSet('ticks',ticks);draw();});
on($('[data-export="png"]'),'click',function(){draw();savePng(cv,'sundial.png');});
draw();
markReady(function(){return {time:fmtMin(curMin),ticks:ticks,altitude:Number(solar(curMin).alt.toFixed(1)),latitude:lat,date:date};});
`;
  return renderCurio(input, { slug: 'sundial', css, body, script });
}
