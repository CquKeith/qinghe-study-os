# AGENTS.md — AI Coding Guide for 青禾学律 · QingHe StudyOS (`v3.2.0`)

This file is the authoritative engineering manual for AI coding assistants (**Antigravity**, **Gemini CLI**, **Codex**, **Claude Code**, etc.) collaborating on `CquKeith/qinghe-study-os`. Read the relevant sections before editing code so every change preserves visual quality, KaTeX correctness, Web/Desktop parity, and Electron OS safety.

---

## 1. Project Identity & Tech Stack

- **Product**: **青禾学律 · QingHe StudyOS (`v3.2.0`)** — a 100% Local-First, Tri-Platform (**macOS Apple Silicon + Windows 11 x64 + Web/PWA**) self-discipline study workbench built for 2028 Kaoyan (Nanjing University Biology: Math II + English I + NJU Biology + Politics), plus an optional Chrome / Edge Manifest V3 companion extension over strict `127.0.0.1` loopback, an NJU Biology AI Voice Re-Exam Interview Simulator, and a standalone Open-Source Product Showcase (`landing.html`).
- **Live Web Workbench**: `https://cqukeith.github.io/qinghe-study-os/`
- **Live Open-Source Product Showcase**: `https://cqukeith.github.io/qinghe-study-os/landing.html`
- **GitHub Repository**: `https://github.com/CquKeith/qinghe-study-os`
- **Stack**:
  - Frontend: React 19, TypeScript 5.7, Vite 6 (multi-page `index.html` + `landing.html`, lazy `vendor-three` + 5 isolated `arsenal-*` chunk splits), Tailwind CSS v4 (`@tailwindcss/vite`), Three.js 0.188 (`OrbitControls` + `GLTFLoader`), KaTeX 0.19, `pdfjs-dist`, Recharts, `motion`, `@phosphor-icons/react`
  - Testing & CI: Vitest 5 (`vitest.config.ts` + `src/__tests__/*.test.ts`), P0/v2.7–v3.1 integration & bank audit scripts (`scripts/`), and GitHub Actions CI Quality Gate (`.github/workflows/ci-quality.yml`)
  - Desktop Shell: Electron 34, `esbuild` (`dist-electron/main.cjs` + `dist-electron/preload.cjs`), `electron-builder` 25 (`electron-builder.yml` with `publish: null`)
  - Browser Companion: Chrome / Edge Manifest V3 (`browser-extension/`) talking exclusively to Electron's strict `127.0.0.1` loopback HTTP bridge (`electron/browserBridge.ts`)
  - Persistence: Local-First JSON (`qinghe-study-state.json` on Electron, `localStorage` key `qinghe_study_os_state_v4_kaoyan28` on Web with automatic non-destructive migration from `qinghe_study_os_state_v3_kaoyan28`), pure-offline BM25 Local Study RAG cache (`qh_local_rag_index_v1`), optional zero-cost Cloud Sync (Jianguoyun WebDAV / GitHub Private Gist).

---

## 2. Directory & File Ownership Map

