// ============================================================================
// 青禾学律 · QingHe StudyOS — Mistake DNA Engine (v2.8.0)
// Structured 5-dimension cognitive mistake attribution, clustering & surgical drill
// ============================================================================

import type {
  Course,
  KnowledgeNode,
  MistakeDnaCluster,
  MistakeErrorTag,
  MistakeItem,
  MistakeReasonTag,
  Question,
} from '../types';

export interface MistakeReasonMetaItem {
  label: string;
  shortLabel: string;
  description: string;
  prescription: string;
  accentClass: string;
}

export const MISTAKE_REASON_ORDER: MistakeReasonTag[] = [
  'concept_gap',
  'calculation_slip',
  'misread_condition',
  'stuck_strategy',
  'memory_lapse',
];

export const MISTAKE_REASON_META: Record<MistakeReasonTag, MistakeReasonMetaItem> = {
  concept_gap: {
    label: '概念盲区',
    shortLabel: '概念盲区',
    description: '核心定理前提、概念边界或易混机制尚未厘清，导致原理判断出现偏差。',
    prescription:
      '回到对应知识节点用费曼复述重梳定义前提与反例，再连刷 2 道同考点概念辨析题闭环。',
    accentClass:
      'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]',
  },
  calculation_slip: {
    label: '计算粗心',
    shortLabel: '计算粗心',
    description: '解题思路基本正确，但在代数化简、正负号、泰勒阶数或数值代入环节出现笔误。',
    prescription:
      '强制分步书写演草纸并在关键变号处做边界特值验算，通过 15 分钟限时运算手术卷固化精度。',
    accentClass:
      'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]',
  },
  misread_condition: {
    label: '审题漏条件',
    shortLabel: '审题漏条件',
    description: '忽略题干隐含约束（如重根次数、定义域、否定词或语境限定），导致设法或定位偏移。',
    prescription:
      '建立「先圈题干限定词与边界条件，再列式作答」双步核验动作，专项回刷高频陷阱题。',
    accentClass:
      'border-[var(--qh-warning-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-warn)]',
  },
  stuck_strategy: {
    label: '思路卡壳',
    shortLabel: '思路卡壳',
    description: '面对综合推导、辅助函数构造或长难句主干拆解时缺少切入抓手，半途停滞。',
    prescription:
      '提炼「题型触发词 → 第一步突破口」模板清单，重练同类压轴与同源变式题建立条件反射。',
    accentClass:
      'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]',
  },
  memory_lapse: {
    label: '记忆遗忘',
    shortLabel: '记忆遗忘',
    description: '核心公式、考研熟词僻义、代谢途径或政治核心表述在提取时模糊失准。',
    prescription:
      '立刻将薄弱公式与高频词条转入 FSRS 闪卡队列强化间隔提取，并配合睡前 10 分钟听背复盘。',
    accentClass:
      'border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]',
  },
};

export type InferMistakeReasonInput = Partial<
  Pick<
    MistakeItem,
    'errorTag' | 'aiDiagnosis' | 'wrongAnswer' | 'courseId' | 'reasonTag'
  >
> & {
  userNote?: string;
};

const MISREAD_KEYWORDS =
  /(漏看|漏条件|审题|未核验|忽略了|看错题|没看清|读错|否定词|定义域|边界条件|重根|特解.*乘|双逗号|限定词|条件遗漏)/i;
const CALCULATION_KEYWORDS =
  /(算错|计算|正负号|遗漏负号|负号|符号写反|粗心|笔误|抄错|加减|系数|马虎|主部相消|小数|手滑|展开.*阶|数值代入)/i;
const MEMORY_KEYWORDS =
  /(忘背|忘了|背错|背混|记忆|公式忘|熟词|词义|词汇|默写|记不清|遗忘|背诵|复合物|没记住|想不起来)/i;
const STRATEGY_KEYWORDS =
  /(卡壳|没思路|无从下手|不会做|构造.*辅助函数|辅助函数|长难句|主干|推导缺步|缺步|拆解|思路断|不知道怎么|切入点|压轴)/i;
const CONCEPT_KEYWORDS =
  /(概念|定义|定理|原理|混淆|区别|机制|机理|本质|分不清|抑制|动力学|充分必要|等价条件)/i;

const ERROR_TAG_TO_REASON: Record<MistakeErrorTag, MistakeReasonTag> = {
  计算失误: 'calculation_slip',
  粗心大意: 'calculation_slip',
  审题漏条件: 'misread_condition',
  思路卡壳: 'stuck_strategy',
  推导缺步: 'stuck_strategy',
  长难句拆解: 'stuck_strategy',
  公式忘背: 'memory_lapse',
  记忆模糊: 'memory_lapse',
  词汇辨析: 'memory_lapse',
  概念混淆: 'concept_gap',
};

