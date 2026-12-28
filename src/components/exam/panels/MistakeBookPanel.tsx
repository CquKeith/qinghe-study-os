import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowsOutSimple,
  Camera,
  CaretDown,
  CaretUp,
  CheckCircle,
  ClockCountdown,
  Crosshair,
  Dna,
  FirstAidKit,
  Funnel,
  Lightning,
  Printer,
  Repeat,
  Sparkle,
  Trophy,
} from '@phosphor-icons/react';
import {
  buildMistakeDnaClusters,
  getDominantMistakeCluster,
  MISTAKE_REASON_META,
  MISTAKE_REASON_ORDER,
  resolveMistakeReasonTag,
} from '../../../services/mistakeDna';
import {
  MISTAKE_FSRS_RATINGS,
  formatMistakeNextReviewBadge,
  getDueMistakes,
} from '../../../services/mistakeVariantEngine';
import { useStudyStore } from '../../../store/useStudyStore';
import type { MistakeErrorTag, MistakeReasonTag } from '../../../types';
import { MathText } from '../../common/MathText';
import { ViewFallback } from '../../common/ViewFallback';
import {
  formatAnswerDisplay,
  KAOYAN_MISTAKE_TAG_FILTERS,
} from './examShared';

const LazyMistakeVariantModal = React.lazy(() =>
  import('../MistakeVariantModal').then((m) => ({
    default: m.MistakeVariantModal,
  }))
);

export interface MistakeBookPanelProps {
  courseFilter: string;
  onChangeCourseFilter: (courseId: string) => void;
  onOpenPaperModal: () => void;
}

const MISTAKE_PAGE_SIZE = 18;

