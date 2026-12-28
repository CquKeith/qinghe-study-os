import type React from 'react';
import type { FlashcardDeckKind } from '../../../types';

export type SpeechAccent = 'en-GB' | 'en-US';
export type EarPlaySpeed = 0.8 | 1.0 | 1.2;
export type ExplorerFilter = 'all' | 'due' | 'secondary';
export type FlashcardStudyMode = 'flip' | 'spelling';

export interface SpellingTargetInfo {
  target: string;
  altAccepted: string[];
  unitCount: number;
  unitLabel: '个字母' | '个字符';
  isEnglishLike: boolean;
  hintSubtitle?: string;
}

export interface SpellingDiffToken {
  char: string;
  status: 'match' | 'wrong' | 'missing';
}

export interface SpellingCheckResult {
  typed: string;
  target: string;
  isExactMatch: boolean;
  accuracyPct: number;
  tokens: SpellingDiffToken[];
  matchedViaAlt?: boolean;
}

export interface DeckMeta {
  id: FlashcardDeckKind;
  label: string;
  shortLabel: string;
  courseId: string;
  description: string;
  icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'bold' | 'duotone' | 'fill';
  }>;
}

export interface StateBadgeMeta {
  label: string;
  className: string;
}

export interface CustomCardFormState {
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
