import type { FormulaItem } from '../../types';
import {
  escapeHtml,
  formatDateStamp,
  formatImportanceLabel,
  renderRawLatexKaTeXHtml,
  renderRichTextWithKaTeXHtml,
  triggerFileDownload,
  type PocketHandbookOptions,
} from './exportHelpers';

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
