import type { FullMockDraft, FullMockExamPaper, ProfileMode } from '../types';

export function createMockDraft(
  paper: FullMockExamPaper, profileMode: ProfileMode, now = Date.now()
): FullMockDraft {
  return {
    paper, profileMode, currentIdx: 0, answers: {}, images: {}, flaggedIds: [],
    clock: { deadline: now + paper.durationMinutes * 60_000 },
  };
}

// A live exam keeps counting through tab suspension or a reload. Persisting the
// deadline also avoids serializing the entire question bank on every timer tick.
export function remainingMockMs({ clock, paper }: FullMockDraft, now = Date.now()) {
  const left = 'pausedMs' in clock ? clock.pausedMs : clock.deadline - now;
  return Math.max(0, Math.min(paper.durationMinutes * 60_000, left));
}

export function toggleMockClock(draft: FullMockDraft, now = Date.now()): FullMockDraft {
  const left = remainingMockMs(draft, now);
  const clock = 'pausedMs' in draft.clock ? { deadline: now + left } : { pausedMs: left };
  return { ...draft, clock };
}
