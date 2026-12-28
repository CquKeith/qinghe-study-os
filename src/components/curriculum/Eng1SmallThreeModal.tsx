import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  BookOpenText,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  Compass,
  Eye,
  EyeSlash,
  Highlighter,
  ListNumbers,
  Path,
  Sparkle,
  Target,
  Translate,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type {
  ClozeOptionKey,
  ClozeTag,
  Eng1ClozePassage,
  Eng1NewTypeSet,
  Eng1TranslationSet,
  NewTypeKind,
  NewTypeOptionKey,
  TranslationEvalResult,
} from '../../data/eng1SmallThree';

type Eng1SmallThreeModule = typeof import('../../data/eng1SmallThree');

export type SmallThreeTab = 'cloze' | 'newtype' | 'translation';

export interface Eng1SmallThreeModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: SmallThreeTab;
}

const CLOZE_OPTION_KEYS: readonly ClozeOptionKey[] = ['A', 'B', 'C', 'D'];
const NEW_TYPE_OPTION_KEYS: readonly NewTypeOptionKey[] = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderClueHighlightedText(
  text: string,
  clues: string[] | undefined,
  enabled: boolean
): React.ReactNode {
  if (!enabled || !clues || clues.length === 0) {
    return text;
  }
  const uniqueClues = Array.from(
    new Set(clues.map((c) => c.trim()).filter((c) => c.length >= 2))
  ).sort((a, b) => b.length - a.length);

  if (uniqueClues.length === 0) return text;

  const pattern = new RegExp(`(${uniqueClues.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  if (parts.length <= 1) return text;

  return parts.map((part, idx) => {
    const isMatch = uniqueClues.some(
      (c) => c.toLowerCase() === part.toLowerCase()
    );
    if (!isMatch) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    return (
      <mark
        key={idx}
        data-clue-highlight="true"
        className="rounded-[4px] border-b border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-1 py-0.5 font-semibold text-[var(--qh-warn)]"
      >
        {part}
      </mark>
    );
  });
}

function getClozeTagStyle(tag: ClozeTag): string {
  switch (tag) {
    case '词义复现':
      return 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]';
    case '逻辑衔接':
      return 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]';
    case '固定搭配':
      return 'border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)]';
    case '熟词僻义':
      return 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]';
  }
}

function getEvalBandBadgeClass(band: TranslationEvalResult['bandLabel']): string {
  switch (band) {
    case '高分精译':
    case '较为准确':
      return 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]';
    case '基本达意':
      return 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]';
    case '要点缺失':
      return 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]';
    default:
      return 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-muted)]';
  }
}

export const Eng1SmallThreeModal: React.FC<Eng1SmallThreeModalProps> = ({
  open,
  onClose,
  initialTab = 'cloze',
}) => {
  // Lazy-loaded data chunk (`arsenal-eng1-small3`)
  const [dataMod, setDataMod] = useState<Eng1SmallThreeModule | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState<number>(0);

  // Top-level section tab
  const [activeTab, setActiveTab] = useState<SmallThreeTab>(initialTab);

  // ---- Cloze state (keyed by passageId) ----
  const [clozeIdx, setClozeIdx] = useState<number>(0);
  const [clozeAnswers, setClozeAnswers] = useState<
    Record<string, Record<number, ClozeOptionKey>>
  >({});
  const [clozeSubmitted, setClozeSubmitted] = useState<Record<string, boolean>>(
    {}
  );
  const [activeClozeBlank, setActiveClozeBlank] = useState<number | null>(1);
  const [clozeWrongOnly, setClozeWrongOnly] = useState<boolean>(false);

  // ---- New Type state (keyed by setId) ----
  const [newTypeKindFilter, setNewTypeKindFilter] = useState<
    'all' | NewTypeKind
  >('all');
  const [newTypeId, setNewTypeId] = useState<string>('newtype-01');
  const [newTypeAnswers, setNewTypeAnswers] = useState<
    Record<string, Record<number, NewTypeOptionKey>>
  >({});
  const [newTypeSubmitted, setNewTypeSubmitted] = useState<
    Record<string, boolean>
  >({});
  const [activeNewTypeSlot, setActiveNewTypeSlot] = useState<number>(41);
  const [highlightClues, setHighlightClues] = useState<boolean>(false);

  // ---- Translation state (keyed by setId / sentenceId) ----
  const [transIdx, setTransIdx] = useState<number>(0);
  const [transDrafts, setTransDrafts] = useState<Record<string, string>>({});
  const [transSubmitted, setTransSubmitted] = useState<Record<string, boolean>>(
    {}
  );
  const [revealedTransIds, setRevealedTransIds] = useState<
    Record<string, boolean>
  >({});
  const [showContextPassage, setShowContextPassage] = useState<boolean>(true);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  // Dynamically import `src/data/eng1SmallThree.ts` ONLY when modal is opened
  useEffect(() => {
    if (!open || dataMod) return;
    let cancelled = false;
    setLoadError(null);
    import('../../data/eng1SmallThree')
      .then((mod) => {
        if (!cancelled) {
          setDataMod(mod);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : '题库分包加载失败，请重试。'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, dataMod, loadAttempt]);

  // ESC closes the modal cleanly
  useEffect(() => {
    if (!open) return;
    const onWinKeyDown = (ev: KeyboardEvent) => {
      if (ev.isComposing) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onWinKeyDown);
    return () => window.removeEventListener('keydown', onWinKeyDown);
  }, [open, onClose]);

  // Block non-Escape keys (Space / ? / 1 / s, etc.) inside modal/inputs from leaking to outer listeners
  const handleGuardKeyDown = useCallback(
    (ev: React.KeyboardEvent<HTMLElement>) => {
      if (ev.key !== 'Escape') {
        ev.stopPropagation();
      }
    },
    []
  );

  // Derived data slices
  const clozePassages: Eng1ClozePassage[] = dataMod?.ENG1_CLOZE_PASSAGES ?? [];
  const newTypeSets: Eng1NewTypeSet[] = dataMod?.ENG1_NEW_TYPE_SETS ?? [];
  const translationSets: Eng1TranslationSet[] =
    dataMod?.ENG1_TRANSLATION_SETS ?? [];

  const activeCloze: Eng1ClozePassage | null = clozePassages[clozeIdx] ?? null;

  const filteredNewTypes = useMemo(() => {
    if (newTypeKindFilter === 'all') return newTypeSets;
    return newTypeSets.filter((s) => s.kind === newTypeKindFilter);
  }, [newTypeSets, newTypeKindFilter]);

  const activeNewType: Eng1NewTypeSet | null = useMemo(() => {
    if (filteredNewTypes.length === 0) return newTypeSets[0] ?? null;
    return (
      filteredNewTypes.find((s) => s.id === newTypeId) ?? filteredNewTypes[0]
    );
  }, [filteredNewTypes, newTypeId, newTypeSets]);

  const activeTransSet: Eng1TranslationSet | null =
    translationSets[transIdx] ?? null;

  // ---- Cloze derived helpers ----
  const currentClozeMap = useMemo(
    () => (activeCloze ? clozeAnswers[activeCloze.id] ?? {} : {}),
    [activeCloze, clozeAnswers]
  );
  const currentClozeIsGraded = Boolean(
    activeCloze && clozeSubmitted[activeCloze.id]
  );
  const currentClozeAnsweredCount = Object.keys(currentClozeMap).length;
  const currentClozeScore = useMemo(() => {
    if (!activeCloze) return 0;
    return activeCloze.blanks.reduce(
      (sum, b) => sum + (currentClozeMap[b.number] === b.answer ? 1 : 0),
      0
    );
  }, [activeCloze, currentClozeMap]);

  const handleSelectClozeOption = useCallback(
    (blankNum: number, opt: ClozeOptionKey) => {
      if (!activeCloze || currentClozeIsGraded) return;
      setClozeAnswers((prev) => ({
        ...prev,
        [activeCloze.id]: {
          ...(prev[activeCloze.id] ?? {}),
          [blankNum]: opt,
        },
      }));
    },
    [activeCloze, currentClozeIsGraded]
  );

  const handleResetCloze = useCallback(() => {
    if (!activeCloze) return;
    setClozeAnswers((prev) => ({ ...prev, [activeCloze.id]: {} }));
    setClozeSubmitted((prev) => ({ ...prev, [activeCloze.id]: false }));
    setActiveClozeBlank(1);
    setClozeWrongOnly(false);
  }, [activeCloze]);

  // ---- New Type derived helpers ----
  const currentNewTypeMap = useMemo(
    () => (activeNewType ? newTypeAnswers[activeNewType.id] ?? {} : {}),
    [activeNewType, newTypeAnswers]
  );
  const currentNewTypeIsGraded = Boolean(
    activeNewType && newTypeSubmitted[activeNewType.id]
  );
  const currentNewTypeAnsweredCount = Object.keys(currentNewTypeMap).length;
  const currentNewTypeScore = useMemo(() => {
    if (!activeNewType) return 0;
    return activeNewType.blanks.reduce(
      (sum, b) => sum + (currentNewTypeMap[b.number] === b.answer ? 2 : 0),
      0
    );
  }, [activeNewType, currentNewTypeMap]);

  const fixedOrderingKeys = useMemo(() => {
    if (!activeNewType || activeNewType.kind !== 'ordering') {
      return new Map<NewTypeOptionKey, string>();
    }
    const map = new Map<NewTypeOptionKey, string>();
    for (const seg of activeNewType.segments) {
      if (seg.type === 'fixed_order' && seg.fixedOptionKey) {
        map.set(seg.fixedOptionKey, seg.label ?? '已固定');
      }
    }
    return map;
  }, [activeNewType]);

  const optionUsedBySlot = useMemo(() => {
    const used = new Map<NewTypeOptionKey, number>();
    for (const [slotStr, optKey] of Object.entries(currentNewTypeMap)) {
      if (optKey) {
        used.set(optKey, Number(slotStr));
      }
    }
    return used;
  }, [currentNewTypeMap]);

  const handleAssignNewTypeOption = useCallback(
    (slotNumber: number, optKey: NewTypeOptionKey | '') => {
      if (!activeNewType || currentNewTypeIsGraded) return;
      if (optKey && fixedOrderingKeys.has(optKey)) return;

      setNewTypeAnswers((prev) => {
        const nextForSet: Record<number, NewTypeOptionKey> = {
          ...(prev[activeNewType.id] ?? {}),
        };
        if (!optKey) {
          delete nextForSet[slotNumber];
          return { ...prev, [activeNewType.id]: nextForSet };
        }
        // Keep option choices unique across the 5 slots
        for (const [existingSlotStr, existingKey] of Object.entries(
          nextForSet
        )) {
          const existingSlot = Number(existingSlotStr);
          if (existingKey === optKey && existingSlot !== slotNumber) {
            delete nextForSet[existingSlot];
          }
        }
        nextForSet[slotNumber] = optKey;
        return { ...prev, [activeNewType.id]: nextForSet };
      });

      // Auto-advance focus to next unanswered slot
      if (optKey && activeNewType) {
        const nextUnfilled = activeNewType.blanks.find(
          (b) =>
            b.number !== slotNumber &&
            (!currentNewTypeMap[b.number] ||
              currentNewTypeMap[b.number] === optKey)
        );
        if (nextUnfilled) {
          setActiveNewTypeSlot(nextUnfilled.number);
        }
      }
    },
    [activeNewType, currentNewTypeIsGraded, fixedOrderingKeys, currentNewTypeMap]
  );

  const handleResetNewType = useCallback(() => {
    if (!activeNewType) return;
    setNewTypeAnswers((prev) => ({ ...prev, [activeNewType.id]: {} }));
    setNewTypeSubmitted((prev) => ({ ...prev, [activeNewType.id]: false }));
    setActiveNewTypeSlot(41);
  }, [activeNewType]);

  // ---- Translation derived evaluation ----
  const activeTransEval = useMemo(() => {
    if (!dataMod || !activeTransSet) return null;
    return dataMod.evaluateTranslationSet(transDrafts, activeTransSet);
  }, [dataMod, activeTransSet, transDrafts]);

  const currentTransIsSubmitted = Boolean(
    activeTransSet && transSubmitted[activeTransSet.id]
  );

  const handleSubmitTranslationSet = useCallback(() => {
    if (!activeTransSet) return;
    setTransSubmitted((prev) => ({ ...prev, [activeTransSet.id]: true }));
    setRevealedTransIds((prev) => {
      const next = { ...prev };
      for (const s of activeTransSet.sentences) {
        next[s.id] = true;
      }
      return next;
    });
  }, [activeTransSet]);

  const handleResetTranslationSet = useCallback(() => {
    if (!activeTransSet) return;
    setTransDrafts((prev) => {
      const next = { ...prev };
      for (const s of activeTransSet.sentences) {
        delete next[s.id];
      }
      return next;
    });
    setTransSubmitted((prev) => ({ ...prev, [activeTransSet.id]: false }));
    setRevealedTransIds((prev) => {
      const next = { ...prev };
      for (const s of activeTransSet.sentences) {
        delete next[s.id];
      }
      return next;
    });
  }, [activeTransSet]);

  // Combined 30-point progress snapshot across active items
  const activeTabScoreLabel = useMemo(() => {
    if (activeTab === 'cloze') {
      return currentClozeIsGraded
        ? `本篇得分 ${currentClozeScore} / 10 分`
        : `已作答 ${currentClozeAnsweredCount} / 10 空`;
    }
    if (activeTab === 'newtype') {
      return currentNewTypeIsGraded
        ? `本篇得分 ${currentNewTypeScore} / 10 分`
        : `已配对 ${currentNewTypeAnsweredCount} / 5 空`;
    }
    const total = activeTransEval?.totalScore ?? 0;
    const filled = activeTransEval?.completedCount ?? 0;
    return `实时采分 ${total.toFixed(1)} / 10 分 · 已译 ${filled} / 5 句`;
  }, [
    activeTab,
    currentClozeIsGraded,
    currentClozeScore,
    currentClozeAnsweredCount,
    currentNewTypeIsGraded,
    currentNewTypeScore,
    currentNewTypeAnsweredCount,
    activeTransEval,
  ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1512]/60 p-2 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="考研英语一 30 分小三门实战舱"
      data-testid="eng1-small3-modal"
      onKeyDown={handleGuardKeyDown}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] qh-float-shadow">
        {/* ================= HEADER (shrink-0) ================= */}
        <header className="shrink-0 space-y-2.5 border-b border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3.5 py-3 sm:px-5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                <Compass size={19} weight="duotone" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="truncate text-[15px] font-semibold text-[var(--qh-ink)] sm:text-base">
                    考研英语一 · 30 分小三门实战舱
                  </h2>
                  <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
                    完形 100 空 · 新题型 50 空 · 翻译 50 句
                  </span>
                </div>
                <p className="truncate text-[11px] text-[var(--qh-ink-secondary)] sm:text-xs">
                  补齐英语一 100 分全题型闭环 · 原地弹选 · 指代线索高亮 · 离线实时采分评估
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭英语一小三门实战舱"
              data-testid="small3-close-btn"
              className="qh-focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)]"
            >
              <X size={16} weight="bold" />
            </button>
          </div>

          {/* 3 Primary Tabs + Status Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="英语一小三门题型切换"
              className="flex flex-wrap items-center gap-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'cloze'}
                data-testid="small3-tab-cloze"
                onClick={() => setActiveTab('cloze')}
                className={`qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'cloze'
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <Target size={14} weight="duotone" />
                <span>完形填空 (10 篇 · 10分)</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'newtype'}
                data-testid="small3-tab-newtype"
                onClick={() => setActiveTab('newtype')}
                className={`qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'newtype'
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <Path size={14} weight="duotone" />
                <span>新题型 (10 篇 · 10分)</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'translation'}
                data-testid="small3-tab-translation"
                onClick={() => setActiveTab('translation')}
                className={`qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'translation'
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <Translate size={14} weight="duotone" />
                <span>Part C 翻译 (10 套 · 10分)</span>
              </button>
            </div>

            <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
              {activeTabScoreLabel}
            </span>
          </div>
        </header>

        {/* ================= BODY (min-h-0 flex-1 overflow-y-auto) ================= */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--qh-canvas)]/50 px-3.5 py-4 sm:px-5">
          {loadError ? (
            <div className="mx-auto max-w-md rounded-[14px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] p-6 text-center">
              <WarningCircle
                size={32}
                weight="duotone"
                className="mx-auto text-[var(--qh-danger)]"
              />
              <p className="mt-2 text-sm font-semibold text-[var(--qh-ink)]">
                小三门题库懒加载分包未能就绪
              </p>
              <p className="mt-1 text-xs text-[var(--qh-ink-secondary)]">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => setLoadAttempt((n) => n + 1)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
              >
                <ArrowCounterClockwise size={14} weight="bold" />
                <span>重新加载题库</span>
              </button>
            </div>
          ) : !dataMod ? (
            <div
              role="status"
              aria-live="polite"
              className="animate-pulse space-y-4 py-6"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--qh-ink-secondary)]">
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--qh-accent-border)] border-t-[var(--qh-accent)]" />
                <span>正在按需载入英语一 30 分小三门题库分包...</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-10 rounded-[10px] bg-[var(--qh-surface-subtle)]"
                  />
                ))}
              </div>
              <div className="h-64 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)]" />
            </div>
          ) : activeTab === 'cloze' && activeCloze ? (
            /* ===================== TAB 1: CLOZE ===================== */
            <div className="space-y-4" data-testid="small3-cloze-panel">
              {/* Passage Selector Strip */}
              <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--qh-ink-secondary)]">
                    选择完形填空篇目（10 篇学术短文 · 每篇 10 空折合 10 分）
                  </span>
                  <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                    点击文中 [1]–[10] 编号原地弹选 A/B/C/D
                  </span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {clozePassages.map((p, idx) => {
                    const isSelected = idx === clozeIdx;
                    const pAnswers = clozeAnswers[p.id] ?? {};
                    const isGraded = Boolean(clozeSubmitted[p.id]);
                    const pScore = isGraded
                      ? p.blanks.reduce(
                          (acc, b) =>
                            acc + (pAnswers[b.number] === b.answer ? 1 : 0),
                          0
                        )
                      : null;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setClozeIdx(idx);
                          setActiveClozeBlank(1);
                          setClozeWrongOnly(false);
                        }}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition ${
                          isSelected
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                        }`}
                      >
                        <span className="font-mono-num font-bold">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span>{p.topic}</span>
                        {pScore !== null && (
                          <span className="font-mono-num rounded-full bg-[var(--qh-accent)] px-1.5 py-0.2 text-[10px] font-bold text-white">
                            {pScore}/10
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Main 12-Col Cloze Workspace */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Left 7 Cols: Interactive Passage + In-Place Blank Option Popover */}
                <article className="min-w-0 space-y-4 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 sm:p-5 lg:col-span-7">
                  <div className="space-y-1 border-b border-[var(--qh-border)] pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                        {activeCloze.topic}
                      </span>
                      <span className="text-[11px] text-[var(--qh-ink-muted)]">
                        {activeCloze.sourceStyle} · 约 {activeCloze.wordCount}{' '}
                        词
                      </span>
                    </div>
                    <h3 className="text-base font-semibold leading-snug text-[var(--qh-ink)]">
                      {activeCloze.title}
                    </h3>
                    <p className="text-xs text-[var(--qh-ink-secondary)]">
                      {activeCloze.titleZh}
                    </p>
                  </div>

                  {/* Paragraphs with Inline Clickable [1]-[10] Buttons + In-Place Picker */}
                  <div className="space-y-4">
                    {activeCloze.passage.split('\n\n').map((para, pIdx) => {
                      const tokens = para.split(/(\[\d+\])/g);
                      const paraBlankNums: number[] = [];
                      for (const tk of tokens) {
                        const m = tk.match(/^\[(\d+)\]$/);
                        if (m) paraBlankNums.push(Number(m[1]));
                      }
                      const inlineActiveBlank =
                        activeClozeBlank !== null &&
                        paraBlankNums.includes(activeClozeBlank)
                          ? activeCloze.blanks.find(
                              (b) => b.number === activeClozeBlank
                            ) ?? null
                          : null;

                      return (
                        <div key={pIdx} className="space-y-2.5">
                          <p className="text-[14.5px] leading-[1.95] text-[var(--qh-ink)]">
                            {tokens.map((tk, tIdx) => {
                              const match = tk.match(/^\[(\d+)\]$/);
                              if (!match) {
                                return (
                                  <React.Fragment key={tIdx}>
                                    {tk}
                                  </React.Fragment>
                                );
                              }
                              const num = Number(match[1]);
                              const blank = activeCloze.blanks.find(
                                (b) => b.number === num
                              );
                              if (!blank) return tk;
                              const chosenKey = currentClozeMap[num];
                              const chosenWord = chosenKey
                                ? blank.options[chosenKey]
                                : null;
                              const isActive = activeClozeBlank === num;
                              const isCorrect =
                                currentClozeIsGraded &&
                                chosenKey === blank.answer;
                              const isWrong =
                                currentClozeIsGraded &&
                                chosenKey !== blank.answer;

                              let pillClass =
                                'border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] hover:border-[var(--qh-accent)]';
                              if (isCorrect) {
                                pillClass =
                                  'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]';
                              } else if (isWrong) {
                                pillClass =
                                  'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]';
                              } else if (isActive) {
                                pillClass =
                                  'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs';
                              } else if (chosenKey) {
                                pillClass =
                                  'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]';
                              }

                              return (
                                <button
                                  key={tIdx}
                                  type="button"
                                  data-testid={`cloze-blank-btn-${num}`}
                                  onClick={() =>
                                    setActiveClozeBlank((prev) =>
                                      prev === num ? null : num
                                    )
                                  }
                                  className={`mx-1 inline-flex items-center gap-1 rounded-[7px] border px-2 py-0.5 align-baseline font-mono-num text-[12.5px] font-semibold leading-snug transition ${pillClass}`}
                                >
                                  <span>[{num}]</span>
                                  {chosenWord && (
                                    <span className="font-sans">
                                      {chosenWord}
                                    </span>
                                  )}
                                  {isWrong && (
                                    <span className="font-sans text-[11px] font-bold text-[var(--qh-accent-ink)]">
                                      ({blank.options[blank.answer]})
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </p>

                          {/* In-Place Option Popover directly anchored below the active paragraph */}
                          {inlineActiveBlank && (
                            <div
                              data-testid="cloze-inline-picker"
                              className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] p-3 shadow-xs"
                            >
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono-num rounded-full bg-[var(--qh-accent)] px-2 py-0.5 text-[11px] font-bold text-white">
                                    第 {inlineActiveBlank.number} 空原地选词
                                  </span>
                                  {currentClozeIsGraded && (
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${getClozeTagStyle(
                                        inlineActiveBlank.tag
                                      )}`}
                                    >
                                      {inlineActiveBlank.tag}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={inlineActiveBlank.number <= 1}
                                    onClick={() =>
                                      setActiveClozeBlank(
                                        Math.max(
                                          1,
                                          inlineActiveBlank.number - 1
                                        )
                                      )
                                    }
                                    className="inline-flex items-center gap-0.5 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] disabled:opacity-40"
                                  >
                                    <CaretLeft size={12} weight="bold" />
                                    <span>上一空</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={inlineActiveBlank.number >= 10}
                                    onClick={() =>
                                      setActiveClozeBlank(
                                        Math.min(
                                          10,
                                          inlineActiveBlank.number + 1
                                        )
                                      )
                                    }
                                    className="inline-flex items-center gap-0.5 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] disabled:opacity-40"
                                  >
                                    <span>下一空</span>
                                    <CaretRight size={12} weight="bold" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {CLOZE_OPTION_KEYS.map((optKey) => {
                                  const isPicked =
                                    currentClozeMap[
                                      inlineActiveBlank.number
                                    ] === optKey;
                                  const isAnswer =
                                    inlineActiveBlank.answer === optKey;
                                  let btnClass =
                                    'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent)]';
                                  if (currentClozeIsGraded) {
                                    if (isAnswer) {
                                      btnClass =
                                        'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]';
                                    } else if (isPicked) {
                                      btnClass =
                                        'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]';
                                    }
                                  } else if (isPicked) {
                                    btnClass =
                                      'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white';
                                  }
                                  return (
                                    <button
                                      key={optKey}
                                      type="button"
                                      disabled={currentClozeIsGraded}
                                      data-testid={`cloze-opt-${inlineActiveBlank.number}-${optKey}`}
                                      onClick={() =>
                                        handleSelectClozeOption(
                                          inlineActiveBlank.number,
                                          optKey
                                        )
                                      }
                                      className={`flex items-center justify-between gap-2 rounded-[9px] border px-3 py-2 text-left text-xs font-medium transition ${btnClass}`}
                                    >
                                      <span className="flex min-w-0 items-center gap-2">
                                        <span className="font-mono-num inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current/25 text-[11px] font-bold">
                                          {optKey}
                                        </span>
                                        <span className="truncate text-[13px]">
                                          {inlineActiveBlank.options[optKey]}
                                        </span>
                                      </span>
                                      {currentClozeIsGraded && isAnswer && (
                                        <CheckCircle
                                          size={15}
                                          weight="fill"
                                          className="shrink-0 text-[var(--qh-accent)]"
                                        />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>

                              {currentClozeIsGraded && (
                                <p className="mt-2.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                                  <span className="font-semibold text-[var(--qh-ink)]">
                                    精析：
                                  </span>
                                  {inlineActiveBlank.explanation}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </article>

                {/* Right 5 Cols: 10-Blank Answer Sheet & Post-Submit Analysis */}
                <aside className="min-w-0 space-y-3.5 lg:col-span-5">
                  <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                        <ListNumbers
                          size={15}
                          weight="duotone"
                          className="text-[var(--qh-accent)]"
                        />
                        <span>答题卡与快速定位（1–10 空）</span>
                      </h4>
                      <span className="font-mono-num text-xs font-semibold text-[var(--qh-accent-ink)]">
                        {currentClozeIsGraded
                          ? `${currentClozeScore} / 10 分`
                          : `${currentClozeAnsweredCount} / 10 已选`}
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-2">
                      {activeCloze.blanks.map((blank) => {
                        const chosen = currentClozeMap[blank.number];
                        const isActive = activeClozeBlank === blank.number;
                        const isRight =
                          currentClozeIsGraded && chosen === blank.answer;
                        const isWrong =
                          currentClozeIsGraded && chosen !== blank.answer;
                        let cardCls =
                          'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]';
                        if (isRight) {
                          cardCls =
                            'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]';
                        } else if (isWrong) {
                          cardCls =
                            'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]';
                        } else if (isActive) {
                          cardCls =
                            'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white';
                        } else if (chosen) {
                          cardCls =
                            'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]';
                        }

                        return (
                          <button
                            key={blank.number}
                            type="button"
                            onClick={() => setActiveClozeBlank(blank.number)}
                            className={`flex flex-col items-center justify-center rounded-[9px] border py-1.5 font-mono-num text-xs font-semibold transition ${cardCls}`}
                          >
                            <span>[{blank.number}]</span>
                            <span className="text-[10.5px]">
                              {chosen ?? '未选'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {currentClozeIsGraded ? (
                    <div className="space-y-3 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4">
                      <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/70 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--qh-accent-ink)]">
                            篇章完形提分锦囊
                          </span>
                          <span className="font-mono-num text-sm font-bold text-[var(--qh-accent-ink)]">
                            {currentClozeScore} / 10 分
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--qh-ink)]">
                          {activeCloze.takeaway}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--qh-ink)]">
                          逐空考点与逻辑复现精析
                        </span>
                        <button
                          type="button"
                          onClick={() => setClozeWrongOnly((v) => !v)}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                            clozeWrongOnly
                              ? 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                              : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                          }`}
                        >
                          {clozeWrongOnly ? '当前仅看错题' : '仅看错题'}
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {activeCloze.blanks
                          .filter((b) =>
                            clozeWrongOnly
                              ? currentClozeMap[b.number] !== b.answer
                              : true
                          )
                          .map((b) => {
                            const picked = currentClozeMap[b.number];
                            const right = picked === b.answer;
                            return (
                              <div
                                key={b.number}
                                className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/65 p-3 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono-num font-bold text-[var(--qh-ink)]">
                                      [{b.number}]
                                    </span>
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${getClozeTagStyle(
                                        b.tag
                                      )}`}
                                    >
                                      {b.tag}
                                    </span>
                                    <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)]">
                                      答案 {b.answer}. {b.options[b.answer]}
                                    </span>
                                  </div>
                                  <span
                                    className={`font-mono-num text-[11px] font-semibold ${
                                      right
                                        ? 'text-[var(--qh-accent-ink)]'
                                        : 'text-[var(--qh-danger)]'
                                    }`}
                                  >
                                    {right
                                      ? '正确'
                                      : `你选 ${picked ?? '未作答'}`}
                                  </span>
                                </div>
                                <p className="mt-1.5 leading-relaxed text-[var(--qh-ink-secondary)]">
                                  {b.explanation}
                                </p>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                      <p className="font-semibold text-[var(--qh-ink)]">
                        英语一完形填空做题节奏建议
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        <li>
                          1. 首句不设空，先读首段前两句锁定全文态度基调。
                        </li>
                        <li>
                          2. 点击文中 [1]–[10] 可在段落下方原地弹选 A/B/C/D，优先抓转折词（however / yet / instead）与同义复现。
                        </li>
                        <li>
                          3. 完成后点击底部「交卷核对正误」，展开全部 10 空考点标签（词义复现 / 逻辑衔接 / 固定搭配 / 熟词僻义）精析。
                        </li>
                      </ul>
                    </div>
                  )}
                </aside>
              </div>
            </div>
          ) : activeTab === 'newtype' && activeNewType ? (
            /* ===================== TAB 2: NEW TYPE ===================== */
            <div className="space-y-4" data-testid="small3-newtype-panel">
              {/* Filter + Set Selector + Clue Highlight Toggle */}
              <div className="space-y-3 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: '全部题型 (10)' },
                        { id: 'gap_fill', label: '7选5 选句填空 (4)' },
                        { id: 'ordering', label: '段落排序 (3)' },
                        { id: 'heading_match', label: '小标题匹配 (3)' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setNewTypeKindFilter(f.id);
                          const firstMatch =
                            f.id === 'all'
                              ? newTypeSets[0]
                              : newTypeSets.find((s) => s.kind === f.id);
                          if (firstMatch) {
                            setNewTypeId(firstMatch.id);
                            setActiveNewTypeSlot(41);
                          }
                        }}
                        className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          newTypeKindFilter === f.id
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    data-testid="small3-toggle-clues-btn"
                    aria-pressed={highlightClues}
                    onClick={() => setHighlightClues((v) => !v)}
                    className={`qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
                      highlightClues
                        ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] hover:border-[var(--qh-warning-border)] hover:text-[var(--qh-warn)]'
                    }`}
                  >
                    <Highlighter size={14} weight="duotone" />
                    <span>
                      {highlightClues
                        ? '已高亮首尾句指代线索词'
                        : '高亮指代线索词'}
                    </span>
                  </button>
                </div>

                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {filteredNewTypes.map((set, idx) => {
                    const isSelected = set.id === activeNewType.id;
                    const isGraded = Boolean(newTypeSubmitted[set.id]);
                    const sAns = newTypeAnswers[set.id] ?? {};
                    const score = isGraded
                      ? set.blanks.reduce(
                          (acc, b) => acc + (sAns[b.number] === b.answer ? 2 : 0),
                          0
                        )
                      : null;
                    return (
                      <button
                        key={set.id}
                        type="button"
                        onClick={() => {
                          setNewTypeId(set.id);
                          setActiveNewTypeSlot(41);
                        }}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition ${
                          isSelected
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                        }`}
                      >
                        <span className="font-mono-num font-bold">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="rounded bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] text-[var(--qh-ink-muted)]">
                          {set.kindLabel.split(' ')[0]}
                        </span>
                        <span>{set.topic}</span>
                        {score !== null && (
                          <span className="font-mono-num rounded-full bg-[var(--qh-accent)] px-1.5 text-[10px] font-bold text-white">
                            {score}/10
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ordering Visual Chain Banner (for ordering kind) */}
              {activeNewType.kind === 'ordering' && (
                <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--qh-ink)]">
                      段落排序链（点选空位 [41]–[45]，再点下方 A–G 段落卡片填入；也可直接下拉选择）
                    </span>
                    <span className="text-[11px] text-[var(--qh-ink-muted)]">
                      已固定 2 段锚点，其余 5 段唯一配对
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                    {activeNewType.segments.map((seg, sIdx) => {
                      if (seg.type === 'fixed_order' && seg.fixedOptionKey) {
                        return (
                          <div
                            key={`fixed-${sIdx}`}
                            className="flex flex-col justify-between rounded-[10px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] p-2.5 text-center"
                          >
                            <span className="text-[10.5px] font-medium text-[var(--qh-ink-muted)]">
                              {seg.label}
                            </span>
                            <span className="font-mono-num mt-1 text-base font-bold text-[var(--qh-ink)]">
                              {seg.fixedOptionKey}
                            </span>
                          </div>
                        );
                      }
                      const slotNum = seg.slotNumber ?? 41;
                      const picked = currentNewTypeMap[slotNum];
                      const blankObj = activeNewType.blanks.find(
                        (b) => b.number === slotNum
                      );
                      const isActive = activeNewTypeSlot === slotNum;
                      const isRight =
                        currentNewTypeIsGraded &&
                        blankObj &&
                        picked === blankObj.answer;
                      const isWrong =
                        currentNewTypeIsGraded &&
                        blankObj &&
                        picked !== blankObj.answer;

                      let boxCls =
                        'border-[var(--qh-border)] bg-[var(--qh-surface)]';
                      if (isRight) {
                        boxCls =
                          'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]';
                      } else if (isWrong) {
                        boxCls =
                          'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]';
                      } else if (isActive) {
                        boxCls =
                          'border-[var(--qh-accent)] ring-1 ring-[var(--qh-accent)] bg-[var(--qh-accent-tint)]/45';
                      }

                      return (
                        <div
                          key={`slot-${slotNum}`}
                          onClick={() => setActiveNewTypeSlot(slotNum)}
                          className={`cursor-pointer rounded-[10px] border p-2.5 text-center transition ${boxCls}`}
                        >
                          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[var(--qh-ink-secondary)]">
                            <span>{seg.label}</span>
                            <span className="font-mono-num text-[var(--qh-accent-ink)]">
                              [{slotNum}]
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-center gap-1">
                            <select
                              aria-label={`选择第 ${slotNum} 题段落`}
                              data-testid={`newtype-slot-select-${slotNum}`}
                              disabled={currentNewTypeIsGraded}
                              value={picked ?? ''}
                              onKeyDown={handleGuardKeyDown}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                handleAssignNewTypeOption(
                                  slotNum,
                                  e.target.value as NewTypeOptionKey | ''
                                )
                              }
                              className="qh-focus-ring w-full rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-1 text-center font-mono-num text-xs font-bold text-[var(--qh-ink)]"
                            >
                              <option value="">待选</option>
                              {NEW_TYPE_OPTION_KEYS.filter(
                                (k) => !fixedOrderingKeys.has(k)
                              ).map((k) => (
                                <option key={k} value={k}>
                                  {k}
                                </option>
                              ))}
                            </select>
                          </div>
                          {isWrong && blankObj && (
                            <p className="mt-1 font-mono-num text-[10.5px] font-bold text-[var(--qh-accent-ink)]">
                              正答 {blankObj.answer}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Main 12-Col New Type Workspace */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Left 7 Cols: Passage / Paragraphs (for gap_fill & heading_match) or A-G Cards (for ordering) */}
                <div className="min-w-0 space-y-3.5 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 sm:p-5 lg:col-span-7">
                  <div className="space-y-1 border-b border-[var(--qh-border)] pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                        {activeNewType.kindLabel}
                      </span>
                      <span className="text-[11px] text-[var(--qh-ink-muted)]">
                        {activeNewType.topic} · 5 空 × 2 分 = 10 分
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[var(--qh-ink)]">
                      {activeNewType.title}
                    </h3>
                    <p className="text-xs text-[var(--qh-ink-secondary)]">
                      {activeNewType.titleZh} — {activeNewType.intro}
                    </p>
                  </div>

                  {activeNewType.kind === 'ordering' ? (
                    <div className="space-y-2.5">
                      {activeNewType.options.map((opt) => {
                        const fixedLabel = fixedOrderingKeys.get(opt.key);
                        const usedSlot = optionUsedBySlot.get(opt.key);
                        return (
                          <div
                            key={opt.key}
                            onClick={() => {
                              if (!fixedLabel && !currentNewTypeIsGraded) {
                                handleAssignNewTypeOption(
                                  activeNewTypeSlot,
                                  opt.key
                                );
                              }
                            }}
                            className={`rounded-[12px] border p-3.5 transition ${
                              fixedLabel
                                ? 'border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)]/80'
                                : usedSlot
                                  ? 'cursor-pointer border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/45'
                                  : 'cursor-pointer border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent)]'
                            }`}
                          >
                            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono-num inline-flex items-center gap-1.5 text-xs font-bold text-[var(--qh-ink)]">
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--qh-accent)] text-[11px] text-white">
                                  {opt.key}
                                </span>
                                <span>段落 {opt.key}</span>
                              </span>
                              {fixedLabel ? (
                                <span className="rounded-full border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink-secondary)]">
                                  {fixedLabel}
                                </span>
                              ) : usedSlot ? (
                                <span className="font-mono-num rounded-full bg-[var(--qh-accent)] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                                  已排入 [{usedSlot}]
                                </span>
                              ) : (
                                <span className="text-[11px] text-[var(--qh-ink-muted)]">
                                  点此填入 [{activeNewTypeSlot}]
                                </span>
                              )}
                            </div>
                            <p className="text-[13.5px] leading-[1.85] text-[var(--qh-ink)]">
                              {renderClueHighlightedText(
                                opt.text,
                                opt.clueKeywords,
                                highlightClues
                              )}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* gap_fill OR heading_match */
                    <div className="space-y-3.5">
                      {activeNewType.segments.map((seg, sIdx) => {
                        if (seg.type === 'paragraph' && seg.text) {
                          return (
                            <p
                              key={`p-${sIdx}`}
                              className="text-[14px] leading-[1.9] text-[var(--qh-ink)]"
                            >
                              {renderClueHighlightedText(
                                seg.text,
                                seg.clueKeywords,
                                highlightClues
                              )}
                            </p>
                          );
                        }

                        if (seg.type === 'slot' && seg.slotNumber) {
                          const slotNum = seg.slotNumber;
                          const pickedKey = currentNewTypeMap[slotNum];
                          const pickedOpt = pickedKey
                            ? activeNewType.options.find(
                                (o) => o.key === pickedKey
                              )
                            : null;
                          const blankObj = activeNewType.blanks.find(
                            (b) => b.number === slotNum
                          );
                          const isActive = activeNewTypeSlot === slotNum;
                          const isRight =
                            currentNewTypeIsGraded &&
                            blankObj &&
                            pickedKey === blankObj.answer;
                          const isWrong =
                            currentNewTypeIsGraded &&
                            blankObj &&
                            pickedKey !== blankObj.answer;

                          let slotCls =
                            'border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)]/60 hover:border-[var(--qh-accent)]';
                          if (isRight) {
                            slotCls =
                              'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]/75';
                          } else if (isWrong) {
                            slotCls =
                              'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]';
                          } else if (isActive) {
                            slotCls =
                              'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]/45 ring-1 ring-[var(--qh-accent)]';
                          } else if (pickedKey) {
                            slotCls =
                              'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/35';
                          }

                          return (
                            <div
                              key={`slot-${slotNum}`}
                              className="space-y-2 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3"
                            >
                              <div
                                onClick={() => setActiveNewTypeSlot(slotNum)}
                                className={`flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-3 py-2 cursor-pointer transition ${slotCls}`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono-num rounded-full bg-[var(--qh-accent)] px-2 py-0.5 text-[11px] font-bold text-white">
                                      [{slotNum}]
                                    </span>
                                    <span className="text-xs font-semibold text-[var(--qh-ink)]">
                                      {pickedOpt
                                        ? `${pickedOpt.key}. ${
                                            activeNewType.kind ===
                                            'heading_match'
                                              ? pickedOpt.text
                                              : `${pickedOpt.text.slice(0, 72)}...`
                                          }`
                                        : isActive
                                          ? '已聚焦此空 — 点击右侧 A–G 选项或使用下拉快速填入'
                                          : '点击选中此空并配对选项'}
                                    </span>
                                  </div>
                                  {isWrong && blankObj && (
                                    <p className="mt-1 font-mono-num text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                                      正确答案：{blankObj.answer}
                                    </p>
                                  )}
                                </div>

                                <div
                                  className="flex shrink-0 items-center gap-1.5"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <select
                                    aria-label={`选择第 ${slotNum} 题选项`}
                                    data-testid={`newtype-slot-select-${slotNum}`}
                                    disabled={currentNewTypeIsGraded}
                                    value={pickedKey ?? ''}
                                    onKeyDown={handleGuardKeyDown}
                                    onChange={(e) =>
                                      handleAssignNewTypeOption(
                                        slotNum,
                                        e.target.value as NewTypeOptionKey | ''
                                      )
                                    }
                                    className="qh-focus-ring rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-1 font-mono-num text-xs font-semibold text-[var(--qh-ink)]"
                                  >
                                    <option value="">选 A–G</option>
                                    {NEW_TYPE_OPTION_KEYS.map((k) => (
                                      <option key={k} value={k}>
                                        {k}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              {/* Paragraph body belonging to this slot in heading_match */}
                              {seg.text && (
                                <p className="px-1 text-[13.5px] leading-[1.85] text-[var(--qh-ink)]">
                                  {renderClueHighlightedText(
                                    seg.text,
                                    seg.clueKeywords,
                                    highlightClues
                                  )}
                                </p>
                              )}
                            </div>
                          );
                        }
                        return null;
                      })}
                    </div>
                  )}
                </div>

                {/* Right 5 Cols: Option Bank (for gap_fill & heading_match) + Post-Submit Logic Chain */}
                <aside className="min-w-0 space-y-3.5 lg:col-span-5">
                  {activeNewType.kind !== 'ordering' && (
                    <div className="space-y-2.5 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold text-[var(--qh-ink)]">
                          备选池（A–G · 当前聚焦空位 [{activeNewTypeSlot}]）
                        </h4>
                        <span className="text-[11px] text-[var(--qh-ink-muted)]">
                          点击卡片直接填入
                        </span>
                      </div>
                      <div className="space-y-2">
                        {activeNewType.options.map((opt) => {
                          const usedSlot = optionUsedBySlot.get(opt.key);
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              disabled={currentNewTypeIsGraded}
                              data-testid={`newtype-opt-${opt.key}`}
                              onClick={() =>
                                handleAssignNewTypeOption(
                                  activeNewTypeSlot,
                                  opt.key
                                )
                              }
                              className={`w-full rounded-[10px] border p-3 text-left transition ${
                                usedSlot
                                  ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/55'
                                  : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/50 hover:border-[var(--qh-accent)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono-num inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--qh-accent)] text-[11px] font-bold text-white">
                                  {opt.key}
                                </span>
                                {usedSlot && (
                                  <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
                                    已填入 [{usedSlot}]
                                  </span>
                                )}
                              </div>
                              <p className="mt-1.5 text-xs leading-[1.75] text-[var(--qh-ink)]">
                                {renderClueHighlightedText(
                                  opt.text,
                                  opt.clueKeywords,
                                  highlightClues
                                )}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Post-Submit Logic Chain Analysis */}
                  {currentNewTypeIsGraded ? (
                    <div className="space-y-3 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4">
                      <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/70 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--qh-accent-ink)]">
                            解题方法论复盘
                          </span>
                          <span className="font-mono-num text-sm font-bold text-[var(--qh-accent-ink)]">
                            {currentNewTypeScore} / 10 分
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--qh-ink)]">
                          {activeNewType.strategyNote}
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        {activeNewType.blanks.map((b) => {
                          const picked = currentNewTypeMap[b.number];
                          const right = picked === b.answer;
                          return (
                            <div
                              key={b.number}
                              className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/65 p-3 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono-num font-bold text-[var(--qh-ink)]">
                                  [{b.number}] 答案 {b.answer}
                                </span>
                                <span
                                  className={`font-mono-num font-semibold ${
                                    right
                                      ? 'text-[var(--qh-accent-ink)]'
                                      : 'text-[var(--qh-danger)]'
                                  }`}
                                >
                                  {right
                                    ? '正确 (+2分)'
                                    : `你选 ${picked ?? '未选'}`}
                                </span>
                              </div>
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {b.clueKeywords.map((clue) => (
                                  <span
                                    key={clue}
                                    className="rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-warn)]"
                                  >
                                    线索：{clue}
                                  </span>
                                ))}
                              </div>
                              <p className="mt-1.5 leading-relaxed text-[var(--qh-ink-secondary)]">
                                {b.logicChain}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                      <p className="font-semibold text-[var(--qh-ink)]">
                        首尾句指代链提示
                      </p>
                      <p className="mt-1.5">
                        点击上方「高亮指代线索词」即可一键标出各段首尾句与选项中的回指代词（such / those / this）、逻辑连词与核心复现词。交卷后将展示 5 空完整逻辑链精析。
                      </p>
                    </div>
                  )}
                </aside>
              </div>
            </div>
          ) : activeTab === 'translation' && activeTransSet && activeTransEval ? (
            /* ===================== TAB 3: PART C TRANSLATION ===================== */
            <div className="space-y-4" data-testid="small3-translation-panel">
              {/* Set Selector Strip */}
              <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--qh-ink-secondary)]">
                    选择 Part C 篇章翻译套题（10 套 × 5 划线句 = 50 句 · 实时离线采分）
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                    当前套题实时估算：{activeTransEval.totalScore.toFixed(1)} /
                    10 分
                  </span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {translationSets.map((set, idx) => {
                    const isSelected = idx === transIdx;
                    const setEval = dataMod.evaluateTranslationSet(
                      transDrafts,
                      set
                    );
                    return (
                      <button
                        key={set.id}
                        type="button"
                        onClick={() => setTransIdx(idx)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition ${
                          isSelected
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                        }`}
                      >
                        <span className="font-mono-num font-bold">
                          Set {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span>{set.topic}</span>
                        {setEval.completedCount > 0 && (
                          <span className="font-mono-num rounded-full bg-[var(--qh-accent)] px-1.5 text-[10px] font-bold text-white">
                            {setEval.totalScore.toFixed(1)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Context Passage Card */}
              <section className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                        {activeTransSet.topic}
                      </span>
                      <span className="text-xs font-semibold text-[var(--qh-ink)]">
                        {activeTransSet.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)]">
                      {activeTransSet.titleZh}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowContextPassage((v) => !v)}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
                  >
                    {showContextPassage ? (
                      <>
                        <EyeSlash size={13} weight="duotone" />
                        <span>收起语境全文</span>
                      </>
                    ) : (
                      <>
                        <Eye size={13} weight="duotone" />
                        <span>展开上下文语境段</span>
                      </>
                    )}
                  </button>
                </div>

                {showContextPassage && (
                  <div className="mt-3 space-y-2.5 border-t border-[var(--qh-border)] pt-3">
                    <p className="text-[13.5px] leading-[1.9] text-[var(--qh-ink)]">
                      {activeTransSet.contextPassage
                        .split(/(\(\d+\))/g)
                        .map((part, idx) =>
                          /^\(\d+\)$/.test(part) ? (
                            <span
                              key={idx}
                              className="mx-0.5 inline-block rounded bg-[var(--qh-accent-tint)] px-1.5 py-0.2 font-mono-num text-xs font-bold text-[var(--qh-accent-ink)]"
                            >
                              {part}
                            </span>
                          ) : (
                            <React.Fragment key={idx}>{part}</React.Fragment>
                          )
                        )}
                    </p>
                    <p className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                      <span className="font-semibold text-[var(--qh-accent-ink)]">
                        语篇译技提示：
                      </span>
                      {activeTransSet.discourseTip}
                    </p>
                  </div>
                )}
              </section>

              {/* 5 Underlined Sentences Cards */}
              <div className="space-y-3.5">
                {activeTransSet.sentences.map((sent) => {
                  const userDraft = transDrafts[sent.id] ?? '';
                  const ev = activeTransEval.results[sent.id];
                  const isRevealed =
                    currentTransIsSubmitted || Boolean(revealedTransIds[sent.id]);

                  return (
                    <article
                      key={sent.id}
                      className="space-y-3 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-num rounded-full bg-[var(--qh-accent)] px-2.5 py-0.5 text-xs font-bold text-white">
                            ({sent.number})
                          </span>
                          {sent.techniques.map((tech) => (
                            <span
                              key={tech}
                              className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            data-testid={`small3-trans-score-${sent.number}`}
                            className={`font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getEvalBandBadgeClass(
                              ev.bandLabel
                            )}`}
                          >
                            {ev.score.toFixed(1)} / 2.0 分 · {ev.bandLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedTransIds((prev) => ({
                                ...prev,
                                [sent.id]: !prev[sent.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
                          >
                            <BookOpenText size={12} weight="duotone" />
                            <span>
                              {isRevealed ? '收起精译点拨' : '核对参考精译'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Underlined English Source Sentence */}
                      <p className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/65 px-3.5 py-2.5 text-[14px] font-medium leading-[1.85] text-[var(--qh-ink)] underline decoration-[var(--qh-accent)]/55 decoration-dashed underline-offset-4">
                        {sent.english}
                      </p>

                      {/* Chinese Translation Textarea (Strict Hotkey Isolation) */}
                      <div className="space-y-1.5">
                        <textarea
                          rows={2}
                          value={userDraft}
                          data-testid={`small3-trans-input-${sent.number}`}
                          onKeyDown={handleGuardKeyDown}
                          onChange={(e) =>
                            setTransDrafts((prev) => ({
                              ...prev,
                              [sent.id]: e.target.value,
                            }))
                          }
                          placeholder={`在此输入第 (${sent.number}) 句中文译文，支持实时离线采分关键词估算...`}
                          className="qh-focus-ring w-full resize-y rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3 py-2 text-xs leading-relaxed text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] sm:text-[13px]"
                        />

                        {/* Live Offline Scoring Feedback */}
                        {userDraft.trim().length > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                            <span className="text-[var(--qh-ink-secondary)]">
                              {ev.feedback}
                            </span>
                            <span className="font-mono-num shrink-0 text-[var(--qh-ink-muted)]">
                              采分点 {ev.matchedKeywords.length}/
                              {sent.scoringKeywords.length} · 完整度{' '}
                              {Math.round(ev.completenessRatio * 100)}%
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Reference Translation & Scoring Keywords Breakdown */}
                      {isRevealed && (
                        <div className="space-y-2.5 rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/35 p-3 text-xs">
                          <div>
                            <span className="font-semibold text-[var(--qh-accent-ink)]">
                              参考精译：
                            </span>
                            <p className="mt-1 leading-[1.85] text-[var(--qh-ink)]">
                              {sent.referenceZh}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[var(--qh-ink-secondary)]">
                              采分关键词：
                            </span>
                            {sent.scoringKeywords.map((kw) => {
                              const hit = ev.matchedKeywords.includes(kw);
                              return (
                                <span
                                  key={kw}
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                    hit
                                      ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                      : 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                                  }`}
                                >
                                  {hit && <Check size={11} weight="bold" />}
                                  <span>{kw}</span>
                                </span>
                              );
                            })}
                          </div>

                          <p className="leading-relaxed text-[var(--qh-ink-secondary)]">
                            <span className="font-semibold text-[var(--qh-ink)]">
                              译技点拨：
                            </span>
                            {sent.techniqueNote}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        {/* ================= FOOTER (shrink-0) ================= */}
        <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3.5 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--qh-ink-secondary)]">
            <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
              {activeTabScoreLabel}
            </span>
            <span className="hidden text-[var(--qh-ink-muted)] sm:inline">
              · 按 ESC 关闭实战舱
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'cloze' && activeCloze && (
              <>
                <button
                  type="button"
                  onClick={handleResetCloze}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                >
                  <ArrowCounterClockwise size={13} weight="bold" />
                  <span>重做本篇</span>
                </button>
                {!currentClozeIsGraded ? (
                  <button
                    type="button"
                    data-testid="small3-cloze-submit-btn"
                    onClick={() =>
                      setClozeSubmitted((prev) => ({
                        ...prev,
                        [activeCloze.id]: true,
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                  >
                    <CheckCircle size={14} weight="fill" />
                    <span>交卷核对正误</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setClozeIdx((i) => (i + 1) % clozePassages.length);
                      setActiveClozeBlank(1);
                      setClozeWrongOnly(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                  >
                    <span>下一篇完形</span>
                    <CaretRight size={13} weight="bold" />
                  </button>
                )}
              </>
            )}

            {activeTab === 'newtype' && activeNewType && (
              <>
                <button
                  type="button"
                  onClick={handleResetNewType}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                >
                  <ArrowCounterClockwise size={13} weight="bold" />
                  <span>重置本篇</span>
                </button>
                {!currentNewTypeIsGraded ? (
                  <button
                    type="button"
                    data-testid="small3-newtype-submit-btn"
                    onClick={() =>
                      setNewTypeSubmitted((prev) => ({
                        ...prev,
                        [activeNewType.id]: true,
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                  >
                    <CheckCircle size={14} weight="fill" />
                    <span>交卷判分与解析</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const idx = filteredNewTypes.findIndex(
                        (s) => s.id === activeNewType.id
                      );
                      const next =
                        filteredNewTypes[
                          (idx + 1) % Math.max(1, filteredNewTypes.length)
                        ];
                      if (next) {
                        setNewTypeId(next.id);
                        setActiveNewTypeSlot(41);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                  >
                    <span>下一篇新题型</span>
                    <CaretRight size={13} weight="bold" />
                  </button>
                )}
              </>
            )}

            {activeTab === 'translation' && activeTransSet && (
              <>
                <button
                  type="button"
                  onClick={handleResetTranslationSet}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                >
                  <ArrowCounterClockwise size={13} weight="bold" />
                  <span>清空本套译文</span>
                </button>
                <button
                  type="button"
                  data-testid="small3-trans-submit-btn"
                  onClick={handleSubmitTranslationSet}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                >
                  <Sparkle size={14} weight="fill" />
                  <span>
                    {currentTransIsSubmitted
                      ? '重新展开全套精译对比'
                      : '交卷采分并展开精译 (10分)'}
                  </span>
                </button>
              </>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
