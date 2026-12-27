import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENG1_ESSAY_TEMPLATES_EXTRA } from '../data/eng1EssaysExtra';
import { ENG1_ESSAY_TEMPLATES } from '../data/english1Bank';
import {
  ESSAY_SAMPLE_DRAFTS,
  analyzeEnglishEssay,
  countEnglishWords,
  gradeEnglishEssayStream,
} from '../services/ai/essayGrader';
import {
  ESSAY_ARCHIVE_STORAGE_KEY,
  MAX_ESSAY_ARCHIVE_ITEMS,
  clearEssayArchive,
  createEssayArchiveEntryFromResult,
  deleteEssayArchiveEntry,
  loadEssayArchive,
  saveEssayArchiveEntry,
} from '../services/essayArchive';
import type { AiConfig } from '../types';

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function createBuiltinAiConfig(): AiConfig {
  return {
    provider: 'builtin',
    geminiApiKey: '',
    geminiModel: 'gemini-flash-latest',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiApiKey: '',
    openaiModel: 'gpt-4o-mini',
    geminiCliCommand: 'gemini',
    enableMultimodalGrading: false,
    fallbackToBuiltin: true,
  };
}

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('Wave 9 (v3.5.0) — ENG1_ESSAY_TEMPLATES_EXTRA (8 new Band-5 templates)', () => {
  it('exports exactly 8 templates (essay-a-5..8 & essay-b-5..8) with zero overlap against base 8', () => {
    expect(ENG1_ESSAY_TEMPLATES_EXTRA).toHaveLength(8);

    const partA = ENG1_ESSAY_TEMPLATES_EXTRA.filter((t) => t.kind === 'part_a');
    const partB = ENG1_ESSAY_TEMPLATES_EXTRA.filter((t) => t.kind === 'part_b');
    expect(partA.map((t) => t.id)).toEqual([
      'essay-a-5',
      'essay-a-6',
      'essay-a-7',
      'essay-a-8',
    ]);
    expect(partB.map((t) => t.id)).toEqual([
      'essay-b-5',
      'essay-b-6',
      'essay-b-7',
      'essay-b-8',
    ]);

    const extraIds = new Set(ENG1_ESSAY_TEMPLATES_EXTRA.map((t) => t.id));
    const allIds = ENG1_ESSAY_TEMPLATES.map((t) => t.id);
    const allTitles = ENG1_ESSAY_TEMPLATES.map((t) => t.title);
    expect(ENG1_ESSAY_TEMPLATES).toHaveLength(16);
    expect(new Set(allIds).size).toBe(16);
    expect(new Set(allTitles).size).toBe(16);
    for (const id of extraIds) {
      expect(allIds).toContain(id);
    }
  });

  it('enforces strict EssayTemplateItem format, zero raw **, zero Emoji, and ideal Kaoyan word counts', () => {
    for (const tpl of ENG1_ESSAY_TEMPLATES_EXTRA) {
      expect(tpl.title.trim().length).toBeGreaterThan(6);
      expect(tpl.scenario.trim().length).toBeGreaterThan(15);
      expect(tpl.structure.length).toBeGreaterThanOrEqual(3);
      expect(tpl.highScoreSentences.length).toBeGreaterThanOrEqual(4);
      expect(tpl.sampleEssay.trim().length).toBeGreaterThan(250);

      const allStrings = [
        tpl.title,
        tpl.scenario,
        ...tpl.structure,
        ...tpl.highScoreSentences,
        tpl.sampleEssay,
      ];
      for (const s of allStrings) {
        expect(s.includes('**'), `raw ** leaked in ${tpl.id}: ${s}`).toBe(
          false
        );
        expect(EMOJI_RE.test(s), `Emoji leaked in ${tpl.id}: ${s}`).toBe(false);
      }

      const analysis = analyzeEnglishEssay(tpl.sampleEssay, tpl.kind);
      expect(
        analysis.wordBand,
        `${tpl.id} (${tpl.kind}) wordCount=${analysis.wordCount} should sit in ideal band [${analysis.targetMin}, ${analysis.targetMax}]`
      ).toBe('ideal');
      expect(
        analysis.chinglishIssues,
        `${tpl.id} model essay must have 0 Chinglish/spelling issues`
      ).toHaveLength(0);
    }
  });
});