```text
qinghe-study-os/
├── index.html                   # Primary StudyOS Workbench entry (dist-web/index.html)
├── landing.html                 # v3.2.0 Standalone Botanical Open-Source Product Showcase (dist-web/landing.html)
├── vitest.config.ts             # v3.2.0 Vitest 5 unit test configuration (@ alias, src/__tests__/**/*.test.ts)
├── browser-extension/           # Chrome / Edge Manifest V3 companion extension (127.0.0.1 loopback pairing, Bilibili ?t=N frame capture, admin-free focus tab guard)
├── electron/
│   ├── main.ts                  # Main process: BrowserWindow, HUD, 800ms exam-lock watchdog + multi-monitor curtain,
│   │                            # powerMonitor idle/power IPC, 7-day rolling daily backups + auto-recovery, tray,
│   │                            # emergency shortcuts, authorizedVaultRoots, webhook/cloud/notify/lan-snap/browser-bridge IPC
│   ├── preload.ts               # contextBridge exposing window.qingheDesktop (DesktopBridgeAPI)
│   ├── monitor.ts               # Cross-platform foreground monitor (AppleScript / persistent low-CPU Win32 PowerShell daemon),
│   │                            # studyTitleWhitelist, PROTECTED_PROCESSES, atomic hosts block/restore
│   ├── lanSnapBridge.ts         # Zero-dependency ISO 18004 QR SVG encoder (V1-V8 ECC-M) + ephemeral LAN HTTP phone-snap bridge
│   └── browserBridge.ts         # Strict 127.0.0.1-only loopback HTTP bridge (port 47821 / ephemeral fallback), 32-hex timingSafeEqual token, chrome/edge-extension CORS, /api/health|focus-state|capture-note
├── src/
│   ├── landing/                 # v3.2.0 Standalone product showcase assets (zero CDN, Light + Deep Forest Dark toggle, 30s VP9 video controls)
│   │   ├── main.ts              # Theme persistence, chapter-seek showcase video controls, copyable AI quickstart
│   │   └── landing.css          # Botanical Precision Light + Deep Forest Dark standalone showcase styling
│   ├── __tests__/               # v3.2.0 Fast deterministic Vitest unit test suites (zero external network calls)
│   │   ├── fsrs-planner.test.ts         # FSRS memory scheduling, 4-subject 500pt mock & radar ROI (0-NaN), stage-aware planner
│   │   ├── storage-migration.test.ts    # P0 formal vs demo, v3->v4 migration, v2.9–v3.2 extended fields & pre-switch backups
│   │   ├── import-dna-rag.test.ts       # JSON/MD/CSV question import + KaTeX guard, Anki/TSV/CSV vocab import, Mistake DNA, bilingual BM25 RAG
│   │   └── gemini-bridge-interview.test.ts # 12-tier 48-model Auto-Probe, 429/503 parser & failover, QR SVG + BrowserBridge loopback, Interview simulator
│   ├── types/
│   │   ├── index.ts             # Single source of truth for ALL shared TS contracts (incl. v3.2.0 Interview* types) & DesktopBridgeAPI
│   │   └── vite-env.d.ts        # Vite & asset module declarations
│   ├── styles/
│   │   └── index.css            # Botanical Precision Light + Deep Forest Dark CSS tokens & KaTeX/Recharts overrides
│   ├── data/
│   │   ├── seedData.ts          # v4 Formal Zero-Start default + explicit Demo factory + OFFICIAL_CATALOG_REVISION
│   │   ├── math2Bank.ts         # Math II: 12 nodes, 60 base audited questions (with gradingRubric), 56 FormulaItems
│   │   ├── english1Bank.ts      # English I: 8 nodes, 42 base audited questions (6 passages), 168 vocab, 32 sentences, 8 essays
│   │   ├── bioPoliticsBank.ts   # NJU Biology (10 nodes / 30 base Q / 45 terms) + Politics (8 nodes / 24 base Q)
│   │   ├── bioPathwayData.ts    # NJU Bio Lab: 34-node / 40-edge metabolic network, 8 classic perturbations, 12 rate-limiting enzyme quiz slots, 6 base experimental design scenarios
│   │   ├── lab3dData.ts         # v3.0.0 3D Math II scenes (3), NJU Bio GLB anatomy models (4, 16 hotspots), and embedded mechanism WebM metadata (3 nodes)
│   │   ├── interviewScripts.ts  # v3.2.0 3 authentic NJU School of Life Sciences Re-Exam tracks (en_intro, 3 Nature/Cell abstracts, agronomy_pressure)
│   │   ├── supplementBank.ts    # 64 supplemented high-yield Kaoyan questions (SUPPLEMENT_QUESTIONS -> 220 base total)
│   │   └── arsenal/             # v3.1.0 Official Super Content Arsenal (5 strictly lazy dynamic-import packs):
│   │       ├── index.ts         # ARSENAL_PACK_CATALOG + async loadArsenalPack() dynamic import registry
│   │       ├── eng1Vocab1200.ts # 1,200 unique Kaoyan Eng1 words across 30 Lists (40/list), IPA, roots, examples
│   │       ├── eng1Readings14.ts# 14 new Economist/Nature/Science passages (-> 20 total), 60 Qs, 100% verbatim highlightSentence
│   │       ├── math2Mother40.ts # 45 Math II multiSolution mother Qs (-> 125 total) across all 12 nodes
│   │       ├── njuBio500Cards.ts# 500 unique deep NJU Biology flashcards (0 dupes vs base, KaTeX Rules A & B)
│   │       └── njuBioExp20.ts   # 14 new NJU Biology experimental design paradigms (-> 20 total)
│   ├── services/
│   │   ├── ai/                  # v3.2.0 Zero-cycle modular AI engine (re-exported 100% by thin barrel src/services/aiAgent.ts):
│   │   │   ├── geminiModels.ts  # Model generation parsing, latest-gen ranking, 12-tier multi-gen Auto-Probe, 429/503 error parser & failover picker
│   │   │   ├── providers.ts     # Gemini & OpenAI-compatible HTTP/SSE streaming clients, 503 retry + failover, diagnostics
│   │   │   ├── offlineEngines.ts# Honest offline grading, paper OCR fallback, 160+ word glossary, Feynman offline engine, truncateLatexSafe
│   │   │   ├── studyTasks.ts    # Live-LLM + offline-fallback orchestrators (syllabus, grading, variants, Feynman, OCR, word lookup)
│   │   │   └── interviewEngine.ts # v3.2.0 askInterviewFollowUpStream & evaluateInterviewSession (streaming + NJU Biology offline fallback)
│   │   ├── aiAgent.ts           # Thin 64-line backward-compatible barrel re-exporting all src/services/ai/* APIs
│   │   ├── fsrs.ts              # FSRS memory curve, flashcard scheduling, quiz, 4-subject 3h full mock exam assembly & 500pt NJU radar/ROI summary
│   │   ├── planner.ts           # Stage-aware dynamic daily scheduler (foundation/reinforcement/sprint)
│   │   ├── localRag.ts          # v3.1.0 Pure-offline bilingual BM25 (k1=1.5, b=0.75) chunker, inverted index, [file · P.X/§Sec] citations & localStorage cache
│   │   ├── questionBankImport.ts # JSON / Markdown / CSV batch question-bank parser, KaTeX validator & exporter
│   │   ├── vocabImport.ts       # Pure-JS Anki .apkg ZIP & TSV/CSV/TXT deck parser (HTML strip, phonetics, KaTeX Rule B, dedup)
│   │   ├── mistakeDna.ts        # 5-dimension Mistake DNA auto-tagger, clustering (0-NaN) & 15-min surgical drill assembler
│   │   ├── documentParser.ts    # Offline pdfjs-dist PDF (up to 120 pages) / MD / TXT parser + chapter extraction
│   │   ├── ambientAudio.ts      # Offline Web Audio procedural soundscape synthesizer (rain/library/forest/alpha)
│   │   ├── exportService.ts     # Printable A4 mistake paper HTML, pre-exam 7-day A4 2-column foldable pocket booklet (KaTeX MathML) & Obsidian Markdown export
│   │   ├── webhookNotifier.ts   # Feishu / WeCom / DingTalk / Custom JSON social supervision webhook sender
│   │   ├── cloudSync.ts         # Jianguoyun WebDAV & GitHub Private Gist snapshot push/pull (credential sanitization)
│   │   ├── updateChecker.ts     # Silent session-cached GitHub Releases checker & semver comparator (classifies desktop + browser-extension zip)
│   │   ├── storage.ts           # v4 local persistence, non-destructive v3->v4 migration, installedArsenalPacks, 4-subject mock, botanicalSpecies, render3dEnabled & interviewRecords hydration
│   │   └── desktopBridge.ts     # Renderer-side Electron IPC wrapper (incl. browser-bridge status/token/focus/capture) + safe Web browser fallbacks
│   ├── store/
│   │   ├── useStudyStore.tsx    # Lean 1,058-line React Context state orchestrator (down from 7,359 lines)
│   │   └── slices/              # v3.2.0 Zero-cycle domain slices:
│   │       ├── profileBackupSlice.ts    # Formal/demo switching, pre-switch backup, 7-day rolling backups, JSON import/export
│   │       ├── supervisionSyncSlice.ts  # Foreground monitor, exam lock, AFK idle guard, webhooks, cloud sync, AI probe, browser bridge sync
│   │       ├── vaultRagArsenalSlice.ts  # Local folder vault scan/read/sync, offline BM25 RAG index/search, lazy Arsenal pack install
│   │       ├── assessmentQuizSlice.ts   # Quiz/exam/full-mock/Mistake DNA/paper OCR/batch import + saveInterviewRecord & deleteInterviewRecord
│   │       ├── flashcardsFeynmanSlice.ts# FSRS flashcards, Feynman tutor hooks & A4/Obsidian exports
│   │       ├── storeHelpers.ts          # Shared pure state/date/toast helpers
│   │       └── studyContextTypes.ts     # Typed StudyContextValue contract
│   └── components/
│       ├── layout/              # AppShell.tsx (Demo strip + Quickstart ? + InterviewSimulatorModal host), Sidebar.tsx (6 routes + 南大复试舱 + 产品展示页 link + profile/AI/update pills)
│       ├── dashboard/           # DashboardView.tsx (全局作战台 full vs 极简开工 focus_first, A4 foldable booklet CTA, contracts, memory rescue), BotanicalGreenhouseCard.tsx (2D herbarium SVG + lazy 3D Terrarium toggle + vitality engine)
│       ├── curriculum/          # Lean 526-line CurriculumView.tsx orchestrator + ArsenalManagerModal.tsx, BioPathwayLab.tsx, ExperimentalDesignLab.tsx, MechanismVideoCard.tsx, FeynmanTutorModal.tsx
│       │   └── panels/          # KnowledgeTreePanel.tsx, ResourceVaultPanels.tsx, LocalFolderRagPanel.tsx, AddCourseDrawer.tsx, curriculumShared.ts
│       ├── lab3d/               # ThreeViewportCore.tsx (shared power-safe WebGL viewport + IntersectionObserver/hidden pause + dispose), Math3dLab.tsx, Bio3dAnatomyLab.tsx, Terrarium3dView.tsx
│       ├── flashcards/          # FlashcardView.tsx (FSRS studio + Arsenal trigger + 拼写默写 spelling diff + audio loop听背 + keyboard flow), VocabImportModal.tsx
│       ├── exam/                # Lean 411-line ExamCenterView.tsx orchestrator + InterviewSimulatorModal.tsx (v3.2.0 STT/TTS streaming re-exam cabin & scorecard), LanSnapModal.tsx, ScratchpadCanvas.tsx, QuestionBankManagerModal.tsx, FullMockExamModal.tsx
│       │   └── panels/          # ActiveQuizRunnerPanel.tsx (incl. post-submission multiSolution 3-column card), FullMockHubPanel.tsx, MistakeBookPanel.tsx, PaperMistakeModal.tsx, PracticeTabsPanel.tsx, ExamHistoryPanel.tsx, examShared.ts, ExamSharedBlocks.tsx
│       ├── analytics/           # AnalyticsView.tsx (60-day heatmap, growth curves, Mistake DNA 5-cluster diagnosis & CTA, clean zero-states)
│       ├── settings/            # Lean 427-line SettingsView.tsx tab shell + deep-link anchor router
│       │   └── tabs/            # AppearanceFocusTab.tsx, SupervisionGuardTab.tsx, AiEngineTab.tsx, VaultCloudExtensionTab.tsx, ProfileBackupUpdateTab.tsx, settingsHelpers.ts
│       ├── common/              # MathText.tsx (KaTeX renderer), CommandPalette.tsx (Cmd/Ctrl+K + live Local RAG BM25 citations + Arsenal jump)
│       ├── focus/               # FocusStudioModal.tsx (fullscreen ring timer + Web Audio mixer + zero-GPU Botanical Greenhouse badge)
│       ├── hud/                 # FloatingHudView.tsx (frameless Electron always-on-top bar at #/hud)
│       ├── lock/                # ExamLockOverlay.tsx (Lv.3 fullscreen lock + high-friction escape)
│       ├── onboarding/          # OnboardingWizard.tsx (3-step setup: Formal zero-start default + Demo opt-in + 48-model search/auto-probe + multimodal/webhook notice)
│       ├── guide/               # QuickstartGuideModal.tsx (interactive《3 分钟上手手册》: dynamic CURRENT_APP_VERSION badge, 6-step live checklist + v3.2.0 Interview Simulator & landing.html playbooks, ? hotkey)
│       └── web/                 # DownloadModal.tsx (3-platform edition comparison & JSON export)
├── public/assets/
│   ├── 3d/                      # 5 Blender 5.3.0 matte-lab .glb models (dna_helix, atp_synthase, mitochondria_etc, protein_fold, arabidopsis_terrarium; each <= 500 KB)
│   └── media/                   # 3 looping VP9 mechanism WebMs (oxphos-proton-pump, lac-operon-switch, polar-double-integral; <= 1.5 MB) + qinghe-showcase.webm
├── scripts/
│   ├── blender/                 # Offline Blender 5.3.0 procedural GLB generator (excluded from Electron packaging)
│   ├── media/                   # Offline Pillow + FFmpeg VP9/H.264 generator (excluded from Electron packaging)
│   ├── build-win.bat            # Windows 11 local packaging script
│   ├── test-p0-migration.mjs    # Automated P0 formal/demo isolation & v3->v4 non-destructive migration test
│   ├── test-v27.mjs             # Automated v2.7.0 monitor daemon, rolling backups, SSE streaming fallback & defaults test
│   ├── test-v28.mjs             # Automated v2.8.0 live LAN Snap HTTP/QR/security, Anki/vocab parser, Mistake DNA & 12-tier P0 Gemini Auto-Probe test
│   ├── test-v29.mjs             # Automated v2.9.0 4-subject 500pt full mock & radar, NJU Bio Lab data/KaTeX, Botanical Greenhouse 6-stage growth & A4 foldable booklet test
│   ├── test-v30.mjs             # Automated v3.0.0 GLB magic/size/mesh audit, WebM/MP4 ffprobe check, packaging hygiene & vendor-three isolation, lab3dData KaTeX & 3D preference hydration test
│   ├── test-v31.mjs             # Automated v3.1.0 live 127.0.0.1 BrowserBridgeManager HTTP/CORS/auth/capture test, MV3 manifest & zip packaging, bilingual BM25 Local RAG & lazy Arsenal chunk isolation test
│   └── audit-question-bank.mjs  # Automated full question-bank + all 5 lazy Arsenal packs structural, KaTeX & deduplication audit script
├── docs/
│   ├── QUESTION_BANK_AUDIT.md   # Full question-bank domain & structural audit report
│   └── VERIFICATION_MATRIX.md   # Honest matrix: macOS local verified vs Win11 real-hardware unverified checklist
└── .github/workflows/
    ├── ci-quality.yml           # v3.2.0 CI Quality Gate on push/PR (typecheck, test:unit, test:p0, audit:bank, build:web)
    ├── deploy-web.yml           # Auto-deploys dist-web/ (index.html + landing.html) to GitHub Pages on push to main/master
    ├── build-windows.yml        # CI artifact check on windows-latest (--publish never, GH_TOKEN unset)
    └── release-all.yml          # Tag push (v*.*.*) -> parallel Win11 + macOS builds (--publish never) -> packages browser-extension zip + SHA256SUMS.txt -> GitHub Release
```

