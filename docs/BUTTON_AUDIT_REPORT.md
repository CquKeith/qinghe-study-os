# 青禾学律 · QingHe StudyOS `v4.1.0` 实用度与 Windows 云端真跑闭环版全站逐按钮魔鬼验收报告（Button Audit Report）

> **验收红线与零容忍门禁**：全站每一个页面、每一个 Tab、每一个模块化面板、每一个弹窗与每一种终端视口（`1440×900` Light/Dark、`1280×720` Win11 150% DPI 矮屏、`390×844` 手机端、`landing.html`）均由自动化 Playwright 套件（`npm run test:e2e:buttons` → `tests/e2e/button-audit.spec.mjs`）真实点击并验证 DOM / 状态 / 文件下载 / 离线解析 / 持久化副作用，严格执行 **0 console error · 0 uncaught pageerror · 0 同源 HTTP 4xx/5xx · 0 横向溢出（`scrollWidth <= clientWidth + 2`）· 0 弹窗按钮裁切 · 0 `.katex-error` · 0 原始 `**` Markdown 残留 · 0 `NaN`/`undefined` 文本泄漏 · 清爽/专业双模式下均严格维持 6 项一级侧边栏导航（零新增菜单臃肿）· 5 大懒加载路由与新功能分包零白屏且 `HTTP 200` · 输入区 `Space`/`?`/`1`/`s` 键盘热键 100% 隔离**。

2026-12-28，本地 Chrome 全站逐按钮终验通过 **`322 / 322` 项（100%）**，其中真实按钮 / 控件交互 **`317 / 317` 项**；同时全部 **7 套 Playwright Web 端到端套件**（1 套 322 项全站逐按钮回归 + 6 套专项学习旅程 `first-week` / `daily-study` / `quiz-journey` / `exam-recovery` / `backup-weekly` / `pwa-offline`）、**Windows 运行时自测套件（`npm run test:win-runtime`，`5 / 5` PASS）** 以及 **Electron 桌面集成回归（`npm run test:e2e:electron`，`11 / 11` PASS，本机真实 `userData` 100% 零触碰）** 全部零退化绿灯通过。控制台报错、页面异常、同源请求失败和页面卫生缺陷均为 **0**。全量工程验证口径与「云端 `windows-latest` 自动化验证项 vs 实体笔记本人工复核项」划分详见[验证矩阵](./VERIFICATION_MATRIX.md)。

---

## 1. 验收总览（`v3.5.0` → `v3.9.0` → `v3.10.0` → `v4.0.0` → `v4.1.0` 演进）

| 验收维度 | `v3.5.0` 实测 | `v3.9.0` 实测 | `v3.10.0` 实测 | `v4.0.0` 实测 | `v4.1.0` 实用度闭环全量实测 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **总自动化检查项** | `232 / 232` | `273 / 273` | `286 / 286` | `305 / 305` | **`322 / 322`（100% PASS，新增 +17 项 `v4.1.0` 清爽双模式、浏览器原生 `.pptx` 离线解压、截屏收题设置、升级前保险备份与 Win11 防火墙排障验证）** |
| **真实按钮 / 控件交互步数** | `228 / 228` | `269 / 269` | `281 / 281` | `300 / 300` | **`317 / 317`（100% PASS，新增 +17 项真实按钮/控件交互）** |
| **Playwright Web 端到端套件** | 1 套按钮审计 | 7 套 | 7 套 | 7 套 | **`7 / 7` 套件 100% PASS**（`button-audit` `322/322` `299.5s` + `test:e2e:specialized` `6/6` `128.06s`，接入 `ci-quality.yml`） |
| **Electron 桌面集成 E2E** | — | — | — | `11 / 11` | **`11 / 11` PASS（`2.92s`，`main.cjs=387.2KB` + 10 核心 IPC + 3 截屏收题 IPC + 4 组加固 `BrowserWindow` + 隔离真机启动，真实 `userData` 100% 零触碰）** |
| **Windows 11 运行时自测** | — | — | — | — | **`5 / 5` PASS（`test:win-runtime`，`0.22s`，macOS 跑通 Win32 契约 + 真实 TCP 回环，并在 `build-windows.yml` 的 `windows-latest` 云端 Windows 实机跑通真 Win32 守护与 `test:e2e:electron`）** |
| **首屏主入口体积（Guard 8）** | `~5.2 MB` 单块 | `1.53 MiB` | `1.58 MiB` | `1.55 MiB` | **`1.58 MiB`（`1,659.84 kB` / `1,659,838 B` / gzip `573.12 kB`，`<= 1.80 MiB` 红线；`ScannedPdfPageModal` 懒分包 `8.39 kB`）** |
| **Vitest 单元测试套组** | 13 套件 / 96 用例 | 25 套件 / 198 用例 | 28 套件 / 222 用例 | 28 套件 / 222 用例 | **`30 套件 / 242 用例`**（全绿，新增 `officeDocAndScanPdf.test.ts` 与 `screenSnipAndUx.test.ts`） |
| **覆盖核心工作区 & 矮屏弹窗** | 12 模块 · 13 弹窗 | 13 模块 · 16 弹窗 | 13 模块 · 17 弹窗 | 13 模块 · 17 弹窗 | **13 模块 · 17 矮屏核心弹窗 + Win11 守卫 2.0 + `LanSnapModal` Win11 防火墙排障矮屏零裁切** |
| **覆盖视口与双主题** | + `landing` `v3.5.0` | + `landing` `v3.9.0` | + `landing` `v3.10.0` | + `landing` `v4.0.0` | **`1440×900` (Light + Dark) · `1280×720` · `390×844` + `landing.html` `v4.1.0`** |
| **控制台 / 页面 / 同源资源异常** | `0 / 0 / 0` | `0 / 0 / 0` | `0 / 0 / 0` | `0 / 0 / 0` | **`0 / 0 / 0`** |
| **DOM 卫生 / 裁切 / KaTeX / 泄漏缺陷** | `0` | `0` | `0` | `0` | **`0`** |
| **永久防回归门禁与历史回归** | `test:v35` | `guards (8/8)` | `guards (8/8)` | `guards (8/8)` | **`test:guards (8/8)` + `test:v35 (6/6)` + `test:win-runtime (5/5)` 全绿（Guard 1 校验 `v4.1.0` 中文日志 `7,759` 字符 · Guard 6 0 泄漏 · Guard 8 `1.58 MiB`）** |

