import { describe, expect, it } from 'vitest';
import { buildFlashcardRound } from '../components/flashcards/flashcardRound';
import { createFreshFormalStudyState } from '../data/seedData';
import { isFlashcardDue, reviewFlashcard } from '../services/fsrs';
import { formatDateKey } from '../services/planner';
import { applyPhoneFsrsReviewsPure } from '../store/slices/flashcardsFeynmanSlice';
import type { FlashcardItem } from '../types';

const now = new Date(2026, 11, 31, 0, 15);
const cards = createFreshFormalStudyState(now).flashcards.filter((c) => c.deck === 'english_vocab');

function resume(deck: FlashcardItem[], at = now) {
  return buildFlashcardRound(deck, deck.filter((c) => isFlashcardDue(c, at)), formatDateKey(at));
}

describe('flashcard rounds', () => {
  it('restores a forgotten card and two completed cards after leaving or reloading', () => {
    const [again, second, third, ...rest] = cards;
    const deck = [
      reviewFlashcard(again, 1, now),
      reviewFlashcard(second, 3, now),
      reviewFlashcard(third, 2, now),
      ...rest,
    ];
    const round = resume(deck);
    expect(round.done).toBe(2);
    expect(round.retryIds).toEqual([again.id]);
    expect(round.ids).toEqual([again.id, ...rest.slice(0, 12).map((c) => c.id)]);
    expect(resume(deck, new Date(2026, 11, 31, 17)).ids).toEqual(round.ids);
  });

  it('counts a card once per local day without discarding retry ratings', () => {
    const initial = createFreshFormalStudyState(now);
    const processed = new Set<string>();
    const retry = {
      reviewId: 'retry-1',
      cardId: cards[0].id,
      rating: 'again' as const,
      reviewedAt: now.toISOString(),
    };
    const attempts = [
      ...cards.slice(0, 14).map((card) => ({ ...retry, reviewId: card.id, cardId: card.id })),
      retry,
    ];
    const { nextState, justCompletedMorning } = applyPhoneFsrsReviewsPure(initial, attempts, processed, now);
    expect(nextState.vocabReviewedToday).toBe(14);
    expect(justCompletedMorning).toBe(false);
    expect(nextState.flashcards.find((c) => c.id === retry.cardId)?.fsrs.reps).toBe(2);

    const later = new Date(2026, 11, 31, 21);
    const good = { ...retry, reviewId: 'good', rating: 'good' as const, reviewedAt: later.toISOString() };
    const again = applyPhoneFsrsReviewsPure(nextState, [good], processed, later);
    expect(again.result.reviewedToday).toBe(14);
    expect(again.nextState.heatmapHistory[formatDateKey(now)].vocabDone).toBe(14);
    const tomorrow = new Date(2027, 0, 1, 1);
    const next = applyPhoneFsrsReviewsPure(again.nextState, [
      { ...good, reviewId: 'later', reviewedAt: tomorrow.toISOString() },
    ], processed, tomorrow);
    expect(next.result.reviewedToday).toBe(1);
  });

  it('starts a new round after 15 cards and resets progress at local midnight', () => {
    const deck = cards.map((c, i) => i < 15 ? reviewFlashcard(c, 3, now) : c);
    expect(resume(deck).done).toBe(0);
    expect(resume(deck).ids).toEqual(cards.slice(15, 30).map((c) => c.id));
    const late = new Date(2026, 11, 31, 23, 59);
    deck[15] = reviewFlashcard(deck[15], 1, late);
    deck[16] = reviewFlashcard(deck[16], 3, late);
    expect(resume(deck, late).done).toBe(1);
    const next = resume(deck, new Date(2027, 0, 1, 0, 1));
    expect(next.done).toBe(0);
    expect(next.retryIds).toEqual([]);
    expect(next.ids[0]).toBe(deck[17].id);
    expect(resume(deck, new Date(2027, 0, 1, 13)).ids[0]).toBe(deck[15].id);
  });
});