function matchKeywordsToReason(text?: string): MistakeReasonTag | null {
  const cleaned = (text || '').trim();
  if (!cleaned) return null;
  if (MISREAD_KEYWORDS.test(cleaned)) return 'misread_condition';
  if (CALCULATION_KEYWORDS.test(cleaned)) return 'calculation_slip';
  if (MEMORY_KEYWORDS.test(cleaned)) return 'memory_lapse';
  if (STRATEGY_KEYWORDS.test(cleaned)) return 'stuck_strategy';
  if (CONCEPT_KEYWORDS.test(cleaned)) return 'concept_gap';
  return null;
}

function isBlankAnswer(ans: string | string[] | undefined): boolean {
  if (ans === undefined || ans === null) return true;
  if (Array.isArray(ans)) return ans.length === 0;
  const trimmed = ans.trim();
  return trimmed.length === 0 || trimmed === '未作答';
}

function normalizeAnswerList(ans: string | string[] | undefined): string[] {
  if (!ans) return [];
  if (Array.isArray(ans)) {
    return ans.map((x) => x.trim().toUpperCase()).filter(Boolean);
  }
  return ans
    .split(/[,，、\s]+/)
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
}

function isNearNumericSlip(
  wrong: string | string[] | undefined,
  correct: string | string[] | undefined
): boolean {
  if (typeof wrong !== 'string' || typeof correct !== 'string') return false;
  const wNums = wrong.match(/-?\d+(?:\.\d+)?/g);
  const cNums = correct.match(/-?\d+(?:\.\d+)?/g);
  if (!wNums || !cNums || wNums.length === 0 || cNums.length === 0) return false;
  const wVal = Number(wNums[0]);
  const cVal = Number(cNums[0]);
  if (!Number.isFinite(wVal) || !Number.isFinite(cVal)) return false;
  // Sign flip or close magnitude slip
  return (wVal !== 0 && wVal === -cVal) || (wVal !== cVal && Math.abs(wVal - cVal) <= 2);
}

/**
 * Heuristic auto-tagger classifying a mistake into one of 5 Mistake DNA cognitive causes
 * based on user note keywords, error tag, AI diagnosis, answer mismatch patterns, subject & question type.
 */
export function inferMistakeReasonTag(
  mistake: InferMistakeReasonInput,
  question?: Question
): MistakeReasonTag {
  // 1. Explicit user note keywords carry highest intent signal
  const fromUserNote = matchKeywordsToReason(mistake.userNote);
  if (fromUserNote) return fromUserNote;

  // 2. Structured Kaoyan errorTag mapping
  if (mistake.errorTag && mistake.errorTag in ERROR_TAG_TO_REASON) {
    return ERROR_TAG_TO_REASON[mistake.errorTag];
  }

  // 3. AI diagnosis textual cues
  const fromDiagnosis = matchKeywordsToReason(mistake.aiDiagnosis);
  if (fromDiagnosis) return fromDiagnosis;

  // 4. Answer mismatch patterns (blank / partial multi-choice / sign-flip numeric slip)
  if (isBlankAnswer(mistake.wrongAnswer)) {
    if (question?.type === 'short_answer' || question?.type === 'feynman') {
      return 'stuck_strategy';
    }
    return 'memory_lapse';
  }

  if (question) {
    if (question.type === 'multi') {
      const wrongList = normalizeAnswerList(mistake.wrongAnswer);
      const correctList = normalizeAnswerList(question.correctAnswer);
      const overlap = wrongList.filter((item) => correctList.includes(item)).length;
      if (overlap > 0 && overlap < Math.max(wrongList.length, correctList.length)) {
        return 'misread_condition';
      }
    }

    if (
      question.type === 'short_answer' &&
      isNearNumericSlip(mistake.wrongAnswer, question.correctAnswer)
    ) {
      return 'calculation_slip';
    }
  }

  // 5. Subject & question-type fallback
  const subject = question?.subjectKind;
  const courseId = mistake.courseId || question?.courseId || '';

  if (subject === 'math2' || courseId === 'course-math2') {
    if (question?.type === 'short_answer' || question?.type === 'feynman') {
      return 'stuck_strategy';
    }
    return 'calculation_slip';
  }

  if (subject === 'english1' || courseId === 'course-eng1') {
    if (question?.passage) {
      return 'misread_condition';
    }
    return 'memory_lapse';
  }

  if (
    subject === 'biology' ||
    subject === 'politics' ||
    courseId === 'course-nju-bio' ||
    courseId === 'course-politics'
  ) {
    return 'concept_gap';
  }

  return 'concept_gap';
}

