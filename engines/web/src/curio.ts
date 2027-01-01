/**
 * SpecForge Curio Kit 2.0 —— 48 个奇趣应用的共享运行时（单文件内联，无外部依赖）。
 * 统一提供：主题/无障碍壳、Canvas 适配、下载、PNG/SVG/JSON/CSV/WAV/MIDI/PDF(打印)/WebM、
 * 本地存储、分享链接、seeded PRNG、WebAudio 提示音与文件导入。
 */
import { appShell, creditCss, creditLine, escapeHtml, jsonForScript, themeOf } from './kit';
import type { OptionValue } from './meta';

export interface CurioInput {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: Record<string, OptionValue>;
}

export interface CurioDef {
  slug: string;
  css: string;
  body: string;
  script: string;
}

export const CURIO_CSS = `
.sf-app{width:min(1080px,100%);margin:0 auto;padding:clamp(14px,3.4vw,34px) clamp(12px,3.4vw,28px) 8px;min-height:100vh;display:flex;flex-direction:column;gap:16px;min-width:0}
.sf-head{display:flex;align-items:center;gap:13px;min-width:0}
.sf-mark{width:46px;height:46px;flex:0 0 46px;border-radius:14px;display:grid;place-items:center;font-size:22px;font-weight:800;background:linear-gradient(135deg,var(--brand),color-mix(in srgb,var(--brand) 42%,#f0abfc));color:var(--on-brand);box-shadow:0 12px 30px color-mix(in srgb,var(--brand) 28%,transparent)}
.sf-head h1{font-size:clamp(21px,3.1vw,30px);line-height:1.1;margin:0;letter-spacing:-.02em;overflow-wrap:anywhere}
.sf-head p{margin:4px 0 0;color:var(--muted);font-size:clamp(12.5px,1.6vw,14px);line-height:1.4}
.sf-kicker{font-size:10.5px;font-weight:760;letter-spacing:.14em;text-transform:uppercase;color:var(--brand);margin:0 0 3px}
.sf-grid{display:grid;grid-template-columns:minmax(0,310px) minmax(0,1fr);gap:16px;align-items:start;min-width:0}
.sf-grid.wide{grid-template-columns:1fr}
.sf-panel{background:var(--surface);border:1px solid var(--line);border-radius:22px;padding:clamp(14px,2.4vw,22px);box-shadow:0 22px 50px rgba(0,0,0,.18);min-width:0;display:grid;gap:12px}
.sf-stage{background:color-mix(in srgb,var(--surface) 82%,var(--bg));border:1px solid var(--line);border-radius:22px;padding:clamp(10px,2vw,16px);min-width:0;display:grid;gap:12px;box-shadow:0 22px 50px rgba(0,0,0,.18)}
.sf-stage-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.sf-title{font-size:12px;font-weight:760;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin:0}
.sf-canvas{width:100%;height:auto;aspect-ratio:4/3;display:block;border-radius:16px;background:rgba(0,0,0,.16);touch-action:none}
.sf-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;min-width:0}
.sf-col{display:grid;gap:8px;min-width:0}
.sf-btn{min-height:44px;padding:0 15px;border-radius:12px;border:1px solid var(--line);background:var(--surface2);font-size:13px;font-weight:680;display:inline-flex;align-items:center;justify-content:center;gap:7px;transition:transform .14s,filter .16s,border-color .16s;min-width:0;white-space:nowrap}
.sf-btn:hover{border-color:var(--brand);filter:brightness(1.05)}
.sf-btn:active{transform:scale(.97)}
.sf-btn.primary{background:var(--brand);color:var(--on-brand);border-color:var(--brand);box-shadow:0 12px 28px color-mix(in srgb,var(--brand) 28%,transparent)}
.sf-btn.ghost{background:transparent}
.sf-btn.small{min-height:34px;padding:0 11px;font-size:12px;border-radius:10px}
.sf-btn.wide{width:100%}
.sf-input,.sf-select,.sf-area{width:100%;min-height:44px;border-radius:11px;border:1px solid var(--line);background:var(--surface2);padding:9px 11px;font-size:13px;min-width:0}
.sf-area{min-height:74px;resize:vertical}
.sf-label{display:grid;gap:5px;font-size:11.5px;font-weight:700;color:var(--muted);letter-spacing:.04em;min-width:0}
.sf-label input,.sf-label select,.sf-label textarea{color:var(--ink);letter-spacing:0;font-weight:560}
.sf-chips{display:flex;flex-wrap:wrap;gap:6px}
.sf-chip{padding:6px 10px;border-radius:999px;border:1px solid var(--line);background:var(--surface2);font-size:12px;font-weight:650;color:var(--muted);transition:all .14s}
.sf-chip[aria-pressed="true"],.sf-chip.on{background:var(--brand);color:var(--on-brand);border-color:var(--brand)}
.sf-badge{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;background:color-mix(in srgb,var(--brand) 15%,var(--surface2));border:1px solid color-mix(in srgb,var(--brand) 35%,var(--line));font-size:11px;font-weight:720;color:var(--brand);letter-spacing:.02em}
.sf-note{font-size:12px;color:var(--muted);line-height:1.55;margin:0}
.sf-status{font-size:12.5px;font-weight:650;color:var(--brand);min-height:19px;margin:0;line-height:1.45;overflow-wrap:anywhere}
.sf-disclaimer{border:1px dashed color-mix(in srgb,var(--brand) 45%,var(--line));border-radius:12px;padding:8px 11px;font-size:11.5px;line-height:1.5;color:var(--muted);background:color-mix(in srgb,var(--brand) 7%,transparent)}
.sf-list{display:grid;gap:7px;margin:0;padding:0;list-style:none;max-height:220px;overflow:auto}
.sf-list li{padding:8px 10px;border-radius:10px;background:var(--surface2);border:1px solid var(--line);font-size:12.5px;line-height:1.45;overflow-wrap:anywhere}
.sf-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(86px,1fr));gap:8px}
.sf-metric{padding:9px 10px;border-radius:12px;background:var(--surface2);border:1px solid var(--line);min-width:0}
.sf-metric b{display:block;font-size:17px;line-height:1.1;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.sf-metric span{display:block;font-size:10.5px;color:var(--muted);margin-top:3px;letter-spacing:.04em;text-transform:uppercase}
.sf-toast{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom));transform:translate(-50%,14px);background:var(--ink);color:var(--bg);padding:10px 15px;border-radius:999px;font-size:12.5px;font-weight:680;opacity:0;pointer-events:none;transition:all .22s;z-index:60;max-width:calc(100vw - 28px);text-align:center;box-shadow:0 12px 30px rgba(0,0,0,.25)}
.sf-toast.on{opacity:1;transform:translate(-50%,0)}
.sf-credit{margin-top:auto}
@media (max-width:820px){.sf-grid{grid-template-columns:1fr}.sf-app{padding-left:12px;padding-right:12px}}
@media (max-width:430px){.sf-btn{padding:0 12px;font-size:12.5px}.sf-panel,.sf-stage{border-radius:18px}.sf-head{gap:10px}.sf-mark{width:40px;height:40px;flex-basis:40px;font-size:19px}}
`;

