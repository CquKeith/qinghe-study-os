import { X } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { formatDateKey, rescheduleOverdueTasks } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import { MathText } from './MathText';

function currentMinute() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() + 1;
}

export function RecoveryDialog({ onClose }: { onClose: () => void }) {
  const { state, todayKey, rescheduleOverdue } = useStudyStore();
  const limit = state.supervision.dailyBudgetMinutes;
  const [minutes, setMinutes] = useState(String(limit));
  const [start, setStart] = useState(currentMinute);
  const dialog = useRef<HTMLDialogElement>(null);
  const budget = Number(minutes);
  const valid = Number.isInteger(budget) && budget > 0 && budget <= limit;
  const plan = rescheduleOverdueTasks(
    state.tasks, valid ? budget : 0, todayKey, start,
    state.activeQuiz?.status === 'completed' ? undefined : state.activeQuiz?.taskId
  );

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const timer = window.setInterval(() => setStart(currentMinute()), 30_000);
    return () => {
      window.clearInterval(timer);
      element.close();
    };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="recovery-title" onCancel={onClose}
      className="m-auto w-[min(34rem,94vw)] rounded-2xl border border-[var(--qh-border)] bg-[var(--qh-surface)] p-0 text-[var(--qh-ink)] backdrop:bg-black/45">
      <div className="max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden">
        <header className="flex items-center justify-between px-5 pt-4">
          <h2 id="recovery-title" className="font-semibold text-lg">分几天补上落下的课</h2>
          <button type="button" aria-label="关闭补学预览" onClick={onClose} className="qh-focus-ring p-2"><X size={18} /></button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-2 pb-5 space-y-3 text-sm">
          <p className="text-[var(--qh-ink-secondary)]">从现在起看 7 天，先扣除原计划占用的时间。已完成、跳过或正在进行的任务保持原样。</p>
          <label className="flex flex-wrap items-center gap-2 font-mono-num">
            每天最多学
            <input type="number" min="1" max={limit} value={minutes} onChange={e => setMinutes(e.target.value)}
              onKeyDown={e => { if (e.key !== 'Escape') e.stopPropagation(); }}
              className="qh-focus-ring w-20 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-2 text-center" />
            分钟（含原计划）
          </label>
          {!valid ? <p role="alert">请填写 1 至 {limit} 之间的整数。</p> : (
            <>
              <p role="status" className="text-[var(--qh-accent-ink)] font-medium font-mono-num">
                {plan.movedCount ? `${plan.movedCount} 项补学，分 ${plan.days.length} 天完成` : plan.summary}
              </p>
              {plan.days.map(day => (
                <section key={day.date} className="space-y-2 rounded-xl border border-[var(--qh-border)] p-3">
                  <h3 className="flex flex-wrap justify-between gap-1 font-mono-num font-semibold">
                    <span>{day.label}</span>
                    <span>原有 {day.plannedMinutes} + 补学 {day.addedMinutes} 分钟</span>
                  </h3>
                  {day.moved.map(task => (
                    <div key={task.id} className="flex flex-wrap gap-x-3 text-[var(--qh-ink-secondary)]">
                      <span className="font-mono-num">{task.scheduledSlot}</span>
                      <span className="min-w-0 break-words"><MathText text={task.title} /></span>
                    </div>
                  ))}
                </section>
              ))}
              {!!plan.unplaced.length && (
                <details className="text-[var(--qh-ink-secondary)]">
                  <summary className="cursor-pointer">时间不足，{plan.unplaced.length} 项保留原日期</summary>
                  {plan.unplaced.map(t => <p key={t.id} className="mt-1 break-words">{t.date} · <MathText text={t.title} /> · {t.plannedMinutes} 分钟</p>)}
                </details>
              )}
            </>
          )}
        </div>
        <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-[var(--qh-border)] px-5 py-3 text-sm">
          <button type="button" onClick={onClose} className="qh-focus-ring px-3 py-2">取消</button>
          <button type="button" disabled={!valid || !plan.movedCount} onClick={() => {
            if (todayKey !== formatDateKey() || start !== currentMinute()) {
              setStart(currentMinute());
              return;
            }
            rescheduleOverdue(budget, start);
            onClose();
          }} className="qh-focus-ring rounded-lg bg-[#1B7F5C] text-white font-semibold px-4 py-2 disabled:opacity-45">确认补学安排</button>
        </footer>
      </div>
    </dialog>
  );
}
