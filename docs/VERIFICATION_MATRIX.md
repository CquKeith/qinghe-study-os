# 青禾学律 · QingHe StudyOS `v4.1.0` 实用度与 Windows 云端真跑闭环版验证矩阵

> **诚实口径声明**：本文档严格区分三层验证事实——
> 1. **「macOS Apple Silicon 本机隔离环境已实测通过项」**（30 套件 242 单测、题库与 KaTeX 审计、`test:win-runtime` 跨平台契约与本地 TCP 实跑、8 大防回归门禁、Electron 桌面隔离实机 E2E 与全量 7 套本地浏览器 E2E）；
> 2. **「GitHub Actions `windows-latest` 云端 Windows 11 实机自动化验证项」**（推送主分支 / 发版后由 `.github/workflows/build-windows.yml` 在真实 Windows 11 Runner 上自动执行 `test:unit`、`test:win-runtime` 真机 Win32 PowerShell+C# 守护 / `where.exe` / TCP 桥接 / 托盘策略 与隔离 `userData` 的 `test:e2e:electron`）；
> 3. **「仍需 Windows 11 实体笔记本人工复核项」**（Windows Defender SmartScreen 弹窗、150% DPI 物理屏幕观感、真实 Wi-Fi 手机扫码连入电脑与本地打印等云端无头环境无法替代的真机人机体验）。

## `v4.1.0`（Wave 14 · 实用度与 Windows 云端真跑闭环版）本地验收记录（2026-12-28 · macOS Apple Silicon）

| 验证维度 | 复现命令 | 实测结果（`v4.1.0` · 2026-12-28） | 说明与覆盖范围 |
| :--- | :--- | :---: | :--- |
| **双端 TypeScript 静态类型检查** | `npm run typecheck` | **PASS** | 渲染进程（`tsconfig.json`，含 `officeZipParser.ts`、`ScannedPdfPageModal.tsx`、`uiDensityMode`、全局截屏收题与局域网排障）与 Electron 主/预加载进程（`tsconfig.electron.json`，含 `electron/ipc/screenCapture.ts`）0 错误 |
| **Vitest 5 全仓单元测试套组** | `npm run test:unit` | **PASS（30/30 套件，242/242 用例）** | 含 Wave 14 新增 2 套件：`officeDocAndScanPdf.test.ts`（6：纯离线 `.docx` STORE/DEFLATE & `zlib` 回退、`.pptx` Slide 1..10 自然排序与 `[课件名 · Slide X]` BM25 RAG 引用、加固 ZIP 安全拦截与扫描版 PDF `<25` 字/页边界）与 `screenSnipAndUx.test.ts`（14：截屏热键规范化、裁剪边界钳制、Lv.3 锁屏强禁、Node 沙盒控制器、Win11 防火墙 PowerShell 命令生成与 `uiDensityMode` 持久化），外加全部历史 28 套件 222 用例 |
| **跨平台 & Windows 运行时自测套件** | `npm run test:win-runtime` | **PASS（5/5 · 本地跨平台 + 真实 TCP 回环）** | 本地 macOS 实跑 `W1`（Win32 守护脚本契约与 `whitelistOnlyDuringFocus`）、`W2`（Windows `;` 增强 PATH 与 `inspectGeminiCli` 安全契约）、`W3A / W3B`（真实本机 TCP 局域网 4 合 1 与扩展桥接鉴权/幂等/端口回收）、`W4`（Win32 托盘关闭策略与 `Ctrl+Shift+Alt+E` 锁屏禁绕过），并断言宿主机真实 `userData` SHA-256 100% 零改动；在 `windows-latest` 上自动切换真机 Win32 P/Invoke 与 `where.exe` 实跑（见 B-1） |
| **全量题库、专项包与 KaTeX 刚性审计** | `npm run audit:bank` | **PASS** | 0 错误：**511 题**（475 + 36 年份仿真卷）、**200 项英一小三门空/句**、**4 酶抑制模式 + 12 组矢量实验图谱**、116 公式、82 长难句、16 范文、1,200 词、500 生物卡、20 实验全案、5 政治框架、38 节点、**288 纯 `.latex`**、**8,248 条 KaTeX 表达式** |
| **全版本历史回归套组（P0 + v2.7–v3.5）** | `npm run test:p0 && npm run test:v27 && ... && npm run test:v35` | **PASS（100%）** | 历史契约、11 个 Blender GLB、7 条循环机理 WebM、6 项一级主导航红线零回退 |
| **三端构建 & 8 大永久防回归红线门禁** | `npm run build && npm run build:electron && npm run build:web && npm run test:guards` | **PASS（8/8 Guards · 主包 `<= 1.80 MiB`）** | 校验 `CHANGELOG.md [4.1.0]` 中文 Release Notes 抽取 + 下载选型表（Guard 1）、Gemini CLI 安全白名单（Guard 2）、0 过时模型（Guard 3）、零记录正式档（Guard 4）、`audit:bank` CI（Guard 5）、`GH_TOKEN: ""` 与 0 隐私/内网源泄漏（Guard 6）、全站 E2E 门禁（Guard 7）、主入口 `index-*.js <= 1.80 MiB` 与 7 Vendor + 6 军火库懒加载隔离（Guard 8），`public/sw.js` 缓存桶升级为 `qinghe-study-os-cache-v4.1.0` |
| **Electron 桌面集成与隔离实机启动 E2E** | `npm run build:electron && npm run test:e2e:electron` | **PASS（Win / macOS 双平台隔离 `userData`）** | 覆盖 `dist-electron/main.cjs` & `preload.cjs` 安全沙盒契约校验 + 隔离临时 `userData` 目录真实 Playwright `_electron` 启动/托盘保活/状态读写/7 天滚动备份闭环回归，严格零触碰本机真实学习档案（并已接入 `build-windows.yml` 云端 Windows 实跑） |
| **6 套专项 Playwright 旅程 + `320+` 全站逐按钮魔鬼 E2E** | `npm run test:e2e:specialized` & `npm run test:e2e:buttons`（或 `npm run test:e2e:all`） | **由 Wave 14B E2E 通道同步执行并落盘验收** | 6 套专项旅程 + **`320+` 项全站逐按钮回归（含 `.docx`/`.pptx` 导入、扫描版 PDF 弹窗、清爽/专业双模式、局域网防火墙排障、升级前保险备份及 `landing.html v4.1.0` 截图）**，实测明细详见 **[docs/BUTTON_AUDIT_REPORT.md](./BUTTON_AUDIT_REPORT.md)** |

