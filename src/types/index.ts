// ============================================================================
// 青禾学律 · QingHe StudyOS — Shared TypeScript Contracts
// ============================================================================

export type StudyStage = 'foundation' | 'reinforcement' | 'sprint';

export type ProfileMode = 'formal' | 'demo';

export type SupervisionLevel = 'gentle' | 'focus' | 'exam_lock';

export type TaskCategory = 'new_learn' | 'review' | 'practice' | 'mistake';

export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'skipped' | 'overdue';

export type CourseCategory =
  | 'kaoyan_math'
  | 'kaoyan_english'
  | 'kaoyan_major'
  | 'kaoyan_politics'
  | 'agronomy_core'
  | 'agronomy_breeding'
  | 'ai_tech'
  | 'custom';

export type ActiveRoute =
  | 'dashboard'
  | 'curriculum'
  | 'flashcards'
  | 'exam'
  | 'analytics'
  | 'settings';

export type NavTab = ActiveRoute;

export type ThemeMode = 'light' | 'dark';

export type DashboardMode = 'full' | 'focus_first';

export type UiDensityMode = 'clean' | 'pro';

export type AmbientSoundType = 'off' | 'rain' | 'library' | 'forest' | 'alpha';

export type FlashcardDeckKind =
  | 'english_vocab'
  | 'math_formula'
  | 'bio_term'
  | 'custom';

export interface Course {
  id: string;
  name: string;
  shortName: string;
  category: CourseCategory;
  instructor?: string;
  semester?: string;
  color: string;
  description: string;
  examDate?: string; // YYYY-MM-DD
  targetMastery: number; // 0-100
  weight: number; // Priority multiplier (0.6 - 2.0), updated by post-exam rebalancing
  dailyMinutes?: number;
  createdAt: string;
}

export type FSRSRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export type FSRSCardState = 'new' | 'learning' | 'review' | 'relearning';

export interface FSRSState {
  stability: number; // Estimated days until 90% retrievability
  difficultyScore: number; // 1.0 - 10.0
  nextReviewAt: string; // ISO timestamp
  lastReviewedAt?: string; // ISO timestamp
  reps: number;
  lapses: number;
  state: FSRSCardState;
}

export interface KnowledgeNode {
  id: string;
  courseId: string;
  chapter: string;
  title: string;
  summary: string;
  keyPoints: string[];
  formulasOrTerms?: string[];
  notes?: string;
  mastery: number; // 0-100
  difficulty: 1 | 2 | 3 | 4 | 5;
  estimatedMinutes: number;
  tags: string[];
  fsrs: FSRSState;
}

export interface StudyTask {
  id: string;
  date: string; // YYYY-MM-DD
  category: TaskCategory;
  status: TaskStatus;
  plannedMinutes: number;
  actualMinutes: number;
  courseId: string;
  nodeId: string;
  title: string;
  description?: string;
  priority: 1 | 2 | 3; // 1=High, 2=Normal, 3=Low
  scheduledSlot?: string;
  completedAt?: string;
  quizPassed?: boolean;
  quizScore?: number;
  rolledOverFrom?: string;
  reviewQuestionIds?: string[];
}

export type QuestionType = 'single' | 'multi' | 'short_answer' | 'feynman';

export type QuestionSubjectKind =
  | 'math2'
  | 'english1'
  | 'biology'
  | 'politics'
  | 'general';

export interface QuestionPassage {
  title: string;
  source: string;
  paragraphs: string[];
  highlightSentence?: string;
}

export interface Question {
  id: string;
  courseId: string;
  nodeId: string;
  type: QuestionType;
  prompt: string;
  options?: string[]; // e.g. ["A. ...", "B. ..."]
  correctAnswer: string | string[]; // Option letter(s) or reference text
  rubricKeywords?: string[]; // Core concepts for offline/AI rubric grading
  gradingRubric?: string[]; // Step-by-step Kaoyan grading rubric items
  passage?: QuestionPassage; // Multi-paragraph passage for English I reading comprehension
  subjectKind?: QuestionSubjectKind;
  explanation: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  source?: 'seed' | 'ai_generated' | 'mistake_variant' | 'imported';
  sourceTag?: string;
  yearTag?: string;
  addedByUser?: boolean;
  createdAt?: string;
  multiSolution?: {
    fastTrick: string;
    standardMethod: string;
    examTrap: string;
  };
}

export interface QuestionBankImportValidationError {
  index: number;
  promptPreview: string;
  reason: string;
}

export interface QuestionBankImportPreview {
  format: 'json' | 'markdown' | 'csv';
  totalParsed: number;
  validQuestions: Question[];
  skippedDuplicates: number;
  errors: QuestionBankImportValidationError[];
}

export type QuizMode =
  | 'after_class'
  | 'weekly'
  | 'monthly'
  | 'lock_penalty'
  | 'mistake_drill';

export type ErrorReason =
  | 'concept'
  | 'memory'
  | 'careless'
  | 'application'
  | 'incomplete';

export interface AnswerRecord {
  questionId: string;
  userAnswer: string | string[];
  imageDataUrl?: string; // Optional base64 photo of handwritten work for multimodal grading
  isCorrect: boolean;
  score: number; // 0-100
  aiFeedback: string;
  errorReason?: ErrorReason;
  errorTag?: MistakeErrorTag;
  stepBreakdown?: string[];
  bandEstimate?: string;
  answeredAt: string;
  attribution?: AiRuntimeAttribution;
}

export interface QuizComposition {
  recentCount: number; // 60% 本周新学
  mistakeCount: number; // 30% 历史错题
  criticalCount: number; // 10% 遗忘临界点
}

export interface QuizSession {
  id: string;
  mode: QuizMode;
  title: string;
  courseId?: string;
  nodeIds: string[];
  taskId?: string;
  questions: Question[];
  answers: Record<string, AnswerRecord>;
  passThreshold: number;
  startedAt: string;
  submittedAt?: string;
  totalScore?: number;
  passed?: boolean;
  status: 'in_progress' | 'grading' | 'completed';
  triggerReason?: string;
  composition?: QuizComposition;
  attribution?: AiRuntimeAttribution;
  questionTimeSpentSec?: Record<string, number>;
}

