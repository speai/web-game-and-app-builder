// 读取 docs/data/3d-games-catalog.csv（全旗舰版，20 行），生成：
//   docs/04-3D游戏品类与适配总表.md
//   docs/06-旗舰游戏清单与产量质量评估.md
// 用法：node scripts/build-catalog-doc.mjs            → 校验并重写 04 / 06 与干净 CSV（npm run catalog:write）
//       node scripts/build-catalog-doc.mjs --check    → 只校验不写文件，发现漂移退出码 1（npm run catalog）
// 约定：CSV 用英文逗号分隔，字段内不出现英文逗号（用中文标点）；带 BOM 自动剥离。
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECK = process.argv.includes('--check');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvPath = join(root, 'docs', 'data', '3d-games-catalog.csv');
const text = readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '').trim();
const lines = text.split(/\r?\n/);
const HEADER = 'id,cat,nameCn,nameEn,play,modes,hook,kernel,wave,form,camera,art,note';
const header = lines[0].split(',');
if (header.join(',') !== HEADER) throw new Error('CSV 表头不符：' + lines[0]);
const rows = lines.slice(1).map((line, i) => {
  const p = line.split(',');
  if (p.length !== header.length) throw new Error(`第 ${i + 2} 行字段数 ${p.length}，应为 ${header.length}`);
  const o = {};
  header.forEach((h, j) => (o[h] = p[j]));
  return o;
});

// ---------- 校验 ----------
const CATS = [
  { id: 'C1', title: '疾跑与竞速', pos: '3D 最原生的速度品类：追尾镜头、纵深与速度感是 2D 给不了的', why: '旗舰做法是完整三段主题场景 + 角色动画 + 电影感后处理；规则本身可以很轻，重的是画面与镜头。', points: ['追尾相机用弹簧阻尼，速度感靠 FOV 微推、雾、拖尾与动态音效四件套', '三主题场景渐进切换，资产共用骨架、只换皮肤与光照预设', '重复障碍与金币走 InstancedMesh，对象池上限写进内核', '输入只做离散命令（换道 / 跳 / 铲 / 漂移），按 tick 采样，保证回放一致'], reps: ['lane-runner', 'hop-platform', 'kart-lap'] },
  { id: 'C2', title: '立体益智', pos: '把 2D 棋盘变成「看得见的高度、遮挡与层」', why: '相机固定清晰、射线拾取准确；材质（玻璃、木、宝石）与烘焙光照最能拉出旗舰质感。', points: ['固定俯视 / 环绕相机（TopDownCam / OrbitCam），旗舰不靠自由视角炫技', '射线拾取 + 按下态高亮；点击目标不低于 48px', '关卡包必须可验证：推箱用 BFS、滚球用连通性、转面用旋转群校验', '每关 30 秒到 3 分钟，单关有「一眼看懂、两步想通」的节奏'], reps: ['tilt-maze', 'match3-3d', 'sokoban3d', 'cube-turn'] },
  { id: 'C3', title: '立体街机与体育', pos: '抛掷、反弹、击打天然吃 3D 空间感', why: '篮球、保龄球、台球在 3D 里更容易「看懂抛物线」；核心是弹道可预测、判定宽容、展示感强。', points: ['弹道用解析式（抛物线 / 反射）算，不走通用物理', '判定半径比视觉大 10%–20%，避免「看着打中了却没中」', '瞄准类给地面落点或轨迹预览，拖拽蓄力有力度条与回弹', '限时 / 回合计分统一走结算面板与本地最佳'], reps: ['whack3d', 'hoops', 'bowling', 'pool3d', 'golf3d'] },
  { id: 'C4', title: '节奏与音乐', pos: '3D 音轨是视觉升级，不是规则升级', why: '内核同 2D 节奏（谱面 + 判定窗口），把下落轨道做成 3D 舞台，用灯光与粒子放大节拍。', points: ['谱面数据 + 判定窗口（完美 / 不错 / 还行 / 错过）', '音符用 InstancedMesh，命中特效统一走 FxLayer3D', 'BGM 用本地音频模型生成或 WebAudio 程序化合成，节奏点写进谱面', '判定延迟校准写进设置并持久化'], reps: ['rhythm3d'] },
  { id: 'C5', title: '沙盘与经营', pos: '3D 沙盘与摆件最有「桌面玩具」的价值', why: '以网格 / 槽位为骨架，不靠自由物理；存档就是一份网格数据，适合做画质展示位。', points: ['沙盒统一用网格 / 槽位存档（≤16KB），分享码可复制', 'OrbitCam 拖拽环绕 + 惯性 + 自动回正', '挂机类切后台必须暂停渲染，离线收益按时间差纯函数结算', '昼夜、天气、灯光切换是标配，不做静态死场景'], reps: ['diorama', 'room-decor', 'idle-mine3d'] },
  { id: 'C6', title: '探索与解谜', pos: '一个高精度房间 + 环视视角就能成立', why: '重射线拾取 + 线索状态机；房间做到极致精致，比做大场景更适合旗舰质感。', points: ['单房间高精度 Blender 场景 + 烘焙光照', '可交互物有高亮 / 描边提示，点击拾取走 raycaster', '卡关 30 秒必须出现提示按钮，不靠猜', 'FirstPersonCam 模板必须可切固定机位，尊重 reduced-motion'], reps: ['escape-room', 'hidden3d'] },
  { id: 'C7', title: '策略与肉鸽', pos: '把 2D 棋盘「立起来」，规则仍按格子算', why: '固定俯视相机 + 格子寻路 + 精致单位；策略深度来自状态机，画面靠塔 / 怪 / 特效出彩。', points: ['寻路、射程、索敌全部在内核算完，渲染只读 state', '单位用共享模型 + InstancedMesh，弹道用线段或少量粒子', '确定性随机（seed）保证每日挑战与回放一致', '塔防建塔后必须校验「敌人仍有活路」'], reps: ['td3d', 'rogue3d'] },
];
const catTitle = Object.fromEntries(CATS.map((c) => [c.id, c.title]));

