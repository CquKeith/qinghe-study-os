import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowsOutSimple,
  Article,
  BookOpenText,
  Cards,
  CaretDown,
  CaretUp,
  Check,
  Compass,
  Copy,
  Eye,
  EyeSlash,
  ListChecks,
  MagnifyingGlass,
  MathOperations,
  PenNib,
  Printer,
  Quotes,
  Star,
  Translate,
  Warning,
} from '@phosphor-icons/react';
import {
  downloadEng1PocketHandbook,
  downloadMath2FormulaHandbook,
} from '../../../services/exportService';
import { useStudyStore } from '../../../store/useStudyStore';
import type {
  EssayTemplateItem,
  FormulaItem,
  LongSentenceItem,
} from '../../../types';
import { MathText } from '../../common/MathText';
import { ViewFallback } from '../../common/ViewFallback';

const LazyEng1SmallThreeModal = React.lazy(() =>
  import('../Eng1SmallThreeModal').then((m) => ({
    default: m.Eng1SmallThreeModal,
  }))
);

function useClipboardFeedback() {
  const { pushToast } = useStudyStore();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyTextToClipboard = async (key: string, text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      pushToast({
        kind: 'warning',
        title: '复制失败',
        detail: '当前环境未授予剪贴板权限，请手动选中复制。',
      });
    }
  };

  return { copiedKey, copyTextToClipboard };
}

const VAULT_PAGE_SIZE = 18;

interface ListPaginationFooterProps {
  visibleCount: number;
  totalCount: number;
  pageSize: number;
  unitLabel: string;
  listTestId: string;
  onLoadMore: () => void;
  onExpandAll: () => void;
  onCollapse: () => void;
}

