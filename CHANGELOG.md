# Changelog

All notable changes to **青禾学律 · QingHe StudyOS** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and uses Semantic Versioning.

## [4.1.0] - 2026-12-28

实用度与 Windows 云端真跑闭环版 · 办公文档解析、截屏收题与清爽双模式：聚焦 **实用度与 Windows 云端真跑闭环版 · .docx/.pptx 离线解析、扫描 PDF 识题、全局截屏收题、清爽/专业模式与 Windows 自动化真跑**，在严格守住「6 项一级主导航零臃肿」与「Guard 8 首屏主入口 `<= 1.80 MiB`」双红线的前提下，将 GitHub Actions `windows-latest` 升级为真正的 Windows 11 运行时自动化自测流水线（实跑单元测试、Win32 PowerShell+C# 前景守护、Windows PATH/`where.exe`、TCP 局域网/扩展桥接与隔离 `userData` Electron 集成冒烟），补齐高频考研讲义格式（纯离线 `.docx`/`.pptx` 解析与扫描版 PDF 逐页转图识题），并打磨桌面端最后一公里顺手度（全局框选截屏收题、清爽/专业双模式、局域网 Win11 防火墙一键排障与升级前保险备份）；Vitest 单元测试扩充至 **30 套件 / 242 用例**，8 大永久防回归门禁全绿。

### Added
- **一、云端真实 Windows 11 运行时自动化自测闭环 (`scripts/test-win-runtime.mjs`, `.github/workflows/build-windows.yml`, `tests/e2e/electron-desktop.spec.mjs`, `package.json`)**：
  - 新增跨平台与 Windows 11 实机运行时自测套件 `scripts/test-win-runtime.mjs`（`npm run test:win-runtime`），并在 `.github/workflows/build-windows.yml`（`windows-latest`）中于打包前按序自动执行 **`npm run test:unit`（30 套件 / 242 用例）**、**`npm run test:win-runtime`（5/5 项）** 与 **`npm run test:e2e:electron`（隔离临时 `userData` 桌面集成冒烟）**：
    - `W1`：在 `win32` 上真机执行 PowerShell + C# Win32 P/Invoke 前景窗口探测与 `StudyMonitorEngine` 常驻守护启停校验，断言退出后 **0 僵尸 PowerShell 进程残留**，并覆盖 JSON 边界与 `whitelistOnlyDuringFocus` 判定。
    - `W2`：校验 Windows `;` 分隔增强 PATH 组装、`where.exe` 可执行定位与 `inspectGeminiCli()` 无密文读取安全探测。
    - `W3A / W3B`：实跑真实本机 TCP 回环上的 `LanSnapBridgeManager`（4 合 1 手机伴侣鉴权、幂等同步与端口干净回收）与 `BrowserBridgeManager`（临时令牌文件、`/api/health`、CORS/Token 校验与关闭回收）。
    - `W4`：校验 Win32 系统托盘关闭拦截策略、`Ctrl+Shift+Alt+E` 逃生热键文案与 Lv.3 考场锁屏期间禁止托盘退出绕过。
  - 升级 `tests/e2e/electron-desktop.spec.mjs` 支持 Windows / macOS 双平台隔离 `userData` 实机启动与全过程宿主机真实档案零触碰校验（运行前后比对 SHA-256 严格一致）。
  - **诚实核验边界区分**：清晰划分「**GitHub Actions `windows-latest` 云端 Windows 实机自动化验证项**（单测、Win32 守护/PATH/TCP/托盘运行时自测、隔离 Electron 桌面集成与 Windows 产物打包）」与「**仍需 Windows 11 实体笔记本人工核验项**（Windows Defender SmartScreen 放行弹窗、150% DPI 物理屏幕观感、真实 Wi-Fi 环境下手机扫码连入电脑与本地打印）」，详见 `docs/VERIFICATION_MATRIX.md`。
- **二、高频考研文档格式打通：纯离线 `.docx` / `.pptx` 解析与扫描版 PDF 逐页转图识题 (`src/services/officeZipParser.ts`, `src/services/documentParser.ts`, `src/services/localRag.ts`, `src/components/curriculum/ScannedPdfPageModal.tsx`, `src/components/curriculum/CurriculumView.tsx`, `src/components/curriculum/panels/AddCourseDrawer.tsx`, `src/components/curriculum/panels/LocalFolderRagPanel.tsx`, `electron/ipc/localVault.ts`, `src/store/slices/vaultRagArsenalSlice.ts`, `src/__tests__/officeDocAndScanPdf.test.ts`)**：
  - **纯离线零重依赖 `.docx` & `.pptx` 解析器（`officeZipParser.ts`）**：零新增第三方 npm 依赖，基于自研加固 ZIP 读取器（支持 STORE/DEFLATE + 浏览器 `DecompressionStream` 与 Node `zlib` 自动回退，强制 30 MB 归档/2,000 条目/20 MB 解压上限、防路径穿越，并对旧版二进制 `.doc`/`.ppt` 与加密文档给出明确中文指引）：
    - **`.docx`（Word 讲义/真题）**：精准提取标题层级（自动切分章节结构）、正文段落与表格内容，直连课程导入、本地文件夹挂载与离线 BM25 RAG 检索。
    - **`.pptx`（考研课件 PPT）**：按页自然排序（Slide 1..10+ 不乱序）提取每页标题、要点正文与讲稿备注（Notes），并全面接入 `localRag.ts` 生成精准的 **`[课件名 · Slide X]`** BM25 检索引用溯源。
  - **扫描版 / 图片型 PDF 自动检测与逐页高清转图识题（`ScannedPdfPageModal.tsx`）**：解析 PDF 时自动统计有效字数密度，平均 **`< 25` 字/页** 自动识别为扫描版/图片型 PDF 并展示醒目提示，点击即可在 `ScannedPdfPageModal` 中自由翻页/跳页，纯本地离线渲染白底高清 PNG（原卷不离开本机）并一键送入「拍纸质错题 / AI 识题」工作流；界面与文档均诚实披露 **图文拆题需配置多模态 AI 模型（如 Gemini API / OpenAI 视觉模型）或本机 Gemini CLI**。
- **三、桌面端最后一公里顺手度升级 (`electron/ipc/screenCapture.ts`, `electron/main.ts`, `electron/preload.ts`, `src/services/desktopBridge.ts`, `src/components/exam/panels/PaperMistakeModal.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/dashboard/DashboardView.tsx`, `src/components/exam/LanSnapModal.tsx`, `src/components/settings/tabs/ProfileBackupUpdateTab.tsx`, `src/components/settings/tabs/SupervisionGuardTab.tsx`, `src/components/onboarding/OnboardingWizard.tsx`, `src/__tests__/screenSnipAndUx.test.ts`)**：
  - **全局框选截屏收题快捷键（`electron/ipc/screenCapture.ts`）**：桌面端支持随时按下全局快捷键（Windows 默认 **`Alt+Shift+Q`**，macOS 默认 **`⌘+Shift+Option+Q`**，即 `CommandOrControl+Shift+Alt+Q`，可在「督学与设置 → 专注守护」自定义并校验合法性）唤醒全屏沙盒冻结框选遮罩，框选网课/题库画面自动裁剪为 PNG 并直达「拍纸质错题」识题入库；**Lv.3 考场锁屏期间强制禁用截屏入口防止绕过遮罩**，Web 端完整保留 **`Ctrl+V` / `⌘V`** 剪贴板粘贴截屏兼容。
  - **清爽日常模式 vs 全功能专业模式（`uiDensityMode: 'clean' | 'pro'`）**：严守「6 项一级主导航零膨胀」红线，在侧边栏与「督学与设置 → 档案与版本」支持一键切换 **清爽日常模式**（自动收起低频进阶实验室与次级工具入口，让日常首页与导航更专注今日计划、闪卡与刷题）与 **全功能专业模式**（完整展开全部实验室与分析工具），持久化落盘且兼容旧档案默认回落 `'pro'`。
  - **局域网伴侣「Win11 防火墙一键排障」与升级前「下载前先导出保险备份」**：
    - `LanSnapModal` 新增「连不上手机？Win11 防火墙一键排障」折叠面板：一键复制当前端口对应的 Windows 11 专用网络 PowerShell 入站放行命令，并内置本机端口监听可达性与耗时自检，明确提示 AP 隔离/校园网排查路径。
    - `ProfileBackupUpdateTab` 在线更新发现新版本卡片内嵌 **「下载前先导出保险备份」** 快捷按钮，升级前一键留底 JSON 档案防误操作。

### Changed
- **全仓版本同步、单测扩容与工程文档全面对齐 (`package.json`, `package-lock.json`, `browser-extension/manifest.json`, `src/services/updateChecker.ts`, `public/sw.js`, `landing.html`, `src/components/guide/QuickstartGuideModal.tsx`, `AGENTS.md`, `README.md`, `docs/VERIFICATION_MATRIX.md`)**：
  - 统一升级全仓版本号至 **`4.1.0`**，同步更新 `SESSION_CACHE_KEY` 为 `qh_github_latest_release_cache_v41`、PWA Service Worker 缓存桶升级为 `qinghe-study-os-cache-v4.1.0`（0 内网源、0 隐私路径、0 Emoji）。
  - 新增 2 套 Vitest 单元测试（`officeDocAndScanPdf.test.ts` 6 用例 + `screenSnipAndUx.test.ts` 14 用例），全仓单测扩至 **30 套件 / 242 用例**，8 大永久防回归门禁全绿，主包 `index-*.js` 持续稳守 `<= 1.80 MiB` 红线。
  - 同步升级 `landing.html`（`v4.1.0`）、《新手引导与上手手册》（新增 `.docx`/`.pptx` 与扫描 PDF、全局截屏收题、清爽/专业模式及防火墙排障/保险备份 4 张导览卡）、`AGENTS.md`、`README.md` 与 `docs/VERIFICATION_MATRIX.md`。

### 升级、双平台下载清单与诚实核验提示
- **升级前必做备份**：可直接点击设置页更新卡片内的 **「下载前先导出保险备份」**（或在「督学与设置 → 档案与版本」导出 JSON 备份）；网页版（IndexedDB）与桌面版（本地 JSON）各自独立保存进度，桌面安装包未签名，请结合下方下载选型表与 `SHA256SUMS.txt` 核验后使用。
- **双平台发行资产预期清单（`v4.1.0`）**：
  - Windows 11：`QingHe-StudyOS-4.1.0-win-x64-portable.exe`（便携单文件推荐）、`QingHe-StudyOS-4.1.0-win-x64-nsis.exe`（标准安装版）、`QingHe-StudyOS-4.1.0-win-x64.zip`
  - macOS Apple Silicon：`QingHe-StudyOS-4.1.0-mac-arm64.dmg`、`QingHe-StudyOS-4.1.0-mac-arm64.zip`
  - 浏览器伴侣扩展与校验：`QingHe-StudyOS-browser-extension-v4.1.0.zip`、`SHA256SUMS.txt`
- **Windows 11 云端自动化 vs 实体机核验状态**：推送后 GitHub Actions `windows-latest`（`build-windows.yml`）将自动在真实 Windows 11 云端环境中实跑 `test:unit`（30 套件 242 用例）、`test:win-runtime`（Win32 PowerShell+C# 前景守护与 0 僵尸进程 / Windows PATH 与 `where.exe` / TCP 局域网与扩展桥接 / 托盘策略）及隔离 `userData` 的 `test:e2e:electron`；**Windows Defender SmartScreen 放行弹窗、150% DPI 实体屏幕视觉观感与真实 Wi-Fi 手机扫码** 仍需在 Windows 11 实体笔记本上人工复核，详见 `docs/VERIFICATION_MATRIX.md`。

## [4.0.0] - 2026-12-28

旗舰封顶版 · 6 大核心模块零环路重构、全量 7 套 E2E 与桌面验收：在严格守住「6 项一级主导航零臃肿」与「Guard 8 首屏主入口 `<= 1.80 MiB`」双红线的前提下，将全仓剩余 6 个 2,800–5,100 行巨型文件彻底拆解为 **48 个高内聚、零循环依赖子模块**（总协调层由 21,260 行压降至 2,888 行，瘦身 **-86.4%**，主包稳控 **`1.55 MiB <= 1.80 MiB`**）；新增 **Electron 桌面集成与隔离实机启动 E2E**（`tests/e2e/electron-desktop.spec.mjs`，**11/11 PASS**，严格零触碰本机真实学习档案），并通过 `scripts/run-all-e2e.mjs` 将 **6 套专项 Playwright 旅程 + 300+ 项全站逐按钮魔鬼回归** 统一合流 GitHub Actions CI 质量门禁，构筑面向 28 考研与南大生物学的全栈开源旗舰终版。

### Added
- **全栈零环路架构瘦身（-86.4% · 6 个巨型文件 → 48 个高内聚零循环子模块）**：
  - **前端三大核心视图模块化（`10,035 → 1,438` 行，-85.7%，0 循环依赖）**：
    - `src/components/flashcards/FlashcardView.tsx`（`4,151 → 455` 行）拆解为 `src/components/flashcards/panels/*` 12 个子模块（`types.ts`、`flashcardHelpers.ts`、`useEarTrainingPlayer.ts`、`useSpellingSession.ts`、`useFlashcardKeyboard.ts`、`useFlashcardQueue.ts`、`DeckOverviewHeader.tsx`、`FlashcardToolsPanel.tsx`、`SpellingDictationPanel.tsx`、`FlashcardReviewStage.tsx`、`VocabBankTablePanel.tsx`、`AddFlashcardModal.tsx`）。
    - `src/components/analytics/AnalyticsView.tsx`（`3,022 → 362` 行）拆解为 `src/components/analytics/panels/*` 9 个子模块（`types.ts`、`analyticsHelpers.ts`、`KpiOverviewStrip.tsx`、`StudyHeatmapPanel.tsx`、`ExamGrowthCurvePanel.tsx`、`SubjectMasteryPanel.tsx`、`MistakeDnaAnalyticsPanel.tsx`、`FsrsHealthPanel.tsx`、`DisciplineTimelinePanel.tsx`）。
    - `src/components/dashboard/DashboardView.tsx`（`2,862 → 621` 行）拆解为 `src/components/dashboard/panels/*` 10 个子模块（`types.ts`、`dashboardHelpers.ts`、`IdleAutoPauseBanner.tsx`、`MinimalFocusModePanel.tsx`、`HeroTelemetryCardsPanel.tsx`、`FlashcardsAndHeatmapPanel.tsx`、`StudyContractAndRescuePanel.tsx`、`TodayTasksQueuePanel.tsx`、`SupervisionTakeoverCardPanel.tsx`、`WeeklyRhythmAndAssessmentsPanel.tsx`）。
  - **Electron 桌面主进程、局域网伴侣与导出引擎模块化（`11,225 → 1,450` 行，-87.1%，0 循环依赖）**：
    - `electron/lanSnapBridge.ts`（`5,129 → 713` 行）拆解为 `electron/lan/*` 4 个子模块（`qrEncoder.ts`、`lanSecurity.ts`、`companionPayloads.ts`、`mobileCompanionHtml.ts`），完整保留 `/api/fsrs/*` 与 `/api/companion/*` 4 合 1 路由分发与导出契约。
    - `electron/main.ts`（`3,008 → 706` 行）拆解为 `electron/ipc/*` 7 个子模块（`appAssets.ts`、`examLockCurtains.ts`、`hudWindow.ts`、`stateStore.ts`、`localVault.ts`、`networkHandlers.ts`、`systemHandlers.ts`），严格保留全部沙盒边界、7 天滚动备份与逃生热键契约。
    - `src/services/exportService.ts`（`3,088 → 31` 行纯桶导出）拆解为 `src/services/export/*` 6 个子模块（`exportHelpers.ts`、`mistakePaperExporter.ts`、`markdownNotesExporter.ts`、`preExamBookletExporter.ts`、`math2HandbookExporter.ts`、`eng1HandbookExporter.ts`），14 项导出 API 100% 向后兼容。
- **Electron 桌面自动化集成测试 + 全量 7 套 Playwright E2E 统一合流 CI (`tests/e2e/electron-desktop.spec.mjs`, `scripts/run-all-e2e.mjs`, `package.json`, `.github/workflows/ci-quality.yml`, `tests/e2e/button-audit.spec.mjs`, `docs/BUTTON_AUDIT_REPORT.md`)**：
  - 新增 `tests/e2e/electron-desktop.spec.mjs`（`npm run test:e2e:electron`）：覆盖编译产物 `dist-electron/main.cjs` 与 `preload.cjs` 安全沙盒契约静态/加载核验，并在完全隔离的临时 `userData` 目录通过 Playwright `_electron` 真实启动桌面端完成主窗口渲染、托盘保活策略、状态读写与 7 天滚动备份闭环回归（**11/11 PASS**，严格零触碰本机真实学习档案）。
  - 新增统一 E2E 编排器 `scripts/run-all-e2e.mjs`（提供 `npm run test:e2e:specialized` 与 `npm run test:e2e:all`），将 6 套专项 Playwright 旅程（`first-week` / `daily-study` / `quiz-journey` / `exam-recovery` / `backup-weekly` / `pwa-offline`）、Electron 桌面编译契约测试以及扩充至 **300+ 项检查（覆盖全部新拆分子面板）的全站逐按钮魔鬼回归** 正式合流 `.github/workflows/ci-quality.yml`。

### Changed
- **28 考研全闭环旗舰能力总览与全仓版本同步 (`package.json`, `package-lock.json`, `browser-extension/manifest.json`, `src/services/updateChecker.ts`, `public/sw.js`, `landing.html`, `src/components/guide/QuickstartGuideModal.tsx`, `AGENTS.md`, `README.md`, `docs/VERIFICATION_MATRIX.md`)**：
  - **28 考研全闭环旗舰规格汇总**：**511+ 精编题库**（475 基础与 6 大军火库 + 3 套 2024/2025/2026 四科 36 题仿真卷）、**8,248 条 KaTeX 公式 0 报错**、**英语一全 100 分题型闭环**（完形 10 篇 / 外刊阅读 20 篇 / 新题型 10 篇 / Part C 翻译 10 套 50 句 / 30 分作文精批与 16 篇范文 / 82 长难句 / 1,368 词）、**10 套 Blender 5.3 生物 3D 标本（45 热点）+ 7 条循环机理微动画**、**高数 2D 纯 Canvas + 5 套 3D 双实验室**、**南大生物米氏/双倒数酶动力学与 12 组矢量实验图谱**、**Win11 防分心守卫 2.0**（托盘保活 / 专注白名单独占兼顾网课放行 / 20-20-20 护眼轻提醒）、**零服务器局域网 4 合 1 手机伴侣双向幂等同步**、**AI 每周复盘教练与可撤回下周计划补丁**、**本机 Gemini CLI 一键智能向导**、**原生 IndexedDB + 离线 PWA**、**A4 双栏口袋打印册**与**南大 AI 语音复试考官舱**。
  - 统一升级全仓版本号至 **`4.0.0`**，同步更新 `SESSION_CACHE_KEY` 为 `qh_github_latest_release_cache_v40`、PWA Service Worker 缓存桶升级为 `qinghe-study-os-cache-v4.0.0`（0 内网源、0 隐私路径、0 Emoji）。
  - 同步更新 `landing.html`（`v4.0.0` 旗舰封顶版）、《新手引导与上手手册》、`AGENTS.md`（完整登记全部 48 个新子模块与 `v4.0.0` 验收命令）、`README.md` 与 `docs/VERIFICATION_MATRIX.md`。

### 升级、双平台下载清单与诚实核验提示
- **升级前必做备份**：升级前建议先在旧版「督学与设置 → 档案与版本」导出 JSON 备份；网页版（IndexedDB）与桌面版（本地 JSON）各自独立保存进度，桌面安装包未签名，请结合下方下载选型表与 `SHA256SUMS.txt` 核验后使用。
- **双平台发行资产预期清单（`v4.0.0`）**：
  - Windows 11：`QingHe-StudyOS-4.0.0-win-x64-portable.exe`（便携单文件推荐）、`QingHe-StudyOS-4.0.0-win-x64-nsis.exe`（标准安装版）、`QingHe-StudyOS-4.0.0-win-x64.zip`
  - macOS Apple Silicon：`QingHe-StudyOS-4.0.0-mac-arm64.dmg`、`QingHe-StudyOS-4.0.0-mac-arm64.zip`
  - 浏览器伴侣扩展与校验：`QingHe-StudyOS-browser-extension-v4.0.0.zip`、`SHA256SUMS.txt`
- **Windows 11 实体机真机验证状态**：本轮全量构建、28 套件 222 单测、题库与 KaTeX 审计、8 大防回归门禁、Electron 桌面隔离实机启动 E2E（11/11）、6 套专项 Web E2E 与 300+ 按钮回归均在 macOS Apple Silicon 本地隔离环境完成；Windows 11 实体机下的系统托盘最小化保活、Win32 白名单独占监控、局域网防火墙放行与安装包真机运行当前仍标明为 **`未实测（待 Win11 实体机验证）`**，详见 `docs/VERIFICATION_MATRIX.md`。

