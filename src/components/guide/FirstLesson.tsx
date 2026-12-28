import { ArrowRight, CheckCircle, GraduationCap, X } from '@phosphor-icons/react';
import { useStudyStore } from '../../store/useStudyStore';
import { FirstWeekGuide } from './FirstWeekGuide';

/** Follow actual reviews and submitted work, including after closing and reopening the app. */
export function FirstLesson() {
  const {
    state, activeRoute, activeFullMock, setActiveRoute, startAfterClassQuiz, setFirstLessonActive,
    todayTasks, generateSchedule, examLock, setFirstWeekGuide,
  } = useStudyStore();
  if (!state.onboardingCompleted || state.profileMode !== 'formal' || examLock.active) return null;
  const started = state.firstLessonStartedAt;
  const home = activeRoute === 'dashboard';
  const week = state.firstWeekGuide;
  if (home && !started && week && !week.paused) {
    return <FirstWeekGuide step={week.step} />;
  }
  if (started === null || (!started && !home)) return null;
  if (!home && !['flashcards', 'exam', 'analytics'].includes(activeRoute)) return null;

  const reviewed = started && state.flashcards.some((card) =>
    card.fsrs.lastReviewedAt && card.fsrs.lastReviewedAt >= started
  );
  const report = started && state.activeQuiz?.status !== 'in_progress' &&
    state.examReports.find((item) => item.createdAt >= started);
  const studying = activeRoute === 'flashcards';
  const inExam = activeRoute === 'exam';
  const inRecord = activeRoute === 'analytics';
  const pending = todayTasks.filter((task) => task.status !== 'completed');
  const finish = () => setFirstLessonActive(false);
  const goToTasks = () => {
    if (!todayTasks.length) generateSchedule(1);
    finish();
    setActiveRoute('dashboard');
    requestAnimationFrame(() => document.getElementById('today-study-tasks')?.focus());
  };

  let step = 1;
  let title = '第一次用青禾？跟着学一遍';
  let detail = '翻一张闪卡，做一组随堂题，再看自己的学习记录。';
  let label = '开始新手引导';
  let action = () => {
    if (!started) setFirstLessonActive(true);
    setActiveRoute('flashcards');
  };
  if (started && !reviewed) {
    title = '翻一张卡，选出记得有多牢';
    detail = '先想答案，再点卡片翻面。按实际情况打分，青禾会安排下次复习。';
    label = '继续背词';
    if (studying) {
      label = '找到闪卡';
      action = () => {
        const card = document.getElementById('lesson-flashcard');
        if (card) {
          card.focus({ preventScroll: true });
          card.scrollIntoView({ block: 'start' });
        } else {
          document.querySelector<HTMLElement>('[aria-label="闪卡卡组切换"]')?.scrollIntoView();
        }
      };
    }
  } else if (reviewed && !report) {
    step = 2;
    const existing = (state.activeQuiz?.status === 'in_progress' && state.activeQuiz) || activeFullMock;
    title = existing ? '继续当前练习' : '闪卡已记录，试试随堂练习';
    detail = existing
      ? '保留了你原来的答卷。完成练习并交卷，就能看成绩和解析。'
      : '选好答案后点「下一题」，最后交卷。错题会自动收进错题本。';
    const firstNode = state.nodes.find((node) => node.id === 'node-e1-1');
    label = existing ? '回到答卷' : firstNode ? '做英语随堂题' : '选择练习';
    action = () => {
      if (!existing && firstNode) startAfterClassQuiz(firstNode.id);
      else setActiveRoute('exam');
    };
    if (inExam && existing) {
      label = '';
      title = '按顺序作答，最后交卷';
      detail = '选好答案后点「下一题」。交卷后可以看解析，重练答错的题。';
    }
  } else if (reviewed && report) {
    step = 3;
    title = `本次答对 ${report.correctCount} / ${report.totalQuestions} 题`;
    detail = '可以先看解析。以后在「测评与错题」里能找到错题和历史成绩。';
    label = '查看学习记录';
    action = () => setActiveRoute('analytics');
    if (inRecord) {
      title = '已完成第一次学习';
      detail = pending.length
        ? `今天还有 ${pending.length} 项任务。选一项开始专注，学完再做随堂练习。`
        : todayTasks.length ? '今天的任务已经完成，明天再来复习。' : '今天还没有安排。可以按你的备考阶段和时间生成计划。';
      label = !todayTasks.length ? '生成今日计划' : pending.length ? '查看今日任务' : '回到首页';
      action = goToTasks;
    }
  }

  const Icon = report && inRecord ? CheckCircle : GraduationCap;
  return (
    <section aria-label="新手引导" data-testid="first-lesson"
      className={`mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] p-3.5 sm:px-5 sm:py-4 ${(reviewed && studying) || (report && inExam) ? 'sticky top-2 z-20 shadow-sm' : ''}`}>
      <div className="min-w-0 flex-[1_1_280px]" aria-live="polite">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-mono-num inline-flex items-center gap-1 text-xs font-semibold text-[var(--qh-accent-ink)]">
            <Icon size={17} weight="duotone" /> 新手引导 {started && `· ${step} / 3`}
          </span>
          <h2 className="text-[15px] font-semibold text-[var(--qh-ink)]">{title}</h2>
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--qh-ink-secondary)]">{detail}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {report && inRecord && <button type="button" onClick={() => {
          setFirstWeekGuide({ ...week, step: week?.step ?? 'materials', paused: false });
          setActiveRoute('dashboard');
        }} className="qh-focus-ring min-h-11 rounded-[10px] border border-[var(--qh-accent-border)] px-3 text-[13px] font-semibold text-[var(--qh-accent-ink)]">
          导入资料，安排第一周
        </button>}
        {label && <button type="button" onClick={action}
          className="qh-focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-[10px] bg-[#1B7F5C] px-3.5 text-[13px] font-semibold text-white hover:bg-[#15694B]">
          {label} <ArrowRight size={14} weight="bold" />
        </button>}
        <button type="button" aria-label="关闭新手引导" title="随时可从新手引导重新开始" onClick={finish}
          className="qh-focus-ring inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--qh-ink-secondary)] hover:bg-[var(--qh-surface-subtle)]">
          <X size={16} />
        </button>
      </div>
    </section>
  );
}
