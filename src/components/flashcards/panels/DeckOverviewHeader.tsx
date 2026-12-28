import React from 'react';
import {
  Cards,
  Check,
  Headphones,
  Lightning,
  Package,
  Play,
  Plus,
  Target,
  UploadSimple,
} from '@phosphor-icons/react';
import { ARSENAL_PACK_CATALOG } from '../../../data/arsenal';
import type { FlashcardDeckKind, FlashcardItem } from '../../../types';
import { DECK_LIST, GOAL_PRESETS } from './flashcardHelpers';
import type { FlashcardStudyMode } from './types';

export interface DeckOverviewHeaderProps {
  activeDeck: FlashcardDeckKind;
  studyMode: FlashcardStudyMode;
  hasCurrentCard: boolean;
  sessionDone: number;
  requeuedCount: number;
  vocabReviewedToday: number;
  dailyVocabGoal: number;
  goalPct: number;
  isDailyGoalReached: boolean;
  installedArsenalCount: number;
  cardsByDeck: Record<FlashcardDeckKind, FlashcardItem[]>;
  dueFlashcardsByDeck: Record<FlashcardDeckKind, FlashcardItem[]>;
  onFocusStage: () => void;
  onSetDailyVocabGoal: (preset: number) => void;
  onOpenClozeModal: () => void;
  onOpenArsenalModal: () => void;
  onOpenImportModal: () => void;
  onOpenCreateModal: () => void;
  onSelectDeck: (deck: FlashcardDeckKind) => void;
}

export const DeckOverviewHeader: React.FC<DeckOverviewHeaderProps> = ({
  activeDeck,
  studyMode,
  hasCurrentCard,
  sessionDone,
  requeuedCount,
  vocabReviewedToday,
  dailyVocabGoal,
  goalPct,
  isDailyGoalReached,
  installedArsenalCount,
  cardsByDeck,
  dueFlashcardsByDeck,
  onFocusStage,
  onSetDailyVocabGoal,
  onOpenClozeModal,
  onOpenArsenalModal,
  onOpenImportModal,
  onOpenCreateModal,
  onSelectDeck,
}) => {
  return (
    <header className="qh-card p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
              <Cards size={20} weight="duotone" />
            </span>
            <h1 className="text-[21px] font-bold tracking-tight text-[var(--qh-ink)]">
              考研 FSRS 闪卡背诵台
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
              <Lightning size={12} weight="fill" className="text-[var(--qh-accent)]" />
              FSRS v4.5 动态间隔记忆
            </span>
          </div>
          {hasCurrentCard && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onFocusStage}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--qh-accent-hover)]"
              >
                <Play size={13} weight="fill" />
                {sessionDone || requeuedCount ? '继续' : '开始'}
                {studyMode === 'spelling'
                  ? '默写'
                  : activeDeck === 'english_vocab'
                    ? '背词'
                    : '复习'}
              </button>
              <p className="text-xs text-[var(--qh-ink-secondary)]">
                {studyMode === 'spelling'
                  ? '读提示，写出答案后按回车。'
                  : '先回想答案，点卡片翻面，再选记得有多牢。'}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Daily Vocab / Flashcard Goal Card */}
          <div className="flex w-full sm:w-auto sm:min-w-[270px] flex-col gap-2 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--qh-ink)]">
                <Target size={14} weight="duotone" className="text-[var(--qh-accent)]" />
                今日背诵进度
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-xs font-bold text-[var(--qh-accent-ink)]">
                  {vocabReviewedToday} / {dailyVocabGoal}
                </span>
                {isDailyGoalReached && (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--qh-accent-ink)]">
                    <Check size={10} weight="bold" />
                    已达标
                  </span>
                )}
              </div>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-border)]">
              <div
                className="h-full rounded-full bg-[var(--qh-accent)] transition-all duration-300"
                style={{ width: `${goalPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-[var(--qh-ink-muted)]">每日目标</span>
              <div className="inline-flex items-center gap-1">
                {GOAL_PRESETS.map((preset) => {
                  const active = dailyVocabGoal === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onSetDailyVocabGoal(preset)}
                      className={`font-mono-num rounded-[6px] px-2 py-0.5 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                        active
                          ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                          : 'border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Immersive Cloze Recitation & Ear-Training Trigger */}
          <button
            type="button"
            data-testid="open-cloze-recitation-btn"
            onClick={onOpenClozeModal}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--qh-accent-ink)] shadow-xs transition hover:border-[var(--qh-accent)] hover:bg-[var(--qh-accent-tint)] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
          >
            <Headphones size={15} weight="duotone" />
            <span>沉浸挖空带背</span>
          </button>

          {/* Official Super Content Arsenal Trigger */}
          <button
            type="button"
            data-testid="flashcards-open-arsenal-btn"
            onClick={onOpenArsenalModal}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--qh-accent-ink)] shadow-xs transition hover:border-[var(--qh-accent)] hover:bg-[var(--qh-accent-tint)] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
          >
            <Package size={15} weight="duotone" />
            <span>官方超级军火库</span>
            <span className="font-mono-num rounded-full bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
              {installedArsenalCount}/{ARSENAL_PACK_CATALOG.length}
            </span>
          </button>

          {/* Import Anki / Vocab Deck Button */}
          <button
            type="button"
            onClick={onOpenImportModal}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2.5 text-xs font-semibold text-[var(--qh-accent-ink)] shadow-xs transition hover:border-[var(--qh-accent)] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
          >
            <UploadSimple size={15} weight="bold" />
            导入 Anki / 词表
          </button>

          {/* + New Custom Flashcard Button */}
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
          >
            <Plus size={15} weight="bold" />
            新建自定义闪卡
          </button>
        </div>
      </div>

      {/* 4 Deck Selector Tabs */}
      <div
        role="tablist"
        aria-label="闪卡卡组切换"
        className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {DECK_LIST.map((deck) => {
          const Icon = deck.icon;
          const total = cardsByDeck[deck.id].length;
          const dueCount = dueFlashcardsByDeck[deck.id].length;
          const isActive = activeDeck === deck.id;

          return (
            <button
              key={deck.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectDeck(deck.id)}
              className={`group flex items-center justify-between gap-3 rounded-[12px] border px-3.5 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                isActive
                  ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] shadow-xs'
                  : 'border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-elevated)]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] transition ${
                    isActive
                      ? 'bg-[var(--qh-accent)] text-white'
                      : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] group-hover:text-[var(--qh-accent)]'
                  }`}
                >
                  <Icon size={17} weight={isActive ? 'fill' : 'duotone'} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-[var(--qh-ink)]">
                    {deck.label}
                  </div>
                  <div className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                    共 {total} 张
                  </div>
                </div>
              </div>

              <span
                className={`font-mono-num shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  dueCount > 0
                    ? isActive
                      ? 'bg-[var(--qh-accent)] text-white'
                      : 'border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                    : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-muted)]'
                }`}
              >
                {dueCount > 0 ? `${dueCount} 待背` : '已清空'}
              </span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