export type MistakeErrorTag =
  | '计算失误'
  | '思路卡壳'
  | '公式忘背'
  | '审题漏条件'
  | '长难句拆解'
  | '词汇辨析'
  | '概念混淆'
  | '粗心大意'
  | '推导缺步'
  | '记忆模糊';

export type MistakeReasonTag =
  | 'concept_gap'
  | 'calculation_slip'
  | 'misread_condition'
  | 'stuck_strategy'
  | 'memory_lapse';

export interface MistakeItem {
  id: string;
  questionId: string;
  courseId: string;
  nodeId: string;
  wrongAnswer: string | string[];
  errorTag: MistakeErrorTag;
  reasonTag?: MistakeReasonTag;
  aiDiagnosis: string;
  wrongCount: number;
  resolved: boolean;
  lastWrongAt: string;
  nextReviewAt: string;
  fsrsStage?: number;
  variantPassedCount?: number;
  lastReviewedAt?: string;
}

export type MistakeRecord = MistakeItem;

export interface MistakeDnaCluster {
  reasonTag: MistakeReasonTag;
  label: string;
  count: number;
  unresolvedCount: number;
  sharePct: number;
  topCourseIds: string[];
  topNodeTitles: string[];
  prescription: string;
}

export interface CourseBreakdownItem {
  courseId: string;
  courseName: string;
  score: number;
  total: number;
  correct: number;
}

export interface ExamReport {
  id: string;
  mode: QuizMode;
  title: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  totalQuestions: number;
  correctCount: number;
  score: number; // 0-100
  passed: boolean;
  passThreshold: number;
  durationSeconds: number;
  courseBreakdown: CourseBreakdownItem[];
  weakNodeIds: string[];
  aiSummary: string;
  planAdjustments: string[];
  attribution?: AiRuntimeAttribution;
  questionTimeSpentSec?: Record<string, number>;
}

export type AiProvider =
  | 'builtin'
  | 'gemini_api'
  | 'gemini_cli'
  | 'openai_compatible';

export type AiConnectionStatus = 'untested' | 'connected' | 'error';

export type GeminiErrorCategory =
  | 'free_tier_zero_limit'
  | 'rpm_rate_limit'
  | 'rpd_quota_exhausted'
  | 'server_overloaded_503'
  | 'model_not_found'
  | 'auth_error'
  | 'network_error'
  | 'unknown';

export interface GeminiProbeStepResult {
  modelId: string;
  ok: boolean;
  status?: number;
  latencyMs: number;
  category?: GeminiErrorCategory;
  summary: string;
  rawSnippet?: string;
}

export interface GeminiAutoProbeResult {
  ok: boolean;
  selectedModel?: string;
  fallbackModel?: string;
  discoveredCount: number;
  discoveredModels?: DiscoveredModelOption[];
  tested: GeminiProbeStepResult[];
  message: string;
}

export interface DiscoveredModelOption {
  id: string;
  displayName: string;
  description?: string;
  inputTokenLimit?: number;
  quotaTier?: 'high_quota' | 'standard' | 'flagship';
  isLiteOrOpen?: boolean;
  generationMajor?: number;
  isLatestGeneration?: boolean;
}

export interface AiRuntimeAttribution {
  engine: AiProvider;
  model: string;
  isLiveExternal: boolean;
  fallbackReason?: string;
  latencyMs?: number;
  timestamp: string;
}

export interface AiDiagnosticResult {
  ok: boolean;
  attribution: AiRuntimeAttribution;
  replyText: string;
  httpStatus?: number;
  errorMessage?: string;
  errorCategory?: GeminiErrorCategory;
  rawErrorSnippet?: string;
}

export interface AiStreamCallbacks {
  onChunk?: (delta: string, accumulated: string) => void;
  signal?: AbortSignal;
}

export interface AiConfig {
  provider: AiProvider;
  geminiApiKey: string;
  geminiModel: string;
  geminiBaseUrl?: string;
  geminiFallbackModel?: string;
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiModel: string;
  geminiCliCommand: string;
  geminiCliModel?: string;
  geminiCliHybridImageViaApi?: boolean;
  enableMultimodalGrading: boolean;
  fallbackToBuiltin: boolean;
  connectionStatus?: AiConnectionStatus;
  lastVerifiedModel?: string;
  lastVerifiedAt?: string;
  lastLatencyMs?: number;
  lastErrorMessage?: string;
  lastTestedAt?: string;
  lastTestMessage?: string;
  discoveredModels?: DiscoveredModelOption[];
}

export const DEFAULT_STUDY_TITLE_WHITELIST: string[] = [
  '高数',
  '线代',
  '数学二',
  '武忠祥',
  '汤家凤',
  '张宇',
  '考研英语',
  '唐迟',
  '田静',
  '生物化学',
  '分子生物学',
  '细胞生物学',
  '王镜岩',
  '南京大学',
  '考研政治',
  '肖秀荣',
  '徐涛',
  '腿姐',
  '网课',
  '真题讲解',
  '公开课',
];

