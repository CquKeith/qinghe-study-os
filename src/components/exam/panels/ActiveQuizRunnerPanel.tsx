import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  BookOpenText,
  Brain,
  Camera,
  Cards,
  Check,
  CheckCircle,
  ClipboardText,
  Cpu,
  Image,
  Keyboard,
  Lightbulb,
  Lightning,
  ListChecks,
  NotePencil,
  QrCode,
  Repeat,
  ShieldCheck,
  Sparkle,
  Timer,
  Warning,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  type QuizSubmissionInput,
  useStudyStore,
} from '../../../store/useStudyStore';
import type {
  ActiveRoute,
  AiRuntimeAttribution,
  ExamReport,
  Question,
  QuestionPassage,
  WordLookupResult,
} from '../../../types';
import { MathText } from '../../common/MathText';
import { ScratchpadCanvas } from '../ScratchpadCanvas';
import {
  type ExamDraftImage,
  extractOptionLetter,
  extractSentenceContainingWord,
  formatAnswerDisplay,
  formatDuration,
  formatExamAttributionLatency,
  getExamAttributionTitle,
  type IncomingLanSnapPhoto,
  isEditableEventTarget,
  QUESTION_TYPE_LABELS,
  QUIZ_MODE_LABELS,
  type ReadingPassageGroup,
  stripOptionPrefix,
} from './examShared';
import {
  MultimodalDisclosureBanner,
  renderExamAttributionPill,
  renderPassageParagraph,
} from './ExamSharedBlocks';
import { ExamReportAnalytics } from './ExamHistoryPanel';
import { ExamTimingReportCard } from '../ExamTimingReportCard';

const completedQuizTimingCache = new Map<string, Record<string, number>>();

function msMapToSecondsMap(
  msMap: Record<string, number>
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [qId, ms] of Object.entries(msMap)) {
    if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 500) {
      out[qId] = Math.max(1, Math.round(ms / 1000));
    } else if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) {
      out[qId] = 0;
    }
  }
  return out;
}

export interface PassageReaderCardProps {
  passage: QuestionPassage;
  onLookupWord: (
    word: string,
    contextSentence?: string
  ) => Promise<WordLookupResult>;
  onSaveToFlashcards: (lookup: WordLookupResult) => { added: boolean };
}