---

## 3. Core Contracts (`src/types/index.ts`)

Always import and extend shared types from `src/types/index.ts` instead of re-declaring duplicate shapes across files:

- **Top-level state (`StudyAppState`)**: Persisted as a single atomic JSON document (`version: 4`, `profileMode: 'formal' | 'demo'`, `catalogRevision?: number`, `installedArsenalPacks?: string[]`, `dashboardMode?: DashboardMode`, `botanicalSpecies?: BotanicalSpecies`, `render3dEnabled?: boolean` default `true`, `greenhouseViewMode?: GreenhouseViewMode` default `'2d'`, `interviewRecords?: InterviewSessionRecord[]` default `[]`). Includes `studentProfile`, `courses`, `nodes`, `tasks`, `questions`, `mistakes` (with optional `reasonTag?: MistakeReasonTag`), `examReports`, `fullMockReports`, `flashcards`, `formulas`, `longSentences`, `essayTemplates`, `heatmapHistory`, `supervision` (with `idlePauseMinutes?: number` default `5` and `multiMonitorLockMask?: boolean` default `true`), `aiConfig`, `webhookConfig`, `dailyContract`, `cloudSyncConfig`, `focus`, `localVaultPath`, etc.
- **Wave-6 NJU Biology Re-Exam Interview Simulator Contracts**: `InterviewTrackId` (`'en_intro' | 'nature_abstract' | 'agronomy_pressure'`), `InterviewTurn`, `InterviewPolishTip`, `InterviewScorecard` (`fluencyScore`, `depthScore`, `logicScore`, `overallScore`, `grade: 'A+' | 'A' | 'B+' | 'B' | 'C'`, `strengths`, `weaknesses`, `polishTips`, `summary`, `attribution`), and `InterviewSessionRecord` (persisted via `saveInterviewRecord` / `deleteInterviewRecord` & hydrated cleanly in `storage.ts`).
- **Curriculum, Assessment & Wave-5 Arsenal/RAG**:
  - `Course` (`id`, `category`, `weight`, `dailyMinutes`, `examDate`)
  - `KnowledgeNode` (`id`, `courseId`, `chapter`, `title`, `summary`, `keyPoints`, `formulasOrTerms`, `notes`, `mastery`, `fsrs: FSRSState`)
  - `Question` (`type: 'single' | 'multi' | 'short_answer' | 'feynman'`, `prompt`, `options`, `correctAnswer`, `gradingRubric`, `rubricKeywords`, `multiSolution?: { fastTrick: string; standardMethod: string; examTrap: string }`, `passage?: QuestionPassage`, `subjectKind`, `source?: 'seed' | 'ai_generated' | 'mistake_variant' | 'imported'`, `sourceTag?: string`, `yearTag?: string`, `addedByUser?: boolean`)
  - `ArsenalPackId` (`'eng1_vocab_1200' | 'eng1_readings_20' | 'math2_mother_120' | 'nju_bio_500_cards' | 'nju_bio_exp_20'`) & `ArsenalVocabEntry`
  - `RagDocumentChunk`, `RagSearchHit`, `RagIndexStats` (pure-offline bilingual BM25 Local Study RAG contracts)
  - `QuestionBankImportPreview` / `QuestionBankImportValidationError` (typed validation result for JSON / Markdown / CSV batch question-bank imports)
  - `FullMockExamPaper` / `FullMockExamReport` (`politics_100` 100pt/180m, `english1_100` 100pt/180m, `math2_150` 150pt/180m, `nju_bio_150` 150pt/180m + NJU Biology 500pt composite pass/safe lines & 10h ROI radar summary)
  - `ExperimentalDesignScenario` (6 base + 14 Arsenal = 20 NJU Biology 5-step experimental design cases), `BotanicalSpecies` / `BotanicalStageId` (`arabidopsis | rice`, `seed`..`silique`), and Wave-4 3D contracts (`Math3dSceneId`, `Bio3dModelId`, `GreenhouseViewMode`).
