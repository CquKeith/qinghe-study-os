import { describe, expect, it } from 'vitest';
import {
  ENG1_CLOZE_PASSAGES,
  ENG1_NEW_TYPE_SETS,
  ENG1_TRANSLATION_SETS,
  evaluateTranslationAttempt,
  evaluateTranslationSet,
  type ClozeOptionKey,
  type ClozeTag,
  type NewTypeOptionKey,
  type TranslationTechniqueTag,
} from '../data/eng1SmallThree';

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const VALID_CLOZE_KEYS: readonly ClozeOptionKey[] = ['A', 'B', 'C', 'D'];
const VALID_CLOZE_TAGS: readonly ClozeTag[] = [
  '词义复现',
  '逻辑衔接',
  '固定搭配',
  '熟词僻义',
];
const VALID_NEW_TYPE_KEYS: readonly NewTypeOptionKey[] = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
];
const VALID_TRANS_TECHNIQUES: readonly TranslationTechniqueTag[] = [
  '抽象名词动译',
  '定语从句前置拆分',
  '被动转主动',
  '长状语语序重组',
  '否定转移与反译',
  '熟词僻义与引申',
];

function assertCleanText(value: string, label: string) {
  expect(value.trim().length, `${label} must be non-empty`).toBeGreaterThan(0);
  expect(value.includes('**'), `raw ** leaked in ${label}: ${value}`).toBe(
    false
  );
  expect(EMOJI_RE.test(value), `Emoji leaked in ${label}: ${value}`).toBe(
    false
  );
}

describe('Wave 11 (v3.9.0) — ENG1_CLOZE_PASSAGES (10 passages × 10 blanks = 100 blanks)', () => {
  it('exports 10 unique academic cloze passages covering all 10 required topics with 100 valid blanks', () => {
    expect(ENG1_CLOZE_PASSAGES).toHaveLength(10);

    const ids = ENG1_CLOZE_PASSAGES.map((p) => p.id);
    const titles = ENG1_CLOZE_PASSAGES.map((p) => p.title);
    const topics = ENG1_CLOZE_PASSAGES.map((p) => p.topic);

    expect(new Set(ids).size).toBe(10);
    expect(new Set(titles).size).toBe(10);
    expect(new Set(topics).size).toBe(10);

    for (const requiredTopic of [
      '人工智能治理',
      '生物多样性',
      '科研同行评议',
      '行为经济学',
      '公共卫生',
      '气候韧性',
      '数字阅读',
      '城市生态',
      '能源转型',
      '教育公平',
    ]) {
      expect(topics).toContain(requiredTopic);
    }

    let totalBlanks = 0;
    const answerDistribution: Record<ClozeOptionKey, number> = {
      A: 0,
      B: 0,
      C: 0,
      D: 0,
    };
    const tagDistribution: Record<ClozeTag, number> = {
      词义复现: 0,
      逻辑衔接: 0,
      固定搭配: 0,
      熟词僻义: 0,
    };

    for (const passage of ENG1_CLOZE_PASSAGES) {
      assertCleanText(passage.title, `${passage.id}.title`);
      assertCleanText(passage.titleZh, `${passage.id}.titleZh`);
      assertCleanText(passage.topic, `${passage.id}.topic`);
      assertCleanText(passage.sourceStyle, `${passage.id}.sourceStyle`);
      assertCleanText(passage.passage, `${passage.id}.passage`);
      assertCleanText(passage.takeaway, `${passage.id}.takeaway`);
      expect(passage.wordCount).toBeGreaterThanOrEqual(180);
      expect(passage.blanks).toHaveLength(10);

      passage.blanks.forEach((blank, idx) => {
        totalBlanks += 1;
        const expectedNum = idx + 1;
        expect(blank.number).toBe(expectedNum);

        // Each placeholder [1]..[10] must appear exactly once in passage text
        const marker = `[${expectedNum}]`;
        const occurrences = passage.passage.split(marker).length - 1;
        expect(
          occurrences,
          `${passage.id} should contain ${marker} exactly once`
        ).toBe(1);

        expect(VALID_CLOZE_KEYS).toContain(blank.answer);
        expect(VALID_CLOZE_TAGS).toContain(blank.tag);
        answerDistribution[blank.answer] += 1;
        tagDistribution[blank.tag] += 1;

        const optionValues = VALID_CLOZE_KEYS.map((k) =>
          blank.options[k].trim()
        );
        for (const optVal of optionValues) {
          assertCleanText(optVal, `${passage.id}#${blank.number}.option`);
        }
        expect(
          new Set(optionValues.map((v) => v.toLowerCase())).size,
          `${passage.id}#${blank.number} options must be distinct`
        ).toBe(4);
        assertCleanText(
          blank.explanation,
          `${passage.id}#${blank.number}.explanation`
        );
      });
    }

    expect(totalBlanks).toBe(100);
    // Ensure balanced A/B/C/D answer distribution (each option at least 15 times)
    for (const k of VALID_CLOZE_KEYS) {
      expect(answerDistribution[k]).toBeGreaterThanOrEqual(15);
    }
    // Ensure all 4 exam tags are substantively represented
    for (const t of VALID_CLOZE_TAGS) {
      expect(tagDistribution[t]).toBeGreaterThanOrEqual(15);
    }
  });
});

