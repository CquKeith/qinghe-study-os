import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  Article,
  CaretDown,
  CaretUp,
  ChalkboardTeacher,
  ChatCircleDots,
  Check,
  CheckCircle,
  ClockCountdown,
  ClockCounterClockwise,
  Copy,
  Cpu,
  Flask,
  FloppyDisk,
  GraduationCap,
  Info,
  Lightning,
  ListChecks,
  Microphone,
  MicrophoneSlash,
  MicrophoneStage,
  PaperPlaneTilt,
  Play,
  Quotes,
  Scales,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Stop,
  StopCircle,
  Translate,
  Trash,
  Trophy,
  WarningCircle,
  Waveform,
  X,
} from '@phosphor-icons/react';
import {
  INTERVIEW_SCRIPT_TRACKS,
  NATURE_CELL_ABSTRACT_SAMPLES,
  buildInterviewPromptContext,
  getInterviewTrackById,
  type InterviewAbstractSample,
  type InterviewScriptTrack,
} from '../../data/interviewScripts';
import {
  askInterviewFollowUpStream,
  evaluateInterviewSession,
  isAbortError,
} from '../../services/aiAgent';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  AiRuntimeAttribution,
  InterviewScorecard,
  InterviewSessionRecord,
  InterviewTrackId,
  InterviewTurn,
} from '../../types';
import { MathText } from '../common/MathText';

export interface InterviewSimulatorModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalMainTab = 'cabin' | 'history';
type CabinStageView = 'dialogue' | 'scorecard';
type SpeechLangCode = 'en-US' | 'zh-CN';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  const ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as SpeechRecognitionCtor) : null;
}

function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

function stripLatexForSpeech(raw: string): string {
  return raw
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\Delta\s*/g, 'Delta ')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\pi/g, 'pi')
    .replace(/[\\{}^_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatTimerMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatCompactDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function formatAttributionLatency(latencyMs?: number): string {
  if (typeof latencyMs !== 'number' || !Number.isFinite(latencyMs) || latencyMs <= 0) {
    return '';
  }
  if (latencyMs >= 1000) {
    return ` · ${(latencyMs / 1000).toFixed(1)}s`;
  }
  return ` · ${Math.round(latencyMs)}ms`;
}

function getAttributionEngineName(attr: AiRuntimeAttribution): string {
  if (attr.engine === 'gemini_api') return `真实 Gemini (${attr.model})`;
  if (attr.engine === 'gemini_cli') return `真实 Gemini CLI (${attr.model})`;
  if (attr.engine === 'openai_compatible') return `真实 OpenAI (${attr.model})`;
  return '内置离线考官';
}

function renderAttributionPill(attr?: AiRuntimeAttribution) {
  if (!attr) return null;
  const latency = formatAttributionLatency(attr.latencyMs);
  if (attr.isLiveExternal) {
    return (
      <span
        data-ai-attribution="live"
        className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)] whitespace-nowrap"
        title={`实时调用外部 AI：${attr.model}${latency}`}
      >
        <Sparkle size={11} weight="fill" className="text-[var(--qh-accent)] shrink-0" />
        <span className="truncate max-w-[230px]">
          {getAttributionEngineName(attr)}
          {latency}
        </span>
      </span>
    );
  }

  const reason = attr.fallbackReason?.trim();
  if (reason) {
    const shortReason = reason.length > 26 ? `${reason.slice(0, 26)}…` : reason;
    return (
      <span
        data-ai-attribution="fallback"
        className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-warn)] whitespace-nowrap"
        title={`已回退内置离线考官引擎（原因：${reason}）`}
      >
        <WarningCircle size={11} weight="fill" className="shrink-0" />
        <span className="truncate max-w-[270px]">
          内置离线考官（原因：{shortReason}）
        </span>
      </span>
    );
  }

  return (
    <span
      data-ai-attribution="builtin"
      className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] whitespace-nowrap"
      title="当前由青禾内置南大生物学复试离线引擎驱动"
    >
      <Cpu size={11} weight="duotone" className="shrink-0" />
      <span>内置离线考官{latency}</span>
    </span>
  );
}

function getGradeBadgeStyle(grade: InterviewScorecard['grade']): {
  badgeClass: string;
  label: string;
} {
  if (grade === 'A+' || grade === 'A') {
    return {
      badgeClass:
        'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)]',
      label: grade === 'A+' ? '南大拟录高优水准' : '南大复试稳健水准',
    };
  }
  if (grade === 'B+' || grade === 'B') {
    return {
      badgeClass:
        'bg-[var(--qh-warn-bg)] border-[var(--qh-warning-border)] text-[var(--qh-warn)]',
      label: grade === 'B+' ? '基本达标 · 可冲击高分' : '存在扣分隐患 · 需打磨',
    };
  }
  return {
    badgeClass:
      'bg-[var(--qh-danger-bg)] border-[var(--qh-danger-border)] text-[var(--qh-danger)]',
    label: '核心缺口明显 · 建议重练',
  };
}

function getScoreStrokeColor(score: number): string {
  if (score >= 85) return 'var(--qh-accent)';
  if (score >= 70) return 'var(--qh-warn)';
  return 'var(--qh-danger)';
}

function getScoreToneText(score: number): { label: string; className: string } {
  if (score >= 85) {
    return { label: '表现突出', className: 'text-[var(--qh-accent-ink)]' };
  }
  if (score >= 70) {
    return { label: '稳健达标', className: 'text-[var(--qh-warn)]' };
  }
  return { label: '亟待补强', className: 'text-[var(--qh-danger)]' };
}

function createOpeningTurn(
  track: InterviewScriptTrack,
  abstractSample?: InterviewAbstractSample
): InterviewTurn {
  const nowIso = new Date().toISOString();
  const content =
    track.id === 'nature_abstract' && abstractSample
      ? `请先看左侧为你抽取的 ${abstractSample.journal} 风格摘要《${abstractSample.title}》（可点「朗读摘要」听英文原声）。请先用学术中文口译它的核心机制与定量结果，再回答：${abstractSample.mechanismFollowUps[0]}`
      : track.openingGreeting;

  return {
    id: `iv-open-${track.id}-${Date.now().toString(36)}`,
    role: 'professor',
    content,
    createdAt: nowIso,
  };
}

interface ScoreGaugeCardProps {
  label: string;
  subtitle: string;
  score: number;
  testId?: string;
}