---

## 2. 逐工作区 & 逐弹窗按钮实测清单（`v4.1.0` 全量 322 项）

> 下表逐模块记录 `tests/e2e/button-audit.spec.mjs` 真实点击的交互控件、断言副作用及覆盖的视口与主题。

### 2.1 全部 13 大模块实测按钮数与通过率明细

| 模块 / 工作区 | 实测检查项 | 真实按钮数 | 实测交互范围与核心断言 | 覆盖视口 & 主题 |
| :--- | :---: | :---: | :--- | :--- |
| **OnboardingWizard**（首次启动向导、档案隔离、读写容错与侧边栏零臃肿守卫） | `15 / 15` | `13` | 备考阶段切换（强化/冲刺/基础）、每日预算 `300m`、步骤前进/后退（Step 1 ↔ 2 → 3）、分心黑名单芯片 `B站` 切换、进入正式零记录新档（验证 `连续 0 天`、`0 道错题`、`data-profile-mode="formal"`）、**强断言 `aside nav[aria-label="主导航"] button` 严格等于 `6` 项且路由齐全（零新增一级菜单红线）**、42 天正式档读写/备份失败容错与跨日零重置保护、设置页切换演示体验档案、顶栏恢复正式零记录新档 | `1440×900` Light、`1280×720` |
| **LazyRoutes**（5 大懒加载次级路由零白屏与 HTTP 200 分片实测） | `5 / 5` | `5` | 依次切换 **课程与资料库（`CurriculumView-N6WPbXZA.js`）**、**闪卡背词（`FlashcardView-Blm-YgYk.js`）**、**测评与错题（`ExamCenterView-DGvaKOLL.js`）**、**学情档案（`AnalyticsView-DVj_C1rT.js`）**、**督学与设置（`SettingsView-Cw4uY_cy.js`）** 5 大 `React.lazy` 次级路由：断言 `<main>` 立即呈现有效业务内容、零持久卡死在 `[data-testid="view-suspense-fallback"]`、对应分片返回 **`HTTP 200`** 且 0 横向溢出 | `1440×900` Light |
| **Dashboard**（今日督学作战台 + **`v4.1.0` 清爽日常模式 vs 全功能模式切换**） | **`27 / 27`** | **`27`** | 保留全部 `v4.0.0` 模块化深度验真（51 周里程碑往返、极简开工/全局切换、水稻/拟南芥与 3D/2D 温室、悬浮督学条、A4 折叠小册、自习室/速查/`WeeklyReportModal`、`TodayTasksQueuePanel` 勾选/筛选/番茄条、`HeroTelemetryCardsPanel` 阶段重排、`SupervisionTakeoverCardPanel` 摸鱼告警恢复与 B 站白名单放行）；**新增 `v4.1.0` 清爽/专业模式深度验真（+4 真实按钮）**：点击 `[data-testid="sidebar-density-toggle"]` 切至 `'clean'` 并强断言 `aside nav[aria-label="主导航"] button === 6` 且里程碑/温室温和收起；点击 `[data-testid="sidebar-more-tools-toggle"]` 展开并收起二级工具面板（校验「南大复试舱」「产品展示页」完整显隐）；采集清爽模式首屏 `01-v41-dashboard-clean-1440.png` 后点击 `[data-testid="dashboard-expand-pro-btn"]` 展开全部作战台卡片并再次点击折叠归位 | `1440×900` Light、`1280×720`、`390×844` |
| **Curriculum**（知识树、**`v4.1.0` 浏览器原生 `DecompressionStream` `.pptx` 离线解析 & 清爽模式实验室折叠**、116 公式 / 82 长难句 / 16 范文 + 作文/小三门/2D/3D/酶动力学实验室） | **`89 / 89`** | **`89`** | **新增 `v4.1.0` 深度验真（+5 真实按钮/控件）**：在 `'clean'` 模式下校验 `bio_lab` / `lab_3d` 默认温和收起并采集 `02-v41-curriculum-clean-1440.png`，点击 `[data-testid="curriculum-advanced-labs-toggle"]` 展开 3D/生物实验室，再点击 `[data-testid="curriculum-switch-pro-btn"]` 一键恢复 `'pro'` 模式并复核主导航仍严格等于 `6` 项；打开 `AddCourseDrawer` 断言 `<input type="file">` `accept` 含 `.docx` 与 `.pptx`，在 Node 侧用 `zlib.deflateRawSync` 实时构建标准 DEFLATE 压缩 `.pptx`（2 页幻灯片 + 讲师备注）并上传至真实 Chrome，验证浏览器经原生 `DecompressionStream('deflate-raw')` 纯离线解压渲染 `[南大植物生理课件 · Slide 1]` / `[南大植物生理课件 · Slide 2]` 溯源徽章与备注正文（0 报错），随后清除解析卡片并 `ESC` 关闭；完整保留四科树/笔记/费曼 AI、116 公式/82 长难句/16 范文分页与 A4 手册、`EssayWritingStudioModal`、`Eng1SmallThreeModal`、`BioPathwayLab`、`ExperimentalDesignLab`、`BioAssayKineticsLab`、`Math3dLab` 5 场景、`Math2dInteractiveLab`、10 套 Blender 3D 标本与 6 套军火库 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **Flashcards**（模块化 FSRS 闪卡台 + 拼写隔离 + 磨耳朵连播 + 挖空带背） | `23 / 23` | `23` | 4 大卡组全切与每日目标切换（`50 → 30`）、翻面与 FSRS 四档评分、`VocabBankTablePanel` 筛选/搜索/清空、`AddFlashcardModal` 实时 KaTeX 预览与 `ESC` 关闭、`SpellingDictationPanel` 键盘事件隔离（`Space`/`?`/`1`/`s`）与逐字母对比、`FlashcardToolsPanel` 磨耳朵倍速/循环/启停、`VocabImportModal`、`ClozeRecitationModal` 4 源 / L1–L3 / 语速 / `ESC` | `1440×900` Light、`1280×720`、`390×844` |
| **ExamCenter**（测评中心、单题耗时热力图、仿真套卷、错题一题三变、整卷拆卷、计算道场、**`v4.1.0` 截屏收题按钮 + `LanSnapModal` Win11 防火墙一键排障**与南大复试舱） | **`53 / 53`** | **`53`** | **新增 `v4.1.0` 深度验真（+3 真实按钮）**：打开 `PaperMistakeModal` 点击 `[data-testid="paper-mistake-snip-btn"]` 校验 Web 端清晰贴图引导 Toast（0 报错、不误关弹窗）；进入 `LanSnapModal` 点击 `[data-testid="lan-firewall-troubleshoot-toggle"]` 展开抽屉并校验管理员 PowerShell 专用放行命令（`New-NetFirewallRule ... "QingHe StudyOS LAN Companion"`）完整可见；依次点击 `[data-testid="lan-copy-firewall-cmd-btn"]` 与 `[data-testid="lan-selfcheck-btn"]` 校验自检回执（0 `NaN`）并折叠收起；完整保留随堂测/演草纸/`ExamTimingReportCard`、3h 模考与 500 分雷达、2024–2026 懒加载仿真套卷、Mistake DNA 手术卷、错题 FSRS 与 `MistakeVariantModal`、小三门/作文双入口、`QuestionBankManagerModal` Tab 4 整卷拆卷、`CalcSpeedDrillModal`、`LanSnapModal` 4 合 1 推送与 `InterviewSimulatorModal` | `1440×900` Light、`1280×720`、`390×844` |
| **Analytics**（模块化学情档案：`WeeklyCoachCard` + 51 周周历 + 7 大分析面板 + `WeeklyReportModal`） | `32 / 32` | `31` | `WeeklyCoachCard` 懒加载诊断/下周补丁浅深双主题与一键应用/无损撤回、`SubjectMasteryPanel` 柱状↔雷达切换、`ExamGrowthCurvePanel`、`MistakeDnaAnalyticsPanel` 5 维错因聚焦、`StudyHeatmapPanel` 单日锁定、`DisciplineTimelinePanel` 筛选、`FsrsHealthPanel` 跳知识树、`BrotherWeeklyReport` 弹窗、A4 错题卷/Markdown/JSON 导出、`MilestoneCalendarCard` 51 周四阶段与 W1/W20/W51、`WeeklyReportModal` 浅/深 `1080×1840` HiDPI PNG 导出 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **Settings**（督学与设置 5 大 Tab + **`v4.1.0` 全局截屏收题卡片、界面密度双模式开关与升级前保险备份**） | **`24 / 24`** | **`24`** | **新增 `v4.1.0` 深度验真（+4 真实按钮）**：Tab 2 督学守卫校验 `[data-testid="snip-capture-settings-card"]`，往返切换快捷键预设芯片并点击 `[data-testid="snip-capture-trigger-btn"]` 校验 Web 端清晰引导 Toast（0 报错，采集 `03-v41-settings-snip-backup-1440.png`）；Tab 5 档案与版本校验 `[data-testid="ui-density-mode-toggle"]` 往返切换 `'pro' ↔ 'clean'` 且主导航严格等于 `6` 项；点击 `[data-testid="pre-upgrade-backup-btn"]` 校验真实 `.json` 保险备份下载（`qinghe-pre-upgrade-backup-*.json`）与安心 Toast，并切换深林夜间模式采集 `04-v41-settings-dark-1440.png` 后恢复浅色；完整保留主题/3D 降级、Win11 守卫 2.0 + 护眼轻提醒、AI 引擎双徽标 + 本机 Gemini CLI 向导 + 48 模型检索、浏览器伴侣与 7 天滚动快照 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **GlobalModals**（全局命令面板、上手手册、沉浸自习室与下载弹窗） | `10 / 10` | `10` | `⌘K` CommandPalette 开关 / 本地讲义 RAG 芯片 / 检索「泰勒」跳转；`?` QuickstartGuideModal（含 `v4.1.0` 新特性卡）/ Step 6 打卡 / 分类筛选；FocusStudioModal 开关 / 白噪音切换；Web 顶栏 DownloadModal 开关 | `1440×900` Light、`1280×720` |
| **Persistence**（IndexedDB / 主题 / 军火库刷新持久化） | `1 / 1` | `1` | 切深林夜间主题并执行 `page.reload()`，断言 `data-theme="dark"`、向导不再复现、军火库 `2/6` 徽标与原生 IndexedDB `qinghe_study_os_idb_v1` `state` store 100% 持久化 | `1440×900` Dark → Light |
| **Viewport1280x720**（Win11 150% DPI 矮屏全路由 + **17 核心弹窗** + 守卫 2.0 + **`v4.1.0` `LanSnapModal` 防火墙排障抽屉零裁切**） | **`26 / 26`** | **`26`** | 6 大主路由 0 横向溢出 + 下方 2.2 节全部 **17 个核心弹窗**四边与按钮 0 裁切 + Win11 守卫 2.0 护眼条零裁切 + **新增 `v4.1.0` `LanSnapModal` 展开 Win11 防火墙排障抽屉、自检、一键复制命令、`1280×720` 严格边界零裁切断言并采集 `05-v41-lan-firewall-1280x720.png`、`ESC` 仅关顶层窗验证** + 设置页 CLI 向导展开 0 溢出 | `1280×720` Light |
| **Viewport390x844**（手机端 6 路由底栏 + 顶栏 + CLI 向导） | `8 / 8` | `8` | `< 768px` 固定底栏 6 大路由逐一切换 0 横向溢出 + 手机顶栏深浅主题切换 + 手机端设置页 AI Tab「本机 Gemini CLI」展开高级选项 0 溢出 | `390×844` Light + Dark |
| **Landing**（`landing.html` `v4.1.0` 开源产品展示页） | `9 / 9` | `7` | `1440×900` Light 渲染（**强断言 `v4.1.0` 版本标识**、0 控制台报错/0 溢出，采集 `06-v41-landing-v41-1440.png` 与 `test:v35` 兼容截图 `06-v35-landing-v35-1440.png`）、Light ↔ Deep Forest Dark 往返切换、4 大导航锚点（`#features` / `#lab-showcase` / `#download` / `#ai-collab`）与下载区核验、`1280×720` 0 溢出、`390×844` 移动端抽屉菜单开关 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **总计（13 大模块全覆盖）** | **`322 / 322`（100%）** | **`317 / 317`** | **0 console error · 0 pageerror · 0 同源 404/5xx · 0 溢出 · 0 按钮裁切 · 0 `.katex-error` · 0 `**` · 0 `NaN` · 清爽/专业双模式严格 6 项主导航 · 浏览器原生 `DecompressionStream` `.pptx` 解析 0 报错** | **3 视口 · 双主题** |