## [3.10.0] - 2026-12-28

局域网 4 合 1 手机伴侣、Win11 防分心守卫 2.0 与 AI 每周复盘教练：在严格守住「6 项一级主导航零臃肿」与「Guard 8 首屏主入口 `<= 1.80 MiB`」双红线的前提下，将零服务器局域网手机伴侣全面升级为 4 合 1 双向同步（新增错题快刷、夜间磨耳朵听背与今日任务一键幂等合并），上线 Win11 防分心守卫 2.0（关闭主窗口最小化托盘保活、专注白名单独占模式兼顾网课标题放行、番茄钟结束后温和 20-20-20 护眼补水提醒绝不打断考试），并推出「AI 每周复盘教练 + 下周计划补丁」（聚合近 7 日耗时黑洞、5 维错因 DNA 与 FSRS 遗忘风险 Top 5，支持补丁预览、幂等一键应用与一键无损撤回）；Vitest 单元测试扩至 **28 套件 / 222 用例**，8 大永久防回归门禁全绿。

### Added
- **零服务器局域网手机伴侣 4 合 1 双向同步 (`electron/lanSnapBridge.ts`, `src/services/lanCompanionSync.ts`, `src/components/exam/LanSnapModal.tsx`, `electron/main.ts`, `electron/preload.ts`, `src/services/desktopBridge.ts`, `src/store/useStudyStore.tsx`, `src/store/slices/studyContextTypes.ts`, `src/types/index.ts`, `src/__tests__/lanCompanionSync.test.ts`)**：
  - 同 Wi-Fi 扫码直连无需公网服务器，手机伴侣由 2 合 1 升级为 **4 合 1 移动复习终端**：Tab 1 纸质错题与手写演草纸扫码秒传、Tab 2 双向 FSRS 闪卡复习、**新增 Tab 3 错题快刷**（优先推送到期与逾期未解决错题，上限 40 题，自动清洗 Markdown / LaTeX 符号防乱码，支持 1/3/7/21 天间隔回写与已掌握归档）、**新增 Tab 4 夜间磨耳朵听背与今日任务勾选**（跨英一/南大生物/政治均衡抽取 40 条听背素材 + 当日最多 25 条今日任务一键打勾同步）。
  - 局域网安全回环桥新增 `/api/companion/snapshot` 与 `/api/companion/sync` 端点（沿用 24 位 Hex 随机令牌 + `crypto.timingSafeEqual` 强校验、载荷大小上限 `413` 防护、零落盘 15 分钟自动过期），桌面端通过 `syncLanCompanionSnapshot` / `onLanCompanionMutation` IPC 与 `applyLanCompanionSyncBatch` 按 `mutationId` 执行**严格幂等防重合并**，断网重传或重复点击绝不产生脏记录。
- **Win11 防分心守卫 2.0：托盘保活、专注白名单独占与 20-20-20 护眼轻提醒 (`electron/trayManager.ts`, `electron/monitor.ts`, `electron/main.ts`, `electron/preload.ts`, `src/components/focus/EyeCareReminderBanner.tsx`, `src/components/settings/tabs/SupervisionGuardTab.tsx`, `src/store/slices/supervisionSyncSlice.ts`, `src/App.tsx`, `src/__tests__/guardV2.test.ts`)**：
  - **系统托盘最小化保活（`minimizeToTray`，默认开启）**：新增无运行时 Electron 依赖的纯函数策略与托盘菜单模块 `electron/trayManager.ts`（`shouldInterceptCloseToTray`、`buildTrayMenuTemplate`）及 `tray:set-minimize-to-tray` / `tray:get-status` / `tray:action` IPC；关闭主窗口时平滑隐藏至系统托盘继续执行自律守护，右键托盘可直接启停专注、显隐悬浮 HUD、切换保活开关或执行紧急逃生解锁（`Ctrl+Shift+Alt+E` / `Cmd+Shift+Alt+E`），Lv.3 考试锁屏期间严禁绕过退出。
  - **专注白名单独占模式（`whitelistOnlyDuringFocus`，默认关闭）**：在 `electron/monitor.ts`（`classifyWindow` / `classifyActiveWindow`）中支持严格白名单独占策略——开启后除青禾本体、系统受保护进程、用户白名单应用以及浏览器中命中 `studyTitleWhitelist`（高数/武忠祥/考研英语/生物化学等 21 词）的网课标签页外，其余微信/社交/娱乐与未知窗口一律判定为偏离（独立游戏客户端即便伪装学习标题仍严格拦截）。
  - **温和 20-20-20 护眼补水轻提醒（`eyeCareReminderEnabled`，默认开启）**：新增 `EyeCareReminderBanner` 非阻塞右下角轻提示，仅在番茄钟或专注轮次自然结算后柔和提醒远眺 6 米、眨眼补水并提供 20 秒缓冲倒计时与 `ESC` 一键关闭；通过 `shouldShowEyeCareReminder` 硬门禁确保在随堂测、全真模考或 Lv.3 考场锁屏期间**严格静默、绝不打断考试**。
- **AI 每周复盘教练 + 下周计划补丁与一键无损撤回 (`src/services/ai/weeklyCoach.ts`, `src/components/analytics/WeeklyCoachCard.tsx`, `src/components/analytics/AnalyticsView.tsx`, `src/store/useStudyStore.tsx`, `src/store/slices/studyContextTypes.ts`, `src/__tests__/weeklyCoach.test.ts`)**：
  - 在「学情档案」内置纯本地确定性诊断引擎 + 可选外部 AI 润色双层架构（`buildDeterministicWeeklyCoachReport` / `generateWeeklyCoachReport`）：自动聚合近 7 天真实专注学时、考场单题耗时黑洞、5 维错因 DNA 与 **FSRS 遗忘风险 Top 5** 考点；零记录正式新档诚实展示起步指引（0 `NaN`），外部 AI 仅润色复盘文案并严格标注 `AiRuntimeAttribution`（失败平滑回退本地引擎，绝不篡改统计数值与计划补丁，全程 0 裸露 `**`、0 Emoji）。
  - 自动生成下周 7 天可执行补弱计划补丁（定向新增补弱任务并安全重排至多 6 条逾期任务防过载），支持卡片内展开预览、`applyWeeklyCoachPatch` 幂等一键应用与 `undoWeeklyCoachPatch` 一键无损撤回（完整还原原有任务日期与状态）。

### Changed
- **全仓版本同步、单测扩容与工程文档对齐 (`package.json`, `package-lock.json`, `browser-extension/manifest.json`, `src/services/updateChecker.ts`, `public/sw.js`, `landing.html`, `src/components/guide/QuickstartGuideModal.tsx`, `AGENTS.md`, `README.md`, `docs/VERIFICATION_MATRIX.md`)**：
  - 统一升级版本号至 `3.10.0`，同步更新 `SESSION_CACHE_KEY` 为 `qh_github_latest_release_cache_v310`、PWA Service Worker 缓存桶升级为 `qinghe-study-os-cache-v3.10.0`（0 内网源、0 隐私路径、0 Emoji）。
  - 新增 3 套 Vitest 单元测试（`guardV2.test.ts` 14 用例、`lanCompanionSync.test.ts` 4 用例、`weeklyCoach.test.ts` 6 用例），全仓单测扩至 **28 套件 / 222 用例**，8 大永久防回归门禁全绿，主包 `index-*.js` 稳守 `<= 1.80 MiB` 红线。
  - 同步更新 `landing.html`、《新手引导与上手手册》（新增 `v3.10.0` 三大实战导览）、`AGENTS.md`、`README.md` 与 `docs/VERIFICATION_MATRIX.md`。

### 升级与诚实核验提示
- 升级前建议在「督学与设置 → 档案与版本」先导出 JSON 备份；网页版与桌面版独立保存进度，桌面安装包未签名，请结合下方下载选型表与 `SHA256SUMS.txt` 核验后使用。
- **Windows 11 实体机真机验证状态**：本轮全量构建、28 套件 222 单测、题库与 KaTeX 审计、8 大防回归门禁与浏览器自动化验收均在 macOS Apple Silicon 本地隔离环境完成；Windows 11 实体机下的系统托盘最小化保活、Win32 白名单独占监控、局域网防火墙放行与安装包运行当前仍标明为 **`未实测（待 Win11 实体机验证）`**，详见 `docs/VERIFICATION_MATRIX.md`。

## [3.9.0] - 2026-12-28

英语一小三门、错题一题三变、高数 2D/生物酶动实验室与 10 套 3D 标本：在严格守住「6 项一级主导航零臃肿」与「Guard 8 首屏主入口 `<= 1.80 MiB`」双红线的前提下，补齐英语一 100 分全题型闭环（新增完形 10 篇 / 新题型 10 篇 / Part C 翻译 10 套 50 句），上线「错题 FSRS 遗忘复刷 + 一题三变举一反三通关」「4 源沉浸挖空带背 & 磨耳朵」「考场单题耗时热力图 + 3 套 2024/2025/2026 仿真套卷（全库扩至 511 精编题）」「高数 2D 纯 Canvas 动态画板」「南大生物米氏/双倒数酶动力学与 12 组矢量实验图谱排障」，并经 Blender 5.3 扩容至 10 套生物 3D 标本（+1 生态缸）与 7 条循环机理微动画，全库 8,248 条 KaTeX 表达式 0 错、Vitest 单测扩至 25 套件 198 用例。

### Added
- **考研英语一 30 分小三门实战舱（补齐英语一全 100 分题型闭环）(`src/data/eng1SmallThree.ts`, `src/components/curriculum/Eng1SmallThreeModal.tsx`, `src/components/curriculum/panels/ResourceVaultPanels.tsx`, `src/components/exam/panels/PracticeTabsPanel.tsx`, `src/__tests__/eng1SmallThree.test.ts`)**：
  - 独立懒加载分片 `arsenal-eng1-small3`（首屏零预加载）：内置 **10 篇完形填空（100 空，满分 10 分口径）**（文中点击 `[1]`–`[10]` 原地弹选 A/B/C/D、4 类真题考点标签与中文精析）、**10 篇新题型（50 空：4 篇 7 选 5 + 3 篇段落排序 + 3 篇小标题匹配）**（配「高亮指代线索词」与逻辑链精析）、**10 套 Part C 篇章英译汉（50 句）**（含上下文语境、采分关键词与译技点拨，内置纯函数 `evaluateTranslationAttempt` 给出 0–2 分离线采分估算）。
  - 在资料库长难句/作文模板顶栏及测评中心随堂练习页双入口按需打开，弹窗严格遵守 `1280×720` / `390×844` 零裁切、输入框快捷键隔离（`Space`/`?`/`1`/`s` 零误触）与 `ESC` 关闭。
- **错题 FSRS 遗忘复刷 +「一题三变 · 变式通关」& 4 源沉浸挖空带背磨耳朵 (`src/services/mistakeVariantEngine.ts`, `src/components/exam/MistakeVariantModal.tsx`, `src/components/exam/panels/MistakeBookPanel.tsx`, `src/components/flashcards/ClozeRecitationModal.tsx`, `src/components/flashcards/FlashcardView.tsx`, `src/store/slices/assessmentQuizSlice.ts`, `src/store/slices/studyContextTypes.ts`, `src/store/useStudyStore.tsx`, `src/__tests__/mistakeVariantCloze.test.ts`)**：
  - 错题本升级 FSRS 1/3/7/21 天遗忘调度（`computeNextMistakeSchedule`、`getDueMistakes`、`reviewMistakeFsrs`、`recordMistakeVariantPass`），新增「今日到期复刷错题」筛选条与单卡快评条。
  - 新增「一题三变」变式引擎与通关舱：数学二全部 12 讲支持 100% 离线参数化生成 3 道换系数/换边界精确变式（严格 KaTeX 0 算错），英语一 / 南大生物 / 政治优先调用外部 AI 并提供诚实离线同考点变式回退（带 `AiRuntimeAttribution`），变式达标解锁「真清零错题」。
  - 在闪卡页顶栏无缝挂载沉浸挖空带背与磨耳朵弹窗（`ClozeRecitationModal`）：覆盖南大生物核心卡、按需加载政治 5 大分析题框架、英语一 16 篇作文金句、数二核心公式结论 4 大背诵源，支持 `L1/L2/L3` 梯度遮挡（原子保护 `$...$` KaTeX 公式不被腰斩）、点击单独揭晓、Web Speech `0.85×/1.0×/1.25×` 磨耳朵连播（关窗自动取消朗读）与评分直写 FSRS。
- **考场单题耗时热力图体检报告 & 3 套高仿真四科综合套卷（2024/2025/2026 风格）(`src/services/examTimingAnalytics.ts`, `src/components/exam/ExamTimingReportCard.tsx`, `src/data/mockYearPapers.ts`, `src/components/exam/panels/ActiveQuizRunnerPanel.tsx`, `src/components/exam/FullMockExamModal.tsx`, `src/components/exam/panels/FullMockHubPanel.tsx`, `src/components/exam/ExamCenterView.tsx`, `src/__tests__/examTimingPapers.test.ts`)**：
  - 随堂测与全真模考双考场接入毫秒级单题停留计时（切换页面自动停表防虚高），交卷自动输出 `ExamTimingReportCard`：按 6 题型基准展示单题耗时热力条、分题型均时对比、Top-3「超时黑洞题」警示与提速配速建议（0 `NaN`）。
  - 独立懒加载分片 `arsenal-mock-papers`（首屏零预加载）：新增 **2024 稳扎基础卷 / 2025 压轴综合卷 / 2026 交叉创新卷** 共 **36 道原创四科高仿真题**（全库审计总量由 475 扩至 **511 题**），在模考中心支持四科综合或单科专场一键闭卷开考。
- **高数 2D 动态交互画板 & 南大生物实验图谱与酶动力学判读台 (`src/components/lab3d/Math2dInteractiveLab.tsx`, `src/data/bioAssayKineticsData.ts`, `src/components/curriculum/BioAssayKineticsLab.tsx`, `src/components/curriculum/CurriculumView.tsx`, `src/__tests__/math2dBioAssay.test.ts`)**：
  - `Math2dInteractiveLab`（纯 HiDPI HTML5 Canvas，零 WebGL 依赖、核显秒开，双主题自适应）：内置泰勒多项式逐阶逼近与拉格朗日余项误差、一阶微分方程斜率场与点击画布 RK4 特解（含 Logistic 生物种群增长方程）、定积分黎曼和与变限积分面积扫掠，支持一键存数二 FSRS 闪卡。
  - `BioAssayKineticsLab`：板块 A 为响应式 SVG 米氏方程双曲线 + Lineweaver-Burk 双倒数 4 模式（无抑制 / 竞争性 / 非竞争性 / 反竞争性）滑块联动实验室并支持一键存生物闪卡；板块 B 内置 **12 组纯程序化科学矢量 SVG 实验图谱故障判读题**（4 Western Blot + 3 PCR 琼脂糖电泳 + 2 ChIP-qPCR/双荧光素酶 + 3 流式 FACS），配即时判分、南大实验排障三步法与 FSRS 存卡。
- **Blender 5.3 新增 3 套南大生物 3D 标本（7 → 10 套）& 4 条超轻 VP9 循环机理微动画（3 → 7 条）(`scripts/blender/generate_bio_models_v39.py`, `scripts/media/generate_mechanism_videos_v39.py`, `public/assets/3d/{crispr_cas9,chloroplast_ps,rna_pol2}.glb`, `public/assets/media/{dna-replication-fork,pcr-amplification,shell-vs-disk-volume,matrix-eigen-deform}.webm`, `src/data/lab3dData.ts`, `src/components/lab3d/Bio3dAnatomyLab.tsx`, `scripts/test-v30.mjs`)**：
  - 严格沿用 Botanical Precision 哑光配色与单文件 `<= 250 KB` 标准新增 `crispr_cas9.glb`（129.7 KB）、`chloroplast_ps.glb`（168.2 KB，农学跨考桥梁）与 `rna_pol2.glb`（104.1 KB），生物 3D 解剖台扩至 **10 套标本 / 45 处考点热点**（含 3D 生态缸共 11 个 `.glb`），补齐 Three.js 离线兜底几何体。
  - 新增 4 条 6s/30fps/640×360 静音 VP9 循环机理微动画（均 `<= 221 KB`）：DNA 复制叉（`node-bio-6`）、PCR 指数扩增（`node-bio-10`）、旋转体柱壳 vs 圆盘法（`node-m2-9`）、矩阵特征向量伸缩（`node-m2-12`），知识树内嵌机理微动画增至 **7 条**。

### Changed
- **全仓版本同步、题库刚性审计扩展与工程文档全量对齐 (`package.json`, `package-lock.json`, `browser-extension/manifest.json`, `src/services/updateChecker.ts`, `public/sw.js`, `scripts/audit-question-bank.mjs`, `src/components/guide/QuickstartGuideModal.tsx`, `landing.html`, `AGENTS.md`, `README.md`, `docs/QUESTION_BANK_AUDIT.md`, `docs/VERIFICATION_MATRIX.md`)**：
  - 统一升级版本号至 `3.9.0`，更新 `SESSION_CACHE_KEY` 为 `qh_github_latest_release_cache_v39`、PWA Service Worker 缓存桶升级为 `qinghe-study-os-cache-v3.9.0`（0 内网源、0 隐私路径、0 Emoji）。
  - 扩展 `scripts/audit-question-bank.mjs` 纳入 `mockYearPapers.ts`（36 题，总题库达 **511 题**）、`eng1SmallThree.ts`（200 空/句）与 `bioAssayKineticsData.ts`（4 酶抑制模式 + 12 实验图谱）的严格 KaTeX `throwOnError: true`、纯 `.latex`（288 条）与零裸露 `**` 审计（总计 **8,248 条 KaTeX 表达式 0 错**）。
  - 升级《新手引导与上手手册》（补充 6 张 `v3.9.0` 实战导览卡）、`landing.html`、`AGENTS.md`、`README.md`、`docs/QUESTION_BANK_AUDIT.md` 与 `docs/VERIFICATION_MATRIX.md`（继续严格区分本机已实测项与 Windows 11 实体机待核验项）。

## [3.8.0] - 2026-12-28

从第一周计划到断学后继续复习：打开首页就能看到今天先学什么、需要多长时间。第一次学习后可以导入自己的资料，也可以直接用已有课程。

### 每天学习
- 在「新手引导」里继续第一周计划。先看七天安排，再确认每天能用的时间。暂停后可以回来继续。
- 针对最近错题和薄弱知识点安排复习，几天没学也能分天处理积压任务。重排前可预览，已完成的学习记录会保留。
- 换一组练习前可继续未交卷的答卷。全真模考中断后可恢复题号、答案、图片和标记。

### 备份和周报
- JSON 导出和云同步不再携带设备凭据。导入旧档时保留本机的服务设置。换设备后需要重新配置自己的服务。
- 哥哥周报默认关闭。可先预览最近七天的进度和困难，自己决定是否复制分享，不自动发送。

### 升级
请先在「设置」导出学习档案，旧版导出的文件可能包含密钥，请妥善保管。网页版与桌面版分开保存进度。桌面文件未签名，请核对下方校验清单。

## [3.7.0] - 2026-12-27

第一次学习有引导，背词和做题都能看到进度：打开青禾，点「开始新手引导」，跟着翻一张闪卡、做三道英语题，再查看自己的学习记录。无需先配置 AI。

### 新增
- 新用户可直接开始第一课。老用户从首页或侧栏「新手引导」进入，不用重置档案。关掉引导后可重新体验。
- 首页专注计时旁增加「结束专注」。切换到新页面时从顶部开始，避免漏看题目和说明。

### 修复
- 当天重新打开时接着背词，忘记的词优先重练。同一天重复评分只计一张，翻面前隐藏答案。
- 退出未交卷练习前提醒确认。改对最后一道错题后不再补入无关题目。答题用时按实际记录，区分本地评分和在线服务。
- 加强正式档案的保存、导入校验和故障恢复，修复离线加载、任务排期和部分题型评分问题。

### 升级提示
- 建议先在「设置」导出正式档案备份，再使用原来的浏览器或安装对应桌面版。网页版和桌面版各自保存进度。

## [3.6.0] - 2026-12-27

首屏主包瘦身 71%、A4 数二/英一口袋打印册与 8 大永久防回归门禁：在严格守住「6 项一级主导航零臃肿」的前提下，完成全站 **5 大次级路由 + 17+ 重型弹窗/3D 实验室 + 7 大无循环 Vendor 精细按需拆包**，将首屏主入口 `index-*.js` 从 ~5.2 MB 压降至 **1.44 MiB（1,508.59 kB，直降约 71%）** 并以 **Guard 8（`<= 1.80 MiB` 硬预算）** 永久锁死；上线纯离线 **A4 双栏数二 116 公式与反例口袋打印册** 与 **A4 英一 82 长难句 + 16 篇五档范文口袋打印册**（全量离线 KaTeX MathML 矢量公式零 CDN）；补齐 Chrome/Edge MV3 伴侣扩展与双口袋打印册自动化单测（全仓扩至 **15 套件 / 104 用例**），升级离线 PWA Service Worker 缓存全部懒加载分片（`qinghe-study-os-cache-v3.6.0`），并将全站逐按钮魔鬼 Playwright E2E 扩充至 **240 项检查 / 236 真实按钮交互**（覆盖 5 大懒加载路由零白屏与 chunk `HTTP 200` 实测、三处 A4 口袋打印册 `.html` 真实下载验证）。

