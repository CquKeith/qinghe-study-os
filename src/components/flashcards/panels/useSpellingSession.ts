import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import type { FlashcardItem } from '../../../types';
import {
  computeSpellingDiff,
  getRevealedPrefixText,
  getSpellingTargetInfo,
  normalizeSpellingCompare,
} from './flashcardHelpers';
import type {
  FlashcardStudyMode,
  SpeechAccent,
  SpellingCheckResult,
  SpellingTargetInfo,
} from './types';

export interface UseSpellingSessionOptions {
  currentCard: FlashcardItem | null;
  studyMode: FlashcardStudyMode;
  accent: SpeechAccent;
  speechSupported: boolean;
  anyModalOpen: boolean;
  speakText: (text: string, customAccent?: SpeechAccent | 'zh-CN') => void;
}

export function useSpellingSession({
  currentCard,
  studyMode,
  accent,
  speechSupported,
  anyModalOpen,
  speakText,
}: UseSpellingSessionOptions) {
  const [spellingInput, setSpellingInput] = useState('');
  const [spellingHintCount, setSpellingHintCount] = useState(0);
  const [spellingResult, setSpellingResult] =
    useState<SpellingCheckResult | null>(null);
  const [spellingAutoSpeak, setSpellingAutoSpeak] = useState(false);

  const spellingInputRef = useRef<HTMLInputElement | null>(null);

  const currentSpellingInfo = useMemo<SpellingTargetInfo | null>(() => {
    if (!currentCard) return null;
    return getSpellingTargetInfo(currentCard);
  }, [currentCard]);

  const resetSpelling = useCallback(() => {
    setSpellingInput('');
    setSpellingHintCount(0);
    setSpellingResult(null);
  }, []);

  // Reset spelling state when switching card or mode
  useEffect(() => {
    resetSpelling();
  }, [currentCard?.id, studyMode, resetSpelling]);

  // Focus input when entering spelling mode on an unsubmitted card
  useEffect(() => {
    if (
      studyMode === 'spelling' &&
      currentCard &&
      !spellingResult &&
      !anyModalOpen
    ) {
      const id = window.setTimeout(() => {
        spellingInputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [anyModalOpen, currentCard, spellingResult, studyMode]);

  // Optional auto-pronounce on card change in Spelling Dictation mode
  useEffect(() => {
    if (
      studyMode !== 'spelling' ||
      !spellingAutoSpeak ||
      !currentCard ||
      !speechSupported ||
      anyModalOpen
    ) {
      return;
    }
    const targetInfo = getSpellingTargetInfo(currentCard);
    if (targetInfo.isEnglishLike) {
      speakText(targetInfo.target, accent);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCard?.id, studyMode, spellingAutoSpeak]);

  const handleSpellingHint = useCallback(() => {
    if (!currentSpellingInfo || spellingResult) return;
    const maxUnits = currentSpellingInfo.unitCount;
    if (spellingHintCount >= maxUnits) return;
    const nextCount = spellingHintCount + 1;
    setSpellingHintCount(nextCount);

    const prevPrefix = getRevealedPrefixText(
      currentSpellingInfo.target,
      spellingHintCount
    );
    const nextPrefix = getRevealedPrefixText(
      currentSpellingInfo.target,
      nextCount
    );
    setSpellingInput((prev) => {
      const trimmed = prev.trim();
      if (
        trimmed.length === 0 ||
        normalizeSpellingCompare(trimmed) ===
          normalizeSpellingCompare(prevPrefix) ||
        normalizeSpellingCompare(nextPrefix).startsWith(
          normalizeSpellingCompare(trimmed)
        )
      ) {
        return nextPrefix;
      }
      return prev;
    });
    spellingInputRef.current?.focus();
  }, [currentSpellingInfo, spellingHintCount, spellingResult]);

  const handleSubmitSpelling = useCallback(
    (e?: React.FormEvent, _forceReveal = false) => {
      e?.preventDefault();
      if (!currentSpellingInfo || spellingResult) return;
      const checked = computeSpellingDiff(spellingInput, currentSpellingInfo);
      setSpellingResult(checked);
      spellingInputRef.current?.blur();
    },
    [currentSpellingInfo, spellingInput, spellingResult]
  );

  const handleRetrySpelling = useCallback(() => {
    resetSpelling();
    window.setTimeout(() => {
      spellingInputRef.current?.focus();
    }, 30);
  }, [resetSpelling]);

  return {
    spellingInput,
    setSpellingInput,
    spellingHintCount,
    spellingResult,
    spellingAutoSpeak,
    setSpellingAutoSpeak,
    spellingInputRef,
    currentSpellingInfo,
    resetSpelling,
    handleSpellingHint,
    handleSubmitSpelling,
    handleRetrySpelling,
  };
}
