# 青禾学律 · QingHe StudyOS `v3.4.0`

> 面向 **2028 考研（南京大学生物学 · 数学二 + 英语一 + 南大生物专业课 + 政治）** 打造的 **三端融合（macOS Apple Silicon + Windows 11 x64 + 离线可安装 Web / PWA）+ Chrome/Edge 网课伴侣插件 + 独立产品展示页** 高自律防摸鱼督学、本机 Gemini CLI 一键智能配置（省钱推荐）、6 大懒加载超级军火库（475 精编题 + 1,200 词 + 545+ 生物闪卡）、5 套数二 3D 线代/微积分实验室、7 套 Blender 生物 3D 标本、数学二每日 10 分钟计算手速道场、357 天 · 51 周备考里程碑周历、局域网手机双向刷 FSRS 闪卡、纯离线本地讲义 RAG 与南大生物 AI 语音复试模拟考官舱学习系统。

[![Version](https://img.shields.io/badge/version-3.4.0-1B7F5C?style=flat-square)](./CHANGELOG.md)
[![Showcase](https://img.shields.io/badge/Product-Showcase-1B7F5C?style=flat-square)](https://cqukeith.github.io/qinghe-study-os/landing.html)
[![Live Web](https://img.shields.io/badge/Web%20PWA-Offline%20Ready-15694B?style=flat-square)](https://cqukeith.github.io/qinghe-study-os/)
[![Releases](https://img.shields.io/badge/GitHub-Releases-1F4E5F?style=flat-square)](https://github.com/CquKeith/qinghe-study-os/releases)
[![Privacy](https://img.shields.io/badge/privacy-100%25%20Local--First-2E7D32?style=flat-square)](#本地隐私与跨设备免费云同步)

- **独立开源产品展示页（含 30 秒实机演示视频与全景规格）**：[https://cqukeith.github.io/qinghe-study-os/landing.html](https://cqukeith.github.io/qinghe-study-os/landing.html)
- **在线 Web / PWA 工作台（IndexedDB 大容量 + 离线可用）**：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- **Win11 / macOS 桌面包 & Chrome/Edge 插件包下载（GitHub Releases）**：[https://github.com/CquKeith/qinghe-study-os/releases](https://github.com/CquKeith/qinghe-study-os/releases)
- **用 Antigravity / AI 助手协作二开与 7 大防回归门禁**：[AGENTS.md](./AGENTS.md) · [CONTRIBUTING_WITH_AI.md](./CONTRIBUTING_WITH_AI.md)
- **质量与诚实核验报告**：[docs/BUTTON_AUDIT_REPORT.md](./docs/BUTTON_AUDIT_REPORT.md) · [docs/QUESTION_BANK_AUDIT.md](./docs/QUESTION_BANK_AUDIT.md) · [docs/VERIFICATION_MATRIX.md](./docs/VERIFICATION_MATRIX.md)

---

## v3.4.0 核心功能矩阵

| 模块 | 核心能力 | 网页版 (Web/PWA) | macOS (arm64) | Windows 11 (x64) |
| :--- | :--- | :---: | :---: | :---: |
| **本机 Gemini CLI 一键智能配置（省钱推荐）** | 桌面端自动补全 macOS / Win11 环境变量防丢 PATH，**3 盏状态灯一键体检 → 白名单安装 `@google/gemini-cli` → 唤起终端 Google 账号免费登录**（免 Key 零账单），支持「文字走免费 CLI · 拍照识图优先走 Gemini API」混合路由与演草纸临时图 `finally` 清理 | 引导下载桌面端 | ✅ | ✅ |
| **5 套数二 3D 实验室 & 7 套 Blender 生物标本** | 数学二 5 大实时 Three.js 场景（马鞍面 / 极坐标二重积分 / 旋转体 + **线代 3D 矩阵变换与特征向量** + **多元全微分切平面与梯度方向导数**）；7 套 Blender 5.3.0 生物哑光标本（新增 **80S 核糖体 / GPCR 七次跨膜受体 / 核小体**，单包 ≤ 212 KB）+ 3D 生态缸 + **2D 集显省电主开关** | ✅ | ✅ | ✅ |
| **数学二每日 10 分钟计算手速道场** | 覆盖极限 / 求导 / 积分 / 行列式 / 2×2 伴随求逆 / 特征值 6 大基本功（19 种子模板），**1,000 组随机种子（6,000 题）零误差独立验算**；内置 10 分钟倒计时、连击 Combo、折叠演草纸画板、KaTeX 逐步解析与一键「加入错题本」 | ✅ | ✅ | ✅ |
| **官方超级内容军火库（6 套懒加载 · 475 题）** | 首屏零膨胀按需装入：英一 **1,200 词**（List 1–30 勾选）、**20 篇外刊精读**、数二 **125 道一题多解母题**、南大生物 **545+ 深度闪卡**、**20 套实验设计全案**，以及 `v3.4.0` 新增第 6 套 **「考研政治 150 易混多选陷阱库 + 5 大分析题万能框架」** | ✅ | ✅ | ✅ |
| **357 天 · 51 周备考里程碑周历** | 自动将当前日期至 28 考研初试拆分为 **基础 W1–W18 / 强化 W19–W34 / 真题 W35–W45 / 冲刺 W46–W51** 四阶段 51 周，对照真实专注时长与已掌握节点动态评估「超前 / 正常 / 滞后」，点击任意周查看四科里程碑与偏差建议 | ✅ | ✅ | ✅ |
| **原生 IndexedDB、离线 PWA & 手机底栏导航** | Web 端原生 IndexedDB 大容量引擎彻底根治 5MB 溢出并保留 **Web 端 7 天滚动快照**；Service Worker（`qinghe-study-os-cache-v3.4.0`）缓存应用壳与 KaTeX 字体实现断网可用；`< 768px` 自动启用手机 6 路由底部导航栏 | ✅ | ✅ (原生文件) | ✅ (原生文件) |
| **局域网手机伴侣：扫码传题 + 双向刷 FSRS 闪卡** | 零依赖 ISO 18004 二维码同 Wi-Fi 直连：Tab 1 秒传纸质错题/手写演草纸；Tab 2 **「今日 FSRS 闪卡」**支持手机触控翻卡、朗读与四档评分，0.5 秒自动双向同步回电脑主库（`reviewId` 幂等去重） | ✅ (本地选图) | ✅ | ✅ |
| **南大生物 AI 语音复试模拟考官舱** | 3 大南大复试剧本（英文自我介绍与科研追问 / 3 篇 *Nature/Cell* 摘要朗读深挖 / 农学跨考压力面）+ 语音 STT/TTS 双模 + 真流式追问 + **3 维评分单 & 逐句润色归档** | ✅ | ✅ | ✅ |
| **南大生物代谢通路 & 四科 500 分全真模考** | 34 节点 / 40 路径生化代谢网络（8 抑制剂断路 + 12 限速酶挖空）+ 两天四场 3 小时全真模考（政治 / 英一 / 数二 / 南大生物）+ 500 分录线雷达 + 错题基因 15 分钟手术卷 + A4 对折口袋小册 | ✅ | ✅ | ✅ |
| **纯离线本地讲义 RAG & Chrome/Edge 伴侣插件** | 零云端中英双语 BM25 倒排索引（`⌘K`/`Ctrl+K` 跨讲义搜索 + 费曼引用溯源）；严格 `127.0.0.1` 回环 MV3 插件支持 B 站 `?t=N` 截帧入笔记与免管理员标签页护航 | ✅ (RAG) | ✅ | ✅ |
| **系统级防摸鱼、多屏深林遮罩与逃生热键** | Win11 低功耗常驻前景守护进程、B 站 21 词网课白名单、Lv.3 随堂考全屏锁屏 + 副屏深林绿遮罩、5 分钟挂机自动暂停、桌面悬浮 HUD 与 **`Ctrl+Shift+Alt+E`** 永不锁死逃生 | — | ✅ | ✅ |
| **全站 180+ 按钮魔鬼自测 & 7 大永久防回归门禁** | Playwright 逐按钮真实点击 E2E（覆盖 `1440×900` 双主题、`1280×720` Win11 矮屏、`390×844` 手机与 `landing.html`）、58 项 Vitest 单测、7 大永久防回归红线与中文 Release Notes 自动化 | ✅ (CI 全量守卫) | ✅ | ✅ |

---

## 28 考研内置资源 + 6 大官方超级内容军火库（全量自动化校审）

- **基础内置资源（首屏零延迟即用）**：
  - **38 个核心知识节点**：数学二 12 讲（高等数学 9 讲 + 线性代数 3 讲）、英语一 8 讲、南京大学生物学专业课 10 讲、考研政治 8 讲。
  - **220 道基础+补强题库（全部 38 节点均 ≥ 4 题）**：数学二 **80 题**、英语一 **58 题**（含 6 篇全长学术阅读）、南大生物学 **46 题**、考研政治 **36 题**，另支持 **JSON / Markdown / CSV 批量补题**。
  - **269 张基础 FSRS 闪卡**（英一 168 词 / 数二 56 公式 / 南大生物 45 术语）+ **56 条数二公式宝典** + **32 句长难句** + **8 篇作文模板** + **8 套 Blender 3D `.glb` 模型（7 生物标本 + 1 生态缸）** + **3 支 VP9 机理微动画**。
- **官方超级内容军火库（6 套独立懒加载扩展包，按需一键装入，总题库达 475 精编题）**：
  1. **英语一 1,200 高频核心词库（30 Lists × 40 词）**：1,200 个严格去重学术词、IPA 音标、701 词熟词僻义、词根联想与外刊例句，支持勾选任意 List 分批入库（与基础合计 **1,368 词**）。
  2. **英语一 14 篇全新外刊精读（+60 题）**：Economist / Nature / Science 风格，与基础 6 篇合计 **20 篇**，84 处原文精确子串高亮定位。
  3. **数学二 45 道一题多解核心母题（→ 125 题）**：全覆盖 12 节点，每题内置「考场巧解 + 稳妥通法 + 命题陷阱」三维精析，交卷后三栏呈现。
  4. **南大生物学 500 张深度术语闪卡（→ 545 张）**：对标王镜岩生化、朱玉贤分子、翟中和细胞与现代组学，零重复去重并含 100 条纯 `.latex` 生化公式。
  5. **南大生物学 14 套压轴实验设计全案（→ 20 套）**：覆盖 ATAC-seq、scRNA-seq、Cryo-EM、IP-MS、光遗传、FRAP、Split-GFP、脉冲追踪、WGBS、CLIP-seq、RNA Pull-down、遗传上位性、拟南芥浸花转基因与磷酸化蛋白质组学。
  6. **考研政治 150 道易混多选陷阱库 + 5 大分析题万能框架（`v3.4.0` 新增）**：150 道严格去重全多选（马原 35 / 新思想 45 / 史纲 35 / 思修 20 / 时政 15），逐题附【陷阱剖析】，并内置第 34–38 题 5 大分析题审题三步法、采分句模板与一键复制文案。

---

## 三端获取与 30 秒上手指南

### 1. Web / PWA 在线版 & 开源展示页（零安装 · 断网可用）
- 产品展示页：[https://cqukeith.github.io/qinghe-study-os/landing.html](https://cqukeith.github.io/qinghe-study-os/landing.html)
- 在线工作台：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- 原生 IndexedDB 大容量引擎 + Service Worker 离线缓存，支持 Chrome / Edge 地址栏一键「安装为桌面/手机 PWA」，内置全部 6 大懒加载军火库、5+7 套 3D 实验室、10 分钟计算道场、51 周备考周历、纯离线本地 RAG、四科模考与 AI 复试模拟舱。
- 自托管部署详见 **[WEB_DEPLOY_GUIDE.md](./WEB_DEPLOY_GUIDE.md)**。

### 2. Windows 11（64 位 · 推荐主力备考机）
- 前往 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases) 下载 `v3.4.0` 产物：
  - `QingHe-StudyOS-3.4.0-win-x64-portable.exe`（绿色便携单文件，拷入 U 盘双击即用，升级不丢记录）
  - `QingHe-StudyOS-3.4.0-win-x64-nsis.exe`（标准安装器，自动创建桌面与开始菜单快捷方式）
  - `QingHe-StudyOS-3.4.0-win-x64.zip`（免安装解压运行 `QingHe-StudyOS.exe`）
  - `QingHe-StudyOS-browser-extension-v3.4.0.zip`（Chrome / Edge 网课伴侣插件包）
- 安装后在 **「督学与设置 → AI 引擎」** 优先选择 **「本机 Gemini CLI（省钱推荐）」**，按 3 步状态灯即可一键自动安装并完成 Google 账号免费登录；完整 Win11 指南详见 **[WINDOWS_GUIDE.md](./WINDOWS_GUIDE.md)**。

### 3. macOS（Apple Silicon M1/M2/M3/M4）
- 前往 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases) 下载 `v3.4.0` 产物：
  - `QingHe-StudyOS-3.4.0-mac-arm64.dmg`（推荐：双击拖入「应用程序」）
  - `QingHe-StudyOS-3.4.0-mac-arm64.zip`（免挂载解压即用）
  - `QingHe-StudyOS-browser-extension-v3.4.0.zip`（Chrome / Edge 网课伴侣插件包）
- 首次未签名放行（右键打开 / `xattr -cr`）与权限配置详见 **[MAC_GUIDE.md](./MAC_GUIDE.md)**。

### 4. 30 秒安装 Chrome / Edge 网课伴侣插件（免商店、零 Hosts 修改）
1. 下载并解压 `QingHe-StudyOS-browser-extension-v3.4.0.zip`（或直接使用仓库内的 `browser-extension/` 目录）。
2. 在 Chrome 打开 `chrome://extensions/`（或 Edge 打开 `edge://extensions/`），开启 **「开发者模式」**，点击 **「加载已解压的扩展程序」** 并选中 `browser-extension/` 文件夹。
3. 启动青禾学律桌面端 → 进入 **「督学与设置 → 资料与云同步 → Chrome / Edge 网课伴侣插件」**，复制本机地址（默认 `http://127.0.0.1:47821`）与 32 位随机 Token 粘贴进浏览器工具栏的 **「青禾伴侣」** 弹窗即可配对。

---

## 用 Antigravity / AI 编程助手协作开发

本仓库内置完整的 AI 工程协作规范与 7 大永久防回归自动化门禁：

- **[AGENTS.md](./AGENTS.md)**：全仓模块化目录地图、核心 TypeScript 契约、KaTeX 双铁律、浅色/深林双主题与响应式红线、Electron 10 项安全边界，以及「历史问题 → 永久防回归门禁（7 大红线）」完整映射表。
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

# 3. 全量 TypeScript、58 项 Vitest 单测、475 题与 6 大军火库审计、三端构建、v2.7–v3.4 回归与 7 大红线门禁
npm run typecheck && npm run test:unit && npm run test:p0 && npm run audit:bank
npm run build && npm run build:electron && npm run build:web
npm run test:v27 && npm run test:v28 && npm run test:v29 && npm run test:v30 && npm run test:v31 && npm run test:v33 && npm run test:v34
npm run test:guards && npm run test:e2e:buttons

# 4. 打包 macOS Apple Silicon (.dmg / .zip) 或 Windows 11 x64 (.exe / .zip)（默认 --publish never）
npm run dist:mac
npm run dist:win
```

### 自动发版与质量门禁流水线（GitHub Actions）
- `.github/workflows/ci-quality.yml`：推送或 PR 自动在 `ubuntu-latest`（Node 24）运行 `typecheck`、`test:unit`、`test:p0`、`audit:bank`、`build:web`、`test:v27`–`test:v34`、`test:guards` 以及全站逐按钮 Playwright E2E（`test:e2e:buttons`）。
- `.github/workflows/deploy-web.yml`：推送主分支自动部署最新 Web / PWA 工作台（含 `sw.js`）与 `landing.html` 展示页至 GitHub Pages。
- `.github/workflows/build-windows.yml`：推送或 PR 时在 `windows-latest` 执行 Windows 11 打包校验（`--publish never`、`GH_TOKEN: ""`）。
- `.github/workflows/release-all.yml`：推送 `v*.*.*` 标签并行构建 Windows 11 + macOS 桌面包，由 `scripts/extract-release-notes.mjs` 自动提取中文更新日志与安装包选型表，打包 `QingHe-StudyOS-browser-extension-${TAG}.zip` 与 `SHA256SUMS.txt` 并发布至 GitHub Releases。

---

## 本地隐私与跨设备免费云同步

- **100% 本地优先（Local-First）**：所有学习进度、FSRS 曲线、闪卡、错题本、四科模考报告、已装军火库记录、离线 RAG 切片索引与破戒档案默认仅存于本机：
  - **macOS**：`~/Library/Application Support/qinghe-study-os/qinghe-study-state.json`（含最近 7 天自动滚动备份 `backups/`）
  - **Windows 11**：`%APPDATA%\qinghe-study-os\qinghe-study-state.json`（含最近 7 天自动滚动备份 `backups\`）
  - **Web / PWA**：浏览器原生 IndexedDB（`qinghe_study_os_idb_v1`，含主存档与 Web 端 7 天滚动快照，支持 >6MB 零溢出）+ Service Worker 离线缓存（`qinghe-study-os-cache-v3.4.0`）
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
- **`v3.1.0`（2026-12-26）**：官方超级内容军火库 5 套独立懒加载扩展包（英一 1,200 词、20 篇外刊精读、数二 125 道一题多解母题、南大生物 500 张深度闪卡、20 套实验设计全案）、纯离线中英双语 BM25 本地讲义 RAG，以及严格 `127.0.0.1` 回环 Chrome / Edge Manifest V3 网课伴侣插件。
- **`v3.2.0`（2026-12-26）**：五大核心巨型文件零循环模块化重构、南京大学生命科学学院 AI 语音复试模拟考官舱、独立多页植物学开源产品展示页（`landing.html`）、答题交卷 `multiSolution` 三栏展示与 Vitest 5 + CI Quality Gate。
- **`v3.3.0`（2026-12-27）**：原生 IndexedDB 大容量引擎与 Web 端 7 天滚动快照、真正可离线安装 PWA（`sw.js` + 手机端 6 路由底栏）、局域网手机伴侣双向 FSRS 闪卡同步、Win11 `1280×720` 与手机 `390×844` 全站响应式大扫雷、深林 WCAG-AA 对比度升级、全站 156+ 按钮 Playwright 魔鬼回归套件、7 大永久防回归门禁与中文 Release Notes 自动化。
- **`v3.4.0`（2026-12-27）**：本机 Gemini CLI 全平台防丢 PATH + 3 步一键智能配置向导（省钱推荐）与混合识图路由、数学二 3D 实验室扩容至 5 大场景（线代矩阵变换/特征向量 + 多元全微分切平面/梯度方向导数）、Blender 新增 3 套南大生物 3D 标本（80S 核糖体 / GPCR / 核小体，全系 7 套）、数学二每日 10 分钟计算手速道场（1,000 种子零误差验算）、第 6 套懒加载军火库「考研政治 150 易混多选陷阱库 + 5 大分析题万能框架」（全库 475 精编题）、357 天 · 51 周备考里程碑周历，以及全站 180+ 真实按钮终极魔鬼验收。
