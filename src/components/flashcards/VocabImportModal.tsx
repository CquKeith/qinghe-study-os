import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle,
  Dna,
  FileCsv,
  FileText,
  Function as FunctionIcon,
  Lightbulb,
  Sparkle,
  Stack,
  Translate,
  Trash,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import {
  buildVocabImportPreview,
  parseApkgBuffer,
  SAMPLE_ANKI_ENG1_TSV,
  SAMPLE_BIO_TERMS_CSV,
} from '../../services/vocabImport';
import { useStudyStore } from '../../store/useStudyStore';
import type { FlashcardDeckKind, VocabImportPreview } from '../../types';
import { MathText } from '../common/MathText';

export interface VocabImportModalProps {
  open: boolean;
  initialDeck?: FlashcardDeckKind;
  onClose: () => void;
  onImported?: (result: {
    added: number;
    skipped: number;
    deck: FlashcardDeckKind;
  }) => void;
}

interface DeckOption {
  id: FlashcardDeckKind;
  label: string;
  hint: string;
  icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'bold' | 'duotone' | 'fill';
  }>;
}

const TARGET_DECK_OPTIONS: readonly DeckOption[] = [
  {
    id: 'english_vocab',
    label: '英语一高频词',
    hint: '单词 · 音标 · 熟词僻义',
    icon: Translate,
  },
  {
    id: 'bio_term',
    label: '南大生物名词',
    hint: '生化 · 分子 · 细胞术语',
    icon: Dna,
  },
  {
    id: 'math_formula',
    label: '数学二必背公式',
    hint: '定理条件 · KaTeX 公式',
    icon: FunctionIcon,
  },
  {
    id: 'custom',
    label: '自定义 / 政治要点',
    hint: '政治高频考点 · 错题自建',
    icon: Sparkle,
  },
];

const MAX_PREVIEW_ROWS = 30;

const FORMAT_LABELS: Record<VocabImportPreview['format'], string> = {
  apkg: 'Anki .APKG',
  tsv: 'TSV 制表符',
  csv: 'CSV 表格',
  txt: 'TXT 词表',
};