### Added
- **A4 双栏数二 / 英一口袋打印册纯离线导出 (`src/services/exportService.ts`, `src/components/curriculum/panels/ResourceVaultPanels.tsx`, `src/__tests__/exportHandbooks.test.ts`)**：
  - 新增 `exportMath2FormulaHandbookHtml` / `downloadMath2FormulaHandbook`：一键生成 A4 纵向双栏防跨页断卡打印 HTML，完整收录 **116 条数学二核心公式与高频反例**（含按章节统计目录、离线 KaTeX MathML 矢量公式零外部字体/CDN、醒目红框避坑提示与一键 `window.print()` 打印工具条），0 `NaN`、0 裸露 `**`、0 Emoji。
  - 新增 `exportEng1PocketHandbookHtml` / `downloadEng1PocketHandbook`：一键生成 A4 纵向打印 HTML，整合 **82 句英语一高难长难句**（主干提炼、从句拆解、精准译文与采分点）与 **16 篇五档高分作文模板**（Part A 8 篇应用文 + Part B 8 篇图画图表大作文框架、功能句与范文），在「课程与资料库」公式宝典、长难句精析与作文模板三处顶栏无缝挂载打印导出按钮。
- **永久防回归门禁升级至 8 大红线：新增 Guard 8 首屏主包体积预算 (`scripts/test-regression-guards.mjs`)**：
  - 强制阻断主入口 `dist-web/assets/index-*.js > 1,887,436 B`（`1.80 MiB`）的任何体积膨胀回归，同时校验 `vite.config.ts` 全部 **7 大 Vendor 分片**（`vendor-three`、`vendor-react`、`vendor-recharts`、`vendor-katex`、`vendor-pdfjs`、`vendor-motion`、`vendor-icons`）与 **6 套军火库分片** 完整无缺，且 `dist-web/index.html` 严格零预加载 `vendor-three-*` 与 `arsenal-*`。
- **MV3 伴侣扩展自动化单测、双口袋打印册单测与 240 项全站逐按钮 E2E 扩容 (`src/__tests__/browserExtension.test.ts`, `src/__tests__/exportHandbooks.test.ts`, `tests/e2e/button-audit.spec.mjs`, `docs/BUTTON_AUDIT_REPORT.md`)**：
  - 新增 `browserExtension.test.ts`：全面校验 Chrome/Edge MV3 扩展清单声明文件存在性、版本号与 `package.json` 严格同步、最小权限集合（拒绝 `cookies`/`history`/`webRequest`/`<all_urls>` 等侵入权限）、零外部遥测域名、PNG 图标魔数与脚本语法检查。
  - 新增 `exportHandbooks.test.ts`：全量验证 116 条数二公式 MathML 矢量渲染、82 句英一长难句与 16 篇范文完整输出、空数据边界与零 CDN/零 Emoji/零 `NaN` 卫生契约；全仓 Vitest 单测扩至 **15 套件 / 104 用例**。
  - 全站 Playwright 逐按钮魔鬼自测扩充至 **240 项检查（236 真实按钮交互）**：新增 **5 大懒加载次级路由零白屏与懒加载 JS chunk `HTTP 200` 实测断言**，以及资料库公式、长难句与作文模板三处 A4 口袋打印册真实 `.html` 下载事件校验。

### Changed
- **全站路由 / 重型弹窗 / 7 大 Vendor 精细按需懒加载拆包（首屏主包体积直降 ~71%）(`vite.config.ts`, `src/App.tsx`, `src/components/common/ViewFallback.tsx`, `src/components/layout/AppShell.tsx`, `src/components/dashboard/DashboardView.tsx`, `src/components/curriculum/CurriculumView.tsx`, `src/components/exam/ExamCenterView.tsx`, `src/components/analytics/AnalyticsView.tsx`, `src/components/flashcards/FlashcardView.tsx`, `public/sw.js`)**：
  - `DashboardView` 保持首屏同步直出，`CurriculumView`、`FlashcardView`、`ExamCenterView`、`AnalyticsView`、`SettingsView` 5 大次级路由与 17+ 重型弹窗/实验室全面升级为 `React.lazy` 按需加载，并统一采用纯 CSS Token 零依赖双主题 `ViewFallback`（草本浅色 / 深林夜间零白屏闪烁）。
  - `vite.config.ts` 新增无循环 7 大 Vendor 精细拆包（`vendor-react`、`vendor-katex`、`vendor-recharts`、`vendor-pdfjs`、`vendor-motion`、`vendor-icons`、`vendor-three`），首屏主入口 `index-*.js` 由 ~5.2 MB 压降至 **1.44 MiB（1,508.59 kB，gzip 514.26 kB）**。
  - 升级 `public/sw.js` 缓存桶至 `qinghe-study-os-cache-v3.6.0`，支持对懒加载 `/assets/*.js` 静态分片执行 Cache-First 离线缓存并在发版后自动清理旧桶。
- **全仓版本同步与文档体系对齐 (`package.json`, `package-lock.json`, `browser-extension/manifest.json`, `src/services/updateChecker.ts`, `landing.html`, `src/components/guide/QuickstartGuideModal.tsx`, `AGENTS.md`, `README.md`, `docs/VERIFICATION_MATRIX.md`, `docs/BUTTON_AUDIT_REPORT.md`)**：
  - 统一同步版本号至 `3.6.0`（0 内网源、0 隐私路径、0 Emoji），同步 `SESSION_CACHE_KEY` 为 `qh_github_latest_release_cache_v36`；在 `AGENTS.md` 固化 Guard 8 体积预算红线与拆包架构，同步更新《3 分钟上手手册》、`landing.html`、`README.md`、逐按钮审计报告与诚实验证矩阵。

## [3.5.0] - 2026-12-27

英语一作文精批、整卷智能拆卷、周报长图与 357 天满载稳态：在严格保持「零新增侧边栏一级菜单（6 项主导航精简克制）」的前提下，全新上线「考研英语一 30 分作文限时精批与逐句升格工作台 + 16 篇五档高分模板」、「整套真题 PDF/文本智能拆卷与一键组套开考」、「本周备考战报高颜值长图 PNG 本地导出（零水印发微信复盘）」，将基础资料库扩充至 **116 条数二公式与反例**（+60）及 **82 句英一高难长难句**（+50）并上线大列表轻量化分页，完成 **真实 `BrowserBridgeManager` 回环协议单测**、**357 天满载性能与混沌韧性压测（13 套件 96 用例单测）** 及 **全站 225+ 按钮魔鬼 Playwright 回归验收**，同时已将 **`2e8a830` 主题切换与页面关闭（`pagehide`/`beforeunload`）瞬时落盘持久化热修正式打入 `v3.5.0` Windows 11 与 macOS 双端桌面安装包**。

### Added
- **考研英语一 30 分作文限时精批与逐句升格工作台 + 8 篇新增五档范文模板（8 → 16 篇）(`src/data/eng1EssaysExtra.ts`, `src/data/english1Bank.ts`, `src/services/ai/essayGrader.ts`, `src/services/essayArchive.ts`, `src/components/curriculum/EssayWritingStudioModal.tsx`, `src/components/curriculum/CurriculumView.tsx`, `src/components/exam/ExamCenterView.tsx`, `src/components/exam/panels/PracticeTabsPanel.tsx`, `src/__tests__/essayGrader.test.ts`)**：
  - 新增 8 篇五档高分作文模板（与基础 8 篇合为 **16 篇**）：Part A 4 篇（`essay-a-5..8`：学术讲座/志愿招募告示 Notice、跨学科例会纪要 Minutes、国际生命科学论坛邀请函 Invitation、实验日程冲突道歉说明信 Apology）+ Part B 4 篇（`essay-b-5..8`：2024 图画+图表城市公园热、2025 柱状折线高校跨学科科研、2026 多维对比表格 AI 科研效率与批判性思维、经典哲理双图急功近利 vs 长期深耕），全部落于理想词数带（Part A 80–120 词 / Part B 160–200 词），0 裸露 `**`、0 Emoji。
  - 新增 `analyzeEnglishEssay` 实时诊断引擎：提供精确英文词数统计、红绿词数标尺（`under` / `ideal` / `over`）、句均词数、学术衔接词与高阶句式命中统计，以及常见拼写错误与中式表达（Chinglish，如 `more and more`、`open the light`、`learn knowledge`、`in my opinion I think`、`recieve/definately/enviroment/goverment` 等）即时提示。
  - 新增 `gradeEnglishEssayStream` 精批引擎：支持 Gemini API / 本机 Gemini CLI / OpenAI 兼容真流式精批；未配外网 AI 或失败时自动平滑降级为高质量离线规则精批并严格标注 `AiRuntimeAttribution`（绝不伪造外部 AI），输出 1–5 档四维评分（内容切题 / 语法结构 / 词汇多样 / 篇章衔接）、Part A 10 分 / Part B 20 分折算、逐句升格对照卡（原句 → 升格 → 评分要点）与一键可复制五档升格范文。
  - 新增 `essayArchive.ts`（`qh_essay_practice_archive_v1`，保留最近 30 篇、内置 `QuotaExceededError` 自动裁剪与损坏 JSON 自愈）；弹窗支持 Part A 15m / Part B 35m 倒计时、16 套母题与示例草稿载入、输入区快捷键隔离与 `ESC` 关闭，并无缝挂载于「课程与资料库 → 作文模板」与「测评与错题」双入口（零新增侧边栏一级菜单）。
- **整套真题 PDF / 文本智能拆卷 → 一键组套开考 (`src/services/questionBankImport.ts`, `src/components/exam/QuestionBankManagerModal.tsx`, `src/store/slices/assessmentQuizSlice.ts`, `src/store/slices/studyContextTypes.ts`, `src/store/useStudyStore.tsx`, `src/__tests__/paperSplitter.test.ts`)**：
  - 新增中英文考研整卷智能解析器 `parseWholeExamPaper` 与仿真示例整卷 `SAMPLE_WHOLE_EXAM_PAPER`（6 题覆盖数二/南大生物/英语一）：自动过滤 PDF 分页噪音，精准识别大题分节、多样式题号（保留解答题内 `(1)/(2)` 子问不误拆）、数学公式感知的同行/换行/粘连选项切分、题后与卷尾集中式答案解析回填、题型自动判定（`single`/`multi`/`fill`/`short_answer`）、实时 KaTeX 校验及库内/卷内去重。
  - 新增 `startCustomPaperQuiz` 状态动作并在 `QuestionBankManagerModal` 新增第 4 个 Tab **「整套真题智能拆卷」**：支持直接粘贴整卷或上传本地 `.pdf` / `.txt` / `.md`（复用仓库已有 `pdfjs-dist`，零新增依赖），支持逐题 KaTeX 预览微调、剔除恢复、「仅入库」或点击主按钮 **「一键导入套卷并立刻开考」** 自动关闭弹窗直达活跃考场答题。
- **本周备考战报高颜值长图 PNG 本地导出（微信复盘零水印）(`src/services/reportCardCanvas.ts`, `src/components/analytics/WeeklyReportModal.tsx`, `src/components/analytics/AnalyticsView.tsx`, `src/components/dashboard/DashboardView.tsx`, `src/__tests__/reportCardCanvas.test.ts`)**：
  - 新增 `computeWeeklyReportMetrics` 与纯前端 2× HiDPI HTML5 Canvas 绘制管线 `renderWeeklyReportToCanvas`（逻辑 `540×920` → 实出 **`1080×1840`** 超清 PNG，零水印、零 Emoji、零 AI 紫光）：支持 **草本浅色（`#F7F9F7` + `#1B7F5C`）** 与 **深林夜间（`#0D1512` + `#2EA87B`）** 双主题实时预览，一图呈现青禾叶标头、`第 W_k 周 / 51` 里程碑倒计时、3 大核心指标卡、四科掌握度条形图、自定义矢量拟南芥/水稻标本成长卡及 6 分支数据驱动「下周 Top-1 高 ROI 提分处方」（正式零记录新档严格 0 `NaN`）。
  - 在「今日督学」顶栏与「学情档案」顶栏无缝挂载双入口，提供「下载高颜值长图 PNG」与「复制图片到剪贴板（发微信）」（优雅处理浏览器剪贴板受限回退）。
- **数二 116 公式/反例宝典（+60）、英一 82 长难句（+50）与满载大列表轻量化分页 (`src/data/math2FormulasExtra.ts`, `src/data/eng1SentencesExtra.ts`, `src/data/math2Bank.ts`, `src/data/english1Bank.ts`, `src/components/curriculum/panels/ResourceVaultPanels.tsx`, `src/components/exam/panels/MistakeBookPanel.tsx`, `scripts/audit-question-bank.mjs`, `scripts/test-p0-migration.mjs`, `src/__tests__/storage-migration.test.ts`)**：
  - 数学二公式宝典由 56 条扩充至 **116 条**（新增 60 条洛必达振荡失效、间断点模板、可导/连续/偏导/可微反例链、多元极值 $AC-B^2=0$、反常积分双标尺与跨奇点反例、Wallis 拓展、变限积分含参脱壳、微分方程重根共振陷阱、秩 1 矩阵 $A=\alpha\beta^T$、伴随/分块/约当块/正定合同辨析），全部纯 `.latex` 字段经 `npm run audit:bank` 严格 `throwOnError: true` 零报错验证（全库 **279 条纯 `.latex` + 7,714 条 KaTeX 表达式 0 错**）。
  - 英语一长难句由 32 句扩充至 **82 句**（新增 50 句覆盖科技/AI、生命科学、法律治理、经济商业、文化传媒、教育认知六大高频真题母题，100% 去重、0 裸露 `**`）。
  - 为 116 条公式宝典、82 句长难句与 300+ 满载错题本上线 **18 条/页轻量化分页**（「加载更多 / 展开全部 / 收起」），显著降低满载期 DOM 节点渲染压力。
- **真实回环协议单测、357 天满载性能与混沌韧性压测、`test:v35` 与 225+ 按钮魔鬼 E2E (`src/__tests__/browserBridge.test.ts`, `src/__tests__/fullLoadPerf.test.ts`, `tests/e2e/button-audit.spec.mjs`, `scripts/test-v35.mjs`, `docs/BUTTON_AUDIT_REPORT.md`, `.github/workflows/ci-quality.yml`)**：
  - 新增 `browserBridge.test.ts`：实例化真实 `BrowserBridgeManager`（`127.0.0.1:0`），端到端实测 OS 级 `127.0.0.1` 独占绑定、端口占用回退、非法 Origin `403`、`timingSafeEqual` 令牌鉴权 `401`、伪造图片魔数/MIME 伪造/`javascript:` URL `400`、超 8 MB（Content-Length 与 chunked 双路径）`413`、B 站 `?t=742` 截图 `200` 回调、`regenerateToken()` 旧令牌即时失效与 `stop()` 端口干净回收。
  - 新增 `fullLoadPerf.test.ts`：构造 ~3.9 MB 真实 357 天满载档案（357 天连续热力图 + 2,000 张 FSRS 闪卡 + 300 道四科错题 + 30 份全真模考 + 全部 6 套军火库 + 120 切片双语 RAG），全面验证 IndexedDB 读写与 7 天快照轮转、JSON 导出/归一化、FSRS 调度、Mistake DNA、500 分雷达、51 周里程碑与 BM25 RAG 全部在毫秒级稳态完成且混沌故障注入 100% 自愈 0 `NaN`。
  - 全仓 Vitest 单元测试扩展至 **13 套件 / 96 用例**，Playwright 全站逐按钮魔鬼 E2E 扩充至 **225+ 项检查 / 220+ 真实按钮交互**（含严格 6 项一级侧边栏导航断言、输入区 `Space`/`?`/`1`/`s` 键盘隔离与全弹窗 `1280×720` 矮屏零裁切），并接入 `npm run test:v35` 至 CI 质量门禁。

### Changed
- **全仓版本同步与文档体系升级 (`package.json`, `package-lock.json`, `browser-extension/manifest.json`, `src/services/updateChecker.ts`, `public/sw.js`, `src/components/guide/QuickstartGuideModal.tsx`, `landing.html`, `AGENTS.md`, `README.md`, `docs/QUESTION_BANK_AUDIT.md`, `docs/VERIFICATION_MATRIX.md`)**：
  - 统一升级版本号至 `3.5.0`，同步更新 `SESSION_CACHE_KEY`（`qh_github_latest_release_cache_v35`）与离线 Service Worker 缓存桶（`qinghe-study-os-cache-v3.5.0`）。
  - 升级《3 分钟上手手册》新增 4 张 `v3.5.0` 实战导览卡，升级 `landing.html` 至 `v3.5.0` 全景量化指标，并在 `AGENTS.md` 固化「零新增侧边栏一级菜单」架构约束与 13 套件 96 用例单测概况，同步更新题库全量审计报告与 357 天满载性能/Win11 诚实验证矩阵。

### Fixed
- **主题切换与页面关闭瞬时落盘持久化热修正式打入 `v3.5.0` 双端桌面安装包（commit `2e8a830`）**：
  - 将此前紧急提交的 `2e8a830` 持久化热修完整纳入 `v3.5.0` Windows 11 与 macOS 正式桌面安装包及 Web/PWA 构建：在浅色/深林主题切换及窗口 `pagehide` / `beforeunload` 退出瞬间立即同步刷新待写防抖保存队列，彻底消除切换主题后立刻关闭或刷新窗口偶发的主题/状态回退问题。

## [3.4.0] - 2026-12-27

终极全栈封顶、本机 Gemini CLI 一键配置、3D 线代/生物扩容与全按钮验收：全面落地桌面端「本机 Gemini CLI 全平台防丢 PATH + 3 步一键智能配置向导 + 混合识图路由」（省钱推荐 · Google 账号免费高额度、免 Key 零账单），扩容数学二 3D 实验室至 5 大实时场景（新增线性代数矩阵变换/特征向量与多元全微分切平面/梯度方向导数），通过 Blender 5.3.0 新增 3 套南大生物 3D 哑光标本（80S 核糖体、GPCR、核小体，全系 7 套生物标本），上线「数学二每日 10 分钟计算手速道场」（1,000 组随机种子 6,000 题零误差验算）、第 6 套懒加载军火库「考研政治 150 易混多选陷阱库 + 5 大分析题万能框架」（全库达 475 精编题）与「357 天 · 51 周备考里程碑周历」，并完成全站 **180+ 真实按钮魔鬼 Playwright 回归验收**、**7 大永久防回归红线门禁**与《3 分钟上手手册》/ `landing.html` / 工程文档全量对齐。

### Added
- **本机 Gemini CLI 全平台防丢 PATH、3 步一键智能配置向导与混合识图路由 (`electron/geminiCliSetup.ts`, `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/services/desktopBridge.ts`, `src/services/ai/providers.ts`, `src/services/ai/geminiModels.ts`, `src/components/settings/tabs/AiEngineTab.tsx`, `src/__tests__/geminiCliSetup.test.ts`)**：
  - 新增纯函数 `buildAugmentedPath` 彻底根治 macOS GUI 双击 `.app` 与 Windows 11 桌面环境找不到 `gemini` / `npm` / `node` 的痛点：macOS 自动合并 Homebrew、`/usr/local/bin`、`~/.local/bin`、`~/.npm-global/bin`、Volta/Bun/fnm、按版本倒序扫描的 `~/.nvm/versions/node/*/bin` 与 2 秒超时 `zsh -lc` 登录 PATH；Win11 自动合并 `%APPDATA%\npm`、`%LOCALAPPDATA%\Programs\nodejs`、`C:\Program Files\nodejs`、`%NVM_SYMLINK%`、NVM/fnm/Volta/Scoop 路径并安全处理含空格可执行路径。
  - 新增 3 个安全受限 IPC：`ai:inspect-gemini-cli`（仅通过 `fs.stat` 探测 `~/.gemini/` 凭据文件或环境变量存在性，**绝不读取或回传任何 Token/Key 明文**）、`ai:install-gemini-cli`（严格白名单仅允许已探测 `npm` 执行 `['install', '-g', '@google/gemini-cli']`，带并发锁、180s 超时、脱敏日志截断与自动复检）、`ai:launch-gemini-cli-login`（跨平台安全唤起 Terminal / PowerShell 完成 Google OAuth 登录）。
  - 升级 `runGeminiCliBridge` 支持 `-m <model>` 模型传参及演草纸/拍题图片安全临时落盘（`os.tmpdir()/qinghe-cli-snap-<uuid>.png` 并在 `finally` 块强制 `unlink` 清理）；`providers.ts` 新增 `geminiCliHybridImageViaApi` 开关（「文字走免费本机 CLI · 拍照识图优先走已配 Gemini API」）。
  - 设置页 AI 引擎 Tab 标注双推荐标签（「本机 Gemini CLI」标 **`省钱推荐`**，「Gemini API」标 **`极速/识图`**），切入 CLI 自动静默体检并展示 3 盏状态灯（Node.js / `@google/gemini-cli` 一键安装 / Google 账号一键登录）与可折叠「高级选项」；新增 15 项 Vitest 单测覆盖全路径与安全边界。
