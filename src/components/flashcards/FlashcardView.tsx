import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ARSENAL_PACK_CATALOG } from '../../data/arsenal';
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookOpenText,
  Brain,
  Cards,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  Dna,
  Eye,
  EyeSlash,
  Function as FunctionIcon,
  Headphones,
  Keyboard,
  Lightbulb,
  Lightning,
  MagnifyingGlass,
  Package,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Repeat,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Star,
  Stop,
  Target,
  Translate,
  Trophy,
  UploadSimple,
  Warning,
  X,
} from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import {
  calculateRetrievability,
  isFlashcardDue,
  previewFlashcardIntervals,
} from '../../services/fsrs';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  FlashcardDeckKind,
  FlashcardItem,
  FSRSCardState,
  FSRSRating,
} from '../../types';
import { MathText } from '../common/MathText';
import { ViewFallback } from '../common/ViewFallback';
import { buildFlashcardRound, ROUND_SIZE } from './flashcardRound';

const LazyArsenalManagerModal = React.lazy(() =>
  import('../curriculum/ArsenalManagerModal').then((m) => ({
    default: m.ArsenalManagerModal,
  }))
);
const LazyVocabImportModal = React.lazy(() =>
  import('./VocabImportModal').then((m) => ({ default: m.VocabImportModal }))
);
const LazyClozeRecitationModal = React.lazy(() =>
  import('./ClozeRecitationModal').then((m) => ({
    default: m.ClozeRecitationModal,
  }))
);

export interface FlashcardViewProps {
  initialDeck?: FlashcardDeckKind;
}

type SpeechAccent = 'en-GB' | 'en-US';
type EarPlaySpeed = 0.8 | 1.0 | 1.2;
type ExplorerFilter = 'all' | 'due' | 'secondary';
type FlashcardStudyMode = 'flip' | 'spelling';

interface SpellingTargetInfo {
  target: string;
  altAccepted: string[];
  unitCount: number;
  unitLabel: '个字母' | '个字符';
  isEnglishLike: boolean;
  hintSubtitle?: string;
}

interface SpellingDiffToken {
  char: string;
  status: 'match' | 'wrong' | 'missing';
}

interface SpellingCheckResult {
  typed: string;
  target: string;
  isExactMatch: boolean;
  accuracyPct: number;
  tokens: SpellingDiffToken[];
  matchedViaAlt?: boolean;
}

