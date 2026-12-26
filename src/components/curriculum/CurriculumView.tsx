import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowSquareOut,
  ArrowsClockwise,
  Article,
  BookOpen,
  BookOpenText,
  Brain,
  CalendarBlank,
  Cards,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  Clock,
  CloudArrowUp,
  Copy,
  Cpu,
  Cube,
  Database,
  Dna,
  Eye,
  EyeSlash,
  FileMagnifyingGlass,
  FilePdf,
  FileText,
  FilmSlate,
  Flask,
  FloppyDisk,
  FolderOpen,
  FolderPlus,
  GraduationCap,
  Image,
  Lightning,
  LinkBreak,
  ListChecks,
  MagnifyingGlass,
  MathOperations,
  Microscope,
  Package,
  Path,
  PencilSimple,
  Play,
  Plus,
  Quotes,
  ShieldCheck,
  SlidersHorizontal,
  Sparkle,
  Star,
  Target,
  Translate,
  Trash,
  UploadSimple,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { MECHANISM_VIDEO_BY_NODE } from '../../data/lab3dData';
import {
  buildParsedDocFromSelectedChapters,
  parseUploadedDocument,
} from '../../services/documentParser';
import { calculateRetrievability, isNodeDue } from '../../services/fsrs';
import { addDays, daysBetween } from '../../services/planner';
import { type ExamSubTab, useStudyStore } from '../../store/useStudyStore';
import type {
  ActiveRoute,
  AiRuntimeAttribution,
  Course,
  CourseCategory,
  CourseImportResult,
  DocumentChapterSection,
  EssayTemplateItem,
  FormulaItem,
  KnowledgeNode,
  LocalVaultFile,
  LocalVaultFileExt,
  LongSentenceItem,
  ParsedDocumentResult,
  StudyStage,
  TaskCategory,
} from '../../types';
import { MathText } from '../common/MathText';
import { ArsenalManagerModal } from './ArsenalManagerModal';
import { BioPathwayLab } from './BioPathwayLab';
import { ExperimentalDesignLab } from './ExperimentalDesignLab';
import { FeynmanTutorModal } from './FeynmanTutorModal';
import { MechanismVideoCard } from './MechanismVideoCard';

const LazyMath3dLab = React.lazy(() => import('../lab3d/Math3dLab'));
const LazyBio3dAnatomyLab = React.lazy(() => import('../lab3d/Bio3dAnatomyLab'));

type VaultTab =
  | 'tree'
  | 'formulas'
  | 'sentences'
  | 'essays'
  | 'local_folder'
  | 'bio_lab'
  | 'lab_3d';
type BioLabSubTab = 'pathway' | 'experimental';
type Lab3dSubTab = 'math3d' | 'bio3d';
type LocalVaultExtFilter = 'all' | 'pdf' | 'md' | 'txt' | 'image';

export interface CurriculumViewProps {
  initialCourseId?: string | null;
  onNavigate?: (
    route: ActiveRoute,
    opts?: { examTab?: ExamSubTab; courseId?: string }
  ) => void;
}

const COURSE_CATEGORY_LABELS: Record<CourseCategory, string> = {
  kaoyan_math: '考研数学二',
  kaoyan_english: '考研英语一',
  kaoyan_major: '南大专业课',
  kaoyan_politics: '考研政治',
  agronomy_core: '农学核心',
  agronomy_breeding: '遗传育种',
  ai_tech: 'AI 实战',
  custom: '自选拓展',
};

const STUDY_STAGE_META: Record<
  StudyStage,
  { label: string; focusSummary: string }
> = {
  foundation: {
    label: '基础打底期',
    focusSummary: '数学二（78%高数/22%线代）+ 英语一为核心主攻，专业课通读占位，政治轻量框架',
  },
  reinforcement: {
    label: '强化提分期',
    focusSummary: '数二刷题提速 + 英语一真题精读 + 南大生物学专业课全面发力',
  },
  sprint: {
    label: '冲刺模考期',
    focusSummary: '全科真题套卷限时演练 + 南大专业课与政治高频大题密集抢分',
  },
};

function getKaoyanCourseRole(
  category: CourseCategory,
  stage: StudyStage
): { label: string; tone: 'primary' | 'secondary' | 'muted' } {
  switch (category) {
    case 'kaoyan_math':
      return {
        label:
          stage === 'foundation'
            ? '主攻核心 · 78%高数/22%线代'
            : stage === 'reinforcement'
              ? '强化核心 · 78%高数/22%线代'
              : '冲刺压轴 · 78%高数/22%线代',
        tone: 'primary',
      };
    case 'kaoyan_english':
      return {
        label:
          stage === 'foundation'
            ? '主攻核心 · 词句与阅读'
            : stage === 'reinforcement'
              ? '强化核心 · 真题与翻译'
              : '冲刺抢分 · 阅读与写作',
        tone: 'primary',
      };
    case 'kaoyan_major':
      return {
        label:
          stage === 'foundation'
            ? '基础占位 · 生化分子通读'
            : stage === 'reinforcement'
              ? '强化重点 · 南大核心考纲'
              : '冲刺核心 · 专题背诵模考',
        tone: stage === 'foundation' ? 'secondary' : 'primary',
      };
    case 'kaoyan_politics':
      return {
        label:
          stage === 'foundation'
            ? '后期发力占位 · 轻量框架'
            : stage === 'reinforcement'
              ? '强化启动 · 选择题刷题'
              : '冲刺抢分 · 密押与分析题',
        tone: stage === 'sprint' ? 'primary' : 'muted',
      };
    default:
      return { label: '自选拓展专题', tone: 'secondary' };
  }
}

const TASK_CATEGORY_META: Record<
  TaskCategory,
  { label: string; bg: string; text: string; border: string }
> = {
  new_learn: {
    label: '新知学习',
    bg: 'bg-[#E7F4EE]',
    text: 'text-[#1B7F5C]',
    border: 'border-[#B9DEC9]',
  },
  review: {
    label: '间隔复习',
    bg: 'bg-[#FEF6E7]',
    text: 'text-[#B4690E]',
    border: 'border-[#F2D6A2]',
  },
  practice: {
    label: '随堂练习',
    bg: 'bg-[#EFF4F0]',
    text: 'text-[#14241E]',
    border: 'border-[#DCE5DF]',
  },
  mistake: {
    label: '错题攻克',
    bg: 'bg-[#FCECEC]',
    text: 'text-[#C43131]',
    border: 'border-[#F3BEBE]',
  },
};

const DEMO_SYLLABUS_PRESETS = [
  {
    label: '南京大学 852/634 生物化学核心章节',
    courseName: '南京大学 852/634 生物化学核心章节',
    category: 'kaoyan_major' as CourseCategory,
    dailyMinutes: 60,
    syllabusText: `第1章 蛋白质三维结构与酶动力学：氨基酸等电点计算、米氏方程 $v = \\frac{V_{\\max}[S]}{K_m + [S]}$ 推导、竞争性与非竞争性抑制双倒数曲线辨析
第2章 糖代谢与三羧酸循环调控：糖酵解三个不可逆限速酶、丙酮酸脱氢酶复合体、柠檬酸循环能量核算与变构调节
第3章 核酸复制转录与基因表达调控：原核与真核 DNA 聚合酶比较、乳糖操纵子正负调控机制、表观遗传修饰与信号转导`,
  },
  {
    label: '汤家凤/武忠祥高数强化专题',
    courseName: '汤家凤/武忠祥高数强化专题',
    category: 'kaoyan_math' as CourseCategory,
    dailyMinutes: 90,
    syllabusText: `第1讲 极限计算与泰勒展开秒杀：等价无穷小替换边界条件、$e^x, \\sin x, \\ln(1+x)$ 常用泰勒展开阶数对齐、$1^\\infty$ 型极限标准化求法
第2讲 一元微分中值定理与不等式证明：罗尔定理辅助函数构造、拉格朗日中值定理与泰勒公式结合证明高阶导数存在性
第3讲 二重积分交换积分次序与极坐标变换：对称区域奇偶性化简、圆域与偏心圆极坐标上下限确定、无界反常积分敛散性判别`,
  },
  {
    label: '考研英语一真题外刊精读',
    courseName: '考研英语一真题外刊精读',
    category: 'kaoyan_english' as CourseCategory,
    dailyMinutes: 50,
    syllabusText: `第1单元 The Economist 学术长难句主干拆解：非谓语动词作状语与后置定语识别、倒装与强调句还原、多层从句嵌套断句
第2单元 英语一阅读理解推理题与态度题：同义改写定位、干扰项过度推断特征识别、作者情感态度词库精析
第3单元 英译汉采分点与大作文五档语料：抽象名词动译与被动语态转换、图画/图表作文首段描述与逻辑论证句型`,
  },
];

function formatReviewCountdown(nextReviewAt: string): {
  label: string;
  due: boolean;
} {
  const diffMs = new Date(nextReviewAt).getTime() - Date.now();
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  if (diffMs <= 0) {
    return { label: '今日到期复测', due: true };
  }
  if (diffDays <= 1) {
    return { label: '明日到期复习', due: false };
  }
  return { label: `${diffDays} 天后复习`, due: false };
}