describe('Wave 11 (v3.9.0) — ENG1_NEW_TYPE_SETS (4 gap_fill + 3 ordering + 3 heading_match = 50 blanks)', () => {
  it('exports 10 unique sets covering all 3 Kaoyan English I formats with valid answers, clues, and 0 raw **/Emoji', () => {
    expect(ENG1_NEW_TYPE_SETS).toHaveLength(10);

    const ids = ENG1_NEW_TYPE_SETS.map((s) => s.id);
    const titles = ENG1_NEW_TYPE_SETS.map((s) => s.title);
    expect(new Set(ids).size).toBe(10);
    expect(new Set(titles).size).toBe(10);

    const gapFills = ENG1_NEW_TYPE_SETS.filter((s) => s.kind === 'gap_fill');
    const orderings = ENG1_NEW_TYPE_SETS.filter((s) => s.kind === 'ordering');
    const headings = ENG1_NEW_TYPE_SETS.filter(
      (s) => s.kind === 'heading_match'
    );

    expect(gapFills).toHaveLength(4);
    expect(orderings).toHaveLength(3);
    expect(headings).toHaveLength(3);

    let totalBlanks = 0;

    for (const set of ENG1_NEW_TYPE_SETS) {
      assertCleanText(set.title, `${set.id}.title`);
      assertCleanText(set.titleZh, `${set.id}.titleZh`);
      assertCleanText(set.topic, `${set.id}.topic`);
      assertCleanText(set.intro, `${set.id}.intro`);
      assertCleanText(set.strategyNote, `${set.id}.strategyNote`);

      expect(set.options).toHaveLength(7);
      expect(set.options.map((o) => o.key)).toEqual([...VALID_NEW_TYPE_KEYS]);
      for (const opt of set.options) {
        assertCleanText(opt.text, `${set.id}.opt.${opt.key}`);
        expect(opt.clueKeywords.length).toBeGreaterThanOrEqual(1);
        for (const clue of opt.clueKeywords) {
          assertCleanText(clue, `${set.id}.opt.${opt.key}.clue`);
        }
      }

      expect(set.blanks).toHaveLength(5);
      expect(set.blanks.map((b) => b.number)).toEqual([41, 42, 43, 44, 45]);

      const blankAnswers = set.blanks.map((b) => b.answer);
      expect(
        new Set(blankAnswers).size,
        `${set.id} blank answers must be 5 unique letters`
      ).toBe(5);
      for (const ans of blankAnswers) {
        expect(VALID_NEW_TYPE_KEYS).toContain(ans);
      }

      // Verify slot segments match 41..45
      const slotNumbers = set.segments
        .filter((seg) => seg.type === 'slot')
        .map((seg) => seg.slotNumber);
      expect(slotNumbers).toEqual([41, 42, 43, 44, 45]);

      for (const seg of set.segments) {
        if (seg.text) assertCleanText(seg.text, `${set.id}.segment.text`);
        if (seg.label) assertCleanText(seg.label, `${set.id}.segment.label`);
        for (const clue of seg.clueKeywords ?? []) {
          assertCleanText(clue, `${set.id}.segment.clue`);
        }
      }

      // Ordering sets must form an exact 7-letter permutation (2 fixed anchors + 5 unique blank answers)
      if (set.kind === 'ordering') {
        const fixedKeys = set.segments
          .filter((seg) => seg.type === 'fixed_order')
          .map((seg) => seg.fixedOptionKey!);
        expect(fixedKeys).toHaveLength(2);
        const combined = [...fixedKeys, ...blankAnswers];
        expect(new Set(combined).size).toBe(7);
      }

      // Heading match slots must carry body paragraphs
      if (set.kind === 'heading_match') {
        for (const seg of set.segments.filter((s) => s.type === 'slot')) {
          expect((seg.text ?? '').length).toBeGreaterThan(80);
        }
      }

      for (const blank of set.blanks) {
        totalBlanks += 1;
        expect(blank.clueKeywords.length).toBeGreaterThanOrEqual(2);
        for (const clue of blank.clueKeywords) {
          assertCleanText(clue, `${set.id}#${blank.number}.clue`);
        }
        assertCleanText(blank.logicChain, `${set.id}#${blank.number}.logic`);
      }
    }

    expect(totalBlanks).toBe(50);
  });
});

