# 青禾学律 · QingHe StudyOS `v4.0.0` 旗舰封顶版全站逐按钮魔鬼验收报告（Button Audit Report）

> **验收红线与零容忍门禁**：全站每一个页面、每一个 Tab、每一个模块化面板（含 `v4.0.0` 零环路拆解后的 `DashboardView`、`FlashcardView`、`AnalyticsView` 全部 31 个前端 `panels/*` 模块）、每一个弹窗与每一种终端视口（`1440×900` Light/Dark、`1280×720` Win11 150% DPI 矮屏、`390×844` 手机端、`landing.html`）均由自动化 Playwright 套件（`npm run test:e2e:buttons` → `tests/e2e/button-audit.spec.mjs`）真实点击并验证 DOM / 状态 / 持久化副作用，严格执行 **0 console error · 0 uncaught pageerror · 0 同源 HTTP 4xx/5xx · 0 横向溢出（`scrollWidth <= clientWidth + 2`）· 0 弹窗按钮裁切 · 0 `.katex-error` · 0 原始 `**` Markdown 残留 · 0 `NaN`/`undefined` 文本泄漏 · 严格 6 项一级侧边栏导航（零新增菜单臃肿）· 5 大懒加载路由与新功能分包零白屏且 `HTTP 200` · 输入区 `Space`/`?`/`1`/`s` 键盘热键 100% 隔离**。

2026-12-28，本地 Chrome 全站逐按钮终验通过 **`305 / 305` 项（100%）**，其中真实按钮 / 控件交互 **`300 / 300` 项**；同时全部 **7 套 Playwright 端到端套件**（1 套 305 项全站逐按钮回归 + 6 套专项学习旅程 `first-week` / `daily-study` / `quiz-journey` / `exam-recovery` / `backup-weekly` / `pwa-offline`）以及 **Electron 桌面集成回归（`npm run test:e2e:electron`，`11 / 11` PASS，本机真实 `userData` 100% 零触碰）** 全部零退化绿灯通过。控制台报错、页面异常、同源请求失败和页面卫生缺陷均为 **0**。全量工程验证口径详见[验证矩阵](./VERIFICATION_MATRIX.md)。

---

## 1. 验收总览（`v3.5.0` → `v3.8.0` → `v3.9.0` → `v3.10.0` → `v4.0.0` 演进）

| 验收维度 | `v3.5.0` 实测 | `v3.8.0` 基线 | `v3.9.0` 实测 | `v3.10.0` 实测 | `v4.0.0` 旗舰封顶全量实测 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **总自动化检查项** | `232 / 232` | `241 / 241` | `273 / 273` | `286 / 286` | **`305 / 305`（100% PASS，新增 +19 项三大模块化视图与矮屏守卫 2.0 深度验证）** |
| **真实按钮 / 控件交互步数** | `228 / 228` | `237 / 237` | `269 / 269` | `281 / 281` | **`300 / 300`（100% PASS，新增 +19 项真实按钮/控件交互）** |
| **Playwright 端到端套件合流** | 1 套按钮审计 | 7 套（6 专项 + 按钮） | 7 套 | 7 套 | **`7 / 7` 套件 100% PASS**（`button-audit` `305/305` + `test:e2e:specialized` `6/6` `56.94s`，均已接入 `ci-quality.yml`） |
| **Electron 桌面集成 E2E** | — | — | — | — | **`11 / 11` PASS（`3.13s`，Part A 产物/安全/IPC/回环 `6/6` + Part B 隔离真机启动/托盘/快照恢复 `5/5`，真实 `userData` 100% 零触碰）** |
| **首屏主入口体积（Guard 8）** | `~5.2 MB` 单块 | `1.44 MiB` | `1.53 MiB` | `1.58 MiB` | **`1.55 MiB`（`1,624.35 kB` / `1,624,350 B` / gzip `562.86 kB`，`<= 1.80 MiB` 红线，较 `v3.10.0` 再瘦身 `28.96 kB`）** |
| **6 大巨型文件模块化瘦身** | — | — | — | — | **协调层 `-86.4%`（`21,260 → 2,888` 行），拆出 48 个高内聚零循环子模块（DFS 环路数 `0`）** |
| **Vitest 单元测试套组** | 13 套件 / 96 用例 | 21 套件 | 25 套件 / 198 用例 | 28 套件 / 222 用例 | **`28 套件 / 222 用例`**（全绿，含 `guardV2` / `lanCompanionSync` / `weeklyCoach` / `fullLoadPerf` / `browserBridge`） |
| **覆盖核心工作区 & 矮屏弹窗** | 12 模块 · 13 弹窗 | 13 模块 · 13 弹窗 | 13 模块 · 16 弹窗 | 13 模块 · 17 弹窗 | **13 模块 · 17 矮屏核心弹窗 + Win11 守卫 2.0 矮屏零裁切** |
| **覆盖视口与双主题** | + `landing` `v3.5.0` | + 移动端跨日流程 | + `landing` `v3.9.0` | + `landing` `v3.10.0` | **`1440×900` (Light + Dark) · `1280×720` · `390×844` + `landing.html` `v4.0.0`** |
| **控制台 / 页面 / 同源资源异常** | `0 / 0 / 0` | `0 / 0 / 0` | `0 / 0 / 0` | `0 / 0 / 0` | **`0 / 0 / 0`** |
| **DOM 卫生 / 裁切 / KaTeX / 泄漏缺陷** | `0` | `0` | `0` | `0` | **`0`** |
| **永久防回归门禁与历史回归** | `test:v35` | `guards (8/8)` | `guards (8/8)` | `guards (8/8)` | **`test:guards (8/8)` + `test:v35 (6/6)` 全绿（Guard 1 校验 `v4.0.0` 中文日志 · Guard 6 0 泄漏 · Guard 8 `1.55 MiB`）** |