export interface SupervisionConfig {
  level: SupervisionLevel;
  passThreshold: number; // Default 80
  dailyBudgetMinutes: number; // Default 240
  distractionGraceSeconds: number; // Default 30 (Win11 强自律严管)
  strictLockDuringFocus: boolean; // Default true (专注期/锁屏期防自我放水锁)
  autoLaunchOnStartup: boolean; // Default false (Win11 开机自启)
  enableHostsBlock: boolean; // Default false (专注期 hosts 屏蔽娱乐域名)
  dailyAutoQuizTime: string; // Default '21:00'
  enableDailyAutoQuiz: boolean; // Default true
  emergencyCooldownSeconds: number; // Default 30 (应急逃生冷静倒计时秒数)
  whitelistApps: string[];
  blacklistApps: string[];
  blacklistDomains: string[];
  studyTitleWhitelist: string[]; // B站/YouTube/知乎等网课学习标题关键词白名单
  weeklyExamDay: number; // 0=Sunday .. 6=Saturday
  monthlyExamDay: number; // 1..28
  enableAutoMinimize: boolean;
  enableSoundAlerts: boolean;
  pomodoroMinutes: number;
  breakMinutes: number;
  idlePauseMinutes?: number; // Default 5 (空闲防挂机自动暂停分钟数，0 为关闭)
  multiMonitorLockMask?: boolean; // Default true (多显示器锁屏副屏深林遮罩)
  whitelistOnlyDuringFocus?: boolean; // Default false (专注期白名单独占模式：非白名单应用一律视为偏离)
  minimizeToTray?: boolean; // Default true (桌面端关闭主窗口时最小化至系统托盘保活督学)
  eyeCareReminderEnabled?: boolean; // Default true (番茄钟结算后温和 20-20-20 护眼补水提醒)
  snipCaptureShortcut?: string; // Default 'Alt+Shift+Q' (全局随手框选截屏收题快捷键，Lv.3 锁屏期间自动禁用)
}

export interface BreakageLog {
  id: string;
  timestamp: string;
  reason: string;
  penaltyPoints: number;
  confirmationPhrase?: string;
}

export type WindowClassification = 'whitelist' | 'blacklist' | 'neutral';

export interface ActiveWindowInfo {
  appName: string;
  windowTitle: string;
  pid?: number;
  bundleId?: string;
  url?: string;
  processPath?: string;
  timestamp: number;
  classification: WindowClassification;
  matchedRule?: string;
  matchedStudyKeyword?: string;
  reason?: string;
}

export interface DistractionLog {
  id: string;
  timestamp: string;
  appName: string;
  windowTitle: string;
  durationSeconds: number;
  severity: 'warning' | 'intervened' | 'exam_lock';
  actionTaken: string;
  resolved: boolean;
}

export interface FocusSessionState {
  isActive: boolean;
  isPaused: boolean;
  taskId: string | null;
  courseId: string | null;
  nodeId: string | null;
  taskTitle: string;
  targetMinutes: number;
  elapsedSeconds: number;
  startedAt: string | null;
  distractionStreakSeconds: number;
  isDistracted: boolean;
  lastActiveWindow: ActiveWindowInfo | null;
  examLockActive: boolean;
  examLockReason: string | null;
  examLockAppName?: string | null;
  examLockWindowTitle?: string | null;
  examLockTriggeredAt?: string | null;
  examLockQuestionCount: number;
  emergencyEscapeUnlockedAt?: string | null;
}

export interface DailyStat {
  date: string; // YYYY-MM-DD
  focusMinutes: number;
  targetMinutes: number;
  tasksCompleted: number;
  tasksPlanned: number;
  distractionCount: number;
  distractionMinutes: number;
  quizAvgScore: number | null;
  masteryDelta: number;
}

export interface StudentProfile {
  name: string;
  school: string;
  major: string;
  grade: string;
  motto: string;
  streakDays: number;
  disciplineScore: number; // 0-100 自律分
  targetUniversity: string; // '南京大学'
  targetMajor: string; // '生物学'
  examTargetDate: string; // '2027-12-18'
  examCohort: string; // '28 考研'
  studyStage: StudyStage; // 'foundation' | 'reinforcement' | 'sprint'
}

export interface OnboardingPatch {
  startFirstLesson?: boolean;
  profileMode?: ProfileMode;
  targetUniversity?: string;
  targetMajor?: string;
  examTargetDate?: string;
  examCohort?: string;
  studyStage?: StudyStage;
  dailyBudgetMinutes?: number;
  supervision?: Partial<SupervisionConfig>;
  aiConfig?: Partial<AiConfig>;
}

// ============================================================================
// v1.1 / v1.2 Study Resource Banks, Flashcards, Feynman & Document Contracts
// ============================================================================

export interface FlashcardItem {
  id: string;
  deck: FlashcardDeckKind;
  courseId: string;
  front: string;
  phonetic?: string;
  pos?: string;
  back: string;
  secondaryMeaning?: string;
  mnemonic?: string;
  example?: string;
  exampleZh?: string;
  latex?: string;
  frequency?: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  fsrs: FSRSState;
}

export interface VocabImportPreviewItem {
  front: string;
  back: string;
  phonetic?: string;
  secondaryMeaning?: string;
  example?: string;
  deck: FlashcardItem['deck'];
  latex?: string;
}

export interface VocabImportPreview {
  format: 'apkg' | 'tsv' | 'csv' | 'txt';
  sourceFileName: string;
  totalParsed: number;
  validItems: VocabImportPreviewItem[];
  duplicateCount: number;
  errors: string[];
}

export interface FormulaItem {
  id: string;
  courseId: string;
  chapter: string;
  name: string;
  latex: string;
  usageTip: string;
  pitfall?: string;
  importance: 1 | 2 | 3 | 4 | 5;
}

export interface LongSentenceItem {
  id: string;
  source: string;
  sentence: string;
  mainClause: string;
  clauseBreakdown: string[];
  translation: string;
  scoringPoints: string[];
  difficulty: 1 | 2 | 3 | 4 | 5;
}

export interface EssayTemplateItem {
  id: string;
  kind: 'part_a' | 'part_b';
  title: string;
  scenario: string;
  structure: string[];
  highScoreSentences: string[];
  sampleEssay: string;
}

export interface FeynmanTurn {
  id: string;
  role: 'student' | 'teacher' | 'user' | 'assistant';
  content: string;
  timestamp?: string;
  createdAt?: string;
  scoreHint?: number;
  attribution?: AiRuntimeAttribution;
}

export interface FeynmanFollowUpResult {
  teacherReply: string;
  probingQuestion: string;
  understandingScore: number;
  masterTip: string;
  isComplete: boolean;
  attribution?: AiRuntimeAttribution;
}

export interface DocumentChapterSection {
  id: string;
  title: string;
  startPage: number;
  endPage: number;
  charCount: number;
  preview: string;
  text: string;
}

