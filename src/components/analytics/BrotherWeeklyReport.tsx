import { useEffect, useState } from 'react';
import { Copy, X } from '@phosphor-icons/react';
import { buildBrotherWeeklyNote, type WeeklyReportMetrics } from '../../services/reportCardCanvas';

interface Props {
  metrics: WeeklyReportMetrics;
  onClose: () => void;
}

export function BrotherWeeklyReport({ metrics, onClose }: Props) {
  const [help, setHelp] = useState('');
  const [consent, setConsent] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const preview = buildBrotherWeeklyNote(metrics, help);
  const demo = metrics.profileMode === 'demo';
  const canCopy = !demo && consent === preview;

  // A live progress change must invalidate consent even if totals later revert.
  useEffect(() => {
    setConsent(null);
  }, [preview, demo]);

  async function copyPreview() {
    if (!canCopy) return;
    setConsent(null);
    try {
      await navigator.clipboard.writeText(preview);
      setFeedback('已复制到剪贴板，还没有发送。请自行选择发给谁。');
    } catch {
      setFeedback('无法访问剪贴板，请选中预览文字手动复制。');
    }
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/55 p-3"
      role="dialog" aria-modal="true" aria-labelledby="brother-report-heading">
      <div className="flex max-h-[92vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-xl sm:max-h-[90vh]">
        <header className="flex items-center justify-between border-b border-[var(--qh-border)] px-5 py-3">
          <h2 id="brother-report-heading" className="font-semibold">给哥哥的周报</h2>
          <button type="button" aria-label="关闭周报" onClick={onClose} className="qh-focus-ring rounded-lg p-2"><X size={18} /></button>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-sm">
          <p className="leading-relaxed text-[var(--qh-ink-secondary)]">
            仅自己可见。青禾不会自动发送周报，也不会附上姓名、成绩、答题内容或使用记录。
          </p>
          <label className="block font-medium">
            哪件事有点难，想让哥哥怎么帮你？（选填）
            <textarea rows={2} maxLength={160} value={help}
              placeholder="比如，这周有两道积分题没想通，周末能陪我看一下吗？"
              onKeyDown={(event) => { if (event.key !== 'Escape') event.stopPropagation(); }}
              onChange={(event) => {
                setHelp(event.target.value);
                setConsent(null);
                setFeedback('');
              }}
              className="qh-focus-ring mt-2 block w-full rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 font-normal" />
          </label>
          <section className="rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-4">
            <h3 className="mb-2 text-xs font-semibold text-[var(--qh-accent-ink)]">周报预览</h3>
            <p data-testid="brother-report-preview" className="whitespace-pre-wrap break-words leading-6 tabular-nums">{preview}</p>
          </section>
          {demo ? <p>当前是演示档案，切回正式档案后才能复制周报。</p> : (
            <label className="flex cursor-pointer items-start gap-2">
              <input type="checkbox" checked={canCopy}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--qh-accent)]"
                onChange={(event) => {
                  setConsent(event.target.checked ? preview : null);
                  setFeedback('');
                }} />
              我同意本次分享预览中的文字
            </label>
          )}
          <p role="status" className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
            {feedback || '取消勾选可撤回同意。修改内容、复制或关闭后需要重新确认。已复制的文字无法远程撤回。'}
          </p>
        </div>
        <footer className="flex justify-end gap-2 border-t border-[var(--qh-border)] px-5 py-3 text-sm font-medium">
          <button type="button" onClick={onClose} className="qh-focus-ring rounded-lg px-4 py-2">暂不分享</button>
          <button type="button" onClick={copyPreview} disabled={!canCopy}
            className="qh-focus-ring inline-flex items-center gap-2 rounded-lg bg-[#1B7F5C] px-4 py-2 text-white hover:bg-[#15694B] disabled:cursor-not-allowed disabled:opacity-50">
            <Copy size={16} />复制本次周报
          </button>
        </footer>
      </div>
    </div>
  );
}
