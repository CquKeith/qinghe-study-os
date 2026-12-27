# 青禾学律 · QingHe StudyOS `v3.6.0` 验证矩阵（本地实测验证 vs Windows 11 真机验收）

> **诚实口径声明**：本文档严格区分 **「macOS Apple Silicon 本机已实测通过的构建 / 按需拆包体积门禁 / 15 套件 104 单测 / 回环协议集成 / 357 天满载性能压测 / 8 大红线门禁 / 240 项逐按钮浏览器 E2E 检查」** 与 **「必须在 Windows 11 实体机及远端 GitHub Actions 环境下完成、当前尚未实测的验证项」**。macOS 本机构建与交叉打包**绝不等价于 Windows 11 实体机运行通过**。

---

## 0. 历史关键可靠性与架构护航（长期生效并纳入 `v3.6.0` 双端安装包）

1. **P1 CI 自动打包 `GH_TOKEN` 防呆四层纵深修复（`Guard 6` 永久守卫）**：
   - `electron-builder.yml` 顶层声明 `publish: null`；`package.json` 的 `dist:win` / `dist:mac` 显式传入 `--publish never`；`.github/workflows/release-all.yml` 与 `build-windows.yml` 统一传入 `GH_TOKEN: ""` 与 `--publish never`，由下游 `publish-release` 独占执行 `extract-release-notes.mjs` 与发布。
2. **主题切换与页面关闭瞬时落盘持久化热修（commit `2e8a830`，随 `v3.5.0+` 双端安装包长期生效）**：
   - 在 `src/store/useStudyStore.tsx` 中对浅色/深林主题切换及窗口 `pagehide` / `beforeunload` 事件执行同步立即刷新落盘，消除防抖延迟导致的切换主题后立刻退出或刷新偶发回退。
3. **首屏主包瘦身 71% 精细按需拆包与 `Guard 8` 硬体积预算（`v3.6.0` 永久守卫）**：
   - 5 大次级路由（`CurriculumView` / `FlashcardView` / `ExamCenterView` / `AnalyticsView` / `SettingsView`）与 17+ 弹窗/3D 实验室全面 `React.lazy` + 零依赖双主题 `ViewFallback`；`vite.config.ts` 拆分 7 大无循环 Vendor 与 6 套军火库，主入口 `index-*.js` 压降至 **`1,508.59 kB`（`1.44 MiB`，gzip `514.26 kB`）**，由 `Guard 8`（`<= 1.80 MiB`）永久阻断回退。

---

## A. 本地与跨平台验证（macOS Apple Silicon 本机已实测项 · 覆盖 `v3.3.0` – `v3.6.0`）

以下所有项目均在当前 macOS Apple Silicon 开发机本地执行并留存验证结果（**严格本地隔离执行，绝不修改宿主机真实学习存档**）：

