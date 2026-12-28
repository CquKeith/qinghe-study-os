# AGENTS.md — AI Coding Guide for 青禾学律 · QingHe StudyOS (`v4.1.0`)

This file is the authoritative engineering manual for AI coding assistants (**Antigravity**, **Gemini CLI**, **Codex**, **Claude Code**, etc.) collaborating on `CquKeith/qinghe-study-os`. Read the relevant sections before editing code so every change preserves visual quality, KaTeX correctness, Web/Desktop parity, Electron OS safety, zero-cycle modularity, and the 8 permanent anti-regression redlines.

---

## 1. Project Identity & Tech Stack

- **Product**: **青禾学律 · QingHe StudyOS (`v4.1.0` Practical & Cloud-Windows Verification Edition)** — a 100% Local-First, Tri-Platform (**macOS Apple Silicon + Windows 11 x64 + Offline-Installable Web/PWA**) self-discipline study workbench built for 2028 Kaoyan (Nanjing University Biology: Math II + English I + NJU Biology + Politics). Building on Wave 13's full-stack zero-cycle decomposition (48 cohesive modules, 0 circular imports, main entry `<= 1.80 MiB`), Wave 14 (`v4.1.0`) adds **Cloud Windows 11 Automated Runtime Verification** (`scripts/test-win-runtime.mjs` + `.github/workflows/build-windows.yml` running `test:unit`, live PowerShell+C# Win32 daemon, Windows PATH/`where.exe`, live TCP bridges & isolated `userData` Electron E2E on `windows-latest`), **Pure-Offline Zero-Dependency `.docx`/`.pptx` Parsing + `[课件名 · Slide X]` BM25 RAG Citations + Scanned PDF Auto-Detection (`< 25` chars/page) & Page-to-PNG AI Ingest Modal (`ScannedPdfPageModal`)**, **Global Screen-Snip Question Capture** (`electron/ipc/screenCapture.ts`, `Alt+Shift+Q` / `⌘+Shift+Option+Q`, strictly blocked during Lv.3 exam lock, Web `Ctrl+V` paste preserved), **Clean vs Pro UI Density Mode (`uiDensityMode`, keeping 6 primary sidebar routes)**, **LAN Companion Win11 Firewall One-Click Troubleshooter**, and **Pre-Upgrade Safety Backup CTA**, alongside the complete 28 Kaoyan closed loop (**511 Audited Questions**, **English I Full 100-Pt Coverage**, **4-in-1 LAN Mobile Companion**, **Win11 Focus Guard 2.0**, **AI Weekly Review Coach + Undoable Patch**, **Mistake FSRS + 3-Variant Mastery**, **4-Source Cloze Recitation**, **Per-Question Timing Heatmap**, **Math II 2D/3D Labs**, **NJU Bio Enzyme Kinetics + 12 SVG Assays**, **10 Blender 5.3 Bio 3D Specimens + 7 VP9 Micro-Animations**, **A4 Pocket Print Handbooks**, **Local Gemini CLI Wizard**, **Whole-Paper Splitter**, **1080×1840 Weekly Report PNG**, **Math II 10-Min Calc Drill**, **51-Week Milestone Calendar**, **Offline BM25 RAG**, **NJU Bio Voice Re-Exam Simulator**, **MV3 Companion Extension**, and **`landing.html`**).
- **Live Web / PWA Workbench**: `https://cqukeith.github.io/qinghe-study-os/`
- **Live Open-Source Product Showcase**: `https://cqukeith.github.io/qinghe-study-os/landing.html`
- **GitHub Repository**: `https://github.com/CquKeith/qinghe-study-os`
- **Stack**:
  - Frontend: React 19, TypeScript 5.7, Vite 6 (multi-page `index.html` + `landing.html`; **fine-grained code-splitting architecture**: eager `DashboardView` + 5 `React.lazy` secondary main routes + 22+ `React.lazy` modals/labs wrapped in zero-dependency dual-theme `ViewFallback`, **7 acyclic vendor chunks** (`vendor-react`, `vendor-katex`, `vendor-recharts`, `vendor-pdfjs`, `vendor-motion`, `vendor-icons`, `vendor-three`) + **8 isolated lazy data chunks** (6 `arsenal-*` packs + `arsenal-eng1-small3` + `arsenal-mock-papers`), main entry `index-*.js <= 1.80 MiB` Guard 8 budget), Tailwind CSS v4 (`@tailwindcss/vite`), Three.js 0.188 (`OrbitControls` + `GLTFLoader`), KaTeX 0.19, `pdfjs-dist`, Recharts, `motion`, `@phosphor-icons/react`
  - Offline Web & Storage: Native IndexedDB (`qinghe_study_os_idb_v1` with `state` + `backups`, legacy `localStorage` v3/v4 migration, Web 7-day rolling snapshots, immediate theme-toggle & `pagehide`/`beforeunload` persistence flush `2e8a830`). `public/sw.js` precaches HTML, JS (including lazy chunks), CSS and WOFF2 fonts in `qinghe-study-os-cache-v4.1.0-<revision>`. Video and 3D model files load on demand. Keep the 6-route mobile bottom navigation below 768px.
  - Testing, Guards & CI: Vitest 5 (**30 suites / 242 unit tests** under `src/__tests__/`), **Cross-Platform & Real Windows 11 Runtime Verification** (`scripts/test-win-runtime.mjs`, `npm run test:win-runtime`, 5/5 PASS; live Win32 PowerShell+C# daemon / `where.exe` / TCP bridges / tray policy on `windows-latest`), **Cross-Platform Electron Desktop E2E** (`tests/e2e/electron-desktop.spec.mjs`, compiled security contract + isolated Win/macOS `_electron` launch/tray/state-backup checks, zero touch on host profile), **6 specialized Playwright Web journeys** (`first-week`, `daily-study`, `quiz-journey`, `exam-recovery`, `backup-weekly`, `pwa-offline`) orchestrated via `scripts/run-all-e2e.mjs` (`npm run test:e2e:specialized` / `test:e2e:all`), **full-site `320+` check Playwright every-button E2E audit** (`tests/e2e/button-audit.spec.mjs`, 3 viewports, Light/Dark, `landing.html`, 5 lazy routes, 3 A4 pocket handbooks, strict 6-item sidebar & input keyboard isolation), versioned regression suites (`test:p0`, `test:v27`–`test:v35`), **8 Permanent Anti-Regression Guards** (`npm run test:guards`, incl. Guard 8 bundle size budget `<= 1.80 MiB`), localized Chinese Release Notes generator (`scripts/extract-release-notes.mjs`), and GitHub Actions CI Quality Gate (`.github/workflows/ci-quality.yml`) + Windows 11 Runtime Gate (`.github/workflows/build-windows.yml`)
  - Desktop Shell: Electron 34, `esbuild` (`dist-electron/main.cjs` + `dist-electron/preload.cjs`), `electron-builder` 25 (`electron-builder.yml` with `publish: null`)
  - Browser Companion: Chrome / Edge Manifest V3 (`browser-extension/`) talking exclusively to Electron's strict `127.0.0.1` loopback HTTP bridge (`electron/browserBridge.ts`)
  - Persistence: Local-First JSON (`qinghe-study-state.json` + 7-day `backups/` on Electron; IndexedDB `qinghe_study_os_idb_v1` + lightweight theme pointer on Web), pure-offline BM25 Local Study RAG cache (`qh_local_rag_index_v1`), optional zero-cost Cloud Sync (Jianguoyun WebDAV / GitHub Private Gist).

---

## 2. Directory & File Ownership Map (`v3.3.0` – `v4.1.0` Full Zero-Cycle Modular Sync)

```text
qinghe-study-os/
├── index.html                   # Primary StudyOS Workbench entry (dist-web/index.html)
├── landing.html                 # Standalone Botanical Open-Source Product Showcase (dist-web/landing.html, v4.1.0)
├── vitest.config.ts             # Vitest 5 unit test configuration (@ alias, src/__tests__/**/*.test.ts)
├── public/
│   ├── sw.js                    # Offline-First PWA Service Worker (cache bucket: qinghe-study-os-cache-v4.1.0-<revision>, precaches HTML/JS/CSS/fonts, strict bypass for non-GET / external APIs / loopback bridges)
│   ├── manifest.webmanifest     # PWA install manifest (icons, standalone display, theme color)
│   └── assets/
│       ├── 3d/                  # 11 Blender 5.3.0 matte-lab .glb models (10 NJU Bio specimens + 1 terrarium):
│       │                        #   v3.0 (5): dna_helix, atp_synthase, mitochondria_etc, protein_fold, arabidopsis_terrarium (each <= 500 KB)
│       │                        #   v3.4 (3): ribosome_80s (129.4 KB), gpcr_complex (211.5 KB), nucleosome (168.4 KB) (each <= 250 KB)
│       │                        #   v3.9 (3): crispr_cas9 (129.7 KB), chloroplast_ps (168.2 KB), rna_pol2 (104.1 KB) (each <= 250 KB)
│       └── media/               # 7 looping VP9 mechanism WebMs (v3.0: oxphos-proton-pump, lac-operon-switch, polar-double-integral;
│                                #   v3.9 <= 250 KB: dna-replication-fork, pcr-amplification, shell-vs-disk-volume, matrix-eigen-deform) + 30s qinghe-showcase.webm
├── browser-extension/           # Chrome / Edge Manifest V3 companion extension (v4.1.0; 127.0.0.1 loopback pairing, Bilibili ?t=N frame capture, admin-free focus tab guard)
├── electron/
│   ├── main.ts                  # Lean Main process orchestrator: window/tray lifecycle, IPC registration, screen-snip controller & static safety contracts
│   ├── ipc/                     # Zero-cycle Electron IPC sub-modules (8 files):
│   │   ├── appAssets.ts         # Icon/asset path resolution & Tray/Dock icon helpers
│   │   ├── examLockCurtains.ts  # 800ms Lv.3 exam-lock watchdog & multi-monitor dark curtain windows
│   │   ├── hudWindow.ts         # Frameless always-on-top floating HUD window manager (#/hud)
│   │   ├── stateStore.ts        # Atomic JSON persistence, ordered write queue & 7-day rolling daily backups
│   │   ├── localVault.ts        # authorizedVaultRoots fs.realpath sandbox, directory scan (incl. .docx/.pptx/.pdf/.md/.txt) & safe Markdown export
│   │   ├── networkHandlers.ts   # webhook:send & cloud:request SSRF/timeout/size-cap proxy handlers
│   │   ├── systemHandlers.ts    # powerMonitor idle/power events, shell.openExternal & system info IPC
│   │   └── screenCapture.ts     # v4.1.0 Global screen-snip question capture (Alt+Shift+Q / Cmd+Shift+Alt+Q), frozen sandbox overlay, crop clamping & Lv.3 exam-lock hard block
│   ├── preload.ts               # contextBridge exposing window.qingheDesktop (DesktopBridgeAPI)
│   ├── trayManager.ts           # Pure close-to-tray interception policy (`shouldInterceptCloseToTray`) & dynamic tray menu builder (`buildTrayMenuTemplate`, zero runtime Electron deps)
│   ├── monitor.ts               # Cross-platform foreground monitor (AppleScript / persistent low-CPU Win32 PowerShell daemon),
│   │                            # studyTitleWhitelist, whitelistOnlyDuringFocus guard (`classifyWindow`), PROTECTED_PROCESSES, atomic hosts block/restore
│   ├── geminiCliSetup.ts        # Cross-platform augmented PATH (macOS Homebrew/NVM/Volta/Bun/fnm/zsh + Win11 APPDATA/nodejs/NVM/Scoop),
│   │                            # zero-secret fs.stat inspection, strict npm whitelist installer (@google/gemini-cli + lock), terminal OAuth launcher & temp PNG cleanup
│   ├── lanSnapBridge.ts         # Lean 713-line LAN 4-in-1 bridge orchestrator (5,129 -> 713): ephemeral HTTP server & /api/fsrs/* + /api/companion/* route dispatch
│   ├── lan/                     # v4.0.0 Zero-cycle LAN companion sub-modules (4 files):
│   │   ├── qrEncoder.ts         # Zero-dependency ISO 18004 QR SVG encoder (V1-V8 ECC-M)
│   │   ├── lanSecurity.ts       # 24-hex session token, crypto.timingSafeEqual auth, magic-byte & 413 payload guards
│   │   ├── companionPayloads.ts # Snapshot/sync validation, reviewId/mutationId dedup & normalized payload builders
│   │   └── mobileCompanionHtml.ts # Self-contained 4-in-1 mobile companion HTML/CSS/JS UI (photo / FSRS / mistakes / audio+tasks)
│   └── browserBridge.ts         # Strict 127.0.0.1-only loopback HTTP bridge (port 47821 / ephemeral fallback), 32-hex timingSafeEqual token, chrome/edge-extension CORS, /api/health|focus-state|capture-note
├── src/
│   ├── main.tsx                 # React 19 entry + Web-only Service Worker registration (pwaService)
│   ├── landing/                 # Standalone product showcase assets (zero CDN, Light + Deep Forest Dark toggle, 30s VP9 video controls)
│   │   ├── main.ts              # Theme persistence, chapter-seek showcase video controls, copyable AI quickstart
│   │   └── landing.css          # Botanical Precision Light + Deep Forest Dark standalone showcase styling
│   ├── __tests__/               # Vitest unit tests, no external network calls
│   │   ├── fsrs-planner.test.ts         # FSRS memory scheduling, 4-subject 500pt mock & radar ROI (0-NaN), stage-aware planner
│   │   ├── storage-migration.test.ts    # P0 formal vs demo (116 formulas / 82 sentences / 16 essays), v3->v4 migration & pre-switch backups
│   │   ├── storageIdb.test.ts           # Native IndexedDB >6MB round-trip, legacy localStorage migration, 7-day rolling snapshots, failed read and write protection
│   │   ├── lanFsrsSync.test.ts          # Live loopback LAN Bridge /api/fsrs/due & /api/fsrs/sync auth/400/200/reviewId dedup & FSRS merge
│   │   ├── import-dna-rag.test.ts       # JSON/MD/CSV question import + KaTeX guard, Anki/TSV/CSV vocab import, Mistake DNA, bilingual BM25 RAG
│   │   ├── gemini-bridge-interview.test.ts # 12-tier 48-model Auto-Probe, 429/503 parser & failover, QR SVG + BrowserBridge, Interview simulator
│   │   ├── geminiCliSetup.test.ts       # macOS/Win11 buildAugmentedPath, zero-secret OAuth stat inspect, npm whitelist & lock, temp PNG unlink, hybrid routing
│   │   ├── calcDrillEngine.test.ts      # 1,000-seed × 6-category (6,000 Qs) independent 0-error verification + KaTeX + Scene 4/5 math identities
│   │   ├── essayGrader.test.ts          # v3.5.0 8 extra Band-5 templates, word-count ruler, Chinglish/spelling diagnostics, honest offline/live 4-dim grading & 30-item archive
│   │   ├── paperSplitter.test.ts        # v3.5.0 parseWholeExamPaper multi-format splitting, formula-aware options, end-of-paper answer backfill, KaTeX guard & dedup
│   │   ├── reportCardCanvas.test.ts     # v3.5.0 computeWeeklyReportMetrics (0-NaN zero-start & active), 6 ROI advice branches, Light/Dark 1080×1840 Canvas & clipboard fallback
│   │   ├── browserBridge.test.ts        # v3.5.0 Real BrowserBridgeManager 127.0.0.1:0 loopback OS binding, 403/401/400/413/200 protocol, token rotation & clean port release
│   │   ├── fullLoadPerf.test.ts         # v3.5.0 357-day full-load (~3.9 MB: 2,000 FSRS + 300 mistakes + 30 mocks + 6 packs + 120 RAG) perf budgets & chaos self-healing
│   │   ├── exportHandbooks.test.ts      # v3.6.0 A4 two-column Math II 116-formula & Eng1 82-sentence + 16-essay offline KaTeX MathML pocket print handbooks
│   │   ├── browserExtension.test.ts     # Chrome/Edge MV3 manifest/version sync, minimal permissions, zero-telemetry, icon PNG magic & JS syntax audit
│   │   ├── desktopStorage.test.ts       # Temporary files, archive validation, recovery and ordered writes
│   │   ├── quizGrading.test.ts          # Reference answers and unrecognized attachments
│   │   ├── flashcardRound.test.ts       # Round resumption, retries, daily counts and midnight rollover
│   │   ├── dailyStudy.test.ts           # v3.8.0 First-week planner, targeted review IDs and backlog redistribution
│   │   ├── examRecovery.test.ts         # v3.8.0 Quiz switch guard, full mock draft recovery and timer lock
│   │   ├── portableBackup.test.ts       # v3.8.0 Credential-free JSON/Gist backup and weekly family consent
│   │   ├── eng1SmallThree.test.ts       # v3.9.0 10 cloze (100 blanks) / 10 new-type (50 blanks) / 10 Part C (50 sentences) & offline translation scorer
│   │   ├── mistakeVariantCloze.test.ts  # v3.9.0 Mistake FSRS 1/3/7/21d schedule, 12-node offline Math II variants, honest fallback & KaTeX-safe cloze segments
│   │   ├── examTimingPapers.test.ts     # v3.9.0 analyzeExamTiming (0-NaN, Top-3 blackholes) & 36 simulated 2024/2025/2026 questions KaTeX/dedup audit
│   │   ├── math2dBioAssay.test.ts       # v3.9.0 Taylor/RK4 ODE/Riemann accuracy, 4 enzyme inhibition laws & 12 SVG bio assay cases KaTeX audit
│   │   ├── guardV2.test.ts              # v3.10.0 Win11 Guard 2.0 (14 tests): whitelistOnlyDuringFocus, close-to-tray policy, tray menu & exam-safe eye-care gate
│   │   ├── lanCompanionSync.test.ts     # v3.10.0 4-in-1 LAN companion (4 tests): mistake/task/audio snapshot caps, markdown/LaTeX clean, idempotent apply & live /api/companion/* HTTP
│   │   ├── weeklyCoach.test.ts          # v3.10.0 AI Weekly Review Coach (6 tests): 0-NaN zero-start, 7d blackholes/DNA/FSRS top-5, idempotent patch apply/undo & honest AI attribution
│   │   ├── officeDocAndScanPdf.test.ts  # v4.1.0 Pure offline .docx/.pptx parsing (STORE/DEFLATE & node:zlib fallback), Slide 1..10 natural sort + BM25 RAG Slide citations, hardened ZIP security & scanned PDF (<25 chars/page) boundaries
│   │   └── screenSnipAndUx.test.ts      # v4.1.0 Screen-snip shortcut sanitization, crop rect clamping, Lv.3 lock block, Node-safe controller, Win11 firewall PowerShell command builder & uiDensityMode hydration
│   ├── types/
│   │   ├── index.ts             # Single source of truth for ALL shared TS contracts (incl. LAN FSRS, GeminiCli*, ArsenalPackId 6 packs, Interview*) & DesktopBridgeAPI
│   │   └── vite-env.d.ts        # Vite & asset module declarations
│   ├── styles/
│   │   └── index.css            # Botanical Precision Light + WCAG-AA Deep Forest Dark CSS tokens, responsive helpers & KaTeX/Recharts overrides
│   ├── data/
│   │   ├── seedData.ts          # v4 Formal Zero-Start default + explicit Demo factory + OFFICIAL_CATALOG_REVISION
│   │   ├── math2Bank.ts         # Math II: 12 nodes, 60 base audited questions, 116 FormulaItems (56 base + 60 extra)
│   │   ├── math2FormulasExtra.ts# v3.5.0 +60 high-yield Math II counterexamples & secondary theorems (fm-m2-57..116, pure .latex KaTeX verified)
│   │   ├── english1Bank.ts      # English I: 8 nodes, 42 base audited questions (6 passages), 168 vocab, 82 sentences (32+50), 16 essays (8+8)
│   │   ├── eng1SentencesExtra.ts# v3.5.0 +50 high-difficulty Kaoyan Eng1 long sentences across 6 themes (ls-eng-33..82, 0 dupes, 0 raw **)
│   │   ├── eng1EssaysExtra.ts   # v3.5.0 +8 Band-5 Eng1 essay templates (essay-a-5..8 & essay-b-5..8, ideal Kaoyan word bands, 0 raw **, 0 Emoji)
│   │   ├── bioPoliticsBank.ts   # NJU Biology (10 nodes / 30 base Q / 45 terms) + Politics (8 nodes / 24 base Q)
│   │   ├── bioPathwayData.ts    # NJU Bio Lab: 34-node / 40-edge metabolic network, 8 classic perturbations, 12 rate-limiting enzyme quiz slots, 6 base experimental design scenarios
│   │   ├── bioAssayKineticsData.ts # v3.9.0 NJU Bio Enzyme Kinetics (4 inhibition modes) & 12 procedural SVG assay troubleshooting cases (4 WB / 3 PCR / 2 ChIP-Luc / 3 FACS)
│   │   ├── eng1SmallThree.ts    # v3.9.0 Strictly lazy chunk (arsenal-eng1-small3): 10 cloze (100 blanks), 10 new-type (50 blanks), 10 Part C translation (50 sentences) + offline scorer
│   │   ├── mockYearPapers.ts    # v3.9.0 Strictly lazy chunk (arsenal-mock-papers): 3 simulated 4-subject year packs (2024/2025/2026 = 36 original Qs -> 511 total)
│   │   ├── lab3dData.ts         # 3D Math II base scenes (3), NJU Bio GLB anatomy models (10 total: 4 v3.0 + 3 v3.4 + 3 v3.9, 45 hotspots), and embedded mechanism WebM metadata (7 nodes)
│   │   ├── math3dExtraData.ts   # v3.4.0 Extra Math II 3D Scenes (Scene 4 linear_eigen_quadric + Scene 5 multivar_tangent_grad) & analytical linear/vector math engine
│   │   ├── interviewScripts.ts  # 3 authentic NJU School of Life Sciences Re-Exam tracks (en_intro, 3 Nature/Cell abstracts, agronomy_pressure)
│   │   ├── supplementBank.ts    # 64 supplemented high-yield Kaoyan questions (SUPPLEMENT_QUESTIONS -> 220 base total)
│   │   └── arsenal/             # Official Super Content Arsenal (6 strictly lazy dynamic-import packs):
│   │       ├── index.ts         # ARSENAL_PACK_CATALOG (6 packs) + async loadArsenalPack() dynamic import registry
│   │       ├── eng1Vocab1200.ts # 1,200 unique Kaoyan Eng1 words across 30 Lists (40/list), IPA, roots, examples
│   │       ├── eng1Readings14.ts# 14 new Economist/Nature/Science passages (-> 20 total), 60 Qs, 100% verbatim highlightSentence
│   │       ├── math2Mother40.ts # 45 Math II multiSolution mother Qs (-> 125 total) across all 12 nodes
│   │       ├── njuBio500Cards.ts# 500 unique deep NJU Biology flashcards (0 dupes vs base, KaTeX Rules A & B)
│   │       ├── njuBioExp20.ts   # 14 new NJU Biology experimental design paradigms (-> 20 total)
│   │       └── politicsTraps150.ts # v3.4.0 150 deduplicated Politics multi-choice trap Qs (马原35/新思想45/史纲35/思修20/时政15) + 5 universal analysis frameworks (Q34–38)
│   ├── services/
│   │   ├── ai/                  # Zero-cycle modular AI engine (re-exported 100% by thin barrel src/services/aiAgent.ts):
│   │   │   ├── geminiModels.ts  # Model generation parsing, latest-gen ranking, 12-tier Auto-Probe, 429/503 parser, failover picker & DEFAULT_GEMINI_CLI_MODEL_OPTIONS
│   │   │   ├── providers.ts     # Gemini / OpenAI HTTP+SSE streaming clients, 503 retry + failover, Desktop Gemini CLI bridge + v3.4.0 geminiCliHybridImageViaApi hybrid routing
│   │   │   ├── offlineEngines.ts# Honest offline grading, paper OCR fallback, 160+ word glossary, Feynman offline engine, truncateLatexSafe
│   │   │   ├── studyTasks.ts    # Live-LLM + offline-fallback orchestrators (syllabus, grading, variants, Feynman, OCR, word lookup)
│   │   │   ├── interviewEngine.ts # askInterviewFollowUpStream & evaluateInterviewSession (streaming + NJU Biology offline fallback)
│   │   │   ├── essayGrader.ts   # v3.5.0 analyzeEnglishEssay (word ruler + Chinglish/spelling diagnostics) & gradeEnglishEssayStream (live AI + honest offline 4-dim grading & sentence upgrades)
│   │   │   └── weeklyCoach.ts   # v3.10.0 AI Weekly Review Coach (deterministic 7d timing/DNA/FSRS top-5 baseline + optional AI polish + idempotent next-week schedule patch apply & lossless undo)
│   │   ├── aiAgent.ts           # Thin 64-line backward-compatible barrel re-exporting all src/services/ai/* APIs
│   │   ├── lanCompanionSync.ts  # v3.10.0 Pure 4-in-1 LAN mobile companion snapshot builder (40 mistakes / 25 tasks / 40 audio) & mutationId-idempotent applier
│   │   ├── essayArchive.ts      # v3.5.0 Quota-safe localStorage essay practice archive (qh_essay_practice_archive_v1, 30-item cap, corrupt JSON self-healing)
│   │   ├── reportCardCanvas.ts  # v3.5.0 Pure-frontend 2× HiDPI (1080×1840) Light/Dark Botanical Weekly Report Card PNG generator, downloader & clipboard exporter
│   │   ├── calcDrillEngine.ts   # v3.4.0 Deterministic mulberry32 + exact Rational arithmetic generator & grader for 6 Math II core calculation categories (19 sub-templates)
│   │   ├── mistakeVariantEngine.ts # v3.9.0 Mistake FSRS 1/3/7/21d schedule, 12-node offline Math II 3-variant engine, AI/honest-offline variants & KaTeX-safe cloze segmenter
│   │   ├── examTimingAnalytics.ts # v3.9.0 Per-question timing heatmap, 6-type benchmark ratings (fast/normal/slow/blackhole), Top-3 blackholes & pacing advice (0-NaN)
│   │   ├── idbStorage.ts        # v3.3.0 Native IndexedDB wrapper (qinghe_study_os_idb_v1: state + backups object stores, safe fallback)
│   │   ├── pwaService.ts        # v3.3.0 Web-only Service Worker registration, update discovery (qh:sw-update-available) & SKIP_WAITING activator
│   │   ├── fsrs.ts              # FSRS memory curve, flashcard scheduling, quiz, 4-subject 3h full mock exam assembly & 500pt NJU radar/ROI summary
│   │   ├── planner.ts           # Stage-aware dynamic daily scheduler (foundation/reinforcement/sprint)
│   │   ├── localRag.ts          # Pure-offline bilingual BM25 (k1=1.5, b=0.75) chunker, inverted index, [file · P.X/§Sec] citations & localStorage cache
│   │   ├── questionBankImport.ts # JSON / Markdown / CSV batch importer + v3.5.0 Whole-Paper Exam Splitter (parseWholeExamPaper, SAMPLE_WHOLE_EXAM_PAPER, formula-aware options, answer backfill & KaTeX guard)
│   │   ├── vocabImport.ts       # Pure-JS Anki .apkg ZIP & TSV/CSV/TXT deck parser (HTML strip, phonetics, KaTeX Rule B, dedup)
│   │   ├── mistakeDna.ts        # 5-dimension Mistake DNA auto-tagger, clustering (0-NaN) & 15-min surgical drill assembler
│   │   ├── documentParser.ts    # Offline pdfjs-dist PDF (up to 120 pages, scanned PDF <25 chars/page auto-detect + PNG page renderer) / .docx / .pptx / MD / TXT parser + chapter extraction
│   │   ├── officeZipParser.ts   # v4.1.0 Zero-dependency hardened ZIP + Office OpenXML (.docx headings/tables & .pptx slides/notes) parser with DecompressionStream + node:zlib fallback
│   │   ├── ambientAudio.ts      # Offline Web Audio procedural soundscape synthesizer (rain/library/forest/alpha)
│   │   ├── exportService.ts     # Thin 31-line backward-compatible barrel (3,088 -> 31) re-exporting all 14 export APIs from src/services/export/*
│   │   ├── export/              # v4.0.0 Zero-cycle export sub-modules (6 files):
│   │   │   ├── exportHelpers.ts          # Shared HTML escaping, offline KaTeX MathML rendering, file download & sanitization helpers
│   │   │   ├── mistakePaperExporter.ts   # Printable A4 mistake paper HTML builder & downloader
│   │   │   ├── markdownNotesExporter.ts  # Obsidian-ready Markdown study notes exporter
│   │   │   ├── preExamBookletExporter.ts # Pre-exam 7-day A4 2-column foldable pocket booklet generator
│   │   │   ├── math2HandbookExporter.ts  # A4 2-column Math II 116-formula & counterexample offline KaTeX MathML pocket handbook
│   │   │   └── eng1HandbookExporter.ts   # A4 Eng1 82-long-sentence + 16-Band-5-essay offline pocket handbook
│   │   ├── webhookNotifier.ts   # Feishu / WeCom / DingTalk / Custom JSON social supervision webhook sender
│   │   ├── cloudSync.ts         # Jianguoyun WebDAV & GitHub Private Gist snapshot push/pull (credential sanitization)
│   │   ├── updateChecker.ts     # Silent session-cached GitHub Releases checker (`v4.1.0`, `qh_github_latest_release_cache_v41`) & semver comparator
│   │   ├── storage.ts           # Load and save v4 state in Electron JSON / Web IndexedDB, migrate v3
│   │   ├── studyArchive.ts      # Shared archive version and shape checks for Web and Electron
│   │   └── desktopBridge.ts     # Renderer-side Electron IPC wrapper (incl. LAN FSRS + 4-in-1 companion, tray persistence, browser-bridge, gemini-cli inspect/install/login) + safe Web fallbacks
│   ├── store/
│   │   ├── useStudyStore.tsx    # Lean React Context state orchestrator (incl. LAN FSRS live listener, startCustomPaperQuiz & 2e8a830 immediate theme/pagehide/beforeunload flush)
│   │   └── slices/              # Zero-cycle domain slices:
│   │       ├── profileBackupSlice.ts    # Formal/demo switching, pre-switch backup, Desktop + Web IDB 7-day rolling backups, JSON import/export
│   │       ├── supervisionSyncSlice.ts  # Foreground monitor, exam lock, AFK idle guard, webhooks, cloud sync, AI probe, browser bridge sync
│   │       ├── vaultRagArsenalSlice.ts  # Local folder vault scan/read/sync, offline BM25 RAG index/search, 6-pack lazy Arsenal install
│   │       ├── assessmentQuizSlice.ts   # Quiz/exam/full-mock/Mistake DNA/paper OCR/batch import + startCustomPaperQuiz + v3.9.0 reviewMistakeFsrs & recordMistakeVariantPass + interview records
│   │       ├── flashcardsFeynmanSlice.ts# FSRS flashcards, applyPhoneFsrsReviews (idempotent reviewId dedup), Feynman tutor hooks & A4/Obsidian exports
│   │       ├── storeHelpers.ts          # Shared pure state/date/toast helpers
│   │       └── studyContextTypes.ts     # Typed StudyContextValue contract
│   └── components/
│       ├── layout/              # AppShell.tsx (Demo strip + PWA update banner + Mobile top/bottom 6-route nav + Quickstart ? + InterviewModal), Sidebar.tsx (STRICTLY 6 primary nav items)
│       ├── dashboard/           # Lean 621-line DashboardView.tsx orchestrator (2,862 -> 621; full vs focus_first, 51-week strip, WeeklyReportModal trigger, A4 booklet CTA), BotanicalGreenhouseCard.tsx
│       │   └── panels/          # v4.0.0 Zero-cycle Dashboard sub-modules (10 files): types.ts, dashboardHelpers.ts, IdleAutoPauseBanner.tsx, MinimalFocusModePanel.tsx, HeroTelemetryCardsPanel.tsx, FlashcardsAndHeatmapPanel.tsx, StudyContractAndRescuePanel.tsx, TodayTasksQueuePanel.tsx, SupervisionTakeoverCardPanel.tsx, WeeklyRhythmAndAssessmentsPanel.tsx
│       ├── curriculum/          # CurriculumView.tsx + ScannedPdfPageModal.tsx (v4.1.0 scanned PDF page-to-PNG AI ingest modal), Eng1SmallThreeModal.tsx (v3.9.0 30-pt Cloze/NewType/Part C lazy modal), BioAssayKineticsLab.tsx (v3.9.0 Enzyme Kinetics + 12 SVG assays), EssayWritingStudioModal.tsx (30-pt essay studio), ArsenalManagerModal.tsx (6 packs + 5 Politics frameworks), BioPathwayLab.tsx, ExperimentalDesignLab.tsx, MechanismVideoCard.tsx (7 WebMs), FeynmanTutorModal.tsx
│       │   └── panels/          # KnowledgeTreePanel.tsx, ResourceVaultPanels.tsx (18/page pagination + Eng1 Small-Three CTA + essay studio CTA + A4 Math II / Eng1 pocket handbook export), LocalFolderRagPanel.tsx, AddCourseDrawer.tsx, curriculumShared.ts (BioLabSubTab 3 tabs, Lab3dSubTab 3 tabs)
│       ├── lab3d/               # ThreeViewportCore.tsx (shared power-safe WebGL viewport), Math3dLab.tsx (5 scenes), Math2dInteractiveLab.tsx (v3.9.0 pure HiDPI Canvas Taylor/ODE RK4/Riemann), Bio3dAnatomyLab.tsx (10 Blender specimens / 45 hotspots), Terrarium3dView.tsx
│       ├── flashcards/          # Lean 455-line FlashcardView.tsx orchestrator (4,151 -> 455; FSRS studio + Arsenal + 拼写默写 + 磨耳朵 + ClozeRecitationModal trigger), ClozeRecitationModal.tsx, VocabImportModal.tsx, flashcardRound.ts
│       │   └── panels/          # v4.0.0 Zero-cycle Flashcards sub-modules (12 files): types.ts, flashcardHelpers.ts, useEarTrainingPlayer.ts, useSpellingSession.ts, useFlashcardKeyboard.ts, useFlashcardQueue.ts, DeckOverviewHeader.tsx, FlashcardToolsPanel.tsx, SpellingDictationPanel.tsx, FlashcardReviewStage.tsx, VocabBankTablePanel.tsx, AddFlashcardModal.tsx
│       ├── exam/                # ExamCenterView.tsx + MistakeVariantModal.tsx (v3.9.0 3-variant mastery), ExamTimingReportCard.tsx (v3.9.0 per-question timing heatmap), CalcSpeedDrillModal.tsx, InterviewSimulatorModal.tsx, LanSnapModal.tsx, ScratchpadCanvas.tsx, QuestionBankManagerModal.tsx, FullMockExamModal.tsx (incl. per-question timer & custom year paper launch)
│       │   └── panels/          # ActiveQuizRunnerPanel.tsx (multiSolution + per-question timer + ExamTimingReportCard), FullMockHubPanel.tsx (incl. v3.9.0 lazy 2024/2025/2026 simulated year papers), MistakeBookPanel.tsx (18/page pagination + FSRS due filter + 3-variant trigger), PaperMistakeModal.tsx, PracticeTabsPanel.tsx (CalcSpeedDrill + Essay Studio + Eng1 Small-Three CTAs), ExamHistoryPanel.tsx, examShared.ts, ExamSharedBlocks.tsx
│       ├── analytics/           # Lean 362-line AnalyticsView.tsx orchestrator (3,022 -> 362; MilestoneCalendarCard + lazy WeeklyCoachCard & WeeklyReportModal), MilestoneCalendarCard.tsx, WeeklyCoachCard.tsx, WeeklyReportModal.tsx
│       │   └── panels/          # v4.0.0 Zero-cycle Analytics sub-modules (9 files): types.ts, analyticsHelpers.ts, KpiOverviewStrip.tsx, StudyHeatmapPanel.tsx, ExamGrowthCurvePanel.tsx, SubjectMasteryPanel.tsx, MistakeDnaAnalyticsPanel.tsx, FsrsHealthPanel.tsx, DisciplineTimelinePanel.tsx
│       ├── settings/            # SettingsView.tsx tab shell + deep-link anchor router
│       │   └── tabs/            # AppearanceFocusTab.tsx, SupervisionGuardTab.tsx (incl. v3.10.0 tray persistence, whitelist-only focus mode & 20-20-20 eye-care toggle), AiEngineTab.tsx (3-step Local Gemini CLI smart wizard + 省钱推荐/极速识图 tags + hybrid routing), VaultCloudExtensionTab.tsx, ProfileBackupUpdateTab.tsx, settingsHelpers.ts
│       ├── common/              # MathText.tsx (KaTeX renderer), CommandPalette.tsx (Cmd/Ctrl+K + live Local RAG BM25 citations), ViewFallback.tsx (v3.6.0 zero-dependency dual-theme Suspense fallback for lazy routes/modals)
│       ├── focus/               # FocusStudioModal.tsx (fullscreen ring timer + Web Audio mixer + zero-GPU Botanical Greenhouse badge), EyeCareReminderBanner.tsx (v3.10.0 non-blocking 20-20-20 eye-care/hydration banner suppressed during quizzes/exam-lock)
│       ├── hud/                 # FloatingHudView.tsx (frameless Electron always-on-top bar at #/hud)
│       ├── lock/                # ExamLockOverlay.tsx (Lv.3 fullscreen lock + high-friction escape)
│       ├── onboarding/          # OnboardingWizard.tsx (3-step setup: Formal zero-start default + Demo opt-in + 48-model search/auto-probe + multimodal/webhook notice)
│       ├── guide/               # FirstLesson.tsx (guided practice), QuickstartGuideModal.tsx (help, ? hotkey and replay)
│       └── web/                 # DownloadModal.tsx (3-platform edition comparison & JSON export)
├── tests/e2e/
│   ├── button-audit.spec.mjs    # Full-site 320+ check Playwright button audit (1440x900 Light/Dark + 1280x720 Win11 + 390x844 mobile + landing.html + 5 lazy-route zero-white-screen & HTTP 200 chunk checks + 3 A4 handbook downloads + modular panel & v4.1.0 UX deep checks + IDB reload + strict 6-nav guard + input shortcut isolation)
│   ├── electron-desktop.spec.mjs# Cross-platform Win/macOS Electron desktop E2E: compiled dist-electron/main.cjs & preload.cjs security contracts + isolated tmpdir Playwright _electron launch/tray/state/7-day backup regression (zero touch on real userData)
│   ├── first-week.spec.mjs      # Specialized E2E: first lesson, skip/pause, offline resume, TXT import & 7-day plan persistence
│   ├── daily-study.spec.mjs     # Specialized E2E: resume quiz from dashboard, backlog rebalance preview/confirm & next-day targeted review
│   ├── quiz-journey.spec.mjs    # Specialized E2E: first lesson, quiz exit confirmation, mistake-only retry & persisted score history
│   ├── exam-recovery.spec.mjs   # Specialized E2E: quiz switch guard, full mock draft/attachment/marker recovery, pause timer & single-submit lock
│   ├── backup-weekly.spec.mjs   # Specialized E2E: credential-free JSON export/Gist sync, legacy import preservation & explicit-consent weekly family report
│   └── pwa-offline.spec.mjs     # Specialized E2E: offline reload and first visits to lazy flashcard and exam routes
├── scripts/
│   ├── run-all-e2e.mjs          # Unified Playwright Web E2E orchestrator (`npm run test:e2e:specialized` 6 specs / `npm run test:e2e:all` all 7 specs)
│   ├── test-win-runtime.mjs     # v4.1.0 Cross-platform & real Windows 11 runtime self-test (`npm run test:win-runtime`, 5/5 PASS: W1 Win32 PowerShell+C# daemon & 0 zombie check, W2 Windows PATH/where.exe/inspectGeminiCli, W3A/W3B live TCP LAN & extension bridges, W4 Win32 tray policy; 100% real userData safe)
│   ├── blender/                 # Offline Blender 5.3.0 procedural GLB generators: generate_bio_models.py (v3.0), generate_bio_models_v34.py (v3.4) & generate_bio_models_v39.py (v3.9; excluded from Electron packaging)
│   ├── media/                   # Offline Pillow + FFmpeg VP9/H.264 generators: generate_mechanism_videos.py (v3.0) & generate_mechanism_videos_v39.py (v3.9; excluded from Electron packaging)
│   ├── extract-release-notes.mjs# Automated localized Chinese GitHub Release Notes + download selection matrix extractor from CHANGELOG.md
│   ├── test-regression-guards.mjs # Permanent 8-Redline Anti-Regression Quality Guards (`npm run test:guards`, incl. Guard 8 bundle size <= 1.80 MiB)
│   ├── build-win.bat            # Windows 11 local packaging script
│   ├── test-p0-migration.mjs    # Automated P0 formal/demo isolation & v3->v4 non-destructive migration test (116 formulas / 82 sentences / 16 essays)
│   ├── test-v27.mjs             # Automated v2.7.0 monitor daemon, rolling backups, SSE streaming fallback & defaults test
│   ├── test-v28.mjs             # Automated v2.8.0 live LAN Snap HTTP/QR/security, Anki/vocab parser, Mistake DNA & 12-tier P0 Gemini Auto-Probe test
│   ├── test-v29.mjs             # Automated v2.9.0 4-subject 500pt full mock & radar, NJU Bio Lab data/KaTeX, Botanical Greenhouse 6-stage growth & A4 foldable booklet test
│   ├── test-v30.mjs             # Automated v3.0.0/v3.4.0/v3.9.0 11-GLB magic/size/mesh audit (v3.4/v3.9 <= 250 KB), 7 WebM + showcase ffprobe check, packaging hygiene & vendor-three isolation, 10 Bio models KaTeX
│   ├── test-v31.mjs             # Automated v3.1.0 live 127.0.0.1 BrowserBridgeManager HTTP/CORS/auth/capture test, MV3 manifest & zip packaging, bilingual BM25 Local RAG & lazy Arsenal isolation
│   ├── test-v33.mjs             # Automated v3.3.0 IndexedDB engine, PWA sw.js bypass/cache policy, live LAN FSRS HTTP/dedup, mobile bottom nav & modal short-screen checks
│   ├── test-v34.mjs             # Automated v3.4.0 3 new GLB <= 250 KB checks, calcDrillEngine, politicsTraps150 lazy chunk isolation, geminiCliSetup PATH/3-IPC, MilestoneCalendarCard & BUTTON_AUDIT_REPORT checks
│   ├── test-v35.mjs             # Automated v3.5.0 116 formulas / 82 sentences / 16 essays, parseWholeExamPaper / analyzeEnglishEssay / computeWeeklyReportMetrics exports, browserBridge & fullLoadPerf test presence, strict 6-item sidebar & BUTTON_AUDIT_REPORT checks
│   └── audit-question-bank.mjs  # Automated full 511-question (475 + 36 mock year papers) + 200 Eng1 Small-Three items + 4 kinetics modes + 12 bio assays + 116 formulas + 82 sentences + 16 essays + 6 lazy Arsenal packs + 8,248 KaTeX audit script
├── docs/
│   ├── BUTTON_AUDIT_REPORT.md   # Guided practice, full-site button E2E history, lazy-route HTTP 200 & A4 handbook downloads, keyboard isolation, 357-day perf summary & 8-Redline mapping
│   ├── QUESTION_BANK_AUDIT.md   # Offline grading boundaries, 475-question bank, 116 formulas, 82 long sentences, 16 essays, Politics 150 traps + 5 frameworks & 1,000-seed Calc Speed Drill zero-error audit report
│   └── VERIFICATION_MATRIX.md   # Versioned local evidence, separate Windows hardware and remote workflow checks
└── .github/workflows/
    ├── ci-quality.yml           # Full CI Quality Gate on push/PR (typecheck, test:unit [30 suites / 242 tests], test:p0, audit:bank, build:web, test:v27..v35, test:guards, build:electron + test:e2e:electron, test:e2e:specialized [6 specs], Playwright test:e2e:buttons [320+ checks])
    ├── deploy-web.yml           # Auto-deploys dist-web/ (index.html + landing.html + sw.js) to GitHub Pages on push to main/master
    ├── build-windows.yml        # Real Windows 11 runtime self-test & deliverable check on windows-latest (typecheck, build, test:unit, test:win-runtime, test:e2e:electron, electron-builder --win --publish never, GH_TOKEN: "")
    └── release-all.yml          # Tag push (v*.*.*) -> independent Win11 + macOS builds (--publish never, GH_TOKEN: "") -> serializes only per-tag publication via scripts/publish-platform.mjs, using the union of uploaded binaries and the extension for SHA256SUMS.txt
```

---

## 3. Core Contracts (`src/types/index.ts`)

For v3.8.0, keep the optional first-week step, targeted review IDs and full mock draft inside the correct profile. Preserve local service settings on import. Never include credentials in JSON exports or weekly summaries. A family report requires explicit consent for each copy.

After building Web, exercise `tests/e2e/first-week.spec.mjs`, `tests/e2e/daily-study.spec.mjs`, `tests/e2e/exam-recovery.spec.mjs` and `tests/e2e/backup-weekly.spec.mjs` in isolated browser profiles. For a missing binary, rerun the failed job or dispatch the release workflow for the existing tag and just that platform. Do not move tags or replace previously published binaries.

Always import and extend shared types from `src/types/index.ts` instead of re-declaring duplicate shapes across files:

- **Top-level state (`StudyAppState`)**: Persisted as a single atomic JSON document (`version: 4`, `profileMode: 'formal' | 'demo'`, `catalogRevision?: number`, `installedArsenalPacks?: string[]`, `dashboardMode?: DashboardMode`, `botanicalSpecies?: BotanicalSpecies`, `render3dEnabled?: boolean` default `true`, `greenhouseViewMode?: GreenhouseViewMode` default `'2d'`, `interviewRecords?: InterviewSessionRecord[]` default `[]`). Includes `studentProfile`, `courses`, `nodes`, `tasks`, `questions`, `mistakes` (with optional `reasonTag?: MistakeReasonTag`), `examReports`, `fullMockReports`, `flashcards`, `formulas`, `longSentences`, `essayTemplates`, `heatmapHistory`, `supervision` (`idlePauseMinutes?: number` default `5`, `multiMonitorLockMask?: boolean` default `true`), `aiConfig` (including `geminiCliModel?: string`, `geminiCliHybridImageViaApi?: boolean`), `webhookConfig`, `dailyContract`, `cloudSyncConfig`, `focus`, `localVaultPath`, etc.
- **Wave-8 Desktop Gemini CLI Contracts**: `GeminiCliAuthSource`, `GeminiCliInspectResult`, `GeminiCliInstallResult`, `GeminiCliLoginLaunchResult`, plus `AiConfig.geminiCliModel` and `AiConfig.geminiCliHybridImageViaApi` (text via free local CLI while image requests prefer configured Gemini API, with safe fallback to CLI temp-file image).
- **Wave-7 LAN FSRS & IndexedDB Contracts**: `LanFsrsDueCardPayload`, `LanFsrsReviewItem`, `LanFsrsSyncResult`, with idempotent `reviewId` deduplication in `applyPhoneFsrsReviews`; Web storage transparently backed by `idbStorage.ts` (`qinghe_study_os_idb_v1`).
- **Wave-6 NJU Biology Re-Exam Interview Simulator Contracts**: `InterviewTrackId` (`'en_intro' | 'nature_abstract' | 'agronomy_pressure'`), `InterviewTurn`, `InterviewPolishTip`, `InterviewScorecard`, and `InterviewSessionRecord`.
- **Curriculum, Assessment, 3D & 6-Pack Super Arsenal**:
  - `ArsenalPackId`: `'eng1_vocab_1200' | 'eng1_readings_20' | 'math2_mother_120' | 'nju_bio_500_cards' | 'nju_bio_exp_20' | 'politics_traps_150'` (all 6 strictly dynamic-imported and isolated into dedicated `arsenal-*` Vite chunks).
  - `Math3dLabSceneId` (`src/data/math3dExtraData.ts`): base `Math3dSceneId` (3) + `'linear_eigen_quadric' | 'multivar_tangent_grad'` (5 total).
  - `Bio3dLabModelId` (`src/data/lab3dData.ts`): base `Bio3dModelId` (4) + `'ribosome_80s' | 'gpcr_complex' | 'nucleosome'` (v3.4) + `'crispr_cas9' | 'chloroplast_ps' | 'rna_pol2'` (v3.9; **10 total**, 45 hotspots).
  - **Wave-11 (`v3.9.0`) Contracts**: `MistakeItem` optional FSRS fields (`fsrsStage?`, `variantPassedCount?`, `lastReviewedAt?`); `QuizSession` / `ExamReport` / `FullMockExamReport` per-question timing map (`questionTimeSpentSec?: Record<string, number>`); `BioLabSubTab` (`'pathway' | 'experimental' | 'assay_kinetics'`), `Lab3dSubTab` (`'math3d' | 'math2d' | 'bio3d'`); `StudyContextValue` actions `reviewMistakeFsrs` & `recordMistakeVariantPass`; isolated lazy chunks `arsenal-eng1-small3` (`src/data/eng1SmallThree.ts`) and `arsenal-mock-papers` (`src/data/mockYearPapers.ts`).
  - **Wave-12 (`v3.10.0`) Contracts**: `SupervisionConfig` extensions (`whitelistOnlyDuringFocus?: boolean` default `false`, `minimizeToTray?: boolean` default `true`, `eyeCareReminderEnabled?: boolean` default `true`); `StudyAppState` persistence (`lastWeeklyCoachReport?: WeeklyCoachReport`, `lastWeeklyCoachUndo?: WeeklyCoachUndoSnapshot | null`); 4-in-1 LAN Companion contracts (`LanCompanionSnapshot`, `LanCompanionMistakeItem`, `LanCompanionTaskItem`, `LanCompanionAudioItem`, `LanCompanionSyncBatchEvent`, `LanCompanionApplyResult`); AI Weekly Coach contracts (`WeeklyCoachReport`, `WeeklyCoachSchedulePatch`, `WeeklyCoachUndoSnapshot`); `TrayActionType`; `StudyContextValue` actions `triggerEyeCareReminder`, `dismissEyeCareReminder`, `applyLanCompanionSyncBatch`, `saveWeeklyCoachReport`, `applyWeeklyCoachPatch`, `undoWeeklyCoachPatch`.
  - **Wave-14 (`v4.1.0`) Contracts**: `UiDensityMode` (`'clean' | 'pro'`, persisted on `StudyAppState.uiDensityMode` defaulting to `'pro'`, never altering the 6 primary sidebar routes); Office & scanned PDF contracts (`SlideCitationInfo`, `ParsedDocumentResult.isScannedPdf`, `ParsedDocumentResult.avgCharsPerPage`, `ParsedDocumentResult.slideCitations`); Global screen-snip contracts (`ScreenSnipPayload`, `ScreenSnipStatus`, `SupervisionConfig.screenSnipShortcut`, `DesktopBridgeAPI` methods `triggerScreenSnip`, `getScreenSnipStatus`, `setScreenSnipShortcut`, `onScreenSnipCaptured`).
  - `CalcDrillCategory` / `CalcDrillQuestion` / `CalcGradeResult` (`src/services/calcDrillEngine.ts`) and `MilestonePhaseId` / `MilestoneCalendarSummary` (`src/components/analytics/MilestoneCalendarCard.tsx`).
  - `RagDocumentChunk`, `RagSearchHit`, `RagIndexStats` (pure-offline bilingual BM25 Local Study RAG contracts).
  - `FullMockExamPaper` / `FullMockExamReport` (`politics_100`, `english1_100`, `math2_150`, `nju_bio_150` + 500pt NJU radar/ROI).
- **AI Honesty, Streaming & Attribution**: `AiConfig` tracks `connectionStatus: 'untested' | 'connected' | 'error'`. Every AI result carries `AiRuntimeAttribution` (`engine`, `model`, `isLiveExternal`, `fallbackReason`, `latencyMs`) — **never fake a green external AI state when falling back to `builtin`**.
- **Electron IPC (`DesktopBridgeAPI`)**: Every desktop capability (including `triggerScreenSnip`, `getScreenSnipStatus`, `setScreenSnipShortcut`, `onScreenSnipCaptured`, `inspectGeminiCli`, `installGeminiCli`, `launchGeminiCliLogin`, `syncLanFsrsDueCards`, `onLanFsrsReviewed`, `syncLanCompanionSnapshot`, `onLanCompanionMutation`, `setMinimizeToTray`, `getTrayStatus`, `onTrayAction`, `getBrowserBridgeStatus`, `regenerateBrowserBridgeToken`, `syncBrowserBridgeFocusState`, `onBrowserNoteCaptured`, `getSystemIdleSeconds`, `onSystemPowerEvent`, `listStateBackups`, `restoreStateBackup`, `startLanSnapSession`, `stopLanSnapSession`, `onLanSnapPhotoReceived`) MUST be declared on `DesktopBridgeAPI`, bridged in `electron/preload.ts`, handled in `electron/main.ts`, AND given a non-crashing Web fallback in `src/services/desktopBridge.ts`.

---

## 4. KaTeX Math Rendering Rules (`src/components/common/MathText.tsx`)

This is one of the most important invariants in the entire repository. Follow both rules strictly:

1. **Rule A — Prose / Mixed-Text Fields Use `$...$` or `$$...$$`**:
   - Fields like `KnowledgeNode.summary`, `keyPoints`, `formulasOrTerms`, `notes`, `Question.prompt`, `options`, `explanation`, `FormulaItem.name`, `usageTip`, `pitfall`, `FlashcardItem.front`, `back`, and AI replies are rendered directly with `<MathText text={value} />`.
   - Wrap inline math in `$...$` (or `\(...\)`) and display equations in `$$...$$` (or `\[...\]`).
   - Do **not** leave raw ASCII math like `1^∞`, `e^x`, or `sqrt(x)` in math titles/notes — write `$1^\infty$`, `$e^x$`, `$\sqrt{x}$`.
   - `MathText.tsx` safely preserves currency like `$50 ... $80`; use `\$` for an explicit literal dollar sign.
   - Never slice/truncate strings arbitrarily inside `$...$` — use `truncateLatexSafe` from `src/services/aiAgent.ts`.

2. **Rule B — Raw `.latex` Fields MUST NOT Include `$` or `$$` Delimiters**:
   - `FormulaItem.latex`, `FlashcardItem.latex`, and `Math3dSceneMeta.formulaLatex` store **pure raw LaTeX** with **NO** leading/trailing `$` or `$$`!
   - Why: `CurriculumView.tsx`, `FlashcardView.tsx`, and `Math3dLab.tsx` wrap them in `$$...$$`. Wrapping `$` inside `.latex` causes broken `$$$$...$$$$` output.
   - Remember to double-escape backslashes in TypeScript string literals:
     ```ts
     // CORRECT
     latex: '\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1',

     // WRONG — DO NOT wrap in $ or $$
     latex: '$$\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$$',
     ```

---

## 5. Visual Design System & Responsive Rules (`src/styles/index.css`)

- **Dual Theme Architecture** (`document.documentElement.dataset.theme = 'light' | 'dark'`):
  - **Botanical Precision Light**: `#F7F9F7` canvas, `#FFFFFF` surface, `#EFF4F0` subtle surface, `#DCE5DF` border, `#14241E` primary ink, `#52665E` secondary ink, `#1B7F5C` Botanical Emerald accent.
  - **Deep Forest Dark (WCAG-AA verified)**: `#0D1512` canvas, `#14201B` surface, `#1B2B24` subtle surface, `#273C33` border, `#EBF3EF` primary ink, `#B2C7BD` secondary ink, `#8CA69A` muted ink (`>= 5.50:1` contrast), `#2EA87B` luminous forest emerald accent.
- **Responsive Viewport & Navigation Discipline (Mandatory Across All Views & Modals)**:
  - **Strict Zero-New-Primary-Sidebar-Menu Constraint**: `aside nav[aria-label="主导航"]` and mobile `<768px` bottom navigation MUST stay strictly capped at **6 primary routes** (`dashboard`, `curriculum`, `flashcards`, `exam`, `analytics`, `settings`). Never bloat the primary sidebar with a 7th top-level menu; embed new tools seamlessly inside existing workspaces, tabs, or modals (enforced by Playwright E2E assertion `aside nav[aria-label="主导航"] button === 6` and `scripts/test-v35.mjs`).
  - **Input Keyboard Isolation & Consistent ESC**: All modal inputs/textareas MUST stop non-Escape key propagation so typing `Space`, `?`, `1`, or `s` NEVER triggers outer shortcuts (Quickstart Guide `?`, Flashcard flip `Space`, Scratchpad `s`), and pressing `Escape` cleanly closes the active modal.
  - Every modal/dialog MUST use `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` on its shell and `flex-1 min-h-0 overflow-y-auto` on its scrollable body so primary/submit/close buttons are NEVER clipped on Win11 150% DPI short screens (`1280×720`) or mobile (`390×844`).
  - Zero horizontal page overflow (`scrollWidth <= clientWidth`) at `1440×900`, `1280×720`, and `390×844`.
- **Non-Negotiable Aesthetic Constraints**:
  - **Icons**: `@phosphor-icons/react` ONLY (`weight="regular" | "duotone" | "bold" | "fill"`). Verify every imported icon via `npm run typecheck`.
  - **Zero Emojis**: Do NOT put emojis in UI labels, buttons, headings, toasts, or status badges.
  - **Zero AI-Purple Slop**: Never introduce violet/indigo/neon-purple gradients or glowing cyberpunk styling.
  - **Tabular Numerals**: Apply `font-mono-num` (or `tabular-nums`) to all timers, scores, percentages, counts, dates, and version badges.

---

## 6. Electron IPC & OS Security Boundaries

Never weaken these 10 hard safety invariants in `electron/`:

1. **Strict Renderer Sandbox**: `BrowserWindow` uses `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; external links open safely via `shell.openExternal` (HTTP/HTTPS only).
2. **`authorizedVaultRoots` Path Sandbox (`electron/main.ts`)**: Local Study Folder IPC MUST resolve paths with `fs.realpath`, block `..` traversal/symlink escapes, enforce size limits (`2 MB` text / `25 MB` binary), and restrict Markdown writes strictly inside `<vaultRoot>/青禾同步笔记/`.
3. **Process Protection (`electron/monitor.ts`)**: `PROTECTED_PROCESSES` MUST NEVER be minimized or killed; `NON_KILLABLE_BROWSER_OR_STUDY_PROCESSES` degrade safely to `minimize_app`; `studyTitleWhitelist` permits lectures in browsers while keeping standalone game clients blocked.
4. **System Hosts Crash-Recovery (`electron/main.ts` + `electron/monitor.ts`)**: Hosts blocking stays fenced between `# >>> QINGHE_STUDY_OS_BLOCK_START` and `# <<< QINGHE_STUDY_OS_BLOCK_END`, with `restoreHostsFile()` / `restoreHostsFileSync()` wired to `whenReady`, `before-quit`, `will-quit`, `SIGINT`, and `SIGTERM`.
5. **Emergency Escape & Multi-Monitor Lock Curtain Invariant (`Ctrl+Shift+Alt+E` / `Cmd+Shift+Alt+E`)**: Registered via `globalShortcut` AND exposed in tray menu; ALWAYS clears `isExamLocked`, stops the 800ms watchdog, destroys secondary-display curtains, exits fullscreen/kiosk, and notifies renderer. **NEVER disable or hide this escape hatch.**
6. **Rolling Daily Backup Path Sandbox (`electron/main.ts`)**: Daily rolling snapshots live strictly under `userData/backups/qinghe-backup-YYYY-MM-DD.json` (max 7 files); `state:restore-backup` validates filename regex and `fs.realpath` containment.
7. **Network Proxy Guards (`webhook:send` & `cloud:request`)**: Validate `http(s)://` URLs, enforce timeouts (`10s`/`20s`) and caps (`15 MB`), allow only explicit HTTP methods, and strip local credentials/API keys before cloud upload (`cloudSync.ts`).
8. **LAN Phone Companion Sandbox (`electron/lanSnapBridge.ts` & `electron/main.ts`)**: Ephemeral LAN HTTP server binds `0.0.0.0:0` on demand, authenticates all 4-in-1 endpoints (Tab 1 photo upload, Tab 2 `/api/fsrs/due` & `/api/fsrs/sync`, Tab 3/4 `/api/companion/snapshot` & `/api/companion/sync`) via 24-hex crypto-random session token + `crypto.timingSafeEqual`, auto-expires in 15 minutes, enforces 10 MB image cap + magic-byte check and bounded JSON payload caps (`413`) with `reviewId` / `mutationId` idempotent dedup, performs zero disk writes, and tears down on close/quit/signals.
9. **Strict `127.0.0.1` Loopback Browser Companion Bridge (`electron/browserBridge.ts` & `browser-extension/`)**: Binds strictly `127.0.0.1` ONLY (NEVER `0.0.0.0`), rejects non-loopback `remoteAddress` (`403`), enforces strict CORS (`chrome-extension://` and `edge-extension://` only), validates 32-hex `X-QingHe-Token` via `crypto.timingSafeEqual` (`401`), caps `/api/capture-note` at 8 MB (`413`) + JPEG/PNG/WebP magic-byte check (`400`).
10. **Desktop Gemini CLI Augmented PATH & Whitelisted Setup Sandbox (`electron/geminiCliSetup.ts`)**:
    - `ai:inspect-gemini-cli` uses ONLY `fs.stat` existence checks for `~/.gemini/` credential files / env presence — **NEVER reads or returns token/API key plaintext**.
    - `ai:install-gemini-cli` strictly whitelists ONLY `['install', '-g', '@google/gemini-cli']` via the resolved `npm` binary (zero arbitrary command execution), protected by a concurrency lock and 180s timeout.
    - `runGeminiCliBridge` writes optional image attachments strictly to `os.tmpdir()/qinghe-cli-snap-<uuid>.png` and guarantees `fs.unlink` cleanup inside a `finally` block (even on non-zero exit or thrown error).
11. **Global Screen-Snip Overlay Sandbox & Lv.3 Exam-Lock Guard (`electron/ipc/screenCapture.ts`)**:
    - The fullscreen drag-to-crop overlay MUST remain strictly sandboxed (zero Node APIs, zero preload exposure, title-channel crop coordinate protocol) with boundary clamping (`MIN_SNIP_CROP_PX = 16`).
    - Screen-snip triggering MUST be strictly blocked while `isExamLocked` (Lv.3 exam lock) is active so users can NEVER bypass exam-lock curtains via the capture overlay.

---

## 7. P0 Formal vs Demo Profile & v4 Non-Destructive Migration Invariants

Never break these production data-safety and honesty invariants:

1. **Formal Zero-Start Default (`createFreshFormalStudyState()` in `src/data/seedData.ts`)**: Brand-new installs MUST start in `profileMode: 'formal'` (`version: 4`, `onboardingCompleted: false`) with zero fabricated personal records (`streakDays: 0`, `mistakes: []`, `examReports: []`, `fullMockReports: []`, `heatmapHistory: {}`, all 38 node masteries `0`, all FSRS cards `'new'`), while all official study libraries remain 100% ready.
2. **Explicit Opt-In Demo Isolation (`createDemoStudyState()`)**: Only loads on explicit user choice; displays the amber top notice bar with 1-click return to formal mode or restoration of the pre-switch safety backup; default `resetToFormalProfile({ preserveConfig: true })` preserves user `aiConfig` / `cloudSyncConfig` / `localVaultPath`.
3. **Preserve v3/v4 records during upgrades**. `src/services/studyArchive.ts` defines the archive versions and required fields. `CURRENT_SCHEMA_VERSION = 4` is independent of the release version. Web reads IndexedDB first and only migrates legacy `localStorage` when no current record exists. Keep the theme pointer for startup. A failed read, unknown version or invalid archive must never trigger a fresh profile save. Keep desktop writes ordered and preserve the original before recovery. Stop a profile switch or reset if its backup fails. **NEVER wipe or overwrite real user progress during upgrade.**
4. **Webhook Default-Off Invariant**: `webhookConfig.enabled` MUST default to `false` everywhere.
5. **Honest Multimodal OCR & Scratchpad Grading Disclosure**: When `aiConfig.provider === 'builtin'` or `!aiConfig.enableMultimodalGrading`, ALWAYS display an unmistakable amber disclosure warning and label offline outputs honestly.
6. **Guided practice and review**. Use actual card ratings and submitted quizzes to advance the guide. Preserve existing answers when reopening it. A retry changes the FSRS schedule, but a card counts once per local day. Rebuild the round from saved reviews.
7. **Offline grading**. Only score content the grader can read. An unrecognized image alone cannot earn points. Canceling an exit keeps the current answers. Discarding a quiz creates no report.

---

## 8. 历史问题 → 永久防回归门禁（8 大红线）与发版必跑硬规范

为彻底杜绝任何已解决的真实用户痛点与真机缺陷在后续迭代中悄然复发，本仓库通过 **`scripts/test-regression-guards.mjs`（`npm run test:guards`）** 与 **`.github/workflows/ci-quality.yml`** 将历史上暴露过的 **8 类最高优先级真实问题** 永久固化为自动化阻断门禁：

| 红线编号 | 历史真实问题 / 痛点复盘 | 根治工程落点 | 永久自动化阻断门禁 | 触发时机 |
| :---: | :--- | :--- | :--- | :--- |
| **红线 1** | **GitHub Releases 出现空洞发布说明**（仅剩自动生成的 `Full Changelog` 链接，用户看不出新版本改了什么、该下哪个安装包） | `scripts/extract-release-notes.mjs` + `.github/workflows/release-all.yml`（显式禁止 `generate_release_notes: true`，用 `scripts/publish-platform.mjs` 读取 `release-notes.md` 并附加中文化安装包选型表） | **`Guard 1`** (`test:guards`)：强制校验 `CHANGELOG.md` 存在与 `package.json` 一致的 `## [X.Y.Z]` 章节、可成功提取含 ≥12 汉字中文摘要与「快速下载与安装包选型说明」的 Release 正文及含 Tag 的标题 | 本地发版前 & CI 每次 Push/PR & Tag 发版 |
| **红线 2** | **macOS GUI 双击 `.app` / Win11 找不到本机 `gemini` CLI**（缺少交互 Shell PATH），或存在任意命令安装/OAuth 明文读取/临时图片残留风险 | `electron/geminiCliSetup.ts`（`buildAugmentedPath`、`ai:inspect-gemini-cli`、`ai:install-gemini-cli` 白名单 `@google/gemini-cli` + 并发锁、`ai:launch-gemini-cli-login`、`finally` 清理临时 PNG）+ `AiEngineTab.tsx` 3 步向导 | **`Guard 2`** (`test:guards`) + **`src/__tests__/geminiCliSetup.test.ts`**（15 项单测）+ **`test:v34`**：`version >= 3.4.0` 强制阻断缺失增强 PATH、3 安全 IPC、白名单、UI 向导或单测 | 本地发版前 & CI 每次 Push/PR |
| **红线 3** | **硬编码过时 `gemini-2.5-*` 导致免费 Key 频繁 429/404 死胡同**，或离线规则兜底假装外部 AI 绿灯 | `src/services/ai/geminiModels.ts`（12 槽位跨代际探通、`4.x > 3.x > 2.x` 动态排序、`parseGeminiHttpError` 真实解析 Google JSON 错误）+ `AiRuntimeAttribution` 诚实归因 | **`Guard 3`** (`test:guards`) + **`gemini-bridge-interview.test.ts`** + **`test:v28`**：全量扫描 `src/**/*.ts(x)`，禁止出现非迁移注释的 `gemini-2.5-*` 硬编码默认值 | 本地发版前 & CI 每次 Push/PR |
| **红线 4** | **首次新装机夹带 28 天/102.5 分模拟演示数据、跨版本升级误清真实存档、哥哥督学 Webhook 默认误开启** | `createFreshFormalStudyState()` + `storage.ts`（v3→v4 无损迁移）+ `idbStorage.ts`（Web 大容量无损迁移）+ `webhookConfig.enabled = false` | **`Guard 4`** (`test:guards`) + **`npm run test:p0`** + **`storage-migration.test.ts`** + **`storageIdb.test.ts`**：强校验 `webhookConfig.enabled: false` 与零记录正式档隔离 | 本地发版前 & CI 每次 Push/PR |
| **红线 5** | **题库算术错误、KaTeX 公式编译崩溃、裸露 `**` Markdown 星号泄漏、英语阅读高亮句失配、军火库重复题/重复词** | `scripts/audit-question-bank.mjs`（511 题 + 200 英一小三门空/句 + 12 生物实验图谱 + 116 公式 + 82 长难句 + 16 范文 + 6 套懒加载军火库 + 5 政治分析框架 + 8,248 条 KaTeX `throwOnError: true`）+ `calcDrillEngine.test.ts`（1,000 种子 6,000 题独立验算） | **`Guard 5`** (`test:guards`) + **`npm run audit:bank`** + **`calcDrillEngine.test.ts`**：任何 1 处 KaTeX 错、裸露 `**`、重复题或计算偏差立即非零退出 | 本地发版前 & CI 每次 Push/PR |
| **红线 6** | **CI 打包 Electron 时误触发自动发布索要 `GH_TOKEN` 导致崩盘**；或 `package-lock.json` / 源码意外混入内网源与个人路径 | `electron-builder.yml`（`publish: null`）+ `package.json`（`--publish never`）+ workflows（`GH_TOKEN: ""`）+ 全仓零内网/隐私词表扫描 | **`Guard 6`** (`test:guards`)：同时校验 5 处打包防呆配置与全仓源码/`package-lock.json` 零内网域名、零个人路径泄漏 | 本地发版前 & CI 每次 Push/PR |
| **红线 7** | **UI 按钮假响应、Win11 150% DPI (`1280×720`) 矮屏弹窗按钮被裁切、手机 (`390×844`) 横向溢出、深林暗色文字对比度不足、一级导航膨胀或输入区热键误触** | 全站统一弹窗 `max-h-[92vh] sm:max-h-[90vh] flex-col` + 严格 6 项一级主导航 + 输入区快捷键隔离 + 深林 WCAG-AA 配色 + `tests/e2e/button-audit.spec.mjs` + `scripts/run-all-e2e.mjs` + `tests/e2e/electron-desktop.spec.mjs` + `scripts/test-win-runtime.mjs` | **`Guard 7`** (`test:guards`) + **`npm run test:win-runtime`**（5/5 + 云端 `windows-latest` 真机实跑）+ **`npm run test:e2e:electron`**（Win/macOS 隔离启动）+ **`npm run test:e2e:specialized`**（6 专项）+ **`npm run test:e2e:buttons`**（`320+` 项检查 × 3 视口 × 双主题 × `landing.html` × 5 懒加载路由零白屏 × 刷新持久化）+ `docs/BUTTON_AUDIT_REPORT.md` | 本地发版前 & CI 每次 Push/PR |
| **红线 8** | **单块巨型 JS 主入口体积膨胀至 >5 MB 拖慢冷启动与 Web/PWA 首屏加载**，或 `vendor-three` / 6 套军火库 / `v3.9` 大数据集被误预加载进首屏 | 按需拆包架构（`src/App.tsx` 5 大次级路由 + 22+ 弹窗/实验室 `React.lazy` + `ViewFallback.tsx` 零白屏过渡 + `vite.config.ts` 7 大无循环 Vendor 分片 + 8 套懒加载数据分片 + `public/sw.js` `v4.1.0` 按构建版本预缓存懒加载分片） | **`Guard 8`** (`test:guards`)：硬性门禁 `dist-web/assets/index-*.js <= 1.80 MiB`（`1,887,436 B`）、7 大 Vendor + 6 套军火库分片完整、且 `dist-web/index.html` 0 预加载 `vendor-three-*`/`arsenal-*` | 本地发版前 & CI 每次 Push/PR |

### 发版必跑硬规范（Release Hard Gate）

每次升级版本号并准备推送 `main` 或打 `vX.Y.Z` Tag 发版前，**必须按序完成以下全部硬步骤，缺一不可**：

1. **五处版本号与缓存桶同步对齐**：`package.json`、`package-lock.json`（仅顶层与 `packages[""]`，严禁引入内网源）、`browser-extension/manifest.json`、`src/services/updateChecker.ts`（`CURRENT_APP_VERSION` + `SESSION_CACHE_KEY`）、`public/sw.js`（`CACHE_NAME` 升版触发客户端刷新缓存）。
2. **`CHANGELOG.md` 顶部撰写完整中文更新日志**：首段以 `≤ 42` 字清晰中文副标题 + `：` 开头，并执行 `node scripts/extract-release-notes.mjs --tag vX.Y.Z --out /tmp/rn.md --title-out /tmp/rt.txt` 抽查生成的 Release 标题与正文。
3. **更新用户手册与诚实文档**：同步 `src/components/guide/QuickstartGuideModal.tsx`、`landing.html`、`README.md`、`AGENTS.md`、`docs/QUESTION_BANK_AUDIT.md`、`docs/VERIFICATION_MATRIX.md`（明确区分本机已验 vs Win11 实体机待核验）与 `docs/BUTTON_AUDIT_REPORT.md`。
4. **本地全量零容忍门禁跑绿**：执行下方第 10 节完整命令（含 `typecheck`、`test:unit`、`test:p0`、`test:v27`–`test:v35`、`audit:bank`、`build` / `build:electron` / `build:web`、`test:guards` 与 `test:e2e:buttons`），全绿后再推送与打 Tag。

---

## 9. P2 Sustainable Question-Bank Batch Import Schema & Extension Recipes

To support full 357-day Kaoyan prep (660/880/1000题, past exam papers, and NJU Biology real-paper packs) without editing TypeScript source files, users and AI assistants can generate question packs and import them inside **「测评与错题 → 题库管理与批量补题」** (`src/services/questionBankImport.ts` + `QuestionBankManagerModal.tsx`).

### Valid Built-in Course & Node IDs
- **考研数学二 (`course-math2`)**: `node-m2-1` through `node-m2-12` (高数 9 讲 + 线代 3 讲)
- **考研英语一 (`course-eng1`)**: `node-e1-1` through `node-e1-8`
- **南京大学生物学 (`course-nju-bio`)**: `node-bio-1` through `node-bio-10`
- **考研政治 (`course-politics`)**: `node-pol-1` through `node-pol-8`

### Supported Batch Import Formats
1. **JSON Pack**: Top-level array `[...]` or `{ "sourceTag": "...", "questions": [...] }` with double-escaped LaTeX (`\\frac`), `$...$`/`$$...$$` math, zero `**`, and array `correctAnswer` for `multi`.
2. **Markdown Pack**: `## 题目 N` with `- 题型 / 课程 / 考点 / 来源 / 难度`, `题干:`, `A./B./C./D.`, `答案:`, `解析:`.
3. **CSV Pack (RFC-4180)**: `type,courseId,nodeId,sourceTag,prompt,optionA,optionB,optionC,optionD,correctAnswer,explanation`.

Every batch is validated before commit by `parseQuestionBankContent` (strict KaTeX `throwOnError: true`, option/answer consistency, ID & normalized stem deduplication) and grouped by `sourceTag` for 1-click focused drilling.

### Quick Extension Recipes
- **Add a Lazy Arsenal Pack**: Add file in `src/data/arsenal/`, add union ID to `ArsenalPackId` (`src/types/index.ts`), register in `src/data/arsenal/index.ts`, isolate via `vite.config.ts` `manualChunks`, wire install in `vaultRagArsenalSlice.ts` + `ArsenalManagerModal.tsx`, and add audit checks in `scripts/audit-question-bank.mjs`.
- **Add a Modal / Feature Entry**: Do NOT add a 7th primary sidebar route (strictly 6 routes). Modals MUST include `role="dialog"`, `aria-modal="true"`, `Escape` close, input keyboard-shortcut isolation (`Space`/`?`/`1`/`s`), and `max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden` + `min-h-0 flex-1 overflow-y-auto`. Embed new tools inside existing workspaces, tabs, or CommandPalette (`⌘K`).
- **Add an Electron IPC Handler (Web-Safe)**: Declare on `DesktopBridgeAPI` (`src/types/index.ts`) → implement + validate in `electron/main.ts` → expose in `electron/preload.ts` → provide safe Web fallback in `src/services/desktopBridge.ts`.

---

## 10. Mandatory Verification Commands

Before committing, opening a PR, tagging a release, or reporting completion, ALWAYS run:

```bash
npm run typecheck \
  && npm run test:unit \
  && npm run test:p0 \
  && npm run audit:bank \
  && npm run build \
  && npm run build:electron \
  && npm run build:web \
  && npm run test:v27 \
  && npm run test:v28 \
  && npm run test:v29 \
  && npm run test:v30 \
  && npm run test:v31 \
  && npm run test:v33 \
  && npm run test:v34 \
  && npm run test:v35 \
  && npm run test:win-runtime \
  && npm run test:guards \
  && npm run test:e2e:electron \
  && npm run test:e2e:all
```

Checklist before finishing:
- [ ] Zero TypeScript errors in both renderer (`tsconfig.json`, including `src/__tests__/*` and `src/landing/*`) and Electron main/preload (`tsconfig.electron.json`), and **0 circular imports** across all decomposed modular directories (`src/components/{flashcards,analytics,dashboard}/panels/*`, `electron/{ipc,lan}/*`, `src/services/export/*`).
- [ ] Both `dist/` and `dist-web/` (`index.html` + `landing.html` + `sw.js` `v4.1.0`) build cleanly with main entry `index-*.js <= 1.80 MiB`, all 7 vendor splits + 5 lazy secondary routes intact, and `vendor-three` + all 8 `arsenal-*` chunks (6 Arsenal packs + `arsenal-eng1-small3` + `arsenal-mock-papers`) isolated into lazy chunks (never preloaded in `index.html`).
- [ ] `npm run test:unit` (all **30 Vitest suites / 242 unit tests**), `npm run test:win-runtime` (5/5 PASS), and all versioned suites (`test:p0`, `test:v27`–`test:v35`) pass 100%.
- [ ] `npm run audit:bank` passes with 0 errors across **511 questions** (475 + 36 simulated 2024/2025/2026 year papers), **200 Eng1 Small-Three items** (100 cloze + 50 new-type + 50 Part C sentences), **4 enzyme inhibition modes + 12 NJU Bio SVG assay cases**, 116 Math II formulas & counterexamples, 82 Eng1 long sentences, 16 Band-5 essay templates, 1,200 unique Eng1 vocab words, 20 Eng1 reading passages, 125 Math II questions (54 `multiSolution` incl. year papers), 500 unique NJU Bio flashcards, 20 NJU Bio experimental design cases, 150 Politics multi-choice traps + 5 analysis frameworks, 38 nodes, **288 raw `.latex` fields**, and **8,248 KaTeX expressions**.
- [ ] `npm run test:guards` passes all **8 permanent anti-regression redlines** (including Guard 8 `index-*.js <= 1.80 MiB`, 0 failures).
- [ ] `npm run test:e2e:electron` passes (compiled bundle security contracts + isolated tmpdir Playwright `_electron` launch/tray/state/7-day backup checks with zero touch on real host userData, cross-platform Win/macOS).
- [ ] `npm run test:e2e:all` (or `npm run test:e2e:specialized` + `npm run test:e2e:buttons`) passes all **6 specialized Playwright Web journeys** (`first-week`, `daily-study`, `quiz-journey`, `exam-recovery`, `backup-weekly`, `pwa-offline`) AND the **`320+` check full-site button E2E** (including `.docx`/`.pptx` + scanned PDF UI, `uiDensityMode` clean/pro toggle, LAN firewall troubleshooter, pre-upgrade backup CTA, 5 lazy-route zero-white-screen & HTTP 200 chunk checks, 3 A4 pocket handbook `.html` downloads, strict 6-item primary sidebar guard & input keyboard isolation) across `1440×900` (Light & Dark), `1280×720` (Win11 short screen), `390×844` (mobile), `landing.html`, and IndexedDB reload persistence with 0 console errors, 0 horizontal overflow, 0 clipped buttons, 0 `.katex-error`, 0 `**`, and 0 `NaN`.
- [ ] Zero emojis in UI, `@phosphor-icons/react` icons only, zero hardcoded personal paths or internal registry URLs anywhere in tracked files or `package-lock.json`.
- [ ] Explicitly separate **GitHub Actions `windows-latest` cloud Windows automated checks** (`build-windows.yml`) from **physical Windows 11 laptop manual checks** (SmartScreen dialog, 150% DPI visual inspection, real Wi-Fi phone QR pairing) in `docs/VERIFICATION_MATRIX.md`.