describe('Wave 11 (v3.9.0) — ENG1_TRANSLATION_SETS (10 sets × 5 sentences = 50 sentences) & evaluateTranslationAttempt', () => {
  it('exports 10 unique Part C sets with 50 underlined sentences, valid techniques, and 0 raw **/Emoji', () => {
    expect(ENG1_TRANSLATION_SETS).toHaveLength(10);

    const setIds = ENG1_TRANSLATION_SETS.map((s) => s.id);
    const setTitles = ENG1_TRANSLATION_SETS.map((s) => s.title);
    expect(new Set(setIds).size).toBe(10);
    expect(new Set(setTitles).size).toBe(10);

    const sentenceIds = new Set<string>();
    const techniqueCounts = new Map<TranslationTechniqueTag, number>();

    for (const set of ENG1_TRANSLATION_SETS) {
      assertCleanText(set.title, `${set.id}.title`);
      assertCleanText(set.titleZh, `${set.id}.titleZh`);
      assertCleanText(set.topic, `${set.id}.topic`);
      assertCleanText(set.contextPassage, `${set.id}.contextPassage`);
      assertCleanText(set.discourseTip, `${set.id}.discourseTip`);

      expect(set.sentences).toHaveLength(5);
      expect(set.sentences.map((s) => s.number)).toEqual([46, 47, 48, 49, 50]);

      for (const sentence of set.sentences) {
        expect(sentenceIds.has(sentence.id)).toBe(false);
        sentenceIds.add(sentence.id);

        assertCleanText(sentence.english, `${sentence.id}.english`);
        assertCleanText(sentence.referenceZh, `${sentence.id}.referenceZh`);
        assertCleanText(sentence.techniqueNote, `${sentence.id}.techniqueNote`);

        // Context passage must include the marker and sentence text
        expect(set.contextPassage).toContain(`(${sentence.number})`);
        expect(set.contextPassage).toContain(sentence.english);

        expect(sentence.scoringKeywords.length).toBeGreaterThanOrEqual(4);
        for (const kw of sentence.scoringKeywords) {
          assertCleanText(kw, `${sentence.id}.kw`);
        }

        expect(sentence.techniques.length).toBeGreaterThanOrEqual(2);
        for (const tech of sentence.techniques) {
          expect(VALID_TRANS_TECHNIQUES).toContain(tech);
          techniqueCounts.set(tech, (techniqueCounts.get(tech) ?? 0) + 1);
        }
      }
    }

    expect(sentenceIds.size).toBe(50);
    // Core required techniques must be well-represented across the 50 sentences
    expect(techniqueCounts.get('抽象名词动译') ?? 0).toBeGreaterThanOrEqual(10);
    expect(techniqueCounts.get('定语从句前置拆分') ?? 0).toBeGreaterThanOrEqual(
      10
    );
    expect(techniqueCounts.get('被动转主动') ?? 0).toBeGreaterThanOrEqual(6);
  });

  it('scores every single reference translation across all 50 sentences at full 2.0 / 2.0 with 0 missing keywords', () => {
    for (const set of ENG1_TRANSLATION_SETS) {
      const fullAttempts: Record<string, string> = {};
      for (const sentence of set.sentences) {
        const res = evaluateTranslationAttempt(sentence.referenceZh, sentence);
        expect(
          res.score,
          `${sentence.id} referenceZh must score 2.0 (missing: ${res.missingKeywords.join(',')})`
        ).toBe(2);
        expect(res.missingKeywords).toEqual([]);
        expect(res.keywordCoverage).toBe(1);
        expect(res.bandLabel).toBe('高分精译');
        fullAttempts[sentence.id] = sentence.referenceZh;
      }

      const setEval = evaluateTranslationSet(fullAttempts, set);
      expect(setEval.totalScore).toBe(10);
      expect(setEval.maxScore).toBe(10);
      expect(setEval.completedCount).toBe(5);
    }
  });

  it('handles scoring boundaries cleanly: empty, English-only, irrelevant Chinese, keyword fragment, partial, and synonym paraphrase', () => {
    const sample = ENG1_TRANSLATION_SETS[0].sentences[0];

    // 1. Empty / whitespace
    const emptyRes = evaluateTranslationAttempt('   ', sample);
    expect(emptyRes.score).toBe(0);
    expect(emptyRes.bandLabel).toBe('待作答');
    expect(emptyRes.matchedKeywords).toEqual([]);
    expect(emptyRes.missingKeywords).toEqual(sample.scoringKeywords);

    // 2. Non-Chinese English paste
    const englishOnlyRes = evaluateTranslationAttempt(sample.english, sample);
    expect(englishOnlyRes.score).toBe(0);
    expect(englishOnlyRes.bandLabel).toBe('待作答');

    // 3. Unrelated Chinese sentence
    const unrelatedRes = evaluateTranslationAttempt(
      '今天下午公园里的风很轻柔，路边行人在草坪上散步聊天。',
      sample
    );
    expect(unrelatedRes.score).toBe(0);
    expect(unrelatedRes.bandLabel).toBe('要点缺失');
    expect(unrelatedRes.matchedKeywords).toEqual([]);

    // 4. Short keyword-stuffing fragment must stay capped <= 0.5
    const fragmentRes = evaluateTranslationAttempt('科学史学家引导', sample);
    expect(fragmentRes.score).toBeLessThanOrEqual(0.5);
    expect(fragmentRes.missingKeywords.length).toBeGreaterThan(0);

    // 5. Partial valid translation (hits 2/4 points + reasonable length -> ~1.0)
    const partialRes = evaluateTranslationAttempt(
      '然而科学史学家反复证明，决定观测哪些内容这件事其实总会受到一些观念的引导。',
      sample
    );
    expect(partialRes.score).toBeGreaterThanOrEqual(1);
    expect(partialRes.score).toBeLessThanOrEqual(1.5);
    expect(partialRes.missingKeywords.length).toBeGreaterThan(0);
    expect(partialRes.feedback).toContain(partialRes.missingKeywords[0]);

    // 6. Natural Chinese paraphrase using alias expressions -> high score (1.5 or 2.0)
    const paraphraseRes = evaluateTranslationAttempt(
      '不过，科学史学者多次证明，决定哪些现象值得仔细测量，总是受观察者脑中已有理论假设的主导。',
      sample
    );
    expect(paraphraseRes.score).toBe(2);
    expect(paraphraseRes.missingKeywords).toEqual([]);
    expect(paraphraseRes.bandLabel).toBe('高分精译');

    // 7. Empty set evaluation totals 0
    const emptySetEval = evaluateTranslationSet({}, ENG1_TRANSLATION_SETS[0]);
    expect(emptySetEval.totalScore).toBe(0);
    expect(emptySetEval.completedCount).toBe(0);
  });
});