| 编号 | 验证维度 | 复现命令 / 方法 | 验收通过标准 | 环境覆盖 | 本机实测结果（`v3.6.0` · 2026-12-27） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A1** | TypeScript 与三端多页构建 + **7 Vendor / 6 军火库 / 5 路由按需拆包** | `npm run typecheck && npm run build && npm run build:electron && npm run build:web` | Renderer（`tsconfig.json`）与 Electron（`tsconfig.electron.json`）0 TS 错误；产出 `dist/`、`dist-electron/`、`dist-web/index.html`、`dist-web/landing.html`、`dist-web/sw.js`（`v3.6.0`）；主入口 `index-*.js <= 1.80 MiB`；7 Vendor + 6 军火库 + 5 次级路由分片完整，`vendor-three`/`arsenal-*` 0 首屏预加载 | macOS 本机实测 | **PASS**（0 TS 错误；主包 `index-*.js` = **`1.44 MiB` / `1,508.59 kB`**，gzip `514.26 kB`，较 `v3.5.0` 直降 ~71%；0 首屏预加载泄漏） |
| **A2** | Vitest 5 核心单元测试套组（**15 套件 / 104 用例**） | `npm run test:unit`（`vitest run`） | 100% 通过、零外网依赖：含 `v3.3`–`v3.5` 全部 13 套件 96 用例，加 **`v3.6.0` 新增 `exportHandbooks.test.ts`（4：116 数二公式 MathML & 82 长难句/16 范文 A4 口袋打印册）** 与 **`browserExtension.test.ts`（4：Chrome/Edge MV3 版本同步、最小权限、零遥测、PNG 魔数与脚本语法）** | macOS 本机实测 | **PASS（15/15 套件，104/104 用例全绿）**；357 天满载性能与真实回环桥详见 A7/A8 |
| **A3** | 全量题库 + 116 公式 + 82 长难句 + 16 范文 + 6 大军火库刚性审计 | `npm run audit:bank`（`node scripts/audit-question-bank.mjs`） | 0 错误：475 题、**116 条数二公式与反例**、**82 句英一长难句**、**16 篇高分作文模板**、1,200 唯一英一词、20 篇外刊（84 处高亮）、500 唯一南大生物闪卡、20 套实验全案、150 政治陷阱多选 + 5 框架、38 节点全覆盖、**279 条纯 `.latex` 无 `$`**、**7,714 条 KaTeX 严格编译 0 错**、0 裸露 `**` | macOS 本机实测 | **PASS**（0 errors：475 题、116 公式、82 长难句、16 作文模板、279 `.latex`、7,714 KaTeX 全绿） |
| **A4** | 历史全版本回归套组（P0 + v2.7–v3.5） | `npm run test:p0 && npm run test:v27 && ... && npm run test:v34 && npm run test:v35` | 全部版本回归脚本 100% 通过：含 `v3.0/v3.4` 全部 8 个 Blender `.glb` 校验、`v3.3` IDB/PWA/LAN FSRS、`v3.4` CLI/3D/政治陷阱/51 周周历与 `v3.5` 116/82/16/三大引擎/6 项主导航完整性 | macOS 本机实测 | **PASS**（`test:p0`、`test:v27`–`test:v35` 全部 100% 通过） |
| **A5** | **8 大永久防回归红线门禁** & 中文 Release Notes 抽取 | `npm run test:guards`（`node scripts/test-regression-guards.mjs`） | **8/8 守卫全绿**：Guard 1（`CHANGELOG.md [3.6.0]` 自动抽取中文 Release Notes + 下载选型表）、Guard 2（Gemini CLI 增强 PATH + 3 IPC + 白名单 + 向导 + 单测）、Guard 3（0 过时 `gemini-2.5-*`）、Guard 4（零记录正式档 + Webhook 默认关闭）、Guard 5（`audit:bank` CI 绑定）、Guard 6（`GH_TOKEN: ""` + `--publish never` + 全仓与 `package-lock.json` 0 内网源/个人路径泄漏）、Guard 7（全站按钮 E2E 接入 CI）、**Guard 8（主入口 `index-*.js <= 1.80 MiB` + 7 Vendor + 6 Arsenal + 0 预加载）** | macOS 本机实测 | **PASS（8/8 Guards 全部通过，主入口 `1.44 MiB <= 1.80 MiB`，0 隐私/内网源泄漏）** |
| **A6** | 全站逐按钮魔鬼 Playwright E2E 回归（**240 项检查 / 236 真实按钮**） | `npm run test:e2e:buttons`（`tests/e2e/button-audit.spec.mjs`） | 覆盖 `1440×900`（Light/Dark）、`1280×720`（Win11 150% DPI 矮屏 13 弹窗）、`390×844`（手机底栏）、`landing.html`（`v3.6.0`）与 `page.reload()` IDB 持久化；新增 **5 大懒加载路由零白屏 + 懒加载 chunk `HTTP 200`** 与 **三处 A4 口袋打印册 `.html` 真实下载校验**，强制 0 console error / 0 pageerror / 0 404 / 0 溢出 / 0 裁切 / 0 `.katex-error` / 0 `**` / 0 `NaN` | macOS 本机 Chromium 实测 | **PASS（240/240 检查，236/236 真实按钮 100% PASS）**，明细见 **[docs/BUTTON_AUDIT_REPORT.md](./BUTTON_AUDIT_REPORT.md)** |

