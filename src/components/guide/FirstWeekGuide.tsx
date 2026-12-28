import { lazy, Suspense, useMemo, useState } from 'react';
import { CalendarBlank, X } from '@phosphor-icons/react';
import { generateDailySchedule, getSevenDayWorkload } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';

const ImportDrawer = lazy(() => import('../curriculum/panels/AddCourseDrawer')
  .then(({ AddCourseDrawer }) => ({ default: AddCourseDrawer })));

const button = 'qh-focus-ring min-h-11 rounded-[10px] px-3 text-sm font-semibold';
const primary = button + ' bg-[#1B7F5C] text-white hover:bg-[#15694B]';
const secondary = button + ' text-[var(--qh-accent-ink)] hover:bg-[var(--qh-surface-subtle)]';

function WeekPreview() {
  const { state, todayKey, generateSchedule, setFirstWeekGuide } = useStudyStore();
  const { courses, nodes, tasks, mistakes, supervision, studentProfile, firstWeekGuide } = state;
  const requested = firstWeekGuide?.minutes ?? supervision.dailyBudgetMinutes;
  const minutes = Number.isInteger(requested) && requested >= 60 && requested <= 600 ? requested : 240;
  const plan = useMemo(() => generateDailySchedule(
    courses, nodes, mistakes, tasks, { ...supervision, dailyBudgetMinutes: minutes },
    todayKey, 7, studentProfile.studyStage
  ), [courses, nodes, mistakes, tasks, supervision, minutes, todayKey, studentProfile.studyStage]);
  const days = getSevenDayWorkload(plan.tasks, minutes, todayKey);
  const choices = [...new Set([60, 90, 120, 180, 240, 300, 360, minutes])].sort((a,b) => a - b);

  return (
    <>
      <div className="my-3 flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          每天可用
          <select className="qh-focus-ring min-h-11 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3"
            value={minutes} onChange={e => setFirstWeekGuide({ step: 'plan', paused: false, minutes: Number(e.target.value) })}>
            {choices.map(n => <option key={n} value={n}>{n} 分钟</option>)}
          </select>
        </label>
        <span className="text-[var(--qh-ink-secondary)]">
          {plan.addedCount ? `预计新增 ${plan.addedCount} 项。确认后保存每日时间，已有安排不变。` : '没有需要新增的任务。确认后保存每日时间。'}
        </span>
      </div>
      <div className="divide-y divide-[var(--qh-border)] border-y border-[var(--qh-border)]">
        {days.map(day => (
          <details key={day.date}>
            <summary className="qh-focus-ring cursor-pointer py-2.5 text-sm">
              <span className="inline-block min-w-24 font-medium">{day.label}</span>
              {day.taskCount ? `${day.taskCount} 项 · ${day.plannedMinutes} 分钟` : '留空休息'}
              {day.overloaded && ' · 原有安排超出预算'}
            </summary>
            <ul className="pb-2 pl-5 text-sm text-[var(--qh-ink-secondary)]">
              {plan.tasks.filter(task => task.date === day.date && task.status !== 'skipped').map(task => (
                <li className="py-1 break-words" key={task.id}>
                  {task.title} · {task.plannedMinutes} 分钟{task.status === 'completed' && ' · 已完成'}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={primary} onClick={() => {
          generateSchedule(7, minutes);
          setFirstWeekGuide(undefined);
          requestAnimationFrame(() => document.querySelector('main')?.scrollTo(0, 0));
        }}>确认第一周计划</button>
        <button className={secondary} onClick={() => setFirstWeekGuide({ step: 'materials', paused: false, minutes })}>返回导入资料</button>
      </div>
    </>
  );
}

export function FirstWeekGuide({ step }: { step: 'materials' | 'plan' }) {
  const { state, setFirstWeekGuide, setActiveRoute, setSelectedCourseId } = useStudyStore();
  const [open, setOpen] = useState(false);
  const plan = () => {
    setOpen(false);
    setFirstWeekGuide({ ...state.firstWeekGuide, step: 'plan', paused: false });
  };

  return (
    <section aria-label="第一周引导" className="mb-4 rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] p-4 text-[var(--qh-ink)]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <CalendarBlank size={19} className="shrink-0 text-[var(--qh-accent-ink)]" />
          {step === 'plan' ? '安排接下来的七天' : '把自己的资料加进第一周'}
        </h2>
        <button className={secondary + ' inline-flex shrink-0 items-center gap-1'} onClick={() => {
          setFirstWeekGuide({ ...state.firstWeekGuide, step, paused: true });
        }}>稍后继续 <X size={15} /></button>
      </div>
      {step === 'plan' ? <WeekPreview /> : (
        <>
          <p className="mb-3 text-sm leading-relaxed text-[var(--qh-ink-secondary)]">
            选一份 PDF、Markdown 或 TXT 讲义，也可以粘贴章节目录。导入后会加入课程并排入任务。
            {state.aiConfig.provider !== 'builtin' && '当前启用了外部模型，资料可能发送至所选服务。仅想本地处理时，请先在设置里切换到内置引擎。'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button className={primary} onClick={() => setOpen(true)}>导入我的资料</button>
            <button className={secondary} onClick={plan}>跳过导入，使用现有课程</button>
          </div>
          {open && <Suspense fallback={<p role="status">正在打开课程导入…</p>}>
            <ImportDrawer open openRequestSeq={1} onClose={() => setOpen(false)}
              onImported={plan} onCourseCreated={setSelectedCourseId} onNavigate={setActiveRoute} />
          </Suspense>}
        </>
      )}
      <p className="mt-2 text-xs text-[var(--qh-ink-muted)]">可从「新手引导」继续。未提交的文件和文字不会保存。</p>
    </section>
  );
}