---

## 2. 逐工作区 & 逐弹窗按钮实测清单（`v4.0.0` 全量 305 项）

> 下表逐模块记录 `tests/e2e/button-audit.spec.mjs` 真实点击的交互控件、断言副作用及覆盖的视口与主题。

### 2.1 全部 13 大模块实测按钮数与通过率明细

| 模块 / 工作区 | 实测检查项 | 真实按钮数 | 实测交互范围与核心断言 | 覆盖视口 & 主题 |
| :--- | :---: | :---: | :--- | :--- |
| **OnboardingWizard**（首次启动向导、档案隔离、读写容错与侧边栏零臃肿守卫） | `15 / 15` | `13` | 备考阶段切换（强化/冲刺/基础）、每日预算 `300m`、步骤前进/后退（Step 1 ↔ 2 → 3）、分心黑名单芯片 `B站` 切换、进入正式零记录新档（验证 `连续 0 天`、`0 道错题`、`data-profile-mode="formal"`）、**强断言 `aside nav[aria-label="主导航"] button` 严格等于 `6` 项且路由齐全（零新增一级菜单红线）**、42 天正式档读写/备份失败容错与跨日零重置保护、设置页切换演示体验档案、顶栏恢复正式零记录新档 | `1440×900` Light、`1280×720` |
| **LazyRoutes**（5 大懒加载次级路由零白屏与 HTTP 200 分片实测） | `5 / 5` | `5` | 依次切换 **课程与资料库（`CurriculumView-D5KsUOal.js`）**、**闪卡背词（`FlashcardView-BCo4PoGl.js`）**、**测评与错题（`ExamCenterView-VRuDbJMI.js`）**、**学情档案（`AnalyticsView-Bm2bwUzQ.js`）**、**督学与设置（`SettingsView-0Ca5qxnz.js`）** 5 大 `React.lazy` 次级路由：断言 `<main>` 立即呈现有效业务内容、零持久卡死在 `[data-testid="view-suspense-fallback"]`、对应分片返回 **`HTTP 200`** 且 0 横向溢出 | `1440×900` Light |
| **Dashboard**（`v4.0.0` 模块化今日督学作战台：`HeroTelemetryCardsPanel` + `TodayTasksQueuePanel` + `SupervisionTakeoverCardPanel` + 本周战报入口） | **`23 / 23`** | **`23`** | 侧边栏路由切换、51 周备考里程碑紧凑摘要条（0 `NaN` + 跳转学情周历往返）、极简开工 ↔ 全局作战台切换、青禾温室物种切换（水稻/拟南芥）与 3D 生态缸 ↔ 2D 省电标本切换、悬浮督学条开关、导出考前 A4 折叠公式小册 `.html`、快捷直达沉浸自习室与速查命令面板、`WeeklyReportModal` 仪表盘入口打开校验 `1080×1840` HiDPI PNG 与 `ESC` 关闭；**新增 `v4.0.0` 模块化深度验真（+6 真实按钮）**：`TodayTasksQueuePanel` 任务完成/取消勾选往返计数校验（`0/4 → 1/4 → 0/4`）、分类筛选 Tab（`新知学习` / `间隔复习` / `全部`）、任务行内番茄专注条（启动 → 暂停 → 继续 → 结束，0 `NaN`）、`HeroTelemetryCardsPanel` 备考阶段重排切换（`强化 → 冲刺 → 基础`）、`SupervisionTakeoverCardPanel` 模拟检测到摸鱼（`分心告警` + `宽限倒计时`）→ 点击「切回学习」恢复 `监护运行中`、模拟 B 站听高数课白名单放行并采集 `01-v40-dashboard-1440.png` | `1440×900` Light、`1280×720`、`390×844` |
| **Curriculum**（知识树、116 公式 / 82 长难句 / 16 范文分页 + A4 口袋打印册、作文精批、英语一 30 分小三门、高数 2D 动态实验室、生物酶动力学与 12 组图谱判读、10 套 Blender 生物 3D 标本与 6 套军火库） | `84 / 84` | `84` | 四科卡片切换、节点笔记保存与「排入今日」、FeynmanTutorModal；数二公式宝典 `116` 条低 DOM 分页（`18 → 36 → 116 → 18`）+ 导出 `.html`；英一长难句 `82` 句分页 + 范文 `16` 篇 + 导出 `.html`；`EssayWritingStudioModal` 全流程；`Eng1SmallThreeModal`（完形/新题型/翻译 + 键盘隔离 + 采分评估）；Local RAG、BioPathwayLab、ExperimentalDesignLab；`BioAssayKineticsLab`（4 种酶抑制 + 12 组实验图谱）；Math3dLab 5 场景；`Math2dInteractiveLab`（泰勒/微分方程斜率场/黎曼和）；`Bio3dAnatomyLab` 10 套标本（含叶绿体光合链、RNA 聚合酶 II、CRISPR-Cas9）；ArsenalManagerModal 6 套军火库 + 5 政治分析题框架 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **Flashcards**（`v4.0.0` 模块化 FSRS 闪卡台：`DeckOverviewHeader` + `FlashcardToolsPanel` + `FlashcardReviewStage` + `SpellingDictationPanel` + `VocabBankTablePanel` + `AddFlashcardModal` + 挖空带背） | **`23 / 23`** | **`23`** | 4 大卡组全切（数学二公式 / 南大生物术语 / 英语一核心词汇 / 自定义闪卡）、正面翻面、FSRS 四档评分（`Again` / `Hard` / `Good` / `Easy`）、拼写默写与逐字母对比、VocabImportModal、`ClozeRecitationModal`（4 源 / L1–L3 / 揭晓遮挡 / 语速 / `ESC`）；**新增 `v4.0.0` 模块化深度验真（+6 真实按钮）**：`DeckOverviewHeader` 自定义卡组切换与每日背诵目标预设切换（`50 → 30`）、`VocabBankTablePanel` 筛选胶囊（`待复习` / `含熟词僻义` / `全部`）+ 关键词搜索空态与一键清空、`AddFlashcardModal` 打开输入实时 KaTeX 预览（0 `.katex-error` / 0 裁切）+ `ESC` 关闭、`SpellingDictationPanel` 输入框 `Space`/`?`/`1`/`s` 键盘事件 100% 隔离 + 提示计数器步进、`FlashcardToolsPanel` 磨耳朵连播倍速（`0.8x` / `1.2x` / `1.0x`）与循环播放切换、启动/暂停/恢复/停止磨耳朵连播并采集 `02-v40-flashcards-1440.png` | `1440×900` Light、`1280×720`、`390×844` |
| **ExamCenter**（测评中心、单题耗时热力图、2024/2025/2026 仿真套卷、错题 FSRS 与一题三变、小三门、整卷拆卷、计算道场、LAN 4合1 手机伴侣与南大复试舱） | `50 / 50` | `50` | 学科筛选、随堂测/演草纸/交卷 + `ExamTimingReportCard` 单题耗时热力图（0 `NaN`）；周测/月考/全真模拟考场 500 分雷达 + FullMockExamModal 180m；`2024/2025/2026` 仿真套卷懒加载分包 `arsenal-mock-papers-*.js` `HTTP 200`；Mistake DNA 15 分钟手术卷；`MistakeBookPanel` FSRS 到期复刷筛选 + `MistakeVariantModal` 一题三变；`Eng1SmallThreeModal` / `EssayWritingStudioModal` 双入口；`QuestionBankManagerModal` Tab 4 整卷拆卷一键开考；CalcSpeedDrillModal 与错题徽标 `+1`；`LanSnapModal` 4合1 手机伴侣推送同步与 `ESC` 仅关顶层窗；InterviewSimulatorModal | `1440×900` Light、`1280×720`、`390×844` |
| **Analytics**（`v4.0.0` 模块化学情档案：`WeeklyCoachCard` + `MilestoneCalendarCard` + `StudyHeatmapPanel` + `ExamGrowthCurvePanel` + `SubjectMasteryPanel` + `MistakeDnaAnalyticsPanel` + `FsrsHealthPanel` + `DisciplineTimelinePanel` + `WeeklyReportModal`） | **`32 / 32`** | **`31`** | `WeeklyCoachCard` 懒加载生成诊断（4 KPI + 3 列诊断 + `[data-testid="weekly-coach-patch-preview"]` 滚动居中并采集浅色 `03-v40-analytics-coach-patch-1440.png` 与深林夜间 `04-v40-analytics-dark-1440.png`、折叠展开、一键应用与无损撤回）；导出 A4 错题复习卷、Markdown 笔记 `.md`、备份 `.json`；`MilestoneCalendarCard` 51 周网格 + 四阶段筛选 + W1/W20/W51；`WeeklyReportModal` 浅/深 `1080×1840` HiDPI PNG 校验、复制与 `.png` 下载；**新增 `v4.0.0` 模块化深度验真（+6 真实按钮）**：`SubjectMasteryPanel` 柱状图 ↔ 雷达图显式切换与 `ExamGrowthCurvePanel` SVG 曲线核验、`MistakeDnaAnalyticsPanel` 5 维错因基因聚类卡片点击聚焦与清除、`StudyHeatmapPanel` 60 天热力图单日单元格点击锁定与解锁、`DisciplineTimelinePanel` 时间线筛选 Tab（`破戒` / `拦截` / `全部`）、`FsrsHealthPanel` 4 桶健康条与「查看知识树」直达往返、`AnalyticsView`「给哥哥的周报」`BrotherWeeklyReport` 弹窗打开零裁切与 `ESC` 关闭 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **Settings**（督学与设置 5 大 Tab、Win11 防分心守卫 2.0 + 本机 Gemini CLI 智能向导） | `20 / 20` | `20` | Tab 1 浅色 ↔ 深林夜间主题、全局 3D 省电降级与 Math3dLab 2D 联动恢复；Tab 2 Lv.2 ↔ Lv.3 + Win11 防分心守卫 2.0（往返切换白名单独占、托盘保活、护眼轻提醒开关，预览右下角 20-20-20 护眼轻提醒卡片校验 20s 倒计时 0 `NaN` 并收起）；Tab 3 AI 与识图（双标签、本机 Gemini CLI 向导、高级选项展开/折叠、混合识图开关、Gemini API 48 模型拉取与 `gemma` 搜索）；Tab 4 浏览器伴侣扩展卡片；Tab 5 7 天滚动备份 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **GlobalModals**（全局命令面板、上手手册、沉浸自习室与下载弹窗） | `10 / 10` | `10` | `⌘K` CommandPalette 开关 / 本地讲义 RAG 芯片 / 检索「泰勒」直达跳转；`?` QuickstartGuideModal 开关（含 `v4.0.0` 旗舰介绍）/ Step 6 打卡步进 / 分类筛选；FocusStudioModal 开关 / 白噪音（深夜雨声 → 森林溪流 → 静音）；Web 顶栏 DownloadModal 开关 | `1440×900` Light、`1280×720` |
| **Persistence**（IndexedDB / 主题 / 军火库刷新持久化） | `1 / 1` | `1` | 切深林夜间主题并执行 `page.reload()`，断言 `data-theme="dark"`、向导不再复现、军火库 `2/6` 徽标与原生 IndexedDB `qinghe_study_os_idb_v1` `state` store 100% 持久化 | `1440×900` Dark → Light |
| **Viewport1280x720**（Win11 150% DPI 矮屏全路由 + **17 核心弹窗** + **守卫 2.0 护眼条零裁切** + CLI 向导） | **`25 / 25`** | **`25`** | 6 大主路由 0 横向溢出 + 下方 2.2 节全部 **17 个核心弹窗**四边与按钮 0 裁切 + **新增 `v4.0.0` Win11 守卫 2.0 + 20-20-20 护眼卡片 `1280×720` 边界盒断言零裁切并采集 `05-v40-settings-guard2-1280x720.png`** + 设置页「本机 Gemini CLI」展开高级选项 0 溢出 | `1280×720` Light |
| **Viewport390x844**（手机端 6 路由底栏 + 顶栏 + CLI 向导） | `8 / 8` | `8` | `< 768px` 固定底栏 6 大路由逐一切换 0 横向溢出 + 手机顶栏深浅主题切换 + 手机端设置页 AI Tab「本机 Gemini CLI」展开高级选项 0 溢出 | `390×844` Light + Dark |
| **Landing**（`landing.html` `v4.0.0` 旗舰封顶开源产品展示页） | `9 / 9` | `7` | `1440×900` Light 渲染（**强断言 `v4.0.0` 旗舰版本标识**、0 控制台报错/0 溢出，采集 `06-v40-landing-v40-1440.png` 与兼容校验截图 `06-v35-landing-v35-1440.png`）、Light ↔ Deep Forest Dark 往返切换、4 大导航锚点（`#features` / `#lab-showcase` / `#download` / `#ai-collab`）与下载区核验、`1280×720` 0 溢出、`390×844` 移动端抽屉菜单开关 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **总计（13 大模块全覆盖）** | **`305 / 305`（100%）** | **`300 / 300`** | **0 console error · 0 pageerror · 0 同源 404/5xx · 0 溢出 · 0 按钮裁切 · 0 `.katex-error` · 0 `**` · 0 `NaN` · 严格 6 项主导航 · 全量懒加载路由与分包 HTTP 200** | **3 视口 · 双主题** |

