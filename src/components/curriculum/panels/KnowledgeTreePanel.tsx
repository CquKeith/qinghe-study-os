import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowsClockwise,
  BookOpen,
  Brain,
  CalendarBlank,
  CaretDown,
  CaretUp,
  CheckCircle,
  Clock,
  FilmSlate,
  FloppyDisk,
  Lightning,
  ListChecks,
  PencilSimple,
  Play,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Trash,
  UploadSimple,
  Warning,
  X,
} from '@phosphor-icons/react';
import { MECHANISM_VIDEO_BY_NODE } from '../../../data/lab3dData';
import { calculateRetrievability, isNodeDue } from '../../../services/fsrs';
import { daysBetween } from '../../../services/planner';
import { type ExamSubTab, useStudyStore } from '../../../store/useStudyStore';
import type {
  ActiveRoute,
  Course,
  CourseCategory,
  KnowledgeNode,
  StudyStage,
} from '../../../types';
import { MathText } from '../../common/MathText';
import { MechanismVideoCard } from '../MechanismVideoCard';
import {
  COURSE_CATEGORY_LABELS,
  TASK_CATEGORY_META,
  formatReviewCountdown,
  getKaoyanCourseRole,
  getMasteryTone,
} from './curriculumShared';

export interface KnowledgeTreePanelProps {
  activeCourseId: string | null;
  currentStage: StudyStage;
  scheduleBanner: string | null;
  onClearScheduleBanner: () => void;
  onRescheduleOverdue: () => void;
  onGenerateSchedule: () => void;
  onOpenDrawer: (presetCategory?: CourseCategory) => void;
  onOpenFeynman: (node: KnowledgeNode) => void;
  onNavigate?: (
    route: ActiveRoute,
    opts?: { examTab?: ExamSubTab; courseId?: string }
  ) => void;
}

export const KnowledgeTreePanel: React.FC<KnowledgeTreePanelProps> = ({
  activeCourseId,
  currentStage,
  scheduleBanner,
  onClearScheduleBanner,
  onRescheduleOverdue,
  onGenerateSchedule,
  onOpenDrawer,
  onOpenFeynman,
  onNavigate,
}) => {
  const {
    state,
    todayKey,
    todayWorkload,
    sevenDayWorkload,
    overdueTasks,
    dueNodes,
    setSelectedCourseId,
    updateCourse,
    updateNodeNotes,
    deleteCourse,
    addManualTask,
    startFocusTask,
    startQuickFocus,
    toggleTaskComplete,
    startAfterClassQuiz,
    startMistakeDrill,
  } = useStudyStore();

  const [selectedDay, setSelectedDay] = useState<string>(todayKey);
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savedNoteNodeId, setSavedNoteNodeId] = useState<string | null>(null);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<
    string | null
  >(null);
  const [selectedMultiSolIdxByNode, setSelectedMultiSolIdxByNode] = useState<
    Record<string, number>
  >({});

  // Inline course settings editor (allows editing any of the 4 Kaoyan courses)
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editCourseDailyMinutes, setEditCourseDailyMinutes] = useState(60);
  const [editCourseTargetMastery, setEditCourseTargetMastery] = useState(85);
  const [editCourseDesc, setEditCourseDesc] = useState('');

  const activeCourse: Course | null = useMemo(
    () => state.courses.find((c) => c.id === activeCourseId) ?? null,
    [state.courses, activeCourseId]
  );

  const activeCourseNodes = useMemo(
    () => state.nodes.filter((n) => n.courseId === activeCourseId),
    [state.nodes, activeCourseId]
  );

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

  return (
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
              onClick={onRescheduleOverdue}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#B4690E] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#99570B] active:scale-[0.98]"
            >
              <ArrowsClockwise size={14} weight="bold" />
              <span>立即智能重排</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClearScheduleBanner}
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
        <div className="overflow-x-auto pb-1">
          <div className="grid min-w-[540px] grid-cols-7 gap-2 sm:gap-2.5">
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-dashed border-[#DCE5DF] bg-white px-4 py-3 text-xs text-[#7C8F87]">
              <span>
                该日暂无已排期任务，可点击右上角“补全 7 日自动排期”智能填充。
              </span>
              <button
                type="button"
                onClick={onGenerateSchedule}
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
                    {
                      getKaoyanCourseRole(activeCourse.category, currentStage)
                        .label
                    }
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
                  onClick={() => onOpenDrawer(activeCourse.category)}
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
                const hasMechanismVideo = Boolean(
                  MECHANISM_VIDEO_BY_NODE[node.id]
                );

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
                      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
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
                          onClick={() => onOpenFeynman(node)}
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
                                  {nodeMultiSolQuestions
                                    .slice(0, 6)
                                    .map((mq, mIdx) => (
                                      <button
                                        key={mq.id}
                                        type="button"
                                        onClick={() =>
                                          setSelectedMultiSolIdxByNode(
                                            (prev) => ({
                                              ...prev,
                                              [node.id]: mIdx,
                                            })
                                          )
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
                                  <MathText
                                    text={
                                      activeMultiQuestion.multiSolution
                                        .fastTrick
                                    }
                                  />
                                </div>
                              </div>

                              <div className="rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3 space-y-1">
                                <div className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#14241E]">
                                  <ShieldCheck
                                    size={13}
                                    weight="duotone"
                                    className="text-[#1B7F5C]"
                                  />
                                  <span>稳妥通法</span>
                                </div>
                                <div className="text-xs leading-relaxed text-[#52665E]">
                                  <MathText
                                    text={
                                      activeMultiQuestion.multiSolution
                                        .standardMethod
                                    }
                                  />
                                </div>
                              </div>

                              <div className="rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] p-3 space-y-1">
                                <div className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#B4690E]">
                                  <Warning size={13} weight="fill" />
                                  <span>命题陷阱</span>
                                </div>
                                <div className="text-xs leading-relaxed text-[#14241E]">
                                  <MathText
                                    text={
                                      activeMultiQuestion.multiSolution.examTrap
                                    }
                                  />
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
  );
};
