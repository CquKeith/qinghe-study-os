import React from 'react';
import {
  ArrowCounterClockwise,
  Check,
  CheckCircle,
  Eye,
  Lightbulb,
  PencilSimple,
  SpeakerHigh,
  Warning,
} from '@phosphor-icons/react';
import type { FlashcardItem, FSRSRating } from '../../../types';
import { MathText } from '../../common/MathText';
import type {
  SpeechAccent,
  SpellingCheckResult,
  SpellingTargetInfo,
} from './types';

export interface SpellingDictationPanelProps {
  currentCard: FlashcardItem;
  currentSpellingInfo: SpellingTargetInfo;
  parsedMathBack: { core: string; pitfall?: string } | null;
  speechSupported: boolean;
  isSpeaking: boolean;
  accent: SpeechAccent;
  spellingInput: string;
  spellingHintCount: number;
  spellingResult: SpellingCheckResult | null;
  spellingInputRef: React.RefObject<HTMLInputElement | null>;
  predictedIntervals: Record<FSRSRating, string> | null;
  onSpellingInputChange: (value: string) => void;
  onSpeakText: (text: string, customAccent?: SpeechAccent | 'zh-CN') => void;
  onSubmitSpelling: (e?: React.FormEvent, forceReveal?: boolean) => void;
  onSpellingHint: () => void;
  onRetrySpelling: () => void;
  onRate: (rating: FSRSRating) => void;
}

