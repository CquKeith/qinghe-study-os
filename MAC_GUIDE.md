# 青禾学律 · QingHe StudyOS `v2.1.0`（macOS Apple Silicon 版）使用指南

本指南面向 **Mac（Apple Silicon M1 / M2 / M3 / M4）** 备考同学，覆盖 `v2.1.0` 安装、首次未签名放行、本地学习文件夹资料库、动态最新 Gemini 模型发现与实测验真、可选浏览器标签页防摸鱼权限配置、快捷键速查、本地数据位置与离线构建方法。

---

## 1. 获取与安装（ARM64 原生应用）

在 `release/` 目录提供三种 macOS Apple Silicon 成品，任选其一即可：

1. **标准磁盘镜像（推荐）**：`QingHe-StudyOS-2.1.0-mac-arm64.dmg`
   - 双击挂载后，将 **「青禾学律 QingHe StudyOS.app」** 拖入右侧 `Applications（应用程序）` 文件夹即可完成安装。
2. **免挂载压缩包**：`QingHe-StudyOS-2.1.0-mac-arm64.zip`
   - 双击解压得到 `.app`，直接拖入「应用程序」文件夹。
3. **免打包直启目录**：`release/mac-arm64/青禾学律 QingHe StudyOS.app`
   - 本地开发或验证时可直接双击或命令行启动。

---

## 2. 首次启动未签名应用放行说明

由于个人/开源构建未接入付费 Apple Developer 商业公证，macOS Gatekeeper 在**首次打开**时可能提示「无法验证开发者」或「已损坏，无法打开」。任选以下一种方式放行即可（仅需一次）：

### 方式 A：图形界面右键打开（推荐）
1. 在 **访达 → 应用程序** 中找到 **「青禾学律 QingHe StudyOS」**。
2. **按住 Control 键点击（或双指右键）** → 选择 **「打开」** → 在弹窗中点击 **「仍要打开」**。
3. 若提示被拦截，也可打开 **系统设置 → 隐私与安全性**，向下滚动在「安全性」栏点击 **「仍要打开」**。

### 方式 B：终端一键移除隔离属性（最快）
打开「终端（Terminal）」粘贴并运行：
```bash
xattr -cr "/Applications/青禾学律 QingHe StudyOS.app"
```
若你尚未拖入应用程序文件夹，将引号内路径替换为当前 `.app` 路径即可。

---

## 3. 防摸鱼督学与可选 macOS 隐私权限

青禾学律在 macOS 上通过原生 **AppleScript** 实现轻量级前台窗口监测、浏览器活动标签页识别与专注期防分心干预：

- **默认即可用（无需额外权限）**：全科 28 考研工作台（38 节点 / 156 题 / 269 闪卡 / 56 数二公式 / 32 长难句 / 8 作文模板 / 6 篇全真阅读）、本地 PDF 讲义解析、离线 Web Audio 白噪音自习室、费曼 AI、A4 错题卷打印、Obsidian 导出、深浅双主题与番茄计时均开箱即用。
- **开启系统级防摸鱼推荐授予（可选）**：
  1. **自动化权限（系统设置 → 隐私与安全性 → 自动化）**：首次开启专注计时时，系统会弹窗询问是否允许「青禾学律」控制 `System Events`、`Google Chrome`、`Safari` 或 `Arc`。点选 **「允许」** 后，系统即可精准区分「在 B 站看高数网课（放行）」与「刷娱乐/游戏视频（计数并触发 Lv.3 锁屏）」。
  2. **辅助功能权限（系统设置 → 隐私与安全性 → 辅助功能）**：勾选「青禾学律 QingHe StudyOS」后，可更稳定地执行焦点拉回、隐藏分心窗口与全屏随堂考锁屏护航。
  > 若暂不授权，软件会自动降级为温和窗口提醒模式，不会影响正常学习与刷题。

- **专注期系统级 `/etc/hosts` 娱乐网站屏蔽（可选）**：
  - 写入 `/etc/hosts` 需要管理员权限；若以普通权限运行未获取写权限，系统会自动保持窗口级强自律督学而不报错卡死。
  - 所有屏蔽条目均写入独立的 `# >>> QINGHE_STUDY_OS_BLOCK_START` 标记块，软件**正常退出或下次启动崩溃恢复时会自动清理还原**，绝不残留断网。

---

## 4. macOS 专属快捷键与核心操作

| 快捷键 | 功能 |
| :--- | :--- |
| `⌘ K` | 随时呼出全局跨库速查面板（搜索 38 节点 / 56 数二 KaTeX 公式 / 168 词汇 / 32 长难句 / 快捷命令） |
| `⌘ V` | 在数学二解答题中直接粘贴截图/演草纸照片（如微信截图、iPhone 隔空接力照片）进行 Gemini 步骤分批改 |
| `⌘ + Shift + Option + E` | **系统级全局紧急逃生解锁**（菜单栏托盘亦可点击）：立即解除全屏随堂考锁屏与焦点看门狗，永不误锁 |
| `Space` / `1` `2` `3` `4` / `R` | FSRS 闪卡台：翻面 / 四档间隔评分（重来·困难·良好·简单） / 英文英美音真人朗读 |
| `Esc` | 关闭速查面板、沉浸自习室弹窗或费曼导师窗口 |

> **AI 演草纸批改与最新 Gemini 验真小技巧**：在「督学与设置」中支持自由输入任意最新 Gemini 模型 ID、点击 **「一键拉取最新可用模型」**、选填自定义中转 Base URL，并通过 **「发送实测对话」** 直观确认是否真走外部 Gemini（侧边栏实时显示 `待验证` / `已连通` / `异常 · 走内置`）。若本机已登录官方 `@google/gemini-cli`，也可直接选择 **「本机 Gemini CLI」** 免填 API Key。
>
> **本地学习文件夹联动（Antigravity / Obsidian 友好）**：进入「课程与资料库 → 本地文件夹」即可直接挂载 Mac 本地复习目录（如 `~/Documents/28考研资料`），支持 PDF/MD/TXT 预览、一键 AI 拆解排期、讲义出随堂考、访达定位文件及将复习笔记回写至 `<目录>/青禾同步笔记/`。

---

## 5. 本地数据路径与跨设备无损同步

- **本机数据文件**：
  ```text
  ~/Library/Application Support/qinghe-study-os/qinghe-study-state.json
  ```
- **隐私与升级安全**：所有学习进度、FSRS 复习记录、60 天热力图、自建闪卡、错题本与破戒日志均 100% 存于本机；覆盖安装新版本 `.dmg` 不会丢失数据。
- **与 Windows 11 / 网页版无缝互通**：在「督学与设置」或「学情档案」点击 **「导出 JSON 备份」**，将生成的 `qinghe-study-backup-*.json` 发到另一台设备并导入，即可秒级同步全部复习进度。

---

## 6. 在 macOS Apple Silicon 本地重新打包

```bash
npm install
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run dist:mac
```
打包完成后，将在 `release/` 下生成：
- `QingHe-StudyOS-2.1.0-mac-arm64.dmg`
- `QingHe-StudyOS-2.1.0-mac-arm64.zip`
- `mac-arm64/青禾学律 QingHe StudyOS.app`
