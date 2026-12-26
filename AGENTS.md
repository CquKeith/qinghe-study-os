# AGENTS.md — AI Coding Guide for 青禾学律 · QingHe StudyOS (`v2.5.0`)

This file is the authoritative engineering manual for AI coding assistants (**Antigravity**, **Gemini CLI**, **Codex**, **Claude Code**, etc.) collaborating on `CquKeith/qinghe-study-os`. Read the relevant sections before editing code so every change preserves visual quality, KaTeX correctness, Web/Desktop parity, and Electron OS safety.

---

## 1. Project Identity & Tech Stack

- **Product**: **青禾学律 · QingHe StudyOS (`v2.5.0`)** — a 100% Local-First, Tri-Platform (**macOS Apple Silicon + Windows 11 x64 + Web/PWA**) self-discipline study workbench built for 2028 Kaoyan (Nanjing University Biology: Math II + English I + NJU Biology + Politics).
- **Live Web Edition**: `https://cqukeith.github.io/qinghe-study-os/`
- **GitHub Repository**: `https://github.com/CquKeith/qinghe-study-os`
- **Stack**:
  - Frontend: React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), KaTeX 0.19, `pdfjs-dist`, Recharts, `motion`, `@phosphor-icons/react`
  - Desktop Shell: Electron 34, `esbuild` (`dist-electron/main.cjs` + `dist-electron/preload.cjs`), `electron-builder` 25 (`electron-builder.yml`)
  - Persistence: Local-First JSON (`qinghe-study-state.json` on Electron, `localStorage` key `qinghe_study_os_state_v3_kaoyan28` on Web), optional zero-cost Cloud Sync (Jianguoyun WebDAV / GitHub Private Gist).

---

## 2. Directory & File Ownership Map

```text
qinghe-study-os/
├── electron/
│   ├── main.ts                  # Main process: BrowserWindow, HUD, 800ms exam-lock watchdog,
│   │                            # tray, emergency shortcuts, authorizedVaultRoots, webhook/cloud/notify IPC
│   ├── preload.ts               # contextBridge exposing window.qingheDesktop (DesktopBridgeAPI)
│   └── monitor.ts               # Cross-platform foreground monitor (AppleScript / Win32 PowerShell),
│                                # studyTitleWhitelist, PROTECTED_PROCESSES, atomic hosts block/restore
├── src/
│   ├── types/
│   │   ├── index.ts             # Single source of truth for ALL shared TS contracts & DesktopBridgeAPI
│   │   └── vite-env.d.ts        # Vite & asset module declarations
│   ├── styles/
│   │   └── index.css            # Botanical Precision Light + Deep Forest Dark CSS tokens & KaTeX/Recharts overrides
│   ├── data/
│   │   ├── seedData.ts          # v3 28-Kaoyan baseline state, 60-day heatmap, default configs
│   │   ├── math2Bank.ts         # Math II: 12 nodes, 60 questions (with gradingRubric), 56 FormulaItems
│   │   ├── english1Bank.ts      # English I: 8 nodes, 42 questions (6 passages), 168 vocab, 32 sentences, 8 essays
│   │   └── bioPoliticsBank.ts   # NJU Biology (10 nodes / 30 Q / 45 terms) + Politics (8 nodes / 24 Q)
│   ├── services/
│   │   ├── fsrs.ts              # FSRS memory curve, flashcard scheduling, quiz & 3h full mock exam assembly
│   │   ├── planner.ts           # Stage-aware dynamic daily scheduler (foundation/reinforcement/sprint)
│   │   ├── aiAgent.ts           # Dynamic Gemini/OpenAI model discovery, diagnostics, multimodal OCR/grading, Feynman AI
│   │   ├── documentParser.ts    # Offline pdfjs-dist PDF (up to 120 pages) / MD / TXT parser + chapter extraction
│   │   ├── ambientAudio.ts      # Offline Web Audio procedural soundscape synthesizer (rain/library/forest/alpha)
│   │   ├── exportService.ts     # Printable A4 mistake paper HTML (KaTeX MathML) & Obsidian Markdown export
│   │   ├── webhookNotifier.ts   # Feishu / WeCom / DingTalk / Custom JSON social supervision webhook sender
│   │   ├── cloudSync.ts         # Jianguoyun WebDAV & GitHub Private Gist snapshot push/pull (credential sanitization)
│   │   ├── updateChecker.ts     # Silent session-cached GitHub Releases checker & semver comparator
│   │   ├── storage.ts           # v3 local persistence, schema migration, JSON backup import/export
│   │   └── desktopBridge.ts     # Renderer-side Electron IPC wrapper + safe Web browser fallbacks
│   ├── store/
│   │   └── useStudyStore.tsx    # Global React Context state machine, anti-cheating settings lock, contracts, HUD sync
│   └── components/
│       ├── layout/              # AppShell.tsx, Sidebar.tsx (6 routes + AI status + version/update pill)
│       ├── dashboard/           # DashboardView.tsx (daily plan, focus timer, contracts, memory rescue)
│       ├── curriculum/          # CurriculumView.tsx (5-tab vault + local PC folder), FeynmanTutorModal.tsx
│       ├── flashcards/          # FlashcardView.tsx (FSRS studio + hands-free audio loop听背模式)
│       ├── exam/                # ExamCenterView.tsx (quiz, reading lookup, OCR mistakes), FullMockExamModal.tsx (3h)
│       ├── analytics/           # AnalyticsView.tsx (60-day heatmap, growth curves, error distribution)
│       ├── settings/            # SettingsView.tsx (supervision, AI, webhook, cloud sync, backup, #app-update-settings)
│       ├── common/              # MathText.tsx (KaTeX renderer), CommandPalette.tsx (Cmd/Ctrl+K)
│       ├── focus/               # FocusStudioModal.tsx (fullscreen ring timer + Web Audio mixer)
│       ├── hud/                 # FloatingHudView.tsx (frameless Electron always-on-top bar at #/hud)
│       ├── lock/                # ExamLockOverlay.tsx (Lv.3 fullscreen lock + high-friction escape)
│       ├── onboarding/          # OnboardingWizard.tsx (3-step first-run setup)
│       └── web/                 # DownloadModal.tsx (3-platform edition comparison & JSON export)
└── .github/workflows/
    ├── deploy-web.yml           # Auto-deploys dist-web/ to GitHub Pages on push to main/master
    ├── build-windows.yml        # CI build artifact check on windows-latest
    └── release-all.yml          # Tag push (v*.*.*) -> parallel Win11 + macOS builds -> GitHub Release
```

