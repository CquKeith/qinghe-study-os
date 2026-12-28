# 青禾学律 · QingHe StudyOS `v4.1.0` 实用度与 Windows 云端真跑闭环版

> 青禾学律是面向 2028 考研的本地学习工作台，涵盖数学二、英语一、南大生物专业课与政治。`v4.1.0` 落地 **GitHub Actions `windows-latest` 云端 Windows 11 实机运行时自动化自测**（`test:win-runtime` + `test:unit` + 隔离 `userData` `test:e2e:electron`）、**纯离线 `.docx`/`.pptx` 解析与 `[课件名 · Slide X]` BM25 RAG 引用**、**扫描版 PDF 自动识别（`< 25` 字/页）与逐页高清转图识题**、**桌面全局框选截屏收题（`Alt+Shift+Q` / `⌘+Shift+Option+Q`，Lv.3 锁屏期强制禁用）**、**清爽日常 vs 全功能专业双模式（6 项主导航零膨胀）**、**局域网 Win11 防火墙一键排障**与**升级前一键保险备份**；内置 511 精编题库、8,248 条零报错 KaTeX、30 套件 242 单测与 8 大红线门禁，第一次练习无需配置 AI。

[![Version](https://img.shields.io/badge/version-4.1.0-1B7F5C?style=flat-square)](./CHANGELOG.md)
[![Showcase](https://img.shields.io/badge/Product-Showcase-1B7F5C?style=flat-square)](https://cqukeith.github.io/qinghe-study-os/landing.html)
[![Live Web](https://img.shields.io/badge/Web%20PWA-Offline%20Ready-15694B?style=flat-square)](https://cqukeith.github.io/qinghe-study-os/)
[![Releases](https://img.shields.io/badge/GitHub-Releases-1F4E5F?style=flat-square)](https://github.com/CquKeith/qinghe-study-os/releases)
[![Privacy](https://img.shields.io/badge/privacy-100%25%20Local--First-2E7D32?style=flat-square)](#本地隐私与跨设备免费云同步)

- **独立开源产品展示页（含 30 秒实机演示视频与全景规格）**：[https://cqukeith.github.io/qinghe-study-os/landing.html](https://cqukeith.github.io/qinghe-study-os/landing.html)
- **在线 Web / PWA 工作台（IndexedDB 大容量 + 离线可用）**：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- **Win11 / macOS 桌面包 & Chrome/Edge 插件包下载（GitHub Releases）**：[https://github.com/CquKeith/qinghe-study-os/releases](https://github.com/CquKeith/qinghe-study-os/releases)
- **用 Antigravity / AI 助手协作二开与 8 大防回归门禁**：[AGENTS.md](./AGENTS.md) · [CONTRIBUTING_WITH_AI.md](./CONTRIBUTING_WITH_AI.md)
- **质量与诚实核验报告**：[docs/BUTTON_AUDIT_REPORT.md](./docs/BUTTON_AUDIT_REPORT.md) · [docs/QUESTION_BANK_AUDIT.md](./docs/QUESTION_BANK_AUDIT.md) · [docs/VERIFICATION_MATRIX.md](./docs/VERIFICATION_MATRIX.md)

---

## 第一次学习

在正式档的欢迎页或「今日督学」首页点 **开始新手引导**。这次练习会写入自己的学习记录。

1. 点「找到闪卡」，先回想答案，再点「翻面查看解析」。按实际情况选「记得良好」或「忘记重来」。忘记的卡片会在本轮再出现。
2. 点「做英语随堂题」，逐题作答后点「提交交卷」。有错题时，可以点「一键刷错题」再练一遍。已有答卷时点「回到答卷」继续。
3. 点「查看学习记录」进入学情档案。按页面提示查看今日任务或生成今日计划，再选一项开始专注。

以后可在「测评与错题 → 错题本 & 历史成绩」复盘。想再跟着操作一遍，可以点侧栏「新手引导」或按 `?` 打开手册，再点「重新体验新手引导」。已有学习记录会保留。

第一课结束后点「导入资料，安排第一周」。可选择自己的讲义或沿用现有课程，再预览七天安排。中途退出后从「新手引导」继续。首页会提示今天先做哪一项、需要多少分钟，支持把近期错题排到明天。断学后可先预览分天补学安排。

换题时可继续原卷或确认切换。全真模考会保存答案、图片、题号和标记，离开时计时继续，暂停后才停止计时。想给家人看近七天的进度时，可以在学情档案预览「哥哥周报」，确认后自行复制，应用不会代发。

## 升级前先备份

在旧版打开 **督学与设置 → 档案与版本 → 导出 JSON 备份**，把文件保存在自己控制的安全位置。备份可能含私人配置，请勿公开分享。

从 v3.8.0 起，JSON 导出和手动云备份不携带设备凭据。导入旧档时保留本机服务设置并关闭 Webhook 推送。答题图片、模考草稿等个人学习记录仍会备份。网页版和桌面版各自存档，导入会替换目标进度。

升级沿用原有本地档案。网页版请用原浏览器的同一用户配置和网址，保留站点数据。桌面端请用原系统账户，保留原应用数据目录。升级后先核对历史成绩、错题和闪卡进度。读取失败时先重试，避免重置档案。仅在确需恢复时使用「导入 JSON 恢复」，确认导入会替换当前档案。

## v4.1.0 实用度与 Windows 云端真跑闭环版核心功能矩阵

| 模块 | 核心能力 | 网页版 (Web/PWA) | macOS (arm64) | Windows 11 (x64) |
| :--- | :--- | :---: | :---: | :---: |
| **云端真实 Windows 11 运行时自动化自测（`v4.1.0` 新增）** | 新增 `scripts/test-win-runtime.mjs`（`npm run test:win-runtime`）并接入 `.github/workflows/build-windows.yml`（`windows-latest`）：打包前自动实跑 **30 套件 242 单测**、**PowerShell+C# Win32 前景守护与 0 僵尸进程**、**Windows PATH/`where.exe`**、**真实 TCP 局域网/扩展桥接**、**Win32 托盘策略**与**隔离 `userData` Electron 集成冒烟**；清晰区分云端自动化实跑与实体笔记本人工复核（SmartScreen / 150% DPI / 真实 Wi-Fi 扫码） | 跨平台契约与 TCP 实测 | 支持 | 云端自动化实跑 + 实体机复核 |
| **纯离线 `.docx` / `.pptx` 解析 & 扫描 PDF 转图识题（`v4.1.0` 新增）** | 零重依赖自研加固 ZIP/OpenXML 解析器（`src/services/officeZipParser.ts`）：Word `.docx` 提取标题层级与表格切片、PPT `.pptx` 按页自然排序提取正文与讲稿备注并支持 **`[课件名 · Slide X]`** BM25 RAG 引用；平均 `< 25` 字/页的扫描版 PDF 自动触发 `ScannedPdfPageModal` 逐页渲染白底高清 PNG 一键送入拍纸质错题（诚实说明需配置多模态 AI 或本机 Gemini CLI） | 支持 | 支持 | 支持 |
| **全局框选截屏收题、清爽/专业双模式与排障备份（`v4.1.0` 新增）** | 桌面全局快捷键（`Alt+Shift+Q` / `⌘+Shift+Option+Q`，Lv.3 锁屏期强制禁用）唤起沙盒冻结框选直达「拍纸质错题」，Web 端保留 `Ctrl+V` 剪贴板粘贴；新增 **清爽日常 / 全功能专业双模式**（`uiDensityMode`，严守 6 项一级主导航零膨胀）；局域网伴侣内置 **Win11 防火墙一键排障**，版本更新卡片内嵌 **下载前先导出保险备份** | 剪贴板收题 + 清爽双模式 + 保险备份 | 支持 | 支持 |
| **全栈零环路架构 & 全量 E2E 质量护城河（`v4.0.0` 基石）** | 6 大 2,800–5,100 行巨型文件拆解为 **48 个零循环子模块**（总协调层 21,260→2,888 行，**-86.4%**，主包 `<= 1.80 MiB`）；**Win/macOS 隔离 Electron 桌面 E2E**、**6 套专项 Web E2E**、**`320+` 按钮回归**、**30 套件 242 单测**与 **8 大红线门禁** 统一合流 CI | 支持 | 支持 | 支持 |
| **零服务器局域网 4 合 1 手机伴侣** | 同 Wi-Fi 扫码免服务器直连电脑：拍照传题 + 双向 FSRS 闪卡 + **错题 1/3/7/21 天快刷（40 题）** + **夜间磨耳朵听背（40 条）与今日任务勾选（25 条）**，基于 `mutationId` 严格幂等防重合并 | 引导下载桌面端 | 支持 | 支持 |
| **Win11 防分心守卫 2.0** | **关闭主窗口最小化托盘保活**（托盘右键启停专注 / HUD / 逃生解锁）、**专注白名单独占模式**（拦住未知聊天娱乐应用并仍按标题放行 B 站考研网课）、**番茄钟结束后温和 20-20-20 护眼补水提醒**（考试与锁屏期严格静默绝不打断） | 护眼轻提醒支持 | 支持 | 支持 |
| **AI 每周复盘教练 & 可撤回计划补丁** | 学情档案一键聚合近 7 天真实学时、考场耗时黑洞、5 维错因 DNA 与 **FSRS 遗忘风险 Top 5**，离线生成下周补弱计划补丁（可选外部 AI 润色文案），支持预览、幂等一键应用与一键无损撤回 | 支持 | 支持 | 支持 |
| **英语一 30 分小三门实战舱（`v3.9.0` 新增）** | 独立懒加载补齐英语一全 100 分题型闭环：完形填空 **10 篇（100 空）** 文中原地弹选、新题型 **10 篇（50 空：7选5/排序/小标题 + 指代线索高亮）**、Part C 翻译 **10 套（50 句）** 逐句中文译文实时采分估算与译技点拨 | 支持 | 支持 | 支持 |
| **错题 FSRS 复刷 & 一题三变通关（`v3.9.0` 新增）** | 错题本升级 1/3/7/21 天遗忘复刷筛选与快评条；点击「一题三变」离线参数生成 **3 道数二全 12 讲精确换系数变式**（英/生/政支持 AI 与诚实离线同考点变式），变式通关后真清零错题 | 支持 | 支持 | 支持 |
| **沉浸挖空带背 & 磨耳朵模式（`v3.9.0` 新增）** | 闪卡页顶栏直达：打通南大生物卡、政治 5 大分析框架、英一 16 篇作文金句、数二公式结论 **4 大背诵源**，支持 `L1/L2/L3` 梯度挖空（保护 `$...$` 公式不腰斩）、点空揭晓与 `0.85×/1.0×/1.25×` 语音连播回写 FSRS | 支持 | 支持 | 支持 |
| **考场单题耗时热力图 & 3 套年份仿真套卷（`v3.9.0` 新增）** | 随堂测与全真模考接入单题停留计时（切页防虚高），交卷呈现热力条、分题型均时对比与 Top-3「超时黑洞题」提速建议；新增懒加载 **2024 / 2025 / 2026 风格 3 套四科 36 题仿真套卷**（全库达 **511 题**）一键开考 | 支持 | 支持 | 支持 |
| **高数 2D 动态画板 & 5 套数二 3D 实验室（`v3.9.0` 升级）** | 新增纯 HTML5 Canvas 核显秒开 **高数 2D 动态画板**（泰勒逐阶逼近误差 / 一阶 ODE 斜率场点击 RK4 特解 / 黎曼和面积扫掠），与 **5 套 Three.js 3D 场景**（马鞍面 / 极坐标二重积分 / 旋转体 / 线代矩阵变换 / 多元切平面与梯度）双舱联动 | 支持 | 支持 | 支持 |
| **南大酶动力学、12 组实验图谱 & 10 套 3D 标本（`v3.9.0` 升级）** | 新增纯 SVG **米氏方程 + Lineweaver-Burk 双倒数 4 抑制联动实验** 与 **12 组 WB / PCR / ChIP-双荧光素酶 / 流式 FACS 排障判读**；Blender 5.3 生物 3D 标本扩至 **10 套（45 热点，新增 CRISPR-Cas9 / 叶绿体光合链 / RNA 聚合酶 II）** + **7 条循环机理微动画** + 2D 集显省电开关 | 支持 | 支持 | 支持 |
| **新手引导与复习** | 从第一张闪卡到随堂测验，再回到今日任务与第一周规划。每轮按 15 张安排，换页或刷新后按已保存的复习进度续练。同一天重复练习同一张卡只计一张。 | 支持 | 支持 | 支持 |
| **A4 双栏数二 / 英一口袋打印册** | 资料库公式、长难句与作文模板三处快捷导出纯离线 A4 纵向打印 HTML：完整收录 **116 条数二公式与高频反例**（离线 KaTeX MathML 矢量公式零 CDN）与 **82 句英一长难句 + 16 篇五档范文**，浏览器直接打印装订或另存 PDF | 支持 | 支持 | 支持 |
| **英语一 30 分作文限时精批与 16 篇范文** | Part A（15m）/ Part B（35m）倒计时、16 篇五档范文母题与示例草稿、实时英文词数红绿标尺与 Chinglish 拼写提醒、真实 AI 流式与诚实离线 1–5 档 4 维评分 + 逐句升格对照卡 + 最近 30 篇作文归档 | 支持 | 支持 | 支持 |
| **整套真题 PDF/文本智能拆卷一键开考** | 题库管理第 4 Tab 支持直接粘贴或上传本地 `.pdf` / `.txt` / `.md` 试卷，自动识别大题分节、数学公式感知选项切分、卷尾集中答案回填、KaTeX 校检与去重，逐题微调后一键组套直达考场开考 | 支持 | 支持 | 支持 |
| **本周战报高颜值长图 PNG 微信复盘** | 仪表盘与学情档案双入口一键本地渲染 `1080×1840` 零水印草本浅色 / 深林夜间双主题长图 PNG，汇集 `W_k / 51` 周次、本周专注、四科掌握度、青禾成长阶段与下周 Top-1 提分处方，支持复制发微信或下载 | 支持 | 支持 | 支持 |
| **数二 116 公式反例 & 英一 82 长难句分页宝典** | 数学二公式宝典扩至 **116 条**（+60 条高频反例与二级结论，全量 KaTeX 零错）、英语一长难句扩至 **82 句**（+50 句六大高频母题）；公式、长难句与 300+ 错题本上线 18 条/页轻量化分页 | 支持 | 支持 | 支持 |
| **本机 Gemini CLI 一键智能配置（省钱推荐）** | 桌面端自动补全 macOS / Win11 环境变量防丢 PATH，**3 盏状态灯一键体检 → 白名单安装 `@google/gemini-cli` → 唤起终端 Google 账号免费登录**（免 Key 零账单），支持「文字走免费 CLI · 拍照识图优先走 Gemini API」混合路由与临时图 `finally` 清理 | 引导下载桌面端 | 支持 | 支持 |
| **数学二每日 10 分钟计算手速道场** | 覆盖极限 / 求导 / 积分 / 行列式 / 2×2 伴随求逆 / 特征值 6 大基本功（19 种子模板），**1,000 组随机种子（6,000 题）零误差独立验算**；内置 10 分钟倒计时、连击 Combo、折叠演草纸画板、KaTeX 逐步解析与一键「加入错题本」 | 支持 | 支持 | 支持 |
| **官方超级内容军火库（6 套军火库 + 2 套专项包 · 511 题）** | 首屏零膨胀按需装入：英一 **1,200 词**（List 1–30 勾选）、**20 篇外刊精读**、数二 **125 道一题多解母题**、南大生物 **545+ 深度闪卡**、**20 套实验设计全案**、**考研政治 150 易混多选陷阱库 + 5 大分析题万能框架**，外加 **3 套年份仿真卷（36 题）** 与 **英语一小三门（200 空/句）** | 支持 | 支持 | 支持 |
| **357 天 · 51 周备考里程碑周历 & 四科 500 分模考** | 自动拆分 **基础 W1–W18 / 强化 W19–W34 / 真题 W35–W45 / 冲刺 W46–W51** 四阶段 51 周评估超前/正常/滞后；联动两天四场 3 小时全真模考、500 分录线雷达、错题基因 15 分钟手术卷、南大代谢断路器与 A4 对折口袋小册 | 支持 | 支持 | 支持 |
| **本地档案与离线学习** | Web 端用 IndexedDB 保存进度和滚动快照，桌面端使用本地 JSON 档案。Web 离线缓存按构建版本更新，学习记录单独保存。桌面端还能连接同一局域网的手机，拍照传题、同步闪卡复习进度。 | 本地档案与离线学习 | 支持 | 支持 |
| **南大生物 AI 语音复试舱、离线 RAG & 伴侣插件** | 3 大南大复试剧本（语音 STT/TTS 双模 + 真流式追问 + 3 维评分与逐句润色）；纯离线中英双语 BM25 讲义检索（`⌘K`/`Ctrl+K` + 费曼引用）；严格 `127.0.0.1` 回环 MV3 插件支持 B 站 `?t=N` 截帧入笔记与免管理员标签页护航 | 支持 (RAG/复试) | 支持 | 支持 |
| **专注守护与多屏遮罩** | 桌面端支持前台应用守护、B 站网课白名单和副屏遮罩。紧急解锁快捷键为 Windows 的 `Ctrl+Shift+Alt+E` 或 macOS 的 `Cmd+Shift+Alt+E`。 | 无系统级守护 | 支持 | 支持 |

---

## 28 考研内置资源 + 6 大官方超级内容军火库（全量自动化校审）

- **基础内置资源（首屏零延迟即用）**：
  - **38 个核心知识节点**：数学二 12 讲（高等数学 9 讲 + 线性代数 3 讲）、英语一 8 讲、南京大学生物学专业课 10 讲、考研政治 8 讲。
  - **220 道基础+补强题库（全部 38 节点均 ≥ 4 题）**：数学二 **80 题**、英语一 **58 题**（含 6 篇全长学术阅读）、南大生物学 **46 题**、考研政治 **36 题**，支持 **整套真题 PDF/文本智能拆卷一键开考** 与 **JSON / Markdown / CSV 批量补题**。
  - **高密度基础宝典与立体资产（`v3.9.0` 全量经 `8,248` 条 KaTeX 零错审计）**：**116 条数二公式与高频反例**（56 基础 + 60 反例/二级结论）、**82 句英一高难长难句**（32 基础 + 50 扩容）、**16 篇五档高分作文模板**（Part A 8 篇 + Part B 8 篇）、**269 张基础 FSRS 闪卡**、**11 套 Blender 3D `.glb` 模型（10 生物标本 / 45 热点 + 1 生态缸）**、**7 条 VP9 循环机理微动画** 与 **12 组南大生物矢量实验故障图谱 + 4 种酶动力学抑制模型**。
- **官方超级内容军火库 & 专项懒加载包（全量审计题库达 511 精编题 + 200 英一小三门空/句）**：
  1. **英语一 1,200 高频核心词库（30 Lists × 40 词）**：1,200 个严格去重学术词、IPA 音标、701 词熟词僻义、词根联想与外刊例句，支持勾选任意 List 分批入库（与基础合计 **1,368 词**）。
  2. **英语一 14 篇全新外刊精读（+60 题）**：Economist / Nature / Science 风格，与基础 6 篇合计 **20 篇**，配合年份仿真卷共 90 处原文精确子串高亮定位。
  3. **数学二 45 道一题多解核心母题（→ 125 题，含年份卷 54 道三栏精析）**：全覆盖 12 节点，每题内置「考场巧解 + 稳妥通法 + 命题陷阱」三维精析，交卷后三栏呈现。
  4. **南大生物学 500 张深度术语闪卡（→ 545 张）**：对标王镜岩生化、朱玉贤分子、翟中和细胞与现代组学，零重复去重并含 100 条纯 `.latex` 生化公式。
  5. **南大生物学 14 套压轴实验设计全案（→ 20 套）**：覆盖 ATAC-seq、scRNA-seq、Cryo-EM、IP-MS、光遗传、FRAP、Split-GFP、脉冲追踪、WGBS、CLIP-seq、RNA Pull-down、遗传上位性、拟南芥浸花转基因与磷酸化蛋白质组学。
  6. **考研政治 150 道易混多选陷阱库 + 5 大分析题万能框架**：150 道严格去重全多选（马原 35 / 新思想 45 / 史纲 35 / 思修 20 / 时政 15），逐题附【陷阱剖析】，并内置第 34–38 题 5 大分析题审题三步法、采分句模板与一键复制文案。
  7. **英语一 30 分小三门实战包（`v3.9.0` 独立懒加载）**：完形填空 10 篇（100 空）+ 新题型 10 篇（50 空：4 篇 7 选 5 / 3 篇段落排序 / 3 篇小标题）+ Part C 篇章翻译 10 套（50 句 + 离线采分估算）。
  8. **3 套历年高仿真四科综合套卷（`v3.9.0` 独立懒加载，+36 题 → 511 题）**：2024 稳扎基础卷 / 2025 压轴综合卷 / 2026 交叉创新卷，每套覆盖四科 12 道原创精题，支持全真综合或单科专场一键开考。

---

## 获取与安装

### 1. Web / PWA 在线版 & 开源展示页（零安装 · 断网可用）
- 产品展示页：[https://cqukeith.github.io/qinghe-study-os/landing.html](https://cqukeith.github.io/qinghe-study-os/landing.html)
- 在线工作台：[https://cqukeith.github.io/qinghe-study-os/](https://cqukeith.github.io/qinghe-study-os/)
- 首次联网打开并完成离线缓存后，可断网进入闪卡和测评页。视频和 3D 模型按需加载，首次查看时请保持联网。Chrome 和 Edge 支持安装为 PWA。
- 自托管部署详见 **[WEB_DEPLOY_GUIDE.md](./WEB_DEPLOY_GUIDE.md)**。

### 2. Windows 11（64 位 · 推荐主力备考机）
第一次用建议选便携版。先读 [Windows 安装、升级与数据迁移指南](./WINDOWS_GUIDE.md)。两端独立发布，以[最新版本](https://github.com/CquKeith/qinghe-study-os/releases/latest)页面实际列出的文件为准。
- 在 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases) 核对版本和 `SHA256SUMS.txt`。`v4.1.0` 的预期文件名如下。
  - `QingHe-StudyOS-4.1.0-win-x64-portable.exe`（绿色便携单文件，拷入 U 盘双击即用）
  - `QingHe-StudyOS-4.1.0-win-x64-nsis.exe`（标准安装器，自动创建桌面与开始菜单快捷方式）
  - `QingHe-StudyOS-4.1.0-win-x64.zip`（免安装解压运行 `QingHe-StudyOS.exe`）
  - `QingHe-StudyOS-browser-extension-v4.1.0.zip`（Chrome / Edge 网课伴侣插件包）
- 背词和随堂练习可直接使用。如需外部 AI，请在 **督学与设置 → AI 引擎** 配置。安装步骤见 [WINDOWS_GUIDE.md](./WINDOWS_GUIDE.md)。

### 3. macOS（Apple Silicon M1/M2/M3/M4）
- 在 [GitHub Releases](https://github.com/CquKeith/qinghe-study-os/releases) 核对版本和 `SHA256SUMS.txt`。`v4.1.0` 的预期文件名如下。
  - `QingHe-StudyOS-4.1.0-mac-arm64.dmg`（推荐：双击拖入「应用程序」）
  - `QingHe-StudyOS-4.1.0-mac-arm64.zip`（免挂载解压即用）
  - `QingHe-StudyOS-browser-extension-v4.1.0.zip`（Chrome / Edge 网课伴侣插件包）
- 首次未签名放行（右键打开 / `xattr -cr`）与权限配置详见 **[MAC_GUIDE.md](./MAC_GUIDE.md)**。

### 4. 30 秒安装 Chrome / Edge 网课伴侣插件（免商店、零 Hosts 修改）
1. 下载并解压 `QingHe-StudyOS-browser-extension-v4.1.0.zip`（或直接使用仓库内的 `browser-extension/` 目录）。
2. 在 Chrome 打开 `chrome://extensions/`（或 Edge 打开 `edge://extensions/`），开启 **「开发者模式」**，点击 **「加载已解压的扩展程序」** 并选中 `browser-extension/` 文件夹。
3. 启动青禾学律桌面端 → 进入 **「督学与设置 → 资料与云同步 → Chrome / Edge 网课伴侣插件」**，复制本机地址（默认 `http://127.0.0.1:47821`）与 32 位随机 Token 粘贴进浏览器工具栏的 **「青禾伴侣」** 弹窗即可配对。

---

## 用 Antigravity / AI 编程助手协作开发

本仓库内置完整的 AI 工程协作规范与 8 大永久防回归自动化门禁：

- **[AGENTS.md](./AGENTS.md)**：全仓模块化目录地图、核心 TypeScript 契约、零新增侧边栏一级菜单约束、`v3.6.0` 精细懒加载拆包架构、KaTeX 双铁律、浅色/深林双主题与响应式红线、Electron 10 项安全边界，以及「历史问题 → 永久防回归门禁（8 大红线，含 Guard 8 主包 `<= 1.80 MiB`）」完整映射表。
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

# 3. 全量 TypeScript、Vitest 单测（30 套件 242 用例）、511 题/200 英一小三门/12 生物图谱/8,248 KaTeX 审计、三端构建、v2.7–v3.5 回归、Windows 运行时自测、8 大红线门禁、Electron 桌面 E2E 与全量 7 套 Web E2E
npm run typecheck && npm run test:unit && npm run test:p0 && npm run audit:bank
npm run build && npm run build:electron && npm run build:web
npm run test:v27 && npm run test:v28 && npm run test:v29 && npm run test:v30 && npm run test:v31 && npm run test:v33 && npm run test:v34 && npm run test:v35 && npm run test:win-runtime
npm run test:guards && npm run test:e2e:electron && npm run test:e2e:all

# 4. 打包 macOS Apple Silicon (.dmg / .zip) 或 Windows 11 x64 (.exe / .zip)（默认 --publish never）
npm run dist:mac
npm run dist:win
```

### 自动发版与质量门禁流水线（GitHub Actions）
- `.github/workflows/ci-quality.yml`：推送或 PR 自动在 `ubuntu-latest`（Node 24）运行 `typecheck`、`test:unit`（30 套件 242 用例）、`test:p0`、`audit:bank`、`build:web`、`test:v27`–`test:v35`、`test:guards`（8 大红线含 Guard 8 主包体积预算）、`build:electron && test:e2e:electron`（Electron 桌面编译与安全契约）、`test:e2e:specialized`（全 6 套专项 Playwright 旅程）以及 `test:e2e:buttons`（`320+` 项全站逐按钮魔鬼 E2E）。
- `.github/workflows/deploy-web.yml`：推送主分支自动部署最新 Web / PWA 工作台（含 `sw.js`）与 `landing.html` 展示页至 GitHub Pages。
- `.github/workflows/build-windows.yml`：推送或 PR 时在 `windows-latest` 实跑 `typecheck`、`build`、`test:unit`（30 套件 242 用例）、`test:win-runtime`（Win32 PowerShell+C# 守护 / `where.exe` / TCP 桥接 / 托盘策略）、`test:e2e:electron`（Windows 11 隔离 `userData` 集成冒烟）并执行 Windows 11 打包校验（`--publish never`、`GH_TOKEN: ""`）。
- `.github/workflows/release-all.yml`：推送 `v*.*.*` 标签并行构建 Windows 11 + macOS 桌面包，由 `scripts/extract-release-notes.mjs` 自动提取中文更新日志与安装包选型表，打包 `QingHe-StudyOS-browser-extension-${TAG}.zip` 与 `SHA256SUMS.txt` 并发布至 GitHub Releases。

---

## 本地隐私与跨设备免费云同步

- **100% 本地优先（Local-First）**：所有学习进度、FSRS 曲线、闪卡、错题本、作文练习归档、四科模考报告、已装军火库记录、离线 RAG 切片索引与破戒档案默认仅存于本机：
  - **macOS**：`~/Library/Application Support/qinghe-study-os/qinghe-study-state.json`（含最近 7 天自动滚动备份 `backups/`）
  - **Windows 11**：`%APPDATA%\qinghe-study-os\qinghe-study-state.json`（含最近 7 天自动滚动备份 `backups\`）
  - **Web / PWA** 使用 IndexedDB（`qinghe_study_os_idb_v1`）保存主档和 7 天滚动快照。Service Worker 将页面资源另存于 `qinghe-study-os-cache-v4.1.0-<revision>`。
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
- **`v3.4.0`（2026-12-27）**：本机 Gemini CLI 全平台防丢 PATH + 3 步一键智能配置向导（省钱推荐）与混合识图路由、数学二 3D 实验室扩容至 5 大场景（线代矩阵变换/特征向量 + 多元全微分切平面/梯度方向导数）、Blender 新增 3 套南大生物 3D 标本（80S 核糖体 / GPCR / 核小体，全系 7 套）、数学二每日 10 分钟计算手速道场（1,000 种子零误差验算）、第 6 套懒加载军火库「考研政治 150 易混多选陷阱库 + 5 大分析题万能框架」（全库 475 精编题）、357 天 · 51 周备考里程碑周历，以及全站 199 项逐按钮魔鬼验收。
- **`v3.5.0`（2026-12-27）**：严格零新增侧边栏一级菜单，上线考研英语一 30 分作文限时精批与逐句升格工作台（16 篇五档范文 + 实时词数标尺与 Chinglish 提醒 + 30 篇归档）、整套真题 PDF/文本智能拆卷一键组套开考、本周备考战报 1080×1840 零水印高颜值长图 PNG 微信复盘，基础资料库扩容至 116 条数二公式与反例 + 82 句英一长难句并接入轻量化分页（全库 7,714 条 KaTeX 0 错），补齐真实 `BrowserBridgeManager` 回环单测与 357 天满载性能/混沌韧性压测（13 套件 96 单测），升级全站 225+ 按钮魔鬼 E2E，并正式将 `2e8a830` 主题切换与页面关闭瞬时落盘热修打入双端桌面安装包。
- **`v3.6.0`（2026-12-27）**：完成 5 大次级路由 + 17+ 重型弹窗/3D 实验室 + 7 大无循环 Vendor 精细按需拆包，首屏主包由 ~5.2 MB 直降 71% 至 **~1.44 MiB（`<1.5 MB`）** 并新增 **Guard 8（`<= 1.80 MiB`）** 永久防回归门禁（升级为 8 大红线）；上线纯离线 **A4 双栏数二 116 公式/反例口袋打印册** 与 **A4 英一 82 长难句 + 16 篇范文口袋打印册**（离线 KaTeX MathML 零 CDN）；升级 `public/sw.js` 离线缓存懒加载分片，补齐 MV3 伴侣扩展与双打印册单测（全仓 15 套件 / 104 用例），并将全站逐按钮魔鬼 Playwright E2E 扩充至 240 项检查。
- **`v3.7.0`（2026-12-27）**：上线真数据交互式第一课新手引导（无需先配 AI），完善闪卡续练、本轮复现与当日去重计数、错题专练与退出未交卷保护，强化正式档安全保存与离线打开能力。
- **`v3.8.0`（2026-12-28）**：上线第一周学习规划、错题/薄弱点定向复习与断学分天补学、全真模考中断恢复、脱敏 JSON/云备份（不携带设备凭据）与哥哥周报单次预览授权，升级双平台独立发布流程。
- **`v3.9.0`（2026-12-28）**：严格守住 6 项一级主导航与 Guard 8 主包预算，上线 **英语一 30 分小三门实战舱**（完形 10 篇 / 新题型 10 篇 / Part C 翻译 10 套 50 句，补齐英语一全 100 分闭环）、**错题 FSRS 遗忘复刷 + 一题三变通关**（数二 12 讲离线精确参数变式 + 英/生/政同考点变式）、**4 源沉浸挖空带背 & 磨耳朵**、**考场单题耗时热力图 + 3 套 2024/2025/2026 仿真套卷**（全库扩至 **511 精编题**）、**高数 2D 纯 Canvas 动态画板**（泰勒 / ODE 斜率场 RK4 / 黎曼和）、**南大生物米氏/双倒数酶动力学与 12 组矢量实验图谱判读**，以及 **10 套 Blender 生物 3D 标本（45 热点，新增 CRISPR-Cas9 / 叶绿体光合链 / RNA 聚合酶 II）+ 7 条循环机理微动画**；全库经 `audit:bank` 验证 **8,248 条 KaTeX 表达式 0 错**，Vitest 单测扩至 **25 套件 / 198 用例**。
- **`v3.10.0`（2026-12-28）**：上线 **零服务器局域网 4 合 1 手机伴侣双向同步**（新增错题 1/3/7/21 天快刷、夜间磨耳朵听背与今日任务勾选一键幂等合并）、**Win11 防分心守卫 2.0**（关闭主窗口最小化托盘保活 + 专注白名单独占模式兼顾网课标题放行 + 番茄钟结束后温和 20-20-20 护眼补水提醒且绝不打断考试）及 **AI 每周复盘教练 + 下周计划补丁**（聚合近 7 日耗时黑洞、5 维错因 DNA 与 FSRS 遗忘风险 Top 5，支持补丁预览、幂等一键应用与一键无损撤回）；Vitest 单测扩至 **28 套件 / 222 用例**，8 大永久防回归门禁全绿。
- **`v4.0.0` 旗舰封顶版（2026-12-28）**：将全仓剩余 6 个 2,800–5,100 行巨型文件彻底拆解为 **48 个零循环依赖子模块**（`FlashcardView` 4,151→455 / `AnalyticsView` 3,022→362 / `DashboardView` 2,862→621 / `electron/lanSnapBridge` 5,129→713 / `electron/main` 3,008→706 / `src/services/exportService` 3,088→31，总协调层 21,260→2,888 行，瘦身 **-86.4%**，主包稳控 **`1.55 MiB <= 1.80 MiB`**）；新增 **Electron 桌面自动化集成测试**（`tests/e2e/electron-desktop.spec.mjs`，**11/11 PASS**，隔离临时目录零触碰本机档案），通过 `scripts/run-all-e2e.mjs` 将 **6 套专项 Playwright 旅程与 300+ 项全站逐按钮魔鬼回归** 统一合流 `.github/workflows/ci-quality.yml`，完成 28 考研全闭环旗舰封顶。
- **`v4.1.0` 实用度与 Windows 云端真跑闭环版（2026-12-28）**：将 `.github/workflows/build-windows.yml`（`windows-latest`）升级为真机自动化验证流水线，新增 `scripts/test-win-runtime.mjs` 实跑 **30 套件 242 单测**、**PowerShell+C# Win32 前景守护与 0 僵尸进程**、**Windows PATH/`where.exe`**、**真实 TCP 局域网/扩展桥接**、**Win32 托盘策略**与**隔离 `userData` Electron 集成冒烟**；打通纯离线零依赖 **`.docx`（章节/表格）& `.pptx`（按页正文/备注与 `[课件名 · Slide X]` BM25 RAG 引用）** 与 **扫描版 PDF 自动检测（`< 25` 字/页）+ `ScannedPdfPageModal` 逐页高清转图识题**；升级桌面 **全局框选截屏收题快捷键（`Alt+Shift+Q` / `⌘+Shift+Option+Q`，Lv.3 锁屏禁用，Web 端保留 `Ctrl+V`）**、**清爽日常 vs 全功能专业双模式（`uiDensityMode`，6 项一级主导航零膨胀）**、**局域网伴侣 Win11 防火墙一键排障**与**升级前保险备份快捷按钮**。
