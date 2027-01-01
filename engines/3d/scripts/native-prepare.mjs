#!/usr/bin/env node
// 0.11.0 原生壳准备脚本（npm run native:prepare）：把任一旗舰的 Web 构建（apps/<slug>/dist）装进 Capacitor 原生壳。
//   A. 模板壳模式：--template <slug> --copy
//      → 替换 platforms/capacitor/www/ 内容；按 dist 的 manifest / meta[theme-color] 重写 platforms/capacitor/capacitor.config.json
//        （appName / 状态栏主题色与深浅字 / 启动屏底色）；随后可在 platforms/capacitor 里 npx cap sync android|ios。
//   B. 独立工程模式：--template <slug> --out <dir> [--name <名称>] [--id <appId>] [--force]
//      → 在 <dir> 生成一个完整独立的 Capacitor 工程（package.json + capacitor.config.json + www/ + resources/icon.png + README.md + native-prepare.json）。
//        不拷贝 android/ ios/（appId 不同必须由目标机器 npm install && npx cap add android|ios 重新生成，避免包名和原生入口错配）。
// 只读 apps/<slug>/dist 与 platforms/capacitor 模板，零第三方依赖；不执行任何编译 / 签名 / 上架。
// 用法：
//   node scripts/native-prepare.mjs --template hoops --copy
//   node scripts/native-prepare.mjs --template lane-runner --out platforms/capacitor/generated/lane-runner --name "车道疾跑" --id com.games3d.lanerunner

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const templateRoot = join(root, 'platforms', 'capacitor');
const SHELL_APP_ID = 'com.games3d.shell';

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) {
        out[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          out[a.slice(2)] = next;
          i += 1;
        } else {
          out[a.slice(2)] = true;
        }
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

function fail(msg) {
  console.error(`[native-prepare] ✗ ${msg}`);
  process.exit(1);
}

function isLightHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const ch = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * ch(((n >> 16) & 255) / 255) + 0.7152 * ch(((n >> 8) & 255) / 255) + 0.0722 * ch((n & 255) / 255) > 0.5;
}

function rel(abs) {
  return relative(root, abs).replaceAll('\\', '/');
}

function dirStats(dir) {
  let files = 0;
  let bytes = 0;
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const abs = join(d, entry.name);
      if (entry.isDirectory()) walk(abs);
      else if (entry.isFile()) {
        files += 1;
        bytes += statSync(abs).size;
      }
    }
  };
  walk(dir);
  return { files, bytes };
}