### A7. `v3.5.0` 357 天满载性能与混沌韧性压测实测数据（`src/__tests__/fullLoadPerf.test.ts`，9/9 PASS）

测试档构造贴近真实考前 1 周的高负载状态：**~3,880–3,903 KB**（357 天连续热力图与每日统计 + **2,000 张 FSRS 闪卡** + **300 道全四科 5 基因错题** + **30 份四科全真模考报告** + **全部 6 套懒加载军火库已装入** + **120 切片中英双语 RAG 语料**），在 macOS Apple Silicon 本地 Node 24 + Vitest 5 实测如下（全项 0 `NaN`、0 `Infinity`、100% 无损）：

| 压测子项 | 负载规模 | 本机实测耗时（典型区间） | 关键校验结论 |
| :--- | :--- | :---: | :--- |
| 原生 IndexedDB（内存 shim）整库写入 | ~3.9 MB 全量 `StudyAppState` | **27.10 – 32.65 ms** | 100% 字段无损回读 |
| 原生 IndexedDB 整库回读 | ~3.9 MB 全量 `StudyAppState` | **17.16 – 19.89 ms** | 357 天热力图与 30 份模考完整 |
| 10 天滚动快照写入 + 7 天裁剪轮转 | 10 次快照写入 + 自动裁剪留 7 份 | **217.80 – 225.91 ms** | 严格保留最新 7 份，单份恢复 **7.55 – 8.25 ms** |
| 全量 JSON 导出序列化 | ~3,880–3,903 KB | **10.36 – 10.75 ms** | 合法 UTF-8 JSON，完整可导出 |
| `parseImportedStateJson` + `migrateAndHydrateState` | ~3.9 MB 导入回读归一化 | **7.42 – 7.99 ms**（纯归一化 **3.18 – 4.56 ms**） | 30 份四科模考与 357 天热力图零丢失 |
| FSRS 到期筛选 + 保留率 + 批量 200 次复习 | 2,000 卡筛选（due=1,000）+ 200 次 `reviewFlashcard` | 筛选 **1.45 – 3.51 ms** · 200 次更新 **3.45 – 3.71 ms** | 全字段有限数值，0 `NaN` |
| Mistake DNA 5 基因聚类 + 6 份 15 分钟手术卷 | 300 道四科错题（覆盖全 5 基因标签） | 聚类 **0.48 – 0.57 ms** · 6 份组卷 **1.02 – 1.03 ms** | 主因定位精准，0 `NaN` |
| 四科 500 分南大录线雷达汇总 | 30 份四科全真模考报告 | **0.37 – 0.47 ms** | 合成总分 `433 / 500`（`safe`），0 `NaN` |
| 51 周 / 357 天备考里程碑周历计算 | 3 组日期锚点 × 51 周全量扫描 | **2.09 – 2.15 ms** | 累计专注 `82,060 min`（74%），0 `NaN` |
| 纯离线双语 BM25 本地 RAG 建索引 & 检索 | 120 条中英双语切片（824 唯一词项） | 建索引 **5.25 – 6.32 ms** · 3 次 Top-5 检索 **1.35 – 1.52 ms** | 3 组中英双语精准命中 Top-1 目标引用 |
| 混沌故障注入与自愈韧性 | 截断/畸形 JSON、脏 `NaN`/`Infinity`、缺字段、`QuotaExceededError`（localStorage 满额 + IDB 写失败 + RAG 紧凑降级） | **PASS（100% 平滑自愈）** | 零未捕获崩溃，下游雷达/周历 0 `NaN` |

