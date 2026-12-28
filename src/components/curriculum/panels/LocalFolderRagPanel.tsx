import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowSquareOut,
  ArrowsClockwise,
  Article,
  BookOpenText,
  CheckCircle,
  CloudArrowUp,
  Cpu,
  Database,
  FileDoc,
  FileMagnifyingGlass,
  FilePdf,
  FilePpt,
  FileText,
  FolderOpen,
  FolderPlus,
  Image,
  Lightning,
  LinkBreak,
  ListChecks,
  MagnifyingGlass,
  Scan,
  Sparkle,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { desktopBridge } from '../../../services/desktopBridge';
import { buildParsedDocFromSelectedChapters } from '../../../services/documentParser';
import { decodeBase64ToBytes } from '../../../store/slices/storeHelpers';
import { type ExamSubTab, useStudyStore } from '../../../store/useStudyStore';
import type {
  ActiveRoute,
  AiRuntimeAttribution,
  CourseImportResult,
  DocumentChapterSection,
  LocalVaultFile,
  ParsedDocumentResult,
} from '../../../types';
import { MathText } from '../../common/MathText';
import {
  type LocalVaultExtFilter,
  formatChapterCharCount,
  formatChapterPageSpan,
  formatCourseAttributionLatency,
  formatFileSize,
  isImageExt,
} from './curriculumShared';

const LazyScannedPdfPageModal = lazy(
  () => import('../ScannedPdfPageModal')
);

export const CourseAttributionBadge: React.FC<{
  attribution?: AiRuntimeAttribution;
}> = ({ attribution }) => {
  if (!attribution) return null;
  const latency = formatCourseAttributionLatency(attribution.latencyMs);
  if (attribution.isLiveExternal) {
    const engineLabel =
      attribution.engine === 'gemini_api'
        ? `真实 Gemini (${attribution.model})`
        : attribution.engine === 'gemini_cli'
          ? `真实 Gemini CLI (${attribution.model})`
          : `真实 OpenAI (${attribution.model})`;
    return (
      <span
        data-ai-attribution="live"
        className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B] whitespace-nowrap"
      >
        <Sparkle size={11} weight="fill" className="shrink-0" />
        <span>
          {engineLabel}
          {latency}
        </span>
      </span>
    );
  }
  const reason = attribution.fallbackReason?.trim();
  if (reason) {
    const shortReason = reason.length > 36 ? `${reason.slice(0, 36)}…` : reason;
    return (
      <span
        data-ai-attribution="fallback"
        title={reason}
        className="inline-flex items-center gap-1 rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B4690E] whitespace-nowrap"
      >
        <WarningCircle size={11} weight="fill" className="shrink-0" />
        <span>内置离线引擎（原因：{shortReason}）</span>
      </span>
    );
  }
  return (
    <span
      data-ai-attribution="builtin"
      className="inline-flex items-center gap-1 rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E] whitespace-nowrap"
    >
      <Cpu size={11} weight="duotone" className="shrink-0" />
      <span>内置离线引擎{latency}</span>
    </span>
  );
};

export interface ChapterSectionSelectorPanelProps {
  sections: DocumentChapterSection[];
  selectedIds: string[];
  onChangeSelectedIds: (nextIds: string[]) => void;
  totalCharCount: number;
}

export const ChapterSectionSelectorPanel: React.FC<
  ChapterSectionSelectorPanelProps