### 2.2 全部 17 个核心弹窗 `1280×720`（Win11 150% DPI 矮屏）零裁切专项矩阵

在 `1280×720` 视口下逐一打开以下全部 17 个弹窗，检查容器四边均落于 `[0, 1280] × [0, 720]` 视口内，且非滚动区的头/尾全部可点击按钮零顶/底/左右裁切（另同步校验 `AddCourseDrawer`、展开 Win11 防火墙抽屉态的 `LanSnapModal`、`AddFlashcardModal` 与 `BrotherWeeklyReport` 零裁切及 `ESC` 关闭）：

| # | 弹窗组件 | 容器契约 | `1280×720` 零裁切结果 |
| :---: | :--- | :--- | :--- |
| 1 | `QuickstartGuideModal` | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` | PASS（0 裁切 · 0 溢出） |
| 2 | `CommandPalette` | `pt-[4vh] sm:pt-[7vh] max-h-[88vh] sm:max-h-[84vh]` + `flex-wrap` | PASS（0 裁切 · 0 溢出） |
| 3 | `FocusStudioModal` | 外层 `overflow-hidden` + 独立 `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出） |
| 4 | `DownloadModal` | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` | PASS（0 裁切 · 0 溢出） |
| 5 | `InterviewSimulatorModal` | `h-[92vh] sm:h-[90vh]` + `min-w-0 max-w-full` 顶栏 | PASS（0 裁切 · 0 溢出） |
| 6 | `ArsenalManagerModal` | `max-h-[92vh] sm:max-h-[90vh]`（6 套军火库 + 5 大政治框架） | PASS（0 裁切 · 0 溢出） |
| 7 | `FeynmanTutorModal` | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` | PASS（0 裁切 · 0 溢出） |
| 8 | `VocabImportModal` | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` | PASS（0 裁切 · 0 溢出） |
| 9 | `QuestionBankManagerModal`（`v3.5.0` Tab 4 整套真题智能拆卷） | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出 · `ESC` 关闭） |
| 10 | `EssayWritingStudioModal`（`v3.5.0` 英语一 30 分作文精批工作台） | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出 · `ESC` 关闭） |
| 11 | `WeeklyReportModal`（`v3.5.0` 本周备考战报 1080×1840 PNG 长图） | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出 · `ESC` 关闭） |
| 12 | `CalcSpeedDrillModal`（`v3.4.0` 10 分钟计算手速道场） | `max-h-[92vh] sm:max-h-[90vh]` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出） |
| 13 | `Eng1SmallThreeModal`（`v3.9.0` 英语一 30 分小三门实战舱） | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出 · `ESC` 关闭） |
| 14 | `MistakeVariantModal`（`v3.9.0` 错题一题三变举一反三通关） | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出 · `ESC` 关闭） |
| 15 | `ClozeRecitationModal`（`v3.9.0` 沉浸挖空带背 & 磨耳朵模式） | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出 · `ESC` 关闭） |
| 16 | `LanSnapModal`（`v3.10.0` 4 合 1 伴侣 + `v4.1.0` Win11 防火墙排障抽屉） | `max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | PASS（默认态与排障展开态均 0 裁切 · `ESC` 仅关顶层窗） |
| 17 | `OnboardingWizard` | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` | PASS（0 裁切 · 0 溢出） |

### 2.3 `v4.1.0` 旗舰视觉实测截图清单（6-Screenshot Flagship Manifest）

| 序号 | 文件名 | 视口与主题 | 验证页面与核心视觉核验项 | 视觉复审结论 |
| :---: | :--- | :---: | :--- | :--- |
| 1 | `01-v41-dashboard-clean-1440.png` | `1440×900` Light | `v4.1.0` 清爽日常模式 `DashboardView`（侧边栏 `v4.1.0`、`清爽日常` 翡翠激活态、`更多进阶入口` 折叠、严格 6 项主导航；正文清爽模式横幅 + 展开/切回全功能按钮、3 指标卡与闪卡/14 天微热力条） | **PASS（0 溢出 · 0 `NaN` · 0 Emoji）** |
| 2 | `02-v41-curriculum-clean-1440.png` | `1440×900` Light | `v4.1.0` 清爽日常模式 `CurriculumView`（仅展开核心 5 标签，3D/生物进阶实验室温和收起为「展开进阶 3D 与实验实验室」+「切回全功能」胶囊，下方 7 日日程条与今日排期完整无挤占） | **PASS（0 溢出 · 0 裁切 · 0 Emoji）** |
| 3 | `03-v41-settings-snip-backup-1440.png` | `1440×900` Light | 督学与设置 → 守卫 Tab：`Win11 防分心守卫 2.0` 三列卡片 + `全局随手框选截屏收题` 卡片（`当前热键: Alt+Shift+Q`、3 组预设胶囊、Lv.3 锁屏安全约束与右下角清晰 Web 端贴图引导 Toast） | **PASS（0 重叠 · 0 溢出 · 0 死按钮）** |
| 4 | `04-v41-settings-dark-1440.png` | `1440×900` Deep Forest Dark | 督学与设置 → 档案与版本 Tab 深林夜间模式（`v4.1.0 开源协作版`、`检查新版本`、`下载前先导出保险备份` 按钮与右下角安心备份成功 Toast，暗色 Token 对比度一致零白块） | **PASS（暗色 Token 一致 · 0 白块残留）** |
| 5 | `05-v41-lan-firewall-1280x720.png` | `1280×720` Light | `LanSnapModal` 在 `1280×720` 矮屏下展开「连不上手机？Win11 防火墙一键排障」：自检回执、`New-NetFirewallRule` 专用放行命令、`✓ 已复制命令` 状态与清理命令，顶/底栏零裁切 | **PASS（1280×720 矮屏 0 裁切 · 0 溢出）** |
| 6 | `06-v41-landing-v41-1440.png` | `1440×900` Light | `landing.html` `v4.1.0` 产品展示页首屏（导航与 Hero `v4.1.0` 徽标、30s 全景视频首帧、3 项能力胶囊含离线 Word/PPT/扫描 PDF 与全局截屏、底部 5 列核心指标条单行无折行） | **PASS（0 控制台报错 · 0 溢出 · 0 Emoji）** |

### 2.4 键盘事件隔离与 `ESC` 一致性专项实测矩阵

在真实浏览器会话中，分别聚焦以下高频输入控件，真实派发键盘事件 `Space`、`?`、`1`、`s`，强制校验字符准确落入输入区且外层 `?` 上手手册、`⌘K` 命令面板、沉浸自习室与 FSRS 快捷键均未被误触发，随后按 `ESC` 键干净关闭弹窗：

| 弹窗 / 面板与输入控件 | 实测键入序列 | 字符完整写入 | 外层 `?` / 翻卡 / 快捷键误触数 | `ESC` 一致关闭 |
| :--- | :---: | :---: | :---: | :---: |
| `EssayWritingStudioModal`（`[data-testid="essay-editor-textarea"]`） | `Space` · `?` · `1` · `s` | **100% 写入**（尾缀精确匹配 ` ?1s`） | **0 误触** | **PASS** |
| `QuestionBankManagerModal` Tab 4（整套真题智能拆卷文本域） | `Space` · `?` · `1` · `s` | **100% 写入**（尾缀精确匹配 ` ?1s`） | **0 误触** | **PASS** |
| `Eng1SmallThreeModal` Part C 翻译（`[data-testid^="small3-trans-input-"]`） | `Space` · `?` · `1` · `s` | **100% 写入**（尾缀精确匹配 ` ?1s`） | **0 误触** | **PASS** |
| `SpellingDictationPanel`（`[aria-label="拼写默写输入框"]`） | `Space` · `?` · `1` · `s` | **100% 写入**（精确匹配 ` ?1s`） | **0 误触（未翻卡/未评 1 分/未弹手册）** | N/A |
| `LanSnapModal`（嵌套于 `PaperMistakeModal` 之上，含 `1280×720` 排障展开态） | `Escape`（捕获阶段拦截） | N/A | **0 穿透误关底层弹窗** | **PASS** |
| `AddCourseDrawer` / `AddFlashcardModal` / `BrotherWeeklyReport` / `MistakeVariantModal` / `ClozeRecitationModal` / `WeeklyReportModal` | `Escape` | N/A | **0 误触** | **PASS** |

### 2.5 全量 7 套 Playwright Web 套件 + Windows 运行时自测 + Electron 桌面集成汇总（`v4.1.0` 全绿）

| 端到端 / 集成套件 | 执行命令 | 实测结果 | 耗时 | 核心验证范围 |
| :--- | :--- | :---: | :---: | :--- |
| **1. 全站逐按钮魔鬼验收** | `npm run test:e2e:buttons` | **`322 / 322` PASS**（`317` 按钮） | `299.5s` | 13 模块、清爽/专业双模式、真实浏览器 `DecompressionStream` `.pptx` 解压、截屏收题与升级前备份、`LanSnapModal` 防火墙排障（`1440` + `1280`）、17 矮屏弹窗、3 视口双主题、`landing.html` `v4.1.0`、IndexedDB 刷新持久化 |
| **2. 第一周上手旅程** | `tests/e2e/first-week.spec.mjs` | **PASS** | `28.95s` | 首课启动、跳过/暂停、离线重载续学、TXT 导入、7 天排期、移动端确认与课程持久化 |
| **3. 日常学习双视口** | `tests/e2e/daily-study.spec.mjs` | **PASS** | `11.28s` | `1280×720` 与 `390×844` 双视口日常学习、作答暂存、断学补排恢复与次日定向复习 |
| **4. 随堂测验闭环** | `tests/e2e/quiz-journey.spec.mjs` | **PASS** | `45.45s` | 本地随堂测 67 分、错题重测 100 分、无虚构错题、刷新后双份成绩单持久与安全退出 |
| **5. 模考恢复与锁定** | `tests/e2e/exam-recovery.spec.mjs` | **PASS** | `22.48s` | 跨课程换卷、退出专注、计时拍照标疑非破坏性退出、演示档隔离与移动端超时锁定 |
| **6. 备份与哥哥周报** | `tests/e2e/backup-weekly.spec.mjs` | **PASS** | `14.87s` | 脱敏可迁移 JSON 备份、模拟 Gist 同步、本地凭据隔离与哥哥周报单次授权撤回 |
| **7. PWA 离线闭环** | `tests/e2e/pwa-offline.spec.mjs` | **PASS** | `5.03s` | Service Worker `v4.1.0` 离线缓存首次访问后断网重载、离线首次使用闪卡与随堂测 |
| **8. Windows 运行时自测** | `npm run test:win-runtime` | **`5 / 5` PASS** | `0.22s` | W1 Win32 守护脚本契约/BOM-CJK 解析/`whitelistOnlyDuringFocus`、W2 Windows `;` PATH 与 `.cmd/.exe` CLI 解析、W3A/W3B `LanSnapBridge` + `BrowserBridge` 真实 TCP 回环鉴权与清理、W4 Win32 托盘关闭策略与 `Ctrl+Shift+Alt+E`（**真实 `userData` 100% 零触碰**；云端 `windows-latest` 跑通真 Win32 实机守护） |
| **9. Electron 桌面集成** | `npm run test:e2e:electron` | **`11 / 11` PASS** | `2.92s` | **Part A（6/6）**：`dist-electron/main.cjs`（`387.2KB`）& `preload.cjs`（`5.3KB`）解析、10 核心 IPC + 3 截屏收题 IPC 与 4 组加固 `BrowserWindow` 契约、极简 PATH 下 `inspectGeminiCli`、托盘关闭策略与锁屏菜单、`whitelistOnlyDuringFocus`、`lanSnapBridge` 回环 HTTP；**Part B（5/5）**：隔离 `--user-data-dir` 真实 Playwright `_electron` 启动、托盘 `setMinimizeToTray` 往返、状态保存/7 天滚动备份恢复、`BrowserBridge` 回环与 0 报错退出（**真实 `userData` 100% 零触碰**） |

---

## 3. 底层质量门禁：30 套件 242 用例单测、首屏体积与 357 天满载压测

除全量 7 套 Playwright Web 回归、`test:win-runtime`（`5/5`）与 Electron 桌面 `11/11` 集成验证外，截至 `v4.1.0` 已构筑 **30 套件 / 242 用例** Vitest 单元测试与 **Guard 8 首屏体积预算**：

### 3.1 `v4.1.0` 懒加载分包、零重依赖 Office 解析与 Guard 8 首屏体积实测

- **零外部 npm 重依赖离线解析**：`src/services/officeZipParser.ts` 直接基于浏览器原生 `DecompressionStream('deflate-raw')`（并具备 `node:zlib` 回退），实现 `.docx`（Word 标题/表格章节切片）与 `.pptx`（幻灯片自然排序、讲师备注与 `[课件名 · Slide X]` BM25 RAG 溯源），未引入 `jszip`/`mammoth` 等重型依赖。
- **主入口 `dist-web/assets/index-BF_oVR1G.js`**：实测 **`1,659.84 kB`（`1,659,838 B` / `1.58 MiB`，gzip `573.12 kB`）**，充裕满足 Guard 8 硬预算 `<= 1.80 MiB`（`1,887,436 B`）。
- **重型路由、交互与内容模块严格懒加载**：
  - 5 大次级路由：`AnalyticsView-DVj_C1rT.js`（`73.52 kB`）、`FlashcardView-Blm-YgYk.js`（`110.65 kB`）、`CurriculumView-N6WPbXZA.js`（`122.41 kB`）、`ExamCenterView-DGvaKOLL.js`（`211.91 kB`）、`SettingsView-Cw4uY_cy.js`（`221.74 kB`）
  - 新增与重型功能分包：`ScannedPdfPageModal-C536H4QM.js`（`8.39 kB`）、`AddCourseDrawer-BL3tZQce.js`（`64.13 kB`）、`LanSnapModal-lQTYSAOT.js`（`41.20 kB`）、`WeeklyCoachCard-DSdbmDc5.js`（`22.11 kB`）、`arsenal-eng1-small3`（`168.44 kB`）、`arsenal-mock-papers`（`70.05 kB`）、`BioAssayKineticsLab`（`92.09 kB`）、`EssayWritingStudioModal`（`81.26 kB`）、`QuestionBankManagerModal`（`115.19 kB`）、`InterviewSimulatorModal`（`96.19 kB`）等
  - `dist-web/index.html` 对 `vendor-three-*` 与全部 `arsenal-*` 严格 **0 预加载**。
- **核心题库与公式刚性审计（`npm run audit:bank`）**：校验 **511 题** + **200 条英语一小三门条目** + **4 种酶抑制与 12 组生物实验图谱** + **116 公式** + **82 长难句** + **16 范文** + **8,248 条 KaTeX 表达式**（`throwOnError: true`），0 报错、0 裸露 `**`、0 重复题干。

### 3.2 357 天满载性能与混沌韧性压测（`src/__tests__/fullLoadPerf.test.ts`，9/9 PASS）

模拟 28 考研完整 357 天备考周期极限档案（**3,903 KB** 真实全量状态：**357 天连续热力图 + 2,000 张 FSRS 闪卡 + 300 道四科错题 + 30 份四科全真模考报告 + 全部 6 套官方军火库已装 + 120 切片双语 RAG**）：

| 满载压测维度 | 实测数据规模 | 实测耗时 | 阈值预算 | 结果 |
| :--- | :--- | :---: | :---: | :--- |
| **IndexedDB 写入 / 回读** | 3,903 KB 全量满载状态 | `30.70 ms` / `14.67 ms` | `< 800 ms` / `< 500 ms` | **PASS（0 丢失）** |
| **7 天滚动快照轮转与恢复** | 连续 10 天写入自动裁剪保留最新 7 天 + 单日快照恢复 | `209.17 ms` / `8.01 ms` | `< 2500 ms` / `< 500 ms` | **PASS（100% 无损）** |
| **全量 JSON 导出 / 解析归一化** | `3,903 KB` 导出 / `parseImportedStateJson` / `migrateAndHydrateState` | `10.16 ms` / `11.52 ms` / `2.93 ms` | `< 300 ms` / `< 300 ms` / `< 200 ms` | **PASS（30 模考 + 357 天无损）** |
| **FSRS 到期调度与批量复习** | 2,000 卡到期筛选+保留率 / 批量 200 次 `reviewFlashcard` | `1.31 ms` / `4.26 ms` | `< 100 ms` / `< 150 ms` | **PASS（0 `NaN`）** |
| **Mistake DNA 聚类与手术卷** | 300 道四科错题 5 基因聚类 / 6 份 15 分钟手术卷组卷 | `0.71 ms` / `1.72 ms` | `< 80 ms` / `< 80 ms` | **PASS（0 `NaN`）** |
| **四科 500 分雷达汇总** | 30 份四科全真模考（`composite = 433/500`, `safe`） | `0.64 ms` | `< 50 ms` | **PASS（0 `NaN`）** |
| **51 周 · 357 天里程碑周历** | 3 个时间锚点 × 51 周聚合（`totalMins = 82,060`） | `2.48 ms` | `< 100 ms` | **PASS（0 `NaN`）** |
| **本地双语 BM25 RAG 检索引擎** | 120 切片建索引（824 词项）/ 3 组中英双语 Top-5 检索 | `5.72 ms` / `1.12 ms` | `< 200 ms` / `< 60 ms` | **PASS（Top-1 100% 命中）** |
| **混沌故障注入自愈** | 截断/畸形 JSON、脏 `NaN`/`Infinity`、缺失字段、`QuotaExceededError` | — | 零未捕获异常、下游 0 `NaN` | **PASS（100% 平滑自愈）** |

### 3.3 `v4.1.0` 新增与核心底层单测套组覆盖（30 套件 / 242 用例全绿）

- **`src/__tests__/officeDocAndScanPdf.test.ts`（6/6 PASS）**：覆盖 STORE / DEFLATE `.docx` 与 `.pptx`、无 `DecompressionStream` 时 `node:zlib` 回退、`Slide 1..10` 自然排序 + 讲师备注 + BM25 精准 `[课件名 · Slide X]` 引用命中、ZIP 路径穿越/加密/OLE2/超限/XML 炸弹拒绝，以及扫描版 PDF 阈值边界（`0 / 12 / 24` vs `25 / 320` 字/页）。
- **`src/__tests__/screenSnipAndUx.test.ts`（全绿）**：覆盖全局框选截屏收题快捷键注册与 Lv.3 锁屏期强制阻断、`uiDensityMode`（`'clean'` / `'pro'`）持久化与向后兼容迁移、LAN Win11 防火墙 PowerShell 命令生成。
- **`src/__tests__/guardV2.test.ts`（14/14 PASS）**、`src/__tests__/lanCompanionSync.test.ts`、`src/__tests__/weeklyCoach.test.ts`（6/6 PASS）、`src/__tests__/browserBridge.test.ts`（4/4 PASS）：持续零退化绿灯。

---

## 4. 历次魔鬼自测中抓出并闭环处理的真实缺陷记录（`v3.3.0`–`v4.1.0`）

| 编号 | 版本 | 检出手段 | 精准定位与现象 | 根因与修复措施 | 复测状态 |
| :---: | :---: | :--- | :--- | :--- | :--- |
| **D-01** | `v3.3.0` | `390×844` 响应式 E2E 扫雷 | `InterviewSimulatorModal.tsx` 手机端顶栏按钮被推出右边界 | 顶栏改为 `min-w-0 max-w-full` 并限制移动端剧本栏 `max-h-[30vh]` | **已修复并复测 PASS** |
| **D-02** | `v3.3.0` | `1280×720` 矮屏弹窗扫雷 | `FlashcardView.tsx` 新建自定义闪卡弹窗底栏按钮在 720px 下被裁出视口 | 补齐内部 `<form>` `min-h-0 flex-1 overflow-y-auto` 与头尾 `shrink-0` | **已修复并复测 PASS** |
| **D-03** | `v3.3.0` | `390×844` / `1280×720` 弹窗扫雷 | `CommandPalette.tsx` 芯片栏右溢；`FocusStudioModal.tsx` 矮屏顶出视口 | 芯片栏改 `flex-wrap` + `pt-[4vh]`；专注模态框拆分外层与独立可滚内层 | **已修复并复测 PASS** |
| **D-04** | `v3.3.0` | WCAG 对比度与双主题复审 | 深林暗色模式下 `--qh-ink-muted` 对比度偏低及 10 处浅色硬编码未重映射 | 提亮暗色 `--qh-ink-muted` 至 `#8CA69A`（WCAG-AA）并补全全部 10 处暗色映射 | **已修复并复测 PASS** |
| **D-05** | `v3.3.0` | 手机实机截图视觉复审 | `390×844` 仪表盘标签异常折行；桌面侧边栏切页短暂过渡闪烁 | 精调 `whitespace-nowrap` 与切页状态同步后重跑全绿 | **已修复并复测 PASS** |
| **D-06** | `v3.4.0` | `v3.4.0` 按钮 E2E 与全仓巡检 | 军火库扩容至 6 套后 3 处 UI 徽标分母仍硬编码 `/5` | 改为统一动态读取 `ARSENAL_PACK_CATALOG.length`（`6`） | **已修复并复测 PASS** |
| **D-07** | `v3.5.0` | `v3.5.0` 截图视觉复审 | `EssayWritingStudioModal` 精批完成瞬间截屏命中按钮 150ms 颜色过渡态 | E2E 预留 260ms 动效稳定窗复核青禾翡翠 `#1B7F5C` 稳态 | **已修复并复测 PASS** |
| **D-08** | `v3.9.0` | `v3.9.0` 截图视觉复审（非阻断） | `BioAssayKineticsLab` 存闪卡 Toast 副文本以纯文本截断 `$K_m^{\text{app}}...$` | 属 Toast 纯文本设计，0 `.katex-error`、0 溢出，留档备选润色 | **记录留档（非阻断）** |
| **D-09** | `v3.10.0` → `v4.0.0` | 截图视觉复审 → 闭环复测 | 预览护眼轻提醒时右下角 `ToastViewport` 曾与 `EyeCareReminderBanner` 短时重叠 | `src/App.tsx` 在护眼提醒开启时将 Toast 自动平移至左下角，复测彻底零重叠 | **已修复并复测 PASS** |
| **D-10** | `v4.1.0` | `v4.1.0` 截图与 322 项 E2E 复审 | 首次全跑 `06-v41-landing-v41-1440.png` 在 WebM 首帧解码前落屏呈暗帧；`AddCourseDrawer` 清除已解析文档时有意保留 `<textarea>` 正文而隐藏徽章卡 | E2E 等待首帧 `readyState >= 2 && currentTime > 0.05` 并精准断言解析徽章显隐，重跑 **322/322（100%）** 且 6 张旗舰截图全部清亮清晰 | **已闭环并复测 322/322 PASS** |

