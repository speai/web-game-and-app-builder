import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

const ROLES = [
  { icon: '🦉', zh: '猫头鹰', en: 'Owl', trait: '定议程、盯时间', traitEn: 'agenda & time' },
  { icon: '🦊', zh: '狐狸', en: 'Fox', trait: '谈判、找双赢', traitEn: 'negotiator' },
  { icon: '🦜', zh: '鹦鹉', en: 'Parrot', trait: '复述确认', traitEn: 'paraphraser' },
  { icon: '🦥', zh: '树懒', en: 'Sloth', trait: '慢半拍的沉默者', traitEn: 'slow thinker' },
  { icon: '🦛', zh: '河马', en: 'Hippo', trait: '截止日期担当', traitEn: 'deadline keeper' },
  { icon: '🐿️', zh: '松鼠', en: 'Squirrel', trait: '记笔记囤细节', traitEn: 'note hoarder' },
  { icon: '🐻', zh: '熊', en: 'Bear', trait: '拍板、看全局', traitEn: 'big picture' },
  { icon: '🐱', zh: '猫', en: 'Cat', trait: '旁观者提问', traitEn: 'observer' },
  { icon: '🐙', zh: '章鱼', en: 'Octopus', trait: '多线程协调', traitEn: 'multitasker' },
  { icon: '🐢', zh: '乌龟', en: 'Turtle', trait: '风险提醒', traitEn: 'risk watcher' },
  { icon: '🐝', zh: '蜜蜂', en: 'Bee', trait: '会后跟进', traitEn: 'follow-up' },
  { icon: '🦁', zh: '狮子', en: 'Lion', trait: '冲突仲裁', traitEn: 'arbiter' },
];

export function renderMeetingZoo(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to meeting zoo', rotate: 'Reassign the animal roles', png: 'Zoo seating PNG', hint: 'Give every attendee a meeting animal. Click to rotate roles and see which mix makes the room honest.', status: 'The meeting table is set. Assign every human an animal.', scene: 'Meeting zoo seating chart', roster: 'Role roster', meeting: 'Meeting', rounds: 'rounds' }
    : { skip: '跳到会议动物园', rotate: '重新分配动物角色', png: '座位图 PNG', hint: '给每位参会者分配一种会议动物；点一下轮换角色，看看哪种组合最能让会议说真话。', status: '会议桌摆好了。给每个人分一只动物。', scene: '会议动物园座位图', roster: '角色名册', meeting: '会议', rounds: '轮' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '❋', '奇趣实验室 · 会议动物园', 'Curio Lab · Meeting Zoo')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">↻ ${escapeHtml(S.rotate)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <ul class="sf-list" id="rosterList"></ul>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="roundBadge">0</span></div>
    <canvas id="zooMeetCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var ROLES=${JSON.stringify(ROLES)};
var people=(Array.isArray(OPT.people)?OPT.people:[]).map(String).filter(Boolean).slice(0,12);if(!people.length)people=EN?['A-Qing','Xiao Zhou','Director Chen']:['阿青','小周','陈总'];
var meeting=String(OPT.meeting||'周一早会');var offset=storeGet('rounds',0);if(!Number.isFinite(offset))offset=0;var rounds=offset;
function roleFor(i){return ROLES[(i+rounds)%ROLES.length];}
function renderRoster(){var ul=$('#rosterList');ul.innerHTML='';people.forEach(function(p,i){var r=roleFor(i);var li=document.createElement('li');li.textContent=r.icon+' '+p+' → '+(EN?r.en:r.zh)+'（'+(EN?r.traitEn:r.trait)+'）';ul.appendChild(li);});}
function draw(){var g=fitCanvas($('#zooMeetCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#064e3b');bg.addColorStop(1,'#1c1917');c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle='rgba(255,255,255,.08)';c.beginPath();c.ellipse(w/2,h*0.52,w*0.33,h*0.19,0,0,6.28);c.fill();c.strokeStyle='rgba(255,255,255,.25)';c.lineWidth=2;c.stroke();c.fillStyle='#fef3c7';c.textAlign='center';c.font='800 '+Math.round(w*0.045)+'px sans-serif';c.fillText(EN?'MEETING ZOO · ':'会议动物园 · '+meeting,w/2,h*0.11);c.font='600 '+Math.round(Math.min(w*0.032,16))+'px sans-serif';c.fillStyle='rgba(255,255,255,.65)';c.fillText(EN?meeting:meeting,w/2,h*0.52);
var n=people.length;people.forEach(function(p,i){var ang=-Math.PI/2+i*(Math.PI*2/Math.max(n,1));var rx=w*0.34,ry=h*0.28;var x=w/2+Math.cos(ang)*rx,y=h*0.55+Math.sin(ang)*ry;var r=roleFor(i);c.fillStyle='rgba(255,255,255,.1)';c.beginPath();c.arc(x,y,h*0.085,0,6.28);c.fill();c.font=Math.round(h*0.085)+'px sans-serif';c.fillText(r.icon,x,y+h*0.03);c.fillStyle='#fff';c.font='700 '+Math.round(Math.min(w*0.032,15))+'px sans-serif';c.fillText(p.length>6?p.slice(0,6)+'…':p,x,y+h*0.125);c.fillStyle='#fbbf24';c.font='600 '+Math.round(Math.min(w*0.026,12))+'px sans-serif';c.fillText(EN?r.en:r.zh,x,y+h*0.16);});
c.fillStyle='rgba(255,255,255,.55)';c.font='12px sans-serif';c.fillText(EN?'shifted roles: ':'已轮换 '+rounds+' 轮',w/2,h-14);$('#roundBadge').textContent=rounds+' '+String.fromCharCode(0x21bb);}
on($('#primaryBtn'),'click',function(){rounds++;offset=rounds;storeSet('rounds',rounds);renderRoster();draw();status(EN?'Roles rotated · round '+rounds:'角色已轮换 · 第 '+rounds+' 轮');});
on($('[data-export="png"]'),'click',function(){savePng($('#zooMeetCanvas'),'meeting-zoo.png');});
renderRoster();draw();
markReady(function(){return {rounds:rounds,meeting:meeting,roster:people.map(function(p,i){return p+':'+roleFor(i).en;}).join(',')};});
`;
  return renderCurio(input, { slug: 'meeting-zoo', css, body, script });
}
