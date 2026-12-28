import type { AnswerRecord, Question, QuestionSubjectKind } from '../types';

export type TimingCategoryId =
  | 'single'
  | 'multi'
  | 'fill_blank'
  | 'reading'
  | 'calculation'
  | 'feynman';

export type TimingSpeedRating = 'fast' | 'normal' | 'slow' | 'blackhole';

export interface TimingCategoryMeta {
  id: TimingCategoryId;
  label: string;
  benchmarkSec: number;
}

export const TIMING_CATEGORY_BENCHMARKS: Record<
  TimingCategoryId,
  TimingCategoryMeta
> = {
  single: { id: 'single', label: '单选题', benchmarkSec: 90 },
  multi: { id: 'multi', label: '多选题', benchmarkSec: 120 },
  fill_blank: { id: 'fill_blank', label: '填空题', benchmarkSec: 150 },
  reading: { id: 'reading', label: '阅读理解', benchmarkSec: 150 },
  calculation: { id: 'calculation', label: '计算解答题', benchmarkSec: 360 },
  feynman: { id: 'feynman', label: '费曼 / 写作实验', benchmarkSec: 300 },
};

const CATEGORY_ORDER: TimingCategoryId[] = [
  'single',
  'multi',
  'fill_blank',
  'reading',
  'calculation',
  'feynman',
];

export interface QuestionTimingItem {
  questionId: string;
  index: number;
  subjectLabel: string;
  category: TimingCategoryId;
  categoryLabel: string;
  promptPreview: string;
  actualSec: number;
  benchmarkSec: number;
  sharePct: number;
  paceRatio: number;
  overrunSec: number;
  rating: TimingSpeedRating;
  isTracked: boolean;
  isCorrect: boolean | null;
  score: number | null;
  isFullScore: boolean | null;
}

export interface BlackholeQuestionItem {
  questionId: string;
  index: number;
  subjectLabel: string;
  categoryLabel: string;
  actualSec: number;
  actualMinutes: number;
  benchmarkSec: number;
  paceRatio: number;
  sharePct: number;
  isCorrect: boolean | null;
  score: number | null;
  severityScore: number;
  alertText: string;
}

export interface CategoryTimingStat {
  category: TimingCategoryId;
  label: string;
  questionCount: number;
  trackedCount: number;
  totalActualSec: number;
  avgActualSec: number;
  benchmarkSec: number;
  avgPaceRatio: number;
  sharePct: number;
  rating: TimingSpeedRating;
}

export interface ExamTimingAnalysis {
  totalQuestions: number;
  trackedQuestions: number;
  hasTimingData: boolean;
  totalActualSec: number;
  totalBenchmarkSec: number;
  avgSecPerQuestion: number;
  overallPaceRatio: number;
  overallRating: TimingSpeedRating;
  fastCount: number;
  normalCount: number;
  slowCount: number;
  blackholeCount: number;
  items: QuestionTimingItem[];
  blackholes: BlackholeQuestionItem[];
  categoryStats: CategoryTimingStat[];
  strategies: string[];
}

const FILL_BLANK_PROMPT_RE =
  /填空|____|（\s*）|\(\s*\)|\\underline|横线处/;
const CALC_SOLUTION_HINT_RE =
  /解答|证明|推导|计算定积分|计算二重积分|求.*极值|求.*表达式|拉格朗日|正交变换|材料分析|阐释|设计/;

export function sanitizeSeconds(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return 0;
  }
  return Math.round(raw);
}

function roundTo(value: number, digits = 1): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, digits);
  return Math.round(value * factor) / factor;
}

export function getSubjectShortLabel(question: Question): string {
  const kind: QuestionSubjectKind | undefined = question.subjectKind;
  if (kind === 'math2' || question.courseId === 'course-math2') return '数二';
  if (kind === 'english1' || question.courseId === 'course-eng1') return '英一';
  if (kind === 'biology' || question.courseId === 'course-nju-bio') {
    return '南大生物';
  }
  if (kind === 'politics' || question.courseId === 'course-politics') {
    return '政治';
  }
  return '综合';
}

export function getQuestionTimingCategory(
  question: Question
): TimingCategoryId {
  if (question.passage) {
    return 'reading';
  }
  if (question.type === 'single') {
    return 'single';
  }
  if (question.type === 'multi') {
    return 'multi';
  }
  if (question.type === 'feynman') {
    return 'feynman';
  }
  const prompt = question.prompt || '';
  if (FILL_BLANK_PROMPT_RE.test(prompt) && !CALC_SOLUTION_HINT_RE.test(prompt)) {
    return 'fill_blank';
  }
  return 'calculation';
}