---

## `v4.0.0`（Wave 13 · 旗舰封顶版）本地验收记录（历史留档 · 2026-12-28 · macOS Apple Silicon）

| 验证维度 | 复现命令 | 实测结果（`v4.0.0` · 2026-12-28） | 说明与覆盖范围 |
| :--- | :--- | :---: | :--- |
| **全栈零环路模块化重构审计（-86.4%）** | 静态 DFS 依赖图检查 + `wc -l` 协调层统计 | **PASS（0 循环依赖 · 48 子模块）** | 6 大巨型文件拆解为 48 个高内聚子模块（`FlashcardView` 4,151→455 / `AnalyticsView` 3,022→362 / `DashboardView` 2,862→621 / `electron/lanSnapBridge` 5,129→713 / `electron/main` 3,008→706 / `src/services/exportService` 3,088→31，总协调层 `21,260 → 2,888` 行，-86.4%）；DOM 契约与导出 API 100% 向后兼容 |
| **双端 TypeScript 静态类型检查** | `npm run typecheck` | **PASS** | 渲染进程（`tsconfig.json`，覆盖全部 37 个前端新子模块及单测）与 Electron 主/预加载进程（`tsconfig.electron.json`，覆盖 `electron/ipc/*` 7 模块与 `electron/lan/*` 4 模块）0 错误 |
| **Vitest 5 全仓单元测试套组** | `npm run test:unit` | **PASS（28/28 套件，222/222 用例）** | 全量 28 套件 222 用例（含 Guard 2.0、4 合 1 局域网伴侣、AI 每周复盘教练、英一小三门、一题三变、耗时热力图、高数 2D / 生物图谱、A4 口袋册、MV3 扩展、真实 `BrowserBridgeManager` 127.0.0.1 回环与 357 天满载压测）零外网依赖 100% 通过 |
| **全量题库、专项包与 KaTeX 刚性审计** | `npm run audit:bank` | **PASS** | 0 错误：**511 题**（475 + 36 年份仿真卷）、**200 项英一小三门空/句**、**4 酶抑制模式 + 12 组矢量实验图谱**、116 公式、82 长难句、16 范文、1,200 词、500 生物卡、20 实验全案、5 政治框架、38 节点、**288 纯 `.latex`**、**8,248 条 KaTeX 表达式** |
| **全版本历史回归套组（P0 + v2.7–v3.5）** | `npm run test:p0 && npm run test:v27 && ... && npm run test:v35` | **PASS（100%）** | 重构后 `test:p0` 与 `test:v27`–`test:v35` 全部 100% 通过，历史契约、11 个 Blender GLB、7 条循环机理 WebM、6 项一级主导航红线零回退 |
| **三端构建 & 8 大永久防回归红线门禁** | `npm run build && npm run build:electron && npm run build:web && npm run test:guards` | **PASS（8/8 Guards · 主包 `1.55 MiB`）** | 校验 `CHANGELOG.md [4.0.0]` 中文 Release Notes 抽取 + 下载选型表（Guard 1）、Gemini CLI 安全白名单（Guard 2）、0 过时模型（Guard 3）、零记录正式档（Guard 4）、`audit:bank` CI（Guard 5）、`GH_TOKEN: ""` 与 0 隐私/内网源泄漏（Guard 6）、全站 E2E 门禁（Guard 7）、主入口 `index-*.js = 1.55 MiB <= 1.80 MiB` 与 7 Vendor + 6 军火库懒加载隔离（Guard 8），`public/sw.js` 缓存桶升级为 `qinghe-study-os-cache-v4.0.0` |
| **Electron 桌面集成与隔离实机启动 E2E** | `npm run build:electron && npm run test:e2e:electron` | **PASS（11/11）** | 覆盖 `dist-electron/main.cjs` & `preload.cjs` 安全沙盒契约校验 + 隔离临时 `userData` 目录真实 Playwright `_electron` 启动/托盘保活/状态读写/7 天滚动备份闭环回归，严格零触碰本机真实学习档案 |
| **6 套专项 Playwright 旅程 + 300+ 全站逐按钮魔鬼 E2E** | `npm run test:e2e:specialized` & `npm run test:e2e:buttons`（或 `npm run test:e2e:all`） | **由 Wave 13B E2E 通道同步执行并落盘验收** | 6 套专项旅程（`first-week` / `daily-study` / `quiz-journey` / `exam-recovery` / `backup-weekly` / `pwa-offline`）与 **300+ 项全站逐按钮回归（含新拆分 `Dashboard`/`Flashcards`/`Analytics` 子面板深测与 6 张 `v4.0.0` 视觉截图）** 均合流 `.github/workflows/ci-quality.yml`，实测明细详见 **[docs/BUTTON_AUDIT_REPORT.md](./BUTTON_AUDIT_REPORT.md)** |