const WAVES = [
  { id: 'F1', name: '支柱波', stage: '0.3.0–0.7.0', goal: '四款旗舰把基座从 0 拉起来，每款各考一类核心能力', versions: { 'lane-runner': '0.3.0', 'tilt-maze': '0.5.0', 'whack3d': '0.6.0', 'hoops': '0.7.0' } },
  { id: 'F2', name: '第二波', stage: '0.11.0–0.13.0', goal: '平台跳跃、三消、推箱、沙盘：补关卡校验、关卡包与沙盒存档', versions: { 'hop-platform': '0.11.0', 'match3-3d': '0.11.0', 'sokoban3d': '0.12.0', 'diorama': '0.13.0' } },
  { id: 'F3', name: '第三波', stage: '0.15.0–0.20.0', goal: '转面、保龄球、密室、塔防：补立体机关、运动学、室内烘焙与策略单位（0.16.0 全老旗舰视觉升级、0.17.0 画质 2.0 共享渲染底座，游戏版本顺延）', versions: { 'cube-turn': '0.14.0', 'bowling': '0.18.0', 'escape-room': '0.19.0', 'td3d': '0.20.0' } },
  { id: 'F4', name: '第四波', stage: '0.21.0–0.24.0', goal: '台球、高尔夫、节奏、装扮：补球类弹道、音乐谱面与家具槽位', versions: { 'pool3d': '0.21.0', 'golf3d': '0.22.0', 'rhythm3d': '0.23.0', 'room-decor': '0.24.0' } },
  { id: 'F5', name: '第五波', stage: '0.25.0–0.28.0', goal: '卡丁、放置、找物、肉鸽：补赛道样条、挂机、高密度场景与随机 Build', versions: { 'kart-lap': '0.25.0', 'idle-mine3d': '0.26.0', 'hidden3d': '0.27.0', 'rogue3d': '0.28.0' } },
];
const WAVE_IDS = WAVES.map((w) => w.id);
const VERSION_OF = Object.assign({}, ...WAVES.map((w) => w.versions));
const IDS_BY_WAVE = Object.fromEntries(WAVES.map((w) => [w.id, Object.keys(w.versions)]));

const FORMS = ['无尽', '关卡', '限时', '回合', '沙盒', '挂机', '浏览'];
const CAMERAS = ['FollowCam', 'OrbitCam', 'TopDownCam', 'LaneCam', 'FirstPersonCam'];

const F1_COVER = {
  'lane-runner': '追尾相机、车道生成、InstancedMesh、对象池、全屏 App 体验闭环',
  'tilt-maze': '球体与斜面碰撞、关卡数据与可解性校验、倾斜输入、确定性回放',
  'whack3d': '点击射线拾取、骨骼 / 形态键动画、DOM 投影 HUD、灯光与阴影',
  hoops: '解析弹道、拖拽瞄准（角度 + 力度）、回合节奏、体育展示感与后处理',
};

