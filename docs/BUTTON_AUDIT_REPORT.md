# 青禾学律 · QingHe StudyOS `v3.4.0` 全站逐按钮魔鬼验收报告（Button Audit Report）

> **验收红线与零容忍门禁**：全站每一个页面、每一个 Tab、每一个弹窗与每一种终端视口（`1440×900` Light/Dark、`1280×720` Win11 150% DPI 矮屏、`390×844` 手机端、`landing.html`）均由自动化 Playwright 套件（`npm run test:e2e:buttons` → `tests/e2e/button-audit.spec.mjs`）真实点击并验证 DOM / 状态 / 持久化副作用，严格执行 **0 console error · 0 uncaught pageerror · 0 同源 HTTP 4xx/5xx · 0 横向溢出（`scrollWidth <= clientWidth + 2`）· 0 弹窗按钮裁切 · 0 `.katex-error` · 0 原始 `**` Markdown 残留 · 0 `NaN`/`undefined` 文本泄漏**。

---

## 1. 验收总览（`v3.3.0` → `v3.4.0` 演进）

| 验收维度 | `v3.3.0` 基线 | `v3.4.0` 终极全量实测 |
| :--- | :--- | :--- |
| **总自动化检查项** | `159 / 159`（100% PASS） | **`199 / 199`（100% PASS，耗时 221.6s）** |
| **真实按钮 / 控件交互步数** | `156 / 156`（100% PASS） | **`196 / 196`（100% PASS，新增 +40 项 `v3.4.0` 真实按钮/控件交互）** |
| **覆盖核心工作区 & 弹窗** | 12 模块 · 10 矮屏弹窗 | 12 模块 · 11 矮屏弹窗（新增 `CalcSpeedDrillModal`、本机 CLI 向导、数二 3D 场景 4–5、生物 3D 3 套新标本、政治 150 军火库 + 5 框架、51 周里程碑周历） |
| **覆盖视口与双主题** | `1440×900` (Light + Dark) · `1280×720` · `390×844` | `1440×900` (Light + Dark) · `1280×720` · `390×844` + `landing.html` 3 视口双主题 |
| **控制台 / 页面 / 同源资源异常** | `0 / 0 / 0` | `0 / 0 / 0` |
| **DOM 卫生 / 裁切 / KaTeX / 泄漏缺陷** | `0` | `0` |
| **辅助自动化门禁** | `test:v33` (5/5) · `test:guards` (7/7) | `test:v33` (5/5) · `test:v34` (6/6) · `test:guards` (7/7) |

---

## 2. 逐工作区 & 逐弹窗按钮实测清单

> 下表逐模块记录 `tests/e2e/button-audit.spec.mjs` 真实点击的交互控件、断言副作用及覆盖的视口与主题。

### 2.1 全部 12 大模块实测按钮数与通过率明细