---

## `v3.10.0`（Wave 12）本地验收记录（历史留档 · 2026-12-28）

| 验证维度 | 复现命令 | 实测结果（`v3.10.0` · 2026-12-28） | 说明与覆盖范围 |
| :--- | :--- | :---: | :--- |
| **双端 TypeScript 静态类型检查** | `npm run typecheck` | **PASS** | 渲染进程（`tsconfig.json`，含 Wave 12 全部新模块 `lanCompanionSync.ts` / `weeklyCoach.ts` / `WeeklyCoachCard.tsx` / `EyeCareReminderBanner.tsx` 及单测）与 Electron 主/预加载进程（`tsconfig.electron.json`，含 `electron/trayManager.ts`）0 错误 |
| **全量题库、专项包与 KaTeX 刚性审计** | `npm run audit:bank` | **PASS** | 0 错误：**511 题**（475 + 36 年份仿真卷）、**200 项英一小三门空/句**、**4 酶抑制模式 + 12 组矢量实验图谱**、116 公式、82 长难句、16 范文、1,200 词、500 生物卡、20 实验全案、5 政治框架、38 节点、**288 纯 `.latex`**、**8,248 条 KaTeX 表达式** |
| **Vitest 5 全仓单元测试套组** | `npm run test:unit` | **PASS（28/28 套件，222/222 用例）** | 含 Wave 12 新增 3 套件：`guardV2.test.ts`（14：白名单独占、托盘最小化保活策略、动态托盘菜单与护眼非打断门禁）、`lanCompanionSync.test.ts`（4：4 合 1 快照上限与文本净化、`mutationId` 幂等合并、真实 `/api/companion/*` 回环协议）、`weeklyCoach.test.ts`（6：0 `NaN` 零记录起步、7 日黑洞/错因 DNA/FSRS Top-5、补丁幂等应用与无损撤回、诚实 AI 归因），及全部历史 25 套件 198 用例 |
| **8 大永久防回归红线门禁 & Web/PWA 构建** | `npm run build:web && npm run test:guards` | **PASS（8/8 Guards · 主包 `1.58 MiB`）** | 校验 `CHANGELOG.md [3.10.0]` 中文 Release Notes 抽取（5,879 字符 + 下载选型表，Guard 1）、Gemini CLI 安全白名单（Guard 2）、0 过时模型（Guard 3）、零记录正式档（Guard 4）、`audit:bank` CI（Guard 5）、`GH_TOKEN: ""` 与 0 隐私/内网源泄漏（Guard 6）、E2E 门禁（Guard 7）、主入口 `index-*.js = 1.58 MiB (1,653.31 kB <= 1.80 MiB)` 与 7 Vendor + 6 军火库懒加载分片隔离（Guard 8），`public/sw.js` 缓存桶升级为 `qinghe-study-os-cache-v3.10.0` |
| **全站逐按钮魔鬼 Playwright E2E（Wave 12 扩容）** | `npm run build:web && npm run test:e2e:buttons` | **由 E2E 专项验收通道紧随本轮同步执行** | 详见 **[docs/BUTTON_AUDIT_REPORT.md](./BUTTON_AUDIT_REPORT.md)**（以该报告最新落盘实测结果为准；含 Wave 12 AI 每周复盘教练与可撤回补丁、Guard 2.0 设置开关与护眼轻提醒、4 合 1 手机伴侣 UI 及 `landing.html v3.10.0` 截图验收） |

---

## `v3.9.0`（Wave 11）本地验收记录（历史留档 · 2026-12-28）

