import type { BrandConfig } from '@games/ui';
import { customThemeCss, isAllowedLogoDataUrl } from './brand';

/** The object written into window.__GAME_CONFIG__ of a generated game. */
export interface RuntimeConfig {
  brand: BrandConfig;
  game: Record<string, unknown>;
  /** Optional local-only uploaded logo (data URL); used as favicon in single-file exports. */
  logoDataUrl?: string | null;
  /** Document language for the exported HTML (Studio 2.0 basic bilingual export). Defaults to zh-CN. */
  htmlLang?: 'zh-CN' | 'en';
  /**
   * SpecForge 素材独立库（Asset Forge）注入的可选素材层（2D 全面 AI 化 L0 主视觉）。
   * 只做开始页 / 舞台背景的装饰层（body::before），不进入玩法判定、不改布局与交互。
   */
  assets?: {
    mode?: 'standard' | 'rich' | 'light' | 'none';
    /** data:image/... 的 L0 主视觉输入（base64 内联；仅用于合成 #sf-keyart，不重复写入 __GAME_CONFIG__）；外置模式为 assets/keyart.webp */
    keyArt?: string;
    /** L2 装饰底纹：data:image/...（内联）或 assets/texture.webp（PWA 外置），叠在主视觉下方作暗纹，不参与玩法 */
    texture?: string;
    /** data:audio/mpeg;base64,... 的 L1 循环 BGM 输入（仅用于合成 #sf-bgm，不重复写入 __GAME_CONFIG__）；外置模式为 assets/bgm.mp3 */
    bgm?: string;
    /** L1 BGM 曲目标题（用于署名注释 / 无障碍标签） */
    bgmTitle?: string;
    /** L1 BGM 署名文本（写进 HTML 注释与 window.__GAME_CONFIG__，随包分发） */
    bgmAttribution?: string;
    /** 整体署名文本（keyart + BGM，写进 HTML 注释，随包分发） */
    attribution?: string;
    /** 写到 window.__GAME_CONFIG__ 的标记位：主视觉已内联，避免把 base64 再复制一份 */
    keyArtInline?: boolean;
    /** 外置素材标记：主视觉 / 底纹 / BGM 以 assets/ 相对路径引用（PWA 套件） */
    keyArtPath?: string;
    texturePath?: string;
    /** 写到 window.__GAME_CONFIG__ 的标记位：装饰底纹已内联 */
    textureInline?: boolean;
    /** 写到 window.__GAME_CONFIG__ 的标记位：循环 BGM 已内联，避免把 base64 再复制一份 */
    bgmInline?: boolean;
    bgmPath?: string;
  };
}

export interface SkinLook {
  bg: string;
  accent: string;
  ink: string;
  dark: boolean;
  /** Present when the user picked a custom brand accent (Studio 2.0). */
  accentStrong?: string;
  accentSoft?: string;
  customAccent?: boolean;
}

