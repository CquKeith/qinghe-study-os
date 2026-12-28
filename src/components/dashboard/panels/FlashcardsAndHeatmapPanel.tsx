import React, { useMemo } from 'react';
import {
  ArrowRight,
  Cards,
  CaretRight,
  ChartLineUp,
} from '@phosphor-icons/react';
import type {
  FlashcardDeckKind,
  FlashcardItem,
  HeatmapDayEntry,
  ThemeMode,
} from '../../../types';
import { buildHeatmap14Days, getHeatmapTileColor } from './dashboardHelpers';
import type { DashboardNavigateFn } from './types';

export interface FlashcardsAndHeatmapPanelProps {
  vocabReviewedToday: number;
  dailyVocabGoal: number;
  dueFlashcardsByDeck: Record<FlashcardDeckKind, FlashcardItem[]>;
  heatmapHistory: Record<string, HeatmapDayEntry> | undefined;
  now: Date;
  theme: ThemeMode;
  onNavigate: DashboardNavigateFn;
}

export const FlashcardsAndHeatmapPanel: React.FC<FlashcardsAndHeatmapPanelProps> = ({
  vocabReviewedToday,
  dailyVocabGoal,
  dueFlashcardsByDeck,
  heatmapHistory,
  now,
  theme,
  onNavigate,
}) => {
  const safeDailyVocabGoal = Math.max(1, dailyVocabGoal || 30);
  const vocabProgressPct = Math.min(
    100,
    Math.round((vocabReviewedToday / safeDailyVocabGoal) * 100)
  );
  const dueEngVocabCount = dueFlashcardsByDeck.english_vocab?.length ?? 0;
  const dueMathFormulaCount = dueFlashcardsByDeck.math_formula?.length ?? 0;
  const dueBioTermCount = dueFlashcardsByDeck.bio_term?.length ?? 0;
  const totalDueFlashcards =
    dueEngVocabCount +
    dueMathFormulaCount +
    dueBioTermCount +
    (dueFlashcardsByDeck.custom?.length ?? 0);

  const heatmap14Days = useMemo(
    () => buildHeatmap14Days(heatmapHistory, now),
    [heatmapHistory, now]
  );

  const activeDays14 = useMemo(
    () => heatmap14Days.filter((d) => d.focusMinutes > 0 || d.vocabDone > 0).length,
    [heatmap14Days]
  );

  const totalHours14 = useMemo(
    () =>
      (
        heatmap14Days.reduce((sum, d) => sum + d.focusMinutes, 0) / 60
      ).toFixed(1),
    [heatmap14Days]
  );

  return (
    <section
      className="grid grid-cols-1 lg:grid-cols-12 gap-4"
      aria-label="今日闪卡背词进度与 14 天打卡微热力条"
    >
      {/* 1. Compact Today Flashcard Vocab Progress Card */}
      <div className="lg:col-span-7 qh-card p-4 flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cards size={18} weight="duotone" className="text-[#1B7F5C] shrink-0" />
            <h2 className="text-[14.5px] font-semibold text-[#14241E]">
              今日闪卡背词
            </h2>
            <span className="font-mono-num text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
              {vocabReviewedToday} / {safeDailyVocabGoal} 张
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('flashcards')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
          >
            <span>去背词</span>
            <ArrowRight size={13} weight="bold" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="h-1.5 w-full rounded-full bg-[#EFF4F0] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
              style={{
                width: `${Math.max(vocabReviewedToday > 0 ? 4 : 0, vocabProgressPct)}%`,
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7F9F7] border border-[#DCE5DF] text-[#52665E]">
                <span>英语一词汇</span>
                <strong className="font-mono-num text-[#15694B]">
                  {dueEngVocabCount} 待背
                </strong>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7F9F7] border border-[#DCE5DF] text-[#52665E]">
                <span>数二公式</span>
                <strong className="font-mono-num text-[#15694B]">
                  {dueMathFormulaCount} 待背
                </strong>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7F9F7] border border-[#DCE5DF] text-[#52665E]">
                <span>南大生物</span>
                <strong className="font-mono-num text-[#15694B]">
                  {dueBioTermCount} 待背
                </strong>
              </span>
            </div>
            <span className="font-mono-num text-[#7C8F87] shrink-0">
              共 {totalDueFlashcards} 张到期 · 达成 {vocabProgressPct}%
            </span>
          </div>
        </div>
      </div>

      {/* 2. Compact 14-Day Study Check-In Mini Heatmap Strip */}
      <div className="lg:col-span-5 qh-card p-4 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ChartLineUp
              size={17}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0"
            />
            <h2 className="text-[14.5px] font-semibold text-[#14241E] truncate">
              14 天打卡微热力条
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#15694B] hover:underline whitespace-nowrap shrink-0"
          >
            <span>60 天学情档案</span>
            <CaretRight size={13} />
          </button>
        </div>

        <div
          className="grid gap-1.5 items-center"
          style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}
          role="img"
          aria-label={`近 14 天学习打卡热力条，累计活跃 ${activeDays14} 天，共专注 ${totalHours14} 小时`}
        >
          {heatmap14Days.map((day) => (
            <button
              key={day.dateKey}
              type="button"
              onClick={() => onNavigate('analytics')}
              title={`${day.dateKey} · 专注 ${day.focusMinutes} 分钟 · 完成 ${day.tasksDone} 项任务 · 闪卡 ${day.vocabDone} 张`}
              className={`h-7 rounded-[6px] border transition-transform hover:scale-110 qh-focus-ring ${
                day.isToday
                  ? 'border-[#1B7F5C] ring-1 ring-[#1B7F5C]/30'
                  : 'border-transparent'
              }`}
              style={{ backgroundColor: getHeatmapTileColor(day.level, theme) }}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#52665E]">
          {activeDays14 === 0 ? (
            <span className="text-[#52665E]">
              尚未点亮打卡格 · 完成今天第 1 个专注或背词任务即可开启连续打卡
            </span>
          ) : (
            <span className="font-mono-num">
              近 14 天活跃{' '}
              <strong className="text-[#14241E]">{activeDays14}/14</strong> 天 ·{' '}
              <strong className="text-[#15694B]">{totalHours14}h</strong>
            </span>
          )}
          <div className="flex items-center gap-1 text-[10.5px] text-[#7C8F87] shrink-0">
            <span>少</span>
            {([0, 1, 2, 3, 4] as const).map((lv) => (
              <span
                key={lv}
                className="w-2.5 h-2.5 rounded-[3px]"
                style={{ backgroundColor: getHeatmapTileColor(lv, theme) }}
              />
            ))}
            <span>多</span>
          </div>
        </div>
      </div>
    </section>
  );
};
