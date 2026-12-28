import React, { useEffect, useMemo, useState } from 'react';
import { MagnifyingGlass, X } from '@phosphor-icons/react';
import { isFlashcardDue } from '../../../services/fsrs';
import type { FlashcardDeckKind, FlashcardItem } from '../../../types';
import { MathText } from '../../common/MathText';
import {
  formatCompactTitle,
  getFSRSStateMeta,
  INITIAL_VISIBLE_LIMIT,
  splitMathBack,
} from './flashcardHelpers';
import type {
  ExplorerFilter,
  FlashcardStudyMode,
  SpellingCheckResult,
} from './types';

export interface VocabBankTablePanelProps {
  activeDeck: FlashcardDeckKind;
  todayKey: string;
  activeDeckCards: FlashcardItem[];
  validQueueIds: string[];
  extraCount: number;
  currentCardId: string | null;
  studyMode: FlashcardStudyMode;
  isFlipped: boolean;
  spellingResult: SpellingCheckResult | null;
  onLoadExtraPractice: () => void;
  onSelectCard: (card: FlashcardItem) => void;
}

export const VocabBankTablePanel: React.FC<VocabBankTablePanelProps> = ({
  activeDeck,
  todayKey,
  activeDeckCards,
  validQueueIds,
  extraCount,
  currentCardId,
  studyMode,
  isFlipped,
  spellingResult,
  onLoadExtraPractice,
  onSelectCard,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [explorerFilter, setExplorerFilter] = useState<ExplorerFilter>('all');
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_LIMIT);

  useEffect(() => {
    setSearchQuery('');
    setExplorerFilter('all');
    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
  }, [activeDeck, todayKey]);

  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
  }, [searchQuery, explorerFilter]);

  const explorerStats = useMemo(() => {
    const now = new Date();
    let dueCount = 0;
    let secondaryCount = 0;
    for (const c of activeDeckCards) {
      if (isFlashcardDue(c, now)) dueCount += 1;
      if (c.secondaryMeaning && c.secondaryMeaning.trim().length > 0) {
        secondaryCount += 1;
      }
    }
    return { total: activeDeckCards.length, dueCount, secondaryCount };
  }, [activeDeckCards]);

  const filteredExplorerCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();

    return activeDeckCards.filter((card) => {
      if (explorerFilter === 'due' && !isFlashcardDue(card, now)) return false;
      if (
        explorerFilter === 'secondary' &&
        !(card.secondaryMeaning && card.secondaryMeaning.trim().length > 0)
      ) {
        return false;
      }
      if (!q) return true;
      const hay = [
        card.front,
        card.phonetic ?? '',
        card.pos ?? '',
        card.back,
        card.secondaryMeaning ?? '',
        card.mnemonic ?? '',
        card.example ?? '',
        card.exampleZh ?? '',
        card.latex ?? '',
        ...card.tags,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [activeDeckCards, explorerFilter, searchQuery]);

  const visibleExplorerCards = useMemo(
    () => filteredExplorerCards.slice(0, visibleLimit),
    [filteredExplorerCards, visibleLimit]
  );

  return (
    <aside className="qh-card flex min-w-0 flex-col overflow-hidden lg:max-h-[670px]">
      <div className="space-y-3 border-b border-[var(--qh-border)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-[var(--qh-ink)]">
              卡组速查目录
            </h2>
            <p className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
              匹配 {filteredExplorerCards.length} / {explorerStats.total} 张 ·
              点击直达背诵
            </p>
          </div>
          {activeDeckCards.length > 0 && validQueueIds.length === 0 && (
            <button
              type="button"
              onClick={onLoadExtraPractice}
              className="shrink-0 rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-accent-ink)] hover:opacity-90"
            >
              加练 {extraCount} 张
            </button>
          )}
        </div>

        {/* Search Input */}
        <div className="relative">
          <MagnifyingGlass
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--qh-ink-muted)]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜单词 / 熟词僻义 / 公式 / 生物术语"
            aria-label="搜索当前卡组闪卡"
            className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] py-2 pl-9 pr-8 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] transition focus:border-[var(--qh-accent)] focus:bg-[var(--qh-surface)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清空搜索"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)]"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Filter Toggle Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: '全部', count: explorerStats.total },
              { id: 'due', label: '待复习', count: explorerStats.dueCount },
              {
                id: 'secondary',
                label: '含熟词僻义',
                count: explorerStats.secondaryCount,
              },
            ] as const
          ).map((item) => {
            const active = explorerFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setExplorerFilter(item.id)}
                className={`inline-flex items-center gap-1 rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                  active
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] font-semibold text-[var(--qh-accent-ink)]'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <span>{item.label}</span>
                <span className="font-mono-num text-[10.5px] opacity-80">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Card List (capped to visibleLimit for snappy DOM) */}
      <div className="flex-1 divide-y divide-[var(--qh-border)] overflow-y-auto">
        {visibleExplorerCards.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <MagnifyingGlass
              size={26}
              className="text-[var(--qh-ink-muted)] opacity-70"
            />
            <p className="mt-2.5 text-xs font-medium text-[var(--qh-ink-secondary)]">
              没有找到匹配的闪卡
            </p>
            {(searchQuery || explorerFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setExplorerFilter('all');
                }}
                className="mt-3 rounded-[8px] border border-[var(--qh-border)] px-3 py-1 text-[11px] font-semibold text-[var(--qh-accent-ink)] hover:bg-[var(--qh-accent-tint)]"
              >
                重置筛选条件
              </button>
            )}
          </div>
        ) : (
          <>
            {visibleExplorerCards.map((card) => {
              const isCurrent = currentCardId === card.id;
              const hideSpelling =
                isCurrent && studyMode === 'spelling' && !spellingResult;
              const hideMeaning =
                studyMode === 'flip' &&
                (isCurrent
                  ? !isFlipped
                  : !searchQuery && validQueueIds.includes(card.id));
              const due = isFlashcardDue(card);
              const stateMeta = getFSRSStateMeta(card.fsrs.state, card.deck);
              const compactTitle = formatCompactTitle(card);
              const compactBack =
                card.deck === 'math_formula'
                  ? splitMathBack(card.back).core
                  : card.back;

              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onSelectCard(card)}
                  className={`group relative flex w-full flex-col gap-1 px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7F5C]/50 ${
                    isCurrent
                      ? 'bg-[var(--qh-accent-tint)]'
                      : 'hover:bg-[var(--qh-surface-subtle)]'
                  }`}
                >
                  {isCurrent && (
                    <span
                      className="absolute inset-y-0 left-0 w-[3px] bg-[var(--qh-accent)]"
                      aria-hidden="true"
                    />
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            due
                              ? 'bg-[var(--qh-accent)]'
                              : 'bg-[var(--qh-border-strong)]'
                          }`}
                          title={due ? '待复习 / 新卡' : '记忆稳定中'}
                        />
                        <span className="truncate text-[13px] font-semibold text-[var(--qh-ink)]">
                          {hideSpelling ? (
                            '正在默写'
                          ) : (
                            <MathText text={compactTitle} />
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {card.secondaryMeaning && (
                        <span className="rounded bg-[var(--qh-warn-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--qh-warn)]">
                          {card.deck === 'english_vocab' ? '僻义' : '延展'}
                        </span>
                      )}
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${stateMeta.className}`}
                      >
                        {stateMeta.label}
                      </span>
                    </div>
                  </div>

                  <div className="line-clamp-1 pl-3 text-[11.5px] text-[var(--qh-ink-secondary)]">
                    {card.phonetic ? (
                      <span className="font-mono-num mr-1.5 text-[11px] text-[var(--qh-ink-muted)]">
                        {card.phonetic}
                      </span>
                    ) : null}
                    {hideMeaning || hideSpelling ? (
                      hideSpelling ? (
                        '提交后查看答案'
                      ) : (
                        '翻面后查看答案'
                      )
                    ) : (
                      <MathText
                        text={compactBack.replace(/\s*\n+\s*/g, ' ')}
                      />
                    )}
                  </div>
                </button>
              );
            })}

            {filteredExplorerCards.length > visibleLimit && (
              <div className="p-3 text-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleLimit((prev) => prev + INITIAL_VISIBLE_LIMIT)
                  }
                  className="w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] py-2 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                >
                  加载更多（还剩 {filteredExplorerCards.length - visibleLimit}{' '}
                  张）
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
