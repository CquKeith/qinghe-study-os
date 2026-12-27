import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { createFreshFormalStudyState } from '../data/seedData';
import {
  SAMPLE_WHOLE_EXAM_PAPER,
  computeWholeExamPaperStats,
  convertParsedPaperItemsToQuestions,
  parseWholeExamPaper,
  revalidateParsedPaperItem,
} from '../services/questionBankImport';

function assertAllMathRendersCleanly(text: string): void {
  const inlineMatches = text.match(/\$\$[\s\S]+?\$\$|\$[^$\n]+\$/g) || [];
  for (const token of inlineMatches) {
    const isBlock = token.startsWith('$$');
    const expr = isBlock ? token.slice(2, -2).trim() : token.slice(1, -1).trim();
    if (!expr) continue;
    expect(() =>
      katex.renderToString(expr, {
        displayMode: isBlock,
        throwOnError: true,
        strict: false,
      })
    ).not.toThrow();
  }
}

describe('Whole-Paper Exam Splitter (parseWholeExamPaper)', () => {
  it('parses built-in SAMPLE_WHOLE_EXAM_PAPER across Math II, Eng I, and NJU Bio with 0 errors and 0 seed duplicates', () => {
    const formal = createFreshFormalStudyState();
    const res = parseWholeExamPaper(SAMPLE_WHOLE_EXAM_PAPER, {
      defaultCourseId: 'course-math2',
      defaultNodeId: 'node-m2-1',
      existingQuestions: formal.questions,
      validCourseIds: new Set(formal.courses.map((c) => c.id)),
      validNodeIds: new Set(formal.nodes.map((n) => n.id)),
      nodeToCourseMap: new Map(formal.nodes.map((n) => [n.id, n.courseId])),
    });

    expect(res.paperTitle).toContain('2025 考研联考仿真真题套卷');
    expect(res.warnings).toHaveLength(0);
    expect(res.stats).toEqual({
      total: 6,
      single: 2,
      multi: 1,
      fill: 1,
      shortAnswer: 2,
      subjective: 3,
      duplicateCount: 0,
      katexErrorCount: 0,
      missingAnswerCount: 0,
    });

    // Q1: Math II single choice with inline same-row options & KaTeX
    const q1 = res.items[0];
    expect(q1.type).toBe('single');
    expect(q1.courseId).toBe('course-math2');
    expect(q1.options).toHaveLength(4);
    expect(q1.correctAnswer).toBe('C');
    expect(q1.explanation).toContain('泰勒展开');

    // Q2: English I single choice with multi-line options & Answer:/Explanation:
    const q2 = res.items[1];
    expect(q2.type).toBe('single');
    expect(q2.courseId).toBe('course-eng1');
    expect(q2.options).toHaveLength(4);
    expect(q2.correctAnswer).toBe('B');
    expect(q2.explanation).toContain('corroborate');

    // Q3: NJU Bio multi choice backfilled from trailing 参考答案与解析
    const q3 = res.items[2];
    expect(q3.type).toBe('multi');
    expect(q3.courseId).toBe('course-nju-bio');
    expect(q3.options).toHaveLength(4);
    expect(q3.correctAnswer).toEqual(['A', 'B', 'D']);
    expect(q3.explanation).toContain('H3K9me3');

    // Q4: Math II fill-in-the-blank backfilled from trailing key
    const q4 = res.items[3];
    expect(q4.type).toBe('fill');
    expect(q4.questionType).toBe('short_answer');
    expect(q4.courseId).toBe('course-math2');
    expect(q4.correctAnswer).toBe('$3$');
    expect(q4.explanation).toContain('特征多项式');

    // Q5: Math II multi-part calculation preserving (1) & (2) inside one stem
    const q5 = res.items[4];
    expect(q5.type).toBe('short_answer');
    expect(q5.prompt).toContain('(1)');
    expect(q5.prompt).toContain('(2)');
    expect(String(q5.correctAnswer)).toContain('y = x - 1');

    // Q6: NJU Bio subjective with 参考答案： and 思路点拨：
    const q6 = res.items[5];
    expect(q6.type).toBe('short_answer');
    expect(q6.courseId).toBe('course-nju-bio');
    expect(String(q6.correctAnswer)).toContain('质子电化学梯度');
    expect(q6.explanation).toContain('三步作答');

    // Convert to Question[] and verify live KaTeX + zero raw **
    const questions = convertParsedPaperItemsToQuestions(res.items, {
      sourceTag: res.paperTitle,
    });
    expect(questions).toHaveLength(6);
    for (const q of questions) {
      expect(q.prompt).not.toContain('**');
      expect(q.explanation).not.toContain('**');
      assertAllMathRendersCleanly(q.prompt);
      assertAllMathRendersCleanly(q.explanation);
      if (q.options) {
        for (const opt of q.options) {
          expect(opt).not.toContain('**');
          assertAllMathRendersCleanly(opt);
        }
      }
      if (typeof q.correctAnswer === 'string') {
        assertAllMathRendersCleanly(q.correctAnswer);
      }
    }
  });

  it('splits same-line options, two-per-line options, stem-glued options, and ignores false positives in prose/math', () => {
    const paper = [
      '2025 考研数学与英语混合测试卷',
      '',
      '一、选择题',
      '1. 当 $x \\to 0$ 时，极限 $\\lim_{x \\to 0} \\frac{\\sin(2x)}{x}$ 等于（ ） A. $0$  B. $1$  C. $2$  D. $\\infty$',
      '答案：C',
      '',
      '2. 设矩阵 $A$ 与 $B$ 满足 $AB = E$，下列结论正确的是（ ）。',
      'A. $BA = E$   B. $A + B = E$',
      'C. $|A| = 0$  D. $r(A) < n$',
      '答案：A',
      '',
      '3. According to Prof. A. Smith, the compound $A.B$ alters membrane fluidity most strongly via ( ).',
      'A. cholesterol insertion B. rapid hydrolysis C. covalent cross-linking D. proton efflux',
      'Answer: A',
      'Explanation: Single-space inline options split cleanly without splitting Prof. A. Smith.',
    ].join('\n');

    const res = parseWholeExamPaper(paper);
    expect(res.stats.total).toBe(3);
    expect(res.stats.single).toBe(3);
    expect(res.stats.katexErrorCount).toBe(0);

    expect(res.items[0].options).toEqual(['A. $0$', 'B. $1$', 'C. $2$', 'D. $\\infty$']);
    expect(res.items[0].correctAnswer).toBe('C');

    expect(res.items[1].options).toEqual([
      'A. $BA = E$',
      'B. $A + B = E$',
      'C. $|A| = 0$',
      'D. $r(A) < n$',
    ]);
    expect(res.items[1].correctAnswer).toBe('A');

    expect(res.items[2].prompt).toContain('Prof. A. Smith');
    expect(res.items[2].prompt).toContain('$A.B$');
    expect(res.items[2].options).toEqual([
      'A. cholesterol insertion',
      'B. rapid hydrolysis',
      'C. covalent cross-linking',
      'D. proton efflux',
    ]);
    expect(res.items[2].correctAnswer).toBe('A');
  });

  it('backfills concentrated end-of-paper answer keys (compact 1.A 2.BC 3.D and range 1-4: A B CD A) and auto-detects multi-choice', () => {
    const compactPaper = [
      '2024 考研政治冲刺模拟卷',
      '',
      '一、选择题',
      '1、实践的本质是人类能动地改造世界的社会性的物质活动，其最基本形式是（ ）。',
      'A. 物质生产实践',
      'B. 社会政治实践',
      'C. 科学文化实践',
      'D. 虚拟实践',
      '',
      '2、关于矛盾的同一性与斗争性，下列说法正确的有（ ）。',
      'A. 同一性是绝对的，斗争性是相对的',
      'B. 同一性是有条件的、相对的',
      'C. 斗争性是无条件的、绝对的',
      'D. 二者彼此独立互不依存',
      '',
      '3、新发展格局最本质的特征是实现（ ）。',
      'A. 外向型扩张  B. 区域分割  C. 要素粗放增长  D. 高水平的自立自强',
      '',
      '参考答案：1.A 2.BC 3.D',
    ].join('\n');

    const compactRes = parseWholeExamPaper(compactPaper, {
      defaultCourseId: 'course-politics',
      defaultNodeId: 'node-pol-1',
    });

    expect(compactRes.stats.total).toBe(3);
    expect(compactRes.stats.single).toBe(2);
    expect(compactRes.stats.multi).toBe(1);
    expect(compactRes.stats.missingAnswerCount).toBe(0);
    expect(compactRes.items[0].correctAnswer).toBe('A');
    expect(compactRes.items[1].type).toBe('multi');
    expect(compactRes.items[1].correctAnswer).toEqual(['B', 'C']);
    expect(compactRes.items[2].correctAnswer).toBe('D');

    // Range key test: 1-4: A B CD A
    const rangePaper = [
      'Section I Multiple Choice',
      'Q1. Question one stem here.',
      'A. opt1  B. opt2  C. opt3  D. opt4',
      'Q2. Question two stem here.',
      'A. opt1  B. opt2  C. opt3  D. opt4',
      'Q3. Select all that apply for question three.',
      'A. opt1  B. opt2  C. opt3  D. opt4',
      'Q4. Question four stem here.',
      'A. opt1  B. opt2  C. opt3  D. opt4',
      '',
      'Answer Key:',
      '1-4: A B CD A',
    ].join('\n');

    const rangeRes = parseWholeExamPaper(rangePaper, {
      defaultCourseId: 'course-eng1',
      defaultNodeId: 'node-e1-1',
    });

    expect(rangeRes.stats.total).toBe(4);
    expect(rangeRes.items[0].correctAnswer).toBe('A');
    expect(rangeRes.items[1].correctAnswer).toBe('B');
    expect(rangeRes.items[2].type).toBe('multi');
    expect(rangeRes.items[2].correctAnswer).toEqual(['C', 'D']);
    expect(rangeRes.items[3].correctAnswer).toBe('A');
  });

  it('supports paren numbering (1)/(2), mixed fill/short_answer sections, PDF page breaks, and preserves multi-step subjective answers', () => {
    const paper = [
      '--- 第 1 页 ---',
      '南京大学生物学仿真卷',
      '',
      '一、选择题',
      '(1) 酶的竞争性抑制剂对米氏常数 $K_m$ 的影响是（ ）。',
      'A. 增大  B. 减小  C. 不变  D. 归零',
      '【答案】A',
      '（2）下列细胞器中含有双层膜结构的是（ ）。',
      'A. 溶酶体  B. 过氧化物酶体  C. 线粒体  D. 高尔基体',
      '【答案】C',
      '',
      '--- 第 2 页 ---',
      '三、填空/解答题',
      '17. 在真核细胞有氧呼吸中，1 分子葡萄糖经糖酵解净生成 ______ 分子 ATP。',
      '答案：2',
      '解析：糖酵解消耗 2 分子 ATP、生成 4 分子 ATP，净生成 2 分子 ATP。',
      '',
      '18. 已知函数 $f(x) = x^3 - 3x$，完成下列两问：',
      '(1) 求 $f(x)$ 的单调区间；',
      '(2) 列出求极值的关键步骤。',
      '答案：',
      '1. 求导得 $f\'(x) = 3x^2 - 3$，驻点为 $x = \\pm 1$；',
      '2. 列表判断符号得极大值 $f(-1) = 2$，极小值 $f(1) = -2$。',
      '思路点拨：先求导找驻点，再按一阶导数变号法则判别极值。',
    ].join('\n');

    const res = parseWholeExamPaper(paper, {
      defaultCourseId: 'course-nju-bio',
      defaultNodeId: 'node-bio-1',
    });

    expect(res.stats.total).toBe(4);
    expect(res.stats.single).toBe(2);
    expect(res.stats.fill).toBe(1);
    expect(res.stats.shortAnswer).toBe(1);
    expect(res.stats.subjective).toBe(2);
    expect(res.stats.katexErrorCount).toBe(0);

    expect(res.items[2].type).toBe('fill');
    expect(res.items[2].correctAnswer).toBe('2');

    // Q18 keeps both (1)/(2) in stem AND 1./2. steps inside its subjective answer
    expect(res.items[3].type).toBe('short_answer');
    expect(res.items[3].questionNumber).toBe(18);
    expect(res.items[3].prompt).toContain('(1)');
    expect(res.items[3].prompt).toContain('(2)');
    expect(String(res.items[3].correctAnswer)).toContain('1. 求导得');
    expect(String(res.items[3].correctAnswer)).toContain('2. 列表判断符号');
    expect(res.items[3].explanation).toContain('一阶导数变号法则');
  });

  it('flags invalid inline/block KaTeX formulas, supports live revalidation after fix, and detects duplicates vs bank and intra-paper', () => {
    const formal = createFreshFormalStudyState();
    const existingSeedQuestion = formal.questions[0];

    const paper = [
      '2025 校验与去重测试卷',
      '',
      '一、单项选择题',
      `1. ${existingSeedQuestion.prompt}`,
      'A. 1  B. 2  C. 3  D. 4',
      '【答案】A',
      '',
      '2. 求极限 $\\lim_{x \\to 0} \\frac{\\sin x}{x$ 的值。',
      'A. 0  B. 1  C. 2  D. 3',
      '【答案】B',
      '',
      '3. 某独立测试新题：计算 $$\\int_0^1 x^2 dx 的结果（未闭合块级公式）。',
      '【答案】$\\frac{1}{3}$',
      '',
      '4. 某独立测试新题：计算 $$\\int_0^1 x^2 dx 的结果（未闭合块级公式）。',
      '【答案】$\\frac{1}{3}$',
    ].join('\n');

    const res = parseWholeExamPaper(paper, {
      defaultCourseId: 'course-math2',
      defaultNodeId: 'node-m2-1',
      existingQuestions: formal.questions,
    });

    expect(res.stats.total).toBe(4);
    expect(res.stats.duplicateCount).toBe(2); // Q1 matches existing bank; Q4 duplicates Q3 intra-paper
    expect(res.items[0].isDuplicate).toBe(true);
    expect(res.items[0].duplicateReason).toContain('现有题库');
    expect(res.items[3].isDuplicate).toBe(true);
    expect(res.items[3].duplicateReason).toContain('本卷');

    expect(res.stats.katexErrorCount).toBe(3); // Q2, Q3, Q4 all have KaTeX errors
    expect(res.items[1].katexError).toBeTruthy();
    expect(res.items[2].katexError).toContain('$$');

    // Interactive edit fixes Q2's broken brace -> KaTeX error clears to null
    const fixedQ2 = revalidateParsedPaperItem({
      ...res.items[1],
      prompt: '求极限 $\\lim_{x \\to 0} \\frac{\\sin x}{x}$ 的值。',
    });
    expect(fixedQ2.katexError).toBeNull();

    const updatedStats = computeWholeExamPaperStats([
      res.items[0],
      fixedQ2,
      res.items[2],
      res.items[3],
    ]);
    expect(updatedStats.katexErrorCount).toBe(2);
  });

  it('handles empty, whitespace-only, and malformed/unstructured text gracefully without throwing', () => {
    const emptyRes = parseWholeExamPaper('');
    expect(emptyRes.items).toHaveLength(0);
    expect(emptyRes.stats.total).toBe(0);
    expect(emptyRes.warnings).toHaveLength(0);

    const spacesRes = parseWholeExamPaper('   \n\t\r\n   ', {
      defaultTitle: '空白试卷',
    });
    expect(spacesRes.paperTitle).toBe('空白试卷');
    expect(spacesRes.items).toHaveLength(0);

    const garbageRes = parseWholeExamPaper(
      '这是一段没有任何题号、没有选项也没有结构的乱码文本 %%% ### $$$ @@@'
    );
    expect(garbageRes.items).toHaveLength(0);
    expect(garbageRes.stats.total).toBe(0);
    expect(garbageRes.warnings.length).toBeGreaterThan(0);

    // Question with missing answer should warn cleanly rather than crashing
    const noAnswerRes = parseWholeExamPaper(
      '一、单选题\n1. 设 $f(x)=x^2$，求 $f\'(1)$。\nA. 1  B. 2  C. 3  D. 4'
    );
    expect(noAnswerRes.items).toHaveLength(1);
    expect(noAnswerRes.items[0].answerMissing).toBe(true);
    expect(noAnswerRes.stats.missingAnswerCount).toBe(1);
    expect(noAnswerRes.warnings.length).toBeGreaterThan(0);
  });

  it('extracts same-line combined answer+explanation markers and semicolon-delimited trailing keys', () => {
    const paper = [
      '2025 考研高数微练卷',
      '',
      '一、选择题',
      '1. 极限 $\\lim_{n \\to \\infty} (1 + \\frac{1}{n})^n$ 等于（ ）。',
      'A. $1$  B. $e$  C. $e^2$  D. $0$',
      '【答案】B 【解析】第二重要极限定义即得结果为 $e$。',
      '',
      '2. 下列函数中在 $x = 0$ 处连续但不可导的有（ ）。',
      'A. $|x|$',
      'B. $x^{1/3}$',
      'C. $x^2$',
      'D. $\\sin x$',
      '',
      '3. 设 $y = \\ln(1 + x^2)$，则 $y\'(1)$ 等于（ ）。',
      'A. $0$  B. $1$  C. $2$  D. $\\frac{1}{2}$',
      '',
      '参考答案：2、AB；3、B',
    ].join('\n');

    const res = parseWholeExamPaper(paper);
    expect(res.stats.total).toBe(3);
    expect(res.stats.single).toBe(2);
    expect(res.stats.multi).toBe(1);
    expect(res.stats.katexErrorCount).toBe(0);
    expect(res.items[0].correctAnswer).toBe('B');
    expect(res.items[0].explanation).toContain('第二重要极限');
    expect(res.items[1].type).toBe('multi');
    expect(res.items[1].correctAnswer).toEqual(['A', 'B']);
    expect(res.items[2].correctAnswer).toBe('B');
  });
});