- **数学二 3D 实验室扩容 2 大实时场景 & 每日 10 分钟计算手速道场 (`src/data/math3dExtraData.ts`, `src/components/lab3d/Math3dLab.tsx`, `src/services/calcDrillEngine.ts`, `src/components/exam/CalcSpeedDrillModal.tsx`, `src/components/exam/ExamCenterView.tsx`, `src/components/exam/panels/PracticeTabsPanel.tsx`, `src/__tests__/calcDrillEngine.test.ts`)**：
  - `Math3dLab` 在单共享电源安全 WebGL 视口下扩容至 **5 套数二实时 3D 实验**：新增 **场景 4「线性代数 3D 矩阵变换、特征向量共线伸缩与二次型主轴正交化」**（对角正定 / 旋转对称二次型 / 剪切变换预设、$\lambda_1,\lambda_2,\lambda_3$ 与球面→椭球面插值 $t\in[0,1]$、特征轴 $0^\circ$ 共线伸缩对比非特征测试矢量偏转角）及 **场景 5「多元函数全微分切平面与梯度方向导数」**（椭圆抛物面 / 鞍面 / 波浪曲面、切点 $(x_0, y_0)$、方向角 $\theta\in[0^\circ,360^\circ]$、一键对齐梯度/等高线切向与实时方向导数 KaTeX 读数），完整支持 2D 省电解析卡。
  - 新增 **「数学二每日 10 分钟计算手速道场」**（`calcDrillEngine.ts` + `CalcSpeedDrillModal.tsx`）：基于确定性 `mulberry32` 种子与精确有理数运算覆盖 6 大数二计算基本功（重要极限与洛必达 / 复合与乘积求导 / 定与不定积分系数 / 2×2 与 3×3 行列式 / 2×2 伴随矩阵求逆 / 2×2 特征值，共 19 种子模板），内置 10 分钟倒计时、连击 Combo、快速符号键盘、可折叠演草纸画板、KaTeX 逐步解析、一键「加入错题本」与结课成绩单。
  - 新增 `calcDrillEngine.test.ts` 遍历 **1,000 组随机种子 × 6 类题型（共 6,000 题）**，经独立数值/代数验算器（Richardson 外推、中心差分、200 段 Simpson、拉普拉斯行列式、Gauss-Jordan 逆矩阵与特征方程求根）确认 **0 算错、0 KaTeX 报错、0 裸露 `**`**。
- **Blender 5.3.0 新增 3 套南大高频生物 3D 哑光标本 (`scripts/blender/generate_bio_models_v34.py`, `public/assets/3d/ribosome_80s.glb`, `public/assets/3d/gpcr_complex.glb`, `public/assets/3d/nucleosome.glb`, `src/data/lab3dData.ts`, `src/components/lab3d/Bio3dAnatomyLab.tsx`, `scripts/test-v30.mjs`)**：
  - 严格沿用 Botanical Precision 哑光实验室配色与单体 ≤ 250 KB 轻量化标准，新增 3 套带标准命名子网格的 `.glb` 模型：`ribosome_80s.glb`（129.4 KB，60S/40S 亚基、mRNA、A/P/E 位 tRNA 与延伸肽链）、`gpcr_complex.glb`（211.5 KB，脂双层剖面、7 次跨膜 α-螺旋束、配体口袋、Gα 与 Gβγ 二聚体）、`nucleosome.glb`（168.4 KB，组蛋白八聚体核心、1.65 圈 147 bp 左手超螺旋 DNA、H1 连接组蛋白与表观修饰尾链）。
  - 生物 3D 解剖台扩容至 **7 套完整南大生物标本**（连同 3D 生态缸共 8 个 `.glb`），补齐 3 套新标本 14 处高频考点热点、KaTeX 反应式、一键存 FSRS 生物闪卡与 Three.js 离线兜底几何体。
- **第 6 套懒加载军火库「考研政治 150 易混多选陷阱库 + 5 大分析题万能框架」与「357 天 · 51 周备考里程碑周历」(`src/data/arsenal/politicsTraps150.ts`, `src/data/arsenal/index.ts`, `vite.config.ts`, `src/store/slices/vaultRagArsenalSlice.ts`, `src/components/curriculum/ArsenalManagerModal.tsx`, `scripts/audit-question-bank.mjs`, `src/components/analytics/MilestoneCalendarCard.tsx`, `src/components/analytics/AnalyticsView.tsx`, `src/components/dashboard/DashboardView.tsx`)**：
  - 新增独立懒加载 chunk `arsenal-politics-traps`（主入口零预加载）：包含 **150 道严格去重考研政治全多选陷阱题**（马原 35 / 新思想 45 / 史纲 35 / 思修 20 / 时政 15，精确分布于 `node-pol-1`–`node-pol-8`，每题含【陷阱剖析】拆解偷换定语坑，0 裸露 `**`、0 反引号），全库经 `npm run audit:bank` 验真达 **475 精编题 + 7,263 处 KaTeX 0 报错**；配套第 34–38 题 **5 大分析题万能答题框架**，支持在军火库弹窗内按需展开切换与一键复制。
  - 新增 **「357 天 · 51 周备考里程碑周历」**：按目标初试日（默认 `2027-12-18`）拆分为基础夯实（W1–W18）/ 强化突破（W19–W34）/ 真题刷透（W35–W45）/ 冲刺押题（W46–W51）四阶段，结合真实专注时长与已掌握节点动态评估「超前 / 正常 / 滞后」（零记录新档严格显示 `0%` 引导与 0 `NaN`），提供阶段筛选、逐周四科任务与偏差建议，并在首页仪表盘挂载紧凑摘要条直达学情页。
- **全站 180+ 真实按钮终极魔鬼 E2E 回归套件、`test:v34` 与结构化验收报告 (`tests/e2e/button-audit.spec.mjs`, `scripts/test-v34.mjs`, `docs/BUTTON_AUDIT_REPORT.md`, `.github/workflows/ci-quality.yml`)**：
  - 将全站 Playwright 按钮魔鬼验收全面覆盖至 `v3.4.0` 全部新增模块（Gemini CLI 向导、数二 3D 场景 4/5、生物 3D 核糖体/GPCR/核小体、10 分钟计算道场、6 大军火库与 5 分析框架、51 周里程碑周历），新增 `npm run test:v34` 并接入 `.github/workflows/ci-quality.yml`，沉淀逐模块验收报告 `docs/BUTTON_AUDIT_REPORT.md`。

### Changed
- **全仓版本对齐、《3 分钟上手手册》升级、`landing.html` 与工程文档全量同步 (`package.json`, `package-lock.json`, `browser-extension/manifest.json`, `src/services/updateChecker.ts`, `public/sw.js`, `src/components/guide/QuickstartGuideModal.tsx`, `landing.html`, `AGENTS.md`, `README.md`, `docs/QUESTION_BANK_AUDIT.md`, `docs/VERIFICATION_MATRIX.md`)**：
  - 统一升级版本至 `3.4.0`，同步 `SESSION_CACHE_KEY` 为 `qh_github_latest_release_cache_v34`、Service Worker 缓存桶升级为 `qinghe-study-os-cache-v3.4.0` 触发发版自动刷新缓存。
  - 升级《3 分钟上手手册》在 AI 配置导览中**优先推荐学生使用「本机 Gemini CLI 一键智能配置（省钱推荐 · Google 账号免费高额度、免 Key 零账单）」**，并补齐 `v3.3.0` / `v3.4.0` 全部核心功能实战卡片。
  - 更新 `landing.html` 至 `v3.4.0` 全部量化规格，并在 `AGENTS.md` 固化「历史问题 → 永久防回归门禁（7 大红线）」映射表与发版必跑硬规范；同步更新 `docs/QUESTION_BANK_AUDIT.md`（475 题 + 政治 150 陷阱 + 5 框架 + 1,000 种子计算道场验算）与 `docs/VERIFICATION_MATRIX.md`（明确区分 macOS 本机已验项与 Windows 11 实体机待核验项）。

## [3.3.0] - 2026-12-27

稳态大容量存储、离线 PWA、手机双向背词与全站逐按钮魔鬼验收：升级原生 IndexedDB 大容量引擎彻底根治 Web 5MB 存储溢出、落地真正可离线安装的 PWA（`sw.js` + 手机端 6 路由底栏导航）、升级局域网手机伴侣双向 FSRS 闪卡实时同步、完成 Win11 `1280×720` 矮屏与手机 `390×844` 全站 16+ 页面/弹窗响应式大扫雷，并将 **156 项真实按钮逐一点击的 Playwright 魔鬼回归测试 + 7 大永久防回归门禁 + 自动化中文 Release Notes 生成器** 正式接入 GitHub Actions CI。

### Added
- **原生 IndexedDB 大容量本地引擎 (`src/services/idbStorage.ts`, `src/services/storage.ts`, `src/store/slices/profileBackupSlice.ts`, `src/__tests__/storageIdb.test.ts`)**：
  - Web 端接入原生 IndexedDB（`qinghe_study_os_idb_v1`，含 `state` 与 `backups` 双库），支持 >6MB 全量军火库（1,200 词 + 500 生物卡 + 20 篇外刊精读 + 演草纸图）与 Web 端 **7 天滚动每日快照** 持久化，无损自动迁移旧 `localStorage` v3/v4 存档，保留极轻主题指针避免首屏闪烁，并优雅免疫 `QuotaExceededError` 与无痕模式回退。
- **真正可离线安装的 PWA 与手机端底栏导航 (`public/sw.js`, `public/manifest.webmanifest`, `src/services/pwaService.ts`, `src/main.tsx`, `src/components/layout/AppShell.tsx`, `src/components/layout/Sidebar.tsx`)**：
  - 新增 `public/sw.js`（`qinghe-study-os-cache-v3.3.0`）缓存应用壳、KaTeX 字体与同源静态资产，发版切换自动清理旧缓存，严格放行非 GET、外域 AI/GitHub/WebDAV/Webhook 接口及 `127.0.0.1` / `localhost` 本地桥接请求；检测到新版本时在顶部展示「发现新版本 · 立即更新」提示条。
  - 新增 `< 768px` 移动端固定 6 路由底栏与紧凑顶栏（品牌/速查/上手手册/深浅切换），在 `390×844` 手机视口下畅快背词刷题且 0 横向溢出。
- **局域网手机伴侣双向 FSRS 闪卡同步 (`electron/lanSnapBridge.ts`, `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/services/desktopBridge.ts`, `src/store/slices/flashcardsFeynmanSlice.ts`, `src/store/useStudyStore.tsx`, `src/components/exam/LanSnapModal.tsx`, `src/__tests__/lanFsrsSync.test.ts`)**：
  - 局域网手机页在完整保留 Tab 1「拍照传错题/演草纸」基础上，新增 Tab 2 **「今日 FSRS 闪卡」**（支持学科筛选、触控翻卡、音标/例句/助记、Web Speech 朗读、Again/Hard/Good/Easy 四档评分、离线暂存与 0.5 秒自动/一键同步回电脑主库）。
  - 后端新增 timing-safe 会话令牌鉴权路由 `GET /api/fsrs/due` 与 `POST /api/fsrs/sync`（单批上限 200 条、256 KB 体积限制、`reviewId` 幂等去重），电脑端实时合入 FSRS 记忆曲线、每日学习统计与连胜并弹出 Toast 提示。
- **全站逐按钮魔鬼回归套件、永久防回归门禁与中文 Release Notes 自动化 (`tests/e2e/button-audit.spec.mjs`, `scripts/test-v33.mjs`, `scripts/test-regression-guards.mjs`, `scripts/extract-release-notes.mjs`, `.github/workflows/ci-quality.yml`, `.github/workflows/release-all.yml`)**：
  - 新增 `npm run test:e2e:buttons` 真实点击验证全站 **156 项核心按钮/控件交互（159/159 PASS）**，覆盖 `1440×900`（Light/Dark）、`1280×720`（Win11 150% DPI 矮屏）、`390×844`（手机）、`landing.html` 与 `page.reload()` IndexedDB 持久化，执行 0 console error / 0 pageerror / 0 404 / 0 横向溢出 / 0 按钮裁切 / 0 `.katex-error` / 0 `**` / 0 `NaN` 零容忍门禁。
  - 新增 `npm run test:guards` 永久固化 7 大历史问题防回归红线，升级 `.github/workflows/release-all.yml` 自动从 `CHANGELOG.md` 提取完整中文更新日志与下载选型表发布至 GitHub Releases，彻底根治空洞发布说明。

### Fixed
- **Win11 `1280×720` 矮屏与手机 `390×844` 全站 16+ 页面/弹窗响应式大扫雷（29 个组件 + `src/styles/index.css` + `landing.html`）**：
  - 统一全部 14 个核心弹窗/抽屉采用 `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` 结构，根治 `720px` 高度下提交/关闭按钮被裁切问题（含修复 `InterviewSimulatorModal` 390px 顶栏关闭按钮出界、`FlashcardView` 新建闪卡表单缺失 `min-h-0`、`CommandPalette` 芯片栏右溢、`FocusStudioModal` 矮屏顶出视口）。
  - 深林暗色模式 `--qh-ink-muted` 对比度由 `3.72:1` 提升至 `5.50:1–6.24:1`（全面达 WCAG-AA 标准），同步补齐 10 处遗留色深色映射与 `landing.html` 720p/390px 精调。

## [3.2.0] - 2026-12-26

Engineering Modularization, NJU School of Life Sciences AI Voice Re-Exam Interview Simulator, Standalone Botanical Open-Source Product Showcase & Vitest/CI Quality Gate: **Zero-Cycle Store/AI/Views Refactoring (`src/services/ai/*`, `src/store/slices/*`, `src/components/{settings/tabs,exam/panels,curriculum/panels}/*`)**, **NJU Biology AI Voice Re-Exam Cabin (`InterviewSimulatorModal.tsx` + `interviewScripts.ts` + `interviewEngine.ts`)**, **Standalone Multi-Page Product Showcase (`landing.html` + `src/landing/*`)**, **Post-Submission `multiSolution` 3-Column Quiz Cards**, and **Vitest 5 Unit Suite + GitHub Actions CI Quality Gate (`.github/workflows/ci-quality.yml`)**.

### Added
- **南京大学生命科学学院 AI 语音复试模拟考官舱 (`src/types/index.ts`, `src/data/interviewScripts.ts`, `src/services/ai/interviewEngine.ts`, `src/components/exam/InterviewSimulatorModal.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/layout/AppShell.tsx`, `src/components/guide/QuickstartGuideModal.tsx`, `src/services/storage.ts`)**：
  - 内置 3 大贴合南大生物学复试真场景题本：**`en_intro`（3 分钟英文自我介绍与科研连环追问）**、**`nature_abstract`（3 篇可选 *Nature / Cell* 风格生物英文摘要朗读、英译汉与 CRISPR 引导编辑 / 线粒体嵴生物能学 / 相分离转录凝聚体机理深挖）**、**`agronomy_pressure`（西南大学农学跨考南大生物学“压力面试问答”）**，全量 12 处 KaTeX 严格校验、零 Emoji。
  - 双模语音交互与容错降级：支持浏览器原生 `SpeechRecognition` / `webkitSpeechRecognition`（自动切换 `en-US` / `zh-CN` 语音转写，无语音环境零报错自动降级为键盘作答）与 `window.speechSynthesis` 考官题目自动播报/逐条重播（关窗/切题/卸载强制清理）。
  - 流式考官追问与结构化评分单：`askInterviewFollowUpStream` 与 `evaluateInterviewSession` 支持 Gemini / OpenAI 兼容真 SSE 流式追问及严谨的南大生物考官离线规则回退（严格标注 `AiRuntimeAttribution`），一键生成 3 维仪表盘评分单（**表达流利度 / 专业深度 / 逻辑自洽度 + 综合评级 `A+..C`**）、优势/短板诊断、可复制 **`逐句润色建议`（原句 → 润色升级 → 评分理由）**，并持久化归档至 `interviewRecords` 支持「历史复试复盘」。
  - 侧边栏新增永久入口 **`南大复试舱`**（触发 `qh:open-interview-sim`）与 Web 端 **`产品展示页`** 直链；《3 分钟上手手册》新增 `v3.2.0` 复试模拟舱与独立产品展示页实战卡片。
- **独立博物馆级植物学开源产品展示页 (`landing.html`, `src/landing/main.ts`, `src/landing/landing.css`, `vite.config.ts`)**：
  - `vite.config.ts` 升级为多页入口（`index: index.html` + `landing: landing.html`），100% 保持原 `dist-web/index.html` 工作台入口与全部 6 个懒加载 chunk（`vendor-three` + 5 个 `arsenal-*`）隔离不变，同时产出独立的 **`https://cqukeith.github.io/qinghe-study-os/landing.html`** 产品展示页。
  - 完整实现 Botanical Precision Light (`#F7F9F7`/`#1B7F5C`) ↔ Deep Forest Dark (`#0D1512`/`#2EA87B`) 零闪烁主题切换、Hero 区嵌入 30 秒 VP9 实机宣传片（含播放/暂停、重播、进度条与 4 章节跳转）、8 卡核心架构 Bento 矩阵、3D/生物实验室预览、三端 + Chrome/Edge 伴侣扩展下载矩阵与 Antigravity / AI 协作二开导览（零外部 CDN、零 Emoji）。
- **Vitest 5 单元测试套组与 GitHub Actions CI 质量门禁 (`vitest.config.ts`, `src/__tests__/*.test.ts`, `.github/workflows/ci-quality.yml`, `package.json`)**：
  - 新增 `npm run test:unit`（`vitest run`），构建 4 个快速、确定性、零外网依赖的核心单测文件（28 用例、352 处真实断言，全套 < 1 秒完成）：`fsrs-planner.test.ts`、`storage-migration.test.ts`、`import-dna-rag.test.ts`、`gemini-bridge-interview.test.ts`。
  - 新增 `.github/workflows/ci-quality.yml`，在推送或 PR 至 `main` / `master` 时自动在 `ubuntu-latest`（Node 24，`ELECTRON_SKIP_BINARY_DOWNLOAD: "1"`）执行 `npm ci`、`typecheck`、`test:unit`、`test:p0`、`audit:bank` 与 `build:web`。
- **测评答题流新增交卷后一题多解三维卡片 (`src/components/exam/panels/ActiveQuizRunnerPanel.tsx`) & 军火库标题排版微调 (`src/components/curriculum/ArsenalManagerModal.tsx`)**：
  - 数学二 125 道母题在答题交卷后自动渲染 **`考场巧解 / 稳妥通法 / 命题陷阱`** 三栏植物学 KaTeX 精析卡（`data-testid="quiz-multisolution-card"`）。
  - 军火库卡片标题尾部数量标识（如 `（→ 125 题）`）包裹 `whitespace-nowrap` 彻底杜绝单字孤行折行。

### Changed
- **五大核心巨型文件零循环依赖模块化重构（面向 Antigravity / AI 二次开发友好）**：
  - `src/services/aiAgent.ts`：**6,556 行 → 64 行（-99.0%）** 薄兼容导出层，拆分为 `src/services/ai/` 下 5 个零循环高内聚模块（`geminiModels.ts`、`providers.ts`、`offlineEngines.ts`、`studyTasks.ts`、`interviewEngine.ts`），100% 保持全部对外导出向后兼容。
  - `src/store/useStudyStore.tsx`：**7,359 行 → 1,058 行（-85.6%）** 精简编排层，拆分为 `src/store/slices/` 下 7 个零循环领域切片（`profileBackupSlice.ts`、`supervisionSyncSlice.ts`、`vaultRagArsenalSlice.ts`、`assessmentQuizSlice.ts`、`flashcardsFeynmanSlice.ts`、`storeHelpers.ts`、`studyContextTypes.ts`）。
  - `src/components/settings/SettingsView.tsx`：**6,492 行 → 427 行（-93.4%）**，拆分为 `src/components/settings/tabs/` 下 5 个标签页组件与共享工具（完整保留全部 3 套深链锚点机制与 DOM ID）。
  - `src/components/exam/ExamCenterView.tsx`：**5,488 行 → 411 行（-92.5%）**，拆分为 `src/components/exam/panels/` 下 6 个业务面板与共享块。
  - `src/components/curriculum/CurriculumView.tsx`：**4,800 行 → 526 行（-89.0%）**，拆分为 `src/components/curriculum/panels/` 下 4 个核心面板与共享模块。
- **版本号与文档同步升级 (`package.json`, `package-lock.json`, `src/services/updateChecker.ts`, `browser-extension/manifest.json`, `AGENTS.md`, `README.md`, `docs/VERIFICATION_MATRIX.md`)**：统一升级至 `3.2.0`（`package-lock.json` 保持 0 内网源、`SESSION_CACHE_KEY` 升级为 `qh_github_latest_release_cache_v32`），更新 `AGENTS.md` 全量模块化目录地图与 `docs/VERIFICATION_MATRIX.md` 诚实核验清单。