export const SpellingDictationPanel: React.FC<SpellingDictationPanelProps> = ({
  currentCard,
  currentSpellingInfo,
  parsedMathBack,
  speechSupported,
  isSpeaking,
  accent,
  spellingInput,
  spellingHintCount,
  spellingResult,
  spellingInputRef,
  predictedIntervals,
  onSpellingInputChange,
  onSpeakText,
  onSubmitSpelling,
  onSpellingHint,
  onRetrySpelling,
  onRate,
}) => {
  return (
    <>
      {/* ================= SPELLING DICTATION STAGE ================= */}
      <div className="flex min-h-[395px] flex-col justify-between gap-5 px-6 py-6 sm:px-9 sm:py-7">
        {/* Meaning, Secondary Meaning, Phonetic & Audio Prompt */}
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                <PencilSimple size={12} weight="bold" />
                拼写默写
              </span>
              {currentCard.pos && (
                <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
                  {currentCard.pos}
                </span>
              )}
              {currentCard.phonetic && (
                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-xs text-[var(--qh-ink-secondary)]">
                  {currentCard.phonetic}
                </span>
              )}
              <span className="font-mono-num inline-flex items-center rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)]">
                {currentSpellingInfo.unitCount} {currentSpellingInfo.unitLabel}
              </span>
            </div>

            <button
              type="button"
              disabled={!speechSupported}
              onClick={() =>
                onSpeakText(
                  currentSpellingInfo.target,
                  currentSpellingInfo.isEnglishLike ? accent : 'zh-CN'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <SpeakerHigh
                size={14}
                weight={isSpeaking ? 'fill' : 'bold'}
                className={isSpeaking ? 'animate-pulse' : ''}
              />
              <span>听音辨词 · 朗读发音</span>
            </button>
          </div>

          {/* Chinese Meaning Prompt Box */}
          <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-5 py-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--qh-ink-muted)]">
              {currentCard.deck === 'math_formula'
                ? '根据适用条件默写公式 / 定理名称'
                : '请根据中文释义拼写对应词条'}
            </div>
            <div className="mt-1.5 select-text text-[18px] font-bold leading-relaxed text-[var(--qh-ink)] sm:text-[20px]">
              <MathText
                text={parsedMathBack ? parsedMathBack.core : currentCard.back}
              />
            </div>
            {currentSpellingInfo.hintSubtitle && (
              <p className="mt-1.5 text-[11.5px] text-[var(--qh-ink-muted)]">
                {currentSpellingInfo.hintSubtitle}
              </p>
            )}
          </div>

          {/* Optional Secondary Meaning Callout */}
          {currentCard.secondaryMeaning && (
            <div className="relative overflow-hidden rounded-[11px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-4 py-2.5">
              <span
                className="absolute inset-y-0 left-0 w-1 bg-[var(--qh-warn)]"
                aria-hidden="true"
              />
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--qh-warn)]">
                <Lightbulb size={13} weight="fill" />
                <span>熟词僻义 / 高频考点提示</span>
              </div>
              <div className="mt-1 text-xs leading-relaxed text-[var(--qh-ink)]">
                <MathText text={currentCard.secondaryMeaning} />
              </div>
            </div>
          )}
        </div>

        {!spellingResult ? (
          /* ---------- INPUT & PROGRESSIVE HINT PHASE ---------- */
          <form
            onSubmit={(e) => onSubmitSpelling(e, false)}
            className="space-y-4"
          >
            {/* Word-Length Visual Letter Slots */}
            {Array.from(currentSpellingInfo.target).length <= 36 && (
              <div
                aria-label="拼写字数槽位提示"
                className="flex flex-wrap items-center justify-center gap-1.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-3"
              >
                {(() => {
                  let nonSepIndex = 0;
                  return Array.from(currentSpellingInfo.target).map((ch, idx) => {
                    if (ch === ' ') {
                      return (
                        <span
                          key={`sp-${idx}`}
                          className="w-3"
                          aria-hidden="true"
                        />
                      );
                    }
                    if (ch === '-' || ch === "'") {
                      return (
                        <span
                          key={`sep-${idx}`}
                          className="font-mono-num px-0.5 text-sm font-bold text-[var(--qh-ink-muted)]"
                        >
                          {ch}
                        </span>
                      );
                    }
                    const isRevealed = nonSepIndex < spellingHintCount;
                    nonSepIndex += 1;
                    return (
                      <span
                        key={`slot-${idx}`}
                        className={`font-mono-num inline-flex h-8 min-w-[26px] items-center justify-center rounded-[7px] border px-1.5 text-sm font-bold transition ${
                          isRevealed
                            ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[#1B7F5C] [[data-theme=dark]_&]:text-[#5AD4A4]'
                            : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)]'
                        }`}
                      >
                        {isRevealed ? ch : '_'}
                      </span>
                    );
                  });
                })()}
              </div>
            )}

            {/* Spelling Text Input */}
            <div className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  ref={spellingInputRef}
                  type="text"
                  autoFocus
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={spellingInput}
                  onChange={(e) => onSpellingInputChange(e.target.value)}
                  placeholder={
                    currentSpellingInfo.isEnglishLike
                      ? `输入 ${currentSpellingInfo.unitCount} 个字母的英文拼写，按 Enter 核对…`
                      : `输入目标词条（共 ${currentSpellingInfo.unitCount} 个字符），按 Enter 核对…`
                  }
                  aria-label="拼写默写输入框"
                  className="font-mono-num flex-1 rounded-[11px] border-2 border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-4 py-3 text-base font-semibold tracking-wide text-[var(--qh-ink)] placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--qh-ink-muted)] transition focus:border-[var(--qh-accent)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[11px] bg-[var(--qh-accent)] px-5 py-3 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.99]"
                >
                  <Check size={15} weight="bold" />
                  <span>核对拼写</span>
                  <kbd className="font-mono-num rounded-[5px] bg-white/20 px-1.5 py-0.5 text-[10.5px] font-semibold text-white">
                    Enter
                  </kbd>
                </button>
              </div>

              {/* Progressive Hint & Direct Reveal Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={spellingHintCount >= currentSpellingInfo.unitCount}
                    onClick={onSpellingHint}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] hover:text-[var(--qh-accent-ink)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Lightbulb
                      size={13}
                      weight="duotone"
                      className="text-[var(--qh-warn)]"
                    />
                    <span>提示下一个字母</span>
                    <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                      ({spellingHintCount}/{currentSpellingInfo.unitCount})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSubmitSpelling(undefined, true)}
                    className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                  >
                    <Eye size={13} />
                    <span>不会，直接看答案</span>
                  </button>
                </div>

                <span className="text-[11px] text-[var(--qh-ink-muted)]">
                  输入期间全局快捷键已自动暂停，防误触
                </span>
              </div>
            </div>
          </form>
        ) : (
          /* ---------- CHARACTER-BY-CHARACTER DIFF & RECOMMENDATION PHASE ---------- */
          <div className="space-y-4">
            {/* Diff Result Card */}
            <div
              className={`rounded-[12px] border p-4 ${
                spellingResult.isExactMatch
                  ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]'
                  : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {spellingResult.isExactMatch ? (
                    <CheckCircle
                      size={18}
                      weight="fill"
                      className="text-[#1B7F5C] [[data-theme=dark]_&]:text-[#5AD4A4]"
                    />
                  ) : (
                    <Warning
                      size={18}
                      weight="fill"
                      className="text-[#C93B3B] [[data-theme=dark]_&]:text-[#EB6464]"
                    />
                  )}
                  <span
                    className={`text-sm font-bold ${
                      spellingResult.isExactMatch
                        ? 'text-[#1B7F5C] [[data-theme=dark]_&]:text-[#5AD4A4]'
                        : 'text-[#C93B3B] [[data-theme=dark]_&]:text-[#EB6464]'
                    }`}
                  >
                    {spellingResult.isExactMatch
                      ? spellingHintCount > 0
                        ? `拼写核对通过（使用了 ${spellingHintCount} 次字母提示）`
                        : '拼写完全正确'
                      : '存在拼写偏差，请对照逐字母差异强化记忆'}
                  </span>
                </div>

                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--qh-ink)]">
                  匹配度 {spellingResult.accuracyPct}%
                </span>
              </div>

              {/* Character-by-Character Visual Diff */}
              <div className="mt-3 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--qh-ink-muted)]">
                  <span className="font-semibold text-[var(--qh-ink-secondary)]">
                    逐字母视觉比对（Character Diff）
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-[#1B7F5C]" />
                      <span>匹配</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-[#C93B3B]" />
                      <span>拼错 / 漏拼</span>
                    </span>
                  </div>
                </div>

                <div
                  aria-label="拼写逐字母对比结果"
                  className="flex flex-wrap items-center gap-1"
                >
                  {spellingResult.tokens.map((tok, idx) => {
                    if (tok.char === ' ') {
                      return (
                        <span
                          key={`diff-sp-${idx}`}
                          className="w-2.5"
                          aria-hidden="true"
                        />
                      );
                    }
                    if (tok.status === 'match') {
                      return (
                        <span
                          key={`diff-${idx}`}
                          className="font-mono-num inline-flex min-w-[26px] items-center justify-center rounded-[6px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-1.5 py-1 text-base font-bold text-[#1B7F5C] [[data-theme=dark]_&]:text-[#5AD4A4]"
                        >
                          {tok.char}
                        </span>
                      );
                    }
                    if (tok.status === 'wrong') {
                      return (
                        <span
                          key={`diff-${idx}`}
                          title={`误输入：${tok.char}`}
                          className="font-mono-num inline-flex min-w-[26px] items-center justify-center rounded-[6px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-1.5 py-1 text-base font-bold text-[#C93B3B] line-through decoration-2 [[data-theme=dark]_&]:text-[#EB6464]"
                        >
                          {tok.char}
                        </span>
                      );
                    }
                    return (
                      <span
                        key={`diff-${idx}`}
                        title={`漏拼标准字符：${tok.char}`}
                        className="font-mono-num inline-flex min-w-[26px] items-center justify-center rounded-[6px] border border-dashed border-[#C93B3B] bg-[var(--qh-danger-bg)] px-1.5 py-1 text-base font-bold text-[#C93B3B] [[data-theme=dark]_&]:border-[#EB6464] [[data-theme=dark]_&]:text-[#EB6464]"
                      >
                        {tok.char}
                      </span>
                    );
                  })}
                </div>

                {/* Target Answer Reference Row */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-2.5 text-xs">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-[var(--qh-ink-muted)]">标准拼写：</span>
                    <span className="font-mono-num select-text text-base font-bold text-[var(--qh-ink)]">
                      {spellingResult.target}
                    </span>
                    {currentCard.front.trim() !== spellingResult.target && (
                      <span className="text-[11.5px] text-[var(--qh-ink-secondary)]">
                        （完整正面：<MathText text={currentCard.front} />）
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {speechSupported && (
                      <button
                        type="button"
                        onClick={() =>
                          onSpeakText(
                            spellingResult.target,
                            currentSpellingInfo.isEnglishLike ? accent : 'zh-CN'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)]"
                      >
                        <SpeakerHigh size={12} weight="bold" />
                        <span>再听发音</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onRetrySpelling}
                      className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-subtle)]"
                    >
                      <ArrowCounterClockwise size={12} weight="bold" />
                      <span>重新拼写</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 1-Click FSRS Rating Recommendation Action Row */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-xs font-semibold text-[var(--qh-ink)]">
                  {spellingResult.isExactMatch
                    ? '拼写全对 → 推荐「记得良好 / 非常轻松」'
                    : '有拼错 → 推荐「忘记重来」'}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {spellingResult.isExactMatch ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onRate(3)}
                        className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--qh-accent)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)]"
                      >
                        <Check size={13} weight="bold" />
                        <span>记得良好（{predictedIntervals?.[3] ?? '3 天'}）</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRate(4)}
                        className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent)]"
                      >
                        <span>非常轻松（{predictedIntervals?.[4] ?? '6 天'}）</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onRate(1)}
                        className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#C93B3B] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-90"
                      >
                        <span>忘记重来（本轮复测）</span>
                      </button>
                      <button
                        type="button"
                        onClick={onRetrySpelling}
                        className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)]"
                      >
                        <ArrowCounterClockwise size={13} weight="bold" />
                        <span>重新拼写</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Supplementary Example / Mnemonic / Formula after Submit */}
            {currentCard.latex && (
              <div className="rounded-[11px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] px-4 py-2.5">
                <MathText text={`$$${currentCard.latex}$$`} />
              </div>
            )}
            {currentCard.example && (
              <div className="rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-2.5 text-xs">
                <div className="font-semibold text-[var(--qh-ink-muted)]">
                  真题例句参考
                </div>
                <p className="mt-1 border-l-2 border-[var(--qh-accent)] pl-2.5 leading-relaxed text-[var(--qh-ink)]">
                  <MathText text={currentCard.example} />
                </p>
                {currentCard.exampleZh && (
                  <p className="mt-1 pl-3 text-[var(--qh-ink-secondary)]">
                    <MathText text={currentCard.exampleZh} />
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Spelling Mode Footer */}
      <div className="border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-5 py-4">
        {!spellingResult ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--qh-ink-secondary)]">
            <span>
              按{' '}
              <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                Enter
              </kbd>{' '}
              提交核对 · 拼错可无限次重写直至肌肉记忆巩固
            </span>
            <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
              已复习 {currentCard.fsrs.reps} 次 · 稳定度{' '}
              {currentCard.fsrs.stability} 天
            </span>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-secondary)]">
              <span className="font-medium">
                选择 FSRS 评分进入下一张卡片（已按拼写结果标出推荐档位）：
              </span>
              <span className="font-mono-num hidden text-[var(--qh-ink-muted)] sm:inline">
                快捷键 1-4 或 A / S / D / F
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => onRate(1)}
                className={`flex flex-col items-start gap-1 rounded-[11px] border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                  !spellingResult.isExactMatch
                    ? 'border-[var(--qh-danger)] bg-[var(--qh-danger-bg)] ring-1 ring-[var(--qh-danger)]/40'
                    : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] hover:border-[var(--qh-danger)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="text-[13px] font-bold text-[var(--qh-danger)]">
                    忘记重来
                  </span>
                  {!spellingResult.isExactMatch && (
                    <span className="rounded bg-[var(--qh-danger)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      推荐
                    </span>
                  )}
                </div>
                <span className="font-mono-num text-[11px] text-[var(--qh-danger)] opacity-90">
                  {predictedIntervals?.[1] ?? '12 小时'} · 本轮复测
                </span>
              </button>

              <button
                type="button"
                onClick={() => onRate(2)}
                className="flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-warn)] active:scale-[0.98]"
              >
                <span className="text-[13px] font-bold text-[var(--qh-warn)]">
                  模糊困难
                </span>
                <span className="font-mono-num text-[11px] text-[var(--qh-warn)] opacity-90">
                  下次：{predictedIntervals?.[2] ?? '1 天'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onRate(3)}
                className={`flex flex-col items-start gap-1 rounded-[11px] border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                  spellingResult.isExactMatch
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] ring-1 ring-[var(--qh-accent)]/40'
                    : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] hover:border-[var(--qh-accent)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="text-[13px] font-bold text-[var(--qh-accent-ink)]">
                    记得良好
                  </span>
                  {spellingResult.isExactMatch && (
                    <span className="rounded bg-[var(--qh-accent)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      推荐
                    </span>
                  )}
                </div>
                <span className="font-mono-num text-[11px] text-[var(--qh-accent-ink)] opacity-90">
                  下次：{predictedIntervals?.[3] ?? '3 天'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onRate(4)}
                className={`flex flex-col items-start gap-1 rounded-[11px] border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                  spellingResult.isExactMatch && spellingHintCount === 0
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-surface)] ring-1 ring-[var(--qh-accent)]/35'
                    : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="text-[13px] font-bold text-[var(--qh-ink)]">
                    非常轻松
                  </span>
                  {spellingResult.isExactMatch && spellingHintCount === 0 && (
                    <span className="rounded border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-accent-ink)]">
                      推荐
                    </span>
                  )}
                </div>
                <span className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                  下次：{predictedIntervals?.[4] ?? '6 天'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