export interface SlideCitationInfo {
  slideNumber: number;
  label: string;
  title: string;
  hasNotes: boolean;
}

export interface ParsedDocumentResult {
  fileName: string;
  fileType: 'pdf' | 'md' | 'txt' | 'docx' | 'pptx';
  pageCount: number;
  charCount: number;
  detectedChapters: string[];
  extractedText: string;
  chapterSections?: DocumentChapterSection[];
  isScannedPdf?: boolean;
  avgCharsPerPage?: number;
  diagnosticNote?: string;
  slideCitations?: SlideCitationInfo[];
}

export interface PaperMistakeIngestInput {
  courseId: string;
  nodeId?: string;
  imageDataUrl?: string;
  hintText?: string;
  userNote?: string;
}

export interface PaperMistakeIngestResult {
  mainQuestion: Question;
  mistake: MistakeItem;
  variantQuestions: Question[];
  ocrSummary: string;
  attribution: AiRuntimeAttribution;
}

export interface WordLookupResult {
  word: string;
  phonetic: string;
  pos: string;
  meaning: string;
  secondaryMeaning?: string;
  example?: string;
  exampleZh?: string;
  alreadyInDeck: boolean;
  attribution?: AiRuntimeAttribution;
}

export type LocalVaultFileExt =
  | 'pdf'
  | 'docx'
  | 'pptx'
  | 'md'
  | 'txt'
  | 'markdown'
  | 'png'
  | 'jpg'
  | 'jpeg'
  | 'webp';

export interface LocalVaultFile {
  id: string;
  name: string;
  relativePath: string;
  absolutePath: string;
  folderGroup: string;
  ext: LocalVaultFileExt;
  sizeBytes: number;
  modifiedAt: string;
}

export interface LocalVaultScanResult {
  ok: boolean;
  rootPath: string;
  files: LocalVaultFile[];
  scannedAt: string;
  message?: string;
}

export interface LocalVaultReadResult {
  ok: boolean;
  fileName: string;
  ext: string;
  text?: string;
  base64?: string;
  sizeBytes: number;
  message?: string;
}

export interface HeatmapDayEntry {
  focusMinutes: number;
  tasksDone: number;
  quizzesDone: number;
  vocabDone: number;
  breakages: number;
}

// ============================================================================
// v2.3.0 Social Supervision Webhook, Daily Contracts & FSRS Memory Rescue
// ============================================================================

export type WebhookProvider = 'feishu' | 'wecom' | 'dingtalk' | 'custom';

export type WebhookEventType =
  | 'test'
  | 'daily_report'
  | 'breakage_alert'
  | 'idle_reminder';

export interface WebhookConfig {
  enabled: boolean;
  provider: WebhookProvider;
  webhookUrl: string;
  guardianName: string;
  notifyOnBreakage: boolean;
  notifyDailyReport: boolean;
  dailyReportTime: string;
  notifyIdleReminder: boolean;
  idleReminderTime: string;
}

export interface WebhookDeliveryLog {
  id: string;
  timestamp: string;
  eventType: WebhookEventType;
  provider: WebhookProvider;
  ok: boolean;
  status?: number;
  summary: string;
  errorMessage?: string;
}

export interface DailyContractConfig {
  enableMorningVocab: boolean;
  morningVocabTarget: number;
  enableEveningQuiz: boolean;
  eveningQuizTime: string;
  enableMemoryRescueAlerts: boolean;
  memoryRescueThreshold: number;
  lastMorningCompletedDate?: string;
  lastEveningCompletedDate?: string;
  lastDailyReportSentDate?: string;
  lastIdleReminderSentDate?: string;
  lastEveningNotifiedDate?: string;
  lastMemoryRescueNotifiedAt?: string;
}

export interface MemoryRescueSummary {
  nodes: KnowledgeNode[];
  flashcards: FlashcardItem[];
  totalCount: number;
  lowestRetention: number;
}

export interface DesktopNotificationPayload {
  title: string;
  body: string;
  tag?: string;
}

// ============================================================================
// v2.4.0 Full 3-Hour Kaoyan Mock Exam, NJU Biology Benchmarks & Cloud Sync
// ============================================================================

export type FullMockSubject =
  | 'math2_150'
  | 'english1_100'
  | 'politics_100'
  | 'nju_bio_150';

// ============================================================================
// v2.9.0 Botanical Greenhouse & NJU Biology Experimental Design Contracts
// ============================================================================

export type BotanicalSpecies = 'arabidopsis' | 'rice';

export type BotanicalStageId =
  | 'seed'
  | 'cotyledon'
  | 'rosette'
  | 'bolting'
  | 'flowering'
  | 'silique';

// ============================================================================
// v3.0.0 3D Spatial Math/Bio Labs & Botanical Terrarium Contracts
// ============================================================================

export type Math3dSceneId =
  | 'saddle_extrema'
  | 'polar_integral'
  | 'solid_revolution';

export type Bio3dModelId =
  | 'dna_helix'
  | 'atp_synthase'
  | 'mitochondria_etc'
  | 'protein_fold';

export type GreenhouseViewMode = '2d' | '3d';

// ============================================================================
// v3.1.0 Arsenal Content Packs, Offline Local RAG & Browser Companion Bridge
// ============================================================================

export type ArsenalPackId =
  | 'eng1_vocab_1200'
  | 'eng1_readings_20'
  | 'math2_mother_120'
  | 'nju_bio_500_cards'
  | 'nju_bio_exp_20'
  | 'politics_traps_150';

export interface ArsenalVocabEntry {
  id: string;
  listNumber: number;
  word: string;
  phonetic: string;
  meaning: string;
  secondaryMeaning?: string;
  rootHint: string;
  example: string;
  frequencyTier: '核心高频' | '进阶高频' | '冲刺拔高';
}

export interface RagDocumentChunk {
  id: string;
  fileName: string;
  relativePath: string;
  pageOrSection: string;
  text: string;
  updatedAt: string;
}

export interface RagSearchHit {
  chunk: RagDocumentChunk;
  score: number;
  snippet: string;
  citation: string;
}

