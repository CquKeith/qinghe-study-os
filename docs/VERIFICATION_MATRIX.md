# 青禾学律 · QingHe StudyOS `v2.6.0` 验证矩阵（本地构建验证 vs Windows 11 真机验收）

> **诚实口径声明**：本文档严格区分 **「macOS 本机可复现与已验证的构建/逻辑/打包检查」** 与 **「必须在 Windows 11 实体机及远端 GitHub Actions 环境下完成、当前尚未实测的验证项」**。跨平台 `electron-builder` 在 macOS 上产出的 Windows `.exe` 仅能验证打包流程、PE32+ 文件头与 `app.asar` 内容完整性，**绝不等价于 Windows 11 真机运行通过**。

---

## 0. P1 自动打包故障根因与四层修复记录

- **历史失败流水线**：GitHub Actions Runs `51908191397`（`Build Windows 11 Deliverable`）与 `51908155124`（`Release Desktop Deliverables`）
- **根因定位**：`electron-builder` 在检测到 `CI=true` / `GITHUB_ACTIONS=true` / Tag 引用环境（`GITHUB_REF=refs/tags/v*`）时，即使命令未显式要求发布，也会在完成 `.exe` / `.dmg` 打包后自动触发 GitHub Release 发布流程，并在未设置 `GH_TOKEN` 时以如下错误退出：
  ```text
  GitHub Personal Access Token is not set, neither programmatically, nor using env "GH_TOKEN"
  ```
- **四层纵深修复（`v2.6.0` 本地已完成）**：
  1. `electron-builder.yml`：顶层显式声明 `publish: null`，从配置源头关闭 `electron-builder` 内置发布行为。
  2. `package.json`：`dist:win` 与 `dist:mac` 显式附加 `--publish never`，避免本地或任意 CI 调用时误触发自动发布。
  3. `.github/workflows/release-all.yml`：`build-desktop` 矩阵任务统一传入 `--publish never` 与 `GH_TOKEN: ""`，仅负责编译与 `actions/upload-artifact@v4` 上传产物；由下游 `publish-release` 任务独占执行 `softprops/action-gh-release@v2`（使用 `secrets.GITHUB_TOKEN`），并对 `sha256sum` 增加 `shopt -s nullglob` 与空列表防错守卫。
  4. `.github/workflows/build-windows.yml`：Windows 构建步骤显式传入 `CSC_IDENTITY_AUTO_DISCOVERY: "false"`、`GH_TOKEN: ""` 与 `--publish never`，保证 `windows-latest` 仅打包并上传构件。

---

## A. 本地与跨平台构建验证（macOS Apple Silicon 本机已实测项）

以下所有项目均已在当前 macOS Apple Silicon 开发机本地执行并由 `qa-e2e-verifier` 留存实测证据（**严格本地执行，绝不推送远端、绝不修改宿主机真实学习存档**）：

