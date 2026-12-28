// ============================================================================
// 青禾学律 · QingHe StudyOS v3.5.0 — 本周备考战报高颜值长图 PNG 渲染引擎
// 纯前端本地 HiDPI (2x: 1080x1840) HTML5 Canvas 精绘，零水印、零 Emoji、零 AI 紫光
// ============================================================================

import { calculateRetrievability, isFlashcardDue } from './fsrs';
import { buildMistakeDnaClusters, getDominantMistakeCluster } from './mistakeDna';
import { addDays, daysBetween, formatDateKey } from './planner';
import type {
  BotanicalSpecies,
  BotanicalStageId,
  Course,
  ProfileMode,
  StudyAppState,
  StudyStage,
} from '../types';

export type ReportCardTheme = 'light' | 'dark';

export const REPORT_CANVAS_LOGICAL_WIDTH = 540;
export const REPORT_CANVAS_LOGICAL_HEIGHT = 920;
export const REPORT_CANVAS_SCALE = 2; // Output: 1080 x 1840 crisp PNG

export type SubjectSlotKey = 'math2' | 'english1' | 'biology' | 'politics' | 'other';

export interface WeeklySubjectMasteryItem {
  courseId: string;
  key: SubjectSlotKey;
  shortName: string;
  fullName: string;
  masteryPct: number;
  targetMasteryPct: number;
  masteredNodes: number;
  totalNodes: number;
  unresolvedMistakes: number;
}

export type WeeklyActionCategory =
  | 'zero_start'
  | 'critical_memory'
  | 'mistake_clearing'
  | 'pace_catchup'
  | 'weak_subject'
  | 'momentum_advance';

export interface WeeklyActionRecommendation {
  category: WeeklyActionCategory;
  badge: string;
  title: string;
  detail: string;
  targetSubject: string;
  estimatedMinutes: number;
}

export interface WeeklyBotanicalSnapshot {
  species: BotanicalSpecies;
  speciesName: string;
  latinName: string;
  specimenCode: string;
  scaleLabel: string;
  stageId: BotanicalStageId;
  stageIndex: number;
  stageRoman: string;
  stageName: string;
  latinPhase: string;
  vitality: 'hydrated' | 'needs_water';
  vitalityLabel: string;
  growthPoints: number;
  overallProgressPct: number;
  nextStageName: string | null;
  pointsToNextStage: number;
  stageNote: string;
}

export interface WeeklyReportMetrics {
  studentName: string;
  guardianName: string;
  targetUniversity: string;
  targetMajor: string;
  examCohort: string;
  targetHeadline: string;
  studyStageLabel: string;
  profileMode: ProfileMode;

  generatedDateKey: string;
  generatedDateLabel: string;
  examTargetDate: string;
  daysUntilExam: number;
  currentWeekNumber: number;
  totalWeeks: number;
  weekBadgeLabel: string;
  weekDateRangeLabel: string;
  calendarPhaseLabel: string;

  isZeroStart: boolean;
  weeklyFocusMinutes: number;
  weeklyFocusHours: number;
  weeklyTargetMinutes: number;
  weeklyTargetPct: number;
  weeklyActiveDays: number;
  streakDays: number;
  disciplineScore: number;
  weeklyBreakages: number;

  flashcardsTotal: number;
  flashcardsMastered: number;
  flashcardsReviewedThisWeek: number;
  flashcardsDueCount: number;
  mistakesTotal: number;
  mistakesCleared: number;
  mistakesPending: number;
  weeklyTasksDone: number;
  weeklyQuizzesDone: number;
  overdueRescueCount: number;

  subjectMasteries: WeeklySubjectMasteryItem[];
  overallMasteryPct: number;

  botanical: WeeklyBotanicalSnapshot;
  nextWeekTopAction: WeeklyActionRecommendation;
  closingQuote: string;
}

export interface WeeklyReportPngArtifact {
  dataUrl: string;
  blob: Blob;
  fileName: string;
  width: number;
  height: number;
  theme: ReportCardTheme;
}

/** Only these aggregates and the student's own words may enter the family preview. */
export function buildBrotherWeeklyNote(metrics: WeeklyReportMetrics, help: string): string {
  const end = metrics.generatedDateKey;
  const lines = [
    `哥哥，这是我最近 7 天的学习进度（${addDays(end, -6)} 至 ${end}）。`,
    `我专注了 ${metrics.weeklyFocusMinutes} 分钟，完成了 ${metrics.weeklyTasksDone} 项任务和 ${metrics.weeklyQuizzesDone} 次测验，复习了 ${metrics.flashcardsReviewedThisWeek} 张闪卡。`,
  ];
  if (help.trim()) lines.push(help.trim());
  return lines.join('\n');
}

export interface WeeklyReportDownloadResult {
  ok: boolean;
  fileName: string;
  message: string;
}

export interface WeeklyReportClipboardResult {
  ok: boolean;
  supported: boolean;
  reason?: 'unsupported' | 'permission_denied' | 'render_error';
  message: string;
}

/**
 * Minimal structural subset of HTMLCanvasElement so unit tests can pass
 * lightweight Canvas 2D mocks in Node without DOM dependencies.
 */
export interface CanvasLike {
  width: number;
  height: number;
  getContext(contextId: '2d'): CanvasRenderingContext2D | null;
  toDataURL?: (type?: string, quality?: number) => string;
  toBlob?: (
    callback: (blob: Blob | null) => void,
    type?: string,
    quality?: number
  ) => void;
}

// ============================================================================
// Constants & Botanical Specs (aligned with MilestoneCalendarCard & BotanicalGreenhouseCard)
// ============================================================================

const DEFAULT_EXAM_DATE = '2027-12-18';
const TOTAL_WEEKS = 51;
const TOTAL_PLAN_DAYS = TOTAL_WEEKS * 7; // 357 days
const RECENT_ESCAPE_WINDOW_MS = 48 * 60 * 60 * 1000;

const STUDY_STAGE_LABELS: Record<StudyStage, string> = {
  foundation: '基础阶段',
  reinforcement: '强化阶段',
  sprint: '冲刺阶段',
};

interface CalendarPhaseSpec {
  id: 'foundation' | 'reinforcement' | 'past_papers' | 'sprint';
  label: string;
  weekStart: number;
  weekEnd: number;
}

const CALENDAR_PHASES: readonly CalendarPhaseSpec[] = [
  { id: 'foundation', label: '基础夯实', weekStart: 1, weekEnd: 18 },
  { id: 'reinforcement', label: '强化突破', weekStart: 19, weekEnd: 34 },
  { id: 'past_papers', label: '真题刷透', weekStart: 35, weekEnd: 45 },
  { id: 'sprint', label: '冲刺押题', weekStart: 46, weekEnd: 51 },
];

interface BotanicalStageDef {
  id: BotanicalStageId;
  index: number;
  roman: string;
  label: string;
  latinPhase: string;
  minPoints: number;
  arabidopsisNote: string;
  riceNote: string;
}

const BOTANICAL_STAGES: readonly BotanicalStageDef[] = [
  {
    id: 'seed',
    index: 0,
    roman: 'I',
    label: '萌发期',
    latinPhase: 'Germination',
    minPoints: 0,
    arabidopsisNote: '种皮吸水破壳，胚根向下扎稳，静待首批专注与背词唤醒生长节律。',
    riceNote: '颖果吸胀露白，胚芽鞘初生，静待开启每日稳步备考节律。',
  },
  {
    id: 'cotyledon',
    index: 1,
    roman: 'II',
    label: '子叶展开',
    latinPhase: 'Cotyledon Expansion',
    minPoints: 100,
    arabidopsisNote: '下胚轴挺立、双子叶水平舒展，已初步建立稳定光合与记忆闭环。',
    riceNote: '纤细真叶突破胚芽鞘舒展，平行叶脉清晰，步入基础夯实节奏。',
  },
  {
    id: 'rosette',
    index: 2,
    roman: 'III',
    label: '莲座叶期',
    latinPhase: 'Rosette Vegetative',
    minPoints: 280,
    arabidopsisNote: '基生叶呈螺旋莲座铺展，正持续积蓄数二与英一核心知识能量。',
    riceNote: '多蘖成丛、叶鞘紧实，四科知识网络初步成型并稳定扩容。',
  },
  {
    id: 'bolting',
    index: 3,
    roman: 'IV',
    label: '抽薹期',
    latinPhase: 'Bolting Elongation',
    minPoints: 600,
    arabidopsisNote: '主花序轴迅速拔节抽薹，茎生叶错落护茎，进入强化提分窗口。',
    riceNote: '节间伸长拔节、剑叶挺立，幼穗孕育，正冲刺真题综合输出力。',
  },
  {
    id: 'flowering',
    index: 4,
    roman: 'V',
    label: '盛花期',
    latinPhase: 'Anthesis & Flowering',
    minPoints: 1050,
    arabidopsisNote: '总状花序簇生十字白花，全真模考与专题复盘全面绽放。',
    riceNote: '圆锥稻穗齐抽扬花，四科模拟步入高稳态输出期。',
  },
  {
    id: 'silique',
    index: 5,
    roman: 'VI',
    label: '结荚上岸',
    latinPhase: 'Silique Maturation',
    minPoints: 1600,
    arabidopsisNote: '修长角果饱满昂扬，籽粒清晰可辨，以最佳状态奔赴初试考场。',
    riceNote: '饱满稻穗沉甸满仓，日积月累凝成考场从容，静待金榜题名。',
  },
];

const BOTANICAL_SPECIES_INFO: Record<
  BotanicalSpecies,
  { name: string; latinName: string; specimenCode: string; scaleLabel: string }
> = {
  arabidopsis: {
    name: '拟南芥',
    latinName: 'Arabidopsis thaliana',
    specimenCode: 'NJU-BIO · AT-Col0',
    scaleLabel: '10 mm',
  },
  rice: {
    name: '青禾水稻',
    latinName: 'Oryza sativa L.',
    specimenCode: 'QH-OS · Nipponbare',
    scaleLabel: '5 cm',
  },
};