export interface RagIndexStats {
  totalFiles: number;
  totalChunks: number;
  lastIndexedAt: string | null;
}

export interface BrowserBridgeStatus {
  running: boolean;
  port: number;
  baseUrl: string;
  token: string;
  connectedExtensions: number;
  capturedNotesCount: number;
  isDesktopLive: boolean;
}

export interface BrowserBridgeFocusState {
  active: boolean;
  remainingSeconds: number;
  taskTitle: string;
  blacklistDomains: string[];
  studyTitleWhitelist: string[];
}

export interface BrowserNoteCapturePayload {
  id: string;
  title: string;
  sourceUrl: string;
  videoTimestampSec?: number;
  videoTimestampLabel?: string;
  courseId?: string;
  nodeId?: string;
  noteText: string;
  screenshotDataUrl?: string;
  capturedAt: string;
}

// ============================================================================
// v3.2.0 NJU Biology AI Voice Re-Exam Interview Simulator Contracts
// ============================================================================

export type InterviewTrackId =
  | 'en_intro'
  | 'nature_abstract'
  | 'agronomy_pressure';

export interface InterviewTurn {
  id: string;
  role: 'professor' | 'candidate';
  content: string;
  createdAt: string;
  attribution?: AiRuntimeAttribution;
}

export interface InterviewPolishTip {
  original: string;
  improved: string;
  reason: string;
}

export interface InterviewScorecard {
  fluencyScore: number;
  depthScore: number;
  logicScore: number;
  overallScore: number;
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C';
  strengths: string[];
  weaknesses: string[];
  polishTips: InterviewPolishTip[];
  summary: string;
  attribution: AiRuntimeAttribution;
}

export interface InterviewSessionRecord {
  id: string;
  trackId: InterviewTrackId;
  trackTitle: string;
  createdAt: string;
  turns: InterviewTurn[];
  scorecard: InterviewScorecard;
}

export interface ExperimentalDesignScenario {
  id: string;
  title: string;
  category: 'molecular' | 'biochemistry' | 'cell_biology';
  difficulty: '进阶' | '压轴';
  background: string;
  targetQuestion: string;
  recommendedTechniques: string[];
  modelAnswer: {
    hypothesis: string;
    controls: string;
    techniques: string;
    expectedResults: string;
    troubleshooting: string;
  };
  scoringKeywords: string[];
}

export interface FullMockSection {
  id: string;
  label: string;
  weightPoints: number;
  questionIds: string[];
}

export interface FullMockExamPaper {
  id: string;
  subject: FullMockSubject;
  title: string;
  examWindowLabel: string;
  durationMinutes: number;
  maxScore: number;
  passLine: number;
  safeLine: number;
  sections: FullMockSection[];
  questions: Question[];
}

export interface FullMockDraft {
  profileMode: ProfileMode;
  paper: FullMockExamPaper;
  currentIdx: number;
  answers: Record<string, string | string[]>;
  images: Record<string, {
    dataUrl: string;
    fileName: string;
    source: 'upload' | 'paste' | 'scratchpad';
  }>;
  flaggedIds: string[];
  clock: { deadline: number } | { pausedMs: number };
}

export interface FullMockSectionScore {
  label: string;
  earned: number;
  total: number;
  accuracy: number;
}

export interface FullMockExamReport {
  id: string;
  subject: FullMockSubject;
  title: string;
  completedAt: string;
  durationUsedMinutes: number;
  scaledScore: number;
  maxScore: number;
  passLine: number;
  safeLine: number;
  sectionScores: FullMockSectionScore[];
  njuGapSummary: string;
  topRoiTopics: string[];
  questionTimeSpentSec?: Record<string, number>;
}

export type CloudSyncProvider = 'none' | 'webdav' | 'github_gist';

export interface CloudSyncConfig {
  provider: CloudSyncProvider;
  webdavUrl: string;
  webdavUsername: string;
  webdavPassword: string;
  webdavFilePath: string;
  githubToken: string;
  gistId: string;
  lastSyncAt?: string;
  lastSyncDirection?: 'push' | 'pull';
  lastSyncStatus?: 'ok' | 'error';
  lastSyncMessage?: string;
}

export interface CloudSyncHttpRequest {
  url: string;
  method: 'GET' | 'PUT' | 'POST' | 'PATCH' | 'MKCOL';
  headers?: Record<string, string>;
  body?: string;
}

export interface CloudSyncHttpResponse {
  ok: boolean;
  status: number;
  bodyText: string;
  message: string;
}

export interface StudyAppState {
  version: number;
  profileMode: ProfileMode;
  /** Absent until offered, ISO time while learning, null once dismissed or finished. */
  firstLessonStartedAt?: string | null;
  firstWeekGuide?: { step: 'materials' | 'plan'; paused: boolean; minutes?: number };
  catalogRevision?: number;
  onboardingCompleted: boolean;
  hostsBlockActive?: boolean;
  theme: ThemeMode;
  dashboardMode?: DashboardMode;
  uiDensityMode?: UiDensityMode; // Default 'pro' ('clean' = 清爽日常模式，自动收起低频进阶实验室入口)
  botanicalSpecies?: BotanicalSpecies;
  render3dEnabled?: boolean; // Default true (3D WebGL labs & terrarium; false = 2D power-saving fallback)
  greenhouseViewMode?: GreenhouseViewMode; // Default '2d'
  studentProfile: StudentProfile;
  courses: Course[];
  nodes: KnowledgeNode[];
  tasks: StudyTask[];
  questions: Question[];
  mistakes: MistakeItem[];
  examReports: ExamReport[];
  fullMockReports: FullMockExamReport[];
  fullMockDraft?: FullMockDraft;
  distractionLogs: DistractionLog[];
  breakageLogs: BreakageLog[];
  dailyStats: DailyStat[];
  flashcards: FlashcardItem[];
  formulas: FormulaItem[];
  longSentences: LongSentenceItem[];
  essayTemplates: EssayTemplateItem[];
  dailyVocabGoal: number;
  vocabReviewedToday: number;
  heatmapHistory: Record<string, HeatmapDayEntry>;
  ambientSound: AmbientSoundType;
  ambientVolume: number;
  supervision: SupervisionConfig;
  aiConfig: AiConfig;
  webhookConfig: WebhookConfig;
  webhookLogs: WebhookDeliveryLog[];
  dailyContract: DailyContractConfig;
  cloudSyncConfig: CloudSyncConfig;
  focus: FocusSessionState;
  activeQuiz: QuizSession | null;
  examLockQuiz: QuizSession | null;
  localVaultPath?: string;
  localVaultFiles?: LocalVaultFile[];
  localVaultSyncedAt?: string;
  installedArsenalPacks?: string[];
  interviewRecords?: InterviewSessionRecord[];
  lastAiAttribution?: AiRuntimeAttribution;
  lastWeeklyCoachReport?: WeeklyCoachReport;
  lastWeeklyCoachUndo?: WeeklyCoachUndoSnapshot | null;
  lastSyncedAt: string;
}