describe('analyzeEnglishEssay — word count ruler & Chinglish / spelling diagnostics', () => {
  it('classifies Part A (80–120) and Part B (160–200) word count bands accurately', () => {
    const repeatWords = (n: number) =>
      Array.from({ length: n }, (_, i) => `word${i}`).join(' ') + '.';

    expect(countEnglishWords('')).toBe(0);
    const empty = analyzeEnglishEssay('', 'part_a');
    expect(empty.wordCount).toBe(0);
    expect(empty.wordBand).toBe('under');
    expect(empty.sentenceCount).toBe(0);
    expect(empty.avgWordsPerSentence).toBe(0);
    expect(Number.isNaN(empty.avgWordsPerSentence)).toBe(false);

    // Part A thresholds: 80-120
    expect(analyzeEnglishEssay(repeatWords(79), 'part_a').wordBand).toBe('under');
    expect(analyzeEnglishEssay(repeatWords(80), 'part_a').wordBand).toBe('ideal');
    expect(analyzeEnglishEssay(repeatWords(120), 'part_a').wordBand).toBe('ideal');
    expect(analyzeEnglishEssay(repeatWords(121), 'part_a').wordBand).toBe('over');

    // Part B thresholds: 160-200
    expect(analyzeEnglishEssay(repeatWords(159), 'part_b').wordBand).toBe('under');
    expect(analyzeEnglishEssay(repeatWords(160), 'part_b').wordBand).toBe('ideal');
    expect(analyzeEnglishEssay(repeatWords(200), 'part_b').wordBand).toBe('ideal');
    expect(analyzeEnglishEssay(repeatWords(201), 'part_b').wordBand).toBe('over');
  });

  it('detects key Chinglish expressions and frequent Kaoyan spelling mistakes', () => {
    const flawedText = [
      'In my opinion, I think more and more students want to learn knowledge quickly.',
      'Although the library is very very important, but we still need to open the light earlier.',
      'Because the goverment ignored the enviroment, so people will definately recieve bad results.',
      'There are many people think we should pay attention on this issue.',
    ].join(' ');

    const analysis = analyzeEnglishEssay(flawedText, 'part_b');
    const matchedLower = analysis.chinglishIssues.map((i) =>
      i.matched.toLowerCase()
    );

    expect(matchedLower.some((m) => m.includes('in my opinion'))).toBe(true);
    expect(matchedLower.some((m) => m.includes('more and more'))).toBe(true);
    expect(matchedLower.some((m) => m.includes('learn knowledge'))).toBe(true);
    expect(matchedLower.some((m) => m.includes('very very'))).toBe(true);
    expect(matchedLower.some((m) => m.includes('open the light'))).toBe(true);
    expect(matchedLower.some((m) => m.includes('goverment'))).toBe(true);
    expect(matchedLower.some((m) => m.includes('enviroment'))).toBe(true);
    expect(matchedLower.some((m) => m.includes('definately'))).toBe(true);
    expect(matchedLower.some((m) => m.includes('recieve'))).toBe(true);
    expect(
      analysis.chinglishIssues.some((i) => i.id.startsWith('chinglish-although-but'))
    ).toBe(true);
    expect(
      analysis.chinglishIssues.some((i) => i.id.startsWith('chinglish-because-so'))
    ).toBe(true);
    expect(
      analysis.chinglishIssues.some((i) =>
        i.id.startsWith('chinglish-there-are-people-think')
      )
    ).toBe(true);
    expect(
      analysis.chinglishIssues.some((i) =>
        i.id.startsWith('chinglish-pay-attention-on')
      )
    ).toBe(true);
  });

  it('detects cohesive devices and advanced structures in high-score essays', () => {
    const modelB = ENG1_ESSAY_TEMPLATES_EXTRA.find((t) => t.id === 'essay-b-7')!;
    const analysis = analyzeEnglishEssay(modelB.sampleEssay, 'part_b');
    expect(analysis.cohesiveDevicesHit.length).toBeGreaterThanOrEqual(2);
    expect(analysis.advancedStructuresHit.length).toBeGreaterThanOrEqual(1);
    expect(analysis.paragraphCount).toBe(3);
  });
});

