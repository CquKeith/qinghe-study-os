# 用 Antigravity / AI 编程助手一起改造「青禾学律 · QingHe StudyOS」

这份指南专门写给正在用 **青禾学律** 备考、想自己加题库、加新功能、或者微调界面的同学（尤其是弟弟和每一位开源贡献者）。

哪怕你之前没怎么写过前端或 Electron，只要手里有 **Antigravity**（或者 **Gemini CLI / Codex / Claude Code**），再配合仓库根目录的 **`AGENTS.md`**，就能在几分钟内安全、干净地把自己的备考想法变成新功能，甚至一键打包出最新的 Windows 11 `.exe` 和 macOS `.dmg`！

---

## 第 1 步：把仓库克隆到本地并用 Antigravity 打开

### 1. 环境准备
- 安装 [Node.js 20+](https://nodejs.org/)（推荐 Node 22 或 24 LTS）
- 安装 [Git](https://git-scm.com/)
- 打开 **Antigravity**（或任意支持读取 `AGENTS.md` 的 AI 编程助手）

### 2. 克隆代码并启动本地预览
在终端（Windows 推荐 PowerShell，macOS 用自带「终端」）依次执行：

```bash
# 1. 克隆仓库
git clone https://github.com/CquKeith/qinghe-study-os.git
cd qinghe-study-os

# 2. 安装依赖（国内网络推荐加 Electron 镜像加速，速度快很多）
# macOS / Linux / Git Bash:
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install

# Windows PowerShell:
# $env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"; npm install

# 3. 浏览器热更新预览（打开 http://localhost:5173，改代码秒生效）
npm run dev

# 4. 如果要测防摸鱼 / 悬浮条 / 本地文件夹等桌面能力，运行 Electron 联调：
npm run electron:dev
```

然后直接用 **Antigravity** 打开 `qinghe-study-os` 这个文件夹即可开始协作。

---

## 第 2 步：为什么在这个仓库里让 AI 改代码特别稳？

仓库根目录已经放好了 **`AGENTS.md`**（AI 专属架构地图与避坑手册）。当你用 Antigravity 提需求时，它会先读取 `AGENTS.md`，自动遵守以下规则：

1. **视觉不跑偏**：自动沿用「青禾绿浅色学术 × 护眼深林夜间」双主题 CSS 变量、Phosphor 图标库，不会乱塞紫色渐变或 Emoji。
2. **数学公式不炸**：知道普通文字用 `$...$`，而公式宝典/闪卡的 `.latex` 字段绝对不能套 `$` 符号。
3. **三端都兼容**：新增系统能力时同步补齐 Web 网页版降级逻辑，保证浏览器和桌面端都能跑。
4. **绝不破坏电脑安全**：不会误删 `PROTECTED_PROCESSES` 进程白名单、`authorizedVaultRoots` 路径沙盒、Hosts 崩溃自动还原以及 `Ctrl/Cmd + Shift + Alt + E` 紧急逃生快捷键。

---

## 第 3 步：直接复制就能用的 Antigravity 实战提示词

下面给你准备了 5 个最常用的备考改造提示词，在 Antigravity 里直接粘贴（也可以先加上一句「先阅读 `AGENTS.md`」）：

### 场景 1：加一套专业课真题与术语闪卡
> 先阅读 `AGENTS.md`。帮我加一套**南大 634 细胞生物学真题**（15 道单选 + 5 道简答，带详细解析和评分要点 `gradingRubric`），再配 20 张高频术语 FSRS 闪卡，挂到 `src/data/bioPoliticsBank.ts` 和 `seedData.ts`。改完跑一遍 `npm run typecheck && npm run build`。

### 场景 2：给沉浸自习室加一款新的离线白噪音
> 先阅读 `AGENTS.md`。帮我在全屏沉浸自习室和设置页里加一个自定义的番茄钟白噪音音效「冬夜壁炉柴火声（`fireplace`）」，用 `src/services/ambientAudio.ts` 里的纯离线 Web Audio 合成（不要外链 MP3），同步更新侧边栏、自习室和设置页的音效选择器，兼容浅色与深林夜间双主题。

### 场景 3：把自己的易错数学公式加进公式宝典 & ⌘K 速查
> 先阅读 `AGENTS.md`。帮我在 `src/data/math2Bank.ts` 里补充 6 条「二重积分极坐标与对称性」高频易错公式，严格保证 `.latex` 字段不带 `$` 符号、中文说明里的行内公式用 `$...$`，并且确保 `Ctrl+K / ⌘K` 全局速查能直接搜到并正确渲染 KaTeX。

### 场景 4：给英语一阅读/长难句库加真题素材
> 先阅读 `AGENTS.md`。帮我在 `src/data/english1Bank.ts` 中新增 10 句考研英语一真题风格长难句，每句都要有主干拆分（`mainClause`）、从句解析（`clauseBreakdown`）、参考译文（`translation`）和得分点（`scoringPoints`），确保隐藏译文自测功能正常。

### 场景 5：新增一个自定义学习小工具或统计卡片
> 先阅读 `AGENTS.md`。帮我在「学情档案」页新增一张「本周各科投入时长占比」卡片（使用 Recharts + `--qh-*` 语义色变量，数字统一用 `font-mono-num`，不要用 Emoji），确保浅色和深色主题下文字对比度清晰、无横向溢出。

---

## 第 4 步：AI 改完代码后，怎么自己快速验收？

每次让 Antigravity 改完代码后，在终端跑这一条全量校验命令：

```bash
npm run typecheck && npm run build && npm run build:electron && npm run build:web
```

只要这四步全部 **0 报错**，再用 `npm run dev` 打开页面重点看 4 件事：
1. 切一下左上角**浅色 / 深林夜间**主题，确认新界面两个主题都清晰好看。
2. 如果改了数学公式或闪卡，确认公式渲染整齐，没有裸露的 `$` 或 `$$`。
3. 确认没有任何个人电脑绝对路径、API Key 或敏感 Token 被写进代码。
4. 如果改了 Electron 桌面功能，跑一下 `npm run electron:dev` 实测。

---

## 第 5 步：提交 PR 与自动发版流程（全自动出 Win11 `.exe` + Mac `.dmg`）

改好并验证通过后，就可以把你的成果合并回主仓库，让大家的电脑和网页版同步升级！

### 1. 创建特性分支并提交 PR
```bash
# 1. 从最新 main 拉出功能分支
git checkout -b feat/nju-634-question-bank

# 2. 检查改动文件，确认干净无误
git status
git diff --stat

# 3. 提交并推送分支
git add .
git commit -m "feat: add NJU 634 cell biology question bank and flashcards"
git push -u origin feat/nju-634-question-bank
```
推送后前往 `https://github.com/CquKeith/qinghe-study-os` 点击 **Compare & pull request**，简述你加了什么内容和本地验证结果，提交 PR 等待合入。

### 2. 合并后如何一键发布新版本？
- **Web / PWA 在线版（自动更新）**：只要代码合入 `main` 分支，`.github/workflows/deploy-web.yml` 会自动构建并部署到：
  `https://cqukeith.github.io/qinghe-study-os/`
- **Windows 11 + macOS 双端正式安装包（打 Tag 全自动发布）**：
  维护者更新 `package.json`、`src/services/updateChecker.ts` 中的版本号及 `CHANGELOG.md` 后，只需推送一个语义化版本标签：
  ```bash
  git tag v2.6.0
  git push origin v2.6.0
  ```
  `.github/workflows/release-all.yml` 就会在 GitHub 云端并行启动 `windows-latest` 和 `macos-latest`：
  1. 自动跑 `typecheck` + `build` + `build:electron` + `dist:win` / `dist:mac`；
  2. 自动生成 `SHA256SUMS.txt` 校验文件；
  3. 自动创建 GitHub Release 并挂载全部 Win11 (`.exe` / `.zip`) 与 macOS (`.dmg` / `.zip`) 安装包！
  4. 下次打开桌面版或网页版时，侧边栏左下角就会自动弹出 **`新版 v2.6.0`** 绿色徽标，点一下即可直达下载！

祝 28 考研一战成硕，也祝你在和 AI 协作改代码的路上越玩越顺手！
