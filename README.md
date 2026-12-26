# 青禾学律 · QingHe StudyOS `v2.1.0`

> 面向 **2028 考研（南京大学生物学 · 数学二 + 英语一 + 南大生物专业课 + 政治）** 打造的 **三端融合（macOS Apple Silicon + Windows 11 x64 + Web / PWA 网页版）** 高自律防摸鱼督学、FSRS 记忆调度、本地学习文件夹资料库、动态最新 Gemini 实测验真与 AI 费曼学习系统。

[![Version](https://img.shields.io/badge/version-2.1.0-1B7F5C?style=flat-square)](./CHANGELOG.md)
[![Platforms](https://img.shields.io/badge/platforms-macOS%20arm64%20%7C%20Win11%20x64%20%7C%20Web%20PWA-1F4E5F?style=flat-square)](#三端交付与快速上手)
[![License](https://img.shields.io/badge/privacy-100%25%20Local--First-2E7D32?style=flat-square)](#本地隐私与跨端迁移)

---

## v2.1.0 核心功能矩阵

| 模块 | 核心能力 | 网页版 (Web/PWA) | macOS (arm64) | Windows 11 (x64) |
| :--- | :--- | :---: | :---: | :---: |
| **动态 Gemini 模型 + 诚实验真** | 一键拉取账号最新可用模型、自由输入模型 ID、自定义中转 Base URL、实测对话验证与全链路引擎归因徽标 | ✅ (API Key) | ✅ (API / CLI) | ✅ (API / CLI) |
| **本地学习文件夹资料库** | 直挂硬盘复习目录（兼容 Antigravity / Obsidian），子目录归类预览、一键 AI 拆解排期、讲义出随堂考与笔记回写 | ✅ (目录选择) | ✅ (原生 IPC) | ✅ (原生 IPC) |
| **28 考研全周期排期** | 基础 / 强化 / 冲刺三阶段动态权重、四类任务自动排期、逾期顺延与考后重排 | ✅ | ✅ | ✅ |
| **全科深度资料宝库** | 38 节点 / 156 题 / 269 FSRS 闪卡 / 56 数二公式 / 32 长难句 / 8 作文模板 / 6 篇全真阅读 | ✅ | ✅ | ✅ |
| **KaTeX 学术公式排版** | 全站（题库 / 闪卡 / 公式宝典 / 费曼对话 / `⌘K` 速查 / A4 打印）行内与块级公式渲染 | ✅ | ✅ | ✅ |
| **本地 PDF / MD / TXT 解析** | 内置 `pdfjs-dist` 纯本地离线解析讲义与考纲，自动分章并接入 AI 知识拆解 | ✅ | ✅ | ✅ |
| **FSRS 闪卡背词台** | 4 大卡组、每日目标进度、英/美式 Web Speech 朗读、数学默写/看式双模式、自定义建卡 | ✅ | ✅ | ✅ |
| **费曼 AI 苏格拉底导师** | 2–3 轮追问式教学、公式安全截断、评分联动节点掌握度与 FSRS 稳定性（支持离线兜底） | ✅ | ✅ | ✅ |
| **演草纸拍照 / 截图批改** | 数学二主观题 `Ctrl+V` / `⌘V` 粘贴演草纸，最新 Gemini（默认 `gemini-flash-latest`）按考研步骤分逐行纠错 | ✅ (API Key) | ✅ (API / CLI) | ✅ (API / CLI) |
| **全屏沉浸自习室 + 白噪音** | SVG 环形计时 + 纯离线 Web Audio 合成 4 种环境音（雨声 / 图书馆 / 森林 / Alpha 波） | ✅ | ✅ | ✅ |
| **60 天热力图与学情档案** | GitHub 风格 60 天青禾绿打卡热力图、Recharts 成长曲线、错因分布与 FSRS 健康度 | ✅ | ✅ | ✅ |
| **A4 错题卷 & Obsidian 导出** | 一键导出带 KaTeX MathML 的可打印 A4 错题卷（含独立答案页）与 `.md` 知识归档 | ✅ | ✅ | ✅ |
| **全局 `⌘K` / `Ctrl+K` 速查** | 毫秒级跨库检索 38 节点 + 56 公式 + 168 词汇 + 32 长难句 + 7 项快捷操作，纯键盘导航 | ✅ | ✅ | ✅ |
| **双主题视觉系统** | 浅色学术（Botanical Precision）× 护眼深林夜间模式（Deep Forest Dark），首屏防闪烁 | ✅ | ✅ (+ HUD联动) | ✅ (+ HUD联动) |
| **系统级防摸鱼与 Lv.3 锁屏** | 前台进程/浏览器标签页监测、30s 严管宽限、全屏随堂考锁屏（800ms 焦点抢回）、防反悔锁 | — | ✅ (AppleScript) | ✅ (Win32) |
| **桌面悬浮自律条 (HUD)** | 置顶半透明倒计时 / 分心警戒进度条，支持托盘静默驻留与开机自启 | — | ✅ | ✅ |
| **专注期系统 Hosts 屏蔽** | 原子写入娱乐站点屏蔽块，启动/退出/异常崩溃自动还原，绝不破坏系统网络 | — | ✅ (`/etc/hosts`) | ✅ (需管理员) |

---

## 28 考研内置资源清单（开箱即用）

- **38 个核心知识节点**：数学二 12 讲（高等数学 9 讲 + 线性代数 3 讲）、英语一 8 讲、南京大学生物学专业课 10 讲、考研政治 8 讲，全部内嵌 KaTeX 笔记与高频考点。
- **156 道精编考研题库**：数学二 60 题（含步骤分 `gradingRubric` 与主观题演草纸批改入口）、英语一 42 题（含 **6 篇完整四段式学术阅读原文** 7/5 分屏刷题、词汇/长难句/新题型/翻译/大小作文）、南大生物学 30 题、考研政治 24 题。
- **269 张 FSRS 间隔重复闪卡**：
  - 英语一高频核心词 **168 张**（含 IPA 音标、真题熟词僻义、词根词缀助记、学术例句与英/美式朗读）
  - 数学二必背公式卡 **56 张**（支持看式回忆与默写模式）
  - 南京大学生物学核心术语 **45 张**（另支持自定义 KaTeX 闪卡无限扩展）
- **56 条数学二核心公式宝典**：覆盖极限/导数/积分/微分方程/多元微积分/线代，附五星考频、使用技巧、易错避坑点与一键加入闪卡。
- **32 句英语一经典长难句精析**：逐句拆分主干与从句结构，支持「隐藏译文自测」。
- **8 篇英语一大小作文高分模板**：Part A 应用文 4 篇 + Part B 图画/图表大作文 4 篇，支持高分句型与范文一键复制。
- **内置学情基线**：预置 60 天青禾绿学习热力图、8 道跨科典型错题与 4 份周/月考成长报告，首次打开即可完整体验全链路复盘。

---

## 三端交付与快速上手

### 1. macOS（Apple Silicon M1/M2/M3/M4）
- 成品交付（`release/`）：
  - `QingHe-StudyOS-2.1.0-mac-arm64.dmg`（推荐：双击拖入「应用程序」）
  - `QingHe-StudyOS-2.1.0-mac-arm64.zip`（免挂载解压即用）
  - `mac-arm64/青禾学律 QingHe StudyOS.app`（原生 ARM64 应用包）
- 首次启动未签名提示（`右键打开` / `xattr -cr`）、Chrome/Safari/Arc 标签页防摸鱼权限与快捷键详见：**[MAC_GUIDE.md](./MAC_GUIDE.md)**。

### 2. Windows 11（64 位）
- 成品交付（`release/`）：
  - `QingHe-StudyOS-2.1.0-win-x64-portable.exe`（绿色便携单文件，拷入 U 盘双击即用）
  - `QingHe-StudyOS-2.1.0-win-x64-nsis.exe`（标准安装器，自动创建桌面与开始菜单快捷方式）
  - `QingHe-StudyOS-2.1.0-win-x64.zip`（免安装解压运行 `QingHe-StudyOS.exe`）
- SmartScreen 放行、Win11 强自律四重防线、本地学习文件夹挂载、管理员 Hosts 屏蔽与本地打包详见：**[WINDOWS_GUIDE.md](./WINDOWS_GUIDE.md)**。

### 3. Web / PWA 在线传播版（零安装即开即用）
- 成品交付：`release/QingHe-StudyOS-2.1.0-web-static.zip`（与 `dist-web/` 完全等价）
- 支持 **Netlify Drop 10 秒拖拽上线**、Cloudflare Pages、Vercel（已内置 `vercel.json`）及 GitHub Pages（已内置 `.github/workflows/deploy-web.yml`），完整零门槛部署与分享指南详见：**[WEB_DEPLOY_GUIDE.md](./WEB_DEPLOY_GUIDE.md)**。

---

## 本地开发与三端构建

### 环境要求
- Node.js `>= 20`
- npm `>= 10`

### 常用命令
```bash
# 1. 安装依赖（国内可附加 Electron 镜像加速）
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install

# 2. 网页开发预览（http://localhost:5173）
npm run dev

# 3. 桌面应用联调（Electron + Vite）
npm run electron:dev

# 4. 全量 TypeScript 类型校验（渲染进程 + Electron 主进程）
npm run typecheck

# 5. 构建 Web 静态传播版（输出至 dist-web/）
npm run build:web

# 6. 打包 macOS Apple Silicon (.dmg / .zip / .app)
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run dist:mac

# 7. 打包 Windows 11 x64 (portable.exe / nsis.exe / .zip)
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run dist:win
```

---

## 本地隐私与跨端迁移

- **100% 本地优先（Local-First）**：所有学习进度、FSRS 曲线、闪卡、错题本、演草纸批改与破戒档案均存储在用户本机，不上传任何第三方服务器（仅在使用在线 AI 接口时直连用户自行配置的模型端点）：
  - **macOS**：`~/Library/Application Support/qinghe-study-os/qinghe-study-state.json`
  - **Windows 11**：`%APPDATA%\qinghe-study-os\qinghe-study-state.json`
  - **Web / PWA**：浏览器本地 `localStorage`（`qinghe_study_os_state_v3_kaoyan28`）
- **跨设备零损同步**：任意一端进入「督学与设置」或「学情档案」一键导出 `qinghe-study-backup-*.json`，在另一端导入即可无缝衔接 28 考研进度。

---

## 项目架构

```text
qinghe-study-os/
├── electron/
│   ├── main.ts                 # 主进程：主窗、置顶 HUD、800ms 锁屏看门狗、开机自启、Hosts 自动还原与紧急逃生快捷键
│   ├── preload.ts              # 安全 IPC 桥接（contextIsolation: true）
│   └── monitor.ts              # macOS (AppleScript) + Win11 (Win32/PowerShell) 前台窗口/标签页遥测与原子 Hosts 屏蔽
├── public/
│   └── manifest.webmanifest    # Web / PWA 清单（#1B7F5C / standalone）
├── src/
│   ├── types/                  # 全仓共享 TypeScript 契约与 Vite 环境声明
│   ├── data/
│   │   ├── seedData.ts         # v3 28 考研基线、60 天热力图与跨科种子整合
│   │   ├── math2Bank.ts        # 数学二 12 讲、60 题（含 Rubric）与 56 条 KaTeX 公式宝典
│   │   ├── english1Bank.ts     # 英语一 8 讲、42 题（6 篇全真阅读）、168 词汇、32 长难句与 8 作文模板
│   │   └── bioPoliticsBank.ts  # 南大生物学 10 讲/30 题/45 术语卡 + 考研政治 8 讲/24 题
│   ├── services/
│   │   ├── fsrs.ts             # FSRS 记忆遗忘曲线、闪卡调度、60/30/10 周测、月考与 Lv.3 锁屏组卷
│   │   ├── planner.ts          # 基础/强化/冲刺动态调权、四类任务自动排期与考后重排
│   │   ├── aiAgent.ts          # 动态最新 Gemini 模型发现 / 实测诊断 / 全链路归因 / 讲义出题 / 多轮费曼 AI + 离线引擎
│   │   ├── documentParser.ts   # pdfjs-dist 纯本地 PDF / Markdown / TXT 讲义解析与章节识别
│   │   ├── ambientAudio.ts     # 离线 Web Audio 专注环境音合成引擎（雨声 / 图书馆 / 森林 / Alpha）
│   │   ├── exportService.ts    # A4 可打印错题卷 HTML（KaTeX MathML）与 Obsidian Markdown 归档导出
│   │   ├── storage.ts          # v3 本地持久化、迁移兼容与 JSON 备份导入导出
│   │   └── desktopBridge.ts    # Electron 桌面端 IPC 与 Web 沙盒降级适配层
│   ├── store/useStudyStore.tsx # 全局状态机、防放水锁守卫、双主题、热力图记账与 HUD 同步
│   └── components/             # 6 路由工作台（督学台 / 课程与资料库 / 闪卡 / 测评错题 / 学情档案 / 设置 + 沉浸自习室 / 费曼 / ⌘K / 锁屏 / 网页下载窗）
├── .github/workflows/
│   ├── build-windows.yml       # GitHub Actions 自动构建 Win11 成品
│   └── deploy-web.yml          # GitHub Pages 自动部署 dist-web/
├── electron-builder.yml        # macOS arm64 + Win11 x64 打包配置
├── vercel.json / netlify.toml  # Web 静态托管一键部署配置
├── MAC_GUIDE.md                # macOS Apple Silicon 安装、权限与强自律指南
├── WINDOWS_GUIDE.md            # Windows 11 零配置运行与强自律指南
└── WEB_DEPLOY_GUIDE.md         # 10 秒免费公网发布（Netlify Drop / Cloudflare / Vercel / GitHub Pages）指南
```

---

## 版本演进（Git Release Timeline）

- **`v1.0.0`（2026-12-25）**：独立仓库基线，完成 28 考研核心框架、KaTeX 公式、macOS + Win11 双端 Electron 防摸鱼监控、Lv.3 随堂考锁屏与首次启动 3 步向导。
- **`v1.1.0`（2026-12-26）**：28 考研资源大扩容（38 节点 / 156 题 / 269 闪卡 / 56 公式 / 32 长难句 / 8 作文模板 / 6 篇全真阅读）、本地 PDF 解析器、离线 Web Audio 白噪音、A4 错题卷 & Obsidian 导出、多轮费曼 AI 与 v3 60 天热力图引擎。
- **`v1.2.0`（2026-12-26）**：完整 6 路由工作台、FSRS 闪卡工作室、全屏沉浸自习室、4 标签资料宝库、学情档案中心、`⌘K` 全局速查面板、浅色/护眼深林双主题与 Web PWA 传播版。
- **`v1.3.0`（2026-12-26）**：10/10 Playwright E2E + 18 屏双主题视觉走查精修，彻底修复 `⌘K` 与闪卡公式渲染、费曼公式安全截断、数学二演草纸稳定覆写、焦点环视觉与日期感知文案。
- **`v2.0.0`（2026-12-26）**：三端正式大版本发布——macOS Apple Silicon (`.dmg`/`.zip`/`.app`) + Windows 11 x64 (`portable.exe`/`nsis.exe`/`.zip`) + Web 静态包 (`web-static.zip`) 全量构建与自动化烟测验证，补齐三端用户手册与零门槛公网部署配置。
- **`v2.1.0`（2026-12-26）**：直面 Windows 11 真实备考反馈——新增动态最新 Gemini 模型一键拉取、自由模型 ID 与自定义中转 Base URL、诚实侧边栏连通态 + 实测对话验真盒 + 全链路引擎归因徽标，以及兼容 Antigravity/Obsidian 的本地学习文件夹资料库（目录扫描、正文预览、AI 拆解排期、讲义一键出随堂考与笔记回写）。
