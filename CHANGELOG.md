# Changelog

All notable changes to **青禾学律 · QingHe StudyOS** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and uses Semantic Versioning.

## [1.0.0] - 2026-12-25

Initial standalone cross-platform baseline migrated to `qinghe-study-os`.

### Added
- **28 考研核心课程体系（南京大学生物学方向）**：覆盖数学二（高等数学 + 线性代数）、英语一（阅读/真题拆分视图）、生物学专业课及考研政治核心知识节点、每日动态排程与 FSRS 记忆衰减调度。
- **KaTeX 数学公式渲染**：支持题目、解析与知识节点中的行内及块级 LaTeX 公式本地渲染。
- **Win11 + macOS 双端 Electron 防摸鱼督学引擎**：支持前台窗口与浏览器标签页活跃监测、白名单/黑名单识别、分心宽限倒计时、悬浮专注 HUD、开机自启与可选专注期 Hosts 拦截。
- **Lv.3 强制锁屏做题（Exam Lock）**：触碰分心红线后触发全屏强制做题锁屏、达标解锁、应急冷静逃生机制与违纪留痕。
- **原生桌面视觉与打包**：内置 1024×1024 Botanical Precision 图标及 macOS `.icns` 图标资源，支持 macOS Apple Silicon (`.dmg` / `.zip` / `.app`) 与 Windows 11 x64 (`portable.exe` / `nsis.exe` / `.zip`) 双平台打包。
- **3 步首次启动引导（Onboarding Wizard）**：引导配置考研目标院校与阶段、自律强度等级及 AI 评测接入模式（内置离线引擎 / Gemini API / Gemini CLI / OpenAI 兼容接口）。
