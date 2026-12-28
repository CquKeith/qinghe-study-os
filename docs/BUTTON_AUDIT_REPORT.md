# 青禾学律 · QingHe StudyOS `v3.8.0` 按钮与学习流程验收

新版补测第一周资料导入和排期、跨课程换卷、模考恢复、断学补排、错题跨日复习、脱敏备份与哥哥周报撤回。专项流程与原有按钮审计分开计数。

2026-12-28，本地 Chrome 全站审计通过 241/241 项，其中真实按钮操作 237/237 项。控制台报错、页面异常、同源请求失败和页面检查缺陷均为 0。覆盖 1440×900、1280×720 和 390×844 视口。详见[验证矩阵](./VERIFICATION_MATRIX.md)。

## v3.7.0 历史记录

## 新手引导与复习

本地 Chrome 全站检查通过 241/241 项，其中按钮操作 237/237 项。控制台错误、页面异常、同源请求失败均为 0。下表另记完整学习流程的实测结果。

| 操作 | 界面记录 |
| --- | --- |
| 点「开始新手引导」，翻面评分，再点「做英语随堂题」并交卷 | 引导进入第 3 步，答对 2/3 题，成绩为 67 分，页面提供「查看学习记录」。 |
| 从报告点「一键刷错题」，重新作答并交卷 | 复测只出现 1 题。答对后显示 1/1 题、100 分。 |
| 给 3 张闪卡评分，其中 1 张选「忘记重来」，再刷新 | 今日进度显示 3/30。待重学的卡片有「本轮复现」标识，可以继续背词。 |
| 完成一轮 15 张闪卡 | 页面分别显示本轮完成 15 张、今日累计 15/30 和卡组剩余张数，可继续下一轮或返回今日督学。 |

复测时先构建 Web 版，再运行 `node tests/e2e/quiz-journey.spec.mjs` 检查答卷退出、错题重练和刷新后的历史成绩。闪卡续练与跨日计数用 `npm run test:unit -- src/__tests__/flashcardRound.test.ts` 核对。全站按钮检查仍使用 `npm run test:e2e:buttons`，下方数字只对应历史版本。

---

## 历史记录 · 青禾学律 · QingHe StudyOS `v3.6.0` 全站逐按钮魔鬼验收报告（Button Audit Report）

> **验收红线与零容忍门禁**：全站每一个页面、每一个 Tab、每一个弹窗与每一种终端视口（`1440×900` Light/Dark、`1280×720` Win11 150% DPI 矮屏、`390×844` 手机端、`landing.html`）均由自动化 Playwright 套件（`npm run test:e2e:buttons` → `tests/e2e/button-audit.spec.mjs`）真实点击并验证 DOM / 状态 / 持久化副作用，严格执行 **0 console error · 0 uncaught pageerror · 0 同源 HTTP 4xx/5xx · 0 横向溢出（`scrollWidth <= clientWidth + 2`）· 0 弹窗按钮裁切 · 0 `.katex-error` · 0 原始 `**` Markdown 残留 · 0 `NaN`/`undefined` 文本泄漏 · 严格 6 项一级侧边栏导航（零新增菜单臃肿）· 5 大懒加载路由零白屏且分片 `HTTP 200` · 输入区 `Space`/`?`/`1`/`s` 键盘热键 100% 隔离**。

---

## 1. 验收总览（`v3.3.0` → `v3.4.0` → `v3.5.0` → `v3.6.0` 演进）

