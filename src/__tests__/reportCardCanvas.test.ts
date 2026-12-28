import { describe, expect, it, vi } from 'vitest';
import {
  createDemoStudyState,
  createFreshFormalStudyState,
} from '../data/seedData';
import {
  REPORT_CANVAS_LOGICAL_HEIGHT,
  REPORT_CANVAS_LOGICAL_WIDTH,
  REPORT_CANVAS_SCALE,
  buildBrotherWeeklyNote,
  buildWeeklyReportFileName,
  computeWeeklyReportMetrics,
  copyWeeklyReportToClipboard,
  exportWeeklyReportPng,
  renderWeeklyReportToCanvas,
  type CanvasLike,
  type ReportCardTheme,
  type WeeklyReportMetrics,
} from '../services/reportCardCanvas';
import type { BotanicalStageId, StudyAppState } from '../types';

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;
const AI_PURPLE_HEX_REGEX = /#(7c3aed|8b5cf6|a855f7|9333ea|6366f1|4f46e5|c084fc)/i;

function assertNoNaNDeep(value: unknown, path = 'root'): void {
  if (typeof value === 'number') {
    expect(Number.isNaN(value), `Unexpected NaN at ${path}`).toBe(false);
    expect(Number.isFinite(value), `Unexpected non-finite number at ${path}`).toBe(true);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoNaNDeep(item, `${path}[${idx}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, val] of Object.entries(value)) {
      assertNoNaNDeep(val, `${path}.${key}`);
    }
  }
}

interface RecordedCanvasCall {
  op: string;
  args: unknown[];
}

interface MockCanvasHarness {
  canvas: CanvasLike;
  calls: RecordedCanvasCall[];
  drawnTexts: string[];
  fillStyles: string[];
  strokeStyles: string[];
}

function createMockCanvasHarness(): MockCanvasHarness {
  const calls: RecordedCanvasCall[] = [];
  const drawnTexts: string[] = [];
  const fillStyles: string[] = [];
  const strokeStyles: string[] = [];

  let _fillStyle = '#000000';
  let _strokeStyle = '#000000';
  let _font = '12px sans-serif';
  let _lineWidth = 1;
  let _lineCap: CanvasLineCap = 'butt';
  let _lineJoin: CanvasLineJoin = 'miter';
  let _textAlign: CanvasTextAlign = 'left';
  let _textBaseline: CanvasTextBaseline = 'alphabetic';
  let _globalAlpha = 1;

  const ctx = {
    get fillStyle() {
      return _fillStyle;
    },
    set fillStyle(val: string) {
      _fillStyle = String(val);
      fillStyles.push(_fillStyle);
    },
    get strokeStyle() {
      return _strokeStyle;
    },
    set strokeStyle(val: string) {
      _strokeStyle = String(val);
      strokeStyles.push(_strokeStyle);
    },
    get font() {
      return _font;
    },
    set font(val: string) {
      _font = String(val);
    },
    get lineWidth() {
      return _lineWidth;
    },
    set lineWidth(val: number) {
      _lineWidth = val;
    },
    get lineCap() {
      return _lineCap;
    },
    set lineCap(val: CanvasLineCap) {
      _lineCap = val;
    },
    get lineJoin() {
      return _lineJoin;
    },
    set lineJoin(val: CanvasLineJoin) {
      _lineJoin = val;
    },
    get textAlign() {
      return _textAlign;
    },
    set textAlign(val: CanvasTextAlign) {
      _textAlign = val;
    },
    get textBaseline() {
      return _textBaseline;
    },
    set textBaseline(val: CanvasTextBaseline) {
      _textBaseline = val;
    },
    get globalAlpha() {
      return _globalAlpha;
    },
    set globalAlpha(val: number) {
      _globalAlpha = val;
    },
    save: () => calls.push({ op: 'save', args: [] }),
    restore: () => calls.push({ op: 'restore', args: [] }),
    scale: (x: number, y: number) => calls.push({ op: 'scale', args: [x, y] }),
    fillRect: (x: number, y: number, w: number, h: number) =>
      calls.push({ op: 'fillRect', args: [x, y, w, h] }),
    beginPath: () => calls.push({ op: 'beginPath', args: [] }),
    closePath: () => calls.push({ op: 'closePath', args: [] }),
    moveTo: (x: number, y: number) => calls.push({ op: 'moveTo', args: [x, y] }),
    lineTo: (x: number, y: number) => calls.push({ op: 'lineTo', args: [x, y] }),
    quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) =>
      calls.push({ op: 'quadraticCurveTo', args: [cpx, cpy, x, y] }),
    bezierCurveTo: (
      cp1x: number,
      cp1y: number,
      cp2x: number,
      cp2y: number,
      x: number,
      y: number
    ) => calls.push({ op: 'bezierCurveTo', args: [cp1x, cp1y, cp2x, cp2y, x, y] }),
    arc: (
      x: number,
      y: number,
      r: number,
      sAngle: number,
      eAngle: number
    ) => calls.push({ op: 'arc', args: [x, y, r, sAngle, eAngle] }),
    fill: () => calls.push({ op: 'fill', args: [] }),
    stroke: () => calls.push({ op: 'stroke', args: [] }),
    fillText: (text: string, x: number, y: number) => {
      drawnTexts.push(String(text));
      calls.push({ op: 'fillText', args: [text, x, y] });
    },
    measureText: (text: string) => ({
      width: Array.from(String(text)).reduce(
        (sum, ch) => sum + (/[\u4e00-\u9fff]/.test(ch) ? 12 : 7),
        0
      ),
    }),
  } as unknown as CanvasRenderingContext2D;

  // 1x1 transparent PNG base64
  const stubPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  const canvas: CanvasLike = {
    width: 0,
    height: 0,
    getContext(id: '2d') {
      return id === '2d' ? ctx : null;
    },
    toDataURL: () => `data:image/png;base64,${stubPngBase64}`,
    toBlob: (cb) => {
      cb(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
    },
  };

  return { canvas, calls, drawnTexts, fillStyles, strokeStyles };
}

/**
 * Helper to create a clean active state with healthy FSRS memory and customizable
 * weekly focus, mistakes, and subject masteries to test every recommendation branch.
 */
function buildHealthyActiveState(now: Date): StudyAppState {
  const base = createFreshFormalStudyState(now);
  const recentIso = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
  const futureIso = new Date(now.getTime() + 14 * 86_400_000).toISOString();

  // Populate 6 active study days in the past 7 days (total 1260 min = 21.0h vs 1440 min target = 88%)
  const heatmapHistory: StudyAppState['heatmapHistory'] = {};
  for (let offset = -5; offset <= 0; offset += 1) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    heatmapHistory[key] = {
      focusMinutes: 210,
      tasksDone: 4,
      quizzesDone: offset === 0 ? 1 : 0,
      vocabDone: 25,
      breakages: 0,
    };
  }

  return {
    ...base,
    studentProfile: {
      ...base.studentProfile,
      streakDays: 18,
      disciplineScore: 96,
    },
    heatmapHistory,
    vocabReviewedToday: 25,
    nodes: base.nodes.map((n) => ({
      ...n,
      mastery: 84,
      fsrs: {
        ...n.fsrs,
        stability: 14,
        reps: 4,
        lapses: 0,
        state: 'review',
        lastReviewedAt: recentIso,
        nextReviewAt: futureIso,
      },
    })),
    flashcards: base.flashcards.map((c, idx) =>
      idx < 40
        ? {
            ...c,
            fsrs: {
              ...c.fsrs,
              stability: 9,
              reps: 3,
              lapses: 0,
              state: 'review',
              lastReviewedAt: recentIso,
              nextReviewAt: futureIso,
            },
          }
        : c
    ),
    mistakes: [
      {
        id: 'm-cleared-1',
        questionId: base.questions[0]?.id || 'q-m2-1',
        courseId: 'course-math2',
        nodeId: base.nodes[0]?.id || 'node-m2-1',
        wrongAnswer: 'A',
        errorTag: '计算失误',
        reasonTag: 'calculation_slip',
        aiDiagnosis: '已复盘订正',
        wrongCount: 1,
        resolved: true,
        lastWrongAt: recentIso,
        nextReviewAt: futureIso,
      },
    ],
  };
}

describe('Weekly Report Metrics Engine (computeWeeklyReportMetrics)', () => {
  const fixedNow = new Date('2026-12-27T10:00:00');

  it('previews only the last seven local dates and the learner’s own note', () => {
    const state = createFreshFormalStudyState(fixedNow);
    state.studentProfile.name = 'private-name';
    state.webhookConfig.guardianName = 'private-guardian';
    state.heatmapHistory['2026-12-21'] = {
      focusMinutes: 35, tasksDone: 2, quizzesDone: 1, vocabDone: 4, breakages: 81,
    };
    state.heatmapHistory['2026-12-20'] = {
      focusMinutes: 300, tasksDone: 6, quizzesDone: 4, vocabDone: 33, breakages: 0,
    };
    const metrics = computeWeeklyReportMetrics(state, fixedNow);
    const preview = buildBrotherWeeklyNote(metrics, '  想一起复习积分。 ');
    expect(preview).toContain('2026-12-21 至 2026-12-27');
    expect(preview).toContain('35 分钟');
    expect(preview).toContain('2 项任务和 1 次测验');
    expect(preview).toContain('4 张闪卡');
    expect(preview.endsWith('想一起复习积分。')).toBe(true);
    expect(preview).not.toMatch(/private|81|破戒|南京大学/);
    expect(buildBrotherWeeklyNote(metrics, '  ')).toBe(preview.split('\n').slice(0, 2).join('\n'));
  });

  it('computes fresh formal zero-record state with strictly 0 NaN and warm zero_start copy', () => {
    const formal = createFreshFormalStudyState(fixedNow);
    const metrics = computeWeeklyReportMetrics(formal, fixedNow);

    assertNoNaNDeep(metrics);

    expect(metrics.isZeroStart).toBe(true);
    expect(metrics.weeklyFocusMinutes).toBe(0);
    expect(metrics.weeklyFocusHours).toBe(0);
    expect(metrics.weeklyActiveDays).toBe(0);
    expect(metrics.weeklyTargetPct).toBe(0);
    expect(metrics.streakDays).toBe(0);
    expect(metrics.flashcardsReviewedThisWeek).toBe(0);
    expect(metrics.flashcardsMastered).toBe(0);
    expect(metrics.mistakesTotal).toBe(0);
    expect(metrics.mistakesCleared).toBe(0);
    expect(metrics.mistakesPending).toBe(0);
    expect(metrics.overallMasteryPct).toBe(0);

    // 51-week calendar & countdown
    expect(metrics.totalWeeks).toBe(51);
    expect(metrics.currentWeekNumber).toBeGreaterThanOrEqual(1);
    expect(metrics.currentWeekNumber).toBeLessThanOrEqual(51);
    expect(metrics.weekBadgeLabel).toBe(`第 W${metrics.currentWeekNumber} 周 / 51`);
    expect(metrics.daysUntilExam).toBeGreaterThan(300);

    // Four canonical subjects all present at 0%
    expect(metrics.subjectMasteries).toHaveLength(4);
    expect(metrics.subjectMasteries.map((s) => s.shortName)).toEqual([
      '数学二',
      '英语一',
      '南大生物',
      '政治',
    ]);
    for (const s of metrics.subjectMasteries) {
      expect(s.masteryPct).toBe(0);
      expect(s.totalNodes).toBeGreaterThan(0);
    }

    // Botanical seed stage at 0%
    expect(metrics.botanical.species).toBe('arabidopsis');
    expect(metrics.botanical.speciesName).toBe('拟南芥');
    expect(metrics.botanical.stageId).toBe('seed');
    expect(metrics.botanical.stageName).toBe('萌发期');
    expect(metrics.botanical.growthPoints).toBe(0);
    expect(metrics.botanical.overallProgressPct).toBe(0);
    expect(metrics.botanical.vitality).toBe('hydrated');

    // Warm, encouraging zero-start recommendation with zero Emoji
    expect(metrics.nextWeekTopAction.category).toBe('zero_start');
    expect(metrics.nextWeekTopAction.title).toContain('番茄');
    expect(EMOJI_REGEX.test(metrics.nextWeekTopAction.title)).toBe(false);
    expect(EMOJI_REGEX.test(metrics.nextWeekTopAction.detail)).toBe(false);
    expect(EMOJI_REGEX.test(metrics.closingQuote)).toBe(false);
  });

  it('computes rich loaded demo state accurately across all KPIs, subjects, and botanical growth', () => {
    const demo = createDemoStudyState(fixedNow);
    demo.botanicalSpecies = 'rice';
    // Resolve 2 sample mistakes to verify cleared vs pending accounting
    demo.mistakes[0] = { ...demo.mistakes[0], resolved: true };
    demo.mistakes[1] = { ...demo.mistakes[1], resolved: true };

    const metrics = computeWeeklyReportMetrics(demo, fixedNow);
    assertNoNaNDeep(metrics);

    expect(metrics.isZeroStart).toBe(false);
    expect(metrics.weeklyFocusMinutes).toBeGreaterThan(0);
    expect(metrics.weeklyFocusHours).toBeGreaterThan(0);
    expect(metrics.weeklyActiveDays).toBeGreaterThan(0);
    expect(metrics.streakDays).toBe(28);
    expect(metrics.flashcardsReviewedThisWeek).toBeGreaterThan(0);
    expect(metrics.flashcardsMastered).toBeGreaterThan(0);
    expect(metrics.mistakesCleared).toBe(2);
    expect(metrics.mistakesPending).toBe(demo.mistakes.length - 2);
    expect(metrics.overallMasteryPct).toBeGreaterThan(0);

    // Every canonical subject reflects real mastery > 0 in demo state
    expect(metrics.subjectMasteries).toHaveLength(4);
    expect(metrics.subjectMasteries.every((s) => s.masteryPct > 0)).toBe(true);

    // Rice species & advanced growth stage beyond germination
    expect(metrics.botanical.species).toBe('rice');
    expect(metrics.botanical.speciesName).toBe('青禾水稻');
    expect(metrics.botanical.stageIndex).toBeGreaterThan(0);
    expect(metrics.botanical.growthPoints).toBeGreaterThan(280);
  });

  it('tracks 51-week calendar phase transitions cleanly across the 357-day horizon', () => {
    const formal = createFreshFormalStudyState(fixedNow);
    const w1 = computeWeeklyReportMetrics(formal, new Date('2026-12-27T09:00:00'));
    expect(w1.currentWeekNumber).toBe(1);
    expect(w1.calendarPhaseLabel).toBe('基础夯实');

    const w22 = computeWeeklyReportMetrics(formal, new Date('2027-05-25T09:00:00'));
    expect(w22.currentWeekNumber).toBeGreaterThanOrEqual(19);
    expect(w22.currentWeekNumber).toBeLessThanOrEqual(34);
    expect(w22.calendarPhaseLabel).toBe('强化突破');

    const w40 = computeWeeklyReportMetrics(formal, new Date('2027-09-28T09:00:00'));
    expect(w40.currentWeekNumber).toBeGreaterThanOrEqual(35);
    expect(w40.currentWeekNumber).toBeLessThanOrEqual(45);
    expect(w40.calendarPhaseLabel).toBe('真题刷透');

    const w51 = computeWeeklyReportMetrics(formal, new Date('2027-12-18T09:00:00'));
    expect(w51.currentWeekNumber).toBe(51);
    expect(w51.daysUntilExam).toBe(0);
    expect(w51.calendarPhaseLabel).toBe('冲刺押题');
  });

  it('routes every data-driven Top-1 recommendation branch deterministically', () => {
    // 1. critical_memory branch (overdue FSRS rescue >= 5)
    const demoWithOverdue = createDemoStudyState(fixedNow);
    const criticalMetrics = computeWeeklyReportMetrics(demoWithOverdue, fixedNow);
    expect(criticalMetrics.nextWeekTopAction.category).toBe('critical_memory');
    expect(criticalMetrics.nextWeekTopAction.badge).toContain('FSRS');

    // 2. mistake_clearing branch (healthy FSRS + >= 3 unresolved mistakes)
    const mistakeState = buildHealthyActiveState(fixedNow);
    mistakeState.mistakes = [
      ...mistakeState.mistakes,
      {
        id: 'm-p1',
        questionId: mistakeState.questions[0]?.id || 'q-m2-1',
        courseId: 'course-math2',
        nodeId: mistakeState.nodes[0]?.id || 'node-m2-1',
        wrongAnswer: 'B',
        errorTag: '计算失误',
        reasonTag: 'calculation_slip',
        aiDiagnosis: '符号看漏',
        wrongCount: 2,
        resolved: false,
        lastWrongAt: fixedNow.toISOString(),
        nextReviewAt: fixedNow.toISOString(),
      },
      {
        id: 'm-p2',
        questionId: mistakeState.questions[1]?.id || 'q-m2-2',
        courseId: 'course-math2',
        nodeId: mistakeState.nodes[0]?.id || 'node-m2-1',
        wrongAnswer: 'C',
        errorTag: '计算失误',
        reasonTag: 'calculation_slip',
        aiDiagnosis: '积分限代错',
        wrongCount: 2,
        resolved: false,
        lastWrongAt: fixedNow.toISOString(),
        nextReviewAt: fixedNow.toISOString(),
      },
      {
        id: 'm-p3',
        questionId: mistakeState.questions[2]?.id || 'q-m2-3',
        courseId: 'course-math2',
        nodeId: mistakeState.nodes[0]?.id || 'node-m2-1',
        wrongAnswer: 'D',
        errorTag: '思路卡壳',
        reasonTag: 'stuck_strategy',
        aiDiagnosis: '换元未识别',
        wrongCount: 1,
        resolved: false,
        lastWrongAt: fixedNow.toISOString(),
        nextReviewAt: fixedNow.toISOString(),
      },
    ];
    const mistakeMetrics = computeWeeklyReportMetrics(mistakeState, fixedNow);
    expect(mistakeMetrics.nextWeekTopAction.category).toBe('mistake_clearing');
    expect(mistakeMetrics.nextWeekTopAction.title).toContain('3 道');

    // 3. pace_catchup branch (healthy FSRS, < 3 pending mistakes, low weekly focus < 60%)
    const lowPaceState = buildHealthyActiveState(fixedNow);
    lowPaceState.heatmapHistory = {
      '2026-12-27': {
        focusMinutes: 120,
        tasksDone: 2,
        quizzesDone: 0,
        vocabDone: 10,
        breakages: 0,
      },
    };
    const paceMetrics = computeWeeklyReportMetrics(lowPaceState, fixedNow);
    expect(paceMetrics.weeklyTargetPct).toBeLessThan(60);
    expect(paceMetrics.nextWeekTopAction.category).toBe('pace_catchup');

    // 4. weak_subject branch (good weekly focus, one subject lagging well below target)
    const weakSubjState = buildHealthyActiveState(fixedNow);
    weakSubjState.nodes = weakSubjState.nodes.map((n) =>
      n.courseId === 'course-nju-bio' ? { ...n, mastery: 42 } : n
    );
    const weakMetrics = computeWeeklyReportMetrics(weakSubjState, fixedNow);
    expect(weakMetrics.nextWeekTopAction.category).toBe('weak_subject');
    expect(weakMetrics.nextWeekTopAction.targetSubject).toBe('南大生物');

    // 5. momentum_advance branch (strong weekly focus + balanced high mastery + low mistakes)
    const strongState = buildHealthyActiveState(fixedNow);
    const momentumMetrics = computeWeeklyReportMetrics(strongState, fixedNow);
    expect(momentumMetrics.nextWeekTopAction.category).toBe('momentum_advance');
  });
});

describe('Canvas HiDPI Renderer, Dual Themes & Export Helpers', () => {
  const fixedNow = new Date('2026-12-27T10:00:00');

  it.each<ReportCardTheme>(['light', 'dark'])(
    'renders %s theme without error at 2x HiDPI (1080x1840) with zero Emoji and zero AI purple',
    (theme) => {
      const demo = createDemoStudyState(fixedNow);
      const metrics = computeWeeklyReportMetrics(demo, fixedNow);
      const harness = createMockCanvasHarness();

      const out = renderWeeklyReportToCanvas(metrics, theme, harness.canvas);
      expect(out.width).toBe(REPORT_CANVAS_LOGICAL_WIDTH * REPORT_CANVAS_SCALE);
      expect(out.height).toBe(REPORT_CANVAS_LOGICAL_HEIGHT * REPORT_CANVAS_SCALE);
      expect(out.width).toBe(1080);
      expect(out.height).toBe(1840);

      // Verify crisp HiDPI scale invocation
      expect(
        harness.calls.some(
          (c) => c.op === 'scale' && c.args[0] === 2 && c.args[1] === 2
        )
      ).toBe(true);

      // Verify theme background color used
      const expectedBg = theme === 'light' ? '#F7F9F7' : '#0D1512';
      expect(harness.fillStyles).toContain(expectedBg);

      // Verify core card sections rendered
      const joinedText = harness.drawnTexts.join('\n');
      expect(joinedText).toContain('青禾学律 · 本周备考战报');
      expect(joinedText).toContain(metrics.weekBadgeLabel);
      expect(joinedText).toContain('四科知识树掌握度');
      expect(joinedText).toContain('数学二');
      expect(joinedText).toContain('英语一');
      expect(joinedText).toContain('南大生物');
      expect(joinedText).toContain('政治');
      expect(joinedText).toContain('下周 Top-1 高 ROI 提分处方');

      // Zero Emoji & zero AI purple slop
      for (const text of harness.drawnTexts) {
        expect(EMOJI_REGEX.test(text), `Unexpected Emoji in canvas text: ${text}`).toBe(
          false
        );
      }
      for (const color of [...harness.fillStyles, ...harness.strokeStyles]) {
        expect(
          AI_PURPLE_HEX_REGEX.test(color),
          `Unexpected AI-purple color: ${color}`
        ).toBe(false);
      }
    }
  );

  it('renders zero-start state and all 6 botanical stages for both Arabidopsis and Rice without throwing', () => {
    const formal = createFreshFormalStudyState(fixedNow);
    const baseMetrics = computeWeeklyReportMetrics(formal, fixedNow);

    const stages: Array<{ id: BotanicalStageId; index: number; roman: string; name: string }> = [
      { id: 'seed', index: 0, roman: 'I', name: '萌发期' },
      { id: 'cotyledon', index: 1, roman: 'II', name: '子叶展开' },
      { id: 'rosette', index: 2, roman: 'III', name: '莲座叶期' },
      { id: 'bolting', index: 3, roman: 'IV', name: '抽薹期' },
      { id: 'flowering', index: 4, roman: 'V', name: '盛花期' },
      { id: 'silique', index: 5, roman: 'VI', name: '结荚上岸' },
    ];

    for (const species of ['arabidopsis', 'rice'] as const) {
      for (const st of stages) {
        const variant: WeeklyReportMetrics = {
          ...baseMetrics,
          botanical: {
            ...baseMetrics.botanical,
            species,
            speciesName: species === 'rice' ? '青禾水稻' : '拟南芥',
            stageId: st.id,
            stageIndex: st.index,
            stageRoman: st.roman,
            stageName: st.name,
            vitality: st.index === 3 ? 'needs_water' : 'hydrated',
            vitalityLabel: st.index === 3 ? '亟待灌溉' : '生机充沛',
          },
        };
        const harnessLight = createMockCanvasHarness();
        const harnessDark = createMockCanvasHarness();
        expect(() =>
          renderWeeklyReportToCanvas(variant, 'light', harnessLight.canvas)
        ).not.toThrow();
        expect(() =>
          renderWeeklyReportToCanvas(variant, 'dark', harnessDark.canvas)
        ).not.toThrow();
        expect(harnessLight.drawnTexts.join(' ')).toContain(st.name);
        expect(harnessDark.drawnTexts.join(' ')).toContain(st.name);
      }
    }
  });

  it('exports PNG artifact cleanly and handles clipboard fallback gracefully when ClipboardItem is unavailable', async () => {
    const formal = createFreshFormalStudyState(fixedNow);
    const metrics = computeWeeklyReportMetrics(formal, fixedNow);
    const harness = createMockCanvasHarness();

    const artifact = await exportWeeklyReportPng(metrics, 'light', harness.canvas);
    expect(artifact.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(artifact.blob).toBeInstanceOf(Blob);
    expect(artifact.blob.type).toBe('image/png');
    expect(artifact.width).toBe(1080);
    expect(artifact.height).toBe(1840);
    expect(artifact.fileName).toBe(buildWeeklyReportFileName(metrics, 'light'));
    expect(artifact.fileName).toMatch(/^qinghe-weekly-report-W\d+-2026-12-27-light\.png$/);

    // Node test environment has no ClipboardItem -> graceful non-throwing fallback
    const fallbackRes = await copyWeeklyReportToClipboard(metrics, 'light', artifact);
    expect(fallbackRes.ok).toBe(false);
    expect(fallbackRes.supported).toBe(false);
    expect(fallbackRes.reason).toBe('unsupported');
    expect(fallbackRes.message).toContain('下载高颜值长图 PNG');

    // Mocked ClipboardItem + navigator.clipboard.write -> clean success
    const writeMock = vi.fn().mockResolvedValue(undefined);
    class MockClipboardItem {
      items: Record<string, Blob>;
      constructor(items: Record<string, Blob>) {
        this.items = items;
      }
    }
    vi.stubGlobal('ClipboardItem', MockClipboardItem);
    vi.stubGlobal('navigator', { clipboard: { write: writeMock } });

    try {
      const okRes = await copyWeeklyReportToClipboard(metrics, 'light', artifact);
      expect(okRes.ok).toBe(true);
      expect(okRes.supported).toBe(true);
      expect(writeMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