export interface ToastMessage {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'danger';
  title: string;
  detail?: string;
  createdAt: number;
}

// ============================================================================
// Desktop IPC Bridge & HUD Payloads
// ============================================================================

export type MonitorEventType =
  | 'tick'
  | 'distraction_warning'
  | 'distraction_limit_reached'
  | 'focus_restored'
  | 'monitor_error';

export interface MonitorEventPayload {
  type: MonitorEventType;
  window: ActiveWindowInfo;
  distractionSeconds: number;
  graceSeconds: number;
  message?: string;
}

export interface HudStatePayload {
  isActive: boolean;
  isPaused: boolean;
  taskTitle: string;
  courseName: string;
  elapsedSeconds: number;
  targetMinutes: number;
  supervisionLevel: SupervisionLevel;
  isDistracted: boolean;
  distractionSeconds: number;
  graceSeconds: number;
  examLockActive: boolean;
  currentAppName?: string;
  todayProgressPct: number;
}

export interface ExamLockPayload {
  reason: string;
  appName?: string;
  windowTitle?: string;
  questionCount: number;
  passThreshold: number;
  triggeredAt: string;
}

export interface EnforceFocusAction {
  type: 'notify' | 'minimize_app' | 'close_app' | 'bring_to_front' | 'sound_alert';
  appName?: string;
  pid?: number;
  title?: string;
  body?: string;
}

export interface GeminiCliRunOptions {
  command?: string;
  model?: string;
  imageDataUrl?: string;
}

export interface GeminiCliResult {
  ok: boolean;
  output?: string;
  error?: string;
  resolvedPath?: string;
  modelUsed?: string;
}

export type GeminiCliAuthSource =
  | 'oauth_creds'
  | 'google_accounts'
  | 'settings'
  | 'env_api_key'
  | 'none';

export interface GeminiCliInspectResult {
  nodeFound: boolean;
  nodePath: string | null;
  nodeVersion: string | null;
  npmFound: boolean;
  npmPath: string | null;
  cliFound: boolean;
  cliPath: string | null;
  cliVersion: string | null;
  authDetected: boolean;
  authSource: GeminiCliAuthSource;
  platform: string;
}

export interface GeminiCliInstallResult {
  ok: boolean;
  code?:
    | 'installed'
    | 'already_running'
    | 'node_missing'
    | 'install_failed'
    | 'timeout'
    | 'unsupported_web';
  message: string;
  logs: string;
  inspect?: GeminiCliInspectResult;
}

export interface GeminiCliLoginResult {
  ok: boolean;
  message: string;
  cliPath?: string;
}

export interface StateBackupSnapshotInfo {
  fileName: string;
  dateKey: string;
  savedAt: string;
  sizeBytes: number;
  streakDays: number;
  mistakesCount: number;
  questionsCount: number;
  profileMode: ProfileMode;
}

export type SystemPowerEventType =
  | 'suspend'
  | 'resume'
  | 'lock-screen'
  | 'unlock-screen';

export type LanSnapTargetKind =
  | 'paper_mistake'
  | 'scratchpad_grade'
  | 'fsrs_flashcards'
  | 'companion_hub';

export type LanCompanionMistakeInterval = 1 | 3 | 7 | 21;

export interface LanCompanionMistakeItem {
  id: string;
  courseId: string;
  courseName: string;
  nodeTitle: string;
  prompt: string;
  correctAnswer: string;
  explanation: string;
  errorTag: string;
  wrongCount: number;
  nextReviewDate?: string;
  stabilityDays?: number;
  reviewReps?: number;
  resolved: boolean;
}

export interface LanCompanionTaskItem {
  id: string;
  courseId: string;
  courseName: string;
  title: string;
  date: string;
  estimatedMinutes: number;
  status: TaskStatus;
  category: TaskCategory;
}

export interface LanCompanionAudioItem {
  id: string;
  deck: FlashcardDeckKind;
  courseName: string;
  title: string;
  speakText: string;
  translation?: string;
  tags: string[];
}

export interface LanCompanionSnapshot {
  mistakes: LanCompanionMistakeItem[];
  tasks: LanCompanionTaskItem[];
  audioItems: LanCompanionAudioItem[];
  stats: {
    dueMistakes: number;
    todayTasksDone: number;
    todayTasksTotal: number;
    audioReadyCount: number;
    streakDays: number;
  };
  updatedAt: string;
}

export interface LanCompanionMistakeMutation {
  mutationId: string;
  mistakeId: string;
  intervalDays: LanCompanionMistakeInterval;
  markResolved?: boolean;
  reviewedAt: string;
}

export interface LanCompanionTaskMutation {
  mutationId: string;
  taskId: string;
  completed: boolean;
  updatedAt: string;
}

export interface LanCompanionSyncBatchEvent {
  sessionId: string;
  mistakeReviews: LanCompanionMistakeMutation[];
  taskUpdates: LanCompanionTaskMutation[];
  receivedAt: string;
}