export function PassageReaderCard({
  passage,
  onLookupWord,
  onSaveToFlashcards,
}: PassageReaderCardProps) {
  const [activeWord, setActiveWord] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<WordLookupResult | null>(
    null
  );
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [savedToDeck, setSavedToDeck] = useState(false);
  const lookupSeqRef = useRef(0);
  const lastTriggerRef = useRef<{ word: string; at: number }>({
    word: '',
    at: 0,
  });

  useEffect(() => {
    lookupSeqRef.current += 1;
    setActiveWord(null);
    setLookupLoading(false);
    setLookupResult(null);
    setLookupError(null);
    setSavedToDeck(false);
  }, [passage.title]);

  const handleParagraphSelection = useCallback(
    (paragraph: string) => {
      const raw = window.getSelection()?.toString() ?? '';
      const trimmed = raw.trim().replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
      if (!/^[A-Za-z][A-Za-z'-]{2,24}$/.test(trimmed)) {
        return;
      }

      const now = Date.now();
      const lower = trimmed.toLowerCase();
      if (
        lastTriggerRef.current.word === lower &&
        now - lastTriggerRef.current.at < 300
      ) {
        return;
      }
      lastTriggerRef.current = { word: lower, at: now };

      const seq = ++lookupSeqRef.current;
      const contextSentence = extractSentenceContainingWord(paragraph, trimmed);

      setActiveWord(trimmed);
      setLookupLoading(true);
      setLookupError(null);
      setSavedToDeck(false);

      void onLookupWord(trimmed, contextSentence)
        .then((res) => {
          if (lookupSeqRef.current !== seq) return;
          setLookupResult(res);
          setSavedToDeck(Boolean(res.alreadyInDeck));
        })
        .catch((err) => {
          if (lookupSeqRef.current !== seq) return;
          setLookupResult(null);
          setLookupError(
            err instanceof Error ? err.message : '查词失败，请重试'
          );
        })
        .finally(() => {
          if (lookupSeqRef.current === seq) {
            setLookupLoading(false);
          }
        });
    },
    [onLookupWord]
  );

  const handleSaveCurrentLookup = () => {
    if (!lookupResult) return;
    onSaveToFlashcards(lookupResult);
    setSavedToDeck(true);
  };

  const handleCloseLookup = () => {
    lookupSeqRef.current += 1;
    setActiveWord(null);
    setLookupLoading(false);
    setLookupResult(null);
    setLookupError(null);
    setSavedToDeck(false);
  };

  const showLookupDock = Boolean(
    activeWord || lookupLoading || lookupResult || lookupError
  );

  return (
    <div className="qh-card flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE5DF] bg-[#F7F9F7] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
            <BookOpenText size={14} weight="duotone" />
            <span>考研英语一 · 阅读理解原文</span>
          </span>
          <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
            {passage.source}
          </span>
        </div>
        <span className="text-[11px] text-[#7C8F87]">
          双栏精读 · 双击或划选英文词即查并加闪卡
        </span>
      </div>

      <div
        className={`${
          showLookupDock ? 'max-h-[450px]' : 'max-h-[580px]'
        } space-y-4 overflow-y-auto px-6 py-5 transition-all`}
      >
        <h3 className="text-base font-semibold leading-snug text-[#14241E]">
          {passage.title}
        </h3>
        <div className="space-y-3.5">
          {passage.paragraphs.map((para, pIdx) => (
            <div key={pIdx} className="flex items-start gap-3">
              <span className="font-mono-num mt-1 inline-flex shrink-0 rounded-[5px] border border-[#DCE5DF] bg-[#F7F9F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#7C8F87]">
                P{pIdx + 1}
              </span>
              <p
                onMouseUp={() => handleParagraphSelection(para)}
                onDoubleClick={() => handleParagraphSelection(para)}
                className="cursor-text select-text text-[14.5px] leading-[1.85] text-[#14241E]"
              >
                {renderPassageParagraph(para, passage.highlightSentence)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {showLookupDock && (
        <div
          data-reading-word-dock="true"
          className="border-t border-[#B9DEC9] bg-[#FAFDFB] px-5 py-3.5"
        >
          {lookupLoading ? (
            <div className="flex items-center justify-between gap-2 text-xs text-[#52665E]">
              <span className="inline-flex items-center gap-2">
                <ArrowsClockwise
                  size={14}
                  className="animate-spin text-[#1B7F5C]"
                />
                <span>
                  正在查询「
                  <strong className="font-mono-num text-[#14241E]">
                    {activeWord}
                  </strong>
                  」的考研释义与熟词僻义...
                </span>
              </span>
              <button
                type="button"
                onClick={handleCloseLookup}
                aria-label="关闭划词查词卡片"
                className="rounded-[7px] p-1 text-[#7C8F87] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
              >
                <X size={14} />
              </button>
            </div>
          ) : lookupError ? (
            <div className="flex items-center justify-between gap-2 text-xs text-[#B32626]">
              <span className="inline-flex items-center gap-1.5">
                <WarningCircle size={14} weight="fill" className="shrink-0" />
                <span>{lookupError}</span>
              </span>
              <button
                type="button"
                onClick={handleCloseLookup}
                aria-label="关闭划词查词卡片"
                className="rounded-[7px] p-1 text-[#7C8F87] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
              >
                <X size={14} />
              </button>
            </div>
          ) : lookupResult ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-[15px] font-bold text-[#14241E]">
                    {lookupResult.word}
                  </span>
                  {lookupResult.phonetic && (
                    <span className="font-mono-num text-xs text-[#52665E]">
                      {lookupResult.phonetic}
                    </span>
                  )}
                  {lookupResult.pos && (
                    <span className="rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2 py-0.5 text-[10.5px] font-semibold text-[#52665E]">
                      {lookupResult.pos}
                    </span>
                  )}
                  {lookupResult.attribution?.isLiveExternal &&
                    renderExamAttributionPill(lookupResult.attribution)}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {savedToDeck || lookupResult.alreadyInDeck ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-1 text-[11.5px] font-semibold text-[#15694B]">
                      <CheckCircle size={13} weight="fill" />
                      <span>已在闪卡库</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSaveCurrentLookup}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] bg-[#1B7F5C] px-2.5 py-1 text-[11.5px] font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98]"
                    >
                      <Cards size={13} weight="duotone" />
                      <span>+ 加入英语闪卡库</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCloseLookup}
                    aria-label="关闭划词查词卡片"
                    className="rounded-[7px] p-1 text-[#7C8F87] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              <div className="text-[13px] font-medium leading-relaxed text-[#14241E]">
                {lookupResult.meaning}
              </div>

              {lookupResult.secondaryMeaning && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-[8px] border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-1.5 text-xs text-[#9A5507]">
                  <span className="rounded-[5px] border border-[#F2D6A2] bg-white px-1.5 py-0.5 text-[10.5px] font-bold text-[#B4690E]">
                    熟词僻义
                  </span>
                  <span className="font-medium">
                    {lookupResult.secondaryMeaning}
                  </span>
                </div>
              )}

              {lookupResult.example && (
                <div className="rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[#52665E]">
                  <div className="text-[#14241E]">{lookupResult.example}</div>
                  {lookupResult.exampleZh && (
                    <div className="mt-0.5 text-[#52665E]">
                      {lookupResult.exampleZh}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export interface ReadingPassageRunnerProps {
  activeReadingPassage: ReadingPassageGroup;
  readingPassages: ReadingPassageGroup[];
  onClose: () => void;
  onSelectPassage: (title: string) => void;
}

export function ReadingPassageRunner({
  activeReadingPassage,
  readingPassages,
  onClose,
  onSelectPassage,
}: ReadingPassageRunnerProps) {
  const {
    startAfterClassQuiz,
    lookupReadingWord,
    saveWordLookupToFlashcards,
  } = useStudyStore();

  const [passageQuestionIdx, setPassageQuestionIdx] = useState(0);
  const [passageDraftAnswers, setPassageDraftAnswers] = useState<
    Record<string, string>
  >({});
  const [passageSubmitted, setPassageSubmitted] = useState(false);
  const [passageElapsedSec, setPassageElapsedSec] = useState(0);

  // Reset local passage state when switching passage
  useEffect(() => {
    setPassageQuestionIdx(0);
    setPassageDraftAnswers({});
    setPassageSubmitted(false);
    setPassageElapsedSec(0);
  }, [activeReadingPassage.title]);

  // Live timer while dedicated English I reading passage drill is active
  useEffect(() => {
    if (passageSubmitted) return;
    const timer = setInterval(() => {
      setPassageElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [passageSubmitted, activeReadingPassage.title]);

  const pQuestions = activeReadingPassage.questions;
  const pCurrentQ = pQuestions[passageQuestionIdx] ?? pQuestions[0];
  const pIndex = readingPassages.findIndex(
    (p) => p.title === activeReadingPassage.title
  );
  const nextPassage =
    readingPassages[(pIndex + 1) % Math.max(1, readingPassages.length)];
  const pAnsweredCount = pQuestions.filter((q) =>
    Boolean(passageDraftAnswers[q.id])
  ).length;
  const pCorrectCount = passageSubmitted
    ? pQuestions.filter((q) => {
        const expected = Array.isArray(q.correctAnswer)
          ? q.correctAnswer[0]
          : q.correctAnswer;
        return (
          (passageDraftAnswers[q.id] || '').toUpperCase() ===
          expected.trim().toUpperCase()
        );
      }).length
    : 0;
  const pScore = Math.round(
    (pCorrectCount / Math.max(1, pQuestions.length)) * 100
  );

  return (
    <div className="space-y-5 pb-8">
      {/* Top Bar */}
      <div className="qh-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
          >
            <ArrowLeft size={14} />
            <span>返回测评中心</span>
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B7F5C]">
                英语一阅读专项 · Text {pIndex + 1} / {readingPassages.length}
              </span>
              <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] text-[#52665E]">
                {activeReadingPassage.source}
              </span>
            </div>
            <h1 className="mt-1 text-base font-semibold text-[#14241E]">
              {activeReadingPassage.title}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="font-mono-num flex items-center gap-1.5 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs font-semibold text-[#14241E]">
            <Timer size={15} className="text-[#1B7F5C]" />
            <span>{formatDuration(passageElapsedSec)}</span>
          </div>
          <div className="font-mono-num rounded-[10px] bg-[#E7F4EE] px-3 py-1.5 text-xs font-semibold text-[#1B7F5C]">
            {passageSubmitted
              ? `正确 ${pCorrectCount}/${pQuestions.length} · ${pScore} 分`
              : `已答 ${pAnsweredCount} / ${pQuestions.length}`}
          </div>
        </div>
      </div>

      {/* Split-View: Left 7 cols Passage + Right 5 cols Questions/Review */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <PassageReaderCard
            passage={pCurrentQ?.passage || activeReadingPassage.passage}
            onLookupWord={lookupReadingWord}
            onSaveToFlashcards={saveWordLookupToFlashcards}
          />
        </div>

        <div className="space-y-4 lg:col-span-5">
          {!passageSubmitted && pCurrentQ ? (
            <>
              <div className="qh-card p-5">
                <div className="flex items-center justify-between gap-2 border-b border-[#DCE5DF] pb-3">
                  <span className="font-mono-num rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-xs font-semibold text-white">
                    第 {passageQuestionIdx + 1} / {pQuestions.length} 题
                  </span>
                  <span className="font-mono-num text-xs text-[#7C8F87]">
                    难度 {pCurrentQ.difficulty}/5
                  </span>
                </div>

                <h2 className="mt-4 text-sm font-semibold leading-relaxed text-[#14241E]">
                  <MathText text={pCurrentQ.prompt} />
                </h2>

                <div className="mt-4 space-y-2.5">
                  {(pCurrentQ.options || []).map((opt, optIdx) => {
                    const letter = extractOptionLetter(opt, optIdx);
                    const body = stripOptionPrefix(opt);
                    const isSelected =
                      passageDraftAnswers[pCurrentQ.id] === letter;
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() =>
                          setPassageDraftAnswers((prev) => ({
                            ...prev,
                            [pCurrentQ.id]: letter,
                          }))
                        }
                        className={`flex w-full items-start gap-3 rounded-[12px] border p-3 text-left transition active:scale-[0.995] ${
                          isSelected
                            ? 'border-[#1B7F5C] bg-[#E7F4EE]/70 ring-1 ring-[#1B7F5C]/20'
                            : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9] hover:bg-[#F7F9F7]'
                        }`}
                      >
                        <span
                          className={`font-mono-num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border text-xs font-semibold ${
                            isSelected
                              ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                              : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="text-xs leading-relaxed text-[#14241E]">
                          <MathText text={body} />
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#DCE5DF] pt-4">
                  <button
                    type="button"
                    disabled={passageQuestionIdx === 0}
                    onClick={() =>
                      setPassageQuestionIdx((i) => Math.max(0, i - 1))
                    }
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0] disabled:opacity-45"
                  >
                    <ArrowLeft size={13} />
                    <span>上一题</span>
                  </button>

                  {passageQuestionIdx < pQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPassageQuestionIdx((i) =>
                          Math.min(pQuestions.length - 1, i + 1)
                        )
                      }
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#15694B]"
                    >
                      <span>下一题</span>
                      <ArrowRight size={13} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPassageSubmitted(true)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#15694B]"
                    >
                      <CheckCircle size={14} weight="fill" />
                      <span>交卷核对精读解析</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Compact Passage Answer Sheet */}
              <div className="qh-card p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-[#14241E]">
                  <span>本篇题号导航</span>
                  <span className="font-mono-num text-[#52665E]">
                    {pAnsweredCount} / {pQuestions.length} 已作答
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {pQuestions.map((q, idx) => {
                    const hasAns = Boolean(passageDraftAnswers[q.id]);
                    const isCurrent = idx === passageQuestionIdx;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setPassageQuestionIdx(idx)}
                        className={`font-mono-num flex h-9 items-center justify-center rounded-[10px] border text-xs font-semibold transition ${
                          isCurrent
                            ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B] ring-2 ring-[#1B7F5C]'
                            : hasAns
                              ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]'
                              : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E]'
                        }`}
                      >
                        Q{idx + 1}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setPassageSubmitted(true)}
                  className="mt-3.5 flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B]"
                >
                  <Sparkle size={14} weight="fill" />
                  <span>立即核对答案与定位解析</span>
                </button>
              </div>
            </>
          ) : (
            /* Submitted Reading Passage Review */
            <div className="space-y-3.5">
              <div
                className={`rounded-[14px] border p-4 ${
                  pScore >= 75
                    ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                    : 'border-[#F2D6A2] bg-[#FEF6E7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#14241E]">
                      精读验收完成 · 答对 {pCorrectCount} / {pQuestions.length}{' '}
                      题
                    </p>
                    <p className="mt-0.5 text-xs text-[#52665E]">
                      点击任意题号可联动左侧原文高亮对应定位句。
                    </p>
                  </div>
                  <span className="font-mono-num text-2xl font-bold text-[#1B7F5C]">
                    {pScore} 分
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {nextPassage &&
                    nextPassage.title !== activeReadingPassage.title && (
                      <button
                        type="button"
                        onClick={() => onSelectPassage(nextPassage.title)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] bg-[#1B7F5C] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#15694B]"
                      >
                        <span>刷下一篇阅读</span>
                        <ArrowRight size={13} />
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      const targetNode = activeReadingPassage.primaryNodeId;
                      onClose();
                      startAfterClassQuiz(targetNode);
                    }}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0]"
                  >
                    <Lightning
                      size={13}
                      weight="fill"
                      className="text-[#1B7F5C]"
                    />
                    <span>做节点随堂考写入 FSRS</span>
                  </button>
                </div>
              </div>

              {pQuestions.map((q, idx) => {
                const userAns = passageDraftAnswers[q.id] || '';
                const expected = Array.isArray(q.correctAnswer)
                  ? q.correctAnswer[0]
                  : q.correctAnswer;
                const isOk =
                  userAns.toUpperCase() === expected.trim().toUpperCase();
                return (
                  <div
                    key={q.id}
                    onClick={() => setPassageQuestionIdx(idx)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setPassageQuestionIdx(idx);
                      }
                    }}
                    className={`qh-card cursor-pointer space-y-2 p-4 transition ${
                      passageQuestionIdx === idx
                        ? 'border-[#1B7F5C] ring-1 ring-[#1B7F5C]/25'
                        : 'hover:border-[#B9DEC9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-semibold text-[#14241E]">
                        Q{idx + 1} · 你的选择：{userAns || '未选'} / 正解：
                        {expected}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          isOk
                            ? 'bg-[#E7F4EE] text-[#1B7F5C]'
                            : 'bg-[#FCECEC] text-[#C43131]'
                        }`}
                      >
                        {isOk ? '正确' : '错误'}
                      </span>
                    </div>
                    <p className="text-xs font-medium leading-relaxed text-[#14241E]">
                      <MathText text={q.prompt} />
                    </p>
                    <div className="rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] p-2.5 text-xs leading-relaxed text-[#52665E]">
                      <MathText text={q.explanation} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface ActiveQuizRunnerPanelProps {
  isMac: boolean;
  pasteShortcut: string;
  needsMultimodalSetup: boolean;
  externalModalOpen: boolean;
  incomingLanSnap: IncomingLanSnapPhoto | null;
  rebalancedIds: Record<string, string[]>;
  onRebalance: (reportId: string) => void;
  onOpenLanSnap: (questionId: string) => void;
  onNavigate?: (route: ActiveRoute) => void;
  onNavigateToAiSettings?: () => void;
}

export function ActiveQuizRunnerPanel({
  isMac,
  pasteShortcut,
  needsMultimodalSetup,
  externalModalOpen,
  incomingLanSnap,
  rebalancedIds,
  onRebalance,
  onOpenLanSnap,
  onNavigate,
  onNavigateToAiSettings,
}: ActiveQuizRunnerPanelProps) {
  const {
    state,
    theme,
    isGrading,
    activeFullMock,
    focusStudioOpen,
    commandPaletteOpen,
    downloadModalOpen,
    examLock,
    unresolvedMistakes,
    startMistakeDrill,
    lookupReadingWord,
    saveWordLookupToFlashcards,
    saveDraftAnswer,
    submitQuiz,
    closeActiveQuiz,
  } = useStudyStore();

  const activeQuiz = state.activeQuiz;
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState<
    Record<string, string | string[]>
  >({});
  const [draftImages, setDraftImages] = useState<
    Record<string, ExamDraftImage>
  >({});
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveCurrentQuestionSec, setLiveCurrentQuestionSec] = useState(0);
  const [submittedTimingByQuiz, setSubmittedTimingByQuiz] = useState<
    Record<string, Record<string, number>>
  >({});
  const [justSubmittedReport, setJustSubmittedReport] =
    useState<ExamReport | null>(null);

  const imageInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const draftAnswersRef = useRef<Record<string, string | string[]>>({});
  draftAnswersRef.current = draftAnswers;
  const draftImagesRef = useRef(draftImages);
  draftImagesRef.current = draftImages;
  const questionTimeMsRef = useRef<Record<string, number>>({});
  const trackedQuestionIdRef = useRef<string | null>(null);
  const segmentStartMsRef = useRef<number | null>(null);
  const pasteNoticeTimerRef = useRef<number | null>(null);
  const lastHandledLanSnapSeqRef = useRef(0);

  const flushCurrentQuestionTiming = useCallback(
    (nowMs = Date.now()): Record<string, number> => {
      const qId = trackedQuestionIdRef.current;
      const startedMs = segmentStartMsRef.current;
      if (qId && startedMs !== null) {
        const deltaMs = Math.max(0, nowMs - startedMs);
        questionTimeMsRef.current[qId] =
          (questionTimeMsRef.current[qId] ?? 0) + deltaMs;
        segmentStartMsRef.current = null;
      }
      return msMapToSecondsMap(questionTimeMsRef.current);
    },
    []
  );

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );
  const nodeMap = useMemo(
    () => new Map(state.nodes.map((n) => [n.id, n])),
    [state.nodes]
  );

  const flashAttachNotice = useCallback((message: string, durationMs = 4200) => {
    setPasteNotice(message);
    if (pasteNoticeTimerRef.current !== null) {
      window.clearTimeout(pasteNoticeTimerRef.current);
    }
    pasteNoticeTimerRef.current = window.setTimeout(() => {
      setPasteNotice((cur) => (cur === message ? null : cur));
      pasteNoticeTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (pasteNoticeTimerRef.current !== null) {
        window.clearTimeout(pasteNoticeTimerRef.current);
      }
    };
  }, []);

  // Reset local runner state whenever a new quiz session starts
  useEffect(() => {
    if (!activeQuiz) {
      setDraftAnswers({});
      setDraftImages({});
      setPasteNotice(null);
      setScratchpadOpen(false);
      setActiveQuestionIdx(0);
      setElapsedSec(0);
      setLiveCurrentQuestionSec(0);
      questionTimeMsRef.current = {};
      trackedQuestionIdRef.current = null;
      segmentStartMsRef.current = null;
      setJustSubmittedReport(null);
      return;
    }
    const initAnswers: Record<string, string | string[]> = {};
    const initImages: Record<string, ExamDraftImage> = {};
    const initTimeMs: Record<string, number> = {};
    for (const q of activeQuiz.questions) {
      const preSec = activeQuiz.questionTimeSpentSec?.[q.id];
      initTimeMs[q.id] =
        typeof preSec === 'number' && Number.isFinite(preSec) && preSec > 0
          ? preSec * 1000
          : 0;
      const existing = activeQuiz.answers[q.id];
      if (existing) {
        initAnswers[q.id] = existing.userAnswer;
        if (existing.imageDataUrl) {
          initImages[q.id] = {
            dataUrl: existing.imageDataUrl,
            fileName: '演草纸 / 手写解答照片',
            source: 'upload',
          };
        }
      } else {
        initAnswers[q.id] = q.type === 'multi' ? [] : '';
      }
    }
    questionTimeMsRef.current = initTimeMs;
    trackedQuestionIdRef.current = null;
    segmentStartMsRef.current = null;
    setDraftAnswers(initAnswers);
    setDraftImages(initImages);
    setPasteNotice(null);
    setActiveQuestionIdx(0);
    setLiveCurrentQuestionSec(
      activeQuiz.questions[0]
        ? Math.round((initTimeMs[activeQuiz.questions[0].id] ?? 0) / 1000)
        : 0
    );
    setElapsedSec(
      Math.max(
        0,
        Math.round(
          (Date.now() - new Date(activeQuiz.startedAt).getTime()) / 1000
        )
      )
    );
    if (activeQuiz.status === 'in_progress') {
      setJustSubmittedReport(null);
    }
    // Only reset when activeQuiz id changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuiz?.id]);

  // Track per-question active dwell time across question switches and pause when page is hidden
  useEffect(() => {
    flushCurrentQuestionTiming(Date.now());
    if (!activeQuiz || activeQuiz.status !== 'in_progress' || isGrading) {
      trackedQuestionIdRef.current = null;
      segmentStartMsRef.current = null;
      return;
    }

    const activeQ =
      activeQuiz.questions[activeQuestionIdx] ?? activeQuiz.questions[0];
    if (!activeQ) {
      trackedQuestionIdRef.current = null;
      segmentStartMsRef.current = null;
      return;
    }

    trackedQuestionIdRef.current = activeQ.id;
    const isHidden =
      typeof document !== 'undefined' && document.visibilityState === 'hidden';
    segmentStartMsRef.current = isHidden ? null : Date.now();
    setLiveCurrentQuestionSec(
      Math.round((questionTimeMsRef.current[activeQ.id] ?? 0) / 1000)
    );

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushCurrentQuestionTiming(Date.now());
      } else if (
        trackedQuestionIdRef.current &&
        segmentStartMsRef.current === null
      ) {
        segmentStartMsRef.current = Date.now();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushCurrentQuestionTiming(Date.now());
    };
  }, [
    activeQuiz?.id,
    activeQuiz?.status,
    activeQuestionIdx,
    isGrading,
    flushCurrentQuestionTiming,
  ]);

  // Live timer while quiz is in progress
  useEffect(() => {
    if (!activeQuiz?.startedAt || activeQuiz.status !== 'in_progress') return;
    const started = Date.parse(activeQuiz.startedAt);
    const timer = setInterval(() => {
      const nowMs = Date.now();
      setElapsedSec(Math.max(0, Math.round((nowMs - started) / 1000)));
      const qId = trackedQuestionIdRef.current;
      if (qId) {
        const baseMs = questionTimeMsRef.current[qId] ?? 0;
        const activeDelta =
          segmentStartMsRef.current !== null
            ? Math.max(0, nowMs - segmentStartMsRef.current)
            : 0;
        setLiveCurrentQuestionSec(Math.round((baseMs + activeDelta) / 1000));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeQuiz?.startedAt, activeQuiz?.status]);

  // Close scratchpad cleanly when quiz finishes grading
  useEffect(() => {
    if (activeQuiz?.status === 'completed') {
      setScratchpadOpen(false);
    }
  }, [activeQuiz?.status]);

  // Clear transient attachment notice when navigating to another question
  useEffect(() => {
    setPasteNotice(null);
  }, [activeQuestionIdx]);

  // Receive photo from LAN Phone Snap Bridge for subjective scratchpad
  useEffect(() => {
    if (
      !incomingLanSnap ||
      incomingLanSnap.kind !== 'scratchpad_grade' ||
      !incomingLanSnap.questionId ||
      incomingLanSnap.seq <= lastHandledLanSnapSeqRef.current
    ) {
      return;
    }
    lastHandledLanSnapSeqRef.current = incomingLanSnap.seq;
    const qId = incomingLanSnap.questionId;
    const displayName = incomingLanSnap.fileName || '手机扫码演草纸.jpg';
    setDraftImages((prev) => ({
      ...prev,
      [qId]: {
        dataUrl: incomingLanSnap.imageDataUrl,
        fileName: displayName,
        source: 'lan_snap',
      },
    }));
    saveDraftAnswer(
      qId,
      draftAnswersRef.current[qId] ?? '',
      incomingLanSnap.imageDataUrl,
      false
    );
    flashAttachNotice(
      '已收到手机传来的演草纸照片。建议同时填写文字答案。'
    );
  }, [incomingLanSnap, saveDraftAnswer, flashAttachNotice]);

  const activeCurrentQuestion: Question | undefined = activeQuiz
    ? activeQuiz.questions[activeQuestionIdx] ?? activeQuiz.questions[0]
    : undefined;

  const isSubjectiveActive = Boolean(
    activeQuiz &&
      activeQuiz.status === 'in_progress' &&
      activeCurrentQuestion &&
      (activeCurrentQuestion.type === 'short_answer' ||
        activeCurrentQuestion.type === 'feynman')
  );

  const attachImageFile = useCallback(
    (questionId: string, file: File, source: 'upload' | 'paste') => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        const now = new Date();
        const stamp = `${String(now.getHours()).padStart(2, '0')}${String(
          now.getMinutes()
        ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
        const displayName =
          source === 'paste'
            ? `剪贴板演草纸截图_${stamp}.png`
            : file.name || `演草纸照片_${stamp}.png`;

        setDraftImages((prev) => ({
          ...prev,
          [questionId]: { dataUrl, fileName: displayName, source },
        }));
        saveDraftAnswer(
          questionId,
          draftAnswersRef.current[questionId] ?? '',
          dataUrl,
          false
        );
        if (source === 'paste') {
          flashAttachNotice(
            `已通过 ${pasteShortcut} 粘贴演草纸截图。建议同时填写文字答案。`
          );
        }
      };
      reader.readAsDataURL(file);
    },
    [saveDraftAnswer, pasteShortcut, flashAttachNotice]
  );

  const handleAttachScratchpadImage = useCallback(
    (questionId: string, dataUrl: string) => {
      if (!dataUrl) return;
      const now = new Date();
      const stamp = `${String(now.getHours()).padStart(2, '0')}${String(
        now.getMinutes()
      ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      const displayName = `数字演草纸_${stamp}.png`;

      setDraftImages((prev) => ({
        ...prev,
        [questionId]: { dataUrl, fileName: displayName, source: 'scratchpad' },
      }));
      saveDraftAnswer(
        questionId,
        draftAnswersRef.current[questionId] ?? '',
        dataUrl,
        false
      );
      flashAttachNotice(
        '已将演草纸附入本题答卷。建议同时填写文字答案。'
      );
    },
    [saveDraftAnswer, flashAttachNotice]
  );

  // Real window-level Ctrl+V clipboard image paste listener for subjective questions
  useEffect(() => {
    if (!isSubjectiveActive || !activeCurrentQuestion) return;
    const qId = activeCurrentQuestion.id;

    const handleWindowPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items || items.length === 0) return;

      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            attachImageFile(qId, blob, 'paste');
            return;
          }
        }
      }
    };

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [isSubjectiveActive, activeCurrentQuestion, attachImageFile]);

  const handleContainerPaste = (
    questionId: string,
    e: React.ClipboardEvent<HTMLDivElement>
  ) => {
    const items = e.clipboardData?.items;
    if (!items || items.length === 0) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          e.stopPropagation();
          attachImageFile(questionId, blob, 'paste');
          return;
        }
      }
    }
  };

  const handleSelectSingle = useCallback(
    (questionId: string, letter: string) => {
      setDraftAnswers((prev) => ({ ...prev, [questionId]: letter }));
      saveDraftAnswer(
        questionId,
        letter,
        draftImagesRef.current[questionId]?.dataUrl,
        false
      );
    },
    [saveDraftAnswer]
  );

  const handleToggleMulti = useCallback(
    (questionId: string, letter: string) => {
      const current = Array.isArray(draftAnswersRef.current[questionId])
        ? (draftAnswersRef.current[questionId] as string[])
        : [];
      const next = current.includes(letter)
        ? current.filter((x) => x !== letter)
        : [...current, letter].sort();
      setDraftAnswers((prev) => ({ ...prev, [questionId]: next }));
      saveDraftAnswer(
        questionId,
        next,
        draftImagesRef.current[questionId]?.dataUrl,
        false
      );
    },
    [saveDraftAnswer]
  );

  const handleTextChange = (questionId: string, text: string) => {
    setDraftAnswers((prev) => ({ ...prev, [questionId]: text }));
    saveDraftAnswer(questionId, text, draftImages[questionId]?.dataUrl, false);
  };

  const handleUploadImage = (
    questionId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    attachImageFile(questionId, file, 'upload');
    e.target.value = '';
  };

  const handleRemoveImage = (questionId: string) => {
    setDraftImages((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    const currentAns = draftAnswers[questionId] ?? '';
    saveDraftAnswer(questionId, currentAns, '', false);
  };

  const handleSubmitActiveQuiz = async () => {
    if (!activeQuiz) return;
    const finalTimingSec = flushCurrentQuestionTiming(Date.now());
    completedQuizTimingCache.set(activeQuiz.id, finalTimingSec);
    if (completedQuizTimingCache.size > 20) {
      const oldestKey = completedQuizTimingCache.keys().next().value;
      if (oldestKey) completedQuizTimingCache.delete(oldestKey);
    }
    setSubmittedTimingByQuiz((prev) => ({
      ...prev,
      [activeQuiz.id]: finalTimingSec,
    }));

    const payload: QuizSubmissionInput = {};
    for (const q of activeQuiz.questions) {
      payload[q.id] = {
        userAnswer: draftAnswers[q.id] ?? (q.type === 'multi' ? [] : ''),
        imageDataUrl: draftImages[q.id]?.dataUrl || undefined,
      };
    }
    const { report } = await submitQuiz(payload, false);
    if (report) {
      setJustSubmittedReport({
        ...report,
        questionTimeSpentSec: report.questionTimeSpentSec ?? finalTimingSec,
      });
    }
  };

  const hasBlockingModalOpen =
    externalModalOpen ||
    focusStudioOpen ||
    commandPaletteOpen ||
    downloadModalOpen ||
    examLock.active ||
    Boolean(activeFullMock);

  // Active quiz keyboard flow: 1-4 select A-D, Left/Right navigate, S toggle scratchpad
  useEffect(() => {
    if (!activeQuiz || activeQuiz.status !== 'in_progress' || isGrading) {
      return;
    }

    const handleRunnerKeyDown = (e: KeyboardEvent) => {
      if (hasBlockingModalOpen) return;
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        isEditableEventTarget(e.target) ||
        isEditableEventTarget(document.activeElement)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }

      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setScratchpadOpen((prev) => !prev);
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveQuestionIdx((prev) => Math.max(0, prev - 1));
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveQuestionIdx((prev) =>
          Math.min(activeQuiz.questions.length - 1, prev + 1)
        );
        return;
      }

      if (
        (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') &&
        activeCurrentQuestion &&
        (activeCurrentQuestion.type === 'single' ||
          activeCurrentQuestion.type === 'multi') &&
        activeCurrentQuestion.options &&
        activeCurrentQuestion.options.length > 0
      ) {
        const optionIndex = Number(e.key) - 1;
        const targetOption = activeCurrentQuestion.options[optionIndex];
        if (!targetOption) return;
        e.preventDefault();
        const letter = extractOptionLetter(targetOption, optionIndex);
        if (activeCurrentQuestion.type === 'single') {
          handleSelectSingle(activeCurrentQuestion.id, letter);
        } else {
          handleToggleMulti(activeCurrentQuestion.id, letter);
        }
      }
    };

    window.addEventListener('keydown', handleRunnerKeyDown);
    return () => window.removeEventListener('keydown', handleRunnerKeyDown);
  }, [
    activeQuiz,
    isGrading,
    hasBlockingModalOpen,
    activeCurrentQuestion,
    handleSelectSingle,
    handleToggleMulti,
  ]);

  if (!activeQuiz) return null;

  const currentQuestion: Question | undefined = activeCurrentQuestion;
  const hasSplitPassage = Boolean(currentQuestion?.passage);

  const answeredCount = activeQuiz.questions.filter((q) => {
    const a = draftAnswers[q.id];
    const hasImg = Boolean(draftImages[q.id]?.dataUrl);
    if (hasImg) return true;
    if (Array.isArray(a)) return a.length > 0;
    return typeof a === 'string' && a.trim().length > 0;
  }).length;

  const isCompleted = activeQuiz.status === 'completed';
  const usesBuiltin = state.aiConfig.provider === 'builtin';
  const objectiveOnly = activeQuiz.questions.every((q) => q.type === 'single' || q.type === 'multi');
  const handleBack = () => {
    if (
      !isCompleted &&
      (answeredCount > 0 || scratchpadOpen) &&
      !window.confirm('还没有交卷。返回会清除本次作答和草稿，确定退出吗？')
    ) return;
    closeActiveQuiz(activeQuiz.id);
  };
  const displayReport =
    justSubmittedReport ||
    state.examReports.find(
      (r) =>
        (activeQuiz.submittedAt && r.createdAt === activeQuiz.submittedAt) ||
        r.title === activeQuiz.title
    ) ||
    null;

  const effectiveTimingSec: Record<string, number> =
    activeQuiz.questionTimeSpentSec ??
    displayReport?.questionTimeSpentSec ??
    submittedTimingByQuiz[activeQuiz.id] ??
    completedQuizTimingCache.get(activeQuiz.id) ??
    msMapToSecondsMap(questionTimeMsRef.current);

  const renderAnswerSheetCard = (compactHorizontal = false) => (
    <div className="qh-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#14241E]">答题卡导航</h3>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#7C8F87]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-[3px] border border-[#1B7F5C] bg-white ring-1 ring-[#1B7F5C]" />
            当前题
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-[3px] border border-[#B9DEC9] bg-[#E7F4EE]" />
            已作答
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-[3px] border border-[#DCE5DF] bg-[#F7F9F7]" />
            未作答
          </span>
        </div>
      </div>

      <div
        className={`mt-3.5 grid gap-2 ${
          compactHorizontal ? 'grid-cols-6 sm:grid-cols-8' : 'grid-cols-5'
        }`}
      >
        {activeQuiz.questions.map((q, idx) => {
          const a = draftAnswers[q.id];
          const hasAns =
            Boolean(draftImages[q.id]?.dataUrl) ||
            (Array.isArray(a)
              ? a.length > 0
              : typeof a === 'string' && a.trim().length > 0);
          const isCurrent = idx === activeQuestionIdx;

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => setActiveQuestionIdx(idx)}
              className={`font-mono-num flex h-9 items-center justify-center rounded-[10px] border text-xs font-semibold transition ${
                isCurrent
                  ? hasAns
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B] ring-2 ring-[#1B7F5C] ring-offset-1'
                    : 'border-[#1B7F5C] bg-white text-[#14241E] ring-2 ring-[#1B7F5C] ring-offset-1'
                  : hasAns
                    ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]'
                    : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-2 border-t border-[#DCE5DF] pt-4">
        <div className="flex items-center justify-between text-xs text-[#52665E]">
          <span>作答进度</span>
          <span className="font-mono-num font-semibold text-[#14241E]">
            {answeredCount} / {activeQuiz.questions.length}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF4F0]">
          <div
            className="h-full rounded-full bg-[#1B7F5C] transition-all"
            style={{
              width: `${Math.round(
                (answeredCount / Math.max(1, activeQuiz.questions.length)) * 100
              )}%`,
            }}
          />
        </div>
      </div>

      <button
        type="button"
        disabled={isGrading}
        onClick={() => void handleSubmitActiveQuiz()}
        className="mt-4 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#15694B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65"
      >
        {isGrading ? (
          <>
            <ArrowsClockwise size={16} className="animate-spin" />
            <span>正在评分...</span>
          </>
        ) : (
          <>
            <Sparkle size={16} weight="fill" />
            <span>提交交卷 · 立即评分</span>
          </>
        )}
      </button>
    </div>
  );

  const renderActiveQuestionCard = (q: Question) => (
    <div className="qh-card p-6">
      {/* Question Metadata */}
      <div className="space-y-2 border-b border-[#DCE5DF] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-num rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-xs font-semibold text-white">
              第 {activeQuestionIdx + 1} / {activeQuiz.questions.length} 题
            </span>
            <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-xs font-medium text-[#14241E]">
              {QUESTION_TYPE_LABELS[q.type]}
            </span>
            {courseMap.get(q.courseId) && (
              <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-xs font-medium text-[#52665E]">
                {courseMap.get(q.courseId)?.shortName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 font-mono-num text-xs text-[#7C8F87]">
            <span
              data-testid="active-question-timer"
              className="inline-flex items-center gap-1 rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-0.5 text-[11px] font-medium text-[#52665E]"
            >
              <Timer size={12} className="text-[#1B7F5C]" />
              <span>本题 {formatDuration(liveCurrentQuestionSec)}</span>
            </span>
            <span>难度 {q.difficulty}/5</span>
          </div>
        </div>

        {nodeMap.get(q.nodeId) && (
          <div className="text-xs font-medium text-[#52665E]">
            <span className="text-[#7C8F87]">考点：</span>
            <MathText text={nodeMap.get(q.nodeId)?.title ?? ''} />
          </div>
        )}
      </div>

      {/* Feynman / Translation / Writing Guidance Banner */}
      {q.type === 'feynman' && (
        <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE]/70 p-3.5 text-xs text-[#14241E]">
          <Brain
            size={18}
            weight="duotone"
            className="mt-0.5 shrink-0 text-[#1B7F5C]"
          />
          <div>
            <p className="font-semibold text-[#1B7F5C]">
              {q.subjectKind === 'english1'
                ? '考研英语一 · 翻译 / 写作五档评阅模式'
                : '费曼复述模式 · 以教促学'}
            </p>
            <p className="mt-0.5 text-[#52665E]">
              {q.subjectKind === 'english1'
                ? '请写出完整译文或英文段落，注意主干和上下文。'
                : '请用自己的话讲清原因、推导过程和结论。'}
              {usesBuiltin && ' 本地评分依据文字关键词估分，请对照参考答案复核。'}
            </p>
          </div>
        </div>
      )}

      {/* Question Prompt (KaTeX) */}
      <h2 data-quiz-question-id={q.id} className="mt-5 text-base font-semibold leading-relaxed text-[#14241E]">
        <MathText text={q.prompt} />
      </h2>

      {/* Answer Controls */}
      <div className="mt-5">
        {(q.type === 'single' || q.type === 'multi') && q.options ? (
          <div className="space-y-2.5">
            {q.options.map((opt, optIdx) => {
              const letter = extractOptionLetter(opt, optIdx);
              const body = stripOptionPrefix(opt);
              const val = draftAnswers[q.id];
              const isSelected =
                q.type === 'single'
                  ? val === letter
                  : Array.isArray(val) && val.includes(letter);

              return (
                <button
                  key={letter}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    q.type === 'single'
                      ? handleSelectSingle(q.id, letter)
                      : handleToggleMulti(q.id, letter)
                  }
                  className={`flex w-full items-start gap-3 rounded-[12px] border p-3.5 text-left transition active:scale-[0.995] ${
                    isSelected
                      ? 'border-[#1B7F5C] bg-[#E7F4EE]/70 ring-1 ring-[#1B7F5C]/20'
                      : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9] hover:bg-[#F7F9F7]'
                  }`}
                >
                  <span
                    className={`font-mono-num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border text-xs font-semibold transition ${
                      isSelected
                        ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                        : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E]'
                    }`}
                  >
                    {isSelected && q.type === 'multi' ? (
                      <Check size={13} weight="bold" />
                    ) : (
                      letter
                    )}
                  </span>
                  <span className="text-sm leading-relaxed text-[#14241E]">
                    <MathText text={body} />
                  </span>
                </button>
              );
            })}
            {q.type === 'multi' && (
              <p className="text-xs text-[#7C8F87]">
                本题为多选题，可勾选多个正确选项。
              </p>
            )}
          </div>
        ) : (
          /* Short Answer & Feynman Subjective Area + Math II Scratch-Paper Photo + Ctrl+V Paste */
          <div
            className="space-y-4"
            onPaste={(e) => handleContainerPaste(q.id, e)}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor={`ans-${q.id}`}
                  className="text-xs font-semibold text-[#14241E]"
                >
                  {q.type === 'feynman'
                    ? q.subjectKind === 'english1'
                      ? '你的译文 / 写作作答'
                      : '你的费曼讲解 / 推导稿'
                    : '推导步骤与最终答案'}
                </label>
                <span className="font-mono-num text-[11px] text-[#7C8F87]">
                  {typeof draftAnswers[q.id] === 'string'
                    ? (draftAnswers[q.id] as string).length
                    : 0}{' '}
                  字
                </span>
              </div>
              <textarea
                id={`ans-${q.id}`}
                rows={6}
                value={
                  typeof draftAnswers[q.id] === 'string'
                    ? (draftAnswers[q.id] as string)
                    : ''
                }
                onChange={(e) => handleTextChange(q.id, e.target.value)}
                placeholder={
                  q.subjectKind === 'english1'
                    ? `输入译文或英文段落，也可以手写拍照后 ${pasteShortcut} 直接粘贴...`
                    : `写出关键推导步骤、公式（支持 LaTeX），或直接拍摄演草纸 ${pasteShortcut} 粘贴截图...`
                }
                className="qh-focus-ring w-full resize-y rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7]/50 p-3.5 text-sm leading-relaxed text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
              />
            </div>

            {/* Math II Scratch-Paper Photo + Ctrl+V Clipboard Paste Zone */}
            <div
              tabIndex={0}
              onPaste={(e) => handleContainerPaste(q.id, e)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file && file.type.startsWith('image/')) {
                  attachImageFile(q.id, file, 'upload');
                }
              }}
              className="qh-focus-ring rounded-[12px] border border-dashed border-[#B9DEC9] bg-[#F7F9F7] p-4 transition hover:border-[#1B7F5C] hover:bg-[#E7F4EE]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Camera
                    size={18}
                    weight="duotone"
                    className="mt-0.5 shrink-0 text-[#1B7F5C]"
                  />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#14241E]">
                      支持上传演草纸照片，或微信/QQ 截图后直接{' '}
                      <kbd className="font-mono-num rounded border border-[#B9DEC9] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#1B7F5C]">
                        {pasteShortcut}
                      </kbd>{' '}
                      粘贴
                      {needsMultimodalSetup
                        ? ' · 当前为离线规则兜底（未进行真实图片 OCR），配置多模态 API 后启用真实识图批改'
                        : ' → 多模态模型按考研步骤分逐行批改'}
                    </p>
                    <p className="text-[11px] text-[#52665E]">
                      {!needsMultimodalSetup &&
                      state.aiConfig.provider === 'gemini_api'
                        ? state.aiConfig.connectionStatus === 'connected'
                          ? `已连通 ${state.aiConfig.lastVerifiedModel || state.aiConfig.geminiModel} 多模态视觉批改，自动定位推导错步并给出考研步骤分。`
                          : state.aiConfig.connectionStatus === 'error'
                            ? `当前 Gemini 接口异常，提交时将尝试重连并在失败后回退内置采分规则评阅。`
                            : `已配置 ${state.aiConfig.geminiModel}（待设置页验证连通性），支持按 ${pasteShortcut} 粘贴截图进行多模态批改。`
                        : !needsMultimodalSetup
                          ? `已启用外部模型多模态视觉批改，支持直接按 ${pasteShortcut} 粘贴截图按步骤分评阅。`
                          : '请在上方输入答案。当前只按文字评分，仅交图片会得 0 分。'}
                      {q.gradingRubric && q.gradingRubric.length > 0
                        ? `（本题含 ${q.gradingRubric.length} 项考研采分步骤）`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={(el) => {
                      imageInputRefs.current[q.id] = el;
                    }}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadImage(q.id, e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setScratchpadOpen((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                      scratchpadOpen
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)]'
                    }`}
                  >
                    <NotePencil size={14} weight="duotone" />
                    <span>
                      {scratchpadOpen ? '收起演草纸画板' : '打开演草纸画板'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLanSnap(q.id)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white active:scale-[0.98]"
                  >
                    <QrCode size={14} weight="duotone" />
                    <span>手机扫码传演草纸</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => imageInputRefs.current[q.id]?.click()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#1B7F5C] bg-white px-3 py-1.5 text-xs font-medium text-[#1B7F5C] transition hover:bg-[#E7F4EE] active:scale-[0.98]"
                  >
                    <Image size={14} weight="duotone" />
                    <span>
                      {draftImages[q.id] ? '更换演草纸照片' : '上传演草纸照片'}
                    </span>
                  </button>
                </div>
              </div>

              {needsMultimodalSetup && (
                <div className="mt-3">
                  <MultimodalDisclosureBanner
                    compact
                    onNavigateToAiSettings={onNavigateToAiSettings}
                  />
                </div>
              )}

              {pasteNotice && (
                <div className="mt-2.5 flex items-center gap-1.5 rounded-[8px] border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-1.5 text-[11px] font-medium text-[#1B7F5C]">
                  <CheckCircle size={13} weight="fill" />
                  <span>{pasteNotice}</span>
                </div>
              )}

              {draftImages[q.id] && (
                <div className="mt-3 flex items-center gap-3 rounded-[10px] border border-[#DCE5DF] bg-white p-2.5">
                  <img
                    src={draftImages[q.id].dataUrl}
                    alt="演草纸照片预览"
                    className="h-16 w-24 rounded-[8px] border border-[#DCE5DF] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-medium text-[#14241E]">
                        {draftImages[q.id].fileName}
                      </p>
                      <span className="rounded-full bg-[#E7F4EE] px-2 py-0.5 text-[10px] font-semibold text-[#1B7F5C]">
                        {draftImages[q.id].source === 'scratchpad'
                          ? '演草纸画板附入'
                          : draftImages[q.id].source === 'lan_snap'
                            ? '手机扫码传图'
                            : draftImages[q.id].source === 'paste'
                              ? `${pasteShortcut} 剪贴板粘贴`
                              : '本地上传'}
                      </span>
                      {needsMultimodalSetup && (
                        <span
                          data-ai-attribution="offline-ocr-fallback"
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--qh-warn)]"
                        >
                          <WarningCircle size={11} weight="fill" />
                          <span>离线规则兜底（未进行真实图片 OCR）</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#52665E]">
                      {needsMultimodalSetup
                        ? '图片已留存。当前只按文字评分，仅交图片会得 0 分。'
                        : '已附加到本题答卷，交卷时自动送审按考研步骤分批改'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(q.id)}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-1 text-xs font-medium text-[#C43131] transition hover:bg-[#F9DADA]"
                  >
                    <X size={12} />
                    <span>移除</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Prev / Next Navigation inside Card */}
      <div className="mt-6 flex items-center justify-between border-t border-[#DCE5DF] pt-4">
        <button
          type="button"
          disabled={activeQuestionIdx === 0}
          onClick={() => setActiveQuestionIdx((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArrowLeft size={14} />
          <span>上一题</span>
        </button>

        {activeQuestionIdx < activeQuiz.questions.length - 1 ? (
          <button
            type="button"
            onClick={() =>
              setActiveQuestionIdx((i) =>
                Math.min(activeQuiz.questions.length - 1, i + 1)
              )
            }
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#15694B]"
          >
            <span>下一题</span>
            <ArrowRight size={14} />
          </button>
        ) : (
          <button
            type="button"
            disabled={isGrading}
            onClick={() => void handleSubmitActiveQuiz()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2 text-xs font-medium text-white transition hover:bg-[#15694B] disabled:opacity-60"
          >
            {isGrading ? (
              <>
                <ArrowsClockwise size={14} className="animate-spin" />
                <span>正在评分...</span>
              </>
            ) : (
              <>
                <CheckCircle size={15} weight="fill" />
                <span>提交交卷 · 立即评分</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-5 pb-8">
      {/* Quiz Top Bar */}
      <div className="qh-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isGrading}
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
          >
            <ArrowLeft size={14} />
            <span>返回测评中心</span>
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-medium text-[#1B7F5C]">
                {QUIZ_MODE_LABELS[activeQuiz.mode]}
              </span>
              {activeQuiz.composition && (
                <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] text-[#52665E]">
                  60% 新学({activeQuiz.composition.recentCount}题) · 30% 错题(
                  {activeQuiz.composition.mistakeCount}题) · 10% 临界(
                  {activeQuiz.composition.criticalCount}题)
                </span>
              )}
            </div>
            <h1 className="mt-1 text-lg font-semibold text-[#14241E]">
              <MathText text={activeQuiz.title} />
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isCompleted && (
            <button
              type="button"
              aria-pressed={scratchpadOpen}
              onClick={() => setScratchpadOpen((prev) => !prev)}
              className={`qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition active:scale-[0.98] ${
                scratchpadOpen
                  ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs hover:bg-[var(--qh-accent-hover)]'
                  : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)]'
              }`}
            >
              <NotePencil
                size={15}
                weight={scratchpadOpen ? 'fill' : 'duotone'}
                className={
                  scratchpadOpen ? 'text-white' : 'text-[var(--qh-accent)]'
                }
              />
              <span>演草纸画板</span>
              <kbd
                className={`font-mono-num rounded-[5px] border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                  scratchpadOpen
                    ? 'border-white/30 bg-white/15 text-white'
                    : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                }`}
              >
                S
              </kbd>
            </button>
          )}
          <div className="font-mono-num flex items-center gap-1.5 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs font-semibold text-[#14241E]">
            <Timer size={15} className="text-[#1B7F5C]" />
            <span>{formatDuration(isCompleted && displayReport ? displayReport.durationSeconds : elapsedSec)}</span>
          </div>
          <div className="font-mono-num rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs text-[#52665E]">
            及格线{' '}
            <strong className="text-[#14241E]">
              {activeQuiz.passThreshold} 分
            </strong>
          </div>
          {!isCompleted && (
            <div className="font-mono-num rounded-[10px] bg-[#E7F4EE] px-3 py-1.5 text-xs font-semibold text-[#1B7F5C]">
              已答 {answeredCount} / {activeQuiz.questions.length}
            </div>
          )}
        </div>
      </div>

      {/* Completed Exam Summary & Structured Grading Review */}
      {isCompleted ? (
        <div className="space-y-6">
          {/* Explicit Post-Grading AI Engine Attribution Banner */}
          {(() => {
            const gradingAttr: AiRuntimeAttribution =
              activeQuiz.attribution ??
              displayReport?.attribution ??
              Object.values(activeQuiz.answers).find((r) => r.attribution)
                ?.attribution ?? {
                engine: 'builtin',
                model: 'builtin-rubric',
                isLiveExternal: false,
                timestamp: activeQuiz.submittedAt || new Date().toISOString(),
              };
            const latency = formatExamAttributionLatency(gradingAttr.latencyMs);
            const isFallback =
              !gradingAttr.isLiveExternal && Boolean(gradingAttr.fallbackReason);
            return (
              <div
                data-ai-attribution-banner={
                  gradingAttr.isLiveExternal
                    ? 'live'
                    : isFallback
                      ? 'fallback'
                      : 'builtin'
                }
                className={`flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-xs ${
                  gradingAttr.isLiveExternal
                    ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                    : isFallback
                      ? 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                      : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {gradingAttr.isLiveExternal ? (
                    <Sparkle size={16} weight="fill" className="shrink-0" />
                  ) : isFallback ? (
                    <WarningCircle
                      size={16}
                      weight="fill"
                      className="shrink-0"
                    />
                  ) : (
                    <Cpu size={16} weight="duotone" className="shrink-0" />
                  )}
                  <span className="font-semibold">
                    {gradingAttr.isLiveExternal
                      ? `本次阅卷引擎：${getExamAttributionTitle(gradingAttr)}${latency}`
                      : isFallback
                        ? `本次阅卷引擎：内置离线引擎（原因：${gradingAttr.fallbackReason}）`
                        : objectiveOnly
                          ? '已在本机核对选项，无需配置 AI。'
                          : '已在本机评分。主观题按关键词估分，请对照参考答案复核。'}
                  </span>
                </div>
                {!gradingAttr.isLiveExternal && (isFallback || !objectiveOnly) && onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-current/25 bg-white px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-90"
                  >
                    <span>
                      {isFallback ? '前往排查 Gemini 设置' : '配置真实 Gemini 阅卷'}
                    </span>
                  </button>
                )}
              </div>
            );
          })()}

          {displayReport ? (
            <ExamReportAnalytics
              report={displayReport}
              compact={false}
              rebalancedAdjustments={rebalancedIds[displayReport.id]}
              onRebalance={onRebalance}
              onNavigate={onNavigate}
            />
          ) : (
            <div className="qh-card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <h2 className="text-lg font-semibold text-[#14241E]">
                  本次测评已完成批改
                </h2>
                <p className="text-xs text-[#52665E]">
                  FSRS 间隔参数与考研错题本已同步更新。
                </p>
              </div>
              <div className="font-mono-num text-3xl font-bold text-[#1B7F5C]">
                {activeQuiz.totalScore ?? 0} 分
              </div>
            </div>
          )}

          {/* Per-Question Timing Heatmap & Blackhole Diagnostic Report */}
          <ExamTimingReportCard
            questions={activeQuiz.questions}
            timeSpentById={effectiveTimingSec}
            answers={activeQuiz.answers}
            title={`考场单题耗时热力图体检 · ${activeQuiz.title}`}
          />

          {/* Question-by-Question AI Graded Review */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#14241E]">
              <ClipboardText
                size={18}
                weight="duotone"
                className="text-[#1B7F5C]"
              />
              <span>逐题答案与解析</span>
            </h3>

            {activeQuiz.questions.map((q, idx) => {
              const record = activeQuiz.answers[q.id];
              const course = courseMap.get(q.courseId);
              const node = nodeMap.get(q.nodeId);
              const isCorrect = record?.isCorrect ?? false;
              const isOfflinePhotoGrading = Boolean(
                record?.imageDataUrl && !record?.attribution?.isLiveExternal
              );

              return (
                <div key={q.id} className="qh-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono-num inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold text-white ${
                          isCorrect ? 'bg-[#1B7F5C]' : 'bg-[#C43131]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                        {QUESTION_TYPE_LABELS[q.type]}
                      </span>
                      {course && (
                        <span className="text-xs font-medium text-[#52665E]">
                          {course.shortName}
                        </span>
                      )}
                      {node && (
                        <span className="text-xs text-[#7C8F87]">
                          · <MathText text={node.title} />
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {record?.bandEstimate && (
                        <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B7F5C]">
                          {record.bandEstimate}
                        </span>
                      )}
                      {!isCorrect && record?.errorTag && (
                        <span className="rounded-full border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C43131]">
                          错因：{record.errorTag}
                        </span>
                      )}
                      <span
                        className={`font-mono-num inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isCorrect
                            ? 'bg-[#E7F4EE] text-[#1B7F5C]'
                            : 'bg-[#FCECEC] text-[#C43131]'
                        }`}
                      >
                        {isCorrect ? (
                          <CheckCircle size={14} weight="fill" />
                        ) : (
                          <XCircle size={14} weight="fill" />
                        )}
                        <span>{record?.score ?? 0} 分</span>
                      </span>
                    </div>
                  </div>

                  {q.passage && (
                    <details className="mt-3 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2.5 text-xs">
                      <summary className="cursor-pointer font-medium text-[#1B7F5C]">
                        展开阅读原文：{q.passage.title}（{q.passage.source}）
                      </summary>
                      <div className="mt-2.5 space-y-2 leading-relaxed text-[#14241E]">
                        {q.passage.paragraphs.map((p, pIdx) => (
                          <p key={pIdx}>
                            {renderPassageParagraph(
                              p,
                              q.passage?.highlightSentence
                            )}
                          </p>
                        ))}
                      </div>
                    </details>
                  )}

                  <div className="mt-3 text-sm font-medium leading-relaxed text-[#14241E]">
                    <MathText text={q.prompt} />
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3 text-xs">
                      <span className="font-semibold text-[#52665E]">
                        你的作答：
                      </span>
                      <div className="mt-1 whitespace-pre-wrap leading-relaxed text-[#14241E]">
                        <MathText
                          text={formatAnswerDisplay(record?.userAnswer)}
                        />
                      </div>
                      {record?.imageDataUrl && (
                        <div className="mt-2 space-y-1.5">
                          <img
                            src={record.imageDataUrl}
                            alt="已提交的演草纸照片"
                            className="max-h-36 rounded-[8px] border border-[#DCE5DF] object-contain"
                          />
                          {isOfflinePhotoGrading && (
                            <span
                              data-ai-attribution="offline-ocr-fallback"
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-warn)]"
                            >
                              <WarningCircle
                                size={12}
                                weight="fill"
                                className="shrink-0"
                              />
                              <span>离线规则兜底（未进行真实图片 OCR）</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/45 p-3 text-xs">
                      <span className="font-semibold text-[#1B7F5C]">
                        参考答案：
                      </span>
                      <div className="mt-1 whitespace-pre-wrap leading-relaxed text-[#14241E]">
                        <MathText
                          text={formatAnswerDisplay(q.correctAnswer)}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Structured Step-by-Step Feedback & AI Diagnosis */}
                  <div className="mt-3 space-y-2.5 rounded-[10px] border border-[#DCE5DF] bg-white p-3.5 text-xs leading-relaxed text-[#14241E]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1B7F5C]">
                          <Sparkle size={13} weight="fill" />
                          {record?.attribution?.isLiveExternal ? 'AI 批改' : '本地评分与解析'}
                        </span>
                        {renderExamAttributionPill(record?.attribution)}
                      </div>
                      {record?.bandEstimate && (
                        <span className="font-mono-num text-[11px] font-medium text-[#52665E]">
                          评定档位：{record.bandEstimate}
                        </span>
                      )}
                    </div>
                    <div className="text-[#52665E]">
                      <MathText text={record?.aiFeedback || q.explanation} />
                    </div>

                    {record?.stepBreakdown &&
                      record.stepBreakdown.length > 0 && (
                        <div className="mt-2 rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] p-2.5">
                          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#14241E]">
                            <ListChecks
                              size={13}
                              weight="duotone"
                              className="text-[#1B7F5C]"
                            />
                            <span>步骤分 / 采分点逐行核查</span>
                          </div>
                          <ul className="space-y-1">
                            {record.stepBreakdown.map((step, sIdx) => (
                              <li
                                key={sIdx}
                                className="flex items-start gap-2 text-[11.5px] text-[#14241E]"
                              >
                                <span className="font-mono-num mt-0.5 text-[10px] font-semibold text-[#1B7F5C]">
                                  {sIdx + 1}.
                                </span>
                                <span className="min-w-0 flex-1">
                                  <MathText text={step} />
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {(!record?.stepBreakdown ||
                      record.stepBreakdown.length === 0) &&
                      q.gradingRubric &&
                      q.gradingRubric.length > 0 && (
                        <div className="mt-2 rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] p-2.5">
                          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#14241E]">
                            <ListChecks
                              size={13}
                              weight="duotone"
                              className="text-[#1B7F5C]"
                            />
                            <span>考研标准采分点参考</span>
                          </div>
                          <ul className="space-y-1">
                            {q.gradingRubric.map((step, sIdx) => (
                              <li
                                key={sIdx}
                                className="flex items-start gap-2 text-[11.5px] text-[#14241E]"
                              >
                                <span className="font-mono-num mt-0.5 text-[10px] font-semibold text-[#1B7F5C]">
                                  {sIdx + 1}.
                                </span>
                                <span className="min-w-0 flex-1">
                                  <MathText text={step} />
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>

                  {/* Multi-Solution Mother Question Card (考场巧解 / 稳妥通法 / 命题陷阱) */}
                  {q.multiSolution && (
                    <div
                      data-testid="quiz-multisolution-card"
                      data-question-multisolution={q.id}
                      className="mt-3 rounded-[12px] border border-[#B9DEC9] bg-white p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
                          <Lightning size={12} weight="fill" />
                          <span>一题多解母题精析</span>
                        </span>
                        <span className="text-[11px] text-[#52665E]">
                          考场提速巧解 · 标准稳妥通法 · 高频命题陷阱
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                        <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/60 p-3 space-y-1">
                          <div className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#15694B]">
                            <Lightning size={13} weight="fill" />
                            <span>考场巧解</span>
                          </div>
                          <div className="text-xs leading-relaxed text-[#14241E]">
                            <MathText text={q.multiSolution.fastTrick} />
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
                            <MathText text={q.multiSolution.standardMethod} />
                          </div>
                        </div>

                        <div className="rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] p-3 space-y-1">
                          <div className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#B4690E]">
                            <Warning size={13} weight="fill" />
                            <span>命题陷阱</span>
                          </div>
                          <div className="text-xs leading-relaxed text-[#14241E]">
                            <MathText text={q.multiSolution.examTrap} />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bottom Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {unresolvedMistakes.length > 0 && (
              <button
                type="button"
                onClick={() => startMistakeDrill()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] px-4 py-2 text-sm font-medium text-[#C43131] transition hover:bg-[#F9DADA]"
              >
                <Repeat size={15} />
                <span>一键刷错题</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => closeActiveQuiz(activeQuiz.id)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2 text-sm font-medium text-white transition hover:bg-[#15694B]"
            >
              <span>完成复盘，返回测评中心</span>
            </button>
          </div>
        </div>
      ) : hasSplitPassage && currentQuestion?.passage ? (
        /* English I Split-View Reading Comprehension Layout (lg:grid-cols-12, 7 + 5) */
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left 7 Cols: Scrollable English Passage Card */}
            <div className="min-w-0 lg:col-span-7">
              <PassageReaderCard
                passage={currentQuestion.passage}
                onLookupWord={lookupReadingWord}
                onSaveToFlashcards={saveWordLookupToFlashcards}
              />
            </div>

            {/* Right 5 Cols: Question & Choices + Compact Answer Sheet */}
            <div className="min-w-0 space-y-4 lg:col-span-5">
              {renderActiveQuestionCard(currentQuestion)}
              {renderAnswerSheetCard(true)}
            </div>
          </div>

          {scratchpadOpen && (
            <ScratchpadCanvas
              theme={theme}
              isMac={isMac}
              sheetKey={`${activeQuiz.id}:${currentQuestion.id}`}
              subtitle={`第 ${activeQuestionIdx + 1} 题 · ${
                courseMap.get(currentQuestion.courseId)?.shortName || '演草纸'
              }`}
              onCaptureImage={
                currentQuestion.type === 'short_answer' ||
                currentQuestion.type === 'feynman'
                  ? (dataUrl) =>
                      handleAttachScratchpadImage(currentQuestion.id, dataUrl)
                  : undefined
              }
              isAttached={
                draftImages[currentQuestion.id]?.source === 'scratchpad'
              }
              onClose={() => setScratchpadOpen(false)}
              canvasHeightClassName="h-[340px] sm:h-[380px]"
            />
          )}
        </div>
      ) : scratchpadOpen && currentQuestion ? (
        /* Side-by-Side Scratchpad Layout on wide screens (xl: 7 + 5), neatly docked below question on narrow screens */
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 xl:grid-rows-[auto_1fr] xl:items-start">
          <div className="min-w-0 xl:col-span-7">
            {renderActiveQuestionCard(currentQuestion)}
          </div>

          <div className="min-w-0 xl:col-span-5 xl:row-span-2 xl:sticky xl:top-4">
            <ScratchpadCanvas
              theme={theme}
              isMac={isMac}
              sheetKey={`${activeQuiz.id}:${currentQuestion.id}`}
              subtitle={`第 ${activeQuestionIdx + 1} 题 · ${
                courseMap.get(currentQuestion.courseId)?.shortName || '演草纸'
              }`}
              onCaptureImage={
                currentQuestion.type === 'short_answer' ||
                currentQuestion.type === 'feynman'
                  ? (dataUrl) =>
                      handleAttachScratchpadImage(currentQuestion.id, dataUrl)
                  : undefined
              }
              isAttached={
                draftImages[currentQuestion.id]?.source === 'scratchpad'
              }
              onClose={() => setScratchpadOpen(false)}
            />
          </div>

          <div className="min-w-0 xl:col-span-7">
            {renderAnswerSheetCard(true)}
          </div>
        </div>
      ) : (
        /* Standard Active Quiz Layout (8 + 4) */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-8">
            {currentQuestion && renderActiveQuestionCard(currentQuestion)}
          </div>

          <div className="min-w-0 space-y-4 lg:col-span-4">
            {renderAnswerSheetCard(false)}

            <div className="rounded-[14px] border border-[#DCE5DF] bg-[#F7F9F7] p-4 text-xs text-[#52665E]">
              <div className="flex items-center gap-1.5 font-semibold text-[#14241E]">
                <Lightbulb
                  size={15}
                  weight="duotone"
                  className="text-[#1B7F5C]"
                />
                <span>{usesBuiltin ? '本地评分，无需配置 AI' : '交卷后查看评分'}</span>
              </div>
              <p className="mt-1.5 leading-relaxed">
                答错的题会自动记入错题本。重练时答对且单题达到 85 分，就会归档。
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Compact Keyboard Shortcut Hint Strip inside Active Runner */}
      {!isCompleted && (
        <div
          data-exam-keyboard-hints="true"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2.5 text-[11.5px] text-[var(--qh-ink-secondary)]"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--qh-ink)]">
              <Keyboard
                size={14}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
              <span>键盘流快捷键</span>
            </span>

            <span
              className={`inline-flex items-center gap-1.5 ${
                currentQuestion &&
                (currentQuestion.type === 'single' ||
                  currentQuestion.type === 'multi')
                  ? 'text-[var(--qh-ink)]'
                  : 'opacity-55'
              }`}
            >
              <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                1
              </kbd>
              <span className="text-[var(--qh-ink-muted)]">–</span>
              <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                4
              </kbd>
              <span>选择 A–D 选项</span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                ←
              </kbd>
              <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                →
              </kbd>
              <span>切题</span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                S
              </kbd>
              <span>{scratchpadOpen ? '收起演草纸' : '打开演草纸'}</span>
            </span>

            {scratchpadOpen && (
              <span className="inline-flex items-center gap-1.5">
                <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                  {isMac ? '⌘Z' : 'Ctrl+Z'}
                </kbd>
                <span>撤销演草笔画</span>
              </span>
            )}
          </div>

          <span className="text-[11px] text-[var(--qh-ink-muted)]">
            输入框打字或弹窗打开时自动暂停单键快捷键
          </span>
        </div>
      )}
    </div>
  );
}
