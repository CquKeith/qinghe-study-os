import React from 'react';
import {
  Cards,
  CheckCircle,
  Headphones,
  Keyboard,
  Pause,
  PencilSimple,
  Play,
  Repeat,
  SpeakerHigh,
  Stop,
} from '@phosphor-icons/react';
import type { FlashcardDeckKind } from '../../../types';
import { EAR_SPEED_OPTIONS } from './flashcardHelpers';
import type { EarPlaySpeed, FlashcardStudyMode } from './types';

export interface FlashcardToolsPanelProps {
  activeDeck: FlashcardDeckKind;
  studyMode: FlashcardStudyMode;
  speechSupported: boolean;
  spellingAutoSpeak: boolean;
  earModeActive: boolean;
  earPaused: boolean;
  earSpeed: EarPlaySpeed;
  earLoop: boolean;
  earPhaseLabel: string;
  earProgressText: string;
  activeDeckCardCount: number;
  onSwitchStudyMode: (mode: FlashcardStudyMode) => void;
  onToggleSpellingAutoSpeak: () => void;
  onSetEarSpeed: (speed: EarPlaySpeed) => void;
  onToggleEarLoop: () => void;
  onToggleEarPause: () => void;
  onStartEarMode: () => void;
  onStopEarMode: () => void;
}