- **Memory & Resources**: `FlashcardItem` (`deck`, `front`, `back`, `latex?`, `phonetic?`, `secondaryMeaning?`, `fsrs`), `VocabImportPreviewItem` / `VocabImportPreview`, `MistakeDnaCluster`, `FormulaItem`, `LongSentenceItem`, `EssayTemplateItem`.
- **AI Honesty, Streaming & Attribution**: `AiConfig` tracks `connectionStatus: 'untested' | 'connected' | 'error'`. Streaming endpoints accept `AiStreamCallbacks` (`{ onChunk?, signal? }`) and multi-turn `FeynmanTurn` messages (`'student' | 'teacher' | 'user' | 'assistant'`). Every AI result (streaming or non-streaming) carries `AiRuntimeAttribution` (`engine`, `model`, `isLiveExternal`, `fallbackReason`, `latencyMs`) — **never fake a green external AI state when falling back to `builtin`**.
- **Electron IPC (`DesktopBridgeAPI`)**: Every desktop capability (including `getSystemIdleSeconds`, `onSystemPowerEvent`, `listStateBackups`, `restoreStateBackup`, `startLanSnapSession`, `stopLanSnapSession`, `onLanSnapPhotoReceived`, and Wave-5 browser bridge methods `getBrowserBridgeStatus`, `regenerateBrowserBridgeToken`, `syncBrowserBridgeFocusState`, `onBrowserNoteCaptured` with `BrowserBridgeStatus` / `BrowserBridgeFocusState` / `BrowserNoteCapturePayload`) MUST be declared on `DesktopBridgeAPI`, bridged in `electron/preload.ts`, handled in `electron/main.ts`, AND given a non-crashing Web fallback in `src/services/desktopBridge.ts`.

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
   - `FormulaItem.latex` and `FlashcardItem.latex` store **pure raw LaTeX** with **NO** leading/trailing `$` or `$$`!
   - Why: `CurriculumView.tsx` and `FlashcardView.tsx` render them via `<MathText text={`$$${item.latex}$$`} />`. Wrapping `$` inside `.latex` causes broken `$$$$...$$$$` output.
   - Remember to double-escape backslashes in TypeScript string literals:
     ```ts
     // CORRECT (FormulaItem.latex / FlashcardItem.latex)
     latex: '\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1',

     // WRONG — DO NOT wrap in $ or $$
     latex: '$$\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$$',
     ```

