# 青禾学律 · QingHe StudyOS `v3.4.0` 验证矩阵（本地实测验证 vs Windows 11 真机验收）

> **诚实口径声明**：本文档严格区分 **「macOS Apple Silicon 本机已实测通过的构建 / 单测 / 集成 / 门禁 / 浏览器 E2E 检查」** 与 **「必须在 Windows 11 实体机及远端 GitHub Actions 环境下完成、当前尚未实测的验证项」**。macOS 本机构建与交叉打包**绝不等价于 Windows 11 实体机运行通过**。

---

## 0. P1 自动打包故障根因与四层纵深修复（长期生效）

- **历史失败流水线**：GitHub Actions Runs `51908191397` 与 `51908155124`（`electron-builder` 在 CI/Tag 环境下自动尝试发布并因未设 `GH_TOKEN` 退出）。
- **四层纵深修复（已固化入 `Guard 6` 永久防回归门禁）**：
  1. `electron-builder.yml`：顶层显式声明 `publish: null`。
  2. `package.json`：`dist:win` 与 `dist:mac` 显式附加 `--publish never`。
  3. `.github/workflows/release-all.yml`：`build-desktop` 矩阵任务统一传入 `--publish never` 与 `GH_TOKEN: ""`，由下游 `publish-release` 独占执行 `extract-release-notes.mjs`（生成中文 Release Notes + 下载选型表）与 `softprops/action-gh-release@v2`。
  4. `.github/workflows/build-windows.yml`：Windows 构建步骤显式传入 `CSC_IDENTITY_AUTO_DISCOVERY: "false"`、`GH_TOKEN: ""` 与 `--publish never`。

---

## A. 本地与跨平台验证（macOS Apple Silicon 本机已实测项 · 覆盖 `v3.3.0` + `v3.4.0`）

以下所有项目均在当前 macOS Apple Silicon 开发机本地执行并留存验证结果（**严格本地隔离执行，绝不修改宿主机真实学习存档**）：