describe('gradeEnglishEssayStream — honest offline 4-dim grading, streaming & live fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('grades Part A & Part B drafts offline with honest attribution, 1-5 bands, and real sentence upgrades', async () => {
    const chunks: string[] = [];
    const resultB = await gradeEnglishEssayStream(
      {
        essayText: ESSAY_SAMPLE_DRAFTS.part_b.draft,
        kind: 'part_b',
        promptTitle: ESSAY_SAMPLE_DRAFTS.part_b.title,
        promptScenario: ESSAY_SAMPLE_DRAFTS.part_b.scenario,
        elapsedSeconds: 820,
      },
      createBuiltinAiConfig(),
      {
        onChunk: (delta) => chunks.push(delta),
      }
    );

    expect(chunks.length).toBeGreaterThan(0);
    expect(resultB.attribution.isLiveExternal).toBe(false);
    expect(resultB.attribution.engine).toBe('builtin');
    expect(resultB.attribution.fallbackReason).toBeUndefined();
    expect(resultB.maxScore).toBe(20);
    expect(resultB.estimatedScore).toBeGreaterThan(0);
    expect(resultB.estimatedScore).toBeLessThanOrEqual(20);
    expect(resultB.overallBand).toBeGreaterThanOrEqual(1);
    expect(resultB.overallBand).toBeLessThanOrEqual(5);

    for (const dim of Object.values(resultB.dimensions)) {
      expect(dim.band).toBeGreaterThanOrEqual(1);
      expect(dim.band).toBeLessThanOrEqual(5);
      expect(dim.scorePct).toBeGreaterThanOrEqual(0);
      expect(dim.scorePct).toBeLessThanOrEqual(100);
      expect(dim.comment.length).toBeGreaterThan(5);
    }

    expect(resultB.sentenceUpgrades.length).toBeGreaterThanOrEqual(3);
    expect(resultB.upgradedEssay.includes('**')).toBe(false);
    expect(resultB.summary.includes('**')).toBe(false);
    // Upgraded essay fixes spelling & Chinglish slips from sample draft
    expect(resultB.upgradedEssay.toLowerCase()).not.toContain('tecnology');
    expect(resultB.upgradedEssay.toLowerCase()).not.toContain('goverment');
    expect(resultB.upgradedEssay.toLowerCase()).not.toContain('enviroment');
    expect(resultB.upgradedEssay.toLowerCase()).not.toContain('definately');

    // Compare against Band-5 model essay — model essay must outscore flawed draft
    const modelB = ENG1_ESSAY_TEMPLATES_EXTRA.find((t) => t.id === 'essay-b-6')!;
    const modelGradeB = await gradeEnglishEssayStream(
      {
        essayText: modelB.sampleEssay,
        kind: 'part_b',
        promptTitle: modelB.title,
      },
      createBuiltinAiConfig()
    );
    expect(modelGradeB.estimatedScore).toBeGreaterThan(resultB.estimatedScore);
    expect(modelGradeB.overallBand).toBeGreaterThanOrEqual(4);

    // Part A max score = 10
    const resultA = await gradeEnglishEssayStream(
      {
        essayText: ESSAY_SAMPLE_DRAFTS.part_a.draft,
        kind: 'part_a',
        promptTitle: ESSAY_SAMPLE_DRAFTS.part_a.title,
      },
      createBuiltinAiConfig()
    );
    expect(resultA.maxScore).toBe(10);
    expect(resultA.estimatedScore).toBeGreaterThan(0);
    expect(resultA.estimatedScore).toBeLessThanOrEqual(10);
    expect(resultA.upgradedEssay.toLowerCase()).not.toContain('recieve');
    expect(resultA.upgradedEssay.toLowerCase()).not.toContain('open the light');
  });

  it('falls back honestly to offline engine with fallbackReason when external provider fails', async () => {
    const badGeminiConfig: AiConfig = {
      ...createBuiltinAiConfig(),
      provider: 'gemini_api',
      geminiApiKey: '', // Missing key triggers deterministic failure
    };

    const res = await gradeEnglishEssayStream(
      {
        essayText: ESSAY_SAMPLE_DRAFTS.part_a.draft,
        kind: 'part_a',
      },
      badGeminiConfig
    );

    expect(res.attribution.isLiveExternal).toBe(false);
    expect(res.attribution.engine).toBe('builtin');
    expect(typeof res.attribution.fallbackReason).toBe('string');
    expect(res.attribution.fallbackReason!.length).toBeGreaterThan(2);
    expect(res.sentenceUpgrades.length).toBeGreaterThan(0);
  });

  it('parses live external OpenAI-compatible response cleanly with live external attribution', async () => {
    const fakeAiJson = JSON.stringify({
      estimatedScore: 17.5,
      overallBand: 5,
      dimensions: {
        content: { band: 5, scorePct: 90, comment: '立意精准切题，双图对比充分。' },
        grammar: { band: 5, scorePct: 88, comment: '句法多样，无语法硬伤。' },
        vocabulary: { band: 4, scorePct: 84, comment: '学术词汇运用自然。' },
        cohesion: { band: 5, scorePct: 90, comment: '段间过渡流畅紧凑。' },
      },
      summary: '整体达到考研英语一第五档高分水准，论证逻辑严密。',
      strengths: ['首段对比描图生动准确', '尾段升华紧扣青年科研实践'],
      priorities: ['可进一步精炼第二段一处长定语'],
      sentenceUpgrades: [
        {
          original: 'Modern life frequently lures individuals into confusing constant switching with rapid progress.',
          upgraded: 'Fast-paced modern culture frequently entices individuals into mistaking restless pivoting for substantive advancement.',
          tip: '升级动词与名词搭配，使批判力度更鲜明。',
        },
      ],
      upgradedEssay: ENG1_ESSAY_TEMPLATES_EXTRA.find((t) => t.id === 'essay-b-8')!.sampleEssay,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          choices: [{ message: { content: fakeAiJson } }],
        }),
      }))
    );

    const liveConfig: AiConfig = {
      ...createBuiltinAiConfig(),
      provider: 'openai_compatible',
      openaiApiKey: 'sk-test-mock-key',
      openaiBaseUrl: 'https://mock.local/v1',
      openaiModel: 'gpt-4o-mini',
    };

    const res = await gradeEnglishEssayStream(
      {
        essayText: ENG1_ESSAY_TEMPLATES_EXTRA.find((t) => t.id === 'essay-b-8')!
          .sampleEssay,
        kind: 'part_b',
      },
      liveConfig
    );

    expect(res.attribution.isLiveExternal).toBe(true);
    expect(res.attribution.engine).toBe('openai_compatible');
    expect(res.attribution.model).toBe('gpt-4o-mini');
    expect(res.estimatedScore).toBe(17.5);
    expect(res.overallBand).toBe(5);
    expect(res.dimensions.content.band).toBe(5);
  });
});

