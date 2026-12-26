import { afterEach, describe, expect, it } from 'vitest';
import { createFreshFormalStudyState } from '../data/seedData';
import {
  buildLocalRagIndex,
  clearLocalRagIndex,
  formatRagCitation,
  formatRagContextForPrompt,
  getRagIndexStats,
  loadLocalRagIndex,
  saveLocalRagIndex,
  searchLocalRagIndex,
  stemEnglishWord,
  tokenizeBilingual,
} from '../services/localRag';
import {
  assembleMistakeSurgeryQuestions,
  buildMistakeDnaClusters,
  getDominantMistakeCluster,
  inferMistakeReasonTag,
  resolveMistakeReasonTag,
} from '../services/mistakeDna';
import {
  exportQuestionBankAsJson,
  exportQuestionBankAsMarkdown,
  getSampleQuestionTemplate,
  parseQuestionBankContent,
} from '../services/questionBankImport';
import {
  SAMPLE_ANKI_ENG1_TSV,
  SAMPLE_BIO_TERMS_CSV,
  buildVocabImportPreview,
  extractPhonetic,
  parseApkgBuffer,
  stripAnkiHtml,
  stripOuterLatexDelimiters,
} from '../services/vocabImport';
import type { MistakeItem, MistakeReasonTag, Question } from '../types';

const originalLocalStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

afterEach(() => {
  if (originalLocalStorageDesc) {
    Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDesc);
  } else {
    delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});

describe('Question-bank JSON / Markdown / CSV import, KaTeX guard & dedup', () => {
  it('parses official JSON, Markdown, and CSV templates with 0 errors and supports export round-trip', () => {
    const formal = createFreshFormalStudyState();
    const baseOpts = {
      defaultCourseId: 'course-math2',
      defaultNodeId: 'node-m2-1',
      existingQuestions: formal.questions,
      validCourseIds: new Set(formal.courses.map((c) => c.id)),
      validNodeIds: new Set(formal.nodes.map((n) => n.id)),
      nodeToCourseMap: new Map(formal.nodes.map((n) => [n.id, n.courseId])),
    };

    const jsonPreview = parseQuestionBankContent(getSampleQuestionTemplate('json'), 'json', baseOpts);
    expect(jsonPreview.errors).toHaveLength(0);
    expect(jsonPreview.validQuestions).toHaveLength(3);
    expect(jsonPreview.skippedDuplicates).toBe(0);

    const mdPreview = parseQuestionBankContent(
      getSampleQuestionTemplate('markdown'),
      'markdown',
      baseOpts
    );
    expect(mdPreview.errors).toHaveLength(0);
    expect(mdPreview.validQuestions).toHaveLength(3);

    const csvPreview = parseQuestionBankContent(getSampleQuestionTemplate('csv'), 'csv', baseOpts);
    expect(csvPreview.errors).toHaveLength(0);
    expect(csvPreview.validQuestions).toHaveLength(3);

    // Round-trip JSON & Markdown export -> re-import into empty existing set
    const exportedJson = exportQuestionBankAsJson(jsonPreview.validQuestions, '测试导出');
    const roundTripJson = parseQuestionBankContent(exportedJson, 'json', {
      ...baseOpts,
      existingQuestions: [],
    });
    expect(roundTripJson.errors).toHaveLength(0);
    expect(roundTripJson.validQuestions).toHaveLength(3);

    const exportedMd = exportQuestionBankAsMarkdown(mdPreview.validQuestions, formal.courses);
    const roundTripMd = parseQuestionBankContent(exportedMd, 'markdown', {
      ...baseOpts,
      existingQuestions: [],
    });
    expect(roundTripMd.errors).toHaveLength(0);
    expect(roundTripMd.validQuestions).toHaveLength(3);
  });

  it('rejects malformed KaTeX expressions and deduplicates by ID and normalized prompt', () => {
    const formal = createFreshFormalStudyState();
    const existing = formal.questions[0];

    const payload = JSON.stringify({
      questions: [
        {
          id: existing.id,
          type: 'single',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          prompt: '这是一道重复 ID 题目用于去重验证。',
          options: ['A. 1', 'B. 2', 'C. 3', 'D. 4'],
          correctAnswer: 'A',
          explanation: '重复 ID 应跳过。',
        },
        {
          type: 'single',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          prompt: `   ${existing.prompt}   `,
          options: ['A. 1', 'B. 2', 'C. 3', 'D. 4'],
          correctAnswer: 'A',
          explanation: '重复题干应跳过。',
        },
        {
          id: 'q-bad-katex-1',
          type: 'single',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          prompt: '求极限 $\\frac{1}{x$ 的值。',
          options: ['A. 0', 'B. 1', 'C. 2', 'D. 3'],
          correctAnswer: 'A',
          explanation: '无效花括号应触发 KaTeX 拦截。',
        },
        {
          id: 'q-valid-new-1',
          type: 'single',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          prompt: '当 $x \\to 0$ 时，$\\frac{\\sin(3x)}{x}$ 的极限等于（ ）。',
          options: ['A. $1$', 'B. $3$', 'C. $0$', 'D. $\\infty$'],
          correctAnswer: 'B',
          explanation: '利用等价无穷小 $\\sin(3x) \\sim 3x$ 得极限为 $3$。',
        },
      ],
    });

    const res = parseQuestionBankContent(payload, 'json', {
      defaultCourseId: 'course-math2',
      defaultNodeId: 'node-m2-1',
      existingQuestions: formal.questions,
      validCourseIds: new Set(formal.courses.map((c) => c.id)),
      validNodeIds: new Set(formal.nodes.map((n) => n.id)),
    });

    expect(res.skippedDuplicates).toBe(2);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0].reason).toMatch(/KaTeX|LaTeX|公式/i);
    expect(res.validQuestions).toHaveLength(1);
    expect(res.validQuestions[0].id).toBe('q-valid-new-1');
  });
});

