import katex from 'katex';
import type {
  Course,
  EssayTemplateItem,
  FormulaItem,
  KnowledgeNode,
  LongSentenceItem,
  MistakeItem,
  Question,
  StudyAppState,
} from '../types';
import { calculateRetrievability } from './fsrs';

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

// ============================================================================
// v2.9.0 Pre-Exam 7-Day A4 Foldable High-Risk Mistake + Formula Pocket Booklet
// ============================================================================

function renderRawLatexKaTeXHtml(rawLatex: string, displayMode = true): string {
  const cleaned = String(rawLatex || '')
    .trim()
    .replace(/^\$\$|\$\$$/g, '')
    .replace(/^\$|\$$/g, '')
    .replace(/^\\\[|\\\]$/g, '')
    .replace(/^\\\(|\\\)$/g, '')
    .trim();
  if (!cleaned) return '';
  try {
    return katex.renderToString(cleaned, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      output: 'mathml',
    });
  } catch {
    return `<code>${escapeHtml(cleaned)}</code>`;
  }
}

interface FoldBookletEntry {
  index: number;
  subject: string;
  badgeText: string;
  badgeTone: 'danger' | 'warn' | 'accent';
  metaRight: string;
  leftHtml: string;
  rightHtml: string;
}

const ERROR_TAG_FALLBACK_TIPS: Record<string, string> = {
  计算失误: '复核中间代数变形的正负号、常数系数与边界代入，最后 10 秒反向验算。',
  思路卡壳: '先写出已知条件对应的核心定理或标准变换模板，再尝试降维/特值探路。',
  公式忘背: '考前连续 3 天遮挡右栏默写该公式及其适用前提，切忌只看眼熟不动笔。',
  审题漏条件: '动笔前圈出定义域、区间开闭、正负限定与题干否定词（NOT / EXCEPT）。',
  长难句拆解: '先划出主句主谓宾，再分层剥离插入语、定语从句与非谓语修饰成分。',
  词汇辨析: '重点对照真题语境下的熟词僻义与固定搭配，避免机械套用单一中文义项。',
  概念混淆: '将易混概念列成二元对照表（条件/机理/结论三列），考前速览去混。',
  粗心大意: '养成逐步落笔习惯，关键步骤不跳行，避免心算导致低级失分。',
  推导缺步: '按考研采分点补全必要过渡步骤与边界说明，避免结论正确但过程扣分。',
  记忆模糊: '结合 FSRS 间隔复习与口述费曼复盘，确保核心术语和关键数字脱口而出。',
};

