import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookOpenText,
  Check,
  CheckCircle,
  Copy,
  Database,
  DownloadSimple,
  Export,
  FileCode,
  FileCsv,
  FilePdf,
  FileText,
  FolderOpen,
  Lightning,
  ListChecks,
  PencilSimple,
  Play,
  Scissors,
  Sparkle,
  Stack,
  Tag,
  Trash,
  UploadSimple,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { parseUploadedDocument } from '../../services/documentParser';
import {
  SAMPLE_WHOLE_EXAM_PAPER,
  computeWholeExamPaperStats,
  convertParsedPaperItemsToQuestions,
  exportQuestionBankAsJson,
  exportQuestionBankAsMarkdown,
  getSampleQuestionTemplate,
  normalizePromptForDedup,
  parseQuestionBankContent,
  parseWholeExamPaper,
  revalidateParsedPaperItem,
  type ParsedPaperQuestionItem,
  type QuestionBankImportFormat,
  type WholePaperDetectedType,
} from '../../services/questionBankImport';
import { useStudyStore } from '../../store/useStudyStore';
import type { Question, QuestionType } from '../../types';
import { MathText } from '../common/MathText';

export type QuestionBankManagerTab =
  | 'import'
  | 'paper_splitter'
  | 'coverage'
  | 'export';

export interface QuestionBankManagerModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: QuestionBankManagerTab;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: '单选题',
  multi: '多选题',
  short_answer: '简答 / 计算',
  feynman: '证明 / 写作',
};

const PAPER_TYPE_LABELS: Record<WholePaperDetectedType, string> = {
  single: '单选题',
  multi: '多选题',
  fill: '填空题',
  short_answer: '解答 / 简答题',
};

const FORMAT_META: Record<
  QuestionBankImportFormat,
  { label: string; ext: string; mime: string; hint: string }
> = {
  json: {
    label: 'JSON',
    ext: 'json',
    mime: 'application/json;charset=utf-8',
    hint: '支持题目数组 [...] 或 { sourceTag, questions: [...] }，适合 Antigravity / AI 批量生成直导',
  },
  markdown: {
    label: 'Markdown',
    ext: 'md',
    mime: 'text/markdown;charset=utf-8',
    hint: '人类与 AI 均易读易改（## 题目 1 / - 题型 / - 考点 / 题干 / A. B. / 答案 / 解析）',
  },
  csv: {
    label: 'CSV 表格',
    ext: 'csv',
    mime: 'text/csv;charset=utf-8',
    hint: 'RFC-4180 标准逗号分隔表（Excel / WPS 导出 UTF-8 CSV，支持引号内含逗号与换行）',
  },
};

const QUICK_SOURCE_TAG_PRESETS = [
  '2025数二真题',
  '880题强化',
  '南大852真题',
  '英语一真题精析',
];