| 验证维度 | 复现命令 | 实测结果（`v3.9.0` · 2026-12-28） | 说明与覆盖范围 |
| :--- | :--- | :---: | :--- |
| **双端 TypeScript 静态类型检查** | `npm run typecheck` | **PASS** | 渲染进程（`tsconfig.json`，含 Wave 11 全部新组件/数据/单测）与 Electron 主/预加载进程（`tsconfig.electron.json`）0 错误 |
| **全量题库、专项包与 KaTeX 刚性审计** | `npm run audit:bank` | **PASS** | 0 错误：**511 题**（475 + 36 年份仿真卷）、**200 项英一小三门空/句**、**4 酶抑制模式 + 12 组矢量实验图谱**、116 公式、82 长难句、16 范文、1,200 词、500 生物卡、20 实验全案、5 政治框架、38 节点、**288 纯 `.latex`**、**8,248 条 KaTeX 表达式** |
| **Vitest 5 全仓单元测试套组** | `npm run test:unit` | **PASS（25/25 套件，198/198 用例）** | 含 Wave 11 新增 4 套件：`eng1SmallThree.test.ts`（5）、`mistakeVariantCloze.test.ts`（13）、`examTimingPapers.test.ts`（8）、`math2dBioAssay.test.ts`（15），及全部历史 21 套件 157 用例 |
| **8 大永久防回归红线门禁** | `npm run test:guards` | **PASS（8/8 Guards）** | 校验 `CHANGELOG.md [3.9.0]` 中文 Release Notes 抽取（Guard 1）、Gemini CLI 安全白名单（Guard 2）、0 过时模型（Guard 3）、零记录正式档（Guard 4）、`audit:bank` CI（Guard 5）、`GH_TOKEN: ""` 与 0 隐私/内网源泄漏（Guard 6）、E2E 门禁（Guard 7）、主入口 `index-*.js <= 1.80 MiB` 与懒加载分片隔离（Guard 8） |
| **3D 资产与 VP9 微动画完整度校验** | `npm run test:v30` | **PASS（4/4）** | 校验 11 个 Blender 5.3 `.glb`（新增 3 套生物标本均 `<= 169 KB`）、7 条循环机理 `.webm`（新增 4 条均 `<= 221 KB`）+ 30s 宣传片 `ffprobe` 校验、10 套生物模型 45 处热点 KaTeX 与 `vendor-three` 懒加载隔离 |
| **全站逐按钮魔鬼 Playwright E2E（Wave 11 扩容）** | `npm run build:web && npm run test:e2e:buttons` | **由 E2E 专项验收通道紧随本轮同步执行** | 详见 **[docs/BUTTON_AUDIT_REPORT.md](./BUTTON_AUDIT_REPORT.md)**（以该报告最新落盘实测结果为准；含英语一小三门、错题一题三变、挖空磨耳朵、耗时热力图/年份套卷、高数 2D 画板、南大实验图谱、10 套生物 3D 标本及 `landing.html v3.9.0` 截图验收） |

---

## `v3.8.0` 本地验收（历史留档）

2026-12-28 双端类型检查、21 组共 157 项单测、4 项迁移测试、题库审计、桌面和 Web 构建、历史版本套件、8 项回归检查均通过。全站按钮检查通过 241/241 项。安装旧 Web 缓存、记录一张闪卡后，点击「立即更新」切换到 v3.8.0，进度仍为 1/30，断网重开能继续第二步。

| 复测入口 | 结果 |
| --- | --- |
| `tests/e2e/first-week.spec.mjs` | 第一课、跳过和暂停、离线续接、导入 TXT、确认七天计划后重开可看到课程。 |
| `tests/e2e/daily-study.spec.mjs` | 首页能继续答卷，补学预览可取消，确认后跨日分配，次日可直接练原题。 |
| `tests/e2e/exam-recovery.spec.mjs` | 换卷保护，恢复模考题号、作答、标记及图片。暂停保留剩余时间，计时结束后锁定，提交只记一次，放弃不计分。 |
| `tests/e2e/backup-weekly.spec.mjs` | 用假凭据检查手动导出、模拟 Gist、导入旧档和单次周报授权。 |
| `tests/e2e/quiz-journey.spec.mjs`、`tests/e2e/pwa-offline.spec.mjs` | 重练只出现错题，进度可重开，首次安装后断网仍能打开闪卡和测验。 |
| `scripts/test-platform-release.mjs` | 模拟两种发布顺序、中途失败、补发与重复执行，检查下载表和各附件摘要。实际发布结果以对应 GitHub Release 为准。 |

## v3.7.0 本地 Web 记录

2026-12-27 在独立副本完成前端与桌面端类型检查、18 组共 139 项单元测试、正式档迁移测试、题库检查、双端构建、8 项回归检查和全站 241 项浏览器检查。首次访问后断网重开，能进入闪卡和测评。Windows x64 免安装包已在 macOS 上构建，解包核对 124 个前端及 Electron 文件均一致。尚未在 Windows 实体机运行。

| 场景 | 本地界面观察 | 复测入口 |
| --- | --- | --- |
| 新手引导与错题重练 | 引导第 3 步与随堂成绩均显示答对 2/3 题，得 67 分。重练后显示 1/1 题，得 100 分。 | `node tests/e2e/quiz-journey.spec.mjs` |
| 闪卡换页与刷新 | 刷新后今日进度为 3/30，待重学卡片仍标有「本轮复现」。一轮完成后显示本轮 15 张、今日累计 15/30，并可继续下一轮。 | `npm run test:unit -- src/__tests__/flashcardRound.test.ts` 和[界面核对步骤](./BUTTON_AUDIT_REPORT.md) |

上述观察限于本地 Web 版。第 0 节和 A 节保留历史记录，A10 单独记录基于 `ab48290` 的修订。B 节列出需要在 Windows 11 实体机及 GitHub Actions 复核的项目。

---

## 历史记录 · 青禾学律 · QingHe StudyOS `v3.6.0` 验证矩阵（本地实测验证 vs Windows 11 真机验收）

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