### A8. `v3.5.0` 真实 `BrowserBridgeManager` 回环协议与安全单测（`src/__tests__/browserBridge.test.ts`，4/4 PASS）

直接实例化仓库真实桌面模块 `electron/browserBridge.ts` 监听 `127.0.0.1:0` 执行真实 HTTP 协议闭环验证（非 Mock）：
- **OS 级严格 `127.0.0.1` 绑定**：核验 `server.address().address === '127.0.0.1'`（绝不绑定 `0.0.0.0` 或 `::`），端口占用时自动回退至空闲回环端口并复用落盘 32 位 Hex 令牌。
- **CORS 白名单与 `timingSafeEqual` 令牌强校验**：`GET /api/health`、`OPTIONS`、`GET /api/focus-state` 对非法 `Origin: https://evil.example`（含持合法令牌场景）一律拦截返回 **`403`** 且不下发 `Access-Control-Allow-Origin`；缺失/错位/短令牌一律返回 **`401`**；合法 `chrome-extension://` 与 `edge-extension://` + 合法令牌返回 **`200`** 并准确同步专注状态、黑名单、网课标题白名单与扩展心跳计数。
- **`POST /api/capture-note` 防护与 B 站时间戳截帧回调**：非法 Origin `403`、非法令牌 `401`、伪造图片魔数/MIME 伪造/`javascript:` URL/脏 JSON/空字段 **`400`**、超 8 MB 载荷（同时覆盖 `Content-Length` 与 `Transfer-Encoding: chunked` 双路径）**`413`**；合法 B 站 `?t=742`（`12:22`）真 PNG 及 `?t=3665`（`1:01:05`）真 WebP 返回 **`200`** 并精准触发 `onNoteCaptured`。
- **令牌轮换与端口回收**：调用 `regenerateToken()` 后旧令牌双接口即时 `401`、新令牌即时 `200` 且原子写回磁盘；调用 `stop()` 后立即释放 OS 端口（实测同端口可立即重新绑定，Vitest 零挂起）。

### A9. 历史基线：CI Tag 模拟打包与 macOS `.app` 冷启动持久化
- `CI=true GITHUB_ACTIONS=true GH_TOKEN="" npm run dist:mac / dist:win` 与隔离 `--user-data-dir` macOS `.app` 冷启动持久化已在历史基线中实测通过；`v3.6.0` 完整 `.exe` / `.dmg` / 伴侣扩展 `.zip` 随推送 Tag 由 GitHub Actions `release-all.yml` 并行产出并生成 `SHA256SUMS.txt`。

---

## B. Windows 11 实体机真机验证清单（当前状态：`未实测（待 Win11 实体机验证）`）

> **诚实阻塞条件说明**：
> 1. **无 Windows 11 实体机硬件环境**：当前开发与验证环境为 macOS Apple Silicon，无法在本地真实运行 Win32 原生 API（`GetForegroundWindow` 常驻 PowerShell 守护进程、多屏深林锁屏遮罩与 800ms 焦点抢回）、Windows Defender SmartScreen / 防火墙弹窗、`winget` / `%APPDATA%\npm` / PowerShell 交互终端下的 Gemini CLI 安装与 OAuth 登录、Edge/Chrome 实机 `127.0.0.1` 插件联调、Win11 剪贴板写入 `1080×1840` PNG 直接粘贴至微信客户端、Win11 纸质打印预览 A4 双栏口袋打印册、Win11 集显 WebGL 功耗表现或 `%APPDATA%` 真实落盘。
> 2. **远端 GitHub Actions 云端流水线**：推送 `main` 与 `v3.6.0` Tag 后触发云端实跑，详见下方 B9。

在将 `v3.6.0` 交付给 Windows 11 主力机长期备考前，请在 **Windows 11 x64 实体机** 上逐项核验：