const CANONICAL_SUBJECT_SLOTS: ReadonlyArray<{
  key: Exclude<SubjectSlotKey, 'other'>;
  courseId: string;
  category: Course['category'];
  fallbackShortName: string;
  fallbackFullName: string;
  defaultTarget: number;
}> = [
  {
    key: 'math2',
    courseId: 'course-math2',
    category: 'kaoyan_math',
    fallbackShortName: '数学二',
    fallbackFullName: '考研数学二',
    defaultTarget: 85,
  },
  {
    key: 'english1',
    courseId: 'course-eng1',
    category: 'kaoyan_english',
    fallbackShortName: '英语一',
    fallbackFullName: '考研英语一',
    defaultTarget: 82,
  },
  {
    key: 'biology',
    courseId: 'course-nju-bio',
    category: 'kaoyan_major',
    fallbackShortName: '南大生物',
    fallbackFullName: '南京大学生物学',
    defaultTarget: 85,
  },
  {
    key: 'politics',
    courseId: 'course-politics',
    category: 'kaoyan_politics',
    fallbackShortName: '政治',
    fallbackFullName: '考研政治',
    defaultTarget: 78,
  },
];

// ============================================================================
// Pure Safe Helpers
// ============================================================================

function safeFinite(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function safeNonNegInt(value: unknown, fallback = 0): number {
  return Math.max(0, Math.round(safeFinite(value, fallback)));
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function parseDateKeySafe(raw: string | undefined, fallback: string): Date {
  const candidate =
    typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())
      ? raw.trim()
      : fallback;
  const [y, m, d] = candidate.split('-').map((n) => Number(n));
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (Number.isNaN(dt.getTime())) {
    const [fy, fm, fd] = fallback.split('-').map((n) => Number(n));
    return new Date(fy, (fm || 1) - 1, fd || 1);
  }
  return dt;
}

function addDaysLocal(base: Date, deltaDays: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
}

function formatShortMD(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function formatChineseDate(date: Date): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function isWithinWindowMs(
  iso: string | null | undefined,
  nowMs: number,
  windowMs: number
): boolean {
  if (!iso || typeof iso !== 'string') return false;
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return false;
  const diff = nowMs - ts;
  return diff >= -86_400_000 && diff <= windowMs;
}

function getCalendarPhase(weekNumber: number): CalendarPhaseSpec {
  for (const phase of CALENDAR_PHASES) {
    if (weekNumber >= phase.weekStart && weekNumber <= phase.weekEnd) {
      return phase;
    }
  }
  return CALENDAR_PHASES[CALENDAR_PHASES.length - 1];
}

function normalizeSubjectDisplayShortName(
  slotKey: SubjectSlotKey,
  course?: Course
): string {
  if (slotKey === 'math2') return '数学二';
  if (slotKey === 'english1') return '英语一';
  if (slotKey === 'biology') return '南大生物';
  if (slotKey === 'politics') return '政治';
  return course?.shortName?.trim() || course?.name?.trim() || '选修科目';
}

// ============================================================================
// 1. Pure Weekly Report Metrics Engine
// ============================================================================

export function computeWeeklyReportMetrics(
  state: StudyAppState,
  now: Date = new Date()
): WeeklyReportMetrics {
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  const nowMs = safeNow.getTime();
  const generatedDateKey = formatDateKey(safeNow);
  const generatedDateLabel = formatChineseDate(safeNow);

  const profile = state?.studentProfile;
  const studentName = profile?.name?.trim() || '青禾研友';
  const guardianName = state?.webhookConfig?.guardianName?.trim() || '哥哥';
  const targetUniversity = profile?.targetUniversity?.trim() || '南京大学';
  const targetMajor = profile?.targetMajor?.trim() || '生物学';
  const examCohort = profile?.examCohort?.trim() || '28 考研';
  const targetHeadline = `${examCohort} · ${targetUniversity}${targetMajor}`;
  const studyStage: StudyStage =
    profile?.studyStage && profile.studyStage in STUDY_STAGE_LABELS
      ? profile.studyStage
      : 'foundation';
  const studyStageLabel = STUDY_STAGE_LABELS[studyStage];
  const profileMode: ProfileMode = state?.profileMode === 'demo' ? 'demo' : 'formal';

  // --- 357-Day · 51-Week Calendar & Countdown ---
  const examDateObj = parseDateKeySafe(profile?.examTargetDate, DEFAULT_EXAM_DATE);
  const examTargetDate = formatDateKey(examDateObj);
  const planStartObj = addDaysLocal(examDateObj, -(TOTAL_PLAN_DAYS - 1));
  const planStartDate = formatDateKey(planStartObj);

  const rawDaysUntil = daysBetween(generatedDateKey, examTargetDate);
  const daysUntilExam = Number.isFinite(rawDaysUntil) ? Math.max(0, rawDaysUntil) : 0;

  const rawElapsed = daysBetween(planStartDate, generatedDateKey);
  const elapsedDays = Number.isFinite(rawElapsed) ? rawElapsed : 0;
  const currentWeekNumber =
    elapsedDays < 0
      ? 1
      : elapsedDays >= TOTAL_PLAN_DAYS
        ? TOTAL_WEEKS
        : Math.floor(elapsedDays / 7) + 1;

  const weekStartObj = addDaysLocal(planStartObj, (currentWeekNumber - 1) * 7);
  const weekEndObj = addDaysLocal(weekStartObj, 6);
  const weekDateRangeLabel = `${formatShortMD(formatDateKey(weekStartObj))}–${formatShortMD(
    formatDateKey(weekEndObj)
  )}`;
  const calendarPhase = getCalendarPhase(currentWeekNumber);
  const weekBadgeLabel = `第 W${currentWeekNumber} 周 / ${TOTAL_WEEKS}`;

  // --- Aggregate Daily Study Records ---
  const dayRecordMap = new Map<
    string,
    {
      focusMinutes: number;
      tasksDone: number;
      quizzesDone: number;
      vocabDone: number;
      breakages: number;
    }
  >();

  const mergeDay = (
    dateKey: string,
    focusMinutes: number,
    tasksDone: number,
    quizzesDone: number,
    vocabDone: number,
    breakages: number
  ) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    const prev = dayRecordMap.get(dateKey);
    const nextFocus = Math.max(0, safeFinite(focusMinutes));
    const nextTasks = Math.max(0, safeFinite(tasksDone));
    const nextQuizzes = Math.max(0, safeFinite(quizzesDone));
    const nextVocab = Math.max(0, safeFinite(vocabDone));
    const nextBreakages = Math.max(0, safeFinite(breakages));
    if (!prev) {
      dayRecordMap.set(dateKey, {
        focusMinutes: nextFocus,
        tasksDone: nextTasks,
        quizzesDone: nextQuizzes,
        vocabDone: nextVocab,
        breakages: nextBreakages,
      });
    } else {
      dayRecordMap.set(dateKey, {
        focusMinutes: Math.max(prev.focusMinutes, nextFocus),
        tasksDone: Math.max(prev.tasksDone, nextTasks),
        quizzesDone: Math.max(prev.quizzesDone, nextQuizzes),
        vocabDone: Math.max(prev.vocabDone, nextVocab),
        breakages: Math.max(prev.breakages, nextBreakages),
      });
    }
  };

  if (state?.heatmapHistory && typeof state.heatmapHistory === 'object') {
    for (const [dk, entry] of Object.entries(state.heatmapHistory)) {
      if (!entry) continue;
      mergeDay(
        dk,
        safeFinite(entry.focusMinutes),
        safeFinite(entry.tasksDone),
        safeFinite(entry.quizzesDone),
        safeFinite(entry.vocabDone),
        safeFinite(entry.breakages)
      );
    }
  }

  if (Array.isArray(state?.dailyStats)) {
    for (const stat of state.dailyStats) {
      if (!stat?.date) continue;
      mergeDay(
        stat.date,
        safeFinite(stat.focusMinutes),
        safeFinite(stat.tasksCompleted),
        0,
        0,
        0
      );
    }
  }

  // Merge completed tasks grouped by date as a floor
  const completedTaskByDate = new Map<string, { minutes: number; count: number }>();
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  for (const task of tasks) {
    if (task?.status !== 'completed') continue;
    const dk =
      typeof task.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(task.date)
        ? task.date
        : generatedDateKey;
    const prev = completedTaskByDate.get(dk) ?? { minutes: 0, count: 0 };
    completedTaskByDate.set(dk, {
      minutes: prev.minutes + Math.max(0, safeFinite(task.actualMinutes)),
      count: prev.count + 1,
    });
  }
  for (const [dk, info] of completedTaskByDate.entries()) {
    mergeDay(dk, info.minutes, info.count, 0, 0, 0);
  }

  // Rolling 7-day window (today - 6 .. today) for weekly telemetry
  const todayLocal = new Date(
    safeNow.getFullYear(),
    safeNow.getMonth(),
    safeNow.getDate()
  );
  const rolling7Keys = new Set<string>();
  let weeklyFocusMinutes = 0;
  let weeklyActiveDays = 0;
  let weeklyTasksDone = 0;
  let weeklyQuizzesDone = 0;
  let weeklyVocabFromHeatmap = 0;
  let weeklyBreakagesFromHeatmap = 0;

  for (let offset = -6; offset <= 0; offset += 1) {
    const dk = formatDateKey(addDaysLocal(todayLocal, offset));
    rolling7Keys.add(dk);
    const rec = dayRecordMap.get(dk);
    if (rec) {
      weeklyFocusMinutes += rec.focusMinutes;
      weeklyTasksDone += rec.tasksDone;
      weeklyQuizzesDone += rec.quizzesDone;
      weeklyVocabFromHeatmap += rec.vocabDone;
      weeklyBreakagesFromHeatmap += rec.breakages;
      if (rec.focusMinutes > 0 || rec.tasksDone > 0 || rec.vocabDone > 0 || rec.quizzesDone > 0) {
        weeklyActiveDays += 1;
      }
    }
  }

  // Add live active focus session minutes if running right now
  const liveElapsedMinutes =
    state?.focus?.isActive && safeFinite(state.focus.elapsedSeconds) > 0
      ? Math.floor(safeFinite(state.focus.elapsedSeconds) / 60)
      : 0;
  weeklyFocusMinutes = Math.max(0, Math.round(weeklyFocusMinutes + liveElapsedMinutes));
  if (liveElapsedMinutes > 0 && weeklyActiveDays === 0) {
    weeklyActiveDays = 1;
  }

  const weeklyFocusHours = Math.round((weeklyFocusMinutes / 60) * 10) / 10;

  // Weekly quizzes fallback from examReports within 7 days
  const examReports = Array.isArray(state?.examReports) ? state.examReports : [];
  const inReportDays = (iso?: string | null) =>
    !!iso && rolling7Keys.has(formatDateKey(new Date(iso)));
  const recentExamReportCount = examReports.filter(
    (r) => r.date ? rolling7Keys.has(r.date) : inReportDays(r.createdAt)
  ).length;
  weeklyQuizzesDone = Math.max(
    safeNonNegInt(weeklyQuizzesDone),
    recentExamReportCount
  );

  // Weekly breakages from breakageLogs within 7 days
  const breakageLogs = Array.isArray(state?.breakageLogs) ? state.breakageLogs : [];
  const recentBreakageLogCount = breakageLogs.filter((b) =>
    isWithinWindowMs(b?.timestamp, nowMs, 7 * 86_400_000)
  ).length;
  const weeklyBreakages = Math.max(
    safeNonNegInt(weeklyBreakagesFromHeatmap),
    recentBreakageLogCount
  );

  const dailyBudgetMinutes = clamp(
    Math.round(safeFinite(state?.supervision?.dailyBudgetMinutes, 240)),
    60,
    720
  );
  const weeklyTargetMinutes = dailyBudgetMinutes * 6;
  const weeklyTargetPct =
    weeklyTargetMinutes > 0
      ? clamp(Math.round((weeklyFocusMinutes / weeklyTargetMinutes) * 100), 0, 150)
      : 0;

  const streakDays = safeNonNegInt(profile?.streakDays, 0);
  const disciplineScore = clamp(
    Math.round(safeFinite(profile?.disciplineScore, 100)),
    0,
    100
  );

  // --- Four-Subject Mastery ---
  const courses = Array.isArray(state?.courses) ? state.courses : [];
  const nodes = Array.isArray(state?.nodes) ? state.nodes : [];
  const mistakes = Array.isArray(state?.mistakes) ? state.mistakes : [];
  const flashcards = Array.isArray(state?.flashcards) ? state.flashcards : [];
  const questions = Array.isArray(state?.questions) ? state.questions : [];

  const matchedCourseIds = new Set<string>();
  const subjectMasteries: WeeklySubjectMasteryItem[] = CANONICAL_SUBJECT_SLOTS.map(
    (slot) => {
      const course =
        courses.find((c) => c.id === slot.courseId) ||
        courses.find(
          (c) => c.category === slot.category && !matchedCourseIds.has(c.id)
        );
      const cid = course?.id ?? slot.courseId;
      if (course) matchedCourseIds.add(course.id);

      const courseNodes = nodes.filter((n) => n.courseId === cid);
      const totalNodes = courseNodes.length;
      const masteredNodes = courseNodes.filter(
        (n) => safeFinite(n.mastery) >= 75
      ).length;
      const masteryPct =
        totalNodes > 0
          ? clamp(
              Math.round(
                courseNodes.reduce(
                  (sum, n) => sum + clamp(safeFinite(n.mastery), 0, 100),
                  0
                ) / totalNodes
              ),
              0,
              100
            )
          : 0;
      const unresolvedMistakes = mistakes.filter(
        (m) => m.courseId === cid && !m.resolved
      ).length;

      return {
        courseId: cid,
        key: slot.key,
        shortName: normalizeSubjectDisplayShortName(slot.key, course),
        fullName: course?.name || slot.fallbackFullName,
        masteryPct,
        targetMasteryPct: clamp(
          Math.round(safeFinite(course?.targetMastery, slot.defaultTarget)),
          40,
          100
        ),
        masteredNodes,
        totalNodes,
        unresolvedMistakes,
      };
    }
  );

  const overallMasteryPct =
    nodes.length > 0
      ? clamp(
          Math.round(
            nodes.reduce((sum, n) => sum + clamp(safeFinite(n.mastery), 0, 100), 0) /
              nodes.length
          ),
          0,
          100
        )
      : 0;

  // --- FSRS Flashcards & Mistakes ---
  const flashcardsTotal = flashcards.length;
  const flashcardsMastered = flashcards.filter(
    (c) =>
      c?.fsrs?.state === 'review' && safeFinite(c?.fsrs?.stability) >= 3.2
  ).length;
  const flashcardsReviewed7dByTimestamp = flashcards.filter(
    (c) =>
      safeFinite(c?.fsrs?.reps) > 0 &&
      inReportDays(c?.fsrs?.lastReviewedAt)
  ).length;
  const vocabReviewedToday = safeNonNegInt(state?.vocabReviewedToday, 0);
  const flashcardsReviewedThisWeek = Math.max(
    flashcardsReviewed7dByTimestamp,
    safeNonNegInt(weeklyVocabFromHeatmap),
    vocabReviewedToday
  );
  const flashcardsDueCount = flashcards.filter((c) => isFlashcardDue(c, safeNow)).length;

  const mistakesTotal = mistakes.length;
  const mistakesCleared = mistakes.filter((m) => Boolean(m.resolved)).length;
  const mistakesPending = mistakes.filter((m) => !m.resolved).length;

  // --- Botanical Growth Stage & Vitality (exact mirror of BotanicalGreenhouseCard) ---
  const species: BotanicalSpecies =
    state?.botanicalSpecies === 'rice' ? 'rice' : 'arabidopsis';
  const speciesMeta = BOTANICAL_SPECIES_INFO[species];

  const heatmapEntries = Object.values(state?.heatmapHistory || {});
  const totalHeatmapMinutes = heatmapEntries.reduce(
    (sum, d) => sum + Math.max(0, safeFinite(d?.focusMinutes)),
    0
  );
  const totalHeatmapTasks = heatmapEntries.reduce(
    (sum, d) => sum + Math.max(0, safeFinite(d?.tasksDone)),
    0
  );
  const totalHeatmapQuizzes = heatmapEntries.reduce(
    (sum, d) => sum + Math.max(0, safeFinite(d?.quizzesDone)),
    0
  );
  const totalHeatmapVocab = heatmapEntries.reduce(
    (sum, d) => sum + Math.max(0, safeFinite(d?.vocabDone)),
    0
  );
  const totalDailyStatsMinutes = (Array.isArray(state?.dailyStats)
    ? state.dailyStats
    : []
  ).reduce((sum, d) => sum + Math.max(0, safeFinite(d?.focusMinutes)), 0);
  const totalCompletedTaskMinutes = tasks
    .filter((t) => t?.status === 'completed')
    .reduce((sum, t) => sum + Math.max(0, safeFinite(t?.actualMinutes)), 0);
  const completedTasksCount = Math.max(
    totalHeatmapTasks,
    tasks.filter((t) => t?.status === 'completed').length
  );

  const totalFocusMinutes = Math.max(
    0,
    Math.round(
      Math.max(
        totalHeatmapMinutes,
        totalDailyStatsMinutes,
        totalCompletedTaskMinutes
      ) + liveElapsedMinutes
    )
  );

  const reviewedNodesCount = nodes.filter(
    (n) => safeFinite(n?.fsrs?.reps) > 0
  ).length;
  const reviewedFlashcardsCount = flashcards.filter(
    (c) => safeFinite(c?.fsrs?.reps) > 0
  ).length;
  const reviewedUnits =
    reviewedNodesCount +
    Math.max(
      reviewedFlashcardsCount,
      vocabReviewedToday,
      Math.min(300, totalHeatmapVocab)
    );

  const fullMockReportsCount = Array.isArray(state?.fullMockReports)
    ? state.fullMockReports.length
    : 0;
  const assessmentsDone =
    Math.max(examReports.length, totalHeatmapQuizzes) + fullMockReportsCount * 3;

  const focusPts = Math.floor(totalFocusMinutes / 20);
  const streakPts = streakDays * 14;
  const masteryPts = Math.round(overallMasteryPct * 6);
  const reviewPts = Math.min(260, Math.floor(reviewedUnits * 1.2));
  const assessmentPts = assessmentsDone * 25;
  const taskPts = Math.min(240, completedTasksCount * 3);

  const growthPoints = Math.max(
    0,
    focusPts + streakPts + masteryPts + reviewPts + assessmentPts + taskPts
  );

  let activeStage: BotanicalStageDef = BOTANICAL_STAGES[0];
  for (const stage of BOTANICAL_STAGES) {
    if (growthPoints >= stage.minPoints) {
      activeStage = stage;
    }
  }
  const nextStage = BOTANICAL_STAGES[activeStage.index + 1] ?? null;
  const pointsToNextStage = nextStage
    ? Math.max(0, nextStage.minPoints - growthPoints)
    : 0;
  const maxThreshold = BOTANICAL_STAGES[BOTANICAL_STAGES.length - 1].minPoints;
  const overallProgressPct = clamp(
    Math.round((growthPoints / Math.max(1, maxThreshold)) * 100),
    0,
    100
  );

  // Overdue FSRS critical memory rescue items
  const rescueThresholdPct = clamp(
    Math.round(safeFinite(state?.dailyContract?.memoryRescueThreshold, 70)),
    40,
    95
  );
  const rescueThreshold = rescueThresholdPct / 100;

  let overdueRescueCount = 0;
  let worstCriticalNodeTitle = '';
  let worstCriticalCourseId = '';
  let worstCriticalRetention = 1.01;

  for (const node of nodes) {
    if (
      safeFinite(node?.fsrs?.reps) > 0 &&
      node.fsrs.state !== 'new' &&
      Boolean(node.fsrs.lastReviewedAt)
    ) {
      const r = calculateRetrievability(node.fsrs, safeNow);
      if (Number.isFinite(r) && r < rescueThreshold) {
        overdueRescueCount += 1;
        if (r < worstCriticalRetention) {
          worstCriticalRetention = r;
          worstCriticalNodeTitle = node.title;
          worstCriticalCourseId = node.courseId;
        }
      }
    }
  }
  for (const card of flashcards) {
    if (
      safeFinite(card?.fsrs?.reps) > 0 &&
      card.fsrs.state !== 'new' &&
      Boolean(card.fsrs.lastReviewedAt)
    ) {
      const r = calculateRetrievability(card.fsrs, safeNow);
      if (Number.isFinite(r) && r < rescueThreshold) {
        overdueRescueCount += 1;
        if (!worstCriticalCourseId) {
          worstCriticalCourseId = card.courseId;
        }
      }
    }
  }

  const recentEscapeTimestamp = isWithinWindowMs(
    state?.focus?.emergencyEscapeUnlockedAt,
    nowMs,
    RECENT_ESCAPE_WINDOW_MS
  );
  const recentBreakage48h = breakageLogs.some((log) =>
    isWithinWindowMs(log?.timestamp, nowMs, RECENT_ESCAPE_WINDOW_MS)
  );
  const vitality: 'hydrated' | 'needs_water' =
    overdueRescueCount > 5 || recentEscapeTimestamp || recentBreakage48h
      ? 'needs_water'
      : 'hydrated';

  const botanical: WeeklyBotanicalSnapshot = {
    species,
    speciesName: speciesMeta.name,
    latinName: speciesMeta.latinName,
    specimenCode: speciesMeta.specimenCode,
    scaleLabel: speciesMeta.scaleLabel,
    stageId: activeStage.id,
    stageIndex: activeStage.index,
    stageRoman: activeStage.roman,
    stageName: activeStage.label,
    latinPhase: activeStage.latinPhase,
    vitality,
    vitalityLabel: vitality === 'hydrated' ? '生机充沛' : '亟待灌溉',
    growthPoints,
    overallProgressPct,
    nextStageName: nextStage?.label ?? null,
    pointsToNextStage,
    stageNote:
      species === 'rice' ? activeStage.riceNote : activeStage.arabidopsisNote,
  };

  // --- Zero-Start Detection ---
  const isZeroStart =
    weeklyFocusMinutes === 0 &&
    totalFocusMinutes === 0 &&
    overallMasteryPct === 0 &&
    flashcardsReviewedThisWeek === 0 &&
    flashcardsMastered === 0 &&
    mistakesTotal === 0 &&
    streakDays === 0;

  // --- Data-Driven Next-Week Top-1 High-ROI Action Prescription ---
  const courseShortLookup = new Map<string, string>();
  for (const s of subjectMasteries) {
    courseShortLookup.set(s.courseId, s.shortName);
  }
  for (const c of courses) {
    if (!courseShortLookup.has(c.id)) {
      courseShortLookup.set(c.id, c.shortName || c.name);
    }
  }

  // Sort subjects by mastery gap against target (largest gap first), prioritizing core subjects
  const sortedByGap = [...subjectMasteries].sort((a, b) => {
    const gapA = a.targetMasteryPct - a.masteryPct;
    const gapB = b.targetMasteryPct - b.masteryPct;
    if (gapB !== gapA) return gapB - gapA;
    return a.masteryPct - b.masteryPct;
  });
  const weakestSubject = sortedByGap[0] ?? {
    courseId: 'course-math2',
    key: 'math2' as const,
    shortName: '数学二',
    fullName: '考研数学二',
    masteryPct: 0,
    targetMasteryPct: 85,
    masteredNodes: 0,
    totalNodes: 0,
    unresolvedMistakes: 0,
  };
  const strongestSubject = [...subjectMasteries].sort(
    (a, b) => b.masteryPct - a.masteryPct
  )[0];
  const masterySpread =
    strongestSubject && weakestSubject
      ? strongestSubject.masteryPct - weakestSubject.masteryPct
      : 0;
  const weakestNode = nodes
    .filter((n) => n.courseId === weakestSubject.courseId)
    .sort((a, b) => safeFinite(a.mastery) - safeFinite(b.mastery))[0];

  let nextWeekTopAction: WeeklyActionRecommendation;

  if (isZeroStart) {
    nextWeekTopAction = {
      category: 'zero_start',
      badge: '启程首周 · 零压破冰',
      title: '先开启 1 节 45 分钟番茄专注，再完成 15 词早读热身',
      detail: `万事起头最珍贵。新档已备齐四科知识树与 FSRS 闪卡，下周不必追求完美排满，先从数学二首节基础节点或英语一 15 个高频词起跑，种下第一颗${botanical.speciesName}种子。`,
      targetSubject: '数学二 · 英语一',
      estimatedMinutes: 45,
    };
  } else if (overdueRescueCount >= 5 || botanical.vitality === 'needs_water') {
    const critCourseName =
      courseShortLookup.get(worstCriticalCourseId) || weakestSubject.shortName;
    const rescueFocusHint = worstCriticalNodeTitle
      ? `（含「${worstCriticalNodeTitle}」等）`
      : '';
    nextWeekTopAction = {
      category: 'critical_memory',
      badge: 'FSRS 临界抢救 · 最高 ROI',
      title: `优先抢救 ${Math.max(1, overdueRescueCount)} 项跌破 ${rescueThresholdPct}% 警戒线的记忆单元`,
      detail: `当前有 ${Math.max(1, overdueRescueCount)} 项核心节点/闪卡正滑向遗忘谷底${rescueFocusHint}。下周先花 25 分钟完成 FSRS 遗忘抢救，比彻底忘后再重学省时 3 倍，同时立刻为${botanical.speciesName}回润灌溉。`,
      targetSubject: critCourseName,
      estimatedMinutes: 25,
    };
  } else if (mistakesPending >= 3) {
    const dnaClusters = buildMistakeDnaClusters(
      mistakes,
      questions,
      courses,
      nodes
    );
    const dominant = getDominantMistakeCluster(dnaClusters);
    const domLabel = dominant?.label || '高频易错步骤';
    const domShare = dominant?.sharePct ?? 0;
    const domCourseId = dominant?.topCourseIds?.[0];
    const domCourseName =
      (domCourseId && courseShortLookup.get(domCourseId)) ||
      weakestSubject.shortName;

    nextWeekTopAction = {
      category: 'mistake_clearing',
      badge: '错题外科清零 · 稳提分',
      title: `先清零 ${mistakesPending} 道待攻克错题（首要诱因：${domLabel}）`,
      detail: `错题 DNA 显示近期失分集中在「${domLabel}」${
        domShare > 0 ? `（占比 ${domShare}%）` : ''
      }，重点涉及${domCourseName}。下周先安排 1 轮 30 分钟定向错题重算与步骤复核，把反复丢分点彻底焊死。`,
      targetSubject: domCourseName,
      estimatedMinutes: 30,
    };
  } else if (weeklyTargetPct < 60) {
    nextWeekTopAction = {
      category: 'pace_catchup',
      badge: '节律回稳 · 每日保底',
      title: `下周用「极简开工」先稳守每日 2 节深度番茄专注`,
      detail: `本周累计专注 ${weeklyFocusHours.toFixed(1)} 小时（完成周目标 ${weeklyTargetPct}%），备考长跑偶有波动很正常。下周不必一口补债，每天上午先锁定 90 分钟给「${weakestSubject.shortName}」，让连续打卡稳步回到正轨。`,
      targetSubject: weakestSubject.shortName,
      estimatedMinutes: 90,
    };
  } else if (
    weakestSubject.targetMasteryPct - weakestSubject.masteryPct >= 12 ||
    masterySpread >= 18
  ) {
    const gap = Math.max(1, weakestSubject.targetMasteryPct - weakestSubject.masteryPct);
    const nodeSnippet = weakestNode ? `，优先突破「${weakestNode.title}」` : '';
    nextWeekTopAction = {
      category: 'weak_subject',
      badge: '短板拉升 · 高 ROI 处方',
      title: `靶向补强「${weakestSubject.shortName}」（${weakestSubject.masteryPct}% → 目标 ${weakestSubject.targetMasteryPct}%）`,
      detail: `四科中「${weakestSubject.shortName}」距阶段目标尚有 ${gap} 个百分点提升空间${nodeSnippet}。下周每日倾斜 45 分钟配随堂验真闭环，补齐短板对总分拉升最直接。`,
      targetSubject: weakestSubject.shortName,
      estimatedMinutes: 45,
    };
  } else {
    nextWeekTopAction = {
      category: 'momentum_advance',
      badge: '稳态拔高 · 冲刺高分线',
      title: `趁势加码综合套卷与限时输出（已稳步连打 ${streakDays} 天）`,
      detail: `本周四科掌握均衡且专注达成 ${weeklyTargetPct}%，状态扎实稳健！下周安排 1 次限时综合周测或南大生物实验设计手写演练，把「看懂知识点」打磨成考场稳定的高分输出。`,
      targetSubject: '四科综合实战',
      estimatedMinutes: 60,
    };
  }

  // --- Warm Closing Quote ---
  const closingQuote = isZeroStart
    ? '每一粒种子都在安静蓄力，种下第一个番茄，时间会给出答案。'
    : streakDays >= 21
      ? `连续 ${streakDays} 天的笃定深耕，已在看不见的地方长出坚实根系。`
      : weeklyTargetPct >= 80
        ? '节律稳、复盘清，照这个配速走下去，每一步都在靠近南京大学。'
        : '不必焦虑一时快慢，把下周这件最高 ROI 的小事做实就是大进步。';

  return {
    studentName,
    guardianName,
    targetUniversity,
    targetMajor,
    examCohort,
    targetHeadline,
    studyStageLabel,
    profileMode,

    generatedDateKey,
    generatedDateLabel,
    examTargetDate,
    daysUntilExam,
    currentWeekNumber,
    totalWeeks: TOTAL_WEEKS,
    weekBadgeLabel,
    weekDateRangeLabel,
    calendarPhaseLabel: calendarPhase.label,

    isZeroStart,
    weeklyFocusMinutes,
    weeklyFocusHours,
    weeklyTargetMinutes,
    weeklyTargetPct,
    weeklyActiveDays,
    streakDays,
    disciplineScore,
    weeklyBreakages,

    flashcardsTotal,
    flashcardsMastered,
    flashcardsReviewedThisWeek,
    flashcardsDueCount,
    mistakesTotal,
    mistakesCleared,
    mistakesPending,
    weeklyTasksDone: safeNonNegInt(weeklyTasksDone),
    weeklyQuizzesDone: safeNonNegInt(weeklyQuizzesDone),
    overdueRescueCount,

    subjectMasteries,
    overallMasteryPct,
    botanical,
    nextWeekTopAction,
    closingQuote,
  };
}

// ============================================================================
// 2. Botanical Dual-Theme Palette & Canvas Primitives (Zero AI Purple, Zero Emoji)
// ============================================================================

interface CanvasThemePalette {
  canvasBg: string;
  outerFrame: string;
  innerFrame: string;
  cardBg: string;
  cardElevatedBg: string;
  subtleBg: string;
  cardBorder: string;
  accent: string;
  accentInk: string;
  accentSoft: string;
  accentBorder: string;
  ink: string;
  secondary: string;
  muted: string;
  warn: string;
  warnSoft: string;
  warnBorder: string;
  barTrack: string;
  targetTick: string;
  specimenGrid: string;
  subjectColors: Record<SubjectSlotKey, string>;
}

const REPORT_THEME_PALETTES: Record<ReportCardTheme, CanvasThemePalette> = {
  light: {
    canvasBg: '#F7F9F7',
    outerFrame: '#C6D4CB',
    innerFrame: '#DCE5DF',
    cardBg: '#FFFFFF',
    cardElevatedBg: '#FAFDFB',
    subtleBg: '#EFF4F0',
    cardBorder: '#DCE5DF',
    accent: '#1B7F5C',
    accentInk: '#15694B',
    accentSoft: '#E7F4EE',
    accentBorder: '#B9DEC9',
    ink: '#14241E',
    secondary: '#52665E',
    muted: '#7C8F87',
    warn: '#B4690E',
    warnSoft: '#FEF6E7',
    warnBorder: '#F2D6A2',
    barTrack: '#EBF1ED',
    targetTick: '#8EA69B',
    specimenGrid: '#E6EFE9',
    subjectColors: {
      math2: '#1B7F5C',
      english1: '#237A75',
      biology: '#3A8E5F',
      politics: '#9B6C2F',
      other: '#5E7C6F',
    },
  },
  dark: {
    canvasBg: '#0D1512',
    outerFrame: '#2A4238',
    innerFrame: '#1D3028',
    cardBg: '#14201B',
    cardElevatedBg: '#182721',
    subtleBg: '#1D2E27',
    cardBorder: '#273C33',
    accent: '#2EA87B',
    accentInk: '#64DFAC',
    accentSoft: 'rgba(46, 168, 123, 0.16)',
    accentBorder: 'rgba(46, 168, 123, 0.38)',
    ink: '#EBF3EF',
    secondary: '#B2C7BD',
    muted: '#849E92',
    warn: '#E2A13B',
    warnSoft: 'rgba(226, 161, 59, 0.16)',
    warnBorder: 'rgba(226, 161, 59, 0.42)',
    barTrack: '#1E3028',
    targetTick: '#6D8C7E',
    specimenGrid: '#1F332B',
    subjectColors: {
      math2: '#2EA87B',
      english1: '#3EB3AA',
      biology: '#58C083',
      politics: '#DC9F46',
      other: '#7AA392',
    },
  },
};

const FONT_SANS =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO =
  '"JetBrains Mono", "SF Mono", "Menlo", "Consolas", ui-monospace, monospace';

function fontSans(size: number, weight: 400 | 500 | 600 | 700 = 400): string {
  return `${weight} ${size}px ${FONT_SANS}`;
}

function fontMono(size: number, weight: 400 | 500 | 600 | 700 = 600): string {
  return `${weight} ${size}px ${FONT_MONO}`;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string
): void {
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
  lineWidth = 1
): void {
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  border: string,
  lineWidth = 1
): void {
  fillRoundedRect(ctx, x, y, w, h, r, fill);
  strokeRoundedRect(ctx, x, y, w, h, r, border, lineWidth);
}

function measureWidthSafe(ctx: CanvasRenderingContext2D, text: string): number {
  if (typeof ctx.measureText === 'function') {
    const m = ctx.measureText(text);
    if (m && typeof m.width === 'number' && Number.isFinite(m.width)) {
      return m.width;
    }
  }
  return text.length * 10;
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (measureWidthSafe(ctx, text) <= maxWidth) return text;
  const ellipsis = '...';
  let out = text;
  while (out.length > 1 && measureWidthSafe(ctx, out + ellipsis) > maxWidth) {
    out = out.slice(0, -1);
  }
  return out + ellipsis;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean || maxLines <= 0) return [];
  if (measureWidthSafe(ctx, clean) <= maxWidth) return [clean];

  // Tokenize keeping ASCII word/number sequences intact while wrapping CJK smoothly
  const tokens = clean.match(/[A-Za-z0-9._/%+-]+|\s+|./g) ?? Array.from(clean);
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!current && token.trim() === '') continue;
    const candidate = current + token;
    if (measureWidthSafe(ctx, candidate) <= maxWidth) {
      current = candidate;
    } else {
      if (current.trim().length > 0) {
        lines.push(current.trimEnd());
        if (lines.length === maxLines) {
          const remaining = tokens.slice(i).join('').trim();
          if (remaining.length > 0) {
            lines[maxLines - 1] = truncateText(
              ctx,
              lines[maxLines - 1] + ' ' + remaining,
              maxWidth
            );
          }
          return lines;
        }
        current = token.trimStart();
      } else {
        // Single long token exceeds maxWidth: split character by character
        let chunk = '';
        for (const ch of Array.from(token)) {
          if (measureWidthSafe(ctx, chunk + ch) > maxWidth && chunk.length > 0) {
            lines.push(chunk);
            if (lines.length === maxLines) {
              lines[maxLines - 1] = truncateText(ctx, lines[maxLines - 1], maxWidth);
              return lines;
            }
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
  }

  if (current.trim().length > 0 && lines.length < maxLines) {
    lines.push(current.trimEnd());
  }
  return lines.slice(0, maxLines);
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    bg: string;
    border: string;
    color: string;
    font: string;
    padX?: number;
    height?: number;
    alignRight?: boolean;
  }
): { x: number; width: number; height: number } {
  const padX = opts.padX ?? 10;
  const height = opts.height ?? 22;
  ctx.font = opts.font;
  const textW = measureWidthSafe(ctx, text);
  const width = Math.ceil(textW + padX * 2);
  const drawX = opts.alignRight ? x - width : x;

  drawCard(ctx, drawX, y, width, height, height / 2, opts.bg, opts.border, 1);

  ctx.fillStyle = opts.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, drawX + width / 2, y + height / 2 + 0.5);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  return { x: drawX, width, height };
}