const ListPaginationFooter: React.FC<ListPaginationFooterProps> = ({
  visibleCount,
  totalCount,
  pageSize,
  unitLabel,
  listTestId,
  onLoadMore,
  onExpandAll,
  onCollapse,
}) => {
  if (totalCount <= pageSize) return null;
  const remaining = Math.max(0, totalCount - visibleCount);
  const nextBatch = Math.min(pageSize, remaining);
  const isExpanded = visibleCount > pageSize;

  return (
    <div
      data-pagination-footer={listTestId}
      className="qh-card flex flex-wrap items-center justify-between gap-3 px-4 py-3"
    >
      <div className="font-mono-num text-xs text-[#52665E]">
        已渲染{' '}
        <span className="font-semibold text-[#14241E]">{visibleCount}</span> /{' '}
        <span className="font-semibold text-[#14241E]">{totalCount}</span>{' '}
        {unitLabel}
        <span className="ml-2 text-[#7C8F87]">
          （每页 {pageSize} {unitLabel} · 低 DOM 流畅分页）
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {remaining > 0 && (
          <>
            <button
              type="button"
              data-pagination-action="load-more"
              onClick={onLoadMore}
              className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98]"
            >
              <CaretDown size={13} weight="bold" />
              <span>
                加载更多（+{nextBatch} {unitLabel}）
              </span>
            </button>
            <button
              type="button"
              data-pagination-action="expand-all"
              onClick={onExpandAll}
              className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:border-[#1B7F5C] hover:bg-[#E7F4EE] hover:text-[#1B7F5C] active:scale-[0.98]"
            >
              <ArrowsOutSimple size={13} weight="bold" />
              <span>
                展开全部（{totalCount} {unitLabel}）
              </span>
            </button>
          </>
        )}

        {isExpanded && (
          <button
            type="button"
            data-pagination-action="collapse"
            onClick={onCollapse}
            className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs font-medium text-[#52665E] transition hover:bg-white hover:text-[#14241E] active:scale-[0.98]"
          >
            <CaretUp size={13} weight="bold" />
            <span>
              收起至前 {pageSize} {unitLabel}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * VAULT TAB 2: 数学二公式宝典 (KaTeX Rule B: $$${formula.latex}$$)
 * ============================================================================ */

export const FormulasVaultPanel: React.FC = () => {
  const { state, addCustomFlashcard, pushToast } = useStudyStore();
  const [formulaSearch, setFormulaSearch] = useState('');
  const [formulaChapterFilter, setFormulaChapterFilter] =
    useState<string>('all');
  const [formulaFiveStarOnly, setFormulaFiveStarOnly] = useState(false);
  const [addedFormulaIds, setAddedFormulaIds] = useState<
    Record<string, boolean>
  >({});
  const [visibleFormulaCount, setVisibleFormulaCount] =
    useState(VAULT_PAGE_SIZE);

  useEffect(() => {
    setVisibleFormulaCount(VAULT_PAGE_SIZE);
  }, [formulaSearch, formulaChapterFilter, formulaFiveStarOnly]);

  const formulaChapters = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of state.formulas) {
      counts.set(f.chapter, (counts.get(f.chapter) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([chapter, count]) => ({
      chapter,
      count,
    }));
  }, [state.formulas]);

  const customFlashcardFronts = useMemo(
    () =>
      new Set(
        state.flashcards
          .filter((c) => c.deck === 'custom')
          .map((c) => c.front.trim())
      ),
    [state.flashcards]
  );

  const filteredFormulas = useMemo(() => {
    const q = formulaSearch.trim().toLowerCase();
    return state.formulas.filter((f) => {
      if (formulaChapterFilter !== 'all' && f.chapter !== formulaChapterFilter)
        return false;
      if (formulaFiveStarOnly && f.importance < 5) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.chapter.toLowerCase().includes(q) ||
        f.latex.toLowerCase().includes(q) ||
        f.usageTip.toLowerCase().includes(q) ||
        (f.pitfall && f.pitfall.toLowerCase().includes(q))
      );
    });
  }, [
    state.formulas,
    formulaSearch,
    formulaChapterFilter,
    formulaFiveStarOnly,
  ]);

  const visibleFormulas = useMemo(
    () => filteredFormulas.slice(0, visibleFormulaCount),
    [filteredFormulas, visibleFormulaCount]
  );

  const handleAddFormulaToFlashcard = (formula: FormulaItem) => {
    if (
      addedFormulaIds[formula.id] ||
      customFlashcardFronts.has(formula.name.trim())
    ) {
      return;
    }
    addCustomFlashcard({
      deck: 'custom',
      courseId: formula.courseId,
      front: formula.name,
      back: formula.pitfall
        ? `${formula.usageTip}\n易错陷阱：${formula.pitfall}`
        : formula.usageTip,
      latex: formula.latex,
      frequency: formula.importance,
      tags: [formula.chapter, '数二公式宝典'],
    });
    setAddedFormulaIds((prev) => ({ ...prev, [formula.id]: true }));
  };

  const handleExportMath2Handbook = () => {
    downloadMath2FormulaHandbook(state.formulas, {
      studentName: state.studentProfile?.name,
    });
    pushToast({
      kind: 'success',
      title: '已导出数学二 A4 公式打印册',
      detail: `已收录全部 ${state.formulas.length} 条公式与高频反例，打开 HTML 即可直接打印或另存为 PDF。`,
    });
  };

  return (
    <div className="space-y-4">
      <div className="qh-card space-y-3.5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[240px] flex-1">
            <MagnifyingGlass
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#7C8F87]"
            />
            <input
              type="text"
              value={formulaSearch}
              onChange={(e) => setFormulaSearch(e.target.value)}
              placeholder="搜索公式名称、章节、LaTeX 符号、用法技巧或易错陷阱（如 泰勒、拉格朗日、二次型）..."
              className="qh-focus-ring w-full rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] py-2 pr-3 pl-9 text-sm text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setFormulaFiveStarOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-2 text-xs font-medium transition ${
                formulaFiveStarOnly
                  ? 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                  : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
              }`}
            >
              <Star
                size={14}
                weight={formulaFiveStarOnly ? 'fill' : 'regular'}
                className="text-[#B4690E]"
              />
              <span>仅看五星必背</span>
            </button>

            <button
              type="button"
              data-testid="export-math2-handbook-btn"
              onClick={handleExportMath2Handbook}
              className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#1B7F5C] bg-[#E7F4EE] px-3 py-2 text-xs font-semibold text-[#15694B] transition hover:bg-[#1B7F5C] hover:text-white active:scale-[0.98]"
            >
              <Printer size={14} weight="duotone" />
              <span>导出 A4 公式打印册</span>
            </button>

            <span className="font-mono-num text-xs text-[#7C8F87]">
              {visibleFormulas.length < filteredFormulas.length
                ? `已渲染 ${visibleFormulas.length} / 匹配 ${filteredFormulas.length} 条（共 ${state.formulas.length} 条）`
                : `显示 ${filteredFormulas.length} / ${state.formulas.length} 条公式`}
            </span>
          </div>
        </div>

        {/* Chapter Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#DCE5DF] pt-3">
          <button
            type="button"
            onClick={() => setFormulaChapterFilter('all')}
            className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              formulaChapterFilter === 'all'
                ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
            }`}
          >
            全部章节 ({state.formulas.length})
          </button>
          {formulaChapters.map((item) => (
            <button
              key={item.chapter}
              type="button"
              onClick={() => setFormulaChapterFilter(item.chapter)}
              className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                formulaChapterFilter === item.chapter
                  ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                  : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
              }`}
            >
              {item.chapter} ({item.count})
            </button>
          ))}
        </div>
      </div>

      {filteredFormulas.length === 0 ? (
        <div className="qh-card p-10 text-center">
          <MathOperations
            size={32}
            weight="duotone"
            className="mx-auto text-[#7C8F87]"
          />
          <p className="mt-2 text-sm font-medium text-[#14241E]">
            没有匹配到相关数学二公式
          </p>
          <button
            type="button"
            onClick={() => {
              setFormulaSearch('');
              setFormulaChapterFilter('all');
              setFormulaFiveStarOnly(false);
            }}
            className="mt-3 rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1B7F5C] hover:bg-[#E7F4EE]"
          >
            重置全部筛选
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {visibleFormulas.map((formula) => {
            const isAdded =
              Boolean(addedFormulaIds[formula.id]) ||
              customFlashcardFronts.has(formula.name.trim());
            return (
              <article
                key={formula.id}
                className="qh-card flex flex-col justify-between p-5 transition hover:border-[#B9DEC9]"
              >
                <div className="space-y-3">
                  {/* Header Row */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                          {formula.chapter}
                        </span>
                        <span
                          className="inline-flex items-center gap-0.5"
                          aria-label={`重要度 ${formula.importance} 星`}
                        >
                          {[1, 2, 3, 4, 5].map((starIdx) => (
                            <Star
                              key={starIdx}
                              size={12}
                              weight={
                                starIdx <= formula.importance
                                  ? 'fill'
                                  : 'regular'
                              }
                              className={
                                starIdx <= formula.importance
                                  ? 'text-[#B4690E]'
                                  : 'text-[#C6D4CB]'
                              }
                            />
                          ))}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-[#14241E]">
                        <MathText text={formula.name} />
                      </h3>
                    </div>

                    <button
                      type="button"
                      disabled={isAdded}
                      onClick={() => handleAddFormulaToFlashcard(formula)}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] border px-2.5 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                        isAdded
                          ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]'
                          : 'border-[#DCE5DF] bg-white text-[#14241E] hover:border-[#1B7F5C] hover:bg-[#E7F4EE] hover:text-[#1B7F5C]'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check size={13} weight="bold" />
                          <span>已加入闪卡</span>
                        </>
                      ) : (
                        <>
                          <Cards size={13} weight="duotone" />
                          <span>加入自定义闪卡</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Crisp Block KaTeX Equation Box (Strict Rule B) */}
                  <div className="overflow-x-auto rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] px-4 py-3 text-[#14241E]">
                    <MathText text={`$$${formula.latex}$$`} />
                  </div>

                  {/* Usage Tip */}
                  <div className="text-xs leading-relaxed text-[#52665E]">
                    <span className="font-semibold text-[#1B7F5C]">
                      考场用法：
                    </span>
                    <MathText text={formula.usageTip} />
                  </div>

                  {/* Amber Pitfall Callout */}
                  {formula.pitfall && (
                    <div className="flex items-start gap-2 rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] px-3 py-2.5 text-xs leading-relaxed text-[#B4690E]">
                      <Warning
                        size={15}
                        weight="fill"
                        className="mt-0.5 shrink-0 text-[#B4690E]"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold">易错陷阱：</span>
                        <MathText text={formula.pitfall} />
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
          </div>

          <ListPaginationFooter
            visibleCount={visibleFormulas.length}
            totalCount={filteredFormulas.length}
            pageSize={VAULT_PAGE_SIZE}
            unitLabel="条公式"
            listTestId="formulas"
            onLoadMore={() =>
              setVisibleFormulaCount((prev) =>
                Math.min(filteredFormulas.length, prev + VAULT_PAGE_SIZE)
              )
            }
            onExpandAll={() => setVisibleFormulaCount(filteredFormulas.length)}
            onCollapse={() => setVisibleFormulaCount(VAULT_PAGE_SIZE)}
          />
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * VAULT TAB 3: 英语一长难句精析
 * ============================================================================ */

export const LongSentencesVaultPanel: React.FC = () => {
  const { state, addCustomFlashcard, pushToast } = useStudyStore();
  const { copiedKey, copyTextToClipboard } = useClipboardFeedback();

  const [sentenceSearch, setSentenceSearch] = useState('');
  const [sentenceDifficultyFilter, setSentenceDifficultyFilter] = useState<
    'all' | 3 | 4 | 5
  >('all');
  const [sentenceTopicFilter, setSentenceTopicFilter] = useState<string>('all');
  const [hideTranslations, setHideTranslations] = useState(false);
  const [revealedTranslationIds, setRevealedTranslationIds] = useState<
    Record<string, boolean>
  >({});
  const [visibleSentenceCount, setVisibleSentenceCount] =
    useState(VAULT_PAGE_SIZE);
  const [smallThreeOpen, setSmallThreeOpen] = useState(false);

  useEffect(() => {
    setVisibleSentenceCount(VAULT_PAGE_SIZE);
  }, [sentenceSearch, sentenceDifficultyFilter, sentenceTopicFilter]);

  const sentenceTopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of state.longSentences) {
      const topic = item.source.split('·')[0].trim();
      counts.set(topic, (counts.get(topic) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [state.longSentences]);

  const filteredSentences = useMemo(() => {
    const q = sentenceSearch.trim().toLowerCase();
    return state.longSentences.filter((s) => {
      if (
        sentenceDifficultyFilter !== 'all' &&
        s.difficulty !== sentenceDifficultyFilter
      ) {
        return false;
      }
      if (
        sentenceTopicFilter !== 'all' &&
        !s.source.startsWith(sentenceTopicFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.sentence.toLowerCase().includes(q) ||
        s.mainClause.toLowerCase().includes(q) ||
        s.translation.toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q) ||
        s.clauseBreakdown.some((b) => b.toLowerCase().includes(q)) ||
        s.scoringPoints.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [
    state.longSentences,
    sentenceSearch,
    sentenceDifficultyFilter,
    sentenceTopicFilter,
  ]);

  const visibleSentences = useMemo(
    () => filteredSentences.slice(0, visibleSentenceCount),
    [filteredSentences, visibleSentenceCount]
  );

  const handleAddSentenceToFlashcard = (item: LongSentenceItem) => {
    const frontText =
      item.sentence.slice(0, 96) + (item.sentence.length > 96 ? '...' : '');
    addCustomFlashcard({
      deck: 'custom',
      courseId: 'course-eng1',
      front: frontText,
      back: `主干：${item.mainClause}\n译文：${item.translation}`,
      mnemonic: item.scoringPoints.join('；'),
      example: item.sentence,
      exampleZh: item.translation,
      frequency: item.difficulty,
      tags: ['英语一长难句', item.source.split('·')[0].trim()],
    });
  };

  const handleExportEng1Handbook = () => {
    downloadEng1PocketHandbook(state.longSentences, state.essayTemplates, {
      studentName: state.studentProfile?.name,
    });
    pushToast({
      kind: 'success',
      title: '已导出英语一 A4 长难句与作文打印册',
      detail: `已整合全部 ${state.longSentences.length} 句长难句与 ${state.essayTemplates.length} 篇高分范文，打开 HTML 即可直接打印。`,
    });
  };

  return (
    <div className="space-y-4">
      <div className="qh-card space-y-3.5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[240px] flex-1">
            <MagnifyingGlass
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#7C8F87]"
            />
            <input
              type="text"
              value={sentenceSearch}
              onChange={(e) => setSentenceSearch(e.target.value)}
              placeholder="搜索英文原句、主干结构、从句类型、采分点或中文译文..."
              className="qh-focus-ring w-full rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] py-2 pr-3 pl-9 text-sm text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setHideTranslations((v) => !v);
                setRevealedTranslationIds({});
              }}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-2 text-xs font-medium transition ${
                hideTranslations
                  ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                  : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
              }`}
            >
              {hideTranslations ? (
                <EyeSlash size={14} weight="duotone" />
              ) : (
                <Eye size={14} weight="duotone" />
              )}
              <span>
                {hideTranslations ? '自测模式（译文已隐去）' : '隐去译文自测'}
              </span>
            </button>
            <button
              type="button"
              data-testid="open-eng1-small3-btn"
              onClick={() => setSmallThreeOpen(true)}
              className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent)] bg-[var(--qh-accent)] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
            >
              <Compass size={14} weight="duotone" />
              <span>30 分小三门实战舱</span>
            </button>
            <button
              type="button"
              data-testid="export-eng1-handbook-btn"
              onClick={handleExportEng1Handbook}
              className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#1B7F5C] bg-[#E7F4EE] px-3 py-2 text-xs font-semibold text-[#15694B] transition hover:bg-[#1B7F5C] hover:text-white active:scale-[0.98]"
            >
              <Printer size={14} weight="duotone" />
              <span>导出 A4 长难句与作文打印册</span>
            </button>
            <span className="font-mono-num text-xs text-[#7C8F87]">
              {visibleSentences.length < filteredSentences.length
                ? `已渲染 ${visibleSentences.length} / 匹配 ${filteredSentences.length} 句（共 ${state.longSentences.length} 句）`
                : `显示 ${filteredSentences.length} / ${state.longSentences.length} 句`}
            </span>
          </div>
        </div>

        {/* Difficulty + Topic Filters */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#DCE5DF] pt-3">
          <span className="text-xs font-medium text-[#52665E]">难度：</span>
          {(
            [
              { id: 'all', label: '全部难度' },
              { id: 3, label: '3星进阶' },
              { id: 4, label: '4星高频' },
              { id: 5, label: '5星压轴' },
            ] as const
          ).map((d) => (
            <button
              key={String(d.id)}
              type="button"
              onClick={() => setSentenceDifficultyFilter(d.id)}
              className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                sentenceDifficultyFilter === d.id
                  ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                  : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
              }`}
            >
              {d.label}
            </button>
          ))}

          <span className="mx-1 h-4 w-px bg-[#DCE5DF]" />

          <button
            type="button"
            onClick={() => setSentenceTopicFilter('all')}
            className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              sentenceTopicFilter === 'all'
                ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
            }`}
          >
            全部主题
          </button>
          {sentenceTopics.map((t) => (
            <button
              key={t.topic}
              type="button"
              onClick={() => setSentenceTopicFilter(t.topic)}
              className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                sentenceTopicFilter === t.topic
                  ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                  : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
              }`}
            >
              {t.topic} ({t.count})
            </button>
          ))}
        </div>
      </div>

      {filteredSentences.length === 0 ? (
        <div className="qh-card p-10 text-center">
          <Translate
            size={32}
            weight="duotone"
            className="mx-auto text-[#7C8F87]"
          />
          <p className="mt-2 text-sm font-medium text-[#14241E]">
            没有匹配到符合条件的英语一长难句
          </p>
          <button
            type="button"
            onClick={() => {
              setSentenceSearch('');
              setSentenceDifficultyFilter('all');
              setSentenceTopicFilter('all');
            }}
            className="mt-3 rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1B7F5C] hover:bg-[#E7F4EE]"
          >
            重置全部筛选
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleSentences.map((item, idx) => {
            const translationVisible =
              !hideTranslations || Boolean(revealedTranslationIds[item.id]);
            const copyId = `ls-copy-${item.id}`;
            return (
              <article key={item.id} className="qh-card space-y-3.5 p-5">
                {/* Top Metadata */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#EFF4F0] text-xs font-semibold text-[#14241E]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-medium text-[#1B7F5C]">
                      {item.source}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((lv) => (
                        <Star
                          key={lv}
                          size={12}
                          weight={lv <= item.difficulty ? 'fill' : 'regular'}
                          className={
                            lv <= item.difficulty
                              ? 'text-[#B4690E]'
                              : 'text-[#C6D4CB]'
                          }
                        />
                      ))}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void copyTextToClipboard(copyId, item.sentence)
                      }
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1 text-xs font-medium text-[#52665E] transition hover:border-[#B9DEC9] hover:text-[#1B7F5C]"
                    >
                      {copiedKey === copyId ? (
                        <>
                          <Check
                            size={12}
                            weight="bold"
                            className="text-[#1B7F5C]"
                          />
                          <span className="text-[#1B7F5C]">已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>复制原句</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddSentenceToFlashcard(item)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-xs font-medium text-[#14241E] transition hover:border-[#1B7F5C] hover:bg-[#E7F4EE] hover:text-[#1B7F5C]"
                    >
                      <Cards size={12} weight="duotone" />
                      <span>存为闪卡</span>
                    </button>
                  </div>
                </div>

                {/* Original English Sentence */}
                <p className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] px-4 py-3.5 text-[15px] font-medium leading-[1.85] text-[#14241E]">
                  {item.sentence}
                </p>

                {/* Highlighted Main Clause */}
                <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/70 px-3.5 py-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#1B7F5C]">
                    句子核心主干（Main Clause）
                  </span>
                  <p className="mt-1 font-mono-num text-xs font-semibold leading-relaxed text-[#14241E]">
                    {item.mainClause}
                  </p>
                </div>

                {/* Structured Clause Breakdown + Translation */}
                <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
                  <div className="space-y-1.5 rounded-[10px] border border-[#DCE5DF] bg-white p-3.5 lg:col-span-7">
                    <h4 className="text-xs font-semibold text-[#14241E]">
                      从句与修饰成分拆解
                    </h4>
                    <ul className="space-y-1.5">
                      {item.clauseBreakdown.map((clause, cIdx) => (
                        <li
                          key={cIdx}
                          className="flex items-start gap-2 text-xs leading-relaxed text-[#52665E]"
                        >
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1B7F5C]" />
                          <span>{clause}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-col justify-between space-y-2 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 lg:col-span-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold text-[#14241E]">
                          参考译文
                        </h4>
                        {hideTranslations && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedTranslationIds((prev) => ({
                                ...prev,
                                [item.id]: !prev[item.id],
                              }))
                            }
                            className="text-[11px] font-medium text-[#1B7F5C] hover:underline"
                          >
                            {translationVisible ? '重新隐藏' : '点击核对译文'}
                          </button>
                        )}
                      </div>
                      {translationVisible ? (
                        <p className="mt-1.5 text-xs leading-[1.8] text-[#14241E]">
                          {item.translation}
                        </p>
                      ) : (
                        <p className="mt-2 rounded-[8px] border border-dashed border-[#C6D4CB] bg-white px-3 py-3 text-center text-xs text-[#7C8F87]">
                          先口头切分主干并尝试直译，再点击右上角「点击核对译文」检验采分点。
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Scoring Points Chips */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] font-semibold text-[#52665E]">
                    考研采分点：
                  </span>
                  {item.scoringPoints.map((pt, pIdx) => (
                    <span
                      key={pIdx}
                      className="rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 text-[11px] font-medium text-[#B4690E]"
                    >
                      {pt}
                    </span>
                  ))}
                </div>
              </article>
            );
          })}

          <ListPaginationFooter
            visibleCount={visibleSentences.length}
            totalCount={filteredSentences.length}
            pageSize={VAULT_PAGE_SIZE}
            unitLabel="句长难句"
            listTestId="sentences"
            onLoadMore={() =>
              setVisibleSentenceCount((prev) =>
                Math.min(filteredSentences.length, prev + VAULT_PAGE_SIZE)
              )
            }
            onExpandAll={() => setVisibleSentenceCount(filteredSentences.length)}
            onCollapse={() => setVisibleSentenceCount(VAULT_PAGE_SIZE)}
          />
        </div>
      )}

      {smallThreeOpen && (
        <Suspense
          fallback={
            <ViewFallback
              variant="modal"
              label="正在加载英语一 30 分小三门实战舱..."
            />
          }
        >
          <LazyEng1SmallThreeModal
            open={smallThreeOpen}
            onClose={() => setSmallThreeOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};

/* ============================================================================
 * VAULT TAB 4: 英语一大小作文模板
 * ============================================================================ */

export const EssayTemplatesVaultPanel: React.FC = () => {
  const { state, pushToast } = useStudyStore();
  const { copiedKey, copyTextToClipboard } = useClipboardFeedback();

  const handleExportEng1Handbook = () => {
    downloadEng1PocketHandbook(state.longSentences, state.essayTemplates, {
      studentName: state.studentProfile?.name,
    });
    pushToast({
      kind: 'success',
      title: '已导出英语一 A4 长难句与作文打印册',
      detail: `已整合全部 ${state.longSentences.length} 句长难句与 ${state.essayTemplates.length} 篇高分范文，打开 HTML 即可直接打印。`,
    });
  };

  const [essayKind, setEssayKind] = useState<'part_a' | 'part_b'>('part_a');
  const [selectedEssayId, setSelectedEssayId] = useState<string>('');
  const [smallThreeOpen, setSmallThreeOpen] = useState(false);

  const partATemplates = useMemo(
    () => state.essayTemplates.filter((t) => t.kind === 'part_a'),
    [state.essayTemplates]
  );
  const partBTemplates = useMemo(
    () => state.essayTemplates.filter((t) => t.kind === 'part_b'),
    [state.essayTemplates]
  );
  const visibleEssayTemplates =
    essayKind === 'part_a' ? partATemplates : partBTemplates;
  const activeEssay: EssayTemplateItem | null = useMemo(() => {
    if (visibleEssayTemplates.length === 0) return null;
    return (
      visibleEssayTemplates.find((t) => t.id === selectedEssayId) ??
      visibleEssayTemplates[0]
    );
  }, [visibleEssayTemplates, selectedEssayId]);

  return (
    <div className="space-y-4">
      {/* Switchable Part A / Part B Bar */}
      <div className="qh-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEssayKind('part_a');
              setSelectedEssayId(partATemplates[0]?.id || '');
            }}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-4 py-2 text-sm font-medium transition ${
              essayKind === 'part_a'
                ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white hover:text-[#14241E]'
            }`}
          >
            <Article size={16} weight="duotone" />
            <span>Part A 小作文 ({partATemplates.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEssayKind('part_b');
              setSelectedEssayId(partBTemplates[0]?.id || '');
            }}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-4 py-2 text-sm font-medium transition ${
              essayKind === 'part_b'
                ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white hover:text-[#14241E]'
            }`}
          >
            <BookOpenText size={16} weight="duotone" />
            <span>Part B 大作文 ({partBTemplates.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-[#52665E]">
            {essayKind === 'part_a'
              ? '应用文 10 分 · 建议信 / 推荐信 / 通知 / 邀请信标准格式与高分句型'
              : '图画图表大作文 20 分 · 三段五档高分框架与学术论证语料'}
          </span>

          <button
            type="button"
            data-testid="export-eng1-handbook-btn"
            onClick={handleExportEng1Handbook}
            className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-semibold text-[#14241E] transition hover:border-[#1B7F5C] hover:bg-[#E7F4EE] hover:text-[#1B7F5C] active:scale-[0.98]"
          >
            <Printer size={15} weight="duotone" className="text-[#1B7F5C]" />
            <span>导出 A4 长难句与作文打印册</span>
          </button>

          <button
            type="button"
            data-testid="open-eng1-small3-btn"
            onClick={() => setSmallThreeOpen(true)}
            className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent)] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
          >
            <Compass size={15} weight="duotone" />
            <span>30 分小三门实战舱</span>
          </button>

          <button
            type="button"
            data-testid="open-essay-studio-btn"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('qh:open-essay-studio'));
            }}
            className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#1B7F5C] bg-[#E7F4EE] px-3.5 py-2 text-xs font-semibold text-[#15694B] transition hover:bg-[#1B7F5C] hover:text-white active:scale-[0.98]"
          >
            <PenNib size={15} weight="duotone" />
            <span>打开 30 分作文限时精批工作台</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 4 Cols: Template Selector List */}
        <div className="space-y-2.5 lg:col-span-4">
          {visibleEssayTemplates.map((tpl, idx) => {
            const isSelected = activeEssay?.id === tpl.id;
            const wordCount = tpl.sampleEssay
              .trim()
              .split(/\s+/)
              .filter(Boolean).length;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setSelectedEssayId(tpl.id)}
                className={`w-full rounded-[14px] border p-4 text-left transition ${
                  isSelected
                    ? 'border-[#1B7F5C] bg-[#E7F4EE]/70 shadow-xs ring-1 ring-[#1B7F5C]/20'
                    : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#1B7F5C]">
                    {tpl.kind === 'part_a' ? 'Part A 小作文' : 'Part B 大作文'}{' '}
                    · #{idx + 1}
                  </span>
                  <span className="font-mono-num text-[11px] text-[#7C8F87]">
                    约 {wordCount} 词
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-semibold leading-snug text-[#14241E]">
                  {tpl.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#52665E]">
                  {tpl.scenario}
                </p>
              </button>
            );
          })}
        </div>

        {/* Right 8 Cols: Active Essay Template Studio */}
        {activeEssay && (
          <div className="space-y-4 lg:col-span-8">
            <div className="qh-card space-y-5 p-6">
              {/* Title + Scenario */}
              <div className="space-y-2 border-b border-[#DCE5DF] pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                    {activeEssay.kind === 'part_a'
                      ? '英语一 Part A 应用文五档模板（10 分）'
                      : '英语一 Part B 图画/图表五档模板（20 分）'}
                  </span>
                  <span className="font-mono-num text-xs text-[#7C8F87]">
                    含 {activeEssay.highScoreSentences.length} 句高分万能句型
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-[#14241E]">
                  {activeEssay.title}
                </h2>
                <div className="rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2.5 text-xs leading-relaxed text-[#52665E]">
                  <strong className="text-[#14241E]">适用考场场景：</strong>
                  {activeEssay.scenario}
                </div>
              </div>

              {/* Paragraph Structure */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#14241E]">
                  <ListChecks
                    size={16}
                    weight="duotone"
                    className="text-[#1B7F5C]"
                  />
                  <span>段落谋篇结构拆解</span>
                </h3>
                <ol className="space-y-2">
                  {activeEssay.structure.map((step, sIdx) => (
                    <li
                      key={sIdx}
                      className="flex items-start gap-2.5 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2.5 text-xs leading-relaxed text-[#14241E]"
                    >
                      <span className="font-mono-num inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1B7F5C] text-[10px] font-bold text-white">
                        {sIdx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* High-Score Sentences with 1-Click Copy */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#14241E]">
                    <Quotes
                      size={16}
                      weight="duotone"
                      className="text-[#1B7F5C]"
                    />
                    <span>高分亮点功能句（一键复制直接背诵）</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      void copyTextToClipboard(
                        `all-sent-${activeEssay.id}`,
                        activeEssay.highScoreSentences.join('\n')
                      )
                    }
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-xs font-medium text-[#52665E] transition hover:border-[#1B7F5C] hover:text-[#1B7F5C]"
                  >
                    {copiedKey === `all-sent-${activeEssay.id}` ? (
                      <>
                        <Check
                          size={12}
                          weight="bold"
                          className="text-[#1B7F5C]"
                        />
                        <span className="text-[#1B7F5C]">已复制全部句型</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>复制全部句型</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-2">
                  {activeEssay.highScoreSentences.map((sent, idx) => {
                    const sentKey = `sent-${activeEssay.id}-${idx}`;
                    const isCopied = copiedKey === sentKey;
                    return (
                      <div
                        key={sentKey}
                        className="flex items-start justify-between gap-3 rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/45 px-3.5 py-2.5"
                      >
                        <p className="text-[13.5px] leading-relaxed text-[#14241E]">
                          <span className="font-mono-num mr-2 text-xs font-semibold text-[#1B7F5C]">
                            0{idx + 1}
                          </span>
                          {sent}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void copyTextToClipboard(sentKey, sent)
                          }
                          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition ${
                            isCopied
                              ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                              : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#1B7F5C] hover:text-[#1B7F5C]'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check size={11} weight="bold" />
                              <span>已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy size={11} />
                              <span>复制</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Full Model Essay */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#14241E]">
                    <BookOpenText
                      size={16}
                      weight="duotone"
                      className="text-[#1B7F5C]"
                    />
                    <span>完整五档高分范文</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      void copyTextToClipboard(
                        `essay-${activeEssay.id}`,
                        activeEssay.sampleEssay
                      )
                    }
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#1B7F5C] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#15694B]"
                  >
                    {copiedKey === `essay-${activeEssay.id}` ? (
                      <>
                        <Check size={13} weight="bold" />
                        <span>已复制范文</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} />
                        <span>一键复制完整范文</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="whitespace-pre-line rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] px-5 py-4 text-[14px] leading-[1.9] text-[#14241E]">
                  {activeEssay.sampleEssay}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {smallThreeOpen && (
        <Suspense
          fallback={
            <ViewFallback
              variant="modal"
              label="正在加载英语一 30 分小三门实战舱..."
            />
          }
        >
          <LazyEng1SmallThreeModal
            open={smallThreeOpen}
            onClose={() => setSmallThreeOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