function getMasteryTone(mastery: number): {
  bar: string;
  text: string;
  badgeBg: string;
} {
  if (mastery >= 80) {
    return {
      bar: 'bg-[#1B7F5C]',
      text: 'text-[#1B7F5C]',
      badgeBg: 'bg-[#E7F4EE]',
    };
  }
  if (mastery >= 60) {
    return {
      bar: 'bg-[#1B7F5C]/75',
      text: 'text-[#14241E]',
      badgeBg: 'bg-[#EFF4F0]',
    };
  }
  return {
    bar: 'bg-[#B4690E]',
    text: 'text-[#B4690E]',
    badgeBg: 'bg-[#FEF6E7]',
  };
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isImageExt(ext: LocalVaultFileExt): boolean {
  return ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp';
}

function formatCourseAttributionLatency(latencyMs?: number): string {
  if (typeof latencyMs !== 'number' || !Number.isFinite(latencyMs) || latencyMs <= 0) {
    return '';
  }
  return latencyMs >= 1000
    ? ` · ${(latencyMs / 1000).toFixed(1)}s`
    : ` · ${Math.round(latencyMs)}ms`;
}

function renderCourseAttributionBadge(attr?: AiRuntimeAttribution) {
  if (!attr) return null;
  const latency = formatCourseAttributionLatency(attr.latencyMs);
  if (attr.isLiveExternal) {
    const engineLabel =
      attr.engine === 'gemini_api'
        ? `真实 Gemini (${attr.model})`
        : attr.engine === 'gemini_cli'
          ? `真实 Gemini CLI (${attr.model})`
          : `真实 OpenAI (${attr.model})`;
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
  const reason = attr.fallbackReason?.trim();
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
}

function formatChapterCharCount(chars: number): string {
  if (chars >= 1000) {
    return `${(chars / 1000).toFixed(1)}k 字`;
  }
  return `${chars} 字`;
}

function formatChapterPageSpan(sec: DocumentChapterSection): string {
  if (sec.startPage >= sec.endPage) {
    return `P${sec.startPage}`;
  }
  return `P${sec.startPage}–P${sec.endPage}`;
}

interface ChapterSectionSelectorPanelProps {
  sections: DocumentChapterSection[];
  selectedIds: string[];
  onChangeSelectedIds: (nextIds: string[]) => void;
  totalCharCount: number;
}

const ChapterSectionSelectorPanel: React.FC<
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

export function CurriculumView({
  initialCourseId,
  onNavigate,
}: CurriculumViewProps) {
  const {
    state,
    isElectron,
    isScanningVault,
    todayKey,
    todayWorkload,
    sevenDayWorkload,
    overdueTasks,
    dueNodes,
    selectedCourseId,
    setSelectedCourseId,
    isGeneratingCourse,
    addCustomCourse,
    updateCourse,
    updateNodeNotes,
    deleteCourse,
    generateSchedule,
    rescheduleOverdue,
    addManualTask,
    startFocusTask,
    startQuickFocus,
    toggleTaskComplete,
    startAfterClassQuiz,
    startMistakeDrill,
    addCustomFlashcard,
    selectAndMountLocalFolder,
    mountWebDirectoryFiles,
    rescanLocalFolder,
    disconnectLocalFolder,
    readLocalVaultFileContent,
    importLocalVaultFileAsCourse,
    startQuizFromLocalVaultFile,
    syncNotesToLocalFolder,
    openLocalVaultInExplorer,
    installedArsenalPacks,
    ragStats,
    isIndexingRag,
    rebuildLocalRagIndex,
    searchLocalRag,
    pushToast,
  } = useStudyStore();

  const [vaultTab, setVaultTab] = useState<VaultTab>('tree');
  const [bioLabSubTab, setBioLabSubTab] = useState<BioLabSubTab>('pathway');
  const [lab3dSubTab, setLab3dSubTab] = useState<Lab3dSubTab>('math3d');
  const [feynmanNode, setFeynmanNode] = useState<KnowledgeNode | null>(null);
  const [arsenalModalOpen, setArsenalModalOpen] = useState(false);
  const [inlineRagQuery, setInlineRagQuery] = useState('');
  const [selectedMultiSolIdxByNode, setSelectedMultiSolIdxByNode] = useState<
    Record<string, number>
  >({});

  // Cross-component deep links from CommandPalette (⌘K) for Arsenal & Local RAG
  useEffect(() => {
    const onOpenArsenal = () => setArsenalModalOpen(true);
    const onOpenRag = (event: Event) => {
      const detail = (event as CustomEvent<{ query?: string }>).detail;
      setVaultTab('local_folder');
      if (detail?.query) {
        setInlineRagQuery(detail.query);
      }
    };

    window.addEventListener('qh:open-arsenal-modal', onOpenArsenal);
    window.addEventListener('qh:open-curriculum-rag', onOpenRag);

    try {
      if (sessionStorage.getItem('qh_open_arsenal_modal') === '1') {
        sessionStorage.removeItem('qh_open_arsenal_modal');
        setArsenalModalOpen(true);
      }
      const pendingRag = sessionStorage.getItem('qh_curriculum_rag_query');
      if (pendingRag) {
        sessionStorage.removeItem('qh_curriculum_rag_query');
        setVaultTab('local_folder');
        setInlineRagQuery(pendingRag);
      }
    } catch {
      // Ignore restricted storage
    }

    return () => {
      window.removeEventListener('qh:open-arsenal-modal', onOpenArsenal);
      window.removeEventListener('qh:open-curriculum-rag', onOpenRag);
    };
  }, []);

  const inlineRagHits = useMemo(() => {
    const q = inlineRagQuery.trim();
    if (q.length < 2) return [];
    return searchLocalRag(q, 6);
  }, [inlineRagQuery, searchLocalRag, ragStats.totalChunks, ragStats.lastIndexedAt]);

  const currentStage: StudyStage =
    state.studentProfile.studyStage ?? 'foundation';
  const stageMeta = STUDY_STAGE_META[currentStage];

  // Sync external course selection
  useEffect(() => {
    if (
      initialCourseId &&
      state.courses.some((c) => c.id === initialCourseId)
    ) {
      setSelectedCourseId(initialCourseId);
    }
  }, [initialCourseId, state.courses, setSelectedCourseId]);

  const activeCourseId = useMemo(() => {
    if (
      selectedCourseId &&
      state.courses.some((c) => c.id === selectedCourseId)
    ) {
      return selectedCourseId;
    }
    return state.courses[0]?.id ?? null;
  }, [selectedCourseId, state.courses]);

  const activeCourse: Course | null = useMemo(
    () => state.courses.find((c) => c.id === activeCourseId) ?? null,
    [state.courses, activeCourseId]
  );

  const activeCourseNodes = useMemo(
    () => state.nodes.filter((n) => n.courseId === activeCourseId),
    [state.nodes, activeCourseId]
  );

  const [selectedDay, setSelectedDay] = useState<string>(todayKey);
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savedNoteNodeId, setSavedNoteNodeId] = useState<string | null>(null);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<
    string | null
  >(null);
  const [scheduleBanner, setScheduleBanner] = useState<string | null>(null);

  // Inline course settings editor (allows editing any of the 4 Kaoyan courses)
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editCourseDailyMinutes, setEditCourseDailyMinutes] = useState(60);
  const [editCourseTargetMastery, setEditCourseTargetMastery] = useState(85);
  const [editCourseDesc, setEditCourseDesc] = useState('');

  // Add Custom Course Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [courseName, setCourseName] = useState('');
  const [courseCategory, setCourseCategory] =
    useState<CourseCategory>('kaoyan_major');
  const [examDate, setExamDate] = useState(
    () => state.studentProfile.examTargetDate || addDays(todayKey, 358)
  );
  const [dailyMinutes, setDailyMinutes] = useState(60);
  const [syllabusText, setSyllabusText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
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

  // Resource Vault Tab 2: Math II Formula Sheet states
  const [formulaSearch, setFormulaSearch] = useState('');
  const [formulaChapterFilter, setFormulaChapterFilter] =
    useState<string>('all');
  const [formulaFiveStarOnly, setFormulaFiveStarOnly] = useState(false);
  const [addedFormulaIds, setAddedFormulaIds] = useState<
    Record<string, boolean>
  >({});

  // Resource Vault Tab 3: English I Long Sentences states
  const [sentenceSearch, setSentenceSearch] = useState('');
  const [sentenceDifficultyFilter, setSentenceDifficultyFilter] = useState<
    'all' | 3 | 4 | 5
  >('all');
  const [sentenceTopicFilter, setSentenceTopicFilter] = useState<string>('all');
  const [hideTranslations, setHideTranslations] = useState(false);
  const [revealedTranslationIds, setRevealedTranslationIds] = useState<
    Record<string, boolean>
  >({});

  // Resource Vault Tab 4: English I Essay Templates states
  const [essayKind, setEssayKind] = useState<'part_a' | 'part_b'>('part_a');
  const [selectedEssayId, setSelectedEssayId] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Resource Vault Tab 5: Local Study Folder Vault states
  const webFolderInputRef = useRef<HTMLInputElement | null>(null);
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
        const hay = `${file.name} ${file.relativePath} ${file.folderGroup}`.toLowerCase();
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
    const res = mountWebDirectoryFiles(rootName, filesArr);
    e.target.value = '';
    setVaultGroupFilter('all');
    setVaultSyncNotice(null);
    if (res.files.length > 0) {
      void handleSelectVaultFile(res.files[0]);
    }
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

  // Notify ToastViewport when right slide-over drawer opens/closes so toast never overlaps footer
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('qh:drawer-state', { detail: { open: drawerOpen } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('qh:drawer-state', { detail: { open: false } })
      );
    };
  }, [drawerOpen]);

  // Expand the first node by default when switching course
  useEffect(() => {
    if (activeCourseNodes.length > 0) {
      setExpandedNodeId((prev) =>
        activeCourseNodes.some((n) => n.id === prev)
          ? prev
          : activeCourseNodes[0].id
      );
    } else {
      setExpandedNodeId(null);
    }
    setEditingCourseId(null);
  }, [activeCourseId, activeCourseNodes]);

  const selectedDayTasks = useMemo(
    () =>
      state.tasks.filter(
        (t) => t.date === selectedDay && t.status !== 'skipped'
      ),
    [state.tasks, selectedDay]
  );

  const courseStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        nodeCount: number;
        avgMastery: number;
        dueCount: number;
        mistakeCount: number;
      }
    >();
    for (const c of state.courses) {
      const nodes = state.nodes.filter((n) => n.courseId === c.id);
      const avgMastery =
        nodes.length > 0
          ? Math.round(
              nodes.reduce((sum, n) => sum + n.mastery, 0) / nodes.length
            )
          : 0;
      const dueCount = nodes.filter((n) => isNodeDue(n)).length;
      const mistakeCount = state.mistakes.filter(
        (m) => m.courseId === c.id && !m.resolved
      ).length;
      map.set(c.id, {
        nodeCount: nodes.length,
        avgMastery,
        dueCount,
        mistakeCount,
      });
    }
    return map;
  }, [state.courses, state.nodes, state.mistakes]);

  const maxWorkloadMinutes = useMemo(() => {
    const budget = state.supervision.dailyBudgetMinutes || 240;
    const peak = Math.max(
      budget,
      ...sevenDayWorkload.map((d) => d.plannedMinutes)
    );
    return Math.ceil(peak / 30) * 30;
  }, [sevenDayWorkload, state.supervision.dailyBudgetMinutes]);

  const handleOpenDrawer = (presetCategory?: CourseCategory) => {
    setFormError(null);
    setImportPreview(null);
    if (presetCategory) {
      setCourseCategory(presetCategory);
    }
    setDrawerOpen(true);
  };

  const handleResetDrawerForm = () => {
    setCourseName('');
    setCourseCategory('kaoyan_major');
    setExamDate(state.studentProfile.examTargetDate || addDays(todayKey, 358));
    setDailyMinutes(60);
    setSyllabusText('');
    setUploadedFileName(null);
    setParsedDoc(null);
    setSelectedDrawerChapterIds([]);
    setIsParsingFile(false);
    setIsDraggingFile(false);
    setShowAllParsedChapters(false);
    setFormError(null);
    setImportPreview(null);
  };

  const handleStartEditCourse = (course: Course) => {
    setEditingCourseId(course.id);
    setEditCourseDailyMinutes(course.dailyMinutes ?? 60);
    setEditCourseTargetMastery(course.targetMastery ?? 85);
    setEditCourseDesc(course.description);
  };

  const handleSaveCourseEdit = (courseId: string) => {
    updateCourse(courseId, {
      dailyMinutes: editCourseDailyMinutes,
      targetMastery: editCourseTargetMastery,
      description: editCourseDesc.trim() || undefined,
    });
    setEditingCourseId(null);
  };

  const processUploadedFile = async (file: File) => {
    setIsParsingFile(true);
    setFormError(null);
    setShowAllParsedChapters(false);
    try {
      const parsed = await parseUploadedDocument(file);
      if (!parsed.extractedText.trim()) {
        setFormError(
          `文件「${file.name}」未提取到可用文本内容（若是纯图片扫描版 PDF，建议先 OCR 或粘贴目录文本）。`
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
        const baseName = file.name.replace(/\.(pdf|md|markdown|txt)$/i, '');
        setCourseName(baseName);
      }
      pushToast({
        kind: 'success',
        title: `已解析 ${parsed.fileType.toUpperCase()} 文档`,
        detail: `${parsed.fileName} · ${parsed.pageCount} 页 · ${parsed.charCount.toLocaleString()} 字符 · 识别 ${parsed.detectedChapters.length} 个章节`,
      });
    } catch (err) {
      setParsedDoc(null);
      setUploadedFileName(null);
      setFormError(
        err instanceof Error
          ? err.message
          : '文档解析失败，请检查文件是否为有效的 .pdf / .md / .txt 文件'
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
      setFormError('请输入章节要点、粘贴考纲，或上传 .pdf / .md / .txt 文档');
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
      setImportPreview(result);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : '拆解失败，请稍后重试'
      );
    }
  };

  const copyTextToClipboard = async (key: string, text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      pushToast({
        kind: 'warning',
        title: '复制失败',
        detail: '当前环境未授予剪贴板权限，请手动选中复制。',
      });
    }
  };

  // Vault Tab 2 derived data: Math II Formulas
  const formulaChapters = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of state.formulas) {
      counts.set(f.chapter, (counts.get(f.chapter) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([chapter, count]) => ({
      chapter,
      count,
    }));
  }, [state.formulas]);

  const customFlashcardFronts = useMemo(
    () =>
      new Set(
        state.flashcards
          .filter((c) => c.deck === 'custom')
          .map((c) => c.front.trim())
      ),
    [state.flashcards]
  );

  const filteredFormulas = useMemo(() => {
    const q = formulaSearch.trim().toLowerCase();
    return state.formulas.filter((f) => {
      if (formulaChapterFilter !== 'all' && f.chapter !== formulaChapterFilter)
        return false;
      if (formulaFiveStarOnly && f.importance < 5) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.chapter.toLowerCase().includes(q) ||
        f.latex.toLowerCase().includes(q) ||
        f.usageTip.toLowerCase().includes(q) ||
        (f.pitfall && f.pitfall.toLowerCase().includes(q))
      );
    });
  }, [
    state.formulas,
    formulaSearch,
    formulaChapterFilter,
    formulaFiveStarOnly,
  ]);

  const handleAddFormulaToFlashcard = (formula: FormulaItem) => {
    if (
      addedFormulaIds[formula.id] ||
      customFlashcardFronts.has(formula.name.trim())
    ) {
      return;
    }
    addCustomFlashcard({
      deck: 'custom',
      courseId: formula.courseId,
      front: formula.name,
      back: formula.pitfall
        ? `${formula.usageTip}\n易错陷阱：${formula.pitfall}`
        : formula.usageTip,
      latex: formula.latex,
      frequency: formula.importance,
      tags: [formula.chapter, '数二公式宝典'],
    });
    setAddedFormulaIds((prev) => ({ ...prev, [formula.id]: true }));
  };

  // Vault Tab 3 derived data: English I Long Sentences
  const sentenceTopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of state.longSentences) {
      const topic = item.source.split('·')[0].trim();
      counts.set(topic, (counts.get(topic) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([topic, count]) => ({ topic, count }))
      .slice(0, 10);
  }, [state.longSentences]);

  const filteredSentences = useMemo(() => {
    const q = sentenceSearch.trim().toLowerCase();
    return state.longSentences.filter((s) => {
      if (
        sentenceDifficultyFilter !== 'all' &&
        s.difficulty !== sentenceDifficultyFilter
      ) {
        return false;
      }
      if (
        sentenceTopicFilter !== 'all' &&
        !s.source.startsWith(sentenceTopicFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.sentence.toLowerCase().includes(q) ||
        s.mainClause.toLowerCase().includes(q) ||
        s.translation.toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q) ||
        s.clauseBreakdown.some((b) => b.toLowerCase().includes(q)) ||
        s.scoringPoints.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [
    state.longSentences,
    sentenceSearch,
    sentenceDifficultyFilter,
    sentenceTopicFilter,
  ]);

  const handleAddSentenceToFlashcard = (item: LongSentenceItem) => {
    const frontText = item.sentence.slice(0, 96) + (item.sentence.length > 96 ? '...' : '');
    addCustomFlashcard({
      deck: 'custom',
      courseId: 'course-eng1',
      front: frontText,
      back: `主干：${item.mainClause}\n译文：${item.translation}`,
      mnemonic: item.scoringPoints.join('；'),
      example: item.sentence,
      exampleZh: item.translation,
      frequency: item.difficulty,
      tags: ['英语一长难句', item.source.split('·')[0].trim()],
    });
  };

  // Vault Tab 4 derived data: English I Essay Templates
  const partATemplates = useMemo(
    () => state.essayTemplates.filter((t) => t.kind === 'part_a'),
    [state.essayTemplates]
  );
  const partBTemplates = useMemo(
    () => state.essayTemplates.filter((t) => t.kind === 'part_b'),
    [state.essayTemplates]
  );
  const visibleEssayTemplates =
    essayKind === 'part_a' ? partATemplates : partBTemplates;
  const activeEssay: EssayTemplateItem | null = useMemo(() => {
    if (visibleEssayTemplates.length === 0) return null;
    return (
      visibleEssayTemplates.find((t) => t.id === selectedEssayId) ??
      visibleEssayTemplates[0]
    );
  }, [visibleEssayTemplates, selectedEssayId]);

  const handleRescheduleOverdue = () => {
    const res = rescheduleOverdue();
    setScheduleBanner(res.summary);
  };

  const handleGenerateSchedule = () => {
    const res = generateSchedule(7);
    setScheduleBanner(res.summary);
  };

  const handleSaveNotes = (node: KnowledgeNode) => {
    const draft = noteDrafts[node.id] ?? node.notes ?? '';
    updateNodeNotes(node.id, draft);
    setSavedNoteNodeId(node.id);
    setTimeout(() => {
      setSavedNoteNodeId((prev) => (prev === node.id ? null : prev));
    }, 2000);
  };

  const handleAddNodeToToday = (node: KnowledgeNode) => {
    addManualTask({
      date: todayKey,
      category: isNodeDue(node) ? 'review' : 'new_learn',
      plannedMinutes: node.estimatedMinutes,
      courseId: node.courseId,
      nodeId: node.id,
      title: `${isNodeDue(node) ? '定向复习' : '深度学习'}：${node.title}`,
      description: node.summary,
      priority: node.mastery < 60 ? 1 : 2,
      scheduledSlot: '今日弹性时段',
    });
    setSelectedDay(todayKey);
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

  return (
    <div className="space-y-6 pb-8">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-medium text-[#1B7F5C]">
              <GraduationCap size={14} weight="duotone" />
              {state.studentProfile.examCohort || '28 考研'} ·{' '}
              {state.studentProfile.targetUniversity || '南京大学'}
              {state.studentProfile.targetMajor || '生物学'}四科路线图
            </span>
            <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-xs font-medium text-[#14241E]">
              当前阶段：{stageMeta.label}
            </span>
            <span className="font-mono-num text-xs text-[#7C8F87]">
              共 {state.courses.length} 门在修 · {state.nodes.length} 个知识节点
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14241E]">
            28 考研课程知识库与资料宝典
          </h1>
          <p className="text-sm text-[#52665E]">
            {stageMeta.focusSummary}；内置数二公式宝典、英语一长难句与大小作文模板，支持 PDF/MD/TXT 考纲解析与费曼 AI 追问。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {vaultTab === 'tree' && (
            <>
              <button
                type="button"
                onClick={handleRescheduleOverdue}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-3.5 py-2 text-sm font-medium transition active:scale-[0.98] ${
                  overdueTasks.length > 0
                    ? 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E] hover:bg-[#FDECC9]'
                    : 'border-[#DCE5DF] bg-white text-[#14241E] hover:bg-[#EFF4F0]'
                }`}
              >
                <ArrowsClockwise size={16} weight="regular" />
                <span>智能重排逾期任务</span>
                {overdueTasks.length > 0 && (
                  <span className="font-mono-num rounded-full bg-[#B4690E] px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {overdueTasks.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleGenerateSchedule}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-sm font-medium text-[#14241E] transition hover:bg-[#EFF4F0] active:scale-[0.98]"
              >
                <CalendarBlank size={16} weight="regular" />
                <span>补全 7 日自动排期</span>
              </button>
            </>
          )}

          <button
            type="button"
            data-testid="curriculum-open-arsenal-btn"
            onClick={() => setArsenalModalOpen(true)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] px-3.5 py-2 text-sm font-semibold text-[#15694B] transition hover:bg-[#D9EFE4] active:scale-[0.98]"
          >
            <Package size={16} weight="duotone" />
            <span>官方超级军火库</span>
            <span className="font-mono-num rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
              {installedArsenalPacks.length}/5
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenDrawer()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98]"
          >
            <Plus size={16} weight="bold" />
            <span>新增自选学习内容</span>
          </button>
        </div>
      </div>

      {/* Top 5-Tab Resource Vault Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#DCE5DF] pb-3">
        {[
          {
            id: 'tree' as VaultTab,
            label: '课程知识树与排期',
            count: state.nodes.length,
            icon: <BookOpen size={16} weight="duotone" />,
          },
          {
            id: 'formulas' as VaultTab,
            label: `数学二公式宝典 (${state.formulas.length})`,
            count: null,
            icon: <MathOperations size={16} weight="duotone" />,
          },
          {
            id: 'sentences' as VaultTab,
            label: `英语一长难句精析 (${state.longSentences.length})`,
            count: null,
            icon: <Translate size={16} weight="duotone" />,
          },
          {
            id: 'essays' as VaultTab,
            label: `英语一大小作文模板 (${state.essayTemplates.length})`,
            count: null,
            icon: <Article size={16} weight="duotone" />,
          },
          {
            id: 'local_folder' as VaultTab,
            label: '本地文件夹',
            count: state.localVaultPath ? localVaultFiles.length : null,
            icon: <FolderOpen size={16} weight="duotone" />,
          },
          {
            id: 'bio_lab' as VaultTab,
            label: '南大生物实验室',
            count: null,
            icon: <Flask size={16} weight="duotone" />,
          },
          {
            id: 'lab_3d' as VaultTab,
            label: '3D 空间与分子实验室',
            count: null,
            icon: <Cube size={16} weight="duotone" />,
          },
        ].map((tab) => {
          const active = vaultTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-vault-tab-btn={tab.id}
              onClick={() => setVaultTab(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-3.5 py-2 text-sm font-medium transition active:scale-[0.98] ${
                active
                  ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white shadow-xs'
                  : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#B9DEC9] hover:text-[#14241E]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== null && (
                <span
                  className={`font-mono-num rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#EFF4F0] text-[#52665E]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ==================================================================== */}
      {/* VAULT TAB 1: 课程知识树与排期                                         */}
      {/* ==================================================================== */}
      {vaultTab === 'tree' && (
        <div className="space-y-6">

      {/* Overdue Alert or Schedule Summary Banner */}
      {(overdueTasks.length > 0 || scheduleBanner) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-[14px] border px-4 py-3 text-sm ${
            overdueTasks.length > 0
              ? 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
              : 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {overdueTasks.length > 0 ? (
              <Warning size={18} weight="duotone" className="shrink-0" />
            ) : (
              <CheckCircle size={18} weight="duotone" className="shrink-0" />
            )}
            <span>
              {overdueTasks.length > 0
                ? `检测到 ${overdueTasks.length} 项逾期未完成任务（累计 ${overdueTasks.reduce(
                    (s, t) => s + t.plannedMinutes,
                    0
                  )} 分钟），建议一键顺延分摊至未来 7 天低负荷时段。`
                : scheduleBanner}
            </span>
          </div>
          {overdueTasks.length > 0 ? (
            <button
              type="button"
              onClick={handleRescheduleOverdue}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#B4690E] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#99570B] active:scale-[0.98]"
            >
              <ArrowsClockwise size={14} weight="bold" />
              <span>立即智能重排</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setScheduleBanner(null)}
              className="rounded-full p-1 text-[#1B7F5C] hover:bg-[#1B7F5C]/10"
              aria-label="关闭提示"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* 7-Day Time-Planning Schedule Bar & Workload Balance Card */}
      <section className="qh-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#14241E]">
              <CalendarBlank
                size={18}
                weight="duotone"
                className="text-[#1B7F5C]"
              />
              <span>未来 7 日考研时间规划日程条与负荷监控</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#52665E]">
              每日学习预算{' '}
              <span className="font-mono-num font-semibold text-[#14241E]">
                {state.supervision.dailyBudgetMinutes} 分钟
              </span>
              ，超载日期自动以琥珀色高亮；点击任意日期查看当日四类排期明细。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#52665E]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#1B7F5C]" />
              已完成 / 正常排期
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#B4690E]" />
              超载告警（超出预算）
            </span>
            <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2.5 py-1 text-[#14241E]">
              今日负荷 {todayWorkload.utilizationPct}% · 待复测{' '}
              {dueNodes.length} 项
            </span>
          </div>
        </div>

        {/* 7-Day Columns */}
        <div className="grid grid-cols-7 gap-2.5">
          {sevenDayWorkload.map((day) => {
            const isSelected = selectedDay === day.date;
            const totalHeightPct = Math.min(
              100,
              Math.round((day.plannedMinutes / maxWorkloadMinutes) * 100)
            );
            const completedHeightPct =
              day.plannedMinutes > 0
                ? Math.min(
                    totalHeightPct,
                    Math.round((day.completedMinutes / maxWorkloadMinutes) * 100)
                  )
                : 0;
            const budgetLinePct = Math.min(
              100,
              Math.round((day.budgetMinutes / maxWorkloadMinutes) * 100)
            );
            const overloadDiff = day.plannedMinutes - day.budgetMinutes;

            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDay(day.date)}
                className={`group flex flex-col rounded-[12px] border p-3 text-left transition active:scale-[0.99] ${
                  isSelected
                    ? day.overloaded
                      ? 'border-[#B4690E] bg-[#FEF6E7] ring-1 ring-[#B4690E]/20'
                      : 'border-[#1B7F5C] bg-[#E7F4EE]/60 ring-1 ring-[#1B7F5C]/20'
                    : day.overloaded
                      ? 'border-[#F2D6A2] bg-[#FEF6E7]/65 hover:border-[#B4690E]'
                      : 'border-[#DCE5DF] bg-[#F7F9F7] hover:border-[#B9DEC9] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-semibold text-[#14241E]">
                    {day.label}
                  </span>
                  {day.overloaded && (
                    <span className="font-mono-num shrink-0 rounded-full bg-[#B4690E] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      +{overloadDiff}m
                    </span>
                  )}
                </div>

                {/* Vertical Workload Bar */}
                <div className="relative my-3 h-20 w-full overflow-hidden rounded-[8px] border border-[#DCE5DF] bg-white">
                  <div
                    className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-[#7C8F87]/70"
                    style={{ bottom: `${budgetLinePct}%` }}
                  />
                  <div
                    className={`absolute inset-x-1.5 bottom-0 rounded-t-[5px] transition-all duration-300 ${
                      day.overloaded ? 'bg-[#F2D6A2]' : 'bg-[#B9DEC9]'
                    }`}
                    style={{
                      height: `${Math.max(day.plannedMinutes > 0 ? 8 : 0, totalHeightPct)}%`,
                    }}
                  />
                  {completedHeightPct > 0 && (
                    <div
                      className={`absolute inset-x-1.5 bottom-0 rounded-t-[5px] transition-all duration-300 ${
                        day.overloaded ? 'bg-[#B4690E]' : 'bg-[#1B7F5C]'
                      }`}
                      style={{ height: `${completedHeightPct}%` }}
                    />
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-1">
                  <span
                    className={`font-mono-num text-xs font-semibold ${
                      day.overloaded ? 'text-[#B4690E]' : 'text-[#14241E]'
                    }`}
                  >
                    {day.plannedMinutes}m
                  </span>
                  <span className="font-mono-num text-[11px] text-[#7C8F87]">
                    {day.taskCount} 项
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Day Task Preview Strip */}
        <div className="mt-4 rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#14241E]">
              <ListChecks
                size={15}
                weight="duotone"
                className="text-[#1B7F5C]"
              />
              <span>
                {sevenDayWorkload.find((d) => d.date === selectedDay)?.label ||
                  selectedDay}{' '}
                排期明细（{selectedDay}）
              </span>
            </div>
            <span className="font-mono-num text-xs text-[#52665E]">
              共 {selectedDayTasks.length} 项 · 预计{' '}
              {selectedDayTasks.reduce((s, t) => s + t.plannedMinutes, 0)} 分钟
            </span>
          </div>

          {selectedDayTasks.length === 0 ? (
            <div className="flex items-center justify-between rounded-[10px] border border-dashed border-[#DCE5DF] bg-white px-4 py-3 text-xs text-[#7C8F87]">
              <span>
                该日暂无已排期任务，可点击右上角“补全 7 日自动排期”智能填充。
              </span>
              <button
                type="button"
                onClick={handleGenerateSchedule}
                className="whitespace-nowrap font-medium text-[#1B7F5C] hover:underline"
              >
                立即排期
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {selectedDayTasks.map((task) => {
                const cat = TASK_CATEGORY_META[task.category];
                const course = state.courses.find(
                  (c) => c.id === task.courseId
                );
                const isDone = task.status === 'completed';
                return (
                  <div
                    key={task.id}
                    className={`flex items-center justify-between gap-3 rounded-[10px] border px-3 py-2.5 transition ${
                      isDone
                        ? 'border-[#DCE5DF] bg-[#EFF4F0] opacity-75'
                        : 'border-[#DCE5DF] bg-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${cat.bg} ${cat.text} ${cat.border}`}
                        >
                          {cat.label}
                        </span>
                        {course && (
                          <span className="truncate text-[11px] font-medium text-[#52665E]">
                            {course.shortName}
                          </span>
                        )}
                        {task.scheduledSlot && (
                          <span className="font-mono-num text-[11px] text-[#7C8F87]">
                            {task.scheduledSlot}
                          </span>
                        )}
                      </div>
                      <div
                        className={`mt-1 text-xs font-medium leading-snug ${
                          isDone
                            ? 'text-[#7C8F87] line-through'
                            : 'text-[#14241E]'
                        }`}
                      >
                        <MathText text={task.title} />
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono-num text-xs text-[#52665E]">
                        {task.plannedMinutes}m
                      </span>
                      {!isDone && selectedDay === todayKey && (
                        <button
                          type="button"
                          onClick={() => {
                            startFocusTask(task.id);
                            onNavigate?.('dashboard');
                          }}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] bg-[#E7F4EE] px-2 py-1 text-[11px] font-medium text-[#1B7F5C] transition hover:bg-[#1B7F5C] hover:text-white"
                          title="开始专注该任务"
                        >
                          <Play size={11} weight="fill" />
                          <span>专注</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleTaskComplete(task.id)}
                        className={`rounded-[8px] border p-1 transition ${
                          isDone
                            ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                            : 'border-[#DCE5DF] bg-white text-[#7C8F87] hover:border-[#1B7F5C] hover:text-[#1B7F5C]'
                        }`}
                        title={isDone ? '取消完成' : '标记完成'}
                      >
                        <CheckCircle
                          size={14}
                          weight={isDone ? 'fill' : 'regular'}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 28 Kaoyan Nanjing University Biology 4-Course Roadmap Cards */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#14241E]">
            <BookOpen size={18} weight="duotone" className="text-[#1B7F5C]" />
            <span>
              28 考研四科路线图（数学二 78%高数/22%线代 · 英语一 · 南大生物学 · 政治）
            </span>
          </h2>
          <span className="text-xs text-[#7C8F87]">
            点击任意科目切换下方知识点树与公式笔记，四科均支持编辑参数或导入大纲
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {state.courses.map((course) => {
            const selected = course.id === activeCourseId;
            const stats = courseStatsMap.get(course.id) ?? {
              nodeCount: 0,
              avgMastery: 0,
              dueCount: 0,
              mistakeCount: 0,
            };
            const daysLeft = course.examDate
              ? daysBetween(todayKey, course.examDate)
              : null;
            const role = getKaoyanCourseRole(course.category, currentStage);

            return (
              <div
                key={course.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedCourseId(course.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedCourseId(course.id);
                  }
                }}
                className={`relative flex flex-col justify-between rounded-[14px] border p-4 text-left transition ${
                  selected
                    ? 'border-[#1B7F5C] bg-[#E7F4EE]/55 shadow-xs ring-1 ring-[#1B7F5C]/20'
                    : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#52665E]">
                      {COURSE_CATEGORY_LABELS[course.category] || '自选拓展'}
                    </span>

                    {daysLeft !== null && daysLeft >= 0 ? (
                      <span className="font-mono-num shrink-0 rounded-full bg-[#EFF4F0] px-2 py-0.5 text-[11px] font-medium text-[#14241E]">
                        距考 {daysLeft} 天
                      </span>
                    ) : (
                      <span className="shrink-0 text-[11px] text-[#7C8F87]">
                        自主节奏
                      </span>
                    )}
                  </div>

                  {/* Kaoyan Stage Positioning Pill */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                        role.tone === 'primary'
                          ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]'
                          : role.tone === 'secondary'
                            ? 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                            : 'border-[#DCE5DF] bg-[#EFF4F0] text-[#52665E]'
                      }`}
                    >
                      {role.label}
                    </span>
                    {course.weight > 1.05 && (
                      <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#52665E]">
                        权重 ×{course.weight.toFixed(1)}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[#14241E]">
                      {course.shortName}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#52665E]">
                      {course.description}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#52665E]">综合掌握度</span>
                    <span className="font-mono-num font-semibold text-[#14241E]">
                      {stats.avgMastery}% / 目标 {course.targetMastery}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFF4F0]">
                    <div
                      className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
                      style={{ width: `${Math.min(100, stats.avgMastery)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[11px] text-[#7C8F87]">
                    <span className="font-mono-num">
                      {stats.nodeCount} 节点 · {course.dailyMinutes || 45}m/天
                    </span>
                    <div className="flex items-center gap-2">
                      {stats.dueCount > 0 && (
                        <span className="font-mono-num text-[#B4690E]">
                          待复习 {stats.dueCount}
                        </span>
                      )}
                      {stats.mistakeCount > 0 && (
                        <span className="font-mono-num text-[#C43131]">
                          错题 {stats.mistakeCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Course Knowledge Node Tree & Formula Notes Editor */}
      {activeCourse && (
        <section className="qh-card overflow-hidden">
          {/* Course Detail Banner */}
          <div className="border-b border-[#DCE5DF] bg-[#F7F9F7] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-[#14241E]">
                    {activeCourse.name}
                  </h2>
                  {activeCourse.semester && (
                    <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-xs text-[#52665E]">
                      {activeCourse.semester}
                    </span>
                  )}
                  <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-medium text-[#1B7F5C]">
                    {getKaoyanCourseRole(activeCourse.category, currentStage).label}
                  </span>
                </div>
                <p className="text-xs text-[#52665E]">
                  {activeCourse.instructor
                    ? `${activeCourse.instructor} · `
                    : ''}
                  每日建议投入{' '}
                  <span className="font-mono-num font-medium text-[#14241E]">
                    {activeCourse.dailyMinutes || 45} 分钟
                  </span>
                  {activeCourse.examDate
                    ? ` · 28 考研初试日 ${activeCourse.examDate}`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    editingCourseId === activeCourse.id
                      ? setEditingCourseId(null)
                      : handleStartEditCourse(activeCourse)
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0] active:scale-[0.98]"
                >
                  <SlidersHorizontal size={14} className="text-[#1B7F5C]" />
                  <span>
                    {editingCourseId === activeCourse.id
                      ? '收起编辑'
                      : '编辑本课配置'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenDrawer(activeCourse.category)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/70 px-3 py-1.5 text-xs font-medium text-[#1B7F5C] transition hover:bg-[#E7F4EE] active:scale-[0.98]"
                >
                  <UploadSimple size={14} />
                  <span>导入大纲扩编</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    startQuickFocus(activeCourse.id);
                    onNavigate?.('dashboard');
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0] active:scale-[0.98]"
                >
                  <Play size={14} weight="fill" className="text-[#1B7F5C]" />
                  <span>专注本课程</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    startMistakeDrill(activeCourse.id);
                    onNavigate?.('exam', { examTab: 'mistakes' });
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0] active:scale-[0.98]"
                >
                  <Target
                    size={14}
                    weight="duotone"
                    className="text-[#C43131]"
                  />
                  <span>本课错题专练</span>
                </button>

                {activeCourse.category === 'custom' &&
                  (confirmDeleteCourseId === activeCourse.id ? (
                    <div className="flex items-center gap-1.5 rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-1">
                      <span className="text-xs font-medium text-[#C43131]">
                        确认删除？
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          deleteCourse(activeCourse.id);
                          setConfirmDeleteCourseId(null);
                        }}
                        className="rounded-[6px] bg-[#C43131] px-2 py-0.5 text-xs font-medium text-white"
                      >
                        删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCourseId(null)}
                        className="rounded-[6px] px-1.5 py-0.5 text-xs text-[#52665E]"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCourseId(activeCourse.id)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-xs text-[#7C8F87] transition hover:border-[#F3BEBE] hover:bg-[#FCECEC] hover:text-[#C43131]"
                      title="移除自选课程"
                    >
                      <Trash size={14} />
                      <span>移除</span>
                    </button>
                  ))}
              </div>
            </div>

            {/* Inline Course Budget & Goal Editor */}
            {editingCourseId === activeCourse.id && (
              <div className="mt-4 grid grid-cols-1 gap-3 rounded-[12px] border border-[#DCE5DF] bg-white p-4 md:grid-cols-12">
                <div className="space-y-1 md:col-span-3">
                  <label className="text-[11px] font-semibold text-[#52665E]">
                    每日投入预算（分钟）
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    step={5}
                    value={editCourseDailyMinutes}
                    onChange={(e) =>
                      setEditCourseDailyMinutes(
                        Math.max(15, Number(e.target.value) || 15)
                      )
                    }
                    className="qh-focus-ring font-mono-num w-full rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs text-[#14241E]"
                  />
                </div>
                <div className="space-y-1 md:col-span-3">
                  <label className="text-[11px] font-semibold text-[#52665E]">
                    目标掌握度（%）
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    step={5}
                    value={editCourseTargetMastery}
                    onChange={(e) =>
                      setEditCourseTargetMastery(
                        Math.min(100, Math.max(50, Number(e.target.value) || 80))
                      )
                    }
                    className="qh-focus-ring font-mono-num w-full rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs text-[#14241E]"
                  />
                </div>
                <div className="space-y-1 md:col-span-4">
                  <label className="text-[11px] font-semibold text-[#52665E]">
                    当前阶段定位说明
                  </label>
                  <input
                    type="text"
                    value={editCourseDesc}
                    onChange={(e) => setEditCourseDesc(e.target.value)}
                    className="qh-focus-ring w-full rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs text-[#14241E]"
                  />
                </div>
                <div className="flex items-end justify-end gap-2 md:col-span-2">
                  <button
                    type="button"
                    onClick={() => handleSaveCourseEdit(activeCourse.id)}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] bg-[#1B7F5C] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#15694B]"
                  >
                    <FloppyDisk size={13} />
                    <span>保存配置</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Knowledge Nodes List */}
          <div>
            {activeCourseNodes.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#7C8F87]">
                该课程暂无知识点，可点击右上角“新增自选学习内容”通过 AI 拆解导入。
              </div>
            ) : (
              activeCourseNodes.map((node, index) => {
                const isExpanded = expandedNodeId === node.id;
                const reviewInfo = formatReviewCountdown(
                  node.fsrs.nextReviewAt
                );
                const retrievabilityPct = Math.round(
                  calculateRetrievability(node.fsrs) * 100
                );
                const masteryTone = getMasteryTone(node.mastery);
                const nodeQuestionsCount = state.questions.filter(
                  (q) => q.nodeId === node.id
                ).length;
                const nodeMultiSolQuestions = state.questions.filter(
                  (q) => q.nodeId === node.id && Boolean(q.multiSolution)
                );
                const activeMultiIdx = Math.min(
                  selectedMultiSolIdxByNode[node.id] ?? 0,
                  Math.max(0, nodeMultiSolQuestions.length - 1)
                );
                const activeMultiQuestion =
                  nodeMultiSolQuestions[activeMultiIdx] ?? null;
                const currentDraft = noteDrafts[node.id] ?? node.notes ?? '';
                const hasNoteChanges = currentDraft !== (node.notes ?? '');
                const hasMechanismVideo = Boolean(MECHANISM_VIDEO_BY_NODE[node.id]);

                return (
                  <div
                    key={node.id}
                    data-node-id={node.id}
                    className="border-t border-[#DCE5DF] p-5 transition first:border-t-0 hover:bg-[#F7F9F7]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      {/* Left: Index + Node Identity */}
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#EFF4F0] text-xs font-semibold text-[#14241E]">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                            {node.chapter}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              reviewInfo.due
                                ? 'border border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                                : 'border border-[#DCE5DF] bg-white text-[#52665E]'
                            }`}
                          >
                            {reviewInfo.label}
                          </span>
                          {hasMechanismVideo && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedNodeId(isExpanded ? null : node.id)
                              }
                              data-mechanism-video-badge={node.id}
                              title="展开查看本考点机理循环微动画"
                              className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B] transition hover:bg-[#1B7F5C] hover:text-white whitespace-nowrap"
                            >
                              <FilmSlate size={12} weight="duotone" />
                              <span>机理微动画</span>
                            </button>
                          )}
                          <span className="font-mono-num inline-flex items-center gap-1 text-xs text-[#7C8F87]">
                            <Clock size={13} />
                            {node.estimatedMinutes} 分钟
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs text-[#7C8F87]">
                            <span>难度</span>
                            <span className="inline-flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((lv) => (
                                <span
                                  key={lv}
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    lv <= node.difficulty
                                      ? 'bg-[#1B7F5C]'
                                      : 'bg-[#DCE5DF]'
                                  }`}
                                />
                              ))}
                            </span>
                          </span>
                        </div>

                        <h3 className="text-base font-semibold text-[#14241E]">
                          <MathText text={node.title} />
                        </h3>

                        <div className="text-xs leading-relaxed text-[#52665E]">
                          <MathText text={node.summary} />
                        </div>

                        {/* Mastery + FSRS Row */}
                        <div className="flex flex-wrap items-center gap-4 pt-1">
                          <div className="flex items-center gap-2.5">
                            <span className="text-xs text-[#52665E]">
                              掌握度
                            </span>
                            <div className="h-2 w-28 overflow-hidden rounded-full bg-[#EFF4F0]">
                              <div
                                className={`h-full rounded-full transition-all ${masteryTone.bar}`}
                                style={{ width: `${node.mastery}%` }}
                              />
                            </div>
                            <span
                              className={`font-mono-num rounded-full px-2 py-0.5 text-xs font-semibold ${masteryTone.badgeBg} ${masteryTone.text}`}
                            >
                              {node.mastery}%
                            </span>
                          </div>

                          <div className="font-mono-num flex flex-wrap items-center gap-3 text-xs text-[#7C8F87]">
                            <span>
                              FSRS 记忆留存{' '}
                              <strong className="text-[#14241E]">
                                {retrievabilityPct}%
                              </strong>
                            </span>
                            <span>
                              稳定度 S=
                              <strong className="text-[#14241E]">
                                {node.fsrs.stability.toFixed(1)}d
                              </strong>
                            </span>
                            <span>
                              复习 {node.fsrs.reps} 次 / 遗忘 {node.fsrs.lapses}{' '}
                              次
                            </span>
                            <span>题库 {nodeQuestionsCount} 题</span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddNodeToToday(node)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-2 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0] active:scale-[0.98]"
                        >
                          <Plus size={14} />
                          <span>排入今日</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setFeynmanNode(node)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-2 text-xs font-medium text-[#1B7F5C] transition hover:bg-[#1B7F5C] hover:text-white active:scale-[0.98]"
                        >
                          <Brain size={14} weight="duotone" />
                          <span>费曼 AI 追问</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            startAfterClassQuiz(node.id);
                            onNavigate?.('exam', { examTab: 'after_class' });
                          }}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#15694B] active:scale-[0.98]"
                        >
                          <Lightning size={14} weight="fill" />
                          <span>去随堂练习</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedNodeId(isExpanded ? null : node.id)
                          }
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-2 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
                          aria-expanded={isExpanded}
                        >
                          <span>{isExpanded ? '收起笔记' : '要点与笔记'}</span>
                          {isExpanded ? (
                            <CaretUp size={13} />
                          ) : (
                            <CaretDown size={13} />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expanded Details & KaTeX Notes Editor */}
                    {isExpanded && (
                      <div className="mt-4 grid grid-cols-1 gap-4 rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-4 lg:grid-cols-12">
                        {/* Key Points & KaTeX Formulas */}
                        <div className="space-y-3 lg:col-span-7">
                          <div>
                            <h4 className="text-xs font-semibold tracking-wide text-[#14241E]">
                              核心知识要点
                            </h4>
                            <ul className="mt-2 space-y-1.5">
                              {node.keyPoints.map((kp, i) => (
                                <li
                                  key={i}
                                  className="flex items-start gap-2 text-xs leading-relaxed text-[#14241E]"
                                >
                                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1B7F5C]" />
                                  <span className="min-w-0 flex-1">
                                    <MathText text={kp} />
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          {node.formulasOrTerms &&
                            node.formulasOrTerms.length > 0 && (
                              <div>
                                <h4 className="text-xs font-semibold text-[#52665E]">
                                  关键公式与核心术语（KaTeX 渲染）
                                </h4>
                                <div className="mt-1.5 flex flex-wrap gap-2">
                                  {node.formulasOrTerms.map((term, i) => (
                                    <span
                                      key={i}
                                      className="rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-xs text-[#14241E]"
                                    >
                                      <MathText text={term} />
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                        </div>

                        {/* Notes Viewer (KaTeX) + Markdown/LaTeX Editor */}
                        <div className="flex flex-col space-y-2.5 lg:col-span-5">
                          <div className="flex items-center justify-between">
                            <label
                              htmlFor={`notes-${node.id}`}
                              className="flex items-center gap-1.5 text-xs font-semibold text-[#14241E]"
                            >
                              <PencilSimple
                                size={14}
                                className="text-[#1B7F5C]"
                              />
                              <span>个人公式笔记与易错标注</span>
                            </label>
                            {savedNoteNodeId === node.id && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1B7F5C]">
                                <CheckCircle size={13} weight="fill" />
                                已保存
                              </span>
                            )}
                          </div>

                          {/* Rendered KaTeX Preview of Current Notes */}
                          {currentDraft.trim().length > 0 && (
                            <div className="rounded-[10px] border border-[#B9DEC9] bg-white p-3 text-xs leading-relaxed text-[#14241E]">
                              <div className="mb-1 text-[10.5px] font-semibold text-[#1B7F5C]">
                                公式与笔记实时预览
                              </div>
                              <MathText text={currentDraft} />
                            </div>
                          )}

                          <textarea
                            id={`notes-${node.id}`}
                            rows={4}
                            value={currentDraft}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({
                                ...prev,
                                [node.id]: e.target.value,
                              }))
                            }
                            placeholder="支持输入 LaTeX 公式（如 $\lim_{x \to 0}\frac{\sin x}{x}=1$）、英语长难句拆解或生化代谢易错点..."
                            className="qh-focus-ring w-full flex-1 resize-y rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs leading-relaxed text-[#14241E] placeholder:text-[#7C8F87]"
                          />
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-[#7C8F87]">
                              支持 $...$ 行内公式与 $$...$$ 块级公式
                            </span>
                            <button
                              type="button"
                              disabled={!hasNoteChanges}
                              onClick={() => handleSaveNotes(node)}
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                                hasNoteChanges
                                  ? 'bg-[#1B7F5C] text-white hover:bg-[#15694B]'
                                  : 'cursor-not-allowed border border-[#DCE5DF] bg-[#EFF4F0] text-[#7C8F87]'
                              }`}
                            >
                              <FloppyDisk size={13} />
                              <span>保存笔记</span>
                            </button>
                          </div>
                        </div>

                        {/* Multi-Solution Mother Question Showcase (考场巧解 / 稳妥通法 / 命题陷阱) */}
                        {activeMultiQuestion?.multiSolution && (
                          <div
                            data-node-multisolution={node.id}
                            className="lg:col-span-12 rounded-[12px] border border-[#B9DEC9] bg-white p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
                                  <Lightning size={12} weight="fill" />
                                  <span>一题多解母题精析</span>
                                </span>
                                <span className="font-mono-num text-[11px] text-[#52665E]">
                                  本考点已收录 {nodeMultiSolQuestions.length} 道母题
                                </span>
                              </div>

                              {nodeMultiSolQuestions.length > 1 && (
                                <div className="flex flex-wrap items-center gap-1">
                                  {nodeMultiSolQuestions.slice(0, 6).map((mq, mIdx) => (
                                    <button
                                      key={mq.id}
                                      type="button"
                                      onClick={() =>
                                        setSelectedMultiSolIdxByNode((prev) => ({
                                          ...prev,
                                          [node.id]: mIdx,
                                        }))
                                      }
                                      className={`font-mono-num rounded-[7px] border px-2 py-0.5 text-[11px] font-semibold transition ${
                                        activeMultiIdx === mIdx
                                          ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                                          : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:border-[#B9DEC9]'
                                      }`}
                                    >
                                      母题 {mIdx + 1}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="rounded-[9px] border border-[#DCE5DF] bg-[#FAFDFB] px-3 py-2 text-xs leading-relaxed text-[#14241E]">
                              <MathText text={activeMultiQuestion.prompt} />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                              <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/60 p-3 space-y-1">
                                <div className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#15694B]">
                                  <Lightning size={13} weight="fill" />
                                  <span>考场巧解</span>
                                </div>
                                <div className="text-xs leading-relaxed text-[#14241E]">
                                  <MathText text={activeMultiQuestion.multiSolution.fastTrick} />
                                </div>
                              </div>

                              <div className="rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3 space-y-1">
                                <div className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#14241E]">
                                  <ShieldCheck size={13} weight="duotone" className="text-[#1B7F5C]" />
                                  <span>稳妥通法</span>
                                </div>
                                <div className="text-xs leading-relaxed text-[#52665E]">
                                  <MathText text={activeMultiQuestion.multiSolution.standardMethod} />
                                </div>
                              </div>

                              <div className="rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] p-3 space-y-1">
                                <div className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#B4690E]">
                                  <Warning size={13} weight="fill" />
                                  <span>命题陷阱</span>
                                </div>
                                <div className="text-xs leading-relaxed text-[#14241E]">
                                  <MathText text={activeMultiQuestion.multiSolution.examTrap} />
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Embedded Mechanism Micro-Animation Card (auto-renders for node-bio-4, node-bio-7, node-m2-8) */}
                        <MechanismVideoCard
                          nodeId={node.id}
                          className="lg:col-span-12"
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* VAULT TAB 2: 数学二公式宝典 (56)                                      */}
      {/* ==================================================================== */}
      {vaultTab === 'formulas' && (
        <div className="space-y-4">
          <div className="qh-card space-y-3.5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[240px] flex-1">
                <MagnifyingGlass
                  size={15}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#7C8F87]"
                />
                <input
                  type="text"
                  value={formulaSearch}
                  onChange={(e) => setFormulaSearch(e.target.value)}
                  placeholder="搜索公式名称、章节、LaTeX 符号、用法技巧或易错陷阱（如 泰勒、拉格朗日、二次型）..."
                  className="qh-focus-ring w-full rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] py-2 pr-3 pl-9 text-sm text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormulaFiveStarOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-2 text-xs font-medium transition ${
                    formulaFiveStarOnly
                      ? 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                      : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                  }`}
                >
                  <Star
                    size={14}
                    weight={formulaFiveStarOnly ? 'fill' : 'regular'}
                    className="text-[#B4690E]"
                  />
                  <span>仅看五星必背</span>
                </button>

                <span className="font-mono-num text-xs text-[#7C8F87]">
                  显示 {filteredFormulas.length} / {state.formulas.length} 条公式
                </span>
              </div>
            </div>

            {/* Chapter Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#DCE5DF] pt-3">
              <button
                type="button"
                onClick={() => setFormulaChapterFilter('all')}
                className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  formulaChapterFilter === 'all'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                    : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
                }`}
              >
                全部章节 ({state.formulas.length})
              </button>
              {formulaChapters.map((item) => (
                <button
                  key={item.chapter}
                  type="button"
                  onClick={() => setFormulaChapterFilter(item.chapter)}
                  className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    formulaChapterFilter === item.chapter
                      ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                      : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
                  }`}
                >
                  {item.chapter} ({item.count})
                </button>
              ))}
            </div>
          </div>

          {filteredFormulas.length === 0 ? (
            <div className="qh-card p-10 text-center">
              <MathOperations
                size={32}
                weight="duotone"
                className="mx-auto text-[#7C8F87]"
              />
              <p className="mt-2 text-sm font-medium text-[#14241E]">
                没有匹配到相关数学二公式
              </p>
              <button
                type="button"
                onClick={() => {
                  setFormulaSearch('');
                  setFormulaChapterFilter('all');
                  setFormulaFiveStarOnly(false);
                }}
                className="mt-3 rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1B7F5C] hover:bg-[#E7F4EE]"
              >
                重置全部筛选
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {filteredFormulas.map((formula) => {
                const isAdded =
                  Boolean(addedFormulaIds[formula.id]) ||
                  customFlashcardFronts.has(formula.name.trim());
                return (
                  <article
                    key={formula.id}
                    className="qh-card flex flex-col justify-between p-5 transition hover:border-[#B9DEC9]"
                  >
                    <div className="space-y-3">
                      {/* Header Row */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                              {formula.chapter}
                            </span>
                            <span
                              className="inline-flex items-center gap-0.5"
                              aria-label={`重要度 ${formula.importance} 星`}
                            >
                              {[1, 2, 3, 4, 5].map((starIdx) => (
                                <Star
                                  key={starIdx}
                                  size={12}
                                  weight={
                                    starIdx <= formula.importance
                                      ? 'fill'
                                      : 'regular'
                                  }
                                  className={
                                    starIdx <= formula.importance
                                      ? 'text-[#B4690E]'
                                      : 'text-[#C6D4CB]'
                                  }
                                />
                              ))}
                            </span>
                          </div>
                          <h3 className="text-base font-semibold text-[#14241E]">
                            <MathText text={formula.name} />
                          </h3>
                        </div>

                        <button
                          type="button"
                          disabled={isAdded}
                          onClick={() => handleAddFormulaToFlashcard(formula)}
                          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] border px-2.5 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                            isAdded
                              ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]'
                              : 'border-[#DCE5DF] bg-white text-[#14241E] hover:border-[#1B7F5C] hover:bg-[#E7F4EE] hover:text-[#1B7F5C]'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check size={13} weight="bold" />
                              <span>已加入闪卡</span>
                            </>
                          ) : (
                            <>
                              <Cards size={13} weight="duotone" />
                              <span>加入自定义闪卡</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Crisp Block KaTeX Equation Box */}
                      <div className="overflow-x-auto rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] px-4 py-3 text-[#14241E]">
                        <MathText text={`$$${formula.latex}$$`} />
                      </div>

                      {/* Usage Tip */}
                      <div className="text-xs leading-relaxed text-[#52665E]">
                        <span className="font-semibold text-[#1B7F5C]">
                          考场用法：
                        </span>
                        <MathText text={formula.usageTip} />
                      </div>

                      {/* Amber Pitfall Callout */}
                      {formula.pitfall && (
                        <div className="flex items-start gap-2 rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] px-3 py-2.5 text-xs leading-relaxed text-[#B4690E]">
                          <Warning
                            size={15}
                            weight="fill"
                            className="mt-0.5 shrink-0 text-[#B4690E]"
                          />
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold">易错陷阱：</span>
                            <MathText text={formula.pitfall} />
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* VAULT TAB 3: 英语一长难句精析 (32)                                    */}
      {/* ==================================================================== */}
      {vaultTab === 'sentences' && (
        <div className="space-y-4">
          <div className="qh-card space-y-3.5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[240px] flex-1">
                <MagnifyingGlass
                  size={15}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#7C8F87]"
                />
                <input
                  type="text"
                  value={sentenceSearch}
                  onChange={(e) => setSentenceSearch(e.target.value)}
                  placeholder="搜索英文原句、主干结构、从句类型、采分点或中文译文..."
                  className="qh-focus-ring w-full rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] py-2 pr-3 pl-9 text-sm text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHideTranslations((v) => !v);
                    setRevealedTranslationIds({});
                  }}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-2 text-xs font-medium transition ${
                    hideTranslations
                      ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                      : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                  }`}
                >
                  {hideTranslations ? (
                    <EyeSlash size={14} weight="duotone" />
                  ) : (
                    <Eye size={14} weight="duotone" />
                  )}
                  <span>
                    {hideTranslations ? '自测模式（译文已隐去）' : '隐去译文自测'}
                  </span>
                </button>
                <span className="font-mono-num text-xs text-[#7C8F87]">
                  显示 {filteredSentences.length} / {state.longSentences.length} 句
                </span>
              </div>
            </div>

            {/* Difficulty + Topic Filters */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[#DCE5DF] pt-3">
              <span className="text-xs font-medium text-[#52665E]">难度：</span>
              {(
                [
                  { id: 'all', label: '全部难度' },
                  { id: 3, label: '3星进阶' },
                  { id: 4, label: '4星高频' },
                  { id: 5, label: '5星压轴' },
                ] as const
              ).map((d) => (
                <button
                  key={String(d.id)}
                  type="button"
                  onClick={() => setSentenceDifficultyFilter(d.id)}
                  className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    sentenceDifficultyFilter === d.id
                      ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                      : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
                  }`}
                >
                  {d.label}
                </button>
              ))}

              <span className="mx-1 h-4 w-px bg-[#DCE5DF]" />

              <button
                type="button"
                onClick={() => setSentenceTopicFilter('all')}
                className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  sentenceTopicFilter === 'all'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                    : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
                }`}
              >
                全部主题
              </button>
              {sentenceTopics.map((t) => (
                <button
                  key={t.topic}
                  type="button"
                  onClick={() => setSentenceTopicFilter(t.topic)}
                  className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    sentenceTopicFilter === t.topic
                      ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                      : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
                  }`}
                >
                  {t.topic}
                </button>
              ))}
            </div>
          </div>

          {filteredSentences.length === 0 ? (
            <div className="qh-card p-10 text-center">
              <Translate
                size={32}
                weight="duotone"
                className="mx-auto text-[#7C8F87]"
              />
              <p className="mt-2 text-sm font-medium text-[#14241E]">
                没有匹配到符合条件的英语一长难句
              </p>
              <button
                type="button"
                onClick={() => {
                  setSentenceSearch('');
                  setSentenceDifficultyFilter('all');
                  setSentenceTopicFilter('all');
                }}
                className="mt-3 rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1B7F5C] hover:bg-[#E7F4EE]"
              >
                重置全部筛选
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSentences.map((item, idx) => {
                const translationVisible =
                  !hideTranslations || Boolean(revealedTranslationIds[item.id]);
                const copyId = `ls-copy-${item.id}`;
                return (
                  <article key={item.id} className="qh-card space-y-3.5 p-5">
                    {/* Top Metadata */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#EFF4F0] text-xs font-semibold text-[#14241E]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-medium text-[#1B7F5C]">
                          {item.source}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((lv) => (
                            <Star
                              key={lv}
                              size={12}
                              weight={lv <= item.difficulty ? 'fill' : 'regular'}
                              className={
                                lv <= item.difficulty
                                  ? 'text-[#B4690E]'
                                  : 'text-[#C6D4CB]'
                              }
                            />
                          ))}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void copyTextToClipboard(copyId, item.sentence)
                          }
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1 text-xs font-medium text-[#52665E] transition hover:border-[#B9DEC9] hover:text-[#1B7F5C]"
                        >
                          {copiedKey === copyId ? (
                            <>
                              <Check size={12} weight="bold" className="text-[#1B7F5C]" />
                              <span className="text-[#1B7F5C]">已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>复制原句</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddSentenceToFlashcard(item)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-xs font-medium text-[#14241E] transition hover:border-[#1B7F5C] hover:bg-[#E7F4EE] hover:text-[#1B7F5C]"
                        >
                          <Cards size={12} weight="duotone" />
                          <span>存为闪卡</span>
                        </button>
                      </div>
                    </div>

                    {/* Original English Sentence */}
                    <p className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] px-4 py-3.5 text-[15px] font-medium leading-[1.85] text-[#14241E]">
                      {item.sentence}
                    </p>

                    {/* Highlighted Main Clause */}
                    <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/70 px-3.5 py-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#1B7F5C]">
                        句子核心主干（Main Clause）
                      </span>
                      <p className="mt-1 font-mono-num text-xs font-semibold leading-relaxed text-[#14241E]">
                        {item.mainClause}
                      </p>
                    </div>

                    {/* Structured Clause Breakdown + Translation */}
                    <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
                      <div className="space-y-1.5 rounded-[10px] border border-[#DCE5DF] bg-white p-3.5 lg:col-span-7">
                        <h4 className="text-xs font-semibold text-[#14241E]">
                          从句与修饰成分拆解
                        </h4>
                        <ul className="space-y-1.5">
                          {item.clauseBreakdown.map((clause, cIdx) => (
                            <li
                              key={cIdx}
                              className="flex items-start gap-2 text-xs leading-relaxed text-[#52665E]"
                            >
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1B7F5C]" />
                              <span>{clause}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="flex flex-col justify-between space-y-2 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 lg:col-span-5">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-semibold text-[#14241E]">
                              参考译文
                            </h4>
                            {hideTranslations && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedTranslationIds((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                                }
                                className="text-[11px] font-medium text-[#1B7F5C] hover:underline"
                              >
                                {translationVisible ? '重新隐藏' : '点击核对译文'}
                              </button>
                            )}
                          </div>
                          {translationVisible ? (
                            <p className="mt-1.5 text-xs leading-[1.8] text-[#14241E]">
                              {item.translation}
                            </p>
                          ) : (
                            <p className="mt-2 rounded-[8px] border border-dashed border-[#C6D4CB] bg-white px-3 py-3 text-center text-xs text-[#7C8F87]">
                              先口头切分主干并尝试直译，再点击右上角「点击核对译文」检验采分点。
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Scoring Points Chips */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] font-semibold text-[#52665E]">
                        考研采分点：
                      </span>
                      {item.scoringPoints.map((pt, pIdx) => (
                        <span
                          key={pIdx}
                          className="rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 text-[11px] font-medium text-[#B4690E]"
                        >
                          {pt}
                        </span>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* VAULT TAB 4: 英语一大小作文模板 (8)                                   */}
      {/* ==================================================================== */}
      {vaultTab === 'essays' && (
        <div className="space-y-4">
          {/* Switchable Part A / Part B Bar */}
          <div className="qh-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEssayKind('part_a');
                  setSelectedEssayId(partATemplates[0]?.id || '');
                }}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-4 py-2 text-sm font-medium transition ${
                  essayKind === 'part_a'
                    ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                    : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white hover:text-[#14241E]'
                }`}
              >
                <Article size={16} weight="duotone" />
                <span>Part A 小作文 ({partATemplates.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEssayKind('part_b');
                  setSelectedEssayId(partBTemplates[0]?.id || '');
                }}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-4 py-2 text-sm font-medium transition ${
                  essayKind === 'part_b'
                    ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                    : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white hover:text-[#14241E]'
                }`}
              >
                <BookOpenText size={16} weight="duotone" />
                <span>Part B 大作文 ({partBTemplates.length})</span>
              </button>
            </div>

            <span className="text-xs text-[#52665E]">
              {essayKind === 'part_a'
                ? '应用文 10 分 · 建议信 / 推荐信 / 通知 / 邀请信标准格式与高分句型'
                : '图画图表大作文 20 分 · 三段五档高分框架与学术论证语料'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left 4 Cols: Template Selector List */}
            <div className="space-y-2.5 lg:col-span-4">
              {visibleEssayTemplates.map((tpl, idx) => {
                const isSelected = activeEssay?.id === tpl.id;
                const wordCount = tpl.sampleEssay
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean).length;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedEssayId(tpl.id)}
                    className={`w-full rounded-[14px] border p-4 text-left transition ${
                      isSelected
                        ? 'border-[#1B7F5C] bg-[#E7F4EE]/70 shadow-xs ring-1 ring-[#1B7F5C]/20'
                        : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#1B7F5C]">
                        {tpl.kind === 'part_a' ? 'Part A 小作文' : 'Part B 大作文'} · #
                        {idx + 1}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#7C8F87]">
                        约 {wordCount} 词
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold leading-snug text-[#14241E]">
                      {tpl.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#52665E]">
                      {tpl.scenario}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Right 8 Cols: Active Essay Template Studio */}
            {activeEssay && (
              <div className="space-y-4 lg:col-span-8">
                <div className="qh-card space-y-5 p-6">
                  {/* Title + Scenario */}
                  <div className="space-y-2 border-b border-[#DCE5DF] pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                        {activeEssay.kind === 'part_a'
                          ? '英语一 Part A 应用文五档模板（10 分）'
                          : '英语一 Part B 图画/图表五档模板（20 分）'}
                      </span>
                      <span className="font-mono-num text-xs text-[#7C8F87]">
                        含 {activeEssay.highScoreSentences.length} 句高分万能句型
                      </span>
                    </div>
                    <h2 className="text-xl font-semibold text-[#14241E]">
                      {activeEssay.title}
                    </h2>
                    <div className="rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2.5 text-xs leading-relaxed text-[#52665E]">
                      <strong className="text-[#14241E]">适用考场场景：</strong>
                      {activeEssay.scenario}
                    </div>
                  </div>

                  {/* Paragraph Structure */}
                  <div className="space-y-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#14241E]">
                      <ListChecks
                        size={16}
                        weight="duotone"
                        className="text-[#1B7F5C]"
                      />
                      <span>段落谋篇结构拆解</span>
                    </h3>
                    <ol className="space-y-2">
                      {activeEssay.structure.map((step, sIdx) => (
                        <li
                          key={sIdx}
                          className="flex items-start gap-2.5 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2.5 text-xs leading-relaxed text-[#14241E]"
                        >
                          <span className="font-mono-num inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1B7F5C] text-[10px] font-bold text-white">
                            {sIdx + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* High-Score Sentences with 1-Click Copy */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#14241E]">
                        <Quotes
                          size={16}
                          weight="duotone"
                          className="text-[#1B7F5C]"
                        />
                        <span>高分亮点功能句（一键复制直接背诵）</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          void copyTextToClipboard(
                            `all-sent-${activeEssay.id}`,
                            activeEssay.highScoreSentences.join('\n')
                          )
                        }
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-xs font-medium text-[#52665E] transition hover:border-[#1B7F5C] hover:text-[#1B7F5C]"
                      >
                        {copiedKey === `all-sent-${activeEssay.id}` ? (
                          <>
                            <Check size={12} weight="bold" className="text-[#1B7F5C]" />
                            <span className="text-[#1B7F5C]">已复制全部句型</span>
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            <span>复制全部句型</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-2">
                      {activeEssay.highScoreSentences.map((sent, idx) => {
                        const sentKey = `sent-${activeEssay.id}-${idx}`;
                        const isCopied = copiedKey === sentKey;
                        return (
                          <div
                            key={sentKey}
                            className="flex items-start justify-between gap-3 rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/45 px-3.5 py-2.5"
                          >
                            <p className="text-[13.5px] leading-relaxed text-[#14241E]">
                              <span className="font-mono-num mr-2 text-xs font-semibold text-[#1B7F5C]">
                                0{idx + 1}
                              </span>
                              {sent}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                void copyTextToClipboard(sentKey, sent)
                              }
                              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition ${
                                isCopied
                                  ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                                  : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#1B7F5C] hover:text-[#1B7F5C]'
                              }`}
                            >
                              {isCopied ? (
                                <>
                                  <Check size={11} weight="bold" />
                                  <span>已复制</span>
                                </>
                              ) : (
                                <>
                                  <Copy size={11} />
                                  <span>复制</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Full Model Essay */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#14241E]">
                        <BookOpenText
                          size={16}
                          weight="duotone"
                          className="text-[#1B7F5C]"
                        />
                        <span>完整五档高分范文</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          void copyTextToClipboard(
                            `essay-${activeEssay.id}`,
                            activeEssay.sampleEssay
                          )
                        }
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#1B7F5C] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#15694B]"
                      >
                        {copiedKey === `essay-${activeEssay.id}` ? (
                          <>
                            <Check size={13} weight="bold" />
                            <span>已复制范文</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            <span>一键复制完整范文</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="whitespace-pre-line rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] px-5 py-4 text-[14px] leading-[1.9] text-[#14241E]">
                      {activeEssay.sampleEssay}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VAULT TAB 5: 本地文件夹资料库                                          */}
      {/* ==================================================================== */}
      {vaultTab === 'local_folder' && (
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
                        {new Date(ragStats.lastIndexedAt).toLocaleTimeString('zh-CN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#52665E]">
                    自动切分已挂载的本地 PDF/MD/TXT 讲义与课程知识点笔记，无需上传云端；支持全局 ⌘K 秒搜带页码引用片段并联动费曼 AI 溯源。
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
                onChange={(e) => setInlineRagQuery(e.target.value)}
                placeholder="输入 2 个以上字符即时离线检索本地讲义与笔记（如：泰勒展开、氧化磷酸化、米氏方程、CRISPR）..."
                className="qh-focus-ring w-full rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] py-2 pl-9 pr-9 text-xs text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
              />
              {inlineRagQuery && (
                <button
                  type="button"
                  onClick={() => setInlineRagQuery('')}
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
                    未在当前 {ragStats.totalChunks} 个本地切片中检索到「{inlineRagQuery.trim()}」，可尝试更换关键词或点击右上角重建索引。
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
                    ），自动扫描全部 <strong className="text-[#14241E]">PDF / Markdown / TXT 讲义与演草纸图片</strong>
                    。所有原始文件保留在你自己硬盘，无需迁移，与 Obsidian / Antigravity 双向无缝共用。
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                  <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                      <FolderOpen size={15} weight="duotone" className="text-[#1B7F5C]" />
                      <span>子目录自动归类</span>
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-[#52665E]">
                      按一级文件夹自动分组（如 数学二 / 英语一 / 南大生物学），支持秒级检索与格式筛选。
                    </p>
                  </div>
                  <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                      <Sparkle size={15} weight="duotone" className="text-[#1B7F5C]" />
                      <span>AI 拆解与随堂出题</span>
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-[#52665E]">
                      点选任意本地讲义即可预览正文，一键 AI 拆解加入知识树排期，或直接生成随堂考卷。
                    </p>
                  </div>
                  <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                      <CloudArrowUp size={15} weight="duotone" className="text-[#1B7F5C]" />
                      <span>笔记回写本地目录</span>
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-[#52665E]">
                      将青禾复习笔记与错题整理一键同步至{' '}
                      <code className="font-mono-num text-[11px]">青禾同步笔记/</code>，方便 Obsidian 联动。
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
                            最近同步：{new Date(state.localVaultSyncedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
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
                        <ArrowSquareOut size={14} weight="duotone" className="text-[#1B7F5C]" />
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
                              const isSelected =
                                selectedVaultFile?.id === file.id;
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
                              void handleImportVaultFileAsCourse(
                                selectedVaultFile
                              )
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
                              void handleStartQuizFromVaultFile(
                                selectedVaultFile
                              )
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
                            {renderCourseAttributionBadge(
                              vaultImportResult.attribution
                            )}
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
                              onClick={() => {
                                setSelectedCourseId(vaultImportResult.course.id);
                                setVaultTab('tree');
                              }}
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
                          <ArrowsClockwise size={16} className="animate-spin text-[#1B7F5C]" />
                          <span>正在读取并解析本地文件内容...</span>
                        </div>
                      ) : vaultPreviewError ? (
                        <div className="flex items-start gap-2 rounded-[12px] border border-[#F2D6A2] bg-[#FEF6E7] p-4 text-xs text-[#B4690E]">
                          <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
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
                          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#52665E]">
                            <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5">
                              共 {vaultPreviewContent.pageCount} 页
                            </span>
                            <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5">
                              {vaultPreviewContent.charCount.toLocaleString()} 字
                            </span>
                            {vaultPreviewContent.detectedChapters.length > 0 && (
                              <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 font-medium text-[#15694B]">
                                识别 {vaultPreviewContent.detectedChapters.length} 个章节标题
                              </span>
                            )}
                          </div>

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
                            <MathText
                              text={
                                vaultPreviewContent.extractedText.length > 6000
                                  ? `${vaultPreviewContent.extractedText.slice(0, 6000)}\n\n……（预览已截取前 6,000 字，点击上方 AI 拆解或出题将读取完整讲义）`
                                  : vaultPreviewContent.extractedText
                              }
                            />
                          </div>
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* VAULT TAB 6: 南大生物实验室（代谢通路模拟器 + 实验设计 5 步训练舱）       */}
      {/* ==================================================================== */}
      {vaultTab === 'bio_lab' && (
        <div className="space-y-5" data-vault-tab="bio_lab">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#B9DEC9] bg-[#FAFDFB] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#15694B]">
                <Flask size={14} weight="duotone" />
                <span>南京大学生物学专业课交互实验室</span>
              </span>
              <span className="text-xs text-[#52665E]">
                生化代谢断路推演 · 限速酶默写 · 压轴实验设计 5 步闭环
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-[10px] border border-[#DCE5DF] bg-[#EFF4F0] p-1">
              <button
                type="button"
                data-bio-lab-subtab="pathway"
                onClick={() => setBioLabSubTab('pathway')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  bioLabSubTab === 'pathway'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <Path size={14} weight="duotone" />
                <span>生化代谢通路模拟器</span>
              </button>
              <button
                type="button"
                data-bio-lab-subtab="experimental"
                onClick={() => setBioLabSubTab('experimental')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  bioLabSubTab === 'experimental'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <Microscope size={14} weight="duotone" />
                <span>实验设计 5 步训练舱</span>
              </button>
            </div>
          </div>

          {bioLabSubTab === 'pathway' ? (
            <BioPathwayLab />
          ) : (
            <ExperimentalDesignLab />
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* VAULT TAB 7: 3D 空间与分子实验室（数二 3D 积分与旋转体 + 南大生物 3D 解剖台） */}
      {/* ==================================================================== */}
      {vaultTab === 'lab_3d' && (
        <div className="space-y-5" data-vault-tab="lab_3d">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#B9DEC9] bg-[#FAFDFB] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#15694B]">
                <Cube size={14} weight="duotone" />
                <span>3D 空间与分子实验室</span>
              </span>
              <span className="text-xs text-[#52665E]">
                按需懒加载 Three.js · 数二多元曲面与旋转体微元 · 南大生物 3D 分子爆炸拆解
              </span>
            </div>

            <div
              role="tablist"
              aria-label="3D 实验室学科切换"
              className="flex items-center gap-1.5 rounded-[10px] border border-[#DCE5DF] bg-[#EFF4F0] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={lab3dSubTab === 'math3d'}
                data-lab3d-subtab="math3d"
                onClick={() => setLab3dSubTab('math3d')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  lab3dSubTab === 'math3d'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <MathOperations size={14} weight="duotone" />
                <span>数学二 3D 积分与旋转体</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={lab3dSubTab === 'bio3d'}
                data-lab3d-subtab="bio3d"
                onClick={() => setLab3dSubTab('bio3d')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  lab3dSubTab === 'bio3d'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <Dna size={14} weight="duotone" />
                <span>南大生物 3D 分子解剖台</span>
              </button>
            </div>
          </div>

          <Suspense
            fallback={
              <div
                data-testid="lab3d-suspense-fallback"
                className="qh-card flex flex-col items-center justify-center gap-3 py-16 text-center"
              >
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                  <ArrowsClockwise
                    size={22}
                    weight="bold"
                    className="animate-spin"
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[#14241E]">
                    正在按需加载 3D 空间与分子实验引擎...
                  </div>
                  <p className="text-xs text-[#52665E]">
                    主界面与刷题页不预载 Three.js，离开标签页将自动暂停帧渲染以节省电量
                  </p>
                </div>
              </div>
            }
          >
            {lab3dSubTab === 'math3d' ? (
              <LazyMath3dLab />
            ) : (
              <LazyBio3dAnatomyLab />
            )}
          </Suspense>
        </div>
      )}

      {/* "+ 新增自选学习内容" Slide-over Drawer Modal */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#14241E]/35 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-course-drawer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isGeneratingCourse) {
              setDrawerOpen(false);
            }
          }}
        >
          <div className="flex h-full w-full max-w-[580px] flex-col border-l border-[#DCE5DF] bg-white shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#DCE5DF] px-6 py-4">
              <div>
                <h2
                  id="add-course-drawer-title"
                  className="flex items-center gap-2 text-lg font-semibold text-[#14241E]"
                >
                  <Sparkle
                    size={20}
                    weight="duotone"
                    className="text-[#1B7F5C]"
                  />
                  <span>新增自选学习内容 / 导入考研大纲</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#52665E]">
                  支持拖拽或上传真实 .pdf / .md / .txt 讲义与考纲，AI 自动提取章节并排入每日计划
                </p>
              </div>
              <button
                type="button"
                disabled={isGeneratingCourse}
                onClick={() => setDrawerOpen(false)}
                className="rounded-[10px] p-2 text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
                aria-label="关闭弹窗"
              >
                <X size={18} />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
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

                  {/* Real .pdf / .md / .txt Local Document Parser Dropzone + Syllabus Input */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="custom-course-syllabus"
                        className="text-xs font-semibold text-[#14241E]"
                      >
                        上传本地 .pdf / .md / .txt 讲义，或手动粘贴大纲{' '}
                        <span className="text-[#C43131]">*</span>
                      </label>

                      <div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".pdf,.md,.markdown,.txt,application/pdf,text/plain,text/markdown"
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
                          <span>选择 .pdf / .md / .txt</span>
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
                          <ArrowsClockwise
                            size={18}
                            className="animate-spin"
                          />
                          <span>正在本地解析 PDF / 文档正文与章节结构...</span>
                        </div>
                      ) : (
                        <>
                          <div className="inline-flex items-center gap-2 text-[#1B7F5C]">
                            <FilePdf size={20} weight="duotone" />
                            <FileText size={20} weight="duotone" />
                          </div>
                          <p className="mt-1.5 text-xs font-semibold text-[#14241E]">
                            拖拽或点击上传本地考研讲义 / 大纲文档
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#7C8F87]">
                            支持真实 .pdf（最多 120 页本地离线解析）、.md、.markdown、.txt，隐私数据不离开本机
                          </p>
                        </>
                      )}
                    </div>

                    {/* Parsed Document Metrics & Detected Chapters Preview */}
                    {parsedDoc && (
                      <div className="space-y-2.5 rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE]/70 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-[#1B7F5C] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                                {parsedDoc.fileType}
                              </span>
                              <span className="truncate text-xs font-semibold text-[#14241E]">
                                {parsedDoc.fileName}
                              </span>
                            </div>
                            <div className="font-mono-num flex flex-wrap items-center gap-3 text-[11px] text-[#52665E]">
                              <span>
                                提取页数：
                                <strong className="text-[#14241E]">
                                  {parsedDoc.pageCount} 页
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
                            }}
                            aria-label="清除已解析文档"
                            className="rounded p-1 text-[#52665E] hover:bg-[#EFF4F0] hover:text-[#14241E]"
                          >
                            <X size={14} />
                          </button>
                        </div>

                        {parsedDoc.chapterSections &&
                        parsedDoc.chapterSections.length > 1 ? (
                          <ChapterSectionSelectorPanel
                            sections={parsedDoc.chapterSections}
                            selectedIds={selectedDrawerChapterIds}
                            onChangeSelectedIds={
                              handleDrawerChapterSelectionChange
                            }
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
                      placeholder={`每行输入一个章节或专题（支持 LaTeX 公式），或直接上传 .pdf / .md / .txt 文档自动提取：\n第1章 蛋白质结构与酶动力学：米氏方程推导、竞争性抑制双倒数图\n第2章 糖酵解与三羧酸循环：限速酶调控与 ATP 净生成核算\n第3章 基因表达调控：原核操纵子与真核染色质重塑`}
                      className="qh-focus-ring w-full resize-y rounded-[10px] border border-[#DCE5DF] bg-white p-3.5 text-sm leading-relaxed text-[#14241E] placeholder:text-[#7C8F87]"
                    />
                  </div>

                  {/* Active AI Engine Status */}
                  <div className="flex items-center justify-between rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2.5 text-xs text-[#52665E]">
                    <span>当前拆解引擎：{providerDisplayName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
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
                      {renderCourseAttributionBadge(importPreview.attribution)}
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
            <div className="flex items-center justify-between gap-3 border-t border-[#DCE5DF] bg-[#F7F9F7] px-6 py-4">
              {!importPreview ? (
                <>
                  <button
                    type="button"
                    disabled={isGeneratingCourse}
                    onClick={() => setDrawerOpen(false)}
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
                  <div className="flex items-center gap-2">
                    {importPreview.nodes[0] && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstNode = importPreview.nodes[0];
                          setDrawerOpen(false);
                          handleResetDrawerForm();
                          startAfterClassQuiz(firstNode.id);
                          onNavigate?.('exam', { examTab: 'after_class' });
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
                        setSelectedCourseId(importPreview.course.id);
                        setVaultTab('tree');
                        setDrawerOpen(false);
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
        </div>
      )}

      {/* Multi-Turn Socratic Feynman AI Tutor Modal */}
      <FeynmanTutorModal
        node={feynmanNode}
        courseName={
          feynmanNode
            ? state.courses.find((c) => c.id === feynmanNode.courseId)?.shortName
            : undefined
        }
        onClose={() => setFeynmanNode(null)}
      />

      {/* Official Super Content Arsenal Lazy-Load Modal */}
      <ArsenalManagerModal
        open={arsenalModalOpen}
        onClose={() => setArsenalModalOpen(false)}
      />
    </div>
  );
}
