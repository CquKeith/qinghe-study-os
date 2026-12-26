# 青禾学律 · QingHe StudyOS `v2.6.0`（Windows 11 x64 强自律版）使用与打包指南

本指南专为 **Windows 11 + 2028 考研（目标：南京大学生物学，主攻考研数学二 + 考研英语一，分阶段推进南大生物专业课与政治）** 备考同学编写，覆盖 `v2.6.0` 零记录正式备考新档、老版本无损升级、全量校审题库与批量补题（JSON / Markdown / CSV）、拍照识题多模态须知、GitHub Releases 在线检查更新、3 小时全真模拟考场、闪卡磨耳朵连播、跨设备免费云同步、默认关闭的哥哥远程督学 Webhook、B站网课白名单、本地学习文件夹资料库、Win11 强自律四重防线以及用 Antigravity 一起改代码。

- **官方下载页（GitHub Releases）**：[https://github.com/CquKeith/qinghe-study-os/releases](https://github.com/CquKeith/qinghe-study-os/releases)
- **在线 Web / PWA 版（手机/平板/临时电脑零安装即用）**：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- **开源仓库 & AI 协作指南**：[https://github.com/CquKeith/qinghe-study-os](https://github.com/CquKeith/qinghe-study-os) · [CONTRIBUTING_WITH_AI.md](./CONTRIBUTING_WITH_AI.md)
- **诚实验证矩阵 & 题库全量校审报告**：[docs/VERIFICATION_MATRIX.md](./docs/VERIFICATION_MATRIX.md) · [docs/QUESTION_BANK_AUDIT.md](./docs/QUESTION_BANK_AUDIT.md)

---

## 1. Windows 11 直接双击运行（零环境配置）

从 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases)（或本地打包 `release/` 目录）下载任意一种 **`v2.6.0`** Windows 11（64 位）成品即可使用：

1. **绿色便携单文件版（推荐直接拷到桌面、学习盘或 U 盘）**：`QingHe-StudyOS-2.6.0-win-x64-portable.exe`
   - 免安装，放到任意英文或中文路径（如 `D:\28Kaoyan\`）**直接双击即可运行**。
2. **标准安装版（推荐长期备考主力机）**：`QingHe-StudyOS-2.6.0-win-x64-nsis.exe`
   - 双击后可自定义安装目录，自动在桌面与开始菜单创建 **「青禾学律 28考研」** 快捷方式。
3. **零依赖免安装压缩包（兜底方案）**：`QingHe-StudyOS-2.6.0-win-x64.zip`
   - 若学校/机房电脑拦截安装器，右键「全部解压缩」后进入文件夹，直接双击 **`QingHe-StudyOS.exe`** 即可启动。

> **关于 Windows 11 实机验证状态（诚实说明）**
> 本次 `v2.6.0` 本地构建与跨平台打包验证在 macOS 上完成，Windows 11 实体机运行与 SmartScreen/Win32 强自律流程清单详见 **[docs/VERIFICATION_MATRIX.md](./docs/VERIFICATION_MATRIX.md)**（请在新机首次安装时按清单逐项确认）。

> **关于 Windows 11 SmartScreen 蓝色提示框**
> 首次双击未购买商业代码签名的开源应用时，Windows Defender 会弹出「Windows 已保护你的电脑」。
> 点击弹窗左下角 **「更多信息」→「仍要运行」** 即可正常打开（后续启动不会再拦截）。

> **本地数据持久化、v3→v4 无损升级与在线检查更新**
> - 所有 28 考研进度、FSRS 曲线、269+ 闪卡、60 天热力图、错题本、3 小时模考报告、自定义导入题库与配置均原子保存在本机：`%APPDATA%\qinghe-study-os\qinghe-study-state.json`。
> - 从旧版 `v2.5.0`（v3 存档）升级至 `v2.6.0`（v4 存档）时，系统采用**严格无损迁移**：100% 保留你已有的真实打卡、错题、笔记、掌握度与 AI 配置，并自动追加合并新版官方补强题库。
> - 每次启动时软件会在后台静默核对一次 GitHub Releases（不阻塞离线复习）；当发布更高版本时，侧边栏左下角会亮起 **`新版 vX.Y.Z`** 提示，点击直达 **「督学与设置 → 版本与在线检查更新」** 一键下载最新 `.exe`。

---

## 2. `v2.6.0` 核心升级与深度备考亮点

- **正式备考零记录新档 vs 演示体验档案严格分离（P0 真实备考体验）**：
  - 全新安装默认开启 **「正式备考新档」**：连续打卡 `0 天`、错题 `0 道`、无伪造的 `102.5` 模拟成绩或历史热力图，同时完整保留四科 38 节点、220 道全量校审题库（数二 80 / 英一 58 / 南大生物 46 / 政治 36）、269 张闪卡与公式/长难句/作文资料。
  - 若想快速体验满数据图表，可在首次向导或「督学与设置」中主动切换 **「演示体验档案」**；切换前系统会自动备份本地正式进度，顶部醒目提示条与设置页支持随时 **「恢复切换前的正式学习存档」** 或一键重置零记录新档（默认保留 AI Key 与云同步配置）。
- **全量题库深度校审 + 批量补题中心（JSON / Markdown / CSV）**：
  - 内置题库全量经过自动化与人工逐题核验并补强高分盲区（详查 **[docs/QUESTION_BANK_AUDIT.md](./docs/QUESTION_BANK_AUDIT.md)**）。
  - 在 **「测评与错题 → 题库管理与批量补题」** 支持一键导入 `.json` / `.md` / `.csv` 题包（实时 KaTeX 公式校验 + 自动去重 + 按套卷标签一键开练），后续 357 天备考随时让 **Antigravity** 按 `AGENTS.md` 格式生成 660/880/历年真题/南大专业课真题包直接导入，零门槛持续扩充题库。
- **3 小时考研全真模拟考场（「测评与错题 → 全真模拟考场」）**：
  - 严格还原考研实战时间表：**数学二 150 分（180 分钟 · 08:30–11:30）** 与 **英语一 100 分（180 分钟 · 14:00–17:00）**，支持数学主观题 `Ctrl+V` 演草纸批改与英语阅读分屏划词加卡。
  - 交卷即时生成 **南京大学生物学目标分数线对照诊断**（英语一 `55+ / 稳线 72+`、数学二 `90+ / 稳线 115+`、总分 `340+ / 稳线 375+`）与 Top-3 高 ROI 提分考点。
- **闪卡「磨耳朵自动连播听背模式」（「闪卡背词」）**：
  - 支持 `0.8x` / `1.0x` / `1.2x` 倍速与循环播放，自动按「英/美音读词 2 遍 → 停顿 → 自动翻面 → 中文朗读释义与熟词僻义 → 顺滑切卡」解放双手听背，数学公式卡与生物术语卡同样适用。
- **跨设备免费云同步（「督学与设置 → 跨设备免费云同步」）**：
  - 内置 **坚果云 WebDAV（免费版，Win11/Mac 原生直连无跨域限制）** 与 **GitHub 私有 Gist（桌面端与 Web 在线版互通）**；上传快照前自动剥离本地敏感密码与 API Key，宿舍电脑、实验室与浏览器无缝接力。
- **哥哥远程督学 Webhook（默认关闭）& 每日学习契约（「今日督学」&「督学与设置」）**：
  - **隐私默认关闭**：`webhookConfig.enabled` 默认处于**关闭状态**，未主动填写并启用前绝不会发送任何外部通知。
  - 按需开启后支持 **飞书 / 企业微信 / 钉钉 / 自定义 JSON** 机器人，桌面端原生发送无 CORS 限制：触发紧急破戒立即实时告警、每晚 `22:30` 自动发学习战报、`22:00` 未打卡催学提醒。
  - 首页内置 **早读背词契约**、**晚间复盘随堂考契约** 与 **FSRS 记忆临界预警**（保持率低于阈值触发 Windows 原生桌面通知，一键「3 分钟抢救」）。
- **纸质书错题拍照 OCR（需多模态模型）+ 英语阅读划词建卡 + 大 PDF 分章拆解**：
  - **多模态能力诚实说明**：在错题本按 `Ctrl+V` 粘贴纸质题截图 OCR 入库或上传数学演草纸批改时，**必须配置支持多模态视觉能力的外部模型**（如 Gemini API 或支持视觉的 OpenAI 兼容模型）；若仅使用内置离线引擎，系统不会伪造识图，会明确标注 **「离线规则兜底（未进行真实图片 OCR）」**。
  - 6 篇英语一全真阅读支持双击/划选单词即时查词并一键收入 FSRS 闪卡库；
  - 本地 PDF 解析上限扩展至 **120 页 / 160,000 字**，支持按目录勾选章节送入 AI 拆解或随堂考出题。
- **本地学习文件夹资料库 & 动态最新 Gemini 验真**：
  - 挂载本机目录（如 `D:\28考研资料\`），与 **Obsidian / Antigravity** 共用原文件，支持 PDF/MD/TXT 预览、AI 拆解排期、讲义一键出随堂考及笔记回写至 `<目录>\青禾同步笔记\`。
  - 支持一键拉取最新可用 Gemini 模型、自由填模型 ID、自定义中转 Base URL 与实测对话验真（侧边栏诚实展示 `待验证 / 已连通 / 异常`）。

---

## 3. 首次启动 3 步初始化向导 & AI 配置

1. **Step 1 · 选择初始档案模式与锁定目标**：默认选中 **「正式备考新档（默认推荐）」**（零学习记录干净起步、完整保留内置题库与闪卡；也可按需选用演示体验档案），确认初试倒计时（默认 `2027-12-18` · 南京大学生物学）与当前阶段（基础 / 强化 / 冲刺）。
2. **Step 2 · 设定预算与强自律规则**：默认每日 `240 分钟`、**Lv.3 随堂考锁屏（30 秒严管）**、B 站网课白名单与专注期「防反悔锁」。
3. **Step 3 · 配置 AI 督学大脑（含多模态与 Webhook 说明）**：
   - **拍照识题与演草纸批改须知**：纸质错题拍照 OCR 与手写演草纸批改依赖**支持多模态视觉的外部模型**（推荐 Gemini API）。暂不配置时，刷题、闪卡、锁屏、本地 PDF 解析与批量补题均可离线正常运行，但图片识题仅走离线规则兜底。
   - **Gemini API（推荐）**：在 [Google AI Studio](https://aistudio.google.com/apikey) 申请 Key（可选填中转 Base URL），点击 **「一键拉取最新可用模型」** 并发送 **「实测对话验证」**，确认绿灯连通后即可畅用数学二演草纸 `Ctrl+V` 步骤分批改与纸质错题真实视觉 OCR。
   - **本机 Gemini CLI / OpenAI 兼容接口 / 内置离线引擎**：可随时热切换；向导底部亦明确提示 **哥哥远程督学 Webhook 默认处于关闭状态**，绝不私自发外部消息。

---

## 4. Windows 11 强自律四重防线与 B 站网课白名单

开启专注计时后，桌面主进程以 **3 秒轻量轮询** 原生 Win32 `GetForegroundWindow` 识别前台进程与窗口标题（纯用户态 API，零驱动依赖）：

| 防线 | 机制说明 |
| :--- | :--- |
| **1. B站 / 网课学习标题白名单（21 词内置）** | 浏览器或 B 站桌面端标题命中「高数 / 线代 / 武忠祥 / 汤家凤 / 张宇 / 唐迟 / 田静 / 生物化学 / 南京大学 / 肖秀荣 / 网课」等关键词时自动放行；未命中的娱乐分区仍按黑名单计分。**独立游戏客户端（Steam / WeGame / LOL / Valorant / 原神等）无论标题如何一律强制拦截。** |
| **2. Lv.3 随堂考全屏锁屏（默认 30s）** | 分心累计达 **30 秒**立即触发全屏置顶锁屏并启动 **800ms 焦点抢回看门狗**，必须完成随堂题且正确率达标（默认 ≥ 80%）才能解锁。 |
| **3. 强专注物理打断 & 防反悔锁** | 自动最小化分心窗口并拉回青禾学律，严格保护 `Explorer` / 系统进程 / 浏览器与笔记软件不被误杀；专注期自动锁定「降低监督等级 / 删减黑名单」等放水操作。 |
| **4. 系统级 Hosts 屏蔽 & 开机自启** | 可一键开启 Windows 开机自启；右键选择 **「以管理员身份运行」** 可启用系统级 Hosts 域名屏蔽（标记块 `# >>> QINGHE_STUDY_OS_BLOCK_START`）。正常退出、强杀或断电重启后均**自动清理还原 hosts**，绝不弄坏系统网络。 |

> **桌面悬浮自律条 (HUD)**：随时在侧边栏底部或托盘右键开启置顶半透明 HUD，跟随浅色/护眼深林双主题，可拖至屏幕任意角落。

---

## 5. 高摩擦紧急逃生与全局快捷键速查（绝不锁死电脑）

1. **锁屏内高摩擦应急逃生**：点击锁屏底部 **「申请紧急逃生」**，走完 **30 秒冷静倒计时** 并输入确认口令即可解锁（记入破戒记录、扣 15 分，若已配置 Webhook 则实时推送哥哥告警）。
2. **系统级全局应急快捷键**：任何情况下按 **`Ctrl + Shift + Alt + E`**（或托盘右键点击「紧急逃生解锁」），主进程立即解除全屏与焦点看门狗，确保电脑永不卡死。

| 快捷键 | 功能 |
| :--- | :--- |
| `Ctrl + K` | 打开全局跨库速查面板（38 节点 / 56 公式 / 168 词汇 / 32 长难句 / 快捷指令） |
| `Ctrl + V` | 在数学二主观题粘贴演草纸批改，或在错题本粘贴纸质题截图一键 OCR + 出变式题 |
| `Ctrl + Shift + Alt + E` | 系统级全局应急逃生解锁（解除全屏锁屏与焦点看门狗） |
| `Space` / `1` `2` `3` `4` / `R` | 闪卡台：翻卡 / FSRS 四档评分 / 英文发音 |

---

## 6. Windows 11 本机与云端重新打包

### 方式 1：Windows 11 本机一键打包
安装 [Node.js 20+](https://nodejs.org/) 后直接双击 `scripts\build-win.bat`，或在 PowerShell 运行：
```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
npm install
npm run dist:win
```
成品输出在 `release\` 目录（`portable.exe` / `nsis.exe` / `.zip`）。

### 方式 2：GitHub Actions 全自动发版（`v2.6.0` 已修复 `GH_TOKEN` 自动发布报错）
`electron-builder.yml`（`publish: null`）、`package.json`（`--publish never`）与 `.github/workflows/{build-windows,release-all}.yml` 均已关闭 `electron-builder` 内置发布动作，构建阶段不再索要 `GH_TOKEN`。推送版本标签（如 `git tag v2.6.0 && git push origin v2.6.0`）或在仓库 Actions 页手动触发 **Release Desktop Deliverables**（`.github/workflows/release-all.yml`），云端将并行构建 Windows 11 与 macOS 成品，并由独立 `publish-release` 步骤通过 `GITHUB_TOKEN` 自动汇总挂载至 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases)。