---

## 5. 8 大「历史问题 → 永久自动门禁」对照表（`npm run test:guards`）

为防止任何曾经发生过的真实用户痛点与跨平台缺陷在后续迭代中悄然复发，本仓库通过 `scripts/test-regression-guards.mjs`（接入 `.github/workflows/ci-quality.yml` 强制门禁）将 **8 类**历史问题永久固化为自动拦截红线：

| 门禁编号 | 历史真实问题 / 痛点来源 | 永久自动检查规则（`scripts/test-regression-guards.mjs`） | 涉及关键文件 |
| :---: | :--- | :--- | :--- |
| **Guard 1** | **GitHub Releases 发布说明为空洞英文 `Full Changelog`**，学生看不懂更新内容与安装包选型 | 校验 `.github/workflows/release-all.yml` 严禁 `generate_release_notes: true`，必须调用 `scripts/extract-release-notes.mjs` 提取 `CHANGELOG.md` 匹配当前版本（`4.1.0`）的完整中文日志 +「快速下载与安装包选型说明」 | `.github/workflows/release-all.yml`, `scripts/extract-release-notes.mjs`, `CHANGELOG.md` |
| **Guard 2** | **macOS 双击 `.app` / Win11 桌面端找不到本机 `gemini` CLI 命令**，且 CLI 安装/登录门槛高 | 强制校验 `buildAugmentedPath`（含跨平台增强 PATH）、3 个受限白名单 IPC（`ai:inspect-gemini-cli` / `ai:install-gemini-cli` / `ai:launch-gemini-cli-login`）、`@google/gemini-cli` 固定白名单、设置页 3 步向导与单测 `geminiCliSetup.test.ts` | `electron/geminiCliSetup.ts`, `electron/main.ts`, `src/components/settings/tabs/AiEngineTab.tsx`, `src/__tests__/geminiCliSetup.test.ts` |
| **Guard 3** | **硬编码过时 `gemini-2.5-*` 默认模型**导致 404/429，且失败时静默回退不诚实标注 | 全量扫描 `src/**/*.{ts,tsx}` 禁止在默认/推荐/回退位置硬编码 `gemini-2.5-*`；校验多代际自动排序与 12 槽位自动探通逻辑完好 | `src/services/ai/geminiModels.ts`, `src/services/ai/providers.ts` |
| **Guard 4** | **首次打开混入演示假数据**（28 天连胜/模拟错题）与**监督 Webhook 误默认开启** | 校验 `seedData.ts` 中 `webhookConfig.enabled` 严格默认 `false`、`storage.ts` 保留 `profileMode` 隔离与 `scripts/test-p0-migration.mjs` 存在 | `src/data/seedData.ts`, `src/services/storage.ts`, `scripts/test-p0-migration.mjs` |
| **Guard 5** | **题库 / 军火库出现重复题干、裸露 `**` Markdown 星号或 KaTeX 渲染报错** | 强制校验 `scripts/audit-question-bank.mjs` 存在且在 `.github/workflows/ci-quality.yml` 中作为阻塞门禁执行 `npm run audit:bank` | `scripts/audit-question-bank.mjs`, `.github/workflows/ci-quality.yml` |
| **Guard 6** | **CI 打包触发 `electron-builder` 误索要 `GH_TOKEN` 失败**，以及锁文件/源码误混入私有内网源或个人路径 | 校验 `electron-builder.yml` `publish: null`、`package.json` `--publish never`、双工作流 `GH_TOKEN: ""`；全仓扫描 `package-lock.json` 与源码确保 0 内网域名/个人路径泄漏 | `electron-builder.yml`, `package.json`, `.github/workflows/*.yml`, `package-lock.json` |
| **Guard 7** | **UI 迭代后按钮假响应、矮屏裁切或某模块静默退化** | 强制校验 `tests/e2e/button-audit.spec.mjs` 存在、`package.json` 暴露 `test:e2e:buttons` 且 `.github/workflows/ci-quality.yml` 在每次构建后自动跑完逐按钮 Playwright 验收 | `tests/e2e/button-audit.spec.mjs`, `package.json`, `.github/workflows/ci-quality.yml` |
| **Guard 8** | **首屏主入口 JS 体积膨胀至 >5 MB 拖慢冷启动**，或 `vendor-three` / 军火库被误预加载进首屏 | 硬性阻断 `dist-web/assets/index-*.js > 1,887,436 B`（`1.80 MiB`，`v4.1.0` 实测 `1.58 MiB`）；强制校验 `vite.config.ts` 7 大 Vendor + 懒加载军火库拆包规则与 `dist-web/index.html` 对 `vendor-three-*`/`arsenal-*` 零预加载 | `vite.config.ts`, `src/App.tsx`, `public/sw.js`, `scripts/test-regression-guards.mjs` |

