import type { EssayTemplateItem, LongSentenceItem } from '../../types';
import {
  countEnglishWords,
  escapeHtml,
  formatDateStamp,
  formatDifficultyLabel,
  formatPlainTextInlineHtml,
  renderEssayParagraphsHtml,
  triggerFileDownload,
  type PocketHandbookOptions,
} from './exportHelpers';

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