### 2.2 全部 17 个核心弹窗 `1280×720`（Win11 150% DPI 矮屏）零裁切专项矩阵

在 `1280×720` 视口下逐一打开以下全部 17 个弹窗，检查容器四边均落于 `[0, 1280] × [0, 720]` 视口内，且非滚动区的头/尾全部可点击按钮零顶/底/左右裁切（另于 `1440×900` 同步校验 `AddFlashcardModal` 与 `BrotherWeeklyReport` 零裁切及 `ESC` 关闭）：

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
| 16 | `LanSnapModal`（`v3.10.0` 局域网 4 合 1 手机伴侣弹窗） | `max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出 · `ESC` 仅关顶层窗） |
| 17 | `OnboardingWizard` | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` | PASS（0 裁切 · 0 溢出） |

### 2.3 `v4.0.0` 旗舰视觉实测截图清单（6-Screenshot Flagship Manifest）

| 序号 | 文件名 | 视口与主题 | 验证页面与核心视觉核验项 | 视觉复审结论 |
| :---: | :--- | :---: | :--- | :--- |
| 1 | `01-v40-dashboard-1440.png` | `1440×900` Light | 模块化 `DashboardView`（侧边栏 `v4.0.0` 与 6 项主导航、每日学习、355 天初试倒计时/剩余可用时间/今日学律进度 `0/4`、51 周里程碑进度条与拟南芥温室） | **PASS（0 溢出 · 0 `NaN` · 0 Emoji）** |
| 2 | `02-v40-flashcards-1440.png` | `1440×900` Light | 模块化 `FlashcardView`（`DeckOverviewHeader` 4 卡组与 `4/30` 进度、`FlashcardToolsPanel` 翻卡/拼写与磨耳朵连播条、`FlashcardReviewStage` 熟词僻义卡片与 `VocabBankTablePanel` 右栏检索） | **PASS（0 溢出 · 0 裁切 · 0 Emoji）** |
| 3 | `03-v40-analytics-coach-patch-1440.png` | `1440×900` Light | 模块化 `AnalyticsView` → `WeeklyCoachCard` 浅色模式（诊断三列 + 完整居中呈现 `weekly-coach-patch-preview` 6 项 180 分钟定向补丁与「一键应用到下周计划」主按钮 + 51 周周历衔接） | **PASS（0 溢出 · 0 `**` · 0 `NaN`）** |
| 4 | `04-v40-analytics-dark-1440.png` | `1440×900` Deep Forest Dark | 模块化 `AnalyticsView` → `WeeklyCoachCard` 与下周补丁预览深林夜间模式双主题 Token 对比度与边框一致性复核 | **PASS（暗色 Token 一致 · 0 白块残留）** |
| 5 | `05-v40-settings-guard2-1280x720.png` | `1280×720` Light | 督学与设置 → Win11 防分心守卫 2.0 三列卡片（白名单独占 / 托盘保活 / 20-20-20 护眼轻提醒）+ 右下角护眼轻提醒弹条（20s 倒计时 +「已完成放松」）矮屏零裁切、零 Toast 重叠复核 | **PASS（1280×720 矮屏 0 裁切 · 0 溢出）** |
| 6 | `06-v40-landing-v40-1440.png` | `1440×900` Light | `landing.html` `v4.0.0` 旗舰封顶展示页首屏（导航与 Hero `v4.0.0` 徽标、3 项能力胶囊、底部 5 列核心指标条单行无折行） | **PASS（0 控制台报错 · 0 溢出 · 0 Emoji）** |

