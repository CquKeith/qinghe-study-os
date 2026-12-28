import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  Cards,
  Exam,
  Sparkle,
  Target,
} from '@phosphor-icons/react';
import {
  calculateRetrievability,
  getCriticalMemoryNodes,
  isFlashcardDue,
} from '../../../services/fsrs';
import type {
  ActiveRoute,
  Course,
  FlashcardItem,
  KnowledgeNode,
} from '../../../types';
import { classifyFsrsBucket } from './analyticsHelpers';
import type { AnalyticsPalette } from './types';

export interface FsrsHealthPanelProps {
  isDark: boolean;
  palette: AnalyticsPalette;
  nodes: KnowledgeNode[];
  flashcards: FlashcardItem[];
  courses: Course[];
  totalDueFlashcards: number;
  onNavigate: (route: ActiveRoute) => void;
}

export const FsrsHealthPanel: React.FC<FsrsHealthPanelProps> = ({
  isDark,
  palette,
  nodes,
  flashcards,
  courses,
  totalDueFlashcards,
  onNavigate,
}) => {
  const fsrsHealth = useMemo(() => {
    const now = new Date();
    const counts = {
      stable: { nodes: 0, cards: 0 },
      consolidating: { nodes: 0, cards: 0 },
      new: { nodes: 0, cards: 0 },
      critical: { nodes: 0, cards: 0 },
    };

    let retrievabilitySum = 0;
    let activeTrackedCount = 0;

    for (const node of nodes) {
      const bucket = classifyFsrsBucket(node.fsrs, now);
      counts[bucket].nodes += 1;
      if (node.fsrs.reps > 0 && node.fsrs.state !== 'new') {
        retrievabilitySum += calculateRetrievability(node.fsrs, now);
        activeTrackedCount += 1;
      }
    }

    let dueCardsCount = 0;
    for (const card of flashcards) {
      const bucket = classifyFsrsBucket(card.fsrs, now);
      counts[bucket].cards += 1;
      if (isFlashcardDue(card, now)) {
        dueCardsCount += 1;
      }
      if (card.fsrs.reps > 0 && card.fsrs.state !== 'new') {
        retrievabilitySum += calculateRetrievability(card.fsrs, now);
        activeTrackedCount += 1;
      }
    }

    const totalItems = nodes.length + flashcards.length;
    const avgRetrievabilityPct =
      activeTrackedCount > 0
        ? Math.round((retrievabilitySum / activeTrackedCount) * 100)
        : null;

    const buckets = [
      {
        key: 'stable' as const,
        label: '稳定掌握',
        desc: '记忆稳定度 ≥ 3.2 天',
        nodes: counts.stable.nodes,
        cards: counts.stable.cards,
        total: counts.stable.nodes + counts.stable.cards,
        color: palette.accent,
        pillClass: isDark
          ? 'bg-[#2EA87B]/15 text-[#5CE0AE] border-[#2EA87B]/35'
          : 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]',
      },
      {
        key: 'consolidating' as const,
        label: '巩固中',
        desc: '正在建立长期提取路径',
        nodes: counts.consolidating.nodes,
        cards: counts.consolidating.cards,
        total: counts.consolidating.nodes + counts.consolidating.cards,
        color: palette.sage,
        pillClass: isDark
          ? 'bg-[#53B79B]/15 text-[#7FD9BF] border-[#53B79B]/35'
          : 'bg-[#EFF4F0] text-[#2F6A56] border-[#CFE0D6]',
      },
      {
        key: 'new' as const,
        label: '新学待启',
        desc: '尚未进入首次 FSRS 间隔',
        nodes: counts.new.nodes,
        cards: counts.new.cards,
        total: counts.new.nodes + counts.new.cards,
        color: palette.slate,
        pillClass: isDark
          ? 'bg-[#6F897D]/18 text-[#B5C9BF] border-[#6F897D]/35'
          : 'bg-[#F2F5F3] text-[#52665E] border-[#DCE5DF]',
      },
      {
        key: 'critical' as const,
        label: '遗忘临界预警',
        desc: '已到期或重学，建议立即复习',
        nodes: counts.critical.nodes,
        cards: counts.critical.cards,
        total: counts.critical.nodes + counts.critical.cards,
        color: palette.warn,
        pillClass: isDark
          ? 'bg-[#E2A13B]/16 text-[#F2BD65] border-[#E2A13B]/35'
          : 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]',
      },
    ].map((b) => ({
      ...b,
      pct: totalItems > 0 ? Math.round((b.total / totalItems) * 100) : 0,
    }));

    const courseMap = new Map(courses.map((c) => [c.id, c.shortName]));
    const urgentNodes = getCriticalMemoryNodes(nodes, now)
      .slice(0, 3)
      .map((node) => ({
        id: node.id,
        title: node.title,
        courseShort: courseMap.get(node.courseId) ?? '课程',
        mastery: node.mastery,
        retrievabilityPct: Math.round(calculateRetrievability(node.fsrs, now) * 100),
      }));

    return {
      totalItems,
      activeTrackedCount,
      avgRetrievabilityPct,
      dueCardsCount,
      buckets,
      urgentNodes,
    };
  }, [nodes, flashcards, courses, palette, isDark]);

  return (
    <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)] lg:col-span-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
              <Brain
                size={18}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
              <span>FSRS 记忆健康分布</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
              统筹 {nodes.length} 个知识节点 + {flashcards.length}{' '}
              张考研闪卡（共 {fsrsHealth.totalItems} 项记忆单元）
            </p>
          </div>
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
            style={{
              backgroundColor: isDark
                ? 'rgba(46, 168, 123, 0.16)'
                : '#E7F4EE',
              borderColor: isDark ? 'rgba(46, 168, 123, 0.35)' : '#B9DEC9',
              color: palette.accent,
            }}
          >
            <Sparkle size={12} weight="duotone" />
            <span>
              {fsrsHealth.avgRetrievabilityPct !== null
                ? `平均提取率 R = ${fsrsHealth.avgRetrievabilityPct}%`
                : '待开启首次记忆追踪'}
            </span>
          </span>
        </div>

        {/* Proportional 4-segment stacked health bar */}
        <div className="mt-4">
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
            {fsrsHealth.buckets.map((bucket) => {
              const widthPct =
                fsrsHealth.totalItems > 0
                  ? (bucket.total / fsrsHealth.totalItems) * 100
                  : 0;
              if (widthPct <= 0) return null;
              return (
                <div
                  key={bucket.key}
                  title={`${bucket.label}：${bucket.total} 项（${bucket.pct}%）`}
                  className="h-full transition-all"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: bucket.color,
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* 4 FSRS Bucket Cards */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {fsrsHealth.buckets.map((bucket) => (
            <div
              key={bucket.key}
              className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-[var(--qh-ink)]">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: bucket.color }}
                  />
                  <span>{bucket.label}</span>
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${bucket.pillClass}`}
                >
                  {bucket.pct}%
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="font-mono-num text-xl font-bold text-[var(--qh-ink)]">
                  {bucket.total}
                  <span className="ml-1 text-[11px] font-normal text-[var(--qh-ink-muted)]">
                    项
                  </span>
                </span>
                <span className="text-[11px] text-[var(--qh-ink-secondary)]">
                  节点 {bucket.nodes} · 闪卡 {bucket.cards}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--qh-ink-muted)]">
                {bucket.desc}
              </p>
            </div>
          ))}
        </div>

        {/* Top 3 Critical Memory Nodes Spotlight */}
        {fsrsHealth.urgentNodes.length > 0 && (
          <div className="mt-4 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                <Target
                  size={14}
                  weight="duotone"
                  style={{ color: palette.warn }}
                />
                <span>遗忘临界优先巩固节点（Top 3）</span>
              </span>
              <span className="text-[11px] text-[var(--qh-ink-muted)]">
                按 FSRS 提取概率排序
              </span>
            </div>
            <div className="space-y-1.5">
              {fsrsHealth.urgentNodes.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-2 rounded-[8px] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 rounded-[5px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--qh-ink-secondary)]">
                      {n.courseShort}
                    </span>
                    <span className="truncate font-medium text-[var(--qh-ink)]">
                      {n.title}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 text-[11px] tabular-nums">
                    <span className="text-[var(--qh-ink-muted)]">
                      掌握 {n.mastery}%
                    </span>
                    <span
                      className="font-mono-num font-semibold"
                      style={{
                        color:
                          n.retrievabilityPct < 88
                            ? palette.warn
                            : palette.accent,
                      }}
                    >
                      R={n.retrievabilityPct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 1-Click Jump Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--qh-border)] pt-4">
        <button
          type="button"
          onClick={() => onNavigate('flashcards')}
          className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
        >
          <Cards size={15} weight="duotone" />
          <span>去背待复习闪卡（{totalDueFlashcards}）</span>
          <ArrowRight size={13} />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('exam')}
          className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
        >
          <Exam size={15} weight="duotone" />
          <span>进入测评与随堂考</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('curriculum')}
          className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-3 py-2 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
        >
          <BookOpen size={14} weight="duotone" />
          <span>查看知识树</span>
        </button>
      </div>
    </div>
  );
};
