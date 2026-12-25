# Changelog

All notable changes to **青禾学律 · QingHe StudyOS** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and uses Semantic Versioning.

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