export function getQuestionBenchmarkSec(question: Question): number {
  const cat = getQuestionTimingCategory(question);
  return TIMING_CATEGORY_BENCHMARKS[cat].benchmarkSec;
}

export function classifyTimingRating(
  actualSec: number,
  benchmarkSec: number,
  isFullScore: boolean | null
): TimingSpeedRating {
  if (actualSec <= 0 || benchmarkSec <= 0) {
    return 'normal';
  }
  const ratio = actualSec / benchmarkSec;
  if (ratio >= 1.8 || (isFullScore === false && ratio >= 1.6)) {
    return 'blackhole';
  }
  if (ratio > 1.25) {
    return 'slow';
  }
  if (ratio < 0.75) {
    return 'fast';
  }
  return 'normal';
}

export function formatTimingDuration(seconds: number): string {
  const safe = sanitizeSeconds(seconds);
  if (safe === 0) return '0s';
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  if (mins >= 10) {
    return `${roundTo(safe / 60, 1)}m`;
  }
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export function formatTimingMinutesLabel(seconds: number): string {
  const safe = sanitizeSeconds(seconds);
  if (safe < 60) {
    return `${safe} 秒`;
  }
  return `${roundTo(safe / 60, 1)} 分钟`;
}

function buildPromptPreview(prompt: string): string {
  const plain = String(prompt || '')
    .replace(/\$\$?([^$]+)\$\$?/g, (_m, inner: string) =>
      inner
        .replace(/\\begin\{cases\}[\s\S]*?\\end\{cases\}/g, '{分段函数}')
        .replace(/\\begin\{[^}]+\}|\\end\{[^}]+\}/g, '')
        .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)')
        .replace(/\\text\{([^}]*)\}/g, '$1')
        .replace(/\\(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|ln|log|lim|exp|max|min|det|rank)\b/g, '$1')
        .replace(/\\to\b/g, '→')
        .replace(/\\infty\b/g, '∞')
        .replace(/\\int\b/g, '∫')
        .replace(/\\sum\b/g, '∑')
        .replace(/\\cdot\b/g, '·')
        .replace(/\\times\b/g, '×')
        .replace(/\\le\b/g, '≤')
        .replace(/\\ge\b/g, '≥')
        .replace(/\\neq\b/g, '≠')
        .replace(/\\pm\b/g, '±')
        .replace(/\\alpha\b/g, 'α')
        .replace(/\\beta\b/g, 'β')
        .replace(/\\lambda\b/g, 'λ')
        .replace(/\\pi\b/g, 'π')
        .replace(/\\\\/g, '; ')
        .replace(/&/g, ' ')
        .replace(/\\left|\\right|\\,|\\;|\\quad/g, '')
        .replace(/\\[a-zA-Z]+/g, '')
        .replace(/[{}]/g, '')
    )
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= 42) return plain;
  return `${plain.slice(0, 41)}…`;
}

/**
 * Pure exam per-question timing analyzer.
 * Strictly zero-NaN safe on empty questions, missing records, 0-second durations, or invalid values.
 */
