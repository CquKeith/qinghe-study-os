import type React from 'react';
import { createFreshFormalStudyState } from '../../data/seedData';
import { DEFAULT_GEMINI_BASE_URL } from '../../services/aiAgent';
import { calculateRetrievability } from '../../services/fsrs';
import type { RagBuildSourceItem } from '../../services/localRag';
import { addDays } from '../../services/planner';
import type {
  ActiveWindowInfo,
  AiConfig,
  AiRuntimeAttribution,
  BrowserBridgeStatus,
  Course,
  CourseCategory,
  DailyStat,
  ErrorReason,
  FlashcardItem,
  HeatmapDayEntry,
  KnowledgeNode,
  LocalVaultFileExt,
  MemoryRescueSummary,
  MistakeErrorTag,
  Question,
  QuestionSubjectKind,
  QuizSession,
  StudentProfile,
  StudyAppState,
  SupervisionLevel,
  ToastMessage,
} from '../../types';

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

export type PushToastFn = (toast: Omit<ToastMessage, 'id' | 'createdAt'>) => void;
export type SetStudyStateFn = React.Dispatch<React.SetStateAction<StudyAppState>>;

export const SUPERVISION_RANK: Record<SupervisionLevel, number> = {
  gentle: 1,
  focus: 2,
  exam_lock: 3,
};

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function isWhitelistedVideoLecture(win: ActiveWindowInfo | null | undefined): boolean {
  if (!win || win.classification !== 'whitelist') return false;
  if (win.matchedStudyKeyword || win.matchedRule?.startsWith('study_title:')) {
    return true;
  }
  const combined = `${win.appName || ''} ${win.windowTitle || ''} ${win.url || ''}`;
  return /(bilibili|youtube|网课|公开课|视频|讲义|课程|mooc|icourse|哔哩哔哩)/i.test(
    combined
  );
}

export function stripOuterLatexDelimiters(raw?: string): string | undefined {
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

export function computeMemoryRescueSummary(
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

export function patchHeatmapDay(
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

export function errorReasonToTag(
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

export const SUPPORTED_VAULT_EXTS = new Set<LocalVaultFileExt>([
  'pdf',
  'docx',
  'pptx',
  'md',
  'txt',
  'markdown',
  'png',
  'jpg',
  'jpeg',
  'webp',
]);

const IMAGE_VAULT_EXTS = new Set<string>(['png', 'jpg', 'jpeg', 'webp']);

export function isImageVaultExt(ext: string): boolean {
  return IMAGE_VAULT_EXTS.has(ext.toLowerCase());
}

export function getMimeTypeForExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'pdf':
      return 'application/pdf';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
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

export function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim() || fileName;
}

export function decodeBase64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const cleaned = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const binary = atob(cleaned);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function readBrowserFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('读取本地图片失败'));
    reader.readAsDataURL(file);
  });
}

export function inferCourseCategoryFromText(text: string): CourseCategory {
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

export function normalizePromptKey(prompt: string): string {
  return (prompt || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function upsertDailyStat(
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

export function recordQuizActivity(state: StudyAppState, dateKey: string) {
  const heatmapHistory = patchHeatmapDay(state.heatmapHistory, dateKey, { quizzesDone: 1 });
  return {
    heatmapHistory,
    studentProfile: updateStreakOnActivity(
      state.studentProfile, state.heatmapHistory, heatmapHistory, dateKey
    ),
  };
}

export function isHeatmapEntryActive(entry?: HeatmapDayEntry): boolean {
  return Boolean(
    entry &&
      (entry.focusMinutes > 0 ||
        entry.tasksDone > 0 ||
        entry.quizzesDone > 0 ||
        entry.vocabDone > 0)
  );
}

export function updateStreakOnActivity(
  prevProfile: StudentProfile,
  prevHeatmap: Record<string, HeatmapDayEntry>,
  nextHeatmap: Record<string, HeatmapDayEntry>,
  todayKey: string
): StudentProfile {
  const active = isHeatmapEntryActive(nextHeatmap[todayKey]);
  if (isHeatmapEntryActive(prevHeatmap[todayKey]) === active) return prevProfile;

  const previous = prevProfile.streakDays || 0;
  if (!active) {
    if (previous > 1 && !Object.values(nextHeatmap).some(isHeatmapEntryActive)) return prevProfile;
    // Undoing the day's only completed task must also undo its check-in.
    return { ...prevProfile, streakDays: Math.max(0, previous - 1) };
  }

  // A single phone sync can add several days. Extend only a contiguous run.
  let streakDays = 1;
  let day = addDays(todayKey, -1);
  while (isHeatmapEntryActive(nextHeatmap[day]) && !isHeatmapEntryActive(prevHeatmap[day])) {
    streakDays += 1;
    day = addDays(day, -1);
  }
  if (isHeatmapEntryActive(prevHeatmap[day])) {
    streakDays += Math.max(1, previous);
  } else if (previous > 0 && !Object.values(prevHeatmap).some(isHeatmapEntryActive)) {
    // Old archives without dated activity cannot prove either a gap or an extra day.
    streakDays = Math.max(streakDays, previous);
  }
  return { ...prevProfile, streakDays };
}

export const DEFAULT_BROWSER_BRIDGE_STATUS: BrowserBridgeStatus = {
  running: false,
  port: 47821,
  baseUrl: 'http://127.0.0.1:47821',
  token: '',
  connectedExtensions: 0,
  capturedNotesCount: 0,
  isDesktopLive: false,
};

export function formatVideoTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function buildCurriculumRagSources(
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

export function hydrateArsenalFlashcards(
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

export function deduplicateArsenalQuestions(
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

export function createInitialSeedWithHonestAi(
  baseState?: StudyAppState
): StudyAppState {
  const seed = baseState ?? createFreshFormalStudyState();
  return {
    ...seed,
    interviewRecords: Array.isArray(seed.interviewRecords) ? seed.interviewRecords : [],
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

export function mergeAiConfigWithHonestStatus(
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

export function applyAiAttributionToConfig(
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