---

## 3. Core Contracts (`src/types/index.ts`)

Always import and extend shared types from `src/types/index.ts` instead of re-declaring duplicate shapes across files:

- **Top-level state (`StudyAppState`)**: Persisted as a single atomic JSON document (`version: 3`). Includes `studentProfile`, `courses`, `nodes`, `tasks`, `questions`, `mistakes`, `examReports`, `fullMockReports`, `flashcards`, `formulas`, `longSentences`, `essayTemplates`, `heatmapHistory`, `supervision`, `aiConfig`, `webhookConfig`, `dailyContract`, `cloudSyncConfig`, `focus`, `localVaultPath`, etc.
- **Curriculum & Assessment**:
  - `Course` (`id`, `category`, `weight`, `dailyMinutes`, `examDate`)
  - `KnowledgeNode` (`id`, `courseId`, `chapter`, `title`, `summary`, `keyPoints`, `formulasOrTerms`, `notes`, `mastery`, `fsrs: FSRSState`)
  - `Question` (`type: 'single' | 'multi' | 'short_answer' | 'feynman'`, `prompt`, `options`, `correctAnswer`, `gradingRubric`, `rubricKeywords`, `passage?: QuestionPassage`, `subjectKind`)
  - `FullMockExamPaper` / `FullMockExamReport` (`math2_150` 150pt/180m & `english1_100` 100pt/180m + NJU Biology pass/safe lines)
- **Memory & Resources**: `FlashcardItem` (`deck`, `front`, `back`, `latex?`, `phonetic?`, `secondaryMeaning?`, `fsrs`), `FormulaItem`, `LongSentenceItem`, `EssayTemplateItem`.
- **AI Honesty & Attribution**: `AiConfig` tracks `connectionStatus: 'untested' | 'connected' | 'error'`. Every AI result carries `AiRuntimeAttribution` (`engine`, `model`, `isLiveExternal`, `fallbackReason`, `latencyMs`) — **never fake a green external AI state when falling back to `builtin`**.
- **Electron IPC (`DesktopBridgeAPI`)**: Every desktop capability MUST be declared on `DesktopBridgeAPI`, bridged in `electron/preload.ts`, handled in `electron/main.ts`, AND given a non-crashing Web fallback in `src/services/desktopBridge.ts`.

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
5. **Emergency Escape Invariant (`Ctrl+Shift+Alt+E` / `Cmd+Shift+Alt+E`)**:
   - Registered via `globalShortcut` AND exposed in the tray menu. Triggering it ALWAYS clears `isExamLocked`, stops the 800ms focus watchdog, exits fullscreen/kiosk/alwaysOnTop, and notifies the renderer. **NEVER disable or hide this escape hatch.**
6. **Network Proxy Guards (`webhook:send` & `cloud:request`)**:
   - Validate `http(s)://` URLs, enforce timeouts (`10s` webhook / `20s` cloud) and response caps (`15 MB`), allow only explicit HTTP methods (`GET/PUT/POST/PATCH/MKCOL`), and strip local credentials/API keys before uploading cloud sync snapshots (`src/services/cloudSync.ts`).

---

## 7. Step-by-Step Extension Recipes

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

## 8. Mandatory Verification Commands

Before committing, opening a PR, or reporting completion, ALWAYS run:

```bash
npm run typecheck && npm run build && npm run build:electron && npm run build:web
```

Checklist before finishing:
- [ ] Zero TypeScript errors in both renderer (`tsconfig.json`) and Electron main/preload (`tsconfig.electron.json`).
- [ ] Both `dist/` (Electron renderer) and `dist-web/` (Web/PWA) build cleanly.
- [ ] Checked UI in **both** Botanical Precision Light and Deep Forest Dark themes.
- [ ] Zero raw `$...$` leaks and zero double-wrapped `$$$$` in `.latex` fields.
- [ ] Zero emojis in UI, `@phosphor-icons/react` icons only.
- [ ] Zero hardcoded personal paths, API keys, tokens, or company/private identifiers anywhere in tracked files.