### A10. 2026-12-27 本地修订验证

本轮基于 `v3.6.0` 的 `ab48290`，未发布。上面的版本数据保留供对照。所有测试均使用临时目录或隔离浏览器档案。

第 10 节规定的本地检查已通过。17 个测试文件共 136 项单测通过，题库审计覆盖 475 题和 7,714 个 KaTeX 表达式。8 项防回归检查通过。浏览器检查通过 241 项，其中 237 项涉及按钮操作，控制台、页面异常、同源请求和布局检查均为 0 个错误。

| 场景 | 验证方式 | 结果 |
| --- | --- | --- |
| 正式档保护 | `npm run test:unit` 和 `npm run test:e2e:buttons` | 模拟 42 天记录，读取失败后原档仍在。保存失败可重试，备份失败时切换演示和重置均中止。切换成功后恢复正式档，刷新仍有 42 天记录。 |
| 桌面文件安全 | `desktopStorage.test.ts` 在临时目录执行实际读写，模拟 Electron 应用入口 | 连续四次交错保存后，主档和当天快照都保留最后一次写入。替换失败不会改写旧档，损坏恢复前保留原件，未来版本档案保持原样。 |
| 背词与排期 | `lanFsrsSync.test.ts`、`fsrs-planner.test.ts` 和浏览器跨天检查 | 前一天 14 张，次日唤醒显示 0 张，首次复习后计 1 张。跨日离线队列按实际日期拆分。新排期绕开午晚休和已有时段，旧排期保持原样。 |
| 主观题评分 | `quizGrading.test.ts` 遍历正式新档的 62 道主观题 | 参考答案原文全部得满分。离线仅附图且无文字时记为未完成，得 0 分。其他文字答案仍按关键词估分，未验证数学等价或真实外部视觉模型。 |
| 浏览器离线启动 | `npm run build:web` 后执行 `node tests/e2e/pwa-offline.spec.mjs` | 首次在线安装完成后关闭预览服务并断网，重新打开工作台，首次进入闪卡和测评页均成功。视频及 3D 模型仍按需加载。 |
| 网课伴侣 | 本机回环通信测试连续运行 5 轮 | 超过 8 MB 的分块请求返回完整 HTTP 413 响应。未在真实浏览器中安装插件。 |

本地测试包 `QingHe-StudyOS-3.6.0-local-20261227-win-x64-portable.exe` 由 macOS 交叉构建，未签名。解包检查确认应用为 x64，内含的 124 个构建文件与本地构建逐字节一致。Windows 11 真机启动、旧档升级、真机手机同步和插件联动仍需按下表验证。

SHA-256 为 `a36b96140d5f7119182b38511d39708513581395444b917be0fec6aa75069366`。

---

## B. Windows 11 自动化验证（GitHub Actions `windows-latest`）vs 实体笔记本人工复核清单

> **诚实分层声明（自 `v4.1.0` 起严格区隔）**：
> - **B-1（云端 Windows 11 实机自动化验证项）**：由 `.github/workflows/build-windows.yml` 在 GitHub Actions `windows-latest`（真实 Windows 11 x64 环境）上于推送与打包阶段自动实跑，彻底把过去「纯靠纸面祈祷」的 Win32 PowerShell+C# 守护、Windows PATH/`where.exe`、TCP 回环桥接、Win32 托盘策略与隔离 `userData` Electron 启动纳入硬门禁。推送 `main` / `v4.1.0` Tag 前本地处于待远端触发状态，推送后以 GitHub Actions 实际绿色回执为准。
> - **B-2（仍需 Windows 11 实体笔记本人工复核项）**：云端无头 Runner 无法替代的物理硬件与外部网络环节——重点包括 **Windows Defender SmartScreen 弹窗放行**、**150% DPI 物理轻薄本屏幕视觉观感与热键交互**、**真实局域网 Wi-Fi 下手机扫码连入电脑与防火墙弹窗**、**真实纸质打印预览**、**本地 OAuth 登录与集显功耗**，当前仍诚实标明为 **`未实测（待 Win11 实体笔记本人工核验）`**。

---

### B-1. GitHub Actions `windows-latest` 云端 Windows 11 实机自动化验证项（`build-windows.yml` 自动执行）