export function analyzeExamTiming(
  questions: Question[],
  timeSpentById?: Record<string, number> | null,
  answers?: Record<string, AnswerRecord> | null
): ExamTimingAnalysis {
  const safeQuestions = Array.isArray(questions) ? questions : [];
  const safeTimeMap =
    timeSpentById && typeof timeSpentById === 'object' ? timeSpentById : {};
  const safeAnswers =
    answers && typeof answers === 'object' ? answers : undefined;

  const rawDurations = safeQuestions.map((q) =>
    sanitizeSeconds(safeTimeMap[q.id])
  );
  const totalActualSec = rawDurations.reduce((sum, sec) => sum + sec, 0);
  const hasTimingData = totalActualSec > 0;

  let totalBenchmarkSec = 0;
  let trackedQuestions = 0;
  let fastCount = 0;
  let normalCount = 0;
  let slowCount = 0;
  let blackholeCount = 0;

  const items: QuestionTimingItem[] = safeQuestions.map((q, idx) => {
    const category = getQuestionTimingCategory(q);
    const meta = TIMING_CATEGORY_BENCHMARKS[category];
    const benchmarkSec = meta.benchmarkSec;
    const actualSec = rawDurations[idx] ?? 0;
    const isTracked = actualSec > 0;

    totalBenchmarkSec += benchmarkSec;
    if (isTracked) trackedQuestions += 1;

    const record = safeAnswers?.[q.id];
    const isCorrect = record ? Boolean(record.isCorrect) : null;
    const score =
      record && typeof record.score === 'number' && Number.isFinite(record.score)
        ? Math.max(0, Math.min(100, Math.round(record.score)))
        : null;
    const isFullScore =
      score !== null
        ? score >= 100 && isCorrect === true
        : isCorrect !== null
          ? isCorrect
          : null;

    const sharePct =
      totalActualSec > 0 ? roundTo((actualSec / totalActualSec) * 100, 1) : 0;
    const paceRatio =
      benchmarkSec > 0 && actualSec > 0
        ? roundTo(actualSec / benchmarkSec, 2)
        : 0;
    const overrunSec = Math.max(0, actualSec - benchmarkSec);
    const rating = classifyTimingRating(actualSec, benchmarkSec, isFullScore);

    if (rating === 'fast') fastCount += 1;
    else if (rating === 'slow') slowCount += 1;
    else if (rating === 'blackhole') blackholeCount += 1;
    else normalCount += 1;

    return {
      questionId: q.id,
      index: idx + 1,
      subjectLabel: getSubjectShortLabel(q),
      category,
      categoryLabel: meta.label,
      promptPreview: buildPromptPreview(q.prompt),
      actualSec,
      benchmarkSec,
      sharePct,
      paceRatio,
      overrunSec,
      rating,
      isTracked,
      isCorrect,
      score,
      isFullScore,
    };
  });

  // Top-3 blackhole questions ranked by severity (overrun * missed-score penalty)
  const blackholes: BlackholeQuestionItem[] = items
    .filter((item) => item.rating === 'blackhole')
    .map((item) => {
      const missedPenalty = item.isFullScore === false ? 1.45 : 1.0;
      const severityScore = roundTo(
        item.overrunSec * missedPenalty + item.paceRatio * 60,
        1
      );
      const actualMinutes = roundTo(item.actualSec / 60, 1);
      const scoreSuffix =
        item.isFullScore === false
          ? item.score !== null && item.score > 0
            ? `且未拿满分（仅得 ${item.score} 分）`
            : '且未拿满分'
          : item.isFullScore === true
            ? '（虽拿满分但耗时过重）'
            : '';
      const alertText = `第 ${item.index} 题 · ${item.subjectLabel}${item.categoryLabel}停留 ${formatTimingMinutesLabel(item.actualSec)}${scoreSuffix}，超出基准 ${item.paceRatio.toFixed(1)} 倍`;

      return {
        questionId: item.questionId,
        index: item.index,
        subjectLabel: item.subjectLabel,
        categoryLabel: item.categoryLabel,
        actualSec: item.actualSec,
        actualMinutes,
        benchmarkSec: item.benchmarkSec,
        paceRatio: item.paceRatio,
        sharePct: item.sharePct,
        isCorrect: item.isCorrect,
        score: item.score,
        severityScore,
        alertText,
      };
    })
    .sort((a, b) => b.severityScore - a.severityScore)
    .slice(0, 3);

  // Per-category timing aggregation
  const categoryStats: CategoryTimingStat[] = [];
  for (const catId of CATEGORY_ORDER) {
    const catItems = items.filter((item) => item.category === catId);
    if (catItems.length === 0) continue;
    const meta = TIMING_CATEGORY_BENCHMARKS[catId];
    const catTotalSec = catItems.reduce((sum, item) => sum + item.actualSec, 0);
    const catTracked = catItems.filter((item) => item.isTracked).length;
    const avgActualSec =
      catItems.length > 0 ? Math.round(catTotalSec / catItems.length) : 0;
    const avgPaceRatio =
      meta.benchmarkSec > 0 && avgActualSec > 0
        ? roundTo(avgActualSec / meta.benchmarkSec, 2)
        : 0;
    const sharePct =
      totalActualSec > 0 ? roundTo((catTotalSec / totalActualSec) * 100, 1) : 0;
    const rating = classifyTimingRating(avgActualSec, meta.benchmarkSec, null);

    categoryStats.push({
      category: catId,
      label: meta.label,
      questionCount: catItems.length,
      trackedCount: catTracked,
      totalActualSec: catTotalSec,
      avgActualSec,
      benchmarkSec: meta.benchmarkSec,
      avgPaceRatio,
      sharePct,
      rating,
    });
  }

  const totalQuestions = safeQuestions.length;
  const avgSecPerQuestion =
    totalQuestions > 0 && hasTimingData
      ? Math.round(totalActualSec / totalQuestions)
      : 0;
  const overallPaceRatio =
    totalBenchmarkSec > 0 && hasTimingData
      ? roundTo(totalActualSec / totalBenchmarkSec, 2)
      : 0;

  let overallRating: TimingSpeedRating = 'normal';
  if (!hasTimingData) {
    overallRating = 'normal';
  } else if (blackholes.length > 0 || overallPaceRatio >= 1.65) {
    overallRating = 'blackhole';
  } else if (overallPaceRatio > 1.2) {
    overallRating = 'slow';
  } else if (overallPaceRatio < 0.78) {
    overallRating = 'fast';
  } else {
    overallRating = 'normal';
  }

  const strategies = buildPacingStrategies({
    hasTimingData,
    blackholes,
    categoryStats,
    items,
    overallPaceRatio,
  });

  return {
    totalQuestions,
    trackedQuestions,
    hasTimingData,
    totalActualSec,
    totalBenchmarkSec,
    avgSecPerQuestion,
    overallPaceRatio,
    overallRating,
    fastCount,
    normalCount,
    slowCount,
    blackholeCount,
    items,
    blackholes,
    categoryStats,
    strategies,
  };
}

