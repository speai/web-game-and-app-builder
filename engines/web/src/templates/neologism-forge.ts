import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderNeologismForge(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to neologism forge', forge: 'Forge a new word', png: 'Word card PNG', share: 'Share word', hint: 'Pick a prefix, root and suffix, weld them into a word no dictionary owns.', status: 'Furnace warm. Pull the lever when you crave a word that does not exist yet.', scene: 'Fresh word', lexicon: 'Lexicon', load: 'Seed' }
    : { skip: '跳到生词制造局', forge: '锻造一个新词', png: '词卡 PNG', share: '分享生词', hint: '从词头、词根、词尾三列里挑零件，焊成一个字典里还没有的词。', status: '炉子热了。想要一个不存在的词，就拉一下把手。', scene: '刚出炉的词', lexicon: '短语录', load: '灵感种子' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '✦', '奇趣实验室 · 生词制造局', 'Curio Lab · Neologism Forge')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.load)}</span><input id="seedInput" class="sf-input" maxlength="24" type="text"></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✦ ${escapeHtml(S.forge)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-share>↗ ${escapeHtml(S.share)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <p class="sf-title">${escapeHtml(S.lexicon)}</p>
    <ul class="sf-list" id="lexList"></ul>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="forgeBadge">#0</span></div>
    <canvas id="wordCanvas" class="sf-canvas" style="aspect-ratio:4/3" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var seedEl=$('#seedInput');seedEl.value=String(OPT.seed||'moon');
var forgeCount=storeGet('forges',0);var lexicon=storeGet('lexicon',[]);if(!Array.isArray(lexicon))lexicon=[];
var shared=readShare();if(shared&&shared.word)lexicon=[shared.word].concat(lexicon).slice(0,12);
var style=String(OPT.style||'poetic');
var parts={poetic:{pre:['月','雾','星','梦','露','夜'],mid:['光','眠','汐','絮','屿','灯'],suf:['集','症','学','馆','所']},technical:{pre:['微','量','静','半','超'],mid:['波','核','序','织','折'],suf:['器','协议','引擎','学']},cozy:{pre:['软','慢','暖','闲'],mid:['团','窝','汤','布','椅'],suf:['屋','铺','时间','角']}};
var P=parts[style]||parts.poetic;
var defs=[['一种把微小情绪收进玻璃罐里的习惯。','A habit of bottling tiny feelings in glass jars.'],['指傍晚六点以后才慢慢醒来的创造力。','Creativity that only wakes after six in the evening.'],['形容某个念头轻得像一张会飞的门票。','A thought as light as a ticket that knows how to fly.'],['一种专门用来浪费在喜欢的人身上的时间单位。','A unit of time reserved for wasting on someone you like.']];
var current=lexicon[0]||null,forges=0;
function wrap(c,text,x,y,maxW,lh){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;}else line=t;}c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas($('#wordCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#3b0764');bg.addColorStop(1,'#111827');c.fillStyle=bg;c.fillRect(0,0,w,h);var word=current?current.word:'—';c.fillStyle='#f5d0fe';c.textAlign='center';c.font='800 '+Math.round(Math.min(w*word.length*0.16,w*0.2))+'px "Noto Serif SC",Georgia,serif';c.fillText(word,w/2,h*0.43);c.fillStyle='#fbcfe8';c.font='600 '+Math.round(w*0.04)+'px sans-serif';c.fillText(current?current.ipa:'',w/2,h*0.52);c.fillStyle='#fef3c7';c.font='500 '+Math.round(w*0.038)+'px sans-serif';c.textAlign='left';if(current){wrap(c,EN?current.defEn:current.def,-w*0.36+w/2,h*0.62,w*0.72,w*0.06);c.fillStyle='#d8b4fe';c.font='italic 500 '+Math.round(w*0.034)+'px Georgia,serif';c.textAlign='left';wrap(c,current.example,w*0.14,h*0.82,w*0.72,w*0.055);}c.fillStyle='rgba(255,255,255,.5)';c.font='600 11px sans-serif';c.textAlign='center';c.fillText(EN?'PROCEDURAL WORD CARD':'程序化生词词卡',w/2,h-15);$('#forgeBadge').textContent='#'+forges;}
function renderList(){var ul=$('#lexList');ul.innerHTML='';lexicon.slice(0,6).forEach(function(x){var li=document.createElement('li');li.innerHTML='<b>'+String(x.word).replace(/</g,'&lt;')+'</b> · '+String(EN?x.defEn:x.def).replace(/</g,'&lt;');ul.appendChild(li);});}
function forge(){forges++;forgeCount++;var r=rng(String(seedEl.value||'seed')+'|'+style+'|'+forgeCount);var pre=P.pre[Math.floor(r()*P.pre.length)],mid=P.mid[Math.floor(r()*P.mid.length)],suf=P.suf[Math.floor(r()*P.suf.length)];var word=pre+mid+(r()>0.45?suf:'');var d=defs[Math.floor(r()*defs.length)];var ex=EN?'“A little '+word+', please — the day needs it.”':'“今天需要一点点'+word+'，刚刚好。”';current={word:word,ipa:'/'+pre+'·'+mid+(suf?'·'+suf:'')+'/',def:d[0],defEn:d[1],example:ex,seed:seedEl.value,style:style};lexicon.unshift(current);lexicon=lexicon.slice(0,12);storeSet('lexicon',lexicon);storeSet('forges',forgeCount);renderList();draw();status(EN?'Freshly forged: '+word+' · entered the lexicon':'新词出炉：'+word+' · 已收入短语录');}
seedEl.addEventListener('input',function(){storeSet('seed',seedEl.value);draw();});
on($('#primaryBtn'),'click',forge);
on($('[data-export="png"]'),'click',function(){savePng($('#wordCanvas'),'neologism-forge.png');});
on($('[data-share]'),'click',function(){shareLink({word:current,seed:seedEl.value,style:style});});
if(!current){current={word:'月眠屿',ipa:'/月·眠·屿/',def:defs[0][0],defEn:defs[0][1],example:'“今天需要一点点月眠屿，刚刚好。”',seed:'moon',style:'poetic'};}
renderList();draw();
markReady(function(){return {forges:forges,forgeCount:forgeCount,word:current.word,lexicon:lexicon.length};});
`;
  return renderCurio(input, { slug: 'neologism-forge', css, body, script });
}