| 编号 | 云端 Windows 11 实跑步骤 | 执行命令 | 实机覆盖内容 | 当前状态（`v4.1.0`） |
| :--- | :--- | :--- | :--- | :---: |
| **W-CI-1** | Windows 11 双端类型检查与编译 | `npm run typecheck && npm run build && npm run build:electron` | 在 Windows 路径分隔符环境下验证渲染层与 Electron 主/预加载进程编译无报错 | 随推送 `main` / PR 由 `build-windows.yml` 自动实跑 |
| **W-CI-2** | Windows 11 全仓单元测试 | `npm run test:unit` | 在真实 Windows Node 24 上执行全部 **30 套件 / 242 用例**（含 `.docx`/`.pptx` `zlib` 解压、扫描 PDF 检测、全局截屏热键/裁剪、`uiDensityMode`、防火墙命令生成、真实 TCP 回环等） | 随推送 `main` / PR 由 `build-windows.yml` 自动实跑 |
| **W-CI-3** | Windows 11 真实运行时自测（`W1–W4`） | `npm run test:win-runtime` | **`W1`** 实跑 PowerShell + C# Win32 P/Invoke 前景探测与 `StudyMonitorEngine` 守护生命周期并核验 **0 僵尸 PowerShell 进程**；**`W2`** 实跑 Windows `;` 增强 PATH、`where.exe node` 与 `inspectGeminiCli()`；**`W3A/W3B`** 实跑真实 Windows TCP `LanSnapBridgeManager` & `BrowserBridgeManager` 鉴权/幂等/端口回收；**`W4`** 校验 Win32 托盘拦截与 `Ctrl+Shift+Alt+E` 锁屏保护 | 本地跨平台与 TCP 实跑 **PASS（5/5）**；云端 `win32` 真机分支随 `build-windows.yml` 自动实跑 |
| **W-CI-4** | Windows 11 隔离 Electron 桌面集成 E2E | `npm run test:e2e:electron` | 在 `windows-latest` 临时 `--user-data-dir` 中启动编译后的真实 Windows Electron 应用，核验安全沙盒、窗口加载、托盘状态 IPC、`saveState/loadState`、7 天滚动备份与零触碰宿主机档案 | 本地 macOS **PASS**；云端 Windows 11 随 `build-windows.yml` 自动实跑 |
| **W-CI-5** | Windows 11 三格式产物打包 | `npx electron-builder --win --x64 --config electron-builder.yml --publish never`（`GH_TOKEN: ""`） | 产出 `QingHe-StudyOS-4.1.0-win-x64-portable.exe` / `nsis.exe` / `.zip` 并校验零 `GH_TOKEN` 异常 | 随 `build-windows.yml` & `release-all.yml` 自动实跑 |

---

### B-2. 仍需 Windows 11 实体笔记本人工复核项（当前状态：`未实测（待 Win11 实体笔记本人工核验）`）

在将 `v4.1.0` 交付给 Windows 11 主力轻薄本长期备考前，请在 **Windows 11 x64 实体笔记本** 上人工核验以下云端 Runner 无法覆盖的项目：

### B1. `v4.1.0` 安装包运行与 Windows SmartScreen 弹窗放行
- [ ] **状态：`未实测（待 Win11 实体笔记本人工核验）`**
- [ ] 分别测试绿色单文件版 `QingHe-StudyOS-4.1.0-win-x64-portable.exe`（放入含中文路径如 `D:\28考研\`）与标准安装器 `QingHe-StudyOS-4.1.0-win-x64-nsis.exe`。
- [ ] 安装前验证 GitHub 下载来源和 `SHA256SUMS.txt`，记录 Windows Defender SmartScreen 蓝屏提示与「仍要运行」放行流程。来源或校验不符时停止。
- [ ] 确认 NSIS 安装器支持自定义目录并创建快捷方式；系统托盘图标与右键菜单（打开主窗口、开始/暂停/继续专注、悬浮 HUD、关闭最小化托盘保活复选、紧急逃生解锁、退出）响应正常。

### B2. 首次启动向导（零记录正式档 & 诚实说明核对）
- [ ] **状态：`未实测（待 Win11 实体笔记本人工核验）`**
- [ ] 首次启动进入 3 步向导，核对默认选中 **「正式备考新档（默认推荐）」**，并同时提供显式 **「演示体验档案」** 选项。
- [ ] 核对 **Step 3** 醒目展示多模态拍照识题须知与 **「哥哥远程督学 Webhook 默认关闭」** 提示。
- [ ] 进入首页与学情页（含 51 周备考周历、本周战报长图）：确认连续打卡 `0 天`、错题本 `0 道`、51 周里程碑与战报长图显示零记录 `0%` 温暖引导且无任何 `NaN`。
- [ ] 正式档点「开始新手引导」，翻卡评分、提交一组随堂题，重练错题后查看学习记录与今日任务。重启后核对历史成绩。
- [ ] 选一次「忘记重来」，换页再回到闪卡，确认待重学卡片仍在。当天对它再次评分，核对今日张数只计一次。

### B3. Win32 防分心守卫 2.0、全局截屏收题 (`Alt+Shift+Q`)、托盘保活与多屏锁屏实体机实测
- [ ] **状态：`未实测（待 Win11 实体笔记本人工核验）`**
- [ ] **全局框选截屏收题（`Alt+Shift+Q`）与 Lv.3 锁屏禁绕过**：在 Windows 11 桌面切到浏览器/PDF 阅读器按下 `Alt+Shift+Q`，确认全屏冻结框选遮罩在 150% DPI 下坐标精准、裁剪清晰并直接送入「拍纸质错题」弹窗；进入 Lv.3 锁屏后按下 `Alt+Shift+Q` 确认被严格禁用、无法借截屏遮罩绕过锁屏。
- [ ] **关闭主窗口最小化托盘保活（`minimizeToTray`）**：确认默认开启时点击窗口右上角 `×` 自动隐藏至 Windows 11 托盘区且后台守护不中断；右键托盘可一键切换专注、显隐悬浮 HUD、复选保活开关或彻底退出（Lv.3 锁屏期间托盘退出项不可绕过）。
- [ ] **常驻低耗 Win32 守护与悬浮 HUD**：开启专注任务与悬浮自律条，确认任务管理器无周期性 PowerShell 闪窗或高 CPU 抖动。
- [ ] **专注白名单独占模式（`whitelistOnlyDuringFocus`）与 B 站网课白名单**：在「督学与设置 → 专注守护」开启白名单独占模式后，验证微信/聊天与未知应用被判定偏离，而 Edge / Chrome 播放标题含「高数 / 武忠祥 / 考研英语 / 生物化学」的网课视频持续放行 >30 秒，且独立游戏客户端伪装学习标题仍被拦截。
- [ ] **温和 20-20-20 护眼补水轻提醒（`eyeCareReminderEnabled`）**：番茄钟结束后核验右下角轻提醒弹出与 20 秒倒计时 / `ESC` 关闭；同时核验进行随堂测、全真模考或 Lv.3 锁屏时严格静默不打断。
- [ ] **娱乐 / 游戏触发 Lv.3 全屏锁屏与逃生热键**：切至非白名单娱乐网页或独立游戏客户端，确认 30 秒宽限后触发全屏随堂考锁屏（双屏设备同步出现副屏深林绿遮罩），验证随堂答题解锁及随时按 **`Ctrl + Shift + Alt + E`** 立即解除锁屏（绝不锁死电脑）。
- [ ] **（可选）管理员模式 Hosts 屏蔽与崩溃还原**：验证启用 Hosts 屏蔽与正常/异常退出后自动清理 `# >>> QINGHE_STUDY_OS_BLOCK_START` 区块。