---

## 5. Visual Design System Rules (`src/styles/index.css`)

- **Dual Theme Architecture** (`document.documentElement.dataset.theme = 'light' | 'dark'`):
  - **Botanical Precision Light**: `#F7F9F7` canvas, `#FFFFFF` surface, `#EFF4F0` subtle surface, `#DCE5DF` border, `#14241E` primary ink, `#52665E` secondary ink, `#1B7F5C` Botanical Emerald accent.
  - **Deep Forest Dark**: `#0D1512` canvas, `#14201B` surface, `#1B2B24` subtle surface, `#273C33` border, `#EBF3EF` primary ink, `#A6BDB2` secondary ink, `#2EA87B` luminous forest emerald accent.
- **Token Usage**:
  - Prefer semantic CSS custom properties (`bg-[var(--qh-surface)]`, `border-[var(--qh-border)]`, `text-[var(--qh-ink)]`, `bg-[var(--qh-accent-tint)]`, `text-[var(--qh-accent-ink)]`) and built-in primitives (`.qh-card`, `.qh-card-subtle`, `.qh-focus-ring`, `.font-mono-num`).
  - Note that `src/styles/index.css` also provides `[data-theme="dark"]` remapping for the core botanical hex classes (`#F7F9F7`, `#FFFFFF`, `#FAFDFB`, `#EFF4F0`, `#14241E`, `#52665E`, `#7C8F87`, `#DCE5DF`, `#E7F4EE`, `#15694B`, `#B9DEC9`, `#FEF6E7`, `#FCECEC`), so stay strictly inside this palette — **arbitrary unmapped hex colors will break Dark Mode contrast**.
- **Non-Negotiable Aesthetic Constraints**:
  - **Icons**: Use `@phosphor-icons/react` ONLY (`weight="regular" | "duotone" | "bold" | "fill"`). Verify every imported icon exists in `@phosphor-icons/react` via `npm run typecheck`.
  - **Zero Emojis**: Do NOT put emojis in UI labels, buttons, headings, toasts, or status badges.
  - **Zero AI-Purple Slop**: Never introduce violet/indigo/neon-purple gradients or glowing cyberpunk styling.
  - **Tabular Numerals**: Apply `font-mono-num` (or `tabular-nums`) to all timers, scores, percentages, counts, dates, and version badges so numbers never jitter.

---

## 6. Electron IPC & OS Security Boundaries

Never weaken these hard safety invariants in `electron/main.ts`, `electron/preload.ts`, or `electron/monitor.ts`:

1. **Strict Renderer Sandbox**:
   - `BrowserWindow` uses `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
   - External URLs opened with `target="_blank"` are intercepted by `setWindowOpenHandler` and opened safely via `shell.openExternal` (HTTP/HTTPS only).
2. **`authorizedVaultRoots` Path Sandbox (`electron/main.ts`)**:
   - Local Study Folder IPC (`vault:scan-folder`, `vault:read-file`, `vault:write-markdown`, `vault:open-explorer`) MUST resolve paths with `fs.realpath` and verify membership in `authorizedVaultRoots`.
   - Never accept arbitrary filesystem paths from the renderer; block `..` traversal and symlink escapes; enforce size limits (`2 MB` text / `25 MB` binary) and restrict Markdown writes strictly inside `<vaultRoot>/青禾同步笔记/`.
3. **Process Protection (`electron/monitor.ts`)**:
   - `PROTECTED_PROCESSES` (`explorer`, `finder`, `windowserver`, `dwm`, `taskmgr`, `powershell`, `terminal`, `qinghe`, etc.) MUST NEVER be minimized or killed.
   - `NON_KILLABLE_BROWSER_OR_STUDY_PROCESSES` (`chrome`, `msedge`, `safari`, `arc`, `obsidian`, `wps`, `code`, etc.) MUST NEVER be terminated (`close_app` degrades safely to `minimize_app`).
   - Only explicit standalone game/entertainment clients in `STANDALONE_TERMINATABLE_PROCESSES` are eligible for hard close.
   - `studyTitleWhitelist` permits study lectures on Bilibili/YouTube/Zhihu in browsers while strictly keeping standalone game clients blocked regardless of window title.
4. **System Hosts Crash-Recovery (`electron/main.ts` + `electron/monitor.ts`)**:
   - Hosts blocking MUST stay fenced between `# >>> QINGHE_STUDY_OS_BLOCK_START` and `# <<< QINGHE_STUDY_OS_BLOCK_END`.
   - `restoreHostsFile()` / `restoreHostsFileSync()` MUST remain wired to `app.whenReady()` (crash recovery), `before-quit`, `will-quit`, `SIGINT`, and `SIGTERM` so users are never stranded with a broken hosts file.
