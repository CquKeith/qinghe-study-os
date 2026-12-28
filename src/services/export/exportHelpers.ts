import katex from 'katex';
import type { Question } from '../../types';

export interface PocketHandbookOptions {
  studentName?: string;
  dateLabel?: string;
}

export function formatDateStamp(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function escapeHtml(raw: string): string {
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

export function triggerFileDownload(content: string, fileName: string, mimeType: string): void {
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

export function questionTypeLabel(type: Question['type']): string {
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

export function formatAnswerText(ans: string | string[]): string {
  return Array.isArray(ans) ? ans.join('、') : ans;
}

export function renderRawLatexKaTeXHtml(rawLatex: string, displayMode = true): string {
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

export function formatPlainTextInlineHtml(raw: string): string {
  const escaped = escapeHtml(String(raw ?? ''));
  return escaped
    .replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br />');
}

export function renderRichTextWithKaTeXHtml(raw: string): string {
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

export function formatImportanceLabel(importance: number): { label: string; tierClass: string } {
  const level = Number.isFinite(importance)
    ? Math.max(1, Math.min(5, Math.round(importance)))
    : 3;
  if (level >= 5) return { label: '5星必背', tierClass: 'tier-5' };
  if (level === 4) return { label: '4星高频', tierClass: 'tier-4' };
  return { label: `${level}星常考`, tierClass: 'tier-3' };
}

export function formatDifficultyLabel(difficulty: number): { label: string; tierClass: string } {
  const level = Number.isFinite(difficulty)
    ? Math.max(1, Math.min(5, Math.round(difficulty)))
    : 3;
  if (level >= 5) return { label: '5星压轴', tierClass: 'tier-5' };
  if (level === 4) return { label: '4星高频', tierClass: 'tier-4' };
  return { label: `${level}星进阶`, tierClass: 'tier-3' };
}

export function countEnglishWords(text: string): number {
  const cleaned = String(text ?? '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function renderEssayParagraphsHtml(sampleEssay: string): string {
  const raw = String(sampleEssay ?? '').trim();
  if (!raw) return '<p class="essay-p">（暂无范文内容）</p>';
  return raw
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p class="essay-p">${formatPlainTextInlineHtml(block)}</p>`)
    .join('\n');
}
