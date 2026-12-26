# 青禾学律 · QingHe StudyOS `v2.6.0`（macOS Apple Silicon 版）使用指南

本指南面向 **Mac（Apple Silicon M1 / M2 / M3 / M4）** 备考同学，覆盖 `v2.6.0` 获取安装、首次未签名放行、零记录正式备考新档与演示档安全切换、拍照识题多模态须知、全量校审题库与批量补题（JSON / Markdown / CSV）、GitHub Releases 在线检查更新、3 小时全真模拟考场、闪卡磨耳朵连播、跨设备免费云同步、默认关闭的哥哥远程督学 Webhook、B站网课白名单与可选 macOS 权限、快捷键速查及本机打包方法。

- **官方下载页（GitHub Releases）**：[https://github.com/CquKeith/qinghe-study-os/releases](https://github.com/CquKeith/qinghe-study-os/releases)
- **在线 Web / PWA 版（免安装即开即用）**：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- **开源仓库 & AI 协作指南**：[https://github.com/CquKeith/qinghe-study-os](https://github.com/CquKeith/qinghe-study-os) · [CONTRIBUTING_WITH_AI.md](./CONTRIBUTING_WITH_AI.md)
- **诚实验证矩阵 & 题库全量校审报告**：[docs/VERIFICATION_MATRIX.md](./docs/VERIFICATION_MATRIX.md) · [docs/QUESTION_BANK_AUDIT.md](./docs/QUESTION_BANK_AUDIT.md)

---

## 1. 获取与安装（ARM64 原生应用）

前往 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases)（或本地打包 `release/` 目录）获取以下任一 `v2.6.0` 产物：

1. **标准磁盘镜像（推荐）**：`QingHe-StudyOS-2.6.0-mac-arm64.dmg`
   - 双击挂载后，将 **「青禾学律 QingHe StudyOS.app」** 拖入右侧 `Applications（应用程序）` 文件夹即可完成安装。
2. **免挂载压缩包**：`QingHe-StudyOS-2.6.0-mac-arm64.zip`
   - 双击解压得到 `.app`，直接拖入「应用程序」文件夹。

> **在线检查更新与 v3→v4 无损覆盖升级**
> 软件每次启动会在后台静默核对一次 GitHub Releases（不阻塞离线使用）；有新版本时侧边栏左下角将亮起 **`新版 vX.Y.Z`** 提示，点击即可前往 **「督学与设置 → 版本与在线检查更新」** 一键下载最新 `.dmg`。新版本直接覆盖「应用程序」中的旧 `.app` 时采用严格无损迁移，**100% 保留原有真实进度、笔记、错题与配置**，并自动合并新版官方补强题库。

---

## 2. 首次启动未签名应用放行说明

由于开源个人构建未接入付费 Apple Developer 商业公证，macOS Gatekeeper 在**首次打开**时可能提示「无法验证开发者」或「已损坏，无法打开」。任选以下一种方式放行即可（仅需一次）：

### 方式 A：图形界面右键打开（推荐）
1. 在 **访达 → 应用程序** 中找到 **「青禾学律 QingHe StudyOS」**。
2. **按住 Control 键点击（或双指右键）** → 选择 **「打开」** → 在弹窗中点击 **「仍要打开」**。
3. 若提示被拦截，也可前往 **系统设置 → 隐私与安全性**，在「安全性」栏点击 **「仍要打开」**。

### 方式 B：终端一键移除隔离属性（最快）
打开「终端（Terminal）」粘贴并运行：
```bash
xattr -cr "/Applications/青禾学律 QingHe StudyOS.app"
```

---

## 3. `v2.6.0` 核心学习、真实档案与督学特性

- **正式零记录新档 vs 演示体验档案隔离（P0）**：首次打开默认进入零记录 **「正式备考新档」**（0 天打卡、0 错题、无模拟分数，完整保留四科考纲与全量题库/闪卡）；如需体验满数据图表可在首次向导或设置页手动载入 **「演示体验档案」**，切换前自动备份真实进度，随时一键恢复正式存档。
- **全量题库校审 & 可持续批量补题中心（JSON / Markdown / CSV）**：所有内置题库经自动化 KaTeX 与人工校审并针对考纲盲区补强（详见 **[docs/QUESTION_BANK_AUDIT.md](./docs/QUESTION_BANK_AUDIT.md)**）；测评中心新增 **「题库管理与批量补题」**，支持实时 KaTeX 校验预览、自动去重、按套卷标签开练及导出分享，方便用 Antigravity 持续批量导入真题包。
- **多模态拍照识题诚实说明 & Webhook 默认关闭**：纸质错题 `⌘V` 拍照 OCR 与数学演草纸批改需在设置页配置**支持多模态视觉的外部模型**（如 Gemini API）；未配置时走内置离线引擎，界面会醒目标注 **「离线规则兜底（未进行真实图片 OCR）」**。哥哥远程督学 Webhook 默认处于**关闭状态**，不会私自发送任何外部消息。
- **3 小时考研全真模拟考场 + 南大生物学分数线对照**：测评中心内置数学二（150 分 / 180 分钟）与英语一（100 分 / 180 分钟）全屏全真模拟考，交卷即出分题型得分率、南大复试线差距分析与 Top-3 提分考点。
- **闪卡「磨耳朵自动连播听背模式」**：支持 `0.8x` / `1.0x` / `1.2x` 倍速与循环听背（读词 2 遍 → 自动翻面 → 读中文释义与熟词僻义 → 顺滑切卡），解放双手刷完每日词表。
- **跨设备免费云同步（坚果云 WebDAV / GitHub 私有 Gist）**：在 Mac、Win11 宿舍机与 Web 在线版间一键上传/恢复学习快照，上传自动剥离本地密码与 API Key。
- **每日学习契约 & FSRS 遗忘抢救**：结合早读背词契约、晚间复盘契约与 FSRS 遗忘临界 macOS 原生通知，一键「3 分钟抢救」；可选开启哥哥远程督学 Webhook（飞书 / 企业微信 / 钉钉 / 自定义 JSON）。
- **阅读划词即查建卡 & 大 PDF 分章勾选 & 本地学习文件夹资料库**：支持最大 120 页 PDF 讲义按章勾选拆解；英语阅读划选单词一键加闪卡；直挂 Mac 本地备考目录（如 `~/Documents/28考研资料`），与 **Antigravity / Obsidian** 双向共用原文件。

---

## 4. 防摸鱼督学、B站网课白名单与可选 macOS 权限

青禾学律在 macOS 上通过原生 **AppleScript** 实现轻量级前台窗口监测、浏览器活动标签页识别与专注期防分心干预：

- **默认开箱即用（无需额外权限）**：全科 28 考研工作台（38 节点 / 220 道校审题库 / 269 闪卡 / 56 数二公式 / 32 长难句 / 8 作文模板 / 6 篇全真阅读）、批量补题、3 小时模考、本地 PDF 解析、离线白噪音自习室、费曼 AI、A4 错题卷打印与双主题均可直接使用。
- **开启系统级防摸鱼与 B站网课白名单推荐授予（可选）**：
  1. **自动化权限（系统设置 → 隐私与安全性 → 自动化）**：允许「青禾学律」读取 `System Events` 与 `Google Chrome` / `Safari` / `Arc` 活动标签页后，内置 **21 词考研网课标题白名单** 即可精准区分「在 B 站看高数/英语网课（放行）」与「刷娱乐视频（计数并触发 Lv.3 锁屏）」，同时始终强制拦截 Steam 等独立游戏客户端。
  2. **辅助功能权限（系统设置 → 隐私与安全性 → 辅助功能）**：勾选「青禾学律 QingHe StudyOS」后，可更稳定地执行焦点拉回、隐藏分心窗口与全屏随堂考锁屏护航。
  > 若暂不授权，软件会自动降级为温和窗口提醒模式，不影响正常学习与刷题。
- **专注期系统级 `/etc/hosts` 娱乐网站屏蔽（可选）**：所有屏蔽条目均写入 `# >>> QINGHE_STUDY_OS_BLOCK_START` 独立标记块，软件**正常退出或下次启动崩溃恢复时会自动清理还原**，绝不残留断网。

---

## 5. macOS 专属快捷键与核心操作

| 快捷键 | 功能 |
| :--- | :--- |
| `⌘ K` | 随时呼出全局跨库速查面板（38 节点 / 56 数二 KaTeX 公式 / 168 词汇 / 32 长难句 / 快捷命令） |
| `⌘ V` | 在数学二主观题粘贴演草纸截图批改，或在错题本粘贴纸质题照片一键 OCR + 出变式题 |
| `⌘ + Shift + Option + E` | **系统级全局紧急逃生解锁**（菜单栏托盘亦可点击）：立即解除全屏随堂考锁屏与焦点看门狗，永不误锁 |
| `Space` / `1` `2` `3` `4` / `R` | FSRS 闪卡台：翻面 / 四档评分（重来·困难·良好·简单） / 英文英美音朗读 |
| `Esc` | 关闭速查面板、沉浸自习室弹窗或费曼导师窗口 |

---

## 6. 本地数据路径、跨端同步与本机打包

- **本机数据文件**：
  ```text
  ~/Library/Application Support/qinghe-study-os/qinghe-study-state.json
  ```
- **跨设备无损同步**：可在「督学与设置」中配置 **坚果云 WebDAV** 或 **GitHub 私有 Gist** 一键双向同步，或随时导出 `qinghe-study-backup-*.json` 与 Windows 11 / Web 在线版互通。
- **在 macOS Apple Silicon 本地重新打包**：
  ```bash
  ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
  ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
  npm install && npm run dist:mac
  ```
  成品将输出至 `release/`（`QingHe-StudyOS-2.6.0-mac-arm64.dmg` 与 `QingHe-StudyOS-2.6.0-mac-arm64.zip`）；`electron-builder.yml` 与打包脚本已默认配置 `publish: null` + `--publish never`，在 CI 或 Tag 环境下也能干净产出不索要 `GH_TOKEN`。完整本机验证项与 Win11 待实测清单见 **[docs/VERIFICATION_MATRIX.md](./docs/VERIFICATION_MATRIX.md)**。