| 编号 | 验证维度 | 复现命令 / 方法 | 验收通过标准 | 环境覆盖说明 | 本机实测结果（2026-12-26） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A1** | TypeScript 与四端编译 | `npm run typecheck && npm run build && npm run build:electron && npm run build:web` | 0 TypeScript 错误、0 打包错误；`dist/`、`dist-electron/`、`dist-web/` 全部生成 | macOS 本机实测 | **PASS**（4 项目标全部 0 TypeScript / 构建错误） |
| **A2** | P0 正式档/演示档隔离与 v3→v4 无损迁移 | `npm run test:p0`（`node scripts/test-p0-migration.mjs`） | 100% 通过：全新正式档零假记录 + 完整资料库、`webhookConfig.enabled === false`；演示档显式隔离；v3 老用户真实进度/自定义课/错题/API Key 升级 v4 零丢失且自动合入新官题；切换前备份与一键恢复通过 | macOS 本机实测 | **PASS**（4/4 自动化断言全通过；v3 真实用户数据 100% 保留 + 64 题补强自动合入 + 切换前备份与 Web v3 兼容通过） |
| **A3** | P2 全量题库结构、KaTeX 与覆盖度校审 | `npm run audit:bank`（`node scripts/audit-question-bank.mjs`） | 0 报错：220 题（数二 80 / 英一 58 / 南大生物 46 / 政治 36）无重复 ID/题干、38 节点全覆盖且均 ≥ 4 题、单选/多选答案合法、主观题具备 `gradingRubric`、2,965 处 KaTeX 与 119 处纯 `.latex` 字段编译 0 错、零裸露 `**` 标记 | macOS 本机实测 | **PASS**（0 错误：220 题、38/38 节点均 ≥ 4 题、119 处纯 `.latex` 字段、2,965 处 KaTeX `throwOnError: true` 全通过、0 重复、0 裸露 `**`） |
| **A4** | 隐私、内网源与安全默认项审计 | 全仓 `git grep` 扫描内网镜像域名、个人标识与本机绝对路径；核查 `package-lock.json` 与默认配置 | 0 匹配；`package-lock.json` 100% 仅使用公网 npm 源、无任何内网源；`webhookConfig.enabled` 默认严格 `false` | macOS 本机实测 | **PASS**（全仓 0 隐私/内网源泄露；`webhookConfig.enabled` 严格默认 `false`） |
| **A5** | P1 CI Tag 环境模拟打包（双平台） | `CI=true GITHUB_ACTIONS=true GITHUB_REF=refs/tags/v2.6.0 GH_TOKEN="" CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:mac` 与 `npm run dist:win`（可配国内 Electron 镜像） | 双命令均以 `exit 0` 正常结束，全程不请求 `GH_TOKEN`、不触发外发发布 | macOS 本机模拟 CI 实测（含 Win 交叉打包） | **PASS**（`dist:mac` 与 `dist:win` 在 `CI=true GITHUB_ACTIONS=true GITHUB_REF=refs/tags/v2.6.0 GH_TOKEN=""` 下双双 `exit 0`，未索要 `GH_TOKEN`） |
| **A6** | 安装包结构、架构与 SHA-256 完整性 | `hdiutil verify`、`file`、`asar` / `package.json` 版本检视、`shasum -a 256` | macOS `.dmg` VALID / `.zip` / `Mach-O arm64` `.app`（`2.6.0`）；Win `portable.exe` / `nsis.exe` / `.zip` / `PE32+ x86-64`（`app.asar` 内嵌 `2.6.0`）；Web 静态 `.zip`；全部输出 SHA-256 | macOS 本机实测（Win 为静态文件结构验证） | **PASS**（`.dmg` `hdiutil verify` VALID；`Mach-O arm64` `.app` 与 `PE32+ x86-64` `.exe` 内嵌 `app.asar` 版本均为 `2.6.0`；6 项成品 SHA-256 详见下文） |
| **A7** | 打包版 macOS `.app` 独立隔离冷启动与重启持久化 | `release/mac-arm64/青禾学律 QingHe StudyOS.app/Contents/MacOS/青禾学律 QingHe StudyOS --user-data-dir=/tmp/qh-v26-persist-test` | 首次启动写入干净正式档（`profileMode: "formal"`、0 打卡、0 错题、`webhookConfig.enabled: false`、全量官题）；写入真实学习记录后二次启动完整保留且正常退出（`code 0`，0 崩溃）；测后删除临时目录 | macOS 实机实测（隔离临时目录） | **PASS**（Launch 1 & Launch 2 均 `code 0` 零崩溃；首启生成零记录正式档 `version=4` / `220` 题，写入真实进度重启后 100% 保留；临时目录 `/tmp/qh-v26-persist-test` 已彻底清除） |
| **A8** | Playwright 真实学习全链路 E2E & 双主题截图 | `1440×900` Light（Botanical Precision）+ Dark（Deep Forest） | 0 console error / 0 page error：零记录向导与多模态须知、零记录仪表盘与学情无 `NaN`/无假数据、背词+随堂考刷新持久化、多模态 OCR 诚实提示、JSON/Markdown/CSV 批量补题预览与导入开练、演示档横幅与切换前正式存档 100% 恢复 | macOS 本机浏览器实测 | **PASS**（0 console error / 0 warning / 0 page error；`v2.6.0` Light + Deep Forest Dark 全链路 6 阶段与 8 张截图全部验收通过） |