## [3.1.0] - 2026-12-26

Official Super Content Arsenal (5 Lazy On-Demand Packs), Pure Offline Bilingual Local Study RAG (BM25 + Citations) & Chrome/Edge Manifest V3 Companion Extension over Strict `127.0.0.1` Loopback: **5 Isolated Lazy Arsenal Packs (`src/data/arsenal/*` + `ArsenalManagerModal.tsx`)**, **Zero-Cloud CJK+English BM25 Local RAG (`localRag.ts` + `⌘K` Command Palette + Feynman Tutor Citations + Local Vault Search)**, **Strict `127.0.0.1` Loopback Browser Bridge (`electron/browserBridge.ts` + `browser-extension/` MV3 Companion + `#browser-extension-settings`)**, and **Automated Release Extension Zip + Expanded `audit:bank` & `test:v31`**.

### Added
- **官方超级内容军火库 · 5 大独立懒加载内容包 (`src/data/arsenal/*`, `src/components/curriculum/ArsenalManagerModal.tsx`, `src/components/curriculum/CurriculumView.tsx`, `src/components/curriculum/ExperimentalDesignLab.tsx`, `src/components/flashcards/FlashcardView.tsx`, `src/store/useStudyStore.tsx`, `src/services/storage.ts`, `vite.config.ts`)**：
  - 全 5 套高密度考研扩展包均通过 `src/data/arsenal/index.ts` 动态 `import()` 并由 `vite.config.ts` 严格拆分为 5 个独立懒加载 chunk（`arsenal-eng1-vocab`、`arsenal-eng1-readings`、`arsenal-math2-mother`、`arsenal-nju-bio-cards`、`arsenal-nju-bio-exp`），主入口零预加载、零首屏体积膨胀；已安装状态持久化于 `installedArsenalPacks`，完整保持 P0 正式档零记录起步。
  - **英语一 1,200 高频核心词库 (`eng1Vocab1200.ts`)**：1,200 个严格去重的真题核心英文学术词，按考频划分为 **30 Lists × 40 词**（List 1–10 核心高频 / List 11–20 进阶高频 / List 21–30 冲刺拔高），100% 配备标准 IPA 音标、真题释义、熟词僻义（701 词）、词根联想与外刊学术例句，支持在军火库弹窗中**按 List 1–30 自由勾选按需装入** FSRS 闪卡库。
  - **英语一 14 篇全新外刊精读扩展包 (`eng1Readings14.ts`)**：覆盖 CRISPR 作物编辑伦理、AlphaFold 结构局限、土壤微生物组、湿实验可复现性危机、AI 制药专利、表观遗传、细胞衰老、合成生物安全、学术出版付费墙、行为助推、入侵物种治理、神经类器官伦理、垂直农业经济学与开源科研软件维护共 14 篇 Economist/Nature/Science 风格四段长文（与基础 6 篇合计 **20 篇**），配套 60 道精读真题口径题目，**100% 原文 `highlightSentence` 精确逐字子串定位**与长难句解析。
  - **数学二 45 道一题多解核心母题 (`math2Mother40.ts`)**：覆盖高数 9 讲 + 线代 3 讲全部 12 节点（与基础 80 题合计 **125 题**），每题均内置结构化 **`multiSolution`（考场巧解 + 稳妥通法 + 命题陷阱）** 并在知识树节点与费曼导师中清晰展示，全部 45 题计算经 Python 数值与高精度脚本独立复核（0 算术误差）。
  - **南大生物学 500 张深度专业闪卡 (`njuBio500Cards.ts`)**：系统覆盖王镜岩生化、朱玉贤分子、翟中和细胞、遗传、免疫、植物/农学桥梁与现代组学八大板块（与基础 45 张合计 **545 张**），500 张标题 100% 互异且与基础库零重复，含 100 条纯 `.latex` 生化热力学/动力学公式（严格遵循 KaTeX Rules A & B）。
  - **南大生物学 14 套压轴实验设计全案 (`njuBioExp20.ts`)**：补齐 ATAC-seq、scRNA-seq、Cryo-EM、IP-MS、光遗传、FRAP/LLPS、Split-GFP、脉冲追踪、WGBS、CLIP-seq、RNA Pull-down、遗传上位性、农杆菌浸花转基因拟南芥与磷酸化蛋白质组学共 14 套（与基础 6 套无缝合并为 **20 套全案**），在 `ExperimentalDesignLab.tsx` 顶栏支持一键加载并即时展开 `CASE 01`–`CASE 20`。
- **纯离线本地学习资料 RAG 引擎与全链路引用溯源 (`src/services/localRag.ts`, `src/components/common/CommandPalette.tsx`, `src/components/curriculum/FeynmanTutorModal.tsx`, `src/components/curriculum/CurriculumView.tsx`, `src/store/useStudyStore.tsx`)**：
  - `localRag.ts` 纯 TypeScript 实现零云端依赖、零向量库二进制的双语 **BM25 (`k1=1.5, b=0.75`)** 倒排检索：支持中文单字/二元组（unigram + bigram）与英文小写词干提取、400–650 字滑动重叠切片（80 字重叠，保护行内 `$...$` 不被截断）、自动提取 PDF 页码（`[文件名 · P.X]`）与 Markdown 章节（`[文件名 · §章节]`）引用标签，并采用配额安全持久化（`qh_local_rag_index_v1`）。
  - **`⌘K` / `Ctrl+K` 命令面板**：输入 ≥ 2 字符即时展示 **`本地讲义离线检索（Local RAG）`** 命中片段与引用标签，一键直达资料库对应检索位置。
  - **费曼 AI 导师联动引用**：内置 **`联动本地讲义 RAG 引用`** 开关，自动将 Top-3 本地匹配切片经 `formatRagContextForPrompt` 注入上下文并在 AI 回复下方渲染可展开引用溯源胶囊。
  - **本地资料文件夹标签页**：新增 **`构建 / 重建离线 RAG 索引`**、`X 文件 · Y 切片` 实时计数徽标与内联即时 BM25 检索栏。
- **Chrome / Edge Manifest V3 伴侣扩展与严格 `127.0.0.1` 回环桥接 (`electron/browserBridge.ts`, `electron/main.ts`, `electron/preload.ts`, `src/services/desktopBridge.ts`, `browser-extension/`, `src/components/settings/SettingsView.tsx`, `src/components/guide/QuickstartGuideModal.tsx`, `.github/workflows/release-all.yml`)**：
  - `BrowserBridgeManager` 严格仅监听本机回环 **`127.0.0.1`**（默认端口 `47821`，占用时自动回退临时回环端口，严禁绑定 `0.0.0.0`），使用持久化且可随时重置的 32 位随机 Hex 令牌（`X-QingHe-Token` + `crypto.timingSafeEqual`，非法/缺失返回 `401`），CORS 仅放行 `chrome-extension://` 与 `edge-extension://` 来源（其他来源拒绝 `403`）；`POST /api/capture-note` 实施 8 MB 上限（`413`）与 JPEG/PNG/WebP 魔数校验（`400`），应用退出时自动清理关闭。
  - `browser-extension/` 提供开箱即用的 Chrome / Edge **Manifest V3** 扩展（含浅/深双主题弹窗、程序化青禾翡翠图标与零 Emoji 界面）：支持 B 站 / 公开课一键截取 `<video>` 视频帧 + 精确 `?t=N` 时间戳直写对应知识点笔记（`[网课时间点截图 MM:SS](url)`），并在专注计时期间执行**免管理员、零 Hosts 修改的标签页级专注护航**（非白名单黑名单标签页温和引导至 `blocked.html`）。
  - 设置页「资料与云同步」标签新增 **`#browser-extension-settings`** 配对卡片（掩码/明文切换、一键复制与重置 32 位密钥、已捕获网课笔记计数与 30 秒 3 步安装指引）；《3 分钟上手手册》同步新增 3 张 `v3.1.0` 实战导览卡片。
  - `.github/workflows/release-all.yml` 的 `publish-release` 阶段自动将 `browser-extension/` 打包为 `QingHe-StudyOS-browser-extension-${TAG}.zip`，随 Win11 / macOS 安装包一并计入 `SHA256SUMS.txt` 并挂载至 GitHub Releases。
- **全量题库与军火库校审升级 & v3.1.0 自动化验证套组 (`scripts/audit-question-bank.mjs`, `scripts/test-v31.mjs`, `scripts/test-v30.mjs`, `package.json`, `src/services/updateChecker.ts`, `AGENTS.md`, `README.md`, `WINDOWS_GUIDE.md`)**：
  - `npm run audit:bank` 扩展覆盖全部 220 基础+补强题及 5 大军火库扩展包（325 题、1,200 唯一英一词汇、20 篇外刊 100% 精确 `highlightSentence`、125 道数二含 45 道 `multiSolution`、500 唯一南大生物卡、20 套实验设计全案及全部 KaTeX 严格编译）。
  - 新增 `npm run test:v31`，实测本机 `127.0.0.1` `BrowserBridgeManager` 真实 HTTP 鉴权/CORS/B站时间戳截图回调/关闭回收、MV3 扩展校验与 `release/QingHe-StudyOS-browser-extension-v3.1.0.zip` 打包、`localRag.ts` 中英双语 BM25 检索与持久化，以及 `dist-web/assets/` 全部 5 个懒加载军火库 chunk 隔离与版本对齐。

## [3.0.0] - 2026-12-26

Interactive 3D Spatial Learning, Blender Matte-Lab Assets, Mechanism Micro-Animations & Power-Safe Chunk Architecture: **Math II 3D Integral & Solid-of-Revolution Lab (`Math3dLab.tsx`)**, **NJU Biology 3D Molecule & Organelle Anatomy Lab (`Bio3dAnatomyLab.tsx` + 4 Blender 5.3.0 `.glb` Models)**, **3D *Arabidopsis* Botanical Terrarium (`Terrarium3dView.tsx` + `arabidopsis_terrarium.glb`)**, **Embedded VP9 Mechanism Micro-Animations (`MechanismVideoCard.tsx` + 3 Looping WebMs + 30s Product Showcase)**, **Global 3D/2D Integrated-GPU Power-Saving Master Switch (`#render-3d-settings`)**, and **Lazy `vendor-three` Bundle Isolation (`vite.config.ts`)**.

### Added
- **Blender 5.3.0 博物馆级哑光实验室 3D 模型与机理微动画产线 (`scripts/blender/generate_bio_models.py`, `scripts/media/generate_mechanism_videos.py`, `public/assets/3d/*.glb`, `public/assets/media/*.webm`)**：
  - 通过 Blender 5.3.0 脚本程序化构建 5 套遵循 Botanical Precision 哑光实验室配色（零赛博霓虹）的轻量化 `.glb` 模型（单体均严格 ≤ 500 KB，携带标准 `glTF` 二进制魔数与完整命名子网格）：`dna_helix.glb`（277.8 KB，呈现真实 136°/224° 不对称大小沟与 A=T/G≡C 氢键结构）、`atp_synthase.glb`（151.3 KB，$F_0$ $c$-环转子 / $\gamma$ 中心轴 / $\alpha_3\beta_3$ 头部 / 外周定子臂）、`mitochondria_etc.glb`（114.7 KB，外膜 / 内膜嵴 / 基质 / 复合物 I–IV / ATP 合酶 V）、`protein_fold.glb`（89.7 KB，$\alpha$-螺旋 / $\beta$-折叠片 / 二硫键 / 疏水核）以及 `arabidopsis_terrarium.glb`（138.5 KB，含 `Stage_Base` 与 `Stage_Seed` 至 `Stage_Silique` 六阶段独立网格）。
  - 生成 3 支 6 秒 30fps（640×360，静音循环 VP9，单体 ≤ 250 KB）高频机理微动画：`oxphos-proton-pump.webm`（氧化磷酸化跨膜质子泵与 ATP 合酶偶联）、`lac-operon-switch.webm`（lac 操纵子别乳糖诱导与转录开关）、`polar-double-integral.webm`（极坐标扇环微元 $d\sigma = r\,dr\,d\theta$ 扫掠），并同步产出 30 秒网页轻量宣传片 `qinghe-showcase.webm`（2.00 MB）及 720p H.264 展示视频。
- **电源安全共享 Three.js 视口、数学二 3D 积分实验室与南大生物 3D 分子解剖台 (`src/types/index.ts`, `src/data/lab3dData.ts`, `src/components/lab3d/ThreeViewportCore.tsx`, `src/components/lab3d/Math3dLab.tsx`, `src/components/lab3d/Bio3dAnatomyLab.tsx`, `src/components/curriculum/CurriculumView.tsx`)**：
  - `ThreeViewportCore.tsx` 封装统一 Three.js + `OrbitControls` 渲染核心：当页面隐藏（`document.hidden`）、容器移出视口（`IntersectionObserver`）或显式暂停时自动停止 `requestAnimationFrame`，卸载时递归释放全部 Geometry / Material / Renderer 防止 WebGL 上下文泄漏；实时自适应浅色（`#F3F7F4`）与深林暗色（`#0F1915`）双主题灯光与网格地面，WebGL 不可用或上下文丢失时无报错降级为 2D 植物学说明卡。
  - `Math3dLab.tsx` 纯程序化构建 3 大数学二 3D 交互实验：**二元函数极值与马鞍面**（马鞍面 / 椭圆抛物面 / 双峰高斯面预设，$a, b, y_0$ 滑块、截线与实时 KaTeX Hessian 判别式 $AC-B^2$ 读数）、**极坐标二重积分与面积微元**（$\theta_{\max}, r_{\max}$ 滑块、翡翠高亮 $d\sigma = r\,dr\,d\theta$ 微元柱体与精确/数值体积读数）、**旋转体体积：圆盘法与柱壳法**（Disk vs Shell 一键切换、切片数 $N \in [4, 24]$、剖切角 $\phi \in [30^\circ, 360^\circ]$ 与黎曼和收敛对比），关闭 3D 时自动切换为 2D KaTeX 解析速查卡。
  - `Bio3dAnatomyLab.tsx` 基于 `GLTFLoader` 加载 4 套南大生物 `.glb` 模型（内置同命名子网格程序化兜底几何体），支持 **0%–100% 爆炸图径向拆解**、自动旋转、相机复位、3D 网格点击与 16 处高频考点热点高亮、KaTeX 考点精解及一键 **`存入 FSRS 生物闪卡`**。
  - `CurriculumView.tsx` 通过 `React.lazy` + `<Suspense>` 新增 **`3D 空间与分子实验室`** 知识库标签，确保未进入 3D 模块时零 `three` 脚本加载。
- **3D 青禾拟南芥生态缸、知识树机理微动画嵌入与全局 3D/2D 省电主开关 (`src/components/lab3d/Terrarium3dView.tsx`, `src/components/curriculum/MechanismVideoCard.tsx`, `src/components/dashboard/BotanicalGreenhouseCard.tsx`, `src/components/focus/FocusStudioModal.tsx`, `src/components/settings/SettingsView.tsx`, `src/components/guide/QuickstartGuideModal.tsx`, `src/store/useStudyStore.tsx`, `src/services/storage.ts`, `src/data/seedData.ts`)**：
  - `BotanicalGreenhouseCard.tsx` 新增 **`2D 省电` / `3D 生态缸`** 分段切换（默认保持零 GPU 2D 线稿），切至 3D 时懒加载 `Terrarium3dView.tsx`，按备考进度动态显隐 6 阶段生态网格并联动 `needs_water` 活力色调；`FocusStudioModal.tsx` 保持零 GPU 精简徽标并同步显示 2D/3D 状态与灌溉抢救入口。
  - `MechanismVideoCard.tsx` 自动挂载于知识树核心节点详情页（`node-bio-4` 氧化磷酸化、`node-bio-7` lac 操纵子、`node-m2-8` 极坐标二重积分），提供显式播放/暂停、视口外自动暂停、2D 省电模式静态占位与一键临时播放覆盖及 KaTeX 考点总结。
  - `SettingsView.tsx` 在「外观与专注」标签新增 **`3D 硬件渲染与省电降级`** 卡片（`#render-3d-settings`），支持全局切换 3D 硬件渲染 / 2D 极速省电降级与温室默认视图并持久化（兼容旧档无损迁移与正式档重置保留配置）；同步更新《3 分钟上手手册》新增 2 张 `v3.0.0` 导览卡片。
- **Vite 懒加载分包卫生与 v3.0.0 自动化验证套组 (`vite.config.ts`, `scripts/test-v30.mjs`, `package.json`, `src/services/updateChecker.ts`, `AGENTS.md`)**：
  - `vite.config.ts` 新增 `manualChunks` 将 `three` 及其 `OrbitControls` / `GLTFLoader` 严格剥离至独立懒加载 `vendor-three` chunk，保持 `index.html` 首屏入口零 `vendor-three` 预加载。
  - 新增 `npm run test:v30`，自动校验 5 套 `.glb` 二进制魔数/≤500 KB/子网格命名、3 支机理 `.webm`（≤1.5 MB）与宣传片 `ffprobe` 视频流、`electron-builder.yml` 排除 `scripts/blender`/`scripts/media` 与构建产物零 Blender/FFmpeg 泄漏、`vendor-three` 隔离、`lab3dData.ts` 严格 KaTeX 编译及 `render3dEnabled`/`greenhouseViewMode` 持久化迁移。

## [2.9.0] - 2026-12-26

NJU Biology Domain Mastery, Full 4-Subject 500-Point Mock Realism & Botanical Companion Upgrade: **NJU Biology Interactive Metabolic Pathway Simulator + 5-Step Experimental Design Lab (`bioPathwayData.ts` + `BioPathwayLab.tsx` + `ExperimentalDesignLab.tsx` + `CurriculumView.tsx`)**, **4-Subject 2-Day Full Mock Timetable + 500-Point NJU Biology Target Radar & 10-Hour ROI Diagnostics (`fsrs.ts` + `FullMockExamModal.tsx` + `ExamCenterView.tsx` + `storage.ts`)**, and **Botanical Precision Plant Growth Greenhouse (`Arabidopsis` / `Rice`) + Pre-Exam 7-Day A4 Foldable Pocket Booklet + Dynamic-Version《3 分钟上手手册》(`BotanicalGreenhouseCard.tsx` + `exportService.ts` + `DashboardView.tsx` + `FocusStudioModal.tsx` + `QuickstartGuideModal.tsx`)**.

### Added
- **南京大学生物学交互式代谢通路模拟器与实验设计 5 步训练舱 (`src/types/index.ts`, `src/data/bioPathwayData.ts`, `src/components/curriculum/BioPathwayLab.tsx`, `src/components/curriculum/ExperimentalDesignLab.tsx`, `src/components/curriculum/CurriculumView.tsx`)**：
  - `bioPathwayData.ts` 构建覆盖 **糖酵解 ↔ PDH ↔ TCA 循环 ↔ 氧化磷酸化（Complex I–V）↔ 磷酸戊糖途径（PPP）↔ 糖异生 ↔ 脂肪酸 β-氧化** 的 34 节点 / 40 路径大学级生化代谢网络，内置 **8 大南大考研高频代谢微扰**（寡霉素 Oligomycin、2,4-DNP 解偶联剂、氰化物/CO 阻断 Complex IV、丙二酸抑制琥珀酸脱氢酶、鱼藤酮阻断 Complex I、高浓度柠檬酸/ATP 抑制 PFK-1、高浓度 F-2,6-BP 激活糖酵解/抑制糖异生、胰高血糖素激活糖异生）、**12 项限速酶/辅酶挖空题库**与 **6 套南大生物学压轴实验设计真题模型**。
  - `BioPathwayLab.tsx` 提供自适应 Botanical Precision 浅色与深林暗色双主题的高对比度科学 SVG 交互代谢图与节点详情检视器，支持 **「抑制剂断路模拟」**（朱红阻断位点、琥珀上游蓄积、虚线下游通量衰减、青禾绿激活/旁路高亮、ATP/NADH/O₂/附加指标实时变化诊断卡片与 KaTeX 机理公式，支持一键 **`存入 FSRS 生物闪卡`**）以及 **「限速酶挖空默写」**（画布遮蔽 5 处限速酶，点击即时正误核验、`X / 5` 计分与 12 题库洗牌抽测）。
  - `ExperimentalDesignLab.tsx` 提供结构化 5 步作答框架（`① 科学假说`、`② 阳性/阴性对照`、`③ 核心实验技术选型`、`④ 预期电泳/qPCR/免疫荧光图谱`、`⑤ 误差与假阳性排除`），支持 ChIP-seq+双荧光素酶、Co-IP+GST Pull-down、CRISPR KO+Rescue、RNAi+WB/RT-qPCR、GFP+IF+Brefeldin A、Y2H+BiFC 六大南大经典题型，内置推荐技术芯片快插、采分词实时覆盖矩阵、诚实归因 AI/离线评分与一键展开南大 5 步标准采分细则。
  - `CurriculumView.tsx` 新增第 6 个知识库标签 **`南大生物实验室`**，平滑切换「生化代谢通路模拟器」与「实验设计 5 步训练舱」，完整保留原有 5 大标签功能。