export const FlashcardToolsPanel: React.FC<FlashcardToolsPanelProps> = ({
  activeDeck,
  studyMode,
  speechSupported,
  spellingAutoSpeak,
  earModeActive,
  earPaused,
  earSpeed,
  earLoop,
  earPhaseLabel,
  earProgressText,
  activeDeckCardCount,
  onSwitchStudyMode,
  onToggleSpellingAutoSpeak,
  onSetEarSpeed,
  onToggleEarLoop,
  onToggleEarPause,
  onStartEarMode,
  onStopEarMode,
}) => {
  return (
    <>
      {/* Study Mode Segmented Switch: 翻卡复习 vs 拼写默写 */}
      <div className="qh-card flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="闪卡学习模式切换"
            className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studyMode === 'flip'}
              onClick={() => onSwitchStudyMode('flip')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                studyMode === 'flip'
                  ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <Cards size={14} weight={studyMode === 'flip' ? 'fill' : 'duotone'} />
              <span>翻卡复习</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studyMode === 'spelling'}
              onClick={() => onSwitchStudyMode('spelling')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                studyMode === 'spelling'
                  ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <PencilSimple
                size={14}
                weight={studyMode === 'spelling' ? 'fill' : 'duotone'}
              />
              <span>拼写默写</span>
            </button>
          </div>
          <span className="text-[11.5px] text-[var(--qh-ink-muted)]">
            {studyMode === 'spelling'
              ? '看中文释义 + 听音辨词拼写 · 逐字母视觉 Diff 校验并联动 FSRS 推荐评分'
              : '主动回忆翻面 + 磨耳朵听背双模式 · 键盘 1-4 / A-S-D-F 极速调度'}
          </span>
        </div>

        {studyMode === 'spelling' && speechSupported && (
          <button
            type="button"
            onClick={onToggleSpellingAutoSpeak}
            aria-pressed={spellingAutoSpeak}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition ${
              spellingAutoSpeak
                ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
            }`}
          >
            <SpeakerHigh size={12} weight={spellingAutoSpeak ? 'fill' : 'bold'} />
            <span>切卡自动朗读</span>
          </button>
        )}
      </div>

      {/* 磨耳朵自动连播听背模式 Control Dock */}
      <div className="qh-card flex flex-wrap items-center justify-between gap-2.5 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border transition ${
              earModeActive
                ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
            }`}
          >
            <Headphones
              size={16}
              weight={earModeActive ? 'fill' : 'duotone'}
              className={earModeActive && !earPaused ? 'animate-pulse' : ''}
            />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[13px] font-semibold text-[var(--qh-ink)]">
                磨耳朵连播
              </span>
              {earModeActive ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${
                    earPaused
                      ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                      : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                  }`}
                >
                  {!earPaused && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--qh-accent)] qh-pulse-dot" />
                  )}
                  <span>
                    {earPaused ? '已暂停' : earPhaseLabel || '连播中'}
                    {earProgressText ? ` · ${earProgressText}` : ''}
                  </span>
                </span>
              ) : (
                <span className="text-[11px] text-[var(--qh-ink-muted)]">
                  {activeDeck === 'english_vocab'
                    ? '英文连读 2 遍 → 1.6s 思考 → 自动翻面读中文与熟词僻义'
                    : activeDeck === 'bio_term'
                      ? '术语朗读 → 1.6s 思考 → 自动翻面读南大核心定义'
                      : '正面朗读 → 1.6s 思考 → 自动翻面读背面解析'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Speed Pills (0.8x / 1.0x / 1.2x) */}
          <div
            className="inline-flex items-center gap-0.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-0.5"
            role="group"
            aria-label="磨耳朵连播语速"
          >
            {EAR_SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onSetEarSpeed(spd)}
                className={`font-mono-num rounded-[6px] px-2 py-1 text-[11px] font-semibold transition ${
                  earSpeed === spd
                    ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                    : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                {spd.toFixed(1)}x
              </button>
            ))}
          </div>

          {/* Loop Toggle */}
          <button
            type="button"
            onClick={onToggleEarLoop}
            aria-pressed={earLoop}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border px-2.5 py-1.5 text-[11.5px] font-medium transition ${
              earLoop
                ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
            }`}
          >
            <Repeat size={13} weight={earLoop ? 'bold' : 'regular'} />
            <span>循环播放</span>
          </button>

          {/* Pause / Resume Button (visible when active) */}
          {earModeActive && (
            <button
              type="button"
              onClick={onToggleEarPause}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-subtle)]"
            >
              {earPaused ? (
                <>
                  <Play size={13} weight="fill" className="text-[var(--qh-accent)]" />
                  <span>继续</span>
                </>
              ) : (
                <>
                  <Pause size={13} weight="fill" className="text-[var(--qh-warn)]" />
                  <span>暂停</span>
                </>
              )}
            </button>
          )}

          {/* Primary Start / Stop Toggle Button */}
          <button
            type="button"
            disabled={!speechSupported || activeDeckCardCount === 0}
            onClick={() => {
              if (earModeActive) {
                onStopEarMode();
              } else {
                onStartEarMode();
              }
            }}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 py-1.5 text-xs font-semibold shadow-xs transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
              earModeActive
                ? 'border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)] hover:opacity-90'
                : 'bg-[var(--qh-accent)] text-white hover:bg-[var(--qh-accent-hover)]'
            }`}
          >
            {earModeActive ? (
              <>
                <Stop size={13} weight="fill" />
                <span>停止连播</span>
              </>
            ) : (
              <>
                <Play size={13} weight="fill" />
                <span>开启磨耳朵连播</span>
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
};

export interface FlashcardShortcutRibbonProps {
  studyMode: FlashcardStudyMode;
  hasCurrentCard: boolean;
  isFlipped: boolean;
  lastRatedHint: string | null;
  remainingDueAfterBatch: number;
  activeDeckDescription: string;
}

export const FlashcardShortcutRibbon: React.FC<FlashcardShortcutRibbonProps> = ({
  studyMode,
  hasCurrentCard,
  isFlipped,
  lastRatedHint,
  remainingDueAfterBatch,
  activeDeckDescription,
}) => {
  return (
    <div
      aria-label="闪卡键盘快捷键说明"
      className="flex flex-wrap items-center justify-between gap-2.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2.5 text-[11.5px]"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[var(--qh-ink-secondary)]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--qh-ink)]">
          <Keyboard size={14} weight="duotone" className="text-[var(--qh-accent)]" />
          {studyMode === 'spelling' ? '拼写键位' : '键盘速背'}
        </span>
        {studyMode === 'spelling' ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[var(--qh-accent-ink)]">
              <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                Enter
              </kbd>
              <span>核对拼写</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--qh-ink-secondary)]">
              <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                1-4
              </kbd>
              <span>核对后 FSRS 评分（输入时已暂停）</span>
            </span>
          </>
        ) : (
          <>
            <span
              className={`inline-flex items-center gap-1.5 rounded-[7px] px-1.5 py-0.5 transition ${
                hasCurrentCard && !isFlipped
                  ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                  : 'text-[var(--qh-ink-secondary)]'
              }`}
            >
              <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                Space
              </kbd>
              <span>翻面</span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-[7px] px-1.5 py-0.5 transition ${
                hasCurrentCard && isFlipped
                  ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                  : 'text-[var(--qh-ink-secondary)]'
              }`}
            >
              <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                1-4
              </kbd>
              <span className="text-[10px] text-[var(--qh-ink-muted)]">/</span>
              <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                A S D F
              </kbd>
              <span>FSRS 评分</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                R
              </kbd>
              <span>朗读发音</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                ←
              </kbd>
              <kbd className="font-mono-num inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)] shadow-[0_1px_0_var(--qh-border)]">
                →
              </kbd>
              <span>切卡</span>
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        {lastRatedHint ? (
          <span className="inline-flex items-center gap-1 font-medium text-[var(--qh-accent-ink)]">
            <CheckCircle size={13} weight="fill" />
            {lastRatedHint}
          </span>
        ) : remainingDueAfterBatch > 0 ? (
          <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
            本轮之外还有 {remainingDueAfterBatch} 张待学
          </span>
        ) : (
          <span className="text-[11px] text-[var(--qh-ink-muted)]">
            {activeDeckDescription}
          </span>
        )}
      </div>
    </div>
  );
};
