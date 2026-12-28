import {
  Dna,
  Function as FunctionIcon,
  Sparkle,
  Translate,
} from '@phosphor-icons/react';
import type {
  FlashcardDeckKind,
  FlashcardItem,
  FSRSCardState,
} from '../../../types';
import type {
  CustomCardFormState,
  DeckMeta,
  EarPlaySpeed,
  SpellingCheckResult,
  SpellingDiffToken,
  SpellingTargetInfo,
  StateBadgeMeta,
} from './types';

export const EAR_SPEED_OPTIONS: readonly EarPlaySpeed[] = [0.8, 1.0, 1.2];

export const DECK_LIST: DeckMeta[] = [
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

export const DECK_META_MAP: Record<FlashcardDeckKind, DeckMeta> = {
  english_vocab: DECK_LIST[0],
  math_formula: DECK_LIST[1],
  bio_term: DECK_LIST[2],
  custom: DECK_LIST[3],
};

export const GOAL_PRESETS = [20, 30, 50, 80] as const;
export const INITIAL_VISIBLE_LIMIT = 40;

export const EMPTY_FORM: CustomCardFormState = {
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

export function parseMathPrompt(front: string): {
  chapter?: string;
  title: string;
  isPrompt: boolean;
} {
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

export function splitMathBack(back: string): { core: string; pitfall?: string } {
  const marker = '\n易错警示：';
  const idx = back.indexOf(marker);
  if (idx === -1) return { core: back };
  return {
    core: back.slice(0, idx).trim(),
    pitfall: back.slice(idx + marker.length).trim(),
  };
}

export function formatCompactTitle(card: FlashcardItem): string {
  if (card.deck === 'math_formula') {
    return parseMathPrompt(card.front).title;
  }
  return card.front;
}

export function getSpellingTargetInfo(card: FlashcardItem): SpellingTargetInfo {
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
      unitCount:
        letters > 0 ? letters : Array.from(engTerm.replace(/\s+/g, '')).length,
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

export function normalizeSpellingCompare(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function computeSpellingDiff(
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

export function getRevealedPrefixText(target: string, hintCount: number): string {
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

export function cleanTextForSpeech(raw: string): string {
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

export function getFSRSStateMeta(
  state: FSRSCardState,
  deck: FlashcardDeckKind
): StateBadgeMeta {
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

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}
