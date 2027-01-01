import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

const DATA: Record<string, { parts: string[]; pinyin: string; meaning: string; meaningEn: string; words: string[] }> = {
  明: { parts: ['日', '月'], pinyin: 'míng', meaning: '明亮；清楚', meaningEn: 'bright; clear', words: ['明亮', '明天', '明白'] },
  休: { parts: ['亻', '木'], pinyin: 'xiū', meaning: '休息；停止', meaningEn: 'rest; stop', words: ['休息', '休假', '午休'] },
  森: { parts: ['木', '木', '木'], pinyin: 'sēn', meaning: '树木很多', meaningEn: 'dense forest', words: ['森林', '森严'] },
  林: { parts: ['木', '木'], pinyin: 'lín', meaning: '成片的树', meaningEn: 'woods', words: ['树林', '森林', '竹林'] },
  好: { parts: ['女', '子'], pinyin: 'hǎo', meaning: '优点多；令人满意', meaningEn: 'good; fine', words: ['你好', '美好', '好玩'] },
  尖: { parts: ['小', '大'], pinyin: 'jiān', meaning: '物体锐利的末端', meaningEn: 'sharp tip', words: ['尖尖', '山尖', '笔尖'] },
  尘: { parts: ['小', '土'], pinyin: 'chén', meaning: '细小的土粒；灰尘', meaningEn: 'dust', words: ['灰尘', '尘土', '一尘不染'] },
  男: { parts: ['田', '力'], pinyin: 'nán', meaning: '男性', meaningEn: 'man; male', words: ['男人', '男孩', '男生'] },
  看: { parts: ['手', '目'], pinyin: 'kàn', meaning: '用眼观察', meaningEn: 'look; see', words: ['看书', '看见', '好看'] },
  采: { parts: ['爫', '木'], pinyin: 'cǎi', meaning: '摘取；选取', meaningEn: 'pick; gather', words: ['采花', '采摘', '采用'] },
  炎: { parts: ['火', '火'], pinyin: 'yán', meaning: '极热；炎症', meaningEn: 'flame; hot', words: ['炎热', '发炎', '炎夏'] },
  品: { parts: ['口', '口', '口'], pinyin: 'pǐn', meaning: '尝味；品质；种类', meaningEn: 'taste; grade', words: ['品尝', '品质', '小品'] },
  晶: { parts: ['日', '日', '日'], pinyin: 'jīng', meaning: '光亮透明', meaningEn: 'crystal; bright', words: ['水晶', '晶亮', '结晶'] },
  苗: { parts: ['艹', '田'], pinyin: 'miáo', meaning: '刚长出的植物', meaningEn: 'seedling', words: ['禾苗', '树苗', '苗条'] },
  秋: { parts: ['禾', '火'], pinyin: 'qiū', meaning: '一年的第三季', meaningEn: 'autumn', words: ['秋天', '秋风', '秋千'] },
  坐: { parts: ['人', '人', '土'], pinyin: 'zuò', meaning: '臀部着地或坐具', meaningEn: 'sit', words: ['坐下', '请坐', '坐车'] },
  众: { parts: ['人', '人', '人'], pinyin: 'zhòng', meaning: '许多人', meaningEn: 'crowd', words: ['众人', '观众', '大众'] },
  从: { parts: ['人', '人'], pinyin: 'cóng', meaning: '跟随；自、由', meaningEn: 'follow; from', words: ['从前', '自从', '跟从'] },
  灶: { parts: ['火', '土'], pinyin: 'zào', meaning: '生火做饭的设备', meaningEn: 'stove', words: ['灶台', '灶火', '灶间'] },
  鸣: { parts: ['口', '鸟'], pinyin: 'míng', meaning: '鸟兽或器物发声', meaningEn: 'chirp; sound', words: ['鸣叫', '鸟鸣', '共鸣'] },
  笔: { parts: ['竹', '毛'], pinyin: 'bǐ', meaning: '书写工具', meaningEn: 'pen; brush', words: ['铅笔', '毛笔', '笔记本'] },
  湖: { parts: ['氵', '胡'], pinyin: 'hú', meaning: '被陆地围住的大片水域', meaningEn: 'lake', words: ['湖水', '西湖', '湖边'] },
  河: { parts: ['氵', '可'], pinyin: 'hé', meaning: '天然或人工的水道', meaningEn: 'river', words: ['小河', '河流', '河水'] },
  海: { parts: ['氵', '每'], pinyin: 'hǎi', meaning: '靠近陆地的大片咸水', meaningEn: 'sea', words: ['大海', '海洋', '海边'] },
  桃: { parts: ['木', '兆'], pinyin: 'táo', meaning: '桃树；桃子', meaningEn: 'peach', words: ['桃子', '桃花', '桃源'] },
  梅: { parts: ['木', '每'], pinyin: 'méi', meaning: '梅树；梅花；梅子', meaningEn: 'plum', words: ['梅花', '青梅', '话梅'] },
  花: { parts: ['艹', '化'], pinyin: 'huā', meaning: '植物的繁殖器官', meaningEn: 'flower', words: ['花朵', '鲜花', '开花'] },
  草: { parts: ['艹', '早'], pinyin: 'cǎo', meaning: '草本植物', meaningEn: 'grass', words: ['小草', '草地', '青草'] },
  树: { parts: ['木', '对'], pinyin: 'shù', meaning: '木本植物', meaningEn: 'tree', words: ['大树', '树林', '果树'] },
  村: { parts: ['木', '寸'], pinyin: 'cūn', meaning: '乡间聚居的地方', meaningEn: 'village', words: ['村子', '农村', '山村'] },
  城: { parts: ['土', '成'], pinyin: 'chéng', meaning: '城市；城墙', meaningEn: 'city; wall', words: ['城市', '长城', '城堡'] },
  地: { parts: ['土', '也'], pinyin: 'dì', meaning: '大地；地方', meaningEn: 'earth; place', words: ['大地', '土地', '地方'] },
};