### 2.4 键盘事件隔离与 `ESC` 一致性专项实测矩阵

在真实浏览器会话中，分别聚焦以下高频输入控件，真实派发键盘事件 `Space`、`?`、`1`、`s`，强制校验字符准确落入输入区且外层 `?` 上手手册、`⌘K` 命令面板、沉浸自习室与 FSRS 快捷键均未被误触发，随后按 `ESC` 键干净关闭弹窗：

| 弹窗 / 面板与输入控件 | 实测键入序列 | 字符完整写入 | 外层 `?` / 翻卡 / 快捷键误触数 | `ESC` 一致关闭 |
| :--- | :---: | :---: | :---: | :---: |
| `EssayWritingStudioModal`（`[data-testid="essay-editor-textarea"]`） | `Space` · `?` · `1` · `s` | **100% 写入**（尾缀精确匹配 ` ?1s`） | **0 误触** | **PASS** |
| `QuestionBankManagerModal` Tab 4（整套真题智能拆卷文本域） | `Space` · `?` · `1` · `s` | **100% 写入**（尾缀精确匹配 ` ?1s`） | **0 误触** | **PASS** |
| `Eng1SmallThreeModal` Part C 翻译（`[data-testid^="small3-trans-input-"]`） | `Space` · `?` · `1` · `s` | **100% 写入**（尾缀精确匹配 ` ?1s`） | **0 误触** | **PASS** |
| **`SpellingDictationPanel`（`[aria-label="拼写默写输入框"]`）** | `Space` · `?` · `1` · `s` | **100% 写入**（精确匹配 ` ?1s`） | **0 误触（未翻卡/未评 1 分/未弹手册）** | N/A |
| `LanSnapModal`（嵌套于 `PaperMistakeModal` 之上） | `Escape`（捕获阶段拦截） | N/A | **0 穿透误关底层弹窗** | **PASS** |
| `AddFlashcardModal` / `BrotherWeeklyReport` / `MistakeVariantModal` / `ClozeRecitationModal` / `WeeklyReportModal` | `Escape` | N/A | **0 误触** | **PASS** |

