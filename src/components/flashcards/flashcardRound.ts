import { formatDateKey } from '../../services/planner';
import type { FlashcardItem } from '../../types';

export const ROUND_SIZE = 15;

export function buildFlashcardRound(
  deckCards: FlashcardItem[],
  dueCards: FlashcardItem[],
  todayKey: string
) {
  // Rebuild from saved cards, so a reload needs no separate per-profile queue.
  let completed = 0;
  const retryIds: string[] = [];
  for (const { id, fsrs } of deckCards) {
    if (!fsrs.lastReviewedAt || formatDateKey(new Date(fsrs.lastReviewedAt)) !== todayKey) continue;
    if (fsrs.state === 'relearning') retryIds.push(id);
    else completed++;
  }

  // A retry may also be due after 12 hours. Keep it only once, ahead of new cards.
  const pending = new Set(retryIds);
  const done = completed % ROUND_SIZE;
  for (const card of dueCards) {
    if (pending.size + done >= ROUND_SIZE) break;
    pending.add(card.id);
  }
  return { ids: [...pending], retryIds, done };
}