### 本地打包产物 SHA-256 实测清单（`v2.6.0` 本机 CI 模拟构建）

以下 6 项安装包均由 A5 步骤在本机 macOS CI 模拟环境下构建并核验（对应本地 `release/` 目录；云端 GitHub Actions 产出的安装包校验值以 GitHub Release `v2.6.0` 附件 `SHA256SUMS.txt` 为准）：

| 产物文件名 | 平台 / 形态 | SHA-256 校验值 |
| :--- | :--- | :--- |
| `QingHe-StudyOS-2.6.0-mac-arm64.dmg` | macOS Apple Silicon 磁盘镜像（`hdiutil verify` VALID） | `62be7d97ab9303a80606af50a9cd09f5d0b2699b29f629f2dc7d15e94b4ebb74` |
| `QingHe-StudyOS-2.6.0-mac-arm64.zip` | macOS Apple Silicon 免挂载压缩包 | `9994f6d00660c33434da5d0636cd06fc8ae02536ef48e1ae33fb99188d3bdf25` |
| `QingHe-StudyOS-2.6.0-win-x64-portable.exe` | Windows 11 x64 绿色便携单文件（交叉构建静态结构通过，**待 Win11 实体机运行验收**） | `7dd56b3d638300cc65270d00ca62aa09204571f4b5d0616aece1c855000823c5` |
| `QingHe-StudyOS-2.6.0-win-x64-nsis.exe` | Windows 11 x64 NSIS 标准安装器（交叉构建静态结构通过，**待 Win11 实体机运行验收**） | `c3a5d37a8f2c0e7df2709bf7cd6813280c1e0c62beadc1522f8f088373dd0374` |
| `QingHe-StudyOS-2.6.0-win-x64.zip` | Windows 11 x64 免安装解压包（交叉构建静态结构通过，**待 Win11 实体机运行验收**） | `699179c0f68960fa2c335511d6b3c4cfb3b2d7abeed815d1ffeca70c89d38ec1` |
| `QingHe-StudyOS-2.6.0-web-static.zip` | Web / PWA 静态分发包（由 `dist-web/` 打包） | `8c8b09c15e3a4e60a912858de3e1871bc6b6d604bb3e2ac6e96c6b2db60d852c` |

---

## B. Windows 11 真机验证清单（当前状态：`未实测`）

> **阻塞条件（诚实说明）**：
> 1. **无 Windows 11 实机环境**：当前开发与构建机为 macOS Apple Silicon，无法在本地执行原生 Win32 API（`GetForegroundWindow` 轮询、窗口最小化、焦点看门狗）、NSIS 安装向导、SmartScreen 提示流或 `%APPDATA%` 真实落盘测试。
> 2. **远端 GitHub Actions 云端流水线**：推送 `main` 与 `v2.6.0` 标签后将自动触发 `build-windows.yml`、`deploy-web.yml` 与 `release-all.yml`（详见下方 B5）。

在将 `v2.6.0` 交付给 Windows 11 主力机长期备考前，请在 **Windows 11 x64 实体机** 上逐项完成以下验收：

