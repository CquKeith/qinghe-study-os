import { useEffect } from 'react';
import type { FlashcardItem, FSRSRating } from '../../../types';
import { isEditableElement } from './flashcardHelpers';
import type { FlashcardStudyMode, SpellingCheckResult } from './types';

export interface UseFlashcardKeyboardOptions {
  anyLocalModalOpen: boolean;
  globalOverlayBlocked: boolean;
  currentCard: FlashcardItem | null;
  studyMode: FlashcardStudyMode;
  isFlipped: boolean;
  spellingResult: SpellingCheckResult | null;
  onCloseLocalModals: () => void;
  onToggleFlip: () => void;
  onSpeakCurrentCard: () => void;
  onRate: (rating: FSRSRating) => void;
  onStepQueue: (direction: 'prev' | 'next') => void;
}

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

export function useFlashcardKeyboard({
  anyLocalModalOpen,
  globalOverlayBlocked,
  currentCard,
  studyMode,
  isFlipped,
  spellingResult,
  onCloseLocalModals,
  onToggleFlip,
  onSpeakCurrentCard,
  onRate,
  onStepQueue,
}: UseFlashcardKeyboardOptions): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (anyLocalModalOpen) {
        if (event.key === 'Escape') {
          onCloseLocalModals();
        }
        return;
      }

      if (globalOverlayBlocked) return;
      if (
        typeof document !== 'undefined' &&
        document.querySelector('[role="dialog"][aria-modal="true"]')
      ) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (
        isEditableElement(event.target) ||
        (typeof document !== 'undefined' &&
          isEditableElement(document.activeElement))
      ) {
        return;
      }
      if (!currentCard) return;

      if (studyMode === 'spelling') {
        if (!spellingResult) return;
        const lowerKey = event.key.toLowerCase();
        if (lowerKey === 'r') {
          if (event.repeat) return;
          event.preventDefault();
          onSpeakCurrentCard();
          return;
        }
        const mappedRating = RATING_KEY_MAP[lowerKey];
        if (mappedRating) {
          if (event.repeat) return;
          event.preventDefault();
          onRate(mappedRating);
          return;
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          onStepQueue('next');
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          onStepQueue('prev');
        }
        return;
      }

      if (event.code === 'Space' || event.key === ' ') {
        if (event.repeat) return;
        event.preventDefault();
        onToggleFlip();
        return;
      }

      const lowerKey = event.key.toLowerCase();
      if (lowerKey === 'r') {
        if (event.repeat) return;
        event.preventDefault();
        onSpeakCurrentCard();
        return;
      }

      const mappedRating = RATING_KEY_MAP[lowerKey];
      if (isFlipped && mappedRating) {
        if (event.repeat) return;
        event.preventDefault();
        onRate(mappedRating);
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onStepQueue('next');
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onStepQueue('prev');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    anyLocalModalOpen,
    currentCard,
    globalOverlayBlocked,
    isFlipped,
    onCloseLocalModals,
    onRate,
    onSpeakCurrentCard,
    onStepQueue,
    onToggleFlip,
    spellingResult,
    studyMode,
  ]);
}