export interface LanCompanionApplyResult {
  mistakesAccepted: number;
  mistakesDuplicate: number;
  tasksAccepted: number;
  tasksDuplicate: number;
  ignored: number;
  remainingDueMistakes: number;
  todayTasksDone: number;
  todayTasksTotal: number;
}

export type TrayActionType =
  | 'toggle_focus'
  | 'open_focus_studio'
  | 'open_dashboard';

export interface TrayStatusInfo {
  supported: boolean;
  minimizeToTray: boolean;
  isMinimizedToTray: boolean;
}

export interface ScreenSnipPayload {
  imageDataUrl: string;
  width: number;
  height: number;
  capturedAt: string;
  source: 'desktop_snip' | 'clipboard_paste';
  suggestedTarget?: 'paper_mistake' | 'scratchpad_grade';
}

export interface ScreenSnipStatus {
  supported: boolean;
  shortcut: string;
  registered: boolean;
  message?: string;
}

// ============================================================================
// v3.10.0 AI Weekly Review Coach & Schedule Patch Contracts
// ============================================================================

export interface WeeklyCoachOvertimeNode {
  nodeId: string;
  title: string;
  courseId: string;
  courseName: string;
  avgSeconds: number;
  expectedSeconds: number;
  overtimeRatio: number;
  wrongCount: number;
}

export interface WeeklyCoachMistakeDna {
  tag: string;
  count: number;
  pct: number;
  advice: string;
}

export interface WeeklyCoachForgettingNode {
  nodeId: string;
  title: string;
  courseId: string;
  courseName: string;
  retentionPct: number;
  masteryScore: number;
  urgency: 'critical' | 'warning' | 'watch';
}

export interface WeeklyCoachPatchTaskDraft {
  id: string;
  courseId: string;
  courseName: string;
  nodeId?: string;
  title: string;
  date: string;
  estimatedMinutes: number;
  category: TaskCategory;
  priority: 1 | 2 | 3;
  reason: string;
}

export interface WeeklyCoachSchedulePatch {
  patchId: string;
  weekStartDate: string;
  weekEndDate: string;
  summary: string;
  totalAddedMinutes: number;
  tasks: WeeklyCoachPatchTaskDraft[];
  rescheduledOverdueIds: string[];
}

export interface WeeklyCoachReport {
  id: string;
  generatedAt: string;
  windowStartDate: string;
  windowEndDate: string;
  hasEnoughData: boolean;
  headline: string;
  executiveSummary: string;
  metrics: {
    activeStudyMinutes7d: number;
    quizzesDone7d: number;
    tasksCompleted7d: number;
    unresolvedMistakes: number;
    avgRetentionPct: number;
  };
  overtimeBlackholes: WeeklyCoachOvertimeNode[];
  mistakeDna: WeeklyCoachMistakeDna[];
  topForgettingNodes: WeeklyCoachForgettingNode[];
  actionBullets: string[];
  schedulePatch: WeeklyCoachSchedulePatch;
  attribution: AiRuntimeAttribution;
}

export interface WeeklyCoachUndoSnapshot {
  patchId: string;
  appliedAt: string;
  addedTaskIds: string[];
  previousTaskStates: Array<{
    taskId: string;
    previousDate: string;
    previousStatus: TaskStatus;
  }>;
  summary: string;
}

export type LanFsrsRatingKey = 'again' | 'hard' | 'good' | 'easy';

export interface LanFsrsDueCard {
  id: string;
  deck: FlashcardDeckKind;
  courseId: string;
  front: string;
  phonetic?: string;
  pos?: string;
  back: string;
  secondaryMeaning?: string;
  mnemonic?: string;
  example?: string;
  exampleZh?: string;
  latex?: string;
  tags: string[];
  state: FSRSCardState;
  reps: number;
  lapses: number;
  intervals?: Record<LanFsrsRatingKey, string>;
}

export interface LanFsrsDueSnapshot {
  cards: LanFsrsDueCard[];
  totalDue: number;
  reviewedToday: number;
  dailyGoal: number;
  streakDays: number;
  updatedAt: string;
}

export interface LanFsrsReviewItem {
  reviewId: string;
  cardId: string;
  rating: LanFsrsRatingKey;
  reviewedAt: string;
}

export interface LanFsrsReviewedEvent {
  sessionId: string;
  reviews: LanFsrsReviewItem[];
  receivedAt: string;
}

export interface LanFsrsApplyResult {
  accepted: number;
  duplicate: number;
  ignored: number;
  remainingDue: number;
  reviewedToday: number;
  reviewedCardFronts: string[];
}

export interface LanSnapSessionInfo {
  sessionId: string;
  url: string;
  lanIp: string;
  port: number;
  token: string;
  targetKind: LanSnapTargetKind;
  startedAt: string;
  expiresAt: string;
  qrSvg: string;
  isDesktopLive: boolean;
}

export interface LanSnapPhotoPayload {
  sessionId: string;
  targetKind: LanSnapTargetKind;
  imageDataUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  receivedAt: string;
}