| 验收维度 | `v3.3.0` 基线 | `v3.4.0` 实测 | `v3.5.0` 实测 | `v3.6.0` 终极全量实测 |
| :--- | :--- | :--- | :--- | :--- |
| **总自动化检查项** | `159 / 159`（100%） | `199 / 199`（100%） | `232 / 232`（100%） | **`240 / 240`（100% PASS，新增 +8 项 `v3.6.0` 核心检查）** |
| **真实按钮 / 控件交互步数** | `156 / 156`（100%） | `196 / 196`（100%） | `228 / 228`（100%） | **`236 / 236`（100% PASS，新增 5 大懒加载路由 + 3 处 A4 口袋打印册下载）** |
| **首屏主入口体积（Guard 8）** | 未拆包 | 未拆包 | `~5.2 MB` 单块 | **`1.44 MiB`（`1,508.59 kB` / gzip `514.26 kB`，瘦身 -71%，`<= 1.80 MiB`）** |
| **Vitest 单元测试套组** | 6 套件 | 8 套件 | 13 套件 / 96 用例 | **`15 套件 / 104 用例`（新增 `exportHandbooks.test.ts` + `browserExtension.test.ts`）** |
| **覆盖核心工作区 & 矮屏弹窗** | 12 模块 · 10 矮屏弹窗 | 12 模块 · 11 矮屏弹窗 | 12 模块 · 13 矮屏弹窗 | **13 模块（含 `LazyRoutes`）· 13 矮屏弹窗** |
| **覆盖视口与双主题** | `1440×900` · `1280×720` · `390×844` | + `landing.html` | + `landing.html` `v3.5.0` | **`1440×900` (Light + Dark) · `1280×720` · `390×844` + `landing.html` `v3.6.0`** |
| **控制台 / 页面 / 同源资源异常** | `0 / 0 / 0` | `0 / 0 / 0` | `0 / 0 / 0` | **`0 / 0 / 0`** |
| **DOM 卫生 / 裁切 / KaTeX / 泄漏缺陷** | `0` | `0` | `0` | **`0`** |
| **辅助自动化门禁** | `test:v33` · `guards (7/7)` | `test:v34` · `guards (7/7)` | `test:v35` · `guards (7/7)` | **`test:v33`–`test:v35` · `test:guards (8/8，新增 Guard 8 体积预算)`** |

---

## 2. 逐工作区 & 逐弹窗按钮实测清单

> 下表逐模块记录 `tests/e2e/button-audit.spec.mjs` 真实点击的交互控件、断言副作用及覆盖的视口与主题。

### 2.1 全部 13 大模块实测按钮数与通过率明细