export function renderHanziAutopsy(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to Hanzi dissection table', choose: 'Choose a character', assemble: 'Drop components here to rebuild the character', check: 'Dissect & check', png: 'Dissection card PNG', json: 'Collection JSON', hint: 'Click or drag its components into the tray. Data reviewed by hand for 32 common characters; component variants are simplified for play.', status: 'Pick a character and take it apart, bone by bone.', scene: 'Dissection card', tray: 'Component tray', trayEmpty: 'Drop or tap components', pinyin: 'Pinyin', meaning: 'Meaning', words: 'Example words', correct: 'Rebuilt correctly!', wrong: 'Not quite — try the pieces again.' }
    : { skip: '跳到汉字解剖台', choose: '选一个汉字', assemble: '把部件拖到这里，拼回这个字', check: '拼合解剖', png: '解剖卡 PNG', json: '收藏 JSON', hint: '点击或拖动部件放进托盘；32 个常用字的拆解与词例已做人工审校，部件按通用形略作简化。', status: '选一个字，把它一块块拆开看。', scene: '解剖卡', tray: '部件托盘', trayEmpty: '拖入或点选部件', pinyin: '拼音', meaning: '义项', words: '词例', correct: '拼合正确！', wrong: '还差一点，再换一块试试。' };
  const options = Object.keys(DATA).map((k) => `<option value="${k}">${k}</option>`).join('');
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '字', '奇趣实验室 · 汉字解剖台', 'Curio Lab · Hanzi Dissection Table')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.choose)}</span><select id="charSelect" class="sf-select">${options}</select></label>
    <div class="sf-label"><span>${escapeHtml(S.tray)}</span><div id="tray" class="tray" aria-label="${escapeHtml(S.tray)}"></div></div>
    <div class="sf-label"><span>${escapeHtml(S.assemble)}</span><div id="dropZone" class="tray drop" tabindex="0"></div></div>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">✦ ${escapeHtml(S.check)}</button>
    <div class="sf-row"><button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button><button class="sf-btn" type="button" data-export="json">{} ${escapeHtml(S.json)}</button></div>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="scoreBadge">0</span></div>
    <canvas id="hanziCanvas" class="sf-canvas" style="aspect-ratio:4/5" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.tray{display:flex;flex-wrap:wrap;gap:7px;min-height:48px;padding:8px;border-radius:12px;border:1px solid var(--line);background:var(--surface2);align-content:flex-start}
.tray.drop{border-style:dashed;min-height:64px}
.piece{min-width:42px;height:42px;padding:0 10px;border-radius:11px;border:1px solid var(--line);background:var(--surface);font-size:20px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;cursor:grab;box-shadow:0 4px 12px rgba(0,0,0,.14)}
.piece:hover{border-color:var(--brand);transform:translateY(-1px)}
.piece.used{opacity:.35;pointer-events:none}`;
  const script = `