const ScoreGaugeCard: React.FC<ScoreGaugeCardProps> = ({
  label,
  subtitle,
  score,
  testId,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const strokeColor = getScoreStrokeColor(clamped);
  const tone = getScoreToneText(clamped);

  return (
    <div
      data-testid={testId}
      className="rounded-[13px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 flex items-center gap-3.5"
    >
      <div className="relative w-[78px] h-[78px] shrink-0 flex items-center justify-center">
        <svg width="78" height="78" viewBox="0 0 78 78" className="-rotate-90">
          <circle
            cx="39"
            cy="39"
            r={radius}
            fill="none"
            stroke="var(--qh-surface-subtle)"
            strokeWidth="7"
          />
          <circle
            cx="39"
            cy="39"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 450ms ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono-num text-[18px] font-bold leading-none text-[var(--qh-ink)]">
            {clamped}
          </span>
          <span className="font-mono-num text-[9.5px] text-[var(--qh-ink-muted)] mt-0.5">
            / 100
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13.5px] font-semibold text-[var(--qh-ink)]">
            {label}
          </span>
          <span className={`text-[11px] font-semibold whitespace-nowrap ${tone.className}`}>
            {tone.label}
          </span>
        </div>
        <p className="text-[11.5px] leading-snug text-[var(--qh-ink-secondary)]">
          {subtitle}
        </p>
        <div className="h-1.5 w-full rounded-full bg-[var(--qh-surface-subtle)] overflow-hidden mt-1.5">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${clamped}%`, backgroundColor: strokeColor }}
          />
        </div>
      </div>
    </div>
  );
};

export const InterviewSimulatorModal: React.FC<InterviewSimulatorModalProps> = ({
  open,
  onClose,
}) => {
  const { state, saveInterviewRecord, deleteInterviewRecord, pushToast } =
    useStudyStore();

  const [mainTab, setMainTab] = useState<ModalMainTab>('cabin');
  const [stageView, setStageView] = useState<CabinStageView>('dialogue');
  const [selectedTrackId, setSelectedTrackId] =
    useState<InterviewTrackId>('en_intro');
  const [selectedAbstractId, setSelectedAbstractId] = useState<string>(
    NATURE_CELL_ABSTRACT_SAMPLES[0].id
  );
  const [turns, setTurns] = useState<InterviewTurn[]>(() => [
    createOpeningTurn(getInterviewTrackById('en_intro')),
  ]);
  const [draftInput, setDraftInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingTurnId, setStreamingTurnId] = useState<string | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [scorecard, setScorecard] = useState<InterviewScorecard | null>(null);
  const [isArchivedCurrent, setIsArchivedCurrent] = useState(false);
  const [lastAttribution, setLastAttribution] = useState<
    AiRuntimeAttribution | undefined
  >(undefined);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Voice TTS state
  const [ttsSupported] = useState<boolean>(() => isSpeechSynthesisSupported());
  const [autoTts, setAutoTts] = useState<boolean>(true);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);

  // Voice STT state
  const [sttSupported] = useState<boolean>(() =>
    Boolean(getSpeechRecognitionCtor())
  );
  const [sttLang, setSttLang] = useState<SpeechLangCode>('en-US');
  const [isRecording, setIsRecording] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [sttNotice, setSttNotice] = useState<string | null>(null);

  // Secondary UI collapse states
  const [showTermsPanel, setShowTermsPanel] = useState(true);
  const [showProbesPanel, setShowProbesPanel] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(
    null
  );
  const [copiedTipIndex, setCopiedTipIndex] = useState<number | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const sttBaseDraftRef = useRef<string>('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeTrack = useMemo(
    () => getInterviewTrackById(selectedTrackId),
    [selectedTrackId]
  );

  const activeAbstract = useMemo(
    () =>
      NATURE_CELL_ABSTRACT_SAMPLES.find((s) => s.id === selectedAbstractId) ??
      NATURE_CELL_ABSTRACT_SAMPLES[0],
    [selectedAbstractId]
  );

  const interviewRecords = useMemo(
    () => state.interviewRecords ?? [],
    [state.interviewRecords]
  );

  const candidateTurns = useMemo(
    () => turns.filter((t) => t.role === 'candidate'),
    [turns]
  );

  const candidateRoundCount = candidateTurns.length;

  const stopTts = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore headless / browser TTS cancellation issues
      }
    }
    setSpeakingKey(null);
  }, []);

  const stopStt = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      recognitionRef.current = null;
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // Ignore safe shutdown errors
        }
      }
    }
    setIsRecording(false);
    setInterimTranscript('');
  }, []);

  const speakText = useCallback(
    (key: string, rawText: string, lang: SpeechLangCode) => {
      if (!isSpeechSynthesisSupported()) {
        return;
      }
      if (speakingKey === key) {
        stopTts();
        return;
      }
      const clean = stripLatexForSpeech(rawText);
      if (!clean) return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(clean);
        utterance.lang = lang;
        utterance.rate = lang === 'en-US' ? 0.96 : 1.02;
        utterance.pitch = 1;

        try {
          const voices = window.speechSynthesis.getVoices();
          const langPrefix = lang.slice(0, 2).toLowerCase();
          const matchedVoice =
            voices.find((v) => v.lang?.toLowerCase() === lang.toLowerCase()) ??
            voices.find((v) => v.lang?.toLowerCase().startsWith(langPrefix));
          if (matchedVoice) {
            utterance.voice = matchedVoice;
          }
        } catch {
          // Voice enumeration optional
        }

        utterance.onend = () => {
          setSpeakingKey((prev) => (prev === key ? null : prev));
        };
        utterance.onerror = () => {
          setSpeakingKey((prev) => (prev === key ? null : prev));
        };

        setSpeakingKey(key);
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeakingKey(null);
      }
    },
    [speakingKey, stopTts]
  );

  const resetTrackSession = useCallback(
    (trackId: InterviewTrackId, abstractId?: string) => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      stopTts();
      stopStt();

      const track = getInterviewTrackById(trackId);
      const sample =
        trackId === 'nature_abstract'
          ? NATURE_CELL_ABSTRACT_SAMPLES.find(
              (item) => item.id === (abstractId ?? selectedAbstractId)
            ) ?? NATURE_CELL_ABSTRACT_SAMPLES[0]
          : undefined;

      setSelectedTrackId(trackId);
      if (abstractId) {
        setSelectedAbstractId(abstractId);
      }
      setSttLang(track.language);
      setTurns([createOpeningTurn(track, sample)]);
      setDraftInput('');
      setIsStreaming(false);
      setStreamingTurnId(null);
      setIsEvaluating(false);
      setScorecard(null);
      setIsArchivedCurrent(false);
      setLastAttribution(undefined);
      setStageView('dialogue');
      setMainTab('cabin');
      setElapsedSeconds(0);
      setSttNotice(null);
    },
    [selectedAbstractId, stopStt, stopTts]
  );

  // Cleanup voice synthesis, speech recognition, and in-flight stream on close or unmount
  useEffect(() => {
    if (!open) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      stopTts();
      stopStt();
      setIsStreaming(false);
      setStreamingTurnId(null);
    }
  }, [open, stopStt, stopTts]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      stopTts();
      stopStt();
    };
  }, [stopStt, stopTts]);

  // Live session timer while dialog is open in active dialogue stage
  useEffect(() => {
    if (!open || mainTab !== 'cabin' || stageView !== 'dialogue') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, mainTab, stageView]);

  // Auto-scroll chat feed smoothly as streamed chunks arrive
  const lastTurnLen = turns[turns.length - 1]?.content.length ?? 0;
  useEffect(() => {
    if (!open || mainTab !== 'cabin' || stageView !== 'dialogue') return;
    chatEndRef.current?.scrollIntoView({
      behavior: isStreaming ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [open, mainTab, stageView, turns.length, lastTurnLen, isStreaming]);

  // Escape key: stop stream / stop mic first, otherwise close modal cleanly
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (isStreaming) {
        abortControllerRef.current?.abort();
        return;
      }
      if (isRecording) {
        stopStt();
        return;
      }
      if (!isEvaluating) {
        stopTts();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isStreaming, isRecording, isEvaluating, stopStt, stopTts, onClose]);

  const handleToggleVoiceInput = () => {
    if (isRecording) {
      stopStt();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSttNotice(
        '当前浏览器或离线环境未提供 Web Speech 语音识别接口，已自动切换为键盘输入作答（考官朗读与 AI 评分不受影响）。'
      );
      textareaRef.current?.focus();
      return;
    }

    stopTts();
    setSttNotice(null);

    try {
      const recognition = new Ctor();
      recognition.lang = sttLang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      sttBaseDraftRef.current = draftInput.trim();
      let finalizedSessionText = '';

      recognition.onstart = () => {
        setIsRecording(true);
        setInterimTranscript('');
      };

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript ?? '';
          if (!text) continue;
          if (result.isFinal) {
            finalizedSessionText = `${finalizedSessionText}${sttLang === 'en-US' ? ' ' : ''}${text}`.trim();
          } else {
            interim += text;
          }
        }
        setInterimTranscript(interim.trim());
        const combined = [sttBaseDraftRef.current, finalizedSessionText]
          .filter(Boolean)
          .join(sttLang === 'en-US' ? ' ' : '\n');
        setDraftInput(combined);
      };

      recognition.onerror = (event) => {
        const code = event?.error || 'unknown';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setSttNotice(
            '未获得麦克风权限，已自动回退为键盘作答模式，可在浏览器地址栏放行麦克风后重试。'
          );
        } else if (code === 'no-speech') {
          setSttNotice('刚才未捕捉到清晰语音，你可以继续点击麦克风重试或直接键盘输入。');
        } else if (code !== 'aborted') {
          setSttNotice(
            '当前环境语音识别服务暂不可用，已自动切换为键盘输入作答，不影响复试模拟。'
          );
        }
        recognitionRef.current = null;
        setIsRecording(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        setIsRecording(false);
        setInterimTranscript('');
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsRecording(false);
      setInterimTranscript('');
      setSttNotice(
        '当前浏览器环境无法启动本地语音识别，已自动切换为键盘输入作答模式。'
      );
    }
  };

  const handleSendAnswer = async (overrideText?: string) => {
    const raw = (overrideText ?? draftInput).trim();
    if (!raw || isStreaming || isEvaluating) return;

    if (isRecording) {
      stopStt();
    }
    stopTts();

    const nowIso = new Date().toISOString();
    const candidateTurn: InterviewTurn = {
      id: `iv-cand-${Date.now().toString(36)}`,
      role: 'candidate',
      content: raw,
      createdAt: nowIso,
    };
    const professorMsgId = `iv-prof-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 5)}`;
    const placeholderProfessorTurn: InterviewTurn = {
      id: professorMsgId,
      role: 'professor',
      content: '',
      createdAt: nowIso,
    };

    const priorTurns = [...turns];
    setTurns((prev) => [...prev, candidateTurn, placeholderProfessorTurn]);
    setDraftInput('');
    setScorecard(null);
    setIsArchivedCurrent(false);
    setIsStreaming(true);
    setStreamingTurnId(professorMsgId);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let streamedAccumulated = '';

    const promptContext = buildInterviewPromptContext(
      activeTrack,
      selectedTrackId === 'nature_abstract' ? activeAbstract : undefined,
      {
        school: state.studentProfile.school,
        major: state.studentProfile.major,
        targetUniversity: state.studentProfile.targetUniversity,
        targetMajor: state.studentProfile.targetMajor,
      }
    );

    const effectiveTrackTitle =
      selectedTrackId === 'nature_abstract'
        ? `${activeTrack.shortTitle} · ${activeAbstract.title}`
        : activeTrack.title;

    try {
      const { reply, attribution } = await askInterviewFollowUpStream(
        activeTrack.id,
        effectiveTrackTitle,
        promptContext,
        priorTurns,
        raw,
        state.aiConfig,
        {
          signal: controller.signal,
          onChunk: (_delta, accumulated) => {
            streamedAccumulated = accumulated;
            setTurns((prev) =>
              prev.map((item) =>
                item.id === professorMsgId
                  ? { ...item, content: accumulated }
                  : item
              )
            );
          },
        }
      );

      const doneIso = new Date().toISOString();
      const finalReply = (reply || streamedAccumulated).trim();

      setTurns((prev) =>
        prev.map((item) =>
          item.id === professorMsgId
            ? {
                ...item,
                content:
                  finalReply ||
                  '考官已记录你的陈述。请进一步补充核心实验对照或机理依据。',
                createdAt: doneIso,
                attribution,
              }
            : item
        )
      );
      setLastAttribution(attribution);

      if (autoTts && finalReply && isSpeechSynthesisSupported()) {
        speakText(professorMsgId, finalReply, activeTrack.ttsLang);
      }
    } catch (err) {
      const doneIso = new Date().toISOString();
      if (isAbortError(err) && controller.signal.aborted) {
        const partial =
          streamedAccumulated.trim() ||
          '已停止考官本次追问输出，你可以继续补充作答或直接生成复试评分单。';
        setTurns((prev) =>
          prev.map((item) =>
            item.id === professorMsgId
              ? { ...item, content: partial, createdAt: doneIso }
              : item
          )
        );
      } else {
        setTurns((prev) =>
          prev.map((item) =>
            item.id === professorMsgId
              ? {
                  ...item,
                  content:
                    streamedAccumulated.trim() ||
                    '考官连线出现短暂波动，请再次提交作答，或在设置页检查 AI 引擎配置。',
                  createdAt: doneIso,
                }
              : item
          )
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsStreaming(false);
      setStreamingTurnId(null);
    }
  };

  const handleGenerateScorecard = async () => {
    if (candidateRoundCount === 0 || isEvaluating) return;

    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    stopStt();
    stopTts();

    setIsEvaluating(true);
    const effectiveTrackTitle =
      selectedTrackId === 'nature_abstract'
        ? `${activeTrack.shortTitle} · ${activeAbstract.subtitleZh}`
        : activeTrack.title;

    try {
      const report = await evaluateInterviewSession(
        activeTrack.id,
        effectiveTrackTitle,
        turns,
        state.aiConfig
      );
      setScorecard(report);
      setLastAttribution(report.attribution);
      setIsArchivedCurrent(false);
      setStageView('scorecard');
    } catch {
      pushToast({
        kind: 'warning',
        title: '评分单生成受阻',
        detail: '请重试点击生成评分单，或切换内置离线考官模式。',
      });
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleArchiveRecord = () => {
    if (!scorecard || isArchivedCurrent) return;
    const effectiveTrackTitle =
      selectedTrackId === 'nature_abstract'
        ? `${activeTrack.shortTitle} · ${activeAbstract.title}`
        : activeTrack.title;
    const record: InterviewSessionRecord = {
      id: `iv-rec-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      trackId: activeTrack.id,
      trackTitle: effectiveTrackTitle,
      createdAt: new Date().toISOString(),
      turns: turns.filter((t) => t.content.trim().length > 0),
      scorecard,
    };
    saveInterviewRecord(record);
    setIsArchivedCurrent(true);
    pushToast({
      kind: 'success',
      title: '已归档至南大复试复盘库',
      detail: `${effectiveTrackTitle} · 综合评级 ${scorecard.grade}（${scorecard.overallScore} 分）`,
    });
  };

  const handleCopyTip = async (text: string, idx: number) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedTipIndex(idx);
      window.setTimeout(() => {
        setCopiedTipIndex((prev) => (prev === idx ? null : prev));
      }, 1600);
    } catch {
      // Ignore clipboard API unavailability in restricted contexts
    }
  };

  if (!open) return null;

  const progressRatio = Math.min(
    1,
    candidateRoundCount / Math.max(1, activeTrack.targetRounds)
  );
  const gradeMeta = scorecard ? getGradeBadgeStyle(scorecard.grade) : null;

  return (
    <div
      className="fixed inset-0 z-[84] flex items-center justify-center bg-[#0D1512]/60 backdrop-blur-[3px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="interview-sim-modal-title"
      data-testid="interview-simulator-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isStreaming && !isEvaluating) {
          stopTts();
          stopStt();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[1160px] h-[92vh] sm:h-[90vh] max-h-[92vh] sm:max-h-[90vh] rounded-[16px] bg-[var(--qh-surface)] border border-[var(--qh-border)] qh-float-shadow flex flex-col overflow-hidden">
        {/* Top Cabin Header */}
        <header className="shrink-0 px-3.5 sm:px-5 py-2.5 sm:py-3.5 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-[var(--qh-accent-tint)] border border-[var(--qh-accent-border)] text-[var(--qh-accent)] flex items-center justify-center shrink-0">
              <MicrophoneStage size={20} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="interview-sim-modal-title"
                  className="text-[16px] font-semibold tracking-tight text-[var(--qh-ink)]"
                >
                  南大生物学 · AI 语音复试模拟考官舱
                </h2>
                <span className="font-mono-num inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)] whitespace-nowrap">
                  <GraduationCap size={11} weight="duotone" />
                  <span>NJU Life Sciences</span>
                </span>
                {lastAttribution && renderAttributionPill(lastAttribution)}
              </div>
              <p className="text-[11.5px] text-[var(--qh-ink-secondary)] mt-0.5 truncate">
                {activeTrack.panelRoleTitle} · 支持麦克风语音识别与键盘双模作答，全程本地归档复盘
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            {/* Live Session Timer & Round Progress */}
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-[10px] bg-[var(--qh-canvas)] border border-[var(--qh-border)] text-[11.5px]">
              <span className="inline-flex items-center gap-1 text-[var(--qh-ink-secondary)]">
                <ClockCountdown
                  size={14}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <span
                  data-testid="interview-session-timer"
                  className="font-mono-num font-semibold text-[var(--qh-ink)]"
                >
                  {formatTimerMMSS(elapsedSeconds)}
                </span>
              </span>
              <span className="w-px h-3.5 bg-[var(--qh-border)]" aria-hidden="true" />
              <span className="inline-flex items-center gap-1.5 text-[var(--qh-ink-secondary)]">
                <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)]">
                  第 {candidateRoundCount} / {activeTrack.targetRounds} 轮
                </span>
                <span className="w-12 h-1.5 rounded-full bg-[var(--qh-surface-subtle)] overflow-hidden hidden sm:inline-block">
                  <span
                    className="block h-full rounded-full bg-[var(--qh-accent)] transition-all duration-300"
                    style={{ width: `${Math.round(progressRatio * 100)}%` }}
                  />
                </span>
              </span>
            </div>

            {/* Auto TTS Toggle */}
            <button
              type="button"
              onClick={() => {
                if (autoTts) stopTts();
                setAutoTts((prev) => !prev);
              }}
              disabled={!ttsSupported}
              title={
                ttsSupported
                  ? autoTts
                    ? '已开启考官自动朗读提问，点击关闭'
                    : '点击开启考官自动朗读提问'
                  : '当前浏览器不支持语音合成'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border text-[11.5px] font-medium whitespace-nowrap transition qh-focus-ring ${
                autoTts && ttsSupported
                  ? 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)]'
                  : 'bg-[var(--qh-surface)] border-[var(--qh-border)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              } disabled:opacity-50`}
            >
              {autoTts && ttsSupported ? (
                <SpeakerHigh size={14} weight="duotone" className="text-[var(--qh-accent)]" />
              ) : (
                <SpeakerSlash size={14} weight="regular" />
              )}
              <span>{autoTts ? '考官朗读开' : '考官朗读关'}</span>
            </button>

            {/* Cabin vs History Tab Switcher */}
            <div
              className="inline-flex rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-0.5"
              role="tablist"
              aria-label="复试舱视图切换"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mainTab === 'cabin'}
                onClick={() => setMainTab('cabin')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-[11.5px] font-semibold transition ${
                  mainTab === 'cabin'
                    ? 'bg-[#1B7F5C] text-white'
                    : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <ChatCircleDots size={13} weight="duotone" />
                <span>模拟考场</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mainTab === 'history'}
                data-testid="interview-history-tab-btn"
                onClick={() => setMainTab('history')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-[11.5px] font-semibold transition ${
                  mainTab === 'history'
                    ? 'bg-[#1B7F5C] text-white'
                    : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <ClockCounterClockwise size={13} weight="duotone" />
                <span>历史复试复盘</span>
                <span
                  className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-full leading-none ${
                    mainTab === 'history'
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                  }`}
                >
                  {interviewRecords.length}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isStreaming) {
                  abortControllerRef.current?.abort();
                }
                stopTts();
                stopStt();
                onClose();
              }}
              aria-label="关闭南大复试模拟考官舱"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[9px] bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[11.5px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] transition qh-focus-ring"
            >
              <kbd className="font-mono-num text-[10px] font-semibold">ESC</kbd>
              <X size={14} weight="bold" />
            </button>
          </div>
        </header>

        {/* Main Body */}
        {mainTab === 'history' ? (
          /* Collapsible History Review Tab */
          <div
            data-testid="interview-history-panel"
            className="flex-1 min-h-0 overflow-y-auto bg-[var(--qh-canvas)] p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-semibold text-[var(--qh-ink)]">
                  历史复试复盘档案
                </h3>
                <p className="text-[12px] text-[var(--qh-ink-secondary)] mt-0.5">
                  已归档的南大生物学复试模拟记录均保存在本地状态库，点击条目可展开三轴评分、逐句润色建议与完整问答实录。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMainTab('cabin')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12px] font-semibold transition active:scale-[0.98] qh-focus-ring"
              >
                <MicrophoneStage size={14} weight="duotone" />
                <span>返回模拟考场</span>
              </button>
            </div>

            {interviewRecords.length === 0 ? (
              <div className="rounded-[14px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface)] p-10 text-center space-y-3">
                <div className="w-11 h-11 rounded-[12px] bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[var(--qh-ink-muted)] flex items-center justify-center mx-auto">
                  <ClockCounterClockwise size={22} weight="duotone" />
                </div>
                <div className="text-[14px] font-semibold text-[var(--qh-ink)]">
                  暂无归档的南大复试记录
                </div>
                <p className="text-[12px] text-[var(--qh-ink-secondary)] max-w-md mx-auto leading-relaxed">
                  完成至少 1 轮复试问答并点击「结束面试并生成南大复试评分单」后，可一键归档到这里随时复盘润色。
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {interviewRecords.map((record) => {
                  const isExpanded = expandedHistoryId === record.id;
                  const recGradeMeta = getGradeBadgeStyle(record.scorecard.grade);
                  const candCount = record.turns.filter(
                    (t) => t.role === 'candidate'
                  ).length;

                  return (
                    <article
                      key={record.id}
                      data-testid="interview-history-record-card"
                      className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] overflow-hidden"
                    >
                      <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span
                            className={`font-mono-num w-11 h-11 rounded-[11px] border flex items-center justify-center text-[16px] font-bold shrink-0 ${recGradeMeta.badgeClass}`}
                          >
                            {record.scorecard.grade}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-[13.5px] font-semibold text-[var(--qh-ink)] truncate">
                                {record.trackTitle}
                              </h4>
                              <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[var(--qh-ink)]">
                                总分 {record.scorecard.overallScore}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11.5px] text-[var(--qh-ink-secondary)]">
                              <span className="font-mono-num">
                                {formatCompactDateTime(record.createdAt)}
                              </span>
                              <span className="font-mono-num">
                                共 {candCount} 轮作答
                              </span>
                              <span className="font-mono-num">
                                流利 {record.scorecard.fluencyScore} · 深度{' '}
                                {record.scorecard.depthScore} · 逻辑{' '}
                                {record.scorecard.logicScore}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedHistoryId(isExpanded ? null : record.id)
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] hover:bg-[var(--qh-surface-subtle)] text-[11.5px] font-semibold text-[var(--qh-ink)] transition"
                          >
                            <span>{isExpanded ? '收起详情' : '展开复盘'}</span>
                            {isExpanded ? (
                              <CaretUp size={13} weight="bold" />
                            ) : (
                              <CaretDown size={13} weight="bold" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteInterviewRecord(record.id);
                              if (expandedHistoryId === record.id) {
                                setExpandedHistoryId(null);
                              }
                            }}
                            title="删除这条复试归档"
                            aria-label="删除这条复试归档"
                            className="w-8 h-8 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] hover:bg-[var(--qh-danger-bg)] hover:border-[var(--qh-danger-border)] text-[var(--qh-ink-muted)] hover:text-[var(--qh-danger)] flex items-center justify-center transition"
                          >
                            <Trash size={14} weight="regular" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[var(--qh-border)] bg-[var(--qh-canvas)] p-4 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[12.5px] leading-relaxed text-[var(--qh-ink)] flex-1">
                              <MathText text={record.scorecard.summary} />
                            </p>
                            {renderAttributionPill(record.scorecard.attribution)}
                          </div>

                          {/* Polish Tips */}
                          {record.scorecard.polishTips.length > 0 && (
                            <div className="space-y-2">
                              <div className="text-[12px] font-semibold text-[var(--qh-ink)]">
                                逐句润色建议
                              </div>
                              <div className="space-y-2">
                                {record.scorecard.polishTips.map((tip, idx) => (
                                  <div
                                    key={`${record.id}-tip-${idx}`}
                                    className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 space-y-1.5 text-[12px]"
                                  >
                                    <div className="text-[var(--qh-ink-secondary)]">
                                      <span className="font-semibold text-[var(--qh-ink)]">
                                        原句：
                                      </span>
                                      <MathText text={tip.original} />
                                    </div>
                                    <div className="text-[var(--qh-accent-ink)] font-medium">
                                      <span className="font-semibold">润色升级：</span>
                                      <MathText text={tip.improved} />
                                    </div>
                                    <div className="text-[11.5px] text-[var(--qh-ink-muted)]">
                                      评分理由：
                                      <MathText text={tip.reason} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Transcript */}
                          <div className="space-y-2">
                            <div className="text-[12px] font-semibold text-[var(--qh-ink)]">
                              完整对话实录（{record.turns.length} 条）
                            </div>
                            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                              {record.turns.map((turn) => (
                                <div
                                  key={turn.id}
                                  className={`rounded-[10px] border px-3 py-2 text-[12px] leading-relaxed ${
                                    turn.role === 'candidate'
                                      ? 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)] text-[var(--qh-ink)]'
                                      : 'bg-[var(--qh-surface)] border-[var(--qh-border)] text-[var(--qh-ink-secondary)]'
                                  }`}
                                >
                                  <span className="font-semibold text-[var(--qh-ink)] mr-2">
                                    {turn.role === 'professor' ? '南大考官' : '考生作答'}：
                                  </span>
                                  <MathText text={turn.content} />
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Main Two-Column Cabin: Left Track & Script Rail + Right Dialogue/Scorecard Stage */
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Left Track & Script Briefing Rail */}
            <aside className="w-full lg:w-[344px] shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--qh-border)] bg-[var(--qh-canvas)] flex flex-col max-h-[30vh] sm:max-h-[34vh] lg:max-h-none overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {/* 3 NJU Track Cards */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-wider uppercase text-[var(--qh-ink-muted)]">
                    选择南大复试剧本（3 套）
                  </span>
                  <button
                    type="button"
                    onClick={() => resetTrackSession(selectedTrackId)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] transition"
                    title="重置当前剧本对话并重新计时"
                  >
                    <ArrowCounterClockwise size={12} weight="bold" />
                    <span>重新开场</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {INTERVIEW_SCRIPT_TRACKS.map((track) => {
                    const isSelected = track.id === selectedTrackId;
                    const TrackIcon =
                      track.id === 'en_intro'
                        ? Translate
                        : track.id === 'nature_abstract'
                          ? Article
                          : Scales;

                    return (
                      <button
                        key={track.id}
                        type="button"
                        data-testid={`interview-track-${track.id}`}
                        onClick={() => {
                          if (track.id !== selectedTrackId) {
                            resetTrackSession(track.id);
                          }
                        }}
                        className={`w-full text-left rounded-[11px] border px-3 py-2.5 transition qh-focus-ring ${
                          isSelected
                            ? 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)]'
                            : 'bg-[var(--qh-surface)] border-[var(--qh-border)] hover:border-[var(--qh-border-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <TrackIcon
                              size={15}
                              weight="duotone"
                              className={
                                isSelected
                                  ? 'text-[var(--qh-accent)] shrink-0'
                                  : 'text-[var(--qh-ink-secondary)] shrink-0'
                              }
                            />
                            <span
                              className={`text-[12.5px] font-semibold truncate ${
                                isSelected
                                  ? 'text-[var(--qh-accent-ink)]'
                                  : 'text-[var(--qh-ink)]'
                              }`}
                            >
                              {track.shortTitle}
                            </span>
                          </span>
                          <span className="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)] whitespace-nowrap shrink-0">
                            {track.badgeLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-[var(--qh-ink-secondary)] line-clamp-2">
                          {track.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Nature / Cell Selectable Abstract Card */}
              {selectedTrackId === 'nature_abstract' ? (
                <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--qh-ink)]">
                      <Flask
                        size={14}
                        weight="duotone"
                        className="text-[var(--qh-accent)]"
                      />
                      <span>顶刊摘要抽题（3 篇）</span>
                    </span>
                    <button
                      type="button"
                      data-testid="interview-read-abstract-btn"
                      onClick={() =>
                        speakText(
                          `abstract-${activeAbstract.id}`,
                          activeAbstract.englishText,
                          'en-US'
                        )
                      }
                      disabled={!ttsSupported}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border text-[11px] font-semibold whitespace-nowrap transition qh-focus-ring ${
                        speakingKey === `abstract-${activeAbstract.id}`
                          ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                          : 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)] hover:brightness-[0.97]'
                      } disabled:opacity-50`}
                    >
                      {speakingKey === `abstract-${activeAbstract.id}` ? (
                        <>
                          <Stop size={11} weight="fill" />
                          <span>停止朗读</span>
                        </>
                      ) : (
                        <>
                          <Play size={11} weight="fill" />
                          <span>朗读摘要</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* 3 Abstract Selector Pills */}
                  <div className="grid grid-cols-1 gap-1.5">
                    {NATURE_CELL_ABSTRACT_SAMPLES.map((sample, idx) => {
                      const active = sample.id === activeAbstract.id;
                      return (
                        <button
                          key={sample.id}
                          type="button"
                          data-testid={`interview-abstract-${sample.id}`}
                          onClick={() => {
                            if (sample.id !== activeAbstract.id) {
                              resetTrackSession('nature_abstract', sample.id);
                            }
                          }}
                          className={`text-left px-2.5 py-1.5 rounded-[8px] border text-[11.5px] transition ${
                            active
                              ? 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)] font-semibold'
                              : 'bg-[var(--qh-canvas)] border-[var(--qh-border)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                          }`}
                        >
                          <span className="font-mono-num mr-1.5 opacity-75">
                            0{idx + 1}
                          </span>
                          <span>{sample.tagLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Verbatim English Paragraph */}
                  <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-3 space-y-1.5">
                    <div className="text-[12px] font-semibold text-[var(--qh-ink)] leading-snug">
                      {activeAbstract.title}
                    </div>
                    <div className="text-[11px] text-[var(--qh-accent-ink)] font-medium">
                      {activeAbstract.subtitleZh}
                    </div>
                    <p
                      lang="en"
                      className="text-[11.5px] leading-[1.68] text-[var(--qh-ink)] pt-1 select-text"
                    >
                      {activeAbstract.englishText}
                    </p>
                  </div>

                  {/* Key Academic Terms */}
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setShowTermsPanel((prev) => !prev)}
                      className="w-full flex items-center justify-between text-[11.5px] font-semibold text-[var(--qh-ink)]"
                    >
                      <span>核心学术术语表（{activeAbstract.keyTerms.length}）</span>
                      {showTermsPanel ? (
                        <CaretUp size={13} weight="bold" />
                      ) : (
                        <CaretDown size={13} weight="bold" />
                      )}
                    </button>
                    {showTermsPanel && (
                      <div className="space-y-1.5">
                        {activeAbstract.keyTerms.map((item) => (
                          <div
                            key={item.term}
                            className="rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2.5 py-2 space-y-0.5"
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-1">
                              <span className="text-[11.5px] font-semibold text-[var(--qh-ink)]">
                                {item.term}
                              </span>
                              <span className="text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                                {item.zh}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-[var(--qh-ink-secondary)] leading-snug">
                              <MathText text={item.note} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Opening Cues & Panel Probes for en_intro & agronomy_pressure */
                <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5 space-y-3">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--qh-ink)]">
                    <ListChecks
                      size={14}
                      weight="duotone"
                      className="text-[var(--qh-accent)]"
                    />
                    <span>南大复试破题要点</span>
                  </div>
                  <div className="space-y-2">
                    {activeTrack.openingCues.map((cue) => (
                      <div
                        key={cue.label}
                        className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2.5 py-2"
                      >
                        <div className="text-[11.5px] font-semibold text-[var(--qh-accent-ink)]">
                          {cue.label}
                        </div>
                        <p className="text-[11px] leading-relaxed text-[var(--qh-ink-secondary)] mt-0.5">
                          {cue.detail}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Collapsible High-Frequency Probes */}
                  <div className="pt-1 border-t border-[var(--qh-border)]">
                    <button
                      type="button"
                      onClick={() => setShowProbesPanel((prev) => !prev)}
                      className="w-full flex items-center justify-between text-[11.5px] font-semibold text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
                    >
                      <span>高频追问题纲（{activeTrack.followUpPool.length} 题）</span>
                      {showProbesPanel ? (
                        <CaretUp size={13} weight="bold" />
                      ) : (
                        <CaretDown size={13} weight="bold" />
                      )}
                    </button>
                    {showProbesPanel && (
                      <ol className="mt-2 space-y-1.5 list-decimal list-inside text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                        {activeTrack.followUpPool.map((q, idx) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              )}

              </div>

              {/* Sticky Pinned End Interview & Generate Scorecard CTA in Rail */}
              <div className="shrink-0 p-3.5 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-semibold text-[var(--qh-accent-ink)]">
                    南大复试结构化评分
                  </span>
                  <span className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                    已答 {candidateRoundCount} 轮
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="interview-finish-scorecard-btn"
                  disabled={candidateRoundCount === 0 || isEvaluating}
                  onClick={handleGenerateScorecard}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[12px] font-semibold transition active:scale-[0.98] qh-focus-ring"
                >
                  <Trophy size={14} weight="duotone" />
                  <span>
                    {isEvaluating
                      ? '评委组正在生成评分单…'
                      : '结束面试并生成南大复试评分单'}
                  </span>
                </button>
                {candidateRoundCount === 0 && (
                  <p className="text-[10.5px] text-[var(--qh-ink-secondary)] leading-snug">
                    完成至少 1 轮语音或文字作答后，即可一键生成三轴量化评分与逐句润色建议。
                  </p>
                )}
              </div>
            </aside>

            {/* Right Main Stage: Dialogue OR Structured Scorecard */}
            <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--qh-surface)] overflow-hidden">
              {/* Sub-bar when scorecard already exists so user can flip freely between Scorecard and Dialogue */}
              {scorecard && (
                <div className="shrink-0 px-3.5 sm:px-5 py-2 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                  <div className="inline-flex rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-0.5">
                    <button
                      type="button"
                      onClick={() => setStageView('scorecard')}
                      className={`px-3 py-1 rounded-[7px] text-[11.5px] font-semibold transition ${
                        stageView === 'scorecard'
                          ? 'bg-[#1B7F5C] text-white'
                          : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                      }`}
                    >
                      南大复试评分单（{scorecard.grade} · {scorecard.overallScore}分）
                    </button>
                    <button
                      type="button"
                      onClick={() => setStageView('dialogue')}
                      className={`px-3 py-1 rounded-[7px] text-[11.5px] font-semibold transition ${
                        stageView === 'dialogue'
                          ? 'bg-[#1B7F5C] text-white'
                          : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                      }`}
                    >
                      查看对话实录（{turns.length}）
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => resetTrackSession(selectedTrackId)}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)]"
                  >
                    <ArrowCounterClockwise size={13} weight="bold" />
                    <span>开启新一轮模拟</span>
                  </button>
                </div>
              )}

              {stageView === 'scorecard' && scorecard && gradeMeta ? (
                /* Structured NJU Re-Exam Scorecard Report */
                <div
                  data-testid="interview-scorecard-view"
                  className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 bg-[var(--qh-canvas)] space-y-5"
                >
                  {/* Hero Grade & Executive Summary Card */}
                  <div className="rounded-[15px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0 flex-1">
                        <div
                          data-testid="interview-scorecard-grade"
                          className={`w-16 h-16 rounded-[14px] border flex flex-col items-center justify-center shrink-0 ${gradeMeta.badgeClass}`}
                        >
                          <span className="font-mono-num text-[26px] font-bold leading-none">
                            {scorecard.grade}
                          </span>
                          <span className="font-mono-num text-[10px] font-semibold mt-1">
                            {scorecard.overallScore} / 100
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[16px] font-semibold text-[var(--qh-ink)]">
                              南大生物学复试评委组综合评分单
                            </h3>
                            <span
                              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${gradeMeta.badgeClass}`}
                            >
                              {gradeMeta.label}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--qh-ink-secondary)]">
                            <span>{activeTrack.shortTitle}</span>
                            <span>·</span>
                            <span className="font-mono-num">
                              作答 {candidateRoundCount} 轮
                            </span>
                            <span>·</span>
                            <span className="font-mono-num">
                              用时 {formatTimerMMSS(elapsedSeconds)}
                            </span>
                            {renderAttributionPill(scorecard.attribution)}
                          </div>
                        </div>
                      </div>

                      {/* Archive Record Button */}
                      <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                        <button
                          type="button"
                          data-testid="interview-archive-record-btn"
                          onClick={handleArchiveRecord}
                          disabled={isArchivedCurrent}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                            isArchivedCurrent
                              ? 'bg-[var(--qh-accent-tint)] border border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)] cursor-default'
                              : 'bg-[#1B7F5C] hover:bg-[#15694B] text-white'
                          }`}
                        >
                          {isArchivedCurrent ? (
                            <>
                              <CheckCircle size={15} weight="fill" />
                              <span>已归档至历史复盘</span>
                            </>
                          ) : (
                            <>
                              <FloppyDisk size={15} weight="duotone" />
                              <span>归档本次复试记录</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-4 py-3 text-[12.5px] leading-[1.7] text-[var(--qh-ink)]">
                      <MathText text={scorecard.summary} />
                    </div>
                  </div>

                  {/* 3-Axis Quantitative Score Gauges */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <ScoreGaugeCard
                      label="表达流利度"
                      subtitle="中英学术口语节奏、术语精准度与句式自然度"
                      score={scorecard.fluencyScore}
                      testId="interview-gauge-fluency"
                    />
                    <ScoreGaugeCard
                      label="专业深度"
                      subtitle="分子/生化机理掌握、湿实验技术细节与对照设计"
                      score={scorecard.depthScore}
                      testId="interview-gauge-depth"
                    />
                    <ScoreGaugeCard
                      label="逻辑自洽度"
                      subtitle="跨考动机说服力、压力追问承接与科学排错闭环"
                      score={scorecard.logicScore}
                      testId="interview-gauge-logic"
                    />
                  </div>

                  {/* Strengths & Weaknesses Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="rounded-[13px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--qh-accent-ink)]">
                        <CheckCircle
                          size={16}
                          weight="duotone"
                          className="text-[var(--qh-accent)]"
                        />
                        <span>复试亮点（Strengths）</span>
                      </div>
                      <ul className="space-y-2 text-[12px] leading-relaxed text-[var(--qh-ink)]">
                        {scorecard.strengths.map((item, idx) => (
                          <li key={`str-${idx}`} className="flex items-start gap-2">
                            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--qh-accent)] shrink-0" />
                            <span>
                              <MathText text={item} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-[13px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--qh-warn)]">
                        <WarningCircle size={16} weight="duotone" />
                        <span>扣分隐患与补齐重点（Weaknesses）</span>
                      </div>
                      <ul className="space-y-2 text-[12px] leading-relaxed text-[var(--qh-ink)]">
                        {scorecard.weaknesses.map((item, idx) => (
                          <li key={`weak-${idx}`} className="flex items-start gap-2">
                            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--qh-warn)] shrink-0" />
                            <span>
                              <MathText text={item} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Sentence-by-Sentence Polish Suggestions */}
                  <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Quotes
                          size={16}
                          weight="duotone"
                          className="text-[var(--qh-accent)]"
                        />
                        <h4 className="text-[13.5px] font-semibold text-[var(--qh-ink)]">
                          逐句润色建议（原句 → 润色升级 → 评分理由）
                        </h4>
                      </div>
                      <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                        {scorecard.polishTips.length} 条改写
                      </span>
                    </div>

                    <div className="space-y-3">
                      {scorecard.polishTips.map((tip, idx) => (
                        <div
                          key={`polish-${idx}`}
                          data-testid="interview-polish-tip-card"
                          className="rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono-num text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)]">
                              润色 #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyTip(tip.improved, idx)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)] text-[11px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] transition"
                            >
                              {copiedTipIndex === idx ? (
                                <>
                                  <Check size={12} weight="bold" />
                                  <span>已复制润色句</span>
                                </>
                              ) : (
                                <>
                                  <Copy size={12} weight="regular" />
                                  <span>复制升级表达</span>
                                </>
                              )}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 text-[12px]">
                            <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5">
                              <div className="text-[10.5px] font-semibold text-[var(--qh-ink-muted)] mb-1">
                                原句表达
                              </div>
                              <div className="text-[var(--qh-ink-secondary)] leading-relaxed">
                                <MathText text={tip.original} />
                              </div>
                            </div>

                            <div className="rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-2.5">
                              <div className="text-[10.5px] font-semibold text-[var(--qh-accent-ink)] mb-1">
                                润色升级（南大复试推荐表述）
                              </div>
                              <div className="text-[var(--qh-ink)] font-medium leading-relaxed">
                                <MathText text={tip.improved} />
                              </div>
                            </div>
                          </div>

                          <div className="text-[11.5px] text-[var(--qh-ink-secondary)] leading-relaxed pt-0.5">
                            <span className="font-semibold text-[var(--qh-ink)]">
                              评分理由：
                            </span>
                            <MathText text={tip.reason} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* Active Streaming Dialogue View */
                <>
                  {/* Scrollable Dialogue Transcript */}
                  <div
                    data-testid="interview-dialogue-feed"
                    className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4 bg-[var(--qh-canvas)]"
                  >
                    {turns.map((turn, idx) => {
                      const isProfessor = turn.role === 'professor';
                      const isThisStreaming =
                        isStreaming && streamingTurnId === turn.id;
                      const isThisSpeaking = speakingKey === turn.id;
                      const candidateIdx = isProfessor
                        ? 0
                        : turns
                            .slice(0, idx + 1)
                            .filter((t) => t.role === 'candidate').length;

                      return (
                        <div
                          key={turn.id}
                          className={`flex ${
                            isProfessor ? 'justify-start' : 'justify-end'
                          }`}
                        >
                          <div
                            className={`max-w-[88%] rounded-[14px] border px-4 py-3 space-y-2 ${
                              isProfessor
                                ? 'bg-[var(--qh-surface)] border-[var(--qh-border)]'
                                : 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)]'
                            }`}
                          >
                            {/* Turn Meta Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex items-center gap-2 min-w-0">
                                {isProfessor ? (
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--qh-ink)]">
                                    <ChalkboardTeacher
                                      size={14}
                                      weight="duotone"
                                      className="text-[var(--qh-accent)] shrink-0"
                                    />
                                    <span>南大生科院考官</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--qh-accent-ink)]">
                                    <Microphone
                                      size={13}
                                      weight="duotone"
                                      className="shrink-0"
                                    />
                                    <span>
                                      考生作答 · 第{' '}
                                      <span className="font-mono-num">
                                        {candidateIdx}
                                      </span>{' '}
                                      轮
                                    </span>
                                  </span>
                                )}
                                {turn.attribution &&
                                  renderAttributionPill(turn.attribution)}
                              </div>

                              {/* Per-Message TTS Replay Button on Professor Turns */}
                              {isProfessor && !isThisStreaming && turn.content.trim() && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    speakText(
                                      turn.id,
                                      turn.content,
                                      activeTrack.ttsLang
                                    )
                                  }
                                  disabled={!ttsSupported}
                                  title={
                                    isThisSpeaking
                                      ? '停止朗读此条提问'
                                      : '重新朗读考官这条提问'
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] border text-[10.5px] font-medium transition qh-focus-ring ${
                                    isThisSpeaking
                                      ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                                      : 'bg-[var(--qh-canvas)] border-[var(--qh-border)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)]'
                                  } disabled:opacity-40`}
                                >
                                  {isThisSpeaking ? (
                                    <>
                                      <Stop size={10} weight="fill" />
                                      <span>停止</span>
                                    </>
                                  ) : (
                                    <>
                                      <SpeakerHigh size={11} weight="duotone" />
                                      <span>朗读</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>

                            {/* Turn Content */}
                            <div className="text-[13px] leading-[1.72] text-[var(--qh-ink)] whitespace-pre-wrap break-words">
                              {turn.content ? (
                                <MathText text={turn.content} />
                              ) : isThisStreaming ? (
                                <span className="inline-flex items-center gap-2 text-[var(--qh-ink-muted)] text-[12px]">
                                  <span className="w-2 h-2 rounded-full bg-[var(--qh-accent)] qh-pulse-dot" />
                                  <span>南大复试考官正在听取并组织下一轮追问…</span>
                                </span>
                              ) : null}
                              {isThisStreaming && turn.content && (
                                <span
                                  className="inline-block w-1.5 h-3.5 ml-1 align-middle bg-[var(--qh-accent)] qh-pulse-dot rounded-[1px]"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Quick Starter Suggestions + Dual-Mode Voice/Text Composer */}
                  <div className="shrink-0 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3.5 sm:px-5 py-2.5 sm:py-3.5 space-y-2 sm:space-y-2.5">
                    {/* Quick Starter Chips (always crisp, zero clutter) */}
                    {activeTrack.quickStarters.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--qh-ink-muted)] mr-0.5">
                          <Lightning
                            size={12}
                            weight="duotone"
                            className="text-[var(--qh-accent)]"
                          />
                          <span>参考答题脚手架：</span>
                        </span>
                        {activeTrack.quickStarters.map((starter) => (
                          <button
                            key={starter.label}
                            type="button"
                            disabled={isStreaming || isEvaluating}
                            onClick={() => {
                              setDraftInput(starter.text);
                              textareaRef.current?.focus();
                            }}
                            className="px-2.5 py-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] hover:bg-[var(--qh-accent-tint)] hover:border-[var(--qh-accent-border)] text-[11px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] transition disabled:opacity-50"
                          >
                            填入「{starter.label}」
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Graceful STT Status / Live Recording Banner */}
                    {isRecording && (
                      <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[11.5px] text-[var(--qh-accent-ink)]">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-[var(--qh-accent)] qh-pulse-dot shrink-0" />
                          <Waveform size={14} weight="duotone" className="shrink-0" />
                          <span className="font-semibold shrink-0">
                            语音识别中（{sttLang === 'en-US' ? 'English' : '中文'}）
                          </span>
                          {interimTranscript && (
                            <span className="truncate text-[var(--qh-ink-secondary)]">
                              {interimTranscript}
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={stopStt}
                          className="shrink-0 text-[11px] font-semibold underline underline-offset-2"
                        >
                          停止收音
                        </button>
                      </div>
                    )}

                    {!isRecording && (sttNotice || !sttSupported) && (
                      <div
                        data-testid="interview-stt-fallback-notice"
                        className="flex items-center gap-2 px-3 py-1.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[11px] text-[var(--qh-ink-secondary)]"
                      >
                        <Info
                          size={14}
                          weight="duotone"
                          className="text-[var(--qh-accent)] shrink-0"
                        />
                        <span>
                          {sttNotice ||
                            '当前浏览器/无头环境未检测到 SpeechRecognition 语音识别，已平滑切换为键盘输入作答（考官朗读与结构化评分完全正常）。'}
                        </span>
                      </div>
                    )}

                    {/* Input Textarea */}
                    <div className="relative">
                      <textarea
                        ref={textareaRef}
                        value={draftInput}
                        onChange={(e) => setDraftInput(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                            e.preventDefault();
                            void handleSendAnswer();
                          }
                        }}
                        rows={3}
                        disabled={isEvaluating}
                        data-testid="interview-answer-input"
                        placeholder={
                          activeTrack.language === 'en-US'
                            ? '点击「语音作答」口述英文自我介绍/科研回答，或直接在此输入英文作答（Ctrl/⌘ + Enter 发送）…'
                            : '点击「语音作答」直接口播演练，或在此输入你的口译/压力面回答（Ctrl/⌘ + Enter 发送）…'
                        }
                        className="w-full rounded-[11px] border border-[var(--qh-border)] focus:border-[var(--qh-accent)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] resize-none outline-none transition"
                      />
                    </div>

                    {/* Composer Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Voice STT Trigger */}
                        <button
                          type="button"
                          data-testid="interview-mic-btn"
                          disabled={isStreaming || isEvaluating}
                          onClick={handleToggleVoiceInput}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] border text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                            isRecording
                              ? 'bg-[var(--qh-danger-bg)] border-[var(--qh-danger-border)] text-[var(--qh-danger)]'
                              : sttSupported
                                ? 'bg-[var(--qh-surface)] hover:bg-[var(--qh-accent-tint)] border-[var(--qh-border)] hover:border-[var(--qh-accent-border)] text-[var(--qh-ink)] hover:text-[var(--qh-accent-ink)]'
                                : 'bg-[var(--qh-surface-subtle)] border-[var(--qh-border)] text-[var(--qh-ink-muted)]'
                          } disabled:opacity-50`}
                        >
                          {isRecording ? (
                            <>
                              <span className="w-2 h-2 rounded-full bg-[var(--qh-danger)] qh-pulse-dot" />
                              <MicrophoneSlash size={14} weight="bold" />
                              <span>停止语音识别</span>
                            </>
                          ) : (
                            <>
                              <Microphone
                                size={14}
                                weight="duotone"
                                className={
                                  sttSupported ? 'text-[var(--qh-accent)]' : ''
                                }
                              />
                              <span>{sttSupported ? '语音作答' : '语音不可用（键盘模式）'}</span>
                            </>
                          )}
                        </button>

                        {/* STT Recognition Language Switch */}
                        <div
                          className="inline-flex rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-0.5 text-[11px]"
                          aria-label="语音识别语种切换"
                        >
                          <button
                            type="button"
                            disabled={isRecording}
                            onClick={() => setSttLang('en-US')}
                            className={`px-2 py-0.5 rounded-[6px] font-mono-num font-semibold transition ${
                              sttLang === 'en-US'
                                ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                : 'text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)]'
                            }`}
                          >
                            EN
                          </button>
                          <button
                            type="button"
                            disabled={isRecording}
                            onClick={() => setSttLang('zh-CN')}
                            className={`px-2 py-0.5 rounded-[6px] font-semibold transition ${
                              sttLang === 'zh-CN'
                                ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                : 'text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)]'
                            }`}
                          >
                            中文
                          </button>
                        </div>

                        <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)] hidden sm:inline">
                          {draftInput.trim().length} 字
                        </span>
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        {isStreaming ? (
                          <button
                            type="button"
                            data-testid="interview-stop-stream-btn"
                            onClick={() => abortControllerRef.current?.abort()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)] text-[12px] font-semibold transition active:scale-[0.98] qh-focus-ring"
                          >
                            <StopCircle size={15} weight="duotone" />
                            <span>停止生成</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid="interview-send-btn"
                            disabled={!draftInput.trim() || isEvaluating}
                            onClick={() => void handleSendAnswer()}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-45 disabled:cursor-not-allowed text-white text-[12px] font-semibold transition active:scale-[0.98] qh-focus-ring"
                          >
                            <PaperPlaneTilt size={14} weight="duotone" />
                            <span>提交作答 · 听考官追问</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