export interface ComposeOptions {
  /** When true, link ./manifest.webmanifest and register ./sw.js (PWA kit mode). */
  pwa?: boolean;
  /** PWA 外置素材：assets.keyArt / assets.texture / assets.bgm 允许 assets/<safe-name> 相对路径（不打成 data URL）。 */
  externalAssets?: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** JSON safe to embed inside an inline <script> (no `</script>` or raw line separators). */
function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** Rounded-square favicon with the first character of the game name on the skin accent. */
export function buildFaviconSvg(name: string, look: Pick<SkinLook, 'accent' | 'ink'>): string {
  const glyph = escapeHtml((Array.from(name.trim())[0] ?? 'G').toUpperCase());
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="15" fill="${look.accent}"/>` +
    `<text x="32" y="34" text-anchor="middle" dominant-baseline="central" ` +
    `font-family="system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif" ` +
    `font-size="34" font-weight="800" fill="${look.ink}">${glyph}</text>` +
    `</svg>`
  );
}

/**
 * Assembles a finished single-file game: HTML shell + inline brand/game config +
 * inlined template runtime (IIFE JS with CSS baked in). No external requests —
 * double-click the file or upload it to any static host.
 */
export function composeGameHtml(config: RuntimeConfig, runtimeJs: string, look: SkinLook, options: ComposeOptions = {}): string {
  const brand = config.brand;
  const assets = config.assets?.mode === 'none' ? undefined : config.assets;
  const external = options.externalAssets === true;
  const DATA_IMG = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;
  const DATA_AUDIO = /^data:audio\/(mpeg|mp3|ogg|wav);base64,[A-Za-z0-9+/=]+$/;
  const EXTERNAL_REF = /^assets\/[a-z0-9][a-z0-9._-]*$/;
  const pickAsset = (value: unknown, dataRe: RegExp): string | null =>
    typeof value === 'string' && (dataRe.test(value) || (external && EXTERNAL_REF.test(value))) ? value : null;
  const keyArt = pickAsset(assets?.keyArt, DATA_IMG);
  const texture = pickAsset(assets?.texture, DATA_IMG);
  const bgm = pickAsset(assets?.bgm, DATA_AUDIO);
  const isInline = (v: string | null): boolean => !!v && v.startsWith('data:');
  // 注意：base64 只内联一份（#sf-keyart / #sf-bgm）；__GAME_CONFIG__ 只放标记位 / 外置路径与署名元数据，
  // 否则 1.5 MB 的 BGM 会在单文件里重复两次。PWA 外置模式直接引用 assets/ 下的文件。
  const safeAssets = keyArt || texture || bgm
    ? {
        mode: assets?.mode ?? 'standard',
        ...(keyArt ? (isInline(keyArt) ? { keyArtInline: true } : { keyArtPath: keyArt }) : {}),
        ...(texture ? (isInline(texture) ? { textureInline: true } : { texturePath: texture }) : {}),
        ...(bgm ? (isInline(bgm) ? { bgmInline: true } : { bgmPath: bgm }) : {}),
        ...(bgm && typeof assets?.bgmTitle === 'string' ? { bgmTitle: assets.bgmTitle } : {}),
        ...(bgm && typeof assets?.bgmAttribution === 'string' ? { bgmAttribution: assets.bgmAttribution } : {}),
        ...(typeof assets?.attribution === 'string' ? { attribution: assets.attribution } : {}),
      }
    : undefined;
  const safeConfig: RuntimeConfig = {
    brand: config.brand,
    game: config.game,
    ...(config.htmlLang ? { htmlLang: config.htmlLang } : {}),
    ...(isAllowedLogoDataUrl(config.logoDataUrl) ? { logoDataUrl: config.logoDataUrl } : {}),
    ...(safeAssets ? { assets: safeAssets } : {}),
  };
  // 2D 全面 AI 化：L0 主视觉 + L2 底纹仅作为舞台背景装饰层（不拦截指针、不改玩法层 z-index 顺序）
  // 有底纹时第一层主视觉 cover、第二层底纹 512px 平铺，主视觉半透明透出暗纹；只有底纹时直接平铺。
  const bgLayers = keyArt && texture
    ? `url("${keyArt}") center/cover no-repeat,url("${texture}") center/512px repeat`
    : keyArt
      ? `url("${keyArt}") center/cover no-repeat`
      : texture
        ? `url("${texture}") center/512px repeat`
        : '';
  const keyArtCss = bgLayers
    ? `    <style id="sf-keyart">body::before{content:"";position:fixed;inset:0;z-index:0;background:${bgLayers};opacity:.5;pointer-events:none}body::after{content:"";position:fixed;inset:0;z-index:0;background:linear-gradient(180deg,rgba(0,0,0,.06),rgba(0,0,0,.22));pointer-events:none}#game-root{position:relative;z-index:1}</style>\n`
    : '';
  const keyArtComment = safeAssets?.attribution ? `\n<!-- SpecForge Asset Forge · ${escapeHtml(safeAssets.attribution).replaceAll('--', '—')} -->` : '';
  // L1 循环 BGM：自包含控制器（不改 123 个内核 bundle）：首手势解锁播放、静音偏好持久化、切后台暂停、循环播放。
  // 不复用 2D AudioDirector：运行时 bundle 是独立 IIFE，未打包 director；此控制器只碰独立 <audio> 元素。
  const bgmStyle = bgm
    ? `    <style id="sf-bgm-style">#sf-bgm{display:none}#sf-bgm-btn{position:fixed;right:calc(10px + env(safe-area-inset-right,0px));bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:2147483000;width:36px;height:36px;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:rgba(12,14,20,.6);color:#fff;font:600 15px/1 system-ui,sans-serif;display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(6px);opacity:.78;touch-action:manipulation;-webkit-tap-highlight-color:transparent}#sf-bgm-btn[aria-pressed="true"]{opacity:1}</style>\n`
    : '';
  const bgmEl = bgm
    ? `    <audio id="sf-bgm" loop preload="auto" playsinline src="${bgm}"></audio>\n    <button id="sf-bgm-btn" type="button" aria-label="背景音乐：点击静音" aria-pressed="false">♪</button>\n`
    : '';
  const bgmScript = bgm
    ? `    <script id="sf-bgm-ctl">(function(){
var a=document.getElementById('sf-bgm'),b=document.getElementById('sf-bgm-btn');if(!a||!b)return;
var KEY='games:bgm-muted',muted=false,unlocked=false;try{muted=localStorage.getItem(KEY)==='1';}catch(e){}
a.volume=0.5;a.muted=muted;
function paint(){var on=unlocked&&!muted&&!a.paused;b.textContent=on?'♫':'♪';b.setAttribute('aria-pressed',on?'true':'false');b.setAttribute('aria-label',muted?'播放背景音乐':'背景音乐：点击静音');}
function start(){if(muted||document.hidden)return;var p=a.play();if(p&&p.catch)p.catch(function(){});}
function onGesture(){if(unlocked){paint();return;}unlocked=true;start();paint();window.removeEventListener('pointerdown',onGesture,true);window.removeEventListener('keydown',onGesture,true);window.removeEventListener('touchstart',onGesture,true);}
window.addEventListener('pointerdown',onGesture,true);window.addEventListener('keydown',onGesture,true);window.addEventListener('touchstart',onGesture,true);
b.addEventListener('click',function(ev){ev.stopPropagation();muted=!muted;a.muted=muted;try{localStorage.setItem(KEY,muted?'1':'0');}catch(e){}if(unlocked&&!muted)start();else if(muted)a.pause();paint();});
document.addEventListener('visibilitychange',function(){if(document.hidden)a.pause();else if(unlocked&&!muted)start();paint();});
a.addEventListener('play',paint);a.addEventListener('pause',paint);a.addEventListener('error',function(){b.hidden=true;});paint();
})();</script>\n`
    : '';
  const docLang = safeConfig.htmlLang === 'en' ? 'en' : 'zh-CN';
  const theme = brand.defaultTheme;
  const themeColor = brand.themeColors[theme] ?? look.bg;
  const title = brand.tagline ? `${brand.name} · ${brand.tagline}` : brand.name;
  const description = brand.description ?? '';
  const favicon = isAllowedLogoDataUrl(config.logoDataUrl)
    ? config.logoDataUrl
    : `data:image/svg+xml,${encodeURIComponent(buildFaviconSvg(brand.name, look))}`;
  const customCss =
    look.customAccent && look.accentStrong && look.accentSoft
      ? customThemeCss(theme, {
          accent: look.accent,
          accentStrong: look.accentStrong,
          accentSoft: look.accentSoft,
          accentInk: look.ink,
          contrastInk: 0,
          contrastBg: 0,
          lowContrast: false,
        })
      : '';
  const runtime = runtimeJs.replace(/<\/script/gi, '<\\/script');
  const pwaHead = options.pwa
    ? `    <link rel="manifest" href="./manifest.webmanifest" />\n    <link rel="apple-touch-icon" href="./icon-192.png" />\n`
    : '';
  const pwaScript = options.pwa
    ? `    <script>(function(){
if(!('serviceWorker' in navigator))return;
var standalone=window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function pill(text,bottom,onClick,id){var b=document.createElement('button');b.type='button';b.textContent=text;b.id=id||'';b.style.cssText='position:fixed;left:50%;bottom:'+(bottom||18)+'px;transform:translateX(-50%);z-index:99999;padding:10px 16px;border-radius:999px;border:0;background:#111;color:#fff;font:600 13px/1.2 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);max-width:calc(100vw - 24px)';if(onClick)b.addEventListener('click',onClick);document.body.appendChild(b);return b;}
/* 安装引导：Android/桌面 Chromium 捕获 beforeinstallprompt；iOS Safari 给出分享菜单路径，可关闭并记住。 */
var deferred=null,installBtn=null;
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferred=e;if(standalone||installBtn)return;installBtn=pill('安装到桌面 · 离线可玩',64,function(){if(!deferred)return;var p=deferred.prompt();deferred=null;if(installBtn){installBtn.remove();installBtn=null;}if(p&&p.userChoice)p.userChoice.catch(function(){});},'pwa-install-btn');});
window.addEventListener('appinstalled',function(){if(installBtn){installBtn.remove();installBtn=null;}});
if(!standalone&&/iphone|ipad|ipod/i.test(navigator.userAgent)&&navigator.onLine!==false){var tipKey='games:pwa-install-tip';var seen=false;try{seen=localStorage.getItem(tipKey)==='1';}catch(err){}if(!seen){var tip=pill('安装到桌面：点「分享」→「添加到主屏幕」',64,function(){try{localStorage.setItem(tipKey,'1');}catch(err){}tip.remove();},'pwa-ios-tip');}}
/* 离线回退提示：断网时显示常驻横幅，恢复网络自动收起；游戏本身由 Service Worker 缓存。 */
function syncOffline(){var el=document.getElementById('pwa-offline');if(navigator.onLine){if(el)el.remove();return;}if(el)return;el=document.createElement('div');el.id='pwa-offline';el.setAttribute('role','status');el.textContent='离线模式 · 已缓存内容仍可游玩';el.style.cssText='position:fixed;left:0;right:0;top:0;z-index:99998;padding:calc(6px + env(safe-area-inset-top,0px)) 12px 6px;text-align:center;background:#111;color:#fff;font:600 12px/1.3 system-ui,sans-serif';document.body.appendChild(el);}
window.addEventListener('online',syncOffline);window.addEventListener('offline',syncOffline);syncOffline();
if(/^https?:$/.test(location.protocol)){window.addEventListener('load',function(){var reloaded=false;navigator.serviceWorker.addEventListener('controllerchange',function(){if(reloaded)return;reloaded=true;location.reload();});navigator.serviceWorker.register('./sw.js').then(function(reg){function bar(worker){if(!worker)return;var btn=document.createElement('button');btn.type='button';btn.textContent='有新版本，点击更新';btn.style.cssText='position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;padding:10px 16px;border-radius:999px;border:0;background:#111;color:#fff;font:600 13px/1.2 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3)';btn.addEventListener('click',function(){btn.remove();worker.postMessage({type:'SKIP_WAITING'});});document.body.appendChild(btn);}if(reg.waiting)bar(reg.waiting);reg.addEventListener('updatefound',function(){var w=reg.installing;if(!w)return;w.addEventListener('statechange',function(){if(w.state==='installed'&&navigator.serviceWorker.controller)bar(w);});});}).catch(function(){});});}
})();</script>\n`
    : '';

  return `<!doctype html>
<html lang="${docLang}" data-theme="${escapeHtml(theme)}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, user-scalable=no" />
    <meta name="theme-color" content="${escapeHtml(themeColor)}" />
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="${look.dark ? 'black-translucent' : 'default'}" />
    <meta name="apple-mobile-web-app-title" content="${escapeHtml(brand.name)}" />
    <meta name="format-detection" content="telephone=no, email=no, address=no, date=no" />
    <link rel="icon" type="${isAllowedLogoDataUrl(config.logoDataUrl) ? favicon.slice(5, favicon.indexOf(';')) : 'image/svg+xml'}" href="${escapeHtml(favicon)}" />
${customCss ? `    <style id="studio-brand-accent">${customCss}</style>\n` : ''}${keyArtCss}${bgmStyle}${pwaHead}    <title>${escapeHtml(title)}</title>
  </head>
  <body>${keyArtComment}
${bgmEl}    <div id="game-root"></div>
    <script>window.__GAME_CONFIG__=${safeJson(safeConfig)};</script>
    <script>${runtime}</script>
${bgmScript}${pwaScript}  </body>
</html>
`;
}