var DATA=${JSON.stringify(DATA)};
var select=$('#charSelect');select.value=String(OPT.char||'明');if(!DATA[select.value])select.value='明';
var score=storeGet('score',0),collection=storeGet('collection',[]);if(!Array.isArray(collection))collection=[];
var char=select.value,info=DATA[char],remaining=[],assembled=[],attempts=0,correct=false;
function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
function reset(){char=select.value;info=DATA[char];remaining=shuffle(info.parts.slice());assembled=[];correct=false;attempts=0;renderTray();draw();status(EN?'Character loaded: '+char+' — take it apart':'已选中「'+char+'」，把它拼回原样');}
function renderTray(){var tray=$('#tray');tray.innerHTML='';remaining.forEach(function(p,idx){var b=document.createElement('button');b.type='button';b.className='piece';b.textContent=p;b.draggable=true;b.dataset.i=idx;b.addEventListener('click',function(){take(idx);});b.addEventListener('dragstart',function(e){e.dataTransfer.setData('text/plain',String(idx));});tray.appendChild(b);});var dz=$('#dropZone');dz.innerHTML='';if(!assembled.length){dz.textContent=OPT&&0?'':EN?'Drop or tap components':'拖入或点选部件';dz.style.color='var(--muted)';dz.style.fontSize='12px';}else{dz.style.color='';dz.style.fontSize='';assembled.forEach(function(p,idx){var b=document.createElement('button');b.type='button';b.className='piece';b.textContent=p;b.title=EN?'Remove':'取回';b.addEventListener('click',function(){assembled.splice(idx,1);remaining.push(p);renderTray();draw();});dz.appendChild(b);});}}
function take(idx){var p=remaining.splice(idx,1)[0];assembled.push(p);renderTray();draw();}
var dz=$('#dropZone');dz.addEventListener('dragover',function(e){e.preventDefault();dz.classList.add('drop');});dz.addEventListener('drop',function(e){e.preventDefault();var i=Number(e.dataTransfer.getData('text/plain'));if(!isNaN(i)&&remaining[i]!=null)take(i);});
function wrap(c,text,x,y,maxW,lh){var line='',row=0;for(var i=0;i<text.length;i++){var t=line+text[i];if(c.measureText(t).width>maxW&&line){c.fillText(line,x,y+row*lh);line=text[i];row++;}else line=t;}c.fillText(line,x,y+row*lh);}
function draw(){var g=fitCanvas($('#hanziCanvas')),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#f5efe2');bg.addColorStop(1,'#e7dcc5');c.fillStyle=bg;c.fillRect(0,0,w,h);var pad=w*0.09;c.strokeStyle='#b45309';c.lineWidth=2;c.strokeRect(pad,pad,w-pad*2,h-pad*2);c.fillStyle='#7c2d12';c.textAlign='center';c.font='700 '+Math.round(w*0.05)+'px sans-serif';c.fillText(EN?'HANZI DISSECTION':'汉字解剖卡',w/2,h*0.1);c.fillStyle='#1c1917';c.font='800 '+Math.round(w*0.27)+'px "Noto Serif SC",serif';c.fillText(char,w/2,h*0.34);
c.fillStyle='#9a3412';c.font='700 '+Math.round(w*0.065)+'px sans-serif';c.fillText(assembled.length?assembled.join('  +  '):info.parts.join('  +  '),w/2,h*0.44);c.fillStyle=correct?'#15803d':'#57534e';c.font='600 '+Math.round(w*0.045)+'px sans-serif';c.fillText(correct?(EN?'REBUILT':'拼合正确'):(EN?'in progress':'拼合中'),w/2,h*0.49);
c.textAlign='left';c.fillStyle='#292524';c.font='700 '+Math.round(w*0.05)+'px sans-serif';c.fillText((EN?'Pinyin: ':'拼音：')+info.pinyin,pad*1.3,h*0.57);c.font='500 '+Math.round(w*0.043)+'px sans-serif';c.fillText((EN?'Meaning: ':'义项：')+(EN?info.meaningEn:info.meaning),pad*1.3,h*0.63);c.fillText(EN?'Words:':'词例：',pad*1.3,h*0.69);c.font='600 '+Math.round(w*0.05)+'px "Noto Serif SC",serif';c.fillText(info.words.join(' · '),pad*1.3,h*0.75);c.fillStyle='#78716c';c.font='500 '+Math.round(w*0.032)+'px sans-serif';wrap(c,EN?'Data note: 32 common characters, hand-reviewed; component shapes simplified for play.':'数据说明：32 个常用字已人工审校；部件形按通用形略作简化。',pad*1.3,h*0.86,w-pad*2.6,w*0.042);
c.fillStyle='#b45309';c.font='700 '+Math.round(w*0.035)+'px sans-serif';c.textAlign='center';c.fillText((EN?'Stamps: ':'已收集：')+score,w/2,h*0.95);$('#scoreBadge').textContent=String(score);}
function check(){attempts++;storeSet('attempts',attempts);var ok=assembled.join('')===info.parts.join('')&&assembled.length===info.parts.length;correct=ok;if(ok){score++;if(collection.indexOf(char)<0)collection.push(char);storeSet('score',score);storeSet('collection',collection);playTone(659,0.12,'triangle',0.06);playTone(784,0.16,'triangle',0.06,0.1);status(EN?'Rebuilt '+char+' correctly! '+info.pinyin+' · '+info.meaningEn:'「'+char+'」拼合正确！'+info.pinyin+' · '+info.meaning);}else{status(EN?'Not quite. Pieces should match '+info.parts.length+' slots.':'还不对。这个字需要 '+info.parts.length+' 个部件。');}draw();}
select.addEventListener('change',reset);
on($('#primaryBtn'),'click',check);
on($('[data-export="png"]'),'click',function(){savePng($('#hanziCanvas'),'hanzi-autopsy.png');});
on($('[data-export="json"]'),'click',function(){saveJson({schemaVersion:1,char:char,parts:info.parts,pinyin:info.pinyin,meaning:info.meaning,words:info.words,collection:collection,score:score},'hanzi-autopsy.json');});
reset();
markReady(function(){return {char:char,assembled:assembled.join(''),attempts:attempts,correct:correct,score:score,collection:collection.length};});
`;
  return renderCurio(input, { slug: 'hanzi-autopsy', css, body, script });
}