function buildPreExamFoldBookletEntries(
  state: StudyAppState,
  now: Date
): {
  mode: 'mistakes' | 'formula_fallback';
  entries: FoldBookletEntry[];
  unresolvedCount: number;
} {
  const courses = Array.isArray(state.courses) ? state.courses : [];
  const nodes = Array.isArray(state.nodes) ? state.nodes : [];
  const questions = Array.isArray(state.questions) ? state.questions : [];
  const mistakes = Array.isArray(state.mistakes) ? state.mistakes : [];
  const formulas = Array.isArray(state.formulas) ? state.formulas : [];

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const questionMap = new Map(questions.map((q) => [q.id, q]));
  const nowMs = now.getTime();

  const rankedMistakes = mistakes
    .map((m) => {
      const question = questionMap.get(m.questionId);
      if (!question) return null;
      const node = nodeMap.get(m.nodeId);
      const course = courseMap.get(m.courseId);
      const rawR = node?.fsrs ? calculateRetrievability(node.fsrs, now) : 0.5;
      const retentionPct = Number.isFinite(rawR)
        ? Math.max(0, Math.min(100, Math.round(rawR * 100)))
        : 50;
      const wrongCount = Math.max(
        1,
        Number.isFinite(m.wrongCount) ? Math.round(m.wrongCount) : 1
      );
      const nextReviewMs = m.nextReviewAt ? new Date(m.nextReviewAt).getTime() : nowMs;
      const isOverdue = Number.isFinite(nextReviewMs) && nextReviewMs <= nowMs;
      const lastWrongMs = m.lastWrongAt ? new Date(m.lastWrongAt).getTime() : 0;

      return {
        mistake: m,
        question,
        node,
        course,
        retentionPct,
        wrongCount,
        isOverdue,
        lastWrongMs: Number.isFinite(lastWrongMs) ? lastWrongMs : 0,
      };
    })
    .filter(
      (
        item
      ): item is {
        mistake: MistakeItem;
        question: Question;
        node: KnowledgeNode | undefined;
        course: Course | undefined;
        retentionPct: number;
        wrongCount: number;
        isOverdue: boolean;
        lastWrongMs: number;
      } => item !== null
    )
    .sort((a, b) => {
      // 1. Unresolved mistakes strictly first
      const resolvedDiff = Number(Boolean(a.mistake.resolved)) - Number(Boolean(b.mistake.resolved));
      if (resolvedDiff !== 0) return resolvedDiff;
      // 2. Lowest FSRS retention first
      if (a.retentionPct !== b.retentionPct) return a.retentionPct - b.retentionPct;
      // 3. Highest mistake count first
      if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
      // 4. Overdue first
      const overdueDiff = Number(b.isOverdue) - Number(a.isOverdue);
      if (overdueDiff !== 0) return overdueDiff;
      // 5. Most recently missed first
      return b.lastWrongMs - a.lastWrongMs;
    })
    .slice(0, 30);

  if (rankedMistakes.length > 0) {
    const unresolvedCount = rankedMistakes.filter((item) => !item.mistake.resolved).length;
    const entries: FoldBookletEntry[] = rankedMistakes.map((item, idx) => {
      const { mistake, question, node, course, retentionPct, wrongCount } = item;
      const subject = course?.shortName || '28 考研核心';
      const errorTag = mistake.errorTag || '概念混淆';
      const passageHintHtml = question.passage
        ? `<div class="mini-passage"><strong>${escapeHtml(question.passage.title || '阅读材料')}</strong>${
            question.passage.source ? ` · ${escapeHtml(question.passage.source)}` : ''
          }</div>`
        : '';

      const optionsHtml =
        Array.isArray(question.options) && question.options.length > 0
          ? `<div class="fold-options">${question.options
              .map((opt) => `<div class="fold-opt">${renderTextWithKaTeXHtml(opt)}</div>`)
              .join('')}</div>`
          : `<div class="self-cue">遮挡右侧，独立口述或草稿推演关键步骤后对照核验</div>`;

      const leftHtml = `
        ${passageHintHtml}
        <div class="fold-prompt">${renderTextWithKaTeXHtml(question.prompt || '')}</div>
        ${optionsHtml}
        ${
          node
            ? `<div class="fold-node-ref">考点：${escapeHtml(node.chapter || '')} · ${renderTextWithKaTeXHtml(node.title || '')}</div>`
            : ''
        }
      `;

      const rubricHtml =
        Array.isArray(question.gradingRubric) && question.gradingRubric.length > 0
          ? `<div class="fold-point-block">
              <div class="mini-label">核心采分步骤</div>
              <ol class="fold-steps">${question.gradingRubric
                .slice(0, 3)
                .map((step) => `<li>${renderTextWithKaTeXHtml(step)}</li>`)
                .join('')}</ol>
            </div>`
          : '';

      const explanationText = question.explanation || '对照标准答案核查关键推理与条件边界。';
      const pitfallText =
        (mistake.aiDiagnosis && mistake.aiDiagnosis.trim()) ||
        ERROR_TAG_FALLBACK_TIPS[errorTag] ||
        '复核条件边界与公式适用范围，考前再手算确认一遍。';

      const rightHtml = `
        <div class="fold-answer-row">
          <span class="mini-label">标准答案：</span>
          <span class="fold-answer-val">${renderTextWithKaTeXHtml(
            formatAnswerText(question.correctAnswer || '')
          )}</span>
        </div>
        ${rubricHtml}
        <div class="fold-explain">
          <span class="mini-label">解题要点：</span>
          <span>${renderTextWithKaTeXHtml(explanationText)}</span>
        </div>
        <div class="fold-pitfall">
          <span class="pitfall-tag">避坑 · ${escapeHtml(errorTag)}</span>
          <span>${renderTextWithKaTeXHtml(pitfallText)}</span>
        </div>
      `;

      return {
        index: idx + 1,
        subject,
        badgeText: mistake.resolved ? '已复盘巩固' : `高危 · 错 ${wrongCount} 次`,
        badgeTone: !mistake.resolved && (wrongCount >= 2 || retentionPct < 70) ? 'danger' : 'warn',
        metaRight: `保持率 ${retentionPct}%`,
        leftHtml,
        rightHtml,
      };
    });

    return {
      mode: 'mistakes',
      entries,
      unresolvedCount,
    };
  }

  // Fallback for fresh zero-start archive: top high-yield formulas + cross-subject key points (up to 30)
  const fallbackEntries: FoldBookletEntry[] = [];
  const formulaLimit = nodes.length > 0 ? 18 : 30;
  const topFormulas = [...formulas]
    .sort((a, b) => (b.importance || 0) - (a.importance || 0))
    .slice(0, formulaLimit);

  for (const formula of topFormulas) {
    const course = courseMap.get(formula.courseId);
    const subject = course?.shortName || '考研数学二';
    const starsCount = Math.max(1, Math.min(5, Math.round(formula.importance || 4)));
    const equationHtml = renderRawLatexKaTeXHtml(formula.latex || '', true);
    const pitfallText =
      (formula.pitfall && formula.pitfall.trim()) ||
      '务必核对公式成立前提（如连续性、收敛域、极限型式与正负号），避免机械套用。';

    fallbackEntries.push({
      index: fallbackEntries.length + 1,
      subject,
      badgeText: `核心公式 · ${'★'.repeat(starsCount)}`,
      badgeTone: starsCount >= 5 ? 'warn' : 'accent',
      metaRight: formula.chapter || '高频必背',
      leftHtml: `
        <div class="fold-prompt">${renderTextWithKaTeXHtml(formula.name || '考研核心公式')}</div>
        <div class="self-cue">请沿中线折起右栏，先独立默写完整表达式与适用边界条件：</div>
        <div class="blank-write-lines">
          <div class="blank-line"></div>
          <div class="blank-line"></div>
        </div>
      `,
      rightHtml: `
        <div class="fold-formula-box">${equationHtml}</div>
        <div class="fold-explain">
          <span class="mini-label">使用场景：</span>
          <span>${renderTextWithKaTeXHtml(formula.usageTip || '真题高频核心公式，务必熟练推导。')}</span>
        </div>
        <div class="fold-pitfall">
          <span class="pitfall-tag">易错避坑</span>
          <span>${renderTextWithKaTeXHtml(pitfallText)}</span>
        </div>
      `,
    });
  }

  // Complement remaining slots up to 30 with cross-subject high-yield knowledge nodes
  const remainingSlots = Math.max(0, 30 - fallbackEntries.length);
  if (remainingSlots > 0 && nodes.length > 0) {
    const subjectPriority = (courseId: string): number => {
      if (courseId === 'course-nju-bio') return 0;
      if (courseId === 'course-eng1') return 1;
      if (courseId === 'course-politics') return 2;
      return 3;
    };

    const prioritizedNodes = [...nodes]
      .sort((a, b) => {
        const spDiff = subjectPriority(a.courseId) - subjectPriority(b.courseId);
        if (spDiff !== 0) return spDiff;
        return (b.difficulty || 0) - (a.difficulty || 0);
      })
      .slice(0, remainingSlots);

    for (const node of prioritizedNodes) {
      const course = courseMap.get(node.courseId);
      const subject = course?.shortName || '28 考研核心';
      const points = Array.isArray(node.keyPoints) ? node.keyPoints.slice(0, 3) : [];
      const terms = Array.isArray(node.formulasOrTerms)
        ? node.formulasOrTerms.slice(0, 2)
        : [];

      fallbackEntries.push({
        index: fallbackEntries.length + 1,
        subject,
        badgeText: '高频考点速查',
        badgeTone: 'accent',
        metaRight: node.chapter || '核心专题',
        leftHtml: `
          <div class="fold-prompt">${renderTextWithKaTeXHtml(node.title || '核心考点')}</div>
          <div class="self-cue">遮挡右栏，尝试在 30 秒内默述该考点的核心机理、关键结论与易混辨析：</div>
          <div class="blank-write-lines">
            <div class="blank-line"></div>
          </div>
        `,
        rightHtml: `
          <div class="fold-explain">
            <span class="mini-label">核心概要：</span>
            <span>${renderTextWithKaTeXHtml(node.summary || '')}</span>
          </div>
          ${
            points.length > 0
              ? `<div class="fold-point-block">
                  <div class="mini-label">必背要点</div>
                  <ol class="fold-steps">${points
                    .map((pt) => `<li>${renderTextWithKaTeXHtml(pt)}</li>`)
                    .join('')}</ol>
                </div>`
              : ''
          }
          ${
            terms.length > 0
              ? `<div class="fold-pitfall">
                  <span class="pitfall-tag">核心术语 / 式</span>
                  <span>${terms.map((t) => renderTextWithKaTeXHtml(t)).join('；')}</span>
                </div>`
              : ''
          }
        `,
      });
    }
  }

  return {
    mode: 'formula_fallback',
    entries: fallbackEntries,
    unresolvedCount: 0,
  };
}

/**
 * Generates a crisp printable A4 2-column foldable pre-exam pocket booklet HTML document.
 * Left column = question/formula self-test zone; center = dashed fold guide;
 * right column = concise key points & pitfall guide with offline KaTeX MathML.
 */