### B1. `v3.6.0` 安装包运行与 Windows SmartScreen 放行
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 分别测试绿色单文件版 `QingHe-StudyOS-3.6.0-win-x64-portable.exe`（放入含中文路径如 `D:\28考研\`）与标准安装器 `QingHe-StudyOS-3.6.0-win-x64-nsis.exe`。
- [ ] 确认首次运行弹出 Windows Defender SmartScreen 蓝框时，点击 **「更多信息 → 仍要运行」** 可顺利进入主窗口，后续启动不再拦截。
- [ ] 确认 NSIS 安装器支持自定义目录并创建快捷方式；系统托盘图标与右键菜单（显示主窗口、悬浮 HUD、紧急逃生解锁、退出）响应正常。

### B2. 首次启动向导（零记录正式档 & 诚实说明核对）
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 首次启动进入 3 步向导，核对默认选中 **「正式备考新档（默认推荐）」**，并同时提供显式 **「演示体验档案」** 选项。
- [ ] 核对 **Step 3** 醒目展示多模态拍照识题须知与 **「哥哥远程督学 Webhook 默认关闭」** 提示。
- [ ] 进入首页与学情页（含 51 周备考周历、本周战报长图）：确认连续打卡 `0 天`、错题本 `0 道`、51 周里程碑与战报长图显示零记录 `0%` 温暖引导且无任何 `NaN`。

### B3. Win32 强自律防线、B 站白名单与多屏锁屏实测
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] **常驻低耗 Win32 守护与悬浮 HUD**：开启专注任务与悬浮自律条，确认任务管理器无周期性 PowerShell 闪窗或高 CPU 抖动。
- [ ] **B 站网课白名单放行**：在 Edge / Chrome 播放标题含「高数 / 武忠祥 / 考研英语 / 生物化学」的网课视频，等待 >30 秒确认保持放行。
- [ ] **娱乐 / 游戏触发 Lv.3 全屏锁屏与逃生热键**：切至非白名单娱乐网页或独立游戏客户端，确认 30 秒宽限后触发全屏随堂考锁屏（双屏设备同步出现副屏深林绿遮罩），验证随堂答题解锁及随时按 **`Ctrl + Shift + Alt + E`** 立即解除锁屏（绝不锁死电脑）。
- [ ] **（可选）管理员模式 Hosts 屏蔽与崩溃还原**：验证启用 Hosts 屏蔽与正常/异常退出后自动清理 `# >>> QINGHE_STUDY_OS_BLOCK_START` 区块。

### B4. 本机 Gemini CLI 一键智能配置向导 Win11 实体机实测
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 在「设置 → AI 引擎」切入 **「本机 Gemini CLI（省钱推荐）」**，验证自动体检能否准确识别 `%APPDATA%\npm`、`C:\Program Files\nodejs`、NVM/Volta/Scoop 等 Win11 路径（含带空格路径）。
- [ ] 验证一键安装 `@google/gemini-cli`、唤起 PowerShell 完成 Google OAuth 登录、开启混合识图路由，以及纯 CLI 传演草纸图片后 `%TEMP%` 目录下无 `qinghe-cli-snap-*.png` 残留文件。

### B5. `v3.5.0`–`v3.6.0` 核心工作台与 A4 口袋册打印 Win11 150% DPI 矮屏实测
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] **A4 双栏数二/英一口袋打印册打印预览（`v3.6.0`）**：分别在「课程与资料库 → 数学二公式宝典 / 英语一长难句 / 作文模板」导出 `.html` 并用 Win11 Edge 打开按 `Ctrl+P` 检查 A4 纵向双栏分页与离线 KaTeX MathML 公式清晰度。
- [ ] **英语一 30 分作文限时精批工作台**：在 Win11 150% 缩放轻薄本（等效 `1280×720`）打开弹窗，确认输入 `Space`/`?`/`1`/`s` 不误触外层快捷键，验证实时词数标尺、提交精批 4 维评分与逐句升格、历史归档刷新保留及 `ESC` 关闭零裁切。
- [ ] **整套真题 PDF/文本智能拆卷一键开考**：上传本地中文路径考研真题 `.pdf` 文件或粘贴整卷文本，确认拆题、KaTeX 渲染、逐题微调及点击 **「一键导入套卷并立刻开考」** 直达考场答题流畅无报错。
- [ ] **本周备考战报长图 PNG 导出与微信粘贴**：验证浅/深双主题 `1080×1840` 长图预览高清、点击「复制图片到剪贴板」后在 Windows 微信桌面端直接 `Ctrl+V` 清晰发送无水印，并验证「下载 PNG」落盘正常。