export const VocabImportModal: React.FC<VocabImportModalProps> = ({
  open,
  initialDeck = 'english_vocab',
  onClose,
  onImported,
}) => {
  const { state, importFlashcardsBatch } = useStudyStore();

  const [targetDeck, setTargetDeck] = useState<FlashcardDeckKind>(initialDeck);
  const [rawText, setRawText] = useState('');
  const [sourceFileName, setSourceFileName] = useState<string>('pasted-vocab.tsv');
  const [apkgBuffer, setApkgBuffer] = useState<Uint8Array | null>(null);
  const [apkgPreview, setApkgPreview] = useState<VocabImportPreview | null>(null);
  const [isParsingApkg, setIsParsingApkg] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    added: number;
    skipped: number;
    deck: FlashcardDeckKind;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync deck when opened
  useEffect(() => {
    if (open) {
      setTargetDeck(initialDeck);
      setFileError(null);
      setLastResult(null);
    }
  }, [open, initialDeck]);

  // Escape key close + toast drawer offset
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(
      new CustomEvent('qh:drawer-state', { detail: { open: true } })
    );
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.dispatchEvent(
        new CustomEvent('qh:drawer-state', { detail: { open: false } })
      );
    };
  }, [open, onClose]);

  // Re-run pure-JS .apkg inspection whenever targetDeck or existing flashcards change
  useEffect(() => {
    if (!apkgBuffer) {
      setApkgPreview(null);
      return;
    }
    let cancelled = false;
    setIsParsingApkg(true);

    void parseApkgBuffer(apkgBuffer, {
      targetDeck,
      existingFlashcards: state.flashcards,
      sourceFileName,
    })
      .then((res) => {
        if (!cancelled) {
          setApkgPreview(res);
          setIsParsingApkg(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setApkgPreview({
            format: 'apkg',
            sourceFileName,
            totalParsed: 0,
            validItems: [],
            duplicateCount: 0,
            errors: [
              '读取 .apkg 归档失败。请在 Anki 中选择「文件 → 导出 → 纯文本笔记 (Notes in Plain Text .txt/.tsv)」后导入。',
            ],
          });
          setIsParsingApkg(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [apkgBuffer, sourceFileName, state.flashcards, targetDeck]);

  // Live text preview for TSV / CSV / TXT
  const textPreview = useMemo<VocabImportPreview>(() => {
    return buildVocabImportPreview(rawText, {
      targetDeck,
      existingFlashcards: state.flashcards,
      sourceFileName,
    });
  }, [rawText, sourceFileName, state.flashcards, targetDeck]);

  const activePreview: VocabImportPreview = apkgBuffer
    ? (apkgPreview ?? {
        format: 'apkg',
        sourceFileName,
        totalParsed: 0,
        validItems: [],
        duplicateCount: 0,
        errors: [],
      })
    : textPreview;

  const hasContent = Boolean(apkgBuffer || rawText.trim().length > 0);

  const handleLoadFile = useCallback(async (file: File) => {
    setFileError(null);
    setLastResult(null);

    const lower = file.name.toLowerCase();
    const supported =
      lower.endsWith('.tsv') ||
      lower.endsWith('.txt') ||
      lower.endsWith('.csv') ||
      lower.endsWith('.apkg');

    if (!supported) {
      setFileError(
        `暂不支持「${file.name}」格式。请选择 .apkg、.tsv、.txt 或 .csv 词表文件。`
      );
      return;
    }

    if (file.size > 30 * 1024 * 1024) {
      setFileError('单个导入文件请控制在 30 MB 以内。');
      return;
    }

    try {
      if (lower.endsWith('.apkg')) {
        const buffer = await file.arrayBuffer();
        setRawText('');
        setSourceFileName(file.name);
        setApkgBuffer(new Uint8Array(buffer));
      } else {
        const content = await file.text();
        setApkgBuffer(null);
        setApkgPreview(null);
        setSourceFileName(file.name);
        setRawText(content.replace(/^\uFEFF/, ''));
      }
    } catch {
      setFileError('文件读取失败，请确认文件未被占用或损坏后重试。');
    }
  }, []);

  const handleFileInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (file) {
        void handleLoadFile(file);
      }
    },
    [handleLoadFile]
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragging(false);
      const file = event.dataTransfer.files?.[0];
      if (file) {
        void handleLoadFile(file);
      }
    },
    [handleLoadFile]
  );

  const handleLoadEngSample = useCallback(() => {
    setApkgBuffer(null);
    setApkgPreview(null);
    setFileError(null);
    setLastResult(null);
    setTargetDeck('english_vocab');
    setSourceFileName('sample-anki-eng1.tsv');
    setRawText(SAMPLE_ANKI_ENG1_TSV);
  }, []);

  const handleLoadBioSample = useCallback(() => {
    setApkgBuffer(null);
    setApkgPreview(null);
    setFileError(null);
    setLastResult(null);
    setTargetDeck('bio_term');
    setSourceFileName('sample-nju-bio.csv');
    setRawText(SAMPLE_BIO_TERMS_CSV);
  }, []);

  const handleClearInput = useCallback(() => {
    setApkgBuffer(null);
    setApkgPreview(null);
    setRawText('');
    setSourceFileName('pasted-vocab.tsv');
    setFileError(null);
    setLastResult(null);
  }, []);

  const handleConfirmImport = useCallback(() => {
    if (isParsingApkg || activePreview.validItems.length === 0) return;

    const result = importFlashcardsBatch(activePreview.validItems);
    setLastResult({
      added: result.added,
      skipped: result.skipped,
      deck: targetDeck,
    });
    onImported?.({
      added: result.added,
      skipped: result.skipped,
      deck: targetDeck,
    });

    if (result.added > 0) {
      setRawText('');
      setApkgBuffer(null);
      setApkgPreview(null);
      onClose();
    }
  }, [
    activePreview.validItems,
    importFlashcardsBatch,
    isParsingApkg,
    onClose,
    onImported,
    targetDeck,
  ]);

  const activeDeckOption =
    TARGET_DECK_OPTIONS.find((item) => item.id === targetDeck) ??
    TARGET_DECK_OPTIONS[0];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[72] flex items-center justify-center bg-black/45 p-2.5 sm:p-4 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="vocab-import-modal-title"
            className="qh-float-shadow flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-[840px] flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border)] bg-[var(--qh-surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 sm:px-5 py-3.5 sm:py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                  <UploadSimple size={18} weight="duotone" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="vocab-import-modal-title"
                    className="truncate text-[15px] font-bold text-[var(--qh-ink)]"
                  >
                    导入 Anki 牌组 / 考研词表
                  </h2>
                  <p className="text-[11.5px] text-[var(--qh-ink-secondary)]">
                    纯本地离线解析 .apkg / .tsv / .csv / .txt · 自动剥离 HTML、提取音标与熟词僻义并去重
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭导入弹窗"
                className="rounded-[8px] p-1.5 text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
              >
                <X size={17} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 sm:px-5 py-4">
              {/* Target Deck Selector */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--qh-ink)]">
                    1. 选择目标 FSRS 卡组
                  </span>
                  <span className="text-[11px] text-[var(--qh-ink-muted)]">
                    导入的词条将初始化为 FSRS 新卡并立即加入待背队列
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {TARGET_DECK_OPTIONS.map((deck) => {
                    const Icon = deck.icon;
                    const active = targetDeck === deck.id;
                    return (
                      <button
                        key={deck.id}
                        type="button"
                        onClick={() => setTargetDeck(deck.id)}
                        className={`flex items-start gap-2 rounded-[10px] border px-3 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                          active
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-elevated)]'
                        }`}
                      >
                        <span
                          className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] ${
                            active
                              ? 'bg-[var(--qh-accent)] text-white'
                              : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                          }`}
                        >
                          <Icon size={14} weight={active ? 'fill' : 'duotone'} />
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`truncate text-xs font-semibold ${
                              active ? 'text-[var(--qh-accent-ink)]' : 'text-[var(--qh-ink)]'
                            }`}
                          >
                            {deck.label}
                          </div>
                          <div className="truncate text-[10.5px] text-[var(--qh-ink-muted)]">
                            {deck.hint}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sample Deck Buttons + File Picker / Drag-Drop */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--qh-ink)]">
                    2. 拖入文件、点击选择或直接粘贴词表
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleLoadEngSample}
                      className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent)]"
                    >
                      <FileText size={13} weight="duotone" />
                      示例：英语一熟词僻义 (6词 TSV)
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadBioSample}
                      className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
                    >
                      <FileCsv size={13} weight="duotone" />
                      示例：南大生物名词 (5词 CSV)
                    </button>
                    {hasContent && (
                      <button
                        type="button"
                        onClick={handleClearInput}
                        className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-1 text-[11px] font-medium text-[var(--qh-ink-muted)] transition hover:border-[var(--qh-danger-border)] hover:text-[var(--qh-danger)]"
                      >
                        <Trash size={12} />
                        清空
                      </button>
                    )}
                  </div>
                </div>

                {/* Drag-and-Drop Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[12px] border border-dashed px-4 py-4 text-center transition ${
                    isDragging
                      ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]'
                      : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface-elevated)] hover:border-[var(--qh-accent)] hover:bg-[var(--qh-surface-subtle)]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".tsv,.txt,.csv,.apkg"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--qh-ink)]">
                    <Stack size={16} weight="duotone" className="text-[var(--qh-accent)]" />
                    <span>
                      {apkgBuffer
                        ? `已载入 Anki 归档：${sourceFileName}`
                        : '拖拽或点击选择 .tsv / .txt / .csv / .apkg 文件'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--qh-ink-muted)]">
                    兼容 Anki「纯文本笔记 (Notes in Plain Text)」、经典 .apkg、墨墨/红宝书词表（Tab / 逗号 / 分号 / &quot; - &quot; 分隔）
                  </p>
                </div>

                {fileError && (
                  <div className="flex items-start gap-2 rounded-[10px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3 py-2 text-xs text-[var(--qh-danger)]">
                    <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
                    <span>{fileError}</span>
                  </div>
                )}

                {/* Raw Paste Textarea */}
                {!apkgBuffer && (
                  <div className="space-y-1">
                    <textarea
                      rows={5}
                      value={rawText}
                      onChange={(e) => {
                        setRawText(e.target.value);
                        setLastResult(null);
                        if (
                          sourceFileName === 'sample-anki-eng1.tsv' ||
                          sourceFileName === 'sample-nju-bio.csv'
                        ) {
                          setSourceFileName('pasted-vocab.txt');
                        }
                      }}
                      placeholder={`直接粘贴词表内容（每行一条），示例：\nexploit\t/ɪkˈsplɔɪt/\tv. 开发，利用\t熟词僻义：n. 功绩\n表观遗传（Epigenetics） - 不改变 DNA 碱基序列的可遗传基因表达调控`}
                      aria-label="粘贴 Anki 或考研词表文本"
                      className="font-mono-num w-full resize-y rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Live Stats Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 font-semibold text-[var(--qh-accent-ink)]">
                    <CheckCircle size={13} weight="fill" />
                    <span>通过解析</span>
                    <span className="font-mono-num">{activePreview.validItems.length}</span>
                    <span>条</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
                    <span>自动去重</span>
                    <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                      {activePreview.duplicateCount}
                    </span>
                    <span>条</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${
                      activePreview.errors.length > 0
                        ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)]'
                    }`}
                  >
                    <span>提示</span>
                    <span className="font-mono-num font-semibold">
                      {activePreview.errors.length}
                    </span>
                    <span>条</span>
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-[var(--qh-ink-muted)]">
                  {isParsingApkg ? (
                    <span className="font-medium text-[var(--qh-accent-ink)]">
                      正在离线解析 .apkg 归档…
                    </span>
                  ) : (
                    <>
                      <span className="font-mono-num rounded-[6px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 font-semibold text-[var(--qh-ink-secondary)]">
                        {FORMAT_LABELS[activePreview.format]}
                      </span>
                      <span className="font-mono-num">
                        共读入 {activePreview.totalParsed} 行
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Warnings / Anki21b Friendly Guide */}
              {activePreview.errors.length > 0 && (
                <div className="rounded-[11px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3.5 py-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--qh-warn)]">
                    <Lightbulb size={15} weight="fill" />
                    <span>解析提示与格式建议</span>
                  </div>
                  <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-[var(--qh-ink)]">
                    {activePreview.errors.slice(0, 6).map((err, index) => (
                      <li key={`${index}-${err.slice(0, 20)}`} className="flex items-start gap-1.5">
                        <span className="font-mono-num mt-0.5 text-[10.5px] font-bold text-[var(--qh-warn)]">
                          {index + 1}.
                        </span>
                        <span>{err}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Preview Table */}
              {activePreview.validItems.length > 0 && (
                <div className="overflow-hidden rounded-[12px] border border-[var(--qh-border)]">
                  <div className="flex items-center justify-between border-b border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3.5 py-2 text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
                    <span>
                      导入前核对预览（将写入「{activeDeckOption.label}」）
                    </span>
                    <span className="font-mono-num text-[var(--qh-ink-muted)]">
                      {activePreview.validItems.length > MAX_PREVIEW_ROWS
                        ? `展示前 ${MAX_PREVIEW_ROWS} / ${activePreview.validItems.length} 条`
                        : `共 ${activePreview.validItems.length} 条`}
                    </span>
                  </div>
                  <div className="max-h-[240px] overflow-x-auto overflow-y-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 z-10 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] text-[11px] text-[var(--qh-ink-muted)]">
                        <tr>
                          <th className="w-10 px-3 py-2 font-mono-num font-semibold">#</th>
                          <th className="min-w-[150px] px-3 py-2 font-semibold">正面词条 / 音标</th>
                          <th className="min-w-[200px] px-3 py-2 font-semibold">核心释义</th>
                          <th className="min-w-[180px] px-3 py-2 font-semibold">
                            熟词僻义 / 例句
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--qh-border)] bg-[var(--qh-surface)]">
                        {activePreview.validItems
                          .slice(0, MAX_PREVIEW_ROWS)
                          .map((item, idx) => (
                            <tr
                              key={`${item.front}-${idx}`}
                              className="align-top transition hover:bg-[var(--qh-surface-elevated)]"
                            >
                              <td className="font-mono-num px-3 py-2.5 text-[11px] text-[var(--qh-ink-muted)]">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="font-semibold text-[var(--qh-ink)]">
                                  <MathText text={item.front} />
                                </div>
                                {item.phonetic && (
                                  <div className="font-mono-num mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">
                                    {item.phonetic}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 leading-relaxed text-[var(--qh-ink-secondary)]">
                                <MathText text={item.back} />
                                {item.latex && (
                                  <div className="mt-1 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-1 text-[11px]">
                                    <MathText text={`$$${item.latex}$$`} />
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 space-y-1 text-[11.5px]">
                                {item.secondaryMeaning && (
                                  <div className="rounded-[6px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2 py-1 text-[var(--qh-warn)]">
                                    <MathText text={item.secondaryMeaning} />
                                  </div>
                                )}
                                {item.example && (
                                  <div className="line-clamp-2 text-[var(--qh-ink-muted)]">
                                    <MathText text={item.example} />
                                  </div>
                                )}
                                {!item.secondaryMeaning && !item.example && (
                                  <span className="text-[var(--qh-ink-muted)]">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {lastResult && lastResult.added === 0 && (
                <div className="rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3.5 py-2.5 text-xs text-[var(--qh-warn)]">
                  本次词条已全部存在于 FSRS 闪卡库中（跳过重复 <span className="font-mono-num font-bold">{lastResult.skipped}</span> 条）。
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 sm:px-5 py-3 sm:py-3.5">
              <div className="text-[11.5px] text-[var(--qh-ink-secondary)]">
                目标卡组：
                <span className="font-semibold text-[var(--qh-ink)]">
                  {activeDeckOption.label}
                </span>
                {activePreview.validItems.length > 0 && (
                  <span className="font-mono-num ml-2 text-[var(--qh-accent-ink)]">
                    待写入 {activePreview.validItems.length} 张新卡
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2 text-xs font-semibold text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={isParsingApkg || activePreview.validItems.length === 0}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Check size={14} weight="bold" />
                  确认导入至 FSRS 闪卡库
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