| 模块 / 工作区 | 实测检查项 | 真实按钮数 | 实测交互范围与核心断言 | 覆盖视口 & 主题 |
| :--- | :---: | :---: | :--- | :--- |
| **OnboardingWizard**（首次启动向导与档案隔离） | `13 / 13` | `12` | 备考阶段切换（强化/冲刺/基础）、每日预算 `300m`、步骤前进/后退（Step 1 ↔ 2 → 3）、分心黑名单芯片 `B站` 切换、进入正式零记录新档（验证 `连续 0 天`、`0 道错题`、`data-profile-mode="formal"`）、设置页切换演示体验档案、顶栏恢复正式零记录新档 | `1440×900` Light、`1280×720` |
| **Dashboard**（今日督学作战台） | `15 / 15` | `15` | 侧边栏路由切换、**51 周备考里程碑紧凑摘要条（`v3.4.0`）**验证 0 `NaN` 并点击「查看学情周历」跳转至学情页与返回、极简开工 ↔ 全局作战台切换、青禾温室物种切换（水稻/拟南芥）与 3D 生态缸 ↔ 2D 省电标本切换、悬浮督学条开关、导出考前 A4 折叠公式小册 `.html`、快捷直达沉浸自习室与速查命令面板 | `1440×900` Light、`1280×720`、`390×844` |
| **Curriculum**（知识树、生物/实验/3D 实验室与 6 套军火库） | `50 / 50` | `50` | 四科卡片切换、节点「要点与笔记」编辑保存与「排入今日」、FeynmanTutorModal 开关与提问、4 资料库 Tab（公式宝典 KaTeX / 长难句 / 大小作文 / 本地 RAG）、BioPathwayLab 抑制剂微扰/稳态恢复/限速酶挖空测验、ExperimentalDesignLab 案例与 5 步批改、**Math3dLab 5 场景全覆盖（含 `v3.4.0` 场景 4 线代矩阵变换与特征向量预设+`t/λ`滑块、场景 5 全微分切平面与梯度对齐/等高线切向按钮，0 `.katex-error` / 0 `NaN`）**、**Bio3dAnatomyLab 7 标本全覆盖（含 `v3.4.0` `80S 核糖体` / `GPCR 信号复合物` / `核小体八聚体` 热点点击、爆炸滑块与「存入 FSRS 生物闪卡」）**、**ArsenalManagerModal 6 套校验（安装 `nju_bio_exp_20`、展开并逐一轮切 5 大考研政治分析题框架第 34–38 题标签验证 5 套独立标题、安装 `politics_traps_150` 校验 `2/6` 徽标）** | `1440×900` Light、`1280×720`、`390×844` |
| **Flashcards**（FSRS 闪卡背词与拼写默写） | `13 / 13` | `13` | 3 大卡组切换（数学二公式 / 南大生物术语 / 英语一核心词汇）、正面翻面、FSRS 四档评分（`Again` / `Hard` / `Good` / `Easy`）、切换「拼写默写」、点击「提示下一个字母」与「核对拼写」逐字母对比、切回翻卡模式、VocabImportModal 开关 | `1440×900` Light、`1280×720`、`390×844` |
| **ExamCenter**（测评中心、10 分钟计算道场与南大复试模拟舱） | `32 / 32` | `32` | 学科筛选、课后随堂测开考/选答/演草纸绘制清屏/交卷、周测/月考/全真模拟考场 500 分雷达、FullMockExamModal 180m 开考/暂停/退出、Mistake DNA 15 分钟手术卷、QuestionBankManagerModal、**CalcSpeedDrillModal（`v3.4.0` 每日 10 分钟计算手速道场：题型筛选、数字键盘输入提交、KaTeX 逐步解析、内嵌演草纸开关绘制清屏、「一键加入错题本」验证侧边栏错题徽标真实 `+1`、切下一题/跳过看解、结课成绩单与关闭）**、LanSnapModal、InterviewSimulatorModal 3 剧本切换/作答/评分单归档 | `1440×900` Light、`1280×720`、`390×844` |
| **Analytics**（学情档案与 51 周备考周历） | `14 / 14` | `14` | 错因分布 / 各科掌握度（雷达图 ↔ 柱状图）切换、导出 A4 错题复习卷、导出 Markdown 笔记 `.md`、备份学习数据 `.json`、**MilestoneCalendarCard（`v3.4.0` 357 天 · 51 周备考里程碑周历：校验 51 周网格、依次筛选四阶段 基础 18w / 强化 16w / 真题 11w / 冲刺 6w / 全部 51w、点击 `W1` / `W20` / `W51` 断言明细检视器实时联动且 0 `NaN`）** | `1440×900` Light、`1280×720`、`390×844` |
| **Settings**（督学与设置 5 大 Tab + 本机 Gemini CLI 智能向导） | `16 / 16` | `16` | Tab 1 浅色 ↔ 深林夜间主题、全局 3D 省电降级与 Math3dLab 2D 联动恢复；Tab 2 Lv.2 ↔ Lv.3；Tab 3 **AI 与识图（`v3.4.0`：校验 `省钱推荐` 与 `极速/识图` 双推荐标签、切入「本机 Gemini CLI」校验 Web 下载引导或桌面 3 步状态灯区域、展开/折叠「高级选项」、切换混合识图开关 `#gemini-cli-hybrid-image`）** + Gemini API 48 模型拉取展开与 `gemma` 搜索；Tab 4 浏览器伴侣扩展卡片；Tab 5 7 天滚动备份新建与刷新 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **GlobalModals**（全局命令面板、上手手册、沉浸自习室与下载弹窗） | `10 / 10` | `10` | `⌘K` CommandPalette 开关 / 本地讲义 RAG 芯片 / 检索「泰勒」直达跳转；`?` QuickstartGuideModal 开关 / Step 6 打卡步进 / 分类筛选；FocusStudioModal 开关 / 白噪音（深夜雨声 → 森林溪流 → 静音）；Web 顶栏 DownloadModal 开关 | `1440×900` Light、`1280×720` |
| **Persistence**（IndexedDB / 主题 / 军火库刷新持久化） | `1 / 1` | `1` | 切深林夜间主题并执行 `page.reload()`，断言 `data-theme="dark"`、向导不再复现、军火库 `2/6` 徽标与原生 IndexedDB `qinghe_study_os_idb_v1` `state` store 100% 持久化 | `1440×900` Dark → Light |
| **Viewport1280x720**（Win11 150% DPI 矮屏全路由 + 11 弹窗 + CLI 向导） | `18 / 18` | `18` | 6 大主路由 0 横向溢出 + 下方 2.2 节全部 11 个核心弹窗（含 `v3.4.0` `CalcSpeedDrillModal`）四边与按钮 0 裁切 + 设置页「本机 Gemini CLI」展开高级选项 0 溢出 | `1280×720` Light |
| **Viewport390x844**（手机端 6 路由底栏 + 顶栏 + CLI 向导） | `8 / 8` | `8` | `< 768px` 固定底栏 6 大路由逐一切换 0 横向溢出 + 手机顶栏深浅主题切换 + **手机端设置页 AI Tab「本机 Gemini CLI」展开高级选项 0 溢出** | `390×844` Light + Dark |
| **Landing**（`landing.html` `v3.4.0` 开源产品展示页） | `9 / 9` | `7` | `1440×900` Light 渲染、Light ↔ Deep Forest Dark 往返切换、4 大导航锚点（`#features` / `#lab-showcase` / `#download` / `#ai-collab`）与下载区核验、`1280×720` 0 溢出、`390×844` 移动端抽屉菜单开关 | `1440×900` Light + Dark、`1280×720`、`390×844` |
| **总计（12 大模块全覆盖）** | **`199 / 199`（100%）** | **`196 / 196`** | **0 console error · 0 pageerror · 0 同源 404/5xx · 0 溢出 · 0 按钮裁切 · 0 `.katex-error` · 0 `**` · 0 `NaN`** | **3 视口 · 双主题** |

