# 青禾学律 · QingHe StudyOS `v2.0.0` 在线网页版（Web / PWA）部署与传播指南

**青禾学律 Web 传播版** 是纯静态前端应用（零后端依赖、零数据库、100% 本地隐私存储），打包产物位于 **`dist-web/`** 与 **`release/QingHe-StudyOS-2.0.0-web-static.zip`**。

打开即可完整体验 28 考研 38 节点 / 156 题 / 269 FSRS 闪卡 / 56 数二公式 / 32 长难句 / 8 作文模板 / 6 篇全真阅读、本地 PDF 解析、离线 Web Audio 白噪音自习室、多轮费曼 AI、60 天热力图、A4 错题卷打印与 Obsidian 笔记导出；页面顶栏自带「桌面防摸鱼版对比与下载」入口，并支持随时导出 JSON 备份无缝迁移到 macOS / Windows 11 桌面端。

> **为什么没有预置匿名公网链接？**
> 当前主流免费静态托管平台（Netlify / Cloudflare Pages / Vercel / GitHub Pages）均要求发布者本人登录账号完成所有权验证。下面提供 **4 种完全免费、最快 10 秒即可获得永久 HTTPS 公网访问链接** 的标准发布方式（均已预置好对应配置文件与静态压缩包）。

---

## 方式一：Netlify Drop —— 10 秒拖拽上线（无需命令行与 Git）

最适合想立刻把链接发给研友试用或手机扫码打卡：

1. 准备好项目根目录下的成品静态包：
   - **`release/QingHe-StudyOS-2.0.0-web-static.zip`**（或直接拖动整个 `dist-web/` 文件夹）
2. 浏览器打开 **[https://app.netlify.com/drop](https://app.netlify.com/drop)**（登录免费 Netlify 账号后可永久保留站点并自定义子域名）。
3. 将 `QingHe-StudyOS-2.0.0-web-static.zip` 拖入页面虚线框，约 **5–10 秒** 即生成专属 `https://<your-site>.netlify.app` 永久公网 HTTPS 链接。
4. 若后续通过 Git 仓库持续部署，项目根目录已预置 **`netlify.toml`**，连仓即自动执行 `npm run build:web` 并发布 `dist-web/`。

---

## 方式二：Cloudflare Pages —— 全球高速免费节点（国内访问友好）

### 方式 2A：控制台直接上传静态包（免 Git）
1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Upload assets**。
2. 填写项目名称（如 `qinghe-study-os`），直接上传 **`release/QingHe-StudyOS-2.0.0-web-static.zip`**（或拖入 `dist-web/` 文件夹）。
3. 点击 **Deploy site**，即刻获得 `https://qinghe-study-os.pages.dev` 公网地址，不限流量免费访问。

### 方式 2B：关联 Git 仓库自动构建
- **Build command**：`npm run build:web`
- **Build output directory**：`dist-web`
- **Node.js version**：`20`（在 Environment variables 添加 `NODE_VERSION=20`）

---

## 方式三：Vercel —— 一键导入仓库或 CLI 发布

项目根目录已内置 **`vercel.json`**（配置了 `npm run build:web`、`outputDirectory: "dist-web"`、静态资源长缓存与 SPA 重写规则）：

### 方式 3A：网页一键导入（推荐）
1. 将代码推送到 GitHub / GitLab / Bitbucket。
2. 打开 [https://vercel.com/new](https://vercel.com/new)，选择本仓库直接点击 **Deploy** 即可（所有构建参数将自动读取 `vercel.json`）。

### 方式 3B：本地终端发布
```bash
npx vercel login
npx vercel --prod
```

---

## 方式四：GitHub Pages —— 免费仓库托管 + Actions 自动发布

项目已内置 **`.github/workflows/deploy-web.yml`**，且 `vite.config.ts` 使用相对资源路径 `base: './'`，完美兼容 `https://<username>.github.io/<repo>/` 子路径访问（包括 KaTeX 字体、`manifest.webmanifest` 与 `pdf.worker`）：

1. 将本仓库推送至你的 GitHub 仓库（`main` 或 `master` 分支）。
2. 在仓库页面打开 **Settings → Pages → Build and deployment → Source**，选择 **`GitHub Actions`**。
3. 进入 **Actions** 标签页，触发或等待 **`Deploy Web Edition to GitHub Pages`** 自动运行完成，即可通过仓库自带的 `https://<username>.github.io/<repo>/` 永久免费访问。

---

## 本地自建静态预览 / 宿舍局域网共享

若仅需在局域网内（如 iPad / 手机与电脑同一 Wi-Fi）预览 `dist-web/`：

```bash
# 重新构建 Web 静态版（如修改过源码）
npm run build:web

# 使用 Python 内置服务启动（任意设备访问 http://<本机局域网IP>:4173）
python3 -m http.server 4173 --directory dist-web --bind 0.0.0.0
```

### 浏览器安装为独立 PWA 窗口
在 Chrome / Edge 打开部署后的 HTTPS 地址（或本地 `http://localhost:4173`），点击地址栏右侧的 **「安装青禾学律」** 图标，即可像原生 App 一样独立全屏窗口运行，支持桌面快捷方式启动。

### Web 版与桌面端数据互通
- Web 版数据默认安全保存在当前浏览器本地存储（`qinghe_study_os_state_v3_kaoyan28`）。
- 随时可在顶栏「下载桌面版」弹窗或「督学与设置」导出 `qinghe-study-backup-*.json`，并在 **macOS / Windows 11 桌面版** 导入，零损耗无缝衔接防摸鱼强自律备考。