describe('essayArchive — persistence, 30-item cap & QuotaExceededError resilience', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', makeMemoryStorage());
    clearEssayArchive();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('persists entries under qh_essay_practice_archive_v1, caps at 30 items, and supports delete', async () => {
    const sampleGrade = await gradeEnglishEssayStream(
      {
        essayText: ESSAY_SAMPLE_DRAFTS.part_a.draft,
        kind: 'part_a',
        promptTitle: 'Archive Test Essay',
      },
      createBuiltinAiConfig()
    );

    for (let i = 0; i < 35; i += 1) {
      const entry = createEssayArchiveEntryFromResult(
        {
          essayText: ESSAY_SAMPLE_DRAFTS.part_a.draft,
          kind: 'part_a',
          promptTitle: `Essay #${i + 1}`,
          elapsedSeconds: 300 + i,
        },
        sampleGrade
      );
      saveEssayArchiveEntry({
        ...entry,
        id: `essay-item-${i + 1}`,
        createdAt: new Date(Date.now() + i * 1000).toISOString(),
      });
    }

    const loaded = loadEssayArchive();
    expect(loaded).toHaveLength(MAX_ESSAY_ARCHIVE_ITEMS);
    expect(loaded[0].id).toBe('essay-item-35');
    expect(localStorage.getItem(ESSAY_ARCHIVE_STORAGE_KEY)).toBeTruthy();

    const afterDelete = deleteEssayArchiveEntry('essay-item-35');
    expect(afterDelete).toHaveLength(MAX_ESSAY_ARCHIVE_ITEMS - 1);
    expect(afterDelete.some((e) => e.id === 'essay-item-35')).toBe(false);
  });

  it('recovers cleanly from corrupted JSON and handles QuotaExceededError without crashing', async () => {
    localStorage.setItem(ESSAY_ARCHIVE_STORAGE_KEY, '{corrupted json');
    expect(loadEssayArchive()).toEqual([]);

    const sampleGrade = await gradeEnglishEssayStream(
      {
        essayText: ESSAY_SAMPLE_DRAFTS.part_b.draft,
        kind: 'part_b',
      },
      createBuiltinAiConfig()
    );

    const quotaStorage: Storage = {
      ...makeMemoryStorage(),
      setItem() {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
    };
    vi.stubGlobal('localStorage', quotaStorage);

    const entry = createEssayArchiveEntryFromResult(
      {
        essayText: ESSAY_SAMPLE_DRAFTS.part_b.draft,
        kind: 'part_b',
        promptTitle: 'Quota Safety Essay',
      },
      sampleGrade
    );

    expect(() => saveEssayArchiveEntry(entry)).not.toThrow();
  });
});
