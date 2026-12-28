import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  CheckCircle,
  FileDoc,
  FilePdf,
  FilePpt,
  FileText,
  Lightning,
  Scan,
  Sparkle,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  buildParsedDocFromSelectedChapters,
  parseDocumentFile,
} from '../../../services/documentParser';
import { addDays } from '../../../services/planner';
import { type ExamSubTab, useStudyStore } from '../../../store/useStudyStore';
import type {
  ActiveRoute,
  CourseCategory,
  CourseImportResult,
  ParsedDocumentResult,
} from '../../../types';
import { MathText } from '../../common/MathText';
import { DEMO_SYLLABUS_PRESETS } from './curriculumShared';
import {
  ChapterSectionSelectorPanel,
  CourseAttributionBadge,
} from './LocalFolderRagPanel';

const LazyScannedPdfPageModal = lazy(
  () => import('../ScannedPdfPageModal')
);

export interface AddCourseDrawerProps {
  open: boolean;
  presetCategory?: CourseCategory;
  openRequestSeq: number;
  onClose: () => void;
  onCourseCreated: (courseId: string) => void;
  onImported?: () => void;
  onNavigate?: (
    route: ActiveRoute,
    opts?: { examTab?: ExamSubTab; courseId?: string }
  ) => void;
}

export const AddCourseDrawer: React.FC<AddCourseDrawerProps> = ({
  open,
  presetCategory,
  openRequestSeq,
  onClose,
  onCourseCreated,
  onImported,
  onNavigate,
}) => {
  const {
    state,
    todayKey,
    isGeneratingCourse,
    addCustomCourse,
    startAfterClassQuiz,
    receiveSnipCapture,
    pushToast,
  } = useStudyStore();

  const [courseName, setCourseName] = useState('');
  const [courseCategory, setCourseCategory] =
    useState<CourseCategory>('kaoyan_major');
  const [examDate, setExamDate] = useState(
    () => state.studentProfile.examTargetDate || addDays(todayKey, 358)
  );
  const [dailyMinutes, setDailyMinutes] = useState(60);
  const [syllabusText, setSyllabusText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedRawFile, setUploadedRawFile] = useState<File | null>(null);
  const [scannedModalOpen, setScannedModalOpen] = useState(false);
  const [parsedDoc, setParsedDoc] = useState<ParsedDocumentResult | null>(null);
  const [selectedDrawerChapterIds, setSelectedDrawerChapterIds] = useState<
    string[]
  >([]);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showAllParsedChapters, setShowAllParsedChapters] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<CourseImportResult | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync preset category & clear transient feedback each time the drawer opens
  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setImportPreview(null);
    if (presetCategory) {
      setCourseCategory(presetCategory);
    }
  }, [open, presetCategory, openRequestSeq]);

  // Notify ToastViewport when right slide-over drawer opens/closes so toast never overlaps footer
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('qh:drawer-state', { detail: { open } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('qh:drawer-state', { detail: { open: false } })
      );
    };
  }, [open]);

  // Close drawer on Escape when not actively generating
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isGeneratingCourse) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isGeneratingCourse, onClose]);

  const handleResetDrawerForm = () => {
    setCourseName('');
    setCourseCategory('kaoyan_major');
    setExamDate(state.studentProfile.examTargetDate || addDays(todayKey, 358));
    setDailyMinutes(60);
    setSyllabusText('');
    setUploadedFileName(null);
    setUploadedRawFile(null);
    setScannedModalOpen(false);
    setParsedDoc(null);
    setSelectedDrawerChapterIds([]);
    setIsParsingFile(false);
    setIsDraggingFile(false);
    setShowAllParsedChapters(false);
    setFormError(null);
    setImportPreview(null);
  };

  const processUploadedFile = async (file: File) => {
    setIsParsingFile(true);
    setFormError(null);
    setShowAllParsedChapters(false);
    setScannedModalOpen(false);
    try {
      const parsed = await parseDocumentFile(file);
      setUploadedRawFile(file);

      if (parsed.isScannedPdf) {
        setParsedDoc(parsed);
        setSelectedDrawerChapterIds([]);
        setUploadedFileName(parsed.fileName);
        if (parsed.extractedText.trim()) {
          setSyllabusText(parsed.extractedText);
        }
        if (!courseName.trim()) {
          const baseName = file.name.replace(
            /\.(pdf|docx|pptx|md|markdown|txt)$/i,
            ''
          );
          setCourseName(baseName);
        }
        pushToast({
          kind: 'warning',
          title: '检测到扫描版 / 图片型 PDF',
          detail:
            parsed.diagnosticNote ||
            '可直接点击「逐页转高清图并送入 AI 识题」渲染清晰白底 PNG 后交由多模态模型拆题。',
        });
        return;
      }

      if (!parsed.extractedText.trim()) {
        setFormError(
          `文件「${file.name}」未提取到可用文本内容，请确认文档非空白后再重试。`
        );
        setParsedDoc(null);
        return;
      }
      setParsedDoc(parsed);
      setSelectedDrawerChapterIds(
        parsed.chapterSections && parsed.chapterSections.length > 1
          ? parsed.chapterSections.map((sec) => sec.id)
          : []
      );
      setUploadedFileName(parsed.fileName);
      setSyllabusText(parsed.extractedText);
      if (!courseName.trim()) {
        const baseName = file.name.replace(
          /\.(pdf|docx|pptx|md|markdown|txt)$/i,
          ''
        );
        setCourseName(baseName);
      }
      const unitLabel = parsed.fileType === 'pptx' ? '页幻灯片' : '页';
      pushToast({
        kind: 'success',
        title: `已解析 ${parsed.fileType.toUpperCase()} 文档`,
        detail: `${parsed.fileName} · ${parsed.pageCount} ${unitLabel} · ${parsed.charCount.toLocaleString()} 字符 · 识别 ${parsed.detectedChapters.length} 个章节`,
      });
    } catch (err) {
      setParsedDoc(null);
      setUploadedFileName(null);
      setUploadedRawFile(null);
      setFormError(
        err instanceof Error
          ? err.message
          : '文档解析失败，请检查文件是否为有效的 .pdf / .docx / .pptx / .md / .txt 文件'
      );
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processUploadedFile(file);
    e.target.value = '';
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void processUploadedFile(file);
  };

  const handleDrawerChapterSelectionChange = (nextIds: string[]) => {
    setSelectedDrawerChapterIds(nextIds);
    setFormError(null);
    if (parsedDoc && nextIds.length > 0) {
      const subsetDoc = buildParsedDocFromSelectedChapters(parsedDoc, nextIds);
      setSyllabusText(subsetDoc.extractedText);
    }
  };

  const handleSubmitCustomCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseName.trim()) {
      setFormError('请填写课程或考研专题名称');
      return;
    }

    const hasMultiChapterDoc = Boolean(
      parsedDoc?.chapterSections && parsedDoc.chapterSections.length > 1
    );
    if (hasMultiChapterDoc && selectedDrawerChapterIds.length === 0) {
      setFormError('请至少勾选 1 个章节再执行 AI 拆解，或点击「全选」');
      return;
    }

    const effectiveParsedDoc =
      hasMultiChapterDoc && parsedDoc
        ? buildParsedDocFromSelectedChapters(
            parsedDoc,
            selectedDrawerChapterIds
          )
        : parsedDoc || undefined;

    const effectiveSyllabus = (
      effectiveParsedDoc?.extractedText || syllabusText
    ).trim();

    if (effectiveSyllabus.length < 6) {
      setFormError('请输入章节要点、粘贴考纲，或上传 .pdf / .docx / .pptx / .md / .txt 文档');
      return;
    }
    setFormError(null);
    try {
      const result = await addCustomCourse({
        courseName: courseName.trim(),
        category: courseCategory,
        examDate: examDate || undefined,
        dailyMinutes,
        syllabusText: effectiveSyllabus,
        parsedDocument: effectiveParsedDoc,
      });
      if (onImported) onImported();
      else setImportPreview(result);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : '拆解失败，请稍后重试'
      );
    }
  };

  const providerDisplayName =
    state.aiConfig.provider === 'gemini_api'
      ? `Gemini API (${state.aiConfig.geminiModel || 'gemini-flash-latest'})${
          state.aiConfig.connectionStatus === 'connected'
            ? ' · 已连通'
            : state.aiConfig.connectionStatus === 'error'
              ? ' · 异常回退内置'
              : ' · 待验证'
        }`
      : state.aiConfig.provider === 'gemini_cli'
        ? `本机 Gemini CLI · ${state.aiConfig.connectionStatus === 'connected' ? '已连通' : '待验证'}`
        : state.aiConfig.provider === 'openai_compatible'
          ? `OpenAI 兼容 (${state.aiConfig.openaiModel}) · ${state.aiConfig.connectionStatus === 'connected' ? '已连通' : '待验证'}`
          : '内置离线引擎';

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#14241E]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-course-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGeneratingCourse) {
          onClose();
        }
      }}
    >
      <div className="flex h-full max-h-[100dvh] w-full max-w-[580px] flex-col overflow-hidden border-l border-[#DCE5DF] bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[#DCE5DF] px-4 sm:px-6 py-3.5 sm:py-4">
          <div className="min-w-0">
            <h2
              id="add-course-drawer-title"
              className="flex items-center gap-2 text-base sm:text-lg font-semibold text-[#14241E]"
            >
              <Sparkle size={20} weight="duotone" className="shrink-0 text-[#1B7F5C]" />
              <span className="min-w-0">新增自选学习内容 / 导入考研大纲</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#52665E]">
              支持拖拽或上传真实 .pdf / .docx / .pptx / .md / .txt 讲义与课件，AI 自动提取章节并排入每日计划
            </p>
          </div>
          <button
            type="button"
            disabled={isGeneratingCourse}
            onClick={onClose}
            className="shrink-0 rounded-[10px] p-2 text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
            aria-label="关闭弹窗"
          >
            <X size={18} />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">
          {!importPreview ? (
            <form
              id="custom-course-form"
              onSubmit={handleSubmitCustomCourse}
              className="space-y-5"
            >
              {/* Kaoyan Quick Presets */}
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5">
                <span className="text-xs font-medium text-[#52665E]">
                  28 考研快速模板（一键填充，体验 AI 自动拆解与排期）：
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {DEMO_SYLLABUS_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setCourseName(preset.courseName);
                        setCourseCategory(preset.category);
                        setDailyMinutes(preset.dailyMinutes);
                        setSyllabusText(preset.syllabusText);
                        setUploadedFileName(null);
                        setParsedDoc(null);
                        setFormError(null);
                      }}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#B9DEC9] bg-white px-3 py-1 text-xs font-medium text-[#1B7F5C] transition hover:bg-[#E7F4EE]"
                    >
                      <Sparkle size={12} weight="fill" />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Course Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="custom-course-name"
                  className="block text-xs font-semibold text-[#14241E]"
                >
                  课程 / 考研专题名称{' '}
                  <span className="text-[#C43131]">*</span>
                </label>
                <input
                  id="custom-course-name"
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="例如：南京大学 852/634 生物化学核心章节、武忠祥高数强化专题..."
                  className="qh-focus-ring w-full rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm text-[#14241E] placeholder:text-[#7C8F87]"
                />
              </div>

              {/* Category + Deadline */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="custom-course-category"
                    className="block text-xs font-semibold text-[#14241E]"
                  >
                    所属考研科目分类
                  </label>
                  <select
                    id="custom-course-category"
                    value={courseCategory}
                    onChange={(e) =>
                      setCourseCategory(e.target.value as CourseCategory)
                    }
                    className="qh-focus-ring w-full rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-2.5 text-sm text-[#14241E]"
                  >
                    <option value="kaoyan_math">考研数学二</option>
                    <option value="kaoyan_english">考研英语一</option>
                    <option value="kaoyan_major">南大专业课</option>
                    <option value="kaoyan_politics">考研政治</option>
                    <option value="custom">自选拓展</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="custom-course-deadline"
                    className="block text-xs font-semibold text-[#14241E]"
                  >
                    目标考核 / 初试日期
                  </label>
                  <input
                    id="custom-course-deadline"
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="qh-focus-ring font-mono-num w-full rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-2.5 text-sm text-[#14241E]"
                  />
                </div>
              </div>

              {/* Daily Minutes Allocation */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="custom-course-minutes"
                    className="text-xs font-semibold text-[#14241E]"
                  >
                    每日规划学习时长
                  </label>
                  <span className="font-mono-num rounded-full bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                    {dailyMinutes} 分钟 / 天
                  </span>
                </div>
                <input
                  id="custom-course-minutes"
                  type="range"
                  min={20}
                  max={150}
                  step={5}
                  value={dailyMinutes}
                  onChange={(e) => setDailyMinutes(Number(e.target.value))}
                  className="qh-slider w-full"
                />
                <div className="font-mono-num flex justify-between text-[11px] text-[#7C8F87]">
                  <span>20 分钟（轻量）</span>
                  <span>60 分钟（标准）</span>
                  <span>150 分钟（强攻）</span>
                </div>
              </div>

              {/* Real .pdf / .docx / .pptx / .md / .txt Local Document Parser Dropzone + Syllabus Input */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="custom-course-syllabus"
                    className="text-xs font-semibold text-[#14241E]"
                  >
                    上传本地 .pdf / .docx / .pptx / .md / .txt 讲义，或手动粘贴大纲{' '}
                    <span className="text-[#C43131]">*</span>
                  </label>

                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.pptx,.md,.markdown,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isParsingFile}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1 text-xs font-medium text-[#14241E] transition hover:border-[#1B7F5C] hover:bg-[#E7F4EE] hover:text-[#1B7F5C] disabled:opacity-60"
                    >
                      <UploadSimple size={14} />
                      <span>选择 .pdf / .docx / .pptx / .md</span>
                    </button>
                  </div>
                </div>

                {/* Drag & Drop Local Document Upload Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleFileDrop}
                  onClick={() => {
                    if (!isParsingFile) fileInputRef.current?.click();
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (
                      (e.key === 'Enter' || e.key === ' ') &&
                      !isParsingFile
                    ) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-[12px] border border-dashed px-4 py-4 text-center transition ${
                    isDraggingFile
                      ? 'border-[#1B7F5C] bg-[#E7F4EE]'
                      : 'border-[#B9DEC9] bg-[#F7F9F7] hover:border-[#1B7F5C] hover:bg-[#E7F4EE]'
                  }`}
                >
                  {isParsingFile ? (
                    <div className="flex items-center gap-2 text-xs font-medium text-[#1B7F5C]">
                      <ArrowsClockwise size={18} className="animate-spin" />
                      <span>正在本地离线解析 PDF / Word / PPT 讲义正文与章节结构...</span>
                    </div>
                  ) : (
                    <>
                      <div className="inline-flex items-center gap-2 text-[#1B7F5C]">
                        <FilePdf size={20} weight="duotone" />
                        <FileDoc size={20} weight="duotone" />
                        <FilePpt size={20} weight="duotone" />
                        <FileText size={20} weight="duotone" />
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-[#14241E]">
                        拖拽或点击上传本地考研讲义 / 课件 / 大纲文档
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#7C8F87]">
                        纯离线解析 .pdf（含扫描版转图识题）、Word .docx（标题与表格）、PPT .pptx（幻灯片与讲师备注）、.md / .txt
                      </p>
                    </>
                  )}
                </div>

                {/* Scanned / Image-Only PDF Diagnostic Callout + Page-to-PNG Handoff */}
                {parsedDoc?.isScannedPdf && (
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
                            {parsedDoc.pageCount} 页 · 均 {parsedDoc.avgCharsPerPage ?? 0} 字/页
                          </span>
                        </div>
                        <p className="text-[11.5px] leading-relaxed text-[#9A5507]">
                          {parsedDoc.diagnosticNote}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] text-[#B4690E]">
                        也可直接在下方手动粘贴目录文本以创建大纲课程
                      </span>
                      <button
                        type="button"
                        data-testid="open-scanned-pdf-modal-btn"
                        onClick={() => setScannedModalOpen(true)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#1B7F5C] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98]"
                      >
                        <Scan size={14} weight="duotone" />
                        <span>逐页转高清图并送入 AI 识题</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Parsed Document Metrics & Detected Chapters Preview */}
                {parsedDoc && (
                  <div className="space-y-2.5 rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE]/70 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[#1B7F5C] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            {parsedDoc.fileType}
                          </span>
                          {parsedDoc.fileType === 'docx' && (
                            <span className="rounded-full border border-[#B9DEC9] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#15694B]">
                              Word 离线解析
                            </span>
                          )}
                          {parsedDoc.fileType === 'pptx' && (
                            <span className="rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2 py-0.5 text-[10px] font-semibold text-[#B4690E]">
                              PPT 幻灯片 + 备注溯源
                            </span>
                          )}
                          <span className="truncate text-xs font-semibold text-[#14241E]">
                            {parsedDoc.fileName}
                          </span>
                        </div>
                        <div className="font-mono-num flex flex-wrap items-center gap-3 text-[11px] text-[#52665E]">
                          <span>
                            {parsedDoc.fileType === 'pptx'
                              ? '幻灯片数：'
                              : '提取页数：'}
                            <strong className="text-[#14241E]">
                              {parsedDoc.pageCount}{' '}
                              {parsedDoc.fileType === 'pptx' ? '页 Slide' : '页'}
                            </strong>
                          </span>
                          <span>
                            正文字数：
                            <strong className="text-[#14241E]">
                              {parsedDoc.charCount.toLocaleString()} 字符
                            </strong>
                          </span>
                          <span>
                            自动识别章节：
                            <strong className="text-[#1B7F5C]">
                              {parsedDoc.detectedChapters.length} 节
                            </strong>
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setParsedDoc(null);
                          setSelectedDrawerChapterIds([]);
                          setUploadedFileName(null);
                          setUploadedRawFile(null);
                          setScannedModalOpen(false);
                        }}
                        aria-label="清除已解析文档"
                        className="rounded p-1 text-[#52665E] hover:bg-[#EFF4F0] hover:text-[#14241E]"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    {parsedDoc.fileType === 'pptx' &&
                      parsedDoc.slideCitations &&
                      parsedDoc.slideCitations.length > 0 && (
                        <div className="space-y-1.5 border-t border-[#B9DEC9] pt-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#15694B]">
                            <span className="font-semibold">
                              已生成 [课件名 · Slide X] 溯源标记（
                              {parsedDoc.slideCitations.length} 页
                              {parsedDoc.slideCitations.some((s) => s.hasNotes)
                                ? ` · 含 ${parsedDoc.slideCitations.filter((s) => s.hasNotes).length} 页讲师备注`
                                : ''}
                              ）
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {parsedDoc.slideCitations.slice(0, 6).map((sc) => (
                              <span
                                key={sc.slideNumber}
                                className="max-w-[240px] truncate rounded-full border border-[#B9DEC9] bg-white px-2.5 py-0.5 text-[10.5px] font-medium text-[#14241E]"
                                title={`${sc.label} ${sc.title}`}
                              >
                                {sc.label}
                                {sc.hasNotes ? ' · 含备注' : ''}
                              </span>
                            ))}
                            {parsedDoc.slideCitations.length > 6 && (
                              <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-0.5 text-[10.5px] text-[#52665E]">
                                +{parsedDoc.slideCitations.length - 6} 页
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                    {parsedDoc.chapterSections &&
                    parsedDoc.chapterSections.length > 1 ? (
                      <ChapterSectionSelectorPanel
                        sections={parsedDoc.chapterSections}
                        selectedIds={selectedDrawerChapterIds}
                        onChangeSelectedIds={handleDrawerChapterSelectionChange}
                        totalCharCount={parsedDoc.charCount}
                      />
                    ) : (
                      parsedDoc.detectedChapters.length > 0 && (
                        <div className="space-y-1.5 border-t border-[#B9DEC9] pt-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-[#1B7F5C]">
                              已识别章节目录预览
                            </span>
                            {parsedDoc.detectedChapters.length > 8 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setShowAllParsedChapters((v) => !v)
                                }
                                className="text-[11px] font-medium text-[#1B7F5C] hover:underline"
                              >
                                {showAllParsedChapters
                                  ? '收起部分章节'
                                  : `展开全部 ${parsedDoc.detectedChapters.length} 节`}
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(showAllParsedChapters
                              ? parsedDoc.detectedChapters
                              : parsedDoc.detectedChapters.slice(0, 8)
                            ).map((ch, cIdx) => (
                              <span
                                key={`${ch}-${cIdx}`}
                                className="max-w-[230px] truncate rounded-full border border-[#B9DEC9] bg-white px-2.5 py-0.5 text-[11px] text-[#14241E]"
                                title={ch}
                              >
                                {ch}
                              </span>
                            ))}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}

                {!parsedDoc && uploadedFileName && (
                  <div className="flex items-center justify-between rounded-[8px] border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-1.5 text-xs text-[#1B7F5C]">
                    <span className="inline-flex items-center gap-1.5 truncate font-medium">
                      <FileText size={14} weight="duotone" />
                      已导入文件：{uploadedFileName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setUploadedFileName(null)}
                      className="rounded p-0.5 hover:bg-[#1B7F5C]/10"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}

                <textarea
                  id="custom-course-syllabus"
                  rows={6}
                  value={syllabusText}
                  onChange={(e) => setSyllabusText(e.target.value)}
                  placeholder={`每行输入一个章节或专题（支持 LaTeX 公式），或直接上传 .pdf / .docx / .pptx / .md / .txt 文档自动提取：\n第1章 蛋白质结构与酶动力学：米氏方程推导、竞争性抑制双倒数图\n第2章 糖酵解与三羧酸循环：限速酶调控与 ATP 净生成核算\n第3章 基因表达调控：原核操纵子与真核染色质重塑`}
                  className="qh-focus-ring w-full resize-y rounded-[10px] border border-[#DCE5DF] bg-white p-3.5 text-sm leading-relaxed text-[#14241E] placeholder:text-[#7C8F87]"
                />
              </div>

              {/* Active AI Engine Status */}
              <div className="flex items-center justify-between rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2.5 text-xs text-[#52665E]">
                <span>当前拆解引擎：{providerDisplayName}</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate?.('settings');
                  }}
                  className="whitespace-nowrap font-medium text-[#1B7F5C] hover:underline"
                >
                  切换 Gemini
                </button>
              </div>

              {formError && (
                <div className="flex items-center gap-2 rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] px-3.5 py-2.5 text-xs font-medium text-[#C43131]">
                  <WarningCircle
                    size={16}
                    weight="fill"
                    className="shrink-0"
                  />
                  <span>{formError}</span>
                </div>
              )}
            </form>
          ) : (
            /* Step 2: AI Decomposition Structured Preview */
            <div className="space-y-5">
              <div className="rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1B7F5C]">
                    <CheckCircle size={18} weight="fill" />
                    <span>
                      《{importPreview.course.name}》已完成 AI 拆解与排期
                    </span>
                  </div>
                  <CourseAttributionBadge
                    attribution={importPreview.attribution}
                  />
                </div>
                <p className="text-xs leading-relaxed text-[#14241E]">
                  {importPreview.notes}
                </p>
                <div className="font-mono-num flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-white px-2.5 py-1 font-medium text-[#1B7F5C]">
                    生成 {importPreview.nodes.length} 个知识点
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-1 font-medium text-[#14241E]">
                    配套 {importPreview.questions.length} 道随堂与复述题
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-1 font-medium text-[#52665E]">
                    已自动编入未来日程条
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#52665E]">
                  拆解生成的知识点结构预览
                </h3>
                {importPreview.nodes.map((node, idx) => (
                  <div
                    key={node.id}
                    className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#52665E]">
                        {idx + 1}. {node.chapter}
                      </span>
                      <span className="font-mono-num text-xs text-[#7C8F87]">
                        预计 {node.estimatedMinutes} 分钟 · 难度{' '}
                        {node.difficulty}/5
                      </span>
                    </div>
                    <div className="mt-1.5 text-sm font-semibold text-[#14241E]">
                      <MathText text={node.title} />
                    </div>
                    <ul className="mt-2 space-y-1">
                      {node.keyPoints.slice(0, 3).map((pt, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-1.5 text-xs text-[#52665E]"
                        >
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#1B7F5C]" />
                          <span>
                            <MathText text={pt} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-t border-[#DCE5DF] bg-[#F7F9F7] px-4 sm:px-6 py-3 sm:py-4">
          {!importPreview ? (
            <>
              <button
                type="button"
                disabled={isGeneratingCourse}
                onClick={onClose}
                className="whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-4 py-2 text-sm font-medium text-[#52665E] transition hover:bg-[#EFF4F0]"
              >
                取消
              </button>
              <button
                type="submit"
                form="custom-course-form"
                disabled={isGeneratingCourse}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#15694B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isGeneratingCourse ? (
                  <>
                    <ArrowsClockwise size={16} className="animate-spin" />
                    <span>AI 正在拆解并排期...</span>
                  </>
                ) : (
                  <>
                    <Sparkle size={16} weight="fill" />
                    <span>
                      {parsedDoc?.chapterSections &&
                      parsedDoc.chapterSections.length > 1 &&
                      selectedDrawerChapterIds.length > 0 &&
                      selectedDrawerChapterIds.length <
                        parsedDoc.chapterSections.length
                        ? `AI 拆解已选 ${selectedDrawerChapterIds.length}/${parsedDoc.chapterSections.length} 章并排期`
                        : 'AI 智能拆解并排期'}
                    </span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleResetDrawerForm}
                className="whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0]"
              >
                继续添加课程
              </button>
              <div className="flex flex-wrap items-center gap-2">
                {importPreview.nodes[0] && (
                  <button
                    type="button"
                    onClick={() => {
                      const firstNode = importPreview.nodes[0];
                      onClose();
                      handleResetDrawerForm();
                      startAfterClassQuiz(firstNode.id);
                    }}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] px-3.5 py-2 text-xs font-medium text-[#1B7F5C] transition hover:bg-[#1B7F5C] hover:text-white"
                  >
                    <Lightning size={14} weight="fill" />
                    <span>立即随堂测第 1 节</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onCourseCreated(importPreview.course.id);
                    onClose();
                    handleResetDrawerForm();
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#15694B]"
                >
                  <span>查看新课程知识树</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {scannedModalOpen && parsedDoc?.isScannedPdf && (
        <Suspense fallback={null}>
          <LazyScannedPdfPageModal
            open={scannedModalOpen}
            fileName={parsedDoc.fileName}
            pageCount={parsedDoc.pageCount}
            pdfSource={uploadedRawFile}
            avgCharsPerPage={parsedDoc.avgCharsPerPage}
            diagnosticNote={parsedDoc.diagnosticNote}
            onClose={() => setScannedModalOpen(false)}
            onSendToAiIngest={(pngDataUrl, _pageNum, meta) => {
              setScannedModalOpen(false);
              onClose();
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