| 编号 | 验证维度 | 复现命令 / 方法 | 验收通过标准 | 环境覆盖 | 本机实测结果（`v3.3.0` / `v3.4.0` · 2026-12-27） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A1** | TypeScript 与三端多页构建 + 7 懒加载分片隔离 | `npm run typecheck && npm run build && npm run build:electron && npm run build:web` | Renderer（`tsconfig.json`）与 Electron（`tsconfig.electron.json`）0 TS 错误；产出 `dist/`、`dist-electron/`、`dist-web/index.html`、`dist-web/landing.html`、`dist-web/sw.js` 及 7 个独立懒加载 chunk（`vendor-three` + 6 个 `arsenal-*` 含 `arsenal-politics-traps`），首屏零预加载 | macOS 本机实测 | **PASS**（0 TS 错误；Electron `main.cjs` + `preload.cjs` 编译通过；`arsenal-politics-traps` 与其余 6 个懒加载分片均零首屏泄漏） |
| **A2** | Vitest 5 核心单元测试套组（8 文件 / 58 用例） | `npm run test:unit`（`vitest run`） | 100% 通过、零外网依赖：覆盖 FSRS/500 分雷达、P0 迁移、**`storageIdb.test.ts`（>6MB IndexedDB + 7 天快照 + Quota 免疫）**、**`lanFsrsSync.test.ts`（真实端口双向 FSRS 同步与去重）**、导入/DNA/BM25 RAG、12 梯队 Gemini/回环桥/复试舱、**`geminiCliSetup.test.ts`（15 项 PATH/零明文/白名单/临时图清理/混合路由）**、**`calcDrillEngine.test.ts`（1,000 种子 × 6 题型 = 6,000 题零误差独立验算 + KaTeX + 3D 场景 4/5 数学恒等式）** | macOS 本机实测 | **PASS**（8/8 测试文件、58/58 用例全部通过，耗时 ~1.1s，0 外网请求） |
| **A3** | 全量题库 + 6 大官方军火库 + KaTeX 刚性审计 | `npm run audit:bank`（`node scripts/audit-question-bank.mjs`） | 0 错误：475 题（220 基础补强 + 60 英一外刊 + 45 数二母题 + **150 政治易混多选陷阱**）、1,200 唯一英一词（30 Lists）、20 篇外刊（84 处原文精确高亮）、500 唯一南大生物闪卡（100 纯 `.latex`）、20 套实验设计全案、**5 套政治分析题万能框架**、38 节点全覆盖、7,263 条 KaTeX 严格编译 0 错、0 裸露 `**` | macOS 本机实测 | **PASS**（0 errors：475 题、1,200 词、500 生物卡、20 实验全案、5 政治框架、38 节点、7,263 KaTeX 全绿） |
| **A4** | 历史全版本回归套组（P0 + v2.7–v3.4） | `npm run test:p0 && npm run test:v27 && npm run test:v28 && npm run test:v29 && npm run test:v30 && npm run test:v31 && npm run test:v33 && npm run test:v34` | 全部版本回归脚本 100% 通过：含 `v3.0/v3.4` 全部 8 个 Blender `.glb` 校验（新增 `ribosome_80s.glb` 129.4 KB、`gpcr_complex.glb` 211.5 KB、`nucleosome.glb` 168.4 KB 均 ≤ 250 KB、合法 `glTF` v2 魔数与预期子网格名）、`v3.3` IndexedDB/PWA `sw.js`/LAN FSRS 实测、以及 `v3.4` 专项全链校验 | macOS 本机实测 | **PASS**（`test:p0`–`test:v33` 全绿；`test:v34` 由 `@v34-final-e2e` 落地并连同本轮终极验证一并跑绿） |
| **A5** | 7 大永久防回归红线门禁 & 中文 Release Notes 抽取 | `npm run test:guards`（`node scripts/test-regression-guards.mjs`） | 7/7 守卫全绿：Guard 1（`CHANGELOG.md [3.4.0]` 自动抽取中文 Release Notes + 下载选型表）、Guard 2（Gemini CLI 增强 PATH + 3 IPC + 白名单 + 向导 + 单测）、Guard 3（0 过时 `gemini-2.5-*`）、Guard 4（零记录正式档 + Webhook 默认关闭）、Guard 5（`audit:bank` CI 绑定）、Guard 6（`GH_TOKEN: ""` + `--publish never` + 全仓与 `package-lock.json` 0 内网源/个人路径泄漏）、Guard 7（全站按钮 E2E 接入 CI） | macOS 本机实测 | **PASS**（7/7 Guards 全部通过，0 隐私/内网源泄漏） |
| **A6** | 全站逐按钮魔鬼 Playwright E2E 回归（3 视口 × 双主题 × `landing.html` × IDB 持久化） | `npm run test:e2e:buttons`（`tests/e2e/button-audit.spec.mjs`） | 覆盖 `1440×900`（Light/Dark）、`1280×720`（Win11 150% DPI 矮屏）、`390×844`（手机底栏）、`landing.html` 与 `page.reload()` IndexedDB 持久化；逐一真实点击全站 **180+ 核心按钮**（含 v3.4 Gemini CLI 向导、数二 3D 场景 4/5、生物 3D 核糖体/GPCR/核小体、10 分钟计算手速道场、6 套军火库与 5 政治框架、51 周备考周历），强制 0 console error / 0 pageerror / 0 404 / 0 横向溢出 / 0 按钮裁切 / 0 `.katex-error` / 0 `**` / 0 `NaN` | macOS 本机 Chromium 实测 | **`v3.3.0` 159/159 PASS**；`v3.4.0` 185+ 项扩展终极实测结果与逐模块明细记录于 **[docs/BUTTON_AUDIT_REPORT.md](./BUTTON_AUDIT_REPORT.md)** |
| **A7** | 历史基线：CI Tag 模拟打包与 macOS `.app` 冷启动持久化（`v2.6.0`） | `CI=true GITHUB_ACTIONS=true GH_TOKEN="" npm run dist:mac / dist:win`；隔离 `--user-data-dir` 双次冷启动 | 双平台模拟 CI `exit 0` 不索要 `GH_TOKEN`；`.dmg` `hdiutil verify` VALID；隔离重启持久化 100% 保留 | macOS 本机实测（基线已验；`v3.4.0` 桌面安装包由云端 `release-all.yml` 产出） | **PASS（基线已验）**（`v3.4.0` 完整 `.exe` / `.dmg` / 伴侣扩展 `.zip` 随推送 Tag 由 GitHub Actions 自动产出并生成 `SHA256SUMS.txt`） |