5. **Emergency Escape & Multi-Monitor Lock Curtain Invariant (`Ctrl+Shift+Alt+E` / `Cmd+Shift+Alt+E`)**:
   - Registered via `globalShortcut` AND exposed in the tray menu. Triggering it ALWAYS clears `isExamLocked`, stops the 800ms focus watchdog, destroys all secondary-display Deep Forest lock curtain windows (`destroyExamLockCurtains`), exits fullscreen/kiosk/alwaysOnTop, and notifies the renderer. **NEVER disable or hide this escape hatch.**
6. **Rolling Daily Backup Path Sandbox (`electron/main.ts`)**:
   - Daily rolling snapshots live strictly under `userData/backups/qinghe-backup-YYYY-MM-DD.json` (max 7 daily files, auto-pruned). `state:restore-backup` MUST validate filenames against `/^qinghe-backup-\d{4}-\d{2}-\d{2}\.json$/`, check `isPathInsideRoot`, and verify canonical `fs.realpath` containment before reading.
7. **Network Proxy Guards (`webhook:send` & `cloud:request`)**:
   - Validate `http(s)://` URLs, enforce timeouts (`10s` webhook / `20s` cloud) and response caps (`15 MB`), allow only explicit HTTP methods (`GET/PUT/POST/PATCH/MKCOL`), and strip local credentials/API keys before uploading cloud sync snapshots (`src/services/cloudSync.ts`).
8. **LAN Phone-Snap Bridge Sandbox (`electron/lanSnapBridge.ts` & `electron/main.ts`)**:
   - Ephemeral LAN HTTP server binds `0.0.0.0:0` on demand only when the modal opens, generates a 24-hex crypto-random per-session token verified via `crypto.timingSafeEqual` (`403` on mismatch/missing), auto-expires in 15 minutes, enforces a 10 MB body cap (`413`), validates image magic bytes (`JPEG`/`PNG`/`WebP` only, `400` otherwise), performs zero disk writes (memory buffer → base64 dataUrl), and tears down immediately on modal close, window close, `before-quit`, `will-quit`, `SIGINT`, or `SIGTERM`.
9. **Strict `127.0.0.1` Loopback Browser Companion Bridge (`electron/browserBridge.ts` & `browser-extension/`)**:
   - Binds strictly to `127.0.0.1` ONLY (default port `47821`, ephemeral `0` fallback if busy — NEVER `0.0.0.0`), rejects any non-loopback `remoteAddress` (`403`), enforces strict CORS allowing ONLY `chrome-extension://` and `edge-extension://` origins (`403` on other `Origin` headers), validates the persisted/regenerable 32-hex `X-QingHe-Token` exclusively via `crypto.timingSafeEqual` (`401` on missing/mismatch), caps `POST /api/capture-note` at 8 MB (`413`) with JPEG/PNG/WebP magic-byte verification (`400`), and tears down cleanly on `before-quit`, `will-quit`, `SIGINT`, or `SIGTERM`.

---

## 7. P0 Formal vs Demo Profile & v4 Non-Destructive Migration Invariants

Never break these production data-safety and honesty invariants introduced in `v2.6.0`:

1. **Formal Zero-Start Default (`createFreshFormalStudyState()` in `src/data/seedData.ts`)**:
   - Every brand-new installation MUST start in `profileMode: 'formal'` (`version: 4`, `onboardingCompleted: false`) with **zero fabricated personal records**: `streakDays: 0`, `disciplineScore: 100`, `mistakes: []`, `examReports: []`, `fullMockReports: []`, `distractionLogs: []`, `breakageLogs: []`, `webhookLogs: []`, `dailyStats: []`, `heatmapHistory: {}`, `vocabReviewedToday: 0`, all 38 node masteries set to `0`, and all FSRS cards initialized cleanly to `state: 'new'`.
   - The full official curriculum and study library (4 courses, 38 nodes, all 220 audited questions, 269 flashcards, 56 Math II formulas, 32 long sentences, 8 essay templates) MUST remain 100% available in formal zero-start mode.
2. **Explicit Opt-In Demo Isolation (`createDemoStudyState()`)**:
   - The 60-day heatmap / 28-day streak / 8 sample mistakes / 102.5 Math II mock sample (`profileMode: 'demo'`) MUST ONLY load when the user explicitly selects **「演示体验档案」** in Onboarding Step 1 or Settings.
   - Whenever `profileMode === 'demo'`, `AppShell.tsx` MUST display the amber top notice bar with 1-click return to formal mode (`resetToFormalProfile`) or restoration of the pre-switch backup (`restorePreSwitchBackup`), and `Sidebar.tsx` MUST badge the active profile (`正式档` vs `演示档`).
   - Switching to Demo or resetting to Formal MUST save a pre-switch local safety backup (`savePreSwitchBackup`) whenever `hasMeaningfulUserProgress(state)` is true, and default `resetToFormalProfile({ preserveConfig: true })` preserves user `aiConfig` / `cloudSyncConfig` / `localVaultPath`.