function getSpellingTargetInfo(card: FlashcardItem): SpellingTargetInfo {
  const rawFront = card.front.trim();

  if (card.deck === 'english_vocab') {
    const letters = rawFront.match(/[A-Za-z]/g)?.length ?? 0;
    const isEng = letters > 0;
    return {
      target: rawFront,
      altAccepted: [],
      unitCount: isEng ? letters : Array.from(rawFront.replace(/\s+/g, '')).length,
      unitLabel: isEng ? '个字母' : '个字符',
      isEnglishLike: isEng,
    };
  }

  if (card.deck === 'math_formula') {
    const cleanTitle = parseMathPrompt(rawFront)
      .title.replace(/\$\$([\s\S]*?)\$\$/g, '$1')
      .replace(/\$([^$]+)\$/g, '$1')
      .trim();
    const letters = cleanTitle.match(/[A-Za-z]/g)?.length ?? 0;
    const nonSpaceLen = Array.from(cleanTitle.replace(/\s+/g, '')).length;
    const isEng = letters > 0 && letters >= Math.ceil(nonSpaceLen * 0.7);
    return {
      target: cleanTitle,
      altAccepted: [rawFront],
      unitCount: isEng ? letters : nonSpaceLen,
      unitLabel: isEng ? '个字母' : '个字符',
      isEnglishLike: isEng,
      hintSubtitle: '公式/定理名称默写',
    };
  }

  // bio_term or custom: prefer embedded English term in parentheses if present, while accepting Chinese head or full string
  const parenMatch = rawFront.match(
    /^(.+?)[（(]([A-Za-z][A-Za-z0-9\s,&/'-]{1,48})[)）]$/
  );
  if (parenMatch) {
    const zhHead = parenMatch[1].trim();
    const engTerm = parenMatch[2].trim();
    const letters = engTerm.match(/[A-Za-z]/g)?.length ?? 0;
    return {
      target: engTerm,
      altAccepted: [zhHead, rawFront],
      unitCount: letters > 0 ? letters : Array.from(engTerm.replace(/\s+/g, '')).length,
      unitLabel: letters > 0 ? '个字母' : '个字符',
      isEnglishLike: true,
      hintSubtitle: `英文术语默写（亦支持输入中文：${zhHead}）`,
    };
  }

  const cleaned = rawFront
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .trim();
  const letters = cleaned.match(/[A-Za-z]/g)?.length ?? 0;
  const nonSpaceLen = Array.from(cleaned.replace(/\s+/g, '')).length;
  const isEng = letters > 0 && letters >= Math.ceil(nonSpaceLen * 0.7);
  return {
    target: cleaned,
    altAccepted: [rawFront],
    unitCount: isEng ? letters : nonSpaceLen,
    unitLabel: isEng ? '个字母' : '个字符',
    isEnglishLike: isEng,
  };
}

function normalizeSpellingCompare(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function computeSpellingDiff(
  rawInput: string,
  info: SpellingTargetInfo
): SpellingCheckResult {
  const typedTrimmed = rawInput.trim().replace(/\s+/g, ' ');
  const normTyped = normalizeSpellingCompare(typedTrimmed);
  const normTarget = normalizeSpellingCompare(info.target);

  if (normTyped.length > 0 && normTyped === normTarget) {
    return {
      typed: typedTrimmed,
      target: info.target,
      isExactMatch: true,
      accuracyPct: 100,
      tokens: Array.from(info.target).map((char) => ({ char, status: 'match' })),
    };
  }

  // Allow alternate exact forms (e.g., Chinese head term on bilingual bio cards)
  if (normTyped.length > 0) {
    const matchedAlt = info.altAccepted.find(
      (alt) => normalizeSpellingCompare(alt) === normTyped
    );
    if (matchedAlt) {
      return {
        typed: typedTrimmed,
        target: info.target,
        isExactMatch: true,
        accuracyPct: 100,
        matchedViaAlt: true,
        tokens: Array.from(matchedAlt).map((char) => ({ char, status: 'match' })),
      };
    }
  }

  const targetChars = Array.from(info.target);
  const typedChars = Array.from(typedTrimmed);

  if (typedChars.length === 0) {
    return {
      typed: '',
      target: info.target,
      isExactMatch: false,
      accuracyPct: 0,
      tokens: targetChars.map((char) => ({ char, status: 'missing' })),
    };
  }

  const m = typedChars.length;
  const n = targetChars.length;
  const tokens: SpellingDiffToken[] = [];
  let matchedCount = 0;

  if (m * n <= 25000) {
    // LCS character-level alignment for accurate insertion/deletion/substitution diff
    const dp: number[][] = Array.from({ length: m + 1 }, () =>
      new Array<number>(n + 1).fill(0)
    );
    for (let i = m - 1; i >= 0; i -= 1) {
      const aLow = typedChars[i].toLowerCase();
      for (let j = n - 1; j >= 0; j -= 1) {
        if (aLow === targetChars[j].toLowerCase()) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (typedChars[i].toLowerCase() === targetChars[j].toLowerCase()) {
        tokens.push({ char: targetChars[j], status: 'match' });
        matchedCount += 1;
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        tokens.push({ char: typedChars[i], status: 'wrong' });
        i += 1;
      } else {
        tokens.push({ char: targetChars[j], status: 'missing' });
        j += 1;
      }
    }
    while (i < m) {
      tokens.push({ char: typedChars[i], status: 'wrong' });
      i += 1;
    }
    while (j < n) {
      tokens.push({ char: targetChars[j], status: 'missing' });
      j += 1;
    }
  } else {
    const maxLen = Math.max(m, n);
    for (let k = 0; k < maxLen; k += 1) {
      const a = typedChars[k];
      const b = targetChars[k];
      if (a !== undefined && b !== undefined && a.toLowerCase() === b.toLowerCase()) {
        tokens.push({ char: b, status: 'match' });
        matchedCount += 1;
      } else {
        if (a !== undefined) tokens.push({ char: a, status: 'wrong' });
        if (b !== undefined) tokens.push({ char: b, status: 'missing' });
      }
    }
  }

  const denom = Math.max(n, m, 1);
  const accuracyPct = Math.round((matchedCount / denom) * 100);
  const isExactMatch =
    matchedCount === n && tokens.every((t) => t.status === 'match');

  return {
    typed: typedTrimmed,
    target: info.target,
    isExactMatch,
    accuracyPct,
    tokens,
  };
}

function getRevealedPrefixText(target: string, hintCount: number): string {
  if (hintCount <= 0) return '';
  const chars = Array.from(target);
  let revealed = 0;
  let result = '';
  for (const ch of chars) {
    if (ch === ' ' || ch === '-' || ch === "'") {
      if (revealed < hintCount) {
        result += ch;
      } else {
        break;
      }
    } else if (revealed < hintCount) {
      result += ch;
      revealed += 1;
    } else {
      break;
    }
  }
  return result;
}

const EAR_SPEED_OPTIONS: readonly EarPlaySpeed[] = [0.8, 1.0, 1.2];

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ')
    .replace(/\$([^$]+)\$/g, ' $1 ')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1 除以 $2')
    .replace(/\\lim/g, '极限')
    .replace(/\\int/g, '积分')
    .replace(/\\sum/g, '求和')
    .replace(/\\to/g, '趋近于')
    .replace(/\\infty/g, '无穷大')
    .replace(/\\neq/g, '不等于')
    .replace(/\\le/g, '小于等于')
    .replace(/\\ge/g, '大于等于')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[{}^_\\|`*#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface DeckMeta {
  id: FlashcardDeckKind;
  label: string;
  shortLabel: string;
  courseId: string;
  description: string;
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'bold' | 'duotone' | 'fill' }>;
}

const DECK_LIST: DeckMeta[] = [
  {
    id: 'english_vocab',
    label: '英语一高频词',
    shortLabel: '英语一',
    courseId: 'course-eng1',
    description: '真题高频核心词群 · 熟词僻义 · 词根词缀',
    icon: Translate,
  },
  {
    id: 'math_formula',
    label: '数学二必背公式',
    shortLabel: '数学二',
    courseId: 'course-math2',
    description: '高数与线代核心定理 · 适用条件 · 考场避坑',
    icon: FunctionIcon,
  },
  {
    id: 'bio_term',
    label: '南大生物名词',
    shortLabel: '南大生物',
    courseId: 'course-nju-bio',
    description: '生化/分子/细胞高频名词解释 · 实验核心原理',
    icon: Dna,
  },
  {
    id: 'custom',
    label: '自定义闪卡',
    shortLabel: '自定义',
    courseId: 'course-math2',
    description: '个人错题卡片、自建公式与专有名词沉淀',
    icon: Sparkle,
  },
];

const DECK_META_MAP: Record<FlashcardDeckKind, DeckMeta> = {
  english_vocab: DECK_LIST[0],
  math_formula: DECK_LIST[1],
  bio_term: DECK_LIST[2],
  custom: DECK_LIST[3],
};

const GOAL_PRESETS = [20, 30, 50, 80] as const;
const INITIAL_VISIBLE_LIMIT = 40;

interface StateBadgeMeta {
  label: string;
  className: string;
}

function getFSRSStateMeta(state: FSRSCardState, deck: FlashcardDeckKind): StateBadgeMeta {
  switch (state) {
    case 'new':
      return {
        label: deck === 'english_vocab' ? '新词' : '新卡',
        className:
          'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] border-[var(--qh-border)]',
      };
    case 'learning':
      return {
        label: '学习中',
        className:
          'bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border-[var(--qh-warning-border)]',
      };
    case 'relearning':
      return {
        label: '重学中',
        className:
          'bg-[var(--qh-danger-bg)] text-[var(--qh-danger)] border-[var(--qh-danger-border)]',
      };
    case 'review':
    default:
      return {
        label: '复习中',
        className:
          'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border-[var(--qh-accent-border)]',
      };
  }
}

function parseMathPrompt(front: string): { chapter?: string; title: string; isPrompt: boolean } {
  const match = front.match(/^【([^】]+)】(?:请完整默写并说出适用条件[：:]\s*)?(.*)$/);
  if (match) {
    return {
      chapter: match[1].trim(),
      title: match[2].trim() || front,
      isPrompt: front.includes('请完整默写'),
    };
  }
  return { title: front, isPrompt: false };
}

function splitMathBack(back: string): { core: string; pitfall?: string } {
  const marker = '\n易错警示：';
  const idx = back.indexOf(marker);
  if (idx === -1) return { core: back };
  return {
    core: back.slice(0, idx).trim(),
    pitfall: back.slice(idx + marker.length).trim(),
  };
}

function formatCompactTitle(card: FlashcardItem): string {
  if (card.deck === 'math_formula') {
    return parseMathPrompt(card.front).title;
  }
  return card.front;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

interface CustomCardFormState {
  deck: FlashcardDeckKind;
  front: string;
  phonetic: string;
  pos: string;
  latex: string;
  back: string;
  secondaryMeaning: string;
  mnemonic: string;
  example: string;
  exampleZh: string;
}

const EMPTY_FORM: CustomCardFormState = {
  deck: 'custom',
  front: '',
  phonetic: '',
  pos: '',
  latex: '',
  back: '',
  secondaryMeaning: '',
  mnemonic: '',
  example: '',
  exampleZh: '',
};

export const FlashcardView: React.FC<FlashcardViewProps> = ({ initialDeck = 'english_vocab' }) => {
  const {
    state,
    todayKey,
    setActiveRoute,
    dueFlashcardsByDeck,
    reviewFlashcardCard,
    addCustomFlashcard,
    setDailyVocabGoal,
    commandPaletteOpen,
    focusStudioOpen,
    downloadModalOpen,
    examLock,
    installedArsenalPacks,
    pushToast,
  } = useStudyStore();

  const [activeDeck, setActiveDeck] = useState<FlashcardDeckKind>(initialDeck);
  const [studyMode, setStudyMode] = useState<FlashcardStudyMode>('flip');
  const [isFlipped, setIsFlipped] = useState(false);
  const [accent, setAccent] = useState<SpeechAccent>('en-GB');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showFormulaOnFront, setShowFormulaOnFront] = useState(false);

  // Spelling Dictation Mode (拼写默写模式)
  const [spellingInput, setSpellingInput] = useState('');
  const [spellingHintCount, setSpellingHintCount] = useState(0);
  const [spellingResult, setSpellingResult] = useState<SpellingCheckResult | null>(null);
  const [spellingAutoSpeak, setSpellingAutoSpeak] = useState(false);

  // Ear-Training Auto-Listening Mode (磨耳朵自动连播听背模式)
  const [earModeActive, setEarModeActive] = useState(false);
  const [earPaused, setEarPaused] = useState(false);
  const [earSpeed, setEarSpeed] = useState<EarPlaySpeed>(1.0);
  const [earLoop, setEarLoop] = useState(true);
  const [earPhaseLabel, setEarPhaseLabel] = useState('');
  const [earProgressText, setEarProgressText] = useState('');

  // Per-deck session state
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [sessionDone, setSessionDone] = useState(0);
  const [restoredDone, setRestoredDone] = useState(0);
  const [sessionGoodCount, setSessionGoodCount] = useState(0);
  const [sessionMode, setSessionMode] = useState<'due' | 'practice'>('due');
  const [requeuedIds, setRequeuedIds] = useState<Set<string>>(() => new Set());
  const [pinnedCardId, setPinnedCardId] = useState<string | null>(null);
  const [lastRatedHint, setLastRatedHint] = useState<string | null>(null);

  // Right-column Deck Explorer state
  const [searchQuery, setSearchQuery] = useState('');
  const [explorerFilter, setExplorerFilter] = useState<ExplorerFilter>('all');
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_LIMIT);

  // Custom flashcard creation, Arsenal, Cloze Recitation & Anki/Vocab import modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [arsenalModalOpen, setArsenalModalOpen] = useState(false);
  const [clozeModalOpen, setClozeModalOpen] = useState(false);
  const [formState, setFormState] = useState<CustomCardFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const hintTimerRef = useRef<number | null>(null);
  const initializedDeckRef = useRef<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pendingImportSyncDeckRef = useRef<FlashcardDeckKind | null>(null);
  const spellingInputRef = useRef<HTMLInputElement | null>(null);
  const earRunIdRef = useRef(0);
  const earTimersRef = useRef<Set<number>>(new Set());
  const earPausedRef = useRef(false);
  const earSpeedRef = useRef<EarPlaySpeed>(1.0);
  const earLoopRef = useRef(true);
  const earAccentRef = useRef<SpeechAccent>('en-GB');
  const earResumeWaitersRef = useRef<Array<() => void>>([]);

  earPausedRef.current = earPaused;
  earSpeedRef.current = earSpeed;
  earLoopRef.current = earLoop;
  earAccentRef.current = accent;

  const speechSupported = useMemo(
    () =>
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined',
    []
  );

  // Fast card map for O(1) lookup
  const cardById = useMemo(() => {
    const map = new Map<string, FlashcardItem>();
    for (const c of state.flashcards) {
      map.set(c.id, c);
    }
    return map;
  }, [state.flashcards]);

  // Cards grouped by deck
  const cardsByDeck = useMemo<Record<FlashcardDeckKind, FlashcardItem[]>>(() => {
    const grouped: Record<FlashcardDeckKind, FlashcardItem[]> = {
      english_vocab: [],
      math_formula: [],
      bio_term: [],
      custom: [],
    };
    for (const card of state.flashcards) {
      if (grouped[card.deck]) {
        grouped[card.deck].push(card);
      } else {
        grouped.custom.push(card);
      }
    }
    return grouped;
  }, [state.flashcards]);

  const activeDeckCards = cardsByDeck[activeDeck];
  const activeDeckDueCards = dueFlashcardsByDeck[activeDeck];

  // Stop speech when unmounting or switching cards
  const stopSpeaking = useCallback(() => {
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech synthesis cancel exceptions
      }
    }
    setIsSpeaking(false);
  }, [speechSupported]);

  // Stop Ear-Training Auto-Listening Mode cleanly (zero leaked timers or speech)
  const stopEarMode = useCallback(() => {
    earRunIdRef.current += 1;
    earTimersRef.current.forEach((timerId) => {
      window.clearTimeout(timerId);
    });
    earTimersRef.current.clear();

    const waiters = earResumeWaitersRef.current.splice(0);
    waiters.forEach((resolve) => resolve());

    stopSpeaking();
    setEarModeActive(false);
    setEarPaused(false);
    setEarPhaseLabel('');
    setEarProgressText('');
  }, [stopSpeaking]);

  useEffect(() => {
    return () => {
      stopEarMode();
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    };
  }, [stopEarMode]);

  // Preserve the live order between ratings, but rebuild when the local day changes.
  useEffect(() => {
    const key = `${todayKey}:${activeDeck}`;
    if (initializedDeckRef.current === key) return;
    initializedDeckRef.current = key;

    stopEarMode();
    const init = buildFlashcardRound(activeDeckCards, activeDeckDueCards, todayKey);
    setQueueIds(init.ids);
    setSessionTotal(init.done + init.ids.length);
    setSessionDone(init.done);
    setRestoredDone(init.done);
    setSessionGoodCount(0);
    setSessionMode('due');
    setRequeuedIds(new Set(init.retryIds));
    setPinnedCardId(null);
    setIsFlipped(false);
    setSpellingInput('');
    setSpellingHintCount(0);
    setSpellingResult(null);
    setSearchQuery('');
    setExplorerFilter('all');
    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
    setLastRatedHint(null);
  }, [activeDeck, activeDeckCards, activeDeckDueCards, todayKey, stopEarMode]);

  // Sync newly imported flashcards into the active queue when import completes
  useEffect(() => {
    const syncDeck = pendingImportSyncDeckRef.current;
    if (!syncDeck || syncDeck !== activeDeck) return;
    pendingImportSyncDeckRef.current = null;
    const dueIds = dueFlashcardsByDeck[syncDeck].map((c) => c.id);
    if (dueIds.length === 0) return;
    setQueueIds((prev) => {
      const existingSet = new Set(prev);
      const fresh = dueIds.filter((id) => !existingSet.has(id));
      if (fresh.length === 0) return prev;
      const merged = [...fresh.slice(0, ROUND_SIZE), ...prev];
      setSessionTotal(merged.length + sessionDone);
      return merged;
    });
    setPinnedCardId(null);
    setIsFlipped(false);
    setSpellingInput('');
    setSpellingHintCount(0);
    setSpellingResult(null);
  }, [activeDeck, dueFlashcardsByDeck, sessionDone, state.flashcards.length]);

  // Keep queue ids valid if cards are ever deleted/reset
  const validQueueIds = useMemo(
    () => queueIds.filter((id) => cardById.has(id)),
    [queueIds, cardById]
  );

  // Resolve current displayed card
  const currentCard: FlashcardItem | null = useMemo(() => {
    if (pinnedCardId) {
      const pinned = cardById.get(pinnedCardId);
      if (pinned && pinned.deck === activeDeck) return pinned;
    }
    if (validQueueIds.length > 0) {
      return cardById.get(validQueueIds[0]) ?? null;
    }
    return null;
  }, [pinnedCardId, validQueueIds, cardById, activeDeck]);

  const isPinnedOutsideQueue = Boolean(
    pinnedCardId && currentCard && currentCard.id === pinnedCardId && validQueueIds[0] !== pinnedCardId
  );

  const isRequeuedCurrent = Boolean(currentCard && requeuedIds.has(currentCard.id));

  // Predict FSRS intervals for the active card
  const predictedIntervals = useMemo(() => {
    if (!currentCard) return null;
    return previewFlashcardIntervals(currentCard.fsrs);
  }, [currentCard]);

  // Speech Synthesis helper
  const speakText = useCallback(
    (text: string, customAccent?: SpeechAccent | 'zh-CN') => {
      const cleaned = text.trim();
      if (!cleaned) return;
      if (!speechSupported) {
        pushToast({
          kind: 'warning',
          title: '当前环境不支持浏览器语音朗读',
          detail: '请使用 Chrome / Edge / Electron 桌面版以启用 Web Speech 真人发音。',
        });
        return;
      }

      if (earModeActive) {
        stopEarMode();
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleaned);
        const targetLang = customAccent ?? accent;
        utterance.lang = targetLang;
        utterance.rate = targetLang === 'zh-CN' ? 1.0 : cleaned.includes(' ') ? 0.96 : 0.9;
        utterance.pitch = 1.0;

        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const exactVoice =
            voices.find(
              (v) => v.lang.toLowerCase() === targetLang.toLowerCase() && v.localService
            ) ??
            voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ??
            voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()));
          if (exactVoice) {
            utterance.voice = exactVoice;
          }
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        pushToast({
          kind: 'warning',
          title: '语音朗读启动失败',
          detail: '系统语音引擎暂时不可用，请稍后重试。',
        });
      }
    },
    [accent, earModeActive, pushToast, speechSupported, stopEarMode]
  );

  // Transient subtle rating feedback chip
  const flashFeedback = useCallback((message: string) => {
    setLastRatedHint(message);
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = window.setTimeout(() => {
      setLastRatedHint(null);
    }, 2400);
  }, []);

  // Ear-Training Async Speech & Leak-Free Wait Helpers
  const waitIfEarPaused = useCallback((runId: number): Promise<boolean> => {
    if (earRunIdRef.current !== runId) return Promise.resolve(false);
    if (!earPausedRef.current) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      earResumeWaitersRef.current.push(() => {
        resolve(earRunIdRef.current === runId);
      });
    });
  }, []);

  const waitEarDuration = useCallback(
    async (runId: number, totalMs: number): Promise<boolean> => {
      let remaining = totalMs;
      while (remaining > 0) {
        const alive = await waitIfEarPaused(runId);
        if (!alive || earRunIdRef.current !== runId) return false;
        const slice = Math.min(200, remaining);
        await new Promise<void>((resolve) => {
          const timerId = window.setTimeout(() => {
            earTimersRef.current.delete(timerId);
            resolve();
          }, slice);
          earTimersRef.current.add(timerId);
        });
        if (earRunIdRef.current !== runId) return false;
        if (!earPausedRef.current) {
          remaining -= slice;
        }
      }
      return earRunIdRef.current === runId;
    },
    [waitIfEarPaused]
  );

  const speakEarUtterance = useCallback(
    async (
      runId: number,
      rawText: string,
      targetLang: 'en-GB' | 'en-US' | 'zh-CN'
    ): Promise<boolean> => {
      const cleaned = cleanTextForSpeech(rawText);
      if (!cleaned) return earRunIdRef.current === runId;

      const aliveBefore = await waitIfEarPaused(runId);
      if (!aliveBefore || earRunIdRef.current !== runId) return false;
      if (!speechSupported) return false;

      return new Promise<boolean>((resolve) => {
        let settled = false;
        let fallbackTimer: number | null = null;

        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          if (fallbackTimer !== null) {
            window.clearTimeout(fallbackTimer);
            earTimersRef.current.delete(fallbackTimer);
          }
          setIsSpeaking(false);
          resolve(ok && earRunIdRef.current === runId);
        };

        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(cleaned);
          utterance.lang = targetLang;
          utterance.rate = earSpeedRef.current;
          utterance.pitch = 1.0;

          const voices = window.speechSynthesis.getVoices();
          if (voices.length > 0) {
            const lowerTarget = targetLang.toLowerCase();
            const langPrefix = lowerTarget.slice(0, 2);
            const matchedVoice =
              voices.find(
                (v) => v.lang.toLowerCase() === lowerTarget && v.localService
              ) ??
              voices.find((v) => v.lang.toLowerCase() === lowerTarget) ??
              voices.find(
                (v) =>
                  v.lang.toLowerCase().startsWith(langPrefix) && v.localService
              ) ??
              voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
            if (matchedVoice) {
              utterance.voice = matchedVoice;
            }
          }

          utterance.onstart = () => {
            if (earRunIdRef.current === runId) {
              setIsSpeaking(true);
            }
          };
          utterance.onend = () => finish(true);
          utterance.onerror = () => finish(true);

          const maxWaitMs = Math.max(
            4500,
            Math.min(26000, Math.round((cleaned.length * 420) / earSpeedRef.current))
          );
          fallbackTimer = window.setTimeout(() => {
            finish(true);
          }, maxWaitMs);
          earTimersRef.current.add(fallbackTimer);

          setIsSpeaking(true);
          window.speechSynthesis.speak(utterance);
        } catch {
          finish(false);
        }
      });
    },
    [speechSupported, waitIfEarPaused]
  );

  const toggleEarPause = useCallback(() => {
    if (!earModeActive) return;
    if (earPausedRef.current) {
      earPausedRef.current = false;
      setEarPaused(false);
      const waiters = earResumeWaitersRef.current.splice(0);
      waiters.forEach((resolve) => resolve());
    } else {
      earPausedRef.current = true;
      setEarPaused(true);
      stopSpeaking();
    }
  }, [earModeActive, stopSpeaking]);

  const startEarMode = useCallback(() => {
    if (!speechSupported) {
      pushToast({
        kind: 'warning',
        title: '当前环境不支持语音合成',
        detail: '请在 Chrome / Edge / Electron 桌面版中使用磨耳朵自动连播模式。',
      });
      return;
    }

    // Build playlist from current visible queue, or fallback to full active deck
    let playlistIds: string[] = [];
    if (validQueueIds.length > 0) {
      playlistIds = [...validQueueIds];
      if (pinnedCardId && cardById.has(pinnedCardId) && !playlistIds.includes(pinnedCardId)) {
        playlistIds.unshift(pinnedCardId);
      }
    } else if (activeDeckCards.length > 0) {
      playlistIds = activeDeckCards.map((c) => c.id);
      setQueueIds(playlistIds);
      setSessionTotal(playlistIds.length);
      setSessionDone(0);
      setRestoredDone(0);
      setSessionGoodCount(0);
      setSessionMode('practice');
    }

    if (playlistIds.length === 0) {
      pushToast({
        kind: 'info',
        title: '当前卡组暂无可连播闪卡',
        detail: '请切换到含词卡的卡组，或先新建自定义闪卡。',
      });
      return;
    }

    // Cancel any existing playback cleanly
    stopEarMode();
    setStudyMode('flip');
    setSpellingInput('');
    setSpellingHintCount(0);
    setSpellingResult(null);
    const runId = earRunIdRef.current + 1;
    earRunIdRef.current = runId;
    earPausedRef.current = false;
    setEarModeActive(true);
    setEarPaused(false);
    setPinnedCardId(null);

    void (async () => {
      let cursor = 0;

      while (earRunIdRef.current === runId) {
        const cardId = playlistIds[cursor];
        const card = cardById.get(cardId);
        if (!card) {
          cursor += 1;
          if (cursor >= playlistIds.length) {
            if (earLoopRef.current) {
              cursor = 0;
              continue;
            }
            break;
          }
          continue;
        }

        // Bring this card to the front of the stage cleanly
        setPinnedCardId(null);
        setQueueIds([
          ...playlistIds.slice(cursor),
          ...playlistIds.slice(0, cursor),
        ]);
        setIsFlipped(false);
        setEarProgressText(`第 ${cursor + 1} / ${playlistIds.length} 张`);

        // Tiny render settle before speaking
        if (!(await waitEarDuration(runId, 220))) break;

        if (card.deck === 'english_vocab') {
          setEarPhaseLabel('英文领读 (1/2)');
          if (!(await speakEarUtterance(runId, card.front, earAccentRef.current))) {
            break;
          }
          if (!(await waitEarDuration(runId, 380))) break;

          setEarPhaseLabel('英文复读 (2/2)');
          if (!(await speakEarUtterance(runId, card.front, earAccentRef.current))) {
            break;
          }

          setEarPhaseLabel('脑中检索释义 (1.6s)…');
          if (!(await waitEarDuration(runId, 1600))) break;

          setIsFlipped(true);
          if (!(await waitEarDuration(runId, 260))) break;

          const zhMeaning = card.secondaryMeaning
            ? `${card.back}。熟词僻义：${card.secondaryMeaning}`
            : card.back;
          setEarPhaseLabel('中文释义 & 熟词僻义');
          if (!(await speakEarUtterance(runId, zhMeaning, 'zh-CN'))) {
            break;
          }

          setEarPhaseLabel('记忆沉淀，准备切下一张…');
          if (!(await waitEarDuration(runId, 1800))) break;
        } else if (card.deck === 'bio_term') {
          setEarPhaseLabel('朗读生物学术语');
          if (!(await speakEarUtterance(runId, card.front, 'zh-CN'))) break;

          setEarPhaseLabel('脑中回忆定义 (1.6s)…');
          if (!(await waitEarDuration(runId, 1600))) break;

          setIsFlipped(true);
          if (!(await waitEarDuration(runId, 260))) break;

          setEarPhaseLabel('朗读核心定义与原理');
          if (!(await speakEarUtterance(runId, card.back, 'zh-CN'))) break;

          setEarPhaseLabel('记忆沉淀，准备切下一张…');
          if (!(await waitEarDuration(runId, 1800))) break;
        } else {
          // math_formula & custom decks
          const frontSpeech =
            card.deck === 'math_formula'
              ? parseMathPrompt(card.front).title
              : card.front;
          const isPureEnglishFront = /^[A-Za-z0-9\s,'"-]+$/.test(
            frontSpeech.trim()
          );

          setEarPhaseLabel(
            card.deck === 'math_formula' ? '朗读公式定理名称' : '朗读闪卡正面'
          );
          if (
            !(await speakEarUtterance(
              runId,
              frontSpeech,
              isPureEnglishFront ? earAccentRef.current : 'zh-CN'
            ))
          ) {
            break;
          }

          setEarPhaseLabel('脑中默写条件 (1.6s)…');
          if (!(await waitEarDuration(runId, 1600))) break;

          setIsFlipped(true);
          if (!(await waitEarDuration(runId, 260))) break;

          const backSpeech =
            card.deck === 'math_formula'
              ? splitMathBack(card.back).core
              : card.back;
          setEarPhaseLabel('朗读背面核心解析');
          if (!(await speakEarUtterance(runId, backSpeech, 'zh-CN'))) break;

          setEarPhaseLabel('记忆沉淀，准备切下一张…');
          if (!(await waitEarDuration(runId, 1800))) break;
        }

        // Advance to next card
        cursor += 1;
        if (cursor >= playlistIds.length) {
          if (earLoopRef.current) {
            cursor = 0;
          } else {
            break;
          }
        }
      }

      if (earRunIdRef.current === runId) {
        setEarModeActive(false);
        setEarPaused(false);
        setEarPhaseLabel('');
        setEarProgressText('');
        setIsSpeaking(false);
        flashFeedback('磨耳朵自动连播已完成本轮听背');
      }
    })();
  }, [
    activeDeckCards,
    cardById,
    flashFeedback,
    pinnedCardId,
    pushToast,
    speakEarUtterance,
    speechSupported,
    stopEarMode,
    validQueueIds,
    waitEarDuration,
  ]);

  // Handle FSRS 1-4 rating
  const handleRate = useCallback(
    (rating: FSRSRating) => {
      if (!currentCard) return;
      if (earModeActive) {
        stopEarMode();
      } else {
        stopSpeaking();
      }

      const updated = reviewFlashcardCard(currentCard.id, rating);
      const nextPreview = predictedIntervals?.[rating] ?? '已更新';

      setIsFlipped(false);
      setSpellingInput('');
      setSpellingHintCount(0);
      setSpellingResult(null);

      if (isPinnedOutsideQueue) {
        setPinnedCardId(null);
        flashFeedback(
          rating === 1
            ? `已记录「忘记重来」· 下次间隔 ${nextPreview}`
            : `速查评分已同步 FSRS · 下次复习 ${nextPreview}`
        );
        return;
      }

      if (rating === 1) {
        // Re-queue forgotten card within current round for active reinforcement
        setRequeuedIds((prev) => {
          const next = new Set(prev);
          next.add(currentCard.id);
          return next;
        });
        setQueueIds((prev) => {
          const remaining = prev.filter((id) => id !== currentCard.id);
          if (remaining.length === 0) {
            return [currentCard.id];
          }
          const insertPos = Math.min(3, remaining.length);
          const next = [...remaining];
          next.splice(insertPos, 0, currentCard.id);
          return next;
        });
        flashFeedback('已标为「忘记重来」· 将在本轮稍后再次抽测');
      } else {
        setSessionDone((prev) => prev + 1);
        if (rating >= 3) {
          setSessionGoodCount((prev) => prev + 1);
        }
        setRequeuedIds((prev) => {
          if (!prev.has(currentCard.id)) return prev;
          const next = new Set(prev);
          next.delete(currentCard.id);
          return next;
        });
        setQueueIds((prev) => prev.filter((id) => id !== currentCard.id));
        const labelMap: Record<2 | 3 | 4, string> = {
          2: '模糊困难',
          3: '记得良好',
          4: '秒答简单',
        };
        flashFeedback(
          `已评「${labelMap[rating]}」· 下次复习 ${nextPreview}${updated ? `（稳定度 ${updated.fsrs.stability}d）` : ''}`
        );
      }
    },
    [currentCard, earModeActive, flashFeedback, isPinnedOutsideQueue, predictedIntervals, reviewFlashcardCard, stopEarMode, stopSpeaking]
  );

  // Jump straight to any card from Explorer
  const handleSelectCard = useCallback(
    (card: FlashcardItem) => {
      if (earModeActive) {
        stopEarMode();
      } else {
        stopSpeaking();
      }
      setIsFlipped(false);
      setSpellingInput('');
      setSpellingHintCount(0);
      setSpellingResult(null);
      if (validQueueIds.includes(card.id)) {
        setPinnedCardId(null);
        setQueueIds((prev) => [card.id, ...prev.filter((id) => id !== card.id)]);
      } else {
        setPinnedCardId(card.id);
      }
    },
    [earModeActive, stopEarMode, stopSpeaking, validQueueIds]
  );

  // Cycle current queue forward/backward without rating (peek mode)
  const handleStepQueue = useCallback(
    (direction: 'prev' | 'next') => {
      if (earModeActive) {
        stopEarMode();
      } else {
        stopSpeaking();
      }
      setIsFlipped(false);
      setSpellingInput('');
      setSpellingHintCount(0);
      setSpellingResult(null);
      if (isPinnedOutsideQueue) {
        setPinnedCardId(null);
        return;
      }
      if (validQueueIds.length <= 1) return;
      setQueueIds((prev) => {
        const clean = prev.filter((id) => cardById.has(id));
        if (clean.length <= 1) return clean;
        if (direction === 'next') {
          return [...clean.slice(1), clean[0]];
        }
        return [clean[clean.length - 1], ...clean.slice(0, -1)];
      });
    },
    [cardById, earModeActive, isPinnedOutsideQueue, stopEarMode, stopSpeaking, validQueueIds.length]
  );

  // Continue practicing 15 more new/due cards OR enter free review mode
  const handleLoadExtraPractice = useCallback(() => {
    if (earModeActive) {
      stopEarMode();
    } else {
      stopSpeaking();
    }
    const now = new Date();
    const remainingDue = dueFlashcardsByDeck[activeDeck];
    let nextBatch: FlashcardItem[];
    let nextMode: 'due' | 'practice' = 'due';

    if (remainingDue.length > 0) {
      nextBatch = remainingDue.slice(0, ROUND_SIZE);
      nextMode = 'due';
    } else {
      // All due cards completed: pick 15 cards ordered by lowest FSRS retrievability
      nextBatch = [...activeDeckCards]
        .sort((a, b) => calculateRetrievability(a.fsrs, now) - calculateRetrievability(b.fsrs, now))
        .slice(0, ROUND_SIZE);
      nextMode = 'practice';
    }

    const ids = nextBatch.map((c) => c.id);
    setQueueIds(ids);
    setSessionTotal(ids.length);
    setSessionDone(0);
    setRestoredDone(0);
    setSessionGoodCount(0);
    setSessionMode(nextMode);
    setRequeuedIds(new Set());
    setPinnedCardId(null);
    setIsFlipped(false);
    setSpellingInput('');
    setSpellingHintCount(0);
    setSpellingResult(null);

    if (ids.length > 0) {
      flashFeedback(
        nextMode === 'due'
          ? `已装载 ${ids.length} 张新卡 / 待复习卡，继续冲刺`
          : `已开启巩固复习模式 · 优先抽取遗忘风险最高的 ${ids.length} 张卡`
      );
    }
  }, [activeDeck, activeDeckCards, dueFlashcardsByDeck, earModeActive, flashFeedback, stopEarMode, stopSpeaking]);

  const speakCurrentCard = useCallback(() => {
    if (!currentCard) return;
    if (currentCard.deck === 'english_vocab') {
      speakText(currentCard.front, accent);
      return;
    }
    if (currentCard.deck === 'bio_term') {
      const raw = isFlipped ? currentCard.back : currentCard.front;
      speakText(cleanTextForSpeech(raw), 'zh-CN');
      return;
    }
    if (currentCard.deck === 'math_formula') {
      const promptTitle = parseMathPrompt(currentCard.front).title;
      speakText(cleanTextForSpeech(promptTitle), 'zh-CN');
      return;
    }
    const cleanedFront = cleanTextForSpeech(currentCard.front);
    const isPureEnglish = /^[A-Za-z0-9\s,'"-]+$/.test(cleanedFront);
    speakText(cleanedFront, isPureEnglish ? accent : 'zh-CN');
  }, [accent, currentCard, isFlipped, speakText]);

  const currentSpellingInfo = useMemo<SpellingTargetInfo | null>(() => {
    if (!currentCard) return null;
    return getSpellingTargetInfo(currentCard);
  }, [currentCard]);

  // Reset spelling state and focus input when switching card or entering spelling mode
  useEffect(() => {
    setSpellingInput('');
    setSpellingHintCount(0);
    setSpellingResult(null);
  }, [currentCard?.id, studyMode]);

  useEffect(() => {
    if (
      studyMode === 'spelling' &&
      currentCard &&
      !spellingResult &&
      !createModalOpen &&
      !importModalOpen &&
      !arsenalModalOpen &&
      !clozeModalOpen
    ) {
      const id = window.setTimeout(() => {
        spellingInputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [arsenalModalOpen, clozeModalOpen, createModalOpen, currentCard, importModalOpen, spellingResult, studyMode]);

  // Optional auto-pronounce on card change in Spelling Dictation mode
  useEffect(() => {
    if (
      studyMode !== 'spelling' ||
      !spellingAutoSpeak ||
      !currentCard ||
      !speechSupported ||
      createModalOpen ||
      importModalOpen ||
      arsenalModalOpen ||
      clozeModalOpen
    ) {
      return;
    }
    const targetInfo = getSpellingTargetInfo(currentCard);
    if (targetInfo.isEnglishLike) {
      speakText(targetInfo.target, accent);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCard?.id, studyMode, spellingAutoSpeak]);

  const handleSwitchStudyMode = useCallback(
    (nextMode: FlashcardStudyMode) => {
      if (nextMode === studyMode) return;
      if (nextMode === 'spelling' && earModeActive) {
        stopEarMode();
      }
      setIsFlipped(false);
      setSpellingInput('');
      setSpellingHintCount(0);
      setSpellingResult(null);
      setStudyMode(nextMode);
    },
    [earModeActive, stopEarMode, studyMode]
  );

  const handleSpellingHint = useCallback(() => {
    if (!currentSpellingInfo || spellingResult) return;
    const maxUnits = currentSpellingInfo.unitCount;
    if (spellingHintCount >= maxUnits) return;
    const nextCount = spellingHintCount + 1;
    setSpellingHintCount(nextCount);

    const prevPrefix = getRevealedPrefixText(currentSpellingInfo.target, spellingHintCount);
    const nextPrefix = getRevealedPrefixText(currentSpellingInfo.target, nextCount);
    setSpellingInput((prev) => {
      const trimmed = prev.trim();
      if (
        trimmed.length === 0 ||
        normalizeSpellingCompare(trimmed) === normalizeSpellingCompare(prevPrefix) ||
        normalizeSpellingCompare(nextPrefix).startsWith(normalizeSpellingCompare(trimmed))
      ) {
        return nextPrefix;
      }
      return prev;
    });
    spellingInputRef.current?.focus();
  }, [currentSpellingInfo, spellingHintCount, spellingResult]);

  const handleSubmitSpelling = useCallback(
    (e?: React.FormEvent, forceReveal = false) => {
      e?.preventDefault();
      if (!currentSpellingInfo || spellingResult) return;
      const attempt = forceReveal ? spellingInput : spellingInput;
      const checked = computeSpellingDiff(attempt, currentSpellingInfo);
      setSpellingResult(checked);
      spellingInputRef.current?.blur();
    },
    [currentSpellingInfo, spellingInput, spellingResult]
  );

  const handleRetrySpelling = useCallback(() => {
    setSpellingResult(null);
    setSpellingInput('');
    setSpellingHintCount(0);
    window.setTimeout(() => {
      spellingInputRef.current?.focus();
    }, 30);
  }, []);

  const handleAfterVocabImport = useCallback(
    (result: { added: number; skipped: number; deck: FlashcardDeckKind }) => {
      if (result.added <= 0) return;
      pendingImportSyncDeckRef.current = result.deck;
      if (result.deck !== activeDeck) {
        initializedDeckRef.current = null;
        setActiveDeck(result.deck);
      }
      flashFeedback(
        `已批量导入 ${result.added} 张新闪卡至「${DECK_META_MAP[result.deck].label}」${
          result.skipped > 0 ? `（跳过重复 ${result.skipped} 张）` : ''
        }`
      );
    },
    [activeDeck, flashFeedback]
  );

  // Global keyboard shortcuts (Space flip, 1-4 / A-S-D-F rate, R speak, ArrowLeft/ArrowRight navigate)
  useEffect(() => {
    const RATING_KEY_MAP: Record<string, FSRSRating> = {
      '1': 1,
      '2': 2,
      '3': 3,
      '4': 4,
      a: 1,
      s: 2,
      d: 3,
      f: 4,
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (createModalOpen || importModalOpen || arsenalModalOpen || clozeModalOpen) {
        if (event.key === 'Escape') {
          setCreateModalOpen(false);
          setImportModalOpen(false);
          setArsenalModalOpen(false);
          setClozeModalOpen(false);
        }
        return;
      }

      // Strictly ignore when any modal, palette, onboarding wizard, or lock overlay is open
      if (
        commandPaletteOpen ||
        focusStudioOpen ||
        downloadModalOpen ||
        examLock.active ||
        !state.onboardingCompleted
      ) {
        return;
      }
      if (
        typeof document !== 'undefined' &&
        document.querySelector('[role="dialog"][aria-modal="true"]')
      ) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (
        isEditableElement(event.target) ||
        (typeof document !== 'undefined' && isEditableElement(document.activeElement))
      ) {
        return;
      }
      if (!currentCard) return;

      // In Spelling Dictation mode, pause global shortcuts until answer is submitted
      if (studyMode === 'spelling') {
        if (!spellingResult) return;
        const lowerKey = event.key.toLowerCase();
        if (lowerKey === 'r') {
          if (event.repeat) return;
          event.preventDefault();
          speakCurrentCard();
          return;
        }
        const mappedRating = RATING_KEY_MAP[lowerKey];
        if (mappedRating) {
          if (event.repeat) return;
          event.preventDefault();
          handleRate(mappedRating);
          return;
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          handleStepQueue('next');
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          handleStepQueue('prev');
        }
        return;
      }

      if (event.code === 'Space' || event.key === ' ') {
        if (event.repeat) return;
        event.preventDefault();
        setIsFlipped((prev) => !prev);
        return;
      }

      const lowerKey = event.key.toLowerCase();

      if (lowerKey === 'r') {
        if (event.repeat) return;
        event.preventDefault();
        speakCurrentCard();
        return;
      }

      const mappedRating = RATING_KEY_MAP[lowerKey];
      if (isFlipped && mappedRating) {
        if (event.repeat) return;
        event.preventDefault();
        handleRate(mappedRating);
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleStepQueue('next');
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handleStepQueue('prev');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    arsenalModalOpen,
    clozeModalOpen,
    commandPaletteOpen,
    createModalOpen,
    currentCard,
    downloadModalOpen,
    examLock.active,
    focusStudioOpen,
    handleRate,
    handleStepQueue,
    importModalOpen,
    isFlipped,
    speakCurrentCard,
    spellingResult,
    state.onboardingCompleted,
    studyMode,
  ]);

  // Explorer counts & filtered cards
  const explorerStats = useMemo(() => {
    const now = new Date();
    let dueCount = 0;
    let secondaryCount = 0;
    for (const c of activeDeckCards) {
      if (isFlashcardDue(c, now)) dueCount += 1;
      if (c.secondaryMeaning && c.secondaryMeaning.trim().length > 0) secondaryCount += 1;
    }
    return {
      total: activeDeckCards.length,
      dueCount,
      secondaryCount,
    };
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

  // Reset pagination when filter/search changes
  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
  }, [searchQuery, explorerFilter, activeDeck]);

  // Daily goal progress calculations
  const goalPct = useMemo(() => {
    if (state.dailyVocabGoal <= 0) return 0;
    return Math.min(100, Math.round((state.vocabReviewedToday / state.dailyVocabGoal) * 100));
  }, [state.dailyVocabGoal, state.vocabReviewedToday]);

  const isDailyGoalReached = state.vocabReviewedToday >= state.dailyVocabGoal;

  // Next deck suggestion when active deck finishes
  const nextSuggestedDeck = useMemo(() => {
    return DECK_LIST.find(
      (d) => d.id !== activeDeck && dueFlashcardsByDeck[d.id].length > 0
    );
  }, [activeDeck, dueFlashcardsByDeck]);

  // Open create modal pre-selecting appropriate deck
  const openCreateModal = useCallback(() => {
    setFormState({
      ...EMPTY_FORM,
      deck: activeDeck === 'custom' ? 'custom' : activeDeck,
    });
    setFormError(null);
    setCreateModalOpen(true);
  }, [activeDeck]);

  // Submit new custom flashcard
  const handleCreateSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const front = formState.front.trim();
      const back = formState.back.trim();

      if (!front) {
        setFormError('请填写闪卡正面内容（单词、公式名称或生物学术语）。');
        return;
      }
      if (!back) {
        setFormError('请填写闪卡背面核心释义或解析。');
        return;
      }

      const targetDeck = formState.deck;
      const meta = DECK_META_MAP[targetDeck];
      const created = addCustomFlashcard({
        deck: targetDeck,
        courseId: meta.courseId,
        front,
        phonetic: formState.phonetic.trim() || undefined,
        pos: formState.pos.trim() || undefined,
        latex: formState.latex.trim() || undefined,
        back,
        secondaryMeaning: formState.secondaryMeaning.trim() || undefined,
        mnemonic: formState.mnemonic.trim() || undefined,
        example: formState.example.trim() || undefined,
        exampleZh: formState.exampleZh.trim() || undefined,
        frequency: 4,
        tags: [meta.shortLabel, '自建闪卡'],
      });

      setCreateModalOpen(false);
      setFormError(null);
      setFormState(EMPTY_FORM);

      if (targetDeck !== activeDeck) {
        initializedDeckRef.current = `${todayKey}:${targetDeck}`;
        setActiveDeck(targetDeck);
        setQueueIds([created.id]);
        setSessionTotal(1);
        setSessionDone(0);
        setRestoredDone(0);
        setSessionGoodCount(0);
        setSessionMode('due');
        setPinnedCardId(null);
      } else {
        setPinnedCardId(null);
        setQueueIds((prev) => [created.id, ...prev.filter((id) => id !== created.id)]);
        setSessionTotal((prev) => Math.max(prev + 1, 1));
      }
      setIsFlipped(false);
    },
    [activeDeck, addCustomFlashcard, formState, todayKey]
  );

  // Derived stage card details
  const activeDeckMeta = DECK_META_MAP[activeDeck];
  const currentIndexDisplay = useMemo(() => {
    if (!currentCard) return null;
    if (isPinnedOutsideQueue) {
      return '速查直达';
    }
    const total = Math.max(sessionTotal, sessionDone + validQueueIds.length);
    const currentPos = Math.min(total, sessionDone + 1);
    const suffix = sessionMode === 'practice' ? '巩固复习' : '待复习';
    return `${currentPos} / ${total} ${suffix}`;
  }, [currentCard, isPinnedOutsideQueue, sessionDone, sessionMode, sessionTotal, validQueueIds.length]);

  const handleCardSurfaceClick = useCallback(() => {
    if (!currentCard) return;
    // Do not accidentally flip while highlighting text
    const sel = typeof window !== 'undefined' ? window.getSelection()?.toString() : '';
    if (sel && sel.length > 0) return;
    setIsFlipped((prev) => !prev);
  }, [currentCard]);

  // Parsed fields for Math II / Back rendering
  const parsedMathFront = currentCard?.deck === 'math_formula' ? parseMathPrompt(currentCard.front) : null;
  const parsedMathBack = currentCard?.deck === 'math_formula' ? splitMathBack(currentCard.back) : null;

  const shouldRenderSeparateMnemonic = useMemo(() => {
    if (!currentCard?.mnemonic) return false;
    if (currentCard.deck === 'math_formula') {
      const normalizedMnemonic = currentCard.mnemonic.trim();
      if (!normalizedMnemonic) return false;
      if (currentCard.back.includes(normalizedMnemonic)) return false;
    }
    return true;
  }, [currentCard]);

  const dueIds = useMemo(() => new Set(activeDeckDueCards.map((card) => card.id)), [activeDeckDueCards]);
  const remainingDueAfterBatch = activeDeckDueCards.length - validQueueIds.filter((id) => dueIds.has(id)).length;
  const extraCount = Math.min(ROUND_SIZE, activeDeckDueCards.length || activeDeckCards.length);
  const newlyCompleted = sessionDone - restoredDone;

  return (
    <div className="space-y-5">
      {/* =====================================================================
          1. Top Header & Daily Goal Strip
         ===================================================================== */}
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
            {currentCard && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stageRef.current?.scrollIntoView({ block: 'start' });
                    (studyMode === 'spelling' && spellingInputRef.current
                      ? spellingInputRef.current : stageRef.current)?.focus({ preventScroll: true });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--qh-accent-hover)]"
                >
                  <Play size={13} weight="fill" />
                  {sessionDone || requeuedIds.size ? '继续' : '开始'}
                  {studyMode === 'spelling' ? '默写' : activeDeck === 'english_vocab' ? '背词' : '复习'}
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
                    {state.vocabReviewedToday} / {state.dailyVocabGoal}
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
                    const active = state.dailyVocabGoal === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDailyVocabGoal(preset)}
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
              onClick={() => {
                if (earModeActive) stopEarMode();
                setClozeModalOpen(true);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--qh-accent-ink)] shadow-xs transition hover:border-[var(--qh-accent)] hover:bg-[var(--qh-accent-tint)] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
            >
              <Headphones size={15} weight="duotone" />
              <span>沉浸挖空带背</span>
            </button>

            {/* Official Super Content Arsenal Trigger */}
            <button
              type="button"
              data-testid="flashcards-open-arsenal-btn"
              onClick={() => setArsenalModalOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--qh-accent-ink)] shadow-xs transition hover:border-[var(--qh-accent)] hover:bg-[var(--qh-accent-tint)] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
            >
              <Package size={15} weight="duotone" />
              <span>官方超级军火库</span>
              <span className="font-mono-num rounded-full bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
                {installedArsenalPacks.length}/{ARSENAL_PACK_CATALOG.length}
              </span>
            </button>

            {/* Import Anki / Vocab Deck Button */}
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2.5 text-xs font-semibold text-[var(--qh-accent-ink)] shadow-xs transition hover:border-[var(--qh-accent)] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
            >
              <UploadSimple size={15} weight="bold" />
              导入 Anki / 词表
            </button>

            {/* + New Custom Flashcard Button */}
            <button
              type="button"
              onClick={openCreateModal}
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
                onClick={() => setActiveDeck(deck.id)}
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

      {/* =====================================================================
          2. Main 2-Column Study Layout (~64% Left Stage / ~36% Right Explorer)
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,64fr)_minmax(0,36fr)] lg:items-start">
        {/* LEFT COLUMN (~64%): Interactive Flip / Spelling Flashcard Stage */}
        <section className="flex min-w-0 flex-col gap-3.5">
          {/* Study Mode Segmented Switch: 翻卡复习 vs 拼写默写 */}
          <div className="qh-card flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                role="tablist"
                aria-label="闪卡学习模式切换"
                className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={studyMode === 'flip'}
                  onClick={() => handleSwitchStudyMode('flip')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                    studyMode === 'flip'
                      ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                      : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  <Cards size={14} weight={studyMode === 'flip' ? 'fill' : 'duotone'} />
                  <span>翻卡复习</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={studyMode === 'spelling'}
                  onClick={() => handleSwitchStudyMode('spelling')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                    studyMode === 'spelling'
                      ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                      : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  <PencilSimple
                    size={14}
                    weight={studyMode === 'spelling' ? 'fill' : 'duotone'}
                  />
                  <span>拼写默写</span>
                </button>
              </div>
              <span className="text-[11.5px] text-[var(--qh-ink-muted)]">
                {studyMode === 'spelling'
                  ? '看中文释义 + 听音辨词拼写 · 逐字母视觉 Diff 校验并联动 FSRS 推荐评分'
                  : '主动回忆翻面 + 磨耳朵听背双模式 · 键盘 1-4 / A-S-D-F 极速调度'}
              </span>
            </div>

            {studyMode === 'spelling' && speechSupported && (
              <button
                type="button"
                onClick={() => setSpellingAutoSpeak((prev) => !prev)}
                aria-pressed={spellingAutoSpeak}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition ${
                  spellingAutoSpeak
                    ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <SpeakerHigh size={12} weight={spellingAutoSpeak ? 'fill' : 'bold'} />
                <span>切卡自动朗读</span>
              </button>
            )}
          </div>

          {/* 磨耳朵自动连播听背模式 Control Dock */}
          <div className="qh-card flex flex-wrap items-center justify-between gap-2.5 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border transition ${
                  earModeActive
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                    : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                }`}
              >
                <Headphones
                  size={16}
                  weight={earModeActive ? 'fill' : 'duotone'}
                  className={earModeActive && !earPaused ? 'animate-pulse' : ''}
                />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-[var(--qh-ink)]">
                    磨耳朵连播
                  </span>
                  {earModeActive ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${
                        earPaused
                          ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                          : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                      }`}
                    >
                      {!earPaused && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--qh-accent)] qh-pulse-dot" />
                      )}
                      <span>
                        {earPaused ? '已暂停' : earPhaseLabel || '连播中'}
                        {earProgressText ? ` · ${earProgressText}` : ''}
                      </span>
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--qh-ink-muted)]">
                      {activeDeck === 'english_vocab'
                        ? '英文连读 2 遍 → 1.6s 思考 → 自动翻面读中文与熟词僻义'
                        : activeDeck === 'bio_term'
                          ? '术语朗读 → 1.6s 思考 → 自动翻面读南大核心定义'
                          : '正面朗读 → 1.6s 思考 → 自动翻面读背面解析'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Speed Pills (0.8x / 1.0x / 1.2x) */}
              <div
                className="inline-flex items-center gap-0.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-0.5"
                role="group"
                aria-label="磨耳朵连播语速"
              >
                {EAR_SPEED_OPTIONS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setEarSpeed(spd)}
                    className={`font-mono-num rounded-[6px] px-2 py-1 text-[11px] font-semibold transition ${
                      earSpeed === spd
                        ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                        : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    {spd.toFixed(1)}x
                  </button>
                ))}
              </div>

              {/* Loop Toggle */}
              <button
                type="button"
                onClick={() => setEarLoop((prev) => !prev)}
                aria-pressed={earLoop}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border px-2.5 py-1.5 text-[11.5px] font-medium transition ${
                  earLoop
                    ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <Repeat size={13} weight={earLoop ? 'bold' : 'regular'} />
                <span>循环播放</span>
              </button>

              {/* Pause / Resume Button (visible when active) */}
              {earModeActive && (
                <button
                  type="button"
                  onClick={toggleEarPause}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-subtle)]"
                >
                  {earPaused ? (
                    <>
                      <Play size={13} weight="fill" className="text-[var(--qh-accent)]" />
                      <span>继续</span>
                    </>
                  ) : (
                    <>
                      <Pause size={13} weight="fill" className="text-[var(--qh-warn)]" />
                      <span>暂停</span>
                    </>
                  )}
                </button>
              )}

              {/* Primary Start / Stop Toggle Button */}
              <button
                type="button"
                disabled={!speechSupported || activeDeckCards.length === 0}
                onClick={() => {
                  if (earModeActive) {
                    stopEarMode();
                  } else {
                    startEarMode();
                  }
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 py-1.5 text-xs font-semibold shadow-xs transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
                  earModeActive
                    ? 'border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)] hover:opacity-90'
                    : 'bg-[var(--qh-accent)] text-white hover:bg-[var(--qh-accent-hover)]'
                }`}
              >
                {earModeActive ? (
                  <>
                    <Stop size={13} weight="fill" />
                    <span>停止连播</span>
                  </>
                ) : (
                  <>
                    <Play size={13} weight="fill" />
                    <span>开启磨耳朵连播</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {currentCard ? (
            <div
              id="lesson-flashcard"
              ref={stageRef}
              tabIndex={-1}
              className="qh-card flex scroll-mt-3 flex-col overflow-hidden"
            >
              {/* Crisp Card Stage Header */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Deck Pill */}
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--qh-accent-ink)]">
                    <activeDeckMeta.icon size={13} weight="duotone" />
                    {activeDeckMeta.label}
                  </span>

                  {/* FSRS Card State Badge */}
                  {(() => {
                    const st = getFSRSStateMeta(currentCard.fsrs.state, currentCard.deck);
                    return (
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.className}`}
                      >
                        {st.label}
                      </span>
                    );
                  })()}

                  {/* Frequency Stars */}
                  {typeof currentCard.frequency === 'number' && (
                    <span
                      title={`考研考频 ${currentCard.frequency} / 5`}
                      className="inline-flex items-center gap-0.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5"
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          size={11}
                          weight={star <= (currentCard.frequency ?? 0) ? 'fill' : 'regular'}
                          className={
                            star <= (currentCard.frequency ?? 0)
                              ? 'text-[var(--qh-warn)]'
                              : 'text-[var(--qh-border-strong)]'
                          }
                        />
                      ))}
                    </span>
                  )}

                  {isRequeuedCurrent && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-danger)]">
                      <Repeat size={11} weight="bold" />
                      本轮复现
                    </span>
                  )}
                </div>

                {/* Right controls: Index + Speech (English) / Formula Preview (Math) */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Math Formula Front Mode Toggle */}
                  {currentCard.deck === 'math_formula' && currentCard.latex && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowFormulaOnFront((prev) => !prev);
                      }}
                      className={`inline-flex items-center gap-1 rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                        showFormulaOnFront
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                      }`}
                    >
                      {showFormulaOnFront ? <Eye size={13} /> : <EyeSlash size={13} />}
                      {showFormulaOnFront ? '看式辨析' : '默写模式'}
                    </button>
                  )}

                  {/* Web Speech API Pronunciation Controls (English Vocab) */}
                  {currentCard.deck === 'english_vocab' && (
                    <div
                      className="inline-flex items-center gap-1 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setAccent('en-GB')}
                        className={`rounded-[6px] px-2 py-0.5 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                          accent === 'en-GB'
                            ? 'bg-[var(--qh-accent)] text-white'
                            : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                        }`}
                      >
                        英式
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccent('en-US')}
                        className={`rounded-[6px] px-2 py-0.5 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                          accent === 'en-US'
                            ? 'bg-[var(--qh-accent)] text-white'
                            : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                        }`}
                      >
                        美式
                      </button>
                      <button
                        type="button"
                        onClick={() => speakText(currentCard.front)}
                        disabled={!speechSupported}
                        title={
                          speechSupported
                            ? `朗读发音 (${accent}) · 快捷键 R`
                            : '当前浏览器不支持 Web Speech API'
                        }
                        className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-0.5 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                          !speechSupported
                            ? 'cursor-not-allowed text-[var(--qh-ink-muted)] opacity-50'
                            : isSpeaking
                              ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                              : 'text-[var(--qh-accent-ink)] hover:bg-[var(--qh-accent-tint)]'
                        }`}
                      >
                        {speechSupported ? (
                          <SpeakerHigh
                            size={13}
                            weight={isSpeaking ? 'fill' : 'bold'}
                            className={isSpeaking ? 'animate-pulse' : ''}
                          />
                        ) : (
                          <SpeakerSlash size={13} />
                        )}
                        朗读
                      </button>
                    </div>
                  )}

                  {/* Card Progress Index Pill */}
                  <div className="inline-flex items-center gap-1">
                    {isPinnedOutsideQueue ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPinnedCardId(null);
                          setIsFlipped(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)] hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                      >
                        <ArrowCounterClockwise size={11} weight="bold" />
                        返回队列
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleStepQueue('prev')}
                          disabled={validQueueIds.length <= 1}
                          aria-label="上一张卡片"
                          className="rounded-[6px] p-1 text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] disabled:opacity-35 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                        >
                          <CaretLeft size={13} weight="bold" />
                        </button>
                        <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--qh-ink-secondary)]">
                          {currentIndexDisplay}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStepQueue('next')}
                          disabled={validQueueIds.length <= 1}
                          aria-label="跳过到下一张卡片"
                          className="rounded-[6px] p-1 text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] disabled:opacity-35 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                        >
                          <CaretRight size={13} weight="bold" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Stage Body & Footer: 拼写默写模式 vs 翻卡复习模式 */}
              {studyMode === 'spelling' && currentSpellingInfo ? (
                <>
                  {/* ================= SPELLING DICTATION STAGE ================= */}
                  <div className="flex min-h-[395px] flex-col justify-between gap-5 px-6 py-6 sm:px-9 sm:py-7">
                    {/* Meaning, Secondary Meaning, Phonetic & Audio Prompt */}
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                            <PencilSimple size={12} weight="bold" />
                            拼写默写
                          </span>
                          {currentCard.pos && (
                            <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
                              {currentCard.pos}
                            </span>
                          )}
                          {currentCard.phonetic && (
                            <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-xs text-[var(--qh-ink-secondary)]">
                              {currentCard.phonetic}
                            </span>
                          )}
                          <span className="font-mono-num inline-flex items-center rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)]">
                            {currentSpellingInfo.unitCount} {currentSpellingInfo.unitLabel}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={!speechSupported}
                          onClick={() =>
                            speakText(
                              currentSpellingInfo.target,
                              currentSpellingInfo.isEnglishLike ? accent : 'zh-CN'
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <SpeakerHigh
                            size={14}
                            weight={isSpeaking ? 'fill' : 'bold'}
                            className={isSpeaking ? 'animate-pulse' : ''}
                          />
                          <span>听音辨词 · 朗读发音</span>
                        </button>
                      </div>

                      {/* Chinese Meaning Prompt Box */}
                      <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-5 py-4">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--qh-ink-muted)]">
                          {currentCard.deck === 'math_formula'
                            ? '根据适用条件默写公式 / 定理名称'
                            : '请根据中文释义拼写对应词条'}
                        </div>
                        <div className="mt-1.5 select-text text-[18px] font-bold leading-relaxed text-[var(--qh-ink)] sm:text-[20px]">
                          <MathText
                            text={
                              parsedMathBack ? parsedMathBack.core : currentCard.back
                            }
                          />
                        </div>
                        {currentSpellingInfo.hintSubtitle && (
                          <p className="mt-1.5 text-[11.5px] text-[var(--qh-ink-muted)]">
                            {currentSpellingInfo.hintSubtitle}
                          </p>
                        )}
                      </div>

                      {/* Optional Secondary Meaning Callout */}
                      {currentCard.secondaryMeaning && (
                        <div className="relative overflow-hidden rounded-[11px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-4 py-2.5">
                          <span
                            className="absolute inset-y-0 left-0 w-1 bg-[var(--qh-warn)]"
                            aria-hidden="true"
                          />
                          <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--qh-warn)]">
                            <Lightbulb size={13} weight="fill" />
                            <span>熟词僻义 / 高频考点提示</span>
                          </div>
                          <div className="mt-1 text-xs leading-relaxed text-[var(--qh-ink)]">
                            <MathText text={currentCard.secondaryMeaning} />
                          </div>
                        </div>
                      )}
                    </div>

                    {!spellingResult ? (
                      /* ---------- INPUT & PROGRESSIVE HINT PHASE ---------- */
                      <form
                        onSubmit={(e) => handleSubmitSpelling(e, false)}
                        className="space-y-4"
                      >
                        {/* Word-Length Visual Letter Slots */}
                        {Array.from(currentSpellingInfo.target).length <= 36 && (
                          <div
                            aria-label="拼写字数槽位提示"
                            className="flex flex-wrap items-center justify-center gap-1.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-3"
                          >
                            {(() => {
                              let nonSepIndex = 0;
                              return Array.from(currentSpellingInfo.target).map(
                                (ch, idx) => {
                                  if (ch === ' ') {
                                    return (
                                      <span
                                        key={`sp-${idx}`}
                                        className="w-3"
                                        aria-hidden="true"
                                      />
                                    );
                                  }
                                  if (ch === '-' || ch === "'") {
                                    return (
                                      <span
                                        key={`sep-${idx}`}
                                        className="font-mono-num px-0.5 text-sm font-bold text-[var(--qh-ink-muted)]"
                                      >
                                        {ch}
                                      </span>
                                    );
                                  }
                                  const isRevealed = nonSepIndex < spellingHintCount;
                                  nonSepIndex += 1;
                                  return (
                                    <span
                                      key={`slot-${idx}`}
                                      className={`font-mono-num inline-flex h-8 min-w-[26px] items-center justify-center rounded-[7px] border px-1.5 text-sm font-bold transition ${
                                        isRevealed
                                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[#1B7F5C] [[data-theme=dark]_&]:text-[#5AD4A4]'
                                          : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)]'
                                      }`}
                                    >
                                      {isRevealed ? ch : '_'}
                                    </span>
                                  );
                                }
                              );
                            })()}
                          </div>
                        )}

                        {/* Spelling Text Input */}
                        <div className="space-y-2">
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <input
                              ref={spellingInputRef}
                              type="text"
                              autoFocus
                              autoComplete="off"
                              autoCorrect="off"
                              autoCapitalize="off"
                              spellCheck={false}
                              value={spellingInput}
                              onChange={(e) => setSpellingInput(e.target.value)}
                              placeholder={
                                currentSpellingInfo.isEnglishLike
                                  ? `输入 ${currentSpellingInfo.unitCount} 个字母的英文拼写，按 Enter 核对…`
                                  : `输入目标词条（共 ${currentSpellingInfo.unitCount} 个字符），按 Enter 核对…`
                              }
                              aria-label="拼写默写输入框"
                              className="font-mono-num flex-1 rounded-[11px] border-2 border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-4 py-3 text-base font-semibold tracking-wide text-[var(--qh-ink)] placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--qh-ink-muted)] transition focus:border-[var(--qh-accent)] focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[11px] bg-[var(--qh-accent)] px-5 py-3 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.99]"
                            >
                              <Check size={15} weight="bold" />
                              <span>核对拼写</span>
                              <kbd className="font-mono-num rounded-[5px] bg-white/20 px-1.5 py-0.5 text-[10.5px] font-semibold text-white">
                                Enter
                              </kbd>
                            </button>
                          </div>

                          {/* Progressive Hint & Direct Reveal Controls */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={
                                  spellingHintCount >= currentSpellingInfo.unitCount
                                }
                                onClick={handleSpellingHint}
                                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] hover:text-[var(--qh-accent-ink)] disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <Lightbulb size={13} weight="duotone" className="text-[var(--qh-warn)]" />
                                <span>提示下一个字母</span>
                                <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                                  ({spellingHintCount}/{currentSpellingInfo.unitCount})
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSubmitSpelling(undefined, true)}
                                className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                              >
                                <Eye size={13} />
                                <span>不会，直接看答案</span>
                              </button>
                            </div>

                            <span className="text-[11px] text-[var(--qh-ink-muted)]">
                              输入期间全局快捷键已自动暂停，防误触
                            </span>
                          </div>
                        </div>
                      </form>
                    ) : (
                      /* ---------- CHARACTER-BY-CHARACTER DIFF & RECOMMENDATION PHASE ---------- */
                      <div className="space-y-4">
                        {/* Diff Result Card */}
                        <div
                          className={`rounded-[12px] border p-4 ${
                            spellingResult.isExactMatch
                              ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]'
                              : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {spellingResult.isExactMatch ? (
                                <CheckCircle
                                  size={18}
                                  weight="fill"
                                  className="text-[#1B7F5C] [[data-theme=dark]_&]:text-[#5AD4A4]"
                                />
                              ) : (
                                <Warning
                                  size={18}
                                  weight="fill"
                                  className="text-[#C93B3B] [[data-theme=dark]_&]:text-[#EB6464]"
                                />
                              )}
                              <span
                                className={`text-sm font-bold ${
                                  spellingResult.isExactMatch
                                    ? 'text-[#1B7F5C] [[data-theme=dark]_&]:text-[#5AD4A4]'
                                    : 'text-[#C93B3B] [[data-theme=dark]_&]:text-[#EB6464]'
                                }`}
                              >
                                {spellingResult.isExactMatch
                                  ? spellingHintCount > 0
                                    ? `拼写核对通过（使用了 ${spellingHintCount} 次字母提示）`
                                    : '拼写完全正确'
                                  : '存在拼写偏差，请对照逐字母差异强化记忆'}
                              </span>
                            </div>

                            <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--qh-ink)]">
                              匹配度 {spellingResult.accuracyPct}%
                            </span>
                          </div>

                          {/* Character-by-Character Visual Diff */}
                          <div className="mt-3 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-3">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--qh-ink-muted)]">
                              <span className="font-semibold text-[var(--qh-ink-secondary)]">
                                逐字母视觉比对（Character Diff）
                              </span>
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="inline-flex items-center gap-1">
                                  <span className="h-2 w-2 rounded-full bg-[#1B7F5C]" />
                                  <span>匹配</span>
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="h-2 w-2 rounded-full bg-[#C93B3B]" />
                                  <span>拼错 / 漏拼</span>
                                </span>
                              </div>
                            </div>

                            <div
                              aria-label="拼写逐字母对比结果"
                              className="flex flex-wrap items-center gap-1"
                            >
                              {spellingResult.tokens.map((tok, idx) => {
                                if (tok.char === ' ') {
                                  return (
                                    <span
                                      key={`diff-sp-${idx}`}
                                      className="w-2.5"
                                      aria-hidden="true"
                                    />
                                  );
                                }
                                if (tok.status === 'match') {
                                  return (
                                    <span
                                      key={`diff-${idx}`}
                                      className="font-mono-num inline-flex min-w-[26px] items-center justify-center rounded-[6px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-1.5 py-1 text-base font-bold text-[#1B7F5C] [[data-theme=dark]_&]:text-[#5AD4A4]"
                                    >
                                      {tok.char}
                                    </span>
                                  );
                                }
                                if (tok.status === 'wrong') {
                                  return (
                                    <span
                                      key={`diff-${idx}`}
                                      title={`误输入：${tok.char}`}
                                      className="font-mono-num inline-flex min-w-[26px] items-center justify-center rounded-[6px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-1.5 py-1 text-base font-bold text-[#C93B3B] line-through decoration-2 [[data-theme=dark]_&]:text-[#EB6464]"
                                    >
                                      {tok.char}
                                    </span>
                                  );
                                }
                                return (
                                  <span
                                    key={`diff-${idx}`}
                                    title={`漏拼标准字符：${tok.char}`}
                                    className="font-mono-num inline-flex min-w-[26px] items-center justify-center rounded-[6px] border border-dashed border-[#C93B3B] bg-[var(--qh-danger-bg)] px-1.5 py-1 text-base font-bold text-[#C93B3B] [[data-theme=dark]_&]:border-[#EB6464] [[data-theme=dark]_&]:text-[#EB6464]"
                                  >
                                    {tok.char}
                                  </span>
                                );
                              })}
                            </div>

                            {/* Target Answer Reference Row */}
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-2.5 text-xs">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="text-[var(--qh-ink-muted)]">标准拼写：</span>
                                <span className="font-mono-num select-text text-base font-bold text-[var(--qh-ink)]">
                                  {spellingResult.target}
                                </span>
                                {currentCard.front.trim() !== spellingResult.target && (
                                  <span className="text-[11.5px] text-[var(--qh-ink-secondary)]">
                                    （完整正面：<MathText text={currentCard.front} />）
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                {speechSupported && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      speakText(
                                        spellingResult.target,
                                        currentSpellingInfo.isEnglishLike ? accent : 'zh-CN'
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)]"
                                  >
                                    <SpeakerHigh size={12} weight="bold" />
                                    <span>再听发音</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={handleRetrySpelling}
                                  className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-subtle)]"
                                >
                                  <ArrowCounterClockwise size={12} weight="bold" />
                                  <span>重新拼写</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* 1-Click FSRS Rating Recommendation Action Row */}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
                            <span className="text-xs font-semibold text-[var(--qh-ink)]">
                              {spellingResult.isExactMatch
                                ? '拼写全对 → 推荐「记得良好 / 非常轻松」'
                                : '有拼错 → 推荐「忘记重来」'}
                            </span>

                            <div className="flex flex-wrap items-center gap-2">
                              {spellingResult.isExactMatch ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleRate(3)}
                                    className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--qh-accent)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)]"
                                  >
                                    <Check size={13} weight="bold" />
                                    <span>记得良好（{predictedIntervals?.[3] ?? '3 天'}）</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRate(4)}
                                    className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent)]"
                                  >
                                    <span>非常轻松（{predictedIntervals?.[4] ?? '6 天'}）</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleRate(1)}
                                    className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#C93B3B] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-90"
                                  >
                                    <span>忘记重来（本轮复测）</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleRetrySpelling}
                                    className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)]"
                                  >
                                    <ArrowCounterClockwise size={13} weight="bold" />
                                    <span>重新拼写</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Supplementary Example / Mnemonic / Formula after Submit */}
                        {currentCard.latex && (
                          <div className="rounded-[11px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] px-4 py-2.5">
                            <MathText text={`$$${currentCard.latex}$$`} />
                          </div>
                        )}
                        {currentCard.example && (
                          <div className="rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-2.5 text-xs">
                            <div className="font-semibold text-[var(--qh-ink-muted)]">
                              真题例句参考
                            </div>
                            <p className="mt-1 border-l-2 border-[var(--qh-accent)] pl-2.5 leading-relaxed text-[var(--qh-ink)]">
                              <MathText text={currentCard.example} />
                            </p>
                            {currentCard.exampleZh && (
                              <p className="mt-1 pl-3 text-[var(--qh-ink-secondary)]">
                                <MathText text={currentCard.exampleZh} />
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Spelling Mode Footer */}
                  <div className="border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-5 py-4">
                    {!spellingResult ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--qh-ink-secondary)]">
                        <span>
                          按 <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">Enter</kbd> 提交核对 · 拼错可无限次重写直至肌肉记忆巩固
                        </span>
                        <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                          已复习 {currentCard.fsrs.reps} 次 · 稳定度 {currentCard.fsrs.stability} 天
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-secondary)]">
                          <span className="font-medium">
                            选择 FSRS 评分进入下一张卡片（已按拼写结果标出推荐档位）：
                          </span>
                          <span className="font-mono-num hidden text-[var(--qh-ink-muted)] sm:inline">
                            快捷键 1-4 或 A / S / D / F
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          <button
                            type="button"
                            onClick={() => handleRate(1)}
                            className={`flex flex-col items-start gap-1 rounded-[11px] border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                              !spellingResult.isExactMatch
                                ? 'border-[var(--qh-danger)] bg-[var(--qh-danger-bg)] ring-1 ring-[var(--qh-danger)]/40'
                                : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] hover:border-[var(--qh-danger)]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-1">
                              <span className="text-[13px] font-bold text-[var(--qh-danger)]">
                                忘记重来
                              </span>
                              {!spellingResult.isExactMatch && (
                                <span className="rounded bg-[var(--qh-danger)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  推荐
                                </span>
                              )}
                            </div>
                            <span className="font-mono-num text-[11px] text-[var(--qh-danger)] opacity-90">
                              {predictedIntervals?.[1] ?? '12 小时'} · 本轮复测
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRate(2)}
                            className="flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-warn)] active:scale-[0.98]"
                          >
                            <span className="text-[13px] font-bold text-[var(--qh-warn)]">
                              模糊困难
                            </span>
                            <span className="font-mono-num text-[11px] text-[var(--qh-warn)] opacity-90">
                              下次：{predictedIntervals?.[2] ?? '1 天'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRate(3)}
                            className={`flex flex-col items-start gap-1 rounded-[11px] border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                              spellingResult.isExactMatch
                                ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] ring-1 ring-[var(--qh-accent)]/40'
                                : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] hover:border-[var(--qh-accent)]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-1">
                              <span className="text-[13px] font-bold text-[var(--qh-accent-ink)]">
                                记得良好
                              </span>
                              {spellingResult.isExactMatch && (
                                <span className="rounded bg-[var(--qh-accent)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  推荐
                                </span>
                              )}
                            </div>
                            <span className="font-mono-num text-[11px] text-[var(--qh-accent-ink)] opacity-90">
                              下次：{predictedIntervals?.[3] ?? '3 天'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRate(4)}
                            className={`flex flex-col items-start gap-1 rounded-[11px] border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                              spellingResult.isExactMatch && spellingHintCount === 0
                                ? 'border-[var(--qh-accent)] bg-[var(--qh-surface)] ring-1 ring-[var(--qh-accent)]/35'
                                : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent)]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-1">
                              <span className="text-[13px] font-bold text-[var(--qh-ink)]">
                                非常轻松
                              </span>
                              {spellingResult.isExactMatch && spellingHintCount === 0 && (
                                <span className="rounded border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-accent-ink)]">
                                  推荐
                                </span>
                              )}
                            </div>
                            <span className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                              下次：{predictedIntervals?.[4] ?? '6 天'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
              {/* Flip Stage Body */}
              <div
                className="relative flex min-h-[395px] cursor-pointer flex-col justify-between px-6 py-7 sm:px-9 sm:py-8"
                style={{ perspective: '1200px' }}
                onClick={handleCardSurfaceClick}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {!isFlipped ? (
                    /* ================= FRONT FACE ================= */
                    <motion.div
                      key={`${currentCard.id}-front`}
                      initial={{ opacity: 0, rotateY: -12, scale: 0.985 }}
                      animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                      exit={{ opacity: 0, rotateY: 12, scale: 0.985 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="flex flex-1 flex-col items-center justify-center py-4 text-center"
                    >
                      {currentCard.deck === 'english_vocab' && (
                        <>
                          <div className="select-text text-[40px] font-bold leading-tight tracking-tight text-[var(--qh-ink)] sm:text-[48px]">
                            <MathText text={currentCard.front} />
                          </div>

                          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
                            {currentCard.pos && (
                              <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                                {currentCard.pos}
                              </span>
                            )}
                            {currentCard.phonetic && (
                              <span className="font-mono-num select-text text-[15px] text-[var(--qh-ink-secondary)]">
                                {currentCard.phonetic}
                              </span>
                            )}
                            {speechSupported && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakText(currentCard.front);
                                }}
                                aria-label="点击朗读单词发音"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent)] hover:bg-[var(--qh-accent-tint)]"
                              >
                                <SpeakerHigh size={14} weight={isSpeaking ? 'fill' : 'bold'} />
                              </button>
                            )}
                          </div>

                          {currentCard.secondaryMeaning && (
                            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3 py-1 text-[11.5px] font-semibold text-[var(--qh-warn)]">
                              <Lightbulb size={13} weight="fill" />
                              含考研真题熟词僻义 · 请重点回忆
                            </span>
                          )}
                        </>
                      )}

                      {currentCard.deck === 'math_formula' && parsedMathFront && (
                        <div className="w-full max-w-[600px] space-y-4">
                          {parsedMathFront.chapter && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--qh-ink-secondary)]">
                              <FunctionIcon size={13} weight="duotone" className="text-[var(--qh-accent)]" />
                              {parsedMathFront.chapter}
                            </span>
                          )}

                          <h2 className="select-text text-[24px] font-bold leading-snug text-[var(--qh-ink)] sm:text-[28px]">
                            <MathText text={parsedMathFront.title} />
                          </h2>

                          {showFormulaOnFront && currentCard.latex ? (
                            <div
                              className="w-full text-left"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] px-4 py-3 text-[15px] text-[var(--qh-ink)]">
                                <MathText text={`$$${currentCard.latex}$$`} />
                              </div>
                              <p className="mt-2 text-center text-xs text-[var(--qh-ink-muted)]">
                                请口述该公式的适用前提、解题套路与考场易错点
                              </p>
                            </div>
                          ) : (
                            <div className="mx-auto max-w-[440px] rounded-[12px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface-elevated)] px-5 py-4">
                              <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                                请在草稿纸上完整默写公式推导形式，并尝试口述适用条件与易错陷阱。
                              </p>
                              {currentCard.latex && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowFormulaOnFront(true);
                                  }}
                                  className="mt-2.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--qh-accent-ink)] hover:underline"
                                >
                                  <Eye size={13} />
                                  切换为「看式辨析」显示公式
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {(currentCard.deck === 'bio_term' || currentCard.deck === 'custom') && (
                        <div className="w-full max-w-[580px] space-y-3.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-0.5 text-xs font-medium text-[var(--qh-ink-secondary)]">
                            {currentCard.pos || (currentCard.deck === 'bio_term' ? '南大生物学 · 名词解释' : '自定义闪卡')}
                          </span>

                          <h2 className="select-text text-[28px] font-bold leading-snug text-[var(--qh-ink)] sm:text-[34px]">
                            <MathText text={currentCard.front} />
                          </h2>

                          {currentCard.phonetic && (
                            <p className="font-mono-num text-sm text-[var(--qh-ink-secondary)]">
                              {currentCard.phonetic}
                            </p>
                          )}

                          {currentCard.deck === 'custom' && currentCard.latex && showFormulaOnFront && (
                            <div
                              className="pt-1 text-left"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MathText text={`$$${currentCard.latex}$$`} />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Tags row on Front */}
                      {currentCard.tags.length > 0 && (
                        <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
                          {currentCard.tags.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] text-[var(--qh-ink-muted)]"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Bottom Flip Hint */}
                      <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-1.5 text-xs text-[var(--qh-ink-secondary)]">
                        <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                          Space
                        </kbd>
                        <span>按 Space 键或点击卡片翻面查看解析</span>
                      </div>
                    </motion.div>
                  ) : (
                    /* ================= BACK FACE ================= */
                    <motion.div
                      key={`${currentCard.id}-back`}
                      initial={{ opacity: 0, rotateY: 12, scale: 0.985 }}
                      animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                      exit={{ opacity: 0, rotateY: -12, scale: 0.985 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="flex flex-1 flex-col gap-4 text-left"
                    >
                      {/* Mini Front Reference Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--qh-border)] pb-3.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <h2 className="select-text text-[22px] font-bold leading-snug text-[var(--qh-ink)]">
                              <MathText
                                text={
                                  parsedMathFront ? parsedMathFront.title : currentCard.front
                                }
                              />
                            </h2>
                            {currentCard.pos && (
                              <span className="rounded-full bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                                {currentCard.pos}
                              </span>
                            )}
                            {currentCard.phonetic && (
                              <span className="font-mono-num text-xs text-[var(--qh-ink-secondary)]">
                                {currentCard.phonetic}
                              </span>
                            )}
                          </div>
                          {parsedMathFront?.chapter && (
                            <p className="mt-0.5 text-[11.5px] text-[var(--qh-ink-muted)]">
                              {parsedMathFront.chapter}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {currentCard.deck === 'english_vocab' && speechSupported && (
                            <button
                              type="button"
                              onClick={() => speakText(currentCard.front)}
                              className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)]"
                            >
                              <SpeakerHigh size={13} weight="bold" />
                              再听一遍
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setIsFlipped(false)}
                            className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
                          >
                            <ArrowCounterClockwise size={12} />
                            翻回正面
                          </button>
                        </div>
                      </div>

                      {/* KaTeX Equation Display (whenever card.latex is present) */}
                      {currentCard.latex && (
                        <div
                          className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] px-4 py-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--qh-accent-ink)]">
                            <FunctionIcon size={13} weight="bold" />
                            核心公式表达式
                          </div>
                          <div className="select-text text-[15px] text-[var(--qh-ink)]">
                            <MathText text={`$$${currentCard.latex}$$`} />
                          </div>
                        </div>
                      )}

                      {/* Core Meaning / Explanation */}
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--qh-ink-muted)]">
                          {currentCard.deck === 'math_formula' ? '解题用法与适用条件' : '核心释义'}
                        </div>
                        <div className="select-text whitespace-pre-line text-[15.5px] font-medium leading-relaxed text-[var(--qh-ink)]">
                          <MathText text={parsedMathBack ? parsedMathBack.core : currentCard.back} />
                        </div>
                      </div>

                      {/* Prominent Amber Callout: 真题熟词僻义 (whenever secondaryMeaning is present) */}
                      {currentCard.secondaryMeaning && (
                        <div className="relative overflow-hidden rounded-[12px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-4 py-3.5">
                          <span
                            className="absolute inset-y-0 left-0 w-1 bg-[var(--qh-warn)]"
                            aria-hidden="true"
                          />
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--qh-warn)]">
                            <Lightbulb size={15} weight="fill" />
                            <span>
                              {currentCard.deck === 'bio_term'
                                ? '真题熟词僻义 · 南大高频考点延展'
                                : '真题熟词僻义'}
                            </span>
                          </div>
                          <div className="mt-1.5 select-text text-[13.5px] font-medium leading-relaxed text-[var(--qh-ink)]">
                            <MathText text={currentCard.secondaryMeaning} />
                          </div>
                        </div>
                      )}

                      {/* Math Pitfall Amber Callout (if present in math_formula back) */}
                      {parsedMathBack?.pitfall && (
                        <div className="relative overflow-hidden rounded-[12px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-4 py-3.5">
                          <span
                            className="absolute inset-y-0 left-0 w-1 bg-[var(--qh-warn)]"
                            aria-hidden="true"
                          />
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--qh-warn)]">
                            <Warning size={15} weight="fill" />
                            <span>易错警示 · 考场避坑</span>
                          </div>
                          <div className="mt-1.5 select-text text-[13.5px] leading-relaxed text-[var(--qh-ink)]">
                            <MathText text={parsedMathBack.pitfall} />
                          </div>
                        </div>
                      )}

                      {/* Root / Affix / Mnemonic Block */}
                      {shouldRenderSeparateMnemonic && currentCard.mnemonic && (
                        <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-3">
                          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--qh-accent-ink)]">
                            <Brain size={14} weight="duotone" />
                            <span>
                              {currentCard.deck === 'english_vocab'
                                ? '词根词缀 · 记忆锚点'
                                : '记忆口诀 · 原理锚点'}
                            </span>
                          </div>
                          <div className="mt-1 select-text text-[13px] leading-relaxed text-[var(--qh-ink-secondary)]">
                            <MathText text={currentCard.mnemonic} />
                          </div>
                        </div>
                      )}

                      {/* Academic Example + Chinese Translation */}
                      {currentCard.example && (
                        <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--qh-ink-muted)]">
                              <BookOpenText size={13} weight="duotone" className="text-[var(--qh-accent)]" />
                              学术真题风格例句
                            </span>
                            {speechSupported && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakText(currentCard.example ?? '');
                                }}
                                className="inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent-tint)]"
                              >
                                <SpeakerHigh size={12} weight="bold" />
                                朗读例句
                              </button>
                            )}
                          </div>
                          <p className="mt-1.5 select-text border-l-2 border-[var(--qh-accent)] pl-3 text-[13.5px] leading-relaxed text-[var(--qh-ink)]">
                            <MathText text={currentCard.example} />
                          </p>
                          {currentCard.exampleZh && (
                            <p className="mt-1.5 select-text pl-3.5 text-[12.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                              <MathText text={currentCard.exampleZh} />
                            </p>
                          )}
                        </div>
                      )}

                      {/* Tags + FSRS telemetry footer */}
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--qh-ink-muted)]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {currentCard.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                        <span className="font-mono-num">
                          已复习 {currentCard.fsrs.reps} 次 · 记忆稳定度 {currentCard.fsrs.stability} 天
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Card Action Footer: Flip CTA OR 4-Grade FSRS Rating Bar */}
              <div className="border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-5 py-4">
                {!isFlipped ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-[var(--qh-ink-secondary)]">
                      先在脑中检索答案，再翻面进行 FSRS 诚实评分。
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsFlipped(true)}
                      className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--qh-accent)] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                    >
                      翻面查看解析
                      <kbd className="font-mono-num rounded-[5px] bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                        Space
                      </kbd>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-secondary)]">
                      <span className="font-medium">根据回忆流畅度选择 FSRS 评分（自动调度下次复习间隔）：</span>
                      <span className="font-mono-num hidden text-[var(--qh-ink-muted)] sm:inline">
                        快捷键 1-4 或 A / S / D / F
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {/* [1 / A] Again */}
                      <button
                        type="button"
                        onClick={() => handleRate(1)}
                        className="group flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-danger)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="text-[13px] font-bold text-[var(--qh-danger)]">
                            忘记重来
                          </span>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-danger-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-danger)]">
                              1
                            </kbd>
                            <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-danger-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-danger)] opacity-85">
                              A
                            </kbd>
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] text-[var(--qh-danger)] opacity-90">
                          {predictedIntervals?.[1] ?? '12 小时'} · 本轮复测
                        </span>
                      </button>

                      {/* [2 / S] Hard */}
                      <button
                        type="button"
                        onClick={() => handleRate(2)}
                        className="group flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-warn)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="text-[13px] font-bold text-[var(--qh-warn)]">
                            模糊困难
                          </span>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-warn)]">
                              2
                            </kbd>
                            <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-warn)] opacity-85">
                              S
                            </kbd>
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] text-[var(--qh-warn)] opacity-90">
                          下次：{predictedIntervals?.[2] ?? '1 天'}
                        </span>
                      </button>

                      {/* [3 / D] Good */}
                      <button
                        type="button"
                        onClick={() => handleRate(3)}
                        className="group flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-accent)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="text-[13px] font-bold text-[var(--qh-accent-ink)]">
                            记得良好
                          </span>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-accent-ink)]">
                              3
                            </kbd>
                            <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-accent-ink)] opacity-85">
                              D
                            </kbd>
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] text-[var(--qh-accent-ink)] opacity-90">
                          下次：{predictedIntervals?.[3] ?? '3 天'}
                        </span>
                      </button>

                      {/* [4 / F] Easy */}
                      <button
                        type="button"
                        onClick={() => handleRate(4)}
                        className="group flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-accent)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="text-[13px] font-bold text-[var(--qh-ink)]">
                            秒答简单
                          </span>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-ink)]">
                              4
                            </kbd>
                            <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-ink-secondary)]">
                              F
                            </kbd>
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                          下次：{predictedIntervals?.[4] ?? '6 天'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
                </>
              )}
            </div>
          ) : activeDeckCards.length === 0 ? (
            /* ================= EMPTY CUSTOM DECK STATE ================= */
            <div className="qh-card flex min-h-[340px] sm:min-h-[465px] flex-col items-center justify-center p-6 sm:p-10 text-center">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                <Sparkle size={28} weight="duotone" />
              </span>
              <h2 className="mt-4 text-lg font-bold text-[var(--qh-ink)]">
                「{activeDeckMeta.label}」暂无闪卡
              </h2>
              <p className="mt-2 max-w-[420px] text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                把刷题遇到的高频熟词僻义、容易遗忘的数二中值定理变形或南大生物名词录入专属卡组，系统将自动纳入 FSRS 间隔复习计划。
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-6 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)]"
              >
                <Plus size={15} weight="bold" />
                新建第一张自定义闪卡
              </button>
            </div>
          ) : (
            /* ================= DECK ROUND COMPLETION CELEBRATION ================= */
            <div
              id="lesson-flashcard"
              tabIndex={-1}
              className="qh-card flex min-h-[340px] scroll-mt-3 sm:min-h-[465px] flex-col items-center justify-center p-6 text-center sm:p-10"
            >
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                <Trophy size={34} weight="duotone" />
              </span>

              <span className="mt-4 inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-0.5 text-[11.5px] font-semibold text-[var(--qh-accent-ink)]">
                <CheckCircle size={13} weight="fill" />
                {activeDeckMeta.label}
              </span>

              <h2 className="mt-3 text-[22px] font-bold tracking-tight text-[var(--qh-ink)]">
                {sessionDone ? `本轮完成 ${sessionDone} 张` : `「${activeDeckMeta.label}」暂时不用复习`}
              </h2>
              <p className="mt-1.5 max-w-[460px] text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                {activeDeckDueCards.length > 0
                  ? `这个卡组还有 ${activeDeckDueCards.length} 张待学。可以先回今日督学，也可以继续下一轮。`
                  : '下次到期的卡片会优先出现。现在可以回今日督学，或再巩固一轮。'}
              </p>

              {/* Session Summary Metrics */}
              <div className="mt-6 grid w-full max-w-[460px] grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3 py-3">
                  <div className="font-mono-num text-xl font-bold text-[var(--qh-ink)]">
                    {sessionDone}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">本轮完成张数</div>
                </div>
                <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3 py-3">
                  <div className="font-mono-num text-xl font-bold text-[var(--qh-accent-ink)]">
                    {newlyCompleted > 0 ? `${Math.round((sessionGoodCount / newlyCompleted) * 100)}%` : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">
                    {restoredDone ? '续练良好 / 秒答率' : '良好 / 秒答率'}
                  </div>
                </div>
                <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3 py-3">
                  <div className="font-mono-num text-xl font-bold text-[var(--qh-ink)]">
                    {state.vocabReviewedToday}/{state.dailyVocabGoal}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">今日目标累计</div>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleLoadExtraPractice}
                  className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--qh-accent)] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)]"
                >
                  <Lightning size={15} weight="fill" />
                  {activeDeckDueCards.length ? '继续学习' : '巩固复习'} {extraCount} 张
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRoute('dashboard')}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-4 py-2.5 text-xs font-semibold text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent)]"
                >
                  返回今日督学
                  <ArrowRight size={13} weight="bold" />
                </button>

                {nextSuggestedDeck && (
                  <button
                    type="button"
                    onClick={() => setActiveDeck(nextSuggestedDeck.id)}
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
                  >
                    切换至 {nextSuggestedDeck.label} ({dueFlashcardsByDeck[nextSuggestedDeck.id].length})
                    <ArrowRight size={13} weight="bold" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Compact Keyboard Shortcut Legend Ribbon & Feedback Strip */}
          <div
            aria-label="闪卡键盘快捷键说明"
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2.5 text-[11.5px]"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[var(--qh-ink-secondary)]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--qh-ink)]">
                <Keyboard size={14} weight="duotone" className="text-[var(--qh-accent)]" />
                {studyMode === 'spelling' ? '拼写键位' : '键盘速背'}
              </span>
              {studyMode === 'spelling' ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[var(--qh-accent-ink)]">
                    <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                      Enter
                    </kbd>
                    <span>核对拼写</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--qh-ink-secondary)]">
                    <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                      1-4
                    </kbd>
                    <span>核对后 FSRS 评分（输入时已暂停）</span>
                  </span>
                </>
              ) : (
                <>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-[7px] px-1.5 py-0.5 transition ${
                      currentCard && !isFlipped
                        ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'text-[var(--qh-ink-secondary)]'
                    }`}
                  >
                    <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                      Space
                    </kbd>
                    <span>翻面</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-[7px] px-1.5 py-0.5 transition ${
                      currentCard && isFlipped
                        ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'text-[var(--qh-ink-secondary)]'
                    }`}
                  >
                    <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                      1-4
                    </kbd>
                    <span className="text-[10px] text-[var(--qh-ink-muted)]">/</span>
                    <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                      A S D F
                    </kbd>
                    <span>FSRS 评分</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                      R
                    </kbd>
                    <span>朗读发音</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                      ←
                    </kbd>
                    <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                      →
                    </kbd>
                    <span>切卡</span>
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {lastRatedHint ? (
                <span className="inline-flex items-center gap-1 font-medium text-[var(--qh-accent-ink)]">
                  <CheckCircle size={13} weight="fill" />
                  {lastRatedHint}
                </span>
              ) : remainingDueAfterBatch > 0 ? (
                <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                  本轮之外还有 {remainingDueAfterBatch} 张待学
                </span>
              ) : (
                <span className="text-[11px] text-[var(--qh-ink-muted)]">
                  {activeDeckMeta.description}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (~36%): Deck Explorer & Quick Lookup List */}
        <aside className="qh-card flex min-w-0 flex-col overflow-hidden lg:max-h-[670px]">
          <div className="space-y-3 border-b border-[var(--qh-border)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-[var(--qh-ink)]">
                  卡组速查目录
                </h2>
                <p className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                  匹配 {filteredExplorerCards.length} / {explorerStats.total} 张 · 点击直达背诵
                </p>
              </div>
              {activeDeckCards.length > 0 && validQueueIds.length === 0 && (
                <button
                  type="button"
                  onClick={handleLoadExtraPractice}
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
                  { id: 'secondary', label: '含熟词僻义', count: explorerStats.secondaryCount },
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
                    <span className="font-mono-num text-[10.5px] opacity-80">{item.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Card List (capped to visibleLimit for snappy DOM) */}
          <div className="flex-1 divide-y divide-[var(--qh-border)] overflow-y-auto">
            {visibleExplorerCards.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <MagnifyingGlass size={26} className="text-[var(--qh-ink-muted)] opacity-70" />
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
                  const isCurrent = currentCard?.id === card.id;
                  const hideSpelling = isCurrent && studyMode === 'spelling' && !spellingResult;
                  const hideMeaning = studyMode === 'flip' && (
                    isCurrent ? !isFlipped : !searchQuery && validQueueIds.includes(card.id)
                  );
                  const due = isFlashcardDue(card);
                  const stateMeta = getFSRSStateMeta(card.fsrs.state, card.deck);
                  const compactTitle = formatCompactTitle(card);
                  const compactBack =
                    card.deck === 'math_formula' ? splitMathBack(card.back).core : card.back;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleSelectCard(card)}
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
                                due ? 'bg-[var(--qh-accent)]' : 'bg-[var(--qh-border-strong)]'
                              }`}
                              title={due ? '待复习 / 新卡' : '记忆稳定中'}
                            />
                            <span className="truncate text-[13px] font-semibold text-[var(--qh-ink)]">
                              {hideSpelling ? '正在默写' : <MathText text={compactTitle} />}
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
                        {hideMeaning || hideSpelling
                          ? hideSpelling ? '提交后查看答案' : '翻面后查看答案'
                          : <MathText text={compactBack.replace(/\s*\n+\s*/g, ' ')} />}
                      </div>
                    </button>
                  );
                })}

                {filteredExplorerCards.length > visibleLimit && (
                  <div className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((prev) => prev + INITIAL_VISIBLE_LIMIT)}
                      className="w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] py-2 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                    >
                      加载更多（还剩 {filteredExplorerCards.length - visibleLimit} 张）
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </div>

      {/* =====================================================================
          3. + 新建自定义闪卡 Modal
         ===================================================================== */}
      <AnimatePresence>
        {createModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-2.5 sm:p-4 backdrop-blur-[2px]"
            onClick={() => setCreateModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-flashcard-title"
              className="qh-float-shadow flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-[580px] flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border)] bg-[var(--qh-surface)]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="shrink-0 flex items-center justify-between gap-3 border-b border-[var(--qh-border)] px-4 sm:px-5 py-3.5 sm:py-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                    <Plus size={16} weight="bold" />
                  </span>
                  <div className="min-w-0">
                    <h3
                      id="create-flashcard-title"
                      className="text-sm font-bold text-[var(--qh-ink)]"
                    >
                      新建自定义 FSRS 闪卡
                    </h3>
                    <p className="text-[11px] text-[var(--qh-ink-muted)]">
                      支持 KaTeX 数学公式、音标与考研熟词僻义高亮卡片
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  aria-label="关闭弹窗"
                  className="rounded-[8px] p-1.5 text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleCreateSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 sm:px-5 py-4">
                  {/* Deck Selection */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[var(--qh-ink)]">
                      归属卡组
                    </label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {DECK_LIST.map((d) => {
                        const active = formState.deck === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setFormState((prev) => ({ ...prev, deck: d.id }))}
                            className={`rounded-[9px] border px-2.5 py-2 text-xs font-medium transition ${
                              active
                                ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] font-semibold text-[var(--qh-accent-ink)]'
                                : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                            }`}
                          >
                            {d.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Front */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fc-front"
                      className="block text-xs font-semibold text-[var(--qh-ink)]"
                    >
                      正面内容（词条 / 公式名 / 术语）<span className="text-[var(--qh-danger)]">*</span>
                    </label>
                    <input
                      id="fc-front"
                      type="text"
                      required
                      value={formState.front}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, front: e.target.value }))
                      }
                      placeholder={
                        formState.deck === 'english_vocab'
                          ? '例如：compromise'
                          : formState.deck === 'math_formula'
                            ? '例如：泰勒公式带佩亚诺余项展开'
                            : '例如：变构酶（Allosteric Enzyme）或 $K_m$'
                      }
                      className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                  </div>

                  {/* Optional Phonetic / POS */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="fc-phonetic"
                        className="block text-xs font-semibold text-[var(--qh-ink)]"
                      >
                        音标 / 副标注（选填）
                      </label>
                      <input
                        id="fc-phonetic"
                        type="text"
                        value={formState.phonetic}
                        onChange={(e) =>
                          setFormState((prev) => ({ ...prev, phonetic: e.target.value }))
                        }
                        placeholder="例如：/ˈkɒmprəmaɪz/"
                        className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="fc-pos"
                        className="block text-xs font-semibold text-[var(--qh-ink)]"
                      >
                        词性 / 分类标签（选填）
                      </label>
                      <input
                        id="fc-pos"
                        type="text"
                        value={formState.pos}
                        onChange={(e) =>
                          setFormState((prev) => ({ ...prev, pos: e.target.value }))
                        }
                        placeholder="例如：v. / n. 或 生物化学"
                        className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Optional Raw LaTeX with Live KaTeX Preview */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fc-latex"
                      className="block text-xs font-semibold text-[var(--qh-ink)]"
                    >
                      LaTeX 核心公式（选填，无需输入 $$）
                    </label>
                    <input
                      id="fc-latex"
                      type="text"
                      value={formState.latex}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, latex: e.target.value }))
                      }
                      placeholder="例如：\int_a^b f(x)\,dx = F(b) - F(a)"
                      className="font-mono-num w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                    {formState.latex.trim() && (
                      <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3 py-2 text-xs">
                        <span className="text-[10.5px] text-[var(--qh-ink-muted)]">
                          KaTeX 实时预览：
                        </span>
                        <MathText text={`$$${formState.latex.trim()}$$`} />
                      </div>
                    )}
                  </div>

                  {/* Back (Core Meaning) */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fc-back"
                      className="block text-xs font-semibold text-[var(--qh-ink)]"
                    >
                      背面核心释义 / 解析<span className="text-[var(--qh-danger)]">*</span>
                    </label>
                    <textarea
                      id="fc-back"
                      rows={3}
                      required
                      value={formState.back}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, back: e.target.value }))
                      }
                      placeholder="填写核心含义、定理适用条件或名词定义（支持行内 $LaTeX$ 公式）"
                      className="w-full resize-none rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs leading-relaxed text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                  </div>

                  {/* Secondary Meaning */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fc-secondary"
                      className="block text-xs font-semibold text-[var(--qh-warn)]"
                    >
                      真题熟词僻义 / 深度延展（选填，翻面将以琥珀色高亮）
                    </label>
                    <input
                      id="fc-secondary"
                      type="text"
                      value={formState.secondaryMeaning}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          secondaryMeaning: e.target.value,
                        }))
                      }
                      placeholder="例如：真题熟词僻义：v. 损害，危及（系统安全/免疫功能）"
                      className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                  </div>

                  {/* Mnemonic */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fc-mnemonic"
                      className="block text-xs font-semibold text-[var(--qh-ink)]"
                    >
                      助记 / 词根词缀 / 易错口诀（选填）
                    </label>
                    <input
                      id="fc-mnemonic"
                      type="text"
                      value={formState.mnemonic}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, mnemonic: e.target.value }))
                      }
                      placeholder="例如：com-(共同) + promise(承诺) → 互相妥协；过度妥协即损害底线"
                      className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                  </div>

                  {/* Example + ExampleZh */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="fc-example"
                        className="block text-xs font-semibold text-[var(--qh-ink)]"
                      >
                        例句 / 应用案例（选填）
                      </label>
                      <textarea
                        id="fc-example"
                        rows={2}
                        value={formState.example}
                        onChange={(e) =>
                          setFormState((prev) => ({ ...prev, example: e.target.value }))
                        }
                        placeholder="英文真题例句或具体题目场景"
                        className="w-full resize-none rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="fc-example-zh"
                        className="block text-xs font-semibold text-[var(--qh-ink)]"
                      >
                        例句中文参考（选填）
                      </label>
                      <textarea
                        id="fc-example-zh"
                        rows={2}
                        value={formState.exampleZh}
                        onChange={(e) =>
                          setFormState((prev) => ({ ...prev, exampleZh: e.target.value }))
                        }
                        placeholder="对应中文翻译或思路点拨"
                        className="w-full resize-none rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {formError && (
                    <div className="rounded-[10px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--qh-danger)]">
                      {formError}
                    </div>
                  )}
                </div>

                {/* Modal Footer */}
                <div className="shrink-0 flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 sm:px-5 py-3 sm:py-3.5">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2 text-xs font-semibold text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)]"
                  >
                    <Check size={14} weight="bold" />
                    保存并加入 FSRS 队列
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* =====================================================================
          4. Anki / Vocab Deck Batch Import Modal
         ===================================================================== */}
      {importModalOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载词表批量导入工具..." />
          }
        >
          <LazyVocabImportModal
            open
            initialDeck={activeDeck}
            onClose={() => setImportModalOpen(false)}
            onImported={handleAfterVocabImport}
          />
        </Suspense>
      )}

      {/* =====================================================================
          5. Official Super Content Arsenal Lazy-Load Modal
         ===================================================================== */}
      {arsenalModalOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载官方超级军火库..." />
          }
        >
          <LazyArsenalManagerModal
            open
            initialHighlightPack={
              activeDeck === 'bio_term' ? 'nju_bio_500_cards' : 'eng1_vocab_1200'
            }
            onClose={() => setArsenalModalOpen(false)}
            onInstalled={(res) => {
              if (res.addedFlashcards > 0) {
                const targetDeck: FlashcardDeckKind =
                  res.packId === 'nju_bio_500_cards' ? 'bio_term' : 'english_vocab';
                pendingImportSyncDeckRef.current = targetDeck;
                if (targetDeck !== activeDeck) {
                  initializedDeckRef.current = null;
                  setActiveDeck(targetDeck);
                }
                flashFeedback(res.message);
              }
            }}
          />
        </Suspense>
      )}
      {/* =====================================================================
          6. Immersive Cloze Recitation & Ear-Training Lazy-Load Modal
         ===================================================================== */}
      {clozeModalOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载沉浸挖空带背工作台..." />
          }
        >
          <LazyClozeRecitationModal
            open
            initialSource={
              activeDeck === 'bio_term'
                ? 'bio'
                : activeDeck === 'math_formula'
                  ? 'math'
                  : activeDeck === 'english_vocab'
                    ? 'english'
                    : 'politics'
            }
            onClose={() => setClozeModalOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
