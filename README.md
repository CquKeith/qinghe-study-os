# 青禾学律 · QingHe StudyOS（28 考研 · 南京大学生物学 · Win11 强自律版）

> 为冲刺 **2028 考研 · 南京大学生物学（2027-12-18 初试）** 打造的 **Windows 11 高强度防摸鱼督学、KaTeX 数二/英一双核刷题与 Gemini 多模态演草纸批改桌面系统**。

## 核心特性

1. **28 考研四科路线图 + 基础 / 强化 / 冲刺动态权重排期**
   - 内置四大考研课程骨架：**《考研数学二（高数 78% + 线代 22%）》**（6 大高数/线代核心专题 + 12 道含 LaTeX 解析与步骤分 Rubric 真题风母题）、**《考研英语一（词汇·长难句·阅读·写作）》**（5 大模块 + 10 道题，含双栏学术外刊阅读理解与英译汉/大作文实战）、**《南京大学生物学专业课（生化与分子/细胞 · 精编占位）》**、**《考研政治（后期占位）》**。
   - 一键切换 **基础 / 强化 / 冲刺** 阶段：基础期自动锁定数学二 + 英语一双核主战场，政治保持低权重占位；强化/冲刺期自动提权南大专业课与政治。
   - 支持自由导入任意考研专题大纲（如南大 852/634 生化、高数强化讲义、外刊精读），AI 自动拆解知识点、配套题并按每日预算排入四类任务（新知学习 / FSRS 间隔复习 / 随堂刷题 / 错题攻克）。

2. **数学二 KaTeX + 演草纸 `Ctrl+V` 批改 & 英语一双栏阅读 / 五档估分**
   - 全站公式采用 **KaTeX** 学术排版渲染（支持行内 `$...$` 与块级 `$$...$$`）。
   - **考研数学二演草纸拍照 / 截图 `Ctrl+V` 批改**：支持文件上传或微信/QQ 截图直接粘贴，由 **Gemini 2.5 Flash** 逐行检查公式推导与错误步骤，按考研步骤分给分；无 API Key 时自动无缝降级为内置智能 Rubric 评分引擎。
   - **考研英语一双栏精读与五档估分**：阅读题自动开启左文右题分栏视图并高亮考点句；英译汉与大小作文输出五档估分与句式升级建议。
   - **义务教育式测评闭环**：随堂验真 + **60% 新学 / 30% 错题 / 10% FSRS 遗忘临界点** 透明周测 + 全科月考模拟 + 考研专属错因标签错题本（`计算失误` / `思路卡壳` / `公式忘背` / `审题漏条件` / `长难句拆解` / `词汇辨析` 等）。

3. **Windows 11 高强度防摸鱼接管与防自我放水机制**
   - **默认 Lv.3 随堂考解锁 + 30 秒严管宽限**：高频巡检 Windows 11 前台窗口，覆盖 `Steam`、`WeGame`、`LeagueClient`、`Valorant`、`YuanShen`、`Bilibili`、`Douyin`、`Weibo`、`Xiaohongshu`、`Zhihu`、`Tieba`、`Huya`、`Douyu`、`WeChatChannels` 等娱乐/游戏应用；超时即全屏 Kiosk 锁屏并拉回焦点，答对 ≥ 80% 方可解锁（未达标抽取变式题重测）。
   - **专注期防自我放水锁（Strict Lock）**：专注或锁屏期间自动锁定降级强度、拉长宽限、关闭防放水锁或删除黑名单等“自我放水”操作。
   - **高摩擦破戒应急逃生**：保留冷静倒计时 + 口令确认（记入破戒档案并扣 15 自律分）与全局兜底快捷键 `Ctrl+Shift+Alt+E`，兼顾强自律与永不误锁。
   - **开机自启 + 专注期 Hosts 娱乐网站屏蔽**：支持一键开启 Win11 开机自启，以及带崩溃/退出自动还原机制的原子 Hosts 屏蔽。
   - **首次启动 3 步配置向导**：双击 `.exe` 即刻确认目标院校、防摸鱼强度与 Gemini API Key（或 1 键使用离线内置引擎开跑）。

---

## 本地运行与 Windows 11 打包

### 环境要求
- Node.js >= 20
- npm >= 10

### 安装依赖
```bash
npm install
# 若 Electron 下载较慢，可附加国内镜像：
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install
```

### 1. 网页预览模式（Vite）
```bash
npm run dev
# 浏览器打开 http://localhost:5173
```

### 2. 桌面应用模式（Electron）
```bash
npm run electron:dev
```

### 3. 打包 Windows 11 可执行文件（`.exe` / `.zip`）
```bash
npm run dist:win
```
打包产物位于 `release/` 目录（免安装绿色便携版 `.exe`、标准 NSIS 安装包 `.exe` 以及免依赖解压即用 `.zip`）。

> Windows 11 双击运行、SmartScreen「仍要运行」、Gemini API Key / 本机 Gemini CLI 配置与高强度防摸鱼使用说明，请参阅 [WINDOWS_GUIDE.md](./WINDOWS_GUIDE.md)。

---

## 架构目录

```text
qinghe-study-os/
├── electron/
│   ├── main.ts            # Electron 主进程：主窗、置顶 HUD、焦点拉回看门狗、开机自启、Hosts 屏蔽与崩溃自动还原
│   ├── preload.ts         # 安全 IPC 桥接（contextIsolation: true）
│   └── monitor.ts         # Windows 11 高频窗口巡检、安全进程拦截与原子 Hosts 屏蔽引擎
├── src/
│   ├── types/index.ts     # 全仓共享 TypeScript 契约（28 考研阶段、KaTeX/阅读题型、破戒档案、DesktopBridgeAPI）
│   ├── data/seedData.ts   # 28 考研（南大生物学）4 课程、16 专题、28 题、5 错题与 2026.12 基线考情
│   ├── services/
│   │   ├── fsrs.ts        # FSRS 记忆遗忘曲线与 60/30/10 周测 / 阶段月考 / Lv.3 锁屏组卷引擎
│   │   ├── planner.ts     # 基础/强化/冲刺动态调权、四类任务自动排期、逾期顺延与考后重排
│   │   ├── aiAgent.ts     # Gemini 2.5 Flash 数学二演草纸批改 / 英语一五档估分 + 离线智能引擎
│   │   ├── storage.ts     # v2_kaoyan28 磁盘持久化 + localStorage 降级 + 档案导入导出
│   │   └── desktopBridge.ts # 桌面端 IPC 与纯浏览器降级适配层
│   ├── store/
│   │   └── useStudyStore.tsx # 全局状态机、专注期防放水锁守卫、破戒日志、定时复盘与 HUD 同步
│   └── components/        # Botanical Precision 学术界面（向导 / 督学台 / 路线图 / 测评中心 / 全屏锁屏 / HUD / 设置）
├── electron-builder.yml   # Windows 11 Portable / NSIS / ZIP 跨平台打包配置
├── scripts/build-win.bat  # Windows 本地一键打包脚本
├── .github/workflows/build-windows.yml # GitHub Actions 自动构建 Win11 安装包
└── WINDOWS_GUIDE.md       # Windows 11 安装与 28 考研高强度防摸鱼手册
```