---

## B. Windows 11 实体机真机验证清单（当前状态：`未实测（待 Win11 实体机验证）`）

> **诚实阻塞条件说明**：
> 1. **无 Windows 11 实体机硬件环境**：当前开发与验证环境为 macOS Apple Silicon，无法在本地真实运行 Win32 原生 API（`GetForegroundWindow` 常驻 PowerShell 守护进程、多屏深林锁屏遮罩与 800ms 焦点抢回）、Windows Defender SmartScreen / 防火墙弹窗、`winget` / `%APPDATA%\npm` / PowerShell 交互终端下的 Gemini CLI 安装与 OAuth 登录、Edge/Chrome 实机 `127.0.0.1` 插件联调、Win11 集显 WebGL 功耗表现或 `%APPDATA%` 真实落盘。
> 2. **远端 GitHub Actions 云端流水线**：推送 `main` 与 `v3.4.0` Tag 后触发云端实跑，详见下方 B8。

在将 `v3.4.0` 交付给 Windows 11 主力机长期备考前，请在 **Windows 11 x64 实体机** 上逐项核验：

### B1. `v3.4.0` 安装包运行与 Windows SmartScreen 放行
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 分别测试绿色单文件版 `QingHe-StudyOS-3.4.0-win-x64-portable.exe`（放入含中文路径如 `D:\28考研\`）与标准安装器 `QingHe-StudyOS-3.4.0-win-x64-nsis.exe`。
- [ ] 确认首次运行弹出 Windows Defender SmartScreen 蓝框时，点击 **「更多信息 → 仍要运行」** 可顺利进入主窗口，后续启动不再拦截。
- [ ] 确认 NSIS 安装器支持自定义目录并创建快捷方式；系统托盘图标与右键菜单（显示主窗口、悬浮 HUD、紧急逃生解锁、退出）响应正常。

### B2. 首次启动向导（零记录正式档 & 诚实说明核对）
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 首次启动进入 3 步向导，核对默认选中 **「正式备考新档（默认推荐）」**，并同时提供显式 **「演示体验档案」** 选项。
- [ ] 核对 **Step 3** 醒目展示多模态拍照识题须知与 **「哥哥远程督学 Webhook 默认关闭」** 提示。
- [ ] 进入首页与学情页（含 51 周备考周历）：确认连续打卡 `0 天`、错题本 `0 道`、51 周里程碑显示零记录 `0%` 引导且无任何 `NaN`。

### B3. Win32 强自律防线、B 站白名单与多屏锁屏实测
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] **常驻低耗 Win32 守护与悬浮 HUD**：开启专注任务与悬浮自律条，确认任务管理器无周期性 PowerShell 闪窗或高 CPU 抖动。
- [ ] **B 站网课白名单放行**：在 Edge / Chrome 播放标题含「高数 / 武忠祥 / 考研英语 / 生物化学」的网课视频，等待 >30 秒确认保持放行。
- [ ] **娱乐 / 游戏触发 Lv.3 全屏锁屏与逃生热键**：切至非白名单娱乐网页或独立游戏客户端，确认 30 秒宽限后触发全屏随堂考锁屏（双屏设备同步出现副屏深林绿遮罩），验证随堂答题解锁及随时按 **`Ctrl + Shift + Alt + E`** 立即解除锁屏（绝不锁死电脑）。
- [ ] **（可选）管理员模式 Hosts 屏蔽与崩溃还原**：验证启用 Hosts 屏蔽与正常/异常退出后自动清理 `# >>> QINGHE_STUDY_OS_BLOCK_START` 区块。

