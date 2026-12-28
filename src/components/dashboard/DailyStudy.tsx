import { ArrowRight, CalendarBlank, Play } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { dailyWork, tomorrowReview } from '../../services/dailyStudy';
import { addDays, formatDateKey } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import { MathText } from '../common/MathText';

export function DailyStudy({ onRecover }: { onRecover: () => void }) {
  const {
    state, todayTasks, todayKey, overdueTasks, generateSchedule, addManualTask,
    setActiveRoute, startFocusTask, resumeFocus, isIdlePaused, resumeFromIdlePause,
    setFocusStudioOpen, startReviewQuiz, activeFullMock,
  } = useStudyStore();
  const { focus, activeQuiz } = state;
  const { first, count, pending, total, remaining } = dailyWork(todayTasks, focus);
  const openPaper = activeFullMock || (activeQuiz && activeQuiz.status !== 'completed' && activeQuiz);
  const tomorrow = addDays(todayKey, 1);
  const scheduled = state.tasks.find(t =>
    t.date === tomorrow && t.status !== 'skipped' && t.reviewQuestionIds?.length
  );
  const suggested = useMemo(() => tomorrowReview(state, todayKey),
    [state.tasks, state.examReports, state.nodes, state.mistakes, state.questions, state.supervision, todayKey]);
  const review = scheduled ?? suggested;
  const needsPlan = count === 0;
  const missed = overdueTasks.filter(t =>
    t.status !== 'in_progress' && !(openPaper && t.id === activeQuiz?.taskId)
  ).length;

  const title = openPaper ? '继续上次的答卷'
    : focus.isActive ? focus.taskTitle
    : first ? first.title
    : needsPlan ? '今天还没有安排' : '今日任务已完成';
  const label = openPaper ? '回到答卷'
    : focus.isActive ? focus.isPaused ? '继续专注' : '回到自习室'
    : first?.reviewQuestionIds?.length ? '开始定向复习'
    : first ? first.actualMinutes || first.status === 'in_progress' ? '继续学习' : '开始学习'
    : needsPlan ? '生成今日计划' : '查看学情';
  function begin() {
    if (openPaper) return setActiveRoute('exam');
    if (focus.isActive) {
      if (isIdlePaused) resumeFromIdlePause();
      else if (focus.isPaused) resumeFocus();
    } else if (first?.reviewQuestionIds?.length) {
      startReviewQuiz(first.reviewQuestionIds, first.title, first.id);
      return;
    } else if (first) startFocusTask(first.id);
    else if (needsPlan) {
      generateSchedule(1);
      return;
    } else return setActiveRoute('analytics');
    setFocusStudioOpen(true);
  }
  const minutes = focus.isActive
    ? Math.max(0, focus.targetMinutes - Math.floor(focus.elapsedSeconds / 60))
    : first && Math.max(0, first.plannedMinutes - first.actualMinutes);
  return (
    <section aria-label="每日学习" className="qh-card w-full min-w-0 border-l-[3px] border-l-[var(--qh-accent)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-[260px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--qh-ink-secondary)]">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--qh-accent-ink)]">
              <CalendarBlank size={16} weight="duotone" />每日学习
            </span>
            <span className="font-mono-num">今天 {count} 项 · 共 {total} 分钟 · 还需 {remaining} 分钟</span>
          </div>
          <h2 className="mt-1.5 text-[17px] leading-snug font-semibold text-[var(--qh-ink)] break-words">
            <MathText text={title} />
            {!openPaper && minutes > 0 && (
              <span className="ml-2 whitespace-nowrap font-normal font-mono-num text-[13px] text-[var(--qh-ink-secondary)]">约 {minutes} 分钟</span>
            )}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!!missed && <button type="button" onClick={onRecover}
            className="qh-focus-ring text-[13px] font-medium text-[var(--qh-accent-ink)] py-2 hover:underline">
            补学预览 · {missed} 项
          </button>}
          <button type="button" onClick={begin}
            className="qh-focus-ring inline-flex items-center gap-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] px-4 py-2.5 text-sm text-white font-semibold">
            <Play size={14} weight="fill" />{label}
          </button>
        </div>
      </div>
      {pending.length > 1 && <details className="text-[13px] text-[var(--qh-ink-secondary)]">
        <summary className="qh-focus-ring w-fit cursor-pointer">接下来还有 {pending.length - 1} 项</summary>
        <ol className="list-decimal ml-5 space-y-1 mt-2">
          {pending.slice(1).map(t => (
            <li key={t.id} className="break-words">
              <MathText text={t.title} /> · <span className="font-mono-num">{Math.max(0, t.plannedMinutes - t.actualMinutes)} 分钟</span>
            </li>
          ))}
        </ol>
      </details>}
      {review && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-3 text-[13px]">
          <div className="min-w-0 flex-1 basis-[240px] break-words">
            <p className="font-medium text-[var(--qh-ink)]">
              <MathText text={review.title} /> · {review.reviewQuestionIds?.length} 题
            </p>
            <p className="mt-0.5 text-[var(--qh-ink-secondary)]">{review.description}
              {review.scheduledSlot ? <span className="font-mono-num"> 明天 {review.scheduledSlot}</span> : ' 明天已排满，可先练习。'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[var(--qh-accent-ink)] font-semibold">
            {scheduled ? <span>已安排明日复习</span> : suggested?.scheduledSlot && (
              <button type="button" onClick={() => {
                if (formatDateKey() === todayKey) addManualTask(suggested);
              }} className="qh-focus-ring px-2 py-1.5 rounded-lg border border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)]">
                安排明日复习
              </button>
            )}
            <button type="button" onClick={() => startReviewQuiz(review.reviewQuestionIds!, review.title)}
              className="qh-focus-ring inline-flex items-center gap-1 py-1.5 hover:underline">
              现在练习 <ArrowRight size={13} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