### 2.5 全量 7 套 Playwright 套件 + Electron 桌面集成 E2E 汇总（`v4.0.0` 全绿）

| 端到端套件 | 执行命令 | 实测结果 | 耗时 | 核心验证范围 |
| :--- | :--- | :---: | :---: | :--- |
| **1. 全站逐按钮魔鬼验收** | `npm run test:e2e:buttons` | **`305 / 305` PASS**（`300` 按钮） | `219.4s` | 13 模块、3 大新拆解视图深度交互、17 矮屏弹窗、3 视口双主题、`landing.html` `v4.0.0`、IndexedDB 刷新持久化 |
| **2. 第一周上手旅程** | `tests/e2e/first-week.spec.mjs` | **PASS** | `11.32s` | 首课启动、跳过/暂停、离线重载续学、TXT 导入、7 天排期、移动端确认与课程持久化 |
| **3. 日常学习双视口** | `tests/e2e/daily-study.spec.mjs` | **PASS** | `13.44s` | `1280×720` 与 `390×844` 双视口日常学习、作答暂存、断学补排恢复与次日定向复习 |
| **4. 随堂测验闭环** | `tests/e2e/quiz-journey.spec.mjs` | **PASS** | `5.88s` | 本地随堂测 67 分、错题重测 100 分、无虚构错题、刷新后双份成绩单持久与安全退出 |
| **5. 模考恢复与锁定** | `tests/e2e/exam-recovery.spec.mjs` | **PASS** | `15.50s` | 跨课程换卷、退出专注、计时拍照标疑非破坏性退出、演示档隔离与移动端超时锁定 |
| **6. 备份与哥哥周报** | `tests/e2e/backup-weekly.spec.mjs` | **PASS** | `6.27s` | 脱敏可迁移 JSON 备份、模拟 Gist 同步、本地凭据隔离与哥哥周报单次授权撤回 |
| **7. PWA 离线闭环** | `tests/e2e/pwa-offline.spec.mjs` | **PASS** | `4.53s` | Service Worker `v4.0.0` 离线缓存首次访问后断网重载、离线首次使用闪卡与随堂测 |
| **8. Electron 桌面集成** | `npm run test:e2e:electron` | **`11 / 11` PASS** | `3.13s` | **Part A（6/6）**：`dist-electron/main.cjs`（`365.7KB`）& `preload.cjs`（`4.9KB`）解析、10 个 IPC 与 3 组加固 `BrowserWindow` 契约、极简 PATH 下 `inspectGeminiCli`、托盘关闭策略与锁屏菜单、`whitelistOnlyDuringFocus` 窗口分类、`lanSnapBridge` 回环 HTTP `401/200` 鉴权与去重；**Part B（5/5）**：隔离 `--user-data-dir` 真实 Playwright `_electron` 启动、托盘 `setMinimizeToTray` 往返、状态保存/7 天滚动备份恢复、`BrowserBridge` 回环与 0 报错退出（**本机真实 `userData` 100% 零触碰**） |

