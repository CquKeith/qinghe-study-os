import { describe, expect, it } from 'vitest';
import {
  LAN_FSRS_MAX_BATCH_REVIEWS,
  LAN_FSRS_MAX_SYNC_BYTES,
  LanSnapBridgeManager,
} from '../../electron/lanSnapBridge';
import { createFreshFormalStudyState } from '../data/seedData';
import { isFlashcardDue } from '../services/fsrs';
import { formatDateKey } from '../services/planner';
import {
  applyPhoneFsrsReviewsPure,
  buildLanFsrsDueSnapshot,
  mapLanFsrsRatingToNumeric,
} from '../store/slices/flashcardsFeynmanSlice';
import type {
  LanFsrsReviewedEvent,
  LanFsrsReviewItem,
  LanSnapPhotoPayload,
} from '../types';

const TINY_VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('LAN Mobile Companion Bidirectional FSRS Sync', () => {
  it('keeps the morning goal and phone snapshot on the local day across midnight', () => {
    const evening = new Date(2026, 11, 31, 23, 59);
    const morning = new Date(2027, 0, 1, 0, 1);
    const formal = createFreshFormalStudyState(evening);
    const processed = new Set<string>();
    const reviews = formal.flashcards.slice(0, 15).map((card, index) => ({
      reviewId: `midnight-${index}`,
      cardId: card.id,
      rating: 'good' as const,
      reviewedAt: (index < 14 ? evening : morning).toISOString(),
    }));
    const night = applyPhoneFsrsReviewsPure(formal, reviews.slice(0, 14), processed, evening);
    expect(night.result.reviewedToday).toBe(14);
    expect(buildLanFsrsDueSnapshot(night.nextState, morning).reviewedToday).toBe(0);

    const first = applyPhoneFsrsReviewsPure(night.nextState, reviews.slice(14), processed, morning);
    expect(first.result.reviewedToday).toBe(1);
    expect(first.justCompletedMorning).toBe(false);
    expect(first.nextState.heatmapHistory[formatDateKey(evening)].vocabDone).toBe(14);
    expect(first.nextState.heatmapHistory[formatDateKey(morning)].vocabDone).toBe(1);
    expect(buildLanFsrsDueSnapshot(first.nextState, morning).reviewedToday).toBe(1);

    // The phone can also queue both days offline and send them together after midnight.
    const queued = applyPhoneFsrsReviewsPure(formal, reviews, new Set(), morning);
    expect(queued.result.reviewedToday).toBe(1);
    expect(queued.justCompletedMorning).toBe(false);
    expect(queued.nextState.heatmapHistory).toEqual(first.nextState.heatmapHistory);
    expect(queued.nextState.studentProfile.streakDays).toBe(2);
  });

  it('retains same-day progress from a legacy profile without a heatmap entry', () => {
    const now = new Date(2026, 11, 31, 8, 30);
    const state = { ...createFreshFormalStudyState(now), vocabReviewedToday: 14 };
    const result = applyPhoneFsrsReviewsPure(state, [{
      reviewId: 'legacy-15',
      cardId: state.flashcards[0].id,
      rating: 'good',
      reviewedAt: now.toISOString(),
    }], new Set(), now);
    expect(result.justCompletedMorning).toBe(true);
    expect(result.nextState.heatmapHistory[formatDateKey(now)].vocabDone).toBe(15);
    expect(buildLanFsrsDueSnapshot(result.nextState, now).reviewedToday).toBe(15);
  });

  it('serves dual-mode mobile companion HTML with valid JS and zero Tab 1 regression', async () => {
    const receivedPhotos: LanSnapPhotoPayload[] = [];
    const manager = new LanSnapBridgeManager({
      onPhotoReceived: (payload) => receivedPhotos.push(payload),
    });

    const formal = createFreshFormalStudyState();
    const snapshot = buildLanFsrsDueSnapshot(formal, new Date('2026-12-27T08:00:00.000Z'));
    const syncRes = manager.syncDueCards(snapshot);
    expect(syncRes.ok).toBe(true);
    expect(syncRes.dueCount).toBe(snapshot.totalDue);
    expect(syncRes.dueCount).toBeGreaterThan(0);

    const started = await manager.startSession('paper_mistake');
    expect(started.ok).toBe(true);
    expect(started.session).toBeTruthy();

    const session = started.session!;
    const baseUrl = `http://127.0.0.1:${session.port}`;

    try {
      // 1. Mobile companion HTML returns 200 with both Tab 1 & Tab 2 features
      const htmlRes = await fetch(`${baseUrl}/snap?t=${encodeURIComponent(session.token)}`);
      expect(htmlRes.status).toBe(200);
      const html = await htmlRes.text();
      expect(html).toContain('青禾学律');
      expect(html).toContain('capture="environment"');
      expect(html).toContain('/upload?t=');
      expect(html).toContain('/api/fsrs/due?token=');
      expect(html).toContain('/api/fsrs/sync?token=');
      expect(html).toContain('speechSynthesis');
      expect(html).toContain('qh_lan_fsrs_queue_v1');
      expect(html).toContain('重来');
      expect(html).toContain('困难');
      expect(html).toContain('记得');
      expect(html).toContain('简单');

      // Validate embedded mobile <script> parses cleanly without JS syntax errors
      const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
      expect(scriptMatch?.[1]).toBeTruthy();
      expect(() => new Function(scriptMatch![1])).not.toThrow();

      // Default tab override via ?tab=fsrs
      const fsrsTabRes = await fetch(
        `${baseUrl}/snap?t=${encodeURIComponent(session.token)}&tab=fsrs`
      );
      expect(fsrsTabRes.status).toBe(200);
      const fsrsTabHtml = await fsrsTabRes.text();
      expect(fsrsTabHtml).toContain('var DEFAULT_TAB = "fsrs"');

      // 2. Existing Tab 1 photo upload still works seamlessly on the upgraded bridge
      const pngBuf = Buffer.from(TINY_VALID_PNG_BASE64, 'base64');
      const uploadRes = await fetch(
        `${baseUrl}/upload?t=${encodeURIComponent(session.token)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'image/png',
            'X-File-Name': encodeURIComponent('mistake-check.png'),
          },
          body: pngBuf,
        }
      );
      expect(uploadRes.status).toBe(200);
      expect(receivedPhotos).toHaveLength(1);
      expect(receivedPhotos[0].fileName).toBe('mistake-check.png');
    } finally {
      await manager.stopSession();
    }
  });

  it('enforces token auth, strict payload validation, limits, and reviewId idempotency on /api/fsrs/*', async () => {
    const receivedEvents: LanFsrsReviewedEvent[] = [];
    const manager = new LanSnapBridgeManager({
      onFsrsReviewed: (evt) => receivedEvents.push(evt),
    });

    const fixedNow = new Date('2026-12-27T09:00:00.000Z');
    const formal = createFreshFormalStudyState();
    const initialSnapshot = buildLanFsrsDueSnapshot(formal, fixedNow);
    expect(initialSnapshot.cards.length).toBeGreaterThanOrEqual(4);
    manager.syncDueCards(initialSnapshot);

    const started = await manager.startSession('fsrs_flashcards');
    expect(started.ok).toBe(true);
    const session = started.session!;
    const baseUrl = `http://127.0.0.1:${session.port}`;
    const wrongToken = session.token.startsWith('a')
      ? `b${session.token.slice(1)}`
      : `a${session.token.slice(1)}`;

    try {
      // --- Auth checks on GET /api/fsrs/due ---
      const dueNoToken = await fetch(`${baseUrl}/api/fsrs/due`);
      expect(dueNoToken.status).toBe(401);

      const dueWrongToken = await fetch(
        `${baseUrl}/api/fsrs/due?token=${encodeURIComponent(wrongToken)}`
      );
      expect(dueWrongToken.status).toBe(403);

      const dueShortToken = await fetch(`${baseUrl}/api/fsrs/due?token=short`);
      expect(dueShortToken.status).toBe(403);

      const dueValidRes = await fetch(
        `${baseUrl}/api/fsrs/due?token=${encodeURIComponent(session.token)}`
      );
      expect(dueValidRes.status).toBe(200);
      const dueJson = (await dueValidRes.json()) as {
        ok: boolean;
        cards: Array<{ id: string; front: string; intervals?: Record<string, string> }>;
        totalDue: number;
        remainingDue: number;
        reviewedToday: number;
      };
      expect(dueJson.ok).toBe(true);
      expect(dueJson.cards.length).toBe(initialSnapshot.cards.length);
      expect(dueJson.remainingDue).toBe(initialSnapshot.totalDue);
      expect(dueJson.cards[0].intervals?.good).toBeTruthy();

      // --- Auth checks on POST /api/fsrs/sync ---
      const sampleReview: LanFsrsReviewItem = {
        reviewId: 'rev-auth-check-1',
        cardId: initialSnapshot.cards[0].id,
        rating: 'good',
        reviewedAt: fixedNow.toISOString(),
      };

      const syncNoToken = await fetch(`${baseUrl}/api/fsrs/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviews: [sampleReview] }),
      });
      expect(syncNoToken.status).toBe(401);

      const syncWrongQueryToken = await fetch(
        `${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(wrongToken)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviews: [sampleReview] }),
        }
      );
      expect(syncWrongQueryToken.status).toBe(403);

      const syncWrongBodyToken = await fetch(`${baseUrl}/api/fsrs/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: wrongToken, reviews: [sampleReview] }),
      });
      expect(syncWrongBodyToken.status).toBe(403);

      // --- Malformed payload rejection (400) & oversize rejection (413) ---
      const syncBadJson = await fetch(
        `${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(session.token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{invalid-json',
        }
      );
      expect(syncBadJson.status).toBe(400);

      const syncMissingReviews = await fetch(
        `${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(session.token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hello: 'world' }),
        }
      );
      expect(syncMissingReviews.status).toBe(400);

      const syncInvalidRating = await fetch(
        `${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(session.token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reviews: [
              {
                reviewId: 'rev-bad-rating',
                cardId: initialSnapshot.cards[0].id,
                rating: 'perfect',
                reviewedAt: fixedNow.toISOString(),
              },
            ],
          }),
        }
      );
      expect(syncInvalidRating.status).toBe(400);

      const syncBadTimestamp = await fetch(
        `${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(session.token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reviews: [
              {
                reviewId: 'rev-bad-ts',
                cardId: initialSnapshot.cards[0].id,
                rating: 'good',
                reviewedAt: 'not-a-date',
              },
            ],
          }),
        }
      );
      expect(syncBadTimestamp.status).toBe(400);

      const overBatchLimitReviews = Array.from(
        { length: LAN_FSRS_MAX_BATCH_REVIEWS + 1 },
        (_, idx) => ({
          reviewId: `rev-overflow-${idx}`,
          cardId: initialSnapshot.cards[0].id,
          rating: 'good',
          reviewedAt: fixedNow.toISOString(),
        })
      );
      const syncTooMany = await fetch(
        `${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(session.token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviews: overBatchLimitReviews }),
        }
      );
      expect(syncTooMany.status).toBe(400);

      const oversizedPayload = JSON.stringify({
        reviews: [],
        padding: 'x'.repeat(LAN_FSRS_MAX_SYNC_BYTES + 1024),
      });
      const syncOversized = await fetch(
        `${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(session.token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: oversizedPayload,
        }
      );
      expect(syncOversized.status).toBe(413);

      // Zero callbacks fired on all rejected attempts
      expect(receivedEvents).toHaveLength(0);

      // --- Valid sync (200) + callback + remainingDue update ---
      const batch1: LanFsrsReviewItem[] = [
        {
          reviewId: 'rev-sync-1',
          cardId: initialSnapshot.cards[0].id,
          rating: 'good',
          reviewedAt: fixedNow.toISOString(),
        },
        {
          reviewId: 'rev-sync-2',
          cardId: initialSnapshot.cards[1].id,
          rating: 'easy',
          reviewedAt: fixedNow.toISOString(),
        },
      ];
      const okSync1 = await fetch(
        `${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(session.token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviews: batch1 }),
        }
      );
      expect(okSync1.status).toBe(200);
      const okJson1 = (await okSync1.json()) as {
        ok: boolean;
        accepted: number;
        duplicate: number;
        remainingDue: number;
      };
      expect(okJson1.ok).toBe(true);
      expect(okJson1.accepted).toBe(2);
      expect(okJson1.duplicate).toBe(0);
      expect(okJson1.remainingDue).toBe(initialSnapshot.totalDue - 2);
      expect(receivedEvents).toHaveLength(1);
      expect(receivedEvents[0].reviews).toHaveLength(2);

      // --- Idempotent duplicate reviewId handling (both cross-batch & intra-batch) ---
      const batch2: LanFsrsReviewItem[] = [
        batch1[0], // duplicate from batch1
        batch1[1], // duplicate from batch1
        {
          reviewId: 'rev-sync-3',
          cardId: initialSnapshot.cards[2].id,
          rating: 'again',
          reviewedAt: fixedNow.toISOString(),
        },
        {
          reviewId: 'rev-sync-3', // duplicate within same batch
          cardId: initialSnapshot.cards[2].id,
          rating: 'again',
          reviewedAt: fixedNow.toISOString(),
        },
      ];
      const okSync2 = await fetch(`${baseUrl}/api/fsrs/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ reviews: batch2 }),
      });
      expect(okSync2.status).toBe(200);
      const okJson2 = (await okSync2.json()) as {
        ok: boolean;
        accepted: number;
        duplicate: number;
        remainingDue: number;
      };
      expect(okJson2.ok).toBe(true);
      expect(okJson2.accepted).toBe(1);
      expect(okJson2.duplicate).toBe(3);
      expect(okJson2.remainingDue).toBe(initialSnapshot.totalDue - 3);
      expect(receivedEvents).toHaveLength(2);
      expect(receivedEvents[1].reviews.map((r) => r.reviewId)).toEqual(['rev-sync-3']);

      // Confirm GET /api/fsrs/due immediately reflects decreased remainingDue
      const dueAfterRes = await fetch(
        `${baseUrl}/api/fsrs/due?token=${encodeURIComponent(session.token)}`
      );
      expect(dueAfterRes.status).toBe(200);
      const dueAfterJson = (await dueAfterRes.json()) as { remainingDue: number };
      expect(dueAfterJson.remainingDue).toBe(initialSnapshot.totalDue - 3);
    } finally {
      await manager.stopSession();
    }

    // Port must be cleanly torn down after stopSession()
    await expect(
      fetch(`${baseUrl}/api/fsrs/due?token=${encodeURIComponent(session.token)}`)
    ).rejects.toThrow();
  });

  it('merges phone FSRS reviews idempotently into store state, updates stats/streak, and closes bidirectional loop', async () => {
    expect(mapLanFsrsRatingToNumeric('again')).toBe(1);
    expect(mapLanFsrsRatingToNumeric('hard')).toBe(2);
    expect(mapLanFsrsRatingToNumeric('good')).toBe(3);
    expect(mapLanFsrsRatingToNumeric('easy')).toBe(4);

    const fixedNow = new Date('2026-12-27T10:30:00.000Z');
    const todayKey = formatDateKey(fixedNow);
    const initialState = createFreshFormalStudyState();
    const initialDueCount = initialState.flashcards.filter((c) =>
      isFlashcardDue(c, fixedNow)
    ).length;
    expect(initialDueCount).toBeGreaterThanOrEqual(4);
    expect(initialState.vocabReviewedToday).toBe(0);
    expect(initialState.studentProfile.streakDays).toBe(0);

    const [c0, c1, c2, c3] = initialState.flashcards;
    const processedSet = new Set<string>();

    const reviews: LanFsrsReviewItem[] = [
      {
        reviewId: 'store-rev-1',
        cardId: c0.id,
        rating: 'again',
        reviewedAt: fixedNow.toISOString(),
      },
      {
        reviewId: 'store-rev-2',
        cardId: c1.id,
        rating: 'hard',
        reviewedAt: fixedNow.toISOString(),
      },
      {
        reviewId: 'store-rev-3',
        cardId: c2.id,
        rating: 'good',
        reviewedAt: fixedNow.toISOString(),
      },
      {
        reviewId: 'store-rev-4',
        cardId: c3.id,
        rating: 'easy',
        reviewedAt: fixedNow.toISOString(),
      },
      {
        reviewId: 'store-rev-missing',
        cardId: 'non-existent-card-id',
        rating: 'good',
        reviewedAt: fixedNow.toISOString(),
      },
    ];

    const firstMerge = applyPhoneFsrsReviewsPure(
      initialState,
      reviews,
      processedSet,
      fixedNow
    );

    expect(firstMerge.result.accepted).toBe(4);
    expect(firstMerge.result.duplicate).toBe(0);
    expect(firstMerge.result.ignored).toBe(1);
    expect(firstMerge.result.remainingDue).toBe(initialDueCount - 4);
    expect(firstMerge.result.reviewedToday).toBe(4);
    expect(firstMerge.nextState.vocabReviewedToday).toBe(4);
    expect(firstMerge.nextState.heatmapHistory[todayKey]?.vocabDone).toBe(4);
    expect(firstMerge.nextState.studentProfile.streakDays).toBe(1);

    const updated0 = firstMerge.nextState.flashcards.find((c) => c.id === c0.id)!;
    const updated1 = firstMerge.nextState.flashcards.find((c) => c.id === c1.id)!;
    const updated2 = firstMerge.nextState.flashcards.find((c) => c.id === c2.id)!;
    const updated3 = firstMerge.nextState.flashcards.find((c) => c.id === c3.id)!;

    expect(updated0.fsrs.state).toBe('relearning');
    expect(updated0.fsrs.lapses).toBe(c0.fsrs.lapses + 1);
    expect(updated0.fsrs.reps).toBe(c0.fsrs.reps + 1);
    expect(updated1.fsrs.reps).toBe(c1.fsrs.reps + 1);
    expect(updated2.fsrs.state).toBe('review');
    expect(updated3.fsrs.stability).toBeGreaterThan(updated2.fsrs.stability);
    expect(updated2.fsrs.stability).toBeGreaterThan(updated1.fsrs.stability);
    expect(isFlashcardDue(updated2, fixedNow)).toBe(false);
    expect(isFlashcardDue(updated3, fixedNow)).toBe(false);

    // Replaying the exact same reviewIds must be 100% idempotent
    const replayMerge = applyPhoneFsrsReviewsPure(
      firstMerge.nextState,
      reviews,
      processedSet,
      fixedNow
    );
    expect(replayMerge.result.accepted).toBe(0);
    expect(replayMerge.result.duplicate).toBe(5);
    expect(replayMerge.nextState).toBe(firstMerge.nextState);
    expect(replayMerge.nextState.vocabReviewedToday).toBe(4);
    expect(replayMerge.nextState.studentProfile.streakDays).toBe(1);

    // Bidirectional closure: push updated desktop state back to LAN Bridge and verify mobile GET
    const manager = new LanSnapBridgeManager();
    const updatedSnapshot = buildLanFsrsDueSnapshot(firstMerge.nextState, fixedNow);
    manager.syncDueCards(updatedSnapshot);
    const started = await manager.startSession('paper_mistake');
    expect(started.ok).toBe(true);
    const session = started.session!;
    try {
      const dueRes = await fetch(
        `http://127.0.0.1:${session.port}/api/fsrs/due?token=${encodeURIComponent(session.token)}`
      );
      expect(dueRes.status).toBe(200);
      const duePayload = (await dueRes.json()) as {
        remainingDue: number;
        reviewedToday: number;
        streakDays: number;
        cards: Array<{ id: string }>;
      };
      expect(duePayload.remainingDue).toBe(initialDueCount - 4);
      expect(duePayload.reviewedToday).toBe(4);
      expect(duePayload.streakDays).toBe(1);
      expect(duePayload.cards.some((c) => c.id === c2.id)).toBe(false);
      expect(duePayload.cards.some((c) => c.id === c3.id)).toBe(false);
    } finally {
      await manager.stopSession();
    }
  });
});
