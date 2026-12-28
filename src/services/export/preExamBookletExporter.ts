import type {
  Course,
  KnowledgeNode,
  MistakeItem,
  Question,
  StudyAppState,
} from '../../types';
import { calculateRetrievability } from '../fsrs';
import {
  escapeHtml,
  formatAnswerText,
  formatDateStamp,
  questionTypeLabel,
  renderRawLatexKaTeXHtml,
  renderTextWithKaTeXHtml,
  triggerFileDownload,
} from './exportHelpers';

export type { PocketHandbookOptions } from './exportHelpers';
export {
  downloadMath2FormulaHandbook,
  exportMath2FormulaHandbookHtml,
} from './math2HandbookExporter';
export {
  downloadEng1PocketHandbook,
  exportEng1PocketHandbookHtml,
} from './eng1HandbookExporter';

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