function listTemplates() {
  const appsDir = join(root, 'apps');
  if (!existsSync(appsDir)) return [];
  return readdirSync(appsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .filter((slug) => existsSync(join(appsDir, slug, 'dist', 'index.html')))
    .sort();
}

function readDistMeta(slug) {
  const distDir = join(root, 'apps', slug, 'dist');
  const html = readFileSync(join(distDir, 'index.html'), 'utf8');
  let manifest = {};
  const manifestPath = join(distDir, 'manifest.webmanifest');
  if (existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    } catch {
      manifest = {};
    }
  }
  if (!/<script[^>]+src=["'][^"']*assets\/[^"']+\.js/i.test(html)) {
    fail(`apps/${slug}/dist/index.html 未找到构建产物 assets/*.js —— 先执行 npm run build:${slug} 或 npm run build`);
  }
  const metaTheme = /<meta\s+name=["']theme-color["']\s+content=["'](#[0-9a-fA-F]{3,8})["']/i.exec(html)?.[1] ?? '';
  const title = /<title>([^<]+)<\/title>/i.exec(html)?.[1]?.trim() ?? '';
  const themeColor = (manifest.theme_color || metaTheme || '#070b18').trim();
  const bgColor = (manifest.background_color || metaTheme || themeColor || '#070b18').trim();
  return {
    distDir,
    themeColor,
    backgroundColor: bgColor,
    manifestName: manifest.name || title || slug,
    shortName: manifest.short_name || manifest.name || title || slug,
  };
}

function buildConfig(base, { appId, appName, themeColor, backgroundColor }) {
  const cfg = JSON.parse(JSON.stringify(base));
  cfg.appId = appId;
  cfg.appName = appName;
  cfg.backgroundColor = backgroundColor;
  cfg.plugins = cfg.plugins ?? {};
  const darkText = isLightHex(themeColor);
  cfg.plugins.StatusBar = {
    ...(cfg.plugins.StatusBar ?? {}),
    overlaysWebView: false,
    style: darkText ? 'LIGHT' : 'DARK',
    backgroundColor: themeColor,
  };
  cfg.plugins.SplashScreen = {
    ...(cfg.plugins.SplashScreen ?? {}),
    backgroundColor: themeColor,
    launchAutoHide: true,
    launchShowDuration: 2000,
    showSpinner: false,
  };
  return { cfg, statusBarStyle: darkText ? 'LIGHT' : 'DARK', darkText };
}

function copyWeb(distDir, targetWww) {
  rmSync(targetWww, { recursive: true, force: true });
  mkdirSync(targetWww, { recursive: true });
  cpSync(distDir, targetWww, { recursive: true });
  // 保留 git 占位文件（www/* 被 .gitignore 忽略，只有 .gitkeep 入库）
  writeFileSync(join(targetWww, '.gitkeep'), '', 'utf8');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const templates = listTemplates();
  const template = args.template;
  if (!template || template === true) {
    fail(`缺少 --template <slug>；当前可用：${templates.join(' / ') || '(无，先 npm run build)'}`);
  }
  if (!templates.includes(template)) {
    fail(`未知或未构建的模板 "${template}"；当前可用：${templates.join(' / ') || '(无)'}`);
  }
  const meta = readDistMeta(template);
  const copyMode = args.copy === true;
  const outArg = typeof args.out === 'string' ? args.out : null;
  const syncMode = args.sync === true;
  if (!copyMode && !outArg) fail('需要 --copy（写入 platforms/capacitor 模板壳）或 --out <dir>（生成独立工程），可同时使用');
  if (!existsSync(join(templateRoot, 'capacitor.config.json'))) fail('缺少 platforms/capacitor/capacitor.config.json 模板');
  const baseConfig = JSON.parse(readFileSync(join(templateRoot, 'capacitor.config.json'), 'utf8'));

  const dist = dirStats(meta.distDir);
  const report = {
    generatedAt: new Date().toISOString(),
    generator: 'scripts/native-prepare.mjs',
    template,
    dist: { dir: rel(meta.distDir), files: dist.files, bytes: dist.bytes },
    themeColor: meta.themeColor,
    backgroundColor: meta.backgroundColor,
  };

  // ---------- A. 模板壳模式 ----------
  if (copyMode) {
    const appId = typeof args.id === 'string' ? args.id : baseConfig.appId || SHELL_APP_ID;
    if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(appId)) fail(`--id 不是合法的反向域名 appId：${appId}`);
    const appName = typeof args.name === 'string' ? args.name : meta.shortName || meta.manifestName;
    const { cfg, statusBarStyle, darkText } = buildConfig(baseConfig, { appId, appName, themeColor: meta.themeColor, backgroundColor: meta.backgroundColor });
    copyWeb(meta.distDir, join(templateRoot, 'www'));
    writeFileSync(join(templateRoot, 'capacitor.config.json'), `${JSON.stringify(cfg, null, 2)}\n`, 'utf8');
    const www = dirStats(join(templateRoot, 'www'));
    const warnings = [];
    if (appId !== SHELL_APP_ID) {
      warnings.push(
        `appId=${appId} 与模板壳已生成的 android/ios 原生包名（${SHELL_APP_ID}）不一致：cap sync 只更新 Web 资源与插件，不会改原生包名；正式发布请用 --out <dir> 生成独立工程并重新 npx cap add android / ios`,
      );
    }
    report.copy = {
      mode: 'template',
      www: rel(join(templateRoot, 'www')),
      wwwFiles: www.files - 1,
      wwwBytes: www.bytes,
      config: rel(join(templateRoot, 'capacitor.config.json')),
      appId,
      appName,
      statusBarStyle,
      darkText,
      warnings,
    };
    if (syncMode) {
      warnings.push('--sync 需在 platforms/capacitor 下手动执行（本脚本不代替 npm/cap CLI 调用）');
    }
    for (const w of warnings) console.warn(`[native-prepare] ! ${w}`);
    console.log(`[native-prepare] ✓ 模板壳已就绪：${template} → ${rel(join(templateRoot, 'www'))}（${www.files - 1} 文件 / ${(www.bytes / 1024 / 1024).toFixed(2)} MB）`);
    console.log(`[native-prepare]   appId=${appId} appName=${appName} theme=${meta.themeColor} statusBar=${statusBarStyle}`);
    console.log('[native-prepare]   下一步：cd platforms/capacitor && npx cap sync android（或 ios）');
  }

  // ---------- B. 独立工程模式 ----------
  if (outArg) {
    const outDir = resolve(root, outArg);
    if (outDir === root || outDir === join(root, 'apps') || outDir === join(root, 'platforms')) fail(`--out 不能指向仓库根 / apps / platforms：${outDir}`);
    if (outDir === templateRoot) fail('--out 不能等于 platforms/capacitor（模板壳请用 --copy）');
    if (existsSync(outDir) && readdirSync(outDir).length > 0) {
      if (args.force !== true) fail(`--out 目录已存在且非空：${rel(outDir)}（加 --force 覆盖）`);
      rmSync(outDir, { recursive: true, force: true });
    }
    mkdirSync(outDir, { recursive: true });
    const defaultId = `com.games3d.${template.replace(/[^a-zA-Z0-9]/g, '')}`;
    const appId = typeof args.id === 'string' ? args.id : defaultId;
    if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(appId)) fail(`--id 不是合法的反向域名 appId：${appId}`);
    const appName = typeof args.name === 'string' ? args.name : meta.shortName || meta.manifestName;
    const { cfg, statusBarStyle, darkText } = buildConfig(baseConfig, { appId, appName, themeColor: meta.themeColor, backgroundColor: meta.backgroundColor });

    // 1) package.json：复制模板壳的依赖版本，换成独立工程名
    const shellPkg = JSON.parse(readFileSync(join(templateRoot, 'package.json'), 'utf8'));
    const pkg = {
      ...shellPkg,
      name: `g3d-capacitor-${template}`,
      description: `3D 网页游戏生成器 · ${appName} 的 Capacitor 原生壳工程（由 native:prepare 生成）`,
    };
    writeFileSync(join(outDir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
    writeFileSync(join(outDir, 'capacitor.config.json'), `${JSON.stringify(cfg, null, 2)}\n`, 'utf8');
    // 2) www：完整 Web 构建
    copyWeb(meta.distDir, join(outDir, 'www'));
    // 3) resources：图标（供可选 @capacitor/assets 或手工替换原生图标）
    const iconSrc = ['icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/icon-192.png'].map((p) => join(meta.distDir, p)).find((p) => existsSync(p));
    let iconFile = null;
    if (iconSrc) {
      mkdirSync(join(outDir, 'resources'), { recursive: true });
      cpSync(iconSrc, join(outDir, 'resources', 'icon.png'));
      iconFile = 'resources/icon.png';
    }
    // 4) README 与机器可读清单
    const www = dirStats(join(outDir, 'www'));
    const readme = `# ${appName} · Capacitor 原生壳工程

由仓库根目录 \`npm run native:prepare\` 生成（模板：\`${template}\`，dist ${dist.files} 文件 / ${(dist.bytes / 1024 / 1024).toFixed(2)} MB）。

- appId：\`${appId}\`
- appName：\`${appName}\`
- 主题色：\`${meta.themeColor}\`（状态栏 \`${statusBarStyle}\`，${darkText ? '深色文字' : '浅色文字'}；启动屏底色同主题色）
- Web 产物：\`www/\`（${www.files} 文件 / ${(www.bytes / 1024 / 1024).toFixed(2)} MB）

## 使用步骤（需要本机具备 Android SDK / Xcode，本仓库未编译、未签名、未上架）

\`\`\`bash
cd ${rel(outDir)}
npm install
npx cap add android   # 需要 Android 工程时
npx cap add ios       # 需要 iOS 工程时（macOS + Xcode）
npx cap sync
npx cap open android  # 或 npx cap open ios
\`\`\`

说明：
- 原生壳内 \`@games3d/platform\` 检测到 \`window.Capacitor\` 后自动走原生桥：StatusBar / SplashScreen / App.backButton / App.appStateChange / Haptics，不注册 Service Worker。
- 白标配置沿用 \`www/game-config.js\`（\`window.__GAME_CONFIG__\`），与 PWA 套件同一套 Studio 导出配置。
- 图标/启动屏：\`resources/icon.png\` 来自旗舰现有 512 图标，仅作可选 \`@capacitor/assets\` 或手工替换原生图标的输入；本工程未安装 @capacitor/assets、未重新生成各密度图标。
`;
    writeFileSync(join(outDir, 'README.md'), readme, 'utf8');
    report.out = {
      mode: 'standalone',
      dir: rel(outDir),
      appId,
      appName,
      statusBarStyle,
      darkText,
      www: { files: www.files - 1, bytes: www.bytes },
      icon: iconFile,
      files: readdirSync(outDir).sort(),
    };
    writeFileSync(join(outDir, 'native-prepare.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[native-prepare] ✓ 独立工程已生成：${rel(outDir)}（appId=${appId} appName=${appName}，www ${www.files - 1} 文件 / ${(www.bytes / 1024 / 1024).toFixed(2)} MB，${iconFile ?? '无图标'}）`);
    console.log(`[native-prepare]   下一步：cd ${rel(outDir)} && npm install && npx cap add android && npx cap sync`);
  }

  if (typeof args.report === 'string') {
    const reportPath = resolve(root, args.report);
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }
  if (args.json === true) console.log(JSON.stringify(report, null, 2));
}

main();