/**
 * Draws the geometric QingHe twin-leaf vector emblem inside a crisp badge.
 */
function drawQingHeLeafEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  pal: CanvasThemePalette
): void {
  drawCard(ctx, x, y, size, size, 10, pal.accentSoft, pal.accentBorder, 1.2);

  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.save();
  ctx.strokeStyle = pal.accent;
  ctx.fillStyle = pal.accent;
  ctx.lineWidth = 1.65;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Central stem
  ctx.beginPath();
  ctx.moveTo(cx, cy + 9);
  ctx.quadraticCurveTo(cx, cy + 1, cx + 1, cy - 8);
  ctx.stroke();

  // Right rising leaf
  ctx.beginPath();
  ctx.moveTo(cx + 0.5, cy + 1.5);
  ctx.bezierCurveTo(cx + 3, cy - 7, cx + 11, cy - 8.5, cx + 9.5, cy - 1.5);
  ctx.bezierCurveTo(cx + 8.2, cy + 3, cx + 3.5, cy + 3.5, cx + 0.5, cy + 1.5);
  ctx.closePath();
  ctx.globalAlpha = 0.24;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.stroke();

  // Left graceful leaf
  ctx.beginPath();
  ctx.moveTo(cx - 0.5, cy + 3.5);
  ctx.bezierCurveTo(cx - 4, cy - 4, cx - 11.5, cy - 4.5, cx - 9, cy + 2);
  ctx.bezierCurveTo(cx - 7.5, cy + 5.8, cx - 3, cy + 5.5, cx - 0.5, cy + 3.5);
  ctx.closePath();
  ctx.globalAlpha = 0.16;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a crisp herbarium botanical specimen illustration (Arabidopsis or Rice)
 * across all 6 growth stages using pure portable Canvas 2D Bezier/line primitives.
 */
function drawBotanicalSpecimenPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  botanical: WeeklyBotanicalSnapshot,
  pal: CanvasThemePalette
): void {
  drawCard(ctx, x, y, w, h, 10, pal.cardElevatedBg, pal.cardBorder, 1);

  // Subtle herbarium hairline crosshairs
  ctx.save();
  ctx.strokeStyle = pal.specimenGrid;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 10);
  ctx.lineTo(x + w / 2, y + h - 22);
  ctx.moveTo(x + 12, y + h - 28);
  ctx.lineTo(x + w - 12, y + h - 28);
  ctx.stroke();

  const isThirsty = botanical.vitality === 'needs_water';
  const strokeMain = isThirsty ? pal.warn : pal.accent;
  const leafFill = isThirsty ? pal.warnSoft : pal.accentSoft;
  const cx = x + w / 2;
  const soilY = y + h - 28;

  // Soil ground horizon line
  ctx.strokeStyle = pal.outerFrame;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x + 16, soilY);
  ctx.lineTo(x + w - 16, soilY);
  ctx.stroke();

  ctx.strokeStyle = strokeMain;
  ctx.fillStyle = leafFill;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawLeaf = (
    ox: number,
    oy: number,
    tipX: number,
    tipY: number,
    bulge: number
  ) => {
    const mx = (ox + tipX) / 2;
    const my = (oy + tipY) / 2;
    const dx = tipX - ox;
    const dy = tipY - oy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = (-dy / len) * bulge;
    const ny = (dx / len) * bulge;

    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.quadraticCurveTo(mx + nx, my + ny, tipX, tipY);
    ctx.quadraticCurveTo(mx - nx, my - ny, ox, oy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  // Delicate rootlets below soil
  ctx.save();
  ctx.strokeStyle = pal.muted;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, soilY);
  ctx.quadraticCurveTo(cx - 2, soilY + 6, cx + 1, soilY + 12);
  ctx.moveTo(cx, soilY + 4);
  ctx.lineTo(cx - 7, soilY + 9);
  ctx.moveTo(cx, soilY + 5);
  ctx.lineTo(cx + 8, soilY + 10);
  ctx.stroke();
  ctx.restore();

  const isRice = botanical.species === 'rice';
  const stageIdx = botanical.stageIndex;

  if (stageIdx === 0) {
    // Stage I: Germination seed & hypocotyl hook
    ctx.beginPath();
    ctx.arc(cx, soilY - 8, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 4, soilY - 13);
    ctx.quadraticCurveTo(cx + 10, soilY - 24, cx + 1, soilY - 22);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 1, soilY - 22, 2, 0, Math.PI * 2);
    ctx.fillStyle = strokeMain;
    ctx.fill();
  } else if (stageIdx === 1) {
    // Stage II: Cotyledon / First true blade
    ctx.beginPath();
    ctx.moveTo(cx, soilY);
    ctx.lineTo(cx, soilY - 28);
    ctx.stroke();
    if (isRice) {
      drawLeaf(cx, soilY - 14, cx - 18, soilY - 38, 4.5);
      drawLeaf(cx, soilY - 20, cx + 16, soilY - 44, 4.5);
    } else {
      drawLeaf(cx, soilY - 26, cx - 22, soilY - 34, 8);
      drawLeaf(cx, soilY - 26, cx + 22, soilY - 34, 8);
    }
  } else if (stageIdx === 2) {
    // Stage III: Rosette / Tillering cluster
    if (isRice) {
      drawLeaf(cx - 2, soilY, cx - 26, soilY - 42, 5);
      drawLeaf(cx, soilY, cx - 10, soilY - 54, 4.5);
      drawLeaf(cx, soilY, cx + 12, soilY - 52, 4.5);
      drawLeaf(cx + 2, soilY, cx + 26, soilY - 40, 5);
    } else {
      drawLeaf(cx, soilY - 4, cx - 28, soilY - 14, 8);
      drawLeaf(cx, soilY - 4, cx + 28, soilY - 14, 8);
      drawLeaf(cx, soilY - 7, cx - 22, soilY - 30, 8.5);
      drawLeaf(cx, soilY - 7, cx + 22, soilY - 30, 8.5);
      drawLeaf(cx, soilY - 9, cx, soilY - 38, 7.5);
    }
  } else {
    // Stage IV (Bolting), V (Flowering), VI (Silique / Golden Grain)
    const stemTopY = stageIdx >= 5 ? y + 18 : stageIdx === 4 ? y + 20 : y + 25;

    // Basal leaves / rosette
    if (isRice) {
      drawLeaf(cx - 2, soilY, cx - 25, soilY - 32, 4.5);
      drawLeaf(cx + 2, soilY, cx + 25, soilY - 30, 4.5);
      drawLeaf(cx, soilY - 14, cx - 18, soilY - 48, 4);
      drawLeaf(cx, soilY - 18, cx + 18, soilY - 46, 4);
    } else {
      drawLeaf(cx, soilY - 3, cx - 25, soilY - 13, 7);
      drawLeaf(cx, soilY - 3, cx + 25, soilY - 13, 7);
      drawLeaf(cx, soilY - 6, cx - 17, soilY - 23, 6.5);
      drawLeaf(cx, soilY - 6, cx + 17, soilY - 23, 6.5);
    }

    // Elongating main stem
    ctx.beginPath();
    ctx.moveTo(cx, soilY);
    if (isRice && stageIdx >= 5) {
      // Gently nodding heavy panicle culm
      ctx.bezierCurveTo(cx, soilY - 30, cx + 4, stemTopY + 10, cx + 16, stemTopY + 6);
    } else {
      ctx.lineTo(cx, stemTopY);
    }
    ctx.stroke();

    if (!isRice) {
      // Cauline stem leaves
      drawLeaf(cx, soilY - 30, cx - 13, soilY - 38, 4);
      drawLeaf(cx, soilY - 42, cx + 13, soilY - 50, 4);

      if (stageIdx === 3) {
        // Bolting terminal bud cluster
        ctx.fillStyle = strokeMain;
        ctx.beginPath();
        ctx.arc(cx, stemTopY, 3.2, 0, Math.PI * 2);
        ctx.arc(cx - 4.5, stemTopY + 5, 2.2, 0, Math.PI * 2);
        ctx.arc(cx + 4.5, stemTopY + 5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (stageIdx === 4) {
        // Flowering cruciform white/emerald blossoms
        const blooms = [
          [cx, stemTopY + 2],
          [cx - 10, stemTopY + 12],
          [cx + 10, stemTopY + 10],
        ];
        for (const [bx, by] of blooms) {
          ctx.beginPath();
          ctx.moveTo(cx, by + 6);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.fillStyle = pal.cardBg;
          for (const [px, py] of [
            [bx - 3.5, by],
            [bx + 3.5, by],
            [bx, by - 3.5],
            [bx, by + 3.5],
          ]) {
            ctx.beginPath();
            ctx.arc(px, py, 2.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      } else {
        // Stage VI: Upright maturing siliques
        const pods = [
          [cx - 14, stemTopY + 6, cx, stemTopY + 20],
          [cx + 14, stemTopY + 4, cx, stemTopY + 18],
          [cx - 12, stemTopY + 22, cx, stemTopY + 34],
          [cx + 13, stemTopY + 20, cx, stemTopY + 32],
          [cx, stemTopY - 2, cx, stemTopY + 12],
        ];
        for (const [tx, ty, ox, oy] of pods) {
          drawLeaf(ox, oy, tx, ty, 2.8);
        }
      }
    } else if (stageIdx >= 4) {
      // Rice panicle spikelets (Flowering / Ripening grain)
      const grains =
        stageIdx >= 5
          ? [
              [cx + 8, stemTopY + 6],
              [cx + 14, stemTopY + 10],
              [cx + 19, stemTopY + 15],
              [cx + 12, stemTopY + 16],
              [cx + 17, stemTopY + 22],
              [cx + 6, stemTopY + 12],
            ]
          : [
              [cx, stemTopY],
              [cx - 5, stemTopY + 8],
              [cx + 5, stemTopY + 8],
              [cx - 4, stemTopY + 16],
              [cx + 4, stemTopY + 16],
            ];
      ctx.fillStyle = stageIdx >= 5 ? pal.warn : strokeMain;
      for (const [gx, gy] of grains) {
        ctx.beginPath();
        ctx.arc(gx, gy, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Bottom specimen scale label inside plate
  ctx.font = fontMono(9, 600);
  ctx.fillStyle = pal.muted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`STAGE ${botanical.stageRoman}`, x + 8, y + h - 6);

  ctx.textAlign = 'right';
  ctx.fillText(botanical.scaleLabel, x + w - 8, y + h - 6);

  ctx.restore();
}

// ============================================================================
// 3. Main HiDPI Canvas Renderer
// ============================================================================

export function renderWeeklyReportToCanvas(
  metrics: WeeklyReportMetrics,
  theme: ReportCardTheme,
  targetCanvas?: CanvasLike
): CanvasLike {
  const canvas: CanvasLike =
    targetCanvas ??
    (() => {
      if (typeof document === 'undefined') {
        throw new Error(
          'renderWeeklyReportToCanvas requires a canvas element in non-DOM environments.'
        );
      }
      return document.createElement('canvas');
    })();

  const W = REPORT_CANVAS_LOGICAL_WIDTH;
  const H = REPORT_CANVAS_LOGICAL_HEIGHT;
  const scale = REPORT_CANVAS_SCALE;

  canvas.width = W * scale;
  canvas.height = H * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas rendering context.');
  }

  const pal = REPORT_THEME_PALETTES[theme];

  ctx.save();
  ctx.scale(scale, scale);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // --------------------------------------------------------------------------
  // Background & Herbarium Double-Hairline Border (ZERO watermark)
  // --------------------------------------------------------------------------
  ctx.fillStyle = pal.canvasBg;
  ctx.fillRect(0, 0, W, H);

  strokeRoundedRect(ctx, 12, 12, W - 24, H - 24, 18, pal.outerFrame, 1.2);
  strokeRoundedRect(ctx, 18, 18, W - 36, H - 36, 14, pal.innerFrame, 0.8);

  // Subtle corner botanical registration ticks
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = theme === 'dark' ? 0.55 : 0.45;
  const tickCorners: Array<[number, number, number, number]> = [
    [22, 22, 1, 1],
    [W - 22, 22, -1, 1],
    [22, H - 22, 1, -1],
    [W - 22, H - 22, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of tickCorners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * 9);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * 9, cy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const padX = 28;
  const contentW = W - padX * 2; // 484px

  // --------------------------------------------------------------------------
  // Section 1: QingHe Leaf Header + W_k / 51 Badge + Target Countdown Banner
  // --------------------------------------------------------------------------
  drawQingHeLeafEmblem(ctx, padX, 32, 38, pal);

  ctx.font = fontSans(18, 700);
  ctx.fillStyle = pal.ink;
  ctx.fillText('青禾学律 · 本周备考战报', padX + 48, 33);

  ctx.font = fontMono(9.5, 500);
  ctx.fillStyle = pal.muted;
  ctx.fillText('QINGHE STUDY OS · WEEKLY REVIEW', padX + 48, 56);

  drawPill(ctx, metrics.weekBadgeLabel, W - padX, 32, {
    bg: pal.accentSoft,
    border: pal.accentBorder,
    color: pal.accentInk,
    font: fontMono(11, 700),
    padX: 11,
    height: 23,
    alignRight: true,
  });

  ctx.font = fontSans(10.5, 500);
  ctx.fillStyle = pal.secondary;
  ctx.textAlign = 'right';
  ctx.fillText(
    `${metrics.calendarPhaseLabel} · ${metrics.weekDateRangeLabel}`,
    W - padX,
    58
  );
  ctx.textAlign = 'left';

  // Target & Exam Countdown Banner (y = 84..148, h = 64)
  const bannerY = 84;
  const bannerH = 64;
  drawCard(ctx, padX, bannerY, contentW, bannerH, 12, pal.cardBg, pal.cardBorder, 1);
  // Crisp left emerald rule
  fillRoundedRect(ctx, padX + 1, bannerY + 9, 3.5, bannerH - 18, 2, pal.accent);

  ctx.font = fontSans(10.5, 500);
  ctx.fillStyle = pal.muted;
  ctx.fillText(
    `备考目标 · ${metrics.studyStageLabel}${
      metrics.profileMode === 'demo' ? ' · 演示体验档' : ''
    }`,
    padX + 15,
    bannerY + 10
  );

  ctx.font = fontSans(15.5, 700);
  ctx.fillStyle = pal.ink;
  ctx.fillText(
    truncateText(ctx, metrics.targetHeadline, contentW - 150),
    padX + 15,
    bannerY + 26
  );

  ctx.font = fontMono(10.5, 500);
  ctx.fillStyle = pal.secondary;
  ctx.fillText(
    `初试 ${metrics.examTargetDate} · 自律指数 ${metrics.disciplineScore}/100`,
    padX + 15,
    bannerY + 46
  );

  // Right countdown readout
  const countdownText = String(metrics.daysUntilExam);
  ctx.font = fontSans(11, 600);
  ctx.fillStyle = pal.secondary;
  const unitW = measureWidthSafe(ctx, ' 天');
  ctx.textAlign = 'right';
  ctx.fillText(' 天', W - padX - 14, bannerY + 26);

  ctx.font = fontMono(26, 700);
  ctx.fillStyle = pal.accent;
  ctx.fillText(countdownText, W - padX - 14 - unitW, bannerY + 13);

  ctx.font = fontSans(10, 500);
  ctx.fillStyle = pal.muted;
  ctx.fillText(`距 ${metrics.examCohort} 初试`, W - padX - 14, bannerY + 45);
  ctx.textAlign = 'left';

  // --------------------------------------------------------------------------
  // Section 2: 3 Core Metric Cards (y = 162..276, h = 114)
  // --------------------------------------------------------------------------
  const kpiY = 162;
  const kpiH = 114;
  const kpiGap = 11;
  const kpiW = (contentW - kpiGap * 2) / 3; // ~154px each

  // KPI 1: Weekly Focus
  const k1x = padX;
  drawCard(ctx, k1x, kpiY, kpiW, kpiH, 12, pal.cardBg, pal.cardBorder, 1);
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(k1x + 15, kpiY + 18, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = fontSans(11, 600);
  ctx.fillStyle = pal.secondary;
  ctx.fillText('本周累计专注', k1x + 23, kpiY + 12);

  const focusHoursStr = metrics.weeklyFocusHours.toFixed(1);
  ctx.font = fontMono(24, 700);
  ctx.fillStyle = pal.ink;
  ctx.fillText(focusHoursStr, k1x + 13, kpiY + 33);
  const fhW = measureWidthSafe(ctx, focusHoursStr);
  ctx.font = fontSans(11.5, 500);
  ctx.fillStyle = pal.muted;
  ctx.fillText(' 小时', k1x + 13 + fhW, kpiY + 44);

  // Mini progress track for weekly focus goal
  const barX = k1x + 13;
  const barY = kpiY + 69;
  const barW = kpiW - 26;
  fillRoundedRect(ctx, barX, barY, barW, 5, 2.5, pal.barTrack);
  const focusFillRatio = clamp(metrics.weeklyTargetPct / 100, 0, 1);
  if (focusFillRatio > 0) {
    fillRoundedRect(
      ctx,
      barX,
      barY,
      Math.max(6, barW * focusFillRatio),
      5,
      2.5,
      pal.accent
    );
  }
  ctx.font = fontSans(10, 500);
  ctx.fillStyle = pal.secondary;
  ctx.fillText(
    `活跃 ${metrics.weeklyActiveDays}/7 天 · 目标 ${metrics.weeklyTargetPct}%`,
    k1x + 13,
    kpiY + 81
  );
  ctx.font = fontMono(9.5, 500);
  ctx.fillStyle = pal.muted;
  ctx.fillText(`共 ${metrics.weeklyFocusMinutes} 分钟`, k1x + 13, kpiY + 96);

  // KPI 2: Streak & Discipline
  const k2x = padX + kpiW + kpiGap;
  drawCard(ctx, k2x, kpiY, kpiW, kpiH, 12, pal.cardBg, pal.cardBorder, 1);
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(k2x + 15, kpiY + 18, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = fontSans(11, 600);
  ctx.fillStyle = pal.secondary;
  ctx.fillText('连续打卡天数', k2x + 23, kpiY + 12);

  const streakStr = String(metrics.streakDays);
  ctx.font = fontMono(24, 700);
  ctx.fillStyle = pal.ink;
  ctx.fillText(streakStr, k2x + 13, kpiY + 33);
  const stW = measureWidthSafe(ctx, streakStr);
  ctx.font = fontSans(11.5, 500);
  ctx.fillStyle = pal.muted;
  ctx.fillText(' 天', k2x + 13 + stW, kpiY + 44);

  ctx.font = fontSans(10, 500);
  ctx.fillStyle = pal.secondary;
  ctx.fillText(
    `任务 ${metrics.weeklyTasksDone} 项 · 测验 ${metrics.weeklyQuizzesDone} 次`,
    k2x + 13,
    kpiY + 72
  );
  const breakageClean = metrics.weeklyBreakages === 0;
  fillRoundedRect(
    ctx,
    k2x + 13,
    kpiY + 90,
    kpiW - 26,
    17,
    6,
    breakageClean ? pal.accentSoft : pal.warnSoft
  );
  ctx.font = fontSans(9.5, 600);
  ctx.fillStyle = breakageClean ? pal.accentInk : pal.warn;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    breakageClean
      ? '本周零破戒 · 心流稳健'
      : `本周破戒 ${metrics.weeklyBreakages} 次`,
    k2x + kpiW / 2,
    kpiY + 90 + 8.5
  );
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // KPI 3: FSRS Flashcards & Mistakes
  const k3x = padX + (kpiW + kpiGap) * 2;
  drawCard(ctx, k3x, kpiY, kpiW, kpiH, 12, pal.cardBg, pal.cardBorder, 1);
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(k3x + 15, kpiY + 18, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = fontSans(11, 600);
  ctx.fillStyle = pal.secondary;
  ctx.fillText('闪卡与错题战果', k3x + 23, kpiY + 12);

  const cardsWeekStr = String(metrics.flashcardsReviewedThisWeek);
  ctx.font = fontMono(24, 700);
  ctx.fillStyle = pal.ink;
  ctx.fillText(cardsWeekStr, k3x + 13, kpiY + 33);
  const cwW = measureWidthSafe(ctx, cardsWeekStr);
  ctx.font = fontSans(10.5, 500);
  ctx.fillStyle = pal.muted;
  ctx.fillText(' 张/周', k3x + 13 + cwW, kpiY + 45);

  ctx.font = fontSans(10, 500);
  ctx.fillStyle = pal.secondary;
  ctx.fillText(`FSRS 稳定攻克 ${metrics.flashcardsMastered} 张`, k3x + 13, kpiY + 72);

  ctx.font = fontSans(10, 600);
  ctx.fillStyle = metrics.mistakesPending > 0 ? pal.warn : pal.accentInk;
  ctx.fillText(
    `错题清零 ${metrics.mistakesCleared} · 待清 ${metrics.mistakesPending}`,
    k3x + 13,
    kpiY + 91
  );

  // --------------------------------------------------------------------------
  // Section 3: Four-Subject Mastery Horizontal Bar Chart (y = 290..484, h = 194)
  // --------------------------------------------------------------------------
  const subY = 290;
  const subH = 194;
  drawCard(ctx, padX, subY, contentW, subH, 14, pal.cardBg, pal.cardBorder, 1);

  fillRoundedRect(ctx, padX + 15, subY + 16, 3.5, 14, 2, pal.accent);
  ctx.font = fontSans(13.5, 700);
  ctx.fillStyle = pal.ink;
  ctx.fillText('四科知识树掌握度', padX + 25, subY + 15);

  drawPill(ctx, `综合掌握 ${metrics.overallMasteryPct}%`, W - padX - 15, subY + 12, {
    bg: pal.accentSoft,
    border: pal.accentBorder,
    color: pal.accentInk,
    font: fontMono(10.5, 700),
    padX: 10,
    height: 21,
    alignRight: true,
  });

  // Subtle horizontal divider under header
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(padX + 15, subY + 42);
  ctx.lineTo(W - padX - 15, subY + 42);
  ctx.stroke();

  const subjects = metrics.subjectMasteries.slice(0, 4);
  const rowStartY = subY + 52;
  const rowStep = 34;
  const trackLeft = padX + 15;
  const trackWidth = contentW - 30;

  subjects.forEach((subj, idx) => {
    const ry = rowStartY + idx * rowStep;
    const barColor = pal.subjectColors[subj.key] || pal.accent;

    // Row label line
    ctx.font = fontSans(11.5, 600);
    ctx.fillStyle = pal.ink;
    ctx.fillText(subj.shortName, trackLeft, ry);

    const nameW = measureWidthSafe(ctx, subj.shortName);
    ctx.font = fontMono(9.5, 500);
    ctx.fillStyle = pal.muted;
    ctx.fillText(
      `${subj.masteredNodes}/${subj.totalNodes} 节点达标`,
      trackLeft + nameW + 8,
      ry + 2
    );

    // Right percentage + target/mistake note
    ctx.textAlign = 'right';
    const pctText = `${subj.masteryPct}%`;
    ctx.font = fontMono(12, 700);
    ctx.fillStyle = pal.ink;
    ctx.fillText(pctText, W - padX - 15, ry);

    const pctW = measureWidthSafe(ctx, pctText);
    const metaNote =
      subj.unresolvedMistakes > 0
        ? `待清 ${subj.unresolvedMistakes} 错题`
        : `目标 ${subj.targetMasteryPct}%`;
    ctx.font = fontSans(9.5, 500);
    ctx.fillStyle = subj.unresolvedMistakes > 0 ? pal.warn : pal.muted;
    ctx.fillText(metaNote, W - padX - 15 - pctW - 9, ry + 2);
    ctx.textAlign = 'left';

    // Progress bar track
    const barTop = ry + 18;
    const barHeight = 8;
    fillRoundedRect(ctx, trackLeft, barTop, trackWidth, barHeight, 4, pal.barTrack);

    const fillW = Math.round((clamp(subj.masteryPct, 0, 100) / 100) * trackWidth);
    if (fillW > 0) {
      fillRoundedRect(
        ctx,
        trackLeft,
        barTop,
        Math.max(8, fillW),
        barHeight,
        4,
        barColor
      );
    }

    // Target mastery reference tick
    const tickX =
      trackLeft + Math.round((clamp(subj.targetMasteryPct, 0, 100) / 100) * trackWidth);
    ctx.strokeStyle = pal.targetTick;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tickX, barTop - 2);
    ctx.lineTo(tickX, barTop + barHeight + 2);
    ctx.stroke();
  });

  // --------------------------------------------------------------------------
  // Section 4: Botanical Growth Specimen Card (y = 498..642, h = 144)
  // --------------------------------------------------------------------------
  const bioY = 498;
  const bioH = 144;
  drawCard(ctx, padX, bioY, contentW, bioH, 14, pal.cardBg, pal.cardBorder, 1);

  const plateX = padX + 14;
  const plateY = bioY + 14;
  const plateW = 114;
  const plateH = bioH - 28; // 116px
  drawBotanicalSpecimenPlate(
    ctx,
    plateX,
    plateY,
    plateW,
    plateH,
    metrics.botanical,
    pal
  );

  const bioTextX = plateX + plateW + 16;
  const bioTextW = W - padX - 15 - bioTextX;

  // Species & vitality chips
  const spPill = drawPill(ctx, metrics.botanical.speciesName, bioTextX, bioY + 15, {
    bg: pal.accentSoft,
    border: pal.accentBorder,
    color: pal.accentInk,
    font: fontSans(10, 700),
    padX: 8,
    height: 20,
  });

  const isHydrated = metrics.botanical.vitality === 'hydrated';
  drawPill(ctx, metrics.botanical.vitalityLabel, spPill.x + spPill.width + 6, bioY + 15, {
    bg: isHydrated ? pal.subtleBg : pal.warnSoft,
    border: isHydrated ? pal.cardBorder : pal.warnBorder,
    color: isHydrated ? pal.secondary : pal.warn,
    font: fontSans(10, 600),
    padX: 8,
    height: 20,
  });

  ctx.font = fontMono(9.5, 500);
  ctx.fillStyle = pal.muted;
  ctx.textAlign = 'right';
  ctx.fillText(metrics.botanical.specimenCode, W - padX - 15, bioY + 19);
  ctx.textAlign = 'left';

  // Stage Title + Latin phase
  const stageHeadline = `Stage ${metrics.botanical.stageRoman} · ${metrics.botanical.stageName}`;
  ctx.font = fontSans(16, 700);
  ctx.fillStyle = pal.ink;
  ctx.fillText(stageHeadline, bioTextX, bioY + 42);
  const shW = measureWidthSafe(ctx, stageHeadline);
  if (shW + 8 < bioTextW - 40) {
    ctx.font = fontMono(10, 500);
    ctx.fillStyle = pal.muted;
    ctx.fillText(
      truncateText(ctx, metrics.botanical.latinPhase, bioTextW - shW - 10),
      bioTextX + shW + 8,
      bioY + 47
    );
  }

  // Growth progress bar
  const gBarY = bioY + 69;
  fillRoundedRect(ctx, bioTextX, gBarY, bioTextW, 6, 3, pal.barTrack);
  const gFillW = Math.round(
    (clamp(metrics.botanical.overallProgressPct, 0, 100) / 100) * bioTextW
  );
  if (gFillW > 0) {
    fillRoundedRect(
      ctx,
      bioTextX,
      gBarY,
      Math.max(6, gFillW),
      6,
      3,
      isHydrated ? pal.accent : pal.warn
    );
  }

  ctx.font = fontMono(10, 600);
  ctx.fillStyle = pal.secondary;
  ctx.fillText(`成长值 ${metrics.botanical.growthPoints} pt`, bioTextX, bioY + 80);

  ctx.textAlign = 'right';
  ctx.font = fontSans(10, 500);
  ctx.fillStyle = pal.muted;
  ctx.fillText(
    metrics.botanical.nextStageName
      ? `距「${metrics.botanical.nextStageName}」差 ${metrics.botanical.pointsToNextStage} pt`
      : '已臻最高结实期',
    W - padX - 15,
    bioY + 80
  );
  ctx.textAlign = 'left';

  // Botanical stage note (max 2 clean wrapped lines)
  ctx.font = fontSans(10.8, 400);
  ctx.fillStyle = pal.secondary;
  const noteLines = wrapCanvasText(ctx, metrics.botanical.stageNote, bioTextW, 2);
  noteLines.forEach((line, idx) => {
    ctx.fillText(line, bioTextX, bioY + 99 + idx * 16);
  });

  // --------------------------------------------------------------------------
  // Section 5: Next-Week Top-1 High-ROI Prescription Card (y = 656..838, h = 182)
  // --------------------------------------------------------------------------
  const actY = 656;
  const actH = 182;
  drawCard(ctx, padX, actY, contentW, actH, 14, pal.cardElevatedBg, pal.accentBorder, 1.15);
  fillRoundedRect(ctx, padX + 1, actY + 12, 4, actH - 24, 2, pal.accent);

  ctx.font = fontSans(13, 700);
  ctx.fillStyle = pal.accentInk;
  ctx.fillText('下周 Top-1 高 ROI 提分处方', padX + 16, actY + 15);

  drawPill(ctx, metrics.nextWeekTopAction.badge, W - padX - 14, actY + 12, {
    bg: pal.accentSoft,
    border: pal.accentBorder,
    color: pal.accentInk,
    font: fontSans(10, 600),
    padX: 9,
    height: 21,
    alignRight: true,
  });

  // Prescription title (max 2 wrapped lines)
  const actInnerX = padX + 16;
  const actInnerW = contentW - 30;
  ctx.font = fontSans(14.5, 700);
  ctx.fillStyle = pal.ink;
  const titleLines = wrapCanvasText(
    ctx,
    metrics.nextWeekTopAction.title,
    actInnerW,
    2
  );
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, actInnerX, actY + 43 + idx * 20);
  });

  const detailStartY = actY + 43 + titleLines.length * 20 + 6;
  ctx.font = fontSans(11.3, 400);
  ctx.fillStyle = pal.secondary;
  const detailLines = wrapCanvasText(
    ctx,
    metrics.nextWeekTopAction.detail,
    actInnerW,
    3
  );
  detailLines.forEach((line, idx) => {
    ctx.fillText(line, actInnerX, detailStartY + idx * 17.5);
  });

  // Footer tags inside prescription card
  const tagY = actY + actH - 31;
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(actInnerX, tagY - 7);
  ctx.lineTo(W - padX - 14, tagY - 7);
  ctx.stroke();

  ctx.font = fontSans(10.5, 600);
  ctx.fillStyle = pal.ink;
  ctx.fillText(
    `重点科目：${metrics.nextWeekTopAction.targetSubject}  ·  单轮投入 ${metrics.nextWeekTopAction.estimatedMinutes} 分钟`,
    actInnerX,
    tagY
  );

  ctx.textAlign = 'right';
  ctx.font = fontSans(10, 500);
  ctx.fillStyle = pal.muted;
  ctx.fillText(`同步发给${metrics.guardianName}复盘`, W - padX - 14, tagY + 0.5);
  ctx.textAlign = 'left';

  // --------------------------------------------------------------------------
  // Section 6: Clean Date Sign-Off Footer (y = 852..896, ZERO watermark)
  // --------------------------------------------------------------------------
  ctx.strokeStyle = pal.innerFrame;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, 854);
  ctx.lineTo(W - padX, 854);
  ctx.stroke();

  ctx.font = fontSans(10.5, 500);
  ctx.fillStyle = pal.secondary;
  ctx.fillText(truncateText(ctx, metrics.closingQuote, contentW - 150), padX, 867);

  ctx.textAlign = 'right';
  ctx.font = fontMono(10.5, 600);
  ctx.fillStyle = pal.muted;
  ctx.fillText(
    `${metrics.generatedDateLabel} · ${metrics.studentName}`,
    W - padX,
    867
  );
  ctx.textAlign = 'left';

  ctx.restore();
  return canvas;
}

// ============================================================================
// 4. PNG Export, Local Download & Clipboard Copy (with Graceful Fallbacks)
// ============================================================================

function dataUrlToBlobFallback(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || '';
  const body = parts[1] || '';
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';

  if (typeof atob === 'function' && body) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }
  return new Blob([], { type: mime });
}

export function buildWeeklyReportFileName(
  metrics: WeeklyReportMetrics,
  theme: ReportCardTheme
): string {
  const themeSuffix = theme === 'dark' ? 'dark' : 'light';
  return `qinghe-weekly-report-W${metrics.currentWeekNumber}-${metrics.generatedDateKey}-${themeSuffix}.png`;
}

export async function exportWeeklyReportPng(
  metrics: WeeklyReportMetrics,
  theme: ReportCardTheme,
  targetCanvas?: CanvasLike
): Promise<WeeklyReportPngArtifact> {
  const canvas = renderWeeklyReportToCanvas(metrics, theme, targetCanvas);
  const fileName = buildWeeklyReportFileName(metrics, theme);
  const dataUrl =
    typeof canvas.toDataURL === 'function'
      ? canvas.toDataURL('image/png')
      : 'data:image/png;base64,';

  const blob = await new Promise<Blob>((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      try {
        canvas.toBlob((result) => {
          if (result) {
            resolve(result);
          } else {
            resolve(dataUrlToBlobFallback(dataUrl));
          }
        }, 'image/png');
        return;
      } catch {
        // Fall back to dataUrl decoding
      }
    }
    resolve(dataUrlToBlobFallback(dataUrl));
  });

  return {
    dataUrl,
    blob,
    fileName,
    width: canvas.width,
    height: canvas.height,
    theme,
  };
}

export async function downloadWeeklyReportPng(
  metrics: WeeklyReportMetrics,
  theme: ReportCardTheme,
  preRendered?: WeeklyReportPngArtifact | null
): Promise<WeeklyReportDownloadResult> {
  const artifact = preRendered ?? (await exportWeeklyReportPng(metrics, theme));

  if (typeof document === 'undefined') {
    return {
      ok: false,
      fileName: artifact.fileName,
      message: '当前非浏览器环境，无法触发本地文件下载。',
    };
  }

  let objectUrl: string | null = null;
  try {
    const href =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? (objectUrl = URL.createObjectURL(artifact.blob))
        : artifact.dataUrl;

    const link = document.createElement('a');
    link.href = href;
    link.download = artifact.fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();

    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      setTimeout(() => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }, 1500);
    }

    return {
      ok: true,
      fileName: artifact.fileName,
      message: `已保存高清战报长图 ${artifact.fileName}（${artifact.width}×${artifact.height} PNG），可直接发给${metrics.guardianName}复盘。`,
    };
  } catch {
    if (objectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
    return {
      ok: false,
      fileName: artifact.fileName,
      message: '保存战报 PNG 时被浏览器拦截，请右键预览图选择「图片另存为」。',
    };
  }
}

export async function copyWeeklyReportToClipboard(
  metrics: WeeklyReportMetrics,
  theme: ReportCardTheme,
  preRendered?: WeeklyReportPngArtifact | null
): Promise<WeeklyReportClipboardResult> {
  const hasClipboardWrite =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard) &&
    typeof navigator.clipboard.write === 'function';
  const hasClipboardItem = typeof ClipboardItem !== 'undefined';

  if (!hasClipboardWrite || !hasClipboardItem) {
    return {
      ok: false,
      supported: false,
      reason: 'unsupported',
      message: `当前浏览器或安全上下文不支持直接复制图片到剪贴板，请点击「下载高颜值长图 PNG」后直接发给${metrics.guardianName}。`,
    };
  }

  try {
    const artifact = preRendered ?? (await exportWeeklyReportPng(metrics, theme));
    const item = new ClipboardItem({ 'image/png': artifact.blob });
    await navigator.clipboard.write([item]);
    return {
      ok: true,
      supported: true,
      message: `已复制 ${artifact.width}×${artifact.height} 超清战报 PNG 到剪贴板，可直接粘贴到微信发给${metrics.guardianName}。`,
    };
  } catch {
    return {
      ok: false,
      supported: true,
      reason: 'permission_denied',
      message: `剪贴板图片写入受限或未获授权，请点击「下载高颜值长图 PNG」保存后发送给${metrics.guardianName}。`,
    };
  }
}