### 2.2 全部 11 个核心弹窗 `1280×720`（Win11 150% DPI 矮屏）零裁切专项矩阵

在 `1280×720` 视口下逐一打开以下全部 11 个弹窗，检查容器四边均落于 `[0, 1280] × [0, 720]` 视口内，且非滚动区的头/尾全部可点击按钮零顶/底/左右裁切：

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
| 9 | `QuestionBankManagerModal` | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` | PASS（0 裁切 · 0 溢出） |
| 10 | **`CalcSpeedDrillModal`（`v3.4.0` 新增）** | `max-h-[92vh] sm:max-h-[90vh]` + `min-h-0 flex-1 overflow-y-auto` | PASS（0 裁切 · 0 溢出） |
| 11 | `OnboardingWizard` | `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` | PASS（0 裁切 · 0 溢出） |

---

## 3. `v3.3.0` + `v3.4.0` 魔鬼自测中抓出并当场修复的真实缺陷记录

以下缺陷均在 Wave 7 (`v3.3.0`) 与 Wave 8 (`v3.4.0`) 的真实逐按钮 E2E、多视口扫雷与静态巡检中被拦截并**当场闭环修复**，绝不带病发版：

| 编号 | 版本 | 检出手段 | 精准定位与现象 | 根因与当场修复措施 | 复测状态 |
| :---: | :---: | :--- | :--- | :--- | :--- |
| **D-01** | `v3.3.0` | `390×844` 响应式 E2E 扫雷 | `InterviewSimulatorModal.tsx` 手机端顶栏「历史复试复盘」与 `ESC` 关闭按钮被推出右边界（`right = 599px > 390px`） | 顶栏按钮容器同时使用了 `flex-wrap` 与 `shrink-0` 导致超宽不收缩；改为 `min-w-0 max-w-full` 并限制移动端剧本栏 `max-h-[30vh]` | **已修复并复测 PASS** |
| **D-02** | `v3.3.0` | `1280×720` 矮屏弹窗扫雷 | `FlashcardView.tsx` 新建自定义闪卡弹窗在 `720px` 矮屏下底栏「确认创建」按钮被裁出视口 | 内部 `<form>` 缺少 `min-h-0` 导致 flex 子项撑破 `max-h-[90vh]` 容器；补齐 `min-h-0 flex-1 overflow-y-auto` 与头尾 `shrink-0` | **已修复并复测 PASS** |
| **D-03** | `v3.3.0` | `390×844` / `1280×720` 弹窗扫雷 | `CommandPalette.tsx` 范围芯片栏在 `390px` 右溢；`FocusStudioModal.tsx` 在 `720px` 矮屏因 `justify-center` 顶出视口 | 芯片栏改 `flex-wrap` 并缩小 `pt-[4vh]`；专注模态框拆为外层 `overflow-hidden` + 独立可滚内层 | **已修复并复测 PASS** |
| **D-04** | `v3.3.0` | WCAG 对比度与双主题视觉复审 | 深林暗色模式下 `--qh-ink-muted` 对比度仅 `3.72:1`（低于 AA `4.5:1`），且存在 10 处遗留浅色硬编码色值未做暗色重映射 | 在 `src/styles/index.css` 提亮暗色 `--qh-ink-muted` 至 `#8CA69A`（`5.50:1–6.24:1` 达 WCAG-AA）并补全全部 10 处暗色映射 | **已修复并复测 PASS** |
| **D-05** | `v3.3.0` | 手机实机截图视觉复审 | `390×844` 仪表盘「此刻优先开工」标签异常折行；桌面侧边栏切页存在 `75ms` 过渡闪烁 | 精调按钮 `whitespace-nowrap` 与侧边栏切页状态同步后重跑 159 项全绿 | **已修复并复测 PASS** |
| **D-06** | `v3.4.0` | `v3.4.0` 按钮 E2E 扩容与全仓静态巡检 | 军火库由 5 套扩容至 6 套（新增 `politics_traps_150`）后，以下 3 处 UI 计数徽标分母仍硬编码 `/5`：`CurriculumView.tsx:234`、`FlashcardView.tsx:1825`、`CommandPalette.tsx:132-133`（全部安装后将错误显示 `6/5`） | 改为统一动态读取 `ARSENAL_PACK_CATALOG.length`（即 `6`），彻底消除静态分母漂移，使全站军火库徽标与刷新持久化 `2/6` 严格一致 | **已修复并复测 PASS** |

