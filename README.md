# 青禾学律 · QingHe StudyOS `v3.2.0`

> 面向 **2028 考研（南京大学生物学 · 数学二 + 英语一 + 南大生物专业课 + 政治）** 打造的 **三端融合（macOS Apple Silicon + Windows 11 x64 + Web / PWA 在线网页版）+ Chrome/Edge 网课伴侣插件 + 独立产品展示页** 高自律防摸鱼督学、南大生物 AI 语音复试模拟考官舱、官方超级内容军火库（5 套懒加载扩展包）、纯离线本地讲义 RAG、3D 数学与分子实验室、四科两天全真模考、FSRS 记忆调度与跨设备免费云同步学习系统。

[![Version](https://img.shields.io/badge/version-3.2.0-1B7F5C?style=flat-square)](./CHANGELOG.md)
[![Showcase](https://img.shields.io/badge/Product-Showcase-1B7F5C?style=flat-square)](https://cqukeith.github.io/qinghe-study-os/landing.html)
[![Live Web](https://img.shields.io/badge/Web%20PWA-Live%20Workbench-15694B?style=flat-square)](https://cqukeith.github.io/qinghe-study-os/)
[![Releases](https://img.shields.io/badge/GitHub-Releases-1F4E5F?style=flat-square)](https://github.com/CquKeith/qinghe-study-os/releases)
[![License](https://img.shields.io/badge/privacy-100%25%20Local--First-2E7D32?style=flat-square)](#本地隐私与跨设备免费云同步)

- **独立开源产品展示页（含 30 秒实机演示视频与特性矩阵）**：[https://cqukeith.github.io/qinghe-study-os/landing.html](https://cqukeith.github.io/qinghe-study-os/landing.html)
- **在线 Web / PWA 工作台（零安装即开即用）**：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- **Win11 / macOS 桌面包 & Chrome/Edge 插件包下载（GitHub Releases）**：[https://github.com/CquKeith/qinghe-study-os/releases](https://github.com/CquKeith/qinghe-study-os/releases)
- **用 Antigravity / AI 助手一起加题库、改代码（v3.2.0 全模块化架构）**：[AGENTS.md](./AGENTS.md) · [CONTRIBUTING_WITH_AI.md](./CONTRIBUTING_WITH_AI.md)
- **诚实验证矩阵 & 题库全量校审报告**：[docs/VERIFICATION_MATRIX.md](./docs/VERIFICATION_MATRIX.md) · [docs/QUESTION_BANK_AUDIT.md](./docs/QUESTION_BANK_AUDIT.md)

---

## v3.2.0 核心功能矩阵

| 模块 | 核心能力 | 网页版 (Web/PWA) | macOS (arm64) | Windows 11 (x64) |
| :--- | :--- | :---: | :---: | :---: |
| **南大生物 AI 语音复试模拟考官舱** | 3 大复试赛道（**3 分钟英文自我介绍与科研追问** / **3 篇 *Nature/Cell* 摘要朗读与机理深挖** / **西南大学农学跨考南大压力面试**）+ 浏览器原生语音 STT/TTS + 真流式追问 + **3 维评分单 & 逐句润色建议**归档 | ✅ | ✅ | ✅ |
| **独立产品展示页 & 模块化二开架构** | 多页构建独立 `landing.html` 植物学展示页（内嵌 30s VP9 宣传片）；5 大核心文件零循环模块化拆分（`services/ai/*`, `store/slices/*`, `settings/tabs/*`, `exam/panels/*`, `curriculum/panels/*`）+ **Vitest 5 单测与 CI Quality Gate** | ✅ | ✅ | ✅ |
| **官方超级内容军火库（5 套懒加载）** | 首屏零膨胀按需装入：**英一 1,200 词（List 1–30 勾选）**、**14 篇全新外刊精读（→ 20 篇 / +60 题）**、**数二 45 道一题多解母题（→ 125 题，交卷展示考场巧解/稳妥通法/命题陷阱）**、**南大生物 500 张深度闪卡**、**14 套实验设计全案（→ 20 套）** | ✅ | ✅ | ✅ |
| **纯离线本地讲义 RAG（BM25 + 引用）** | 零云端、零外部二进制的中英双语 BM25 倒排索引；支持 **`⌘K` / `Ctrl+K` 即时跨讲义搜索**、**费曼 AI 导师联动本地引用溯源胶囊**（`[文件名 · P.X / §章节]`）与资料库内联检索 | ✅ | ✅ | ✅ |
| **Chrome / Edge 网课伴侣插件 (MV3)** | 严格本机 **`127.0.0.1`** 回环 + 32 位随机 Token 配对：B 站/公开课 **1 键截取视频帧 + `?t=N` 时间戳入笔记**，专注期 **免管理员、零 Hosts 修改标签页级专注护航** | — | ✅ (配对桌面端) | ✅ (配对桌面端) |
| **3D 数学二积分 & 南大生物分子实验室** | 5 套 Blender 5.3.0 哑光实验室 `.glb` 模型（DNA 双螺旋 / ATP 合酶 / 线粒体呼吸链 / 蛋白质折叠 / 3D 拟南芥生态缸）+ 3 支 VP9 机理微动画 + **全局 3D/2D 集显省电主开关** | ✅ | ✅ | ✅ |
| **南大生物学代谢通路 & 20 套实验设计舱** | 34 节点 / 40 路径生化代谢网络（8 种经典抑制剂断路模拟 + 12 限速酶挖空默写）+ **6 基础 / 20 全案南大 5 步实验设计训练舱** | ✅ | ✅ | ✅ |
| **考研两天四场 500 分全真模考 & 雷达** | 政治 100 / 英一 100 / 数二 150 / 南大生物 150 全真 3 小时模考 + **500 分南大复试/稳录雷达** + 10 小时最高 ROI 提分诊断 + 内置 HiDPI 演草纸画板 | ✅ | ✅ | ✅ |
| **错题基因图谱 (Mistake DNA) & A4 口袋小册** | 5 维错因聚类 + **15 分钟病灶外科手术卷**；一键导出 **考前 7 天 A4 竖版对折盲测口袋小册**（含离线 KaTeX MathML） | ✅ | ✅ | ✅ |
| **手机扫码局域网传题 & Anki 导入/拼写默写** | 零依赖同 Wi-Fi 纯 ISO 18004 二维码拍照直传纸质题/演草纸；支持 Anki `.apkg` / TSV / CSV 离线导入、**拼写默写 LCS 逐字对比**与**磨耳朵自动连播听背** | ✅ (选图/词表) | ✅ | ✅ |
| **真 SSE 流式多轮费曼 AI & 48 模型自动探通** | Gemini 12 槽位跨代际一键自动探通（`4.x > 3.x > 2.x`）+ 503/429 同代容灾切换 + 多轮苏格拉底流式追问（含诚实引擎归因）与一键转笔记/闪卡 | ✅ (API Key) | ✅ (API / CLI) | ✅ (API / CLI) |
| **零记录正式档隔离 & 7 天本地时间机器** | 首次默认零记录正式档（0 打卡 / 0 错题 / 完整题库与闪卡）；支持演示档一键隔离切换、每日自动滚动快照（保留 7 天）与《3 分钟上手手册》（`?` 键直达） | ✅ | ✅ | ✅ |
| **系统级防摸鱼、多屏深林遮罩与空闲防挂机** | Win11 低功耗常驻前景守护进程、B 站 21 词网课白名单、Lv.3 随堂考全屏锁屏 + 副屏深林绿遮罩、5 分钟挂机自动暂停、桌面悬浮 HUD 与 **`Ctrl+Shift+Alt+E`** 永不锁死逃生 | — | ✅ | ✅ |
| **跨设备免费云同步 & 可选远程督学 Webhook** | 支持 **坚果云 WebDAV** 与 **GitHub 私有 Gist**（自动脱敏密钥）；哥哥远程督学 Webhook 默认关闭（按需开启支持飞书 / 企微 / 钉钉） | ✅ (Gist) | ✅ (WebDAV / Gist) | ✅ (WebDAV / Gist) |

---

## 28 考研内置资源 + 5 大官方超级内容军火库（全量自动化校审）

- **基础内置资源（首屏零延迟即用）**：
  - **38 个核心知识节点**：数学二 12 讲（高等数学 9 讲 + 线性代数 3 讲）、英语一 8 讲、南京大学生物学专业课 10 讲、考研政治 8 讲。
  - **220 道全量校审考研题库（全部 38 节点均 ≥ 4 题）**：数学二 **80 题**、英语一 **58 题**（含 6 篇全长学术阅读）、南大生物学 **46 题**、考研政治 **36 题**，另支持 **JSON / Markdown / CSV 批量补题**。
  - **269 张基础 FSRS 闪卡**（英一 168 词 / 数二 56 公式 / 南大生物 45 术语）+ **56 条数二公式宝典** + **32 句长难句** + **8 篇作文模板** + **5 套 Blender 3D `.glb` 模型** + **3 支 VP9 机理微动画**。
- **v3.1.0 官方超级内容军火库（5 套独立懒加载扩展包，按需一键装入）**：
  1. **英语一 1,200 高频核心词库（30 Lists × 40 词）**：1,200 个严格去重学术词、IPA 音标、熟词僻义、词根联想与外刊例句，支持勾选任意 List 分批入库（与基础合计 **1,368 词**）。
  2. **英语一 14 篇全新外刊精读（+60 题）**：Economist / Nature / Science 学术风格，覆盖农学跨考南大生物与 AI 前沿议题，与基础 6 篇合计 **20 篇**，100% 原文精确高亮定位。
  3. **数学二 45 道一题多解核心母题（→ 125 题）**：全覆盖 12 节点，每题内置「考场巧解 + 稳妥通法 + 命题陷阱」三维精析，全部算式经 Python 独立验算。
  4. **南大生物学 500 张深度术语闪卡（→ 545 张）**：对标王镜岩生化、朱玉贤分子、翟中和细胞与现代组学，零重复去重并含 100 条 KaTeX 生化公式。
  5. **南大生物学 14 套压轴实验设计全案（→ 20 套）**：覆盖 ATAC-seq、scRNA-seq、Cryo-EM、IP-MS、光遗传、FRAP、Split-GFP、脉冲追踪、WGBS、CLIP-seq、RNA Pull-down、遗传上位性、拟南芥浸花转基因与磷酸化蛋白质组学。

---

## 三端获取与 30 秒 Chrome / Edge 网课伴侣安装

### 1. Web / PWA 在线版 & 开源展示页（零安装直达）
- 产品展示页：[https://cqukeith.github.io/qinghe-study-os/landing.html](https://cqukeith.github.io/qinghe-study-os/landing.html)
- 在线工作台：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- 支持 Chrome / Edge 地址栏一键「安装为桌面应用（PWA）」，内置全部题库、南大生物 AI 语音复试舱、5 套懒加载军火库、纯离线本地 RAG、3D 实验室、四科 3 小时模考、离线白噪音、A4 折叠口袋小册与 GitHub 私有 Gist 云同步。
- 自托管部署详见 **[WEB_DEPLOY_GUIDE.md](./WEB_DEPLOY_GUIDE.md)**。

### 2. Windows 11（64 位 · 推荐主力备考机）
- 前往 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases) 下载 `v3.2.0` 产物：
  - `QingHe-StudyOS-3.2.0-win-x64-portable.exe`（绿色便携单文件，拷入 U 盘双击即用）
  - `QingHe-StudyOS-3.2.0-win-x64-nsis.exe`（标准安装器，自动创建桌面与开始菜单快捷方式）
  - `QingHe-StudyOS-3.2.0-win-x64.zip`（免安装解压运行 `QingHe-StudyOS.exe`）
  - `QingHe-StudyOS-browser-extension-v3.2.0.zip`（Chrome / Edge 网课伴侣插件包）
- 完整安装、SmartScreen 放行、30 秒浏览器插件安装、B 站网课白名单、Win11 强自律防线与本地打包详见：**[WINDOWS_GUIDE.md](./WINDOWS_GUIDE.md)**。

### 3. macOS（Apple Silicon M1/M2/M3/M4）
- 前往 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases) 下载 `v3.2.0` 产物：
  - `QingHe-StudyOS-3.2.0-mac-arm64.dmg`（推荐：双击拖入「应用程序」）
  - `QingHe-StudyOS-3.2.0-mac-arm64.zip`（免挂载解压即用）
  - `QingHe-StudyOS-browser-extension-v3.2.0.zip`（Chrome / Edge 网课伴侣插件包）
- 首次未签名放行（右键打开 / `xattr -cr`）与权限配置详见：**[MAC_GUIDE.md](./MAC_GUIDE.md)**。

### 4. 30 秒安装 Chrome / Edge 网课伴侣插件（免商店、零 Hosts 修改）
1. 下载并解压 `QingHe-StudyOS-browser-extension-v3.2.0.zip`（或直接使用仓库内的 `browser-extension/` 目录）。
2. 在 Chrome 打开 `chrome://extensions/`（或 Edge 打开 `edge://extensions/`），开启右上角 **「开发者模式」**，点击 **「加载已解压的扩展程序」** 并选中 `browser-extension/` 文件夹。
3. 启动青禾学律桌面端 → 进入 **「督学与设置 → 资料与云同步 → Chrome / Edge 网课伴侣插件」**，复制本机地址（默认 `http://127.0.0.1:47821`）与 32 位随机 Token 粘贴进浏览器工具栏的 **「青禾伴侣」** 弹窗即可配对。

---

## 用 Antigravity / AI 编程助手协作开发

本仓库内置了完整的 AI 协作基础设施，方便同学和贡献者使用 **Antigravity / Gemini CLI / Codex** 零门槛扩充真题、扩展本地资料或定制学科模块：

- **[AGENTS.md](./AGENTS.md)**：面向 AI 代理的架构地图、核心 TypeScript 契约、KaTeX `$...$` vs `.latex` 铁律、浅色/深林双主题 CSS Token 规范、Electron IPC 与 `127.0.0.1` 回环安全红线。
- **[CONTRIBUTING_WITH_AI.md](./CONTRIBUTING_WITH_AI.md)**：中文实战手册，包含克隆启动、提示词模板、本地验收命令与自动发版流程。

### 本地开发与全链路验证命令
```bash
# 1. 克隆并安装依赖（国内可附加 Electron 镜像加速）
git clone https://github.com/CquKeith/qinghe-study-os.git
cd qinghe-study-os
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install

# 2. 网页开发预览（http://localhost:5173）或桌面端联调
npm run dev
npm run electron:dev

# 3. 全量 TypeScript 类型校验、Vitest 单元测试、构建三端产物与全套自动化验收（P0 + v2.7–v3.1 + 全量题库与 5 套军火库校审）
npm run typecheck && npm run test:unit && npm run test:p0 && npm run test:v27 && npm run test:v28 && npm run test:v29 && npm run test:v30 && npm run test:v31 && npm run audit:bank
npm run build && npm run build:electron && npm run build:web

# 4. 打包 macOS Apple Silicon (.dmg / .zip) 或 Windows 11 x64 (.exe / .zip)（默认 --publish never）
npm run dist:mac
npm run dist:win
```

### 自动发版与质量门禁流水线（GitHub Actions）
- `.github/workflows/ci-quality.yml`：每次推送或 PR 至主分支自动在 `ubuntu-latest`（Node 24）运行 `typecheck`、`test:unit`、`test:p0`、`audit:bank` 与 `build:web`。
- `.github/workflows/deploy-web.yml`：推送主分支自动部署最新 Web / PWA 工作台与 `landing.html` 展示页至 GitHub Pages。
- `.github/workflows/build-windows.yml`：推送或 PR 时在 `windows-latest` 执行 Windows 11 打包校验（`--publish never`）。
- `.github/workflows/release-all.yml`：推送 `v*.*.*` 标签（或手动触发）并行构建 Windows 11 + macOS 桌面包，并在 `publish-release` 阶段自动打包 `QingHe-StudyOS-browser-extension-${TAG}.zip`、生成 `SHA256SUMS.txt` 并发布至 GitHub Releases。

---

## 本地隐私与跨设备免费云同步

- **100% 本地优先（Local-First）**：所有学习进度、FSRS 曲线、闪卡、错题本、四科模考报告、已装军火库记录、离线 RAG 切片索引与破戒档案默认仅存于本机：
  - **macOS**：`~/Library/Application Support/qinghe-study-os/qinghe-study-state.json`（含最近 7 天自动滚动备份 `backups/`）
  - **Windows 11**：`%APPDATA%\qinghe-study-os\qinghe-study-state.json`（含最近 7 天自动滚动备份 `backups\`）
  - **Web / PWA**：浏览器本地 `localStorage`（`qinghe_study_os_state_v4_kaoyan28` + `qh_local_rag_index_v1`）
- **哥哥远程督学 Webhook 默认关闭**：`webhookConfig.enabled` 默认严格为 `false`，未主动开启前绝不发送任何外部通知。
- **三种跨设备同步方案**：坚果云 WebDAV（桌面端免费直连）、GitHub 私有 Gist（桌面 + Web 互通，上传自动脱敏密钥）、离线 JSON 备份一键导入导出。

---

## 版本演进（Git Release Timeline）

- **`v1.0.0` – `v2.5.0`（2026-12-25 ~ 12-26）**：完成 28 考研基础体系、KaTeX 公式、双端 Electron 防摸鱼监控与 Lv.3 锁屏、B 站 21 词网课白名单、本地学习文件夹、动态 Gemini 验真、3 小时模考、磨耳朵听背、坚果云/Gist 云同步、GitHub Releases 在线检查更新与 `AGENTS.md` 开源协作体系。
- **`v2.6.0`（2026-12-26）**：P0 零记录正式新档 vs 演示档隔离与 v3→v4 无损迁移、多模态 OCR 诚实披露、CI 打包修复与诚实验证矩阵、全量 220 题校审补强及 JSON/MD/CSV 批量补题。
- **`v2.7.0`（2026-12-26）**：Win11 低功耗常驻前景守护进程、多屏深林锁屏遮罩、5 分钟空闲防挂机自动暂停、7 天滚动本地时间机器、真 SSE 流式多轮费曼 AI、内置 HiDPI 数字演草纸画板、首页「极简开工」单任务聚焦模式与 5 标签设置中心。
- **`v2.8.0`（2026-12-26）**：P0 Gemini 12 槽位跨代际自动探通与 48 模型搜索、交互式《3 分钟上手手册》（`?` 热键）、零依赖同 Wi-Fi 手机扫码传题/传演草纸桥接、Anki `.apkg` / 词表离线导入与闪卡拼写默写模式、错题基因图谱（Mistake DNA）与 15 分钟病灶外科手术卷。
- **`v2.9.0`（2026-12-26）**：南大生物学交互式代谢通路模拟器（34 节点 / 8 微扰 / 12 限速酶挖空）与实验设计 5 步训练舱、考研两天四场 500 分全真模考与 10h ROI 雷达、青禾植物标本温室（拟南芥/水稻 6 阶段成长）与考前 7 天 A4 对折口袋小册。
- **`v3.0.0`（2026-12-26）**：数学二 3D 积分实验室、南大生物 3D 分子解剖台（5 套 Blender 5.3.0 哑光实验室 `.glb` 模型）、3D 青禾生态缸、知识树内嵌 3 支 VP9 机理微动画、全局 3D/2D 集显省电主开关与 `vendor-three` 懒加载分包隔离。
- **`v3.1.0`（2026-12-26）**：官方超级内容军火库 5 套独立懒加载扩展包（英一 1,200 词 30 Lists 勾选、20 篇外刊精读、数二 125 道一题多解母题、南大生物 500 张深度闪卡、20 套实验设计全案）、纯离线中英双语 BM25 本地讲义 RAG（`⌘K` 搜索 + 费曼导师引用溯源），以及基于严格 `127.0.0.1` 回环桥接的 Chrome / Edge Manifest V3 网课伴侣插件（B 站时间戳截图入笔记 + 免管理员专注护航）。
- **`v3.2.0`（2026-12-26）**：五大核心巨型文件零循环模块化重构（`aiAgent` / `useStudyStore` / `SettingsView` / `ExamCenterView` / `CurriculumView` 主文件精简 85%–99%）、南京大学生命科学学院 AI 语音复试模拟考官舱（3 大赛道 + 语音 STT/TTS + 流式追问 + 3 维评分单与逐句润色归档）、独立多页植物学开源产品展示页（`landing.html`，内嵌 30 秒 VP9 宣传片）、答题流交卷后 `multiSolution` 三栏展示，以及 Vitest 5 单元测试套组与 GitHub Actions CI Quality Gate。
