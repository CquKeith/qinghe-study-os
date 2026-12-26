import React from 'react';
import {
  Cpu,
  GearSix,
  Sparkle,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import type { AiRuntimeAttribution } from '../../../types';
import { MathText } from '../../common/MathText';
import {
  formatExamAttributionLatency,
  getExamAttributionTitle,
} from './examShared';

export function renderExamAttributionPill(attr?: AiRuntimeAttribution) {
  if (!attr) return null;
  const latency = formatExamAttributionLatency(attr.latencyMs);
  if (attr.isLiveExternal) {
    return (
      <span
        data-ai-attribution="live"
        className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B] whitespace-nowrap"
      >
        <Sparkle size={11} weight="fill" className="shrink-0" />
        <span>
          {getExamAttributionTitle(attr)}
          {latency}
        </span>
      </span>
    );
  }
  const reason = attr.fallbackReason?.trim();
  if (reason) {
    const shortReason = reason.length > 34 ? `${reason.slice(0, 34)}…` : reason;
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

export interface MultimodalDisclosureBannerProps {
  compact?: boolean;
  onNavigateToAiSettings?: () => void;
}

export function MultimodalDisclosureBanner({
  compact,
  onNavigateToAiSettings,
}: MultimodalDisclosureBannerProps) {
  return (
    <div
      data-multimodal-warning="true"
      className={`flex flex-wrap items-start justify-between gap-3 rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] ${
        compact ? 'px-3 py-2.5' : 'px-3.5 py-3'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <Warning
          size={16}
          weight="fill"
          className="mt-0.5 shrink-0 text-[var(--qh-warn)]"
        />
        <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink)]">
          <span className="font-semibold text-[var(--qh-warn)]">
            未启用外部多模态视觉识图：
          </span>
          当前未配置支持多模态视觉的外部模型（如 Gemini API），无法真正读取图片内容；若直接提交，系统将仅使用离线规则兜底（未进行真实图片 OCR）。如需真实拍照识题，请先到「督学与设置」配置多模态模型。
        </p>
      </div>
      {onNavigateToAiSettings && (
        <button
          type="button"
          onClick={onNavigateToAiSettings}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--qh-warn)] transition hover:bg-[var(--qh-surface-subtle)] active:scale-[0.98]"
        >
          <GearSix size={13} weight="duotone" />
          <span>前往「督学与设置」配置</span>
        </button>
      )}
    </div>
  );
}

export function renderPassageParagraph(
  paragraph: string,
  highlightSentence?: string
): React.ReactNode {
  const target = highlightSentence?.trim();
  if (!target) {
    return <MathText text={paragraph} />;
  }
  let idx = paragraph.indexOf(target);
  if (idx === -1) {
    idx = paragraph.toLowerCase().indexOf(target.toLowerCase());
  }
  if (idx === -1) {
    return <MathText text={paragraph} />;
  }
  const before = paragraph.slice(0, idx);
  const matched = paragraph.slice(idx, idx + target.length);
  const after = paragraph.slice(idx + target.length);
  return (
    <>
      {before && <MathText text={before} />}
      <mark className="rounded-[4px] bg-[#E7F4EE] px-1 py-0.5 text-[#14241E] ring-1 ring-[#B9DEC9]">
        <MathText text={matched} />
      </mark>
      {after && <MathText text={after} />}
    </>
  );
}