| 模块 / 工作区 | 实测检查项 | 真实按钮数 | 实测交互范围与核心断言 | 覆盖视口 & 主题 |
| :--- | :---: | :---: | :--- | :--- |
| **OnboardingWizard**（首次启动向导、档案隔离与侧边栏零臃肿守卫） | `14 / 14` | `12` | 备考阶段切换（强化/冲刺/基础）、每日预算 `300m`、步骤前进/后退（Step 1 ↔ 2 → 3）、分心黑名单芯片 `B站` 切换、进入正式零记录新档（验证 `连续 0 天`、`0 道错题`、`data-profile-mode="formal"`）、**强断言 `aside nav[aria-label="主导航"] button` 严格等于 `6` 项且路由齐全（零新增一级菜单红线）**、设置页切换演示体验档案、顶栏恢复正式零记录新档 | `1440×900` Light、`1280×720` |
| **LazyRoutes**（`v3.6.0` 5 大懒加载次级路由零白屏与 HTTP 200 分片实测） | **`5 / 5`** | **`5`** | 依次切换 **课程与资料库（`CurriculumView-*.js`）**、**闪卡背词（`FlashcardView-*.js`）**、**测评与错题（`ExamCenterView-*.js`）**、**学情档案（`AnalyticsView-*.js`）**、**督学与设置（`SettingsView-*.js`）** 5 大 `React.lazy` 次级路由：断言 `<main>` 立即呈现有效业务内容（`innerText >= 40 chars`）、零持久卡死在 `[data-testid="view-suspense-fallback"]`、对应懒加载 chunk 正常返回 **`HTTP 200`** 且 0 横向溢出 | `1440×900` Light |
| **Dashboard**（今日督学作战台 + 本周战报入口） | `17 / 17` | `17` | 侧边栏路由切换、51 周备考里程碑紧凑摘要条（0 `NaN` + 跳转学情周历往返）、极简开工 ↔ 全局作战台切换、青禾温室物种切换（水稻/拟南芥）与 3D 生态缸 ↔ 2D 省电标本切换、悬浮督学条开关、导出考前 A4 折叠公式小册 `.html`、快捷直达沉浸自习室与速查命令面板、`WeeklyReportModal` 仪表盘入口打开校验 `data:image/png`（`naturalWidth >= 1000`）与 `ESC` 关闭 | `1440×900` Light、`1280×720`、`390×844` |
| **Curriculum**（知识树、116 公式 / 82 长难句 / 16 范文分页 + **A4 口袋打印册下载**、作文精批工作台、3D 实验室与 6 套军火库） | **`67 / 67`** | **`67`** | 四科卡片切换、节点笔记保存与「排入今日」、FeynmanTutorModal 开关与提问；数二公式宝典 `116` 条低 DOM 分页（`18 → 36 → 116 → 18`）+ **`v3.6.0` 点击 `[data-testid="export-math2-handbook-btn"]` 触发 `.html` 真实下载且 0 报错**；英一长难句 `82` 句低 DOM 分页（`18 → 36 → 82 → 18`）+ **`v3.6.0` 点击 `[data-testid="export-eng1-handbook-btn"]` 触发 `.html` 真实下载且 0 报错**；英一作文模板 `16` 篇（Part A 8 + Part B 8）+ **`v3.6.0` 作文 Tab 再次点击 `[data-testid="export-eng1-handbook-btn"]` 校验 `.html` 下载 0 报错**；`EssayWritingStudioModal`（Part A 15m ↔ Part B 35m、草稿/词数标尺/Chinglish、输入隔离、4 维评分与逐句升格、历史归档、`ESC`）；Local RAG、BioPathwayLab、ExperimentalDesignLab、Math3dLab 5 场景、Bio3dAnatomyLab 7 标本、ArsenalManagerModal 6 套军火库 + 5 政治分析题框架 | `1440×900` Light、`1280×720`、`390×844` |
| **Flashcards**（FSRS 闪卡背词与拼写默写） | `13 / 13` | `13` | 3 大卡组切换（数学二公式 / 南大生物术语 / 英语一核心词汇）、正面翻面、FSRS 四档评分（`Again` / `Hard` / `Good` / `Easy`）、切换「拼写默写」、点击「提示下一个字母」与「核对拼写」逐字母对比、切回翻卡模式、VocabImportModal 开关 | `1440×900` Light、`1280×720`、`390×844` |
| **ExamCenter**（测评中心、作文工作台双入口、整卷智能拆卷一键开考、10 分钟计算道场与南大复试模拟舱） | `40 / 40` | `40` | 学科筛选、课后随堂测/演草纸/交卷、周测/月考/全真模拟考场 500 分雷达、FullMockExamModal 180m 开考/暂停/退出、Mistake DNA 15 分钟手术卷、**`EssayWritingStudioModal` 测评中心顶栏双入口打开与 `ESC` 关闭（`v3.5.0`）**、**`QuestionBankManagerModal` Tab 4「整套真题智能拆卷」（`v3.5.0`：切换 Tab 4、点击「填入示例整卷」校验识别 `6` 题与 0 `.katex-error`、编辑框真实键入 `Space`/`?`/`1`/`s` 零误触全局快捷键、单题内联微调保存、单题剔除 `6 → 5` 与「恢复已剔除」`5 → 6`、点击「一键导入套卷并立刻开考」断言弹窗自动关闭并直达活跃考场答题视图、安全退出考场、`ESC` 关闭弹窗）**、CalcSpeedDrillModal 全流程与错题徽标 `+1`、LanSnapModal、InterviewSimulatorModal 3 剧本/作答/评分单归档 | `1440×900` Light、`1280×720`、`390×844` |
| **Analytics**（学情档案、51 周备考周历与本周战报长图 PNG） | `20 / 20` | `20` | 错因分布 / 各科掌握度（雷达图 ↔ 柱状图）、导出 A4 错题复习卷、导出 Markdown 笔记 `.md`、备份学习数据 `.json`、MilestoneCalendarCard 51 周网格 + 四阶段筛选（18w/16w/11w/6w/51w）+ W1/W20/W51 明细检视、**`WeeklyReportModal`（`v3.5.0`：学情档案入口打开、切换「草本浅色」与「深林夜间」校验 `img[src^="data:image/png"]` 真实加载 `1080×1840` `naturalWidth >= 1000`、截图 `03-v35-weekly-report-light-1440.png` & `04-v35-weekly-report-dark-1440.png`、点击「复制图片到剪贴板」与「下载高颜值长图 PNG」校验 `.png` 下载 0 报错、`ESC` 关闭）** | `1440×900` Light、`1280×720`、`390×844` |
| **Settings**（督学与设置 5 大 Tab + 本机 Gemini CLI 智能向导） | `16 / 16` | `16` | Tab 1 浅色 ↔ 深林夜间主题、全局 3D 省电降级与 Math3dLab 2D 联动恢复；Tab 2 Lv.2 ↔ Lv.3；Tab 3 AI 与识图（`省钱推荐` + `极速/识图` 双标签、本机 Gemini CLI 向导、高级选项展开/折叠、混合识图开关 `#gemini-cli-hybrid-image`、Gemini API 48 模型拉取展开与 `gemma` 搜索）；Tab 4 浏览器伴侣扩展卡片；Tab 5 7 天滚动备份新建与刷新 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **GlobalModals**（全局命令面板、上手手册、沉浸自习室与下载弹窗） | `10 / 10` | `10` | `⌘K` CommandPalette 开关 / 本地讲义 RAG 芯片 / 检索「泰勒」直达跳转；`?` QuickstartGuideModal 开关 / Step 6 打卡步进 / 分类筛选；FocusStudioModal 开关 / 白噪音（深夜雨声 → 森林溪流 → 静音）；Web 顶栏 DownloadModal 开关 | `1440×900` Light、`1280×720` |
| **Persistence**（IndexedDB / 主题 / 军火库刷新持久化） | `1 / 1` | `1` | 切深林夜间主题并执行 `page.reload()`，断言 `data-theme="dark"`、向导不再复现、军火库 `2/6` 徽标与原生 IndexedDB `qinghe_study_os_idb_v1` `state` store 100% 持久化 | `1440×900` Dark → Light |
| **Viewport1280x720**（Win11 150% DPI 矮屏全路由 + 13 弹窗 + CLI 向导） | `20 / 20` | `20` | 6 大主路由 0 横向溢出 + 下方 2.2 节全部 **13 个核心弹窗**（含 `v3.5.0` `QuestionBankManagerModal` Tab 4 整套真题智能拆卷截图 `02-v35-paper-splitter-1280x720.png`、`EssayWritingStudioModal`、`WeeklyReportModal` 与 `CalcSpeedDrillModal`）四边与按钮 0 裁切 + 设置页「本机 Gemini CLI」展开高级选项 0 溢出 | `1280×720` Light |
| **Viewport390x844**（手机端 6 路由底栏 + 顶栏 + CLI 向导） | `8 / 8` | `8` | `< 768px` 固定底栏 6 大路由逐一切换 0 横向溢出 + 手机顶栏深浅主题切换 + 手机端设置页 AI Tab「本机 Gemini CLI」展开高级选项 0 溢出 | `390×844` Light + Dark |
| **Landing**（`landing.html` `v3.6.0` 开源产品展示页） | `9 / 9` | `7` | `1440×900` Light 渲染（截图 `06-v35-landing-v35-1440.png`）、Light ↔ Deep Forest Dark 往返切换、4 大导航锚点（`#features` / `#lab-showcase` / `#download` / `#ai-collab`）与下载区核验、`1280×720` 0 溢出、`390×844` 移动端抽屉菜单开关 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **总计（13 大模块全覆盖）** | **`240 / 240`（100%）** | **`236 / 236`** | **0 console error · 0 pageerror · 0 同源 404/5xx · 0 溢出 · 0 按钮裁切 · 0 `.katex-error` · 0 `**` · 0 `NaN` · 严格 6 项主导航 · 5 懒加载路由 HTTP 200** | **3 视口 · 双主题** |