export function exportPreExamFoldBookletHtml(state: StudyAppState): string {
  const now = new Date();
  const dateStamp = formatDateStamp(now);
  const studentName = (state.studentProfile?.name || '林青禾').trim();
  const targetUniv = (state.studentProfile?.targetUniversity || '南京大学').trim();
  const targetMajor = (state.studentProfile?.targetMajor || '生物学').trim();
  const examCohort = (state.studentProfile?.examCohort || '28 考研').trim();

  const { mode, entries, unresolvedCount } = buildPreExamFoldBookletEntries(state, now);
  const isMistakeMode = mode === 'mistakes';
  const docTitle = isMistakeMode
    ? '考前 7 天 A4 折叠高危错题小册'
    : '考前高频核心公式与易错避坑速查小册';
  const docSubtitle = isMistakeMode
    ? `按未清零优先 + FSRS 最低记忆保持率 + 最高错次自动筛选 Top-${entries.length}（其中未清零 ${unresolvedCount} 道）`
    : `当前错题本为空，已自动汇总 ${entries.length} 条高频核心公式与四科压轴考点，对折即可随身盲测`;

  const rowsHtml =
    entries.length > 0
      ? entries
          .map((entry) => {
            const numLabel = String(entry.index).padStart(2, '0');
            const badgeClass =
              entry.badgeTone === 'danger'
                ? 'tone-danger'
                : entry.badgeTone === 'warn'
                  ? 'tone-warn'
                  : 'tone-accent';
            return `<article class="fold-row">
              <div class="fold-col fold-left">
                <div class="row-meta">
                  <span class="row-num">#${numLabel}</span>
                  <span class="pill pill-subject">${escapeHtml(entry.subject)}</span>
                  <span class="pill ${badgeClass}">${escapeHtml(entry.badgeText)}</span>
                  <span class="meta-right">${escapeHtml(entry.metaRight)}</span>
                </div>
                <div class="col-body">${entry.leftHtml}</div>
              </div>
              <div class="fold-spine" aria-label="对折虚线引导">
                <div class="fold-line"></div>
                <span class="fold-label">沿此虚线对折遮挡答案区</span>
              </div>
              <div class="fold-col fold-right">
                <div class="right-head">精简解题要点与避坑提示 · #${numLabel}</div>
                <div class="col-body">${entry.rightHtml}</div>
              </div>
            </article>`;
          })
          .join('\n')
      : `<div class="empty-fallback">暂无可导出条目，请先加载官方考研课程题库或公式库后重试。</div>`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>青禾学律 · ${escapeHtml(docTitle)} - ${dateStamp}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px 14px 40px;
      background: #f3f6f4;
      color: #14241e;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Segoe UI", sans-serif;
      font-size: 12px;
      line-height: 1.55;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 210mm;
      margin: 0 auto 14px;
      padding: 12px 16px;
      background: #ffffff;
      border: 1px solid #d5e2dc;
      border-radius: 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      box-shadow: 0 4px 14px rgba(20, 36, 30, 0.06);
    }
    .toolbar-text {
      font-size: 12.5px;
      color: #365045;
    }
    .toolbar-text strong {
      color: #14241e;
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
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-ghost {
      background: #ffffff;
      color: #1b7f5c;
    }
    .sheet {
      max-width: 210mm;
      margin: 0 auto;
      background: #ffffff;
      padding: 14mm 12mm;
      border-radius: 8px;
      box-shadow: 0 10px 28px rgba(15, 42, 31, 0.08);
    }
    .sheet-header {
      border-bottom: 2px solid #14241e;
      padding-bottom: 10px;
      margin-bottom: 10px;
    }
    .brand-bar {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #1b7f5c;
    }
    .sheet-title {
      margin: 6px 0 4px;
      font-size: 19px;
      font-weight: 800;
      text-align: center;
      color: #102019;
      letter-spacing: 0.03em;
    }
    .sheet-subtitle {
      margin: 0 0 8px;
      text-align: center;
      font-size: 11.5px;
      color: #465d53;
    }
    .meta-bar {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
      padding: 7px 10px;
      background: #f7faf8;
      border: 1px solid #dce5df;
      border-radius: 6px;
      font-size: 11px;
      color: #365045;
    }
    .meta-bar strong {
      color: #102019;
    }
    .column-guide {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr);
      align-items: center;
      margin-bottom: 8px;
      padding: 5px 8px;
      border: 1px solid #c6d4cb;
      border-radius: 6px;
      background: #eff4f0;
      font-size: 11px;
      font-weight: 700;
      color: #15694b;
    }
    .guide-center {
      text-align: center;
      color: #1b7f5c;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10px;
    }
    .guide-right {
      text-align: right;
    }
    .fold-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .fold-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr);
      border: 1px solid #d5e2dc;
      border-radius: 7px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .fold-col {
      padding: 9px 10px;
      min-width: 0;
    }
    .fold-right {
      background: #fafdfb;
      border-radius: 0 6px 6px 0;
    }
    .fold-spine {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f4f8f5;
      overflow: hidden;
    }
    .fold-line {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 50%;
      border-left: 1.5px dashed #1b7f5c;
    }
    .fold-label {
      position: relative;
      z-index: 1;
      writing-mode: vertical-rl;
      text-orientation: mixed;
      font-size: 8.5px;
      font-weight: 600;
      letter-spacing: 0.08em;
      color: #15694b;
      background: #f4f8f5;
      padding: 4px 1px;
      white-space: nowrap;
    }
    .row-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
      margin-bottom: 6px;
      font-size: 10.5px;
    }
    .row-num {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-weight: 800;
      color: #102019;
      font-size: 11.5px;
    }
    .pill {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 999px;
      font-weight: 600;
      font-size: 10px;
    }
    .pill-subject {
      background: #e7f4ee;
      color: #15694b;
      border: 1px solid #b9dec9;
    }
    .tone-accent {
      background: #eff4f0;
      color: #2f4d41;
      border: 1px solid #d5e2dc;
    }
    .tone-warn {
      background: #fef6e7;
      color: #9a5507;
      border: 1px solid #f2d6a2;
    }
    .tone-danger {
      background: #fcecec;
      color: #b32626;
      border: 1px solid #f3bebe;
    }
    .meta-right {
      margin-left: auto;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10px;
      color: #52665e;
    }
    .right-head {
      font-size: 10px;
      font-weight: 700;
      color: #15694b;
      padding-bottom: 4px;
      margin-bottom: 6px;
      border-bottom: 1px solid #e2ece6;
    }
    .col-body {
      font-size: 11.5px;
      color: #182922;
      word-break: break-word;
    }
    .mini-passage {
      font-size: 10.5px;
      color: #3a5248;
      background: #f4f9f6;
      border-left: 2.5px solid #1b7f5c;
      padding: 3px 7px;
      margin-bottom: 5px;
      border-radius: 0 4px 4px 0;
    }
    .fold-prompt {
      font-weight: 600;
      color: #102019;
      margin-bottom: 6px;
    }
    .fold-options {
      display: flex;
      flex-direction: column;
      gap: 3px;
      font-size: 11px;
      color: #273c33;
      padding-left: 2px;
    }
    .fold-opt {
      line-height: 1.45;
    }
    .fold-node-ref {
      margin-top: 6px;
      font-size: 10px;
      color: #5f756c;
    }
    .self-cue {
      margin-top: 6px;
      font-size: 10.5px;
      color: #52665e;
      font-style: italic;
    }
    .blank-write-lines {
      margin-top: 6px;
    }
    .blank-line {
      height: 19px;
      border-bottom: 1px dashed #c4d3cc;
    }
    .fold-answer-row {
      margin-bottom: 5px;
    }
    .mini-label {
      font-weight: 700;
      color: #144a36;
    }
    .fold-answer-val {
      font-weight: 700;
      color: #15694b;
    }
    .fold-formula-box {
      padding: 5px 8px;
      margin-bottom: 6px;
      background: #ffffff;
      border: 1px solid #dce5df;
      border-radius: 5px;
      overflow-x: auto;
    }
    .fold-point-block {
      margin: 4px 0;
    }
    .fold-steps {
      margin: 3px 0 3px 16px;
      padding: 0;
      font-size: 11px;
      color: #253b32;
    }
    .fold-steps li {
      margin-bottom: 2px;
    }
    .fold-explain {
      margin-top: 4px;
      font-size: 11px;
      color: #22362d;
    }
    .fold-pitfall {
      margin-top: 6px;
      padding: 5px 7px;
      border-radius: 5px;
      background: #fef8ee;
      border: 1px solid #f2d6a2;
      font-size: 10.8px;
      color: #7a4406;
    }
    .pitfall-tag {
      display: inline-block;
      margin-right: 5px;
      padding: 0 5px;
      border-radius: 4px;
      background: #b4690e;
      color: #ffffff;
      font-size: 9.8px;
      font-weight: 700;
    }
    .empty-fallback {
      padding: 24px;
      text-align: center;
      border: 1px dashed #b9cec4;
      border-radius: 8px;
      color: #3d574c;
    }
    .sheet-footer {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #dce5df;
      display: flex;
      justify-content: space-between;
      gap: 10px;
      font-size: 10.5px;
      color: #5b6e65;
    }
    .katex math {
      font-family: "Cambria Math", "STIX Two Math", "Latin Modern Math", "Times New Roman", serif;
      font-size: 1.03em;
    }
    .katex math[display="block"] {
      display: block;
      margin: 4px auto;
      text-align: center;
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      .toolbar {
        display: none !important;
      }
      .sheet {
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
    <div class="toolbar-text">
      <strong>青禾学律 · ${escapeHtml(docTitle)}</strong>（共 ${entries.length} 条）· 打印后<strong>沿中线虚线对折遮挡答案区</strong>即可随时随地盲测自检
    </div>
    <div class="toolbar-actions">
      <button class="btn" onclick="window.print()">打印 / 另存为 A4 PDF</button>
      <button class="btn btn-ghost" onclick="window.close()">关闭窗口</button>
    </div>
  </div>

  <main class="sheet">
    <header class="sheet-header">
      <div class="brand-bar">
        <span>QINGHE STUDY OS · 考前 7 天冲刺口袋折页</span>
        <span>${escapeHtml(examCohort)} · 目标：${escapeHtml(targetUniv)} · ${escapeHtml(targetMajor)}</span>
      </div>
      <h1 class="sheet-title">${escapeHtml(docTitle)}</h1>
      <p class="sheet-subtitle">${escapeHtml(docSubtitle)}</p>
      <div class="meta-bar">
        <div>考生：<strong>${escapeHtml(studentName)}</strong></div>
        <div>生成日期：<strong>${dateStamp}</strong></div>
        <div>收录条目：<strong>${entries.length} 条</strong></div>
        <div>使用方法：<strong>沿中线对折遮挡右栏</strong></div>
      </div>
    </header>

    <div class="column-guide">
      <div>左栏 · 题干 / 公式自测区（先独立盲测）</div>
      <div class="guide-center">折线</div>
      <div class="guide-right">右栏 · 精简解题要点与避坑提示（展开核对）</div>
    </div>

    <section class="fold-list">
      ${rowsHtml}
    </section>

    <footer class="sheet-footer">
      <span>青禾学律 · QingHe StudyOS 离线生成 · 沿此虚线对折遮挡答案区</span>
      <span>打印建议：A4 纵向 100% 缩放 · 生成日期 ${dateStamp}</span>
    </footer>
  </main>
</body>
</html>`;
}

/**
 * Generates and downloads the standalone printable A4 2-column foldable booklet HTML file.
 */
export function downloadPreExamFoldBooklet(state: StudyAppState): void {
  const html = exportPreExamFoldBookletHtml(state);
  const dateStamp = formatDateStamp();
  const hasMistakes =
    Array.isArray(state.mistakes) &&
    Array.isArray(state.questions) &&
    state.mistakes.some((m) => state.questions.some((q) => q.id === m.questionId));
  const fileName = hasMistakes
    ? `青禾学律-考前A4折叠错题小册-${dateStamp}.html`
    : `青禾学律-考前A4折叠公式速查小册-${dateStamp}.html`;
  triggerFileDownload(html, fileName, 'text/html;charset=utf-8');
}

// ============================================================================
// v3.6.0 A4 Pocket Print Handbooks (Math II 116 Formulas + Eng I 82 Sentences & 16 Essays)
// ============================================================================

export interface PocketHandbookOptions {
  studentName?: string;
  dateLabel?: string;
}

function formatPlainTextInlineHtml(raw: string): string {
  const escaped = escapeHtml(String(raw ?? ''));
  return escaped
    .replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br />');
}

function renderRichTextWithKaTeXHtml(raw: string): string {
  const text = String(raw ?? '');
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
        return formatPlainTextInlineHtml(tok.content);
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

function formatImportanceLabel(importance: number): { label: string; tierClass: string } {
  const level = Number.isFinite(importance)
    ? Math.max(1, Math.min(5, Math.round(importance)))
    : 3;
  if (level >= 5) return { label: '5星必背', tierClass: 'tier-5' };
  if (level === 4) return { label: '4星高频', tierClass: 'tier-4' };
  return { label: `${level}星常考`, tierClass: 'tier-3' };
}

function formatDifficultyLabel(difficulty: number): { label: string; tierClass: string } {
  const level = Number.isFinite(difficulty)
    ? Math.max(1, Math.min(5, Math.round(difficulty)))
    : 3;
  if (level >= 5) return { label: '5星压轴', tierClass: 'tier-5' };
  if (level === 4) return { label: '4星高频', tierClass: 'tier-4' };
  return { label: `${level}星进阶`, tierClass: 'tier-3' };
}

function countEnglishWords(text: string): number {
  const cleaned = String(text ?? '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function renderEssayParagraphsHtml(sampleEssay: string): string {
  const raw = String(sampleEssay ?? '').trim();
  if (!raw) return '<p class="essay-p">（暂无范文内容）</p>';
  return raw
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p class="essay-p">${formatPlainTextInlineHtml(block)}</p>`)
    .join('\n');
}

