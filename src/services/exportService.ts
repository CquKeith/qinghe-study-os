// ============================================================================
// 青禾学律 · QingHe StudyOS — Export Service Barrel / Orchestrator
// ============================================================================
// Re-exports all offline A4 printable exam paper, Obsidian Markdown notes,
// pre-exam 7-day foldable pocket booklet, and discipline handbook exporters
// from modular zero-cycle implementations under `src/services/export/`.
// ============================================================================

export { renderTextWithKaTeXHtml } from './export/exportHelpers';
export type { PocketHandbookOptions } from './export/exportHelpers';

export {
  exportMistakePaperHtml,
  type MistakePaperExportOptions,
  type MistakePaperExportResult,
} from './export/mistakePaperExporter';

export {
  exportNotesMarkdown,
  type NotesMarkdownExportOptions,
  type NotesMarkdownExportResult,
} from './export/markdownNotesExporter';

export {
  downloadEng1PocketHandbook,
  downloadMath2FormulaHandbook,
  downloadPreExamFoldBooklet,
  exportEng1PocketHandbookHtml,
  exportMath2FormulaHandbookHtml,
  exportPreExamFoldBookletHtml,
} from './export/preExamBookletExporter';