export interface DesktopBridgeAPI {
  isElectron: () => boolean;
  getPlatform: () => Promise<string>;
  getActiveWindow: () => Promise<ActiveWindowInfo | null>;
  startMonitoring: (
    config: SupervisionConfig
  ) => Promise<{ ok: boolean; error?: string }>;
  stopMonitoring: () => Promise<{ ok: boolean }>;
  onMonitorEvent: (cb: (event: MonitorEventPayload) => void) => () => void;
  toggleFloatingHud: (
    open?: boolean
  ) => Promise<{ ok: boolean; open: boolean }>;
  syncHudState: (payload: HudStatePayload) => Promise<void>;
  onHudState: (cb: (payload: HudStatePayload) => void) => () => void;
  enterExamLock: (payload: ExamLockPayload) => Promise<{ ok: boolean }>;
  exitExamLock: () => Promise<{ ok: boolean }>;
  onTriggerExamLock: (cb: (payload: ExamLockPayload) => void) => () => void;
  onEmergencyEscape: (cb: () => void) => () => void;
  loadState: () => Promise<StudyAppState | null>;
  saveState: (state: StudyAppState) => Promise<{ ok: boolean; error?: string }>;
  runGeminiCli: (
    prompt: string,
    commandOrOptions?: string | GeminiCliRunOptions
  ) => Promise<GeminiCliResult>;
  inspectGeminiCli: (command?: string) => Promise<GeminiCliInspectResult>;
  installGeminiCli: () => Promise<GeminiCliInstallResult>;
  launchGeminiCliLogin: (command?: string) => Promise<GeminiCliLoginResult>;
  enforceFocusAction: (
    action: EnforceFocusAction
  ) => Promise<{ ok: boolean; error?: string }>;
  setAutoLaunch: (
    enabled: boolean
  ) => Promise<{ ok: boolean; enabled: boolean; message?: string }>;
  toggleHostsBlock: (
    enabled: boolean,
    domains?: string[]
  ) => Promise<{ ok: boolean; active: boolean; message?: string }>;
  selectLocalFolder: () => Promise<{
    ok: boolean;
    path?: string;
    canceled?: boolean;
    message?: string;
  }>;
  scanLocalFolder: (folderPath: string) => Promise<LocalVaultScanResult>;
  readLocalFile: (absolutePath: string) => Promise<LocalVaultReadResult>;
  writeLocalMarkdown: (
    folderPath: string,
    relativeFileName: string,
    content: string
  ) => Promise<{ ok: boolean; savedPath?: string; message?: string }>;
  openPathInExplorer: (
    targetPath: string
  ) => Promise<{ ok: boolean; message?: string }>;
  sendWebhookRequest: (
    url: string,
    body: unknown,
    headers?: Record<string, string>
  ) => Promise<{ ok: boolean; status?: number; message: string }>;
  showDesktopNotification: (
    payload: DesktopNotificationPayload
  ) => Promise<{ ok: boolean }>;
  cloudSyncRequest: (
    req: CloudSyncHttpRequest
  ) => Promise<CloudSyncHttpResponse>;
  getSystemIdleSeconds: () => Promise<number>;
  onSystemPowerEvent: (cb: (event: SystemPowerEventType) => void) => () => void;
  listStateBackups: () => Promise<StateBackupSnapshotInfo[]>;
  restoreStateBackup: (
    fileName: string
  ) => Promise<{ ok: boolean; state?: StudyAppState; error?: string }>;
  startLanSnapSession: (
    targetKind: LanSnapTargetKind
  ) => Promise<{ ok: boolean; session?: LanSnapSessionInfo; error?: string }>;
  stopLanSnapSession: (sessionId?: string) => Promise<{ ok: boolean }>;
  onLanSnapPhotoReceived: (
    cb: (payload: LanSnapPhotoPayload) => void
  ) => () => void;
  syncLanFsrsDueCards: (
    snapshot: LanFsrsDueSnapshot
  ) => Promise<{ ok: boolean; dueCount: number }>;
  onLanFsrsReviewed: (
    cb: (payload: LanFsrsReviewedEvent) => void
  ) => () => void;
  syncLanCompanionSnapshot: (
    snapshot: LanCompanionSnapshot
  ) => Promise<{ ok: boolean; dueMistakes: number; taskCount: number }>;
  onLanCompanionMutation: (
    cb: (payload: LanCompanionSyncBatchEvent) => void
  ) => () => void;
  setMinimizeToTray: (
    enabled: boolean
  ) => Promise<{ ok: boolean; enabled: boolean }>;
  getTrayStatus: () => Promise<TrayStatusInfo>;
  onTrayAction: (cb: (action: TrayActionType) => void) => () => void;
  triggerScreenSnip: (
    suggestedTarget?: 'paper_mistake' | 'scratchpad_grade'
  ) => Promise<{ ok: boolean; canceled?: boolean; message?: string }>;
  getScreenSnipStatus: () => Promise<ScreenSnipStatus>;
  setScreenSnipShortcut: (shortcut: string) => Promise<ScreenSnipStatus>;
  onScreenSnipCaptured: (cb: (payload: ScreenSnipPayload) => void) => () => void;
  getBrowserBridgeStatus: () => Promise<BrowserBridgeStatus>;
  regenerateBrowserBridgeToken: () => Promise<BrowserBridgeStatus>;
  syncBrowserBridgeFocusState: (payload: {
    active: boolean;
    remainingSeconds: number;
    taskTitle: string;
    blacklistDomains: string[];
    studyTitleWhitelist: string[];
  }) => Promise<{ ok: boolean }>;
  onBrowserNoteCaptured: (
    cb: (payload: BrowserNoteCapturePayload) => void
  ) => () => void;
}

// ============================================================================
// AI & Planner Helper Contracts
// ============================================================================

export interface CourseImportInput {
  courseName: string;
  shortName?: string;
  category?: CourseCategory;
  examDate?: string;
  dailyMinutes?: number;
  syllabusText: string;
  color?: string;
  parsedDocument?: ParsedDocumentResult;
}

export interface CourseImportResult {
  course: Course;
  nodes: KnowledgeNode[];
  questions: Question[];
  providerUsed: AiProvider;
  notes: string;
  attribution?: AiRuntimeAttribution;
}

export interface AiConnectionTestResult {
  ok: boolean;
  provider: AiProvider;
  latencyMs: number;
  message: string;
  attribution?: AiRuntimeAttribution;
  errorCategory?: GeminiErrorCategory;
  rawErrorSnippet?: string;
}

export interface QuizGradingSummary {
  answers: Record<string, AnswerRecord>;
  totalScore: number;
  passed: boolean;
  attribution?: AiRuntimeAttribution;
}

export interface WorkloadMetrics {
  date: string;
  budgetMinutes: number;
  plannedMinutes: number;
  completedMinutes: number;
  remainingMinutes: number;
  overdueCount: number;
  dueReviewCount: number;
  unresolvedMistakeCount: number;
  utilizationPct: number;
  byCategory: Record<
    TaskCategory,
    { count: number; minutes: number; completed: number }
  >;
}

declare global {
  interface Window {
    qingheDesktop?: DesktopBridgeAPI;
  }
}