/**
 * Generates a self-contained printable A4 two-column pocket formula & counterexample
 * handbook HTML document for Kaoyan Math II with offline KaTeX MathML vector rendering.
 */
export function exportMath2FormulaHandbookHtml(
  formulas: FormulaItem[],
  opts: PocketHandbookOptions = {}
): string {
  const safeFormulas = Array.isArray(formulas) ? formulas : [];
  const studentName = (opts.studentName && opts.studentName.trim()) || '林青禾';
  const dateLabel = (opts.dateLabel && opts.dateLabel.trim()) || formatDateStamp();

  const grouped = new Map<string, FormulaItem[]>();
  for (const item of safeFormulas) {
    const chapter = (item?.chapter && item.chapter.trim()) || '综合核心公式';
    const bucket = grouped.get(chapter) ?? [];
    bucket.push(item);
    grouped.set(chapter, bucket);
  }

  const chapterGroups = Array.from(grouped.entries()).map(([chapter, items], idx) => {
    const fiveStarCount = items.filter((f) => Number(f.importance) >= 5).length;
    const pitfallCount = items.filter((f) => Boolean(f.pitfall && f.pitfall.trim())).length;
    return {
      anchorId: `math2-ch-${idx + 1}`,
      index: idx + 1,
      chapter,
      items,
      fiveStarCount,
      pitfallCount,
    };
  });

  const totalFiveStar = safeFormulas.filter((f) => Number(f.importance) >= 5).length;
  const totalPitfalls = safeFormulas.filter((f) => Boolean(f.pitfall && f.pitfall.trim())).length;

  const tocHtml =
    chapterGroups.length > 0
      ? `<nav class="toc-card" aria-label="章节目录统计">
          <div class="toc-head">
            <h2>章节目录与考点分布统计</h2>
            <span>共 ${chapterGroups.length} 个专题 · ${safeFormulas.length} 条公式与反例 · ${totalFiveStar} 条五星必背 · ${totalPitfalls} 条避坑警示</span>
          </div>
          <div class="toc-grid">
            ${chapterGroups
              .map(
                (group) => `<a class="toc-item" href="#${group.anchorId}">
                  <span class="toc-idx">${String(group.index).padStart(2, '0')}</span>
                  <span class="toc-name">${escapeHtml(group.chapter)}</span>
                  <span class="toc-stat">${group.items.length} 条 / 五星 ${group.fiveStarCount}</span>
                </a>`
              )
              .join('\n')}
          </div>
        </nav>`
      : '';

  let globalSeq = 0;
  const chaptersHtml =
    chapterGroups.length === 0
      ? `<div class="empty-box">当前公式库为空，请先加载考研数学二公式数据后再导出打印册。</div>`
      : chapterGroups
          .map((group) => {
            const cardsHtml = group.items
              .map((formula) => {
                globalSeq += 1;
                const seqLabel = String(globalSeq).padStart(3, '0');
                const imp = formatImportanceLabel(formula.importance);
                const formulaIdAttr = escapeHtml(formula.id || `formula-${globalSeq}`);
                const mathHtml = renderRawLatexKaTeXHtml(formula.latex || '', true);
                const usageHtml = renderRichTextWithKaTeXHtml(
                  formula.usageTip || '结合真题边界条件熟练正反推导。'
                );
                const pitfallHtml =
                  formula.pitfall && formula.pitfall.trim()
                    ? `<div class="pitfall-box">
                        <span class="pitfall-badge">易错避坑</span>
                        <span class="pitfall-text">${renderRichTextWithKaTeXHtml(formula.pitfall)}</span>
                      </div>`
                    : '';

                return `<article class="formula-card" data-formula-id="${formulaIdAttr}">
                  <div class="card-head">
                    <span class="card-seq">#${seqLabel}</span>
                    <h3 class="card-title">${renderRichTextWithKaTeXHtml(formula.name || '考研核心公式')}</h3>
                    <span class="tier-pill ${imp.tierClass}">${imp.label}</span>
                  </div>
                  <div class="equation-box">${mathHtml}</div>
                  <div class="usage-line">
                    <span class="usage-label">考场要点：</span>
                    <span>${usageHtml}</span>
                  </div>
                  ${pitfallHtml}
                </article>`;
              })
              .join('\n');

            return `<section class="chapter-section" id="${group.anchorId}">
              <div class="chapter-header">
                <span class="chapter-num">CH.${String(group.index).padStart(2, '0')}</span>
                <h2 class="chapter-title">${escapeHtml(group.chapter)}</h2>
                <span class="chapter-meta">共 ${group.items.length} 条 · 五星必背 ${group.fiveStarCount} 条</span>
              </div>
              <div class="two-col">
                ${cardsHtml}
              </div>
            </section>`;
          })
          .join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>青禾学律 · 考研数学二 A4 口袋公式与反例打印册 - ${escapeHtml(dateLabel)}</title>
  <style>
    @page { size: A4 portrait; margin: 11mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px 14px 40px;
      background: #f3f6f4;
      color: #14241e;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Segoe UI", sans-serif;
      font-size: 11.5px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 210mm;
      margin: 0 auto 14px;
      padding: 11px 16px;
      background: #ffffff;
      border: 1px solid #d5e2dc;
      border-radius: 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      box-shadow: 0 4px 14px rgba(20, 36, 30, 0.06);
    }
    .toolbar-info {
      font-size: 12.5px;
      color: #365045;
    }
    .toolbar-info strong {
      color: #14241e;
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
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-ghost {
      background: #ffffff;
      color: #1b7f5c;
    }
    .sheet {
      max-width: 210mm;
      margin: 0 auto;
      background: #ffffff;
      padding: 12mm 11mm;
      border-radius: 8px;
      box-shadow: 0 10px 28px rgba(15, 42, 31, 0.08);
    }
    .doc-header {
      border-bottom: 2px solid #14241e;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .brand-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.05em;
      color: #1b7f5c;
    }
    .doc-title {
      margin: 5px 0 3px;
      font-size: 19px;
      font-weight: 800;
      text-align: center;
      color: #102019;
      letter-spacing: 0.03em;
    }
    .doc-subtitle {
      margin: 0 0 8px;
      text-align: center;
      font-size: 11px;
      color: #465d53;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
      padding: 7px 10px;
      background: #f7faf8;
      border: 1px solid #dce5df;
      border-radius: 6px;
      font-size: 10.8px;
      color: #365045;
    }
    .meta-grid strong {
      color: #102019;
    }
    .toc-card {
      margin-bottom: 14px;
      padding: 9px 11px;
      background: #f9fbfa;
      border: 1px solid #d5e2dc;
      border-radius: 7px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .toc-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 6px;
      margin-bottom: 7px;
      padding-bottom: 5px;
      border-bottom: 1px solid #e2ece6;
    }
    .toc-head h2 {
      margin: 0;
      font-size: 12.5px;
      font-weight: 700;
      color: #145e44;
    }
    .toc-head span {
      font-size: 10px;
      color: #52665e;
    }
    .toc-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 5px 12px;
    }
    .toc-item {
      display: flex;
      align-items: baseline;
      gap: 6px;
      padding: 3px 6px;
      border-radius: 4px;
      background: #ffffff;
      border: 1px solid #e4ede7;
      text-decoration: none;
      color: #14241e;
      font-size: 10.5px;
    }
    .toc-idx {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-weight: 700;
      color: #1b7f5c;
      font-size: 10px;
    }
    .toc-name {
      flex: 1;
      min-width: 0;
      font-weight: 600;
    }
    .toc-stat {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 9.8px;
      color: #52665e;
      white-space: nowrap;
    }
    .chapter-section {
      margin-bottom: 12px;
    }
    .chapter-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 5px 10px;
      margin-bottom: 8px;
      background: #e7f4ee;
      border-left: 3.5px solid #1b7f5c;
      border-radius: 0 6px 6px 0;
      break-after: avoid;
      page-break-after: avoid;
    }
    .chapter-num {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10px;
      font-weight: 800;
      color: #ffffff;
      background: #1b7f5c;
      padding: 1px 6px;
      border-radius: 4px;
    }
    .chapter-title {
      margin: 0;
      font-size: 13px;
      font-weight: 700;
      color: #102019;
      flex: 1;
    }
    .chapter-meta {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10px;
      color: #15694b;
      font-weight: 600;
    }
    .two-col { column-count: 2; column-gap: 14px; }
    .formula-card {
      display: inline-block;
      width: 100%;
      margin: 0 0 9px;
      padding: 8px 9px;
      border: 1px solid #d5e2dc;
      border-radius: 6px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
      -webkit-column-break-inside: avoid;
    }
    .card-head {
      display: flex;
      align-items: flex-start;
      gap: 5px;
      margin-bottom: 5px;
    }
    .card-seq {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 9.8px;
      font-weight: 800;
      color: #15694b;
      background: #eff4f0;
      border: 1px solid #d5e2dc;
      border-radius: 4px;
      padding: 0 4px;
      line-height: 1.5;
      flex-shrink: 0;
    }
    .card-title {
      margin: 0;
      flex: 1;
      min-width: 0;
      font-size: 11.2px;
      font-weight: 700;
      color: #102019;
      line-height: 1.38;
    }
    .tier-pill {
      flex-shrink: 0;
      padding: 1px 5px;
      border-radius: 999px;
      font-size: 9.2px;
      font-weight: 700;
      white-space: nowrap;
    }
    .tier-5 {
      background: #fef6e7;
      color: #9a5507;
      border: 1px solid #f2d6a2;
    }
    .tier-4 {
      background: #e7f4ee;
      color: #15694b;
      border: 1px solid #b9dec9;
    }
    .tier-3 {
      background: #eff4f0;
      color: #465d53;
      border: 1px solid #d5e2dc;
    }
    .equation-box {
      padding: 6px 7px;
      margin-bottom: 5px;
      background: #f7faf8;
      border: 1px solid #dce5df;
      border-radius: 5px;
      overflow-x: auto;
      text-align: center;
    }
    .usage-line {
      font-size: 10.3px;
      line-height: 1.48;
      color: #273c33;
      word-break: break-word;
    }
    .usage-label {
      font-weight: 700;
      color: #15694b;
    }
    .pitfall-box {
      margin-top: 5px;
      padding: 4.5px 7px;
      background: #fdf2f2;
      border: 1px solid #eabcbc;
      border-left: 3px solid #c43131;
      border-radius: 4px;
      font-size: 10px;
      line-height: 1.45;
      color: #8c1d1d;
      word-break: break-word;
    }
    .pitfall-badge {
      display: inline-block;
      margin-right: 4px;
      padding: 0 4px;
      border-radius: 3px;
      background: #c43131;
      color: #ffffff;
      font-size: 9px;
      font-weight: 700;
      vertical-align: baseline;
    }
    .empty-box {
      padding: 24px;
      text-align: center;
      border: 1px dashed #b9cec4;
      border-radius: 8px;
      color: #3d574c;
    }
    .doc-footer {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #dce5df;
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 10px;
      color: #5b6e65;
    }
    .katex math {
      font-family: "Cambria Math", "STIX Two Math", "Latin Modern Math", "Times New Roman", serif;
      font-size: 1.02em;
    }
    .katex math[display="block"] {
      display: block;
      margin: 2px auto;
      text-align: center;
      font-size: 1.04em;
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      .toolbar {
        display: none !important;
      }
      .sheet {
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
      <strong>青禾学律 · 考研数学二 A4 口袋公式与反例打印册</strong> · 共 ${safeFormulas.length} 条公式 · 全离线 KaTeX MathML 矢量渲染
    </div>
    <div class="toolbar-actions">
      <button class="btn" onclick="window.print()">打印 / 另存为 A4 PDF</button>
      <button class="btn btn-ghost" onclick="window.close()">关闭窗口</button>
    </div>
  </div>

  <main class="sheet">
    <header class="doc-header">
      <div class="brand-row">
        <span>QINGHE STUDY OS · 28 考研数学二冲刺口袋册</span>
        <span>离线矢量公式排版 · 双栏防断页优化</span>
      </div>
      <h1 class="doc-title">考研数学二核心公式与高频易错反例打印册</h1>
      <p class="doc-subtitle">覆盖高数与线性代数全章必考定理、秒杀技巧与高频反例避坑红框，适合双面打印随身速查</p>
      <div class="meta-grid">
        <div>考生：<strong>${escapeHtml(studentName)}</strong></div>
        <div>生成日期：<strong>${escapeHtml(dateLabel)}</strong></div>
        <div>公式与反例：<strong>${safeFormulas.length} 条</strong></div>
        <div>五星必背：<strong>${totalFiveStar} 条</strong></div>
      </div>
    </header>

    ${tocHtml}

    ${chaptersHtml}

    <footer class="doc-footer">
      <span>青禾学律 · QingHe StudyOS 离线生成（数学二公式与反例全量档案）</span>
      <span>打印建议：A4 纵向 · 100% 缩放 · 生成日期 ${escapeHtml(dateLabel)}</span>
    </footer>
  </main>
</body>
</html>`;
}

/**
 * Generates and downloads the printable A4 two-column Kaoyan Math II formula handbook HTML.
 */
export function downloadMath2FormulaHandbook(
  formulas: FormulaItem[],
  opts: PocketHandbookOptions = {}
): void {
  const html = exportMath2FormulaHandbookHtml(formulas, opts);
  const dateStamp = (opts.dateLabel && opts.dateLabel.trim()) || formatDateStamp();
  const fileName = `青禾学律-数学二核心公式与反例口袋打印册-${dateStamp}.html`;
  triggerFileDownload(html, fileName, 'text/html;charset=utf-8');
}

/**
 * Generates a self-contained printable A4 pocket handbook HTML document for Kaoyan English I,
 * combining all long & complex sentences (with main clause, clause breakdown, translation,
 * and scoring points) and all Part A / Part B high-scoring essay templates.
 */
export function exportEng1PocketHandbookHtml(
  longSentences: LongSentenceItem[],
  essayTemplates: EssayTemplateItem[],
  opts: PocketHandbookOptions = {}
): string {
  const safeSentences = Array.isArray(longSentences) ? longSentences : [];
  const safeEssays = Array.isArray(essayTemplates) ? essayTemplates : [];
  const studentName = (opts.studentName && opts.studentName.trim()) || '林青禾';
  const dateLabel = (opts.dateLabel && opts.dateLabel.trim()) || formatDateStamp();

  const partAEssays = safeEssays.filter((tpl) => tpl.kind === 'part_a');
  const partBEssays = safeEssays.filter((tpl) => tpl.kind === 'part_b');
  const fiveStarSentences = safeSentences.filter((s) => Number(s.difficulty) >= 5).length;

  const sentencesHtml =
    safeSentences.length === 0
      ? `<div class="empty-box">当前长难句库为空，暂无可打印条目。</div>`
      : safeSentences
          .map((item, idx) => {
            const numLabel = String(idx + 1).padStart(2, '0');
            const diff = formatDifficultyLabel(item.difficulty);
            const sentenceIdAttr = escapeHtml(item.id || `sentence-${idx + 1}`);
            const clauses = Array.isArray(item.clauseBreakdown) ? item.clauseBreakdown : [];
            const points = Array.isArray(item.scoringPoints) ? item.scoringPoints : [];

            const clausesHtml =
              clauses.length > 0
                ? `<ul class="clause-list">
                    ${clauses
                      .map((clause) => `<li>${formatPlainTextInlineHtml(clause)}</li>`)
                      .join('\n')}
                  </ul>`
                : '<p class="muted-note">结合主干直接顺译即可。</p>';

            const pointsHtml =
              points.length > 0
                ? `<div class="points-row">
                    <span class="points-label">采分点：</span>
                    ${points
                      .map((pt) => `<span class="point-chip">${formatPlainTextInlineHtml(pt)}</span>`)
                      .join('')}
                  </div>`
                : '';

            return `<article class="sentence-card" data-sentence-id="${sentenceIdAttr}">
              <div class="sent-meta">
                <span class="seq-badge">#${numLabel}</span>
                <span class="source-pill">${escapeHtml(item.source || '考研英语一真题精选')}</span>
                <span class="tier-pill ${diff.tierClass}">${diff.label}</span>
              </div>
              <p class="sent-original">${formatPlainTextInlineHtml(item.sentence || '')}</p>
              <div class="main-clause-box">
                <span class="box-label">核心主干：</span>
                <span class="main-clause-text">${formatPlainTextInlineHtml(item.mainClause || '')}</span>
              </div>
              <div class="sent-detail-grid">
                <div class="detail-col">
                  <div class="detail-head">从句与修饰成分拆解</div>
                  ${clausesHtml}
                </div>
                <div class="detail-col detail-trans">
                  <div class="detail-head">参考精译</div>
                  <p class="trans-text">${formatPlainTextInlineHtml(item.translation || '')}</p>
                </div>
              </div>
              ${pointsHtml}
            </article>`;
          })
          .join('\n');

  const renderEssayGroup = (
    list: EssayTemplateItem[],
    kindBadge: string,
    sectionId: string,
    sectionTitle: string,
    sectionDesc: string
  ): string => {
    if (list.length === 0) return '';
    const cards = list
      .map((tpl, idx) => {
        const numLabel = String(idx + 1).padStart(2, '0');
        const essayIdAttr = escapeHtml(tpl.id || `${sectionId}-${idx + 1}`);
        const words = countEnglishWords(tpl.sampleEssay);
        const structure = Array.isArray(tpl.structure) ? tpl.structure : [];
        const highScoreSentences = Array.isArray(tpl.highScoreSentences)
          ? tpl.highScoreSentences
          : [];

        return `<article class="essay-card" id="essay-${essayIdAttr}" data-essay-id="${essayIdAttr}">
          <div class="essay-header">
            <div class="essay-meta">
              <span class="essay-kind-pill">${escapeHtml(kindBadge)} · #${numLabel}</span>
              <span class="essay-words">约 ${words} 词 · 含 ${highScoreSentences.length} 句高分功能句</span>
            </div>
            <h3 class="essay-title">${formatPlainTextInlineHtml(tpl.title || '考研英语一高分模板')}</h3>
            <div class="essay-scenario">
              <strong>适用场景：</strong>${formatPlainTextInlineHtml(tpl.scenario || '')}
            </div>
          </div>

          <div class="essay-subblock">
            <div class="subblock-title">一、段落写作框架</div>
            <ol class="framework-list">
              ${structure
                .map((step) => `<li>${formatPlainTextInlineHtml(step)}</li>`)
                .join('\n')}
            </ol>
          </div>

          <div class="essay-subblock">
            <div class="subblock-title">二、高分亮点功能句</div>
            <ol class="func-sent-list">
              ${highScoreSentences
                .map((sent) => `<li>${formatPlainTextInlineHtml(sent)}</li>`)
                .join('\n')}
            </ol>
          </div>

          <div class="essay-subblock essay-sample-box">
            <div class="subblock-title">三、完整五档高分范文</div>
            <div class="essay-body">
              ${renderEssayParagraphsHtml(tpl.sampleEssay)}
            </div>
          </div>
        </article>`;
      })
      .join('\n');

    return `<section class="essay-group" id="${sectionId}">
      <div class="section-banner">
        <h2>${escapeHtml(sectionTitle)}</h2>
        <span>${escapeHtml(sectionDesc)} · 共 ${list.length} 篇</span>
      </div>
      ${cards}
    </section>`;
  };

  const partAHtml = renderEssayGroup(
    partAEssays,
    'Part A 小作文',
    'section-part-a',
    '第二部分 · Part A 应用文高分模板与范文（10 分）',
    '书信 / 通知 / 告示标准格式与功能句'
  );

  const partBHtml = renderEssayGroup(
    partBEssays,
    'Part B 大作文',
    'section-part-b',
    '第三部分 · Part B 图画与图表大作文高分范文（20 分）',
    '三段五档结构与学术论证语料'
  );

  const essayTocLinks = [
    ...partAEssays.map((tpl, idx) => ({
      id: escapeHtml(tpl.id || `part-a-${idx + 1}`),
      tag: `Part A #${String(idx + 1).padStart(2, '0')}`,
      title: tpl.title || '小作文模板',
    })),
    ...partBEssays.map((tpl, idx) => ({
      id: escapeHtml(tpl.id || `part-b-${idx + 1}`),
      tag: `Part B #${String(idx + 1).padStart(2, '0')}`,
      title: tpl.title || '大作文模板',
    })),
  ];

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>青禾学律 · 考研英语一长难句与作文口袋打印册 - ${escapeHtml(dateLabel)}</title>
  <style>
    @page { size: A4 portrait; margin: 11mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px 14px 40px;
      background: #f3f6f4;
      color: #14241e;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Segoe UI", sans-serif;
      font-size: 11.8px;
      line-height: 1.56;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 210mm;
      margin: 0 auto 14px;
      padding: 11px 16px;
      background: #ffffff;
      border: 1px solid #d5e2dc;
      border-radius: 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      box-shadow: 0 4px 14px rgba(20, 36, 30, 0.06);
    }
    .toolbar-info {
      font-size: 12.5px;
      color: #365045;
    }
    .toolbar-info strong {
      color: #14241e;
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
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-ghost {
      background: #ffffff;
      color: #1b7f5c;
    }
    .sheet {
      max-width: 210mm;
      margin: 0 auto;
      background: #ffffff;
      padding: 13mm 12mm;
      border-radius: 8px;
      box-shadow: 0 10px 28px rgba(15, 42, 31, 0.08);
    }
    .doc-header {
      border-bottom: 2px solid #14241e;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .brand-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.05em;
      color: #1b7f5c;
    }
    .doc-title {
      margin: 5px 0 3px;
      font-size: 19px;
      font-weight: 800;
      text-align: center;
      color: #102019;
      letter-spacing: 0.03em;
    }
    .doc-subtitle {
      margin: 0 0 8px;
      text-align: center;
      font-size: 11px;
      color: #465d53;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
      padding: 7px 10px;
      background: #f7faf8;
      border: 1px solid #dce5df;
      border-radius: 6px;
      font-size: 10.8px;
      color: #365045;
    }
    .meta-grid strong {
      color: #102019;
    }
    .toc-card {
      margin-bottom: 14px;
      padding: 10px 12px;
      background: #f9fbfa;
      border: 1px solid #d5e2dc;
      border-radius: 7px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .toc-title {
      margin: 0 0 7px;
      font-size: 12.5px;
      font-weight: 700;
      color: #145e44;
    }
    .toc-sections {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      margin-bottom: 8px;
    }
    .toc-sec-link {
      display: block;
      padding: 6px 8px;
      border-radius: 5px;
      background: #ffffff;
      border: 1px solid #dce5df;
      text-decoration: none;
      color: #14241e;
    }
    .toc-sec-link strong {
      display: block;
      font-size: 11px;
      color: #15694b;
    }
    .toc-sec-link span {
      font-size: 10px;
      color: #52665e;
    }
    .toc-essay-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4px 10px;
      padding-top: 7px;
      border-top: 1px solid #e2ece6;
    }
    .toc-essay-item {
      display: flex;
      align-items: baseline;
      gap: 6px;
      font-size: 10px;
      text-decoration: none;
      color: #273c33;
      padding: 2px 0;
    }
    .toc-essay-tag {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 9.2px;
      font-weight: 700;
      color: #15694b;
      background: #e7f4ee;
      border: 1px solid #b9dec9;
      border-radius: 4px;
      padding: 0 4px;
      flex-shrink: 0;
    }
    .section-banner {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
      padding: 6px 10px;
      margin: 0 0 10px;
      background: #e7f4ee;
      border-left: 3.5px solid #1b7f5c;
      border-radius: 0 6px 6px 0;
      break-after: avoid;
      page-break-after: avoid;
    }
    .section-banner h2 {
      margin: 0;
      font-size: 13.5px;
      font-weight: 800;
      color: #102019;
    }
    .section-banner span {
      font-size: 10.2px;
      font-weight: 600;
      color: #15694b;
    }
    .sentence-card {
      margin-bottom: 10px;
      padding: 9px 11px;
      border: 1px solid #d5e2dc;
      border-radius: 7px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sent-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-bottom: 6px;
    }
    .seq-badge {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10px;
      font-weight: 800;
      color: #102019;
      background: #eff4f0;
      border: 1px solid #d5e2dc;
      border-radius: 4px;
      padding: 1px 5px;
    }
    .source-pill {
      font-size: 10px;
      font-weight: 600;
      color: #15694b;
      background: #e7f4ee;
      border: 1px solid #b9dec9;
      border-radius: 999px;
      padding: 1px 7px;
    }
    .tier-pill {
      margin-left: auto;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 9.5px;
      font-weight: 700;
    }
    .tier-5 {
      background: #fef6e7;
      color: #9a5507;
      border: 1px solid #f2d6a2;
    }
    .tier-4 {
      background: #e7f4ee;
      color: #15694b;
      border: 1px solid #b9dec9;
    }
    .tier-3 {
      background: #eff4f0;
      color: #465d53;
      border: 1px solid #d5e2dc;
    }
    .sent-original {
      margin: 0 0 6px;
      padding: 7px 9px;
      background: #f7faf8;
      border: 1px solid #dce5df;
      border-radius: 5px;
      font-family: Georgia, "Times New Roman", "PingFang SC", serif;
      font-size: 12px;
      line-height: 1.62;
      color: #102019;
    }
    .main-clause-box {
      margin-bottom: 6px;
      padding: 5px 8px;
      background: #eff8f3;
      border: 1px solid #b9dec9;
      border-radius: 5px;
      font-size: 10.8px;
      line-height: 1.48;
      color: #14241e;
    }
    .box-label {
      font-weight: 700;
      color: #15694b;
    }
    .main-clause-text {
      font-family: "JetBrains Mono", ui-monospace, "PingFang SC", monospace;
      font-weight: 600;
    }
    .sent-detail-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 8px;
      margin-bottom: 6px;
    }
    .detail-col {
      padding: 6px 8px;
      border: 1px solid #e2ece6;
      border-radius: 5px;
      background: #fcfefd;
    }
    .detail-trans {
      background: #f7faf8;
    }
    .detail-head {
      font-size: 10px;
      font-weight: 700;
      color: #15694b;
      margin-bottom: 3px;
    }
    .clause-list {
      margin: 0;
      padding-left: 14px;
      font-size: 10.3px;
      color: #2c4138;
      line-height: 1.48;
    }
    .clause-list li {
      margin-bottom: 2px;
    }
    .trans-text {
      margin: 0;
      font-size: 10.5px;
      line-height: 1.58;
      color: #14241e;
    }
    .muted-note {
      margin: 0;
      font-size: 10px;
      color: #6b7d75;
    }
    .points-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      font-size: 10px;
    }
    .points-label {
      font-weight: 700;
      color: #52665e;
    }
    .point-chip {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 999px;
      background: #fef6e7;
      border: 1px solid #f2d6a2;
      color: #9a5507;
      font-weight: 600;
      font-size: 9.8px;
    }
    .essay-group {
      margin-top: 18px;
      page-break-before: always;
      break-before: page;
    }
    .essay-card {
      margin-bottom: 14px;
      padding: 11px 12px;
      border: 1px solid #d5e2dc;
      border-radius: 7px;
      background: #ffffff;
    }
    .essay-header {
      padding-bottom: 7px;
      margin-bottom: 8px;
      border-bottom: 1px solid #e2ece6;
      break-inside: avoid;
      page-break-inside: avoid;
      break-after: avoid;
      page-break-after: avoid;
    }
    .essay-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
    }
    .essay-kind-pill {
      display: inline-block;
      padding: 1px 7px;
      border-radius: 999px;
      background: #1b7f5c;
      color: #ffffff;
      font-size: 10px;
      font-weight: 700;
    }
    .essay-words {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10px;
      color: #52665e;
    }
    .essay-title {
      margin: 0 0 5px;
      font-size: 13.5px;
      font-weight: 800;
      color: #102019;
    }
    .essay-scenario {
      padding: 5px 8px;
      background: #f7faf8;
      border: 1px solid #dce5df;
      border-radius: 5px;
      font-size: 10.5px;
      color: #365045;
    }
    .essay-subblock {
      margin-bottom: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .subblock-title {
      font-size: 10.8px;
      font-weight: 700;
      color: #15694b;
      margin-bottom: 4px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .framework-list,
    .func-sent-list {
      margin: 0;
      padding-left: 17px;
      font-size: 10.5px;
      line-height: 1.52;
      color: #1c2f27;
    }
    .framework-list li,
    .func-sent-list li {
      margin-bottom: 3px;
    }
    .func-sent-list li {
      padding-left: 4px;
      font-family: Georgia, "Times New Roman", "PingFang SC", serif;
    }
    .essay-sample-box {
      margin-bottom: 0;
      padding: 8px 10px;
      background: #f9fbfa;
      border: 1px solid #d5e2dc;
      border-left: 3px solid #1b7f5c;
      border-radius: 0 6px 6px 0;
    }
    .essay-body {
      font-family: Georgia, "Times New Roman", "PingFang SC", serif;
      font-size: 11.4px;
      line-height: 1.66;
      color: #102019;
    }
    .essay-p {
      margin: 0 0 6px;
    }
    .essay-p:last-child {
      margin-bottom: 0;
    }
    .empty-box {
      padding: 24px;
      text-align: center;
      border: 1px dashed #b9cec4;
      border-radius: 8px;
      color: #3d574c;
    }
    .doc-footer {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #dce5df;
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 10px;
      color: #5b6e65;
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      .toolbar {
        display: none !important;
      }
      .sheet {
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
      <strong>青禾学律 · 考研英语一考前口袋打印册</strong> · ${safeSentences.length} 句高难长难句 + ${safeEssays.length} 篇 Part A &amp; Part B 高分范文
    </div>
    <div class="toolbar-actions">
      <button class="btn" onclick="window.print()">打印 / 另存为 A4 PDF</button>
      <button class="btn btn-ghost" onclick="window.close()">关闭窗口</button>
    </div>
  </div>

  <main class="sheet">
    <header class="doc-header">
      <div class="brand-row">
        <span>QINGHE STUDY OS · 28 考研英语一考前随身口袋册</span>
        <span>离线精排 · 长难句拆解与大小作文五档范文合辑</span>
      </div>
      <h1 class="doc-title">考研英语一高难长难句与大小作文口袋打印册</h1>
      <p class="doc-subtitle">全量收录 ${safeSentences.length} 句高频长难句（主干/拆解/精译/采分点）与 ${safeEssays.length} 篇 Part A &amp; Part B 五档高分范文</p>
      <div class="meta-grid">
        <div>考生：<strong>${escapeHtml(studentName)}</strong></div>
        <div>生成日期：<strong>${escapeHtml(dateLabel)}</strong></div>
        <div>高难长难句：<strong>${safeSentences.length} 句（5星 ${fiveStarSentences} 句）</strong></div>
        <div>高分范文：<strong>${safeEssays.length} 篇（A:${partAEssays.length} / B:${partBEssays.length}）</strong></div>
      </div>
    </header>

    <nav class="toc-card" aria-label="全册速查目录">
      <h2 class="toc-title">全册速查目录</h2>
      <div class="toc-sections">
        <a class="toc-sec-link" href="#section-sentences">
          <strong>一、高难长难句精析</strong>
          <span>共 ${safeSentences.length} 句 · 含主干/拆解/译文/采分点</span>
        </a>
        <a class="toc-sec-link" href="#section-part-a">
          <strong>二、Part A 小作文模板</strong>
          <span>共 ${partAEssays.length} 篇 · 应用文 10 分标准格式</span>
        </a>
        <a class="toc-sec-link" href="#section-part-b">
          <strong>三、Part B 大作文范文</strong>
          <span>共 ${partBEssays.length} 篇 · 图画图表 20 分五档框架</span>
        </a>
      </div>
      ${
        essayTocLinks.length > 0
          ? `<div class="toc-essay-grid">
              ${essayTocLinks
                .map(
                  (entry) => `<a class="toc-essay-item" href="#essay-${entry.id}">
                    <span class="toc-essay-tag">${escapeHtml(entry.tag)}</span>
                    <span>${escapeHtml(entry.title)}</span>
                  </a>`
                )
                .join('\n')}
            </div>`
          : ''
      }
    </nav>

    <section id="section-sentences">
      <div class="section-banner">
        <h2>第一部分 · 考研英语一高难长难句精析</h2>
        <span>主干提炼 + 从句拆解 + 精译 + 采分点 · 共 ${safeSentences.length} 句</span>
      </div>
      ${sentencesHtml}
    </section>

    ${partAHtml}
    ${partBHtml}

    <footer class="doc-footer">
      <span>青禾学律 · QingHe StudyOS 离线生成（英语一长难句与写作五档全量档案）</span>
      <span>打印建议：A4 纵向 · 100% 缩放 · 生成日期 ${escapeHtml(dateLabel)}</span>
    </footer>
  </main>
</body>
</html>`;
}

/**
 * Generates and downloads the printable A4 Kaoyan English I pocket handbook HTML.
 */
export function downloadEng1PocketHandbook(
  longSentences: LongSentenceItem[],
  essayTemplates: EssayTemplateItem[],
  opts: PocketHandbookOptions = {}
): void {
  const html = exportEng1PocketHandbookHtml(longSentences, essayTemplates, opts);
  const dateStamp = (opts.dateLabel && opts.dateLabel.trim()) || formatDateStamp();
  const fileName = `青禾学律-英语一长难句与作文口袋打印册-${dateStamp}.html`;
  triggerFileDownload(html, fileName, 'text/html;charset=utf-8');
}