### 2.2 全部 13 个核心弹窗 `1280×720`（Win11 150% DPI 矮屏）零裁切专项矩阵

在 `1280×720` 视口下逐一打开以下全部 13 个弹窗，检查容器四边均落于 `[0, 1280] × [0, 720]` 视口内，且非滚动区的头/尾全部可点击按钮零顶/底/左右裁切：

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
| 9 | **`QuestionBankManagerModal`（`v3.5.0` Tab 4 整套真题智能拆卷）** | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | **PASS（0 裁切 · 0 溢出 · `ESC` 关闭）** |
| 10 | **`EssayWritingStudioModal`（`v3.5.0` 英语一 30 分作文精批工作台）** | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | **PASS（0 裁切 · 0 溢出 · `ESC` 关闭）** |
| 11 | **`WeeklyReportModal`（`v3.5.0` 本周备考战报 1080×1840 PNG 长图）** | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto` | **PASS（0 裁切 · 0 溢出 · `ESC` 关闭）** |
| 12 | `CalcSpeedDrillModal`（`v3.4.0` 10 分钟计算手速道场） | `max-h-[92vh] sm:max-h-[90vh]` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出） |
| 13 | `OnboardingWizard` | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` | PASS（0 裁切 · 0 溢出） |

### 2.3 `v3.5.0` 键盘事件隔离与 `ESC` 一致性专项实测矩阵

