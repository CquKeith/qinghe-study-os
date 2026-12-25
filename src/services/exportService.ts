import katex from 'katex';
import type {
  Course,
  EssayTemplateItem,
  FormulaItem,
  KnowledgeNode,
  LongSentenceItem,
  MistakeItem,
  Question,
} from '../types';

export interface MistakePaperExportOptions {
  includeAnswers?: boolean;
  title?: string;
  openPrintWindow?: boolean;
  triggerDownload?: boolean;
}

export interface MistakePaperExportResult {
  html: string;
  fileName: string;
  questionCount: number;
  openedPrint: boolean;
}

export interface NotesMarkdownExportOptions {
  studentName?: string;
  targetLabel?: string;
  longSentences?: LongSentenceItem[];
  essayTemplates?: EssayTemplateItem[];
  triggerDownload?: boolean;
}

export interface NotesMarkdownExportResult {
  markdown: string;
  fileName: string;
  nodeCount: number;
  formulaCount: number;
}

function formatDateStamp(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Render mixed Chinese/English text containing $$...$$ block LaTeX and $...$ inline LaTeX
 * into self-contained HTML using KaTeX MathML output so exported standalone A4 HTML files
 * render razor-sharp equations completely offline without external CDN fonts.
 */
export function renderTextWithKaTeXHtml(text: string): string {
  if (!text) return '';
  const tokens: Array<{ type: 'text' | 'block' | 'inline'; content: string }> = [];
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null = null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', content: text.slice(lastIdx, match.index) });
    }
    if (match[1] !== undefined) {
      tokens.push({ type: 'block', content: match[1].trim() });
    } else if (match[2] !== undefined) {
      tokens.push({ type: 'inline', content: match[2].trim() });
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    tokens.push({ type: 'text', content: text.slice(lastIdx) });
  }

  return tokens
    .map((tok) => {
      if (tok.type === 'text') {
        return escapeHtml(tok.content).replace(/\n/g, '<br />');
      }
      try {
        return katex.renderToString(tok.content, {
          displayMode: tok.type === 'block',
          throwOnError: false,
          strict: 'ignore',
          output: 'mathml',
        });
      } catch {
        return `<code>${escapeHtml(tok.content)}</code>`;
      }
    })
    .join('');
}

function triggerFileDownload(content: string, fileName: string, mimeType: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } catch {
        // Ignore cleanup errors
      }
    }, 300);
  } catch {
    // Ignore in headless/non-DOM environments
  }
}

function questionTypeLabel(type: Question['type']): string {
  switch (type) {
    case 'single':
      return '单选题';
    case 'multi':
      return '多选题';
    case 'short_answer':
      return '计算 / 解答题';
    case 'feynman':
      return '原理阐述 / 费曼题';
    default:
      return '综合题';
  }
}

function formatAnswerText(ans: string | string[]): string {
  return Array.isArray(ans) ? ans.join('、') : ans;
}

/**
 * Generates a self-contained printable A4 Kaoyan Mistake Review Exam Paper HTML document
 * with pre-rendered KaTeX equations, clean @media print CSS, and optional page-2 Answer Key.
 */
