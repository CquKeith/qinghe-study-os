import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle,
  Clock,
  CornersOut,
  Exam,
  LockKey,
  Pause,
  Play,
  Star,
  Stop,
  Timer,
} from '@phosphor-icons/react';
import type {
  Course,
  FocusSessionState,
  KnowledgeNode,
  StudyTask,
  WorkloadMetrics,
} from '../../../types';
import { MathText } from '../../common/MathText';
import { CATEGORY_META, formatMMSS } from './dashboardHelpers';
import type {
  CategoryFilter,
  CategoryTabItem,
  DashboardNavigateFn,
} from './types';

export interface TodayTasksQueuePanelProps {
  focus: FocusSessionState;
  focusRemainingSeconds: number;
  focusProgressPct: number;
  isSettingsLocked: boolean;
  todayTasks: StudyTask[];
  todayWorkload: WorkloadMetrics;
  selectedCategory: CategoryFilter;
  onSelectCategory: (category: CategoryFilter) => void;
  courseMap: Map<string, Course>;
  nodeMap: Map<string, KnowledgeNode>;
  onNavigate: DashboardNavigateFn;
  onStartFocusTask: (taskId: string) => void;
  onPauseFocus: () => void;
  onResumeFocus: () => void;
  onStopFocus: () => void;
  onOpenFocusStudio: () => void;
  onToggleTaskComplete: (taskId: string) => void;
  onCompleteAndQuiz: (taskId?: string) => void;
}