在真实浏览器会话中，分别聚焦以下高频长文本输入弹窗内的 `<textarea>`，真实派发键盘事件 `Space`、`?`、`1`、`s`，强制校验字符准确落入文本框且外层 `?` 上手手册、`⌘K` 命令面板、沉浸自习室均未被误触发，随后按 `ESC` 键干净关闭弹窗：

| 弹窗与输入控件 | 实测键入序列 | 字符完整写入 | 外层 `?` 手册 / 弹窗误触数 | `ESC` 一致关闭 |
| :--- | :---: | :---: | :---: | :---: |
| `EssayWritingStudioModal`（`[data-testid="essay-editor-textarea"]`） | `Space` · `?` · `1` · `s` | **100% 写入**（尾缀精确匹配 ` ?1s`） | **0 误触** | **PASS** |
| `QuestionBankManagerModal` Tab 4（整套真题智能拆卷文本域） | `Space` · `?` · `1` · `s` | **100% 写入**（尾缀精确匹配 ` ?1s`） | **0 误触** | **PASS** |
| `WeeklyReportModal`（仪表盘与学情档案双入口） | `Escape` | N/A | **0 误触** | **PASS** |

---

## 3. `v3.5.0`–`v3.6.0` 底层质量门禁：15 套件 104 用例单测、首屏瘦身与 357 天满载压测

除 240 项端到端逐按钮 Playwright 回归外，Wave 9 (`v3.5.0`) 与 Wave 10 (`v3.6.0`) 构筑了完整的 **15 套件 / 104 用例** Vitest 单元测试与 **Guard 8 首屏体积预算**：

### 3.0 `v3.6.0` Vitest 单元测试全量汇总（`15 套件 / 104 用例`，100% PASS）与 Guard 8 体积实测

- **全量 15 套件 / 104 用例（`npm run test:unit`）**：包含既有 13 套件 96 用例（FSRS/500 分雷达 8、P0 迁移 6、IndexedDB >6MB 5、LAN FSRS 3、导入/DNA/RAG 6、Gemini/复试舱 8、Gemini CLI 15、1,000 种子计算道场 7、作文精批 10、整卷拆卷 7、周报长图 8、真实回环桥 4、357 天满载压测 9）以及 **`v3.6.0` 新增 2 套件 8 用例**：
  - **`src/__tests__/exportHandbooks.test.ts`（4 用例）**：全量验证数学二 116 条公式与反例离线 KaTeX MathML 矢量渲染、英语一 82 句长难句 + 16 篇范文完整结构、空数据容错与 0 CDN / 0 Emoji / 0 `NaN` / 0 裸露 `**` 卫生红线。
  - **`src/__tests__/browserExtension.test.ts`（4 用例）**：全量验证 Chrome/Edge MV3 `manifest.json` 与 `package.json` 版本同步（`3.6.0`）、声明文件完整性、最小权限白名单、零遥测域名、PNG 图标魔数与脚本语法检查。
- **`Guard 8` 首屏主包体积预算实测**：`dist-web/assets/index-*.js` 由 `v3.5.0` ~5.2 MB 瘦身 **-71%** 至 **`1,508.59 kB`（`1.44 MiB`，gzip `514.26 kB`）**，充裕满足 `<= 1.80 MiB`（`1,887,436 B`）硬预算；7 大 Vendor（`vendor-three` / `vendor-react` / `vendor-recharts` / `vendor-katex` / `vendor-pdfjs` / `vendor-motion` / `vendor-icons`）与 6 套军火库分片完整，`dist-web/index.html` 对 `vendor-three-*` 与 `arsenal-*` 严格 **0 预加载**。

### 3.1 357 天满载性能与混沌韧性压测（`src/__tests__/fullLoadPerf.test.ts`，9/9 PASS）

模拟 28 考研完整 357 天备考周期极限档案（**3,903 KB** 真实全量状态：**357 天连续热力图 + 2,000 张 FSRS 闪卡 + 300 道四科错题 + 30 份四科全真模考报告 + 全部 6 套官方军火库已装 + 120 切片双语 RAG**）：

