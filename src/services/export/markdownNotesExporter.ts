import type {
  Course,
  EssayTemplateItem,
  FormulaItem,
  KnowledgeNode,
  LongSentenceItem,
} from '../../types';
import { formatDateStamp, triggerFileDownload } from './exportHelpers';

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