const NOT_COVERED = [
  ['开放世界 / 大世界探索', '地图动辄几平方公里、流式加载、支线遍地', '不做', '旗舰限定在单场景或小场景，把一个场景做到极致；大世界是另一个量级的工程'],
  ['MMO / 实时 PvP / 联机合作', '帧同步、房间、匹配、反外挂', '不做', '2D 底座也明确不做；没有服务端与网络层'],
  ['写实 3A / 真人脸部 / 动作捕捉', '写实人脸、动捕、写实 3A 质感', '不做', '走「风格化精品」路线：Blender 建模 + PBR + 顶级光照后处理，不追写实 3A'],
  ['实时光线追踪 / 引擎级全局光照', '实时光追、UE 级 GI、体积渲染', '不做', '手机 WebGL2 不现实；用 Blender 烘焙 + PMREM IBL + 后处理把观感做到上限'],
  ['重型物理沙盒', '刚体堆叠、流体、布料、破碎', '不做', '核心零 WASM 依赖；需要时另立 RFC 做可选适配器'],
  ['WebXR / AR / VR / 体感', '摄像头、手柄、头显', '不做', '与浏览器兼容和移动端主线无关'],
  ['外部素材包 / 同人 IP', '第三方模型包、未授权贴图、知名 IP 形象', '不做', '只允许本地 Blender / ComfyUI / 本地模型自产的原创资产，全部登记台账'],
  ['运行时 AI 生成 / 云端生成', '游戏运行时调云端大模型或生图', '不做', '资产在构建期离线生产；运行时零远程请求、可离线'],
  ['低端 / 薄模板', '单场景单玩法、纯程序化几何拼凑', '不做', 'v2 明确取消 B / C 档：只做旗舰，宁缺毋滥'],
  ['内购 / 广告 / 账号 / 服务端排行榜', '支付、广告 SDK、登录、反作弊榜', '不做', '底座保持干净；白标用户按需自行接入'],
];

// ---------- 校验 ----------
const uniq = new Set();
for (const r of rows) {
  for (const h of header) if (!r[h]) throw new Error(`字段为空：${r.id || '?'} 的 ${h}`);
  if (uniq.has(r.id)) throw new Error('重复 id: ' + r.id);
  uniq.add(r.id);
  if (!/^[a-z0-9-]+$/.test(r.id)) throw new Error('id 需 kebab-case: ' + r.id);
  if (!/^C[1-7]$/.test(r.cat)) throw new Error('cat 不合法: ' + r.id);
  if (r.kernel !== `kernel-${r.id}`) throw new Error('kernel 必须等于 kernel-<id>: ' + r.id);
  if (!WAVE_IDS.includes(r.wave)) throw new Error('wave 不合法: ' + r.id);
  if (!FORMS.includes(r.form)) throw new Error('form 不合法: ' + r.id);
  if (!CAMERAS.includes(r.camera)) throw new Error('camera 不合法: ' + r.id);
  const mc = r.modes.split(' / ').length;
  if (mc < 3) throw new Error(`旗舰模式数不足 3：${r.id}（${mc}）`);
  if (r.play.length > 90) throw new Error(`play 超过 90 字：${r.id}`);
}
// 波次与版本表必须与 CSV 完全一致
for (const w of WAVES) {
  const inCsv = rows.filter((r) => r.wave === w.id).map((r) => r.id).sort();
  const inWave = [...IDS_BY_WAVE[w.id]].sort();
  if (inCsv.join() !== inWave.join()) throw new Error(`波次 ${w.id} 与 CSV 不一致：${inCsv} vs ${inWave}`);
}
if (rows.length !== 20) throw new Error(`旗舰总数应为 20，实际 ${rows.length}`);

// ---------- 统计 ----------
const countBy = (arr, fn) => arr.reduce((m, x) => ((m[fn(x)] = (m[fn(x)] || 0) + 1), m), {});
const byCat = countBy(rows, (r) => r.cat);
const byWave = countBy(rows, (r) => r.wave);
const byForm = countBy(rows, (r) => r.form);
const byCamera = countBy(rows, (r) => r.camera);
const catRows = (c) => rows.filter((r) => r.cat === c);
const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
for (const c of CATS) if (!byCat[c.id]) throw new Error(`分类 ${c.id} 无模板`);
for (const f of FORMS) if (!byForm[f]) throw new Error(`形式 ${f} 无模板`);