| 满载压测维度 | 实测数据规模 | 实测耗时 | 阈值预算 | 结果 |
| :--- | :--- | :---: | :---: | :---: |
| **IndexedDB 写入 / 回读** | 3,903 KB 全量满载状态 | `30.70 ms` / `14.67 ms` | `< 800 ms` / `< 500 ms` | **PASS（0 丢失）** |
| **7 天滚动快照轮转与恢复** | 连续 10 天写入自动裁剪保留最新 7 天 + 单日快照恢复 | `209.17 ms` / `8.01 ms` | `< 2500 ms` / `< 500 ms` | **PASS（100% 无损）** |
| **全量 JSON 导出 / 解析归一化** | `3,903 KB` 导出 / `parseImportedStateJson` / `migrateAndHydrateState` | `10.16 ms` / `11.52 ms` / `2.93 ms` | `< 300 ms` / `< 300 ms` / `< 200 ms` | **PASS（30 模考 + 357 天无损）** |
| **FSRS 到期调度与批量复习** | 2,000 卡到期筛选+保留率（1,000 到期） / 批量 200 次 `reviewFlashcard` | `1.31 ms` / `4.26 ms` | `< 100 ms` / `< 150 ms` | **PASS（0 `NaN`）** |
| **Mistake DNA 聚类与手术卷** | 300 道四科错题 5 基因聚类 / 6 份 15 分钟手术卷组卷 | `0.71 ms` / `1.72 ms` | `< 80 ms` / `< 80 ms` | **PASS（0 `NaN`）** |
| **四科 500 分雷达汇总** | 30 份四科全真模考（`composite = 433/500`, `safe`） | `0.64 ms` | `< 50 ms` | **PASS（0 `NaN`）** |
| **51 周 · 357 天里程碑周历** | 3 个时间锚点 × 51 周聚合（`totalMins = 82,060`） | `2.48 ms` | `< 100 ms` | **PASS（0 `NaN`）** |
| **本地双语 BM25 RAG 检索引擎** | 120 切片建索引（824 词项）/ 3 组中英双语 Top-5 检索 | `5.72 ms` / `1.12 ms` | `< 200 ms` / `< 60 ms` | **PASS（Top-1 100% 命中）** |
| **混沌故障注入自愈** | 截断/畸形 JSON、脏 `NaN`/`Infinity`、缺失字段、`QuotaExceededError`（LS + IDB 双故障 + RAG 紧凑降级） | — | 零未捕获异常、下游 0 `NaN` | **PASS（100% 平滑自愈）** |

### 3.2 真实桌面回环桥接协议闭环单测（`src/__tests__/browserBridge.test.ts`，4/4 PASS，`135 ms`）

直接实例化真实 `BrowserBridgeManager` 绑定 `127.0.0.1:0`（强制验证绝不监听 `0.0.0.0`）：校验 `GET /api/health`、`GET /api/focus-state`、`POST /api/capture-note` 的令牌鉴权（`401`）、非法跨站 `Origin` 拦截（`403`）、伪造图片魔数/`javascript:` URL 拦截（`400`）、超 8 MB 大载荷拦截（`413`）、合法 B 站 `?t=742` 时间戳 + 真 PNG/WebP 魔数截图回调、`regenerateToken()` 旧令牌即时失效与 `stop()` 端口彻底回收。

---

## 4. `v3.3.0` + `v3.4.0` + `v3.5.0` 魔鬼自测中抓出并闭环处理的真实缺陷记录

以下缺陷均在 Wave 7 (`v3.3.0`)、Wave 8 (`v3.4.0`) 与 Wave 9 (`v3.5.0`) 的真实逐按钮 E2E、多视口扫雷与静态巡检中被拦截并闭环处理：

