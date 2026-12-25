import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  BookOpen,
  CalendarBlank,
  CaretDown,
  CaretUp,
  CheckCircle,
  Clock,
  FileText,
  FloppyDisk,
  GraduationCap,
  Lightning,
  ListChecks,
  PencilSimple,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkle,
  Target,
  Trash,
  UploadSimple,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { calculateRetrievability, isNodeDue } from '../../services/fsrs';
import { addDays, daysBetween } from '../../services/planner';
import { type ExamSubTab, useStudyStore } from '../../store/useStudyStore';
import type {
  ActiveRoute,
  Course,
  CourseCategory,
  CourseImportResult,
  KnowledgeNode,
  StudyStage,
  TaskCategory,
} from '../../types';
import { MathText } from '../common/MathText';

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

export function CurriculumView({
  initialCourseId,
  onNavigate,
}: CurriculumViewProps) {
  const {
    state,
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
  } = useStudyStore();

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
  const [formError, setFormError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<CourseImportResult | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content.trim()) {
        setSyllabusText(content.trim());
        setUploadedFileName(file.name);
        if (!courseName.trim()) {
          const baseName = file.name.replace(/\.(md|markdown|txt)$/i, '');
          setCourseName(baseName);
        }
        setFormError(null);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleSubmitCustomCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseName.trim()) {
      setFormError('请填写课程或考研专题名称');
      return;
    }
    if (syllabusText.trim().length < 6) {
      setFormError('请输入章节要点、粘贴考纲，或导入本地 .md / .txt 文件');
      return;
    }
    setFormError(null);
    try {
      const result = await addCustomCourse({
        courseName: courseName.trim(),
        category: courseCategory,
        examDate: examDate || undefined,
        dailyMinutes,
        syllabusText: syllabusText.trim(),
      });
      setImportPreview(result);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : '拆解失败，请稍后重试'
      );
    }
  };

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
      ? `Gemini API (${state.aiConfig.geminiModel || 'gemini-2.5-flash'})`
      : state.aiConfig.provider === 'gemini_cli'
        ? '本机 Gemini CLI'
        : state.aiConfig.provider === 'openai_compatible'
          ? `OpenAI 兼容 (${state.aiConfig.openaiModel})`
          : '青禾内置智能解析引擎（离线可用）';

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
            28 考研课程路线与 AI 自动规划
          </h1>
          <p className="text-sm text-[#52665E]">
            {stageMeta.focusSummary}；四科与自选专题均支持自由编辑笔记、导入考纲并由 AI 自动拆解排期。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
                      ? 'border-[#B4690E] bg-[#FEF6E7]/70 ring-1 ring-[#B4690E]/20'
                      : 'border-[#1B7F5C] bg-[#E7F4EE]/60 ring-1 ring-[#1B7F5C]/20'
                    : day.overloaded
                      ? 'border-[#F2D6A2] bg-[#FEF6E7]/35 hover:border-[#B4690E]'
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
                <div className="relative my-3 h-20 w-full overflow-hidden rounded-[8px] border border-[#DCE5DF]/80 bg-white">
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
                        ? 'border-[#DCE5DF] bg-[#EFF4F0]/60 opacity-75'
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
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCE5DF]/70">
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
          <div className="border-b border-[#DCE5DF] bg-[#F7F9F7]/70 px-5 py-4">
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
          <div className="divide-y divide-[#DCE5DF]">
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
                const currentDraft = noteDrafts[node.id] ?? node.notes ?? '';
                const hasNoteChanges = currentDraft !== (node.notes ?? '');

                return (
                  <div
                    key={node.id}
                    className="p-5 transition hover:bg-[#F7F9F7]/40"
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
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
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
                  输入考研专题、粘贴考纲或导入 .md/.txt，AI 自动拆解知识点并排入每日计划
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

                  {/* Syllabus Input + File Upload */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="custom-course-syllabus"
                        className="text-xs font-semibold text-[#14241E]"
                      >
                        学习大纲 / 章节目录 / 核心主题{' '}
                        <span className="text-[#C43131]">*</span>
                      </label>

                      <div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".md,.markdown,.txt,text/plain,text/markdown"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1 text-xs font-medium text-[#14241E] transition hover:border-[#1B7F5C] hover:bg-[#E7F4EE] hover:text-[#1B7F5C]"
                        >
                          <UploadSimple size={14} />
                          <span>导入 .md / .txt 文件</span>
                        </button>
                      </div>
                    </div>

                    {uploadedFileName && (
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
                      rows={7}
                      value={syllabusText}
                      onChange={(e) => setSyllabusText(e.target.value)}
                      placeholder={`每行输入一个章节或专题（支持 LaTeX 公式），例如：\n第1章 蛋白质结构与酶动力学：米氏方程推导、竞争性抑制双倒数图\n第2章 糖酵解与三羧酸循环：限速酶调控与 ATP 净生成核算\n第3章 基因表达调控：原核操纵子与真核染色质重塑`}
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
                  <div className="rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE] p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1B7F5C]">
                      <CheckCircle size={18} weight="fill" />
                      <span>
                        《{importPreview.course.name}》已完成 AI 拆解与排期
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#14241E]">
                      {importPreview.notes}
                    </p>
                    <div className="font-mono-num mt-3 flex flex-wrap gap-2 text-xs">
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
                        <span>AI 智能拆解并排期</span>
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
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] px-3.5 py-2 text-xs font-medium text-[#1B7F5C] transition hover:bg-[#D5ECE1]"
                      >
                        <Lightning size={14} weight="fill" />
                        <span>立即随堂测第 1 节</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCourseId(importPreview.course.id);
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
    </div>
  );
}