/**
 * Resolves the effective MistakeReasonTag for an existing mistake, honoring manual overrides first.
 */
export function resolveMistakeReasonTag(
  mistake: MistakeItem,
  question?: Question
): MistakeReasonTag {
  if (mistake.reasonTag && mistake.reasonTag in MISTAKE_REASON_META) {
    return mistake.reasonTag;
  }
  return inferMistakeReasonTag(mistake, question);
}

/**
 * Aggregates mistakes into all 5 MistakeDnaCluster buckets sorted by unresolvedCount / count desc.
 * Always produces exact integer sharePct (0 when empty — never NaN).
 */
export function buildMistakeDnaClusters(
  mistakes: MistakeItem[],
  questions: Question[],
  courses: Course[],
  nodes: KnowledgeNode[]
): MistakeDnaCluster[] {
  const questionMap = new Map<string, Question>(questions.map((q) => [q.id, q]));
  const nodeMap = new Map<string, KnowledgeNode>(nodes.map((n) => [n.id, n]));
  const validCourseIds = new Set<string>(courses.map((c) => c.id));

  const buckets = new Map<
    MistakeReasonTag,
    {
      count: number;
      unresolvedCount: number;
      courseWeight: Map<string, number>;
      nodeWeight: Map<string, number>;
    }
  >();

  for (const tag of MISTAKE_REASON_ORDER) {
    buckets.set(tag, {
      count: 0,
      unresolvedCount: 0,
      courseWeight: new Map(),
      nodeWeight: new Map(),
    });
  }

  const totalMistakes = Array.isArray(mistakes) ? mistakes.length : 0;

  for (const mistake of mistakes || []) {
    const question = questionMap.get(mistake.questionId);
    const tag = resolveMistakeReasonTag(mistake, question);
    const bucket = buckets.get(tag);
    if (!bucket) continue;

    bucket.count += 1;
    if (!mistake.resolved) {
      bucket.unresolvedCount += 1;
    }

    const weight = (mistake.resolved ? 1 : 2) * Math.max(1, mistake.wrongCount || 1);
    const resolvedCourseId = mistake.courseId || question?.courseId;
    if (
      resolvedCourseId &&
      (validCourseIds.size === 0 || validCourseIds.has(resolvedCourseId))
    ) {
      bucket.courseWeight.set(
        resolvedCourseId,
        (bucket.courseWeight.get(resolvedCourseId) || 0) + weight
      );
    }

    const node = nodeMap.get(mistake.nodeId);
    if (node?.title) {
      bucket.nodeWeight.set(
        node.title,
        (bucket.nodeWeight.get(node.title) || 0) + weight
      );
    }
  }

  const orderIndex = new Map<MistakeReasonTag, number>(
    MISTAKE_REASON_ORDER.map((tag, idx) => [tag, idx])
  );

  return MISTAKE_REASON_ORDER.map((tag): MistakeDnaCluster => {
    const bucket = buckets.get(tag)!;
    const meta = MISTAKE_REASON_META[tag];
    const sharePct =
      totalMistakes > 0 ? Math.round((bucket.count / totalMistakes) * 100) : 0;

    const topCourseIds = Array.from(bucket.courseWeight.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([courseId]) => courseId);

    const topNodeTitles = Array.from(bucket.nodeWeight.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([title]) => title);

    return {
      reasonTag: tag,
      label: meta.label,
      count: bucket.count,
      unresolvedCount: bucket.unresolvedCount,
      sharePct,
      topCourseIds,
      topNodeTitles,
      prescription: meta.prescription,
    };
  }).sort((a, b) => {
    if (b.unresolvedCount !== a.unresolvedCount) {
      return b.unresolvedCount - a.unresolvedCount;
    }
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    return (orderIndex.get(a.reasonTag) ?? 0) - (orderIndex.get(b.reasonTag) ?? 0);
  });
}

export function getDominantMistakeCluster(
  clusters: MistakeDnaCluster[]
): MistakeDnaCluster | null {
  if (!clusters || clusters.length === 0) return null;
  const unresolvedTop = clusters.find((c) => c.unresolvedCount > 0);
  if (unresolvedTop) return unresolvedTop;
  const anyTop = clusters.find((c) => c.count > 0);
  return anyTop ?? null;
}