---

## 6. 本地复现命令与交付证据索引

```bash
# 1. 构建 Web 与 Electron 桌面产物（主包 1.58 MiB + 7 Vendor + 5 懒加载路由 + ScannedPdfPageModal 8.39 kB + sw.js v4.1.0）
npm run build:web && npm run build:electron

# 2. 执行全站 322 项（317 真实按钮）魔鬼 Playwright 回归（自动起随机端口服务器并落盘结构化 JSON 报告）
npm run test:e2e:buttons

# 3. 执行 6 套专项端到端流程回归 + Windows 运行时自测 + Electron 桌面 11/11 集成回归（零触碰本机真实 userData）
npm run test:e2e:specialized && npm run test:win-runtime && npm run test:e2e:electron

# 4. 执行 30 套件 242 用例单测、题库与公式刚性审计、历史版本防退化与 8 大永久防回归守卫
npm run test:unit && npm run audit:bank && npm run test:v33 && npm run test:v34 && npm run test:v35 && npm run test:guards
```

> 注：GitHub Actions `windows-latest` 云端 Windows 实机自动化验证项（`test:unit`、PowerShell+C# Win32 前景守护、Windows PATH/`where.exe`、局域网/扩展 TCP 回环与隔离 `userData` Electron 启动冒烟）与仍需 Windows 11 实体笔记本人工复核项（SmartScreen 弹窗、150% DPI 物理观感、真实 Wi-Fi 手机扫码）的清晰分工与状态，详见 [VERIFICATION_MATRIX.md](./VERIFICATION_MATRIX.md)。