| 编号 | 版本 | 检出手段 | 精准定位与现象 | 根因与修复措施 | 复测状态 |
| :---: | :---: | :--- | :--- | :--- | :--- |
| **D-01** | `v3.3.0` | `390×844` 响应式 E2E 扫雷 | `InterviewSimulatorModal.tsx` 手机端顶栏「历史复试复盘」与 `ESC` 关闭按钮被推出右边界（`right = 599px > 390px`） | 顶栏按钮容器同时使用了 `flex-wrap` 与 `shrink-0` 导致超宽不收缩；改为 `min-w-0 max-w-full` 并限制移动端剧本栏 `max-h-[30vh]` | **已修复并复测 PASS** |
| **D-02** | `v3.3.0` | `1280×720` 矮屏弹窗扫雷 | `FlashcardView.tsx` 新建自定义闪卡弹窗在 `720px` 矮屏下底栏「确认创建」按钮被裁出视口 | 内部 `<form>` 缺少 `min-h-0` 导致 flex 子项撑破 `max-h-[90vh]` 容器；补齐 `min-h-0 flex-1 overflow-y-auto` 与头尾 `shrink-0` | **已修复并复测 PASS** |
| **D-03** | `v3.3.0` | `390×844` / `1280×720` 弹窗扫雷 | `CommandPalette.tsx` 范围芯片栏在 `390px` 右溢；`FocusStudioModal.tsx` 在 `720px` 矮屏因 `justify-center` 顶出视口 | 芯片栏改 `flex-wrap` 并缩小 `pt-[4vh]`；专注模态框拆为外层 `overflow-hidden` + 独立可滚内层 | **已修复并复测 PASS** |
| **D-04** | `v3.3.0` | WCAG 对比度与双主题视觉复审 | 深林暗色模式下 `--qh-ink-muted` 对比度仅 `3.72:1`（低于 AA `4.5:1`），且存在 10 处遗留浅色硬编码色值未做暗色重映射 | 在 `src/styles/index.css` 提亮暗色 `--qh-ink-muted` 至 `#8CA69A`（`5.50:1–6.24:1` 达 WCAG-AA）并补全全部 10 处暗色映射 | **已修复并复测 PASS** |
| **D-05** | `v3.3.0` | 手机实机截图视觉复审 | `390×844` 仪表盘「此刻优先开工」标签异常折行；桌面侧边栏切页存在 `75ms` 过渡闪烁 | 精调按钮 `whitespace-nowrap` 与侧边栏切页状态同步后重跑全绿 | **已修复并复测 PASS** |
| **D-06** | `v3.4.0` | `v3.4.0` 按钮 E2E 扩容与全仓静态巡检 | 军火库由 5 套扩容至 6 套（新增 `politics_traps_150`）后，3 处 UI 计数徽标分母仍硬编码 `/5` | 改为统一动态读取 `ARSENAL_PACK_CATALOG.length`（即 `6`），彻底消除静态分母漂移 | **已修复并复测 PASS** |
| **D-07** | `v3.5.0` | `v3.5.0` 截图视觉复审 | `EssayWritingStudioModal` 在流式精批完成瞬间截屏时，底栏主按钮因复用 `<button>` 节点处于 `150ms` 颜色过渡中间态 | 在 E2E 精批完成后预留 `260ms` 动效稳定窗并复核截图，确保主按钮呈现完整青禾翡翠 `#1B7F5C` 稳态 | **已修复并复测 PASS** |

---

## 5. 8 大「历史问题 → 永久自动门禁」对照表（`npm run test:guards`）

为防止任何曾经发生过的真实用户痛点与跨平台缺陷在后续迭代中悄然复发，本仓库通过 `scripts/test-regression-guards.mjs`（接入 `.github/workflows/ci-quality.yml` 强制门禁）将 **8 类**历史问题永久固化为自动拦截红线：

