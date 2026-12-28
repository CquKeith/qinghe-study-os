import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenText,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  Dna,
  Eye,
  EyeSlash,
  Function as FunctionIcon,
  Headphones,
  MagnifyingGlass,
  Pause,
  Play,
  SpeakerHigh,
  Stop,
  Translate,
  X,
} from '@phosphor-icons/react';
import type { PoliticsAnalysisFramework } from '../../data/arsenal/politicsTraps150';
import { updateFSRSState } from '../../services/fsrs';
import {
  CLOZE_LEVEL_META,
  buildClozeSegments,
  cleanTextForClozeSpeech,
  computeClozeMaskRatio,
  type ClozeLevel,
} from '../../services/mistakeVariantEngine';
import { useStudyStore } from '../../store/useStudyStore';
import type { FlashcardDeckKind, FSRSRating } from '../../types';
import { MathText } from '../common/MathText';

export interface ClozeRecitationModalProps {
  open: boolean;
  initialSource?: ClozeSourceId;
  onClose: () => void;
}

export type ClozeSourceId = 'bio' | 'politics' | 'english' | 'math';
type EarSpeed = 0.85 | 1.0 | 1.25;

const EAR_SPEEDS: readonly EarSpeed[] = [0.85, 1.0, 1.25] as const;

interface ClozeSourceMeta {
  id: ClozeSourceId;
  label: string;
  shortLabel: string;
  courseId: string;
  deck: FlashcardDeckKind;
  speechLang: 'zh-CN' | 'en-GB';
  icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'bold' | 'duotone' | 'fill';
  }>;
}

const CLOZE_SOURCES: readonly ClozeSourceMeta[] = [
  {
    id: 'bio',
    label: '南大生物核心卡',
    shortLabel: '南大生物',
    courseId: 'course-nju-bio',
    deck: 'bio_term',
    speechLang: 'zh-CN',
    icon: Dna,
  },
  {
    id: 'politics',
    label: '政治 5 大分析题框架',
    shortLabel: '政治框架',
    courseId: 'course-politics',
    deck: 'custom',
    speechLang: 'zh-CN',
    icon: BookOpenText,
  },
  {
    id: 'english',
    label: '英语一 16 篇作文金句',
    shortLabel: '英一金句',
    courseId: 'course-eng1',
    deck: 'english_vocab',
    speechLang: 'en-GB',
    icon: Translate,
  },
  {
    id: 'math',
    label: '数二核心公式结论',
    shortLabel: '数二公式',
    courseId: 'course-math2',
    deck: 'math_formula',
    speechLang: 'zh-CN',
    icon: FunctionIcon,
  },
] as const;

interface RecitationCardItem {
  id: string;
  source: ClozeSourceId;
  title: string;
  subtitle: string;
  recitationText: string;
  extraNote?: string;
  formulaLatex?: string;
  speechLang: 'zh-CN' | 'en-GB';
  flashcardId?: string;
  courseId: string;
  deck: FlashcardDeckKind;
  tags: string[];
}

const FSRS_RATE_BUTTONS: ReadonlyArray<{
  rating: FSRSRating;
  label: string;
  hint: string;
}> = [
  { rating: 1, label: '1 重来', hint: '卡壳遗忘 · 立即回炉' },
  { rating: 2, label: '2 困难', hint: '想了很久 · 缩短间隔' },
  { rating: 3, label: '3 记得', hint: '稳定背出 · 正常推进' },
  { rating: 4, label: '4 精通', hint: '脱口而出 · 拉长周期' },
];