function buildPacingStrategies(input: {
  hasTimingData: boolean;
  blackholes: BlackholeQuestionItem[];
  categoryStats: CategoryTimingStat[];
  items: QuestionTimingItem[];
  overallPaceRatio: number;
}): string[] {
  const { hasTimingData, blackholes, categoryStats, items, overallPaceRatio } =
    input;

  if (!hasTimingData) {
    return [
      '基准配速建议：单选题控制在 1.5 分钟内，多选题 2 分钟内，计算解答与大题单题上限 6 分钟，避免前松后紧。',
      '设立硬止损线：单题思考超过基准耗时 1.5 倍仍无明确切入点时，立刻标记存疑跳过，确保整卷易得分模块 100% 写完。',
    ];
  }

  const strategies: string[] = [];

  if (blackholes.length > 0) {
    const worst = blackholes[0];
    const stopLossMin = Math.max(
      1.5,
      roundTo((worst.benchmarkSec * 1.35) / 60, 1)
    );
    strategies.push(
      `单题止损红线：${worst.subjectLabel}${worst.categoryLabel}（第 ${worst.index} 题）吞噬了 ${worst.sharePct}% 总用时；下场遇到卡壳超过 ${stopLossMin} 分钟立即标疑跳过，先稳拿后段大题步骤分。`
    );
  }

  const slowestCategory = [...categoryStats]
    .filter((c) => c.avgActualSec > 0)
    .sort((a, b) => b.avgPaceRatio - a.avgPaceRatio)[0];

  if (slowestCategory && slowestCategory.avgPaceRatio > 1.15) {
    const targetSec = Math.max(30, slowestCategory.benchmarkSec);
    strategies.push(
      `分题型压时：${slowestCategory.label}当前题均 ${formatTimingDuration(slowestCategory.avgActualSec)}（基准 ${formatTimingDuration(targetSec)}），建议专项限时刷题将该类题均压缩至 ${formatTimingDuration(targetSec)} 以内。`
    );
  } else if (overallPaceRatio > 0 && overallPaceRatio < 0.75) {
    strategies.push(
      `富裕时间复核：本场整体用时仅为基准的 ${(overallPaceRatio * 100).toFixed(0)}%，建议将结余时间定向回查计算正负号、边界条件与多选漏选陷阱。`
    );
  }

  const fastMistakes = items.filter(
    (item) => item.rating === 'fast' && item.isCorrect === false
  );
  if (fastMistakes.length > 0) {
    const qIndices = fastMistakes
      .slice(0, 3)
      .map((item) => `第 ${item.index} 题`)
      .join('、');
    strategies.push(
      `警惕抢快失分：${qIndices} 用时极短但判断出错，下场客观题至少留出 20–30 秒通读题干限定词（如「非」「不成立」「连续且可导」）后再落选。`
    );
  }

  if (strategies.length < 2) {
    strategies.push(
      '两轮推进策略：第一轮按基准时长完成所有有思路题目，预留总时长 15% 进入第二轮攻坚标疑题与演草纸步骤验算。'
    );
  }

  if (strategies.length < 3) {
    const untrackedCount = items.filter((item) => !item.isTracked).length;
    if (untrackedCount > 0) {
      strategies.push(
        `完整节奏覆盖：本场有 ${untrackedCount} 题停留不足 1 秒或未作答，建议考前先用 2 分钟浏览全卷题型权重并排好作答次序。`
      );
    } else {
      strategies.push(
        '保持稳态手感：当前各题型耗时分布相对均衡，下场可尝试将解答题前两步列式时间再压缩 10%，为压轴检查腾出缓冲。'
      );
    }
  }

  return strategies.slice(0, 3);
}