function triggerTextDownload(
  content: string,
  fileName: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function formatAnswerBrief(answer: string | string[]): string {
  return Array.isArray(answer) ? answer.join('、') : answer;
}

export function QuestionBankManagerModal({
  open,
  onClose,
  initialTab = 'import',
}: QuestionBankManagerModalProps) {
  const {
    state,
    importQuestionsBatch,
    startSourceTagQuiz,
    startCustomPaperQuiz,
  } = useStudyStore();

  const [activeTab, setActiveTab] = useState<QuestionBankManagerTab>(initialTab);
  const [format, setFormat] = useState<QuestionBankImportFormat>('json');
  const [rawInput, setRawInput] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    () => state.courses[0]?.id || 'course-math2'
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    () => state.nodes[0]?.id || 'node-m2-1'
  );
  const [sourceTagInput, setSourceTagInput] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [fileLoadError, setFileLoadError] = useState<string | null>(null);
  const [lastImportSummary, setLastImportSummary] = useState<{
    added: number;
    skipped: number;
    sourceTag?: string;
  } | null>(null);

  // Tab 4: Whole-Paper Exam Splitter state
  const [paperRawInput, setPaperRawInput] = useState('');
  const [paperTitleOverride, setPaperTitleOverride] = useState('');
  const [paperFileFallbackTitle, setPaperFileFallbackTitle] = useState<string | undefined>(
    undefined
  );
  const [paperCourseId, setPaperCourseId] = useState<string>(
    () => state.courses[0]?.id || 'course-math2'
  );
  const [paperNodeId, setPaperNodeId] = useState<string>(
    () => state.nodes[0]?.id || 'node-m2-1'
  );
  const [paperEdits, setPaperEdits] = useState<
    Record<string, Partial<ParsedPaperQuestionItem>>
  >({});
  const [removedPaperUids, setRemovedPaperUids] = useState<Set<string>>(
    () => new Set()
  );
  const [editingPaperUid, setEditingPaperUid] = useState<string | null>(null);
  const [paperAnswerDrafts, setPaperAnswerDrafts] = useState<
    Record<string, string>
  >({});
  const [isDraggingPaperFile, setIsDraggingPaperFile] = useState(false);
  const [isParsingPaperFile, setIsParsingPaperFile] = useState(false);
  const [paperFileError, setPaperFileError] = useState<string | null>(null);
  const [paperFileMeta, setPaperFileMeta] = useState<{
    fileName: string;
    pageCount: number;
    charCount: number;
  } | null>(null);
  const [paperImportBanner, setPaperImportBanner] = useState<{
    added: number;
    skipped: number;
    title: string;
  } | null>(null);

  // Tab 3: Export & AI Prompt Builder state
  const [exportScope, setExportScope] = useState<string>('all');
  const [promptCourseId, setPromptCourseId] = useState<string>(
    () =>
      state.courses.find((c) => c.id === 'course-nju-bio')?.id ||
      state.courses[0]?.id ||
      'course-math2'
  );
  const [promptCount, setPromptCount] = useState<number>(20);
  const [promptTopicTag, setPromptTopicTag] = useState<string>('南大生物化学真题精选');
  const [copiedKey, setCopiedKey] = useState<'prompt' | 'export_json' | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const paperFileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync tab on open
  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setFileLoadError(null);
      setPaperFileError(null);
    }
  }, [open, initialTab]);

  // Keep selected course/node valid
  const nodesForSelectedCourse = useMemo(
    () => state.nodes.filter((n) => n.courseId === selectedCourseId),
    [state.nodes, selectedCourseId]
  );

  useEffect(() => {
    if (
      nodesForSelectedCourse.length > 0 &&
      !nodesForSelectedCourse.some((n) => n.id === selectedNodeId)
    ) {
      setSelectedNodeId(nodesForSelectedCourse[0].id);
    }
  }, [nodesForSelectedCourse, selectedNodeId]);

  const nodesForPaperCourse = useMemo(
    () => state.nodes.filter((n) => n.courseId === paperCourseId),
    [state.nodes, paperCourseId]
  );

  useEffect(() => {
    if (
      nodesForPaperCourse.length > 0 &&
      !nodesForPaperCourse.some((n) => n.id === paperNodeId)
    ) {
      setPaperNodeId(nodesForPaperCourse[0].id);
    }
  }, [nodesForPaperCourse, paperNodeId]);

  // Escape key close + toast shift event
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(
      new CustomEvent('qh:drawer-state', { detail: { open: true } })
    );
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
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

  const validCourseIds = useMemo(
    () => new Set(state.courses.map((c) => c.id)),
    [state.courses]
  );

  const validNodeIds = useMemo(
    () => new Set(state.nodes.map((n) => n.id)),
    [state.nodes]
  );

  const nodeToCourseMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const node of state.nodes) {
      map.set(node.id, node.courseId);
    }
    return map;
  }, [state.nodes]);

  const courseNameMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c.shortName || c.name])),
    [state.courses]
  );

  const nodeTitleMap = useMemo(
    () => new Map(state.nodes.map((n) => [n.id, n.title])),
    [state.nodes]
  );

  // Live validation preview (with live KaTeX check & dedup)
  const preview = useMemo(
    () =>
      parseQuestionBankContent(rawInput, format, {
        defaultCourseId: selectedCourseId,
        defaultNodeId: selectedNodeId,
        defaultSourceTag: sourceTagInput.trim() || undefined,
        existingQuestions: state.questions,
        validCourseIds,
        validNodeIds,
        nodeToCourseMap,
      }),
    [
      rawInput,
      format,
      selectedCourseId,
      selectedNodeId,
      sourceTagInput,
      state.questions,
      validCourseIds,
      validNodeIds,
      nodeToCourseMap,
    ]
  );

  const handleLoadSample = useCallback(
    (targetFormat: QuestionBankImportFormat = format) => {
      setFormat(targetFormat);
      setRawInput(getSampleQuestionTemplate(targetFormat));
      setFileLoadError(null);
      setLastImportSummary(null);
    },
    [format]
  );

  const handleDownloadSample = useCallback(() => {
    const meta = FORMAT_META[format];
    triggerTextDownload(
      getSampleQuestionTemplate(format),
      `qinghe-question-template.${meta.ext}`,
      meta.mime
    );
  }, [format]);

  const handleReadFile = useCallback((file: File) => {
    const lower = file.name.toLowerCase();
    let detected: QuestionBankImportFormat | null = null;
    if (lower.endsWith('.json')) detected = 'json';
    else if (lower.endsWith('.md') || lower.endsWith('.markdown'))
      detected = 'markdown';
    else if (lower.endsWith('.csv')) detected = 'csv';

    if (file.size > 4 * 1024 * 1024) {
      setFileLoadError('单个题库文件请控制在 4 MB 以内，以便实时校验公式。');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (detected) setFormat(detected);
        setRawInput(reader.result);
        setFileLoadError(null);
        setLastImportSummary(null);
      }
    };
    reader.onerror = () => {
      setFileLoadError('读取本地文件失败，请确认文件为 UTF-8 文本编码后重试。');
    };
    reader.readAsText(file, 'utf-8');
  }, []);

  const handleConfirmImport = useCallback(() => {
    if (preview.validQuestions.length === 0) return;
    const explicitTag = sourceTagInput.trim() || undefined;
    const result = importQuestionsBatch(preview.validQuestions, explicitTag);
    const primaryTag =
      explicitTag || preview.validQuestions[0]?.sourceTag || undefined;

    setLastImportSummary({
      added: result.added,
      skipped: result.skipped + preview.skippedDuplicates,
      sourceTag: primaryTag,
    });
    if (result.added > 0) {
      setRawInput('');
    }
  }, [importQuestionsBatch, preview, sourceTagInput]);

  // Tab 4: Whole-Paper Exam Splitter live parsing, inline editing & PDF extraction
  const existingPromptsSet = useMemo(
    () => new Set(state.questions.map((q) => normalizePromptForDedup(q.prompt))),
    [state.questions]
  );

  const parsedPaper = useMemo(
    () =>
      parseWholeExamPaper(paperRawInput, {
        defaultCourseId: paperCourseId,
        defaultNodeId: paperNodeId,
        defaultSourceTag: paperTitleOverride.trim() || undefined,
        defaultTitle: paperTitleOverride.trim() || paperFileFallbackTitle,
        existingQuestions: state.questions,
        validCourseIds,
        validNodeIds,
        nodeToCourseMap,
      }),
    [
      paperRawInput,
      paperCourseId,
      paperNodeId,
      paperTitleOverride,
      paperFileFallbackTitle,
      state.questions,
      validCourseIds,
      validNodeIds,
      nodeToCourseMap,
    ]
  );

  const workingPaperItems = useMemo(() => {
    return parsedPaper.items
      .filter((item) => !removedPaperUids.has(item.uid))
      .map((item) => {
        const patch = paperEdits[item.uid];
        if (!patch) return item;
        return revalidateParsedPaperItem({ ...item, ...patch }, existingPromptsSet);
      });
  }, [parsedPaper.items, removedPaperUids, paperEdits, existingPromptsSet]);

  const workingPaperStats = useMemo(
    () => computeWholeExamPaperStats(workingPaperItems),
    [workingPaperItems]
  );

  const effectivePaperTitle = useMemo(
    () =>
      paperTitleOverride.trim() ||
      parsedPaper.paperTitle ||
      paperFileFallbackTitle ||
      '自定义考研真题套卷',
    [paperTitleOverride, parsedPaper.paperTitle, paperFileFallbackTitle]
  );

  const readyPaperQuestions = useMemo(() => {
    if (workingPaperItems.length === 0 || workingPaperStats.katexErrorCount > 0) {
      return [];
    }
    return convertParsedPaperItemsToQuestions(workingPaperItems, {
      sourceTag: effectivePaperTitle,
      defaultCourseId: paperCourseId,
      defaultNodeId: paperNodeId,
    });
  }, [
    workingPaperItems,
    workingPaperStats.katexErrorCount,
    effectivePaperTitle,
    paperCourseId,
    paperNodeId,
  ]);

  const handleLoadSamplePaper = useCallback(() => {
    setPaperRawInput(SAMPLE_WHOLE_EXAM_PAPER);
    setPaperTitleOverride('');
    setPaperFileFallbackTitle(undefined);
    setPaperEdits({});
    setRemovedPaperUids(new Set());
    setEditingPaperUid(null);
    setPaperAnswerDrafts({});
    setPaperFileError(null);
    setPaperFileMeta(null);
    setPaperImportBanner(null);
  }, []);

  const handleClearPaper = useCallback(() => {
    setPaperRawInput('');
    setPaperTitleOverride('');
    setPaperFileFallbackTitle(undefined);
    setPaperEdits({});
    setRemovedPaperUids(new Set());
    setEditingPaperUid(null);
    setPaperAnswerDrafts({});
    setPaperFileError(null);
    setPaperFileMeta(null);
    setPaperImportBanner(null);
  }, []);

  const handleReadPaperFile = useCallback(async (file: File) => {
    const lower = file.name.toLowerCase();
    const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
    const isText =
      lower.endsWith('.txt') ||
      lower.endsWith('.md') ||
      lower.endsWith('.markdown') ||
      file.type === 'text/plain' ||
      file.type === 'text/markdown';

    if (!isPdf && !isText) {
      setPaperFileError('暂仅支持 .pdf、.txt、.md / .markdown 格式的整套真题试卷。');
      return;
    }

    const maxBytes = isPdf ? 25 * 1024 * 1024 : 4 * 1024 * 1024;
    if (file.size > maxBytes) {
      setPaperFileError(
        isPdf
          ? 'PDF 试卷请控制在 25 MB 以内，以便本地快速抽取文本。'
          : '文本试卷请控制在 4 MB 以内。'
      );
      return;
    }

    setIsParsingPaperFile(true);
    setPaperFileError(null);
    setPaperImportBanner(null);
    try {
      const parsedDoc = await parseUploadedDocument(file);
      if (!parsedDoc.extractedText.trim()) {
        setPaperFileError(
          '未能从该文件中提取到可读文字（若是纯图片扫描版 PDF，建议先 OCR 复制文字后再粘贴到此处拆卷）。'
        );
        return;
      }
      const cleanBaseTitle = file.name
        .replace(/\.(pdf|txt|md|markdown)$/i, '')
        .trim();
      setPaperRawInput(parsedDoc.extractedText);
      setPaperFileFallbackTitle(cleanBaseTitle || undefined);
      setPaperEdits({});
      setRemovedPaperUids(new Set());
      setEditingPaperUid(null);
      setPaperAnswerDrafts({});
      setPaperFileMeta({
        fileName: parsedDoc.fileName,
        pageCount: parsedDoc.pageCount,
        charCount: parsedDoc.charCount,
      });
    } catch (err) {
      setPaperFileError(
        err instanceof Error
          ? err.message
          : '本地解析试卷文件失败，请确认文件未损坏且未加密。'
      );
    } finally {
      setIsParsingPaperFile(false);
    }
  }, []);

  const handlePatchPaperItem = useCallback(
    (uid: string, patch: Partial<ParsedPaperQuestionItem>) => {
      setPaperEdits((prev) => ({
        ...prev,
        [uid]: {
          ...(prev[uid] || {}),
          ...patch,
        },
      }));
    },
    []
  );

  const handleRemovePaperItem = useCallback((uid: string) => {
    setRemovedPaperUids((prev) => {
      const next = new Set(prev);
      next.add(uid);
      return next;
    });
    setEditingPaperUid((prev) => (prev === uid ? null : prev));
  }, []);

  const handleRemoveDuplicatePaperItems = useCallback(() => {
    setRemovedPaperUids((prev) => {
      const next = new Set(prev);
      for (const item of workingPaperItems) {
        if (item.isDuplicate) next.add(item.uid);
      }
      return next;
    });
  }, [workingPaperItems]);

  const handlePaperImportOnly = useCallback(() => {
    if (readyPaperQuestions.length === 0) return;
    const result = importQuestionsBatch(readyPaperQuestions, effectivePaperTitle);
    setPaperImportBanner({
      added: result.added,
      skipped: result.skipped,
      title: effectivePaperTitle,
    });
  }, [readyPaperQuestions, importQuestionsBatch, effectivePaperTitle]);

  const handlePaperImportAndStartExam = useCallback(() => {
    if (readyPaperQuestions.length === 0) return;
    const primaryCourseId = readyPaperQuestions[0]?.courseId || paperCourseId;
    const res = startCustomPaperQuiz({
      title: effectivePaperTitle,
      courseId: primaryCourseId,
      questions: readyPaperQuestions,
      sourceTag: effectivePaperTitle,
    });
    if (res.launched) {
      onClose();
    }
  }, [
    readyPaperQuestions,
    paperCourseId,
    startCustomPaperQuiz,
    effectivePaperTitle,
    onClose,
  ]);

  // Tab 2: Coverage & SourceTag Packs
  const courseCoverage = useMemo(() => {
    return state.courses.map((course) => {
      const courseNodes = state.nodes.filter((n) => n.courseId === course.id);
      const courseQuestions = state.questions.filter(
        (q) => q.courseId === course.id
      );
      const coveredNodeIds = new Set(courseQuestions.map((q) => q.nodeId));
      const singleCount = courseQuestions.filter((q) => q.type === 'single').length;
      const multiCount = courseQuestions.filter((q) => q.type === 'multi').length;
      const subjectiveCount = courseQuestions.filter(
        (q) => q.type === 'short_answer' || q.type === 'feynman'
      ).length;
      const userAddedCount = courseQuestions.filter((q) => q.addedByUser).length;

      return {
        course,
        total: courseQuestions.length,
        singleCount,
        multiCount,
        subjectiveCount,
        userAddedCount,
        coveredNodes: coveredNodeIds.size,
        totalNodes: courseNodes.length,
      };
    });
  }, [state.courses, state.nodes, state.questions]);

  const { sourceTagPacks, untaggedBaseCount } = useMemo(() => {
    const map = new Map<
      string,
      {
        tag: string;
        count: number;
        userAddedCount: number;
        courseIds: Set<string>;
        yearTag?: string;
      }
    >();
    let untagged = 0;

    for (const q of state.questions) {
      const tag = q.sourceTag?.trim();
      if (!tag) {
        untagged += 1;
        continue;
      }
      const existing = map.get(tag);
      if (existing) {
        existing.count += 1;
        if (q.addedByUser) existing.userAddedCount += 1;
        existing.courseIds.add(q.courseId);
        if (!existing.yearTag && q.yearTag) existing.yearTag = q.yearTag;
      } else {
        map.set(tag, {
          tag,
          count: 1,
          userAddedCount: q.addedByUser ? 1 : 0,
          courseIds: new Set([q.courseId]),
          yearTag: q.yearTag,
        });
      }
    }

    const packs = Array.from(map.values()).sort((a, b) => {
      const aUser = a.userAddedCount > 0 ? 1 : 0;
      const bUser = b.userAddedCount > 0 ? 1 : 0;
      if (aUser !== bUser) return bUser - aUser;
      if (b.count !== a.count) return b.count - a.count;
      return a.tag.localeCompare(b.tag, 'zh-Hans-CN');
    });

    return { sourceTagPacks: packs, untaggedBaseCount: untagged };
  }, [state.questions]);

  const userAddedTotal = useMemo(
    () => state.questions.filter((q) => q.addedByUser).length,
    [state.questions]
  );

  // Tab 3: Filtered export questions
  const exportQuestions = useMemo<Question[]>(() => {
    if (exportScope === 'all') return state.questions;
    if (exportScope === 'user_only') {
      return state.questions.filter((q) => q.addedByUser);
    }
    return state.questions.filter((q) => q.courseId === exportScope);
  }, [exportScope, state.questions]);

  const exportScopeLabel = useMemo(() => {
    if (exportScope === 'all') return '全部题库';
    if (exportScope === 'user_only') return '自主导入题库';
    return courseNameMap.get(exportScope) || exportScope;
  }, [exportScope, courseNameMap]);

  const handleExportJson = useCallback(() => {
    if (exportQuestions.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    const json = exportQuestionBankAsJson(exportQuestions, exportScopeLabel);
    triggerTextDownload(
      json,
      `qinghe-questions-${exportScope}-${stamp}.json`,
      'application/json;charset=utf-8'
    );
  }, [exportQuestions, exportScope, exportScopeLabel]);

  const handleExportMarkdown = useCallback(() => {
    if (exportQuestions.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    const md = exportQuestionBankAsMarkdown(exportQuestions, state.courses);
    triggerTextDownload(
      md,
      `qinghe-questions-${exportScope}-${stamp}.md`,
      'text/markdown;charset=utf-8'
    );
  }, [exportQuestions, exportScope, state.courses]);

  const copyWithFeedback = useCallback(
    async (text: string, key: 'prompt' | 'export_json') => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 2000);
      } catch {
        // Fallback for restricted clipboard environments
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 2000);
      }
    },
    []
  );

  // Ready-to-copy Antigravity / AI prompt snippet
  const aiPromptSnippet = useMemo(() => {
    const course =
      state.courses.find((c) => c.id === promptCourseId) || state.courses[0];
    const nodes = state.nodes.filter((n) => n.courseId === course?.id);
    const nodeListText = nodes
      .map((n) => `  - ${n.id}: ${n.title}`)
      .join('\n');
    const tag = promptTopicTag.trim() || `${course?.shortName || '考研'}真题补强`;

    return [
      `请按「青禾学律 QingHe StudyOS」标准 JSON 题库格式，为我整理 ${promptCount} 道高质量的「${tag}」（归属科目：${course?.name || '考研科目'}，courseId="${course?.id || 'course-math2'}"），要求直接输出纯 JSON 代码块，方便我一键复制导入。`,
      '',
      '【严格校验规则】',
      '1. 题型 type 仅限 "single"（单选）、"multi"（多选）、"short_answer"（简答/计算）、"feynman"（证明/写作）。',
      '2. 单选/多选必须提供以 "A. " / "B. " / "C. " / "D. " 开头的 options 数组；单选 correctAnswer 为单个大写字母（如 "B"），多选为数组（如 ["A", "C"]）。',
      '3. 所有数学/生化公式必须用标准 KaTeX 语法包裹在 $...$ 内（JSON 字符串内反斜杠需双写，如 "\\\\frac{1}{2}"），严禁使用 Markdown 粗体符号 **。',
      '4. 每道题必须附带清晰准确的分步解析 explanation，并从下方考点列表中选择最匹配的 nodeId：',
      nodeListText,
      '',
      '【输出 JSON 结构示例】',
      '{',
      `  "sourceTag": "${tag}",`,
      '  "questions": [',
      '    {',
      '      "type": "single",',
      `      "courseId": "${course?.id || 'course-math2'}",`,
      `      "nodeId": "${nodes[0]?.id || 'node-m2-1'}",`,
      `      "sourceTag": "${tag}",`,
      '      "difficulty": 3,',
      '      "prompt": "在此填写题干（行内公式用 $...$）",',
      '      "options": ["A. 选项一", "B. 选项二", "C. 选项三", "D. 选项四"],',
      '      "correctAnswer": "B",',
      '      "explanation": "在此填写完整解析（禁用 ** 符号）"',
      '    }',
      '  ]',
      '}',
    ].join('\n');
  }, [promptCount, promptCourseId, promptTopicTag, state.courses, state.nodes]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14241E]/50 p-2.5 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="题库管理与批量补题"
      onKeyDown={(e) => {
        if (e.key === 'Escape') return;
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') return;
        const target = e.target;
        if (
          target instanceof HTMLElement &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          e.stopPropagation();
          e.nativeEvent.stopPropagation();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border)] bg-[var(--qh-surface)] qh-float-shadow">
        {/* Modal Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 sm:gap-4 border-b border-[var(--qh-border)] bg-[var(--qh-canvas)] px-4 sm:px-6 py-3.5 sm:py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Database
                size={19}
                weight="duotone"
                className="shrink-0 text-[var(--qh-accent)]"
              />
              <h2 className="text-[16px] font-semibold text-[var(--qh-ink)]">
                题库管理与批量补题
              </h2>
              <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                当前总题量 {state.questions.length} 题
              </span>
              {userAddedTotal > 0 && (
                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                  含自主导入 {userAddedTotal} 题
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--qh-ink-secondary)]">
              支持 JSON / Markdown / CSV 批量补题、整套真题 PDF/文本智能拆卷一键组套开考、实时 KaTeX 防错去重与 AI 补题模板。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭题库管理弹窗"
            className="rounded-[8px] p-1.5 text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
          >
            <X size={18} />
          </button>
        </div>

        {/* 4 Crisp Navigation Tabs */}
        <div className="shrink-0 flex flex-wrap items-center gap-1.5 sm:gap-2 border-b border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 sm:px-6 py-2.5">
          {[
            {
              id: 'import' as const,
              label: '批量导入补题',
              icon: <UploadSimple size={15} weight="duotone" />,
            },
            {
              id: 'paper_splitter' as const,
              label: '整套真题智能拆卷',
              icon: <Scissors size={15} weight="duotone" />,
            },
            {
              id: 'coverage' as const,
              label: `题库覆盖与套卷开练 (${sourceTagPacks.length})`,
              icon: <Stack size={15} weight="duotone" />,
            },
            {
              id: 'export' as const,
              label: '导出与 AI 补题指南',
              icon: <Export size={15} weight="duotone" />,
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">
          {/* ============================================================== */}
          {/* TAB 1: Batch Question Import (JSON / Markdown / CSV)           */}
          {/* ============================================================== */}
          {activeTab === 'import' && (
            <div className="space-y-4">
              {/* Post-Import Confirmation Banner */}
              {lastImportSummary && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-4 py-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle
                      size={18}
                      weight="fill"
                      className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
                    />
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[var(--qh-accent-ink)]">
                        导入完成：新增{' '}
                        <span className="font-mono-num">{lastImportSummary.added}</span>{' '}
                        道题目入库
                        {lastImportSummary.skipped > 0
                          ? `（自动跳过 ${lastImportSummary.skipped} 道重复题）`
                          : ''}
                      </p>
                      <p className="text-[11px] text-[var(--qh-ink-secondary)]">
                        {lastImportSummary.sourceTag
                          ? `已归入套卷标签「${lastImportSummary.sourceTag}」，可直接一键专项开练或在「题库覆盖与套卷开练」随时调用。`
                          : '题目已写入本地存档，立即可在随堂练习、周测与套卷专练中使用。'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {lastImportSummary.sourceTag && (
                      <button
                        type="button"
                        onClick={() => {
                          startSourceTagQuiz(
                            lastImportSummary.sourceTag!,
                            `套卷专练 · ${lastImportSummary.sourceTag}`
                          );
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                      >
                        <Play size={13} weight="fill" />
                        <span>按此套卷立即开练</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('coverage')}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-surface-subtle)]"
                    >
                      <span>查看套卷列表</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              )}

              {/* Format Switcher + Quick Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'json', icon: <FileCode size={14} weight="duotone" /> },
                      { id: 'markdown', icon: <FileText size={14} weight="duotone" /> },
                      { id: 'csv', icon: <FileCsv size={14} weight="duotone" /> },
                    ] as const
                  ).map((item) => {
                    const active = format === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setFormat(item.id);
                          setFileLoadError(null);
                        }}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:bg-[var(--qh-surface-subtle)]'
                        }`}
                      >
                        {item.icon}
                        <span>{FORMAT_META[item.id].label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.md,.markdown,.csv,.txt"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleReadFile(file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => handleLoadSample(format)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:brightness-95"
                  >
                    <Sparkle size={13} weight="fill" />
                    <span>载入 {FORMAT_META[format].label} 示例模板</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSample}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink)] transition hover:bg-[var(--qh-surface-subtle)]"
                  >
                    <DownloadSimple size={13} weight="duotone" />
                    <span>下载模板</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink)] transition hover:bg-[var(--qh-surface-subtle)]"
                  >
                    <FolderOpen size={13} weight="duotone" />
                    <span>选择文件</span>
                  </button>
                  {rawInput.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawInput('');
                        setFileLoadError(null);
                      }}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-danger)]"
                    >
                      <Trash size={13} />
                      <span>清空</span>
                    </button>
                  )}
                </div>
              </div>

              <p className="text-[11.5px] text-[var(--qh-ink-muted)]">
                {FORMAT_META[format].hint}
              </p>

              {/* Default Target Course / Node / Optional SourceTag */}
              <div className="grid grid-cols-1 gap-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-3.5 md:grid-cols-3">
                <div className="space-y-1">
                  <label
                    htmlFor="qb-default-course"
                    className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                  >
                    默认归属科目（题内未指定时生效）
                  </label>
                  <select
                    id="qb-default-course"
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="qh-focus-ring w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)]"
                  >
                    {state.courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.shortName || course.name} ({course.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="qb-default-node"
                    className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                  >
                    默认归属考点（题内未指定时生效）
                  </label>
                  <select
                    id="qb-default-node"
                    value={selectedNodeId}
                    onChange={(e) => setSelectedNodeId(e.target.value)}
                    className="qh-focus-ring w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)]"
                  >
                    {nodesForSelectedCourse.map((node) => (
                      <option key={node.id} value={node.id}>
                        {node.title} ({node.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="qb-source-tag"
                    className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                  >
                    套卷 / 来源标签（可选，填写后统一归入该套卷）
                  </label>
                  <input
                    id="qb-source-tag"
                    type="text"
                    value={sourceTagInput}
                    onChange={(e) => setSourceTagInput(e.target.value)}
                    placeholder="如：2025数二真题 / 880题强化"
                    className="qh-focus-ring w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)]"
                  />
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {QUICK_SOURCE_TAG_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSourceTagInput(preset)}
                        className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10px] text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dropzone + Paste Textarea */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleReadFile(file);
                }}
                className={`rounded-[12px] border transition ${
                  isDraggingFile
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)]'
                }`}
              >
                <textarea
                  aria-label="粘贴或拖入题库导入内容"
                  rows={8}
                  value={rawInput}
                  onChange={(e) => {
                    setRawInput(e.target.value);
                    setFileLoadError(null);
                  }}
                  placeholder={
                    format === 'json'
                      ? '直接粘贴 JSON 题库数组 / { "sourceTag": "2025数二真题", "questions": [...] }，或将 .json 文件拖放到此处，也可以点击上方「载入 JSON 示例模板」快速体验...'
                      : format === 'markdown'
                        ? '直接粘贴 Markdown 题目（## 题目 1 / - 题型: single / - 考点: node-m2-1 / 题干: ... / A. ... / 答案: B / 解析: ...），或将 .md 文件拖放到此处...'
                        : '粘贴含表头的 CSV 内容（type,courseId,nodeId,sourceTag,prompt,optionA,optionB,optionC,optionD,correctAnswer,explanation），或拖入 .csv 文件...'
                  }
                  className="qh-focus-ring block w-full resize-y rounded-[12px] bg-transparent p-3.5 font-mono text-xs leading-relaxed text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)]"
                />
              </div>

              {fileLoadError && (
                <div className="flex items-center gap-2 rounded-[10px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--qh-danger)]">
                  <WarningCircle size={15} weight="fill" className="shrink-0" />
                  <span>{fileLoadError}</span>
                </div>
              )}

              {/* Live Validation Preview */}
              {rawInput.trim().length > 0 && (
                <div className="space-y-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                        <ListChecks
                          size={15}
                          weight="duotone"
                          className="text-[var(--qh-accent)]"
                        />
                        <span>实时校验与 KaTeX 公式预检</span>
                      </span>
                      <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                        通过校验 {preview.validQuestions.length} 题
                      </span>
                      <span
                        className={`font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          preview.skippedDuplicates > 0
                            ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)]'
                        }`}
                      >
                        自动去重 {preview.skippedDuplicates} 题
                      </span>
                      <span
                        className={`font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          preview.errors.length > 0
                            ? 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)]'
                        }`}
                      >
                        格式/公式报错 {preview.errors.length} 条
                      </span>
                    </div>
                    <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                      共识别 {preview.totalParsed} 条候选记录
                    </span>
                  </div>

                  {/* Validation Errors List */}
                  {preview.errors.length > 0 && (
                    <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-[10px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] p-3">
                      <p className="text-[11px] font-semibold text-[var(--qh-danger)]">
                        以下条目未通过严格校验（已自动拦截，修复后即可导入）：
                      </p>
                      {preview.errors.map((err, idx) => (
                        <div
                          key={`${err.index}-${idx}`}
                          className="rounded-[8px] border border-[var(--qh-danger-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11.5px]"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--qh-danger)]">
                            <span className="font-mono-num">
                              {err.index === 0 ? '格式错误' : `第 ${err.index} 题`}
                            </span>
                            <span className="text-[var(--qh-ink-muted)]">·</span>
                            <span className="truncate text-[var(--qh-ink)]">
                              {err.promptPreview}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[var(--qh-ink-secondary)]">
                            {err.reason}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* KaTeX Live Preview of First 3 Valid Questions */}
                  {preview.validQuestions.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
                        KaTeX 渲染预览（展示前{' '}
                        <span className="font-mono-num">
                          {Math.min(3, preview.validQuestions.length)}
                        </span>{' '}
                        题，公式已通过严格语法检查）：
                      </p>
                      <div className="space-y-2.5">
                        {preview.validQuestions.slice(0, 3).map((q, idx) => (
                          <div
                            key={q.id}
                            className="space-y-2 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
                                  #{idx + 1} · {QUESTION_TYPE_LABELS[q.type]}
                                </span>
                                <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                                  {courseNameMap.get(q.courseId) || q.courseId} ·{' '}
                                  {nodeTitleMap.get(q.nodeId) || q.nodeId}
                                </span>
                                {(sourceTagInput.trim() || q.sourceTag) && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] text-[var(--qh-ink-muted)]">
                                    <Tag size={10} />
                                    {sourceTagInput.trim() || q.sourceTag}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono-num text-[10.5px] text-[var(--qh-ink-muted)]">
                                难度 {q.difficulty}/5
                              </span>
                            </div>

                            <div className="text-xs leading-relaxed text-[var(--qh-ink)]">
                              <MathText text={q.prompt} />
                            </div>

                            {q.options && q.options.length > 0 && (
                              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                {q.options.map((opt, optIdx) => (
                                  <div
                                    key={optIdx}
                                    className="rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11.5px] text-[var(--qh-ink)]"
                                  >
                                    <MathText text={opt} />
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-[var(--qh-border)] pt-2 text-[11.5px]">
                              <span className="font-semibold text-[var(--qh-accent-ink)]">
                                参考答案：
                                <MathText text={formatAnswerBrief(q.correctAnswer)} />
                              </span>
                              <span className="text-[var(--qh-ink-secondary)]">
                                解析：
                                <MathText text={q.explanation} />
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: Whole-Paper Exam Splitter (PDF / Text -> Instant Exam)  */}
          {/* ============================================================== */}
          {activeTab === 'paper_splitter' && (
            <div className="space-y-4">
              {/* Post-Import Confirmation Banner (Import-Only flow) */}
              {paperImportBanner && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-4 py-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle
                      size={18}
                      weight="fill"
                      className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
                    />
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[var(--qh-accent-ink)]">
                        套卷已入库：新增{' '}
                        <span className="font-mono-num">{paperImportBanner.added}</span>{' '}
                        题
                        {paperImportBanner.skipped > 0
                          ? `（自动跳过 ${paperImportBanner.skipped} 道库内重复题）`
                          : ''}
                      </p>
                      <p className="text-[11px] text-[var(--qh-ink-secondary)]">
                        已归入套卷标签「{paperImportBanner.title}」，可直接点击右侧立刻开考，或在「题库覆盖与套卷开练」随时复刷。
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        startSourceTagQuiz(
                          paperImportBanner.title,
                          `套卷专练 · ${paperImportBanner.title}`
                        );
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                    >
                      <Play size={13} weight="fill" />
                      <span>立即按此套卷开考</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Top Controls: Sample + Local PDF/TXT/MD Upload + Clear */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-0.5">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--qh-ink)]">
                    <Scissors
                      size={16}
                      weight="duotone"
                      className="shrink-0 text-[var(--qh-accent)]"
                    />
                    <span>整套考研真题 PDF / 文本智能拆卷</span>
                  </h3>
                  <p className="text-[11.5px] text-[var(--qh-ink-secondary)]">
                    自动识别大题分节、题号、换行或同行选项、行内与卷尾集中答案解析，逐题微调后可一键直达考场作答。
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={paperFileInputRef}
                    type="file"
                    accept=".pdf,.txt,.md,.markdown"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleReadPaperFile(file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={handleLoadSamplePaper}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:brightness-95"
                  >
                    <Sparkle size={13} weight="fill" />
                    <span>填入示例整卷</span>
                  </button>
                  <button
                    type="button"
                    disabled={isParsingPaperFile}
                    onClick={() => paperFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink)] transition hover:bg-[var(--qh-surface-subtle)] disabled:cursor-wait disabled:opacity-60"
                  >
                    <FilePdf size={14} weight="duotone" className="text-[var(--qh-accent)]" />
                    <span>
                      {isParsingPaperFile
                        ? '正在解析本地 PDF...'
                        : '上传 PDF / TXT / MD'}
                    </span>
                  </button>
                  {paperRawInput.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearPaper}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-danger)]"
                    >
                      <Trash size={13} />
                      <span>清空</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Paper Metadata Row: Paper Title + Default Course + Default Node */}
              <div className="grid grid-cols-1 gap-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-3.5 md:grid-cols-3">
                <div className="space-y-1">
                  <label
                    htmlFor="paper-splitter-title"
                    className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                  >
                    套卷名称 / 来源标签（留空自动识别）
                  </label>
                  <input
                    id="paper-splitter-title"
                    type="text"
                    value={paperTitleOverride}
                    onChange={(e) => setPaperTitleOverride(e.target.value)}
                    placeholder={parsedPaper.paperTitle || '如：2025 考研数学二真题'}
                    className="qh-focus-ring w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="paper-splitter-course"
                    className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                  >
                    默认归属科目（题干未标注科目时生效）
                  </label>
                  <select
                    id="paper-splitter-course"
                    value={paperCourseId}
                    onChange={(e) => setPaperCourseId(e.target.value)}
                    className="qh-focus-ring w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)]"
                  >
                    {state.courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.shortName || course.name} ({course.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="paper-splitter-node"
                    className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                  >
                    默认归属考点
                  </label>
                  <select
                    id="paper-splitter-node"
                    value={paperNodeId}
                    onChange={(e) => setPaperNodeId(e.target.value)}
                    className="qh-focus-ring w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)]"
                  >
                    {nodesForPaperCourse.map((node) => (
                      <option key={node.id} value={node.id}>
                        {node.title} ({node.id})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* PDF File Extraction Pill */}
              {paperFileMeta && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-2 text-[11.5px] text-[var(--qh-accent-ink)]">
                  <span className="flex min-w-0 items-center gap-1.5 font-medium">
                    <FilePdf size={14} weight="fill" className="shrink-0" />
                    <span className="truncate">已本地抽取：{paperFileMeta.fileName}</span>
                  </span>
                  <span className="font-mono-num shrink-0">
                    共 {paperFileMeta.pageCount} 页 · {paperFileMeta.charCount.toLocaleString()} 字
                  </span>
                </div>
              )}

              {/* Dropzone & Whole Paper Paste Area */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingPaperFile(true);
                }}
                onDragLeave={() => setIsDraggingPaperFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingPaperFile(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleReadPaperFile(file);
                }}
                className={`rounded-[12px] border transition ${
                  isDraggingPaperFile
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)]'
                }`}
              >
                <textarea
                  aria-label="粘贴整套真题试卷文本或拖入 PDF/TXT/MD 文件"
                  rows={7}
                  value={paperRawInput}
                  onChange={(e) => {
                    setPaperRawInput(e.target.value);
                    setPaperFileError(null);
                    setPaperImportBanner(null);
                    setPaperEdits({});
                    setRemovedPaperUids(new Set());
                    setEditingPaperUid(null);
                    setPaperAnswerDrafts({});
                  }}
                  placeholder={
                    '直接粘贴整套真题/模拟卷文本（支持「一、选择题」「Section I」「1. / 1、 / (1) / Q1.」、换行或同行「A. ... B. ... C. ... D. ...」、行内「【答案】【解析】」或卷尾「参考答案：1.A 2.BC 3.D」），或将本地 .pdf / .txt / .md 试卷拖放到此处...'
                  }
                  className="qh-focus-ring block w-full resize-y rounded-[12px] bg-transparent p-3.5 font-mono text-xs leading-relaxed text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)]"
                />
              </div>

              {paperFileError && (
                <div className="flex items-center gap-2 rounded-[10px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--qh-danger)]">
                  <WarningCircle size={15} weight="fill" className="shrink-0" />
                  <span>{paperFileError}</span>
                </div>
              )}

              {/* Live Split Stats + Interactive Per-Question Editor */}
              {paperRawInput.trim().length > 0 && (
                <div className="space-y-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-3.5 sm:p-4">
                  {/* Live Stats Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                        <ListChecks
                          size={15}
                          weight="duotone"
                          className="text-[var(--qh-accent)]"
                        />
                        <span>实时拆卷统计</span>
                      </span>
                      <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                        识别 {workingPaperStats.total} 题
                      </span>
                      <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                        单选 {workingPaperStats.single}
                      </span>
                      <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                        多选 {workingPaperStats.multi}
                      </span>
                      <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                        主观 {workingPaperStats.subjective}
                      </span>
                      <span
                        className={`font-mono-num rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          workingPaperStats.duplicateCount > 0
                            ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)]'
                        }`}
                      >
                        重复 {workingPaperStats.duplicateCount}
                      </span>
                      <span
                        className={`font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          workingPaperStats.katexErrorCount > 0
                            ? 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                            : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        }`}
                      >
                        {workingPaperStats.katexErrorCount === 0
                          ? 'KaTeX 全部通过'
                          : `KaTeX 报错 ${workingPaperStats.katexErrorCount}`}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {workingPaperStats.duplicateCount > 0 && (
                        <button
                          type="button"
                          onClick={handleRemoveDuplicatePaperItems}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-warn)] transition hover:brightness-95"
                        >
                          <Trash size={12} />
                          <span>一键剔除重复项</span>
                        </button>
                      )}
                      {removedPaperUids.size > 0 && (
                        <button
                          type="button"
                          onClick={() => setRemovedPaperUids(new Set())}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                        >
                          <ArrowCounterClockwise size={12} />
                          <span>恢复已剔除 ({removedPaperUids.size})</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Parser Warnings */}
                  {parsedPaper.warnings.length > 0 && workingPaperItems.length === 0 && (
                    <div className="flex items-start gap-2 rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3 py-2.5 text-xs text-[var(--qh-warn)]">
                      <Warning size={15} weight="fill" className="mt-0.5 shrink-0" />
                      <div className="space-y-0.5">
                        {parsedPaper.warnings.map((w, i) => (
                          <p key={i}>{w}</p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Per-Question Interactive Preview & Inline Micro-Editor */}
                  {workingPaperItems.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--qh-ink-secondary)]">
                        <span>
                          识别套卷：<strong className="font-semibold text-[var(--qh-ink)]">{effectivePaperTitle}</strong>
                        </span>
                        <span>点击任意题卡右上角「编辑」可即时修改题干、答案或解析</span>
                      </div>

                      <div className="space-y-2.5">
                        {workingPaperItems.map((item, idx) => {
                          const isEditing = editingPaperUid === item.uid;
                          const answerDisplay = Array.isArray(item.correctAnswer)
                            ? item.correctAnswer.join(', ')
                            : item.correctAnswer;

                          return (
                            <div
                              key={item.uid}
                              className={`space-y-2.5 rounded-[10px] border bg-[var(--qh-surface)] p-3.5 transition ${
                                item.katexError
                                  ? 'border-[var(--qh-danger-border)]'
                                  : item.isDuplicate
                                    ? 'border-[var(--qh-warning-border)]'
                                    : 'border-[var(--qh-border)]'
                              }`}
                            >
                              {/* Card Header */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
                                    第 {idx + 1} 题 · {PAPER_TYPE_LABELS[item.type]}
                                  </span>
                                  <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                                    {courseNameMap.get(item.courseId) || item.courseId}
                                  </span>
                                  {item.sectionTitle && (
                                    <span className="max-w-[180px] truncate rounded-full border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2 py-0.5 text-[10.5px] text-[var(--qh-ink-muted)]">
                                      {item.sectionTitle}
                                    </span>
                                  )}
                                  {item.isDuplicate && (
                                    <span className="rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-warn)]">
                                      库内重复
                                    </span>
                                  )}
                                  {item.answerMissing && (
                                    <span className="rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-warn)]">
                                      待补答案
                                    </span>
                                  )}
                                  {item.katexError ? (
                                    <span className="rounded-full border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-danger)]">
                                      KaTeX 异常
                                    </span>
                                  ) : (
                                    <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-accent-ink)]">
                                      KaTeX 正常
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingPaperUid((prev) => {
                                        if (prev === item.uid) {
                                          setPaperAnswerDrafts((drafts) => {
                                            if (!(item.uid in drafts)) return drafts;
                                            const next = { ...drafts };
                                            delete next[item.uid];
                                            return next;
                                          });
                                          return null;
                                        }
                                        return item.uid;
                                      })
                                    }
                                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition ${
                                      isEditing
                                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                                        : 'border-[var(--qh-border)] bg-[var(--qh-canvas)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                                    }`}
                                  >
                                    {isEditing ? (
                                      <>
                                        <Check size={12} weight="bold" />
                                        <span>完成编辑</span>
                                      </>
                                    ) : (
                                      <>
                                        <PencilSimple size={12} weight="duotone" />
                                        <span>编辑</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemovePaperItem(item.uid)}
                                    aria-label={`剔除第 ${idx + 1} 题`}
                                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-danger-border)] hover:text-[var(--qh-danger)]"
                                  >
                                    <Trash size={12} />
                                    <span>剔除</span>
                                  </button>
                                </div>
                              </div>

                              {/* Inline Edit Form OR Rendered KaTeX Preview */}
                              {isEditing ? (
                                <div className="space-y-2.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-3">
                                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                    <div className="space-y-1">
                                      <label
                                        htmlFor={`paper-type-${item.uid}`}
                                        className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                                      >
                                        题型
                                      </label>
                                      <select
                                        id={`paper-type-${item.uid}`}
                                        value={item.type}
                                        onChange={(e) => {
                                          const nextType = e.target
                                            .value as WholePaperDetectedType;
                                          const needsOptions =
                                            (nextType === 'single' ||
                                              nextType === 'multi') &&
                                            (!item.options ||
                                              item.options.length < 2);
                                          handlePatchPaperItem(item.uid, {
                                            type: nextType,
                                            ...(needsOptions
                                              ? {
                                                  options: [
                                                    'A. 选项 A',
                                                    'B. 选项 B',
                                                    'C. 选项 C',
                                                    'D. 选项 D',
                                                  ],
                                                }
                                              : {}),
                                          });
                                        }}
                                        className="qh-focus-ring w-full rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)]"
                                      >
                                        <option value="single">单选题</option>
                                        <option value="multi">多选题</option>
                                        <option value="fill">填空题</option>
                                        <option value="short_answer">解答 / 简答题</option>
                                      </select>
                                    </div>
                                    <div className="space-y-1">
                                      <label
                                        htmlFor={`paper-answer-${item.uid}`}
                                        className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                                      >
                                        参考答案{item.type === 'multi' ? '（多选用逗号或连写，如 A,C）' : ''}
                                      </label>
                                      <input
                                        id={`paper-answer-${item.uid}`}
                                        type="text"
                                        value={paperAnswerDrafts[item.uid] ?? answerDisplay}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setPaperAnswerDrafts((prev) => ({
                                            ...prev,
                                            [item.uid]: val,
                                          }));
                                          handlePatchPaperItem(item.uid, {
                                            correctAnswer: val,
                                          });
                                        }}
                                        placeholder={
                                          item.type === 'single'
                                            ? '如：B'
                                            : item.type === 'multi'
                                              ? '如：A,B,D'
                                              : '填写参考答案（支持 $...$ 公式）'
                                        }
                                        className="qh-focus-ring w-full rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)]"
                                      />
                                    </div>
                                  </div>

                                  <div className="space-y-1">
                                    <label
                                      htmlFor={`paper-prompt-${item.uid}`}
                                      className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                                    >
                                      题干（支持 $...$ / $$...$$ KaTeX 公式）
                                    </label>
                                    <textarea
                                      id={`paper-prompt-${item.uid}`}
                                      rows={3}
                                      value={item.prompt}
                                      onChange={(e) =>
                                        handlePatchPaperItem(item.uid, {
                                          prompt: e.target.value,
                                        })
                                      }
                                      className="qh-focus-ring w-full resize-y rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2 font-mono text-xs leading-relaxed text-[var(--qh-ink)]"
                                    />
                                  </div>

                                  {(item.type === 'single' || item.type === 'multi') &&
                                    item.options &&
                                    item.options.length > 0 && (
                                      <div className="space-y-1.5">
                                        <span className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
                                          选项微调
                                        </span>
                                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                          {item.options.map((opt, optIdx) => (
                                            <input
                                              key={optIdx}
                                              type="text"
                                              aria-label={`选项 ${optIdx + 1}`}
                                              value={opt}
                                              onChange={(e) => {
                                                const nextOpts = [...(item.options || [])];
                                                nextOpts[optIdx] = e.target.value;
                                                handlePatchPaperItem(item.uid, {
                                                  options: nextOpts,
                                                });
                                              }}
                                              className="qh-focus-ring w-full rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--qh-ink)]"
                                            />
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                  <div className="space-y-1">
                                    <label
                                      htmlFor={`paper-expl-${item.uid}`}
                                      className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                                    >
                                      解析 / 思路点拨
                                    </label>
                                    <textarea
                                      id={`paper-expl-${item.uid}`}
                                      rows={2}
                                      value={item.explanation}
                                      onChange={(e) =>
                                        handlePatchPaperItem(item.uid, {
                                          explanation: e.target.value,
                                        })
                                      }
                                      className="qh-focus-ring w-full resize-y rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2 font-mono text-xs leading-relaxed text-[var(--qh-ink)]"
                                    />
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="whitespace-pre-line text-xs leading-relaxed text-[var(--qh-ink)]">
                                    <MathText text={item.prompt} />
                                  </div>

                                  {item.options && item.options.length > 0 && (
                                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                      {item.options.map((opt, optIdx) => (
                                        <div
                                          key={optIdx}
                                          className="rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11.5px] text-[var(--qh-ink)]"
                                        >
                                          <MathText text={opt} />
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-[var(--qh-border)] pt-2 text-[11.5px]">
                                    <span className="font-semibold text-[var(--qh-accent-ink)]">
                                      参考答案：
                                      {answerDisplay ? (
                                        <MathText text={formatAnswerBrief(item.correctAnswer)} />
                                      ) : (
                                        <span className="text-[var(--qh-warn)]">（未识别，请点编辑补全）</span>
                                      )}
                                    </span>
                                    <span className="text-[var(--qh-ink-secondary)]">
                                      解析：
                                      <MathText text={item.explanation} />
                                    </span>
                                  </div>
                                </>
                              )}

                              {item.katexError && (
                                <div className="flex items-start gap-1.5 rounded-[8px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--qh-danger)]">
                                  <WarningCircle size={14} weight="fill" className="mt-0.5 shrink-0" />
                                  <span>{item.katexError}</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: Coverage Breakdown & SourceTag Pack Drills              */}
          {/* ============================================================== */}
          {activeTab === 'coverage' && (
            <div className="space-y-5">
              {/* Per-Course Coverage Cards */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--qh-ink)]">
                    <BookOpenText
                      size={16}
                      weight="duotone"
                      className="text-[var(--qh-accent)]"
                    />
                    <span>四科题库覆盖总览</span>
                  </h3>
                  <span className="font-mono-num text-xs text-[var(--qh-ink-muted)]">
                    总计 {state.questions.length} 题 · 覆盖 {state.nodes.length} 个核心考点
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {courseCoverage.map((item) => {
                    const coveragePct =
                      item.totalNodes > 0
                        ? Math.round((item.coveredNodes / item.totalNodes) * 100)
                        : 0;
                    return (
                      <div
                        key={item.course.id}
                        className="space-y-2.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.course.color }}
                            />
                            <div>
                              <p className="text-xs font-semibold text-[var(--qh-ink)]">
                                {item.course.name}
                              </p>
                              <p className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                                {item.course.id}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="font-mono-num text-lg font-semibold text-[var(--qh-ink)]">
                              {item.total}
                            </span>
                            <span className="ml-1 text-[11px] text-[var(--qh-ink-muted)]">
                              题
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[var(--qh-ink-secondary)]">
                            单选 {item.singleCount}
                          </span>
                          <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[var(--qh-ink-secondary)]">
                            多选 {item.multiCount}
                          </span>
                          <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[var(--qh-ink-secondary)]">
                            主观 {item.subjectiveCount}
                          </span>
                          {item.userAddedCount > 0 && (
                            <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 font-semibold text-[var(--qh-accent-ink)]">
                              自主补题 +{item.userAddedCount}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-[var(--qh-ink-secondary)]">
                            <span>考点有题覆盖率</span>
                            <span className="font-mono-num font-medium">
                              {item.coveredNodes} / {item.totalNodes} 考点 ({coveragePct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle)]">
                            <div
                              className="h-full rounded-full bg-[var(--qh-accent)] transition-all"
                              style={{ width: `${coveragePct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Grouped SourceTag Packs with 1-Click Drill */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--qh-ink)]">
                    <Lightning
                      size={16}
                      weight="duotone"
                      className="text-[var(--qh-accent)]"
                    />
                    <span>套卷与来源专题包（一键按套卷开练）</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('import')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--qh-accent-ink)] hover:underline"
                  >
                    <span>导入新套卷</span>
                    <ArrowRight size={13} />
                  </button>
                </div>

                {sourceTagPacks.length === 0 ? (
                  <div className="rounded-[12px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-canvas)] p-6 text-center">
                    <p className="text-xs font-medium text-[var(--qh-ink-secondary)]">
                      当前暂无带套卷标签的题包。切换到「批量导入补题」导入真题/强化套卷后，可在此一键按套卷开练。
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {sourceTagPacks.map((pack) => {
                      const courseLabels = Array.from(pack.courseIds)
                        .map((id) => courseNameMap.get(id) || id)
                        .join(' · ');
                      const isUserPack = pack.userAddedCount > 0;
                      return (
                        <div
                          key={pack.tag}
                          className="flex flex-col justify-between gap-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 transition hover:border-[var(--qh-accent-border)]"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <Tag
                                  size={14}
                                  weight="duotone"
                                  className="shrink-0 text-[var(--qh-accent)]"
                                />
                                <span className="text-xs font-semibold text-[var(--qh-ink)]">
                                  {pack.tag}
                                </span>
                              </div>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                                  isUserPack
                                    ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                    : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                                }`}
                              >
                                {isUserPack ? '自主导入套卷' : '官方考纲套卷'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--qh-ink-muted)]">
                              <span className="font-mono-num font-semibold text-[var(--qh-ink-secondary)]">
                                共 {pack.count} 题
                              </span>
                              <span>·</span>
                              <span>{courseLabels}</span>
                              {pack.yearTag && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono-num">{pack.yearTag}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              startSourceTagQuiz(
                                pack.tag,
                                `套卷专练 · ${pack.tag}`
                              );
                              onClose();
                            }}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-[9px] bg-[var(--qh-accent)] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.99]"
                          >
                            <Play size={13} weight="fill" />
                            <span>按此套卷开练</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {untaggedBaseCount > 0 && (
                  <p className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                    另有 {untaggedBaseCount} 道官方基础核心题自动纳入「随堂练习」「闭环周测」与「3 小时全真模考」抽题池。
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: Export Question Bank & AI Prompting Guide               */}
          {/* ============================================================== */}
          {activeTab === 'export' && (
            <div className="space-y-5">
              {/* Export Card */}
              <div className="space-y-3.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--qh-ink)]">
                      <DownloadSimple
                        size={16}
                        weight="duotone"
                        className="text-[var(--qh-accent)]"
                      />
                      <span>导出题库文件（支持备份、分享与无损重新导入）</span>
                    </h3>
                    <p className="text-xs text-[var(--qh-ink-secondary)]">
                      导出的 JSON 与 Markdown 均遵循青禾标准导入格式，可直接发给研友或在另一台电脑一键导入。
                    </p>
                  </div>
                  <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                    已选 {exportQuestions.length} 题
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all', label: `全部题库 (${state.questions.length})` },
                    { id: 'user_only', label: `仅自主导入 (${userAddedTotal})` },
                    ...state.courses.map((c) => ({
                      id: c.id,
                      label: `${c.shortName || c.name} (${
                        state.questions.filter((q) => q.courseId === c.id).length
                      })`,
                    })),
                  ].map((scope) => {
                    const active = exportScope === scope.id;
                    return (
                      <button
                        key={scope.id}
                        type="button"
                        onClick={() => setExportScope(scope.id)}
                        className={`font-mono-num whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                          active
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)]'
                        }`}
                      >
                        {scope.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={exportQuestions.length === 0}
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <FileCode size={15} weight="duotone" />
                    <span>导出 JSON 题库包 (.json)</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportQuestions.length === 0}
                    onClick={handleExportMarkdown}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-4 py-2 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <FileText size={15} weight="duotone" />
                    <span>导出 Markdown 讲义 (.md)</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportQuestions.length === 0}
                    onClick={() =>
                      void copyWithFeedback(
                        exportQuestionBankAsJson(exportQuestions, exportScopeLabel),
                        'export_json'
                      )
                    }
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-medium text-[var(--qh-ink)] transition hover:bg-[var(--qh-surface-subtle)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {copiedKey === 'export_json' ? (
                      <>
                        <Check size={14} weight="bold" className="text-[var(--qh-accent)]" />
                        <span>已复制 JSON</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} weight="duotone" />
                        <span>复制 JSON</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Antigravity / AI Prompt Guide */}
              <div className="space-y-3.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--qh-ink)]">
                      <Sparkle
                        size={16}
                        weight="fill"
                        className="text-[var(--qh-accent)]"
                      />
                      <span>长期可持续 AI 补题提示词（Antigravity / Gemini 通用）</span>
                    </h3>
                    <p className="text-xs text-[var(--qh-ink-secondary)]">
                      复制下方提示词发给 Antigravity 或任意大模型，即可按考点编号与 KaTeX 规范生成整套真题 JSON，回到「批量导入补题」粘贴即可秒入库。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyWithFeedback(aiPromptSnippet, 'prompt')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                  >
                    {copiedKey === 'prompt' ? (
                      <>
                        <Check size={14} weight="bold" />
                        <span>已复制提示词</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} weight="duotone" />
                        <span>复制补题提示词</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="ai-prompt-course"
                      className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                    >
                      目标补题科目
                    </label>
                    <select
                      id="ai-prompt-course"
                      value={promptCourseId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setPromptCourseId(nextId);
                        const c = state.courses.find((item) => item.id === nextId);
                        if (c) {
                          setPromptTopicTag(`${c.shortName || c.name}真题补强`);
                        }
                      }}
                      className="qh-focus-ring w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)]"
                    >
                      {state.courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.shortName || c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="ai-prompt-count"
                      className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                    >
                      单批生成题量
                    </label>
                    <select
                      id="ai-prompt-count"
                      value={promptCount}
                      onChange={(e) => setPromptCount(Number(e.target.value))}
                      className="qh-focus-ring font-mono-num w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)]"
                    >
                      <option value={10}>10 题 / 批</option>
                      <option value={20}>20 题 / 批</option>
                      <option value={30}>30 题 / 批</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="ai-prompt-tag"
                      className="block text-[11px] font-semibold text-[var(--qh-ink-secondary)]"
                    >
                      套卷主题名称
                    </label>
                    <input
                      id="ai-prompt-tag"
                      type="text"
                      value={promptTopicTag}
                      onChange={(e) => setPromptTopicTag(e.target.value)}
                      className="qh-focus-ring w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2.5 py-1.5 text-xs text-[var(--qh-ink)]"
                    />
                  </div>
                </div>

                <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-3.5 font-mono text-[11.5px] leading-relaxed text-[var(--qh-ink)]">
                  {aiPromptSnippet}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Modal Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-t border-[var(--qh-border)] bg-[var(--qh-canvas)] px-4 sm:px-6 py-3 sm:py-3.5">
          {activeTab === 'import' ? (
            <>
              <div className="font-mono-num text-xs text-[var(--qh-ink-secondary)]">
                {rawInput.trim().length > 0 ? (
                  <span>
                    可导入 {preview.validQuestions.length} 题 · 去重{' '}
                    {preview.skippedDuplicates} 题 · 报错 {preview.errors.length} 条
                  </span>
                ) : (
                  <span>支持粘贴文本、拖拽文件，或一键载入示例模板测试</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)]"
                >
                  关闭
                </button>
                <button
                  type="button"
                  disabled={preview.validQuestions.length === 0}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <CheckCircle size={15} weight="fill" />
                  <span>
                    确认导入题库
                    {preview.validQuestions.length > 0
                      ? `（${preview.validQuestions.length} 题）`
                      : ''}
                  </span>
                </button>
              </div>
            </>
          ) : activeTab === 'paper_splitter' ? (
            <>
              <div className="font-mono-num text-xs text-[var(--qh-ink-secondary)]">
                {workingPaperStats.total > 0 ? (
                  workingPaperStats.katexErrorCount > 0 ? (
                    <span className="font-semibold text-[var(--qh-danger)]">
                      请先修复 {workingPaperStats.katexErrorCount} 处 KaTeX 语法错误后再入库开考
                    </span>
                  ) : (
                    <span>
                      就绪 {readyPaperQuestions.length} 题（单选 {workingPaperStats.single} · 多选{' '}
                      {workingPaperStats.multi} · 主观 {workingPaperStats.subjective}）
                    </span>
                  )
                ) : (
                  <span>粘贴整卷文本、上传本地 PDF/TXT/MD，或点击「填入示例整卷」体验</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={readyPaperQuestions.length === 0}
                  onClick={handlePaperImportOnly}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-medium text-[var(--qh-ink)] transition hover:bg-[var(--qh-surface-subtle)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <CheckCircle size={14} weight="duotone" className="text-[var(--qh-accent)]" />
                  <span>仅入库到自定义题库</span>
                </button>
                <button
                  type="button"
                  disabled={readyPaperQuestions.length === 0}
                  onClick={handlePaperImportAndStartExam}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Play size={14} weight="fill" />
                  <span>
                    一键导入套卷并立刻开考
                    {readyPaperQuestions.length > 0
                      ? `（${readyPaperQuestions.length} 题）`
                      : ''}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="font-mono-num text-xs text-[var(--qh-ink-muted)]">
                当前本地题库总计 {state.questions.length} 题，所有导入题随本地存档与云同步自动保存
              </span>
              <button
                type="button"
                onClick={onClose}
                className="whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2 text-xs font-medium text-[var(--qh-ink)] transition hover:bg-[var(--qh-surface-subtle)]"
              >
                完成并返回测评中心
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