export function exportMistakePaperHtml(
  mistakes: MistakeItem[],
  questions: Question[],
  courses: Course[],
  studentName = '林青禾',
  optionsOrIncludeAnswers: boolean | MistakePaperExportOptions = true
): MistakePaperExportResult {
  const opts: MistakePaperExportOptions =
    typeof optionsOrIncludeAnswers === 'boolean'
      ? { includeAnswers: optionsOrIncludeAnswers }
      : optionsOrIncludeAnswers;

  const includeAnswers = opts.includeAnswers ?? true;
  const triggerDownload = opts.triggerDownload ?? true;
  const openPrintWindow = opts.openPrintWindow ?? false;

  const dateStamp = formatDateStamp();
  const fileName = `青禾学律-28考研错题重测卷-${dateStamp}.html`;
  const paperTitle = opts.title || '青禾学律 · 28 考研错题重测专用卷';

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const questionMap = new Map(questions.map((q) => [q.id, q]));

  // Prioritize unresolved mistakes first, sorted by wrongCount desc; fall back to all mistakes if all resolved
  const unresolved = mistakes.filter((m) => !m.resolved);
  const chosenMistakes = (unresolved.length > 0 ? unresolved : mistakes)
    .slice()
    .sort((a, b) => b.wrongCount - a.wrongCount);

  const items = chosenMistakes
    .map((m) => ({
      mistake: m,
      question: questionMap.get(m.questionId),
      course: courseMap.get(m.courseId),
    }))
    .filter((entry): entry is { mistake: MistakeItem; question: Question; course: Course | undefined } =>
      Boolean(entry.question)
    );

  // Tag distribution summary
  const tagCounts = new Map<string, number>();
  for (const entry of items) {
    tagCounts.set(entry.mistake.errorTag, (tagCounts.get(entry.mistake.errorTag) ?? 0) + 1);
  }
  const tagSummaryHtml = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(
      ([tag, count]) =>
        `<span class="tag-pill">${escapeHtml(tag)} <strong>×${count}</strong></span>`
    )
    .join('');

  const problemsHtml =
    items.length === 0
      ? `<div class="empty-box">当前暂无待重测错题，所有历史错题均已清零！保持每日演草复盘节奏。</div>`
      : items
          .map((entry, idx) => {
            const { mistake, question, course } = entry;
            const num = idx + 1;
            const courseLabel = course?.shortName || '28 考研核心科目';

            const passageHtml = question.passage
              ? `<div class="passage-box">
                  <div class="passage-head">
                    <span class="passage-title">${escapeHtml(question.passage.title)}</span>
                    <span class="passage-src">${escapeHtml(question.passage.source)}</span>
                  </div>
                  ${question.passage.paragraphs
                    .map((p) => `<p class="passage-p">${renderTextWithKaTeXHtml(p)}</p>`)
                    .join('')}
                </div>`
              : '';

            const optionsHtml =
              question.options && question.options.length > 0
                ? `<div class="options-grid">
                    ${question.options
                      .map(
                        (opt) =>
                          `<div class="option-item"><span class="option-box"></span><span>${renderTextWithKaTeXHtml(
                            opt
                          )}</span></div>`
                      )
                      .join('')}
                  </div>`
                : `<div class="answer-lines">
                    <div class="answer-line-label">【演草与作答区】</div>
                    <div class="ruled-line"></div>
                    <div class="ruled-line"></div>
                    <div class="ruled-line"></div>
                    <div class="ruled-line"></div>
                    <div class="ruled-line"></div>
                  </div>`;

            return `<article class="question-card">
              <div class="q-meta">
                <span class="q-num">第 ${num} 题</span>
                <span class="q-badge course-badge">${escapeHtml(courseLabel)}</span>
                <span class="q-badge type-badge">${escapeHtml(questionTypeLabel(question.type))}</span>
                <span class="q-badge tag-badge">错因：${escapeHtml(mistake.errorTag)}</span>
                <span class="q-wrong-count">累计错 ${mistake.wrongCount} 次</span>
              </div>
              ${passageHtml}
              <div class="q-prompt">${renderTextWithKaTeXHtml(question.prompt)}</div>
              ${optionsHtml}
            </article>`;
          })
          .join('\n');

  const answerKeyHtml =
    includeAnswers && items.length > 0
      ? `<section class="answer-section">
          <div class="section-banner">
            <h2>参考答案、采分步骤与错因复盘解析</h2>
            <span>建议先独立完成正面重测，再对照步骤分逐项核验</span>
          </div>
          ${items
            .map((entry, idx) => {
              const { mistake, question, course } = entry;
              const num = idx + 1;
              const rubricHtml =
                question.gradingRubric && question.gradingRubric.length > 0
                  ? `<div class="rubric-block">
                      <div class="sub-label">考研步骤采分点：</div>
                      <ol>${question.gradingRubric
                        .map((step) => `<li>${renderTextWithKaTeXHtml(step)}</li>`)
                        .join('')}</ol>
                    </div>`
                  : '';

              return `<div class="answer-item">
                <div class="answer-head">
                  <strong>第 ${num} 题</strong>
                  <span class="ans-course">${escapeHtml(course?.shortName || '考研科目')}</span>
                  <span class="ans-tag">原错因：${escapeHtml(mistake.errorTag)}</span>
                  <span class="ans-prev">上次误答：${escapeHtml(
                    formatAnswerText(mistake.wrongAnswer).slice(0, 60)
                  )}</span>
                </div>
                <div class="ans-correct">
                  <span class="sub-label">标准答案：</span>
                  <div class="ans-body">${renderTextWithKaTeXHtml(
                    formatAnswerText(question.correctAnswer)
                  )}</div>
                </div>
                ${rubricHtml}
                <div class="ans-explain">
                  <span class="sub-label">权威解析：</span>
                  <span>${renderTextWithKaTeXHtml(question.explanation)}</span>
                </div>
                ${
                  mistake.aiDiagnosis
                    ? `<div class="ans-diag">
                        <span class="sub-label">青禾错因诊断：</span>
                        <span>${renderTextWithKaTeXHtml(mistake.aiDiagnosis)}</span>
                      </div>`
                    : ''
                }
              </div>`;
            })
            .join('\n')}
        </section>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(paperTitle)} - ${dateStamp}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 15mm 16mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      background: #f3f5f4;
      color: #16221d;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Serif SC", "Segoe UI", sans-serif;
      line-height: 1.65;
      font-size: 13.5px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 210mm;
      margin: 0 auto 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 18px;
      background: #ffffff;
      border: 1px solid #d5e2dc;
      border-radius: 12px;
      box-shadow: 0 4px 14px rgba(20, 94, 68, 0.06);
    }
    .toolbar-info {
      font-size: 13px;
      color: #365045;
    }
    .toolbar-actions {
      display: flex;
      gap: 8px;
    }
    .btn {
      border: 1px solid #1b7f5c;
      background: #1b7f5c;
      color: #ffffff;
      padding: 7px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-ghost {
      background: #ffffff;
      color: #1b7f5c;
    }
    .paper {
      max-width: 210mm;
      margin: 0 auto;
      background: #ffffff;
      padding: 22mm 18mm;
      border-radius: 8px;
      box-shadow: 0 10px 30px rgba(15, 42, 31, 0.08);
    }
    .exam-header {
      border-bottom: 2px solid #16221d;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .exam-brand {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 6px;
      font-size: 11.5px;
      color: #1b7f5c;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .exam-title {
      margin: 0 0 10px;
      font-size: 21px;
      font-weight: 800;
      text-align: center;
      letter-spacing: 0.04em;
      color: #102019;
    }
    .student-bar {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      padding: 10px 12px;
      background: #f7faf8;
      border: 1px solid #d5e2dc;
      border-radius: 6px;
      font-size: 12.5px;
    }
    .student-bar strong { color: #102019; }
    .tag-row {
      margin-top: 10px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      color: #465d53;
    }
    .tag-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      background: #eef6f2;
      border: 1px solid #cde2d8;
      color: #165e44;
    }
    .question-card {
      margin-bottom: 18px;
      padding: 14px 16px;
      border: 1px solid #dce6e1;
      border-radius: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .q-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 7px;
      margin-bottom: 9px;
      font-size: 11.5px;
    }
    .q-num {
      font-weight: 800;
      font-size: 13.5px;
      color: #102019;
    }
    .q-badge {
      padding: 1px 8px;
      border-radius: 4px;
      font-weight: 600;
    }
    .course-badge { background: #e8f5ef; color: #145e44; }
    .type-badge { background: #eff3f8; color: #2d4e6e; }
    .tag-badge { background: #fdf1ed; color: #a63d24; }
    .q-wrong-count {
      margin-left: auto;
      color: #6b7d75;
    }
    .passage-box {
      margin: 8px 0 12px;
      padding: 10px 14px;
      background: #fafcfb;
      border-left: 3px solid #1b7f5c;
      border-radius: 0 6px 6px 0;
      font-size: 12.5px;
      color: #223029;
    }
    .passage-head {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
      font-weight: 700;
      color: #145e44;
      font-size: 12px;
    }
    .passage-src { font-weight: 500; color: #5b6e65; }
    .passage-p { margin: 5px 0; text-align: justify; }
    .q-prompt {
      font-size: 14px;
      font-weight: 600;
      color: #111d18;
      margin-bottom: 10px;
    }
    .options-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 6px;
      padding-left: 4px;
    }
    .option-item {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      font-size: 13px;
    }
    .option-box {
      width: 13px;
      height: 13px;
      margin-top: 4px;
      flex-shrink: 0;
      border: 1.4px solid #758a80;
      border-radius: 3px;
    }
    .answer-lines {
      margin-top: 10px;
      padding-top: 6px;
    }
    .answer-line-label {
      font-size: 11.5px;
      color: #64786f;
      margin-bottom: 4px;
    }
    .ruled-line {
      height: 24px;
      border-bottom: 1px dashed #c4d3cc;
    }
    .answer-section {
      margin-top: 28px;
      page-break-before: always;
      break-before: page;
    }
    .section-banner {
      border-bottom: 2px solid #1b7f5c;
      padding-bottom: 8px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .section-banner h2 {
      margin: 0;
      font-size: 17px;
      color: #145e44;
    }
    .section-banner span {
      font-size: 11.5px;
      color: #5b6e65;
    }
    .answer-item {
      margin-bottom: 14px;
      padding: 11px 14px;
      border: 1px solid #d9e5df;
      border-radius: 6px;
      background: #fcfefd;
      break-inside: avoid;
      page-break-inside: avoid;
      font-size: 12.8px;
    }
    .answer-head {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      margin-bottom: 6px;
      padding-bottom: 5px;
      border-bottom: 1px solid #e6efea;
    }
    .ans-course { color: #145e44; font-weight: 600; }
    .ans-tag { color: #a63d24; font-weight: 600; }
    .ans-prev { color: #6c7c75; font-size: 12px; }
    .sub-label { font-weight: 700; color: #163b2d; }
    .ans-correct, .ans-explain, .ans-diag, .rubric-block {
      margin-top: 5px;
    }
    .ans-body {
      display: inline;
      color: #145e44;
      font-weight: 600;
    }
    .rubric-block ol {
      margin: 4px 0 4px 20px;
      padding: 0;
    }
    .ans-diag {
      padding: 6px 10px;
      background: #f4f9f6;
      border-radius: 4px;
      color: #294539;
    }
    .empty-box {
      padding: 28px;
      text-align: center;
      border: 1px dashed #b9cec4;
      border-radius: 8px;
      color: #3d574c;
    }
    .paper-footer {
      margin-top: 24px;
      padding-top: 10px;
      border-top: 1px solid #dce6e1;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #6b7d75;
    }
    /* MathML typography polish for offline A4 print */
    .katex math {
      font-family: "Cambria Math", "STIX Two Math", "Latin Modern Math", "Times New Roman", serif;
      font-size: 1.04em;
    }
    .katex math[display="block"] {
      display: block;
      margin: 8px auto;
      text-align: center;
      font-size: 1.08em;
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      .toolbar {
        display: none !important;
      }
      .paper {
        max-width: none;
        padding: 0;
        box-shadow: none;
        border-radius: 0;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-info">
      <strong>青禾学律 A4 错题重测卷</strong> · 共 ${items.length} 题 · 离线 KaTeX 数学排版已就绪
    </div>
    <div class="toolbar-actions">
      <button class="btn" onclick="window.print()">打印 / 另存为 A4 PDF</button>
      <button class="btn btn-ghost" onclick="window.close()">关闭窗口</button>
    </div>
  </div>

  <main class="paper">
    <header class="exam-header">
      <div class="exam-brand">
        <span>QINGHE STUDY OS · 28 考研高自律督学体系</span>
        <span>目标院校：南京大学 · 生物学</span>
      </div>
      <h1 class="exam-title">${escapeHtml(paperTitle)}</h1>
      <div class="student-bar">
        <div>考生：<strong>${escapeHtml(studentName)}</strong></div>
        <div>日期：<strong>${dateStamp}</strong></div>
        <div>题量：<strong>${items.length} 题</strong></div>
        <div>重测得分：<strong>______ / 100</strong></div>
      </div>
      ${
        tagSummaryHtml
          ? `<div class="tag-row"><span>高频错因分布：</span>${tagSummaryHtml}</div>`
          : ''
      }
    </header>

    <section class="problems-section">
      ${problemsHtml}
    </section>

    ${answerKeyHtml}

    <footer class="paper-footer">
      <span>青禾学律 · QingHe StudyOS 离线生成（学必有测，测必闭环）</span>
      <span>生成时间：${dateStamp} · FSRS 间隔复习闭环档案</span>
    </footer>
  </main>
</body>
</html>`;

  let openedPrint = false;
  if (openPrintWindow && typeof window !== 'undefined') {
    try {
      const popup = window.open('', '_blank', 'width=960,height=900');
      if (popup) {
        popup.document.open();
        popup.document.write(html);
        popup.document.close();
        openedPrint = true;
      }
    } catch {
      openedPrint = false;
    }
  }

  if (triggerDownload) {
    triggerFileDownload(html, fileName, 'text/html;charset=utf-8');
  }

  return {
    html,
    fileName,
    questionCount: items.length,
    openedPrint,
  };
}