---

## 3. 底层质量门禁：28 套件 222 用例单测、首屏体积与 357 天满载压测

除全量 7 套 Playwright 回归与 Electron 桌面 `11/11` 集成验证外，截至 `v4.0.0` 已构筑 **28 套件 / 222 用例** Vitest 单元测试与 **Guard 8 首屏体积预算**：

### 3.1 `v4.0.0` 模块化拆解、懒加载分包与 Guard 8 首屏体积实测

- **6 大巨型文件零环路拆解（-86.4%）**：`FlashcardView`（`4,151 → 455`）、`AnalyticsView`（`3,022 → 362`）、`DashboardView`（`2,862 → 621`）、`electron/lanSnapBridge`（`5,129 → 713`）、`electron/main`（`3,008 → 706`）、`src/services/exportService`（`3,088 → 31`），协调层总计 `21,260 → 2,888` 行，拆出 48 个职责单一子模块，DFS 循环依赖检测 **0 环路**。
- **主入口 `dist-web/assets/index-D9TWNFNa.js`**：实测 **`1,624.35 kB`（`1,624,350 B` / `1.55 MiB`，gzip `562.86 kB`）**，充裕满足 Guard 8 硬预算 `<= 1.80 MiB`（`1,887,436 B`）。
- **重型路由、交互与内容模块严格懒加载**：
  - 5 大次级路由：`AnalyticsView-Bm2bwUzQ.js`（`73.52 kB`）、`FlashcardView-BCo4PoGl.js`（`110.65 kB`）、`CurriculumView-D5KsUOal.js`（`119.98 kB`）、`ExamCenterView-VRuDbJMI.js`（`210.08 kB`）、`SettingsView-0Ca5qxnz.js`（`212.64 kB`）
  - 重型功能与军火库分包：`WeeklyCoachCard`、`LanSnapModal`、`arsenal-eng1-small3`（`168.44 kB`）、`arsenal-mock-papers`（`70.05 kB`）、`BioAssayKineticsLab`（`92.09 kB`）、`EssayWritingStudioModal`（`81.26 kB`）、`QuestionBankManagerModal`（`115.19 kB`）、`InterviewSimulatorModal`（`96.19 kB`）等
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

### 3.3 桌面回环桥接、Win11 守卫 2.0、局域网 4 合 1 与 AI 复盘教练单测覆盖

- **`src/__tests__/guardV2.test.ts`（14/14 PASS）**：覆盖白名单独占模式、网课标题放行、游戏窗口拦截、托盘关闭拦截策略（`exam_lock`/`hide_to_tray`/`close`）、托盘菜单模板及锁屏禁退、护眼提醒在测验与锁屏期间严格防打断。
- **`src/__tests__/lanCompanionSync.test.ts`（真实回环 HTTP 集成）**：覆盖零服务器局域网 4 合 1 手机伴侣的待刷错题/今日任务/听背词条快照构建、手机端双向回写合并、幂等去重与令牌鉴权。
- **`src/__tests__/weeklyCoach.test.ts`（6/6 PASS）**：覆盖零记录正式档诚实起步路径、7 日耗时黑洞 / 错因 DNA / FSRS 遗忘 Top 5 诊断、补丁幂等应用与无损撤回、外部 AI 润色去 `**` 与异常回退。
- **`src/__tests__/browserBridge.test.ts`（4/4 PASS）**：真实 `BrowserBridgeManager` 绑定 `127.0.0.1:0`，验证令牌 `401`、跨站 `403`、非法图片魔数 `400`、超 8 MB `413` 与 B 站时间戳截图回传。

---

## 4. 历次魔鬼自测中抓出并闭环处理的真实缺陷记录（`v3.3.0`–`v4.0.0`）