| 门禁编号 | 历史真实问题 / 痛点来源 | 永久自动检查规则（`scripts/test-regression-guards.mjs`） | 涉及关键文件 |
| :---: | :--- | :--- | :--- |
| **Guard 1** | **GitHub Releases 发布说明为空洞英文 `Full Changelog`**，学生看不懂更新内容与安装包选型 | 校验 `.github/workflows/release-all.yml` 严禁 `generate_release_notes: true`，必须调用 `scripts/extract-release-notes.mjs` 提取 `CHANGELOG.md` 匹配当前版本的完整中文日志 +「快速下载与安装包选型说明」 | `.github/workflows/release-all.yml`, `scripts/extract-release-notes.mjs`, `CHANGELOG.md` |
| **Guard 2** | **macOS 双击 `.app` / Win11 桌面端找不到本机 `gemini` CLI 命令**，且 CLI 安装/登录门槛高 | 对 `>= 3.4.0` 强制校验 `buildAugmentedPath`（含 `/opt/homebrew/bin` 等跨平台增强 PATH）、3 个受限白名单 IPC（`ai:inspect-gemini-cli` / `ai:install-gemini-cli` / `ai:launch-gemini-cli-login`）、`@google/gemini-cli` 固定白名单、设置页 3 步向导与单测 `geminiCliSetup.test.ts` | `electron/geminiCliSetup.ts`, `electron/main.ts`, `src/components/settings/tabs/AiEngineTab.tsx`, `src/__tests__/geminiCliSetup.test.ts` |
| **Guard 3** | **硬编码过时 `gemini-2.5-*` 默认模型**导致 404/429，且失败时静默回退不诚实标注 | 全量扫描 `src/**/*.{ts,tsx}` 禁止在默认/推荐/回退位置硬编码 `gemini-2.5-*`；校验多代际自动排序与 12 槽位自动探通逻辑完好 | `src/services/ai/geminiModels.ts`, `src/services/ai/providers.ts` |
| **Guard 4** | **首次打开混入演示假数据**（28 天连胜/模拟错题）与**监督 Webhook 误默认开启** | 校验 `seedData.ts` 中 `webhookConfig.enabled` 严格默认 `false`、`storage.ts` 保留 `profileMode` 隔离与 `scripts/test-p0-migration.mjs` 存在 | `src/data/seedData.ts`, `src/services/storage.ts`, `scripts/test-p0-migration.mjs` |
| **Guard 5** | **题库 / 军火库出现重复题干、裸露 `**` Markdown 星号或 KaTeX 渲染报错** | 强制校验 `scripts/audit-question-bank.mjs` 存在且在 `.github/workflows/ci-quality.yml` 中作为阻塞门禁执行 `npm run audit:bank` | `scripts/audit-question-bank.mjs`, `.github/workflows/ci-quality.yml` |
| **Guard 6** | **CI 打包触发 `electron-builder` 误索要 `GH_TOKEN` 失败**，以及锁文件/源码误混入私有内网源或个人路径 | 校验 `electron-builder.yml` `publish: null`、`package.json` `--publish never`、双工作流 `GH_TOKEN: ""`；全仓扫描 `package-lock.json` 与源码确保 0 内网域名/个人路径泄漏 | `electron-builder.yml`, `package.json`, `.github/workflows/*.yml`, `package-lock.json` |
| **Guard 7** | **UI 迭代后按钮假响应、矮屏裁切或某模块静默退化** | 强制校验 `tests/e2e/button-audit.spec.mjs` 存在、`package.json` 暴露 `test:e2e:buttons` 且 `.github/workflows/ci-quality.yml` 在每次构建后自动跑完逐按钮 Playwright 验收 | `tests/e2e/button-audit.spec.mjs`, `package.json`, `.github/workflows/ci-quality.yml` |
| **Guard 8** | **首屏主入口 JS 体积膨胀至 >5 MB 拖慢冷启动**，或 `vendor-three` / 6 套军火库被误预加载进首屏 | 硬性阻断 `dist-web/assets/index-*.js > 1,887,436 B`（`1.80 MiB`，`v3.6.0` 实测 `1.44 MiB` / `-71%`）；强制校验 `vite.config.ts` 7 大 Vendor + 6 套军火库拆包规则与 `dist-web/index.html` 对 `vendor-three-*`/`arsenal-*` 零预加载 | `vite.config.ts`, `src/App.tsx`, `public/sw.js`, `scripts/test-regression-guards.mjs` |

---

## 6. 本地复现命令与交付证据索引

```bash
# 1. 构建 Web 静态产物（主包 ~1.44 MiB + 7 Vendor + 5 懒加载路由 + 6 懒加载军火库 + sw.js v3.6.0）
npm run build:web

# 2. 执行全站 240 项（236 真实按钮）魔鬼 Playwright 回归（自动起随机端口服务器并落盘结构化 JSON 报告）
npm run test:e2e:buttons

# 3. 执行 15 套件 104 用例单测、v3.4.0 / v3.5.0 专项自动化验收与 8 大永久防回归守卫
npm run test:unit && npm run test:v34 && npm run test:v35 && npm run test:guards
```

> 注：Windows 11 实体机专属原生 Win32 API（前台守护、多屏深林遮罩、SmartScreen 放行、`%APPDATA%` 覆盖升级与真机本机 CLI 安装体验）遵循诚实口径原则，详见 [VERIFICATION_MATRIX.md](./VERIFICATION_MATRIX.md) 中标明的待实机核验清单。
