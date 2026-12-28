import type {
  MistakePaperExportResult,
  NotesMarkdownExportResult,
} from '../../services/exportService';
import type { DayWorkloadItem } from '../../services/planner';
import type {
  ActiveRoute,
  AiConfig,
  AiConnectionTestResult,
  AiDiagnosticResult,
  AiRuntimeAttribution,
  AiStreamCallbacks,
  AmbientSoundType,
  AnswerRecord,
  ArsenalPackId,
  BotanicalSpecies,
  BrowserBridgeStatus,
  CloudSyncConfig,
  Course,
  CourseImportInput,
  CourseImportResult,
  DailyContractConfig,
  DashboardMode,
  DiscoveredModelOption,
  ExamReport,
  ExperimentalDesignScenario,
  FeynmanFollowUpResult,
  FeynmanTurn,
  FlashcardDeckKind,
  FlashcardItem,
  FSRSRating,
  FSRSState,
  FullMockDraft,
  FullMockExamPaper,
  FullMockExamReport,
  FullMockSubject,
  GeminiAutoProbeResult,
  GeminiProbeStepResult,
  GreenhouseViewMode,
  HudStatePayload,
  InterviewSessionRecord,
  KnowledgeNode,
  LanCompanionApplyResult,
  LanCompanionSyncBatchEvent,
  LanFsrsApplyResult,
  LanFsrsReviewItem,
  LocalVaultFile,
  LocalVaultScanResult,
  MemoryRescueSummary,
  MistakeItem,
  MistakeReasonTag,
  OnboardingPatch,
  PaperMistakeIngestInput,
  PaperMistakeIngestResult,
  ParsedDocumentResult,
  ProfileMode,
  Question,
  QuizMode,
  QuizSession,
  RagIndexStats,
  RagSearchHit,
  ScreenSnipPayload,
  StateBackupSnapshotInfo,
  StudentProfile,
  StudyAppState,
  StudyStage,
  StudyTask,
  SupervisionConfig,
  ThemeMode,
  ToastMessage,
  UiDensityMode,
  VocabImportPreviewItem,
  WebhookConfig,
  WebhookDeliveryLog,
  WeeklyCoachReport,
  WeeklyCoachUndoSnapshot,
  WordLookupResult,
  WorkloadMetrics,
} from '../../types';
import type {
  ExamLockViewModel,
  ExamSubTab,
  QuizSubmissionInput,
} from './storeHelpers';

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
  applyPhoneFsrsReviews: (reviews: LanFsrsReviewItem[]) => LanFsrsApplyResult;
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
  setFirstLessonActive: (active: boolean) => void;
  setFirstWeekGuide: (guide: StudyAppState['firstWeekGuide']) => void;
  resetToFormalProfile: (options?: { preserveConfig?: boolean }) => void;
  loadDemoProfile: () => void;
  restorePreSwitchBackup: () => Promise<boolean>;

  // Courses & Curriculum actions
  addCustomCourse: (input: CourseImportInput) => Promise<CourseImportResult>;
  updateNodeNotes: (nodeId: string, notes: string) => void;
  updateCourse: (courseId: string, patch: Partial<Course>) => void;
  deleteCourse: (courseId: string) => void;

  // Planner & Task actions
  generateSchedule: (horizonDays?: number, dailyBudgetMinutes?: number) => { addedCount: number; summary: string };
  rescheduleOverdue: (budgetMinutes: number, earliestMinute: number) => { movedCount: number; summary: string };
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

  // Exam, Mistake & v3.2.0 Interview Simulator actions
  startAfterClassQuiz: (nodeId: string, taskId?: string) => void;
  startReviewQuiz: (questionIds: string[], title?: string, taskId?: string) => boolean;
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
  closeActiveQuiz: (id: string) => void;
  startFullMockExam: (subject: FullMockSubject) => FullMockExamPaper | null;
  updateFullMockDraft: (id: string, update: (draft: FullMockDraft) => FullMockDraft) => void;
  discardFullMockDraft: () => void;
  closeFullMockExam: () => void;
  submitFullMockExam: (
    answersInput: QuizSubmissionInput,
    durationUsedMinutes: number
  ) => Promise<FullMockExamReport>;
  markMistakeResolved: (mistakeId: string, resolved?: boolean) => void;
  updateMistakeReasonTag: (mistakeId: string, reasonTag: MistakeReasonTag) => void;
  reviewMistakeFsrs: (mistakeId: string, rating: FSRSRating) => void;
  recordMistakeVariantPass: (mistakeId: string, passedDelta?: number) => void;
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
  startCustomPaperQuiz: (params: {
    title: string;
    courseId: string;
    questions: Question[];
    sourceTag?: string;
  }) => {
    launched: boolean;
    added: number;
    skipped: number;
    count: number;
    session: QuizSession | null;
  };
  lookupReadingWord: (
    word: string,
    contextSentence?: string
  ) => Promise<WordLookupResult>;
  saveWordLookupToFlashcards: (lookup: WordLookupResult) => {
    added: boolean;
    card: FlashcardItem;
  };
  saveInterviewRecord: (record: InterviewSessionRecord) => void;
  deleteInterviewRecord: (id: string) => void;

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

  // v3.10.0 Guard 2.0 Eye-Care, LAN Companion Bidirectional Sync & AI Weekly Coach
  eyeCareReminderOpen: boolean;
  eyeCareCompletedMinutes: number;
  triggerEyeCareReminder: (minutes?: number, forcePreview?: boolean) => void;
  dismissEyeCareReminder: () => void;
  applyLanCompanionSyncBatch: (
    batch: LanCompanionSyncBatchEvent
  ) => LanCompanionApplyResult;
  saveWeeklyCoachReport: (report: WeeklyCoachReport) => void;
  applyWeeklyCoachPatch: (report: WeeklyCoachReport) => {
    addedCount: number;
    rescheduledCount: number;
  };
  undoWeeklyCoachPatch: () => {
    removedCount: number;
    restoredCount: number;
  };

  // v4.1.0 Clean/Pro UI Density Mode & Global Screen-Snip Question Capture
  uiDensityMode: UiDensityMode;
  setUiDensityMode: (mode: UiDensityMode) => void;
  pendingSnipCapture: ScreenSnipPayload | null;
  receiveSnipCapture: (payload: ScreenSnipPayload) => void;
  clearPendingSnipCapture: () => void;
  triggerScreenSnipCapture: (
    suggestedTarget?: 'paper_mistake' | 'scratchpad_grade'
  ) => Promise<{ ok: boolean; canceled?: boolean; message?: string }>;
}
