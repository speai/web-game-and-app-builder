import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderChordCompass(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en
    ? { skip: 'Skip to chord compass', play: 'Play arpeggio', png: 'Compass PNG', hint: 'Turn the circle of fifths: choose a root and mode, hear the arpeggio, see the scale degrees and chord tones.', status: 'The compass points at C major. Press play to hear its colors.', scene: 'Circle-of-fifths compass', chord: 'Chord tones', degrees: 'Scale degrees' }
    : { skip: '跳到和弦罗盘', play: '弹奏分解和弦', png: '罗盘图 PNG', hint: '转动五度圈：选根音与大小调，听分解和弦，看级数、和弦音与指板提示。', status: '罗盘停在 C 大调。按弹奏听听它的颜色。', scene: '五度圈罗盘', chord: '和弦音', degrees: '音级' };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, '◎', '奇趣实验室 · 和弦罗盘', 'Curio Lab · Chord Compass')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">♪ ${escapeHtml(S.play)}</button>
    <button class="sf-btn" type="button" data-export="png">▣ ${escapeHtml(S.png)}</button>
    <p class="sf-note">${escapeHtml(S.hint)}</p>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
    <div class="sf-metrics"><div class="sf-metric"><b id="rootMetric">C</b><span>${en ? 'Root' : '根音'}</span></div><div class="sf-metric"><b id="chordMetric">C E G</b><span>${escapeHtml(S.chord)}</span></div><div class="sf-metric"><b id="playMetric">0</b><span>${en ? 'Plays' : '弹奏'}</span></div></div>
  </section>
  <section class="sf-stage">
    <div class="sf-stage-head"><p class="sf-title">${escapeHtml(S.scene)}</p><span class="sf-badge" id="modeBadge">major</span></div>
    <canvas id="compassCanvas" class="sf-canvas" style="aspect-ratio:1/1" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = ``;
  const script = `
var NOTES=['C','G','D','A','E','B','F#','Db','Ab','Eb','Bb','F'];
var PC={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11};
var root=String(OPT.root||'C');if(NOTES.indexOf(root)<0)root='C';var mode=String(OPT.mode||'major');var seventh=OPT.seventh!==false;
var plays=storeGet('plays',0),rootPc=PC[root]||0;
function scalePcs(){var base=mode==='minor'?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];return base.map(function(x){return (rootPc+x)%12;});}
function chordPcs(){var s=scalePcs();var idx=[0,2,4,6].slice(0,seventh?4:3);return idx.map(function(i){return s[i%7];});}
function midi(pc,oct){return 12*(oct==null?4:oct)+pc;}
function noteName(pc){return ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][pc];}
function rootName(idx){return NOTES[idx];}
var cv=$('#compassCanvas');
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;c.clearRect(0,0,w,h);var bg=c.createRadialGradient(w/2,h/2,10,w/2,h/2,w*0.7);bg.addColorStop(0,'#2e1065');bg.addColorStop(1,'#090614');c.fillStyle=bg;c.fillRect(0,0,w,h);var cx=w/2,cy=h/2,R=Math.min(w,h)*0.35;c.strokeStyle='rgba(255,255,255,.14)';c.lineWidth=1;for(var k=0;k<3;k++){c.beginPath();c.arc(cx,cy,R*(0.55+k*0.22),0,6.28);c.stroke();}c.strokeStyle='rgba(255,255,255,.08)';for(var i=0;i<12;i++){var a=-Math.PI/2+i*Math.PI/6;c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+Math.cos(a)*R,cy+Math.sin(a)*R);c.stroke();}
var chord=chordPcs(),scale=scalePcs();for(var i2=0;i2<12;i2++){var a2=-Math.PI/2+i2*Math.PI/6;var x=cx+Math.cos(a2)*R,y=cy+Math.sin(a2)*R;var nm=NOTES[i2];var pc=PC[nm];var isRoot=nm===root;var inScale=scale.indexOf(pc)>=0;var inChord=chord.indexOf(pc)>=0;c.beginPath();c.arc(x,y,isRoot?R*0.105:R*0.072,0,6.28);c.fillStyle=isRoot?'#fde68a':inChord?'#f0abfc':inScale?'rgba(244,114,182,.35)':'rgba(255,255,255,.08)';c.fill();c.strokeStyle=isRoot?'#fff':inChord?'#f0abfc':'rgba(255,255,255,.25)';c.lineWidth=isRoot?3:1.5;c.stroke();c.fillStyle=isRoot?'#3b0764':inScale?'#fdf2f8':'rgba(255,255,255,.55)';c.font='700 '+Math.round(w*0.036)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(nm,x,y);}
c.fillStyle='rgba(255,255,255,.9)';c.font='800 '+Math.round(w*0.07)+'px sans-serif';c.fillText(root+' '+(mode==='minor'?'m':'maj'),cx,cy-R*0.16);c.font='600 '+Math.round(w*0.038)+'px sans-serif';c.fillStyle='#f0abfc';c.fillText(chord.map(noteName).join(' · '),cx,cy+R*0.1);c.fillStyle='rgba(255,255,255,.52)';c.font='11px sans-serif';c.fillText(EN?'circle of fifths · procedural':'五度圈 · 程序化',cx,h-14);
$('#rootMetric').textContent=root;$('#chordMetric').textContent=chord.map(noteName).join(' ');$('#modeBadge').textContent=mode+(seventh?'7':'');$('#playMetric').textContent=String(plays);}
function play(){plays++;storeSet('plays',plays);var chord=chordPcs();[0,1,2,3].slice(0,chord.length).forEach(function(i,idx){var pc=chord[i];playTone(noteFreq(midi(pc,i===0?3:4)),0.75,'triangle',0.11,idx*0.16);});if(mode==='minor')playTone(noteFreq(midi(rootPc,3)),0.9,'sine',0.06,0.05);status(EN?'Arpeggio: '+chord.map(noteName).join(' → ')+' · plays '+plays:'分解和弦：'+chord.map(noteName).join(' → ')+' · 第 '+plays+' 次');draw();}
on($('#primaryBtn'),'click',play);
on($('[data-export="png"]'),'click',function(){savePng(cv,'chord-compass.png');});
draw();
markReady(function(){return {root:root,mode:mode,seventh:seventh,plays:plays,chord:chordPcs().map(noteName).join(',')};});
`;
  return renderCurio(input, { slug: 'chord-compass', css, body, script });
}