describe('Anki / TSV / CSV vocab import & HTML/KaTeX sanitization', () => {
  it('parses built-in TSV and CSV sample decks cleanly with IPA & secondary meanings', () => {
    const tsv = buildVocabImportPreview(SAMPLE_ANKI_ENG1_TSV, {
      targetDeck: 'english_vocab',
      sourceFileName: 'eng1.tsv',
      existingFlashcards: [],
    });
    expect(tsv.format).toBe('tsv');
    expect(tsv.validItems).toHaveLength(6);
    expect(tsv.errors).toHaveLength(0);
    expect(tsv.validItems[0].front).toBe('exploit');
    expect(tsv.validItems[0].phonetic).toBe('/ɪkˈsplɔɪt/');
    expect(tsv.validItems[0].secondaryMeaning).toContain('熟词僻义');

    const csv = buildVocabImportPreview(SAMPLE_BIO_TERMS_CSV, {
      targetDeck: 'bio_term',
      sourceFileName: 'bio.csv',
      existingFlashcards: [],
    });
    expect(csv.format).toBe('csv');
    expect(csv.validItems).toHaveLength(5);
    expect(csv.errors).toHaveLength(0);
    expect(csv.validItems[0].front).toContain('Epigenetics');
  });

  it('strips HTML/sound/cloze tags, enforces KaTeX Rule B, deduplicates, and guards invalid .apkg', async () => {
    const cleaned = stripAnkiHtml(
      '<b>ubiquitous</b> [sound:a.mp3] <div>{{c1::adj.::词性}} 普遍存在的<br/>&amp; 无处不在</div>'
    );
    expect(cleaned).not.toMatch(/<[^>]+>/);
    expect(cleaned).not.toContain('[sound:');
    expect(cleaned).toContain('ubiquitous');
    expect(cleaned).toContain('adj.');
    expect(cleaned).toContain('& 无处不在');

    expect(extractPhonetic('mitigate /ˈmɪtɪɡeɪt/')).toEqual({
      cleaned: 'mitigate',
      phonetic: '/ˈmɪtɪɡeɪt/',
    });
    expect(stripOuterLatexDelimiters('$$\\int_0^1 x^2 dx$$')).toBe('\\int_0^1 x^2 dx');
    expect(stripOuterLatexDelimiters('$E=mc^2$')).toBe('E=mc^2');

    const messy = [
      '<b>ephemeral</b> [sound:e.mp3]\t[ɪˈfemərəl] <div>adj. 短暂的</div>',
      'EPHEMERAL\t重复词条应跳过',
      'salient\t/ˈseɪliənt/\tadj. 显著的',
    ].join('\n');
    const preview = buildVocabImportPreview(messy, {
      targetDeck: 'english_vocab',
      sourceFileName: 'anki.tsv',
      existingFlashcards: [],
    });
    expect(preview.validItems).toHaveLength(2);
    expect(preview.duplicateCount).toBe(1);
    expect(preview.validItems[0].phonetic).toBe('[ɪˈfemərəl]');

    const badApkg = await parseApkgBuffer(new Uint8Array([1, 2, 3, 4]), {
      sourceFileName: 'broken.apkg',
    });
    expect(badApkg.validItems).toHaveLength(0);
    expect(badApkg.errors.length).toBeGreaterThan(0);
  });
});