- **考研两天四场全真模考体系与 500 分南大录线雷达 (`src/services/fsrs.ts`, `src/components/exam/FullMockExamModal.tsx`, `src/components/exam/ExamCenterView.tsx`, `src/services/storage.ts`)**：
  - 全真 3 小时模拟考场引擎扩展至考研全四科：在保留 **`数学二（150 分 · Day 2 08:30–11:30）`** 与 **`英语一（100 分 · Day 1 14:00–17:00）`** 的基础上，新增 **`考研政治全真模拟（100 分 · Day 1 08:30–11:30，单选 30 / 多选 35 / 材料分析 35，南大复试线 55+ / 稳线 72+）`** 与 **`南京大学生物学专业课全真模拟（150 分 · Day 2 14:00–17:00，单选 45 / 分子代谢多选 35 / 综合简答与实验设计 70，南大复试线 90+ / 稳线 120+）`**。
  - 新增 `computeFourSubjectRadarSummary(reports)` 聚合四科最新/最高分、500 分合成总分与预估总分（对照 `340 复试线 / 375 稳录线`）、分科距稳线差值及 **「10 小时最高 ROI 提分科目诊断」**（零记录空态严格零 `NaN`）；`storage.ts` 同步扩展 `normalizeHydratedFullMockReports` 使四科模考报告在重启重载后完整保留。
  - `FullMockExamModal.tsx` 全面兼容四科考场视图、内置可折叠数字演草纸画板与诚实离线多模态提示；`ExamCenterView.tsx` 升级「全真模拟考场（3h）」为 **「考研两天四场模拟周」** 课表卡片 + 4 轴 Recharts 500 分南大录线雷达与 10 小时 ROI 提分处方。
- **青禾植物标本温室、考前 7 天 A4 折叠口袋小册与动态版本《3 分钟上手手册》(`src/components/dashboard/BotanicalGreenhouseCard.tsx`, `src/services/exportService.ts`, `src/store/useStudyStore.tsx`, `src/components/dashboard/DashboardView.tsx`, `src/components/focus/FocusStudioModal.tsx`, `src/components/guide/QuickstartGuideModal.tsx`)**：
  - `BotanicalGreenhouseCard.tsx` 实现纯函数 `computeBotanicalGrowth(state)` 追踪真实备考累积的 6 大植物学发育周期（`seed` 萌发期 → `cotyledon` 子叶展开 → `rosette` 莲座叶期 → `bolting` 抽薹期 → `flowering` 盛花期 → `silique` 结荚上岸）与真实活力状态（FSRS 遗忘抢救 > 5 项或近 48h 触发紧急逃生时转为「亟待灌溉」，正式零记录严格保持生机充沛 `seed` 萌发期 `0%`、零 `NaN`），手工绘制适配浅/深双主题的科学植物标本线稿 SVG（支持 **拟南芥 *Arabidopsis thaliana*** 与 **青禾水稻 *Oryza sativa*** 自由切换并持久化于 `storage.ts`），分别挂载于作战台完整视图与沉浸专注弹窗精简标本徽标。
  - `exportService.ts` 新增 `exportPreExamFoldBookletHtml` / `downloadPreExamFoldBooklet`：自动按未清零优先 + FSRS 最低记忆保持率 + 最高错次筛选 **Top-30 高危错题**（零错题新档自动降级为「考前高频核心公式与易错避坑速查小册」永不空页），输出带 `@page { size: A4 portrait; margin: 12mm; }`、左栏盲测题干 / 中轴 **`沿此虚线对折遮挡答案区`** / 右栏精简解题避坑要点与离线 KaTeX MathML 的可打印 A4 对折口袋小册，并在仪表盘顶栏与《3 分钟上手手册》提供一键导出入口。
  - `QuickstartGuideModal.tsx` 头部版本徽标改为动态读取 `CURRENT_APP_VERSION` 永不过期，优化卡片按钮右对齐（`ml-auto`），并新增 3 张 `v2.9.0` 实战导览卡片。
- **v2.9.0 自动化验证套组 (`scripts/test-v29.mjs`, `package.json`, `src/services/updateChecker.ts`, `AGENTS.md`)**：
  - 新增 `npm run test:v29`，覆盖四科全真模考组卷与 500 分雷达/ROI/持久化、南大生物 8 微扰/12 限速酶/6 实验设计数据与严格 KaTeX 校验、植物温室 6 阶段单调演进与活力判定，以及 A4 折叠小册零记录降级与 Top-30 错题截断 HTML 完整性测试。

## [2.8.0] - 2026-12-26

High-Frequency Study-Loop Friction Elimination, P0 Gemini Resilience & In-App Quickstart Upgrade: **P0 Gemini 429/503 12-Tier Multi-Gen Auto-Probe + 48-Model Live Search + Same-Gen Failover**, **Interactive《3 分钟上手手册》(`QuickstartGuideModal.tsx` + `?` Hotkey)**, **Zero-Dependency Same-Wi-Fi LAN Phone-Snap Bridge (`electron/lanSnapBridge.ts` + `LanSnapModal.tsx`)**, **Anki / Vocab Deck Offline Importer & Flashcards Spelling Dictation Mode (`vocabImport.ts` + `VocabImportModal.tsx` + `FlashcardView.tsx`)**, and **Mistake DNA 5-Dimension Attribution, Analytics Graph & 15-Minute Surgical Drill (`mistakeDna.ts` + `ExamCenterView.tsx` + `AnalyticsView.tsx`)**.

### Added
- **P0 Gemini 429/503 12 槽位跨代际一键自动探通、48+ 模型搜索展开与最新代优先容灾热修 (`src/types/index.ts`, `src/services/aiAgent.ts`, `src/store/useStudyStore.tsx`, `src/services/storage.ts`, `src/data/seedData.ts`, `src/components/onboarding/OnboardingWizard.tsx`, `src/components/settings/SettingsView.tsx`)**：
  - **彻底清除过时 `gemini-2.5-*` 硬编码推荐与报错文案**：`DEFAULT_GEMINI_MODELS` 仅保留动态追踪别名（`gemini-flash-latest`、`gemini-pro-latest`）；模型排序（`scoreGeminiModelRank`、`buildMixedGeminiQuickPicks`、`pickGeminiFallbackModel`）严格遵循 **最新主版本代际优先（`4.x > 3.x > 2.x`）**，同代内优先推荐高速高配额轻量兄弟模型，不再把过时旧代或 Gemma 推到最新代之前。
  - **12 槽位 3 层跨代际代表抽样自动探通（`probeWorkingGeminiModel` + `selectProbeCandidates`）**：面向真实免费 API Key 暴露 48 个模型但仅少数代际有免费配额的场景，默认按 **Tier 1 最新代（≤4 槽）→ Tier 2 中间/前代按 `major.minor` 去重代表（如 `3.8 / 3.6 / 3.5 / 3.0`，≤4 槽）→ Tier 3 高配额轻量 `*-lite` 与 `gemma` 家族（≤4 槽）** 自动跨全库抽样探通直至首个 `HTTP 200` 优胜模型，并在文案中诚实标注可用性取决于**「当前账号 API Key 的实时可用配额（非青禾软件限制）」**。
  - **真实解析 Google 429/503 JSON 错误体（`parseGeminiHttpError`）**：精准区分 `free_tier_zero_limit`（免费层 `limit: 0`）、`rpm_rate_limit`（每分钟频控 RPM）、`rpd_quota_exhausted`（今日配额 RPD 耗尽）、`server_overloaded_503`（`503 UNAVAILABLE` 高负载拥堵）、`model_not_found` 与 `auth_error`，保留脱敏后的 **`Google 原始报错`（`rawSnippet` ≤180 字符）** 不吞信息。
  - **运行时 503/瞬时 429 自动退避重试 + 同代轻量容灾切换**：`callGeminiApi` 与 `callGeminiApiStream` 遇到 `503` 或瞬时 `429 RPM` 自动退避重试 1 次，若仍失败（或命中 `limit: 0` / `RPD`）则自动切换至 `geminiFallbackModel` 或同代高速兄弟模型重试 1 次，并将真实响应模型 ID 与切换说明诚实写入 `AiRuntimeAttribution`。
  - **首次向导 Step 3 与设置页 `#ai-engine-settings` 全面升级**：移除 `slice(0, 8)` 死胡同，支持 **实时搜索全部已拉取模型 + `展开全部 N 个模型` 折叠滚动面板**、**`最新代优先` / `同代轻量` 徽标**、**`一键自动探通可用模型`**、设置页新增 **`备用轻量容灾模型（503 / 429 自动切换）`** 配置项，并在任意 429/503 提示框内附带 **`改用本机 Gemini CLI（免 API 限额）`** 与 **`切换 OpenAI 兼容接口`** 双一键切换入口。
- **交互式《3 分钟上手手册》与全局 `?` 快捷键直达 (`src/components/guide/QuickstartGuideModal.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/layout/AppShell.tsx`, `src/components/common/CommandPalette.tsx`)**：
  - 新增零黑话、按「考研人真实一天」编排的交互式《3 分钟上手手册》，顶部内置 **「6 步 3 分钟通关打卡条」**（实时读取 `useStudyStore()` 进度并支持 `我已记住` 本地持久勾选，展示 `X / 6 已通关`），下方提供 5 大分类 12 张大白话实战卡片（覆盖极简开工、闪卡听背/拼写/Anki 导入、B站网课白名单、`Ctrl+Shift+Alt+E` 逃生热键、48 模型自动探通、本地文件夹挂载、演草纸与手机扫码传题、错题基因外科手术、正式/演示档切换与 7 天时间机器等），每张卡片附带 `<kbd>` 快捷键与一键 **`立即前往`** 跨页/锚点直达。
  - 支持侧边栏底部 **`上手手册`** 按钮、全局 `?` 快捷键（输入框及弹窗打开时自动暂停）与 `⌘K` / `Ctrl+K` 命令面板三大随手入口。
- **零依赖同 Wi-Fi 手机扫码传题/传演草纸桥接与纯 ISO 18004 二维码引擎 (`src/types/index.ts`, `electron/lanSnapBridge.ts`, `electron/main.ts`, `electron/preload.ts`, `src/services/desktopBridge.ts`, `src/components/exam/LanSnapModal.tsx`, `src/components/exam/ExamCenterView.tsx`)**：
  - `electron/lanSnapBridge.ts` 内置零依赖纯 ISO/IEC 18004 Byte 模式二维码 SVG 编码器（`generateQrSvg` / `encodeQrMatrixM`，支持 V1–V8 ECC-M、GF(256) Reed-Solomon 纠错、BCH 格式与版本信息、8 种掩码最优惩罚选择及 4 模块静区），以及临时局域网 HTTP 桥接服务（`LanSnapBridgeManager`）。
  - 桥接服务监听 `0.0.0.0:0` 随机空闲端口并自动优选本机私网 IPv4（跳过回环、链路本地及虚拟网卡）；严格执行 24 位十六进制随机会话令牌 + `crypto.timingSafeEqual` 校验（非法/缺失返回 `403`）、15 分钟自动过期销毁、10 MB 上传硬上限（超限返回 `413`）、JPEG/PNG/WebP 魔数校验（非图片返回 `400`）与零落盘内存直传，关窗或应用退出（`before-quit` / `will-quit` / `SIGINT` / `SIGTERM`）立即回收端口。
  - `GET /snap?t=<token>` 提供零外部 CDN 的移动端 Botanical 拍照页，自动调用后置相机并在手机端 Canvas 压缩至 ≤1600px JPEG 实现局域网秒传；桌面端通过 `lan-snap:start` / `lan-snap:stop` / `lan-snap:photo-received` IPC 推送，Web 端自动降级为清晰提示 + 一键本地选图/剪贴板粘贴兼容流程。
  - `ExamCenterView.tsx` 在「+ 拍纸质错题入库」弹窗与主观题演草纸批改区分别接入 **`手机扫码传题`** 与 **`手机扫码传演草纸`** 入口，收到照片后直接回填至待识图/批改槽位。
- **Anki / 词表离线导入与闪卡拼写默写模式 (`src/services/vocabImport.ts`, `src/components/flashcards/VocabImportModal.tsx`, `src/components/flashcards/FlashcardView.tsx`, `src/store/useStudyStore.tsx`)**：
  - `vocabImport.ts` 支持 TSV / CSV / TXT（Anki「Notes in Plain Text」、墨墨/红宝书/考研词表，兼容制表符、RFC-4180 逗号、分号、竖线与 ` - ` 分隔）与纯前端 `.apkg` ZIP 归档解析（基于 `DecompressionStream('deflate-raw')` 读取经典 `.anki2`/`.anki21` SQLite 笔记字段，并对新版 Zstd `.anki21b` 给出清晰导出引导）；自动清洗 HTML / `[sound:...]` / Cloze 标记、提取 `/音标/` 与 `[音标]`、剥离 `latex` 外层 `$`/`$$`（KaTeX Rule B）并按标准化 `front` 自动去重，内置 2 套一键体验示例词表（`SAMPLE_ANKI_ENG1_TSV` 6 词与 `SAMPLE_BIO_TERMS_CSV` 5 术语）。
  - `VocabImportModal.tsx` 提供拖拽/选文件、原文粘贴、目标卡组选择、实时统计徽标与预览表格，一键批量写入 FSRS 闪卡库（`importFlashcardsBatch`）。
  - `FlashcardView.tsx` 顶栏新增 **`导入 Anki / 词表`** 入口与 **`翻卡复习` / `拼写默写`** 分段切换（完整保留「磨耳朵连播」听背与原有快捷键）；「拼写默写」模式展示中文释义、熟词僻义、音标、TTS 朗读、字母长度提示、逐字母提示与提交后的逐字符 LCS 视觉对比（匹配青禾绿 `#1B7F5C` / 拼错或漏字朱红 `#C93B3B`）及一键 FSRS 评分推荐，聚焦输入或打开弹窗时严格暂停全局快捷键。
- **错题基因图谱（Mistake DNA）与 15 分钟病灶外科手术卷 (`src/services/mistakeDna.ts`, `src/store/useStudyStore.tsx`, `src/components/exam/ExamCenterView.tsx`, `src/components/analytics/AnalyticsView.tsx`)**：
  - `mistakeDna.ts` 构建 5 维错因归类体系（`concept_gap` 概念盲区、`calculation_slip` 计算粗心、`misread_condition` 审题漏条件、`stuck_strategy` 思路卡壳、`memory_lapse` 记忆遗忘），提供启发式自动打标（`inferMistakeReasonTag`）、5 簇统计聚类（`buildMistakeDnaClusters`，空态严格零 `NaN`）与 15 分钟定向手术组卷（`assembleMistakeSurgeryQuestions`，优先抽取高频未消灭错题并在不足 4 题时自动补齐同节点巩固变式，单卷上限 6 题）。
  - `useStudyStore.tsx` 新增 `updateMistakeReasonTag`、`startMistakeSurgeryQuiz`，在提交测验、全真模考与拍纸质错题入库时自动推断 `reasonTag`，并新增 2 秒同标题 Toast 去重机制消除重复弹窗干扰。
  - 错题本顶部新增 **「错题基因外科手术」** 汇总栏与一键 **`发起 15 分钟病灶清零卷`**，每张错题卡支持 5 标签一键改标；学情档案新增 **「错题基因图谱（Mistake DNA）」** 可视化卡片，展示 5 维占比条、主导认知漏洞诊断处方与一键手术卷启动入口，完整兼容 P0 零记录纯净空态。
- **v2.8.0 自动化验证套组 (`scripts/test-v28.mjs`, `package.json`, `src/services/updateChecker.ts`, `AGENTS.md`)**：
  - 新增 `npm run test:v28`，覆盖真实端口 LAN Snap HTTP/QR/安全鉴权/PNG 回调/端口回收集成测试、Anki/词表解析清洗与去重测试，以及 Mistake DNA 空态防 `NaN` / 聚类占比 / 外科手术组卷测试。

## [2.7.0] - 2026-12-26

Deep Study Ergonomics, OS-Level Discipline Hardening & Streaming AI Tutor Upgrade: **Win11 Persistent Low-CPU Foreground Monitor + Multi-Monitor Deep Forest Lock Curtain + AFK Idle Auto-Pause + 7-Day Rolling Local Time Machine**, **True SSE Streaming Multi-Turn Feynman Tutor + 1-Click Note/Flashcard Capture**, **Built-in HiDPI Digital Scratchpad Canvas (`ScratchpadCanvas.tsx`) + Exam/Flashcard Keyboard Flow**, and **5-Tab Settings Architecture + Dashboard `极简开工` Focus-First Mode**.

### Added
- **Win11 常驻低功耗前景监听守护进程、多屏深林锁屏遮罩、空闲防挂机暂停与 7 天本地时间机器 (`src/types/index.ts`, `electron/monitor.ts`, `electron/main.ts`, `electron/preload.ts`, `src/services/desktopBridge.ts`, `src/store/useStudyStore.tsx`)**：
  - `electron/monitor.ts` 将 Windows 11 每 3 秒冷启动 `powershell.exe` 升级为常驻隐藏守护进程（`Win32PersistentMonitorDaemon` + `WIN32_PERSISTENT_MONITOR_PS`），一次性编译 C# Win32 `Add-Type` 并每 2000ms 流式输出单行 UTF-8 JSON `{ pid, processName, title, processPath }`，支持缓存读取、指数退避自动拉起、干净退出回收及单次查询兜底；完整保留 macOS AppleScript、21 项网课学习标题白名单、`PROTECTED_PROCESSES` 与 Hosts 原子封锁/崩溃恢复。
  - `electron/main.ts` 在进入 Lv.3 随堂考锁屏（`multiMonitorLockMask !== false`）时自动枚举 `screen.getAllDisplays()`，在全部副屏创建无边框置顶深林绿遮罩窗口（`#0D1512`，`sandbox: true`、`nodeIntegration: false`，展示解锁与 `Ctrl+Shift+Alt+E` 紧急逃生提示），并在解锁、紧急逃生及退出钩子中保证彻底销毁。
  - 新增系统空闲与电源事件 IPC（`system:get-idle-seconds`、`system:power-event`）及 Web 端键鼠活动 / `visibilitychange` 降级实现；专注计时运行期间每 15 秒巡检空闲时长（默认 5 分钟，白名单网课自动放宽至 ≥ 20 分钟；支持设 `0` 关闭），检测到挂机、休眠或锁屏时自动暂停专注并展示恢复横幅，保障学习时长真实可信。
  - 新增 **7 天本地滚动每日快照时间机器**：桌面端在 `userData/backups/qinghe-backup-YYYY-MM-DD.json` 原子写入并自动保留最近 7 天（主存档损坏时自动从最新有效快照恢复），Web 端同步落盘至 `localStorage` (`qinghe_rolling_backups_v1`)；恢复接口受严格文件名正则 `/^qinghe-backup-\d{4}-\d{2}-\d{2}\.json$/` 与 `fs.realpath` 沙盒保护。
- **真 SSE 流式多轮费曼 AI 导师与一键知识沉淀 (`src/services/aiAgent.ts`, `src/components/curriculum/FeynmanTutorModal.tsx`, `src/store/useStudyStore.tsx`)**：
  - `aiAgent.ts` 新增 Gemini (`:streamGenerateContent?alt=sse`) 与 OpenAI 兼容 (`stream: true`) 真增量 SSE 流式调用、`AbortSignal` 实时中断以及 `askFeynmanFollowUpStream` / `evaluateFeynmanExplanation` 流式回调；离线回退至内置引擎时分片平滑流式输出，并严格保持诚实归因（`engine: 'builtin'`、`isLiveExternal: false` 与显式 `fallbackReason`）。
  - `FeynmanTutorModal.tsx` 支持边流式输出边渲染 `<MathText>` KaTeX 公式与「停止生成」按钮，内置多轮苏格拉底追问输入框与 4 个高频快捷芯片（`换个直观例子`、`这步为什么不能用洛必达/换个思路？`、`考场最容易踩什么坑？`、`出一道同类陷阱变式`），每条 AI 回复均附带引擎归因徽标与一键 **`写入知识点笔记`** / **`转为 FSRS 闪卡`**（自动遵守 KaTeX Rule B 去除外层 `$`）。
