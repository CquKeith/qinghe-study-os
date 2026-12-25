import React, { useMemo } from 'react';
import katex from 'katex';

export interface MathTextProps {
  text: string;
  className?: string;
}

type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'inline'; value: string }
  | { type: 'block'; value: string };

const MATH_HINT_RE = /[\\^_{}=<>+\-*/∫∑∏√∞±×÷≤≥≠≈→←↔∂∇]/;

function isEscaped(source: string, index: number): boolean {
  let backslashes = 0;
  let pos = index - 1;
  while (pos >= 0 && source[pos] === '\\') {
    backslashes += 1;
    pos -= 1;
  }
  return backslashes % 2 === 1;
}

function tokenizeMathText(input: string): MathSegment[] {
  const segments: MathSegment[] = [];
  let textBuf = '';
  let i = 0;
  const len = input.length;

  const flushText = () => {
    if (textBuf.length > 0) {
      segments.push({ type: 'text', value: textBuf });
      textBuf = '';
    }
  };

  while (i < len) {
    // Handle escaped dollar sign `\$`
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '$') {
      textBuf += '$';
      i += 2;
      continue;
    }

    // Handle LaTeX display math `\[...\]`
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '[') {
      let closeIdx = -1;
      let searchPos = i + 2;
      while (searchPos < len - 1) {
        if (
          input[searchPos] === '\\' &&
          input[searchPos + 1] === ']' &&
          !isEscaped(input, searchPos)
        ) {
          closeIdx = searchPos;
          break;
        }
        searchPos += 1;
      }
      if (closeIdx > i + 2) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'block', value: expr });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Handle LaTeX inline math `\(...\)`
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '(') {
      let closeIdx = -1;
      let searchPos = i + 2;
      while (searchPos < len - 1) {
        if (input[searchPos] === '\n' || input[searchPos] === '\r') {
          break;
        }
        if (
          input[searchPos] === '\\' &&
          input[searchPos + 1] === ')' &&
          !isEscaped(input, searchPos)
        ) {
          closeIdx = searchPos;
          break;
        }
        searchPos += 1;
      }
      if (closeIdx > i + 2) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'inline', value: expr });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Handle display math `$$...$$`
    if (input[i] === '$' && i + 1 < len && input[i + 1] === '$') {
      let closeIdx = -1;
      let searchPos = i + 2;
      while (searchPos < len - 1) {
        if (
          input[searchPos] === '$' &&
          input[searchPos + 1] === '$' &&
          !isEscaped(input, searchPos)
        ) {
          closeIdx = searchPos;
          break;
        }
        searchPos += 1;
      }

      if (closeIdx > i + 2) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'block', value: expr });
          i = closeIdx + 2;
          continue;
        }
      }

      textBuf += '$$';
      i += 2;
      continue;
    }

    // Handle inline math `$...$` while avoiding English currency like `$50 ... $80`
    if (input[i] === '$') {
      const nextChar = input[i + 1];
      if (nextChar && nextChar !== '\n' && nextChar !== '\r' && nextChar !== '$') {
        let closeIdx = -1;
        let searchPos = i + 1;
        while (searchPos < len) {
          const ch = input[searchPos];
          if (ch === '\n' || ch === '\r') {
            break;
          }
          if (
            ch === '$' &&
            !isEscaped(input, searchPos) &&
            input[searchPos + 1] !== '$'
          ) {
            const afterChar = input[searchPos + 1];
            const inner = input.slice(i + 1, searchPos);
            const trimmed = inner.trim();
            const followedByDigit = afterChar !== undefined && /[0-9]/.test(afterChar);
            const strictInline =
              trimmed.length > 0 &&
              !/^\s/.test(inner) &&
              !/\s$/.test(inner) &&
              !followedByDigit;
            const spacedMathInline =
              trimmed.length > 0 &&
              !followedByDigit &&
              MATH_HINT_RE.test(trimmed) &&
              !/^\d[\d,.]*\s+[A-Za-z]/.test(trimmed);

            if (strictInline || spacedMathInline) {
              closeIdx = searchPos;
              break;
            }
          }
          searchPos += 1;
        }

        if (closeIdx > i + 1) {
          const expr = input.slice(i + 1, closeIdx).trim();
          flushText();
          segments.push({ type: 'inline', value: expr });
          i = closeIdx + 1;
          continue;
        }
      }

      textBuf += '$';
      i += 1;
      continue;
    }

    textBuf += input[i];
    i += 1;
  }

  flushText();
  return segments;
}

function renderLatex(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return expr;
  }
}

function renderPlainTextWithBreaks(text: string, baseKey: number): React.ReactNode {
  if (!text.includes('\n')) {
    return <React.Fragment key={baseKey}>{text}</React.Fragment>;
  }
  const lines = text.split('\n');
  return (
    <React.Fragment key={baseKey}>
      {lines.map((line, idx) => (
        <React.Fragment key={`${baseKey}-${idx}`}>
          {idx > 0 && <br />}
          {line}
        </React.Fragment>
      ))}
    </React.Fragment>
  );
}

/**
 * Renders mixed Chinese/English academic text with KaTeX inline (`$...$`) and
 * display (`$$...$$`) equations while safely preserving line breaks and currency.
 */
export const MathText: React.FC<MathTextProps> = ({ text, className }) => {
  const safeText = typeof text === 'string' ? text : '';

  const rendered = useMemo(() => {
    const segments = tokenizeMathText(safeText);
    return segments.map((seg, index) => {
      if (seg.type === 'text') {
        return renderPlainTextWithBreaks(seg.value, index);
      }
      if (seg.type === 'block') {
        const html = renderLatex(seg.value, true);
        return (
          <span
            key={index}
            className="qh-katex-block"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      }
      const html = renderLatex(seg.value, false);
      return (
        <span
          key={index}
          className="qh-katex-inline"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    });
  }, [safeText]);

  return (
    <span className={className ? `qh-math-text ${className}` : 'qh-math-text'}>
      {rendered}
    </span>
  );
};