3. **v3 → v4 Non-Destructive Upgrade Migration (`src/services/storage.ts`)**:
   - `CURRENT_SCHEMA_VERSION = 4`. Storage MUST read BOTH `qinghe_study_os_state_v4_kaoyan28` AND legacy `qinghe_study_os_state_v3_kaoyan28` (plus Electron `qinghe-study-state.json`), and store pre-switch snapshots under `qinghe_study_os_pre_switch_backup_v4`.
   - **NEVER wipe, reset, or overwrite** an existing user's real progress (`studentProfile`, `tasks`, `mistakes`, `examReports`, `fullMockReports`, `heatmapHistory`, `dailyStats`, `breakageLogs`, `distractionLogs`, `courses`, `nodes` mastery/notes/FSRS, `flashcards` FSRS/custom cards, `aiConfig`, `webhookConfig`, `cloudSyncConfig`, `localVaultPath`) during migration!
   - Non-destructively append newly added official catalog items (`OFFICIAL_CATALOG_REVISION = 260`) whose `id` is absent from the user's persisted state without modifying existing items.
4. **Webhook Default-Off Invariant**:
   - `webhookConfig.enabled` MUST default to `false` in fresh formal state, demo state, and reset flows. Never enable external notifications automatically or send test payloads without explicit user interaction.
5. **Honest Multimodal OCR & Scratchpad Grading Disclosure**:
   - Paper mistake photo OCR (`+ 拍纸质错题入库`) and handwritten scratchpad photo grading (`Ctrl+V` / `⌘V`) REQUIRE an external multimodal vision-capable model (e.g., Gemini API or vision-enabled OpenAI-compatible model).
   - In `OnboardingWizard.tsx` Step 3, `SettingsView.tsx`, and `ExamCenterView.tsx`, when `aiConfig.provider === 'builtin'` or `!aiConfig.enableMultimodalGrading`, ALWAYS display an unmistakable amber disclosure warning that offline mode cannot truly read image contents and only provides rule/text fallback, and label offline outputs as **`离线规则兜底（未进行真实图片 OCR）`**.

---

## 8. P2 Sustainable Question-Bank Batch Import Schema (JSON / Markdown / CSV)

To support full 357-day Kaoyan prep (660/880/1000题, past exam papers, and NJU Biology real-paper packs) without editing TypeScript source files, users and AI assistants (**Antigravity / Gemini CLI / Codex**) can generate question packs and import them directly inside **「测评与错题 → 题库管理与批量补题」** (`src/services/questionBankImport.ts` + `QuestionBankManagerModal.tsx`).

### Valid Built-in Course & Node IDs
- **考研数学二 (`course-math2`)**: `node-m2-1` through `node-m2-12` (高数 9 讲 + 线代 3 讲)
- **考研英语一 (`course-eng1`)**: `node-e1-1` through `node-e1-8`
- **南京大学生物学 (`course-nju-bio`)**: `node-bio-1` through `node-bio-10`
- **考研政治 (`course-politics`)**: `node-pol-1` through `node-pol-8`

### Format 1: JSON Pack (Recommended for Antigravity Batch Generation)
Accepts either a top-level array `[...]` or `{ "sourceTag": "2025数二真题", "questions": [...] }`:
```json
{
  "sourceTag": "2025数二真题精选",
  "questions": [
    {
      "id": "imp-m2-2025-01",
      "type": "single",
      "courseId": "course-math2",
      "nodeId": "node-m2-1",
      "yearTag": "2025",
      "difficulty": 3,
      "prompt": "计算极限 $\\lim_{x \\to 0} \\frac{\\tan x - \\sin x}{x^3}$ 的值为（  ）",
      "options": ["A. $0$", "B. $\\frac{1}{2}$", "C. $1$", "D. $\\frac{1}{6}$"],
      "correctAnswer": "B",
      "explanation": "提取 $\\sin x$ 得 $\\frac{\\sin x(1 - \\cos x)}{x^3 \\cos x} \\sim \\frac{x \\cdot \\frac{1}{2}x^2}{x^3} = \\frac{1}{2}$。"
    },
    {
      "id": "imp-bio-nju-01",
      "type": "short_answer",
      "courseId": "course-nju-bio",
      "nodeId": "node-bio-3",
      "yearTag": "2026模拟",
      "difficulty": 4,
      "prompt": "简述竞争性抑制与非竞争性抑制对酶动力学参数 $K_m$ 与 $V_{max}$ 的影响及机理差异。",
      "correctAnswer": "竞争性抑制使表观 $K_m$ 增大、$V_{max}$ 不变；非竞争性抑制使 $K_m$ 不变、$V_{max}$ 降低。",
      "rubricKeywords": ["竞争性抑制", "Km增大", "Vmax不变", "非竞争性抑制", "Vmax降低"],
      "gradingRubric": [
        "竞争性抑制剂与底物竞争活性中心，提高底物浓度可逆转，$K_m$ 增大而 $V_{max}$ 不变（5分）",
        "非竞争性抑制剂结合活性中心以外位点，降低有效酶量，$V_{max}$ 下降而 $K_m$ 不变（5分）"
      ],
      "explanation": "可借助 Lineweaver-Burk 双倒数图区分：竞争性抑制交于纵轴，非竞争性抑制交于横轴。"
    }
  ]
}
```
> **Rules**: Always double-escape LaTeX backslashes (`\\frac`, `\\lim`) in JSON; wrap inline math in `$...$` and display math in `$$...$$`; do **NOT** write raw Markdown `**bold**` asterisks in prompts or explanations; for `multi` questions provide an array like `["A", "C", "D"]` (or `"A,C,D"`).

### Format 2: Markdown Pack (Human- & Note-Friendly)
```markdown
## 题目 1
- 题型: single
- 课程: course-math2
- 考点: node-m2-1
- 来源: 2025数二真题
- 难度: 3
题干: 当 $x \to 0$ 时，$1 - \cos x$ 与 $a x^2$ 为等价无穷小，则 $a =$（  ）
A. $\frac{1}{4}$
B. $\frac{1}{2}$
C. $1$
D. $2$
答案: B
解析: 由等价无穷小公式 $1 - \cos x \sim \frac{1}{2}x^2$，故 $a = \frac{1}{2}$。
```