| 编号 | 版本 | 检出手段 | 精准定位与现象 | 根因与修复措施 | 复测状态 |
| :---: | :---: | :--- | :--- | :--- | :--- |
| **D-01** | `v3.3.0` | `390×844` 响应式 E2E 扫雷 | `InterviewSimulatorModal.tsx` 手机端顶栏「历史复试复盘」与 `ESC` 关闭按钮被推出右边界（`right = 599px > 390px`） | 顶栏按钮容器同时使用了 `flex-wrap` 与 `shrink-0` 导致超宽不收缩；改为 `min-w-0 max-w-full` 并限制移动端剧本栏 `max-h-[30vh]` | **已修复并复测 PASS** |
| **D-02** | `v3.3.0` | `1280×720` 矮屏弹窗扫雷 | `FlashcardView.tsx` 新建自定义闪卡弹窗在 `720px` 矮屏下底栏「确认创建」按钮被裁出视口 | 内部 `<form>` 缺少 `min-h-0` 导致 flex 子项撑破 `max-h-[90vh]` 容器；补齐 `min-h-0 flex-1 overflow-y-auto` 与头尾 `shrink-0` | **已修复并复测 PASS** |
| **D-03** | `v3.3.0` | `390×844` / `1280×720` 弹窗扫雷 | `CommandPalette.tsx` 范围芯片栏在 `390px` 右溢；`FocusStudioModal.tsx` 在 `720px` 矮屏因 `justify-center` 顶出视口 | 芯片栏改 `flex-wrap` 并缩小 `pt-[4vh]`；专注模态框拆为外层 `overflow-hidden` + 独立可滚内层 | **已修复并复测 PASS** |
| **D-04** | `v3.3.0` | WCAG 对比度与双主题视觉复审 | 深林暗色模式下 `--qh-ink-muted` 对比度仅 `3.72:1`（低于 AA `4.5:1`），且存在 10 处遗留浅色硬编码色值未做暗色重映射 | 在 `src/styles/index.css` 提亮暗色 `--qh-ink-muted` 至 `#8CA69A`（`5.50:1–6.24:1` 达 WCAG-AA）并补全全部 10 处暗色映射 | **已修复并复测 PASS** |
| **D-05** | `v3.3.0` | 手机实机截图视觉复审 | `390×844` 仪表盘「此刻优先开工」标签异常折行；桌面侧边栏切页存在 `75ms` 过渡闪烁 | 精调按钮 `whitespace-nowrap` 与侧边栏切页状态同步后重跑全绿 | **已修复并复测 PASS** |
| **D-06** | `v3.4.0` | `v3.4.0` 按钮 E2E 扩容与全仓静态巡检 | 军火库由 5 套扩容至 6 套（新增 `politics_traps_150`）后，3 处 UI 计数徽标分母仍硬编码 `/5` | 改为统一动态读取 `ARSENAL_PACK_CATALOG.length`（即 `6`），彻底消除静态分母漂移 | **已修复并复测 PASS** |
| **D-07** | `v3.5.0` | `v3.5.0` 截图视觉复审 | `EssayWritingStudioModal` 在流式精批完成瞬间截屏时，底栏主按钮因复用 `<button>` 节点处于 `150ms` 颜色过渡中间态 | 在 E2E 精批完成后预留 `260ms` 动效稳定窗并复核截图，确保主按钮呈现完整青禾翡翠 `#1B7F5C` 稳态 | **已修复并复测 PASS** |
| **D-08** | `v3.9.0` | `v3.9.0` 截图视觉复审（非阻断观察） | `BioAssayKineticsLab` 存 FSRS 闪卡时的 Toast 副文本以纯文本截断展示原始 `$K_m^{\text{app}}...$`，且 `CRISPR-Cas9` 较长显示公式在右侧窄栏内需横向滚动查看 | 均属现有 Toast 纯文本渲染与 `overflow-x-auto` 容器设计，0 `.katex-error`、0 页面溢出，记录供后续微调润色 | **记录留档（非阻断）** |
| **D-09** | `v3.10.0` → `v4.0.0` | `v3.10.0` 截图视觉复审 → `v4.0.0` 闭环复测 | `v3.10.0` 设置页点击「预览护眼轻提醒」时，右下角 `ToastViewport` 曾与 `EyeCareReminderBanner` 短时重叠 | `src/App.tsx` 已在 `eyeCareReminderOpen` 时自动将 `ToastViewport` 平移至 `left-4 bottom-4`，`v4.0.0` `05-v40-settings-guard2-1280x720.png` 复测彻底零重叠 | **已修复并复测 PASS** |

---

## 5. 8 大「历史问题 → 永久自动门禁」对照表（`npm run test:guards`）

为防止任何曾经发生过的真实用户痛点与跨平台缺陷在后续迭代中悄然复发，本仓库通过 `scripts/test-regression-guards.mjs`（接入 `.github/workflows/ci-quality.yml` 强制门禁）将 **8 类**历史问题永久固化为自动拦截红线：

