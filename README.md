# 青禾学律 · QingHe StudyOS `v2.6.0`

> 面向 **2028 考研（南京大学生物学 · 数学二 + 英语一 + 南大生物专业课 + 政治）** 打造的 **三端融合（macOS Apple Silicon + Windows 11 x64 + Web / PWA 在线网页版）** 高自律防摸鱼督学、FSRS 记忆调度、可持续批量补题、全真 3 小时模拟考场、可选远程督学 Webhook、跨设备免费云同步与 AI 开源协作学习系统。

[![Version](https://img.shields.io/badge/version-2.6.0-1B7F5C?style=flat-square)](./CHANGELOG.md)
[![Live Web](https://img.shields.io/badge/Web%20PWA-Live%20Demo-15694B?style=flat-square)](https://cqukeith.github.io/qinghe-study-os/)
[![Releases](https://img.shields.io/badge/GitHub-Releases-1F4E5F?style=flat-square)](https://github.com/CquKeith/qinghe-study-os/releases)
[![License](https://img.shields.io/badge/privacy-100%25%20Local--First-2E7D32?style=flat-square)](#本地隐私与跨设备免费云同步)

- **在线 Web / PWA 版（零安装即开即用）**：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- **Win11 / macOS 桌面安装包下载（GitHub Releases）**：[https://github.com/CquKeith/qinghe-study-os/releases](https://github.com/CquKeith/qinghe-study-os/releases)
- **用 Antigravity / AI 助手一起加题库、改代码**：[AGENTS.md](./AGENTS.md) · [CONTRIBUTING_WITH_AI.md](./CONTRIBUTING_WITH_AI.md)
- **诚实验证矩阵 & 题库全量校审报告**：[docs/VERIFICATION_MATRIX.md](./docs/VERIFICATION_MATRIX.md) · [docs/QUESTION_BANK_AUDIT.md](./docs/QUESTION_BANK_AUDIT.md)

---

## v2.6.0 核心功能矩阵

| 模块 | 核心能力 | 网页版 (Web/PWA) | macOS (arm64) | Windows 11 (x64) |
| :--- | :--- | :---: | :---: | :---: |
| **零记录正式档 & 演示档隔离** | 首次启动默认零学习记录正式新档（0 打卡 / 0 错题 / 完整题库与闪卡）；支持显式切换演示档、自动保留切换前本地备份及 v3→v4 老用户无损升级 | ✅ | ✅ | ✅ |
| **可持续批量补题中心** | 支持 **JSON / Markdown / CSV** 批量导入题包（实时 KaTeX 校验 + 自动去重 + 按套卷开练 + 一键导出分享），配合 Antigravity 轻松持续扩充真题库 | ✅ | ✅ | ✅ |
| **应用内在线检查更新** | 启动静默核对 GitHub Releases（会话缓存零打扰）、侧边栏 `新版 vX.Y.Z` 徽标与设置页一键下载 Win11 `.exe` / Mac `.dmg` | ✅ | ✅ | ✅ |
| **3 小时考研全真模拟考场** | 数学二 150 分（08:30–11:30）与英语一 100 分（14:00–17:00）全屏 180 分钟模考 + 南大生物学目标分数线对照诊断与 Top-3 提分考点 | ✅ | ✅ | ✅ |
| **闪卡「磨耳朵自动连播」** | 解放双手听背模式（`0.8x` / `1.0x` / `1.2x` 倍速 + 英文读词 2 遍 → 自动翻面 → 中文释义 → 自动切卡），兼容公式与生物术语 | ✅ | ✅ | ✅ |
| **跨设备免费云同步** | 零服务器成本支持 **坚果云 WebDAV**（桌面端直连）与 **GitHub 私有 Gist**（桌面 + Web 通用），上传自动脱敏本地敏感凭据 | ✅ (Gist) | ✅ (WebDAV / Gist) | ✅ (WebDAV / Gist) |
| **哥哥远程督学 Webhook（默认关闭）** | 默认关闭不发任何外部通知；按需开启后支持 **飞书 / 企业微信 / 钉钉 / 自定义 JSON**，推送破戒告警、每晚战报与催学提醒 | ✅ (视 CORS) | ✅ (原生 IPC) | ✅ (原生 IPC) |
| **每日学习契约 & 遗忘抢救** | 早读背词契约 + 晚间复盘随堂考打卡盖章；FSRS 保持率跌破阈值自动弹出 OS 桌面提醒，一键「3 分钟抢救」 | ✅ (页内提示) | ✅ (+ 原生通知) | ✅ (+ 原生通知) |
| **B站 / 网课学习标题白名单** | 内置 21 词考研网课白名单精准放行 B 站/知乎高数英语网课，同时对 Steam / 英雄联盟 / 原神等独立游戏客户端强制封锁 | — | ✅ (AppleScript) | ✅ (Win32) |
| **纸质错题拍照 OCR + 变式题** | `Ctrl+V` / `⌘V` 粘贴纸质题截图视觉提炼并生成 **2 道同构变式题**（**须知：真实识图需配置多模态视觉外部模型，离线模式诚实标注规则兜底**） | ✅ (多模态 API) | ✅ (多模态 API / CLI) | ✅ (多模态 API / CLI) |
| **英语阅读划词即查 + 建卡** | 6 篇全真阅读分屏双击/划选单词即时查词（内置 185 考研高频词 + 词形还原 + AI 扩展），一键加入英语闪卡库 | ✅ | ✅ | ✅ |
| **大 PDF 分章勾选拆解** | 本地 `pdfjs-dist` 离线解析高达 120 页讲义，自动识别目录章节并按需勾选章节送入 AI 拆解与随堂考出题 | ✅ | ✅ | ✅ |
| **动态 Gemini 模型 + 诚实验真** | 一键拉取账号最新可用模型、自由输入模型 ID、自定义中转 Base URL、实测对话验证与全链路引擎归因徽标 | ✅ (API Key) | ✅ (API / CLI) | ✅ (API / CLI) |
| **本地学习文件夹资料库** | 直挂硬盘复习目录（兼容 Antigravity / Obsidian），子目录归类预览、AI 拆解排期、讲义出随堂考与笔记回写 | ✅ (目录选择) | ✅ (原生 IPC) | ✅ (原生 IPC) |
| **全科资料宝库 & 沉浸自习室** | 38 节点 / 220 校审题库 / 269 闪卡 / 56 数二 KaTeX 公式 / 32 长难句 / 8 作文模板 + 4 种离线 Web Audio 白噪音 + 60 天热力图 + A4 错题卷 | ✅ | ✅ | ✅ |
| **系统级防摸鱼与 Lv.3 锁屏** | 前台进程/浏览器标签页监测、30s 严管宽限、全屏随堂考锁屏（800ms 焦点抢回）、防反悔锁、悬浮 HUD 与原子 Hosts 屏蔽 | — | ✅ | ✅ |

---

## 28 考研内置资源清单（全量校审 + 可持续批量扩充）

- **38 个核心知识节点**：数学二 12 讲（高等数学 9 讲 + 线性代数 3 讲）、英语一 8 讲、南京大学生物学专业课 10 讲、考研政治 8 讲，全量内嵌 KaTeX 笔记与高频考点。
- **220 道全量校审考研题库（156 → 220 题，全部 38 节点均 ≥ 4 题，详见 [QUESTION_BANK_AUDIT.md](./docs/QUESTION_BANK_AUDIT.md)）**：数学二 **80 题**（含步骤分 `gradingRubric` 与演草纸批改入口）、英语一 **58 题**（含 **6 篇完整四段式学术阅读原文** 7/5 分屏刷题与划词查词、完形填空、新题型、翻译与作文）、南大生物学 **46 题**（含酶动力学、表观遗传、信号转导与实验设计大题）、考研政治 **36 题**，外加 **3 小时全真模拟卷**（数二 150 分 / 英一 100 分）以及 **JSON / Markdown / CSV 批量导入扩充管线**。
- **269 张 FSRS 间隔重复闪卡**：英语一高频核心词 **168 张**（含 IPA 音标、真题熟词僻义、词根助记与英/美式朗读 + 磨耳朵连播）、数学二必背公式卡 **56 张**、南大生物学核心术语 **45 张**（另支持自定义 KaTeX 闪卡无限扩展）。
- **56 条数学二核心公式宝典 + 32 句英语一经典长难句精析 + 8 篇英语一大小作文高分模板**。
- **纯净正式起步 + 可选演示档**：默认零记录正式档（0 天打卡、0 错题、0 假成绩），亦可在向导或设置中随时按需切换含 60 天热力图、8 道示例错题与模考样本的「演示体验档案」，切换前自动本地备份正式进度。

---

## 三端获取与快速上手

### 1. Web / PWA 在线版（零安装直达）
- 直接访问：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- 支持 Chrome / Edge 地址栏一键「安装为桌面应用（PWA）」，完整内置题库、闪卡、3 小时模考、离线白噪音、A4 错题卷打印与 GitHub 私有 Gist 云同步。
- 自托管部署（Netlify Drop / Cloudflare Pages / Vercel / GitHub Pages）详见 **[WEB_DEPLOY_GUIDE.md](./WEB_DEPLOY_GUIDE.md)**。

### 2. Windows 11（64 位 · 推荐主力备考机）
- 前往 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases) 下载对应 `v2.6.0` 产物：
  - `QingHe-StudyOS-2.6.0-win-x64-portable.exe`（绿色便携单文件，拷入 U 盘双击即用）
  - `QingHe-StudyOS-2.6.0-win-x64-nsis.exe`（标准安装器，自动创建桌面与开始菜单快捷方式）
  - `QingHe-StudyOS-2.6.0-win-x64.zip`（免安装解压运行 `QingHe-StudyOS.exe`）
- 完整安装、SmartScreen 放行、B站网课白名单、Webhook / 云同步、Win11 强自律防线与本地打包详见：**[WINDOWS_GUIDE.md](./WINDOWS_GUIDE.md)**（Win11 真机验收清单详见 **[docs/VERIFICATION_MATRIX.md](./docs/VERIFICATION_MATRIX.md)**）。

### 3. macOS（Apple Silicon M1/M2/M3/M4）
- 前往 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases) 下载对应 `v2.6.0` 产物：
  - `QingHe-StudyOS-2.6.0-mac-arm64.dmg`（推荐：双击拖入「应用程序」）
  - `QingHe-StudyOS-2.6.0-mac-arm64.zip`（免挂载解压即用）
- 首次未签名放行（右键打开 / `xattr -cr`）、浏览器标签页网课白名单权限与快捷键详见：**[MAC_GUIDE.md](./MAC_GUIDE.md)**。

---

## 用 Antigravity / AI 编程助手协作开发

本仓库内置了完整的 AI 协作基础设施，方便同学和贡献者使用 **Antigravity / Gemini CLI / Codex** 零门槛添加新真题、自定义白噪音音效或扩展学科功能：

- **[AGENTS.md](./AGENTS.md)**：给 AI 代理看的仓库架构地图、核心 TypeScript 契约、KaTeX `$...$` vs `.latex` 铁律、浅色/深林双主题 CSS Token 规范、Electron IPC 安全红线与功能扩展示例。
- **[CONTRIBUTING_WITH_AI.md](./CONTRIBUTING_WITH_AI.md)**：面向备考同学的中文实战手册，包含克隆启动、可直接复制的 Antigravity 提示词模板、本地验收命令与 PR / 自动发版流程。

### 本地开发与三端构建命令
```bash
# 1. 克隆并安装依赖（国内可附加 Electron 镜像加速）
git clone https://github.com/CquKeith/qinghe-study-os.git
cd qinghe-study-os
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install

# 2. 网页开发预览（http://localhost:5173）
npm run dev

# 3. 桌面应用联调（Electron + Vite）
npm run electron:dev

# 4. 全量 TypeScript 类型校验、P0 无损迁移测试与 P2 题库全量校审
npm run typecheck
npm run test:p0
npm run audit:bank

# 5. 构建 Web 静态传播版（输出至 dist-web/）
npm run build:web

# 6. 打包 macOS Apple Silicon (.dmg / .zip) 或 Windows 11 x64 (.exe / .zip)（默认 --publish never）
npm run dist:mac
npm run dist:win
```

### 自动发版流水线（GitHub Actions）
- `.github/workflows/deploy-web.yml`：每次推送到 `main` / `master` 自动部署最新 Web / PWA 版至 GitHub Pages。
- `.github/workflows/build-windows.yml`：推送主分支或 PR 时在 `windows-latest` 上执行 Windows 11 打包校验（已设置 `--publish never` 与 `CSC_IDENTITY_AUTO_DISCOVERY=false`）。
- `.github/workflows/release-all.yml`：推送 `v*.*.*` 标签（或手动 `workflow_dispatch`）并行构建 Windows 11 (`.exe`/`.zip`) 与 macOS Apple Silicon (`.dmg`/`.zip`)（构建阶段 `--publish never` 且不依赖 `GH_TOKEN`），由下游 `publish-release` 生成 `SHA256SUMS.txt` 并发布至 GitHub Releases。

---

## 本地隐私与跨设备免费云同步

- **100% 本地优先（Local-First）**：所有学习进度、FSRS 曲线、闪卡、错题本、3 小时模考报告、自定义导入题库与破戒档案默认仅存于本机：
  - **macOS**：`~/Library/Application Support/qinghe-study-os/qinghe-study-state.json`
  - **Windows 11**：`%APPDATA%\qinghe-study-os\qinghe-study-state.json`
  - **Web / PWA**：浏览器本地 `localStorage`（`qinghe_study_os_state_v4_kaoyan28`，自动无损兼容迁移旧版 `v3`）
- **哥哥远程督学 Webhook 默认关闭**：`webhookConfig.enabled` 默认严格为 `false`，不会在未主动配置开启前发出任何外部通知。
- **三种跨设备同步方案**：
  1. **坚果云 WebDAV（免费版）**：桌面端原生直连，Mac / Win11 秒级互传学习快照；
  2. **GitHub 私有 Gist**：桌面端与 Web 在线版通用，上传快照前自动脱敏本地密码与 API Key；
  3. **离线 JSON 备份导入导出**：任意一端一键导出 `qinghe-study-backup-*.json` 零损迁移。

---

## 版本演进（Git Release Timeline）

- **`v1.0.0`（2026-12-25）**：独立仓库基线，完成 28 考研核心框架、KaTeX 公式、macOS + Win11 双端 Electron 防摸鱼监控、Lv.3 随堂考锁屏与首次启动 3 步向导。
- **`v1.1.0`（2026-12-26）**：28 考研资源大扩容（38 节点 / 156 题 / 269 闪卡 / 56 公式 / 32 长难句 / 8 作文模板 / 6 篇全真阅读）、本地 PDF 解析器、离线 Web Audio 白噪音、A4 错题卷 & Obsidian 导出、多轮费曼 AI 与 v3 60 天热力图引擎。
- **`v1.2.0`（2026-12-26）**：完整 6 路由工作台、FSRS 闪卡工作室、全屏沉浸自习室、4 标签资料宝库、学情档案中心、`⌘K` 全局速查面板、浅色/护眼深林双主题与 Web PWA 传播版。
- **`v1.3.0`（2026-12-26）**：全链路 E2E 与双主题视觉走查精修，修复公式渲染、费曼截断与演草纸批改体验。
- **`v2.0.0`（2026-12-26）**：三端正式大版本发布与全套用户指南、托管部署配置。
- **`v2.1.0`（2026-12-26）**：动态最新 Gemini 模型一键拉取、自由模型 ID 与自定义中转 Base URL、诚实侧边栏连通态 + 实测对话验真盒 + 全链路引擎归因徽标，以及兼容 Antigravity / Obsidian 的本地学习文件夹资料库。
- **`v2.2.0`（2026-12-26）**：B站/网课 21 词学习标题白名单精准放行、纸质书错题拍照/`Ctrl+V` OCR 入库 + 自动生成 2 道同构变式题、英语一阅读划词即查一键加闪卡、大 PDF（120 页）分章勾选按需拆解。
- **`v2.3.0`（2026-12-26）**：哥哥远程督学 Webhook（飞书 / 企业微信 / 钉钉 / 自定义 JSON，破戒告警 + 每日战报 + 催学提醒）、早读背词 & 晚间复盘每日学习契约、FSRS 记忆临界预警 + 原生桌面通知 + 3 分钟抢救。
- **`v2.4.0`（2026-12-26）**：3 小时考研全真模拟考场（数二 150 分 / 英一 100 分）+ 南大生物学目标分数线对照诊断、闪卡「磨耳朵自动连播听背模式」、跨设备免费云同步（坚果云 WebDAV / GitHub 私有 Gist）。
- **`v2.5.0`（2026-12-26）**：开源与 Antigravity AI 协作基础设施升级——新增应用内 GitHub Releases 静默检查更新与一键下载面板、GitHub Actions 双端自动发版流水线（`release-all.yml`）、完整 `AGENTS.md` 与 `CONTRIBUTING_WITH_AI.md` 协作指南，并全面接入在线 Web 版与 Releases 发布通道。
- **`v2.6.0`（2026-12-26）**：真实备考落地与可信度全面升级——P0 默认零记录正式备考新档与演示档显式隔离、v3→v4 老用户无损升级、拍照识题多模态模型诚实披露与 Webhook 默认关闭；P1 修复 GitHub Actions 自动打包 `GH_TOKEN` 崩溃并建立本地构建 vs Win11 实体机诚实验证矩阵（`docs/VERIFICATION_MATRIX.md`）；P2 全量题库深度校审与补强（`docs/QUESTION_BANK_AUDIT.md`）+ 可持续 JSON/Markdown/CSV 批量补题中心。