### Format 3: CSV Pack (RFC-4180 Quote-Safe)
Required header row:
```csv
type,courseId,nodeId,sourceTag,prompt,optionA,optionB,optionC,optionD,correctAnswer,explanation
single,course-politics,node-pol-1,肖1000精选,"马克思主义最鲜明的政治立场是（  ）","科学性","人民性","实践性","发展性",B,"人民至上是马克思主义最鲜明的政治立场。"
```
Every imported batch is validated **before** commit by `parseQuestionBankContent` (strict KaTeX compilation with `throwOnError: true`, option/answer consistency check, ID & normalized stem deduplication) and grouped by `sourceTag` for 1-click focused drilling (`startSourceTagQuiz`).

---

## 9. Step-by-Step Extension Recipes

### Recipe A: Add a New Course, Question Bank, or Flashcard Deck
1. Create or extend a bank file under `src/data/` (e.g., `src/data/bioPoliticsBank.ts` or a new `src/data/nju634Bank.ts`) exporting typed `Course`, `KnowledgeNode[]`, `Question[]`, and/or `FlashcardItem[]` using `src/types/index.ts`.
2. Ensure all prose math uses `$...$` / `$$...$$`, and raw `.latex` fields contain NO `$` wrappers. Give every entity a deterministic unique `id` (e.g., `'q-bio634-01'`, `'fc-bio634-01'`).
3. Register the new arrays in `src/data/seedData.ts`. If adding a brand-new `CourseCategory` or `FlashcardDeckKind`, update `src/types/index.ts` and any exhaustive `Record<..., ...>` maps (`FlashcardView.tsx`, `Sidebar.tsx`, `CurriculumView.tsx`).
4. Check `src/services/storage.ts` if existing persisted users should automatically merge newly added seed items on upgrade without losing progress.

### Recipe B: Add a New Modal or Top-Level Route
- **New Modal**:
  1. Create `src/components/<feature>/<Name>Modal.tsx` with `role="dialog"`, `aria-modal="true"`, backdrop click close, and `Escape` key close.
  2. Add open state & setter to `src/store/useStudyStore.tsx` and mount it inside `MainAppContent` in `src/App.tsx`.
  3. If implementing a right-hand slide-over drawer, dispatch `window.dispatchEvent(new CustomEvent('qh:drawer-state', { detail: { open } }))` so toasts shift out of the way cleanly.
- **New Route**:
  1. Add the route union value to `ActiveRoute` in `src/types/index.ts`.
  2. Add a navigation entry (with a Phosphor icon) to `navItems` in `src/components/layout/Sidebar.tsx`.
  3. Render the new view in `src/App.tsx` and add quick-jump commands in `src/components/common/CommandPalette.tsx`.

### Recipe C: Add a New Electron IPC Handler (Web-Safe)
1. Add the method signature to `DesktopBridgeAPI` in `src/types/index.ts`.
2. Implement and validate inputs in `ipcMain.handle('<domain>:<action>', ...)` inside `registerIpcHandlers()` in `electron/main.ts`.
3. Expose the invoke call in `electron/preload.ts` (`desktopBridgeApi`).
4. Add a wrapper with a safe browser fallback in `src/services/desktopBridge.ts` so `npm run build:web` and browser mode never throw `Cannot read properties of undefined`.

### Recipe D: Add a New Offline Ambient Sound or Settings Section
- **Ambient Sound**: Extend `AmbientSoundType` in `src/types/index.ts`, implement Web Audio synthesis in `src/services/ambientAudio.ts`, and add label/choice entries in `Sidebar.tsx`, `FocusStudioModal.tsx`, and `SettingsView.tsx`.
- **Settings Section**: Add `<section id="my-feature-settings" className="qh-card p-6 space-y-5">` in `src/components/settings/SettingsView.tsx`, and wire optional deep-link scrolling via `qh_settings_scroll_target` + `qh:scroll-to-settings-section`.

---

## 10. Mandatory Verification Commands

Before committing, opening a PR, or reporting completion, ALWAYS run:

```bash
npm run typecheck && npm run test:unit && npm run test:p0 && npm run test:v27 && npm run test:v28 && npm run test:v29 && npm run test:v30 && npm run test:v31 && npm run audit:bank && npm run build && npm run build:electron && npm run build:web
```

Checklist before finishing:
- [ ] Zero TypeScript errors in both renderer (`tsconfig.json`, including `src/__tests__/*` and `src/landing/*`) and Electron main/preload (`tsconfig.electron.json`).
- [ ] Both `dist/` (Electron renderer) and `dist-web/` (Web/PWA `index.html` + standalone `landing.html` showcase) build cleanly with `three` isolated into lazy `vendor-three` AND all 5 Arsenal packs isolated into lazy `arsenal-*` chunks (never preloaded in `index.html` or inlined in main entry).
- [ ] `npm run test:unit` (4 fast deterministic Vitest suites under `src/__tests__/`, zero external network calls) and `npm run test:p0` / `test:v27` / `test:v28` / `test:v29` / `test:v30` / `test:v31` all pass 100%.
- [ ] `npm run audit:bank` passes with 0 errors across all 220 base+supplement questions AND all 5 Arsenal packs (1,200 unique Eng1 vocab words, 20 Eng1 reading passages with 100% verbatim `highlightSentence`, 125 Math II questions with 45 `multiSolution`, 500 unique NJU Bio flashcards, 20 NJU Bio experimental design cases, 38 nodes, and all KaTeX expressions).
- [ ] Packaging commands (`dist:mac` / `dist:win`) and CI workflows keep `publish: null` + `--publish never` so CI packaging never crashes requesting `GH_TOKEN`.
- [ ] Checked UI in **both** Botanical Precision Light and Deep Forest Dark themes.
- [ ] Zero raw `$...$` leaks, zero double-wrapped `$$$$` in `.latex` fields, and zero raw `**` asterisks in question strings.
- [ ] Zero emojis in UI, `@phosphor-icons/react` icons only.
- [ ] Zero hardcoded personal paths, API keys, tokens, or company/internal registry URLs anywhere in tracked files or `package-lock.json`.
- [ ] Never claim Windows 11 real-hardware verification from a macOS cross-build — record build vs real-hardware status honestly in `docs/VERIFICATION_MATRIX.md`.
