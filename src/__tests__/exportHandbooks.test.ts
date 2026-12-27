import { describe, expect, it } from 'vitest';
import {
  ENG1_ESSAY_TEMPLATES,
  ENG1_LONG_SENTENCES,
} from '../data/english1Bank';
import { MATH2_FORMULAS } from '../data/math2Bank';
import {
  exportEng1PocketHandbookHtml,
  exportMath2FormulaHandbookHtml,
} from '../services/exportService';

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

describe('Wave 10 A4 Pocket Print Handbooks', () => {
  describe('exportMath2FormulaHandbookHtml (116 Math II formulas & counterexamples)', () => {
    it('renders all 116 formulas with offline KaTeX MathML vector nodes, A4 two-column CSS, and zero artifacts', () => {
      expect(MATH2_FORMULAS).toHaveLength(116);

      const html = exportMath2FormulaHandbookHtml(MATH2_FORMULAS, {
        studentName: '林青禾',
        dateLabel: '2026-12-27',
      });

      // Document & A4 two-column print contract
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('@page { size: A4 portrait; margin: 11mm; }');
      expect(html).toContain('.two-col { column-count: 2; column-gap: 14px; }');
      expect(html).toContain('break-inside: avoid;');
      expect(html).toContain('window.print()');
      expect(html).toContain('林青禾');
      expect(html).toContain('2026-12-27');

      // Chapter TOC & stats cover every distinct chapter
      const uniqueChapters = new Set(MATH2_FORMULAS.map((f) => f.chapter));
      for (const chapter of uniqueChapters) {
        expect(html).toContain(chapter);
      }

      // Every single one of the 116 formulas is present
      const formulaCardMatches = html.match(/data-formula-id="[^"]+"/g) ?? [];
      expect(formulaCardMatches).toHaveLength(116);
      for (const formula of MATH2_FORMULAS) {
        expect(html).toContain(`data-formula-id="${formula.id}"`);
      }

      // Offline KaTeX MathML vector nodes rendered for all 116 formulas (none fell back to empty)
      const mathNodes = html.match(/<math\b/g) ?? [];
      expect(mathNodes.length).toBeGreaterThanOrEqual(116);
      const equationBoxes = html.match(/<div class="equation-box">[\s\S]*?<\/div>/g) ?? [];
      expect(equationBoxes).toHaveLength(116);
      for (const box of equationBoxes) {
        expect(box).toContain('<math');
      }

      // Red pitfall callouts rendered
      const pitfallCount = MATH2_FORMULAS.filter((f) => Boolean(f.pitfall?.trim())).length;
      const pitfallBoxes = html.match(/class="pitfall-box"/g) ?? [];
      expect(pitfallBoxes).toHaveLength(pitfallCount);

      // Hygiene guarantees: 0 NaN, 0 undefined, 0 bare **, 0 external CDN, 0 Emoji
      expect(html).not.toMatch(/\bNaN\b/);
      expect(html).not.toMatch(/\bundefined\b/);
      expect(html).not.toContain('**');
      expect(html).not.toMatch(/<link\b|<script[^>]+src=|@import\b/i);
      const htmlWithoutMathmlNs = html.replace(
        /xmlns="http:\/\/www\.w3\.org\/1998\/Math\/MathML"/g,
        ''
      );
      expect(htmlWithoutMathmlNs).not.toMatch(/https?:\/\//i);
      expect(EMOJI_PATTERN.test(html)).toBe(false);
    });

    it('handles empty formula list safely without NaN or undefined', () => {
      const html = exportMath2FormulaHandbookHtml([]);
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).not.toMatch(/\bNaN\b/);
      expect(html).not.toMatch(/\bundefined\b/);
      expect(html).not.toContain('**');
      expect(EMOJI_PATTERN.test(html)).toBe(false);
    });
  });

  describe('exportEng1PocketHandbookHtml (82 long sentences + 16 Part A & Part B essays)', () => {
    it('renders all 82 long sentences and all 16 essay templates cleanly with zero artifacts', () => {
      expect(ENG1_LONG_SENTENCES).toHaveLength(82);
      expect(ENG1_ESSAY_TEMPLATES).toHaveLength(16);

      const partACount = ENG1_ESSAY_TEMPLATES.filter((t) => t.kind === 'part_a').length;
      const partBCount = ENG1_ESSAY_TEMPLATES.filter((t) => t.kind === 'part_b').length;
      expect(partACount).toBeGreaterThan(0);
      expect(partBCount).toBeGreaterThan(0);
      expect(partACount + partBCount).toBe(16);

      const html = exportEng1PocketHandbookHtml(ENG1_LONG_SENTENCES, ENG1_ESSAY_TEMPLATES, {
        studentName: '林青禾',
        dateLabel: '2026-12-27',
      });

      // Document & A4 print contract
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('@page { size: A4 portrait; margin: 11mm; }');
      expect(html).toContain('window.print()');
      expect(html).toContain('林青禾');
      expect(html).toContain('2026-12-27');

      // All 82 long sentences rendered with full structure
      const sentenceCardMatches = html.match(/data-sentence-id="[^"]+"/g) ?? [];
      expect(sentenceCardMatches).toHaveLength(82);
      for (const item of ENG1_LONG_SENTENCES) {
        expect(html).toContain(`data-sentence-id="${item.id}"`);
        expect(html).toContain(item.translation.slice(0, 18));
      }

      // All 16 Part A & Part B essay templates rendered with framework, functional sentences, and model essay
      const essayCardMatches = html.match(/data-essay-id="[^"]+"/g) ?? [];
      expect(essayCardMatches).toHaveLength(16);
      for (const tpl of ENG1_ESSAY_TEMPLATES) {
        expect(html).toContain(`data-essay-id="${tpl.id}"`);
        expect(html).toContain(tpl.title);
        expect(html).toContain(tpl.structure[0].slice(0, 14));
      }

      // Hygiene guarantees: 0 NaN, 0 undefined, 0 bare **, 0 external CDN, 0 Emoji
      expect(html).not.toMatch(/\bNaN\b/);
      expect(html).not.toMatch(/\bundefined\b/);
      expect(html).not.toContain('**');
      expect(html).not.toMatch(/<link\b|<script[^>]+src=|@import\b/i);
      expect(html).not.toMatch(/https?:\/\//i);
      expect(EMOJI_PATTERN.test(html)).toBe(false);
    });

    it('handles empty inputs gracefully without NaN or undefined', () => {
      const html = exportEng1PocketHandbookHtml([], []);
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).not.toMatch(/\bNaN\b/);
      expect(html).not.toMatch(/\bundefined\b/);
      expect(html).not.toContain('**');
      expect(EMOJI_PATTERN.test(html)).toBe(false);
    });
  });
});