> = ({ sections, selectedIds, onChangeSelectedIds, totalCharCount }) => {
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedChars = useMemo(
    () =>
      sections.reduce(
        (sum, sec) => (selectedSet.has(sec.id) ? sum + sec.charCount : sum),
        0
      ),
    [sections, selectedSet]
  );
  const allTotalChars = useMemo(
    () =>
      Math.max(
        totalCharCount,
        sections.reduce((sum, sec) => sum + sec.charCount, 0),
        1
      ),
    [sections, totalCharCount]
  );
  const savedPct =
    selectedIds.length > 0 && selectedIds.length < sections.length
      ? Math.max(0, Math.round((1 - selectedChars / allTotalChars) * 100))
      : 0;

  const toggleSection = (id: string) => {
    if (selectedSet.has(id)) {
      onChangeSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      onChangeSelectedIds(
        sections
          .filter((sec) => sec.id === id || selectedSet.has(sec.id))
          .map((sec) => sec.id)
      );
    }
  };

  return (
    <div
      data-chapter-selector="true"
      className="space-y-2.5 rounded-[12px] border border-[#B9DEC9] bg-[#FAFDFB] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ListChecks
            size={15}
            weight="duotone"
            className="shrink-0 text-[#1B7F5C]"
          />
          <span className="text-xs font-semibold text-[#14241E]">
            分章勾选按需拆解（省 Token、精准聚焦）
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#15694B] whitespace-nowrap">
            已选 {selectedIds.length} / {sections.length} 章 ·{' '}
            {formatChapterCharCount(selectedChars)}
          </span>
          {savedPct >= 5 && (
            <span className="font-mono-num rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2 py-0.5 text-[10.5px] font-semibold text-[#9A5507] whitespace-nowrap">
              省 {savedPct}% Token
            </span>
          )}
        </div>
      </div>

      {/* Quick Toggle Actions */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChangeSelectedIds(sections.map((s) => s.id))}
          className="rounded-[7px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#14241E] transition hover:border-[#B9DEC9] hover:bg-[#E7F4EE] hover:text-[#15694B] whitespace-nowrap"
        >
          全选
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeSelectedIds(sections.slice(0, 2).map((s) => s.id))
          }
          className="rounded-[7px] border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-1 text-[11px] font-semibold text-[#15694B] transition hover:bg-[#D9EFE4] whitespace-nowrap"
        >
          仅选前 2 章
        </button>
        <button
          type="button"
          onClick={() => onChangeSelectedIds([])}
          className="rounded-[7px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E] whitespace-nowrap"
        >
          清空
        </button>
      </div>

      {/* Scrollable Chapter Checkboxes */}
      <div className="max-h-[210px] space-y-1.5 overflow-y-auto pr-1">
        {sections.map((sec) => {
          const checked = selectedSet.has(sec.id);
          return (
            <label
              key={sec.id}
              className={`flex cursor-pointer items-center gap-2.5 rounded-[9px] border px-2.5 py-2 transition ${
                checked
                  ? 'border-[#B9DEC9] bg-white'
                  : 'border-[#DCE5DF] bg-[#F7F9F7] opacity-75 hover:opacity-100'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleSection(sec.id)}
                className="h-3.5 w-3.5 shrink-0 rounded accent-[#1B7F5C]"
              />
              <span
                className="min-w-0 flex-1 truncate text-xs font-medium text-[#14241E]"
                title={sec.title}
              >
                {sec.title}
              </span>
              <span className="font-mono-num shrink-0 rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-0.5 text-[10.5px] text-[#52665E] whitespace-nowrap">
                {formatChapterPageSpan(sec)}
              </span>
              <span className="font-mono-num shrink-0 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-medium text-[#15694B] whitespace-nowrap">
                {formatChapterCharCount(sec.charCount)}
              </span>
            </label>
          );
        })}
      </div>

      {selectedIds.length === 0 && (
        <div className="flex items-center gap-1.5 rounded-[8px] border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-1.5 text-[11px] font-medium text-[#9A5507]">
          <WarningCircle size={13} weight="fill" className="shrink-0" />
          <span>
            请至少勾选 1 个章节后再执行 AI 拆解（或点击上方「仅选前 2 章」/「全选」）
          </span>
        </div>
      )}
    </div>
  );
};

export interface LocalFolderRagPanelProps {
  inlineRagQuery: string;
  onChangeInlineRagQuery: (query: string) => void;
  onOpenCourseTree: (courseId: string) => void;
  onNavigate?: (
    route: ActiveRoute,
    opts?: { examTab?: ExamSubTab; courseId?: string }
  ) => void;
}

export const LocalFolderRagPanel: React.FC<LocalFolderRagPanelProps> = ({
  inlineRagQuery,
  onChangeInlineRagQuery,
  onOpenCourseTree,
  onNavigate,
}) => {
  const {
    state,
    isElectron,
    isScanningVault,
    selectAndMountLocalFolder,
    mountWebDirectoryFiles,
    rescanLocalFolder,
    disconnectLocalFolder,
    readLocalVaultFileContent,
    importLocalVaultFileAsCourse,
    startQuizFromLocalVaultFile,
    syncNotesToLocalFolder,
    openLocalVaultInExplorer,
    ragStats,
    isIndexingRag,
    rebuildLocalRagIndex,
    searchLocalRag,
    receiveSnipCapture,
    pushToast,
  } = useStudyStore();

  const webFolderInputRef = useRef<HTMLInputElement | null>(null);
  const localWebFilesMapRef = useRef<Map<string, File>>(new Map());
  const [vaultSearch, setVaultSearch] = useState('');
  const [vaultExtFilter, setVaultExtFilter] =
    useState<LocalVaultExtFilter>('all');
  const [vaultGroupFilter, setVaultGroupFilter] = useState<string>('all');
  const [selectedVaultFile, setSelectedVaultFile] =
    useState<LocalVaultFile | null>(null);
  const [vaultPreviewLoading, setVaultPreviewLoading] = useState(false);
  const [vaultPreviewContent, setVaultPreviewContent] = useState<
    ParsedDocumentResult | { imageDataUrl: string; fileName: string } | null
  >(null);
  const [vaultPreviewError, setVaultPreviewError] = useState<string | null>(
    null
  );
  const [scannedPdfModalOpen, setScannedPdfModalOpen] = useState(false);
  const [scannedPdfSource, setScannedPdfSource] = useState<
    File | Uint8Array | null
  >(null);
  const [loadingScannedPdfSource, setLoadingScannedPdfSource] = useState(false);
  const [selectedVaultChapterIds, setSelectedVaultChapterIds] = useState<
    string[]
  >([]);
  const [vaultImportingFileId, setVaultImportingFileId] = useState<
    string | null
  >(null);
  const [vaultQuizzingFileId, setVaultQuizzingFileId] = useState<string | null>(
    null
  );
  const [vaultImportResult, setVaultImportResult] =
    useState<CourseImportResult | null>(null);
  const [isSyncingVaultNotes, setIsSyncingVaultNotes] = useState(false);
  const [vaultSyncNotice, setVaultSyncNotice] = useState<string | null>(null);

  const localVaultFiles = state.localVaultFiles ?? [];

  const inlineRagHits = useMemo(() => {
    const q = inlineRagQuery.trim();
    if (q.length < 2) return [];
    return searchLocalRag(q, 6);
  }, [
    inlineRagQuery,
    searchLocalRag,
    ragStats.totalChunks,
    ragStats.lastIndexedAt,
  ]);

  const vaultFolderGroups = useMemo(() => {
    const set = new Set<string>();
    for (const f of localVaultFiles) {
      set.add(f.folderGroup || '根目录');
    }
    return Array.from(set);
  }, [localVaultFiles]);

  const filteredLocalVaultFiles = useMemo(() => {
    const q = vaultSearch.trim().toLowerCase();
    return localVaultFiles.filter((file) => {
      if (vaultGroupFilter !== 'all' && file.folderGroup !== vaultGroupFilter) {
        return false;
      }
      if (vaultExtFilter === 'pdf' && file.ext !== 'pdf') return false;
      if (vaultExtFilter === 'docx' && file.ext !== 'docx') return false;
      if (vaultExtFilter === 'pptx' && file.ext !== 'pptx') return false;
      if (
        vaultExtFilter === 'md' &&
        file.ext !== 'md' &&
        file.ext !== 'markdown'
      ) {
        return false;
      }
      if (vaultExtFilter === 'txt' && file.ext !== 'txt') return false;
      if (vaultExtFilter === 'image' && !isImageExt(file.ext)) return false;
      if (q) {
        const hay =
          `${file.name} ${file.relativePath} ${file.folderGroup}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [localVaultFiles, vaultSearch, vaultExtFilter, vaultGroupFilter]);

  const groupedLocalVaultFiles = useMemo(() => {
    const map = new Map<string, LocalVaultFile[]>();
    for (const file of filteredLocalVaultFiles) {
      const group = file.folderGroup || '根目录';
      const arr = map.get(group) ?? [];
      arr.push(file);
      map.set(group, arr);
    }
    return Array.from(map.entries());
  }, [filteredLocalVaultFiles]);

  // Keep selectedVaultFile synchronized when folder changes or disconnects
  useEffect(() => {
    if (!state.localVaultPath) {
      setSelectedVaultFile(null);
      setVaultPreviewContent(null);
      setVaultPreviewError(null);
      setSelectedVaultChapterIds([]);
      setVaultImportResult(null);
      setVaultGroupFilter('all');
      return;
    }
    if (
      selectedVaultFile &&
      !localVaultFiles.some((f) => f.id === selectedVaultFile.id)
    ) {
      setSelectedVaultFile(null);
      setVaultPreviewContent(null);
      setVaultPreviewError(null);
      setSelectedVaultChapterIds([]);
    }
  }, [state.localVaultPath, localVaultFiles, selectedVaultFile]);

  const handleSelectVaultFile = async (file: LocalVaultFile) => {
    setSelectedVaultFile(file);
    setVaultPreviewLoading(true);
    setVaultPreviewContent(null);
    setVaultPreviewError(null);
    setSelectedVaultChapterIds([]);
    setVaultImportResult(null);
    setScannedPdfModalOpen(false);
    setScannedPdfSource(null);
    try {
      const content = await readLocalVaultFileContent(file);
      if (content) {
        setVaultPreviewContent(content);
        if (
          'extractedText' in content &&
          content.chapterSections &&
          content.chapterSections.length > 1
        ) {
          setSelectedVaultChapterIds(content.chapterSections.map((s) => s.id));
        }
      } else {
        setVaultPreviewError(
          isElectron
            ? '暂无法读取该本地文件，请点击「刷新扫描」后重试。'
            : '当前浏览器会话尚未授权该文件句柄，请点击「更换文件夹」重新选择目录。'
        );
      }
    } catch (err) {
      setVaultPreviewError(
        err instanceof Error ? err.message : '读取本地文件失败'
      );
    } finally {
      setVaultPreviewLoading(false);
    }
  };

  const handleMountLocalFolderClick = async () => {
    setVaultSyncNotice(null);
    if (isElectron) {
      const res = await selectAndMountLocalFolder();
      if (res?.ok && res.files.length > 0) {
        void handleSelectVaultFile(res.files[0]);
      }
    } else {
      webFolderInputRef.current?.click();
    }
  };

  const handleWebFolderPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const filesArr = Array.from(fileList);
    const firstRel =
      (filesArr[0] as File & { webkitRelativePath?: string })
        .webkitRelativePath || '';
    const rootName = firstRel.includes('/')
      ? firstRel.split('/')[0]
      : '本地学习资料文件夹';
    const nextWebMap = new Map<string, File>();
    for (const f of filesArr) {
      const rawRel = (
        (f as File & { webkitRelativePath?: string }).webkitRelativePath ||
        f.name ||
        ''
      )
        .replace(/\\/g, '/')
        .replace(/^\/+/, '');
      const parts = rawRel.split('/').filter(Boolean);
      const rel =
        parts.length >= 2 && parts[0] === rootName
          ? parts.slice(1).join('/')
          : rawRel;
      if (rel) nextWebMap.set(rel, f);
      if (f.name) nextWebMap.set(f.name, f);
    }
    localWebFilesMapRef.current = nextWebMap;
    const res = mountWebDirectoryFiles(rootName, filesArr);
    e.target.value = '';
    setVaultGroupFilter('all');
    setVaultSyncNotice(null);
    if (res.files.length > 0) {
      void handleSelectVaultFile(res.files[0]);
    }
  };

  const handleOpenScannedPdfModal = async (file: LocalVaultFile) => {
    const cachedWebFile =
      localWebFilesMapRef.current.get(file.relativePath) ||
      localWebFilesMapRef.current.get(file.name);
    if (cachedWebFile) {
      setScannedPdfSource(cachedWebFile);
      setScannedPdfModalOpen(true);
      return;
    }

    if (isElectron) {
      setLoadingScannedPdfSource(true);
      try {
        const readRes = await desktopBridge.readLocalFile(file.absolutePath);
        if (readRes.ok && readRes.base64) {
          setScannedPdfSource(decodeBase64ToBytes(readRes.base64));
          setScannedPdfModalOpen(true);
          return;
        }
        pushToast({
          kind: 'warning',
          title: '读取扫描版 PDF 源文件失败',
          detail: readRes.message || '请刷新扫描目录后重试。',
        });
      } finally {
        setLoadingScannedPdfSource(false);
      }
      return;
    }

    setScannedPdfSource(null);
    setScannedPdfModalOpen(true);
  };

  const handleImportVaultFileAsCourse = async (file: LocalVaultFile) => {
    const isMultiChapterPreview =
      vaultPreviewContent &&
      'extractedText' in vaultPreviewContent &&
      vaultPreviewContent.chapterSections &&
      vaultPreviewContent.chapterSections.length > 1;

    if (isMultiChapterPreview && selectedVaultChapterIds.length === 0) {
      pushToast({
        kind: 'warning',
        title: '请先勾选要拆解的章节',
        detail:
          '当前讲义已识别多章节目录，请至少勾选 1 个章节（或点击「仅选前 2 章」/「全选」）。',
      });
      return;
    }

    setVaultImportingFileId(file.id);
    setVaultImportResult(null);
    try {
      const filteredDoc = isMultiChapterPreview
        ? buildParsedDocFromSelectedChapters(
            vaultPreviewContent,
            selectedVaultChapterIds
          )
        : undefined;
      const res = await importLocalVaultFileAsCourse(
        file,
        filteredDoc
          ? {
              parsedDocument: filteredDoc,
              selectedChapterIds: selectedVaultChapterIds,
            }
          : undefined
      );
      if (res) {
        setVaultImportResult(res);
      }
    } finally {
      setVaultImportingFileId(null);
    }
  };

  const handleStartQuizFromVaultFile = async (file: LocalVaultFile) => {
    const isMultiChapterPreview =
      vaultPreviewContent &&
      'extractedText' in vaultPreviewContent &&
      vaultPreviewContent.chapterSections &&
      vaultPreviewContent.chapterSections.length > 1;

    if (isMultiChapterPreview && selectedVaultChapterIds.length === 0) {
      pushToast({
        kind: 'warning',
        title: '请先勾选要出题的章节',
        detail: '请至少勾选 1 个章节再生成随堂考卷。',
      });
      return;
    }

    setVaultQuizzingFileId(file.id);
    try {
      const filteredDoc = isMultiChapterPreview
        ? buildParsedDocFromSelectedChapters(
            vaultPreviewContent,
            selectedVaultChapterIds
          )
        : undefined;
      const session = await startQuizFromLocalVaultFile(
        file,
        filteredDoc
          ? {
              parsedDocument: filteredDoc,
              selectedChapterIds: selectedVaultChapterIds,
            }
          : undefined
      );
      if (session) {
        onNavigate?.('exam', { examTab: 'after_class' });
      }
    } finally {
      setVaultQuizzingFileId(null);
    }
  };

  const handleSyncNotesToVault = async () => {
    setIsSyncingVaultNotes(true);
    setVaultSyncNotice(null);
    try {
      const res = await syncNotesToLocalFolder();
      if (res.ok) {
        setVaultSyncNotice(res.message);
      }
    } finally {
      setIsSyncingVaultNotes(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hidden browser directory selector (used in Web mode or Playwright Web E2E) */}
      <input
        ref={webFolderInputRef}
        type="file"
        multiple
        onChange={handleWebFolderPicked}
        className="hidden"
        data-testid="local-vault-web-input"
        {...({
          webkitdirectory: '',
          directory: '',
        } as React.InputHTMLAttributes<HTMLInputElement>)}
      />

      {/* Pure Offline Local Study RAG Index & Inline BM25 Search Panel */}
      <div
        data-testid="local-rag-panel"
        className="qh-card p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
              <Database size={18} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-[#14241E]">
                  纯离线本地讲义 RAG 检索（BM25 双语倒排索引）
                </h3>
                <span
                  data-testid="rag-stats-badge"
                  className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]"
                >
                  {ragStats.totalFiles} 文件 · {ragStats.totalChunks} 切片
                </span>
                {ragStats.lastIndexedAt && (
                  <span className="font-mono-num text-[11px] text-[#7C8F87]">
                    索引更新于{' '}
                    {new Date(ragStats.lastIndexedAt).toLocaleTimeString(
                      'zh-CN',
                      {
                        hour: '2-digit',
                        minute: '2-digit',
                      }
                    )}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[#52665E]">
                自动切分已挂载的本地 PDF / Word (.docx) / PPT (.pptx) / MD / TXT 讲义与课程知识点笔记，无需上传云端；支持全局 ⌘K 秒搜带页码与 [课件名 · Slide X] 引用片段并联动费曼 AI 溯源。
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="rebuild-rag-btn"
            disabled={isIndexingRag}
            onClick={() => void rebuildLocalRagIndex()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition active:scale-[0.98]"
          >
            <ArrowsClockwise
              size={14}
              weight="bold"
              className={isIndexingRag ? 'animate-spin' : ''}
            />
            <span>
              {isIndexingRag
                ? '正在构建本地 RAG 索引...'
                : '构建 / 重建离线 RAG 索引'}
            </span>
          </button>
        </div>

        {/* Instant Inline RAG Search Bar */}
        <div className="relative">
          <FileMagnifyingGlass
            size={16}
            weight="duotone"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#1B7F5C]"
          />
          <input
            type="text"
            data-testid="inline-rag-search-input"
            value={inlineRagQuery}
            onChange={(e) => onChangeInlineRagQuery(e.target.value)}
            placeholder="输入 2 个以上字符即时离线检索本地讲义与笔记（如：泰勒展开、氧化磷酸化、米氏方程、CRISPR）..."
            className="qh-focus-ring w-full rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] py-2 pl-9 pr-9 text-xs text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
          />
          {inlineRagQuery && (
            <button
              type="button"
              onClick={() => onChangeInlineRagQuery('')}
              aria-label="清空 RAG 搜索"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#7C8F87] hover:text-[#14241E]"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {inlineRagQuery.trim().length >= 2 && (
          <div className="space-y-2">
            {inlineRagHits.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-3 text-xs text-[#7C8F87]">
                未在当前 {ragStats.totalChunks} 个本地切片中检索到「
                {inlineRagQuery.trim()}」，可尝试更换关键词或点击右上角重建索引。
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {inlineRagHits.map((hit) => (
                  <div
                    key={hit.chunk.id}
                    className="rounded-[10px] border border-[#B9DEC9] bg-[#FAFDFB] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[11px] font-semibold text-[#15694B]">
                        {hit.citation}
                      </span>
                      <span className="font-mono-num shrink-0 text-[10.5px] font-semibold text-[#7C8F87]">
                        BM25 {hit.score.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-xs leading-relaxed text-[#14241E] line-clamp-3">
                      <MathText text={hit.snippet} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {!state.localVaultPath ? (
        /* Empty State: Welcoming Card */
        <div className="qh-card p-8">
          <div className="mx-auto max-w-2xl text-center space-y-5">
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-[16px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
              <FolderOpen size={30} weight="duotone" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-0.5 text-xs font-semibold text-[#15694B]">
                本地优先 · 兼容 Antigravity 与 Obsidian 知识库
              </span>
              <h2 className="text-xl font-semibold text-[#14241E]">
                挂载电脑学习资料文件夹，直连你的 28 考研本地讲义
              </h2>
              <p className="text-sm leading-relaxed text-[#52665E]">
                选择 Windows 11 或 macOS 磁盘中的任意复习目录（例如{' '}
                <code className="font-mono-num rounded bg-[#EFF4F0] px-1.5 py-0.5 text-xs text-[#14241E]">
                  D:\28考研资料\
                </code>
                ），自动扫描全部{' '}
                <strong className="text-[#14241E]">
                  PDF / Word (.docx) / PPT (.pptx) / Markdown / TXT 讲义与演草纸图片
                </strong>
                。所有原始文件保留在你自己硬盘，无需迁移，与 Obsidian / Antigravity 双向无缝共用。
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                  <FolderOpen
                    size={15}
                    weight="duotone"
                    className="text-[#1B7F5C]"
                  />
                  <span>子目录自动归类</span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-[#52665E]">
                  按一级文件夹自动分组（如 数学二 / 英语一 / 南大生物学），支持秒级检索与格式筛选。
                </p>
              </div>
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                  <Sparkle
                    size={15}
                    weight="duotone"
                    className="text-[#1B7F5C]"
                  />
                  <span>AI 拆解与随堂出题</span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-[#52665E]">
                  点选任意本地讲义即可预览正文，一键 AI 拆解加入知识树排期，或直接生成随堂考卷。
                </p>
              </div>
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                  <CloudArrowUp
                    size={15}
                    weight="duotone"
                    className="text-[#1B7F5C]"
                  />
                  <span>笔记回写本地目录</span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-[#52665E]">
                  将青禾复习笔记与错题整理一键同步至{' '}
                  <code className="font-mono-num text-[11px]">
                    青禾同步笔记/
                  </code>
                  ，方便 Obsidian 联动。
                </p>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => void handleMountLocalFolderClick()}
                disabled={isScanningVault}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[11px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition active:scale-[0.98] qh-focus-ring"
              >
                {isScanningVault ? (
                  <ArrowsClockwise size={17} className="animate-spin" />
                ) : (
                  <FolderPlus size={17} weight="duotone" />
                )}
                <span>
                  {isScanningVault ? '正在扫描目录...' : '挂载电脑学习文件夹'}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Mounted State */
        <>
          {/* Mounted Vault Top Bar */}
          <div className="qh-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                  <FolderOpen size={20} weight="duotone" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#14241E]">
                      本地学习资料库已挂载
                    </span>
                    <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
                      共扫描 {localVaultFiles.length} 份文件
                    </span>
                    {state.localVaultSyncedAt && (
                      <span className="font-mono-num text-[11px] text-[#7C8F87]">
                        最近同步：
                        {new Date(state.localVaultSyncedAt).toLocaleString(
                          'zh-CN',
                          {
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          }
                        )}
                      </span>
                    )}
                  </div>
                  <div
                    className="font-mono-num mt-0.5 truncate text-xs text-[#52665E]"
                    title={state.localVaultPath}
                  >
                    {state.localVaultPath}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void rescanLocalFolder()}
                  disabled={isScanningVault}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] disabled:opacity-60 px-3 py-1.5 text-xs font-medium text-[#14241E] transition active:scale-[0.98]"
                >
                  <ArrowsClockwise
                    size={14}
                    className={isScanningVault ? 'animate-spin' : ''}
                  />
                  <span>刷新扫描</span>
                </button>

                {isElectron && (
                  <button
                    type="button"
                    onClick={() => void openLocalVaultInExplorer()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] px-3 py-1.5 text-xs font-medium text-[#14241E] transition active:scale-[0.98]"
                  >
                    <ArrowSquareOut
                      size={14}
                      weight="duotone"
                      className="text-[#1B7F5C]"
                    />
                    <span>打开文件夹</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleSyncNotesToVault()}
                  disabled={isSyncingVaultNotes}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#B9DEC9] bg-[#E7F4EE] hover:bg-[#D9EFE4] disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-[#15694B] transition active:scale-[0.98]"
                >
                  {isSyncingVaultNotes ? (
                    <ArrowsClockwise size={14} className="animate-spin" />
                  ) : (
                    <CloudArrowUp size={14} weight="duotone" />
                  )}
                  <span>同步笔记到此文件夹</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleMountLocalFolderClick()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] px-3 py-1.5 text-xs font-medium text-[#52665E] hover:text-[#14241E] transition active:scale-[0.98]"
                >
                  <FolderPlus size={14} />
                  <span>更换文件夹</span>
                </button>

                <button
                  type="button"
                  onClick={() => disconnectLocalFolder()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#F3BEBE] bg-[#FCECEC] hover:bg-[#F9DADA] px-3 py-1.5 text-xs font-medium text-[#C43131] transition active:scale-[0.98]"
                >
                  <LinkBreak size={14} />
                  <span>断开挂载</span>
                </button>
              </div>
            </div>

            {vaultSyncNotice && (
              <div className="flex items-center justify-between gap-2 rounded-[9px] border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-2 text-xs text-[#15694B]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle size={14} weight="fill" className="shrink-0" />
                  <span>{vaultSyncNotice}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setVaultSyncNotice(null)}
                  className="text-[#15694B] hover:opacity-75"
                  aria-label="关闭提示"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>

          {/* Main 2-Column Split: File Tree (Left) + Preview & AI Actions (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Search, Filters & Subfolder-Grouped File List */}
            <div className="lg:col-span-5 qh-card p-4 space-y-3">
              {/* Search */}
              <div className="relative">
                <MagnifyingGlass
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7C8F87]"
                />
                <input
                  type="text"
                  value={vaultSearch}
                  onChange={(e) => setVaultSearch(e.target.value)}
                  placeholder="搜索本地讲义文件名或子目录..."
                  className="w-full rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] py-2 pl-9 pr-3 text-xs text-[#14241E] placeholder:text-[#7C8F87] focus:border-[#1B7F5C] focus:bg-white focus:outline-none"
                />
              </div>

              {/* File-type filter pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'pdf', label: 'PDF' },
                    { id: 'docx', label: 'Word' },
                    { id: 'pptx', label: 'PPT' },
                    { id: 'md', label: 'Markdown' },
                    { id: 'txt', label: 'TXT' },
                    { id: 'image', label: '图片' },
                  ] as Array<{ id: LocalVaultExtFilter; label: string }>
                ).map((ft) => {
                  const active = vaultExtFilter === ft.id;
                  return (
                    <button
                      key={ft.id}
                      type="button"
                      onClick={() => setVaultExtFilter(ft.id)}
                      className={`px-2.5 py-1 rounded-full border text-[11.5px] font-medium whitespace-nowrap transition ${
                        active
                          ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                          : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#B9DEC9] hover:text-[#14241E]'
                      }`}
                    >
                      {ft.label}
                    </button>
                  );
                })}
              </div>

              {/* Subfolder group filter pills */}
              {vaultFolderGroups.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[#EFF4F0] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setVaultGroupFilter('all')}
                    className={`px-2 py-0.5 rounded-[7px] border text-[11px] font-medium whitespace-nowrap transition ${
                      vaultGroupFilter === 'all'
                        ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                        : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:text-[#14241E]'
                    }`}
                  >
                    全部目录
                  </button>
                  {vaultFolderGroups.map((group) => (
                    <button
                      key={group}
                      type="button"
                      onClick={() => setVaultGroupFilter(group)}
                      className={`px-2 py-0.5 rounded-[7px] border text-[11px] font-medium whitespace-nowrap transition ${
                        vaultGroupFilter === group
                          ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                          : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:text-[#14241E]'
                      }`}
                    >
                      {group}
                    </button>
                  ))}
                </div>
              )}

              {/* Grouped File List */}
              <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
                {groupedLocalVaultFiles.length === 0 ? (
                  <div className="rounded-[10px] border border-dashed border-[#DCE5DF] bg-[#F7F9F7] p-6 text-center text-xs text-[#7C8F87]">
                    未找到匹配的本地文件，可清空搜索条件或切换筛选类型。
                  </div>
                ) : (
                  groupedLocalVaultFiles.map(([groupName, files]) => (
                    <div key={groupName} className="space-y-1.5">
                      <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[#52665E]">
                        <span className="inline-flex items-center gap-1.5">
                          <FolderOpen
                            size={13}
                            weight="duotone"
                            className="text-[#1B7F5C]"
                          />
                          <span>{groupName}</span>
                        </span>
                        <span className="font-mono-num text-[#7C8F87]">
                          {files.length}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {files.map((file) => {
                          const isSelected = selectedVaultFile?.id === file.id;
                          const isImg = isImageExt(file.ext);
                          return (
                            <button
                              key={file.id}
                              type="button"
                              onClick={() => void handleSelectVaultFile(file)}
                              className={`w-full flex items-center justify-between gap-2.5 rounded-[10px] border px-3 py-2 text-left transition active:scale-[0.99] ${
                                isSelected
                                  ? 'border-[#1B7F5C] bg-[#E7F4EE]'
                                  : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9] hover:bg-[#FAFDFB]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {file.ext === 'pdf' ? (
                                  <FilePdf
                                    size={17}
                                    weight="duotone"
                                    className="shrink-0 text-[#C43131]"
                                  />
                                ) : file.ext === 'docx' ? (
                                  <FileDoc
                                    size={17}
                                    weight="duotone"
                                    className="shrink-0 text-[#1D5F9E]"
                                  />
                                ) : file.ext === 'pptx' ? (
                                  <FilePpt
                                    size={17}
                                    weight="duotone"
                                    className="shrink-0 text-[#B4690E]"
                                  />
                                ) : isImg ? (
                                  <Image
                                    size={17}
                                    weight="duotone"
                                    className="shrink-0 text-[#B4690E]"
                                  />
                                ) : file.ext === 'md' ||
                                  file.ext === 'markdown' ? (
                                  <Article
                                    size={17}
                                    weight="duotone"
                                    className="shrink-0 text-[#1B7F5C]"
                                  />
                                ) : (
                                  <FileText
                                    size={17}
                                    weight="duotone"
                                    className="shrink-0 text-[#52665E]"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-semibold text-[#14241E]">
                                    {file.name}
                                  </div>
                                  <div className="font-mono-num mt-0.5 truncate text-[10.5px] text-[#7C8F87]">
                                    {file.relativePath}
                                  </div>
                                </div>
                              </div>

                              <span className="font-mono-num shrink-0 text-[10.5px] text-[#7C8F87]">
                                {formatFileSize(file.sizeBytes)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right Column: Local File Preview & AI Action Panel */}
            <div className="lg:col-span-7 qh-card p-5 space-y-4">
              {!selectedVaultFile ? (
                <div className="flex flex-col items-center justify-center py-16 text-center space-y-2.5">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] border border-[#DCE5DF] bg-[#F7F9F7] text-[#7C8F87]">
                    <BookOpenText size={24} weight="duotone" />
                  </div>
                  <div className="text-sm font-semibold text-[#14241E]">
                    本地文件预览与 AI 联动面板
                  </div>
                  <p className="max-w-sm text-xs leading-relaxed text-[#52665E]">
                    点击左侧任意 PDF 讲义、Markdown/TXT 笔记或演草纸照片，即可在此预览内容，并一键执行「AI 拆解加入课程与排期」或「基于此讲义立即出随堂考」。
                  </p>
                </div>
              ) : (
                <>
                  {/* Selected File Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCE5DF] pb-3.5">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
                          {selectedVaultFile.folderGroup}
                        </span>
                        <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-0.5 text-[10.5px] font-semibold uppercase text-[#52665E]">
                          .{selectedVaultFile.ext}
                        </span>
                        <span className="font-mono-num text-[11px] text-[#7C8F87]">
                          {formatFileSize(selectedVaultFile.sizeBytes)}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-[#14241E] break-all">
                        {selectedVaultFile.name}
                      </h3>
                      <div className="font-mono-num text-[11px] text-[#7C8F87] break-all">
                        {selectedVaultFile.relativePath}
                      </div>
                    </div>

                    {isElectron && (
                      <button
                        type="button"
                        onClick={() =>
                          void openLocalVaultInExplorer(
                            selectedVaultFile.absolutePath
                          )
                        }
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] hover:bg-[#EFF4F0] px-2.5 py-1.5 text-[11.5px] font-medium text-[#52665E] hover:text-[#14241E] transition"
                      >
                        <ArrowSquareOut size={13} />
                        <span>定位文件</span>
                      </button>
                    )}
                  </div>

                  {/* Two High-Impact AI CTAs */}
                  {!isImageExt(selectedVaultFile.ext) && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void handleImportVaultFileAsCourse(selectedVaultFile)
                        }
                        disabled={
                          vaultImportingFileId === selectedVaultFile.id ||
                          vaultQuizzingFileId === selectedVaultFile.id
                        }
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white transition active:scale-[0.98] qh-focus-ring"
                      >
                        {vaultImportingFileId === selectedVaultFile.id ? (
                          <ArrowsClockwise size={15} className="animate-spin" />
                        ) : (
                          <Sparkle size={15} weight="fill" />
                        )}
                        <span>
                          {vaultImportingFileId === selectedVaultFile.id
                            ? 'AI 正在拆解讲义...'
                            : vaultPreviewContent &&
                                'extractedText' in vaultPreviewContent &&
                                vaultPreviewContent.chapterSections &&
                                vaultPreviewContent.chapterSections.length >
                                  1 &&
                                selectedVaultChapterIds.length > 0 &&
                                selectedVaultChapterIds.length <
                                  vaultPreviewContent.chapterSections.length
                              ? `AI 拆解已选 ${selectedVaultChapterIds.length}/${vaultPreviewContent.chapterSections.length} 章并排期`
                              : 'AI 拆解加入课程与排期'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleStartQuizFromVaultFile(selectedVaultFile)
                        }
                        disabled={
                          vaultQuizzingFileId === selectedVaultFile.id ||
                          vaultImportingFileId === selectedVaultFile.id
                        }
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] hover:bg-[#D9EFE4] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-[#15694B] transition active:scale-[0.98] qh-focus-ring"
                      >
                        {vaultQuizzingFileId === selectedVaultFile.id ? (
                          <ArrowsClockwise size={15} className="animate-spin" />
                        ) : (
                          <Lightning size={15} weight="fill" />
                        )}
                        <span>
                          {vaultQuizzingFileId === selectedVaultFile.id
                            ? '正在生成随堂考卷...'
                            : '基于此讲义立即出随堂考'}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Explicit AI Decomposition Result Banner with Engine Attribution Badge */}
                  {vaultImportResult && (
                    <div className="rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE] p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15694B]">
                          <CheckCircle size={16} weight="fill" />
                          <span>
                            《{vaultImportResult.course.name}》已拆解并加入课程排期
                          </span>
                        </span>
                        <CourseAttributionBadge
                          attribution={vaultImportResult.attribution}
                        />
                      </div>
                      <p className="text-xs leading-relaxed text-[#14241E]">
                        {vaultImportResult.notes}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="font-mono-num flex flex-wrap gap-1.5 text-[11px]">
                          <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-[#15694B]">
                            {vaultImportResult.nodes.length} 个知识点
                          </span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 font-medium text-[#14241E]">
                            {vaultImportResult.questions.length} 道配套题
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCourseTree(vaultImportResult.course.id)
                          }
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] px-3 py-1 text-[11.5px] font-semibold text-white transition"
                        >
                          <span>查看新课程知识树</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Preview Content Body */}
                  {vaultPreviewLoading ? (
                    <div className="flex items-center justify-center gap-2 rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] py-14 text-xs text-[#52665E]">
                      <ArrowsClockwise
                        size={16}
                        className="animate-spin text-[#1B7F5C]"
                      />
                      <span>正在读取并解析本地文件内容...</span>
                    </div>
                  ) : vaultPreviewError ? (
                    <div className="flex items-start gap-2 rounded-[12px] border border-[#F2D6A2] bg-[#FEF6E7] p-4 text-xs text-[#B4690E]">
                      <WarningCircle
                        size={16}
                        weight="fill"
                        className="shrink-0 mt-0.5"
                      />
                      <span>{vaultPreviewError}</span>
                    </div>
                  ) : vaultPreviewContent &&
                    'imageDataUrl' in vaultPreviewContent ? (
                    <div className="space-y-2 rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-4">
                      <div className="text-xs font-medium text-[#52665E]">
                        本地图片预览（可在随堂考主观题中拍照/截图提交给 Gemini 批改）：
                      </div>
                      <img
                        src={vaultPreviewContent.imageDataUrl}
                        alt={vaultPreviewContent.fileName}
                        className="max-h-[420px] w-full rounded-[10px] border border-[#DCE5DF] bg-white object-contain"
                      />
                    </div>
                  ) : vaultPreviewContent &&
                    'extractedText' in vaultPreviewContent ? (
                    <div className="space-y-3">
                      {vaultPreviewContent.isScannedPdf && (
                        <div
                          data-testid="scanned-pdf-callout"
                          className="rounded-[12px] border border-[#F2D6A2] bg-[#FEF6E7] p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start gap-2">
                            <WarningCircle
                              size={17}
                              weight="fill"
                              className="mt-0.5 shrink-0 text-[#B4690E]"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-[#9A5507]">
                                  检测到扫描版 / 图片型 PDF
                                </span>
                                <span className="font-mono-num rounded-full border border-[#F2D6A2] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#B4690E]">
                                  {vaultPreviewContent.pageCount} 页 · 均{' '}
                                  {vaultPreviewContent.avgCharsPerPage ?? 0} 字/页
                                </span>
                              </div>
                              <p className="text-[11.5px] leading-relaxed text-[#9A5507]">
                                {vaultPreviewContent.diagnosticNote}
                              </p>
                            </div>
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="button"
                              data-testid="open-scanned-pdf-modal-btn"
                              disabled={loadingScannedPdfSource}
                              onClick={() =>
                                void handleOpenScannedPdfModal(selectedVaultFile)
                              }
                              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#1B7F5C] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98] disabled:opacity-60"
                            >
                              {loadingScannedPdfSource ? (
                                <ArrowsClockwise
                                  size={14}
                                  className="animate-spin"
                                />
                              ) : (
                                <Scan size={14} weight="duotone" />
                              )}
                              <span>逐页转高清图并送入 AI 识题</span>
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#52665E]">
                        <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5">
                          共 {vaultPreviewContent.pageCount}{' '}
                          {vaultPreviewContent.fileType === 'pptx'
                            ? '页 Slide'
                            : '页'}
                        </span>
                        <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5">
                          {vaultPreviewContent.charCount.toLocaleString()} 字
                        </span>
                        {vaultPreviewContent.fileType === 'docx' && (
                          <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 font-medium text-[#15694B]">
                            Word (.docx) 离线解析
                          </span>
                        )}
                        {vaultPreviewContent.fileType === 'pptx' && (
                          <span className="rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 font-medium text-[#B4690E]">
                            PPT (.pptx) 含 [课件名 · Slide X] 溯源
                          </span>
                        )}
                        {vaultPreviewContent.detectedChapters.length > 0 && (
                          <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 font-medium text-[#15694B]">
                            识别 {vaultPreviewContent.detectedChapters.length}{' '}
                            个章节标题
                          </span>
                        )}
                      </div>

                      {vaultPreviewContent.fileType === 'pptx' &&
                        vaultPreviewContent.slideCitations &&
                        vaultPreviewContent.slideCitations.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {vaultPreviewContent.slideCitations
                              .slice(0, 6)
                              .map((sc) => (
                                <span
                                  key={sc.slideNumber}
                                  className="max-w-[240px] truncate rounded-full border border-[#B9DEC9] bg-[#FAFDFB] px-2.5 py-0.5 text-[10.5px] font-medium text-[#15694B]"
                                  title={`${sc.label} ${sc.title}`}
                                >
                                  {sc.label}
                                  {sc.hasNotes ? ' · 含备注' : ''}
                                </span>
                              ))}
                            {vaultPreviewContent.slideCitations.length > 6 && (
                              <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-0.5 text-[10.5px] text-[#52665E]">
                                +{vaultPreviewContent.slideCitations.length - 6}{' '}
                                页
                              </span>
                            )}
                          </div>
                        )}

                      {vaultPreviewContent.chapterSections &&
                      vaultPreviewContent.chapterSections.length > 1 ? (
                        <ChapterSectionSelectorPanel
                          sections={vaultPreviewContent.chapterSections}
                          selectedIds={selectedVaultChapterIds}
                          onChangeSelectedIds={setSelectedVaultChapterIds}
                          totalCharCount={vaultPreviewContent.charCount}
                        />
                      ) : (
                        vaultPreviewContent.detectedChapters.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {vaultPreviewContent.detectedChapters
                              .slice(0, 6)
                              .map((ch, idx) => (
                                <span
                                  key={idx}
                                  className="rounded-[7px] border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-0.5 text-[11px] text-[#14241E]"
                                >
                                  {ch}
                                </span>
                              ))}
                          </div>
                        )
                      )}

                      <div className="max-h-[420px] overflow-y-auto whitespace-pre-wrap rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-4 text-[13px] leading-[1.8] text-[#14241E]">
                        {vaultPreviewContent.extractedText.trim() ? (
                          <MathText
                            text={
                              vaultPreviewContent.extractedText.length > 6000
                                ? `${vaultPreviewContent.extractedText.slice(0, 6000)}\n\n……（预览已截取前 6,000 字，点击上方 AI 拆解或出题将读取完整讲义）`
                                : vaultPreviewContent.extractedText
                            }
                          />
                        ) : (
                          <span className="text-xs text-[#7C8F87]">
                            当前文档未提取到可选中文本层；请点击上方「逐页转高清图并送入 AI 识题」以高清白底 PNG 方式拆解题目。
                          </span>
                        )}
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </>
      )}

      {scannedPdfModalOpen &&
        selectedVaultFile &&
        vaultPreviewContent &&
        'extractedText' in vaultPreviewContent &&
        vaultPreviewContent.isScannedPdf && (
          <Suspense fallback={null}>
            <LazyScannedPdfPageModal
              open={scannedPdfModalOpen}
              fileName={vaultPreviewContent.fileName}
              pageCount={vaultPreviewContent.pageCount}
              pdfSource={scannedPdfSource}
              avgCharsPerPage={vaultPreviewContent.avgCharsPerPage}
              diagnosticNote={vaultPreviewContent.diagnosticNote}
              onClose={() => setScannedPdfModalOpen(false)}
              onSendToAiIngest={(pngDataUrl, _pageNum, meta) => {
                setScannedPdfModalOpen(false);
                receiveSnipCapture({
                  imageDataUrl: pngDataUrl,
                  width: meta?.width || 1200,
                  height: meta?.height || 1600,
                  capturedAt: new Date().toISOString(),
                  source: 'clipboard_paste',
                  suggestedTarget: 'paper_mistake',
                });
              }}
            />
          </Suspense>
        )}
    </div>
  );
};
