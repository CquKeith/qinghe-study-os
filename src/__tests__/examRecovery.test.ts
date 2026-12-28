import { describe, expect, it } from 'vitest';
import { createFreshFormalStudyState } from '../data/seedData';
import { assembleAfterClassQuiz, assembleFullMockExam } from '../services/fsrs';
import { hasMeaningfulUserProgress, hydrateStoredState } from '../services/storage';
import { createMockDraft, remainingMockMs, toggleMockClock } from '../services/fullMockDraft';

const state = createFreshFormalStudyState();
const paper = assembleFullMockExam('politics_100', state.questions, state.nodes);
const first = paper.questions[0].id;
const now = Date.now();
const duration = paper.durationMinutes * 60_000;
const draft = createMockDraft(paper, state.profileMode, now);

describe('exam recovery', () => {
  it('charges elapsed time while closed, freezes explicit pauses, and never goes negative', () => {
    expect(remainingMockMs(draft, now + 1234)).toBe(duration - 1234);
    const paused = toggleMockClock(draft, now + 1234);
    expect(remainingMockMs(paused, now + duration)).toBe(duration - 1234);
    const resumed = toggleMockClock(paused, now + duration);
    expect(remainingMockMs(resumed, now + duration + 1000)).toBe(duration - 2234);
    expect(remainingMockMs(resumed, now + 2 * duration)).toBe(0);
    expect(remainingMockMs(draft, now - 60000)).toBe(duration);
  });

  it('round-trips the exact paper, answers, images, position and marks in the current profile', () => {
    const fullMockDraft = {
      ...draft,
      currentIdx: 1,
      answers: { [first]: 'A' },
      images: { [first]: { source: 'upload' as const, dataUrl: 'data:image/png;base64,YQ==', fileName: 'a.png' } },
      flaggedIds: [first],
    };
    const restored = hydrateStoredState(JSON.parse(JSON.stringify({ ...state, fullMockDraft })));
    expect(restored.fullMockDraft).toEqual(fullMockDraft);
    expect(hasMeaningfulUserProgress(restored)).toBe(true);
    expect(restored.fullMockReports).toHaveLength(0);
    expect(hydrateStoredState({ ...state, profileMode: 'demo', fullMockDraft }).fullMockDraft).toBeUndefined();
    expect(hydrateStoredState({ ...state, fullMockDraft: { ...draft, profileMode: 'demo' } }).fullMockDraft).toBeUndefined();
  });

  it('does not offer malformed saved papers and recovers interrupted grading as editable', () => {
    const activeQuiz = assembleAfterClassQuiz(state.nodes[0], state.questions, 80);
    activeQuiz.status = 'grading';
    const restored = hydrateStoredState({ ...state, activeQuiz, fullMockDraft: { ...draft, currentIdx: -1 } });
    expect(restored.activeQuiz).toEqual({ ...activeQuiz, status: 'in_progress' });
    expect(restored.fullMockDraft).toBeUndefined();
    expect(hydrateStoredState({ ...state, fullMockDraft: { ...draft, paper: { ...paper, questions: [] } } }).fullMockDraft).toBeUndefined();
  });
});
