import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle,
  Crosshair,
  Dna,
  Exam,
  FirstAidKit,
  Lightbulb,
} from '@phosphor-icons/react';
import {
  buildMistakeDnaClusters,
  getDominantMistakeCluster,
  MISTAKE_REASON_META,
} from '../../../services/mistakeDna';
import type {
  ActiveRoute,
  Course,
  KnowledgeNode,
  MistakeItem,
  MistakeReasonTag,
  Question,
} from '../../../types';
import { MathText } from '../../common/MathText';
import type { AnalyticsPalette } from './types';

export interface MistakeDnaAnalyticsPanelProps {
  isDark: boolean;
  palette: AnalyticsPalette;
  mistakes: MistakeItem[];
  questions: Question[];
  courses: Course[];
  nodes: KnowledgeNode[];
  onStartMistakeSurgeryQuiz: (reasonTag?: MistakeReasonTag) => void;
  onOpenMistakeBook: () => void;
  onNavigate: (route: ActiveRoute) => void;
}

export const MistakeDnaAnalyticsPanel: React.FC<MistakeDnaAnalyticsPanelProps> = ({
  isDark,
  palette,
  mistakes,
  questions,
  courses,
  nodes,
  onStartMistakeSurgeryQuiz,
  onOpenMistakeBook,
  onNavigate,
}) => {
  const [selectedDnaTag, setSelectedDnaTag] = useState<MistakeReasonTag | null>(
    null
  );

  const mistakeDna = useMemo(() => {
    const clusters = buildMistakeDnaClusters(mistakes, questions, courses, nodes);
    const dominant = getDominantMistakeCluster(clusters);
    const unresolvedTotal = mistakes.filter((m) => !m.resolved).length;
    const courseShortMap = new Map<string, string>(
      courses.map((c) => [c.id, c.shortName || c.name])
    );

    const barColors: Record<MistakeReasonTag, string> = {
      concept_gap: palette.danger,
      calculation_slip: palette.warn,
      misread_condition: isDark ? '#49A3B8' : '#2D7A8A',
      stuck_strategy: palette.accent,
      memory_lapse: palette.sage,
    };

    const focused =
      (selectedDnaTag
        ? clusters.find((c) => c.reasonTag === selectedDnaTag)
        : null) ?? dominant;

    return {
      clusters,
      dominant,
      focused,
      totalMistakes: mistakes.length,
      unresolvedTotal,
      courseShortMap,
      barColors,
    };
  }, [mistakes, questions, courses, nodes, selectedDnaTag, palette, isDark]);

  return (
    <section
      data-mistake-dna-analytics="true"
      className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
              <Dna
                size={18}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
              <span>错题基因图谱（Mistake DNA）</span>
            </h2>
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
              <span>5 维失分归因引擎</span>
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
            {mistakeDna.totalMistakes === 0
              ? '零起点洁净档案 · 当前 5 维错因基因均为 0 题（0%），完成首测或拍录纸质错题后自动聚合失分画像'
              : `累计归因 ${mistakeDna.totalMistakes} 道错题（待清零 ${mistakeDna.unresolvedTotal} 道） · 点击任意基因条可切换靶向提分处方`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={mistakeDna.unresolvedTotal === 0}
            onClick={() => {
              const targetTag =
                mistakeDna.focused && mistakeDna.focused.unresolvedCount > 0
                  ? mistakeDna.focused.reasonTag
                  : mistakeDna.dominant &&
                      mistakeDna.dominant.unresolvedCount > 0
                    ? mistakeDna.dominant.reasonTag
                    : undefined;
              onStartMistakeSurgeryQuiz(targetTag);
            }}
            className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <FirstAidKit size={15} weight="duotone" />
            <span>启动病灶外科手术卷</span>
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 7 cols: All 5 Reason Clusters with Horizontal Proportion Bars */}
        <div className="space-y-2.5 lg:col-span-7">
          {mistakeDna.clusters.map((cluster) => {
            const barColor = mistakeDna.barColors[cluster.reasonTag];
            const isDominant =
              mistakeDna.dominant?.reasonTag === cluster.reasonTag &&
              cluster.count > 0;
            const isFocused =
              mistakeDna.focused?.reasonTag === cluster.reasonTag &&
              mistakeDna.totalMistakes > 0;
            const courseLabels = cluster.topCourseIds
              .map((cid) => mistakeDna.courseShortMap.get(cid))
              .filter((x): x is string => Boolean(x));

            return (
              <button
                key={cluster.reasonTag}
                type="button"
                onClick={() =>
                  setSelectedDnaTag((prev) =>
                    prev === cluster.reasonTag ? null : cluster.reasonTag
                  )
                }
                className={`w-full rounded-[12px] border p-3 text-left transition ${
                  isFocused
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-surface-subtle)]'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/55 hover:border-[var(--qh-border-strong)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: barColor }}
                    />
                    <span className="text-xs font-bold text-[var(--qh-ink)]">
                      {cluster.label}
                    </span>
                    {isDominant && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: isDark
                            ? 'rgba(226, 161, 59, 0.18)'
                            : '#FEF6E7',
                          color: palette.warn,
                        }}
                      >
                        头号认知病灶
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11.5px] tabular-nums">
                    <span className="text-[var(--qh-ink-secondary)]">
                      待清零{' '}
                      <strong className="font-mono-num text-[var(--qh-ink)]">
                        {cluster.unresolvedCount}
                      </strong>{' '}
                      / 共{' '}
                      <strong className="font-mono-num text-[var(--qh-ink)]">
                        {cluster.count}
                      </strong>{' '}
                      题
                    </span>
                    <span
                      className="font-mono-num w-10 text-right text-xs font-bold"
                      style={{
                        color:
                          cluster.count > 0 ? barColor : palette.tickMuted,
                      }}
                    >
                      {cluster.sharePct}%
                    </span>
                  </div>
                </div>

                {/* Horizontal Proportion Bar */}
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--qh-surface)]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(0, Math.min(100, cluster.sharePct))}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>

                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--qh-ink-muted)]">
                  <span className="truncate">
                    {cluster.count > 0 && courseLabels.length > 0
                      ? `高发科目：${courseLabels.join(' / ')}`
                      : MISTAKE_REASON_META[cluster.reasonTag].description}
                  </span>
                  {cluster.topNodeTitles.length > 0 && (
                    <span className="max-w-[240px] truncate text-[var(--qh-ink-secondary)]">
                      <MathText text={cluster.topNodeTitles[0]} />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right 5 cols: Dominant Cognitive Bug Diagnosis + Tailored Prescription */}
        <div className="flex flex-col justify-between rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/75 p-4 lg:col-span-5">
          {mistakeDna.totalMistakes === 0 || !mistakeDna.focused ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface)]/70 px-4 py-8 text-center">
              <CheckCircle
                size={30}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
              <p className="mt-2.5 text-xs font-bold text-[var(--qh-ink)]">
                错题基因档案处于零起点洁净状态
              </p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                所有 5 维失分基因当前均为 0 题（0%），无虚构诊断数据。完成任意随堂测验、周测或拍录纸质错题后，系统将自动识别你的核心失分病灶并生成 15 分钟外科手术卷。
              </p>
              <button
                type="button"
                onClick={() => onNavigate('exam')}
                className="qh-focus-ring mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
              >
                <Exam size={14} weight="duotone" />
                <span>前往测评中心开启首测</span>
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--qh-ink)]">
                    <Crosshair
                      size={15}
                      weight="duotone"
                      style={{
                        color:
                          mistakeDna.barColors[mistakeDna.focused.reasonTag],
                      }}
                    />
                    <span>
                      {selectedDnaTag ? '当前聚焦基因诊断' : '主认知病灶诊断'}
                    </span>
                  </span>
                  <span
                    className="font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: isDark
                        ? 'rgba(20, 32, 27, 0.8)'
                        : '#FFFFFF',
                      borderColor: palette.gridStroke,
                      color:
                        mistakeDna.barColors[mistakeDna.focused.reasonTag],
                    }}
                  >
                    占比 {mistakeDna.focused.sharePct}% · 待清零{' '}
                    {mistakeDna.focused.unresolvedCount} 题
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-[var(--qh-ink)]">
                    {mistakeDna.focused.label}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                    {
                      MISTAKE_REASON_META[mistakeDna.focused.reasonTag]
                        .description
                    }
                  </p>
                </div>

                {/* Tailored Prescription Box */}
                <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] p-3.5">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--qh-accent-ink)]">
                    <Lightbulb size={14} weight="duotone" />
                    <span>靶向提分处方</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--qh-ink)]">
                    {mistakeDna.focused.prescription}
                  </p>
                </div>

                {/* High-frequency Nodes & Courses */}
                {mistakeDna.focused.topNodeTitles.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--qh-ink-muted)]">
                      关联高频薄弱节点
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {mistakeDna.focused.topNodeTitles.map((nodeTitle) => (
                        <span
                          key={nodeTitle}
                          className="inline-flex items-center rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink)]"
                        >
                          <MathText text={nodeTitle} />
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--qh-border)] pt-3.5">
                <button
                  type="button"
                  disabled={mistakeDna.focused.unresolvedCount === 0}
                  onClick={() =>
                    onStartMistakeSurgeryQuiz(mistakeDna.focused?.reasonTag)
                  }
                  className="qh-focus-ring inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <FirstAidKit size={15} weight="duotone" />
                  <span>
                    针对「{mistakeDna.focused.label}」发起 15 分钟手术卷
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenMistakeBook}
                  className="qh-focus-ring inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
                >
                  <span>错题本核验</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