// ---------- 04 文档 ----------
const L04 = [];
L04.push('# 04 · 3D 游戏品类与适配总表（旗舰版）');
L04.push('');
L04.push('> **计划稿 v2（2026-12-27）· 只做旗舰**。数据源：`docs/data/3d-games-catalog.csv`（20 行）；本文件由 `node scripts/build-catalog-doc.mjs` 生成，不要手改。');
L04.push('> 配套：[01-总体计划](./01-总体计划.md) · [02-旗舰质量契约](./02-旗舰质量契约.md) · [03-3D资产管线手册](./03-3D资产管线手册.md) · [06-旗舰游戏清单与产量质量评估](./06-旗舰游戏清单与产量质量评估.md)');
L04.push('');
L04.push('## 0. 怎么读这张表');
L04.push('');
L04.push('- **7 大类、20 个旗舰模板**：v2 取消 B / C 低端档，所有模板都按同一套「旗舰」标准验收（见 06 文档 §2 与 01 文档 §5.3）。');
L04.push('- **波次 F1–F5**：每波 4 个旗舰；F1 是支柱波，四款分别压测底座的一类核心能力；之后的波次按「先易后难、先高频后长尾」排。');
L04.push('- **相机**：`FollowCam` 追尾 / `OrbitCam` 环绕 / `TopDownCam` 俯视 / `LaneCam` 轨道 / `FirstPersonCam` 第一人称。每款模板只声明一种主相机，辅以固定机位。');
L04.push('- **形式**：`无尽 / 关卡 / 限时 / 回合 / 沙盒 / 挂机 / 浏览` 七种，见 §4。');
L04.push('- **内核**：`kernel-*` 与模板一一对应；同内核变体不另立项。');
L04.push('- **原 116 候选清单**已降级为灵感池（`docs/data/3d-games-idea-pool.csv`），不排期、不驱动开发。');
L04.push('');
L04.push('## 1. 总览（7 大类 · 20 旗舰）');
L04.push('');
L04.push(`| 分类 | 旗舰数 | ${WAVE_IDS.join(' | ')} | 一句话定位 |`);
L04.push(`| --- | ---: | ${WAVE_IDS.map(() => '---:').join(' | ')} | --- |`);
for (const c of CATS) {
  const rs = catRows(c.id);
  const wc = WAVE_IDS.map((w) => rs.filter((r) => r.wave === w).length);
  L04.push(`| ${c.id} ${c.title} | ${rs.length} | ${wc.join(' | ')} | ${c.pos} |`);
}
L04.push(`| **合计** | **${rows.length}** | ${WAVE_IDS.map((w) => `**${byWave[w]}**`).join(' | ')} | 7 类 · 20 个旗舰 · 全旗舰单档 |`);
L04.push('');
L04.push('按主相机分布：' + CAMERAS.map((k) => `${k} ${byCamera[k] || 0}`).join(' · ') + '。');
L04.push('');
L04.push('## 2. 分品类适配说明');
L04.push('');
CATS.forEach((c, idx) => {
  L04.push(`### 2.${idx + 1} ${c.id} ${c.title}（${catRows(c.id).length} 个旗舰）`);
  L04.push('');
  L04.push(`- **为什么适合 3D**：${c.why}`);
  L04.push('- **旗舰适配要点**：');
  for (const p of c.points) L04.push(`  - ${p}`);
  L04.push(`- **代表模板**：${c.reps.map((id) => `${byId[id].nameCn}（${id}）`).join('、')}`);
  L04.push('');
  L04.push('| 模板 id | 中文名 | 英文名 | 玩法 | 模式 | 内核 | 波 | 形式 | 相机 |');
  L04.push('| --- | --- | --- | --- | --- | --- | :-: | :-: | :-: |');
  for (const r of catRows(c.id)) {
    L04.push(`| ${r.id} | ${r.nameCn} | ${r.nameEn} | ${r.play} | ${r.modes} | ${r.kernel} | ${r.wave} | ${r.form} | ${r.camera} |`);
  }
  L04.push('');
});
L04.push('## 3. 全旗舰单档');
L04.push('');
L04.push('- **只有一个质量档：旗舰**。没有「先做薄模板再补画面」的路径；不过旗舰 12 条的模板不进 Studio、不算交付。');
L04.push('- **每款旗舰的统一门槛**：Art Bible 落盘 → 原创 3D 资产包（Blender / ComfyUI / 本地模型生产并登记台账）→ 顶级渲染链路 → ≥3 模式或 ≥12 关 → ≥4 可调选项 → ≥2 独有机制 → 完整 UI / 音效 / BGM → 原生 App 全屏体验 → PWA 可安装可离线 → 门禁全绿。');
L04.push('- 详细标准见 [01 §5.3 旗舰 12 条](./01-总体计划.md) 与 [02 旗舰质量契约](./02-旗舰质量契约.md)。');
L04.push('');
L04.push('## 4. 游戏形式适配矩阵');
L04.push('');
const formMeta = {
  关卡: ['主力形式：关卡包驱动（数据化 + 可解性校验）', '关卡包必须可验证（BFS / 连通性 / 旋转群）；每款 ≥12 关并分 3 个主题世界', 'hop-platform、tilt-maze、sokoban3d、escape-room、golf3d、td3d'],
  无尽: ['seed 驱动程序化生成，难度随时间上升', '三主题渐进切换；前 15 秒必须出现第一次失败压力点', 'lane-runner'],
  限时: ['60 / 90 / 120 秒短会话，适合街机与反应类', '倒计时属于内核状态；结算统一 DialogController', 'whack3d、hoops、cube-turn、rhythm3d'],
  回合: ['一局若干投 / 圈 / 层 / 房间', 'AI 用 seed 驱动保证回放一致；最佳成绩本地保存', 'bowling、pool3d、kart-lap、rogue3d'],
  沙盒: ['网格 / 槽位存档，不搞自由物理', '存档 ≤16KB + 分享码；OrbitCam 拖拽 + 惯性', 'diorama、room-decor'],
  挂机: ['离线按时间结算', '切后台暂停渲染；离线收益 = 纯函数(时间差)；返回时弹结算', 'idle-mine3d'],
  浏览: ['低压力找物 / 展示，无失败惩罚', 'OrbitCam 自动回正；首屏 1 秒内出主体；可缩放环视', 'hidden3d'],
};
L04.push('| 形式 | 旗舰数 | 3D 适配结论 | 旗舰约束 | 代表模板 |');
L04.push('| --- | ---: | --- | --- | --- |');
for (const form of FORMS) {
  const m = formMeta[form];
  L04.push(`| ${form} | ${byForm[form] || 0} | ${m[0]} | ${m[1]} | ${m[2]} |`);
}
L04.push('');
L04.push('## 5. 波次名单（研发顺序）');
L04.push('');
L04.push('### 5.1 F1 · 支柱波 4 款（旗舰 01–04）');
L04.push('');
L04.push('| 顺序 | 模板 | 中文名 | 内核 | 版本 | 这一棒要验证的底座能力 |');
L04.push('| :-: | --- | --- | --- | :-: | --- |');
IDS_BY_WAVE.F1.forEach((id, i) => {
  const r = byId[id];
  L04.push(`| ${i + 1} | ${r.id} | ${r.nameCn} | ${r.kernel} | ${VERSION_OF[id]} | ${F1_COVER[id]} |`);
});
L04.push('');
L04.push('**为什么是这 4 个**：一个追尾镜头的 3D 跑酷（最重、最像 App 门面）+ 一个球体碰撞与关卡校验的物理益智 + 一个点击拾取与角色动画的街机反应 + 一个解析弹道与拖拽瞄准的体育投篮。四种相机、四类输入、四类内核、四套资产管线全走一遍，基座才知道哪里要改。');
L04.push('');
L04.push('> 0.4.0 在 `lane-runner` 之后先定稿《旗舰质量契约》并写死基线；F1 完成后接着做 0.8.0 Studio 旗舰版 1.0 与 0.11.0 全屏 App 体验 2.0 + 原生壳，再进 F2。');
L04.push('');
L04.push('### 5.2 F2–F5 · 后续 16 款');
L04.push('');
L04.push('| 波次 | 版本 | 模板 id | 中文名 | 形式 | 相机 | 一句话玩法 |');
L04.push('| :-: | :-: | --- | --- | :-: | :-: | --- |');
for (const w of WAVES.slice(1)) {
  for (const id of IDS_BY_WAVE[w.id]) {
    const r = byId[id];
    L04.push(`| ${w.id} | ${VERSION_OF[id]} | ${r.id} | ${r.nameCn} | ${r.form} | ${r.camera} | ${r.play} |`);
  }
}
L04.push('');
L04.push('## 6. 组合规则：一款旗舰怎么从表里做出来');
L04.push('');
L04.push('1. **从 CSV 选一行**：确认波次、形式、相机；名称先做「三查」（表内查重 → 第三方知名游戏比对 → 上架前 CNIPA 检索）。');
L04.push('2. **先写 Art Bible**：主题、色板、材质语言、光照时段、镜头、UI 风格、情绪板（见 02 文档 §1.1）；没有 Art Bible 不开工。');
L04.push('3. **写内核契约**：state 字段、command 列表、tickRate、事件族、FrameBox、CameraRig、模式与可调选项范围。');
L04.push('4. **生产资产**：Blender 建模 / 烘焙 → GLB；ComfyUI 出贴图 / 图标 / 启动屏 / BGM；全部登记 `assets.manifest.json` 与台账（见 03 文档）。');
L04.push('5. **复用底座**：先查 `@games3d/render`、`@games3d/input`、`@games3d/audio`、`@games3d/platform`；不够用按「三次法则」抽共用层，写进基座适配日志。');
L04.push('6. **白标与全屏 App 壳**：`game.config.json` 填名字 / 主题 / 风格包 / 画质 / 首选方向；统一用 GameChrome、DialogController、PWA manifest 与 Service Worker。');
L04.push('7. **登记与门禁**：build-runtimes → Studio catalog → adapt-smoke（含 app-feel）→ e2e-studio → assets:check → compliance → catalog 无漂移 → 旗舰 12 条。');
L04.push('');
L04.push('## 7. 暂不覆盖清单（别硬塞进底座）');
L04.push('');
L04.push('| 类型 | 典型特征 | 结论 | 原因 |');
L04.push('| --- | --- | :-: | --- |');
for (const [t, f, c, why] of NOT_COVERED) L04.push(`| ${t} | ${f} | ${c} | ${why} |`);
L04.push('');
// ---------- 06 文档 ----------
const L06 = [];
L06.push('# 06 · 旗舰游戏清单、产量与质量评估');
L06.push('');
L06.push('> **计划稿 v2（2026-12-27）· 只做旗舰**。数据源：`docs/data/3d-games-catalog.csv`（20 行）；本文件由 `node scripts/build-catalog-doc.mjs` 生成，不要手改。');
L06.push('> 配套：[01-总体计划](./01-总体计划.md) · [02-旗舰质量契约](./02-旗舰质量契约.md) · [03-3D资产管线手册](./03-3D资产管线手册.md) · [04-3D游戏品类与适配总表](./04-3D游戏品类与适配总表.md)');
L06.push('');
L06.push('## 0. 先说结论');
L06.push('');
L06.push(`- **只做旗舰**：7 大类共 **${rows.length}** 个旗舰候选，**全旗舰单档**，不做 B / C 低端模板；原 116 个候选降级为灵感池（\`docs/data/3d-games-idea-pool.csv\`），不排期。`);
L06.push(`- **分几波**：${WAVES.map((w) => `${w.id} ${byWave[w.id]}`).join(' → ')}（每波 4 个）；每款旗舰单独发一个 minor 版本，模板总量 4 → 8 → 12 → 16 → 20。`);
L06.push('- **质量只有一档**：每款都必须过「旗舰 12 条」（§2），没有低配验收；宁缺毋滥，做不完就少做。');
L06.push('- **产量判断**：1.0.0 的上限就是这 20 款。单款粗估 2–4 天 AI 协作（不含底座首次搭建；首个旗舰含底座另计 6–10 天），全程 8–12 周量级 —— 粗估，不是承诺。');
L06.push('- **产能上限在哪**：不在玩法规则，而在 ① 资产管线（Blender / ComfyUI）能否稳定出旗舰级原创资产；② 底座能否在每款旗舰后沉淀共用层（每款做完做一次「基座适配复盘」）；③ 全屏 App 体验与画质门禁是否一次定死、不返工。');
L06.push('- **诚实边界**：写实 3A、开放世界、实时多人、重物理、实时光追不做（见 §5）；这是路线外，不是「以后补」。');
L06.push('');
L06.push('## 1. 这套框架一共能出多少游戏');
L06.push('');
L06.push('> 「可做」= 按本底座 + 本地资产管线能做到旗舰级上架水准的 3D 网页 / 可安装 App 游戏；这是产能地图，不是交付承诺。');
L06.push('');
L06.push(`| 分类 | 旗舰 | ${WAVE_IDS.join(' | ')} | 形式 |`);
L06.push(`| --- | ---: | ${WAVE_IDS.map(() => '---:').join(' | ')} | --- |`);
for (const c of CATS) {
  const rs = catRows(c.id);
  const wc = WAVE_IDS.map((w) => rs.filter((r) => r.wave === w).length);
  const forms = [...new Set(rs.map((r) => r.form))].join('、');
  L06.push(`| ${c.id} ${c.title} | ${rs.length} | ${wc.join(' | ')} | ${forms} |`);
}
L06.push(`| **合计** | **${rows.length}** | ${WAVE_IDS.map((w) => `**${byWave[w]}**`).join(' | ')} | 7 种形式全覆盖 |`);
L06.push('');
L06.push('按形式分布：' + FORMS.map((f) => `${f} ${byForm[f] || 0}`).join(' · ') + '。');
L06.push('按主相机分布：' + CAMERAS.map((k) => `${k} ${byCamera[k] || 0}`).join(' · ') + '。');
L06.push('');
L06.push('## 2. 质量能做到什么程度');
L06.push('');
L06.push('| 档位 | 名称 | 定义 | 必备项（缺一不算） | 验收 | 单模板估时（AI 协作） |');
L06.push('| :-: | --- | --- | --- | --- | --- |');
L06.push('| 唯一档 | **旗舰** | 拿出去能当门面的 3D 网页 / 可安装 App 游戏：画面顶级、全屏像原生 App、有完整美术与内容体量 | ① Art Bible；② 原创 3D 资产包（Blender / ComfyUI，台账 100%）；③ 顶级渲染链路（PBR + IBL + 阴影 + 后处理，三档画质）；④ ≥3 模式或 ≥12 关；⑤ ≥4 可调选项；⑥ ≥2 独有机制；⑦ 完整 UI / 教程 / 中英双语；⑧ ≥20 音效 + ≥2 首 BGM；⑨ 原生 App 全屏体验（app-feel 审计全过）；⑩ PWA 可安装可离线；⑪ Studio 接入与三种导出；⑫ 门禁全绿 + 截图走查 | 旗舰 12 条全过 + 全量门禁 0 flagged + 截图矩阵 + 基座适配复盘 | 2–4 天 |');
L06.push('');
L06.push('- **质量下限（所有旗舰共同）**：画面过 [02 旗舰质量契约](./02-旗舰质量契约.md) 的截图走查；23 视口 0 flagged；高清档主流机 60fps；切后台暂停不跳时间；无 console 报错；首帧非空；资源可释放；离线可玩。');
L06.push('- **质量上限（每款自己的亮点）**：在 Art Bible 里写清本款的「一眼惊艳点」（例如 `diorama` 的移轴景深、`match3-3d` 的透射宝石连锁、`escape-room` 的烘焙烛光房间），验收时逐项对照截图。');
L06.push('- **估时说明**：2–4 天是参照 2D 项目 AI 协作节奏的粗略参考，含资产生产与走查，不含底座首次搭建；不是承诺。底座未就绪前第一个旗舰（`lane-runner`）按 0.1.0–0.4.0 另排。');
L06.push('- **宁缺毋滥**：任何一款达不到旗舰 12 条，不发布、不降档、不进 Studio；宁可顺延也不做低端替代品。');
L06.push('');
L06.push('## 3. 7 大类总览');
L06.push('');
for (const c of CATS) L06.push(`- **${c.id} ${c.title}**（${catRows(c.id).length} 个）：${c.pos}`);
L06.push('');
L06.push('## 4. 分波路线');
L06.push('');
L06.push('| 波次 | 数量 | 版本 | 目标 | 交付方式 | 模板 |');
L06.push('| :-: | ---: | --- | --- | --- | --- |');
for (const w of WAVES) {
  const ids = IDS_BY_WAVE[w.id];
  L06.push(`| ${w.id} ${w.name} | ${ids.length} | ${w.stage} | ${w.goal} | 逐个单发 minor 版本，每款独立验收 | ${ids.join('、')} |`);
}
L06.push('');
L06.push('波次之间夹着两次「底座轮」：**0.4.0** 在 `lane-runner` 之后定稿旗舰质量契约并写死基线；**0.8.0 Studio 旗舰版 1.0** 与 **0.11.0 全屏 App 体验 2.0 + 原生壳** 在 F1 与 F2 之间；**1.0.0** 在 F5 之后收口（全量文档、合规审查、交接手册）。');
L06.push('');
L06.push('| 波次 | 版本 | 模板 id | 中文名 | 形式 | 相机 | 波次目标 |');
L06.push('| :-: | :-: | --- | --- | :-: | :-: | --- |');
for (const w of WAVES) {
  for (const id of IDS_BY_WAVE[w.id]) {
    const r = byId[id];
    L06.push(`| ${w.id} | ${VERSION_OF[id]} | ${r.id} | ${r.nameCn} | ${r.form} | ${r.camera} | ${w.goal} |`);
  }
}
L06.push('');
L06.push('## 5. 暂不覆盖（不排期）');
L06.push('');
L06.push('| 类型 | 结论 | 原因 |');
L06.push('| --- | :-: | --- |');
for (const [t, , c, why] of NOT_COVERED) L06.push(`| ${t} | ${c} | ${why} |`);
L06.push('');
L06.push('## 6. 明细总表（20 行）');
L06.push('');
let seq = 0;
CATS.forEach((c, idx) => {
  L06.push(`### 6.${idx + 1} ${c.id} ${c.title}（${catRows(c.id).length}）`);
  L06.push('');
  L06.push('| # | 模板 id | 中文名 | 英文名 | 玩法 | 模式 | 内核 | 波 | 版本 | 形式 | 相机 | 旗舰卖点 | 美术与资产重点 | 备注 |');
  L06.push('| ---: | --- | --- | --- | --- | --- | --- | :-: | :-: | :-: | :-: | --- | --- | --- |');
  for (const r of catRows(c.id)) {
    seq += 1;
    L06.push(`| ${seq} | ${r.id} | ${r.nameCn} | ${r.nameEn} | ${r.play} | ${r.modes} | ${r.kernel} | ${r.wave} | ${VERSION_OF[r.id]} | ${r.form} | ${r.camera} | ${r.hook} | ${r.art} | ${r.note} |`);
  }
  L06.push('');
});
L06.push('## 7. 灵感池与维护方式');
L06.push('');
L06.push('- **单一数据源**：`docs/data/3d-games-catalog.csv`（20 行）。改表后跑 `npm run catalog:write` 重新生成 04 与 06；`npm run catalog`（即 `--check` 模式）在 CI 与验收前检查「无漂移」，只报告不写盘。');
L06.push('- **灵感池**：`docs/data/3d-games-idea-pool.csv`（v1 的 116 行，列为旧格式），只作选题参考，不排期、不驱动开发、不进 Studio。要从灵感池升级为旗舰，必须先按新列补全一行旗舰表并通过校验。');
L06.push('- **列定义**：');
L06.push('');
L06.push('| 列 | 含义 | 取值 |');
L06.push('| --- | --- | --- |');
L06.push('| `id` | 模板唯一标识（= app 目录名 = runtime 文件名 = 存档槽前缀） | kebab-case，全表唯一 |');
L06.push('| `cat` | 所属大类 | C1–C7 |');
L06.push('| `nameCn` / `nameEn` | 通用中文名 / 描述性英文名（都要过名称三查） | 不可含他人商标 |');
L06.push('| `play` | 一句话玩法（Studio 卡片描述，≤90 字） | 中文 |');
L06.push('| `modes` | 3 种模式（旗舰必备，` / ` 分隔） | 至少 3 项 |');
L06.push('| `hook` | 旗舰卖点（一眼惊艳点） | 中文 |');
L06.push('| `kernel` | 内核包名，必须等于 `kernel-<id>` | kebab-case |');
L06.push('| `wave` | 波次 | F1 / F2 / F3 / F4 / F5 |');
L06.push('| `form` | 主要游戏形式 | 无尽 / 关卡 / 限时 / 回合 / 沙盒 / 挂机 / 浏览 |');
L06.push('| `camera` | 主相机机位 | FollowCam / OrbitCam / TopDownCam / LaneCam / FirstPersonCam |');
L06.push('| `art` | 美术与资产重点（Blender / ComfyUI 分工） | 中文，不含英文逗号 |');
L06.push('| `note` | 备注（验证目标 / 风险 / 关键技术） | 中文，不含英文逗号 |');
L06.push('');
L06.push('- **新增 / 替换旗舰**：先在 CSV 加行（同时更新 04/06 生成脚本里的波次版本表）→ 重新生成两份文档 → 再立项开发；不先改表不许开工。');
L06.push('- **改动波次**：同一提交里改 CSV + 版本表 + 重新生成文档 + 更新 01 总体计划里引用的数字（如有）。');
L06.push('- **降级 / 删除**：任何旗舰达不到旗舰 12 条，就停在当前版本修到过为止；不降档做低端替代。');
L06.push('');

// ---------- 写盘 / 漂移检查 ----------
const outputs = [
  ['docs/04-3D游戏品类与适配总表.md', L04.join('\n') + '\n'],
  ['docs/06-旗舰游戏清单与产量质量评估.md', L06.join('\n') + '\n'],
  // 把 CSV 去掉 BOM 重写一遍（干净 UTF-8）
  ['docs/data/3d-games-catalog.csv', text + '\n'],
];

const stats = { total: rows.length, byCat, byWave, byForm, byCamera };
if (CHECK) {
  const drifted = [];
  for (const [relPath, expected] of outputs) {
    let actual = null;
    try {
      actual = readFileSync(join(root, relPath), 'utf8');
    } catch {
      drifted.push(`${relPath} (missing)`);
      continue;
    }
    if (actual !== expected) drifted.push(relPath);
  }
  if (drifted.length > 0) {
    console.error('catalog drift detected: ' + drifted.join(', '));
    console.error('run `npm run catalog:write` to regenerate 04 / 06 from docs/data/3d-games-catalog.csv');
    process.exit(1);
  }
  console.log('OK catalog up-to-date', stats);
} else {
  for (const [relPath, content] of outputs) writeFileSync(join(root, relPath), content, 'utf8');
  console.log('OK written', stats);
}