### B6. 局域网手机伴侣（扫码拍题 + 双向 FSRS 闪卡同步）Win11 防火墙实测
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 打开「手机扫码传题 / 手机刷闪卡」，若 Windows Defender 防火墙首次弹窗，勾选专用网络放行后用同一 Wi-Fi 手机扫码访问，验证 Tab 1 传图与 Tab 2 双向 FSRS 闪卡 0.5 秒同步及 `reviewId` 幂等去重。

### B7. Chrome / Edge MV3 伴侣插件与集显 3D/2D 省电实机体验
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 解压 `QingHe-StudyOS-browser-extension-v3.6.0.zip` 加载至 Win11 Edge / Chrome，复制 `127.0.0.1:47821` 与 32 位 Token 配对，验证 B 站 `?t=N` 视频截帧入笔记与专注期免管理员标签页护航。
- [ ] 在 Win11 轻薄本验证 5 套数二 3D 场景、7 套生物 3D 标本与「2D 极速省电降级」开关瞬时停用 WebGL 渲染。

### B8. 主题切换即时落盘（`2e8a830`）、完全退出重启持久化 & 旧版本覆盖升级核验
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 切换「草本浅色 ↔ 深林夜间」后**1 秒内**直接点击窗口关闭按钮或系统托盘「退出」，重新启动应用确认新主题 100% 保留（验证 `2e8a830` 瞬时落盘热修生效）。
- [ ] 核对任务管理器无残留进程，`%APPDATA%\qinghe-study-os\qinghe-study-state.json` 及 `backups\` 7 天滚动快照正常写入；在已有 `v3.3.0` / `v3.4.0` / `v3.5.0` 数据的 Win11 电脑覆盖运行 `v3.6.0`，确认历史学习记录、错题、闪卡与配置 **100% 无损保留**。

### B9. 远端 GitHub Actions 云端流水线跑绿核验
- [ ] **状态：`随 v3.6.0 推送与打 Tag 触发，待云端流水线跑绿核验`**
- [ ] 推送 `main` 与 `v3.6.0` Tag 后在 GitHub Actions 核查：
  1. `.github/workflows/ci-quality.yml`（`ubuntu-latest`, Node 24）：`typecheck`、`test:unit`（15 套件 104 用例）、`test:p0`、`audit:bank`（475 题 / 116 公式 / 82 长难句 / 16 范文 / 7,714 KaTeX）、`build:web`、`test:v27`–`test:v35`、`test:guards`（8/8 红线含 Guard 8 主包 `<= 1.80 MiB`）与 `test:e2e:buttons`（240 项 / 236 真实按钮 E2E）全部跑绿。
  2. `.github/workflows/deploy-web.yml`（GitHub Pages）：确认 `https://cqukeith.github.io/qinghe-study-os/`（新 Service Worker `qinghe-study-os-cache-v3.6.0` 自动刷新）与 `landing.html`（`v3.6.0`）正常访问。
  3. `.github/workflows/build-windows.yml`（`windows-latest`）：无 `GH_TOKEN` 报错并产出 Windows 11 构件。
  4. `.github/workflows/release-all.yml`（`v3.6.0` Tag）：并行产出 Win11 / macOS 安装包 + `QingHe-StudyOS-browser-extension-v3.6.0.zip` + `SHA256SUMS.txt`，且 GitHub Release 页面自动渲染完整中文 `v3.6.0` 更新日志与下载选型表。
