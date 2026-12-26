import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createDefaultWebhookConfig,
  createDemoStudyState,
  createFreshFormalStudyState,
  createInitialFocusState,
} from '../data/seedData';
import { loadArsenalPack } from '../data/arsenal/index';
import {
  DEFAULT_GEMINI_BASE_URL,
  askFeynmanFollowUpStream,
  decomposeCourseSyllabus,
  fetchAvailableModels,
  generateExamSummaryWithAttribution,
  generateFeynmanFollowUp,
  generateQuizFromDocumentText,
  generateVariantQuestions,
  gradeQuizWithAi,
  lookupEnglishWord,
  ocrAndIngestPaperMistake,
  probeWorkingGeminiModel,
  runLiveAiDiagnostic,
  testAiConnection,
} from '../services/aiAgent';
import { ambientAudioEngine } from '../services/ambientAudio';
import { pullStateFromCloud, pushStateToCloud } from '../services/cloudSync';
import { desktopBridge } from '../services/desktopBridge';
import {
  buildParsedDocFromSelectedChapters,
  parsePlainTextSyllabus,
  parseUploadedDocument,
} from '../services/documentParser';
import {
  downloadPreExamFoldBooklet,
  exportMistakePaperHtml,
  exportNotesMarkdown,
  type MistakePaperExportResult,
  type NotesMarkdownExportResult,
} from '../services/exportService';
import {
  assembleAfterClassQuiz,
  assembleExamLockQuiz,
  assembleFullMockExam,
  assembleMistakeDrillQuiz,
  assembleMonthlyExam,
  assembleWeeklyExam,
  buildFullMockExamReport,
  calculateRetrievability,
  isFlashcardDue,
  isNodeDue,
  reviewFlashcard,
  scoreToFSRSRating,
  updateFSRSState,
  updateNodeMastery,
} from '../services/fsrs';
import {
  buildBreakageAlertPayload,
  buildDailyStudyReportPayload,
  buildIdleReminderPayload,
  buildTestWebhookPayload,
  deliverWebhook,
} from '../services/webhookNotifier';
import {
  STUDY_STAGE_META,
  applyStageCourseWeights,
  calculateWorkloadMetrics,
  daysBetween,
  formatDateKey,
  generateDailySchedule,
  getSevenDayWorkload,
  rebalanceFromExamReport,
  rescheduleOverdueTasks,
  scheduleCourseNodes,
  type DayWorkloadItem,
} from '../services/planner';
import {
  assembleMistakeSurgeryQuestions,
  inferMistakeReasonTag,
  MISTAKE_REASON_META,
} from '../services/mistakeDna';
import {
  buildLocalRagIndex,
  getRagIndexStats,
  loadLocalRagIndex,
  saveLocalRagIndex,
  searchLocalRagIndex,
  type LocalRagIndex,
  type RagBuildSourceItem,
} from '../services/localRag';
import {
  clearPreSwitchBackup,
  exportStateToJson,
  hasMeaningfulUserProgress,
  hasPreSwitchBackup as hasPreSwitchBackupStorage,
  loadPersistedState,
  loadPreSwitchBackup,
  migrateAndHydrateState,
  parseImportedStateJson,
  savePersistedState,
  savePreSwitchBackup,
} from '../services/storage';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type ActiveRoute,
  type ActiveWindowInfo,
  type AiConfig,
  type AiConnectionTestResult,
  type AiDiagnosticResult,
  type AiRuntimeAttribution,
  type AiStreamCallbacks,
  type AmbientSoundType,
  type AnswerRecord,
  type ArsenalPackId,
  type BotanicalSpecies,
  type BreakageLog,
  type BrowserBridgeStatus,
  type BrowserNoteCapturePayload,
  type CloudSyncConfig,
  type Course,
  type CourseBreakdownItem,
  type CourseCategory,
  type CourseImportInput,
  type CourseImportResult,
  type DailyContractConfig,
  type DailyStat,
  type DashboardMode,
  type DiscoveredModelOption,
  type DistractionLog,
  type ErrorReason,
  type ExamReport,
  type ExperimentalDesignScenario,
  type FeynmanFollowUpResult,
  type FeynmanTurn,
  type FlashcardDeckKind,
  type FlashcardItem,
  type FSRSRating,
  type FSRSState,
  type FullMockExamPaper,
  type FullMockExamReport,
  type FullMockSubject,
  type GeminiAutoProbeResult,
  type GeminiProbeStepResult,
  type GreenhouseViewMode,
  type HeatmapDayEntry,
  type HudStatePayload,
  type KnowledgeNode,
  type LocalVaultFile,
  type LocalVaultFileExt,
  type LocalVaultScanResult,
  type MemoryRescueSummary,
  type MistakeErrorTag,
  type MistakeItem,
  type MistakeReasonTag,
  type MonitorEventPayload,
  type OnboardingPatch,
  type PaperMistakeIngestInput,
  type PaperMistakeIngestResult,
  type ParsedDocumentResult,
  type ProfileMode,
  type Question,
  type QuestionSubjectKind,
  type QuizMode,
  type QuizSession,
  type RagIndexStats,
  type RagSearchHit,
  type StateBackupSnapshotInfo,
  type StudentProfile,
  type StudyAppState,
  type StudyStage,
  type StudyTask,
  type SupervisionConfig,
  type SupervisionLevel,
  type SystemPowerEventType,
  type ThemeMode,
  type ToastMessage,
  type VocabImportPreviewItem,
  type WebhookConfig,
  type WebhookDeliveryLog,
  type WordLookupResult,
  type WorkloadMetrics,
} from '../types';

export type ExamSubTab = 'after_class' | 'weekly' | 'monthly' | 'full_mock' | 'mistakes';

export interface ExamLockViewModel {
  active: boolean;
  reason: string | null;
  appName: string | null;
  windowTitle: string | null;
  triggeredAt: string | null;
  questionCount: number;
  passThreshold: number;
  session: QuizSession | null;
}

export interface QuizSubmissionInput {
  [questionId: string]: {
    userAnswer: string | string[];
    imageDataUrl?: string;
  };
}

export interface StudyContextValue {
  // Core state
  state: StudyAppState;
  profileMode: ProfileMode;
  hasPreSwitchBackup: boolean;
  hasRealStudyProgress: boolean;
  isHydrated: boolean;
  isElectron: boolean;
  platform: string;
  isMonitoring: boolean;
  isGrading: boolean;
  isGeneratingCourse: boolean;
  isSimulatingDistraction: boolean;
  isSettingsLocked: boolean;
  isScanningVault: boolean;
  isFetchingModels: boolean;
  isProbingModels: boolean;
  isRunningDiagnostic: boolean;
  isIngestingPaperMistake: boolean;
  isSendingWebhook: boolean;
  isCloudSyncing: boolean;
  activeFullMock: FullMockExamPaper | null;
  lastFullMockGradedAnswers: Record<string, AnswerRecord>;
  lastDiagnosticResult: AiDiagnosticResult | null;

  // Navigation & UI chrome state
  activeRoute: ActiveRoute;
  setActiveRoute: (route: ActiveRoute) => void;
  dashboardMode: DashboardMode;
  setDashboardMode: (mode: DashboardMode) => void;
  setBotanicalSpecies: (species: BotanicalSpecies) => void;
  render3dEnabled: boolean;
  setRender3dEnabled: (enabled: boolean) => void;
  greenhouseViewMode: GreenhouseViewMode;
  setGreenhouseViewMode: (mode: GreenhouseViewMode) => void;
  systemIdleSeconds: number;
  isIdlePaused: boolean;
  resumeFromIdlePause: () => void;
  examSubTab: ExamSubTab;
  setExamSubTab: (tab: ExamSubTab) => void;
  selectedCourseId: string | null;
  setSelectedCourseId: (courseId: string | null) => void;
  floatingHudOpen: boolean;
  toggleFloatingHud: (open?: boolean) => Promise<void>;
  focusStudioOpen: boolean;
  setFocusStudioOpen: (open: boolean) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  downloadModalOpen: boolean;
  setDownloadModalOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id' | 'createdAt'>) => void;
  dismissToast: (id: string) => void;

  // Theme & Procedural Ambient Audio
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  ambientSound: AmbientSoundType;
  ambientVolume: number;
  setAmbientSound: (type: AmbientSoundType) => void;
  setAmbientVolume: (volume: number) => void;

  // Flashcards (FSRS)
  dueFlashcardsByDeck: Record<FlashcardDeckKind, FlashcardItem[]>;
  reviewFlashcardCard: (cardId: string, rating: FSRSRating) => FlashcardItem | null;
  addCustomFlashcard: (
    card: Omit<FlashcardItem, 'id' | 'fsrs'> & { id?: string; fsrs?: FSRSState }
  ) => FlashcardItem;
  importFlashcardsBatch: (
    items: VocabImportPreviewItem[]
  ) => { added: number; skipped: number };
  setDailyVocabGoal: (goal: number) => void;

  // Feynman Socratic Tutor & Exports
  feynmanChat: (
    nodeId: string,
    history: FeynmanTurn[],
    studentInput: string,
    callbacks?: AiStreamCallbacks,
    options?: { ragContext?: string }
  ) => Promise<FeynmanFollowUpResult>;
  feynmanFollowUpStream: (
    nodeId: string,
    history: FeynmanTurn[],
    userQuestion: string,
    callbacks?: AiStreamCallbacks,
    options?: { ragContext?: string }
  ) => Promise<{ reply: string; attribution: AiRuntimeAttribution }>;
  appendNoteToNode: (nodeId: string, noteBlock: string) => void;
  saveAiSnippetToFlashcard: (input: {
    courseId: string;
    nodeId?: string;
    front: string;
    back: string;
    latex?: string;
    deck?: FlashcardItem['deck'];
  }) => FlashcardItem;
  exportMistakePaper: (includeAnswers?: boolean) => MistakePaperExportResult;
  exportMarkdownNotes: () => NotesMarkdownExportResult;
  exportPreExamBooklet: () => void;

  // Derived selectors
  todayKey: string;
  daysUntilExam: number;
  todayTasks: StudyTask[];
  todayWorkload: WorkloadMetrics;
  sevenDayWorkload: DayWorkloadItem[];
  overdueTasks: StudyTask[];
  unresolvedMistakes: MistakeItem[];
  dueNodes: KnowledgeNode[];
  nextExamCourse: Course | null;
  examLock: ExamLockViewModel;
  hudPayload: HudStatePayload;
  morningContractDone: boolean;
  eveningContractDone: boolean;
  memoryRescueItems: MemoryRescueSummary;

  // Kaoyan Profile, Stage & Onboarding actions
  setStudyStage: (stage: StudyStage) => void;
  updateStudentProfile: (patch: Partial<StudentProfile>) => void;
  completeOnboarding: (patch?: OnboardingPatch) => void;
  reopenOnboarding: () => void;
  resetToFormalProfile: (options?: { preserveConfig?: boolean }) => void;
  loadDemoProfile: () => void;
  restorePreSwitchBackup: () => boolean;

  // Courses & Curriculum actions
  addCustomCourse: (input: CourseImportInput) => Promise<CourseImportResult>;
  updateNodeNotes: (nodeId: string, notes: string) => void;
  updateCourse: (courseId: string, patch: Partial<Course>) => void;
  deleteCourse: (courseId: string) => void;

  // Planner & Task actions
  generateSchedule: (horizonDays?: number) => { addedCount: number; summary: string };
  rescheduleOverdue: () => { movedCount: number; summary: string };
  addManualTask: (task: Omit<StudyTask, 'id' | 'status' | 'actualMinutes'>) => void;
  toggleTaskComplete: (taskId: string) => void;
  skipTask: (taskId: string) => void;
  applyExamRebalance: (reportId: string) => string[];

  // Focus & Computer Supervision actions
  startFocusTask: (taskId: string) => void;
  startQuickFocus: (courseId?: string) => void;
  pauseFocus: () => void;
  resumeFocus: () => void;
  stopFocus: () => void;
  completeTaskAndStartQuiz: (taskId?: string) => void;
  startMonitoring: () => Promise<void>;
  stopMonitoring: () => Promise<void>;
  simulateDistraction: (appName?: string, windowTitle?: string) => void;
  simulateBilibiliStudyAllowed: () => void;
  cancelSimulatedDistraction: () => void;
  triggerExamLock: (reason?: string, appName?: string, windowTitle?: string) => void;
  retryExamLockWithVariants: () => Promise<void>;
  unlockExamLock: () => Promise<void>;
  emergencyEscapeLock: (reason?: string, confirmationPhrase?: string) => Promise<void>;
  setAutoLaunch: (
    enabled: boolean
  ) => Promise<{ ok: boolean; enabled: boolean; message?: string }>;
  toggleHostsBlock: (
    enabled: boolean,
    domains?: string[]
  ) => Promise<{ ok: boolean; active: boolean; message?: string }>;

  // Exam & Mistake actions
  startAfterClassQuiz: (nodeId: string, taskId?: string) => void;
  startExam: (
    mode: QuizMode,
    options?: { courseId?: string; nodeId?: string; taskId?: string }
  ) => void;
  saveDraftAnswer: (
    questionId: string,
    userAnswer: string | string[],
    imageDataUrl?: string,
    isExamLock?: boolean
  ) => void;
  submitQuiz: (
    answersInput?: QuizSubmissionInput,
    isExamLock?: boolean
  ) => Promise<{ session: QuizSession; report: ExamReport | null }>;
  submitExam: (
    answersInput?: QuizSubmissionInput,
    isExamLock?: boolean
  ) => Promise<{ session: QuizSession; report: ExamReport | null }>;
  closeActiveQuiz: () => void;
  startFullMockExam: (subject: FullMockSubject) => FullMockExamPaper;
  closeFullMockExam: () => void;
  submitFullMockExam: (
    answersInput: QuizSubmissionInput,
    durationUsedMinutes: number
  ) => Promise<FullMockExamReport>;
  markMistakeResolved: (mistakeId: string, resolved?: boolean) => void;
  updateMistakeReasonTag: (mistakeId: string, reasonTag: MistakeReasonTag) => void;
  startMistakeDrill: (courseId?: string) => void;
  startMistakeSurgeryQuiz: (
    reasonTag?: MistakeReasonTag
  ) => { launched: boolean; count: number; title?: string };
  ingestPaperMistake: (
    input: PaperMistakeIngestInput
  ) => Promise<PaperMistakeIngestResult>;
  startVariantQuestionsQuiz: (questions: Question[], title?: string) => void;
  importQuestionsBatch: (
    questions: Question[],
    sourceTag?: string
  ) => { added: number; skipped: number };
  startSourceTagQuiz: (sourceTag: string, title?: string) => void;
  lookupReadingWord: (
    word: string,
    contextSentence?: string
  ) => Promise<WordLookupResult>;
  saveWordLookupToFlashcards: (lookup: WordLookupResult) => {
    added: boolean;
    card: FlashcardItem;
  };

  // Settings, AI, Local Folder Vault & Persistence actions
  updateSettings: (patch: Partial<SupervisionConfig>) => void;
  updateAiConfig: (patch: Partial<AiConfig>) => void;
  updateWebhookConfig: (patch: Partial<WebhookConfig>) => void;
  sendTestWebhook: () => Promise<WebhookDeliveryLog>;
  sendDailyWebhookReport: () => Promise<WebhookDeliveryLog>;
  updateCloudSyncConfig: (patch: Partial<CloudSyncConfig>) => void;
  pushCloudSyncNow: () => Promise<{ ok: boolean; gistId?: string; message: string }>;
  pullCloudSyncNow: () => Promise<{ ok: boolean; message: string }>;
  updateDailyContract: (patch: Partial<DailyContractConfig>) => void;
  startMemoryRescueDrill: () => {
    launched: 'quiz' | 'flashcards' | 'none';
    count: number;
  };
  sendMemoryRescueNotificationNow: () => Promise<{
    ok: boolean;
    count: number;
    message: string;
  }>;
  testAiEngine: () => Promise<AiConnectionTestResult>;
  fetchAvailableAiModels: () => Promise<{
    ok: boolean;
    models: DiscoveredModelOption[];
    message: string;
  }>;
  autoProbeAiModel: (
    onProgress?: (step: GeminiProbeStepResult, index: number, total: number) => void
  ) => Promise<GeminiAutoProbeResult>;
  runAiDiagnostic: (customPrompt?: string) => Promise<AiDiagnosticResult>;
  selectAndMountLocalFolder: () => Promise<LocalVaultScanResult | null>;
  mountWebDirectoryFiles: (
    folderName: string,
    files: File[] | FileList
  ) => LocalVaultScanResult;
  rescanLocalFolder: () => Promise<LocalVaultScanResult | null>;
  disconnectLocalFolder: () => void;
  readLocalVaultFileContent: (
    file: LocalVaultFile
  ) => Promise<ParsedDocumentResult | { imageDataUrl: string; fileName: string } | null>;
  importLocalVaultFileAsCourse: (
    file: LocalVaultFile,
    opts?: {
      title?: string;
      courseId?: string;
      parsedDocument?: ParsedDocumentResult;
      selectedChapterIds?: string[];
    }
  ) => Promise<CourseImportResult | null>;
  startQuizFromLocalVaultFile: (
    file: LocalVaultFile,
    opts?: {
      parsedDocument?: ParsedDocumentResult;
      selectedChapterIds?: string[];
    }
  ) => Promise<QuizSession | null>;
  syncNotesToLocalFolder: () => Promise<{
    ok: boolean;
    savedPath?: string;
    fileName?: string;
    message: string;
  }>;
  openLocalVaultInExplorer: (
    targetPath?: string
  ) => Promise<{ ok: boolean; message?: string }>;
  exportStateJson: () => string;
  importStateJson: (rawJson: string) => { ok: boolean; error?: string };
  listRollingBackups: () => Promise<StateBackupSnapshotInfo[]>;
  restoreRollingBackup: (fileName: string) => Promise<{ ok: boolean; message: string }>;
  resetDemoData: () => void;

  // v3.1.0 Official Super Content Arsenal, Offline Local Study RAG & Browser Companion Bridge
  installedArsenalPacks: string[];
  extraExperimentalScenarios: ExperimentalDesignScenario[];
  installArsenalPack: (
    packId: ArsenalPackId,
    options?: { listNumbers?: number[] }
  ) => Promise<{
    addedQuestions: number;
    addedFlashcards: number;
    message: string;
  }>;
  ragStats: RagIndexStats;
  isIndexingRag: boolean;
  rebuildLocalRagIndex: () => Promise<RagIndexStats>;
  searchLocalRag: (query: string, limit?: number) => RagSearchHit[];
  browserBridgeStatus: BrowserBridgeStatus;
  refreshBrowserBridgeStatus: () => Promise<BrowserBridgeStatus>;
  regenerateBrowserBridgeToken: () => Promise<BrowserBridgeStatus>;
}

const StudyContext = createContext<StudyContextValue | null>(null);

const SUPERVISION_RANK: Record<SupervisionLevel, number> = {
  gentle: 1,
  focus: 2,
  exam_lock: 3,
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function isWhitelistedVideoLecture(win: ActiveWindowInfo | null | undefined): boolean {
  if (!win || win.classification !== 'whitelist') return false;
  if (win.matchedStudyKeyword || win.matchedRule?.startsWith('study_title:')) {
    return true;
  }
  const combined = `${win.appName || ''} ${win.windowTitle || ''} ${win.url || ''}`;
  return /(bilibili|youtube|网课|公开课|视频|讲义|课程|mooc|icourse|哔哩哔哩)/i.test(
    combined
  );
}

function stripOuterLatexDelimiters(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  let s = raw.trim();
  if (!s) return undefined;
  if (s.startsWith('$$') && s.endsWith('$$') && s.length > 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith('$') && s.endsWith('$') && s.length > 2) {
    s = s.slice(1, -1).trim();
  } else if (s.startsWith('\\[') && s.endsWith('\\]') && s.length > 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith('\\(') && s.endsWith('\\)') && s.length > 4) {
    s = s.slice(2, -2).trim();
  }
  return s || undefined;
}

function computeMemoryRescueSummary(
  nodes: KnowledgeNode[],
  flashcards: FlashcardItem[],
  thresholdPct: number,
  now: Date = new Date()
): MemoryRescueSummary {
  const clampedPct = Math.max(40, Math.min(95, Math.round(thresholdPct || 70)));
  const threshold = clampedPct / 100;
  let minR = 1;

  const criticalNodes = nodes
    .filter(
      (n) =>
        n.fsrs.reps > 0 &&
        n.fsrs.state !== 'new' &&
        Boolean(n.fsrs.lastReviewedAt)
    )
    .map((node) => ({
      node,
      r: calculateRetrievability(node.fsrs, now),
    }))
    .filter((entry) => entry.r < threshold)
    .sort((a, b) => a.r - b.r);

  const criticalCards = flashcards
    .filter(
      (c) =>
        c.fsrs.reps > 0 &&
        c.fsrs.state !== 'new' &&
        Boolean(c.fsrs.lastReviewedAt)
    )
    .map((card) => ({
      card,
      r: calculateRetrievability(card.fsrs, now),
    }))
    .filter((entry) => entry.r < threshold)
    .sort((a, b) => a.r - b.r);

  for (const item of criticalNodes) {
    if (item.r < minR) minR = item.r;
  }
  for (const item of criticalCards) {
    if (item.r < minR) minR = item.r;
  }

  const totalCount = criticalNodes.length + criticalCards.length;
  return {
    nodes: criticalNodes.map((entry) => entry.node),
    flashcards: criticalCards.map((entry) => entry.card),
    totalCount,
    lowestRetention: totalCount > 0 ? Math.round(minR * 100) : 100,
  };
}

function patchHeatmapDay(
  history: Record<string, HeatmapDayEntry>,
  dateKey: string,
  delta: {
    focusMinutes?: number;
    tasksDoneDelta?: number;
    setTasksDone?: number;
    quizzesDone?: number;
    vocabDone?: number;
    breakages?: number;
  }
): Record<string, HeatmapDayEntry> {
  const existing: HeatmapDayEntry = history[dateKey] || {
    focusMinutes: 0,
    tasksDone: 0,
    quizzesDone: 0,
    vocabDone: 0,
    breakages: 0,
  };
  const nextTasksDone =
    typeof delta.setTasksDone === 'number'
      ? Math.max(0, delta.setTasksDone)
      : Math.max(0, existing.tasksDone + (delta.tasksDoneDelta ?? 0));

  return {
    ...history,
    [dateKey]: {
      focusMinutes: Math.max(0, existing.focusMinutes + (delta.focusMinutes ?? 0)),
      tasksDone: nextTasksDone,
      quizzesDone: Math.max(0, existing.quizzesDone + (delta.quizzesDone ?? 0)),
      vocabDone: Math.max(0, existing.vocabDone + (delta.vocabDone ?? 0)),
      breakages: Math.max(0, existing.breakages + (delta.breakages ?? 0)),
    },
  };
}

function errorReasonToTag(
  reason?: ErrorReason,
  subjectKind?: QuestionSubjectKind
): MistakeErrorTag {
  if (subjectKind === 'math2') {
    switch (reason) {
      case 'memory':
        return '公式忘背';
      case 'careless':
        return '计算失误';
      case 'application':
        return '思路卡壳';
      case 'incomplete':
        return '推导缺步';
      case 'concept':
      default:
        return '审题漏条件';
    }
  }
  if (subjectKind === 'english1') {
    switch (reason) {
      case 'memory':
        return '词汇辨析';
      case 'careless':
        return '审题漏条件';
      case 'application':
      case 'incomplete':
        return '长难句拆解';
      case 'concept':
      default:
        return '概念混淆';
    }
  }
  switch (reason) {
    case 'memory':
      return '记忆模糊';
    case 'careless':
      return '粗心大意';
    case 'application':
      return '思路卡壳';
    case 'incomplete':
      return '推导缺步';
    case 'concept':
    default:
      return '概念混淆';
  }
}

const SUPPORTED_VAULT_EXTS = new Set<LocalVaultFileExt>([
  'pdf',
  'md',
  'txt',
  'markdown',
  'png',
  'jpg',
  'jpeg',
  'webp',
]);

const IMAGE_VAULT_EXTS = new Set<string>(['png', 'jpg', 'jpeg', 'webp']);

function isImageVaultExt(ext: string): boolean {
  return IMAGE_VAULT_EXTS.has(ext.toLowerCase());
}

function getMimeTypeForExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'pdf':
      return 'application/pdf';
    case 'md':
    case 'markdown':
      return 'text/markdown';
    case 'txt':
      return 'text/plain';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim() || fileName;
}

function decodeBase64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const cleaned = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const binary = atob(cleaned);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function readBrowserFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('读取本地图片失败'));
    reader.readAsDataURL(file);
  });
}

function inferCourseCategoryFromText(text: string): CourseCategory {
  if (/(数学|高数|线代|微积分|积分|泰勒|矩阵|特征值|极限|概率)/i.test(text)) {
    return 'kaoyan_math';
  }
  if (/(英语|长难句|阅读理解|翻译|作文|外刊|词汇|english)/i.test(text)) {
    return 'kaoyan_english';
  }
  if (/(生物|生化|分子|细胞|酶|代谢|基因|蛋白|南大|bio)/i.test(text)) {
    return 'kaoyan_major';
  }
  if (/(政治|马原|史纲|思修|肖四|肖八|新思想)/i.test(text)) {
    return 'kaoyan_politics';
  }
  return 'custom';
}

