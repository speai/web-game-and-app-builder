import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderBiasedDice(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to biased dice lab', face: 'Biased face', load: 'Load level', rolls: 'Rolls per run', run: 'Run experiment', png: 'Chart PNG', hint: 'Load one face and compare observed counts with the fair-dice expectation. A higher load bends the distribution toward that face.', status: 'Fair dice so far. Add some load and run the experiment.', scene: 'Observed vs expected histogram', observed: 'Observed', expected: 'Expected' }
    : { skip: '跳到偏心骰子实验室', face: '偏心面', load: '灌铅程度', rolls: '每次模拟次数', run: '跑一次实验', png: '实验图 PNG', hint: '给一面灌铅，把实测频数和不偏心时的期望放在一起对比：灌铅越高，分布越往那一面偏。', status: '现在是公平骰子。加点灌铅，跑一次实验。', scene: '实测与期望直方图', observed: '实测', expected: '期望' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '⚁', '奇趣实验室 · 偏心骰子实验室', 'Curio Lab · Biased Dice Lab')}
<div class="sf-grid">
  <section class="sf-panel">
    <label class="sf-label"><span>${escapeHtml(S.face)} <b id="faceVal">6</b></span><input id="faceRange" type="range" min="1" max="6" step="1"></label>
    <label class="sf-label"><span>${escapeHtml(S.load)} <b id="loadVal">35%</b></span><input id="loadRange" type="range" min="0" max="90" step="5"></label>
    <label class="sf-label"><span>${escapeHtml(S.rolls)}</span><select id="rollsSelect" class="sf-select"><option value="100">100</option><option value="1000">1,000</option><option value="10000">10,000</option></select></label>
    <button id="primaryBtn" class="sf-btn primary wide" type="button">⚄ ${escapeHtml(S.run)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="runBadge">0 runs</span></div>
    <canvas id="diceCanvas" class="sf-canvas" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-label input[type="range"]{width:100%;accent-color:var(--brand);padding:0;min-height:28px}`;
  const script = `
var fR=$('#faceRange'),lR=$('#loadRange'),rollSel=$('#rollsSelect');
fR.value=String(Math.round(Number(OPT.biasFace)||6));lR.value=String(Math.round(Number(OPT.load)||35));rollSel.value=String(OPT.rolls||'1000');
var face=Number(fR.value),load=Number(lR.value),rolls=Number(rollSel.value);
var obs=[0,0,0,0,0,0],runs=storeGet('runs',0),lastN=0;
function probs(){var p=[];var bonus=load/100*0.62;for(var i=0;i<6;i++)p.push(i+1===face?(1+5*bonus)/6:(1-bonus)/6);return p;}
function simulate(){obs=[0,0,0,0,0,0];var pr=probs(),n=Number(rollSel.value);for(var i=0;i<n;i++){var r=Math.random(),acc=0;for(var d=0;d<6;d++){acc+=pr[d];if(r<=acc){obs[d]++;break;}}}lastN=n;}
var cv=$('#diceCanvas');
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#1f2937');bg.addColorStop(1,'#0b1020');c.fillStyle=bg;c.fillRect(0,0,w,h);var padL=w*0.09,padR=w*0.05,padT=h*0.12,padB=h*0.16;var bw=(w-padL-padR)/6;var pr=probs();var max=1;obs.forEach(function(v){if(v>max)max=v;});for(var i=0;i<6;i++){var p=pr[i]*(lastN||rolls);if(p>max)max=p;}
c.strokeStyle='rgba(255,255,255,.2)';c.lineWidth=1;c.beginPath();c.moveTo(padL,h-padB);c.lineTo(w-padR,h-padB);c.stroke();
for(var d=0;d<6;d++){var x=padL+d*bw+bw*0.15,barW=bw*0.7;var ho=obs[d]/max*(h-padT-padB);var he=pr[d]*(lastN||rolls)/max*(h-padT-padB);c.fillStyle=d+1===face?'#f472b6':'#38bdf8';c.fillRect(x,h-padB-ho,barW,ho);c.strokeStyle='#fde68a';c.lineWidth=2;c.strokeRect(x,h-padB-he,barW,he);c.fillStyle='rgba(255,255,255,.8)';c.font='700 '+Math.round(w*0.034)+'px sans-serif';c.textAlign='center';c.fillText(String(d+1),x+barW/2,h-padB+18);c.fillStyle='#fff';c.font='600 '+Math.round(w*0.026)+'px sans-serif';c.fillText(String(obs[d]),x+barW/2,h-padB-ho-8);}
c.fillStyle='rgba(255,255,255,.85)';c.font='600 12px sans-serif';c.textAlign='left';c.fillText(EN?'runs: ':'实验次数：'+runs+' · 偏心面 '+face+' · 灌铅 '+load+'%',12,20);c.fillStyle='#38bdf8';c.fillRect(12,h-20,12,8);c.fillStyle='rgba(255,255,255,.75)';c.fillText(EN?'Observed':'实测',28,h-13);c.strokeStyle='#fde68a';c.strokeRect(92,h-20,12,8);c.fillText(EN?'Expected':'期望',108,h-13);$('#faceVal').textContent=String(face);$('#loadVal').textContent=load+'%';$('#runBadge').textContent=runs+' runs';}
function update(){face=Number(fR.value);load=Number(lR.value);draw();}
fR.addEventListener('input',update);lR.addEventListener('input',update);
on($('#primaryBtn'),'click',function(){face=Number(fR.value);load=Number(lR.value);simulate();runs++;storeSet('runs',runs);storeSet('setup',{face:face,load:load,rolls:Number(rollSel.value)});draw();var top=obs.indexOf(Math.max.apply(null,obs))+1;status(EN?'Simulated '+(Number(rollSel.value)).toLocaleString()+' rolls · most frequent face: '+top:'模拟 '+Number(rollSel.value).toLocaleString()+' 次 · 出现最多的是 '+top+' 点');});
on($('[data-export="png"]'),'click',function(){savePng(cv,'biased-dice.png');});
simulate();draw();
markReady(function(){return {runs:runs,face:face,load:load,rolls:Number(rollSel.value),observed:obs.join(',')};});
`;
  return renderCurio(input, { slug: 'biased-dice', css, body, script });
}