| 门禁编号 | 历史真实问题 / 痛点来源 | 永久自动检查规则（`scripts/test-regression-guards.mjs`） | 涉及关键文件 |
| :---: | :--- | :--- | :--- |
| **Guard 1** | **GitHub Releases 发布说明为空洞英文 `Full Changelog`**，学生看不懂更新内容与安装包选型 | 校验 `.github/workflows/release-all.yml` 严禁 `generate_release_notes: true`，必须调用 `scripts/extract-release-notes.mjs` 提取 `CHANGELOG.md` 匹配当前版本（`4.0.0`）的完整中文日志 +「快速下载与安装包选型说明」 | `.github/workflows/release-all.yml`, `scripts/extract-release-notes.mjs`, `CHANGELOG.md` |
| **Guard 2** | **macOS 双击 `.app` / Win11 桌面端找不到本机 `gemini` CLI 命令**，且 CLI 安装/登录门槛高 | 强制校验 `buildAugmentedPath`（含跨平台增强 PATH）、3 个受限白名单 IPC（`ai:inspect-gemini-cli` / `ai:install-gemini-cli` / `ai:launch-gemini-cli-login`）、`@google/gemini-cli` 固定白名单、设置页 3 步向导与单测 `geminiCliSetup.test.ts` | `electron/geminiCliSetup.ts`, `electron/main.ts`, `src/components/settings/tabs/AiEngineTab.tsx`, `src/__tests__/geminiCliSetup.test.ts` |
| **Guard 3** | **硬编码过时 `gemini-2.5-*` 默认模型**导致 404/429，且失败时静默回退不诚实标注 | 全量扫描 `src/**/*.{ts,tsx}` 禁止在默认/推荐/回退位置硬编码 `gemini-2.5-*`；校验多代际自动排序与 12 槽位自动探通逻辑完好 | `src/services/ai/geminiModels.ts`, `src/services/ai/providers.ts` |
| **Guard 4** | **首次打开混入演示假数据**（28 天连胜/模拟错题）与**监督 Webhook 误默认开启** | 校验 `seedData.ts` 中 `webhookConfig.enabled` 严格默认 `false`、`storage.ts` 保留 `profileMode` 隔离与 `scripts/test-p0-migration.mjs` 存在 | `src/data/seedData.ts`, `src/services/storage.ts`, `scripts/test-p0-migration.mjs` |
| **Guard 5** | **题库 / 军火库出现重复题干、裸露 `**` Markdown 星号或 KaTeX 渲染报错** | 强制校验 `scripts/audit-question-bank.mjs` 存在且在 `.github/workflows/ci-quality.yml` 中作为阻塞门禁执行 `npm run audit:bank` | `scripts/audit-question-bank.mjs`, `.github/workflows/ci-quality.yml` |
| **Guard 6** | **CI 打包触发 `electron-builder` 误索要 `GH_TOKEN` 失败**，以及锁文件/源码误混入私有内网源或个人路径 | 校验 `electron-builder.yml` `publish: null`、`package.json` `--publish never`、双工作流 `GH_TOKEN: ""`；全仓扫描 `package-lock.json` 与源码确保 0 内网域名/个人路径泄漏 | `electron-builder.yml`, `package.json`, `.github/workflows/*.yml`, `package-lock.json` |
| **Guard 7** | **UI 迭代后按钮假响应、矮屏裁切或某模块静默退化** | 强制校验 `tests/e2e/button-audit.spec.mjs` 存在、`package.json` 暴露 `test:e2e:buttons` 且 `.github/workflows/ci-quality.yml` 在每次构建后自动跑完逐按钮 Playwright 验收 | `tests/e2e/button-audit.spec.mjs`, `package.json`, `.github/workflows/ci-quality.yml` |
| **Guard 8** | **首屏主入口 JS 体积膨胀至 >5 MB 拖慢冷启动**，或 `vendor-three` / 军火库被误预加载进首屏 | 硬性阻断 `dist-web/assets/index-*.js > 1,887,436 B`（`1.80 MiB`，`v4.0.0` 实测 `1.55 MiB`）；强制校验 `vite.config.ts` 7 大 Vendor + 懒加载军火库拆包规则与 `dist-web/index.html` 对 `vendor-three-*`/`arsenal-*` 零预加载 | `vite.config.ts`, `src/App.tsx`, `public/sw.js`, `scripts/test-regression-guards.mjs` |

---

## 6. 本地复现命令与交付证据索引

```bash
# 1. 构建 Web 与 Electron 桌面产物（主包 1.55 MiB + 7 Vendor + 5 懒加载路由 + 懒加载军火库/教练/伴侣分包 + sw.js v4.0.0）
npm run build:web && npm run build:electron

# 2. 执行全站 305 项（300 真实按钮）魔鬼 Playwright 回归（自动起随机端口服务器并落盘结构化 JSON 报告）
npm run test:e2e:buttons

# 3. 执行 6 套专项端到端流程回归 + Electron 桌面 11/11 集成回归（零触碰本机真实 userData）
npm run test:e2e:specialized && npm run test:e2e:electron

# 4. 执行 28 套件 222 用例单测、题库与公式刚性审计、历史版本防退化与 8 大永久防回归守卫
npm run test:unit && npm run audit:bank && npm run test:v33 && npm run test:v34 && npm run test:v35 && npm run test:guards
```

> 注：Windows 11 实体机专属原生 Win32 API（前台守护、白名单独占、托盘最小化保活、多屏深林遮罩、SmartScreen 放行、`%APPDATA%` 覆盖升级与局域网真机扫码体验）遵循诚实口径原则（当前状态：`未实测`），详见 [VERIFICATION_MATRIX.md](./VERIFICATION_MATRIX.md) 中标明的待实机核验清单。