---

## 4. 7 大「历史问题 → 永久自动门禁」对照表（`npm run test:guards`）

为防止任何曾经发生过的真实用户痛点与跨平台缺陷在后续迭代中悄然复发，本仓库通过 `scripts/test-regression-guards.mjs`（接入 `.github/workflows/ci-quality.yml` 强制门禁）将 7 类历史问题永久固化为自动拦截红线：

| 门禁编号 | 历史真实问题 / 痛点来源 | 永久自动检查规则（`scripts/test-regression-guards.mjs`） | 涉及关键文件 |
| :---: | :--- | :--- | :--- |
| **Guard 1** | **GitHub Releases 发布说明为空洞英文 `Full Changelog`**，学生看不懂更新内容与安装包选型 | 校验 `.github/workflows/release-all.yml` 严禁 `generate_release_notes: true`，必须调用 `scripts/extract-release-notes.mjs` 提取 `CHANGELOG.md` 匹配当前版本的完整中文日志 +「快速下载与安装包选型说明」 | `.github/workflows/release-all.yml`, `scripts/extract-release-notes.mjs`, `CHANGELOG.md` |
| **Guard 2** | **macOS 双击 `.app` / Win11 桌面端找不到本机 `gemini` CLI 命令**，且 CLI 安装/登录门槛高 | 对 `>= 3.4.0` 强制校验 `buildAugmentedPath`（含 `/opt/homebrew/bin` 等跨平台增强 PATH）、3 个受限白名单 IPC（`ai:inspect-gemini-cli` / `ai:install-gemini-cli` / `ai:launch-gemini-cli-login`）、`@google/gemini-cli` 固定白名单、设置页 3 步向导与单测 `geminiCliSetup.test.ts` | `electron/geminiCliSetup.ts`, `electron/main.ts`, `src/components/settings/tabs/AiEngineTab.tsx`, `src/__tests__/geminiCliSetup.test.ts` |
| **Guard 3** | **硬编码过时 `gemini-2.5-*` 默认模型**导致 404/429，且失败时静默回退不诚实标注 | 全量扫描 `src/**/*.{ts,tsx}` 禁止在默认/推荐/回退位置硬编码 `gemini-2.5-*`；校验多代际自动排序与 12 槽位自动探通逻辑完好 | `src/services/ai/geminiModels.ts`, `src/services/ai/providers.ts` |
| **Guard 4** | **首次打开混入演示假数据**（28 天连胜/模拟错题）与**监督 Webhook 误默认开启** | 校验 `seedData.ts` 中 `webhookConfig.enabled` 严格默认 `false`、`storage.ts` 保留 `profileMode` 隔离与 `scripts/test-p0-migration.mjs` 存在 | `src/data/seedData.ts`, `src/services/storage.ts`, `scripts/test-p0-migration.mjs` |
| **Guard 5** | **题库 / 军火库出现重复题干、裸露 `**` Markdown 星号或 KaTeX 渲染报错** | 强制校验 `scripts/audit-question-bank.mjs` 存在且在 `.github/workflows/ci-quality.yml` 中作为阻塞门禁执行 `npm run audit:bank` | `scripts/audit-question-bank.mjs`, `.github/workflows/ci-quality.yml` |
| **Guard 6** | **CI 打包触发 `electron-builder` 误索要 `GH_TOKEN` 失败**，以及锁文件/源码误混入私有内网源或个人路径 | 校验 `electron-builder.yml` `publish: null`、`package.json` `--publish never`、双工作流 `GH_TOKEN: ""`；全仓扫描 `package-lock.json` 与源码确保 0 内网域名/个人路径泄漏 | `electron-builder.yml`, `package.json`, `.github/workflows/*.yml`, `package-lock.json` |
| **Guard 7** | **UI 迭代后按钮假响应、矮屏裁切或某模块静默退化** | 强制校验 `tests/e2e/button-audit.spec.mjs` 存在、`package.json` 暴露 `test:e2e:buttons` 且 `.github/workflows/ci-quality.yml` 在每次构建后自动跑完逐按钮 Playwright 验收 | `tests/e2e/button-audit.spec.mjs`, `package.json`, `.github/workflows/ci-quality.yml` |

---

## 5. 本地复现命令与交付证据索引

```bash
# 1. 构建 Web 静态产物（含 index.html + landing.html + 6 个懒加载军火库 chunk + vendor-three）
npm run build:web

# 2. 执行全站逐按钮魔鬼 Playwright 回归（自动起随机端口服务器并落盘结构化 JSON 报告）
npm run test:e2e:buttons

# 3. 执行 v3.4.0 专项自动化验收与 7 大永久防回归守卫
npm run test:v34 && npm run test:guards
```

> 注：Windows 11 实体机专属原生 Win32 API（前台守护、多屏深林遮罩、SmartScreen 放行、`%APPDATA%` 覆盖升级与真机本机 CLI 安装体验）遵循诚实口径原则，详见 [VERIFICATION_MATRIX.md](./VERIFICATION_MATRIX.md) 中标明的待实机核验清单。