export function MistakeBookPanel({
  courseFilter,
  onChangeCourseFilter,
  onOpenPaperModal,
}: MistakeBookPanelProps) {
  const {
    state,
    unresolvedMistakes,
    startAfterClassQuiz,
    startMistakeDrill,
    startMistakeSurgeryQuiz,
    markMistakeResolved,
    updateMistakeReasonTag,
    reviewMistakeFsrs,
    exportMistakePaper,
  } = useStudyStore();

  const [mistakeTagFilter, setMistakeTagFilter] = useState<
    'all' | MistakeErrorTag
  >('all');
  const [mistakeReasonFilter, setMistakeReasonFilter] = useState<
    'all' | MistakeReasonTag
  >('all');
  const [showResolvedMistakes, setShowResolvedMistakes] = useState(false);
  const [dueOnlyFilter, setDueOnlyFilter] = useState(false);
  const [activeVariantMistakeId, setActiveVariantMistakeId] = useState<
    string | null
  >(null);
  const [visibleMistakeCount, setVisibleMistakeCount] =
    useState(MISTAKE_PAGE_SIZE);

  useEffect(() => {
    setVisibleMistakeCount(MISTAKE_PAGE_SIZE);
  }, [
    courseFilter,
    mistakeTagFilter,
    mistakeReasonFilter,
    showResolvedMistakes,
    dueOnlyFilter,
  ]);

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );
  const nodeMap = useMemo(
    () => new Map(state.nodes.map((n) => [n.id, n])),
    [state.nodes]
  );
  const questionMap = useMemo(
    () => new Map(state.questions.map((q) => [q.id, q])),
    [state.questions]
  );

  const mistakeTagCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    for (const m of state.mistakes) {
      if (!showResolvedMistakes && m.resolved) continue;
      if (courseFilter !== 'all' && m.courseId !== courseFilter) continue;
      counts.all += 1;
      counts[m.errorTag] = (counts[m.errorTag] || 0) + 1;
    }
    return counts;
  }, [state.mistakes, showResolvedMistakes, courseFilter]);

  const mistakeDnaClusters = useMemo(
    () =>
      buildMistakeDnaClusters(
        state.mistakes,
        state.questions,
        state.courses,
        state.nodes
      ),
    [state.mistakes, state.questions, state.courses, state.nodes]
  );

  const dominantDnaCluster = useMemo(
    () => getDominantMistakeCluster(mistakeDnaClusters),
    [mistakeDnaClusters]
  );

  const dueMistakes = useMemo(
    () =>
      getDueMistakes(
        courseFilter === 'all'
          ? state.mistakes
          : state.mistakes.filter((m) => m.courseId === courseFilter)
      ),
    [state.mistakes, courseFilter]
  );

  const dueMistakeIdSet = useMemo(
    () => new Set(dueMistakes.map((m) => m.id)),
    [dueMistakes]
  );

  const activeVariantMistake = useMemo(
    () =>
      activeVariantMistakeId
        ? state.mistakes.find((m) => m.id === activeVariantMistakeId) ?? null
        : null,
    [activeVariantMistakeId, state.mistakes]
  );

  const filteredMistakes = useMemo(() => {
    return state.mistakes.filter((m) => {
      if (dueOnlyFilter) {
        if (m.resolved || !dueMistakeIdSet.has(m.id)) return false;
      } else if (!showResolvedMistakes && m.resolved) {
        return false;
      }
      if (courseFilter !== 'all' && m.courseId !== courseFilter) return false;
      if (mistakeTagFilter !== 'all' && m.errorTag !== mistakeTagFilter)
        return false;
      if (mistakeReasonFilter !== 'all') {
        const resolvedReason = resolveMistakeReasonTag(
          m,
          questionMap.get(m.questionId)
        );
        if (resolvedReason !== mistakeReasonFilter) return false;
      }
      return true;
    });
  }, [
    state.mistakes,
    dueOnlyFilter,
    dueMistakeIdSet,
    showResolvedMistakes,
    courseFilter,
    mistakeTagFilter,
    mistakeReasonFilter,
    questionMap,
  ]);

  const hasCourseMistakes = unresolvedMistakes.some(
    (m) => (courseFilter === 'all' || m.courseId === courseFilter) && questionMap.has(m.questionId)
  );

  const visibleMistakes = useMemo(
    () => filteredMistakes.slice(0, visibleMistakeCount),
    [filteredMistakes, visibleMistakeCount]
  );

  const remainingMistakesCount = Math.max(
    0,
    filteredMistakes.length - visibleMistakes.length
  );

  const avgExamScore = useMemo(() => {
    if (state.examReports.length === 0) return null;
    const sum = state.examReports.reduce((s, r) => s + r.score, 0);
    return Math.round(sum / state.examReports.length);
  }, [state.examReports]);

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
        <div className="qh-card p-4">
          <span className="text-xs text-[#52665E]">待攻克错题</span>
          <p className="font-mono-num mt-1 text-2xl font-bold text-[#C43131]">
            {unresolvedMistakes.length}
          </p>
          <span className="text-[11px] text-[#7C8F87]">
            自动纳入周测 30% 题池
          </span>
        </div>
        <div className="qh-card p-4">
          <span className="text-xs text-[#52665E]">已攻克归档</span>
          <p className="font-mono-num mt-1 text-2xl font-bold text-[#1B7F5C]">
            {state.mistakes.filter((m) => m.resolved).length}
          </p>
          <span className="text-[11px] text-[#7C8F87]">
            重测达 85 分以上自动销账
          </span>
        </div>
        <div className="qh-card p-4">
          <span className="text-xs text-[#52665E]">历史测评均分</span>
          <p className="font-mono-num mt-1 text-2xl font-bold text-[#14241E]">
            {avgExamScore !== null ? `${avgExamScore} 分` : '--'}
          </p>
          <span className="text-[11px] text-[#7C8F87]">
            累计 {state.examReports.length} 份成绩单
          </span>
        </div>
        <div className="qh-card p-4">
          <span className="text-xs text-[#52665E]">快速提分行动</span>
          <button
            type="button"
            disabled={!hasCourseMistakes}
            onClick={() =>
              startMistakeDrill(
                courseFilter === 'all' ? undefined : courseFilter
              )
            }
            className="mt-2 inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#15694B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Repeat size={14} weight="bold" />
            <span>{hasCourseMistakes ? '一键刷错题' : '暂无待练错题'}</span>
          </button>
        </div>
      </div>

      {/* Mistake DNA Surgical Drill Summary Strip */}
      <div
        data-mistake-dna-strip="true"
        className="qh-card p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                <Dna size={13} weight="duotone" />
                <span>错题基因外科手术</span>
              </span>
              {dominantDnaCluster && unresolvedMistakes.length > 0 && (
                <span className="font-mono-num rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-warn)]">
                  头号病灶：{dominantDnaCluster.label}（
                  {dominantDnaCluster.unresolvedCount} 题 ·{' '}
                  {dominantDnaCluster.sharePct}%）
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
              {dominantDnaCluster && unresolvedMistakes.length > 0
                ? `靶向处方：${dominantDnaCluster.prescription}`
                : '当前暂无待清零的错题病灶。完成随堂测、周测或拍录纸质错题后，系统将自动聚类 5 维错因基因并支持一键发起 15 分钟靶向清零手术卷。'}
            </p>
          </div>

          <button
            type="button"
            disabled={unresolvedMistakes.length === 0}
            onClick={() =>
              startMistakeSurgeryQuiz(
                mistakeReasonFilter !== 'all'
                  ? mistakeReasonFilter
                  : dominantDnaCluster?.reasonTag
              )
            }
            className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(20,36,30,0.12)] transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <FirstAidKit size={15} weight="duotone" />
            <span>发起 15 分钟病灶清零卷</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--qh-border)] pt-3">
          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--qh-ink-secondary)]">
            <Crosshair size={13} weight="duotone" />
            <span>按基因靶点筛选：</span>
          </span>
          <button
            type="button"
            onClick={() => setMistakeReasonFilter('all')}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition ${
              mistakeReasonFilter === 'all'
                ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
            }`}
          >
            <span>全部基因</span>
            <span className="font-mono-num text-[10.5px] opacity-85">
              {state.mistakes.length}
            </span>
          </button>
          {mistakeDnaClusters.map((cluster) => {
            const active = mistakeReasonFilter === cluster.reasonTag;
            const meta = MISTAKE_REASON_META[cluster.reasonTag];
            return (
              <button
                key={cluster.reasonTag}
                type="button"
                onClick={() =>
                  setMistakeReasonFilter((prev) =>
                    prev === cluster.reasonTag ? 'all' : cluster.reasonTag
                  )
                }
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition ${
                  active
                    ? `${meta.accentClass} ring-1 ring-current`
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <span>{cluster.label}</span>
                <span className="font-mono-num text-[10.5px] font-semibold">
                  {cluster.unresolvedCount}题
                </span>
                <span className="font-mono-num text-[10px] opacity-75">
                  {cluster.sharePct}%
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* FSRS Due Mistake Review Strip */}
      <div
        data-testid="mistake-fsrs-due-strip"
        className="qh-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--qh-warn)]">
            <ClockCountdown size={14} weight="duotone" />
            <span>今日到期复刷错题</span>
            <span className="font-mono-num rounded-full bg-[var(--qh-surface)] px-1.5 py-0 text-[11px] font-bold">
              {dueMistakes.length}
            </span>
          </span>
          <span className="text-xs text-[var(--qh-ink-secondary)]">
            {dueMistakes.length > 0
              ? '按 FSRS 1 / 3 / 7 / 21 天遗忘间隔精准召回，配合「一题三变」通关才算真清零。'
              : '今日到期错题已全部清零，可按 FSRS 节奏等待下次间隔召回或直接刷题库变式。'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="mistake-due-filter-btn"
            aria-pressed={dueOnlyFilter}
            onClick={() => setDueOnlyFilter((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
              dueOnlyFilter
                ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]'
            }`}
          >
            <ClockCountdown size={13} weight="bold" />
            <span>
              {dueOnlyFilter
                ? `正在只看今日到期（${dueMistakes.length}）`
                : `筛选今日到期复刷（${dueMistakes.length}）`}
            </span>
          </button>

          {dueMistakes.length > 0 && (
            <button
              type="button"
              data-testid="start-first-due-variant-btn"
              onClick={() => setActiveVariantMistakeId(dueMistakes[0].id)}
              className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
            >
              <Sparkle size={13} weight="fill" />
              <span>变式复刷首道到期题</span>
            </button>
          )}
        </div>
      </div>

      {/* Mistake Notebook Controls: Course Filter + Kaoyan Error Tag Pills */}
      <div className="space-y-3 rounded-[14px] border border-[#DCE5DF] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#52665E]">科目：</span>
            <button
              type="button"
              onClick={() => onChangeCourseFilter('all')}
              className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                courseFilter === 'all'
                  ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                  : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
              }`}
            >
              全部课程
            </button>
            {state.courses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onChangeCourseFilter(c.id)}
                className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                  courseFilter === c.id
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                {c.shortName}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenPaperModal}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(20,36,30,0.12)] transition hover:bg-[#15694B] active:scale-[0.98] qh-focus-ring"
            >
              <Camera size={14} weight="duotone" />
              <span>+ 拍纸质错题入库</span>
            </button>

            <button
              type="button"
              onClick={() => exportMistakePaper(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-1.5 text-xs font-semibold text-[#1B7F5C] transition hover:bg-[#1B7F5C] hover:text-white active:scale-[0.98]"
            >
              <Printer size={14} weight="duotone" />
              <span>导出 A4 错题卷（打印/PDF）</span>
            </button>

            <label className="inline-flex items-center gap-2 text-xs text-[#52665E]">
              <input
                type="checkbox"
                checked={showResolvedMistakes}
                onChange={(e) => setShowResolvedMistakes(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#1B7F5C]"
              />
              <span>显示已攻克错题</span>
            </label>
          </div>
        </div>

        {/* Kaoyan Error Tag Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#DCE5DF] pt-3">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#52665E]">
            <Funnel size={13} />
            考研错因标签：
          </span>
          {KAOYAN_MISTAKE_TAG_FILTERS.map((tag) => {
            const active = mistakeTagFilter === tag.id;
            const count = mistakeTagCounts[tag.id] ?? 0;
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => setMistakeTagFilter(tag.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? tag.id === 'all'
                      ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                      : 'border-[#C43131] bg-[#FCECEC] text-[#C43131]'
                    : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:border-[#B9DEC9] hover:bg-white'
                }`}
              >
                <span>{tag.label}</span>
                {count > 0 && (
                  <span
                    className={`font-mono-num rounded-full px-1.5 py-0 text-[10px] font-semibold ${
                      active && tag.id === 'all'
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-[#52665E]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mistakes List */}
      <div className="space-y-3">
        {filteredMistakes.length === 0 ? (
          <div className="qh-card p-8 text-center">
            <CheckCircle
              size={32}
              weight="duotone"
              className="mx-auto text-[#1B7F5C]"
            />
            <p className="mt-2 text-sm font-medium text-[#14241E]">
              当前筛选条件下暂无待攻克错题
            </p>
            <p className="mt-1 text-xs text-[#7C8F87]">
              可切换上方错因标签或保持随堂练与周测节奏巩固掌握度。
            </p>
          </div>
        ) : (
          <>
            {visibleMistakes.map((mistake) => {
            const question = questionMap.get(mistake.questionId);
            const course = courseMap.get(mistake.courseId);
            const node = nodeMap.get(mistake.nodeId);
            const fsrsBadge = formatMistakeNextReviewBadge(mistake);
            const activeReasonTag = resolveMistakeReasonTag(mistake, question);

            return (
              <div
                key={mistake.id}
                className={`qh-card p-5 ${mistake.resolved ? 'opacity-75' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C43131]">
                      {mistake.errorTag}
                    </span>
                    <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-0.5 text-[11px] text-[#52665E]">
                      错 {mistake.wrongCount} 次
                    </span>
                    {course && (
                      <span className="text-xs font-medium text-[#14241E]">
                        {course.shortName}
                      </span>
                    )}
                    {node && (
                      <span className="text-xs text-[#7C8F87]">
                        · <MathText text={node.title} />
                      </span>
                    )}
                    <span
                      data-testid="mistake-fsrs-badge"
                      className={`font-mono-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        mistake.resolved
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : fsrsBadge.isDue
                            ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                      }`}
                    >
                      <ClockCountdown size={11} weight="bold" />
                      <span>{fsrsBadge.label}</span>
                    </span>
                    {(mistake.variantPassedCount ?? 0) > 0 && (
                      <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                        <Trophy size={11} weight="duotone" />
                        <span>变式已通关 {mistake.variantPassedCount} 题</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="open-mistake-variant-btn"
                      onClick={() => setActiveVariantMistakeId(mistake.id)}
                      className="qh-focus-ring inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white active:scale-[0.98]"
                    >
                      <Sparkle size={13} weight="fill" />
                      <span>一题三变 · 变式通关</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startAfterClassQuiz(mistake.nodeId)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:border-[#1B7F5C] hover:text-[#1B7F5C]"
                    >
                      <Lightning size={13} weight="fill" />
                      <span>重测本节点</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        markMistakeResolved(mistake.id, !mistake.resolved)
                      }
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-medium transition ${
                        mistake.resolved
                          ? 'border-[#DCE5DF] bg-[#EFF4F0] text-[#52665E]'
                          : 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C] hover:bg-[#1B7F5C] hover:text-white'
                      }`}
                    >
                      <CheckCircle size={13} />
                      <span>{mistake.resolved ? '移回待刷' : '标记已掌握'}</span>
                    </button>
                  </div>
                </div>

                {question && (
                  <div className="mt-3 text-sm font-medium leading-relaxed text-[#14241E]">
                    <MathText text={question.prompt} />
                  </div>
                )}

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC]/75 p-3 text-xs">
                    <span className="font-semibold text-[#C43131]">
                      上次错误作答：
                    </span>
                    <div className="mt-1 text-[#14241E]">
                      <MathText
                        text={formatAnswerDisplay(mistake.wrongAnswer)}
                      />
                    </div>
                  </div>
                  {question && (
                    <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/45 p-3 text-xs">
                      <span className="font-semibold text-[#1B7F5C]">
                        正确参考答案：
                      </span>
                      <div className="mt-1 text-[#14241E]">
                        <MathText
                          text={formatAnswerDisplay(question.correctAnswer)}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3 text-xs leading-relaxed text-[#52665E]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#14241E]">
                    <Sparkle
                      size={13}
                      weight="fill"
                      className="text-[#1B7F5C]"
                    />
                    AI 错因诊断：
                  </span>
                  <span className="ml-1">
                    <MathText text={mistake.aiDiagnosis} />
                  </span>
                </div>

                {/* 1-Click 5-Tag MistakeReasonTag Re-classification Strip */}
                <div
                  data-mistake-reason-selector="true"
                  className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-2.5"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
                      <Dna
                        size={13}
                        weight="duotone"
                        className="text-[var(--qh-accent)]"
                      />
                      <span>错因基因：</span>
                    </span>
                    {MISTAKE_REASON_ORDER.map((reasonTag) => {
                      const meta = MISTAKE_REASON_META[reasonTag];
                      const selected = activeReasonTag === reasonTag;
                      return (
                        <button
                          key={reasonTag}
                          type="button"
                          aria-pressed={selected}
                          data-mistake-reason-pill={reasonTag}
                          onClick={() =>
                            updateMistakeReasonTag(mistake.id, reasonTag)
                          }
                          className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition active:scale-[0.98] ${
                            selected
                              ? `${meta.accentClass} font-semibold`
                              : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                          }`}
                        >
                          {meta.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[10.5px] text-[var(--qh-ink-muted)]">
                    点击标签可 1 秒重分错因基因
                  </span>
                </div>

                {/* Inline FSRS 1/3/7/21-Day Quick Review Bar for Unresolved Mistakes */}
                {!mistake.resolved && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-2.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
                      <ClockCountdown
                        size={13}
                        weight="duotone"
                        className="text-[var(--qh-accent)]"
                      />
                      <span>FSRS 快速复刷打卡：</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {MISTAKE_FSRS_RATINGS.map((item) => (
                        <button
                          key={item.rating}
                          type="button"
                          title={item.hint}
                          onClick={() => reviewMistakeFsrs(mistake.id, item.rating)}
                          className="font-mono-num whitespace-nowrap rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:bg-[var(--qh-accent-tint)] hover:text-[var(--qh-accent-ink)] active:scale-[0.98]"
                        >
                          {item.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
            })}

            {filteredMistakes.length > MISTAKE_PAGE_SIZE && (
              <div
                data-pagination-footer="mistakes"
                className="qh-card flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="font-mono-num text-xs text-[var(--qh-ink-secondary)]">
                  已渲染{' '}
                  <span className="font-semibold text-[var(--qh-ink)]">
                    {visibleMistakes.length}
                  </span>{' '}
                  /{' '}
                  <span className="font-semibold text-[var(--qh-ink)]">
                    {filteredMistakes.length}
                  </span>{' '}
                  道错题
                  <span className="ml-2 text-[var(--qh-ink-muted)]">
                    （每页 {MISTAKE_PAGE_SIZE} 道 · 满载 300+ 错题防卡顿分页）
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {remainingMistakesCount > 0 && (
                    <>
                      <button
                        type="button"
                        data-pagination-action="load-more"
                        onClick={() =>
                          setVisibleMistakeCount((prev) =>
                            Math.min(
                              filteredMistakes.length,
                              prev + MISTAKE_PAGE_SIZE
                            )
                          )
                        }
                        className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                      >
                        <CaretDown size={13} weight="bold" />
                        <span>
                          加载更多（+
                          {Math.min(MISTAKE_PAGE_SIZE, remainingMistakesCount)}{' '}
                          道）
                        </span>
                      </button>
                      <button
                        type="button"
                        data-pagination-action="expand-all"
                        onClick={() =>
                          setVisibleMistakeCount(filteredMistakes.length)
                        }
                        className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] hover:text-[var(--qh-accent-ink)] active:scale-[0.98]"
                      >
                        <ArrowsOutSimple size={13} weight="bold" />
                        <span>展开全部（{filteredMistakes.length} 道）</span>
                      </button>
                    </>
                  )}

                  {visibleMistakes.length > MISTAKE_PAGE_SIZE && (
                    <button
                      type="button"
                      data-pagination-action="collapse"
                      onClick={() => setVisibleMistakeCount(MISTAKE_PAGE_SIZE)}
                      className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface)] hover:text-[var(--qh-ink)] active:scale-[0.98]"
                    >
                      <CaretUp size={13} weight="bold" />
                      <span>收起至前 {MISTAKE_PAGE_SIZE} 道</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {/* Lazy-Loaded 1-to-3 Mistake Variant Mastery Modal */}
      {activeVariantMistake && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载一题三变变式通关..." />
          }
        >
          <LazyMistakeVariantModal
            open
            mistake={activeVariantMistake}
            onClose={() => setActiveVariantMistakeId(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