/**
 * Generates a structured Obsidian-ready Markdown archive of all courses, knowledge nodes,
 * study notes, FSRS mastery progress, and core Kaoyan formulas, and triggers .md download.
 */
export function exportNotesMarkdown(
  courses: Course[],
  nodes: KnowledgeNode[],
  formulas: FormulaItem[],
  options: NotesMarkdownExportOptions = {}
): NotesMarkdownExportResult {
  const dateStamp = formatDateStamp();
  const fileName = `青禾学律-28考研笔记归档-${dateStamp}.md`;
  const studentName = options.studentName || '林青禾';
  const targetLabel = options.targetLabel || '28 考研 · 南京大学生物学';
  const triggerDownload = options.triggerDownload ?? true;
  const nowMs = Date.now();

  const avgMastery =
    nodes.length > 0
      ? Math.round(nodes.reduce((sum, n) => sum + n.mastery, 0) / nodes.length)
      : 0;

  const lines: string[] = [
    '---',
    `title: "青禾学律 · 28考研笔记与公式归档 (${dateStamp})"`,
    `student: "${studentName}"`,
    `target: "${targetLabel}"`,
    `exported_at: "${new Date().toISOString()}"`,
    `courses_count: ${courses.length}`,
    `nodes_count: ${nodes.length}`,
    `formulas_count: ${formulas.length}`,
    `avg_mastery: ${avgMastery}`,
    'tags:',
    '  - qinghe-study-os',
    '  - kaoyan28',
    '  - nju-biology',
    '  - study-notes',
    '---',
    '',
    `# 青禾学律 · 28 考研笔记与公式全量归档`,
    '',
    `> [!info] 归档概览`,
    `> - **考生**：${studentName}（${targetLabel}）`,
    `> - **导出日期**：${dateStamp}`,
    `> - **知识节点**：${nodes.length} 个（全科平均掌握度 **${avgMastery}%**）`,
    `> - **收录公式**：${formulas.length} 条（兼容 Obsidian / KaTeX 数学渲染）`,
    '',
    '## 一、各科掌握度总览',
    '',
    '| 科目 | 节点数 | 平均掌握度 | 待复习节点 | 排期权重 | 目标掌握度 |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const course of courses) {
    const cNodes = nodes.filter((n) => n.courseId === course.id);
    const cAvg =
      cNodes.length > 0
        ? Math.round(cNodes.reduce((s, n) => s + n.mastery, 0) / cNodes.length)
        : 0;
    const dueCount = cNodes.filter(
      (n) => new Date(n.fsrs.nextReviewAt).getTime() <= nowMs
    ).length;
    lines.push(
      `| ${course.name} | ${cNodes.length} | ${cAvg}% | ${dueCount} | ${course.weight.toFixed(2)}x | ${course.targetMastery}% |`
    );
  }

  lines.push('', '## 二、分科知识树与学习笔记', '');

  for (const course of courses) {
    const cNodes = nodes.filter((n) => n.courseId === course.id);
    lines.push(`### ${course.name}（${course.shortName}）`, '');
    if (course.description) {
      lines.push(`> ${course.description}`, '');
    }

    for (const node of cNodes) {
      const nextReviewDate = node.fsrs.nextReviewAt
        ? node.fsrs.nextReviewAt.slice(0, 10)
        : '待排期';
      const statusBadge =
        node.mastery >= 85 ? '稳态掌握' : node.mastery >= 65 ? '巩固推进' : '重点突破';
      lines.push(`#### ${node.chapter} · ${node.title}`, '');
      lines.push(
        `- **掌握度**：\`${node.mastery}%\`（${statusBadge}） | **难度**：${'★'.repeat(
          node.difficulty
        )} | **FSRS 稳定度**：${node.fsrs.stability} 天 | **下次复习**：${nextReviewDate}`
      );
      if (node.tags.length > 0) {
        lines.push(`- **标签**：${node.tags.map((t) => `#${t.replace(/\s+/g, '_')}`).join(' ')}`);
      }
      lines.push('', `**核心概要**：${node.summary}`, '');

      if (node.keyPoints.length > 0) {
        lines.push('**考研高频要点**：');
        for (const kp of node.keyPoints) {
          lines.push(`- [ ] ${kp}`);
        }
        lines.push('');
      }

      if (node.formulasOrTerms && node.formulasOrTerms.length > 0) {
        lines.push('**核心公式 / 术语**：');
        for (const f of node.formulasOrTerms) {
          lines.push(`- ${f}`);
        }
        lines.push('');
      }

      if (node.notes && node.notes.trim()) {
        lines.push('> [!note] 个人复盘笔记');
        for (const noteLine of node.notes.trim().split('\n')) {
          lines.push(`> ${noteLine}`);
        }
        lines.push('');
      }
    }
  }

  if (formulas.length > 0) {
    lines.push('## 三、核心公式速查库（Obsidian KaTeX 兼容）', '');
    const grouped = new Map<string, FormulaItem[]>();
    for (const f of formulas) {
      const key = f.chapter || '综合公式';
      const arr = grouped.get(key) ?? [];
      arr.push(f);
      grouped.set(key, arr);
    }

    for (const [chapter, list] of grouped.entries()) {
      lines.push(`### ${chapter}`, '');
      for (const f of list) {
        const stars = '★'.repeat(f.importance);
        lines.push(`#### ${f.name}（重要度 ${stars}）`, '');
        const cleanLatex = f.latex.trim().replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim();
        lines.push('$$', cleanLatex, '$$', '');
        lines.push(`- **使用场景**：${f.usageTip}`);
        if (f.pitfall) {
          lines.push(`- **高频避坑**：${f.pitfall}`);
        }
        lines.push('');
      }
    }
  }

  if (options.longSentences && options.longSentences.length > 0) {
    lines.push('## 四、考研英语一经典长难句精析摘录', '');
    options.longSentences.slice(0, 15).forEach((item, idx) => {
      lines.push(`### ${idx + 1}. ${item.source}`, '');
      lines.push(`> ${item.sentence}`, '');
      lines.push(`- **主干**：${item.mainClause}`);
      lines.push(`- **参考译文**：${item.translation}`);
      if (item.clauseBreakdown.length > 0) {
        lines.push(`- **句法拆解**：${item.clauseBreakdown.join('；')}`);
      }
      lines.push('');
    });
  }

  if (options.essayTemplates && options.essayTemplates.length > 0) {
    lines.push('## 五、考研英语一写作模板清单', '');
    for (const tpl of options.essayTemplates) {
      const kindLabel = tpl.kind === 'part_a' ? '小作文 (Part A)' : '大作文 (Part B)';
      lines.push(`### [${kindLabel}] ${tpl.title}`, '');
      lines.push(`- **适用场景**：${tpl.scenario}`);
      lines.push(`- **段落结构**：${tpl.structure.join(' → ')}`);
      lines.push('');
    }
  }

  const markdown = lines.join('\n');

  if (triggerDownload) {
    triggerFileDownload(markdown, fileName, 'text/markdown;charset=utf-8');
  }

  return {
    markdown,
    fileName,
    nodeCount: nodes.length,
    formulaCount: formulas.length,
  };
}