export function curioHeader(input: CurioInput, glyph: string, zhKicker: string, enKicker: string): string {
  const en = input.lang === 'en';
  return `<header class="sf-head">
  <div class="sf-mark" aria-hidden="true">${escapeHtml(glyph)}</div>
  <div>
    <p class="sf-kicker">${escapeHtml(en ? enKicker : zhKicker)}</p>
    <h1>${escapeHtml(input.name)}</h1>
    <p>${escapeHtml(input.tagline)}</p>
  </div>
</header>`;
}

function runtimePrelude(slug: string, options: Record<string, OptionValue>, lang: 'zh' | 'en'): string {
  const lines = [
    `const SLUG=${jsonForScript(slug)};`,
    `const LANG=${jsonForScript(lang)};`,
    `const OPT=${jsonForScript(options)};`,
    `const EN=LANG==='en';`,
    `function $(s,r){return (r||document).querySelector(s);}`,
    `function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));}`,
    `function on(el,ev,fn){if(el)el.addEventListener(ev,fn);}`,
    `function clamp(v,a,b){return Math.max(a,Math.min(b,v));}`,
    `function lerp(a,b,t){return a+(b-a)*t;}`,
    `function hashStr(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}`,
    `function rng(seed){var a=typeof seed==='number'?seed>>>0:hashStr(String(seed));return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}`,
    `function pad2(n){return (n<10?'0':'')+n;}`,
    `function toast(msg){var el=$('#sfToast');if(!el){el=document.createElement('div');el.id='sfToast';el.className='sf-toast';el.setAttribute('role','status');el.setAttribute('aria-live','polite');document.body.appendChild(el);}el.textContent=msg;el.classList.add('on');clearTimeout(window.__sfToastT);window.__sfToastT=setTimeout(function(){el.classList.remove('on');},2200);}`,
    `function status(msg){var el=$('#status');if(el)el.textContent=msg;}`,
    `function dl(name,data,mime){var blob=data instanceof Blob?data:new Blob([data],{type:mime||'application/octet-stream'});var url=URL.createObjectURL(blob);var a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';a.style.display='none';document.body.appendChild(a);a.click();setTimeout(function(){try{URL.revokeObjectURL(url);}catch(e){}if(a.parentNode)a.parentNode.removeChild(a);},1200);window.__dlCount=(window.__dlCount||0)+1;document.body.dataset.lastDownload=name;}`,
    `function saveText(name,text,mime){dl(name,text,mime||'text/plain;charset=utf-8');}`,
    `function saveJson(obj,name){dl(name,JSON.stringify(obj,null,2),'application/json');}`,
    `function saveCsv(rows,name){var out=rows.map(function(r){return r.map(function(c){var s=String(c==null?'':c);return /[",\\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}).join(',');}).join('\\n');dl(name,'\\ufeff'+out,'text/csv;charset=utf-8');}`,
    `function canvasBlob(cv,cb,type,q){if(cv.toBlob){cv.toBlob(function(b){cb(b);},type||'image/png',q);}else{var bin=atob(cv.toDataURL(type||'image/png',q).split(',')[1]);var u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);cb(new Blob([u],{type:type||'image/png'}));}}`,
    `function savePng(cv,name){return new Promise(function(res){canvasBlob(cv,function(b){if(b)dl(name,b,'image/png');res(b);},'image/png');});}`,
    `function saveSvg(svg,name){dl(name,svg,'image/svg+xml;charset=utf-8');}`,
    `function saveWav(samples,sr,name){var n=samples.length,buf=new ArrayBuffer(44+n*2),v=new DataView(buf);function w(o,s){for(var i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));}w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);for(var i=0;i<n;i++){var s=Math.max(-1,Math.min(1,samples[i]));v.setInt16(44+i*2,s<0?s*32768:s*32767,true);}dl(name,buf,'audio/wav');}`,
    `function saveMidi(notes,name){var ev=[];function vlq(n){var a=[n&127];while(n>>=7)a.unshift((n&127)|128);return a;}notes.forEach(function(n){ev.push(0);ev.push.apply(ev,vlq(Math.round((n.t||0)*480)));ev.push(0x90);ev.push(n.pitch&127);ev.push(clamp(Math.round((n.vel==null?0.8:n.vel)*127),1,127));ev.push(0);ev.push.apply(ev,vlq(Math.round((n.dur||0.25)*480)));ev.push(0x80);ev.push(n.pitch&127);ev.push(0);});ev.push(0,0xFF,0x2F,0);var tr=[0,0xFF,0x51,0x03,0x07,0xA1,0x20].concat(ev);var len=tr.length;var hdr=[0x4D,0x54,0x68,0x64,0,0,0,6,0,0,0,1,0,1,0x01,0xE0,0x4D,0x54,0x72,0x6B,(len>>24)&255,(len>>16)&255,(len>>8)&255,len&255];var out=new Uint8Array(hdr.length+len);out.set(hdr,0);out.set(tr,hdr.length);dl(name,out,'audio/midi');}`,
    `function savePdfFromCanvas(cv,name){var W=595.28,H=841.89;var iw=cv.width,ih=cv.height;var scale=Math.min((W-48)/iw,(H-48)/ih);var dw=iw*scale,dh=ih*scale,dx=(W-dw)/2,dy=(H-dh)/2;var b64=cv.toDataURL('image/jpeg',0.92).split(',')[1];var bin=atob(b64);var img=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)img[i]=bin.charCodeAt(i);var enc=new TextEncoder();var chunks=[],offs=[0],len=0;function push(x){var b=typeof x==='string'?enc.encode(x):x;chunks.push(b);len+=b.length;}function obj(id,body){offs[id]=len;push(id+' 0 obj\\n'+body+'\\nendobj\\n');}push('%PDF-1.4\\n%\\xE2\\xE3\\xCF\\xD3\\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');offs[4]=len;push('4 0 obj\\n<< /Type /XObject /Subtype /Image /Width '+iw+' /Height '+ih+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.length+' >>\\nstream\\n');push(img);push('\\nendstream\\nendobj\\n');var cs='q '+dw.toFixed(2)+' 0 0 '+dh.toFixed(2)+' '+dx.toFixed(2)+' '+dy.toFixed(2)+' cm /Im0 Do Q';obj(5,'<< /Length '+cs.length+' >>\\nstream\\n'+cs+'\\nendstream');var xref=len;push('xref\\n0 6\\n0000000000 65535 f \\n');for(var k=1;k<=5;k++)push(String(offs[k]).padStart(10,'0')+' 00000 n \\n');push('trailer\\n<< /Size 6 /Root 1 0 R >>\\nstartxref\\n'+xref+'\\n%%EOF');var total=new Uint8Array(len),p=0;chunks.forEach(function(c){total.set(c,p);p+=c.length;});dl(name,total,'application/pdf');}`,
    `function savePdf(title,lines,name){var cv=document.createElement('canvas');cv.width=900;cv.height=1200;var c=cv.getContext('2d');c.fillStyle='#fffdf8';c.fillRect(0,0,900,1200);c.fillStyle='#231d15';c.font='bold 40px sans-serif';c.fillText(title,60,90);c.font='22px sans-serif';lines.forEach(function(ln,i){c.fillText(String(ln),60,150+i*38);});savePdfFromCanvas(cv,name);}`,
    `function saveWebm(cv,ms,frame,name,fallback){if(!cv.captureStream||typeof MediaRecorder==='undefined'){if(fallback)fallback();return;}try{var stream=cv.captureStream(0);var track=stream.getVideoTracks&&stream.getVideoTracks()[0];function grab(){try{if(track&&track.requestFrame)track.requestFrame();}catch(e){}}var mime=MediaRecorder.isTypeSupported('video/webm;codecs=vp8')?'video/webm;codecs=vp8':'video/webm';var rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1500000});var chunks=[];var done=false;rec.ondataavailable=function(e){if(e.data&&e.data.size)chunks.push(e.data);};rec.onstop=function(){if(done)return;done=true;if(chunks.length){dl(name,new Blob(chunks,{type:'video/webm'}),'video/webm');if(window.__sfApp)window.__sfApp.lastExport='webm';}else if(fallback){fallback();}};frame(0);grab();rec.start(250);var t0=performance.now();function loop(now){var p=Math.min(1,(now-t0)/ms);try{frame(p);grab();}catch(e){}if(p<1){requestAnimationFrame(loop);}else{try{rec.stop();}catch(e){if(!done&&fallback)fallback();}}}requestAnimationFrame(loop);setTimeout(function(){if(!done){try{rec.stop();}catch(e){}}},ms+1400);}catch(e){if(fallback)fallback();}}`,
    `var __actx=null;function ac(){if(!__actx){var C=window.AudioContext||window.webkitAudioContext;if(!C)return null;__actx=new C();}if(__actx.state==='suspended'){try{__actx.resume();}catch(e){}}return __actx;}`,
    `function playTone(freq,dur,type,vol,delay){var c=ac();if(!c)return;try{var t=c.currentTime+(delay||0);var o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(0.001,vol==null?0.18:vol),t+0.015);g.gain.exponentialRampToValueAtTime(0.0001,t+(dur||0.3));o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+(dur||0.3)+0.03);document.body.dataset.audio='1';}catch(e){}}`,
    `function playNoise(dur,vol){var c=ac();if(!c)return;try{var n=Math.floor(c.sampleRate*(dur||0.2));var b=c.createBuffer(1,n,c.sampleRate);var d=b.getChannelData(0);for(var i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);var s=c.createBufferSource();s.buffer=b;var g=c.createGain();g.gain.value=vol==null?0.12:vol;s.connect(g);g.connect(c.destination);s.start();document.body.dataset.audio='1';}catch(e){}}`,
    `function noteFreq(m){return 440*Math.pow(2,(m-69)/12);}`,
    `function storeKey(k){return 'sfweb:'+SLUG+':'+k;}`,
    `function storeGet(k,fb){try{var s=localStorage.getItem(storeKey(k));return s==null?fb:JSON.parse(s);}catch(e){return fb;}}`,
    `function storeSet(k,v){try{localStorage.setItem(storeKey(k),JSON.stringify(v));document.body.dataset.saved='1';return true;}catch(e){return false;}}`,
    `function storeDel(k){try{localStorage.removeItem(storeKey(k));}catch(e){}}`,
    `function copyText(s){if(navigator.clipboard&&navigator.clipboard.writeText){return navigator.clipboard.writeText(s).catch(function(){});}try{var a=document.createElement('textarea');a.value=s;a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();document.execCommand('copy');a.remove();}catch(e){}return Promise.resolve();}`,
    `function shareLink(payload){var json=JSON.stringify(payload);var b64=btoa(unescape(encodeURIComponent(json)));var hash='#s='+b64;var url='';try{history.replaceState(null,'',hash);}catch(e){try{location.hash=hash.slice(1);}catch(e2){}}if(location.hash.indexOf('#s=')===0){url=location.href;}else{url=location.href.split('#')[0]+hash;if(window.__sfApp)window.__sfApp.lastShareHash=hash;}copyText(url);if(window.__sfApp)window.__sfApp.lastShare=payload;document.body.dataset.shared='1';toast(EN?'Share link copied':'分享链接已复制');return url;}`,
    `function readShare(){try{if(location.hash.indexOf('#s=')!==0)return null;var b64=location.hash.slice(3);return JSON.parse(decodeURIComponent(escape(atob(b64))));}catch(e){return null;}}`,
    `function readJsonFile(input,cb){if(!input)return;input.addEventListener('change',function(){var f=input.files&&input.files[0];if(!f)return;var r=new FileReader();r.onload=function(){try{cb(JSON.parse(String(r.result)));}catch(e){toast(EN?'Invalid JSON file':'JSON 文件无效');}};r.readAsText(f);});}`,
    `function readTextFile(input,cb){if(!input)return;input.addEventListener('change',function(){var f=input.files&&input.files[0];if(!f)return;var r=new FileReader();r.onload=function(){cb(String(r.result),f.name);};r.readAsText(f);});}`,
    `function fitCanvas(cv){var dpr=Math.min(2,window.devicePixelRatio||1);var r=cv.getBoundingClientRect();var w=Math.max(220,Math.round(r.width||600));var h=Math.max(140,Math.round(r.height||w*0.66));cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);var c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return {ctx:c,w:w,h:h,dpr:dpr};}`,
    `function markReady(snapshot){document.body.dataset.ready='1';window.__sfApp={ready:true,slug:SLUG,lang:LANG,options:OPT,snapshot:snapshot||function(){return {ready:true,slug:SLUG};}};}`,
  ];
  return lines.join('\n');
}

export function renderCurio(input: CurioInput, def: CurioDef): string {
  const theme = themeOf(input.theme);
  const footer = creditLine(input.lang, input.name);
  const body = `${def.body}\n<div id="sfToast" class="sf-toast" role="status" aria-live="polite"></div>\n${footer}`;
  const script = `${runtimePrelude(def.slug, input.options, input.lang)}\n${def.script}`;
  return appShell({
    lang: input.lang,
    title: `${input.name} · ${input.tagline}`,
    theme,
    css: `${creditCss()}\n${CURIO_CSS}\n${def.css}`,
    body,
    script,
  });
}