describe('Mistake DNA 5-tag clustering & 15-minute surgical drill assembly', () => {
  it('auto-infers all 5 cognitive mistake tags, keeps empty clusters 0-NaN, and assembles surgical drills', () => {
    const formal = createFreshFormalStudyState();

    expect(inferMistakeReasonTag({ userNote: '审题漏了边界条件' })).toBe('misread_condition');
    expect(inferMistakeReasonTag({ userNote: '正负号算错了' })).toBe('calculation_slip');
    expect(inferMistakeReasonTag({ userNote: '泰勒展开公式忘背了' })).toBe('memory_lapse');
    expect(inferMistakeReasonTag({ userNote: '辅助函数构造卡壳' })).toBe('stuck_strategy');
    expect(inferMistakeReasonTag({ userNote: '竞争性抑制概念混淆' })).toBe('concept_gap');

    const emptyClusters = buildMistakeDnaClusters([], formal.questions, formal.courses, formal.nodes);
    expect(emptyClusters).toHaveLength(5);
    for (const c of emptyClusters) {
      expect(c.count).toBe(0);
      expect(c.sharePct).toBe(0);
      expect(Number.isNaN(c.sharePct)).toBe(false);
    }
    expect(getDominantMistakeCluster(emptyClusters)).toBeNull();

    const mathQs = formal.questions.filter((q) => q.courseId === 'course-math2');
    const bioQs = formal.questions.filter((q) => q.courseId === 'course-nju-bio');
    const engQs = formal.questions.filter((q) => q.courseId === 'course-eng1');

    const makeMistake = (
      id: string,
      q: Question,
      reasonTag: MistakeReasonTag,
      resolved: boolean,
      wrongCount: number
    ): MistakeItem => ({
      id,
      questionId: q.id,
      courseId: q.courseId,
      nodeId: q.nodeId,
      wrongAnswer: 'A',
      errorTag: '概念混淆',
      reasonTag,
      aiDiagnosis: '测试诊断',
      wrongCount,
      resolved,
      lastWrongAt: '2026-12-25T10:00:00.000Z',
      nextReviewAt: '2026-12-27T10:00:00.000Z',
    });

    const fixture: MistakeItem[] = [
      makeMistake('m1', mathQs[0], 'calculation_slip', false, 3),
      makeMistake('m2', mathQs[1], 'calculation_slip', false, 2),
      makeMistake('m3', mathQs[2], 'calculation_slip', false, 1),
      makeMistake('m4', mathQs[3], 'calculation_slip', true, 1),
      makeMistake('m5', bioQs[0], 'concept_gap', false, 4),
      makeMistake('m6', bioQs[1], 'concept_gap', false, 2),
      makeMistake('m7', bioQs[2], 'concept_gap', true, 1),
      makeMistake('m8', engQs[0], 'misread_condition', false, 2),
      makeMistake('m9', engQs[1], 'misread_condition', false, 1),
      makeMistake('m10', mathQs[4], 'stuck_strategy', false, 2),
    ];

    expect(resolveMistakeReasonTag(fixture[0], mathQs[0])).toBe('calculation_slip');

    const clusters = buildMistakeDnaClusters(fixture, formal.questions, formal.courses, formal.nodes);
    expect(clusters[0].reasonTag).toBe('calculation_slip');
    expect(clusters[0].sharePct).toBe(40);
    expect(clusters[0].unresolvedCount).toBe(3);
    expect(clusters.reduce((sum, c) => sum + c.sharePct, 0)).toBe(100);
    expect(getDominantMistakeCluster(clusters)?.reasonTag).toBe('calculation_slip');

    // Targeted drill reinforces 2 concept_gap mistakes with same-node siblings up to 4
    const bioSurgery = assembleMistakeSurgeryQuestions(fixture, formal.questions, 'concept_gap');
    expect(bioSurgery.targetTag).toBe('concept_gap');
    expect(bioSurgery.questions).toHaveLength(4);
    expect(bioSurgery.questions[0].id).toBe(bioQs[0].id);

    // Untargeted drill caps at 6 and leads with highest wrongCount
    const allSurgery = assembleMistakeSurgeryQuestions(fixture, formal.questions);
    expect(allSurgery.questions).toHaveLength(6);
    expect(allSurgery.questions[0].id).toBe(bioQs[0].id);
    expect(new Set(allSurgery.questions.map((q) => q.id)).size).toBe(6);
  });
});