- **内置 HiDPI 数字演草纸画板与测评/闪卡全键盘流 (`src/components/exam/ScratchpadCanvas.tsx`, `src/components/exam/ExamCenterView.tsx`, `src/components/flashcards/FlashcardView.tsx`)**：
  - 新增 `ScratchpadCanvas.tsx`：基于 HiDPI (`devicePixelRatio`) Canvas 与 Pointer Events（支持鼠标/触控板/数位笔、`touch-action: none`、二次贝塞尔平滑插值与按题缓存），点阵纸背景自适应浅色与深林暗色双主题，导出时统一生成 2x 高对比度白底黑字 PNG 以最大化多模态视觉 OCR 识别率；工具栏支持笔/橡皮、墨黑/青禾绿/批注红、细/中/粗三档笔宽、撤销/重做（`Ctrl+Z`/`⌘Z`）、清空、下载 PNG 与 **`截图附入演草纸批改`**。
  - `ExamCenterView.tsx` 答题流接入 `演草纸画板`（宽屏双栏、窄屏自动停靠、快捷键 `S` 切换，主观题一键将画板白底 PNG 附入答卷等待批改）以及全键盘快捷键（`1-4` 选 A–D、左右方向键切题、`S` 开关演草纸，输入框及弹窗打开时自动禁用）与底部 `<kbd>` 提示条。
  - `FlashcardView.tsx` 新增全键盘流操作（`Space` 翻面、`1-4` 或 `A/S/D/F` 提交 FSRS 评分、`R` 朗读发音、左右方向键切卡，弹窗或输入框聚焦时自动暂停）及浅/深双主题高对比度 `<kbd>` 快捷键指引带。
- **首页「极简开工」单任务聚焦模式与设置页 5 大分类标签重构 (`src/components/dashboard/DashboardView.tsx`, `src/components/settings/SettingsView.tsx`, `src/data/seedData.ts`, `src/services/storage.ts`)**：
  - 首页顶栏新增 **`全局作战台` (`full`) / `极简开工` (`focus_first`)** 切换开关并持久化；`focus_first` 模式自动计算当前唯一最高优先级 **Next Best Action**（进行中专注 → FSRS 遗忘抢救 → 未履约早读背词 → 待办计划 → 推荐科目刷题），以单主按钮 **`立即开始 45 分钟沉浸专注`** 消除决策疲劳，并兼容空闲暂停恢复横幅与 P0 零记录纯净空态。
  - `SettingsView.tsx` 由长滚动墙重构为 5 大分类标签（`外观与专注` / `自律与督学` / `AI 与识图` / `资料与云同步` / `档案与版本`），保留全部原有卡片与全站深链锚点自动切页滚动能力，并在 `自律与督学` 新增空闲自动暂停与多屏深林遮罩开关、在 `档案与版本` 新增「7 天本地时间机器」内联两步确认安全恢复卡片。
- **v2.7.0 自动化验证套组 (`scripts/test-v27.mjs`, `package.json`, `src/services/updateChecker.ts`, `AGENTS.md`)**：
  - 新增 `npm run test:v27`，覆盖 Win32 常驻监听脚本结构与网课白名单不变量、滚动备份文件名防穿越与 7 天保留策略、费曼流式回退增量 `onChunk` 与诚实 `builtin` 归因，以及新档默认 `idlePauseMinutes: 5` / `multiMonitorLockMask: true` / `dashboardMode: 'full'` 与迁移兼容校验。

## [2.6.0] - 2026-12-26

Production Reliability, Honesty & Sustainable 357-Day Study Upgrade: **P0 Formal Zero-Start Profile vs Demo Separation + Non-Destructive v3→v4 Migration + Honest Multimodal OCR Disclosure**, **P1 GitHub Actions Auto-Packaging Fix (Runs `51908191397` & `51908155124`) + Honest Verification Matrix**, and **P2 Full Question-Bank Audit & Supplementation + Sustainable Batch Import/Export Pipeline (JSON / Markdown / CSV)**.

### Added
- **P0 正式零记录新档 vs 演示体验档案严格分离与 v3→v4 无损升级 (`src/types/index.ts`, `src/data/seedData.ts`, `src/services/storage.ts`, `src/store/useStudyStore.tsx`, `scripts/test-p0-migration.mjs`)**：
  - 全新安装默认采用 `createFreshFormalStudyState()`（`profileMode: 'formal'`、`version: 4`、`catalogRevision: 260`）：学习打卡、错题、模考与热力图全部零记录起步，同时 100% 保留全部课程考纲、全量官方题库、269 张闪卡与公式/长难句/作文模板；`webhookConfig.enabled` 默认严格为 `false`。
  - 新增显式 opt-in `createDemoStudyState()`（`profileMode: 'demo'`）及切换前本地安全备份（`savePreSwitchBackup` / `restorePreSwitchBackup`），在首次向导 Step 1、顶部琥珀提示条（`AppShell.tsx`）、侧边栏档位徽标（`Sidebar.tsx`）与设置页档案控制区提供一键切换与零损恢复；零记录仪表盘与学情档案全面适配纯净空态（零 `NaN`、零模拟假数据）。
  - `storage.ts` 升级至 `CURRENT_SCHEMA_VERSION = 4`，同时兼容读取 `v4` 与旧版 `v3` 存储，对老用户已有真实学习进度、自定义课程/笔记/错题与 API 配置实行严格无损迁移，并按 ID 自动追加合并新版官方补强题库；新增可复现自动化测试脚本 `npm run test:p0`。
- **P0 拍照识题与演草纸批改多模态视觉能力诚实披露 (`OnboardingWizard.tsx`, `SettingsView.tsx`, `ExamCenterView.tsx`)**：
  - 在首次向导 Step 3、AI 引擎设置卡片、错题本「拍纸质错题入库」弹窗及数学主观题 `Ctrl+V` 演草纸区域显式说明：真实拍照识题与手写演草纸批改需配置支持多模态视觉能力的外部模型，未配置时离线模式不做虚假识图并明确标注 **`离线规则兜底（未进行真实图片 OCR）`**。
- **P2 全量题库深度校审、考纲补强与可持续批量补题管线 (`src/data/math2Bank.ts`, `src/data/english1Bank.ts`, `src/data/bioPoliticsBank.ts`, `src/data/supplementBank.ts`, `src/services/questionBankImport.ts`, `src/components/exam/QuestionBankManagerModal.tsx`, `scripts/audit-question-bank.mjs`, `docs/QUESTION_BANK_AUDIT.md`)**：
  - 新增 `npm run audit:bank` 自动化校审脚本，逐题复核原有 156 道题库并修正全部格式与内容缺陷：数学二修复 5 处题目及 9 处节点/公式裸露 `**`（全部 60 题独立复算 0 数学错误）；英语一修复 `q-e1-40` 评分档位倒置、3 处 `highlightSentence` 标点失配、`Silicon Valley` 大小写及 22 处反引号格式；南大生物学修复 `q-bio-26` 裸露 `**` 并规范 4 题行内 KaTeX；考研政治修复 4 题裸露 `**`。
  - 新增 `supplementBank.ts` 补强 **64 道高收益考研题**，官方题库从 **156 题扩充至 220 题**（全部 38 个考纲节点均 ≥ 4 题）：数学二 `60 → 80 题`（单选 35 / 多选 13 / 解答 32）、英语一 `42 → 58 题`（补强完形 4 / 长难句 2 / 新题型 3 / 翻译 3 / 作文 4）、南大生物学 `30 → 46 题`（补强酶动力学、表观遗传、信号转导、细胞周期与实验设计题）、考研政治 `24 → 36 题`（覆盖全部 8 模块高频多选与分析题）；全量通过 **2,965 处 KaTeX 表达式**（`throwOnError: true`）与 **119 处纯 `.latex` 字段** 0 报错校审（详查 `docs/QUESTION_BANK_AUDIT.md`）。
  - 测评中心新增 **「题库管理与批量补题」** 弹窗，支持 **JSON / Markdown / CSV** 批量导入（实时 KaTeX 校验预览 + 自动去重 + 按套卷 `sourceTag` 一键开练）及一键导出分享，配合 `AGENTS.md` 中的标准格式定义支持 Antigravity 持续批量扩题。
- **P1 诚实验证矩阵与协作指南升级 (`docs/VERIFICATION_MATRIX.md`, `AGENTS.md`, `WINDOWS_GUIDE.md`, `MAC_GUIDE.md`, `README.md`)**：
  - 新增 `docs/VERIFICATION_MATRIX.md`，严格区分「macOS 本机已实测项（构建、迁移测试、题库校审、CI Tag 模拟打包、二进制结构与 SHA-256、macOS 隔离启动持久化、Playwright 双主题 E2E）」与「Windows 11 实体机未实测验收清单与远端 GitHub Actions 待触发说明」。
  - `AGENTS.md` 同步升级至 `v2.6.0`，补充 P0 档案/迁移/隐私安全红线与 P2 批量导入 JSON / Markdown / CSV 完整 Schema 规范。

### Fixed
- **P1 修复 Windows 11 与 macOS GitHub Actions 自动打包 `GH_TOKEN` 崩溃 (`electron-builder.yml`, `package.json`, `.github/workflows/release-all.yml`, `.github/workflows/build-windows.yml`)**：
  - 根因定位（Runs `51908191397` & `51908155124`）：`electron-builder` 在检测到 CI / Tag 上下文后自动尝试发布 GitHub Release，因未传入 `GH_TOKEN` 而在打包完成后报错退出。
  - 实施四层修复：`electron-builder.yml` 顶层增加 `publish: null`；`package.json` 的 `dist:win` / `dist:mac` 显式附加 `--publish never`；`.github/workflows/release-all.yml` 与 `.github/workflows/build-windows.yml` 的打包步骤显式传入 `--publish never`、`CSC_IDENTITY_AUTO_DISCOVERY: "false"` 与 `GH_TOKEN: ""`，仅由下游 `publish-release` 通过 `GITHUB_TOKEN` 执行 `softprops/action-gh-release@v2`，同时为 `sha256sum` 添加 `nullglob` 与空列表防错保护。

## [2.5.0] - 2026-12-26

P3 Open-Source & Antigravity AI Collaboration Infrastructure upgrade: **GitHub Releases Online Update Checker**, **Automated Multi-Platform Tag Release CI**, and **AI Collaboration & Tri-Platform Docs (`AGENTS.md`, `CONTRIBUTING_WITH_AI.md`)**.

### Added
- **GitHub Releases 在线版本检查更新 (`src/services/updateChecker.ts`, `src/components/layout/Sidebar.tsx`, `src/components/settings/SettingsView.tsx`)**：
  - 新增 `updateChecker.ts`，支持向 `CquKeith/qinghe-study-os` GitHub Releases API 发起 8 秒超时保护与 `sessionStorage` 会话缓存的静默版本检测、语义化版本比对（`compareSemver`）及跨平台安装包资产自动归类（Windows `.exe`/`.zip`、macOS `.dmg`/`.zip`），无网络或限流时静默降级不阻塞启动。
  - 侧边栏底部展示当前 `v2.5.0` 版本号，发现新版时亮起青禾绿 `新版 vX.Y.Z` 徽标并支持一键平滑定位至设置页更新卡片；设置页新增「版本与在线检查更新（GitHub Releases）」卡片（`#app-update-settings`），支持手动强制检查、展示更新日志、一键直达 Win11 `.exe` / Mac `.dmg` / Releases 下载页及源码/AI 协作文档入口。
- **多端标签自动构建与 GitHub Release 发布流水线 (`.github/workflows/release-all.yml`)**：
  - 监听 `v*.*.*` 标签推送与 `workflow_dispatch` 手动触发，并行在 `windows-latest` 与 `macos-latest`（Node 24）执行 `typecheck`、`build`、`build:electron` 及 `dist:win` / `dist:mac`，并通过 `softprops/action-gh-release@v2` 自动汇总发布 `.exe` / `.dmg` / `.zip` 安装包与 `SHA256SUMS.txt` 校验清单。
- **开源与 Antigravity AI 协同开发文档 (`AGENTS.md`, `CONTRIBUTING_WITH_AI.md`)**：
  - 新增 `AGENTS.md`，完整记录目录所有权矩阵、`src/types/index.ts` 核心类型契约、KaTeX 公式渲染规范、Botanical Precision 浅色 × 深林护眼双主题令牌规则（仅用 `@phosphor-icons/react`、零原始 Emoji）、Electron IPC 安全边界（白名单路径校验、系统关键进程保护、Hosts 崩溃恢复与紧急逃生快捷键）及新题库/新模块/新 IPC 扩展指南。
  - 新增 `CONTRIBUTING_WITH_AI.md`，面向使用 Antigravity / Gemini CLI / Codex 的协作者提供从 `git clone` 到实战提示词模板与 PR/发版流程的中文入门手册。

### Changed
- **全平台文档同步升级至 `v2.5.0` (`README.md`, `WINDOWS_GUIDE.md`, `MAC_GUIDE.md`)**：全面同步在线网页版地址、GitHub Releases 下载入口及 `v2.2.0–v2.5.0` 新增功能清单与使用说明。

## [2.4.0] - 2026-12-26

P2 Exam-Simulation & Cross-Device Mastery upgrade: **Full 3-Hour Kaoyan Mock Exam Hall + NJU Biology Score Benchmarks**, **Hands-Free Audio Loop Flashcard Mode**, and **Free Cross-Device Cloud Sync (Jianguoyun WebDAV & GitHub Private Gist)**.

### Added
- **3 小时考研全真模拟考场与南大生物学目标分数线对照 (`src/components/exam/FullMockExamModal.tsx`, `ExamCenterView.tsx`, `src/services/fsrs.ts`, `useStudyStore.tsx`)**：
  - 测评中心新增「全真模拟考场（3h）」标签页，内置 **考研数学二全真模拟（150 分 · 180 分钟 · 08:30–11:30 节奏，单选 50 分 / 多选概念 30 分 / 解答证明 70 分）** 与 **考研英语一全真模拟（100 分 · 180 分钟 · 14:00–17:00 节奏，词汇完形 15 分 / 阅读理解 40 分 / 长难句翻译 15 分 / 大小作文 30 分）**。
  - 全屏模拟考场支持 180 分钟实时倒计时（含暂停与低余时提醒）、分模块题型导航、KaTeX 公式渲染、英语阅读分屏查词加闪卡，以及数学主观题 `Ctrl+V` / `⌘V` 粘贴与上传演草纸批改。
  - 交卷后即时生成 **南京大学生物学目标分数线对照诊断报告**（对照 `英语一 55+ / 稳线 72+`、`数学二 90+ / 稳线 115+`、`总分 340+ / 稳线 375+`），可视化展示分题型得分率与 Top-3 高 ROI 提分考点，并自动归档至历次全真模考成绩与错题/热力图记录。
- **闪卡「磨耳朵自动连播听背模式」 (`src/components/flashcards/FlashcardView.tsx`)**：
  - 闪卡背诵台新增「磨耳朵连播」控台（开启/停止、暂停/继续、`0.8x` / `1.0x` / `1.2x` 倍速与循环播放）。
  - 自动按「英文读词 2 遍（英/美音）→ 停顿 1.6s → 自动翻面 → 中文朗读核心释义与熟词僻义 → 停顿 1.8s → 顺滑切换下一张」节奏解放双手听背；兼容生物名词与数学公式卡（自动清洗 LaTeX 读音），切换卡组或退出时彻底清理语音队列与定时器。
- **跨设备免费云同步：WebDAV 坚果云 / GitHub 私有 Gist (`electron/main.ts`, `electron/preload.ts`, `src/services/desktopBridge.ts`, `src/services/cloudSync.ts`, `SettingsView.tsx`, `useStudyStore.tsx`)**：
  - Electron 主进程新增无 CORS 限制的 `cloud:request` IPC（校验协议与 `GET`/`PUT`/`POST`/`PATCH`/`MKCOL` 方法、20 秒超时与 15 MB 响应上限），Web 端支持直连 GitHub 私有 Gist 并为 WebDAV 跨域场景提供清晰提示。
  - 支持 **WebDAV（默认预填坚果云 `https://dav.jianguoyun.com/dav/`、UTF-8 Basic Auth 与自动 `MKCOL` 建目录）** 与 **GitHub 私有 Gist（自动创建/更新 `qinghe-study-os-backup.json`）**，上传快照前自动脱敏本地敏感凭据，拉取恢复时保留本机云同步凭证；设置页新增独立配置卡片与一键「上传到云端快照」/「从云端拉取恢复」。

## [2.3.0] - 2026-12-26

P1 Strong Social Supervision & Daily Contracts upgrade: **Guardian Remote Supervision Webhook (Feishu / WeCom / DingTalk / Custom JSON)**, **Morning Vocab & Evening Review Daily Study Contracts**, and **FSRS Memory Rescue Alerts + Native OS Desktop Notifications**.

### Added
- **哥哥远程督学 Webhook 推送引擎 (`electron/main.ts`, `electron/preload.ts`, `src/services/desktopBridge.ts`, `src/services/webhookNotifier.ts`, `SettingsView.tsx`, `useStudyStore.tsx`)**：
  - 支持 **飞书机器人**（原生 `msg_type: 'post'` 富文本）、**企业微信**（`markdown`）、**钉钉机器人**（`markdown`）与 **自定义 JSON Webhook** 4 种推送通道；Electron 主进程新增无 CORS 限制的 `webhook:send` IPC（校验 `http(s)://` 协议、10 秒 `AbortController` 超时、精确解析飞书 `code`/`StatusCode` 与企微/钉钉 `errcode`），Web 端提供 `fetch` 降级与 CORS 提示。
  - 支持三大自动化督学事件：**触发紧急破戒立即实时告警**（自动接入 `emergencyEscapeLock`）、**每晚定时推送学习战报**（默认 `22:30`，每日防重复）与 **晚间未打卡催学提醒**（默认 `22:00`）。
  - 督学设置页新增独立「哥哥远程督学 Webhook」配置卡片：支持掩码式 Webhook URL 输入与显隐切换、督学人称呼、一键「发送测试战报」与「立即推送今日战报」，并保留最近 5 条投递日志（时间戳、事件类型、成功/失败状态徽标与错误摘要）。
- **早读背词 / 晚间复盘每日学习契约 (`DashboardView.tsx`, `SettingsView.tsx`, `useStudyStore.tsx`)**：
  - 首页新增「今日学习契约 & 遗忘抢救」实时状态卡片，展示 **早读背词契约**（实时进度 `今日背词 / 目标词数` + `已履约` 徽标或一键「去早读背词」）与 **晚间复盘随堂考**（默认 `21:00` 到点桌面提醒 + `已履约` 徽标或一键「立即复盘测」），背词、交卷与费曼学习完成后自动盖章打卡；卡片附带可点击跳转设置的 Webhook 布防状态芯片。
- **FSRS 记忆临界预警、原生桌面通知与 3 分钟抢救 (`electron/main.ts`, `DashboardView.tsx`, `SettingsView.tsx`, `useStudyStore.tsx`)**：
  - 基于实时 FSRS 记忆保持率自动监测跌破阈值（默认 `< 70%`）的知识点与闪卡，Electron 主进程新增 `notify:show` 原生操作系统通知（点击自动拉起并聚焦主窗口），后台周期调度内置 4 小时冷却防打扰机制，设置页支持「立即推送遗忘抢救桌面提醒」实测。
  - 首页实时展示待抢救条目数量与最低保持率，提供一键「3 分钟立即抢救」（`startMemoryRescueDrill`），针对临近遗忘的知识点快速发起定向小测或跳转待抢救闪卡。

## [2.2.0] - 2026-12-26

P0 Real-World Study Workflow upgrade: **Bilibili / Video Lecture Study-Title Whitelist**, **Paper-Book Mistake Photo / Clipboard OCR + Isomorphic Variant Questions**, **English I Reading Word Lookup + 1-Click Flashcard**, and **Large PDF / Lecture Selective Chapter Decomposition**.

### Added
- **B站 / 网课学习标题白名单精准放行 (`electron/monitor.ts`, `SettingsView.tsx`, `DashboardView.tsx`, `useStudyStore.tsx`)**：
  - 内置 21 项考研高频网课标题白名单关键词（高数/线代/数学二/武忠祥/汤家凤/张宇/考研英语/唐迟/田静/生物化学/分子生物学/细胞生物学/王镜岩/南京大学/考研政治/肖秀荣/徐涛/腿姐/网课/真题讲解/公开课），浏览器或 B 站桌面端播放命中学习标题的网课时自动按白名单放行并展示命中关键词遥测，未命中的娱乐分区/主页仍按黑名单拦截。
  - 严格锁定独立游戏客户端（`Steam`、`LeagueClient`、`Valorant`、`YuanShen`、`WeGame` 等）与游戏商店域名，无论窗口标题是否包含学习关键词均强制黑名单拦截。
  - 督学设置页支持随时增删改学习标题白名单与一键恢复默认（专注期内黑名单删除锁定策略保持不变），并在 Hosts 拦截提示中说明 B 站标题级放行机制；首页督学卡片新增白名单生效状态徽标与「模拟 B站听高数课（白名单放行）」演示入口。
- **纸质书错题拍照 / `Ctrl+V` 剪贴板一键入库 + 自动生成 2 道同构变式题 (`src/services/aiAgent.ts`, `ExamCenterView.tsx`, `useStudyStore.tsx`)**：
  - 错题本顶栏新增「拍纸质错题入库」弹窗，支持选择课程、上传/拖拽图片或直接 `Ctrl+V` / `⌘V` 粘贴截图，并可附带考点提示与个人笔记。
  - 接入多模态 Gemini / OpenAI 视觉 OCR 与考研离线兜底引擎，自动结构化提炼原题与错题记录入 FSRS 复习队列、附带显式 AI 引擎归因徽标，并即时生成 2 道同构变式题支持一键「立即做这 2 道变式题巩固」。