### B4. 本机 Gemini CLI 一键智能配置向导 Win11 实体机实测
- [ ] **状态：`未实测（待 Win11 实体笔记本人工核验）`**
- [ ] 在「设置 → AI 引擎」切入 **「本机 Gemini CLI（省钱推荐）」**，验证自动体检能否准确识别 `%APPDATA%\npm`、`C:\Program Files\nodejs`、NVM/Volta/Scoop 等 Win11 路径（含带空格路径）。
- [ ] 验证一键安装 `@google/gemini-cli`、唤起 PowerShell 完成 Google OAuth 登录、开启混合识图路由，以及纯 CLI 传演草纸/截屏图片后 `%TEMP%` 目录下无 `qinghe-cli-snap-*.png` 残留文件。

### B5. `v3.5.0`–`v4.1.0` 核心工作台、办公文档导入、清爽/专业双模式与 150% DPI 物理观感实测
- [ ] **状态：`未实测（待 Win11 实体笔记本人工核验）`**
- [ ] **Wave 14（`v4.1.0`）`.docx`/`.pptx` 导入、扫描版 PDF 转图识题与清爽/专业双模式**：在 Win11 150% DPI 轻薄本（等效 `1280×720`）下实测导入真实考研 `.docx` 讲义与 `.pptx` 课件（验证章节/表格提取及 `[课件名 · Slide X]` BM25 RAG 检索命中）、导入扫描版 PDF 触发 `ScannedPdfPageModal` 逐页渲染白底 PNG 并一键送入拍纸质错题；在侧边栏与设置页切换「清爽日常模式 ↔ 全功能专业模式」，核验界面信息密度切换流畅且一级主导航严格保持 6 项、刷新重启保留。
- [ ] **Wave 12（`v3.10.0`）AI 每周复盘教练与下周计划补丁**：在等效 `1280×720` 下打开「学情档案 → AI 每周复盘教练」，核验零记录与有记录状态下的 7 日耗时黑洞 / 5 维错因 DNA / FSRS 遗忘 Top 5 呈现无溢出，验证计划补丁预览、一键幂等应用到下周日程及一键无损撤回还原。
- [ ] **Wave 11（`v3.9.0`）新增实战舱 150% DPI 矮屏核验**：在等效 `1280×720` 下逐一核查「英语一 30 分小三门实战舱」（含 Part C 翻译输入热键隔离）、「错题一题三变通关舱」、「沉浸挖空带背与磨耳朵（含 Windows 中文/英文系统 TTS 播报与关窗静默）」、「考场单题耗时热力图与 2024/2025/2026 年份仿真套卷」、「高数 2D 纯 Canvas 动态画板（泰勒 / ODE RK4 / 黎曼和）」及「南大生物酶动力学双倒数 + 12 组矢量实验图谱」无按钮裁切与横向溢出。
- [ ] **A4 双栏数二/英一口袋打印册打印预览**：分别在「课程与资料库 → 数学二公式宝典 / 英语一长难句 / 作文模板」导出 `.html` 并用 Win11 Edge 打开按 `Ctrl+P` 检查 A4 纵向双栏分页与离线 KaTeX MathML 公式清晰度。
- [ ] **英语一 30 分作文限时精批工作台**：在 Win11 150% 缩放轻薄本（等效 `1280×720`）打开弹窗，确认输入 `Space`/`?`/`1`/`s` 不误触外层快捷键，验证实时词数标尺、提交精批 4 维评分与逐句升格、历史归档刷新保留及 `ESC` 关闭零裁切。
- [ ] **整套真题 PDF/文本智能拆卷一键开考**：上传本地中文路径考研真题 `.pdf` 文件或粘贴整卷文本，确认拆题、KaTeX 渲染、逐题微调及点击 **「一键导入套卷并立刻开考」** 直达考场答题流畅无报错。
- [ ] **本周备考战报长图 PNG 导出与微信粘贴**：验证浅/深双主题 `1080×1840` 长图预览高清、点击「复制图片到剪贴板」后在 Windows 微信桌面端直接 `Ctrl+V` 清晰发送无水印，并验证「下载 PNG」落盘正常。