describe('Pure offline bilingual BM25 Local Study RAG', () => {
  it('ranks bilingual CJK + English stemmed queries, formats citations and persists safely', () => {
    expect(stemEnglishWord('methylation')).toBe('methylate');
    expect(stemEnglishWord('regulating')).toBe('regulat');
    const tokens = tokenizeBilingual('氧化磷酸化 ATP synthase');
    expect(tokens).toContain('氧化');
    expect(tokens).toContain('atp');

    const store = new Map<string, string>();
    const mockStorage: Storage = {
      length: 0,
      key: () => null,
      getItem: (k) => (store.has(k) ? (store.get(k) ?? null) : null),
      setItem: (k, v) => {
        store.set(k, String(v));
      },
      removeItem: (k) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    };
    Object.defineProperty(globalThis, 'localStorage', {
      value: mockStorage,
      configurable: true,
      writable: true,
    });

    const index = buildLocalRagIndex([
      {
        fileName: '高数强化讲义.pdf',
        text: [
          '--- 第 41 页 ---',
          '第三讲 中值定理与泰勒展开。利用带佩亚诺余项的泰勒公式处理 0/0 型极限时，需先按分母阶数展开至同阶，常见展开包含 $\\sin x = x - \\frac{x^3}{6} + o(x^3)$、$\\tan x = x + \\frac{x^3}{3} + o(x^3)$ 与 $\\ln(1+x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} + o(x^3)$。对于拉格朗日中值定理与柯西中值定理证明题，优先构造辅助函数并检验区间端点连续性与开区间可导性，考场中切忌直接对加减项局部替换等价无穷小。',
          '--- 第 42 页 ---',
          '第八讲 极坐标二重积分与对称性。当积分区域为圆域、扇形或偏心圆环时，令 $x = r\\cos\\theta, y = r\\sin\\theta$，面积微元必须乘雅可比因子 $d\\sigma = r\\,dr\\,d\\theta$，先积 $r$ 后积 $\\theta$。确定极径上下限时从原点沿极角射线穿入穿出；若被积函数满足奇偶对称性或轮换对称性，可大幅化简计算量。',
        ].join('\n\n'),
      },
      {
        fileName: '南大生化核心笔记.md',
        text: [
          '## 氧化磷酸化与 ATP 合酶偶联',
          '呼吸链复合物 I、III、IV 跨膜泵出质子建立质子梯度。寡霉素 Oligomycin 阻断 F0 质子通道使 ATP 合成与耗氧同步下降。',
        ].join('\n\n'),
      },
      {
        fileName: 'Nature_Epigenetics.md',
        text: [
          '## Epigenetic Crop Priming',
          'Transgenerational epigenetic priming in crops depends on DNA methylation remodeling and histone H3K27me3 reprogramming under drought stress.',
        ].join('\n\n'),
      },
    ]);

    const stats = getRagIndexStats(index);
    expect(stats.totalFiles).toBe(3);
    expect(stats.totalChunks).toBeGreaterThanOrEqual(3);

    const mathHits = searchLocalRagIndex(index, '极坐标 二重积分 雅可比', 3);
    expect(mathHits.length).toBeGreaterThanOrEqual(1);
    expect(mathHits[0].citation).toBe('[高数强化讲义.pdf · P.42]');
    expect(formatRagCitation(mathHits[0].chunk)).toBe('[高数强化讲义.pdf · P.42]');

    const bioHits = searchLocalRagIndex(index, '氧化磷酸化 Oligomycin 质子梯度', 3);
    expect(bioHits[0].citation).toBe('[南大生化核心笔记.md · §氧化磷酸化与 ATP 合酶偶联]');

    const engHits = searchLocalRagIndex(index, 'epigenetic methylation drought crops', 3);
    expect(engHits[0].chunk.fileName).toBe('Nature_Epigenetics.md');

    const promptCtx = formatRagContextForPrompt([mathHits[0], bioHits[0]], 1600);
    expect(promptCtx).toContain('[高数强化讲义.pdf · P.42]');
    expect(promptCtx).toContain('[南大生化核心笔记.md · §氧化磷酸化与 ATP 合酶偶联]');

    const saved = saveLocalRagIndex(index);
    expect(saved.ok).toBe(true);
    const reloaded = loadLocalRagIndex();
    expect(getRagIndexStats(reloaded).totalFiles).toBe(3);
    expect(searchLocalRagIndex(reloaded, '极坐标 雅可比', 1)[0].citation).toBe(
      '[高数强化讲义.pdf · P.42]'
    );

    clearLocalRagIndex();
    expect(getRagIndexStats(loadLocalRagIndex()).totalChunks).toBe(0);
  });
});