function normalizePromptKey(prompt: string): string {
  return (prompt || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function upsertDailyStat(
  stats: DailyStat[],
  dateKey: string,
  defaults: { targetMinutes: number; tasksPlanned: number },
  updater: (entry: DailyStat) => DailyStat
): DailyStat[] {
  const existing = stats.find((d) => d.date === dateKey);
  if (existing) {
    return stats.map((d) => (d.date === dateKey ? updater(d) : d));
  }
  const base: DailyStat = {
    date: dateKey,
    focusMinutes: 0,
    targetMinutes: defaults.targetMinutes,
    tasksCompleted: 0,
    tasksPlanned: defaults.tasksPlanned,
    distractionCount: 0,
    distractionMinutes: 0,
    quizAvgScore: null,
    masteryDelta: 0,
  };
  return [...stats.slice(-13), updater(base)];
}

function isHeatmapEntryActive(entry?: HeatmapDayEntry): boolean {
  return Boolean(
    entry &&
      (entry.focusMinutes > 0 ||
        entry.tasksDone > 0 ||
        entry.quizzesDone > 0 ||
        entry.vocabDone > 0)
  );
}

function updateStreakOnActivity(
  prevProfile: StudentProfile,
  prevHeatmap: Record<string, HeatmapDayEntry>,
  nextHeatmap: Record<string, HeatmapDayEntry>,
  todayKey: string
): StudentProfile {
  if (!isHeatmapEntryActive(prevHeatmap[todayKey]) && isHeatmapEntryActive(nextHeatmap[todayKey])) {
    return {
      ...prevProfile,
      streakDays: Math.max(1, (prevProfile.streakDays || 0) + 1),
    };
  }
  return prevProfile;
}

const DEFAULT_BROWSER_BRIDGE_STATUS: BrowserBridgeStatus = {
  running: false,
  port: 47821,
  baseUrl: 'http://127.0.0.1:47821',
  token: '',
  connectedExtensions: 0,
  capturedNotesCount: 0,
  isDesktopLive: false,
};

function formatVideoTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildCurriculumRagSources(
  courses: Course[],
  nodes: KnowledgeNode[]
): RagBuildSourceItem[] {
  const nowIso = new Date().toISOString();
  const sources: RagBuildSourceItem[] = [];
  for (const course of courses) {
    const courseNodes = nodes.filter((n) => n.courseId === course.id);
    if (courseNodes.length === 0) continue;
    const sections = courseNodes.map((node) => {
      const parts: string[] = [
        `## ${node.chapter} · ${node.title}`,
        `核心摘要：${node.summary}`,
      ];
      if (node.keyPoints.length > 0) {
        parts.push(`核心要点：${node.keyPoints.join('；')}`);
      }
      if (node.formulasOrTerms && node.formulasOrTerms.length > 0) {
        parts.push(`关键公式与术语：${node.formulasOrTerms.join('；')}`);
      }
      if (node.notes && node.notes.trim().length > 0) {
        parts.push(`个人学习笔记：\n${node.notes.trim()}`);
      }
      return parts.join('\n');
    });
    sources.push({
      fileName: `28考研·${course.shortName}讲义笔记.md`,
      relativePath: `curriculum/${course.id}.md`,
      text: `# ${course.name}\n\n${sections.join('\n\n')}`,
      updatedAt: nowIso,
    });
  }
  return sources;
}

function hydrateArsenalFlashcards(
  seeds: Omit<FlashcardItem, 'fsrs'>[],
  existing: FlashcardItem[]
): FlashcardItem[] {
  const normalizeFront = (raw: string) =>
    (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const seenIds = new Set(existing.map((c) => c.id));
  const seenFronts = new Set(existing.map((c) => normalizeFront(c.front)));
  const nowIso = new Date().toISOString();
  const additions: FlashcardItem[] = [];

  for (const seed of seeds) {
    const front = (seed.front || '').trim();
    if (!front || seenIds.has(seed.id)) continue;
    const frontKey = normalizeFront(front);
    if (seenFronts.has(frontKey)) continue;
    seenIds.add(seed.id);
    seenFronts.add(frontKey);
    additions.push({
      ...seed,
      front,
      latex: stripOuterLatexDelimiters(seed.latex),
      fsrs: {
        stability: 0,
        difficultyScore: 5.2,
        nextReviewAt: nowIso,
        reps: 0,
        lapses: 0,
        state: 'new',
      },
    });
  }
  return additions;
}

function deduplicateArsenalQuestions(
  incoming: Question[],
  existing: Question[]
): Question[] {
  const seenIds = new Set(existing.map((q) => q.id));
  const seenPrompts = new Set(existing.map((q) => normalizePromptKey(q.prompt)));
  const additions: Question[] = [];
  for (const q of incoming) {
    if (seenIds.has(q.id)) continue;
    const pKey = normalizePromptKey(q.prompt);
    if (pKey && seenPrompts.has(pKey)) continue;
    seenIds.add(q.id);
    if (pKey) seenPrompts.add(pKey);
    additions.push(q);
  }
  return additions;
}

function createInitialSeedWithHonestAi(
  baseState?: StudyAppState
): StudyAppState {
  const seed = baseState ?? createFreshFormalStudyState();
  return {
    ...seed,
    aiConfig: {
      ...seed.aiConfig,
      geminiModel: seed.aiConfig.geminiModel || 'gemini-flash-latest',
      geminiFallbackModel: seed.aiConfig.geminiFallbackModel ?? '',
      geminiBaseUrl: seed.aiConfig.geminiBaseUrl || DEFAULT_GEMINI_BASE_URL,
      connectionStatus:
        seed.aiConfig.provider === 'builtin'
          ? 'connected'
          : (seed.aiConfig.connectionStatus ?? 'untested'),
    },
  };
}

function mergeAiConfigWithHonestStatus(
  prev: AiConfig,
  patch: Partial<AiConfig>
): { next: AiConfig; connectionChanged: boolean } {
  const nextProvider = patch.provider ?? prev.provider;
  const providerChanged = patch.provider !== undefined && patch.provider !== prev.provider;
  const connectionChanged =
    providerChanged ||
    (patch.geminiApiKey !== undefined && patch.geminiApiKey !== prev.geminiApiKey) ||
    (patch.geminiModel !== undefined && patch.geminiModel !== prev.geminiModel) ||
    (patch.geminiBaseUrl !== undefined && patch.geminiBaseUrl !== prev.geminiBaseUrl) ||
    (patch.openaiBaseUrl !== undefined && patch.openaiBaseUrl !== prev.openaiBaseUrl) ||
    (patch.openaiApiKey !== undefined && patch.openaiApiKey !== prev.openaiApiKey) ||
    (patch.openaiModel !== undefined && patch.openaiModel !== prev.openaiModel) ||
    (patch.geminiCliCommand !== undefined &&
      patch.geminiCliCommand !== prev.geminiCliCommand);

  const merged: AiConfig = {
    ...prev,
    ...patch,
  };

  if (connectionChanged) {
    const nowIso = new Date().toISOString();
    return {
      connectionChanged: true,
      next: {
        ...merged,
        connectionStatus: nextProvider === 'builtin' ? 'connected' : 'untested',
        lastVerifiedModel:
          nextProvider === 'builtin' ? '青禾内置 28 考研引擎' : undefined,
        lastVerifiedAt: nextProvider === 'builtin' ? nowIso : undefined,
        lastTestedAt: nextProvider === 'builtin' ? nowIso : undefined,
        lastTestMessage: undefined,
        lastLatencyMs: undefined,
        lastErrorMessage: undefined,
        ...(providerChanged ? { discoveredModels: undefined } : {}),
      },
    };
  }

  return { connectionChanged: false, next: merged };
}

function applyAiAttributionToConfig(
  prevAiConfig: AiConfig,
  attribution?: AiRuntimeAttribution
): AiConfig {
  if (!attribution) return prevAiConfig;
  if (attribution.isLiveExternal) {
    return {
      ...prevAiConfig,
      connectionStatus: 'connected',
      lastVerifiedModel: attribution.model,
      lastVerifiedAt: attribution.timestamp,
      lastLatencyMs: attribution.latencyMs,
      lastErrorMessage: undefined,
    };
  }
  if (prevAiConfig.provider !== 'builtin' && attribution.fallbackReason) {
    return {
      ...prevAiConfig,
      connectionStatus: 'error',
      lastLatencyMs: attribution.latencyMs,
      lastErrorMessage: attribution.fallbackReason,
    };
  }
  if (prevAiConfig.provider === 'builtin') {
    return {
      ...prevAiConfig,
      connectionStatus: 'connected',
      lastVerifiedModel: attribution.model,
      lastVerifiedAt: attribution.timestamp,
      lastLatencyMs: attribution.latencyMs,
      lastErrorMessage: undefined,
    };
  }
  return prevAiConfig;
}

export const StudyProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<StudyAppState>(() =>
    createInitialSeedWithHonestAi()
  );
  const [hasPreSwitchBackupState, setHasPreSwitchBackupState] = useState<boolean>(() =>
    hasPreSwitchBackupStorage()
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [platform, setPlatform] = useState('web');
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [isGrading, setIsGrading] = useState(false);
  const [isGeneratingCourse, setIsGeneratingCourse] = useState(false);
  const [isSimulatingDistraction, setIsSimulatingDistraction] = useState(false);
  const [isScanningVault, setIsScanningVault] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [isProbingModels, setIsProbingModels] = useState(false);
  const [isRunningDiagnostic, setIsRunningDiagnostic] = useState(false);
  const [isIngestingPaperMistake, setIsIngestingPaperMistake] = useState(false);
  const [isSendingWebhook, setIsSendingWebhook] = useState(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [isIndexingRag, setIsIndexingRag] = useState(false);
  const ragIndexRef = useRef<LocalRagIndex | null>(null);
  if (ragIndexRef.current === null) {
    ragIndexRef.current = loadLocalRagIndex();
  }
  const [ragStats, setRagStats] = useState<RagIndexStats>(() =>
    getRagIndexStats(ragIndexRef.current)
  );
  const [extraExperimentalScenarios, setExtraExperimentalScenarios] = useState<
    ExperimentalDesignScenario[]
  >([]);
  const [browserBridgeStatus, setBrowserBridgeStatus] =
    useState<BrowserBridgeStatus>(DEFAULT_BROWSER_BRIDGE_STATUS);
  const [activeFullMock, setActiveFullMock] = useState<FullMockExamPaper | null>(null);
  const activeFullMockRef = useRef<FullMockExamPaper | null>(null);
  activeFullMockRef.current = activeFullMock;
  const [lastFullMockGradedAnswers, setLastFullMockGradedAnswers] = useState<
    Record<string, AnswerRecord>
  >({});
  const [lastDiagnosticResult, setLastDiagnosticResult] =
    useState<AiDiagnosticResult | null>(null);
  const webVaultFilesRef = useRef<Map<string, File>>(new Map());

  const [activeRoute, setActiveRouteState] = useState<ActiveRoute>('dashboard');
  const [examSubTab, setExamSubTabState] = useState<ExamSubTab>('after_class');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [floatingHudOpen, setFloatingHudOpen] = useState(false);
  const [focusStudioOpen, setFocusStudioOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [systemIdleSeconds, setSystemIdleSeconds] = useState(0);
  const [isIdlePaused, setIsIdlePaused] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const setActiveRoute = useCallback((route: ActiveRoute) => {
    setActiveRouteState(route);
    setToasts([]);
  }, []);

  const setExamSubTab = useCallback((tab: ExamSubTab) => {
    setExamSubTabState(tab);
    setToasts([]);
  }, []);

  const isElectron = useMemo(() => desktopBridge.isElectron(), []);
  const stateRef = useRef(state);
  stateRef.current = state;
  const platformRef = useRef(platform);
  platformRef.current = platform;

  const lastDailyQuizDateRef = useRef<string | null>(null);
  const lastEveningNotifiedDateRef = useRef<string | null>(null);
  const lastDailyReportDateRef = useRef<string | null>(null);
  const lastIdleReminderDateRef = useRef<string | null>(null);
  const lastMemoryRescueNotifiedMsRef = useRef<number>(0);
  const simTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simAppRef = useRef<{ appName: string; windowTitle: string }>({
    appName: 'Steam / Bilibili',
    windowTitle: 'Steam / 哔哩哔哩 (bilibili.com) - 游戏推荐视频 [Win11 摸鱼演练]',
  });

  const lastToastByTitleRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id' | 'createdAt'>) => {
      const now = Date.now();
      const dedupeKey = toast.title.trim();
      const prevTs = lastToastByTitleRef.current.get(dedupeKey);
      if (typeof prevTs === 'number' && now - prevTs < 2000) {
        return;
      }
      lastToastByTitleRef.current.set(dedupeKey, now);
      if (lastToastByTitleRef.current.size > 32) {
        for (const [k, ts] of lastToastByTitleRef.current.entries()) {
          if (now - ts >= 5000) {
            lastToastByTitleRef.current.delete(k);
          }
        }
      }

      const id = makeId('toast');
      const item: ToastMessage = { ...toast, id, createdAt: now };
      setToasts((prev) => [...prev.slice(-3), item]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  // Hydrate persisted state & platform info on mount
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [loaded, plat] = await Promise.all([
          loadPersistedState(),
          desktopBridge.getPlatform().catch(() => 'web'),
        ]);
        if (!alive) return;
        setPlatform(plat);
        setHasPreSwitchBackupState(hasPreSwitchBackupStorage());
        if (loaded) {
          const tKey = formatDateKey();
          const lastSyncDate = loaded.lastSyncedAt
            ? formatDateKey(new Date(loaded.lastSyncedAt))
            : tKey;
          const normalizedLoaded =
            lastSyncDate !== tKey
              ? {
                  ...loaded,
                  vocabReviewedToday: loaded.heatmapHistory?.[tKey]?.vocabDone ?? 0,
                }
              : loaded;
          setState(normalizedLoaded);
          ambientAudioEngine.setVolume(normalizedLoaded.ambientVolume);
          if (normalizedLoaded.courses.length > 0) {
            setSelectedCourseId(normalizedLoaded.courses[0].id);
          }
          // In Electron desktop mode, refresh persisted mounted study folder on startup
          if (desktopBridge.isElectron() && normalizedLoaded.localVaultPath) {
            void desktopBridge
              .scanLocalFolder(normalizedLoaded.localVaultPath)
              .then((scanRes) => {
                if (!alive || !scanRes.ok) return;
                setState((prev) =>
                  prev.localVaultPath === normalizedLoaded.localVaultPath
                    ? {
                        ...prev,
                        localVaultFiles: scanRes.files,
                        localVaultSyncedAt: scanRes.scannedAt,
                      }
                    : prev
                );
              })
              .catch(() => undefined);
          }
        } else {
          ambientAudioEngine.setVolume(stateRef.current.ambientVolume);
          setSelectedCourseId((prev) => prev ?? stateRef.current.courses[0]?.id ?? null);
        }
      } finally {
        if (alive) setIsHydrated(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Debounced persistence whenever state changes after hydration
  useEffect(() => {
    if (!isHydrated) return;
    const timer = setTimeout(() => {
      void savePersistedState(state);
    }, 350);
    return () => clearTimeout(timer);
  }, [state, isHydrated]);

  // Sync theme attribute to document root for CSS custom properties
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.style.colorScheme = state.theme;
  }, [state.theme]);

  // Ensure procedural ambient audio cleanly stops when provider unmounts
  useEffect(() => {
    return () => {
      ambientAudioEngine.stop();
    };
  }, []);

  const todayKey = formatDateKey();

  const daysUntilExam = useMemo(() => {
    const target = state.studentProfile.examTargetDate || '2027-12-18';
    return Math.max(0, daysBetween(todayKey, target));
  }, [state.studentProfile.examTargetDate, todayKey]);

  const isSettingsLocked = useMemo(
    () =>
      Boolean(
        state.supervision.strictLockDuringFocus &&
          (state.focus.isActive || state.focus.examLockActive)
      ),
    [
      state.supervision.strictLockDuringFocus,
      state.focus.isActive,
      state.focus.examLockActive,
    ]
  );

  // ============================================================================
  // Core Lock & Distraction Enforcement Helpers
  // ============================================================================

  const triggerExamLock = useCallback(
    (reason?: string, appName?: string, windowTitle?: string) => {
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      setIsSimulatingDistraction(false);

      const current = stateRef.current;
      const resolvedReason =
        reason ||
        (appName
          ? `检测到持续摸鱼（超出 ${current.supervision.distractionGraceSeconds} 秒严管宽限），已触发 28 考研全屏随堂考锁屏`
          : '主动触发 / 每日定时复盘锁屏：完成随堂检验达标后即可解锁桌面');

      const questionCount = current.focus.examLockQuestionCount || 3;
      const lockSession = assembleExamLockQuiz(
        current.nodes,
        current.questions,
        current.mistakes,
        current.supervision.passThreshold,
        resolvedReason,
        questionCount
      );
      const triggeredAt = new Date().toISOString();

      const logEntry: DistractionLog = {
        id: makeId('dist'),
        timestamp: triggeredAt,
        appName: appName || current.focus.lastActiveWindow?.appName || '随堂考督学触发',
        windowTitle:
          windowTitle ||
          current.focus.lastActiveWindow?.windowTitle ||
          resolvedReason,
        durationSeconds: Math.max(
          current.focus.distractionStreakSeconds,
          current.supervision.distractionGraceSeconds
        ),
        severity: 'exam_lock',
        actionTaken: `已触发 Lv.3 全屏随堂考锁屏（需 ≥ ${current.supervision.passThreshold}% 解锁）`,
        resolved: false,
      };

      setState((prev) => ({
        ...prev,
        examLockQuiz: lockSession,
        distractionLogs: [logEntry, ...prev.distractionLogs].slice(0, 50),
        focus: {
          ...prev.focus,
          isPaused: true,
          isDistracted: true,
          examLockActive: true,
          examLockReason: resolvedReason,
          examLockAppName: appName || null,
          examLockWindowTitle: windowTitle || null,
          examLockTriggeredAt: triggeredAt,
        },
      }));

      void desktopBridge.enterExamLock({
        reason: resolvedReason,
        appName,
        windowTitle,
        questionCount,
        passThreshold: current.supervision.passThreshold,
        triggeredAt,
      });
    },
    []
  );

  const handleDistractionThresholdReached = useCallback(
    (appName: string, windowTitle: string, durationSeconds: number, pid?: number) => {
      const current = stateRef.current;
      const level = current.supervision.level;

      if (level === 'exam_lock') {
        triggerExamLock(
          `检测到持续摸鱼（超出 ${current.supervision.distractionGraceSeconds} 秒严管宽限），已触发全屏随堂考锁屏`,
          appName,
          windowTitle
        );
        return;
      }

      if (level === 'focus') {
        const logEntry: DistractionLog = {
          id: makeId('dist'),
          timestamp: new Date().toISOString(),
          appName,
          windowTitle,
          durationSeconds,
          severity: 'intervened',
          actionTaken: `Lv.2 专注拦截：自动最小化/阻断 ${appName}、拉回青禾学律并扣除 3 点自律分`,
          resolved: true,
        };

        setState((prev) => ({
          ...prev,
          studentProfile: {
            ...prev.studentProfile,
            disciplineScore: Math.max(0, prev.studentProfile.disciplineScore - 3),
          },
          distractionLogs: [logEntry, ...prev.distractionLogs].slice(0, 50),
          focus: {
            ...prev.focus,
            isDistracted: false,
            distractionStreakSeconds: 0,
            lastActiveWindow: {
              appName: 'QingHe StudyOS',
              windowTitle: '已由 Lv.2 专注拦截拉回 28 考研学习界面',
              timestamp: Date.now(),
              classification: 'whitelist',
              matchedRule: 'QingHe StudyOS',
            },
          },
        }));

        if (current.supervision.enableAutoMinimize) {
          void desktopBridge.enforceFocusAction({
            type: 'minimize_app',
            appName,
            pid,
          });
        }
        void desktopBridge.enforceFocusAction({
          type: 'bring_to_front',
          title: '青禾学律 · Lv.2 专注拦截',
          body: `检测到 ${appName} 分心超限，已自动拦截并拉回 28 考研任务（自律分 -3）。`,
        });
        pushToast({
          kind: 'danger',
          title: 'Lv.2 专注拦截已执行',
          detail: `已尝试拦截 ${appName} 并拉回学习界面，自律分 -3。`,
        });
        return;
      }

      // Lv.1 gentle warning
      const logEntry: DistractionLog = {
        id: makeId('dist'),
        timestamp: new Date().toISOString(),
        appName,
        windowTitle,
        durationSeconds,
        severity: 'warning',
        actionTaken: 'Lv.1 温和提醒：弹出 28 考研督学提醒劝回学习',
        resolved: true,
      };
      setState((prev) => ({
        ...prev,
        distractionLogs: [logEntry, ...prev.distractionLogs].slice(0, 50),
        focus: {
          ...prev.focus,
          isDistracted: false,
          distractionStreakSeconds: 0,
        },
      }));
      void desktopBridge.enforceFocusAction({
        type: 'notify',
        title: '青禾学律 · 28 考研温和提醒',
        body: `你已在 ${appName} 停留超过宽限，距离南京大学生物学初试越来越近，快回到数学二/英语一任务！`,
      });
      pushToast({
        kind: 'warning',
        title: 'Lv.1 温和督学提醒',
        detail: `检测到在 ${appName} 停留过久，建议立即切回当前考研学习任务。`,
      });
    },
    [pushToast, triggerExamLock]
  );

  const unlockExamLock = useCallback(async () => {
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setState((prev) => {
      const updatedLogs = prev.distractionLogs.map((log, idx) =>
        idx === 0 && log.severity === 'exam_lock' && !log.resolved
          ? {
              ...log,
              resolved: true,
              actionTaken: `${log.actionTaken} · 已达标解锁`,
            }
          : log
      );
      return {
        ...prev,
        examLockQuiz: null,
        distractionLogs: updatedLogs,
        studentProfile: {
          ...prev.studentProfile,
          disciplineScore: Math.min(100, prev.studentProfile.disciplineScore + 1),
        },
        focus: {
          ...prev.focus,
          examLockActive: false,
          examLockReason: null,
          examLockAppName: null,
          examLockWindowTitle: null,
          examLockTriggeredAt: null,
          isDistracted: false,
          distractionStreakSeconds: 0,
          isPaused: false,
          lastActiveWindow: {
            appName: 'QingHe StudyOS',
            windowTitle: '随堂考已通关 · 恢复 28 考研专注',
            timestamp: Date.now(),
            classification: 'whitelist',
            matchedRule: 'QingHe StudyOS',
          },
        },
      };
    });

    await desktopBridge.exitExamLock();
    pushToast({
      kind: 'success',
      title: '随堂考达标，桌面已解锁',
      detail: '考研知识点已即时巩固，自律分 +1，继续保持节奏！',
    });
  }, [pushToast]);

  const emergencyEscapeLock = useCallback(
    async (
      reason = '用户触发高摩擦紧急逃生解锁（记入破戒档案）',
      confirmationPhrase?: string
    ) => {
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      setIsSimulatingDistraction(false);

      const penaltyPoints = 15;
      const nowIso = new Date().toISOString();
      const breakageEntry: BreakageLog = {
        id: makeId('break'),
        timestamp: nowIso,
        reason,
        penaltyPoints,
        confirmationPhrase,
      };
      const logEntry: DistractionLog = {
        id: makeId('escape'),
        timestamp: nowIso,
        appName: '破戒紧急逃生通道',
        windowTitle: confirmationPhrase
          ? `${reason}（确认口令：${confirmationPhrase}）`
          : reason,
        durationSeconds: 0,
        severity: 'warning',
        actionTaken: `已记入破戒档案并扣除 ${penaltyPoints} 点自律分`,
        resolved: true,
      };

      const tKey = formatDateKey();
      const preEscape = stateRef.current;
      const nextDisciplineScore = Math.max(
        0,
        preEscape.studentProfile.disciplineScore - penaltyPoints
      );
      const nextHeatmapForAlert = patchHeatmapDay(preEscape.heatmapHistory, tKey, {
        breakages: 1,
      });

      setState((prev) => ({
        ...prev,
        examLockQuiz: null,
        studentProfile: {
          ...prev.studentProfile,
          disciplineScore: Math.max(0, prev.studentProfile.disciplineScore - penaltyPoints),
        },
        breakageLogs: [breakageEntry, ...prev.breakageLogs].slice(0, 50),
        distractionLogs: [logEntry, ...prev.distractionLogs].slice(0, 50),
        heatmapHistory: patchHeatmapDay(prev.heatmapHistory, tKey, { breakages: 1 }),
        focus: {
          ...prev.focus,
          examLockActive: false,
          examLockReason: null,
          examLockAppName: null,
          examLockWindowTitle: null,
          examLockTriggeredAt: null,
          isDistracted: false,
          distractionStreakSeconds: 0,
          emergencyEscapeUnlockedAt: nowIso,
        },
      }));

      await desktopBridge.exitExamLock();
      pushToast({
        kind: 'danger',
        title: `已通过破戒应急通道解锁（自律分 -${penaltyPoints}）`,
        detail: '本次破戒已永久记入督学日志，处理完紧急事务后请立即补测！',
      });

      // v2.3.0 Real-time Guardian Webhook breakage alert
      const wh = preEscape.webhookConfig;
      if (wh.enabled && wh.notifyOnBreakage && wh.webhookUrl.trim()) {
        const snapshotAfterBreakage: StudyAppState = {
          ...preEscape,
          studentProfile: {
            ...preEscape.studentProfile,
            disciplineScore: nextDisciplineScore,
          },
          breakageLogs: [breakageEntry, ...preEscape.breakageLogs].slice(0, 50),
          heatmapHistory: nextHeatmapForAlert,
        };
        const daysLeft = Math.max(
          0,
          daysBetween(
            tKey,
            snapshotAfterBreakage.studentProfile.examTargetDate || '2027-12-18'
          )
        );
        const todayBreakagesCount = Math.max(
          nextHeatmapForAlert[tKey]?.breakages ?? 1,
          snapshotAfterBreakage.breakageLogs.filter(
            (b) => b.timestamp.slice(0, 10) === tKey
          ).length
        );
        const draft = buildBreakageAlertPayload(
          snapshotAfterBreakage,
          breakageEntry,
          {
            daysUntilExam: daysLeft,
            todayBreakages: todayBreakagesCount,
          }
        );
        void deliverWebhook(wh, 'breakage_alert', draft).then((deliveryLog) => {
          setState((prev) => ({
            ...prev,
            webhookLogs: [deliveryLog, ...prev.webhookLogs].slice(0, 50),
          }));
          if (deliveryLog.ok) {
            pushToast({
              kind: 'warning',
              title: `已向监护人「${wh.guardianName || '哥哥'}」发送破戒实时告警`,
              detail: deliveryLog.summary,
            });
          } else {
            pushToast({
              kind: 'warning',
              title: '破戒 Webhook 告警发送失败',
              detail: deliveryLog.errorMessage || '请前往设置页检查 Webhook 链接与网络状态。',
            });
          }
        });
      }
    },
    [pushToast]
  );

  // Subscribe to Electron / desktopBridge IPC monitor, trigger lock & emergency escape events
  useEffect(() => {
    const unsubMonitor = desktopBridge.onMonitorEvent((event: MonitorEventPayload) => {
      if (isSimulatingDistraction) return;

      if (event.type === 'tick' || event.type === 'focus_restored') {
        setState((prev) => ({
          ...prev,
          focus: {
            ...prev.focus,
            lastActiveWindow: event.window,
            isDistracted: event.window.classification === 'blacklist',
            distractionStreakSeconds:
              event.type === 'focus_restored' ? 0 : event.distractionSeconds,
          },
        }));
      } else if (event.type === 'distraction_warning') {
        setState((prev) => ({
          ...prev,
          focus: {
            ...prev.focus,
            lastActiveWindow: event.window,
            isDistracted: true,
            distractionStreakSeconds: event.distractionSeconds,
          },
        }));
      } else if (event.type === 'distraction_limit_reached') {
        if (!stateRef.current.focus.examLockActive) {
          handleDistractionThresholdReached(
            event.window.appName,
            event.window.windowTitle,
            event.distractionSeconds,
            event.window.pid
          );
        }
      }
    });

    const unsubTriggerLock = desktopBridge.onTriggerExamLock((payload) => {
      if (!stateRef.current.focus.examLockActive) {
        triggerExamLock(payload.reason, payload.appName, payload.windowTitle);
      }
    });

    const unsubEscape = desktopBridge.onEmergencyEscape(() => {
      if (stateRef.current.focus.examLockActive) {
        const shortcut =
          platformRef.current === 'darwin'
            ? '⌘+Shift+Option+E'
            : 'Ctrl+Shift+Alt+E';
        void emergencyEscapeLock(
          `通过全局紧急快捷键 ${shortcut} 触发破戒逃生解锁`,
          'SHORTCUT-ESCAPE'
        );
      }
    });

    return () => {
      unsubMonitor();
      unsubTriggerLock();
      unsubEscape();
    };
  }, [
    emergencyEscapeLock,
    handleDistractionThresholdReached,
    isSimulatingDistraction,
    triggerExamLock,
  ]);

  // Daily auto-quiz schedule check (fires once per day at configured time when monitoring is active)
  useEffect(() => {
    if (!isHydrated || !state.supervision.enableDailyAutoQuiz) return;
    const checkDailyQuiz = () => {
      const current = stateRef.current;
      if (
        !current.supervision.enableDailyAutoQuiz ||
        !current.onboardingCompleted ||
        current.focus.examLockActive ||
        current.activeQuiz ||
        !isMonitoring
      ) {
        return;
      }
      const now = new Date();
      const tKey = formatDateKey(now);
      if (lastDailyQuizDateRef.current === tKey) return;
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      if (`${hh}:${mm}` === current.supervision.dailyAutoQuizTime) {
        lastDailyQuizDateRef.current = tKey;
        triggerExamLock(
          `每日 ${current.supervision.dailyAutoQuizTime} 定时随堂复盘：检验今日数学二与英语一掌握度`
        );
      }
    };
    const timer = setInterval(checkDailyQuiz, 30000);
    return () => clearInterval(timer);
  }, [isHydrated, isMonitoring, state.supervision.enableDailyAutoQuiz, triggerExamLock]);

  // Periodic scheduler for Daily Contracts, FSRS Memory Rescue alerts, Daily Webhook Report & Idle Reminder
  useEffect(() => {
    if (!isHydrated) return;

    const MEMORY_RESCUE_COOLDOWN_MS = 4 * 60 * 60 * 1000;

    const runScheduledChecks = () => {
      const current = stateRef.current;
      if (!current.onboardingCompleted) return;

      const now = new Date();
      const tKey = formatDateKey(now);
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const hhmm = `${hh}:${mm}`;
      const contract = current.dailyContract;
      const wh = current.webhookConfig;
      const daysLeft = Math.max(
        0,
        daysBetween(tKey, current.studentProfile.examTargetDate || '2027-12-18')
      );

      const morningDone =
        contract.lastMorningCompletedDate === tKey ||
        current.vocabReviewedToday >= Math.max(1, contract.morningVocabTarget || 15);
      const eveningDone =
        contract.lastEveningCompletedDate === tKey ||
        (current.heatmapHistory[tKey]?.quizzesDone ?? 0) > 0 ||
        current.examReports.some((r) => r.date === tKey);

      // 1) Evening Quiz Contract desktop notification (at most once per day)
      if (
        contract.enableEveningQuiz &&
        !eveningDone &&
        contract.lastEveningNotifiedDate !== tKey &&
        lastEveningNotifiedDateRef.current !== tKey &&
        hhmm >= (contract.eveningQuizTime || '21:00')
      ) {
        lastEveningNotifiedDateRef.current = tKey;
        setState((prev) => ({
          ...prev,
          dailyContract: {
            ...prev.dailyContract,
            lastEveningNotifiedDate: tKey,
          },
        }));
        void desktopBridge
          .showDesktopNotification({
            title: '青禾学律 · 晚间复盘随堂考契约',
            body: `已到 ${contract.eveningQuizTime || '21:00'} 晚测时段，完成 1 轮随堂检验即可点亮今日晚测契约！`,
            tag: 'qinghe-evening-contract',
          })
          .catch(() => undefined);
        pushToast({
          kind: 'info',
          title: '晚间复盘随堂考时间到',
          detail: '完成今日随堂测验即可点亮晚测契约并刷新 FSRS 记忆稳定度。',
        });
      }

      // 2) FSRS Memory Rescue periodic desktop alert (at most once per 4 hours)
      if (contract.enableMemoryRescueAlerts) {
        const lastNotifiedMs = Math.max(
          lastMemoryRescueNotifiedMsRef.current,
          contract.lastMemoryRescueNotifiedAt
            ? new Date(contract.lastMemoryRescueNotifiedAt).getTime() || 0
            : 0
        );
        if (now.getTime() - lastNotifiedMs >= MEMORY_RESCUE_COOLDOWN_MS) {
          const rescue = computeMemoryRescueSummary(
            current.nodes,
            current.flashcards,
            contract.memoryRescueThreshold,
            now
          );
          if (rescue.totalCount > 0) {
            const notifiedIso = now.toISOString();
            lastMemoryRescueNotifiedMsRef.current = now.getTime();
            setState((prev) => ({
              ...prev,
              dailyContract: {
                ...prev.dailyContract,
                lastMemoryRescueNotifiedAt: notifiedIso,
              },
            }));
            void desktopBridge
              .showDesktopNotification({
                title: '青禾学律 · FSRS 记忆临界抢救提醒',
                body: `当前有 ${rescue.totalCount} 项已学内容保持率低于 ${contract.memoryRescueThreshold}%（最低 ${rescue.lowestRetention}%），建议立即进行 3 分钟抢救！`,
                tag: 'qinghe-memory-rescue',
              })
              .catch(() => undefined);
          }
        }
      }

      // 3) Daily Guardian Webhook study report (at most once per day)
      if (
        wh.enabled &&
        wh.notifyDailyReport &&
        wh.webhookUrl.trim() &&
        contract.lastDailyReportSentDate !== tKey &&
        lastDailyReportDateRef.current !== tKey &&
        hhmm >= (wh.dailyReportTime || '22:30')
      ) {
        lastDailyReportDateRef.current = tKey;
        setState((prev) => ({
          ...prev,
          dailyContract: {
            ...prev.dailyContract,
            lastDailyReportSentDate: tKey,
          },
        }));
        const rescue = computeMemoryRescueSummary(
          current.nodes,
          current.flashcards,
          contract.memoryRescueThreshold,
          now
        );
        const draft = buildDailyStudyReportPayload(current, {
          todayKey: tKey,
          daysUntilExam: daysLeft,
          morningContractDone: morningDone,
          eveningContractDone: eveningDone,
          memoryRescueCount: rescue.totalCount,
          lowestRetentionPct: rescue.lowestRetention,
        });
        void deliverWebhook(wh, 'daily_report', draft).then((deliveryLog) => {
          setState((prev) => ({
            ...prev,
            webhookLogs: [deliveryLog, ...prev.webhookLogs].slice(0, 50),
          }));
          if (deliveryLog.ok) {
            pushToast({
              kind: 'success',
              title: `每晚学习战报已自动推送给「${wh.guardianName || '哥哥'}」`,
              detail: deliveryLog.summary,
            });
          }
        });
      }

      // 4) Evening idle reminder Webhook when student hasn't checked in (at most once per day)
      if (
        wh.enabled &&
        wh.notifyIdleReminder &&
        wh.webhookUrl.trim() &&
        contract.lastIdleReminderSentDate !== tKey &&
        lastIdleReminderDateRef.current !== tKey &&
        hhmm >= (wh.idleReminderTime || '22:00')
      ) {
        const todayStat = current.dailyStats.find((d) => d.date === tKey);
        const todayHeat = current.heatmapHistory[tKey];
        const focusMinutes = Math.max(
          todayStat?.focusMinutes ?? 0,
          todayHeat?.focusMinutes ?? 0
        );
        const tasksCompletedToday = current.tasks.filter(
          (t) => t.date === tKey && t.status === 'completed'
        ).length;
        const isIdleToday =
          focusMinutes < 15 &&
          tasksCompletedToday === 0 &&
          !morningDone &&
          !eveningDone;

        if (isIdleToday) {
          lastIdleReminderDateRef.current = tKey;
          setState((prev) => ({
            ...prev,
            dailyContract: {
              ...prev.dailyContract,
              lastIdleReminderSentDate: tKey,
            },
          }));
          const draft = buildIdleReminderPayload(current, {
            todayKey: tKey,
            daysUntilExam: daysLeft,
            morningContractDone: morningDone,
            eveningContractDone: eveningDone,
          });
          void deliverWebhook(wh, 'idle_reminder', draft).then((deliveryLog) => {
            setState((prev) => ({
              ...prev,
              webhookLogs: [deliveryLog, ...prev.webhookLogs].slice(0, 50),
            }));
          });
        }
      }
    };

    const timer = setInterval(runScheduledChecks, 30000);
    return () => clearInterval(timer);
  }, [isHydrated, pushToast]);

  // Automatic AFK / System Idle & Power Lock Focus Guard (v2.7.0)
  const pauseFocusForIdleOrLock = useCallback(() => {
    const current = stateRef.current;
    if (
      !current.focus.isActive ||
      current.focus.isPaused ||
      current.focus.examLockActive
    ) {
      return;
    }
    setState((prev) => {
      if (!prev.focus.isActive || prev.focus.isPaused || prev.focus.examLockActive) {
        return prev;
      }
      return {
        ...prev,
        focus: { ...prev.focus, isPaused: true },
      };
    });
    setIsIdlePaused(true);
    pushToast({
      kind: 'warning',
      title: '检测到系统空闲或锁屏，已自动暂停专注计时以保障真实时长',
      detail: '回到学习状态后可一键恢复计时，真实记录每一分钟。',
    });
  }, [pushToast]);

  useEffect(() => {
    const unsubPower = desktopBridge.onSystemPowerEvent((event: SystemPowerEventType) => {
      if (event === 'suspend' || event === 'lock-screen') {
        const current = stateRef.current;
        const idlePauseMinutes = current.supervision.idlePauseMinutes ?? 5;
        if (!desktopBridge.isElectron() && idlePauseMinutes === 0) {
          return;
        }
        pauseFocusForIdleOrLock();
      }
    });
    return () => {
      unsubPower();
    };
  }, [pauseFocusForIdleOrLock]);

  useEffect(() => {
    const isTimerRunning =
      state.focus.isActive && !state.focus.isPaused && !state.focus.examLockActive;
    const idlePauseMinutes = state.supervision.idlePauseMinutes ?? 5;

    if (!state.focus.isActive) {
      setSystemIdleSeconds(0);
      setIsIdlePaused(false);
      return;
    }

    if (!isTimerRunning || idlePauseMinutes === 0) {
      return;
    }

    let cancelled = false;
    const pollIdle = async () => {
      try {
        const idleSecs = await desktopBridge.getSystemIdleSeconds();
        if (cancelled) return;
        const safeIdle = Number.isFinite(idleSecs) ? Math.max(0, Math.round(idleSecs)) : 0;
        setSystemIdleSeconds(safeIdle);

        const current = stateRef.current;
        if (
          !current.focus.isActive ||
          current.focus.isPaused ||
          current.focus.examLockActive
        ) {
          return;
        }
        const configuredMinutes = current.supervision.idlePauseMinutes ?? 5;
        if (configuredMinutes === 0) return;

        const onVideoLecture = isWhitelistedVideoLecture(
          current.focus.lastActiveWindow
        );
        const effectiveMinutes = onVideoLecture
          ? Math.max(20, configuredMinutes)
          : configuredMinutes;

        if (safeIdle >= effectiveMinutes * 60) {
          pauseFocusForIdleOrLock();
        }
      } catch {
        // Ignore transient IPC error during idle check
      }
    };

    void pollIdle();
    const timer = setInterval(() => {
      void pollIdle();
    }, 15_000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [
    state.focus.isActive,
    state.focus.isPaused,
    state.focus.examLockActive,
    state.supervision.idlePauseMinutes,
    pauseFocusForIdleOrLock,
  ]);

  // 1-second focus timer tick
  useEffect(() => {
    if (!state.focus.isActive || state.focus.isPaused || state.focus.examLockActive) {
      return;
    }
    const timer = setInterval(() => {
      setState((prev) => {
        if (!prev.focus.isActive || prev.focus.isPaused || prev.focus.examLockActive) {
          return prev;
        }
        const nextElapsed = prev.focus.elapsedSeconds + 1;
        const minuteCompleted = nextElapsed > 0 && nextElapsed % 60 === 0;
        const tKey = formatDateKey();

        let nextTasks = prev.tasks;
        let nextStats = prev.dailyStats;
        let nextHeatmap = prev.heatmapHistory;

        if (minuteCompleted) {
          if (prev.focus.taskId) {
            nextTasks = prev.tasks.map((t) =>
              t.id === prev.focus.taskId
                ? { ...t, actualMinutes: t.actualMinutes + 1 }
                : t
            );
          }
          nextStats = upsertDailyStat(
            prev.dailyStats,
            tKey,
            {
              targetMinutes: prev.supervision.dailyBudgetMinutes,
              tasksPlanned: prev.tasks.filter((t) => t.date === tKey).length,
            },
            (d) => ({ ...d, focusMinutes: d.focusMinutes + 1 })
          );
          nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
            focusMinutes: 1,
          });
        }

        const nextProfile = minuteCompleted
          ? updateStreakOnActivity(prev.studentProfile, prev.heatmapHistory, nextHeatmap, tKey)
          : prev.studentProfile;

        return {
          ...prev,
          studentProfile: nextProfile,
          tasks: nextTasks,
          dailyStats: nextStats,
          heatmapHistory: nextHeatmap,
          focus: {
            ...prev.focus,
            elapsedSeconds: nextElapsed,
          },
        };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [state.focus.isActive, state.focus.isPaused, state.focus.examLockActive]);

  // Cleanup simulated distraction timer on unmount
  useEffect(() => {
    return () => {
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
      }
    };
  }, []);

  // ============================================================================
  // Derived Selectors
  // ============================================================================

  const todayTasks = useMemo(
    () => state.tasks.filter((t) => t.date === todayKey && t.status !== 'skipped'),
    [state.tasks, todayKey]
  );

  const overdueTasks = useMemo(
    () =>
      state.tasks.filter(
        (t) =>
          t.status === 'overdue' ||
          (t.date < todayKey && t.status !== 'completed' && t.status !== 'skipped')
      ),
    [state.tasks, todayKey]
  );

  const unresolvedMistakes = useMemo(
    () => state.mistakes.filter((m) => !m.resolved),
    [state.mistakes]
  );

  const dueNodes = useMemo(
    () =>
      state.nodes.filter(
        (n) => n.fsrs.state !== 'new' && n.fsrs.reps > 0 && isNodeDue(n)
      ),
    [state.nodes]
  );

  const hasRealStudyProgress = useMemo(
    () => state.profileMode === 'formal' && hasMeaningfulUserProgress(state),
    [state]
  );

  const dueFlashcardsByDeck = useMemo<Record<FlashcardDeckKind, FlashcardItem[]>>(() => {
    const now = new Date();
    const grouped: Record<FlashcardDeckKind, FlashcardItem[]> = {
      english_vocab: [],
      math_formula: [],
      bio_term: [],
      custom: [],
    };
    for (const card of state.flashcards) {
      if (!isFlashcardDue(card, now)) continue;
      if (grouped[card.deck]) {
        grouped[card.deck].push(card);
      } else {
        grouped.custom.push(card);
      }
    }
    const stateRank = (s: FSRSState['state']): number => {
      if (s === 'relearning') return 0;
      if (s === 'learning') return 1;
      if (s === 'review') return 2;
      return 3;
    };
    (Object.keys(grouped) as FlashcardDeckKind[]).forEach((deck) => {
      grouped[deck].sort((a, b) => {
        const rankDiff = stateRank(a.fsrs.state) - stateRank(b.fsrs.state);
        if (rankDiff !== 0) return rankDiff;
        const freqDiff = (b.frequency ?? 3) - (a.frequency ?? 3);
        if (freqDiff !== 0) return freqDiff;
        return (
          new Date(a.fsrs.nextReviewAt).getTime() - new Date(b.fsrs.nextReviewAt).getTime()
        );
      });
    });
    return grouped;
  }, [state.flashcards]);

  const todayWorkload = useMemo(
    () =>
      calculateWorkloadMetrics(
        state.tasks,
        state.nodes,
        state.mistakes,
        state.supervision.dailyBudgetMinutes,
        todayKey
      ),
    [
      state.tasks,
      state.nodes,
      state.mistakes,
      state.supervision.dailyBudgetMinutes,
      todayKey,
    ]
  );

  const sevenDayWorkload = useMemo(
    () =>
      getSevenDayWorkload(
        state.tasks,
        state.supervision.dailyBudgetMinutes,
        todayKey
      ),
    [state.tasks, state.supervision.dailyBudgetMinutes, todayKey]
  );

  const nextExamCourse = useMemo(() => {
    const withExams = state.courses
      .filter((c) => c.examDate && daysBetween(todayKey, c.examDate) >= 0)
      .sort((a, b) => (a.examDate || '').localeCompare(b.examDate || ''));
    return withExams[0] || state.courses[0] || null;
  }, [state.courses, todayKey]);

  const examLock: ExamLockViewModel = useMemo(
    () => ({
      active: state.focus.examLockActive,
      reason: state.focus.examLockReason,
      appName: state.focus.examLockAppName ?? null,
      windowTitle: state.focus.examLockWindowTitle ?? null,
      triggeredAt: state.focus.examLockTriggeredAt ?? null,
      questionCount: state.focus.examLockQuestionCount,
      passThreshold: state.supervision.passThreshold,
      session: state.examLockQuiz,
    }),
    [state.focus, state.supervision.passThreshold, state.examLockQuiz]
  );

  const morningContractDone = useMemo(() => {
    const target = Math.max(1, state.dailyContract.morningVocabTarget || 15);
    return (
      state.dailyContract.lastMorningCompletedDate === todayKey ||
      state.vocabReviewedToday >= target
    );
  }, [
    state.dailyContract.lastMorningCompletedDate,
    state.dailyContract.morningVocabTarget,
    state.vocabReviewedToday,
    todayKey,
  ]);

  const eveningContractDone = useMemo(() => {
    return (
      state.dailyContract.lastEveningCompletedDate === todayKey ||
      (state.heatmapHistory[todayKey]?.quizzesDone ?? 0) > 0 ||
      state.examReports.some((r) => r.date === todayKey)
    );
  }, [
    state.dailyContract.lastEveningCompletedDate,
    state.heatmapHistory,
    state.examReports,
    todayKey,
  ]);

  const memoryRescueItems = useMemo<MemoryRescueSummary>(
    () =>
      computeMemoryRescueSummary(
        state.nodes,
        state.flashcards,
        state.dailyContract.memoryRescueThreshold
      ),
    [state.nodes, state.flashcards, state.dailyContract.memoryRescueThreshold]
  );

  const hudPayload: HudStatePayload = useMemo(() => {
    const activeCourse = state.courses.find((c) => c.id === state.focus.courseId);
    const totalCount = todayTasks.length;
    const doneCount = todayTasks.filter((t) => t.status === 'completed').length;
    const todayProgressPct =
      totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

    return {
      isActive: state.focus.isActive,
      isPaused: state.focus.isPaused,
      taskTitle: state.focus.taskTitle,
      courseName: activeCourse?.shortName || '28考研督学',
      elapsedSeconds: state.focus.elapsedSeconds,
      targetMinutes: state.focus.targetMinutes,
      supervisionLevel: state.supervision.level,
      isDistracted: state.focus.isDistracted,
      distractionSeconds: state.focus.distractionStreakSeconds,
      graceSeconds: state.supervision.distractionGraceSeconds,
      examLockActive: state.focus.examLockActive,
      currentAppName: state.focus.lastActiveWindow?.appName,
      todayProgressPct,
    };
  }, [state.courses, state.focus, state.supervision, todayTasks]);

  // Sync HUD payload to Electron Floating HUD / BroadcastChannel whenever it changes
  useEffect(() => {
    if (!isHydrated) return;
    void desktopBridge.syncHudState(hudPayload);
  }, [hudPayload, isHydrated]);

  // Bootstrap baseline offline Local RAG index from curriculum notes if empty on first boot
  useEffect(() => {
    if (!isHydrated) return;
    if (ragIndexRef.current && ragIndexRef.current.chunks.length > 0) {
      return;
    }
    const baselineSources = buildCurriculumRagSources(
      stateRef.current.courses,
      stateRef.current.nodes
    );
    if (baselineSources.length === 0) return;
    const built = buildLocalRagIndex(baselineSources);
    ragIndexRef.current = built;
    saveLocalRagIndex(built);
    setRagStats(getRagIndexStats(built));
  }, [isHydrated]);

  // Refresh Chrome/Edge local loopback browser bridge status & subscribe to captured video notes
  const refreshBrowserBridgeStatus = useCallback(async (): Promise<BrowserBridgeStatus> => {
    try {
      const status = await desktopBridge.getBrowserBridgeStatus();
      setBrowserBridgeStatus(status);
      return status;
    } catch {
      return DEFAULT_BROWSER_BRIDGE_STATUS;
    }
  }, []);

  const regenerateBrowserBridgeToken = useCallback(async (): Promise<BrowserBridgeStatus> => {
    try {
      const status = await desktopBridge.regenerateBrowserBridgeToken();
      setBrowserBridgeStatus(status);
      pushToast({
        kind: status.isDesktopLive ? 'success' : 'info',
        title: status.isDesktopLive
          ? '已重置浏览器插件配对密钥'
          : 'Web 预览模式无法重置桌面回环密钥',
        detail: status.isDesktopLive
          ? '请在 Chrome / Edge 网课伴侣弹窗中粘贴新密钥以重新配对。'
          : '请在 Win11 / Mac 桌面端运行青禾学律后重置 127.0.0.1 配对密钥。',
      });
      return status;
    } catch {
      return DEFAULT_BROWSER_BRIDGE_STATUS;
    }
  }, [pushToast]);

  useEffect(() => {
    if (!isHydrated) return;
    void refreshBrowserBridgeStatus();
  }, [isHydrated, refreshBrowserBridgeStatus]);

  useEffect(() => {
    if (!isHydrated) return;
    const unsubscribe = desktopBridge.onBrowserNoteCaptured(
      (payload: BrowserNoteCapturePayload) => {
        if (!payload || typeof payload !== 'object') return;
        const current = stateRef.current;
        const targetNode =
          (payload.nodeId
            ? current.nodes.find((n) => n.id === payload.nodeId)
            : undefined) ??
          (current.focus.nodeId
            ? current.nodes.find((n) => n.id === current.focus.nodeId)
            : undefined) ??
          (payload.courseId
            ? current.nodes.find((n) => n.courseId === payload.courseId)
            : undefined) ??
          current.nodes[0];

        if (!targetNode) return;

        const tsLabel =
          payload.videoTimestampLabel?.trim() ||
          (typeof payload.videoTimestampSec === 'number' &&
          Number.isFinite(payload.videoTimestampSec) &&
          payload.videoTimestampSec >= 0
            ? formatVideoTimestamp(payload.videoTimestampSec)
            : '');
        const linkText = tsLabel ? `网课时间点截图 ${tsLabel}` : '网课时间点截图';
        const cleanUrl = (payload.sourceUrl || '').trim();
        const headerLine = cleanUrl
          ? `[${linkText}](${cleanUrl})`
          : `[${linkText}]`;
        const titleLine = payload.title?.trim()
          ? `视频：${payload.title.trim()}`
          : '';
        const bodyLine = payload.noteText?.trim() || '';
        const frameHint = payload.screenshotDataUrl
          ? '（已随伴侣插件附带视频帧快照）'
          : '';
        const noteBlock = [headerLine, titleLine, bodyLine, frameHint]
          .filter(Boolean)
          .join('\n');

        setState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== targetNode.id) return n;
            const existing = (n.notes || '').trim();
            return {
              ...n,
              notes: existing ? `${existing}\n\n${noteBlock}` : noteBlock,
            };
          }),
        }));

        setBrowserBridgeStatus((prev) => ({
          ...prev,
          capturedNotesCount: prev.capturedNotesCount + 1,
        }));
        void refreshBrowserBridgeStatus();

        pushToast({
          kind: 'success',
          title: `已捕获${linkText}`,
          detail: `已自动写入知识点「${targetNode.title}」个人笔记区。`,
        });
      }
    );
    return () => {
      unsubscribe();
    };
  }, [isHydrated, pushToast, refreshBrowserBridgeStatus]);

  // Hydrate persisted nju_bio_exp_20 scenarios lazily after reload if previously installed
  useEffect(() => {
    if (!isHydrated) return;
    const hasExp20 = Array.isArray(state.installedArsenalPacks)
      ? state.installedArsenalPacks.includes('nju_bio_exp_20')
      : false;
    if (!hasExp20 || extraExperimentalScenarios.length > 0) return;
    let cancelled = false;
    void loadArsenalPack('nju_bio_exp_20')
      .then((loaded) => {
        if (!cancelled && loaded.packId === 'nju_bio_exp_20') {
          setExtraExperimentalScenarios(loaded.scenarios);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isHydrated, state.installedArsenalPacks, extraExperimentalScenarios.length]);

  // Sync focus timer & whitelist/blacklist rules to Chrome/Edge loopback bridge
  useEffect(() => {
    if (!isHydrated) return;
    const remainingSeconds = Math.max(
      0,
      Math.round((state.focus.targetMinutes || 25) * 60) -
        Math.max(0, Math.round(state.focus.elapsedSeconds || 0))
    );
    void desktopBridge
      .syncBrowserBridgeFocusState({
        active: Boolean(state.focus.isActive && !state.focus.isPaused),
        remainingSeconds,
        taskTitle: state.focus.taskTitle || '青禾沉浸专注中',
        blacklistDomains: state.supervision.blacklistDomains || [],
        studyTitleWhitelist: state.supervision.studyTitleWhitelist || [],
      })
      .catch(() => undefined);
  }, [
    isHydrated,
    state.focus.isActive,
    state.focus.isPaused,
    state.focus.elapsedSeconds,
    state.focus.targetMinutes,
    state.focus.taskTitle,
    state.supervision.blacklistDomains,
    state.supervision.studyTitleWhitelist,
  ]);

  // ============================================================================
  // Kaoyan Stage, Profile & Onboarding Actions
  // ============================================================================

  const setStudyStage = useCallback(
    (stage: StudyStage) => {
      setState((prev) => ({
        ...prev,
        studentProfile: {
          ...prev.studentProfile,
          studyStage: stage,
        },
        courses: applyStageCourseWeights(prev.courses, stage),
      }));
      const meta = STUDY_STAGE_META[stage];
      pushToast({
        kind: 'success',
        title: `已切换至「${meta.label}」`,
        detail: meta.focusHint,
      });
    },
    [pushToast]
  );

  const updateStudentProfile = useCallback((patch: Partial<StudentProfile>) => {
    setState((prev) => {
      const nextStage = patch.studyStage;
      return {
        ...prev,
        studentProfile: {
          ...prev.studentProfile,
          ...patch,
        },
        courses: nextStage
          ? applyStageCourseWeights(prev.courses, nextStage)
          : prev.courses,
      };
    });
  }, []);

  const completeOnboarding = useCallback(
    (patch?: OnboardingPatch) => {
      const current = stateRef.current;
      const requestedMode: ProfileMode =
        patch?.profileMode === 'demo'
          ? 'demo'
          : patch?.profileMode === 'formal'
            ? 'formal'
            : current.profileMode;

      let base: StudyAppState;
      if (requestedMode === 'demo') {
        if (current.profileMode === 'formal' && hasMeaningfulUserProgress(current)) {
          if (savePreSwitchBackup(current)) {
            setHasPreSwitchBackupState(true);
          }
        }
        const demo = createInitialSeedWithHonestAi(createDemoStudyState());
        base = {
          ...demo,
          theme: current.theme,
          aiConfig: current.aiConfig,
          cloudSyncConfig: current.cloudSyncConfig,
          localVaultPath: current.localVaultPath,
          localVaultFiles: current.localVaultFiles,
          localVaultSyncedAt: current.localVaultSyncedAt,
          webhookConfig: {
            ...createDefaultWebhookConfig(),
            enabled: false,
          },
        };
      } else if (current.profileMode === 'demo') {
        const formal = createInitialSeedWithHonestAi(createFreshFormalStudyState());
        base = {
          ...formal,
          theme: current.theme,
          aiConfig: current.aiConfig,
          cloudSyncConfig: current.cloudSyncConfig,
          localVaultPath: current.localVaultPath,
          localVaultFiles: current.localVaultFiles,
          localVaultSyncedAt: current.localVaultSyncedAt,
          webhookConfig: {
            ...createDefaultWebhookConfig(),
            enabled: false,
          },
        };
      } else {
        base = current;
      }

      const nextStage = patch?.studyStage ?? base.studentProfile.studyStage;
      const nextProfile: StudentProfile = {
        ...base.studentProfile,
        targetUniversity:
          patch?.targetUniversity ?? base.studentProfile.targetUniversity,
        targetMajor: patch?.targetMajor ?? base.studentProfile.targetMajor,
        examTargetDate:
          patch?.examTargetDate ?? base.studentProfile.examTargetDate,
        examCohort: patch?.examCohort ?? base.studentProfile.examCohort,
        studyStage: nextStage,
      };
      const nextSupervision: SupervisionConfig = {
        ...base.supervision,
        ...(patch?.supervision || {}),
        ...(typeof patch?.dailyBudgetMinutes === 'number'
          ? { dailyBudgetMinutes: patch.dailyBudgetMinutes }
          : {}),
      };
      const nextAiConfig: AiConfig = patch?.aiConfig
        ? mergeAiConfigWithHonestStatus(base.aiConfig, patch.aiConfig).next
        : base.aiConfig;
      const nextCourses = applyStageCourseWeights(base.courses, nextStage);

      const nextState: StudyAppState = {
        ...base,
        profileMode: requestedMode,
        onboardingCompleted: true,
        studentProfile: nextProfile,
        supervision: nextSupervision,
        aiConfig: nextAiConfig,
        courses: nextCourses,
        webhookConfig:
          requestedMode === 'demo'
            ? { ...base.webhookConfig, enabled: false }
            : base.webhookConfig,
      };

      setState(nextState);
      setSelectedCourseId(nextState.courses[0]?.id ?? null);
      void savePersistedState(nextState);

      if (patch?.supervision?.autoLaunchOnStartup !== undefined) {
        void desktopBridge
          .setAutoLaunch(patch.supervision.autoLaunchOnStartup)
          .catch(() => undefined);
      }

      pushToast({
        kind: 'success',
        title:
          requestedMode === 'demo'
            ? '演示体验档案已就绪'
            : '正式零记录备考新档已就绪',
        detail:
          requestedMode === 'demo'
            ? '已载入模拟打卡与示例成绩供体验，随时可在顶部横幅或设置中切换回正式零记录新档。'
            : `目标：${nextProfile.targetUniversity}${nextProfile.targetMajor}。所有记录从零起跑，全量题库与闪卡已就位。`,
      });
    },
    [pushToast]
  );

  const reopenOnboarding = useCallback(() => {
    setState((prev) => ({
      ...prev,
      onboardingCompleted: false,
    }));
  }, []);

  const resetToFormalProfile = useCallback(
    (options?: { preserveConfig?: boolean }) => {
      const preserveConfig = options?.preserveConfig ?? true;
      const current = stateRef.current;

      if (current.profileMode === 'formal' && hasMeaningfulUserProgress(current)) {
        if (savePreSwitchBackup(current)) {
          setHasPreSwitchBackupState(true);
        }
      }

      ambientAudioEngine.stop();
      setIsIdlePaused(false);
      setSystemIdleSeconds(0);
      setLastDiagnosticResult(null);
      setActiveFullMock(null);
      setLastFullMockGradedAnswers({});
      setExtraExperimentalScenarios([]);

      const fresh = createInitialSeedWithHonestAi(createFreshFormalStudyState());
      const nextState: StudyAppState = {
        ...fresh,
        onboardingCompleted: true,
        theme: preserveConfig ? current.theme : fresh.theme,
        dashboardMode: preserveConfig ? (current.dashboardMode ?? 'full') : 'full',
        botanicalSpecies: preserveConfig
          ? (current.botanicalSpecies ?? 'arabidopsis')
          : 'arabidopsis',
        render3dEnabled: preserveConfig
          ? (current.render3dEnabled ?? true)
          : true,
        greenhouseViewMode: preserveConfig
          ? (current.greenhouseViewMode ?? '2d')
          : '2d',
        studentProfile: preserveConfig
          ? {
              ...fresh.studentProfile,
              name: current.studentProfile.name,
              school: current.studentProfile.school,
              major: current.studentProfile.major,
              grade: current.studentProfile.grade,
              motto: current.studentProfile.motto,
              targetUniversity: current.studentProfile.targetUniversity,
              targetMajor: current.studentProfile.targetMajor,
              examTargetDate: current.studentProfile.examTargetDate,
              examCohort: current.studentProfile.examCohort,
              studyStage: current.studentProfile.studyStage,
              streakDays: 0,
              disciplineScore: 100,
            }
          : fresh.studentProfile,
        courses: preserveConfig
          ? applyStageCourseWeights(fresh.courses, current.studentProfile.studyStage)
          : fresh.courses,
        supervision: preserveConfig ? { ...current.supervision } : fresh.supervision,
        aiConfig: preserveConfig ? { ...current.aiConfig } : fresh.aiConfig,
        cloudSyncConfig: preserveConfig
          ? { ...current.cloudSyncConfig }
          : fresh.cloudSyncConfig,
        webhookConfig: preserveConfig
          ? { ...current.webhookConfig }
          : createDefaultWebhookConfig(),
        dailyContract: preserveConfig
          ? {
              ...current.dailyContract,
              lastMorningCompletedDate: undefined,
              lastEveningCompletedDate: undefined,
              lastDailyReportSentDate: undefined,
              lastIdleReminderSentDate: undefined,
              lastEveningNotifiedDate: undefined,
              lastMemoryRescueNotifiedAt: undefined,
            }
          : fresh.dailyContract,
        localVaultPath: preserveConfig ? current.localVaultPath : undefined,
        localVaultFiles: preserveConfig ? current.localVaultFiles : undefined,
        localVaultSyncedAt: preserveConfig ? current.localVaultSyncedAt : undefined,
        installedArsenalPacks: [],
      };

      if (!preserveConfig) {
        webVaultFilesRef.current.clear();
      }

      setState(nextState);
      setSelectedCourseId(nextState.courses[0]?.id ?? null);
      void savePersistedState(nextState);

      pushToast({
        kind: 'success',
        title: '已切换为正式零记录备考新档',
        detail: preserveConfig
          ? '学习打卡、错题与模考记录已归零，已保留全量题库、闪卡与您的 AI / 同步配置。'
          : '所有记录与配置已恢复为全新正式零记录初始状态。',
      });
    },
    [pushToast]
  );

  const loadDemoProfile = useCallback(() => {
    const current = stateRef.current;
    let savedBackup = false;
    if (current.profileMode === 'formal' && hasMeaningfulUserProgress(current)) {
      savedBackup = savePreSwitchBackup(current);
      if (savedBackup) {
        setHasPreSwitchBackupState(true);
      }
    }

    ambientAudioEngine.stop();
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setLastDiagnosticResult(null);
    setActiveFullMock(null);
    setLastFullMockGradedAnswers({});

    const demo = createInitialSeedWithHonestAi(createDemoStudyState());
    const nextState: StudyAppState = {
      ...demo,
      theme: current.theme,
      render3dEnabled: current.render3dEnabled ?? true,
      greenhouseViewMode: current.greenhouseViewMode ?? '2d',
      aiConfig: { ...current.aiConfig },
      cloudSyncConfig: { ...current.cloudSyncConfig },
      localVaultPath: current.localVaultPath,
      localVaultFiles: current.localVaultFiles,
      localVaultSyncedAt: current.localVaultSyncedAt,
      webhookConfig: {
        ...createDefaultWebhookConfig(),
        enabled: false,
      },
    };

    setState(nextState);
    setSelectedCourseId(nextState.courses[0]?.id ?? null);
    void savePersistedState(nextState);

    pushToast({
      kind: 'info',
      title: '已载入演示体验档案（含模拟数据）',
      detail: savedBackup
        ? '您切换前的正式学习存档已自动本地备份，随时可在顶部横幅或设置中一键恢复。'
        : '仅用于快速预览图表与流程，随时可一键切换回正式零记录新档。',
    });
  }, [pushToast]);

  const restorePreSwitchBackup = useCallback((): boolean => {
    const backup = loadPreSwitchBackup();
    if (!backup) {
      setHasPreSwitchBackupState(false);
      pushToast({
        kind: 'warning',
        title: '未找到可恢复的切换前存档',
        detail: '当前本地没有保存切换前的正式学习快照。',
      });
      return false;
    }

    const current = stateRef.current;
    ambientAudioEngine.stop();
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setLastDiagnosticResult(null);
    setActiveFullMock(null);
    setLastFullMockGradedAnswers({});

    const restored: StudyAppState = {
      ...backup,
      profileMode: 'formal',
      onboardingCompleted: true,
      theme: current.theme,
    };

    setState(restored);
    setSelectedCourseId(restored.courses[0]?.id ?? null);
    void savePersistedState(restored);
    clearPreSwitchBackup();
    setHasPreSwitchBackupState(false);

    pushToast({
      kind: 'success',
      title: '已恢复切换前的正式学习存档',
      detail: `已还原 ${restored.mistakes.length} 道错题、${restored.examReports.length} 份测评报告与您的真实学习进度。`,
    });
    return true;
  }, [pushToast]);

  // ============================================================================
  // Courses & Planner Actions
  // ============================================================================

  const toggleFloatingHud = useCallback(
    async (open?: boolean) => {
      const target = typeof open === 'boolean' ? open : !floatingHudOpen;
      const res = await desktopBridge.toggleFloatingHud(target);
      setFloatingHudOpen(res.open);
    },
    [floatingHudOpen]
  );

  const addCustomCourse = useCallback(
    async (input: CourseImportInput): Promise<CourseImportResult> => {
      setIsGeneratingCourse(true);
      try {
        const result = await decomposeCourseSyllabus(input, stateRef.current.aiConfig);
        const scheduledTasks = scheduleCourseNodes(
          result.course,
          result.nodes,
          stateRef.current.tasks,
          stateRef.current.supervision.dailyBudgetMinutes,
          formatDateKey()
        );

        setState((prev) => ({
          ...prev,
          courses: [...prev.courses, result.course],
          nodes: [...prev.nodes, ...result.nodes],
          questions: [...prev.questions, ...result.questions],
          tasks: [...prev.tasks, ...scheduledTasks],
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution ?? prev.lastAiAttribution,
        }));

        setSelectedCourseId(result.course.id);
        pushToast({
          kind: result.attribution?.fallbackReason ? 'warning' : 'success',
          title: `《${result.course.shortName}》已智能拆解并排期`,
          detail: result.attribution?.isLiveExternal
            ? `由真实 ${result.attribution.model} 拆解：生成 ${result.nodes.length} 个专题、${result.questions.length} 道题并排入 ${scheduledTasks.length} 项任务。`
            : `生成 ${result.nodes.length} 个考研专题、${result.questions.length} 道配套题，并自动排入 ${scheduledTasks.length} 项任务。`,
        });
        return result;
      } finally {
        setIsGeneratingCourse(false);
      }
    },
    [pushToast]
  );

  const updateNodeNotes = useCallback((nodeId: string, notes: string) => {
    setState((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, notes } : n)),
    }));
  }, []);

  const appendNoteToNode = useCallback(
    (nodeId: string, noteBlock: string) => {
      const trimmed = noteBlock.trim();
      if (!trimmed) return;
      const targetNode = stateRef.current.nodes.find((n) => n.id === nodeId);
      setState((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const existing = (n.notes || '').trim();
          const nextNotes = existing ? `${existing}\n\n${trimmed}` : trimmed;
          return { ...n, notes: nextNotes };
        }),
      }));
      pushToast({
        kind: 'success',
        title: '已写入知识点笔记',
        detail: targetNode
          ? `已追加至「${targetNode.title}」个人笔记区并自动本地保存。`
          : '已追加至目标知识点笔记区。',
      });
    },
    [pushToast]
  );

  const updateCourse = useCallback((courseId: string, patch: Partial<Course>) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c)),
    }));
  }, []);

  const deleteCourse = useCallback(
    (courseId: string) => {
      setState((prev) => ({
        ...prev,
        courses: prev.courses.filter((c) => c.id !== courseId),
        nodes: prev.nodes.filter((n) => n.courseId !== courseId),
        tasks: prev.tasks.filter((t) => t.courseId !== courseId),
        questions: prev.questions.filter((q) => q.courseId !== courseId),
        mistakes: prev.mistakes.filter((m) => m.courseId !== courseId),
      }));
      pushToast({
        kind: 'info',
        title: '课程已移除',
        detail: '关联知识点与未完成排期任务已同步清理。',
      });
    },
    [pushToast]
  );

  const generateSchedule = useCallback(
    (horizonDays = 7) => {
      const current = stateRef.current;
      const res = generateDailySchedule(
        current.courses,
        current.nodes,
        current.mistakes,
        current.tasks,
        current.supervision,
        formatDateKey(),
        horizonDays,
        current.studentProfile.studyStage
      );
      setState((prev) => ({ ...prev, tasks: res.tasks }));
      pushToast({
        kind: res.addedCount > 0 ? 'success' : 'info',
        title: 'AI 自动排期已完成',
        detail: res.summary,
      });
      return { addedCount: res.addedCount, summary: res.summary };
    },
    [pushToast]
  );

  const rescheduleOverdue = useCallback(() => {
    const current = stateRef.current;
    const res = rescheduleOverdueTasks(
      current.tasks,
      current.supervision.dailyBudgetMinutes,
      formatDateKey()
    );
    setState((prev) => ({ ...prev, tasks: res.tasks }));
    pushToast({
      kind: res.movedCount > 0 ? 'success' : 'info',
      title: '逾期任务智能重排',
      detail: res.summary,
    });
    return { movedCount: res.movedCount, summary: res.summary };
  }, [pushToast]);

  const addManualTask = useCallback(
    (task: Omit<StudyTask, 'id' | 'status' | 'actualMinutes'>) => {
      const created: StudyTask = {
        ...task,
        id: makeId('task-manual'),
        status: 'pending',
        actualMinutes: 0,
      };
      setState((prev) => ({ ...prev, tasks: [...prev.tasks, created] }));
      pushToast({
        kind: 'success',
        title: '已添加学习任务',
        detail: `${created.title}（${created.plannedMinutes} 分钟）`,
      });
    },
    [pushToast]
  );

  const toggleTaskComplete = useCallback((taskId: string) => {
    const tKey = formatDateKey();
    setState((prev) => {
      const target = prev.tasks.find((t) => t.id === taskId);
      if (!target) return prev;
      const nextDone = target.status !== 'completed';
      const nextTasks = prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: nextDone ? ('completed' as const) : ('pending' as const),
              completedAt: nextDone ? new Date().toISOString() : undefined,
              actualMinutes: nextDone
                ? Math.max(t.actualMinutes, t.plannedMinutes)
                : t.actualMinutes,
            }
          : t
      );
      const completedToday = nextTasks.filter(
        (t) => t.date === tKey && t.status === 'completed'
      ).length;
      const nextStats = upsertDailyStat(
        prev.dailyStats,
        tKey,
        {
          targetMinutes: prev.supervision.dailyBudgetMinutes,
          tasksPlanned: nextTasks.filter((t) => t.date === tKey).length,
        },
        (d) => ({ ...d, tasksCompleted: completedToday })
      );
      const nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
        setTasksDone: completedToday,
      });
      const nextProfile = updateStreakOnActivity(
        prev.studentProfile,
        prev.heatmapHistory,
        nextHeatmap,
        tKey
      );
      return {
        ...prev,
        studentProfile: nextProfile,
        tasks: nextTasks,
        dailyStats: nextStats,
        heatmapHistory: nextHeatmap,
      };
    });
  }, []);

  const skipTask = useCallback((taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId ? { ...t, status: 'skipped' as const } : t
      ),
    }));
  }, []);

  const applyExamRebalance = useCallback(
    (reportId: string): string[] => {
      const current = stateRef.current;
      const report = current.examReports.find((r) => r.id === reportId);
      if (!report) return [];

      const res = rebalanceFromExamReport(
        report,
        current.courses,
        current.nodes,
        current.tasks,
        current.supervision.dailyBudgetMinutes,
        formatDateKey()
      );

      setState((prev) => ({
        ...prev,
        courses: res.courses,
        tasks: res.tasks,
        examReports: prev.examReports.map((r) =>
          r.id === reportId ? { ...r, planAdjustments: res.adjustments } : r
        ),
      }));

      pushToast({
        kind: 'success',
        title: '已根据考情薄弱点重排下阶段计划',
        detail: res.adjustments[0] || '已完成学科权重与薄弱节点定向排期。',
      });
      return res.adjustments;
    },
    [pushToast]
  );

  // ============================================================================
  // Focus, Monitoring, AutoLaunch & Hosts Block Actions
  // ============================================================================

  const startMonitoring = useCallback(async () => {
    const res = await desktopBridge.startMonitoring(stateRef.current.supervision);
    if (res.ok) {
      setIsMonitoring(true);
    } else {
      pushToast({
        kind: 'warning',
        title: '窗口监控未完全授权',
        detail: res.error || '当前处于安全演示监控模式，可使用模拟摸鱼测试闭环。',
      });
    }
  }, [pushToast]);

  const stopMonitoring = useCallback(async () => {
    await desktopBridge.stopMonitoring();
    setIsMonitoring(false);
  }, []);

  const setAutoLaunch = useCallback(
    async (
      enabled: boolean
    ): Promise<{ ok: boolean; enabled: boolean; message?: string }> => {
      const res = await desktopBridge.setAutoLaunch(enabled);
      setState((prev) => ({
        ...prev,
        supervision: {
          ...prev.supervision,
          autoLaunchOnStartup: res.ok ? res.enabled : prev.supervision.autoLaunchOnStartup,
        },
      }));
      const isMac = platformRef.current === 'darwin';
      pushToast({
        kind: res.ok ? 'success' : 'warning',
        title: res.ok
          ? res.enabled
            ? isMac
              ? '已开启 macOS 开机自启'
              : '已开启 Win11 开机自启'
            : '已关闭开机自启'
          : '开机自启设置未生效',
        detail:
          res.message ||
          (res.enabled
            ? isMac
              ? '系统登录 macOS 后将自动启动青禾学律督学守护。'
              : '系统登录 Windows 11 后将自动启动青禾学律督学守护。'
            : '已取消登录自启项。'),
      });
      return res;
    },
    [pushToast]
  );

  const toggleHostsBlock = useCallback(
    async (
      enabled: boolean,
      domains?: string[]
    ): Promise<{ ok: boolean; active: boolean; message?: string }> => {
      const current = stateRef.current;
      const locked = Boolean(
        current.supervision.strictLockDuringFocus &&
          (current.focus.isActive || current.focus.examLockActive)
      );
      if (locked && !enabled && current.hostsBlockActive) {
        pushToast({
          kind: 'warning',
          title: '专注期防放水锁生效中',
          detail: '当前专注任务尚未结束，禁止中途解除娱乐网站 Hosts 屏蔽！',
        });
        return {
          ok: false,
          active: true,
          message: '专注期防放水锁生效中，无法解除 Hosts 屏蔽。',
        };
      }

      const targetDomains = domains ?? current.supervision.blacklistDomains;
      const res = await desktopBridge.toggleHostsBlock(enabled, targetDomains);
      setState((prev) => ({
        ...prev,
        hostsBlockActive: res.active,
        supervision: {
          ...prev.supervision,
          enableHostsBlock: res.ok ? enabled : prev.supervision.enableHostsBlock,
        },
      }));
      pushToast({
        kind: res.ok ? 'success' : 'warning',
        title: res.ok
          ? res.active
            ? '专注期娱乐域名 Hosts 屏蔽已生效'
            : 'Hosts 娱乐域名屏蔽已恢复'
          : 'Hosts 屏蔽需要管理员权限',
        detail:
          res.message ||
          (res.active
            ? `已拦截 ${targetDomains.length} 个娱乐网站，专注结束或退出程序时将自动恢复网络。`
            : '系统 hosts 文件已安全还原。'),
      });
      return res;
    },
    [pushToast]
  );

  const startFocusTask = useCallback(
    (taskId: string) => {
      const current = stateRef.current;
      const task = current.tasks.find((t) => t.id === taskId);
      if (!task) return;
      setIsIdlePaused(false);
      setSystemIdleSeconds(0);

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? { ...t, status: 'in_progress' as const }
            : t.status === 'in_progress'
              ? { ...t, status: 'pending' as const }
              : t
        ),
        focus: {
          ...prev.focus,
          isActive: true,
          isPaused: false,
          taskId: task.id,
          courseId: task.courseId,
          nodeId: task.nodeId,
          taskTitle: task.title,
          targetMinutes: task.plannedMinutes,
          elapsedSeconds: task.actualMinutes * 60,
          startedAt: new Date().toISOString(),
          isDistracted: false,
          distractionStreakSeconds: 0,
        },
      }));

      void startMonitoring();
      if (current.supervision.enableHostsBlock) {
        void desktopBridge
          .toggleHostsBlock(true, current.supervision.blacklistDomains)
          .then((res) => {
            if (res.active) {
              setState((prev) => ({ ...prev, hostsBlockActive: true }));
            }
          })
          .catch(() => undefined);
      }
      pushToast({
        kind: 'info',
        title: '28 考研专注督学已启动',
        detail: `正在专注：${task.title}（${task.plannedMinutes} 分钟${
          current.supervision.strictLockDuringFocus ? ' · 防放水锁已激活' : ''
        }）`,
      });
    },
    [pushToast, startMonitoring]
  );

  const startQuickFocus = useCallback(
    (courseId?: string) => {
      const current = stateRef.current;
      const tKey = formatDateKey();
      const nextTask = current.tasks.find(
        (t) =>
          t.date === tKey &&
          t.status !== 'completed' &&
          t.status !== 'skipped' &&
          (!courseId || t.courseId === courseId)
      );
      if (nextTask) {
        startFocusTask(nextTask.id);
        return;
      }
      const fallbackCourse =
        current.courses.find((c) => c.id === courseId) || current.courses[0];
      const fallbackNode = current.nodes.find((n) => n.courseId === fallbackCourse?.id);
      setIsIdlePaused(false);
      setSystemIdleSeconds(0);
      setState((prev) => ({
        ...prev,
        focus: {
          ...prev.focus,
          isActive: true,
          isPaused: false,
          taskId: null,
          courseId: fallbackCourse?.id || null,
          nodeId: fallbackNode?.id || null,
          taskTitle: fallbackNode
            ? `自由专注：${fallbackNode.title}`
            : '28 考研番茄钟深度学习',
          targetMinutes: prev.supervision.pomodoroMinutes || 45,
          elapsedSeconds: 0,
          startedAt: new Date().toISOString(),
          isDistracted: false,
          distractionStreakSeconds: 0,
        },
      }));
      void startMonitoring();
      if (current.supervision.enableHostsBlock) {
        void desktopBridge
          .toggleHostsBlock(true, current.supervision.blacklistDomains)
          .then((res) => {
            if (res.active) {
              setState((prev) => ({ ...prev, hostsBlockActive: true }));
            }
          })
          .catch(() => undefined);
      }
    },
    [startFocusTask, startMonitoring]
  );

  const pauseFocus = useCallback(() => {
    setState((prev) => ({
      ...prev,
      focus: { ...prev.focus, isPaused: true },
    }));
  }, []);

  const resumeFocus = useCallback(() => {
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setState((prev) => ({
      ...prev,
      focus: { ...prev.focus, isPaused: false },
    }));
  }, []);

  const resumeFromIdlePause = useCallback(() => {
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setState((prev) => {
      if (!prev.focus.isActive || prev.focus.examLockActive) {
        return prev;
      }
      return {
        ...prev,
        focus: { ...prev.focus, isPaused: false },
      };
    });
    pushToast({
      kind: 'success',
      title: '专注计时已恢复',
      detail: '欢迎回到学习状态，继续累计真实专注时长。',
    });
  }, [pushToast]);

  const stopFocus = useCallback(() => {
    const wasHostsActive = stateRef.current.hostsBlockActive;
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setState((prev) => ({
      ...prev,
      hostsBlockActive: false,
      tasks: prev.tasks.map((t) =>
        t.status === 'in_progress' ? { ...t, status: 'pending' as const } : t
      ),
      focus: {
        ...createInitialFocusState(),
        lastActiveWindow: prev.focus.lastActiveWindow,
      },
    }));
    void stopMonitoring();
    if (wasHostsActive) {
      void desktopBridge.toggleHostsBlock(false).catch(() => undefined);
    }
  }, [stopMonitoring]);

  const cancelSimulatedDistraction = useCallback(() => {
    if (simTimerRef.current) {
      clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setIsSimulatingDistraction(false);
    setState((prev) => ({
      ...prev,
      focus: {
        ...prev.focus,
        isDistracted: false,
        distractionStreakSeconds: 0,
        lastActiveWindow: {
          appName: 'QingHe StudyOS',
          windowTitle: '青禾学律 · 已主动回归 28 考研学习状态',
          timestamp: Date.now(),
          classification: 'whitelist',
          matchedRule: 'QingHe StudyOS',
        },
      },
    }));
    pushToast({
      kind: 'success',
      title: '已回归学习窗口',
      detail: '分心计数已清零，保持专注！',
    });
  }, [pushToast]);

  const simulateDistraction = useCallback(
    (appName = 'Steam / Bilibili', windowTitle?: string) => {
      const resolvedTitle =
        windowTitle ??
        (platformRef.current === 'darwin'
          ? 'Steam / 哔哩哔哩 (bilibili.com) - 游戏推荐视频 [macOS 摸鱼演练]'
          : 'Steam / 哔哩哔哩 (bilibili.com) - 游戏推荐视频 [Win11 摸鱼演练]');
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }

      simAppRef.current = { appName, windowTitle: resolvedTitle };
      setIsSimulatingDistraction(true);

      const grace = Math.max(10, stateRef.current.supervision.distractionGraceSeconds);
      const stepSeconds = Math.max(1, Math.ceil(grace / 5));
      let simulatedElapsed = stepSeconds;

      setState((prev) => ({
        ...prev,
        focus: {
          ...prev.focus,
          isDistracted: true,
          distractionStreakSeconds: simulatedElapsed,
          lastActiveWindow: {
            appName,
            windowTitle: resolvedTitle,
            timestamp: Date.now(),
            classification: 'blacklist',
            matchedRule: 'blacklist:demo',
          },
        },
      }));

      pushToast({
        kind: 'warning',
        title: `检测到疑似摸鱼：${appName}`,
        detail: `宽限倒计时中（演练加速 5 秒），到期将触发当前档位处置（${
          stateRef.current.supervision.level === 'exam_lock'
            ? 'Lv.3 随堂考锁屏'
            : stateRef.current.supervision.level === 'focus'
              ? 'Lv.2 专注拦截'
              : 'Lv.1 温和提醒'
        }）。`,
      });

      simTimerRef.current = setInterval(() => {
        simulatedElapsed += stepSeconds;
        const currentGrace = Math.max(
          10,
          stateRef.current.supervision.distractionGraceSeconds
        );
        if (simulatedElapsed >= currentGrace) {
          if (simTimerRef.current) {
            clearInterval(simTimerRef.current);
            simTimerRef.current = null;
          }
          setIsSimulatingDistraction(false);
          handleDistractionThresholdReached(
            simAppRef.current.appName,
            simAppRef.current.windowTitle,
            currentGrace
          );
        } else {
          setState((prev) => ({
            ...prev,
            focus: {
              ...prev.focus,
              isDistracted: true,
              distractionStreakSeconds: simulatedElapsed,
              lastActiveWindow: {
                appName: simAppRef.current.appName,
                windowTitle: simAppRef.current.windowTitle,
                timestamp: Date.now(),
                classification: 'blacklist',
                matchedRule: 'blacklist:demo',
              },
            },
          }));
        }
      }, 1000);
    },
    [handleDistractionThresholdReached, pushToast]
  );

  const simulateBilibiliStudyAllowed = useCallback(() => {
    if (simTimerRef.current) {
      clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setIsSimulatingDistraction(false);

    const simulatedApp = 'Google Chrome';
    const simulatedTitle = 'Bilibili - 武忠祥 28考研数学二高数强化第3讲';
    const simulatedUrl = 'https://www.bilibili.com/video/BV1kaoyanmath2';
    const whitelist =
      Array.isArray(stateRef.current.supervision.studyTitleWhitelist)
        ? stateRef.current.supervision.studyTitleWhitelist
        : DEFAULT_STUDY_TITLE_WHITELIST;
    const titleLower = simulatedTitle.toLowerCase();
    const matchedKeyword = whitelist.find(
      (kw) => kw.trim().length > 0 && titleLower.includes(kw.trim().toLowerCase())
    );

    if (matchedKeyword) {
      const reason = `网课白名单放行（命中「${matchedKeyword}」）`;
      setState((prev) => ({
        ...prev,
        focus: {
          ...prev.focus,
          isDistracted: false,
          distractionStreakSeconds: 0,
          lastActiveWindow: {
            appName: simulatedApp,
            windowTitle: simulatedTitle,
            url: simulatedUrl,
            timestamp: Date.now(),
            classification: 'whitelist',
            matchedRule: `study_title:${matchedKeyword}`,
            matchedStudyKeyword: matchedKeyword,
            reason,
          },
        },
      }));
      pushToast({
        kind: 'success',
        title: reason,
        detail:
          '已识别为 Bilibili 考研高数网课窗口并归类为专注学习；若切回首页推荐或游戏区，仍将按黑名单执行 30s 严管锁屏。',
      });
    } else {
      setState((prev) => ({
        ...prev,
        focus: {
          ...prev.focus,
          isDistracted: true,
          distractionStreakSeconds: 5,
          lastActiveWindow: {
            appName: simulatedApp,
            windowTitle: simulatedTitle,
            url: simulatedUrl,
            timestamp: Date.now(),
            classification: 'blacklist',
            matchedRule: 'domain:bilibili.com',
            reason: '未命中学习标题白名单，按 Bilibili 黑名单判定分心',
          },
        },
      }));
      pushToast({
        kind: 'warning',
        title: '未命中网课标题白名单（已判为分心）',
        detail:
          '当前学习标题白名单中未包含「武忠祥 / 高数 / 数学二」，可在「系统设置」添加讲师或学科关键词后放行。',
      });
    }
  }, [pushToast]);

  // ============================================================================
  // Quiz & Exam Actions
  // ============================================================================

  const startAfterClassQuiz = useCallback(
    (nodeId: string, taskId?: string) => {
      const current = stateRef.current;
      const node = current.nodes.find((n) => n.id === nodeId) || current.nodes[0];
      if (!node) return;
      const session = assembleAfterClassQuiz(
        node,
        current.questions,
        current.supervision.passThreshold,
        taskId
      );
      setState((prev) => ({ ...prev, activeQuiz: session }));
      setExamSubTab('after_class');
      setActiveRoute('exam');
    },
    [setActiveRoute]
  );

  const completeTaskAndStartQuiz = useCallback(
    (taskId?: string) => {
      const current = stateRef.current;
      const targetId = taskId || current.focus.taskId;
      const task = current.tasks.find((t) => t.id === targetId);
      if (task) {
        startAfterClassQuiz(task.nodeId, task.id);
      } else if (current.focus.nodeId) {
        startAfterClassQuiz(current.focus.nodeId);
      } else if (current.nodes[0]) {
        startAfterClassQuiz(current.nodes[0].id);
      }
    },
    [startAfterClassQuiz]
  );

  const startExam = useCallback(
    (
      mode: QuizMode,
      options?: { courseId?: string; nodeId?: string; taskId?: string }
    ) => {
      const current = stateRef.current;
      if (mode === 'lock_penalty') {
        triggerExamLock('主动启动 Lv.3 随堂考锁屏演练：达标即可解锁桌面');
        return;
      }

      let session: QuizSession;
      if (mode === 'after_class') {
        const node =
          current.nodes.find((n) => n.id === options?.nodeId) ||
          current.nodes.find((n) => n.courseId === options?.courseId) ||
          current.nodes[0];
        if (!node) return;
        session = assembleAfterClassQuiz(
          node,
          current.questions,
          current.supervision.passThreshold,
          options?.taskId
        );
        setExamSubTab('after_class');
      } else if (mode === 'weekly') {
        session = assembleWeeklyExam(
          current.nodes,
          current.questions,
          current.mistakes,
          current.supervision.passThreshold,
          10
        );
        setExamSubTab('weekly');
      } else if (mode === 'monthly') {
        session = assembleMonthlyExam(
          current.courses,
          current.nodes,
          current.questions,
          current.mistakes,
          current.supervision.passThreshold,
          12
        );
        setExamSubTab('monthly');
      } else {
        session = assembleMistakeDrillQuiz(
          current.mistakes,
          current.questions,
          current.supervision.passThreshold,
          options?.courseId,
          6
        );
        setExamSubTab('mistakes');
      }

      setState((prev) => ({ ...prev, activeQuiz: session }));
      setActiveRoute('exam');
    },
    [setActiveRoute, triggerExamLock]
  );

  const startMistakeDrill = useCallback(
    (courseId?: string) => {
      startExam('mistake_drill', { courseId });
    },
    [startExam]
  );

  const startMistakeSurgeryQuiz = useCallback(
    (
      reasonTag?: MistakeReasonTag
    ): { launched: boolean; count: number; title?: string } => {
      const current = stateRef.current;
      const assembled = assembleMistakeSurgeryQuestions(
        current.mistakes,
        current.questions,
        reasonTag
      );

      if (assembled.questions.length === 0) {
        const tagLabel = reasonTag
          ? MISTAKE_REASON_META[reasonTag].label
          : '高频病灶';
        pushToast({
          kind: 'warning',
          title: `暂无「${tagLabel}」待清零错题`,
          detail:
            '完成随堂测验、周测或拍录纸质错题后，即可一键生成 15 分钟病灶外科手术卷。',
        });
        return { launched: false, count: 0 };
      }

      const session: QuizSession = {
        id: makeId('quiz-surgery'),
        mode: 'mistake_drill',
        title: assembled.title,
        courseId: assembled.questions[0]?.courseId,
        nodeIds: Array.from(
          new Set(assembled.questions.map((q) => q.nodeId).filter(Boolean))
        ),
        questions: assembled.questions,
        answers: {},
        passThreshold: current.supervision.passThreshold,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        triggerReason:
          assembled.targetTag === 'all'
            ? '错题基因外科手术 · 15 分钟高频病灶清零专练'
            : `错题基因外科手术 · 「${MISTAKE_REASON_META[assembled.targetTag].label}」靶向清零`,
      };

      setState((prev) => ({
        ...prev,
        activeQuiz: session,
      }));
      setExamSubTab('mistakes');
      setActiveRoute('exam');

      pushToast({
        kind: 'success',
        title: `已启动 ${assembled.questions.length} 题病灶外科手术卷`,
        detail: assembled.title,
      });

      return {
        launched: true,
        count: assembled.questions.length,
        title: assembled.title,
      };
    },
    [pushToast, setActiveRoute]
  );

  const ingestPaperMistake = useCallback(
    async (input: PaperMistakeIngestInput): Promise<PaperMistakeIngestResult> => {
      setIsIngestingPaperMistake(true);
      try {
        const current = stateRef.current;
        const course = current.courses.find((c) => c.id === input.courseId);
        const courseName = course?.name || '28 考研错题本';

        const result = await ocrAndIngestPaperMistake(
          input,
          courseName,
          current.nodes,
          current.aiConfig
        );

        const taggedMistake: MistakeItem = {
          ...result.mistake,
          reasonTag:
            result.mistake.reasonTag ??
            inferMistakeReasonTag(
              {
                ...result.mistake,
                userNote: input.userNote,
              },
              result.mainQuestion
            ),
        };
        const enrichedResult: PaperMistakeIngestResult = {
          ...result,
          mistake: taggedMistake,
        };

        const dateKey = formatDateKey();
        setState((prev) => {
          const existingQIds = new Set(prev.questions.map((q) => q.id));
          const newQuestions = [
            enrichedResult.mainQuestion,
            ...enrichedResult.variantQuestions,
          ].filter((q) => !existingQIds.has(q.id));
          return {
            ...prev,
            questions: [...newQuestions, ...prev.questions],
            mistakes: [taggedMistake, ...prev.mistakes],
            heatmapHistory: patchHeatmapDay(prev.heatmapHistory, dateKey, {
              quizzesDone: 1,
            }),
            aiConfig: applyAiAttributionToConfig(
              prev.aiConfig,
              enrichedResult.attribution
            ),
            lastAiAttribution: enrichedResult.attribution,
          };
        });

        // Clear any stale transient toasts so the Paper OCR modal result & CTA stay unobstructed
        setToasts([]);

        return enrichedResult;
      } finally {
        setIsIngestingPaperMistake(false);
      }
    },
    []
  );

  const startVariantQuestionsQuiz = useCallback(
    (questions: Question[], title?: string) => {
      if (!questions || questions.length === 0) {
        pushToast({
          kind: 'warning',
          title: '暂无可练习的变式题',
          detail: '请先拍照或录入一道纸质错题以生成同源变式题。',
        });
        return;
      }

      const current = stateRef.current;
      const session: QuizSession = {
        id: makeId('quiz-variant'),
        mode: 'mistake_drill',
        title: title?.trim() || '纸质错题 · 同源变式题专项巩固',
        courseId: questions[0]?.courseId,
        nodeIds: Array.from(new Set(questions.map((q) => q.nodeId).filter(Boolean))),
        questions,
        answers: {},
        passThreshold: current.supervision.passThreshold,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        triggerReason: '纸质错题 OCR 入库后的同源变式题即时巩固',
      };

      setState((prev) => {
        const existingQIds = new Set(prev.questions.map((q) => q.id));
        const missing = questions.filter((q) => !existingQIds.has(q.id));
        return {
          ...prev,
          questions: missing.length > 0 ? [...missing, ...prev.questions] : prev.questions,
          activeQuiz: session,
        };
      });
      setExamSubTab('mistakes');
      setActiveRoute('exam');

      pushToast({
        kind: 'success',
        title: `已开启 ${questions.length} 道同源变式题巩固`,
        detail: '攻克变式题后系统将同步更新错题复习进度与 FSRS 稳定度。',
      });
    },
    [pushToast, setActiveRoute]
  );

  const importQuestionsBatch = useCallback(
    (
      questions: Question[],
      sourceTag?: string
    ): { added: number; skipped: number } => {
      if (!Array.isArray(questions) || questions.length === 0) {
        pushToast({
          kind: 'warning',
          title: '未检测到可导入的题目',
          detail: '请检查导入文件内容或模板格式后重试。',
        });
        return { added: 0, skipped: 0 };
      }

      const current = stateRef.current;
      const seenIds = new Set(current.questions.map((q) => q.id));
      const seenPrompts = new Set(
        current.questions.map((q) => normalizePromptKey(q.prompt))
      );
      const normalizedTag = sourceTag?.trim() || undefined;
      const nowIso = new Date().toISOString();

      const accepted: Question[] = [];
      let skipped = 0;

      for (const raw of questions) {
        const promptKey = normalizePromptKey(raw.prompt);
        const candidateId = raw.id?.trim() || makeId('q-imp');
        if (!promptKey || seenIds.has(candidateId) || seenPrompts.has(promptKey)) {
          skipped += 1;
          continue;
        }
        seenIds.add(candidateId);
        seenPrompts.add(promptKey);
        accepted.push({
          ...raw,
          id: candidateId,
          source: raw.source ?? 'imported',
          sourceTag: normalizedTag || raw.sourceTag?.trim() || undefined,
          addedByUser: true,
          createdAt: raw.createdAt || nowIso,
        });
      }

      if (accepted.length > 0) {
        const nextState: StudyAppState = {
          ...current,
          questions: [...current.questions, ...accepted],
        };
        setState(nextState);
        void savePersistedState(nextState);

        pushToast({
          kind: 'success',
          title: `已导入 ${accepted.length} 道题目至题库`,
          detail:
            skipped > 0
              ? `自动去重跳过 ${skipped} 道重复题${normalizedTag ? ` · 套卷标签「${normalizedTag}」` : ''}，已本地持久化。`
              : normalizedTag
                ? `已归入套卷标签「${normalizedTag}」，可随时一键按套卷开练。`
                : '新题已持久化保存，可直接用于随堂测、周测与专项练习。',
        });
      } else {
        pushToast({
          kind: 'info',
          title: '未新增题目（均已存在于题库）',
          detail: `本次 ${skipped} 道题目与现有题库重复，已自动跳过。`,
        });
      }

      return { added: accepted.length, skipped };
    },
    [pushToast]
  );

  const startSourceTagQuiz = useCallback(
    (sourceTag: string, title?: string) => {
      const normalizedTag = sourceTag.trim();
      const current = stateRef.current;
      const matching = current.questions.filter(
        (q) => (q.sourceTag || '').trim() === normalizedTag
      );

      if (!normalizedTag || matching.length === 0) {
        pushToast({
          kind: 'warning',
          title: '该套卷标签下暂无可练题目',
          detail: '请先导入或选择包含题目的来源标签。',
        });
        return;
      }

      const selected = matching.slice(0, 20);
      const session: QuizSession = {
        id: makeId('quiz-pack'),
        mode: 'after_class',
        title: title?.trim() || `专项套卷 · ${normalizedTag}`,
        courseId: selected[0]?.courseId,
        nodeIds: Array.from(new Set(selected.map((q) => q.nodeId).filter(Boolean))),
        questions: selected,
        answers: {},
        passThreshold: current.supervision.passThreshold,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        triggerReason: `按来源标签「${normalizedTag}」开启专项套卷练习（共 ${selected.length} 题）`,
      };

      setState((prev) => ({
        ...prev,
        activeQuiz: session,
      }));
      setExamSubTab('after_class');
      setActiveRoute('exam');

      pushToast({
        kind: 'success',
        title: `已开启「${normalizedTag}」套卷练习`,
        detail: `共抽取 ${selected.length} 道题目，交卷后自动计入错题本与 FSRS 复习曲线。`,
      });
    },
    [pushToast, setActiveRoute, setExamSubTab]
  );

  const lookupReadingWord = useCallback(
    async (word: string, contextSentence = ''): Promise<WordLookupResult> => {
      const current = stateRef.current;
      const result = await lookupEnglishWord(
        word,
        contextSentence,
        current.flashcards,
        current.aiConfig
      );

      if (result.attribution?.isLiveExternal) {
        setState((prev) => ({
          ...prev,
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution,
        }));
      }

      return result;
    },
    []
  );

  const saveWordLookupToFlashcards = useCallback(
    (lookup: WordLookupResult): { added: boolean; card: FlashcardItem } => {
      const targetWord = lookup.word.trim();
      const targetLower = targetWord.toLowerCase();
      const existing = stateRef.current.flashcards.find(
        (c) => c.front.trim().toLowerCase() === targetLower
      );
      if (existing) {
        pushToast({
          kind: 'info',
          title: `「${existing.front}」已在英语闪卡库中`,
          detail: '系统将继续按 FSRS 艾宾浩斯节奏为你安排复习。',
        });
        return { added: false, card: existing };
      }

      const nowIso = new Date().toISOString();
      const created: FlashcardItem = {
        id: makeId('fc-reading'),
        deck: 'english_vocab',
        courseId: 'course-eng1',
        front: targetWord,
        phonetic: lookup.phonetic || undefined,
        pos: lookup.pos || undefined,
        back: lookup.meaning,
        secondaryMeaning: lookup.secondaryMeaning || undefined,
        example: lookup.example || undefined,
        exampleZh: lookup.exampleZh || undefined,
        frequency: 4,
        tags: ['阅读划词', '英语一真题'],
        fsrs: {
          stability: 1.0,
          difficultyScore: 5.2,
          nextReviewAt: nowIso,
          reps: 0,
          lapses: 0,
          state: 'new',
        },
      };

      const dateKey = formatDateKey();
      setState((prev) => ({
        ...prev,
        flashcards: [created, ...prev.flashcards],
        heatmapHistory: patchHeatmapDay(prev.heatmapHistory, dateKey, {
          vocabDone: 1,
        }),
      }));

      pushToast({
        kind: 'success',
        title: `已将「${created.front}」加入英语闪卡库`,
        detail: `${created.back.slice(0, 32)}${created.secondaryMeaning ? ` · 熟词僻义：${created.secondaryMeaning}` : ''}`,
      });

      return { added: true, card: created };
    },
    [pushToast]
  );

  const saveDraftAnswer = useCallback(
    (
      questionId: string,
      userAnswer: string | string[],
      imageDataUrl?: string,
      isExamLock = false
    ) => {
      setState((prev) => {
        const target = isExamLock ? prev.examLockQuiz : prev.activeQuiz;
        if (!target) return prev;
        const existing = target.answers[questionId];
        const nextDraft: AnswerRecord = {
          questionId,
          userAnswer,
          imageDataUrl: imageDataUrl !== undefined ? imageDataUrl : existing?.imageDataUrl,
          isCorrect: existing?.isCorrect ?? false,
          score: existing?.score ?? 0,
          aiFeedback: existing?.aiFeedback ?? '',
          answeredAt: new Date().toISOString(),
        };
        const updatedSession: QuizSession = {
          ...target,
          answers: { ...target.answers, [questionId]: nextDraft },
        };
        return isExamLock
          ? { ...prev, examLockQuiz: updatedSession }
          : { ...prev, activeQuiz: updatedSession };
      });
    },
    []
  );

  const submitQuiz = useCallback(
    async (
      answersInput?: QuizSubmissionInput,
      isExamLock = false
    ): Promise<{ session: QuizSession; report: ExamReport | null }> => {
      const current = stateRef.current;
      const targetSession = isExamLock ? current.examLockQuiz : current.activeQuiz;
      if (!targetSession) {
        throw new Error('当前没有进行中的测评会话');
      }

      setIsGrading(true);
      setState((prev) =>
        isExamLock && prev.examLockQuiz
          ? { ...prev, examLockQuiz: { ...prev.examLockQuiz, status: 'grading' } }
          : prev.activeQuiz
            ? { ...prev, activeQuiz: { ...prev.activeQuiz, status: 'grading' } }
            : prev
      );

      try {
        const normalizedInputs: Record<
          string,
          { userAnswer: string | string[]; imageDataUrl?: string }
        > = {};
        for (const question of targetSession.questions) {
          const override = answersInput?.[question.id];
          const draft = targetSession.answers[question.id];
          normalizedInputs[question.id] = {
            userAnswer: override?.userAnswer ?? draft?.userAnswer ?? '',
            imageDataUrl: override?.imageDataUrl ?? draft?.imageDataUrl,
          };
        }

        const gradingSummary = await gradeQuizWithAi(
          targetSession.questions,
          normalizedInputs,
          current.aiConfig,
          targetSession.passThreshold
        );
        const gradedAnswers = gradingSummary.answers;
        const records = Object.values(gradedAnswers);
        const totalQuestions = Math.max(1, targetSession.questions.length);
        const totalScore = gradingSummary.totalScore;
        const correctCount = records.filter((r) => r.isCorrect).length;
        const passed = gradingSummary.passed;
        const submittedAt = new Date().toISOString();
        const durationSeconds = Math.max(
          15,
          Math.round(
            (new Date(submittedAt).getTime() -
              new Date(targetSession.startedAt).getTime()) /
              1000
          )
        );

        let finalAttribution: AiRuntimeAttribution | undefined =
          gradingSummary.attribution;

        const nodeScores = new Map<string, number[]>();
        for (const q of targetSession.questions) {
          const rec = gradedAnswers[q.id];
          if (!rec) continue;
          const arr = nodeScores.get(q.nodeId) ?? [];
          arr.push(rec.score);
          nodeScores.set(q.nodeId, arr);
        }

        const weakNodeIds: string[] = [];
        const updatedNodes = current.nodes.map((node) => {
          const scores = nodeScores.get(node.id);
          if (!scores || scores.length === 0) return node;
          const avg = Math.round(
            scores.reduce((a, b) => a + b, 0) / scores.length
          );
          if (avg < targetSession.passThreshold) {
            weakNodeIds.push(node.id);
          }
          const rating = scoreToFSRSRating(avg);
          return {
            ...node,
            mastery: updateNodeMastery(node.mastery, avg, rating),
            fsrs: updateFSRSState(node.fsrs, rating),
          };
        });

        const nextMistakes = [...current.mistakes];
        for (const q of targetSession.questions) {
          const rec = gradedAnswers[q.id];
          if (!rec) continue;
          const existingIdx = nextMistakes.findIndex((m) => m.questionId === q.id);

          if (!rec.isCorrect) {
            const nextReview = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
            const resolvedTag =
              rec.errorTag || errorReasonToTag(rec.errorReason, q.subjectKind);
            const inferredReason = inferMistakeReasonTag(
              {
                errorTag: resolvedTag,
                aiDiagnosis: rec.aiFeedback,
                wrongAnswer: rec.userAnswer,
                courseId: q.courseId,
              },
              q
            );
            if (existingIdx >= 0) {
              nextMistakes[existingIdx] = {
                ...nextMistakes[existingIdx],
                wrongAnswer: rec.userAnswer,
                errorTag: resolvedTag,
                reasonTag: nextMistakes[existingIdx].reasonTag ?? inferredReason,
                aiDiagnosis: rec.aiFeedback,
                wrongCount: nextMistakes[existingIdx].wrongCount + 1,
                resolved: false,
                lastWrongAt: submittedAt,
                nextReviewAt: nextReview,
              };
            } else {
              nextMistakes.unshift({
                id: makeId('mistake'),
                questionId: q.id,
                courseId: q.courseId,
                nodeId: q.nodeId,
                wrongAnswer: rec.userAnswer,
                errorTag: resolvedTag,
                reasonTag: inferredReason,
                aiDiagnosis: rec.aiFeedback,
                wrongCount: 1,
                resolved: false,
                lastWrongAt: submittedAt,
                nextReviewAt: nextReview,
              });
            }
          } else if (existingIdx >= 0 && rec.score >= 85) {
            nextMistakes[existingIdx] = {
              ...nextMistakes[existingIdx],
              resolved: true,
            };
          }
        }

        let generatedReport: ExamReport | null = null;
        if (!isExamLock) {
          const courseBreakdown: CourseBreakdownItem[] = [];
          const courseGroup = new Map<
            string,
            { total: number; correct: number; scoreSum: number }
          >();
          for (const q of targetSession.questions) {
            const rec = gradedAnswers[q.id];
            const entry = courseGroup.get(q.courseId) ?? {
              total: 0,
              correct: 0,
              scoreSum: 0,
            };
            entry.total += 1;
            if (rec?.isCorrect) entry.correct += 1;
            entry.scoreSum += rec?.score ?? 0;
            courseGroup.set(q.courseId, entry);
          }

          for (const [cId, agg] of courseGroup.entries()) {
            const course = current.courses.find((c) => c.id === cId);
            courseBreakdown.push({
              courseId: cId,
              courseName: course?.shortName || '自选课程',
              score: Math.round(agg.scoreSum / Math.max(1, agg.total)),
              total: agg.total,
              correct: agg.correct,
            });
          }

          const draftReport: Omit<ExamReport, 'aiSummary' | 'planAdjustments'> = {
            id: makeId('report'),
            mode: targetSession.mode,
            title: targetSession.title,
            date: formatDateKey(),
            createdAt: submittedAt,
            totalQuestions,
            correctCount,
            score: totalScore,
            passed,
            passThreshold: targetSession.passThreshold,
            durationSeconds,
            courseBreakdown,
            weakNodeIds: Array.from(new Set(weakNodeIds)),
          };

          const summaryRes = await generateExamSummaryWithAttribution(
            draftReport,
            updatedNodes,
            current.courses,
            current.aiConfig
          );

          if (!finalAttribution?.isLiveExternal && summaryRes.attribution.isLiveExternal) {
            finalAttribution = summaryRes.attribution;
          } else if (
            !finalAttribution?.isLiveExternal &&
            !finalAttribution?.fallbackReason &&
            summaryRes.attribution.fallbackReason
          ) {
            finalAttribution = summaryRes.attribution;
          }

          generatedReport = {
            ...draftReport,
            aiSummary: summaryRes.summary,
            planAdjustments: [],
            attribution: finalAttribution,
          };
        }

        const completedSession: QuizSession = {
          ...targetSession,
          answers: gradedAnswers,
          submittedAt,
          totalScore,
          passed,
          status: 'completed',
          attribution: finalAttribution,
        };

        const tKey = formatDateKey();

        setState((prev) => {
          const nextTasks = targetSession.taskId
            ? prev.tasks.map((t) =>
                t.id === targetSession.taskId
                  ? {
                      ...t,
                      status: passed ? ('completed' as const) : t.status,
                      completedAt: passed ? submittedAt : t.completedAt,
                      quizPassed: passed,
                      quizScore: totalScore,
                      actualMinutes: passed
                        ? Math.max(t.actualMinutes, t.plannedMinutes)
                        : t.actualMinutes,
                    }
                  : t
              )
            : prev.tasks;

          const completedTodayCount = nextTasks.filter(
            (t) => t.date === tKey && t.status === 'completed'
          ).length;

          const nextStats = upsertDailyStat(
            prev.dailyStats,
            tKey,
            {
              targetMinutes: prev.supervision.dailyBudgetMinutes,
              tasksPlanned: nextTasks.filter((t) => t.date === tKey).length,
            },
            (d) => ({
              ...d,
              tasksCompleted: completedTodayCount,
              quizAvgScore:
                d.quizAvgScore !== null
                  ? Math.round((d.quizAvgScore + totalScore) / 2)
                  : totalScore,
              masteryDelta: d.masteryDelta + (passed ? 2 : 0),
            })
          );

          const nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
            quizzesDone: 1,
            setTasksDone: completedTodayCount,
          });
          const nextProfile = updateStreakOnActivity(
            prev.studentProfile,
            prev.heatmapHistory,
            nextHeatmap,
            tKey
          );

          return {
            ...prev,
            studentProfile: nextProfile,
            nodes: updatedNodes,
            mistakes: nextMistakes,
            tasks: nextTasks,
            dailyStats: nextStats,
            heatmapHistory: nextHeatmap,
            dailyContract:
              prev.dailyContract.lastEveningCompletedDate === tKey
                ? prev.dailyContract
                : {
                    ...prev.dailyContract,
                    lastEveningCompletedDate: tKey,
                  },
            examReports: generatedReport
              ? [generatedReport, ...prev.examReports].slice(0, 30)
              : prev.examReports,
            activeQuiz: isExamLock ? prev.activeQuiz : completedSession,
            examLockQuiz: isExamLock ? completedSession : prev.examLockQuiz,
            aiConfig: applyAiAttributionToConfig(prev.aiConfig, finalAttribution),
            lastAiAttribution: finalAttribution ?? prev.lastAiAttribution,
          };
        });

        if (!isExamLock) {
          pushToast({
            kind: passed ? 'success' : 'warning',
            title: passed
              ? `测评达标 · ${totalScore} 分！`
              : `测评完成 · ${totalScore} 分（未达 ${targetSession.passThreshold} 分线）`,
            detail: passed
              ? 'FSRS 记忆稳定度与 28 考研掌握度已自动更新。'
              : '错题已打标归档至错题本，建议一键根据薄弱点重排复习计划。',
          });
        }

        return { session: completedSession, report: generatedReport };
      } finally {
        setIsGrading(false);
      }
    },
    [pushToast]
  );

  const retryExamLockWithVariants = useCallback(async () => {
    const current = stateRef.current;
    const prevLock = current.examLockQuiz;
    const excludeIds = prevLock?.questions.map((q) => q.id) || [];

    const unusedCount = current.questions.filter(
      (q) => !excludeIds.includes(q.id)
    ).length;

    let nextSession: QuizSession;
    if (unusedCount >= (current.focus.examLockQuestionCount || 3)) {
      nextSession = assembleExamLockQuiz(
        current.nodes,
        current.questions,
        current.mistakes,
        current.supervision.passThreshold,
        current.focus.examLockReason || '变式重测解锁验证',
        current.focus.examLockQuestionCount || 3,
        excludeIds
      );
    } else {
      const variants = await generateVariantQuestions(
        prevLock?.questions || current.questions.slice(0, 3),
        current.nodes,
        current.aiConfig
      );
      nextSession = {
        id: makeId('quiz-lock-var'),
        mode: 'lock_penalty',
        title: 'Lv.3 随堂考变式重测解锁 · 28 考研',
        nodeIds: Array.from(new Set(variants.map((v) => v.nodeId))),
        questions: variants,
        answers: {},
        passThreshold: current.supervision.passThreshold,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        triggerReason: current.focus.examLockReason || '变式重测解锁验证',
      };
    }

    setState((prev) => ({
      ...prev,
      examLockQuiz: nextSession,
    }));
  }, []);

  const closeActiveQuiz = useCallback(() => {
    setState((prev) => ({ ...prev, activeQuiz: null }));
  }, []);

  // ============================================================================
  // v2.4.0 Full 3-Hour Kaoyan Mock Exam Actions
  // ============================================================================

  const startFullMockExam = useCallback(
    (subject: FullMockSubject): FullMockExamPaper => {
      const current = stateRef.current;
      const paper = assembleFullMockExam(subject, current.questions, current.nodes);
      setActiveFullMock(paper);
      setLastFullMockGradedAnswers({});
      pushToast({
        kind: 'info',
        title: `已开启 ${paper.examWindowLabel} 全真模拟考场`,
        detail: `${paper.title} · 共 ${paper.questions.length} 题（南大复试线 ${paper.passLine} / 稳进线 ${paper.safeLine}）`,
      });
      return paper;
    },
    [pushToast]
  );

  const closeFullMockExam = useCallback(() => {
    setActiveFullMock(null);
    setLastFullMockGradedAnswers({});
  }, []);

  const submitFullMockExam = useCallback(
    async (
      answersInput: QuizSubmissionInput,
      durationUsedMinutes: number
    ): Promise<FullMockExamReport> => {
      const paper = activeFullMockRef.current;
      if (!paper) {
        throw new Error('当前没有进行中的 3 小时全真模拟考试');
      }

      const current = stateRef.current;
      setIsGrading(true);

      try {
        const normalizedInputs: Record<
          string,
          { userAnswer: string | string[]; imageDataUrl?: string }
        > = {};
        for (const question of paper.questions) {
          const entry = answersInput?.[question.id];
          if (entry && typeof entry === 'object' && 'userAnswer' in entry) {
            normalizedInputs[question.id] = {
              userAnswer: entry.userAnswer ?? '',
              imageDataUrl: entry.imageDataUrl,
            };
          } else {
            normalizedInputs[question.id] = {
              userAnswer: '',
            };
          }
        }

        const passPct = Math.round(
          (paper.passLine / Math.max(1, paper.maxScore)) * 100
        );
        const gradingSummary = await gradeQuizWithAi(
          paper.questions,
          normalizedInputs,
          current.aiConfig,
          passPct
        );
        const gradedAnswers = gradingSummary.answers;
        const finalAttribution = gradingSummary.attribution;
        const submittedAt = new Date().toISOString();

        setLastFullMockGradedAnswers(gradedAnswers);

        const nodeScores = new Map<string, number[]>();
        for (const q of paper.questions) {
          const rec = gradedAnswers[q.id];
          if (!rec) continue;
          const arr = nodeScores.get(q.nodeId) ?? [];
          arr.push(rec.score);
          nodeScores.set(q.nodeId, arr);
        }

        const updatedNodes = current.nodes.map((node) => {
          const scores = nodeScores.get(node.id);
          if (!scores || scores.length === 0) return node;
          const avg = Math.round(
            scores.reduce((a, b) => a + b, 0) / scores.length
          );
          const rating = scoreToFSRSRating(avg);
          return {
            ...node,
            mastery: updateNodeMastery(node.mastery, avg, rating),
            fsrs: updateFSRSState(node.fsrs, rating),
          };
        });

        const nextMistakes = [...current.mistakes];
        for (const q of paper.questions) {
          const rec = gradedAnswers[q.id];
          if (!rec) continue;
          const existingIdx = nextMistakes.findIndex((m) => m.questionId === q.id);

          if (!rec.isCorrect) {
            const nextReview = new Date(
              Date.now() + 24 * 60 * 60 * 1000
            ).toISOString();
            const resolvedTag =
              rec.errorTag || errorReasonToTag(rec.errorReason, q.subjectKind);
            const inferredReason = inferMistakeReasonTag(
              {
                errorTag: resolvedTag,
                aiDiagnosis: rec.aiFeedback,
                wrongAnswer: rec.userAnswer,
                courseId: q.courseId,
              },
              q
            );
            if (existingIdx >= 0) {
              nextMistakes[existingIdx] = {
                ...nextMistakes[existingIdx],
                wrongAnswer: rec.userAnswer,
                errorTag: resolvedTag,
                reasonTag: nextMistakes[existingIdx].reasonTag ?? inferredReason,
                aiDiagnosis: rec.aiFeedback,
                wrongCount: nextMistakes[existingIdx].wrongCount + 1,
                resolved: false,
                lastWrongAt: submittedAt,
                nextReviewAt: nextReview,
              };
            } else {
              nextMistakes.unshift({
                id: makeId('mistake'),
                questionId: q.id,
                courseId: q.courseId,
                nodeId: q.nodeId,
                wrongAnswer: rec.userAnswer,
                errorTag: resolvedTag,
                reasonTag: inferredReason,
                aiDiagnosis: rec.aiFeedback,
                wrongCount: 1,
                resolved: false,
                lastWrongAt: submittedAt,
                nextReviewAt: nextReview,
              });
            }
          } else if (existingIdx >= 0 && rec.score >= 85) {
            nextMistakes[existingIdx] = {
              ...nextMistakes[existingIdx],
              resolved: true,
            };
          }
        }

        const safeDurationMinutes = Math.max(
          1,
          Math.min(paper.durationMinutes, Math.round(durationUsedMinutes || 1))
        );
        const report = buildFullMockExamReport(
          paper,
          gradedAnswers,
          updatedNodes,
          safeDurationMinutes
        );

        const tKey = formatDateKey();
        const scaledPct = Math.round(
          (report.scaledScore / Math.max(1, report.maxScore)) * 100
        );
        const passedNju = report.scaledScore >= report.passLine;

        setState((prev) => {
          const nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
            quizzesDone: 1,
            focusMinutes: safeDurationMinutes,
          });
          const nextStats = upsertDailyStat(
            prev.dailyStats,
            tKey,
            {
              targetMinutes: prev.supervision.dailyBudgetMinutes,
              tasksPlanned: prev.tasks.filter((t) => t.date === tKey).length,
            },
            (d) => ({
              ...d,
              focusMinutes: d.focusMinutes + safeDurationMinutes,
              quizAvgScore:
                d.quizAvgScore !== null
                  ? Math.round((d.quizAvgScore + scaledPct) / 2)
                  : scaledPct,
              masteryDelta: d.masteryDelta + (passedNju ? 3 : 1),
            })
          );
          const nextProfile = updateStreakOnActivity(
            prev.studentProfile,
            prev.heatmapHistory,
            nextHeatmap,
            tKey
          );

          return {
            ...prev,
            studentProfile: nextProfile,
            nodes: updatedNodes,
            mistakes: nextMistakes,
            dailyStats: nextStats,
            heatmapHistory: nextHeatmap,
            fullMockReports: [report, ...prev.fullMockReports].slice(0, 30),
            dailyContract:
              prev.dailyContract.lastEveningCompletedDate === tKey
                ? prev.dailyContract
                : {
                    ...prev.dailyContract,
                    lastEveningCompletedDate: tKey,
                  },
            aiConfig: applyAiAttributionToConfig(prev.aiConfig, finalAttribution),
            lastAiAttribution: finalAttribution ?? prev.lastAiAttribution,
          };
        });

        pushToast({
          kind:
            report.scaledScore >= report.safeLine
              ? 'success'
              : passedNju
                ? 'info'
                : 'warning',
          title: `全真模拟折算得分：${report.scaledScore} / ${report.maxScore}`,
          detail:
            report.scaledScore >= report.safeLine
              ? `已突破南京大学生物学稳进线（${report.safeLine} 分）！错题与热力图已同步归档。`
              : passedNju
                ? `已过南大复试线（${report.passLine} 分），距稳进线（${report.safeLine} 分）差 ${(report.safeLine - report.scaledScore).toFixed(1)} 分。`
                : `距南大复试线（${report.passLine} 分）差 ${(report.passLine - report.scaledScore).toFixed(1)} 分，已生成 Top-3 提分专题与错题记录。`,
        });

        return report;
      } finally {
        setIsGrading(false);
      }
    },
    [pushToast]
  );

  const markMistakeResolved = useCallback((mistakeId: string, resolved = true) => {
    setState((prev) => ({
      ...prev,
      mistakes: prev.mistakes.map((m) =>
        m.id === mistakeId ? { ...m, resolved } : m
      ),
    }));
  }, []);

  const updateMistakeReasonTag = useCallback(
    (mistakeId: string, reasonTag: MistakeReasonTag) => {
      setState((prev) => ({
        ...prev,
        mistakes: prev.mistakes.map((m) =>
          m.id === mistakeId ? { ...m, reasonTag } : m
        ),
      }));
      const meta = MISTAKE_REASON_META[reasonTag];
      pushToast({
        kind: 'info',
        title: `错题基因已归类为「${meta.label}」`,
        detail: meta.prescription,
      });
    },
    [pushToast]
  );

  // ============================================================================
  // Settings (with Anti-Self-Sabotage Lock Guard), AI Config & Persistence Actions
  // ============================================================================

  const updateSettings = useCallback(
    (patch: Partial<SupervisionConfig>) => {
      const current = stateRef.current;
      const locked = Boolean(
        current.supervision.strictLockDuringFocus &&
          (current.focus.isActive || current.focus.examLockActive)
      );

      let blockedAttempt = false;
      const sanitizedPatch: Partial<SupervisionConfig> = { ...patch };

      if (locked) {
        const cur = current.supervision;
        if (
          sanitizedPatch.level &&
          SUPERVISION_RANK[sanitizedPatch.level] < SUPERVISION_RANK[cur.level]
        ) {
          delete sanitizedPatch.level;
          blockedAttempt = true;
        }
        if (
          typeof sanitizedPatch.distractionGraceSeconds === 'number' &&
          sanitizedPatch.distractionGraceSeconds > cur.distractionGraceSeconds
        ) {
          delete sanitizedPatch.distractionGraceSeconds;
          blockedAttempt = true;
        }
        if (sanitizedPatch.strictLockDuringFocus === false) {
          delete sanitizedPatch.strictLockDuringFocus;
          blockedAttempt = true;
        }
        if (
          typeof sanitizedPatch.passThreshold === 'number' &&
          sanitizedPatch.passThreshold < cur.passThreshold
        ) {
          delete sanitizedPatch.passThreshold;
          blockedAttempt = true;
        }
        if (
          typeof sanitizedPatch.emergencyCooldownSeconds === 'number' &&
          sanitizedPatch.emergencyCooldownSeconds < cur.emergencyCooldownSeconds
        ) {
          delete sanitizedPatch.emergencyCooldownSeconds;
          blockedAttempt = true;
        }
        if (sanitizedPatch.enableAutoMinimize === false && cur.enableAutoMinimize) {
          delete sanitizedPatch.enableAutoMinimize;
          blockedAttempt = true;
        }
        if (sanitizedPatch.enableHostsBlock === false && cur.enableHostsBlock) {
          delete sanitizedPatch.enableHostsBlock;
          blockedAttempt = true;
        }
        if (
          sanitizedPatch.multiMonitorLockMask === false &&
          cur.multiMonitorLockMask !== false
        ) {
          delete sanitizedPatch.multiMonitorLockMask;
          blockedAttempt = true;
        }
        if (Array.isArray(sanitizedPatch.blacklistApps)) {
          const nextSet = new Set(sanitizedPatch.blacklistApps);
          const removedAny = cur.blacklistApps.some((app) => !nextSet.has(app));
          if (removedAny) {
            delete sanitizedPatch.blacklistApps;
            blockedAttempt = true;
          }
        }
        if (Array.isArray(sanitizedPatch.blacklistDomains)) {
          const nextSet = new Set(sanitizedPatch.blacklistDomains);
          const removedAny = cur.blacklistDomains.some((dom) => !nextSet.has(dom));
          if (removedAny) {
            delete sanitizedPatch.blacklistDomains;
            blockedAttempt = true;
          }
        }
      }

      if (blockedAttempt) {
        pushToast({
          kind: 'warning',
          title: '专注期防放水锁生效中',
          detail: '完成当前专注任务并退出锁屏后，方可调低督学强度、拉长宽限或删除黑名单项。',
        });
      }

      if (Object.keys(sanitizedPatch).length === 0) {
        return;
      }

      setState((prev) => {
        const nextSupervision: SupervisionConfig = {
          ...prev.supervision,
          ...sanitizedPatch,
        };
        if (isMonitoring) {
          void desktopBridge.startMonitoring(nextSupervision);
        }
        return {
          ...prev,
          supervision: nextSupervision,
        };
      });

      if (!blockedAttempt) {
        pushToast({
          kind: 'success',
          title: '督学配置已保存',
          detail: sanitizedPatch.level
            ? `接管强度已切换为 ${
                sanitizedPatch.level === 'exam_lock'
                  ? 'Lv.3 随堂考解锁'
                  : sanitizedPatch.level === 'focus'
                    ? 'Lv.2 专注拦截'
                    : 'Lv.1 温和提醒'
              }`
            : '新规则已即时生效。',
        });
      }
    },
    [isMonitoring, pushToast]
  );

  const updateAiConfig = useCallback((patch: Partial<AiConfig>) => {
    const { connectionChanged } = mergeAiConfigWithHonestStatus(
      stateRef.current.aiConfig,
      patch
    );
    setState((prev) => ({
      ...prev,
      aiConfig: mergeAiConfigWithHonestStatus(prev.aiConfig, patch).next,
    }));
    if (connectionChanged) {
      setLastDiagnosticResult(null);
    }
  }, []);

  // ============================================================================
  // v2.3.0 Guardian Webhook, Daily Contracts & FSRS Memory Rescue Actions
  // ============================================================================

  const updateWebhookConfig = useCallback((patch: Partial<WebhookConfig>) => {
    setState((prev) => ({
      ...prev,
      webhookConfig: {
        ...prev.webhookConfig,
        ...patch,
      },
    }));
  }, []);

  const sendTestWebhook = useCallback(async (): Promise<WebhookDeliveryLog> => {
    const current = stateRef.current;
    const tKey = formatDateKey();
    const daysLeft = Math.max(
      0,
      daysBetween(tKey, current.studentProfile.examTargetDate || '2027-12-18')
    );
    const rescue = computeMemoryRescueSummary(
      current.nodes,
      current.flashcards,
      current.dailyContract.memoryRescueThreshold
    );

    setIsSendingWebhook(true);
    try {
      const draft = buildTestWebhookPayload(current, {
        daysUntilExam: daysLeft,
        memoryRescueCount: rescue.totalCount,
        lowestRetentionPct: rescue.lowestRetention,
      });
      const log = await deliverWebhook(current.webhookConfig, 'test', draft);
      setState((prev) => ({
        ...prev,
        webhookLogs: [log, ...prev.webhookLogs].slice(0, 50),
      }));
      pushToast({
        kind: log.ok ? 'success' : 'warning',
        title: log.ok ? '远程督学测试战报发送成功' : '测试战报发送未通过',
        detail: log.ok
          ? log.summary
          : log.errorMessage || '请检查 Webhook 链接、机器人关键词/签名配置或网络连接。',
      });
      return log;
    } finally {
      setIsSendingWebhook(false);
    }
  }, [pushToast]);

  const sendDailyWebhookReport = useCallback(async (): Promise<WebhookDeliveryLog> => {
    const current = stateRef.current;
    const tKey = formatDateKey();
    const daysLeft = Math.max(
      0,
      daysBetween(tKey, current.studentProfile.examTargetDate || '2027-12-18')
    );
    const morningTarget = Math.max(1, current.dailyContract.morningVocabTarget || 15);
    const morningDone =
      current.dailyContract.lastMorningCompletedDate === tKey ||
      current.vocabReviewedToday >= morningTarget;
    const eveningDone =
      current.dailyContract.lastEveningCompletedDate === tKey ||
      (current.heatmapHistory[tKey]?.quizzesDone ?? 0) > 0 ||
      current.examReports.some((r) => r.date === tKey);
    const rescue = computeMemoryRescueSummary(
      current.nodes,
      current.flashcards,
      current.dailyContract.memoryRescueThreshold
    );

    setIsSendingWebhook(true);
    try {
      const draft = buildDailyStudyReportPayload(current, {
        todayKey: tKey,
        daysUntilExam: daysLeft,
        morningContractDone: morningDone,
        eveningContractDone: eveningDone,
        memoryRescueCount: rescue.totalCount,
        lowestRetentionPct: rescue.lowestRetention,
      });
      const log = await deliverWebhook(current.webhookConfig, 'daily_report', draft);
      if (log.ok) {
        lastDailyReportDateRef.current = tKey;
      }
      setState((prev) => ({
        ...prev,
        webhookLogs: [log, ...prev.webhookLogs].slice(0, 50),
        dailyContract: log.ok
          ? {
              ...prev.dailyContract,
              lastDailyReportSentDate: tKey,
            }
          : prev.dailyContract,
      }));
      pushToast({
        kind: log.ok ? 'success' : 'warning',
        title: log.ok
          ? `今日学习战报已推送给「${current.webhookConfig.guardianName || '哥哥'}」`
          : '今日学习战报推送失败',
        detail: log.ok
          ? log.summary
          : log.errorMessage || '请检查 Webhook 地址和网络状态后重试。',
      });
      return log;
    } finally {
      setIsSendingWebhook(false);
    }
  }, [pushToast]);

  // ============================================================================
  // v2.4.0 Cross-Device Cloud Sync (WebDAV Jianguoyun / GitHub Private Gist)
  // ============================================================================

  const updateCloudSyncConfig = useCallback((patch: Partial<CloudSyncConfig>) => {
    setState((prev) => ({
      ...prev,
      cloudSyncConfig: {
        ...prev.cloudSyncConfig,
        ...patch,
      },
    }));
  }, []);

  const pushCloudSyncNow = useCallback(async (): Promise<{
    ok: boolean;
    gistId?: string;
    message: string;
  }> => {
    const current = stateRef.current;
    setIsCloudSyncing(true);
    try {
      // Never embed local cloud credentials inside the remote backup JSON snapshot
      const sanitizedForCloud: StudyAppState = {
        ...current,
        cloudSyncConfig: {
          ...current.cloudSyncConfig,
          webdavPassword: '',
          githubToken: '',
        },
      };
      const serialized = exportStateToJson(sanitizedForCloud);
      const res = await pushStateToCloud(current.cloudSyncConfig, serialized);
      const nowIso = new Date().toISOString();

      setState((prev) => ({
        ...prev,
        cloudSyncConfig: {
          ...prev.cloudSyncConfig,
          gistId: res.gistId || prev.cloudSyncConfig.gistId,
          lastSyncAt: nowIso,
          lastSyncDirection: 'push',
          lastSyncStatus: res.ok ? 'ok' : 'error',
          lastSyncMessage: res.message,
        },
      }));

      pushToast({
        kind: res.ok ? 'success' : 'warning',
        title: res.ok ? '云端学习快照上传成功' : '云端上传未成功',
        detail: res.message,
      });
      return res;
    } catch (err) {
      const msg = `云同步上传异常：${err instanceof Error ? err.message : String(err)}`;
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        cloudSyncConfig: {
          ...prev.cloudSyncConfig,
          lastSyncAt: nowIso,
          lastSyncDirection: 'push',
          lastSyncStatus: 'error',
          lastSyncMessage: msg,
        },
      }));
      pushToast({
        kind: 'danger',
        title: '云端上传失败',
        detail: msg,
      });
      return { ok: false, message: msg };
    } finally {
      setIsCloudSyncing(false);
    }
  }, [pushToast]);

  const pullCloudSyncNow = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const current = stateRef.current;
    setIsCloudSyncing(true);
    try {
      const res = await pullStateFromCloud(current.cloudSyncConfig);
      const nowIso = new Date().toISOString();

      if (!res.ok || !res.rawJson) {
        setState((prev) => ({
          ...prev,
          cloudSyncConfig: {
            ...prev.cloudSyncConfig,
            lastSyncAt: nowIso,
            lastSyncDirection: 'pull',
            lastSyncStatus: 'error',
            lastSyncMessage: res.message,
          },
        }));
        pushToast({
          kind: 'warning',
          title: '云端快照拉取失败',
          detail: res.message,
        });
        return { ok: false, message: res.message };
      }

      const parsed = parseImportedStateJson(res.rawJson);
      if (!parsed.ok || !parsed.state) {
        const errMsg = parsed.error || '云端备份 JSON 结构校验未通过，已保留本机数据。';
        setState((prev) => ({
          ...prev,
          cloudSyncConfig: {
            ...prev.cloudSyncConfig,
            lastSyncAt: nowIso,
            lastSyncDirection: 'pull',
            lastSyncStatus: 'error',
            lastSyncMessage: errMsg,
          },
        }));
        pushToast({
          kind: 'danger',
          title: '云端快照解析失败',
          detail: errMsg,
        });
        return { ok: false, message: errMsg };
      }

      const successMsg = `${res.message} 已恢复 ${parsed.state.courses.length} 门课程、${parsed.state.nodes.length} 个知识点与 ${parsed.state.fullMockReports.length} 份全真模考记录。`;
      const restored: StudyAppState = {
        ...parsed.state,
        // Preserve local device's working cloud sync config & credentials
        cloudSyncConfig: {
          ...current.cloudSyncConfig,
          lastSyncAt: nowIso,
          lastSyncDirection: 'pull',
          lastSyncStatus: 'ok',
          lastSyncMessage: successMsg,
        },
      };

      setState(restored);
      setActiveFullMock(null);
      setLastFullMockGradedAnswers({});
      ambientAudioEngine.setVolume(restored.ambientVolume);

      pushToast({
        kind: 'success',
        title: '已从云端恢复学习档案',
        detail: successMsg,
      });
      return { ok: true, message: successMsg };
    } catch (err) {
      const msg = `云同步拉取异常：${err instanceof Error ? err.message : String(err)}`;
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        cloudSyncConfig: {
          ...prev.cloudSyncConfig,
          lastSyncAt: nowIso,
          lastSyncDirection: 'pull',
          lastSyncStatus: 'error',
          lastSyncMessage: msg,
        },
      }));
      pushToast({
        kind: 'danger',
        title: '云端恢复失败',
        detail: msg,
      });
      return { ok: false, message: msg };
    } finally {
      setIsCloudSyncing(false);
    }
  }, [pushToast]);

  const updateDailyContract = useCallback((patch: Partial<DailyContractConfig>) => {
    setState((prev) => {
      const nextTarget =
        typeof patch.morningVocabTarget === 'number' &&
        Number.isFinite(patch.morningVocabTarget)
          ? Math.max(5, Math.min(200, Math.round(patch.morningVocabTarget)))
          : prev.dailyContract.morningVocabTarget;
      const nextThreshold =
        typeof patch.memoryRescueThreshold === 'number' &&
        Number.isFinite(patch.memoryRescueThreshold)
          ? Math.max(40, Math.min(95, Math.round(patch.memoryRescueThreshold)))
          : prev.dailyContract.memoryRescueThreshold;

      return {
        ...prev,
        dailyContract: {
          ...prev.dailyContract,
          ...patch,
          morningVocabTarget: nextTarget,
          memoryRescueThreshold: nextThreshold,
        },
      };
    });
  }, []);

  const startMemoryRescueDrill = useCallback((): {
    launched: 'quiz' | 'flashcards' | 'none';
    count: number;
  } => {
    const current = stateRef.current;
    const thresholdPct = current.dailyContract.memoryRescueThreshold || 70;
    const rescue = computeMemoryRescueSummary(
      current.nodes,
      current.flashcards,
      thresholdPct
    );

    if (rescue.nodes.length > 0) {
      const nodeOrder = new Map(rescue.nodes.map((n, idx) => [n.id, idx]));
      const rescueCourseIds = new Set(rescue.nodes.map((n) => n.courseId));

      const directQuestions = current.questions
        .filter((q) => nodeOrder.has(q.nodeId))
        .sort((a, b) => {
          const idxDiff = (nodeOrder.get(a.nodeId) ?? 99) - (nodeOrder.get(b.nodeId) ?? 99);
          if (idxDiff !== 0) return idxDiff;
          const aObj = a.type === 'single' || a.type === 'multi' ? 0 : 1;
          const bObj = b.type === 'single' || b.type === 'multi' ? 0 : 1;
          return aObj - bObj;
        });

      const selected: Question[] = [];
      const seen = new Set<string>();
      for (const q of directQuestions) {
        if (seen.has(q.id)) continue;
        seen.add(q.id);
        selected.push(q);
        if (selected.length >= 4) break;
      }

      if (selected.length < 3) {
        const courseFallback = current.questions.filter(
          (q) => rescueCourseIds.has(q.courseId) && !seen.has(q.id)
        );
        for (const q of courseFallback) {
          seen.add(q.id);
          selected.push(q);
          if (selected.length >= 3) break;
        }
      }

      if (selected.length > 0) {
        const session: QuizSession = {
          id: makeId('quiz-rescue'),
          mode: 'mistake_drill',
          title: `FSRS 遗忘临界 3 分钟抢救测（${selected.length} 题）`,
          courseId: selected[0]?.courseId,
          nodeIds: Array.from(new Set(selected.map((q) => q.nodeId))),
          questions: selected,
          answers: {},
          passThreshold: current.supervision.passThreshold,
          startedAt: new Date().toISOString(),
          status: 'in_progress',
          triggerReason: `抢救 ${rescue.nodes.length} 个保持率低于 ${thresholdPct}% 的临界遗忘知识点（最低 ${rescue.lowestRetention}%）`,
        };
        setState((prev) => ({
          ...prev,
          activeQuiz: session,
        }));
        setExamSubTab('after_class');
        setActiveRoute('exam');
        pushToast({
          kind: 'warning',
          title: `已启动 FSRS 3 分钟记忆抢救测（${selected.length} 题）`,
          detail:
            rescue.flashcards.length > 0
              ? `锁定 ${rescue.nodes.length} 个临界遗忘知识点（最低 ${rescue.lowestRetention}%），另有 ${rescue.flashcards.length} 张闪卡待抢救。`
              : `锁定 ${rescue.nodes.length} 个保持率低于 ${thresholdPct}% 的核心知识点，完成即可拉回记忆曲线。`,
        });
        return { launched: 'quiz', count: rescue.totalCount };
      }
    }

    if (rescue.flashcards.length > 0) {
      setActiveRoute('flashcards');
      pushToast({
        kind: 'warning',
        title: `已直达 FSRS 闪卡抢救队列（${rescue.flashcards.length} 张）`,
        detail: `最低保持率 ${rescue.lowestRetention}%，立即过一遍这些临界遗忘词卡即可重建稳定度！`,
      });
      return { launched: 'flashcards', count: rescue.flashcards.length };
    }

    pushToast({
      kind: 'success',
      title: 'FSRS 记忆曲线状态健康',
      detail: `当前所有已学知识点与闪卡保持率均 ≥ ${thresholdPct}%，无需紧急抢救。`,
    });
    return { launched: 'none', count: 0 };
  }, [pushToast, setActiveRoute]);

  const sendMemoryRescueNotificationNow = useCallback(async (): Promise<{
    ok: boolean;
    count: number;
    message: string;
  }> => {
    const current = stateRef.current;
    const thresholdPct = current.dailyContract.memoryRescueThreshold || 70;
    const rescue = computeMemoryRescueSummary(
      current.nodes,
      current.flashcards,
      thresholdPct
    );
    const now = new Date();
    const notifiedIso = now.toISOString();

    const payload =
      rescue.totalCount > 0
        ? {
            title: '青禾学律 · FSRS 记忆临界抢救提醒',
            body: `当前有 ${rescue.totalCount} 项已学内容保持率低于 ${thresholdPct}%（${rescue.nodes.length} 个知识点、${rescue.flashcards.length} 张闪卡，最低 ${rescue.lowestRetention}%），建议立即进行 3 分钟抢救！`,
            tag: 'qinghe-memory-rescue',
          }
        : {
            title: '青禾学律 · FSRS 记忆曲线巡检',
            body: `所有已学知识点与闪卡保持率均维持在 ${thresholdPct}% 以上，记忆状态健康，继续保持 28 考研节奏！`,
            tag: 'qinghe-memory-rescue',
          };

    let ok = false;
    try {
      const res = await desktopBridge.showDesktopNotification(payload);
      ok = Boolean(res?.ok);
    } catch {
      ok = false;
    }

    lastMemoryRescueNotifiedMsRef.current = now.getTime();
    setState((prev) => ({
      ...prev,
      dailyContract: {
        ...prev.dailyContract,
        lastMemoryRescueNotifiedAt: notifiedIso,
      },
    }));

    const message = ok
      ? rescue.totalCount > 0
        ? `已推送原生系统提醒：${rescue.totalCount} 项待抢救（最低保持率 ${rescue.lowestRetention}%）。`
        : '已推送原生系统记忆巡检通知：当前记忆曲线健康。'
      : '系统通知通道未授权或当前环境不支持原生弹窗，已在应用内同步提示。';

    pushToast({
      kind: ok ? 'success' : 'info',
      title: ok ? '遗忘抢救桌面提醒已发送' : '遗忘抢救提醒（应用内回退）',
      detail: ok ? payload.body : message,
    });

    return { ok, count: rescue.totalCount, message };
  }, [pushToast]);

  const testAiEngine = useCallback(async (): Promise<AiConnectionTestResult> => {
    const res = await testAiConnection(stateRef.current.aiConfig);
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      aiConfig: {
        ...applyAiAttributionToConfig(prev.aiConfig, res.attribution),
        lastTestedAt: nowIso,
        lastTestMessage: res.message,
      },
      lastAiAttribution: res.attribution ?? prev.lastAiAttribution,
    }));
    pushToast({
      kind: res.ok ? 'success' : 'warning',
      title: res.ok ? 'AI 智能体连通正常' : 'AI 连接测试未通过',
      detail: res.message,
    });
    return res;
  }, [pushToast]);

  const fetchAvailableAiModels = useCallback(async (): Promise<{
    ok: boolean;
    models: DiscoveredModelOption[];
    message: string;
  }> => {
    setIsFetchingModels(true);
    try {
      const res = await fetchAvailableModels(stateRef.current.aiConfig);
      if (res.ok && res.models.length > 0) {
        setState((prev) => ({
          ...prev,
          aiConfig: {
            ...prev.aiConfig,
            discoveredModels: res.models,
          },
        }));
        pushToast({
          kind: 'success',
          title: `已拉取 ${res.models.length} 个最新可用模型`,
          detail: res.message,
        });
      } else {
        pushToast({
          kind: 'warning',
          title: '拉取可用模型未成功',
          detail: res.message,
        });
      }
      return res;
    } finally {
      setIsFetchingModels(false);
    }
  }, [pushToast]);

  const autoProbeAiModel = useCallback(
    async (
      onProgress?: (step: GeminiProbeStepResult, index: number, total: number) => void
    ): Promise<GeminiAutoProbeResult> => {
      const currentAi = stateRef.current.aiConfig;
      if (currentAi.provider !== 'gemini_api') {
        const res: GeminiAutoProbeResult = {
          ok: false,
          discoveredCount: 0,
          tested: [],
          message: '一键自动探通仅适用于 Gemini API 模式。',
        };
        pushToast({
          kind: 'info',
          title: '当前未启用 Gemini API',
          detail: res.message,
        });
        return res;
      }

      setIsProbingModels(true);
      try {
        const result = await probeWorkingGeminiModel(
          currentAi,
          currentAi.discoveredModels,
          onProgress
        );
        const nowIso = new Date().toISOString();

        if (result.ok && result.selectedModel) {
          const hitStep = result.tested.find((s) => s.ok);
          const nextPrimary = result.selectedModel;
          const attribution: AiRuntimeAttribution = {
            engine: 'gemini_api',
            model: nextPrimary,
            isLiveExternal: true,
            latencyMs: hitStep?.latencyMs,
            timestamp: nowIso,
          };

          setState((prev) => {
            const existingFallback = prev.aiConfig.geminiFallbackModel?.trim();
            const nextFallback =
              existingFallback &&
              existingFallback.toLowerCase() !== nextPrimary.toLowerCase()
                ? existingFallback
                : result.fallbackModel || '';
            return {
              ...prev,
              aiConfig: {
                ...prev.aiConfig,
                geminiModel: nextPrimary,
                geminiFallbackModel: nextFallback,
                connectionStatus: 'connected',
                lastVerifiedModel: nextPrimary,
                lastVerifiedAt: nowIso,
                lastTestedAt: nowIso,
                lastTestMessage: result.message,
                lastLatencyMs: hitStep?.latencyMs,
                lastErrorMessage: undefined,
                ...(result.discoveredModels && result.discoveredModels.length > 0
                  ? { discoveredModels: result.discoveredModels }
                  : {}),
              },
              lastAiAttribution: attribution,
            };
          });

          pushToast({
            kind: 'success',
            title: `已自动锁定可用模型：${nextPrimary}`,
            detail: result.message,
          });
        } else {
          setState((prev) => ({
            ...prev,
            aiConfig: {
              ...prev.aiConfig,
              connectionStatus: 'error',
              lastTestedAt: nowIso,
              lastTestMessage: result.message,
              lastErrorMessage: result.message,
              ...(result.discoveredModels && result.discoveredModels.length > 0
                ? { discoveredModels: result.discoveredModels }
                : {}),
            },
          }));

          pushToast({
            kind: 'warning',
            title: '自动探通未命中可用模型',
            detail: result.message,
          });
        }

        return result;
      } finally {
        setIsProbingModels(false);
      }
    },
    [pushToast]
  );

  const runAiDiagnostic = useCallback(
    async (customPrompt?: string): Promise<AiDiagnosticResult> => {
      setIsRunningDiagnostic(true);
      try {
        const result = await runLiveAiDiagnostic(
          stateRef.current.aiConfig,
          customPrompt
        );
        setLastDiagnosticResult(result);
        setState((prev) => ({
          ...prev,
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution,
        }));
        pushToast({
          kind: result.ok ? 'success' : 'danger',
          title: result.ok
            ? result.attribution.isLiveExternal
              ? `真实 ${result.attribution.model} 响应成功`
              : '内置离线引擎自检正常'
            : '实测对话调用失败（未走真实外部 AI）',
          detail: result.ok
            ? `耗时 ${result.attribution.latencyMs ?? 0} ms · HTTP ${result.httpStatus ?? 200}`
            : result.errorMessage || '请检查 API Key、模型 ID 或网络代理配置。',
        });
        return result;
      } finally {
        setIsRunningDiagnostic(false);
      }
    },
    [pushToast]
  );

  // ============================================================================
  // Local Study Folder Vault Actions (Electron Native IPC + Web webkitdirectory)
  // ============================================================================

  const selectAndMountLocalFolder =
    useCallback(async (): Promise<LocalVaultScanResult | null> => {
      if (!desktopBridge.isElectron()) {
        pushToast({
          kind: 'info',
          title: '浏览器模式文件夹挂载',
          detail: '请直接通过页面中的文件夹选择器导入本地学习资料目录。',
        });
        return null;
      }

      const picked = await desktopBridge.selectLocalFolder();
      if (!picked.ok || picked.canceled || !picked.path) {
        if (!picked.canceled && picked.message) {
          pushToast({
            kind: 'warning',
            title: '选择本地文件夹失败',
            detail: picked.message,
          });
        }
        return null;
      }

      setIsScanningVault(true);
      try {
        const scanRes = await desktopBridge.scanLocalFolder(picked.path);
        if (!scanRes.ok) {
          pushToast({
            kind: 'warning',
            title: '扫描本地学习文件夹失败',
            detail: scanRes.message || '请确认目录存在且具有读取权限。',
          });
          return scanRes;
        }

        webVaultFilesRef.current.clear();
        setState((prev) => ({
          ...prev,
          localVaultPath: scanRes.rootPath || picked.path,
          localVaultFiles: scanRes.files,
          localVaultSyncedAt: scanRes.scannedAt,
        }));

        pushToast({
          kind: 'success',
          title: '已挂载本地学习文件夹',
          detail: `${scanRes.rootPath} · 扫描到 ${scanRes.files.length} 份学习资料`,
        });
        return scanRes;
      } finally {
        setIsScanningVault(false);
      }
    }, [pushToast]);

  const mountWebDirectoryFiles = useCallback(
    (folderName: string, filesInput: File[] | FileList): LocalVaultScanResult => {
      const filesArr = Array.from(filesInput || []);
      const ignoredSegments = new Set(['.git', 'node_modules', '__MACOSX']);
      const scannedAt = new Date().toISOString();

      let inferredRoot = folderName?.trim() || '';
      if (!inferredRoot && filesArr.length > 0) {
        const firstRel = (
          (filesArr[0] as File & { webkitRelativePath?: string }).webkitRelativePath || ''
        )
          .replace(/\\/g, '/')
          .replace(/^\/+/, '');
        const firstParts = firstRel.split('/').filter(Boolean);
        if (firstParts.length >= 2) {
          inferredRoot = firstParts[0];
        }
      }
      const rootPath = inferredRoot || '本地学习资料文件夹';

      const nextMap = new Map<string, File>();
      const collected: LocalVaultFile[] = [];

      filesArr.forEach((file, idx) => {
        const rawRel = (
          (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
          file.name ||
          ''
        )
          .replace(/\\/g, '/')
          .replace(/^\/+/, '');
        if (!rawRel) return;

        const segments = rawRel.split('/').filter(Boolean);
        if (segments.length === 0) return;

        const fileName = segments[segments.length - 1];
        if (
          fileName === '.DS_Store' ||
          fileName.startsWith('.') ||
          fileName.startsWith('~$')
        ) {
          return;
        }
        if (
          segments
            .slice(0, -1)
            .some((seg) => ignoredSegments.has(seg) || seg.startsWith('.'))
        ) {
          return;
        }

        const extMatch = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
        const ext = extMatch?.[1] as LocalVaultFileExt | undefined;
        if (!ext || !SUPPORTED_VAULT_EXTS.has(ext)) return;

        const relSegments =
          segments.length >= 2 && segments[0] === rootPath
            ? segments.slice(1)
            : segments;
        const relativePath = relSegments.join('/');
        const folderGroup = relSegments.length >= 2 ? relSegments[0] : '根目录';
        const absolutePath = `web-vault://${rootPath}/${relativePath}`;
        const id = `vault-web-${idx}-${relativePath}`;
        const modifiedMs =
          typeof file.lastModified === 'number' && file.lastModified > 0
            ? file.lastModified
            : Date.now();

        const entry: LocalVaultFile = {
          id,
          name: fileName,
          relativePath,
          absolutePath,
          folderGroup,
          ext,
          sizeBytes: file.size || 0,
          modifiedAt: new Date(modifiedMs).toISOString(),
        };

        nextMap.set(id, file);
        nextMap.set(absolutePath, file);
        collected.push(entry);
      });

      collected.sort((a, b) => {
        if (a.folderGroup !== b.folderGroup) {
          if (a.folderGroup === '根目录') return 1;
          if (b.folderGroup === '根目录') return -1;
          return a.folderGroup.localeCompare(b.folderGroup, 'zh-CN');
        }
        return b.modifiedAt.localeCompare(a.modifiedAt);
      });

      const capped = collected.slice(0, 500);
      webVaultFilesRef.current = nextMap;

      setState((prev) => ({
        ...prev,
        localVaultPath: rootPath,
        localVaultFiles: capped,
        localVaultSyncedAt: scannedAt,
      }));

      const result: LocalVaultScanResult = {
        ok: true,
        rootPath,
        files: capped,
        scannedAt,
        message: `已加载浏览器目录「${rootPath}」，发现 ${capped.length} 份学习资料`,
      };

      pushToast({
        kind: capped.length > 0 ? 'success' : 'info',
        title: `已挂载文件夹「${rootPath}」`,
        detail:
          capped.length > 0
            ? `共扫描到 ${capped.length} 份学习资料（PDF / Markdown / TXT / 图片）。`
            : '目录中未发现 .pdf / .md / .txt / 图片文件。',
      });

      return result;
    },
    [pushToast]
  );

  const rescanLocalFolder =
    useCallback(async (): Promise<LocalVaultScanResult | null> => {
      const currentPath = stateRef.current.localVaultPath;
      if (!currentPath) {
        pushToast({
          kind: 'info',
          title: '尚未挂载本地学习文件夹',
          detail: '请先点击「挂载电脑学习文件夹」选择您的 28 考研资料目录。',
        });
        return null;
      }

      if (!desktopBridge.isElectron()) {
        const memFiles = Array.from(new Set(webVaultFilesRef.current.values()));
        if (memFiles.length > 0) {
          return mountWebDirectoryFiles(currentPath, memFiles);
        }
        pushToast({
          kind: 'info',
          title: '请重新选择文件夹以刷新内容',
          detail: '浏览器安全沙盒无法在后台重新读取硬盘，请点击「更换文件夹」重新选择。',
        });
        return null;
      }

      setIsScanningVault(true);
      try {
        const scanRes = await desktopBridge.scanLocalFolder(currentPath);
        if (!scanRes.ok) {
          pushToast({
            kind: 'warning',
            title: '刷新本地文件夹失败',
            detail: scanRes.message || '目录可能已被移动或移除。',
          });
          return scanRes;
        }
        setState((prev) => ({
          ...prev,
          localVaultFiles: scanRes.files,
          localVaultSyncedAt: scanRes.scannedAt,
        }));
        pushToast({
          kind: 'success',
          title: '本地学习资料库已刷新',
          detail: `当前共索引 ${scanRes.files.length} 份学习文件`,
        });
        return scanRes;
      } finally {
        setIsScanningVault(false);
      }
    }, [mountWebDirectoryFiles, pushToast]);

  const disconnectLocalFolder = useCallback(() => {
    webVaultFilesRef.current.clear();
    setState((prev) => ({
      ...prev,
      localVaultPath: undefined,
      localVaultFiles: undefined,
      localVaultSyncedAt: undefined,
    }));
    pushToast({
      kind: 'info',
      title: '已断开本地文件夹挂载',
      detail: '不会删除电脑上的任何原始文件，可随时重新挂载。',
    });
  }, [pushToast]);

  const readLocalVaultFileContent = useCallback(
    async (
      file: LocalVaultFile
    ): Promise<ParsedDocumentResult | { imageDataUrl: string; fileName: string } | null> => {
      try {
        // 1) Check in-memory Web File map first (when mounted via <input webkitdirectory>)
        const memFile =
          webVaultFilesRef.current.get(file.id) ||
          webVaultFilesRef.current.get(file.absolutePath);
        if (memFile) {
          if (isImageVaultExt(file.ext)) {
            const imageDataUrl = await readBrowserFileAsDataUrl(memFile);
            return { imageDataUrl, fileName: file.name };
          }
          return await parseUploadedDocument(memFile);
        }

        // 2) Electron native disk read via authorized vault IPC
        if (desktopBridge.isElectron()) {
          const readRes = await desktopBridge.readLocalFile(file.absolutePath);
          if (!readRes.ok) {
            pushToast({
              kind: 'warning',
              title: `读取文件「${file.name}」失败`,
              detail: readRes.message || '请确认文件仍在挂载的本地文件夹内。',
            });
            return null;
          }

          const resolvedName = readRes.fileName || file.name;
          const resolvedExt = (readRes.ext || file.ext || '').toLowerCase().replace(/^\./, '');

          if (isImageVaultExt(resolvedExt)) {
            if (!readRes.base64) {
              pushToast({
                kind: 'warning',
                title: `图片「${resolvedName}」内容为空`,
              });
              return null;
            }
            const mime = getMimeTypeForExt(resolvedExt);
            const imageDataUrl = readRes.base64.startsWith('data:')
              ? readRes.base64
              : `data:${mime};base64,${readRes.base64}`;
            return { imageDataUrl, fileName: resolvedName };
          }

          if (resolvedExt === 'pdf') {
            if (readRes.base64) {
              try {
                const bytes = decodeBase64ToBytes(readRes.base64);
                const pdfFile = new File([bytes], resolvedName, {
                  type: 'application/pdf',
                });
                return await parseUploadedDocument(pdfFile);
              } catch (pdfErr) {
                if (typeof readRes.text === 'string' && readRes.text.trim().length > 0) {
                  return {
                    ...parsePlainTextSyllabus(readRes.text, resolvedName),
                    fileType: 'pdf',
                  };
                }
                throw pdfErr;
              }
            }
            if (typeof readRes.text === 'string') {
              return {
                ...parsePlainTextSyllabus(readRes.text, resolvedName),
                fileType: 'pdf',
              };
            }
            return null;
          }

          // Markdown / plain text
          if (typeof readRes.text === 'string') {
            return parsePlainTextSyllabus(readRes.text, resolvedName);
          }
          if (readRes.base64) {
            const bytes = decodeBase64ToBytes(readRes.base64);
            const decodedText = new TextDecoder('utf-8').decode(bytes);
            return parsePlainTextSyllabus(decodedText, resolvedName);
          }
          return null;
        }

        // 3) Web mode after page reload (in-memory File references cleared by browser)
        pushToast({
          kind: 'warning',
          title: '需要重新选择本地文件夹',
          detail: '浏览器刷新后安全沙盒会重置文件句柄，请点击「更换文件夹」重新授权（桌面端永久有效）。',
        });
        return null;
      } catch (err) {
        pushToast({
          kind: 'danger',
          title: `解析「${file.name}」失败`,
          detail: err instanceof Error ? err.message : String(err),
        });
        return null;
      }
    },
    [pushToast]
  );

  const importLocalVaultFileAsCourse = useCallback(
    async (
      file: LocalVaultFile,
      opts?: {
        title?: string;
        courseId?: string;
        parsedDocument?: ParsedDocumentResult;
        selectedChapterIds?: string[];
      }
    ): Promise<CourseImportResult | null> => {
      const rawContent = opts?.parsedDocument ?? (await readLocalVaultFileContent(file));
      if (!rawContent) return null;

      if ('imageDataUrl' in rawContent) {
        pushToast({
          kind: 'info',
          title: '图片暂不支持拆解为大纲课程',
          detail: '手写演草或题图请在「测评中心」作答区或「拍纸质错题入库」上传，由多模态 AI 逐行识图批改。',
        });
        return null;
      }

      const content =
        opts?.selectedChapterIds && opts.selectedChapterIds.length > 0
          ? buildParsedDocFromSelectedChapters(rawContent, opts.selectedChapterIds)
          : rawContent;

      const courseName = opts?.title?.trim() || stripFileExtension(file.name);
      const category = inferCourseCategoryFromText(
        `${file.folderGroup} ${courseName} ${content.extractedText.slice(0, 600)}`
      );

      const targetCourse = opts?.courseId
        ? stateRef.current.courses.find((c) => c.id === opts.courseId)
        : undefined;

      if (targetCourse) {
        setIsGeneratingCourse(true);
        try {
          const decomposed = await decomposeCourseSyllabus(
            {
              courseName: targetCourse.name,
              shortName: targetCourse.shortName,
              category: targetCourse.category,
              examDate: targetCourse.examDate,
              dailyMinutes: targetCourse.dailyMinutes,
              syllabusText: `来自本地资料库《${file.relativePath}》`,
              parsedDocument: content,
            },
            stateRef.current.aiConfig,
            content
          );

          const reboundNodes = decomposed.nodes.map((n) => ({
            ...n,
            courseId: targetCourse.id,
          }));
          const reboundQuestions = decomposed.questions.map((q) => ({
            ...q,
            courseId: targetCourse.id,
          }));
          const scheduledTasks = scheduleCourseNodes(
            targetCourse,
            reboundNodes,
            stateRef.current.tasks,
            stateRef.current.supervision.dailyBudgetMinutes,
            formatDateKey()
          );

          setState((prev) => ({
            ...prev,
            nodes: [...prev.nodes, ...reboundNodes],
            questions: [...prev.questions, ...reboundQuestions],
            tasks: [...prev.tasks, ...scheduledTasks],
            aiConfig: applyAiAttributionToConfig(prev.aiConfig, decomposed.attribution),
            lastAiAttribution: decomposed.attribution ?? prev.lastAiAttribution,
          }));

          setSelectedCourseId(targetCourse.id);
          pushToast({
            kind: decomposed.attribution?.fallbackReason ? 'warning' : 'success',
            title: `已从《${file.name}》扩充「${targetCourse.shortName}」`,
            detail: `新增 ${reboundNodes.length} 个专题节点、${reboundQuestions.length} 道测评题并排入 ${scheduledTasks.length} 项任务。`,
          });

          return {
            ...decomposed,
            course: targetCourse,
            nodes: reboundNodes,
            questions: reboundQuestions,
          };
        } finally {
          setIsGeneratingCourse(false);
        }
      }

      return addCustomCourse({
        courseName,
        category,
        syllabusText: `来自本地学习资料库：${file.relativePath}`,
        parsedDocument: content,
      });
    },
    [addCustomCourse, pushToast, readLocalVaultFileContent]
  );

  const startQuizFromLocalVaultFile = useCallback(
    async (
      file: LocalVaultFile,
      opts?: {
        parsedDocument?: ParsedDocumentResult;
        selectedChapterIds?: string[];
      }
    ): Promise<QuizSession | null> => {
      const rawContent = opts?.parsedDocument ?? (await readLocalVaultFileContent(file));
      if (!rawContent) return null;

      if ('imageDataUrl' in rawContent) {
        pushToast({
          kind: 'info',
          title: '图片文件暂不支持直接自动出卷',
          detail: '请选择 .pdf / .md / .txt 讲义或笔记文件生成随堂测评。',
        });
        return null;
      }

      const content =
        opts?.selectedChapterIds && opts.selectedChapterIds.length > 0
          ? buildParsedDocFromSelectedChapters(rawContent, opts.selectedChapterIds)
          : rawContent;

      setIsGeneratingCourse(true);
      try {
        const current = stateRef.current;
        const cleanTitle = stripFileExtension(file.name);
        const inferredCategory = inferCourseCategoryFromText(
          `${file.folderGroup} ${cleanTitle} ${content.extractedText.slice(0, 600)}`
        );

        const matchedCourse =
          current.courses.find(
            (c) =>
              file.folderGroup.includes(c.shortName) ||
              cleanTitle.includes(c.shortName)
          ) ||
          current.courses.find((c) => c.category === inferredCategory) ||
          current.courses.find((c) => c.id === selectedCourseId) ||
          current.courses[0];

        const courseId = matchedCourse?.id || 'course-custom';
        const courseNodes = current.nodes.filter((n) => n.courseId === courseId);
        const matchedNode =
          courseNodes.find((n) =>
            cleanTitle.includes(n.title.slice(0, 4))
          ) ||
          courseNodes[0] ||
          current.nodes[0];
        const nodeId = matchedNode?.id || 'node-vault';

        const genResult = await generateQuizFromDocumentText(
          content.extractedText,
          cleanTitle,
          courseId,
          nodeId,
          current.aiConfig
        );

        const session: QuizSession = {
          id: makeId('quiz-vault'),
          mode: 'after_class',
          title: `本地讲义随堂考 · ${cleanTitle}`,
          courseId,
          nodeIds: [nodeId],
          questions: genResult.questions,
          answers: {},
          passThreshold: current.supervision.passThreshold,
          startedAt: new Date().toISOString(),
          status: 'in_progress',
          triggerReason: `基于本地文件《${file.relativePath}》智能命制`,
          attribution: genResult.attribution,
        };

        setState((prev) => ({
          ...prev,
          questions: [...genResult.questions, ...prev.questions],
          activeQuiz: session,
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, genResult.attribution),
          lastAiAttribution: genResult.attribution,
        }));

        setExamSubTab('after_class');
        setActiveRoute('exam');
        pushToast({
          kind: genResult.attribution.fallbackReason ? 'warning' : 'success',
          title: `已基于《${file.name}》生成 ${genResult.questions.length} 道随堂考题`,
          detail: genResult.attribution.isLiveExternal
            ? `由真实 ${genResult.attribution.model} 实时命制，已自动跳转测评中心。`
            : genResult.attribution.fallbackReason
              ? `外部 AI 调用失败，已降级内置离线引擎出题：${genResult.attribution.fallbackReason}`
              : '由内置 28 考研出题引擎生成，已自动跳转测评中心。',
        });

        return session;
      } finally {
        setIsGeneratingCourse(false);
      }
    },
    [pushToast, readLocalVaultFileContent, selectedCourseId, setActiveRoute]
  );

  const syncNotesToLocalFolder = useCallback(async (): Promise<{
    ok: boolean;
    savedPath?: string;
    fileName?: string;
    message: string;
  }> => {
    const current = stateRef.current;
    const targetLabel = `${current.studentProfile.examCohort} · ${current.studentProfile.targetUniversity}${current.studentProfile.targetMajor}`;

    if (desktopBridge.isElectron() && current.localVaultPath) {
      const generated = exportNotesMarkdown(
        current.courses,
        current.nodes,
        current.formulas,
        {
          studentName: current.studentProfile.name,
          targetLabel,
          longSentences: current.longSentences,
          essayTemplates: current.essayTemplates,
          triggerDownload: false,
        }
      );

      const writeRes = await desktopBridge.writeLocalMarkdown(
        current.localVaultPath,
        '28考研笔记归档.md',
        generated.markdown
      );

      if (!writeRes.ok) {
        const msg = writeRes.message || '写入本地学习文件夹失败';
        pushToast({
          kind: 'danger',
          title: '同步笔记到本地文件夹失败',
          detail: msg,
        });
        return { ok: false, message: msg };
      }

      const syncedAt = new Date().toISOString();
      const scanRes = await desktopBridge
        .scanLocalFolder(current.localVaultPath)
        .catch(() => null);

      setState((prev) => ({
        ...prev,
        localVaultSyncedAt: syncedAt,
        localVaultFiles: scanRes?.ok ? scanRes.files : prev.localVaultFiles,
      }));

      const msg = `已直接写入 ${writeRes.savedPath || `${current.localVaultPath}/青禾同步笔记/28考研笔记归档.md`}（含 ${generated.nodeCount} 节点 · ${generated.formulaCount} 条公式）`;
      pushToast({
        kind: 'success',
        title: '笔记已同步至本地学习文件夹',
        detail: msg,
      });
      return {
        ok: true,
        savedPath: writeRes.savedPath,
        fileName: '28考研笔记归档.md',
        message: msg,
      };
    }

    // Browser mode fallback: trigger clean Markdown download
    const downloaded = exportNotesMarkdown(
      current.courses,
      current.nodes,
      current.formulas,
      {
        studentName: current.studentProfile.name,
        targetLabel,
        longSentences: current.longSentences,
        essayTemplates: current.essayTemplates,
        triggerDownload: true,
      }
    );
    const syncedAt = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      localVaultSyncedAt: syncedAt,
    }));
    const msg = `浏览器模式已自动下载 ${downloaded.fileName}（含 ${downloaded.nodeCount} 节点 · ${downloaded.formulaCount} 条公式），可放入您的本地学习文件夹。`;
    pushToast({
      kind: 'success',
      title: '已导出 Markdown 笔记归档',
      detail: msg,
    });
    return {
      ok: true,
      fileName: downloaded.fileName,
      message: msg,
    };
  }, [pushToast]);

  const openLocalVaultInExplorer = useCallback(
    async (targetPath?: string): Promise<{ ok: boolean; message?: string }> => {
      const resolved = targetPath || stateRef.current.localVaultPath;
      if (!resolved) {
        return { ok: false, message: '尚未挂载本地学习文件夹' };
      }
      if (!desktopBridge.isElectron()) {
        const msg =
          '浏览器沙盒不支持直接唤起系统资源管理器，请使用 Windows / macOS 桌面客户端。';
        pushToast({
          kind: 'info',
          title: '仅桌面客户端支持打开本地目录',
          detail: msg,
        });
        return { ok: false, message: msg };
      }
      const res = await desktopBridge.openPathInExplorer(resolved);
      if (!res.ok) {
        pushToast({
          kind: 'warning',
          title: '打开文件夹失败',
          detail: res.message || '目标路径不存在或无访问权限。',
        });
      }
      return res;
    },
    [pushToast]
  );

  const exportStateJson = useCallback(() => {
    return exportStateToJson(stateRef.current);
  }, []);

  const importStateJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string } => {
      const parsed = parseImportedStateJson(rawJson);
      if (!parsed.ok || !parsed.state) {
        pushToast({
          kind: 'danger',
          title: '导入数据失败',
          detail: parsed.error || '文件格式不正确',
        });
        return { ok: false, error: parsed.error };
      }
      setState(parsed.state);
      pushToast({
        kind: 'success',
        title: '学习档案已成功导入',
        detail: `已恢复 ${parsed.state.courses.length} 门课程与 ${parsed.state.nodes.length} 个知识点。`,
      });
      return { ok: true };
    },
    [pushToast]
  );

  const listRollingBackups = useCallback(async (): Promise<StateBackupSnapshotInfo[]> => {
    try {
      const list = await desktopBridge.listStateBackups();
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }, []);

  const restoreRollingBackup = useCallback(
    async (fileName: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await desktopBridge.restoreStateBackup(fileName);
        if (!res.ok || !res.state) {
          const errMsg = res.error || '未能读取指定的本地历史快照。';
          pushToast({
            kind: 'warning',
            title: '历史快照恢复失败',
            detail: errMsg,
          });
          return { ok: false, message: errMsg };
        }

        const hydrated = migrateAndHydrateState(res.state);
        if (!hydrated) {
          const errMsg = '快照文件结构校验未通过，已保留当前学习状态。';
          pushToast({
            kind: 'danger',
            title: '历史快照校验失败',
            detail: errMsg,
          });
          return { ok: false, message: errMsg };
        }

        ambientAudioEngine.stop();
        setIsIdlePaused(false);
        setSystemIdleSeconds(0);
        setLastDiagnosticResult(null);
        setActiveFullMock(null);
        setLastFullMockGradedAnswers({});

        setState(hydrated);
        setSelectedCourseId(hydrated.courses[0]?.id ?? null);
        ambientAudioEngine.setVolume(hydrated.ambientVolume);
        await savePersistedState(hydrated);

        const successMsg = `已恢复快照 ${fileName}（${hydrated.courses.length} 门课程 · ${hydrated.mistakes.length} 道错题 · ${hydrated.questions.length} 道题库）`;
        pushToast({
          kind: 'success',
          title: '已从 7 天时间机器恢复存档',
          detail: successMsg,
        });
        return { ok: true, message: successMsg };
      } catch (err) {
        const msg = `恢复快照异常：${err instanceof Error ? err.message : String(err)}`;
        pushToast({
          kind: 'danger',
          title: '历史快照恢复异常',
          detail: msg,
        });
        return { ok: false, message: msg };
      }
    },
    [pushToast]
  );

  // ============================================================================
  // Theme, Dashboard Mode, Ambient Audio, Flashcards, Feynman Tutor & Export Actions
  // ============================================================================

  const setDashboardMode = useCallback((mode: DashboardMode) => {
    setState((prev) =>
      prev.dashboardMode === mode ? prev : { ...prev, dashboardMode: mode }
    );
  }, []);

  const setBotanicalSpecies = useCallback((species: BotanicalSpecies) => {
    setState((prev) =>
      prev.botanicalSpecies === species
        ? prev
        : { ...prev, botanicalSpecies: species }
    );
  }, []);

  const setRender3dEnabled = useCallback((enabled: boolean) => {
    setState((prev) =>
      (prev.render3dEnabled ?? true) === enabled
        ? prev
        : { ...prev, render3dEnabled: enabled }
    );
  }, []);

  const setGreenhouseViewMode = useCallback((mode: GreenhouseViewMode) => {
    setState((prev) =>
      (prev.greenhouseViewMode ?? '2d') === mode
        ? prev
        : { ...prev, greenhouseViewMode: mode }
    );
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setState((prev) => (prev.theme === mode ? prev : { ...prev, theme: mode }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const setAmbientSound = useCallback((type: AmbientSoundType) => {
    const vol = stateRef.current.ambientVolume;
    if (type === 'off') {
      ambientAudioEngine.stop();
    } else {
      ambientAudioEngine.play(type, vol);
    }
    setState((prev) => ({
      ...prev,
      ambientSound: type,
    }));
  }, []);

  const setAmbientVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.45));
    ambientAudioEngine.setVolume(clamped);
    setState((prev) => ({
      ...prev,
      ambientVolume: clamped,
    }));
  }, []);

  const reviewFlashcardCard = useCallback(
    (cardId: string, rating: FSRSRating): FlashcardItem | null => {
      const current = stateRef.current;
      const target = current.flashcards.find((c) => c.id === cardId);
      if (!target) return null;
      const updatedCard = reviewFlashcard(target, rating);
      const tKey = formatDateKey();
      const morningTarget = Math.max(1, current.dailyContract.morningVocabTarget || 15);
      const nextVocabCount = current.vocabReviewedToday + 1;
      const justCompletedMorning =
        current.dailyContract.lastMorningCompletedDate !== tKey &&
        nextVocabCount >= morningTarget;

      setState((prev) => {
        const updatedCount = prev.vocabReviewedToday + 1;
        const reachedMorning =
          updatedCount >= Math.max(1, prev.dailyContract.morningVocabTarget || 15);
        const nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
          vocabDone: 1,
        });
        const nextProfile = updateStreakOnActivity(
          prev.studentProfile,
          prev.heatmapHistory,
          nextHeatmap,
          tKey
        );
        return {
          ...prev,
          studentProfile: nextProfile,
          flashcards: prev.flashcards.map((c) => (c.id === cardId ? updatedCard : c)),
          vocabReviewedToday: updatedCount,
          heatmapHistory: nextHeatmap,
          dailyContract:
            reachedMorning && prev.dailyContract.lastMorningCompletedDate !== tKey
              ? {
                  ...prev.dailyContract,
                  lastMorningCompletedDate: tKey,
                }
              : prev.dailyContract,
        };
      });

      if (justCompletedMorning && current.dailyContract.enableMorningVocab) {
        pushToast({
          kind: 'success',
          title: '早读背词契约已达成！',
          detail: `今日已完成 ${nextVocabCount} 张 FSRS 闪卡复习（目标 ${morningTarget} 词），状态已点亮。`,
        });
      }

      return updatedCard;
    },
    [pushToast]
  );

  const addCustomFlashcard = useCallback(
    (
      cardInput: Omit<FlashcardItem, 'id' | 'fsrs'> & { id?: string; fsrs?: FSRSState }
    ): FlashcardItem => {
      const nowIso = new Date().toISOString();
      const created: FlashcardItem = {
        ...cardInput,
        id: cardInput.id || makeId('fc-custom'),
        deck: cardInput.deck || 'custom',
        courseId: cardInput.courseId || 'course-math2',
        tags: cardInput.tags && cardInput.tags.length > 0 ? cardInput.tags : ['自建闪卡'],
        fsrs: cardInput.fsrs || {
          stability: 1.0,
          difficultyScore: 5.5,
          nextReviewAt: nowIso,
          reps: 0,
          lapses: 0,
          state: 'new',
        },
      };

      setState((prev) => ({
        ...prev,
        flashcards: [created, ...prev.flashcards],
      }));

      pushToast({
        kind: 'success',
        title: '已添加自定义闪卡',
        detail: `「${created.front.slice(0, 28)}」已加入 FSRS 记忆队列。`,
      });
      return created;
    },
    [pushToast]
  );

  const importFlashcardsBatch = useCallback(
    (items: VocabImportPreviewItem[]): { added: number; skipped: number } => {
      if (!Array.isArray(items) || items.length === 0) {
        pushToast({
          kind: 'warning',
          title: '未检测到可导入的词卡',
          detail: '请检查导入文件格式或模板内容后重试。',
        });
        return { added: 0, skipped: 0 };
      }

      const normalizeFront = (raw: string) =>
        raw.trim().toLowerCase().replace(/\s+/g, ' ');

      const current = stateRef.current;
      const seenFronts = new Set<string>(
        current.flashcards.map((c) => normalizeFront(c.front))
      );
      const nowIso = new Date().toISOString();
      const toAdd: FlashcardItem[] = [];
      let skipped = 0;

      const deckToCourseId = (deck: FlashcardDeckKind): string => {
        if (deck === 'english_vocab') return 'course-eng1';
        if (deck === 'math_formula') return 'course-math2';
        if (deck === 'bio_term') return 'course-nju-bio';
        return current.courses[0]?.id || 'course-eng1';
      };

      const validDecks = new Set<FlashcardDeckKind>([
        'english_vocab',
        'math_formula',
        'bio_term',
        'custom',
      ]);

      items.forEach((item, idx) => {
        const front = (item.front || '').trim();
        const back = (item.back || '').trim();
        if (!front || !back) {
          skipped += 1;
          return;
        }
        const key = normalizeFront(front);
        if (seenFronts.has(key)) {
          skipped += 1;
          return;
        }
        seenFronts.add(key);

        const deck: FlashcardDeckKind = validDecks.has(item.deck)
          ? item.deck
          : 'custom';
        const cleanLatex = stripOuterLatexDelimiters(item.latex);

        toAdd.push({
          id: `${makeId('fc-imp')}-${idx}`,
          deck,
          courseId: deckToCourseId(deck),
          front,
          phonetic: item.phonetic?.trim() || undefined,
          back,
          secondaryMeaning: item.secondaryMeaning?.trim() || undefined,
          example: item.example?.trim() || undefined,
          latex: cleanLatex,
          tags: ['批量导入'],
          fsrs: {
            stability: 1.0,
            difficultyScore: 5.5,
            nextReviewAt: nowIso,
            reps: 0,
            lapses: 0,
            state: 'new',
          },
        });
      });

      if (toAdd.length > 0) {
        setState((prev) => ({
          ...prev,
          flashcards: [...toAdd, ...prev.flashcards],
        }));
      }

      if (toAdd.length > 0) {
        pushToast({
          kind: 'success',
          title: `已批量导入 ${toAdd.length} 张 FSRS 闪卡`,
          detail:
            skipped > 0
              ? `已自动跳过 ${skipped} 张重复或空白词卡，新卡均按全新状态排入记忆队列。`
              : '新卡均按全新 FSRS 状态排入记忆队列，可直接开始翻卡或拼写默写。',
        });
      } else {
        pushToast({
          kind: 'info',
          title: '全部词卡已存在于闪卡库中',
          detail: `本次共自动跳过 ${skipped} 条重复项。`,
        });
      }

      return { added: toAdd.length, skipped };
    },
    [pushToast]
  );

  const saveAiSnippetToFlashcard = useCallback(
    (input: {
      courseId: string;
      nodeId?: string;
      front: string;
      back: string;
      latex?: string;
      deck?: FlashcardItem['deck'];
    }): FlashcardItem => {
      const current = stateRef.current;
      const linkedNode = input.nodeId
        ? current.nodes.find((n) => n.id === input.nodeId)
        : undefined;
      const inferredDeck: FlashcardDeckKind =
        input.deck ||
        (input.courseId === 'course-math2'
          ? 'math_formula'
          : input.courseId === 'course-eng1'
            ? 'english_vocab'
            : input.courseId === 'course-nju-bio'
              ? 'bio_term'
              : 'custom');

      const cleanFront =
        input.front.trim() || linkedNode?.title || '费曼苏格拉底提炼卡';
      const cleanBack = input.back.trim();
      const cleanLatex = stripOuterLatexDelimiters(input.latex);
      const nowIso = new Date().toISOString();

      const created: FlashcardItem = {
        id: makeId('fc-feynman'),
        deck: inferredDeck,
        courseId: input.courseId || linkedNode?.courseId || 'course-math2',
        front: cleanFront,
        back: cleanBack,
        ...(cleanLatex ? { latex: cleanLatex } : {}),
        tags: linkedNode
          ? ['费曼提炼', linkedNode.chapter, linkedNode.title].slice(0, 3)
          : ['费曼提炼', 'AI 闪卡'],
        fsrs: {
          stability: 1.0,
          difficultyScore: 5.2,
          nextReviewAt: nowIso,
          reps: 0,
          lapses: 0,
          state: 'new',
        },
      };

      setState((prev) => ({
        ...prev,
        flashcards: [created, ...prev.flashcards],
      }));

      pushToast({
        kind: 'success',
        title: '已转为 FSRS 闪卡',
        detail: `「${cleanFront.slice(0, 26)}${cleanFront.length > 26 ? '…' : ''}」已加入 FSRS 间隔复习队列。`,
      });
      return created;
    },
    [pushToast]
  );

  const setDailyVocabGoal = useCallback(
    (goal: number) => {
      const normalized = Math.max(5, Math.min(200, Math.round(goal || 30)));
      setState((prev) => ({
        ...prev,
        dailyVocabGoal: normalized,
      }));
      pushToast({
        kind: 'info',
        title: `每日闪卡目标已更新为 ${normalized} 张`,
      });
    },
    [pushToast]
  );

  const feynmanChat = useCallback(
    async (
      nodeId: string,
      history: FeynmanTurn[],
      studentInput: string,
      callbacks?: AiStreamCallbacks,
      options?: { ragContext?: string }
    ): Promise<FeynmanFollowUpResult> => {
      const current = stateRef.current;
      const node = current.nodes.find((n) => n.id === nodeId);
      if (!node) {
        return {
          teacherReply: '未找到对应知识点节点，请先在课程树中选择一个 28 考研专题。',
          probingQuestion: '',
          understandingScore: 0,
          masterTip: '请在课程目录中点选目标知识点后再启动费曼对练。',
          isComplete: true,
        };
      }

      const nodeForPrompt: KnowledgeNode = options?.ragContext?.trim()
        ? {
            ...node,
            summary: `${node.summary}\n\n${options.ragContext.trim()}`,
          }
        : node;

      const result = await generateFeynmanFollowUp(
        nodeForPrompt,
        history,
        studentInput,
        current.aiConfig,
        callbacks
      );

      if (result.isComplete) {
        const rating = scoreToFSRSRating(result.understandingScore);
        const tKey = formatDateKey();
        setState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  mastery: updateNodeMastery(n.mastery, result.understandingScore, rating),
                  fsrs: updateFSRSState(n.fsrs, rating),
                }
              : n
          ),
          heatmapHistory: patchHeatmapDay(prev.heatmapHistory, tKey, { quizzesDone: 1 }),
          dailyContract:
            prev.dailyContract.lastEveningCompletedDate === tKey
              ? prev.dailyContract
              : {
                  ...prev.dailyContract,
                  lastEveningCompletedDate: tKey,
                },
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution ?? prev.lastAiAttribution,
        }));

        pushToast({
          kind: result.understandingScore >= 80 ? 'success' : 'info',
          title: `费曼验真完成 · ${result.understandingScore} 分`,
          detail: `「${node.title}」的掌握度与 FSRS 间隔复习周期已自动更新。`,
        });
      } else if (result.attribution) {
        setState((prev) => ({
          ...prev,
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution ?? prev.lastAiAttribution,
        }));
      }

      return result;
    },
    [pushToast]
  );

  const feynmanFollowUpStream = useCallback(
    async (
      nodeId: string,
      history: FeynmanTurn[],
      userQuestion: string,
      callbacks?: AiStreamCallbacks,
      options?: { ragContext?: string }
    ): Promise<{ reply: string; attribution: AiRuntimeAttribution }> => {
      const current = stateRef.current;
      const node = current.nodes.find((n) => n.id === nodeId) || current.nodes[0];
      if (!node) {
        return {
          reply: '未找到对应知识点节点，请先在课程目录中选中目标专题后再发起追问。',
          attribution: {
            engine: 'builtin',
            model: '青禾内置 28 考研引擎',
            isLiveExternal: false,
            latencyMs: 2,
            timestamp: new Date().toISOString(),
          },
        };
      }

      const nodeForPrompt: KnowledgeNode = options?.ragContext?.trim()
        ? {
            ...node,
            summary: `${node.summary}\n\n${options.ragContext.trim()}`,
          }
        : node;

      const result = await askFeynmanFollowUpStream(
        nodeForPrompt,
        history,
        userQuestion,
        current.aiConfig,
        callbacks
      );

      setState((prev) => ({
        ...prev,
        aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
        lastAiAttribution: result.attribution,
      }));

      return result;
    },
    []
  );

  const exportMistakePaper = useCallback(
    (includeAnswers = true): MistakePaperExportResult => {
      const current = stateRef.current;
      const result = exportMistakePaperHtml(
        current.mistakes,
        current.questions,
        current.courses,
        current.studentProfile.name,
        { includeAnswers, triggerDownload: true }
      );
      pushToast({
        kind: 'success',
        title: `已导出 A4 错题重测卷（${result.questionCount} 题）`,
        detail: `${result.fileName}（打开即可直接打印或另存为 PDF）`,
      });
      return result;
    },
    [pushToast]
  );

  const exportMarkdownNotes = useCallback((): NotesMarkdownExportResult => {
    const current = stateRef.current;
    const result = exportNotesMarkdown(
      current.courses,
      current.nodes,
      current.formulas,
      {
        studentName: current.studentProfile.name,
        targetLabel: `${current.studentProfile.examCohort} · ${current.studentProfile.targetUniversity}${current.studentProfile.targetMajor}`,
        longSentences: current.longSentences,
        essayTemplates: current.essayTemplates,
        triggerDownload: true,
      }
    );
    pushToast({
      kind: 'success',
      title: 'Obsidian 笔记归档已导出',
      detail: `${result.fileName}（含 ${result.nodeCount} 节点 · ${result.formulaCount} 条公式）`,
    });
    return result;
  }, [pushToast]);

  const exportPreExamBooklet = useCallback(() => {
    const current = stateRef.current;
    downloadPreExamFoldBooklet(current);
    const hasMistakes = current.mistakes.some((m) =>
      current.questions.some((q) => q.id === m.questionId)
    );
    pushToast({
      kind: 'success',
      title: hasMistakes
        ? '已导出考前 A4 折叠错题小册'
        : '已导出考前 A4 折叠公式速查小册',
      detail: hasMistakes
        ? '已按未清零与 FSRS 最低保持率精选 Top-30 高危错题，打印后沿中线虚线对折即可盲测。'
        : '当前错题本为空，已自动汇总高频公式与核心考点，打印后沿中线虚线对折即可随身盲测。',
    });
  }, [pushToast]);

  const rebuildLocalRagIndex = useCallback(async (): Promise<RagIndexStats> => {
    setIsIndexingRag(true);
    try {
      const current = stateRef.current;
      const sources: RagBuildSourceItem[] = [];
      let vaultDocsIndexed = 0;

      const textVaultFiles = (current.localVaultFiles || [])
        .filter((f) => !isImageVaultExt(f.ext))
        .slice(0, 60);

      for (const file of textVaultFiles) {
        try {
          const parsed = await readLocalVaultFileContent(file);
          if (
            parsed &&
            'extractedText' in parsed &&
            typeof parsed.extractedText === 'string' &&
            parsed.extractedText.trim().length > 0
          ) {
            sources.push({
              fileName: file.name,
              relativePath: file.relativePath || file.name,
              text: parsed.extractedText,
              updatedAt: file.modifiedAt || new Date().toISOString(),
            });
            vaultDocsIndexed += 1;
          }
        } catch {
          // Skip unreadable files during batch local RAG indexing
        }
      }

      const curriculumSources = buildCurriculumRagSources(
        current.courses,
        current.nodes
      );
      sources.push(...curriculumSources);

      const nextIndex = buildLocalRagIndex(sources);
      ragIndexRef.current = nextIndex;
      saveLocalRagIndex(nextIndex);
      const nextStats = getRagIndexStats(nextIndex);
      setRagStats(nextStats);

      pushToast({
        kind: 'success',
        title: '离线 RAG 讲义索引已更新',
        detail: `已收录 ${nextStats.totalFiles} 份文档（含 ${vaultDocsIndexed} 份本地讲义与课程笔记）· 共 ${nextStats.totalChunks} 个 BM25 切片。`,
      });
      return nextStats;
    } finally {
      setIsIndexingRag(false);
    }
  }, [pushToast, readLocalVaultFileContent]);

  const searchLocalRag = useCallback(
    (query: string, limit = 6): RagSearchHit[] => {
      return searchLocalRagIndex(ragIndexRef.current, query, limit);
    },
    []
  );

  const installArsenalPack = useCallback(
    async (
      packId: ArsenalPackId,
      options?: { listNumbers?: number[] }
    ): Promise<{
      addedQuestions: number;
      addedFlashcards: number;
      message: string;
    }> => {
      const loaded = await loadArsenalPack(packId, options);
      const current = stateRef.current;

      const markInstalled = (prevPacks?: string[]): string[] => {
        const set = new Set(Array.isArray(prevPacks) ? prevPacks : []);
        set.add(packId);
        return Array.from(set);
      };

      switch (loaded.packId) {
        case 'eng1_vocab_1200': {
          const newCards = hydrateArsenalFlashcards(
            loaded.flashcards,
            current.flashcards
          );
          setState((prev) => ({
            ...prev,
            flashcards:
              newCards.length > 0
                ? [...prev.flashcards, ...newCards]
                : prev.flashcards,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const listLabel =
            loaded.selectedLists.length === loaded.listCount
              ? '全部 30 个 List'
              : `${loaded.selectedLists.length} 个所选 List`;
          const message =
            newCards.length > 0
              ? `已按需装入 ${listLabel} 共新增 ${newCards.length} 张英语一核心词闪卡（已自动去重）。`
              : `${listLabel} 词汇均已在你的英语一词库中，无需重复装入。`;
          pushToast({
            kind: 'success',
            title: '英语一 1,200 词库装入完成',
            detail: message,
          });
          return {
            addedQuestions: 0,
            addedFlashcards: newCards.length,
            message,
          };
        }

        case 'eng1_readings_20': {
          const newQs = deduplicateArsenalQuestions(
            loaded.questions,
            current.questions
          );
          setState((prev) => ({
            ...prev,
            questions:
              newQs.length > 0 ? [...prev.questions, ...newQs] : prev.questions,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const message =
            newQs.length > 0
              ? `已装入 ${loaded.passagesCount} 篇全新外刊精读（新增 ${newQs.length} 道精读题，现已扩充至 20 篇全套）。`
              : '英语一 14 篇扩展外刊题库均已在当前档案中。';
          pushToast({
            kind: 'success',
            title: '英语一 20 篇外刊精读已就绪',
            detail: message,
          });
          return {
            addedQuestions: newQs.length,
            addedFlashcards: 0,
            message,
          };
        }

        case 'math2_mother_120': {
          const newQs = deduplicateArsenalQuestions(
            loaded.questions,
            current.questions
          );
          setState((prev) => ({
            ...prev,
            questions:
              newQs.length > 0 ? [...prev.questions, ...newQs] : prev.questions,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const message =
            newQs.length > 0
              ? `已装入 ${newQs.length} 道数学二一题多解母题（含考场巧解 / 稳妥通法 / 命题陷阱，现扩充至 125 题）。`
              : '数学二 45 道一题多解母题均已在当前题库中。';
          pushToast({
            kind: 'success',
            title: '数学二 125 道一题多解母题已就绪',
            detail: message,
          });
          return {
            addedQuestions: newQs.length,
            addedFlashcards: 0,
            message,
          };
        }

        case 'nju_bio_500_cards': {
          const newCards = hydrateArsenalFlashcards(
            loaded.flashcards,
            current.flashcards
          );
          setState((prev) => ({
            ...prev,
            flashcards:
              newCards.length > 0
                ? [...prev.flashcards, ...newCards]
                : prev.flashcards,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const message =
            newCards.length > 0
              ? `已装入 ${newCards.length} 张南大生物学深度闪卡（覆盖生化 / 分子 / 细胞 / 组学，已无缝进入 FSRS 队列）。`
              : '南大生物 500 张深度闪卡均已在当前词库中。';
          pushToast({
            kind: 'success',
            title: '南大生物 500 深度闪卡已就绪',
            detail: message,
          });
          return {
            addedQuestions: 0,
            addedFlashcards: newCards.length,
            message,
          };
        }

        case 'nju_bio_exp_20': {
          setExtraExperimentalScenarios(loaded.scenarios);
          setState((prev) => ({
            ...prev,
            installedArsenalPacks: markInstalled(prev.installedArsenalPacks),
          }));
          const message = `已解锁全部 ${6 + loaded.scenarios.length} 套南大生物学实验设计全案（新增 ${loaded.scenarios.length} 套压轴 5 步实验范式）。`;
          pushToast({
            kind: 'success',
            title: '南大生物 20 套实验设计全案已解锁',
            detail: message,
          });
          return {
            addedQuestions: 0,
            addedFlashcards: 0,
            message,
          };
        }
      }
    },
    [pushToast]
  );

  const resetDemoData = useCallback(() => {
    resetToFormalProfile({ preserveConfig: true });
  }, [resetToFormalProfile]);

  const installedArsenalPacks = useMemo(
    () => (Array.isArray(state.installedArsenalPacks) ? state.installedArsenalPacks : []),
    [state.installedArsenalPacks]
  );

  const value: StudyContextValue = useMemo(
    () => ({
      state,
      profileMode: state.profileMode,
      hasPreSwitchBackup: hasPreSwitchBackupState,
      hasRealStudyProgress,
      isHydrated,
      isElectron,
      platform,
      isMonitoring,
      isGrading,
      isGeneratingCourse,
      isSimulatingDistraction,
      isSettingsLocked,
      isScanningVault,
      isFetchingModels,
      isProbingModels,
      isRunningDiagnostic,
      isIngestingPaperMistake,
      isSendingWebhook,
      isCloudSyncing,
      activeFullMock,
      lastFullMockGradedAnswers,
      lastDiagnosticResult,
      activeRoute,
      setActiveRoute,
      dashboardMode: state.dashboardMode ?? 'full',
      setDashboardMode,
      setBotanicalSpecies,
      render3dEnabled: state.render3dEnabled ?? true,
      setRender3dEnabled,
      greenhouseViewMode: state.greenhouseViewMode ?? '2d',
      setGreenhouseViewMode,
      systemIdleSeconds,
      isIdlePaused,
      resumeFromIdlePause,
      examSubTab,
      setExamSubTab,
      selectedCourseId,
      setSelectedCourseId,
      floatingHudOpen,
      toggleFloatingHud,
      focusStudioOpen,
      setFocusStudioOpen,
      commandPaletteOpen,
      setCommandPaletteOpen,
      downloadModalOpen,
      setDownloadModalOpen,
      toasts,
      pushToast,
      dismissToast,
      theme: state.theme,
      toggleTheme,
      setTheme,
      ambientSound: state.ambientSound,
      ambientVolume: state.ambientVolume,
      setAmbientSound,
      setAmbientVolume,
      dueFlashcardsByDeck,
      reviewFlashcardCard,
      addCustomFlashcard,
      importFlashcardsBatch,
      setDailyVocabGoal,
      feynmanChat,
      feynmanFollowUpStream,
      appendNoteToNode,
      saveAiSnippetToFlashcard,
      exportMistakePaper,
      exportMarkdownNotes,
      exportPreExamBooklet,
      todayKey,
      daysUntilExam,
      todayTasks,
      todayWorkload,
      sevenDayWorkload,
      overdueTasks,
      unresolvedMistakes,
      dueNodes,
      nextExamCourse,
      examLock,
      hudPayload,
      morningContractDone,
      eveningContractDone,
      memoryRescueItems,
      setStudyStage,
      updateStudentProfile,
      completeOnboarding,
      reopenOnboarding,
      resetToFormalProfile,
      loadDemoProfile,
      restorePreSwitchBackup,
      addCustomCourse,
      updateNodeNotes,
      updateCourse,
      deleteCourse,
      generateSchedule,
      rescheduleOverdue,
      addManualTask,
      toggleTaskComplete,
      skipTask,
      applyExamRebalance,
      startFocusTask,
      startQuickFocus,
      pauseFocus,
      resumeFocus,
      stopFocus,
      completeTaskAndStartQuiz,
      startMonitoring,
      stopMonitoring,
      simulateDistraction,
      simulateBilibiliStudyAllowed,
      cancelSimulatedDistraction,
      triggerExamLock,
      retryExamLockWithVariants,
      unlockExamLock,
      emergencyEscapeLock,
      setAutoLaunch,
      toggleHostsBlock,
      startAfterClassQuiz,
      startExam,
      saveDraftAnswer,
      submitQuiz,
      submitExam: submitQuiz,
      closeActiveQuiz,
      startFullMockExam,
      closeFullMockExam,
      submitFullMockExam,
      markMistakeResolved,
      updateMistakeReasonTag,
      startMistakeDrill,
      startMistakeSurgeryQuiz,
      ingestPaperMistake,
      startVariantQuestionsQuiz,
      importQuestionsBatch,
      startSourceTagQuiz,
      lookupReadingWord,
      saveWordLookupToFlashcards,
      updateSettings,
      updateAiConfig,
      updateWebhookConfig,
      sendTestWebhook,
      sendDailyWebhookReport,
      updateCloudSyncConfig,
      pushCloudSyncNow,
      pullCloudSyncNow,
      updateDailyContract,
      startMemoryRescueDrill,
      sendMemoryRescueNotificationNow,
      testAiEngine,
      fetchAvailableAiModels,
      autoProbeAiModel,
      runAiDiagnostic,
      selectAndMountLocalFolder,
      mountWebDirectoryFiles,
      rescanLocalFolder,
      disconnectLocalFolder,
      readLocalVaultFileContent,
      importLocalVaultFileAsCourse,
      startQuizFromLocalVaultFile,
      syncNotesToLocalFolder,
      openLocalVaultInExplorer,
      exportStateJson,
      importStateJson,
      listRollingBackups,
      restoreRollingBackup,
      resetDemoData,
      installedArsenalPacks,
      extraExperimentalScenarios,
      installArsenalPack,
      ragStats,
      isIndexingRag,
      rebuildLocalRagIndex,
      searchLocalRag,
      browserBridgeStatus,
      refreshBrowserBridgeStatus,
      regenerateBrowserBridgeToken,
    }),
    [
      state,
      hasPreSwitchBackupState,
      hasRealStudyProgress,
      isHydrated,
      isElectron,
      platform,
      isMonitoring,
      isGrading,
      isGeneratingCourse,
      isSimulatingDistraction,
      isSettingsLocked,
      isScanningVault,
      isFetchingModels,
      isProbingModels,
      isRunningDiagnostic,
      isIngestingPaperMistake,
      isSendingWebhook,
      isCloudSyncing,
      activeFullMock,
      lastFullMockGradedAnswers,
      lastDiagnosticResult,
      activeRoute,
      setActiveRoute,
      setDashboardMode,
      setBotanicalSpecies,
      setRender3dEnabled,
      setGreenhouseViewMode,
      systemIdleSeconds,
      isIdlePaused,
      resumeFromIdlePause,
      examSubTab,
      selectedCourseId,
      floatingHudOpen,
      toggleFloatingHud,
      focusStudioOpen,
      commandPaletteOpen,
      downloadModalOpen,
      toasts,
      pushToast,
      dismissToast,
      toggleTheme,
      setTheme,
      setAmbientSound,
      setAmbientVolume,
      dueFlashcardsByDeck,
      reviewFlashcardCard,
      addCustomFlashcard,
      importFlashcardsBatch,
      setDailyVocabGoal,
      feynmanChat,
      feynmanFollowUpStream,
      appendNoteToNode,
      saveAiSnippetToFlashcard,
      exportMistakePaper,
      exportMarkdownNotes,
      exportPreExamBooklet,
      todayKey,
      daysUntilExam,
      todayTasks,
      todayWorkload,
      sevenDayWorkload,
      overdueTasks,
      unresolvedMistakes,
      dueNodes,
      nextExamCourse,
      examLock,
      hudPayload,
      morningContractDone,
      eveningContractDone,
      memoryRescueItems,
      setStudyStage,
      updateStudentProfile,
      completeOnboarding,
      reopenOnboarding,
      resetToFormalProfile,
      loadDemoProfile,
      restorePreSwitchBackup,
      addCustomCourse,
      updateNodeNotes,
      updateCourse,
      deleteCourse,
      generateSchedule,
      rescheduleOverdue,
      addManualTask,
      toggleTaskComplete,
      skipTask,
      applyExamRebalance,
      startFocusTask,
      startQuickFocus,
      pauseFocus,
      resumeFocus,
      stopFocus,
      completeTaskAndStartQuiz,
      startMonitoring,
      stopMonitoring,
      simulateDistraction,
      simulateBilibiliStudyAllowed,
      cancelSimulatedDistraction,
      triggerExamLock,
      retryExamLockWithVariants,
      unlockExamLock,
      emergencyEscapeLock,
      setAutoLaunch,
      toggleHostsBlock,
      startAfterClassQuiz,
      startExam,
      saveDraftAnswer,
      submitQuiz,
      closeActiveQuiz,
      startFullMockExam,
      closeFullMockExam,
      submitFullMockExam,
      markMistakeResolved,
      updateMistakeReasonTag,
      startMistakeDrill,
      startMistakeSurgeryQuiz,
      ingestPaperMistake,
      startVariantQuestionsQuiz,
      importQuestionsBatch,
      startSourceTagQuiz,
      lookupReadingWord,
      saveWordLookupToFlashcards,
      updateSettings,
      updateAiConfig,
      updateWebhookConfig,
      sendTestWebhook,
      sendDailyWebhookReport,
      updateCloudSyncConfig,
      pushCloudSyncNow,
      pullCloudSyncNow,
      updateDailyContract,
      startMemoryRescueDrill,
      sendMemoryRescueNotificationNow,
      testAiEngine,
      fetchAvailableAiModels,
      autoProbeAiModel,
      runAiDiagnostic,
      selectAndMountLocalFolder,
      mountWebDirectoryFiles,
      rescanLocalFolder,
      disconnectLocalFolder,
      readLocalVaultFileContent,
      importLocalVaultFileAsCourse,
      startQuizFromLocalVaultFile,
      syncNotesToLocalFolder,
      openLocalVaultInExplorer,
      exportStateJson,
      importStateJson,
      listRollingBackups,
      restoreRollingBackup,
      resetDemoData,
      installedArsenalPacks,
      extraExperimentalScenarios,
      installArsenalPack,
      ragStats,
      isIndexingRag,
      rebuildLocalRagIndex,
      searchLocalRag,
      browserBridgeStatus,
      refreshBrowserBridgeStatus,
      regenerateBrowserBridgeToken,
    ]
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
};

export function useStudyStore(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    throw new Error('useStudyStore must be used inside <StudyProvider>');
  }
  return ctx;
}