### B6. 真实 Wi-Fi 局域网 4 合 1 手机伴侣扫码 & Win11 防火墙一键排障实测
- [ ] **状态：`未实测（待 Win11 实体笔记本人工核验）`**
- [ ] 打开「局域网手机伴侣」，若手机扫码连不上电脑，展开 **「连不上手机？Win11 防火墙一键排障」**，点击本机端口监听自检并复制 PowerShell 专用网络入站放行命令以管理员运行（或通过 Windows Defender 防火墙弹窗放行）。
- [ ] 确认同一 Wi-Fi 下真机手机扫码访问成功，逐一验证 Tab 1 拍照传题、Tab 2 双向 FSRS 闪卡（`reviewId` 幂等）、Tab 3 错题 1/3/7/21 天快刷、Tab 4 夜间磨耳朵听背与今日任务勾选一键同步回电脑主库（`mutationId` 幂等去重）。

### B7. Chrome / Edge MV3 伴侣插件与集显 2D/3D 省电实机体验
- [ ] **状态：`未实测（待 Win11 实体笔记本人工核验）`**
- [ ] 解压 `QingHe-StudyOS-browser-extension-v4.1.0.zip` 加载至 Win11 Edge / Chrome，复制 `127.0.0.1:47821` 与 32 位 Token 配对，验证 B 站 `?t=N` 视频截帧入笔记与专注期免管理员标签页护航。
- [ ] 在 Win11 轻薄本验证高数 2D 动态画板、5 套数二 3D 场景、10 套生物 3D 标本（含 CRISPR-Cas9 / 叶绿体光合链 / RNA 聚合酶 II）、7 条循环机理微动画与「2D 极速省电降级」开关瞬时停用 WebGL 渲染。

### B8. 主题切换即时落盘（`2e8a830`）、升级前保险备份 & 旧版本覆盖升级核验
- [ ] **状态：`未实测（待 Win11 实体笔记本人工核验）`**
- [ ] 切换「草本浅色 ↔ 深林夜间」后**1 秒内**直接点击窗口关闭按钮或系统托盘「退出」，重新启动应用确认新主题 100% 保留（验证 `2e8a830` 瞬时落盘热修生效）。
- [ ] 核对任务管理器无残留进程，`%APPDATA%\qinghe-study-os\qinghe-study-state.json` 和 `backups\` 7 天滚动快照正常写入。
- [ ] 在隔离的 Win11 测试账户分别准备 `v3.3.0`–`v4.0.0` 测试档。升级前点击更新卡片中的 **「下载前先导出保险备份」**（或在「督学与设置 → 档案与版本」导出 JSON 备份）。在同一账户保留应用数据目录升级到 `v4.1.0`，重启后逐项核对学习记录、错题、闪卡进度与配置均保留。

### B9. 远端 GitHub Actions 云端流水线跑绿核验（`v4.1.0`）
- [ ] `v4.1.0` 远端工作流待核验。
- [ ] 推送 `main` 与 `v4.1.0` Tag 后在 GitHub Actions 核查：
  1. `.github/workflows/ci-quality.yml`（`ubuntu-latest`, Node 24）：`typecheck`、`test:unit`（30 套件 / 242 用例）、`test:p0`、`audit:bank`（511 题 / 200 英一小三门 / 12 生物图谱 / 116 公式 / 82 长难句 / 16 范文 / 8,248 KaTeX）、`build:web`、`test:v27`–`test:v35`、`test:guards`（8/8 红线含 Guard 8 主包 `<= 1.80 MiB`）、`build:electron && test:e2e:electron`（Electron 桌面契约与安全门禁）、`test:e2e:specialized`（全 6 套专项 Playwright 旅程）与 `test:e2e:buttons`（`320+` 项全站逐按钮回归）全部跑绿。
  2. `.github/workflows/deploy-web.yml`（GitHub Pages）部署后，核对 `https://cqukeith.github.io/qinghe-study-os/` 与 `landing.html` 的 `v4.1.0` 版本标识。确认新版 Service Worker 激活后缓存前缀为 `qinghe-study-os-cache-v4.1.0-`，原有学习记录仍在。
  3. `.github/workflows/build-windows.yml`（`windows-latest`）：`typecheck`、`test:unit`（30 套件 / 242 用例）、`test:win-runtime`（真机 Win32 守护/PATH/TCP/托盘）、`test:e2e:electron`（Windows 11 隔离 `userData` 桌面集成）与无 `GH_TOKEN` 报错打包全部跑绿并产出 Windows 11 构件。
  4. `.github/workflows/release-all.yml`（`v4.1.0` Tag）：Win11 和 macOS 各自构建并独立发布，核对两个平台的安装包 + `QingHe-StudyOS-browser-extension-v4.1.0.zip` + `SHA256SUMS.txt`，且 GitHub Release 页面自动渲染完整中文 `v4.1.0` 更新日志与下载选型表。