export const TodayTasksQueuePanel: React.FC<TodayTasksQueuePanelProps> = ({
  focus,
  focusRemainingSeconds,
  focusProgressPct,
  isSettingsLocked,
  todayTasks,
  todayWorkload,
  selectedCategory,
  onSelectCategory,
  courseMap,
  nodeMap,
  onNavigate,
  onStartFocusTask,
  onPauseFocus,
  onResumeFocus,
  onStopFocus,
  onOpenFocusStudio,
  onToggleTaskComplete,
  onCompleteAndQuiz,
}) => {
  const categoryTabs: CategoryTabItem[] = useMemo(
    () => [
      { key: 'all', label: '全部', count: todayTasks.length },
      {
        key: 'new_learn',
        label: '新知学习',
        count: todayWorkload.byCategory.new_learn.count,
      },
      {
        key: 'review',
        label: '间隔复习',
        count: todayWorkload.byCategory.review.count,
      },
      {
        key: 'practice',
        label: '随堂练习',
        count: todayWorkload.byCategory.practice.count,
      },
      {
        key: 'mistake',
        label: '错题攻克',
        count: todayWorkload.byCategory.mistake.count,
      },
    ],
    [todayTasks.length, todayWorkload]
  );

  const filteredTasks = useMemo(() => {
    const base =
      selectedCategory === 'all'
        ? todayTasks
        : todayTasks.filter((t) => t.category === selectedCategory);
    return [...base].sort((a, b) => {
      const rank = (s: string) =>
        s === 'in_progress' ? 0 : s === 'pending' ? 1 : 2;
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
      return a.priority - b.priority;
    });
  }, [selectedCategory, todayTasks]);

  return (
    <div className="lg:col-span-8 space-y-5">
      {/* Active Focus Live Bar */}
      {focus.isActive && (
        <section className="rounded-[14px] border border-[#B9DEC9] bg-[#F2FAF6] p-4 shadow-[0_1px_2px_rgba(27,127,92,0.06)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full ${
                    focus.isPaused
                      ? 'bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2]'
                      : 'bg-[#1B7F5C] text-white'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      focus.isPaused ? 'bg-[#B4690E]' : 'bg-white qh-pulse-dot'
                    }`}
                  />
                  <span>{focus.isPaused ? '专注已暂停' : '专注计时中'}</span>
                </span>
                {focus.courseId && courseMap.get(focus.courseId) && (
                  <span className="text-[12px] font-medium text-[#15694B]">
                    {courseMap.get(focus.courseId)?.shortName}
                  </span>
                )}
                {isSettingsLocked && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15694B] bg-white border border-[#B9DEC9] px-2 py-0.5 rounded-full">
                    <LockKey size={11} weight="duotone" />
                    <span>防放水锁生效</span>
                  </span>
                )}
              </div>
              <div className="mt-1.5 text-[15px] font-semibold text-[#14241E]">
                <MathText text={focus.taskTitle} />
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <div className="font-mono-num text-[24px] font-semibold text-[#14241E] leading-none">
                  {formatMMSS(focusRemainingSeconds)}
                </div>
                <div className="text-[11px] font-mono-num text-[#52665E] mt-1">
                  已专注 {formatMMSS(focus.elapsedSeconds)} /{' '}
                  {focus.targetMinutes}m
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={focus.isPaused ? onResumeFocus : onPauseFocus}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] hover:bg-[#EFF4F0] text-[#14241E] text-[12.5px] font-medium whitespace-nowrap transition active:scale-[0.98]"
                >
                  {focus.isPaused ? (
                    <>
                      <Play size={14} weight="fill" />
                      <span>继续</span>
                    </>
                  ) : (
                    <>
                      <Pause size={14} weight="fill" />
                      <span>暂停</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onOpenFocusStudio}
                  title="进入沉浸自习室全屏模式"
                  aria-label="进入沉浸自习室全屏模式"
                  className="inline-flex items-center justify-center p-2 rounded-[10px] bg-white border border-[#DCE5DF] hover:bg-[#EFF4F0] text-[#15694B] transition active:scale-[0.98]"
                >
                  <CornersOut size={15} weight="bold" />
                </button>

                <button
                  type="button"
                  onClick={onStopFocus}
                  aria-label="结束当前专注"
                  className="inline-flex items-center justify-center p-2 rounded-[10px] bg-white border border-[#DCE5DF] hover:bg-[#FCECEC] hover:border-[#F3BEBE] hover:text-[#B32626] text-[#52665E] transition active:scale-[0.98]"
                >
                  <Stop size={15} weight="fill" />
                </button>

                <button
                  type="button"
                  onClick={() => onCompleteAndQuiz()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12.5px] font-medium whitespace-nowrap transition active:scale-[0.98]"
                >
                  <Exam size={15} weight="duotone" />
                  <span>学完·进随堂考</span>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-3 h-1.5 w-full rounded-full bg-white/80 overflow-hidden border border-[#CFE7DA]">
            <div
              className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
              style={{ width: `${Math.max(2, focusProgressPct)}%` }}
            />
          </div>
        </section>
      )}

      {/* Categorized Daily Tasks Panel */}
      <section
        id="today-study-tasks"
        tabIndex={-1}
        className="qh-card p-5 scroll-mt-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[#14241E]">
              今日考研任务分类面板
            </h2>
            <p className="text-[12.5px] text-[#52665E] mt-0.5">
              主攻考研数学二与英语一，覆盖新知学习、间隔复习、随堂练习与错题攻克
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('curriculum')}
            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#15694B] hover:text-[#1B7F5C] whitespace-nowrap"
          >
            <span>课程与自动排期</span>
            <ArrowRight size={14} />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div
          className="flex flex-wrap items-center gap-1.5 pb-4 mb-4 border-b border-[#DCE5DF]"
          role="tablist"
          aria-label="今日任务分类筛选"
        >
          {categoryTabs.map((tab) => {
            const active = selectedCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectCategory(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[12.5px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                  active
                    ? 'bg-[#1B7F5C] text-white'
                    : 'bg-[#EFF4F0] text-[#52665E] hover:bg-[#E4EDE7] hover:text-[#14241E]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded-full leading-none ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-[#52665E]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Task List */}
        {filteredTasks.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-[12px] bg-[#F7F9F7] border border-dashed border-[#DCE5DF]">
            <BookOpen
              size={28}
              weight="duotone"
              className="mx-auto text-[#7C8F87]"
            />
            <div className="mt-2.5 text-[14px] font-medium text-[#14241E]">
              当前分类暂无今日待办任务
            </div>
            <p className="mt-1 text-[12.5px] text-[#52665E]">
              你可以切换其他分类，或在课程中心调整排期与新增考研专题。
            </p>
            <button
              type="button"
              onClick={() => onNavigate('curriculum')}
              className="mt-3.5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white border border-[#DCE5DF] hover:bg-[#EFF4F0] text-[#14241E] text-[12.5px] font-medium whitespace-nowrap transition"
            >
              <span>前往考研课程与排期</span>
              <ArrowRight size={14} />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTasks.map((task) => {
              const course = courseMap.get(task.courseId);
              const node = nodeMap.get(task.nodeId);
              const catMeta = CATEGORY_META[task.category];
              const CatIcon = catMeta.icon;
              const isCompleted = task.status === 'completed';
              const isThisRunning =
                focus.isActive && focus.taskId === task.id;
              const mastery = node?.mastery ?? 0;
              const isPrimaryKaoyan =
                course?.category === 'kaoyan_math' ||
                course?.category === 'kaoyan_english';

              return (
                <article
                  key={task.id}
                  className={`rounded-[12px] border p-4 transition ${
                    isThisRunning
                      ? 'border-[#1B7F5C] bg-[#F5FBF8] shadow-[0_1px_3px_rgba(27,127,92,0.1)]'
                      : isCompleted
                        ? 'border-[#E6EDE8] bg-[#FAFBF9]'
                        : isPrimaryKaoyan
                          ? 'border-[#DCE5DF] border-l-[3px] border-l-[#1B7F5C] bg-white hover:border-[#B9DEC9]'
                          : 'border-[#DCE5DF] bg-white hover:border-[#C2D4C9]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {/* Left Info */}
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggleTaskComplete(task.id)}
                        aria-label={
                          isCompleted ? '标记为未完成' : '标记为已完成'
                        }
                        className={`mt-0.5 shrink-0 rounded-full transition qh-focus-ring ${
                          isCompleted
                            ? 'text-[#1B7F5C]'
                            : 'text-[#BCCAC2] hover:text-[#1B7F5C]'
                        }`}
                      >
                        <CheckCircle
                          size={21}
                          weight={isCompleted ? 'fill' : 'regular'}
                        />
                      </button>

                      <div className="min-w-0 flex-1">
                        {/* Metadata Pills */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${catMeta.pillClass}`}
                          >
                            <CatIcon size={12} weight="duotone" />
                            <span>{catMeta.label}</span>
                          </span>

                          {course && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F7F9F7] text-[#52665E] border border-[#DCE5DF]">
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: course.color || '#1B7F5C',
                                }}
                              />
                              <span>{course.shortName}</span>
                            </span>
                          )}

                          {isPrimaryKaoyan && !isCompleted && (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                              <Star size={10} weight="fill" />
                              <span>主攻核心</span>
                            </span>
                          )}

                          {task.scheduledSlot && (
                            <span className="text-[11px] font-mono-num text-[#7C8F87]">
                              {task.scheduledSlot}
                            </span>
                          )}

                          {task.quizPassed && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B]">
                              已随堂过关
                              {task.quizScore !== undefined
                                ? ` ${task.quizScore}分`
                                : ''}
                            </span>
                          )}
                        </div>

                        {/* Task Title with KaTeX support */}
                        <h3
                          className={`mt-1.5 text-[14.5px] font-semibold leading-snug ${
                            isCompleted
                              ? 'line-through text-[#7C8F87]'
                              : 'text-[#14241E]'
                          }`}
                        >
                          <MathText text={task.title} />
                        </h3>

                        {task.description && (
                          <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                            <MathText text={task.description} />
                          </p>
                        )}

                        {/* Time + Mastery Bar */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#52665E]">
                          <span className="inline-flex items-center gap-1 font-mono-num">
                            <Clock size={13} className="text-[#7C8F87]" />
                            <span>预计 {task.plannedMinutes} 分钟</span>
                            {task.actualMinutes > 0 && (
                              <span className="text-[#15694B]">
                                （已学 {task.actualMinutes}m）
                              </span>
                            )}
                          </span>

                          {node && (
                            <span className="inline-flex items-center gap-2">
                              <span className="text-[11.5px] text-[#52665E]">
                                掌握度{' '}
                                <strong className="font-mono-num text-[#14241E]">
                                  {mastery}%
                                </strong>
                              </span>
                              <span className="w-20 h-1.5 rounded-full bg-[#EFF4F0] overflow-hidden inline-block">
                                <span
                                  className={`block h-full rounded-full ${
                                    mastery < 60
                                      ? 'bg-[#B4690E]'
                                      : 'bg-[#1B7F5C]'
                                  }`}
                                  style={{ width: `${mastery}%` }}
                                />
                              </span>
                            </span>
                          )}
                        </div>

                        {/* Inline Active Pomodoro / Focus Timer when running */}
                        {isThisRunning && (
                          <div className="mt-3 pt-2.5 border-t border-[#CFE7DA] flex items-center justify-between gap-3">
                            <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[#15694B]">
                              <Timer
                                size={15}
                                weight="duotone"
                                className="text-[#1B7F5C]"
                              />
                              <span>
                                {focus.isPaused
                                  ? '番茄钟已暂停'
                                  : '番茄专注进行中'}
                              </span>
                              <span className="font-mono-num font-semibold text-[#14241E]">
                                剩余 {formatMMSS(focusRemainingSeconds)}
                              </span>
                            </div>
                            <div className="w-28 h-1.5 rounded-full bg-white border border-[#CFE7DA] overflow-hidden">
                              <div
                                className="h-full bg-[#1B7F5C] rounded-full transition-all duration-300"
                                style={{
                                  width: `${Math.max(4, focusProgressPct)}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Actions */}
                    <div className="flex items-center gap-2 shrink-0 sm:pl-2">
                      {!isCompleted && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isThisRunning) {
                              if (focus.isPaused) onResumeFocus();
                              else onPauseFocus();
                            } else {
                              onStartFocusTask(task.id);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[12.5px] font-medium whitespace-nowrap border transition active:scale-[0.98] qh-focus-ring ${
                            isThisRunning
                              ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9] hover:bg-[#D9EFE4]'
                              : 'bg-white text-[#14241E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                          }`}
                        >
                          {isThisRunning && !focus.isPaused ? (
                            <>
                              <Pause size={13} weight="fill" />
                              <span>暂停</span>
                            </>
                          ) : (
                            <>
                              <Play size={13} weight="fill" />
                              <span>
                                {isThisRunning ? '继续专注' : '开始专注'}
                              </span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onCompleteAndQuiz(task.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[12.5px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                          isCompleted
                            ? 'bg-white border border-[#DCE5DF] text-[#52665E] hover:bg-[#EFF4F0] hover:text-[#14241E]'
                            : 'bg-[#1B7F5C] hover:bg-[#15694B] text-white'
                        }`}
                      >
                        <Exam size={14} weight="duotone" />
                        <span>
                          {isCompleted
                            ? '复测巩固'
                            : task.reviewQuestionIds?.length
                              ? '开始定向复习'
                              : '学完·进随堂考'}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