export function ClozeRecitationModal({
  open,
  initialSource = 'bio',
  onClose,
}: ClozeRecitationModalProps) {
  const {
    state,
    reviewFlashcardCard,
    addCustomFlashcard,
    pushToast,
  } = useStudyStore();

  const [activeSource, setActiveSource] =
    useState<ClozeSourceId>(initialSource);
  const [clozeLevel, setClozeLevel] = useState<ClozeLevel>('l2');
  const [cardIndex, setCardIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [formulaRevealed, setFormulaRevealed] = useState(true);
  const [rateFeedback, setRateFeedback] = useState<string | null>(null);

  // Lazy-loaded Politics 5 Analysis Frameworks (strictly dynamic import for Guard 8 chunk isolation)
  const [politicsFrameworks, setPoliticsFrameworks] = useState<
    PoliticsAnalysisFramework[] | null
  >(null);
  const [loadingPolitics, setLoadingPolitics] = useState(false);

  // Web Speech & Ear-Training Loop State
  const [isSpeakingSingle, setIsSpeakingSingle] = useState(false);
  const [earPlaying, setEarPlaying] = useState(false);
  const [earPaused, setEarPaused] = useState(false);
  const [earSpeed, setEarSpeed] = useState<EarSpeed>(1.0);
  const [earStatusText, setEarStatusText] = useState('');

  const runIdRef = useRef(0);
  const timersRef = useRef<Set<number>>(new Set());
  const earPausedRef = useRef(false);
  const earSpeedRef = useRef<EarSpeed>(1.0);
  const resumeWaitersRef = useRef<Array<() => void>>([]);
  const feedbackTimerRef = useRef<number | null>(null);

  earPausedRef.current = earPaused;
  earSpeedRef.current = earSpeed;

  const speechSupported = useMemo(
    () =>
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined',
    []
  );

  // Stop ALL speech & timers cleanly (guaranteed zero leaks on close / unmount / source switch)
  const stopAllSpeech = useCallback(() => {
    runIdRef.current += 1;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();

    const waiters = resumeWaitersRef.current.splice(0);
    waiters.forEach((resolve) => resolve());

    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof window.speechSynthesis?.cancel === 'function'
    ) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speechSynthesis cancel exceptions
      }
    }
    setIsSpeakingSingle(false);
    setEarPlaying(false);
    setEarPaused(false);
    setEarStatusText('');
  }, []);

  // Sync source tab when opening modal from a specific flashcard deck
  useEffect(() => {
    if (open && initialSource) {
      setActiveSource(initialSource);
    }
  }, [open, initialSource]);

  // Stop speech when modal closes or unmounts
  useEffect(() => {
    if (!open) {
      stopAllSpeech();
    }
    return () => {
      stopAllSpeech();
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, [open, stopAllSpeech]);

  // Dynamically load Politics 5 analysis frameworks ONLY when user selects politics tab
  useEffect(() => {
    if (!open || activeSource !== 'politics' || politicsFrameworks !== null) {
      return;
    }
    let cancelled = false;
    setLoadingPolitics(true);
    void import('../../data/arsenal/politicsTraps150')
      .then((mod) => {
        if (cancelled) return;
        setPoliticsFrameworks(mod.POLITICS_ANALYSIS_FRAMEWORKS || []);
        setLoadingPolitics(false);
      })
      .catch(() => {
        if (cancelled) return;
        setPoliticsFrameworks([]);
        setLoadingPolitics(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeSource, politicsFrameworks]);

  // Build unified recitation items for active source
  const flashcardByFrontMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const fc of state.flashcards) {
      map.set(fc.front.trim().toLowerCase(), fc.id);
      map.set(fc.id, fc.id);
    }
    return map;
  }, [state.flashcards]);

  const allSourceItems = useMemo<RecitationCardItem[]>(() => {
    if (activeSource === 'bio') {
      return state.flashcards
        .filter((c) => c.deck === 'bio_term')
        .map((c) => ({
          id: `bio-${c.id}`,
          source: 'bio' as const,
          title: c.front,
          subtitle: c.tags.slice(0, 3).join(' · ') || '南大生物学核心术语',
          recitationText: c.back,
          extraNote: c.mnemonic || c.example,
          formulaLatex: c.latex,
          speechLang: 'zh-CN' as const,
          flashcardId: c.id,
          courseId: c.courseId || 'course-nju-bio',
          deck: 'bio_term' as const,
          tags: c.tags,
        }));
    }

    if (activeSource === 'politics') {
      const frameworks = politicsFrameworks ?? [];
      const items: RecitationCardItem[] = [];
      for (const fw of frameworks) {
        fw.scoringTemplates.forEach((tpl, idx) => {
          const deterministicId = `cloze-pol-${fw.id}-${idx + 1}`;
          items.push({
            id: deterministicId,
            source: 'politics',
            title: `${fw.questionNumber} · ${tpl.angle}`,
            subtitle: `${fw.title} · ${fw.moduleLabel}`,
            recitationText: tpl.principle,
            extraNote: `材料结合点：${tpl.applicationCue}`,
            speechLang: 'zh-CN',
            flashcardId: flashcardByFrontMap.get(deterministicId),
            courseId: 'course-politics',
            deck: 'custom',
            tags: ['政治分析题框架', fw.questionNumber, tpl.angle],
          });
        });
      }
      return items;
    }

    if (activeSource === 'english') {
      const items: RecitationCardItem[] = [];
      for (const essay of state.essayTemplates) {
        const partLabel = essay.kind === 'part_a' ? 'Part A 小作文' : 'Part B 大作文';
        essay.highScoreSentences.forEach((sentence, idx) => {
          const deterministicId = `cloze-eng-${essay.id}-s${idx + 1}`;
          items.push({
            id: deterministicId,
            source: 'english',
            title: `${partLabel} · ${essay.title}`,
            subtitle: `高分金句 ${idx + 1}/${essay.highScoreSentences.length} · ${essay.scenario.slice(0, 34)}`,
            recitationText: sentence,
            extraNote: essay.structure[idx] || essay.scenario,
            speechLang: 'en-GB',
            flashcardId: flashcardByFrontMap.get(deterministicId),
            courseId: 'course-eng1',
            deck: 'english_vocab',
            tags: ['英语一高分金句', partLabel, essay.id],
          });
        });
      }
      return items;
    }

    // math: combine state.formulas (116 formulas & counterexamples) + link existing math_formula flashcards
    const mathFlashcards = state.flashcards.filter(
      (c) => c.deck === 'math_formula'
    );
    const items: RecitationCardItem[] = state.formulas.map((f) => {
      const matchedFc = mathFlashcards.find(
        (fc) =>
          fc.front.includes(f.name) ||
          (fc.latex && fc.latex.trim() === f.latex.trim())
      );
      const deterministicId = `cloze-math-${f.id}`;
      return {
        id: deterministicId,
        source: 'math',
        title: f.name,
        subtitle: `${f.chapter} · 重要度 ${f.importance}/5`,
        recitationText: f.pitfall
          ? `${f.usageTip} 易错警示：${f.pitfall}`
          : f.usageTip,
        formulaLatex: f.latex,
        speechLang: 'zh-CN',
        flashcardId:
          matchedFc?.id ?? flashcardByFrontMap.get(deterministicId),
        courseId: 'course-math2',
        deck: 'math_formula',
        tags: ['数学二核心结论', f.chapter],
      };
    });
    return items;
  }, [
    activeSource,
    flashcardByFrontMap,
    politicsFrameworks,
    state.essayTemplates,
    state.flashcards,
    state.formulas,
  ]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allSourceItems;
    return allSourceItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.recitationText.toLowerCase().includes(q)
    );
  }, [allSourceItems, searchQuery]);

  // Clamp index safely whenever source or search changes
  useEffect(() => {
    setCardIndex(0);
    setRevealedIds(new Set());
    setFormulaRevealed(clozeLevel === 'l1');
  }, [activeSource, searchQuery]);

  useEffect(() => {
    setRevealedIds(new Set());
    setFormulaRevealed(clozeLevel === 'l1');
  }, [cardIndex, clozeLevel]);

  const safeIndex =
    filteredItems.length > 0
      ? Math.max(0, Math.min(cardIndex, filteredItems.length - 1))
      : 0;
  const activeItem = filteredItems[safeIndex] ?? null;

  const segments = useMemo(() => {
    if (!activeItem) return [];
    return buildClozeSegments(activeItem.recitationText, clozeLevel);
  }, [activeItem, clozeLevel]);

  const hiddenSegments = useMemo(
    () => segments.filter((s) => s.hidden),
    [segments]
  );

  const maskPct = useMemo(
    () => Math.round(computeClozeMaskRatio(segments) * 100),
    [segments]
  );

  const revealedCount = useMemo(
    () => hiddenSegments.filter((s) => revealedIds.has(s.id)).length,
    [hiddenSegments, revealedIds]
  );

  // ESC closes modal cleanly (and stops speech)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        stopAllSpeech();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stopAllSpeech]);

  const speakUtteranceAsync = useCallback(
    (
      rawText: string,
      lang: 'zh-CN' | 'en-GB',
      rate: number,
      runId: number
    ): Promise<boolean> => {
      if (!speechSupported || runIdRef.current !== runId) {
        return Promise.resolve(false);
      }
      const cleaned = cleanTextForClozeSpeech(rawText);
      if (!cleaned) return Promise.resolve(true);

      return new Promise<boolean>((resolve) => {
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(cleaned);
          utterance.lang = lang;
          utterance.rate = rate;
          utterance.pitch = 1.0;

          const voices = window.speechSynthesis.getVoices();
          if (voices.length > 0) {
            const matched =
              voices.find(
                (v) =>
                  v.lang.toLowerCase() === lang.toLowerCase() && v.localService
              ) ??
              voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ??
              voices.find((v) =>
                v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase())
              );
            if (matched) utterance.voice = matched;
          }

          let settled = false;
          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok && runIdRef.current === runId);
          };

          utterance.onend = () => finish(true);
          utterance.onerror = () => finish(true);
          window.speechSynthesis.speak(utterance);
        } catch {
          resolve(false);
        }
      });
    },
    [speechSupported]
  );

  const waitMs = useCallback((ms: number, runId: number): Promise<boolean> => {
    if (runIdRef.current !== runId) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      const id = window.setTimeout(() => {
        timersRef.current.delete(id);
        resolve(runIdRef.current === runId);
      }, ms);
      timersRef.current.add(id);
    });
  }, []);

  const waitIfPaused = useCallback((runId: number): Promise<boolean> => {
    if (runIdRef.current !== runId) return Promise.resolve(false);
    if (!earPausedRef.current) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      resumeWaitersRef.current.push(() => {
        resolve(runIdRef.current === runId);
      });
    });
  }, []);

  const handleSpeakCurrentOnce = useCallback(() => {
    if (!activeItem) return;
    if (!speechSupported) {
      pushToast({
        kind: 'warning',
        title: '当前浏览器不支持 Web Speech 语音朗读',
        detail: '请在 Chrome / Edge / Electron 桌面版中启用跟读与磨耳朵模式。',
      });
      return;
    }
    stopAllSpeech();
    const runId = runIdRef.current;
    setIsSpeakingSingle(true);
    const spoken = `${activeItem.title}。${activeItem.recitationText}`;
    void speakUtteranceAsync(
      spoken,
      activeItem.speechLang,
      earSpeedRef.current,
      runId
    ).finally(() => {
      if (runIdRef.current === runId) {
        setIsSpeakingSingle(false);
      }
    });
  }, [
    activeItem,
    pushToast,
    speakUtteranceAsync,
    speechSupported,
    stopAllSpeech,
  ]);

  const handleStartEarLoop = useCallback(() => {
    if (filteredItems.length === 0) return;
    if (!speechSupported) {
      pushToast({
        kind: 'warning',
        title: '当前环境不支持语音合成',
        detail: '无法启动磨耳朵连播，可继续使用沉浸挖空点击揭晓背诵。',
      });
      return;
    }

    stopAllSpeech();
    const runId = runIdRef.current;
    const playlist = [...filteredItems];
    let cursor = safeIndex;

    setEarPlaying(true);
    setEarPaused(false);

    void (async () => {
      while (runIdRef.current === runId && playlist.length > 0) {
        if (!(await waitIfPaused(runId))) break;
        const item = playlist[cursor];
        if (!item) break;

        setCardIndex(cursor);
        setEarStatusText(
          `磨耳朵连播 ${cursor + 1}/${playlist.length} · ${earSpeedRef.current}×`
        );

        const spokenBody =
          item.speechLang === 'en-GB'
            ? item.recitationText
            : `${item.title}。${item.recitationText}`;

        const okSpeak = await speakUtteranceAsync(
          spokenBody,
          item.speechLang,
          earSpeedRef.current,
          runId
        );
        if (!okSpeak || runIdRef.current !== runId) break;
        if (!(await waitIfPaused(runId))) break;

        const okPause = await waitMs(850, runId);
        if (!okPause || runIdRef.current !== runId) break;

        cursor = (cursor + 1) % playlist.length;
      }

      if (runIdRef.current === runId) {
        setEarPlaying(false);
        setEarPaused(false);
        setEarStatusText('');
      }
    })();
  }, [
    filteredItems,
    pushToast,
    safeIndex,
    speakUtteranceAsync,
    speechSupported,
    stopAllSpeech,
    waitIfPaused,
    waitMs,
  ]);

  const handleToggleEarPause = useCallback(() => {
    setEarPaused((prev) => {
      const next = !prev;
      earPausedRef.current = next;
      if (next) {
        try {
          window.speechSynthesis?.cancel();
        } catch {
          // ignore
        }
      } else {
        const waiters = resumeWaitersRef.current.splice(0);
        waiters.forEach((resolve) => resolve());
      }
      return next;
    });
  }, []);

  const toggleSegmentReveal = useCallback((id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const revealAllBlanks = useCallback(() => {
    setRevealedIds(new Set(hiddenSegments.map((s) => s.id)));
    setFormulaRevealed(true);
  }, [hiddenSegments]);

  const hideAllBlanks = useCallback(() => {
    setRevealedIds(new Set());
    setFormulaRevealed(false);
  }, []);

  const handleRateRecitation = useCallback(
    (rating: FSRSRating) => {
      if (!activeItem) return;
      const now = new Date();
      let daysLabel = '已更新';

      if (activeItem.flashcardId) {
        const updated = reviewFlashcardCard(activeItem.flashcardId, rating);
        if (updated) {
          const days = Math.max(
            1,
            Math.round(
              (Date.parse(updated.fsrs.nextReviewAt) - now.getTime()) /
                (24 * 3600 * 1000)
            )
          );
          daysLabel = `下次复习 ${days} 天后`;
        }
      } else {
        // Persist recitation item as an FSRS flashcard with its rated state so progress syncs seamlessly
        const baseFsrs = {
          stability: 1.0,
          difficultyScore: 5.5,
          nextReviewAt: now.toISOString(),
          reps: 0,
          lapses: 0,
          state: 'new' as const,
        };
        const ratedFsrs = updateFSRSState(baseFsrs, rating, now);
        addCustomFlashcard({
          id: activeItem.id,
          deck: activeItem.deck,
          courseId: activeItem.courseId,
          front: activeItem.title,
          back: activeItem.recitationText,
          mnemonic: activeItem.extraNote,
          latex: activeItem.formulaLatex,
          tags: activeItem.tags,
          fsrs: ratedFsrs,
        });
        const days = Math.max(
          1,
          Math.round(
            (Date.parse(ratedFsrs.nextReviewAt) - now.getTime()) /
              (24 * 3600 * 1000)
          )
        );
        daysLabel = `已写入 FSRS · ${days} 天后复习`;
      }

      setRateFeedback(daysLabel);
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      feedbackTimerRef.current = window.setTimeout(() => {
        setRateFeedback(null);
      }, 2400);

      if (filteredItems.length > 1) {
        setCardIndex((prev) => (prev + 1) % filteredItems.length);
      }
    },
    [
      activeItem,
      addCustomFlashcard,
      filteredItems.length,
      reviewFlashcardCard,
    ]
  );

  const handleInputKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Escape') {
        event.stopPropagation();
      }
    },
    []
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2.5 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloze-recitation-modal-title"
      data-testid="cloze-recitation-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopAllSpeech();
          onClose();
        }
      }}
    >
      <div className="flex w-full max-w-4xl max-h-[92vh] sm:max-h-[90vh] flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-2xl">
        {/* Header (shrink-0) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[var(--qh-accent-tint)] text-[var(--qh-accent)]">
                <Headphones size={16} weight="duotone" />
              </span>
              <h2
                id="cloze-recitation-modal-title"
                className="truncate text-sm font-bold text-[var(--qh-ink)] sm:text-base"
              >
                沉浸挖空带背 & 磨耳朵模式
              </h2>
              {earStatusText && (
                <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  {earStatusText}
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-[11.5px] text-[var(--qh-ink-secondary)]">
              支持生物 / 政治 5 大框架 / 英一 16 篇金句 / 数二核心结论 · 评分直写 FSRS 熟练度
            </p>
          </div>

          <button
            type="button"
            aria-label="关闭挖空带背弹窗"
            onClick={() => {
              stopAllSpeech();
              onClose();
            }}
            className="qh-focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)]"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        {/* Scrollable Body (flex-1 min-h-0 overflow-y-auto) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-5 space-y-4">
          {/* 4 Recitation Source Switcher */}
          <div
            role="tablist"
            aria-label="背诵源切换"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {CLOZE_SOURCES.map((src) => {
              const Icon = src.icon;
              const active = activeSource === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`cloze-source-${src.id}`}
                  onClick={() => {
                    stopAllSpeech();
                    setActiveSource(src.id);
                    setSearchQuery('');
                  }}
                  className={`flex items-center gap-2 rounded-[10px] border px-3 py-2 text-left text-xs font-semibold transition ${
                    active
                      ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] shadow-xs'
                      : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  <Icon size={15} weight={active ? 'fill' : 'duotone'} />
                  <span className="truncate">{src.label}</span>
                </button>
              );
            })}
          </div>

          {/* Control Strip: Cloze Level + Reveal/Hide + Speech Speed + Search */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3">
            {/* L1 / L2 / L3 Cloze Difficulty */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(['l1', 'l2', 'l3'] as const).map((lvl) => {
                const meta = CLOZE_LEVEL_META[lvl];
                const active = clozeLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    data-testid={`cloze-level-${lvl}`}
                    title={meta.description}
                    onClick={() => setClozeLevel(lvl)}
                    className={`whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    {meta.shortLabel}
                    <span className="font-mono-num ml-1 text-[10.5px] opacity-85">
                      {meta.targetPctLabel}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="cloze-reveal-all-btn"
                onClick={revealAllBlanks}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)]"
              >
                <Eye size={13} weight="duotone" />
                <span>全部显示</span>
              </button>
              <button
                type="button"
                data-testid="cloze-hide-all-btn"
                onClick={hideAllBlanks}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)]"
              >
                <EyeSlash size={13} weight="duotone" />
                <span>全部遮挡</span>
              </button>
            </div>

            {/* Search Filter Input (with strict keyboard shortcut isolation) */}
            <div className="relative w-full sm:w-52">
              <MagnifyingGlass
                size={13}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--qh-ink-muted)]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="筛选关键词或主题..."
                aria-label="筛选背诵条目"
                className="w-full rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] py-1.5 pl-7 pr-2.5 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
              />
            </div>
          </div>

          {/* Speech & Ear-Training Loop Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="cloze-speak-once-btn"
                disabled={!activeItem}
                onClick={handleSpeakCurrentOnce}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent-ink)] disabled:opacity-45"
              >
                <SpeakerHigh size={14} weight="duotone" />
                <span>{isSpeakingSingle ? '正在朗读...' : '跟读本条'}</span>
              </button>

              {!earPlaying ? (
                <button
                  type="button"
                  data-testid="cloze-ear-start-btn"
                  disabled={filteredItems.length === 0}
                  onClick={handleStartEarLoop}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[var(--qh-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] disabled:opacity-45"
                >
                  <Play size={13} weight="fill" />
                  <span>磨耳朵连播</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleToggleEarPause}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)]"
                  >
                    {earPaused ? (
                      <>
                        <Play size={13} weight="fill" />
                        <span>继续连播</span>
                      </>
                    ) : (
                      <>
                        <Pause size={13} weight="fill" />
                        <span>暂停</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={stopAllSpeech}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--qh-danger)]"
                  >
                    <Stop size={13} weight="fill" />
                    <span>停止</span>
                  </button>
                </>
              )}
            </div>

            {/* Playback Speed 0.85x / 1.0x / 1.25x */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[var(--qh-ink-muted)]">
                语速：
              </span>
              {EAR_SPEEDS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  data-testid={`cloze-speed-${spd}`}
                  onClick={() => setEarSpeed(spd)}
                  className={`font-mono-num whitespace-nowrap rounded-[7px] border px-2 py-1 text-[11px] font-semibold transition ${
                    earSpeed === spd
                      ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                      : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  {spd.toFixed(spd === 1 ? 1 : 2)}×
                </button>
              ))}
            </div>
          </div>

          {/* Main Cloze Recitation Stage */}
          {loadingPolitics ? (
            <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-8 text-center">
              <p className="text-sm font-medium text-[var(--qh-ink)]">
                正在按需加载考研政治 5 大分析题万能框架...
              </p>
            </div>
          ) : !activeItem ? (
            <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-8 text-center">
              <p className="text-sm font-medium text-[var(--qh-ink)]">
                当前筛选条件下暂无背诵条目
              </p>
              <p className="mt-1 text-xs text-[var(--qh-ink-muted)]">
                可清空搜索框或切换其他背诵源继续记忆。
              </p>
            </div>
          ) : (
            <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 sm:p-5 space-y-4">
              {/* Card Title & Index Navigation */}
              <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[var(--qh-border)] pb-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[var(--qh-ink)] sm:text-[15px]">
                      <MathText text={activeItem.title} />
                    </h3>
                    <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[10.5px] text-[var(--qh-ink-secondary)]">
                      遮挡 {maskPct}% · 已揭晓 {revealedCount}/
                      {hiddenSegments.length}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--qh-ink-secondary)]">
                    <MathText text={activeItem.subtitle} />
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="上一条"
                    disabled={filteredItems.length <= 1}
                    onClick={() =>
                      setCardIndex((prev) =>
                        prev <= 0 ? filteredItems.length - 1 : prev - 1
                      )
                    }
                    className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] disabled:opacity-40"
                  >
                    <CaretLeft size={14} weight="bold" />
                  </button>
                  <span className="font-mono-num min-w-[54px] text-center text-xs font-semibold text-[var(--qh-ink-secondary)]">
                    {safeIndex + 1} / {filteredItems.length}
                  </span>
                  <button
                    type="button"
                    aria-label="下一条"
                    disabled={filteredItems.length <= 1}
                    onClick={() =>
                      setCardIndex((prev) => (prev + 1) % filteredItems.length)
                    }
                    className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] disabled:opacity-40"
                  >
                    <CaretRight size={14} weight="bold" />
                  </button>
                </div>
              </div>

              {/* Optional Raw Formula Block (Math II / NJU Bio) */}
              {activeItem.formulaLatex && (
                <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/55 p-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                      核心公式表达式（点击可遮挡/揭晓）
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormulaRevealed((prev) => !prev)}
                      className="text-[11px] font-semibold text-[var(--qh-accent-ink)] underline-offset-2 hover:underline"
                    >
                      {formulaRevealed ? '遮挡公式' : '揭晓公式'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormulaRevealed((prev) => !prev)}
                    className="w-full overflow-x-auto rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-center transition"
                  >
                    {formulaRevealed ? (
                      <MathText text={`$$${activeItem.formulaLatex}$$`} />
                    ) : (
                      <span className="inline-block py-1 text-xs font-medium text-[var(--qh-ink-muted)]">
                        核心公式已遮挡 · 先在脑中默写，点击此处揭晓核对
                      </span>
                    )}
                  </button>
                </div>
              )}

              {/* Interactive Cloze Recitation Text */}
              <div
                data-testid="cloze-text-stage"
                className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-4 text-[14px] leading-[2.05] text-[var(--qh-ink)] sm:text-[15px]"
              >
                {segments.map((seg) => {
                  if (!seg.hidden) {
                    return (
                      <span key={seg.id}>
                        <MathText text={seg.text} />
                      </span>
                    );
                  }
                  const isRevealed = revealedIds.has(seg.id);
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      data-testid="cloze-blank-btn"
                      data-revealed={isRevealed ? 'true' : 'false'}
                      onClick={() => toggleSegmentReveal(seg.id)}
                      title={isRevealed ? '点击重新遮挡' : '点击揭晓该挖空'}
                      className={`mx-1.5 inline-flex items-baseline rounded-[6px] border px-1.5 py-0.5 align-baseline text-left transition ${
                        isRevealed
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] font-semibold'
                          : 'border-dashed border-[var(--qh-accent)] bg-[var(--qh-surface)] text-transparent select-none hover:bg-[var(--qh-accent-tint)]/50'
                      }`}
                    >
                      {isRevealed ? (
                        <MathText text={seg.text} />
                      ) : (
                        <span className="inline-block min-w-[2.5em] text-center text-[12px] font-medium text-[var(--qh-accent-ink)]">
                          {seg.isMath ? '公式' : '····'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {activeItem.extraNote && (
                <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                  <span className="font-semibold text-[var(--qh-ink)]">
                    助记 / 语境提示：
                  </span>
                  <MathText text={activeItem.extraNote} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Fixed Footer: FSRS Mastery Writeback (shrink-0) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2 text-xs text-[var(--qh-ink-secondary)]">
            {rateFeedback ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--qh-accent-ink)]">
                <CheckCircle size={15} weight="fill" />
                <span>{rateFeedback}</span>
              </span>
            ) : (
              <span>背完一条直接打分，自动同步写回 FSRS 闪卡熟练度并切下一条：</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FSRS_RATE_BUTTONS.map((btn) => (
              <button
                key={btn.rating}
                type="button"
                disabled={!activeItem}
                data-testid={`cloze-fsrs-rate-${btn.rating}`}
                title={btn.hint}
                onClick={() => handleRateRecitation(btn.rating)}
                className={`font-mono-num whitespace-nowrap rounded-[8px] border px-3 py-1.5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-45 ${
                  btn.rating === 3
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white hover:bg-[var(--qh-accent-hover)]'
                    : btn.rating === 1
                      ? 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)] hover:brightness-95'
                      : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent-ink)]'
                }`}
              >
                {btn.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                stopAllSpeech();
                onClose();
              }}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
            >
              <Check size={13} weight="bold" />
              <span>完成退出</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