- **英语一阅读理解划词即查 + 一键加入 FSRS 闪卡库 (`src/services/aiAgent.ts`, `ExamCenterView.tsx`, `useStudyStore.tsx`)**：
  - 升级分屏阅读器 `PassageReaderCard`，支持双击或划选英文单词即时查词（零延迟闪卡库命中 → 内置 185 词考研阅读高频词表与词形还原 → 在线 AI → 离线兜底），阅读卡底部无溢出浮栏展示音标、词性、核心释义与真题「熟词僻义」提示，支持一键「加入英语闪卡库」或识别「已在闪卡库」。
- **大 PDF / 讲义目录识别与分章勾选按需拆解 (`src/services/documentParser.ts`, `CurriculumView.tsx`, `useStudyStore.tsx`)**：
  - 扩展本地 PDF 解析上限至 120 页 / 160,000 字，自动识别目录章节并构建 `chapterSections`（无标题 PDF 自动按约 8 页智能分块）。
  - 在「新增自选学习内容」抽屉与「本地文件夹」预览面板双双接入分章勾选器（支持全选 / 仅选前 2 章 / 清空、展示页码范围、字数与 Token 节省估算），通过 `buildParsedDocFromSelectedChapters` 按需传入课程 AI 拆解与本地讲义随堂考出题。

## [2.1.0] - 2026-12-26

Direct response to Windows 11 user feedback: **Dynamic Latest Gemini Model Discovery & Custom Base URL**, **Honest AI Connection Status + Live Diagnostic Chat + Full-Surface Engine Attribution**, and **Local PC Study Folder Vault** (Antigravity & Obsidian friendly) across macOS ARM64, Windows 11 x64, and Web PWA.

### Added
- **动态最新 Gemini 模型发现、自由模型输入与自定义中转 Base URL (`src/services/aiAgent.ts`, `SettingsView.tsx`, `OnboardingWizard.tsx`)**：
  - 彻底移除已退役的 `gemini-1.5-pro` / `gemini-2.0-flash` 预设，默认升级为 `gemini-flash-latest`、`gemini-pro-latest`、`gemini-2.5-flash`、`gemini-2.5-pro`、`gemini-2.5-flash-lite`（旧配置自动无损迁移至 `gemini-flash-latest`）。
  - 将固定下拉框升级为**自由文本模型 ID 输入框** + **快捷芯片**，并新增 **`一键拉取最新可用模型`**（实时请求 `GET /v1beta/models` 或 OpenAI `/models`，自动过滤非文本生成模型并按 `4 -> 3 -> 2.5 -> latest` 最新代际优先排序）以及可选 **`自定义 Gemini API Base URL`**（适配中转/代理站点）。
- **诚实 AI 连通状态、实测对话验证盒与全链路引擎归因徽标 (`Sidebar.tsx`, `SettingsView.tsx`, `CurriculumView.tsx`, `FeynmanTutorModal.tsx`, `ExamCenterView.tsx`, `useStudyStore.tsx`)**：
  - 侧边栏底部 AI 状态胶囊不再“配置即假绿”：严格区分 `内置离线引擎`（灰）、`Gemini · 待验证`（琥珀黄，修改 Key/模型/端点后立即重置）、`Gemini 异常 · 走内置`（警示红，点击直达排查）与 `Gemini · <model> 已连通`（青禾绿）。
  - 新增 **「实测对话验证（一眼确认是不是真 Gemini）」** 面板：发送自定义或默认 LaTeX 诊断题，绝不静默回退，清晰展示 **`真实 Gemini API 实时响应`**（含模型名、HTTP 状态码、实测延迟 `ms` 与 KaTeX 渲染正文）或 **`调用失败（当前未走真实 Gemini）`**（附 404 退役模型一键拉取/切回 `gemini-flash-latest` 恢复按钮）。
  - 在 **课程/本地讲义 AI 拆解结果**、**费曼 AI 导师弹窗（顶栏 + 每轮回复 + 底栏）** 与 **随堂考/测评阅卷结果** 全面展示显式引擎归因徽标（`真实 Gemini (<model>) · <耗时>` vs `内置离线引擎（原因：...）`）。
- **本地电脑学习文件夹资料库 (`electron/main.ts`, `electron/preload.ts`, `src/services/desktopBridge.ts`, `CurriculumView.tsx`, `useStudyStore.tsx`)**：
  - 课程与资料库新增第 5 个标签页 **`本地文件夹`**，可直接挂载电脑硬盘中的备考目录（如 `D:\28考研资料\`），原文件留存本地硬盘，与 **Antigravity / Obsidian** 无缝双向共用。
  - Electron 主进程新增 5 项带白名单路径校验的安全 IPC（`vault:select-folder` / `vault:scan-folder` / `vault:read-file` / `vault:write-markdown` / `vault:open-explorer`），递归扫描 5 层目录（支持 `.pdf` / `.md` / `.markdown` / `.txt` / `.png` / `.jpg` / `.jpeg` / `.webp`），按一级子目录自动分组；Web 浏览器模式亦完整支持 `<input webkitdirectory>` 挂载与内存文件读取。
  - 右侧新增 **本地文件预览与 AI 联动面板**：支持 PDF/MD/TXT 正文分章提取与演草纸图片预览，提供 **`AI 拆解加入课程与排期`**、**`基于此讲义立即出随堂考`**（直通测评中心交卷阅卷）以及 **`同步笔记到此文件夹`**（原子回写 `<目录>/青禾同步笔记/28考研笔记归档.md`）。

### Changed
- **三端发布包同步升级至 `v2.1.0`**：重建并验证 `QingHe-StudyOS-2.1.0-mac-arm64.dmg/.zip/.app`、`QingHe-StudyOS-2.1.0-win-x64-portable.exe/nsis.exe/.zip` 与 `QingHe-StudyOS-2.1.0-web-static.zip`，同步更新 `README.md`、`WINDOWS_GUIDE.md`、`MAC_GUIDE.md`。

## [2.0.0] - 2026-12-26

Official Tri-Platform Release (**macOS Apple Silicon + Windows 11 x64 + Web Propagation Edition**) with full deployment documentation and CI/hosting configs.

### Added
- **三端正式发布构建与验收（`release/`）**：
  - **macOS Apple Silicon (`arm64`)**：`QingHe-StudyOS-2.0.0-mac-arm64.dmg`（`hdiutil verify` 通过）、`QingHe-StudyOS-2.0.0-mac-arm64.zip` 及内置原生 `.icns` 图标与 `app.asar` 的 `.app`（实机冷启动与持久化写入验证通过）。
  - **Windows 11 (`x64`)**：`QingHe-StudyOS-2.0.0-win-x64-portable.exe`、`QingHe-StudyOS-2.0.0-win-x64-nsis.exe`、`QingHe-StudyOS-2.0.0-win-x64.zip` 与 `PE32+ x86-64` 解包产物。
  - **Web 网页传播版（PWA / 静态包）**：`QingHe-StudyOS-2.0.0-web-static.zip`（由 `dist-web/` 打包，完整包含离线 KaTeX 字体、`manifest.webmanifest` 与本地 `pdf.worker.min.mjs`，Playwright 零报错验收通过）。
- **macOS 与 Web 部署文档**：
  - 新增 `MAC_GUIDE.md`：涵盖 `.dmg`/`.zip` 安装、未签名应用首次打开指引（右键打开 / `xattr -cr`）、浏览器标签页监测所需辅助功能与自动化权限、快捷键速查及本机数据目录说明。
  - 新增 `WEB_DEPLOY_GUIDE.md`：覆盖 10 秒拖拽部署（Netlify Drop / Cloudflare Pages）及自动化托管流程。
- **开箱即用 Web 托管配置**：新增 `.github/workflows/deploy-web.yml`（GitHub Pages 自动部署）、`vercel.json` 与 `netlify.toml`。

### Changed
- **文档与版本同步**：将 `package.json` 版本号升级至 `2.0.0`，全面更新 `README.md`（全功能矩阵、38 节点 / 156 题 / 269 闪卡 / 56 公式 / 32 长难句 / 8 作文模板 / 6 阅读真题文章清单与 `v1.0.0 -> v2.0.0` 演进路线）及 `WINDOWS_GUIDE.md`（同步 `2.0.0` 产物体积与安装说明）。

## [1.3.0] - 2026-12-26

Full 10/10 Playwright E2E and 18-Screen Light + Deep Forest Dark Dual-Theme Visual Audit Polish Release.

### Fixed
- **`⌘K` 全局速查面板公式渲染 (`src/components/common/CommandPalette.tsx`)**：将搜索结果标题、副标题与次级标签统一接入 `<MathText />`，彻底消除搜索数学二公式与考点时的原始 `$...$` 泄漏。
- **Vite 开发态依赖扫描隔离 (`vite.config.ts`)**：新增 `optimizeDeps: { entries: ['index.html'] }`，避免执行 `npm run build:web` 生成 `dist-web/` 后 `npm run dev` 误扫构建产物报错。
- **闪卡侧栏速览公式渲染与焦点环样式 (`src/components/flashcards/FlashcardView.tsx`)**：右侧 Deck Explorer 预览区由去 `$` 文本改为 `<MathText />` 实时渲染 KaTeX，并将卡组切换按钮与列表行的默认浏览器蓝色焦点框统一替换为青禾绿 `focus-visible:ring-[#1B7F5C]/50`。
- **费曼 AI 内置评估器公式截断与交互排版 (`src/services/aiAgent.ts`, `src/components/curriculum/FeynmanTutorModal.tsx`)**：
  - 新增 `truncateLatexSafe` 截断工具防止在 `$...$`/`$$...$$` 内部腰斩公式，并修正错别字 `被抠分` → `被扣分`。
  - 提交第 1 轮作答后自动折叠「核心考点与公式参考」区域（保留按需展开开关），展开态采用独立边框内滚动容器并优化对话区顶部留白，消除公式字形与气泡边框裁切。
- **随堂练习主观题与演草纸批改覆盖 (`src/services/fsrs.ts`)**：优化 `assembleAfterClassQuiz` 组卷策略，在包含主观题的知识点下固定搭配至多 2 道客观题 + 1 道主观题，确保数学二「支持演草纸批改」节点稳定展示 `Ctrl+V` / `⌘V` 粘贴演草纸入口。
- **数学二公式与闪卡标题规范化 (`src/data/math2Bank.ts`)**：将全部 12 处含原始 ASCII 幂次/根号（如 `1^∞`、`e^x`、`sqrt(...)`）的公式标题及派生闪卡正面统一升级为行内 KaTeX 语法（`$1^\infty$`、`$e^x$` 等），通过 100% 严格 KaTeX 编译校验。
- **28 考研倒计时副标题日期感知 (`src/components/dashboard/DashboardView.tsx`)**：根据当日日期动态切换启程文案（`2026-12-26` 起展示「备考正式启程 · 每日稳步推进」，此前展示「明日正式起跑」）。

## [1.2.0] - 2026-12-26

Complete 6-Route Study Workspace, FSRS Flashcard Studio, 60-Day Analytics Heatmap, Fullscreen Focus Studio + Procedural Ambient Audio, 4-Tab Resource Vault + Local PDF Import, Multi-Turn Feynman Tutor, Global `⌘K` Command Palette, Light + Deep Forest Dark Theme System, and Web PWA Edition.

### Added
- **双主题视觉系统（浅色学术 × 护眼深林夜间模式 `src/styles/index.css`）**：在 `:root` / `[data-theme="light"]` 与 `[data-theme="dark"]` 上建立全套语义化 `--qh-*` 变量体系，并完成旧版 Tailwind 颜色类、KaTeX 公式与 Recharts 图表/Tooltip 的深色高对比度自动适配；支持 `index.html` 首屏防闪烁预同步与 Electron 悬浮 HUD 主题联动。
- **6 路由侧边栏、网页体验版横幅与下载对比弹窗 (`Sidebar.tsx`, `AppShell.tsx`, `DownloadModal.tsx`)**：
  - 升级全站 6 路由导航（今日督学 / 课程与资料库 / 闪卡背词含待复习徽标 / 测评与错题 / 学情档案 / 督学与设置），新增 `⌘K / Ctrl+K` 速查栏、深浅主题一键切换、白噪音状态胶囊。
  - 非 Electron 浏览器环境下展示可关闭的「在线网页体验版」顶栏并拉起 `DownloadModal`，清晰对比 macOS Apple Silicon (`.dmg`/`.app`)、Windows 11 (`portable.exe`/`nsis.exe`) 与网页版，支持跨端 JSON 备份迁移指引与一键复制分享文案。
- **全局 `⌘K / Ctrl+K` 跨库速查面板 (`CommandPalette.tsx`)**：实时全文检索全部 38 个知识节点、56 条数学二公式（KaTeX 预览）、168 个英语一高频词（IPA + 真题熟词僻义）、32 句长难句及 7 项快捷指令，支持 `↑/↓/Enter/Esc` 纯键盘操控。
- **全屏沉浸自习室 (`FocusStudioModal.tsx`)**：大尺寸 SVG 环形进度计时与 `tabular-nums` 倒计时、KaTeX 任务标题、内置 5 档离线 Web Audio 白噪音合成控制面板（静音 / 深夜雨声 / 图书馆 / 森林溪流 / Alpha 专注 + 音量滑块）、快捷切题与一键完成进入随堂考。
- **考研 FSRS 闪卡背诵台 (`FlashcardView.tsx`)**：
  - 支持 4 大卡组（英语一高频词 168 / 数学二必背公式 56 / 南大生物名词 45 / 自定义闪卡）、每日目标进度条（20/30/50/80 可调）与支持实时 KaTeX 预览的自定义建卡弹窗。
  - 双列工作台：左侧翻卡主舞台支持 `motion/react` 平滑翻面、Web Speech API 英/美式真人朗读、真题熟词僻义高亮、数学默写/看式双模式、FSRS 四档精确间隔预览与 `Space / 1-4 / R` 键盘快捷键；右侧支持实时搜索、条件筛选与分页速跳。
- **课程知识树、4 标签资料宝库、本地 PDF 导入与多轮费曼导师 (`CurriculumView.tsx`, `FeynmanTutorModal.tsx`)**：
  - 新增 4 标签资料宝库：课程知识树与排期、数学二公式宝典（56 条，支持章节/五星筛选与一键加闪卡）、英语一长难句精析（32 句，支持隐藏译文自测）、英语一大小作文模板（Part A 4 篇 + Part B 4 篇，高分句与范文一键复制）。
  - 课程导入抽屉接入 `parseUploadedDocument`，支持拖放/选择本地 `.pdf` / `.md` / `.markdown` / `.txt` 讲义并预览页数、字数与自动识别章节后再进入 AI 拆解。
  - 每个知识节点新增「费曼 AI 追问」入口，拉起 2–3 轮苏格拉底追问弹窗，实时反馈理解度评分、追问提示与大师贴士，完成后同步更新节点掌握度与 FSRS 稳定性。
- **学情档案与 28 考研复盘中心 (`AnalyticsView.tsx`)**：
  - 顶栏一键导出 A4 错题复习卷（HTML/打印）、Obsidian Markdown 笔记归档与 JSON 数据备份。
  - 4 项核心 KPI、GitHub 风格 60 天青禾绿学习热力图（5 档强度 + 悬停/点击每日详情条）、Recharts 历次测评成长曲线（含右槽 80 分达标线）、四科掌握度对比/考研错因分布切换图、FSRS 记忆健康分布及自律破戒时间线。
- **测评中心、首页、设置页与 PWA 增强 (`ExamCenterView.tsx`, `ExamLockOverlay.tsx`, `DashboardView.tsx`, `SettingsView.tsx`, `public/manifest.webmanifest`, `index.html`)**：
  - 测评中心新增「英语一阅读专项（6 篇完整四段式文章 7/5 分屏阅读刷题）」与错题本一键导出 A4 错题卷；首页新增今日闪卡进度卡、14 天打卡微热力条与沉浸自习室入口；设置页新增外观主题、默认白噪音与快捷导出。
  - 新增 `public/manifest.webmanifest`（`#1B7F5C` / `standalone`）与完整 PWA/OG 元信息。

## [1.1.0] - 2026-12-26

Mega 28-Kaoyan Resource Library, Local PDF/Markdown/TXT Parser, Procedural Ambient Audio, Printable Exports, Multi-Turn Socratic Feynman AI, and v3 Store / 60-Day Heatmap Engine.

### Added
- **28 考研全科深度资源库（南京大学生物学方向）**：
  - **38 个核心知识节点**：数学二 12 讲（高数 9 讲 + 线代 3 讲）、英语一 8 讲、南大生物学专业课 10 讲、考研政治 8 讲，全量内置 KaTeX 公式与考点笔记。
  - **156 道高质量考研真题风格题库**：数学二 60 题（含分步评分细则 `gradingRubric`）、英语一 42 题（含 **6 篇完整四段式阅读理解原文**、词汇/长难句/新题型/大小作文）、南大生物学 30 题、考研政治 24 题。
  - **269 张 FSRS 记忆闪卡**：168 个英语一高频核心词（含音标、真题熟词僻义、词根词缀助记与学术例句）、56 张数学二核心公式卡、45 张南大生物学高频术语卡。
  - **数学二核心公式手册 & 英语一专项库**：56 条数学二高频公式（含使用技巧与易错避坑点）、32 句英语一经典长难句拆解、8 篇 Part A/B 大小作文高分模板。
- **纯本地文档解析引擎 (`src/services/documentParser.ts`)**：集成 `pdfjs-dist` 与 Vite `?url` Worker，100% 本地离线解析 `.pdf` / `.md` / `.txt` 讲义与大纲，自动识别中英文章节结构并无缝接入 AI 课程拆解。
- **纯离线 Web Audio 专注环境音合成器 (`src/services/ambientAudio.ts`)**：零外链实时合成雨声（`rain`）、自习室白噪（`library`）、森林微风（`forest`）与 Alpha 专注波（`alpha`），支持平滑淡入淡出与音量调节。
- **可打印 A4 错题卷与 Markdown 笔记归档 (`src/services/exportService.ts`)**：支持一键生成内置 KaTeX MathML 渲染与独立答案解析页的 A4 可打印错题复习卷 HTML，以及适配 Obsidian 的 YAML Frontmatter 全科笔记与公式手册 `.md` 归档。
- **多轮苏格拉底费曼 AI 导师 (`src/services/aiAgent.ts`)**：新增 `generateFeynmanFollowUp`，支持 2–3 轮追问式费曼教学对话（支持 Gemini API 及按学科定制的离线苏格拉底兜底引擎），完成后自动联动节点掌握度与 FSRS 调度。
- **v3 状态引擎、阶段感知排程与 60 天学习热力图**：
  - 升级本地存储协议至 `v3`（`qinghe_study_os_state_v3_kaoyan28`），预置 60 天历史 `heatmapHistory`、8 道跨科典型错题与 4 份周/月考成长报告（`68 -> 76 -> 82 -> 86`）。
  - `fsrs.ts` 新增闪卡调度（`reviewFlashcard` / `isFlashcardDue` / `previewFlashcardIntervals`）；`planner.ts` 支持基础/强化/冲刺三阶段分科配额动态排程。
  - `useStudyStore.tsx` 新增深浅主题切换、闪卡复习与自定义建卡、环境音控制、费曼多轮对话、错题卷/笔记导出及每日热力图自动记账。
  - `package.json` 新增 `build:web` 独立 Web 构建脚本；`src/types/index.ts` 与 `src/types/vite-env.d.ts` 完善 v1.1/v1.2 共享类型契约。

## [1.0.0] - 2026-12-25

Initial standalone cross-platform baseline migrated to `qinghe-study-os`.

### Added
- **28 考研核心课程体系（南京大学生物学方向）**：覆盖数学二（高等数学 + 线性代数）、英语一（阅读/真题拆分视图）、生物学专业课及考研政治核心知识节点、每日动态排程与 FSRS 记忆衰减调度。
- **KaTeX 数学公式渲染**：支持题目、解析与知识节点中的行内及块级 LaTeX 公式本地渲染。
- **Win11 + macOS 双端 Electron 防摸鱼督学引擎**：支持前台窗口与浏览器标签页活跃监测、白名单/黑名单识别、分心宽限倒计时、悬浮专注 HUD、开机自启与可选专注期 Hosts 拦截。
- **Lv.3 强制锁屏做题（Exam Lock）**：触碰分心红线后触发全屏强制做题锁屏、达标解锁、应急冷静逃生机制与违纪留痕。
- **原生桌面视觉与打包**：内置 1024×1024 Botanical Precision 图标及 macOS `.icns` 图标资源，支持 macOS Apple Silicon (`.dmg` / `.zip` / `.app`) 与 Windows 11 x64 (`portable.exe` / `nsis.exe` / `.zip`) 双平台打包。
- **3 步首次启动引导（Onboarding Wizard）**：引导配置考研目标院校与阶段、自律强度等级及 AI 评测接入模式（内置离线引擎 / Gemini API / Gemini CLI / OpenAI 兼容接口）。