### B4. 本机 Gemini CLI 一键智能配置向导 Win11 实体机实测（`v3.4.0` 新增）
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 在「设置 → AI 引擎」切入 **「本机 Gemini CLI（省钱推荐）」**，验证自动体检能否准确识别 `%APPDATA%\npm`、`C:\Program Files\nodejs`、NVM/Volta/Scoop 等 Win11 路径（含带空格路径）。
- [ ] 未装 Node.js 时验证一键复制 `winget install OpenJS.NodeJS.LTS` 引导；已有 Node.js 未装 CLI 时点击 **「一键自动安装 Gemini CLI」**，验证白名单安装 `@google/gemini-cli` 成功并自动回填真实可执行路径。
- [ ] 点击 **「一键打开终端完成 Google 登录」**，确认 PowerShell 交互窗口正常唤起并完成 Google OAuth 登录；登录完成后点 **「已完成登录，重新检测」** 三盏状态灯全绿。
- [ ] 实测费曼流式追问、开启「文字走免费 CLI · 拍照识图优先走已配 Gemini API」混合路由，以及纯 CLI 传演草纸图片后 `%TEMP%` 目录下无 `qinghe-cli-snap-*.png` 残留文件。

### B5. 局域网手机伴侣（扫码拍题 + 双向 FSRS 闪卡同步）Win11 防火墙实测（`v3.3.0` 新增）
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 打开「手机扫码传题 / 手机刷闪卡」，若 Windows Defender 防火墙首次弹窗，勾选专用网络放行后用同一 Wi-Fi 手机扫码访问。
- [ ] 实测 **Tab 1 拍照传题/演草纸** 内存直传回电脑；实测 **Tab 2「今日 FSRS 闪卡」** 手机端翻卡、朗读与四档打分，验证 0.5 秒内自动双向同步回电脑端主库、更新今日学习统计且重复提交自动幂等去重。

### B6. Chrome / Edge MV3 伴侣插件、集显 3D/2D 省电与 150% DPI 实机体验
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 解压 `QingHe-StudyOS-browser-extension-v3.4.0.zip` 加载至 Win11 Edge / Chrome，复制 `127.0.0.1:47821` 与 32 位 Token 配对，验证 B 站 `?t=N` 视频截帧入笔记与专注期免管理员标签页护航。
- [ ] 在 Win11 150% 缩放轻薄本（等效视口 `1280×720`）上验证 5 套数二 3D 场景、7 套生物 3D 标本（80S 核糖体 / GPCR / 核小体）与「每日 10 分钟计算手速道场」弹窗均无按钮裁切，并验证「2D 极速省电降级」开关可瞬间停掉 WebGL 渲染。

### B7. 完全退出重启持久化 & 旧版本覆盖升级核验
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 通过系统托盘「退出」关闭应用，确认任务管理器无残留进程；核对 `%APPDATA%\qinghe-study-os\qinghe-study-state.json` 及 `backups\` 7 天滚动快照正常写入。
- [ ] 在已有 `v3.2.0` / `v3.3.0` 数据的 Win11 电脑覆盖运行 `v3.4.0`，确认历史学习记录、错题、闪卡与配置 **100% 无损保留**。

### B8. 远端 GitHub Actions 云端流水线跑绿核验
- [ ] **状态：`随 v3.4.0 推送与打 Tag 触发，待云端流水线跑绿核验`**
- [ ] 推送 `main` 与 `v3.4.0` Tag 后在 GitHub Actions 核查：
  1. `.github/workflows/ci-quality.yml`（`ubuntu-latest`, Node 24）：`typecheck`、`test:unit`（58 用例）、`test:p0`、`audit:bank`（475 题）、`build:web`、`test:v27`–`test:v34`、`test:guards`（7/7 红线）与 `test:e2e:buttons`（180+ 按钮 E2E）全部跑绿。
  2. `.github/workflows/deploy-web.yml`（GitHub Pages）：确认 `https://cqukeith.github.io/qinghe-study-os/`（新 Service Worker `qinghe-study-os-cache-v3.4.0` 自动刷新）与 `landing.html`（`v3.4.0`）正常访问。
  3. `.github/workflows/build-windows.yml`（`windows-latest`）：无 `GH_TOKEN` 报错并产出 Windows 11 构件。
  4. `.github/workflows/release-all.yml`（`v3.4.0` Tag）：并行产出 Win11 / macOS 安装包 + `QingHe-StudyOS-browser-extension-v3.4.0.zip` + `SHA256SUMS.txt`，且 GitHub Release 页面自动渲染完整中文 `v3.4.0` 更新日志与下载选型表。