### B1. 安装包运行与 Windows SmartScreen 放行
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 分别测试绿色单文件版 `QingHe-StudyOS-2.6.0-win-x64-portable.exe`（放入含中文路径如 `D:\28考研\`）与标准安装器 `QingHe-StudyOS-2.6.0-win-x64-nsis.exe`。
- [ ] 确认首次运行弹出 Windows Defender SmartScreen 蓝框时，点击 **「更多信息 → 仍要运行」** 可顺利进入主窗口，后续启动不再拦截。
- [ ] 确认 NSIS 安装器支持自定义目录，并正确创建桌面与开始菜单快捷方式 **「青禾学律 28考研」**；系统托盘图标与右键菜单（显示主窗口、悬浮 HUD、紧急逃生解锁、退出）响应正常。

### B2. 首次启动向导（零记录正式档 & 诚实说明核对）
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 首次启动进入 3 步初始化向导，核对 **Step 1** 默认选中 **「正式备考新档（默认推荐）」**，并同时提供显式的 **「演示体验档案（含模拟数据）」** 选项。
- [ ] 核对 **Step 3** 醒目展示 **「拍照识题与演草纸批改须知」**（明确说明需配置支持多模态视觉的外部模型，内置离线引擎不做真实图片识别）以及 **「哥哥远程督学 Webhook 默认关闭」** 提示。
- [ ] 完成向导后进入首页与学情档案：确认连续打卡 `0 天`、错题本 `0 道`、模考记录为空（无 `102.5` 或 `28 天` 模拟数据、无 `NaN`），同时 38 节点 / 全量官方题库 / 269 闪卡 / 56 公式 / 32 长难句 / 8 作文模板完整可用。

### B3. 真实学习与 Win32 强自律防线实测
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] **专注计时与悬浮 HUD**：开启一段专注任务，打开桌面悬浮自律条，确认拖拽、透明置顶与浅色/深林双主题同步正常。
- [ ] **B站网课白名单放行**：在 Edge / Chrome 打开标题包含「高数 / 武忠祥 / 考研英语 / 生物化学」等白名单关键词的 B 站网课视频，等待 >30 秒确认保持放行状态、不累计分心计时。
- [ ] **娱乐 / 游戏 30 秒触发 Lv.3 全屏锁屏**：切换至非学习标题娱乐网页或独立游戏客户端（如 Steam），确认前台识别准确、30 秒宽限倒计时后拉起全屏 Lv.3 随堂考锁屏并触发 800ms 焦点抢回；验证完成随堂题达标解锁，以及随时按 **`Ctrl + Shift + Alt + E`** 立即解除全屏锁屏与看门狗（绝不锁死电脑）。
- [ ] **刷题、背词与批量补题**：完成至少 1 组随堂测、复习 3 张 FSRS 闪卡（含英/美音朗读与磨耳朵连播），并在「测评与错题 → 题库管理与批量补题」导入 1 份 JSON/Markdown 示例题包验证立即可练。
- [ ] **（可选）管理员模式 Hosts 屏蔽与崩溃还原**：以管理员身份运行启用专注期 Hosts 屏蔽，确认生效并在正常退出后自动清理 `# >>> QINGHE_STUDY_OS_BLOCK_START` 区块、恢复正常上网。

### B4. 完全退出与重启持久化核验（含老版本覆盖升级）
- [ ] **状态：`未实测（待 Win11 实体机验证）`**
- [ ] 通过系统托盘点击「退出」彻底关闭应用（任务管理器确认无残留进程）。
- [ ] 检查本地数据文件 `%APPDATA%\qinghe-study-os\qinghe-study-state.json` 已更新，确认内含 `version: 4`、`profileMode: "formal"`、`webhookConfig.enabled: false` 及刚刚产生的真实专注/错题/闪卡/热力图记录。
- [ ] 重新双击打开应用，确认所有进度 100% 持久化恢复；若在已使用 `v2.5.0` 的 Win11 电脑上直接覆盖安装 `v2.6.0`，确认原有学习数据、笔记、错题与 AI Key **无损保留**，且新版官方补强题库已自动追加合并。

### B5. 远端 GitHub Actions 云端流水线跑绿验证
- [ ] **状态：`随 v2.6.0 推送触发，待云端流水线跑绿核验`**
- [ ] 人工核验本地变更无误并执行推送后，在 GitHub Actions 检查：
  1. `.github/workflows/build-windows.yml`（`windows-latest`）：打包成功无 `GH_TOKEN` 报错，正确上传 `qinghe-study-os-win11-x64` 构件。
  2. `.github/workflows/release-all.yml`（推送 `v2.6.0` Tag 或 `workflow_dispatch`）：`Build Windows 11 (x64)` 与 `Build macOS Apple Silicon (arm64)` 均无 `GH_TOKEN` 报错通过，`Publish GitHub Release` 成功生成 `SHA256SUMS.txt` 并挂载全部 `.exe` / `.dmg` / `.zip` 成品。