export interface MistakeSurgeryAssembly {
  title: string;
  targetTag: MistakeReasonTag | 'all';
  questions: Question[];
}

/**
 * Assembles up to 6 highest-priority unresolved mistakes matching `reasonTag`
 * (supplementing with sibling same-node reinforcement questions from `questions`
 * when fewer than 4 mistakes exist) for a focused 15-minute surgical drill.
 */
export function assembleMistakeSurgeryQuestions(
  mistakes: MistakeItem[],
  questions: Question[],
  reasonTag?: MistakeReasonTag
): MistakeSurgeryAssembly {
  const targetTag: MistakeReasonTag | 'all' = reasonTag ?? 'all';
  const title =
    targetTag === 'all'
      ? '15 分钟错题病灶清零卷 · 综合外科手术'
      : `15 分钟病灶清零卷 · 「${MISTAKE_REASON_META[targetTag].label}」专项手术`;

  const questionMap = new Map<string, Question>(questions.map((q) => [q.id, q]));

  const matchingUnresolved = (mistakes || [])
    .filter((m) => !m.resolved)
    .filter((m) => {
      const q = questionMap.get(m.questionId);
      if (!q) return false;
      if (!reasonTag) return true;
      return resolveMistakeReasonTag(m, q) === reasonTag;
    })
    .sort((a, b) => {
      if ((b.wrongCount || 1) !== (a.wrongCount || 1)) {
        return (b.wrongCount || 1) - (a.wrongCount || 1);
      }
      const nextA = Date.parse(a.nextReviewAt || '') || 0;
      const nextB = Date.parse(b.nextReviewAt || '') || 0;
      if (nextA !== nextB) return nextA - nextB;
      const lastA = Date.parse(a.lastWrongAt || '') || 0;
      const lastB = Date.parse(b.lastWrongAt || '') || 0;
      return lastB - lastA;
    });

  if (matchingUnresolved.length === 0) {
    return {
      title,
      targetTag,
      questions: [],
    };
  }

  const selected: Question[] = [];
  const selectedIds = new Set<string>();
  const targetNodeIds: string[] = [];
  const targetNodeSet = new Set<string>();
  const targetCourseSet = new Set<string>();

  for (const mistake of matchingUnresolved) {
    const q = questionMap.get(mistake.questionId);
    if (!q || selectedIds.has(q.id)) continue;
    selected.push(q);
    selectedIds.add(q.id);
    if (mistake.nodeId && !targetNodeSet.has(mistake.nodeId)) {
      targetNodeSet.add(mistake.nodeId);
      targetNodeIds.push(mistake.nodeId);
    }
    if (mistake.courseId) {
      targetCourseSet.add(mistake.courseId);
    }
    if (selected.length >= 6) break;
  }

  // If fewer than 4 mistakes exist, add sibling same-node reinforcement questions (up to 4)
  if (selected.length < 4 && targetNodeIds.length > 0) {
    const nodeRank = new Map<string, number>(
      targetNodeIds.map((nid, idx) => [nid, idx])
    );

    const sameNodeSiblings = questions
      .filter((q) => !selectedIds.has(q.id) && targetNodeSet.has(q.nodeId))
      .sort((a, b) => {
        const rankDiff = (nodeRank.get(a.nodeId) ?? 99) - (nodeRank.get(b.nodeId) ?? 99);
        if (rankDiff !== 0) return rankDiff;
        const variantScoreA = a.source === 'mistake_variant' ? 1 : 0;
        const variantScoreB = b.source === 'mistake_variant' ? 1 : 0;
        if (variantScoreB !== variantScoreA) return variantScoreB - variantScoreA;
        return (b.difficulty || 3) - (a.difficulty || 3);
      });

    for (const sibling of sameNodeSiblings) {
      selected.push(sibling);
      selectedIds.add(sibling.id);
      if (selected.length >= 4) break;
    }
  }

  // Fallback: if same-node pool had fewer siblings, reinforce from same course (up to 4)
  if (selected.length < 4 && targetCourseSet.size > 0) {
    const sameCourseSiblings = questions
      .filter((q) => !selectedIds.has(q.id) && targetCourseSet.has(q.courseId))
      .sort((a, b) => (b.difficulty || 3) - (a.difficulty || 3));

    for (const sibling of sameCourseSiblings) {
      selected.push(sibling);
      selectedIds.add(sibling.id);
      if (selected.length >= 4) break;
    }
  }

  return {
    title,
    targetTag,
    questions: selected.slice(0, 6),
  };
}
