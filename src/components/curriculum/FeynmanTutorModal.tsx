import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  BookOpen,
  Brain,
  Cards,
  CaretDown,
  CaretUp,
  ChatCircleDots,
  CheckCircle,
  Cpu,
  Database,
  Eye,
  EyeSlash,
  FileMagnifyingGlass,
  GraduationCap,
  Lightbulb,
  Lightning,
  NotePencil,
  PaperPlaneTilt,
  ShieldCheck,
  Sparkle,
  StopCircle,
  Trophy,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { isAbortError, truncateLatexSafe } from '../../services/aiAgent';
import { formatRagContextForPrompt } from '../../services/localRag';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  AiRuntimeAttribution,
  FeynmanFollowUpResult,
  FeynmanTurn,
  KnowledgeNode,
  RagSearchHit,
} from '../../types';
import { MathText } from '../common/MathText';

export interface FeynmanTutorModalProps {
  node: KnowledgeNode | null;
  courseName?: string;
  onClose: () => void;
}

type DialogueInputMode = 'evaluate' | 'followup';

interface RichFeynmanMessage {
  id: string;
  role: 'student' | 'teacher';
  kind: 'evaluation' | 'followup';
  turnNumber: number;
  content: string;
  timestamp: string;
  promptRef?: string;
  result?: FeynmanFollowUpResult;
  attribution?: AiRuntimeAttribution;
  ragHits?: RagSearchHit[];
  isStreaming?: boolean;
  stoppedByUser?: boolean;
}

const QUICK_FOLLOWUP_CHIPS = [
  '换个直观例子',
  '这步为什么不能用洛必达/换个思路？',
  '考场最容易踩什么坑？',
  '出一道同类陷阱变式',
] as const;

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
  return '内置离线引擎';
}

function renderFeynmanAttributionPill(attr?: AiRuntimeAttribution) {
  if (!attr) return null;
  const latency = formatAttributionLatency(attr.latencyMs);
  if (attr.isLiveExternal) {
    return (
      <span
        data-ai-attribution="live"
        className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B] whitespace-nowrap"
        title={`实时调用外部 AI：${attr.model}${latency}`}
      >
        <Sparkle size={11} weight="fill" className="shrink-0" />
        <span className="truncate max-w-[240px]">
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
        className="inline-flex items-center gap-1 rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B4690E] whitespace-nowrap"
        title={`已回退内置离线引擎（原因：${reason}）`}
      >
        <WarningCircle size={11} weight="fill" className="shrink-0" />
        <span className="truncate max-w-[280px]">
          内置离线引擎（原因：{shortReason}）
        </span>
      </span>
    );
  }

  return (
    <span
      data-ai-attribution="builtin"
      className="inline-flex items-center gap-1 rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E] whitespace-nowrap"
      title="当前由青禾内置离线苏格拉底导师驱动"
    >
      <Cpu size={11} weight="duotone" className="shrink-0" />
      <span>内置离线引擎{latency}</span>
    </span>
  );
}

function getScoreBadgeMeta(score: number): {
  label: string;
  classes: string;
  barColor: string;
} {
  if (score >= 85) {
    return {
      label: '透彻掌握',
      classes: 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]',
      barColor: 'bg-[#1B7F5C]',
    };
  }
  if (score >= 65) {
    return {
      label: '思路成型',
      classes: 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]',
      barColor: 'bg-[#B4690E]',
    };
  }
  return {
    label: '待补核心',
    classes: 'border-[#F3BEBE] bg-[#FCECEC] text-[#C43131]',
    barColor: 'bg-[#C43131]',
  };
}

function formatCompactTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

/**
 * Extracts raw LaTeX (without outer $ / $$ delimiters, strictly honoring KaTeX Rule B)
 * from an AI reply or node formula list for clean FSRS flashcard creation.
 */
function extractFirstRawLatex(
  sourceText: string,
  fallbackFormulas?: string[]
): string | undefined {
  const scan = (src: string): string | undefined => {
    const blockMatch = src.match(/\$\$([^$]+?)\$\$/);
    if (blockMatch && blockMatch[1]?.trim()) {
      return blockMatch[1].trim();
    }
    const inlineMatch = src.match(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/);
    if (inlineMatch && inlineMatch[1]?.trim()) {
      const inner = inlineMatch[1].trim();
      // Skip plain currency-like numbers without math operators
      if (/[\\^_{}=<>+\-*/∫∑∏√∞±×÷≤≥≠≈→←↔∂∇a-zA-Z]/.test(inner)) {
        return inner;
      }
    }
    return undefined;
  };

  const fromReply = scan(sourceText);
  if (fromReply) return fromReply;

  if (Array.isArray(fallbackFormulas)) {
    for (const item of fallbackFormulas) {
      const found = scan(item);
      if (found) return found;
    }
  }
  return undefined;
}

export function FeynmanTutorModal({
  node,
  courseName,
  onClose,
}: FeynmanTutorModalProps) {
  const {
    state,
    ragStats,
    searchLocalRag,
    feynmanChat,
    feynmanFollowUpStream,
    appendNoteToNode,
    saveAiSnippetToFlashcard,
  } = useStudyStore();

  const [messages, setMessages] = useState<RichFeynmanMessage[]>([]);
  const [historyTurns, setHistoryTurns] = useState<FeynmanTurn[]>([]);
  const [evalTurnCount, setEvalTurnCount] = useState(0);
  const [studentInput, setStudentInput] = useState('');
  const [inputMode, setInputMode] = useState<DialogueInputMode>('evaluate');
  const [isSending, setIsSending] = useState(false);
  const [latestResult, setLatestResult] =
    useState<FeynmanFollowUpResult | null>(null);
  const [latestAttribution, setLatestAttribution] =
    useState<AiRuntimeAttribution | undefined>(undefined);
  const [showReferencePoints, setShowReferencePoints] = useState(true);
  const [initialMastery, setInitialMastery] = useState<number>(0);
  const [savedNoteIds, setSavedNoteIds] = useState<Record<string, boolean>>({});
  const [savedCardIds, setSavedCardIds] = useState<Record<string, boolean>>({});
  const [useLocalRag, setUseLocalRag] = useState<boolean>(
    () => ragStats.totalChunks > 0
  );
  const [expandedCitationKey, setExpandedCitationKey] = useState<string | null>(
    null
  );
  const [showMultiSolutionTips, setShowMultiSolutionTips] = useState(false);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Read live updated node from store so mastery/FSRS delta & notes update immediately
  const liveNode = useMemo(() => {
    if (!node) return null;
    return state.nodes.find((n) => n.id === node.id) ?? node;
  }, [node, state.nodes]);

  const nodeMultiSolutionQuestions = useMemo(() => {
    if (!liveNode) return [];
    return state.questions.filter(
      (q) => q.nodeId === liveNode.id && Boolean(q.multiSolution)
    );
  }, [liveNode, state.questions]);

  // Reset conversation state whenever a different node is opened, aborting any in-flight stream
  useEffect(() => {
    if (!node) return;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setMessages([]);
    setHistoryTurns([]);
    setEvalTurnCount(0);
    setStudentInput('');
    setInputMode('evaluate');
    setIsSending(false);
    setLatestResult(null);
    setLatestAttribution(undefined);
    setShowReferencePoints(true);
    setInitialMastery(node.mastery);
    setSavedNoteIds({});
    setSavedCardIds({});
    setUseLocalRag(ragStats.totalChunks > 0);
    setExpandedCitationKey(null);
    setShowMultiSolutionTips(false);
    const focusTimer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 80);
    return () => {
      clearTimeout(focusTimer);
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node?.id]);

  // Auto-scroll smoothly as messages and streamed tokens arrive
  const lastMessageLen = messages[messages.length - 1]?.content.length ?? 0;
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({
      behavior: isSending ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length, lastMessageLen, isSending, latestResult?.isComplete]);

  // Escape key cancels active stream first, or closes modal when idle
  useEffect(() => {
    if (!node) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isSending) {
          abortControllerRef.current?.abort();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [node, isSending, onClose]);

  if (!node || !liveNode) {
    return null;
  }

  const isComplete = Boolean(latestResult?.isComplete);
  const effectiveMode: DialogueInputMode = isComplete ? 'followup' : inputMode;
  const currentScore = latestResult?.understandingScore ?? null;
  const scoreMeta =
    currentScore !== null ? getScoreBadgeMeta(currentScore) : null;
  const masteryDelta = liveNode.mastery - initialMastery;

  const providerLabel = latestAttribution
    ? latestAttribution.isLiveExternal
      ? `${getAttributionEngineName(latestAttribution)}${formatAttributionLatency(latestAttribution.latencyMs)}`
      : latestAttribution.fallbackReason
        ? `内置离线引擎（原因：${latestAttribution.fallbackReason}）`
        : '内置离线引擎'
    : state.aiConfig.provider === 'gemini_api'
      ? state.aiConfig.connectionStatus === 'connected'
        ? `真实 Gemini (${state.aiConfig.lastVerifiedModel || state.aiConfig.geminiModel || 'gemini-flash-latest'}) · 已连通`
        : state.aiConfig.connectionStatus === 'error'
          ? 'Gemini 异常（将自动回退内置离线引擎）'
          : `Gemini (${state.aiConfig.geminiModel || 'gemini-flash-latest'}) · 待验证`
      : state.aiConfig.provider === 'gemini_cli'
        ? `本机 Gemini CLI (${state.aiConfig.connectionStatus === 'connected' ? '已连通' : '待验证'})`
        : state.aiConfig.provider === 'openai_compatible'
          ? `OpenAI 兼容 (${state.aiConfig.openaiModel}) · ${state.aiConfig.connectionStatus === 'connected' ? '已连通' : '待验证'}`
          : '内置离线引擎';

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
  };

  const handleRestartSession = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setMessages([]);
    setHistoryTurns([]);
    setEvalTurnCount(0);
    setStudentInput('');
    setInputMode('evaluate');
    setIsSending(false);
    setLatestResult(null);
    setLatestAttribution(undefined);
    setShowReferencePoints(true);
    setInitialMastery(liveNode.mastery);
    setSavedNoteIds({});
    setSavedCardIds({});
    setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const runSocraticFollowUp = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isSending) return;

    if (messages.length === 0) {
      setShowReferencePoints(false);
    }

    const nowIso = new Date().toISOString();
    const userMsgId = `ft-q-${Date.now().toString(36)}`;
    const assistantMsgId = `ft-a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const nextFollowUpNumber =
      messages.filter((m) => m.role === 'student' && m.kind === 'followup').length + 1;

    const userTurn: FeynmanTurn = {
      id: userMsgId,
      role: 'user',
      content: trimmed,
      timestamp: nowIso,
      createdAt: nowIso,
    };

    const priorHistory = [...historyTurns];
    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'student',
        kind: 'followup',
        turnNumber: nextFollowUpNumber,
        content: trimmed,
        timestamp: nowIso,
      },
      {
        id: assistantMsgId,
        role: 'teacher',
        kind: 'followup',
        turnNumber: nextFollowUpNumber,
        content: '',
        timestamp: nowIso,
        promptRef: trimmed,
        isStreaming: true,
      },
    ]);
    setStudentInput('');
    setIsSending(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let streamedAccumulated = '';

    const matchedRagHits: RagSearchHit[] =
      useLocalRag && ragStats.totalChunks > 0
        ? (() => {
            const primary = searchLocalRag(`${liveNode.title} ${trimmed}`, 3);
            if (primary.length > 0) return primary;
            return searchLocalRag(liveNode.title, 3);
          })()
        : [];
    const ragContext =
      matchedRagHits.length > 0
        ? formatRagContextForPrompt(matchedRagHits, 1800)
        : undefined;

    try {
      const { reply, attribution } = await feynmanFollowUpStream(
        liveNode.id,
        priorHistory,
        trimmed,
        {
          signal: controller.signal,
          onChunk: (_delta, accumulated) => {
            streamedAccumulated = accumulated;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: accumulated } : m
              )
            );
          },
        },
        ragContext ? { ragContext } : undefined
      );

      const doneIso = new Date().toISOString();
      const finalReply = reply || streamedAccumulated;
      const assistantTurn: FeynmanTurn = {
        id: assistantMsgId,
        role: 'assistant',
        content: finalReply,
        timestamp: doneIso,
        createdAt: doneIso,
        attribution,
      };

      setHistoryTurns((prev) => [...prev, userTurn, assistantTurn]);
      setLatestAttribution(attribution);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: finalReply,
                timestamp: doneIso,
                attribution,
                ragHits: matchedRagHits.length > 0 ? matchedRagHits : undefined,
                isStreaming: false,
              }
            : m
        )
      );
    } catch (err) {
      const doneIso = new Date().toISOString();
      if (isAbortError(err) && controller.signal.aborted) {
        const partial =
          streamedAccumulated.trim() || '已停止本次生成，你可以随时补充问题或继续追问。';
        const stoppedAttr: AiRuntimeAttribution = {
          engine: state.aiConfig.provider === 'builtin' ? 'builtin' : state.aiConfig.provider,
          model:
            state.aiConfig.provider === 'gemini_api'
              ? state.aiConfig.geminiModel
              : state.aiConfig.provider === 'openai_compatible'
                ? state.aiConfig.openaiModel
                : state.aiConfig.provider === 'gemini_cli'
                  ? state.aiConfig.geminiCliCommand
                  : '青禾内置 28 考研引擎',
          isLiveExternal: state.aiConfig.provider !== 'builtin',
          timestamp: doneIso,
        };
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: partial,
                  timestamp: doneIso,
                  attribution: stoppedAttr,
                  isStreaming: false,
                  stoppedByUser: true,
                }
              : m
          )
        );
        if (streamedAccumulated.trim()) {
          setHistoryTurns((prev) => [
            ...prev,
            userTurn,
            {
              id: assistantMsgId,
              role: 'assistant',
              content: streamedAccumulated.trim(),
              timestamp: doneIso,
              createdAt: doneIso,
              attribution: stoppedAttr,
            },
          ]);
        }
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content:
                    streamedAccumulated.trim() ||
                    '导师流式连线稍有波动，请稍后重试，或在设置中检查 AI 引擎配置。',
                  timestamp: doneIso,
                  isStreaming: false,
                }
              : m
          )
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsSending(false);
    }
  };

  const runFeynmanEvaluation = async (explanationText: string) => {
    const trimmed = explanationText.trim();
    if (!trimmed || isSending || isComplete) return;

    const nextTurnNum = evalTurnCount + 1;
    if (nextTurnNum === 1) {
      setShowReferencePoints(false);
    }

    const nowIso = new Date().toISOString();
    const studentMsgId = `ft-s-${Date.now().toString(36)}`;
    const teacherMsgId = `ft-t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

    const studentTurn: FeynmanTurn = {
      id: studentMsgId,
      role: 'student',
      content: trimmed,
      timestamp: nowIso,
      createdAt: nowIso,
    };

    const priorHistory = [...historyTurns];
    setMessages((prev) => [
      ...prev,
      {
        id: studentMsgId,
        role: 'student',
        kind: 'evaluation',
        turnNumber: nextTurnNum,
        content: trimmed,
        timestamp: nowIso,
      },
      {
        id: teacherMsgId,
        role: 'teacher',
        kind: 'evaluation',
        turnNumber: nextTurnNum,
        content: '',
        timestamp: nowIso,
        promptRef: trimmed,
        isStreaming: true,
      },
    ]);
    setStudentInput('');
    setIsSending(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let streamedAccumulated = '';

    const matchedRagHits: RagSearchHit[] =
      useLocalRag && ragStats.totalChunks > 0
        ? (() => {
            const primary = searchLocalRag(`${liveNode.title} ${trimmed}`, 3);
            if (primary.length > 0) return primary;
            return searchLocalRag(liveNode.title, 3);
          })()
        : [];
    const ragContext =
      matchedRagHits.length > 0
        ? formatRagContextForPrompt(matchedRagHits, 1800)
        : undefined;

    try {
      const result = await feynmanChat(
        liveNode.id,
        priorHistory,
        trimmed,
        {
          signal: controller.signal,
          onChunk: (_delta, accumulated) => {
            streamedAccumulated = accumulated;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === teacherMsgId ? { ...m, content: accumulated } : m
              )
            );
          },
        },
        ragContext ? { ragContext } : undefined
      );

      const teacherIso = new Date().toISOString();
      const teacherTurn: FeynmanTurn = {
        id: teacherMsgId,
        role: 'teacher',
        content: result.probingQuestion
          ? `${result.teacherReply}\n追问：${result.probingQuestion}`
          : result.teacherReply,
        timestamp: teacherIso,
        createdAt: teacherIso,
        scoreHint: result.understandingScore,
        attribution: result.attribution,
      };

      setEvalTurnCount(nextTurnNum);
      setHistoryTurns((prev) => [...prev, studentTurn, teacherTurn]);
      setLatestResult(result);
      if (result.attribution) {
        setLatestAttribution(result.attribution);
      }
      if (result.isComplete) {
        setInputMode('followup');
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === teacherMsgId
            ? {
                ...m,
                content: result.teacherReply,
                timestamp: teacherIso,
                result,
                attribution: result.attribution,
                ragHits: matchedRagHits.length > 0 ? matchedRagHits : undefined,
                isStreaming: false,
              }
            : m
        )
      );
    } catch (err) {
      const fallbackIso = new Date().toISOString();
      if (isAbortError(err) && controller.signal.aborted) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === teacherMsgId
              ? {
                  ...m,
                  content:
                    streamedAccumulated.trim() ||
                    '已停止本次点评生成，你可以修改讲解后重新提交或直接发起追问。',
                  timestamp: fallbackIso,
                  isStreaming: false,
                  stoppedByUser: true,
                }
              : m
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === teacherMsgId
              ? {
                  ...m,
                  content:
                    streamedAccumulated.trim() ||
                    '导师连线稍有波动，请稍后重试提交你的理解，或在设置中检查 AI 引擎配置。',
                  timestamp: fallbackIso,
                  isStreaming: false,
                }
              : m
          )
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsSending(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = studentInput.trim();
    if (!trimmed || isSending) return;

    if (effectiveMode === 'followup') {
      await runSocraticFollowUp(trimmed);
    } else {
      await runFeynmanEvaluation(trimmed);
    }
  };

  const handleQuickChipClick = (chip: string) => {
    if (isSending) return;
    void runSocraticFollowUp(chip);
  };

  const handleQuickStarter = (template: string) => {
    setStudentInput((prev) => (prev.trim() ? `${prev}\n${template}` : template));
    textareaRef.current?.focus();
  };

  const handleCaptureToNote = (msg: RichFeynmanMessage) => {
    const mainText = (msg.result?.teacherReply || msg.content).trim();
    if (!mainText) return;
    const stamp = formatCompactTimestamp(msg.timestamp);
    const header =
      msg.kind === 'followup' && msg.promptRef
        ? `[费曼追问笔记 · ${stamp}] 主题：${truncateLatexSafe(msg.promptRef, 42)}`
        : `[费曼复述提炼 · ${stamp}] 第 ${msg.turnNumber} 轮点评`;
    const parts = [header, mainText];
    if (msg.result?.masterTip) {
      parts.push(`考场锦囊：${msg.result.masterTip}`);
    }
    appendNoteToNode(liveNode.id, parts.join('\n'));
    setSavedNoteIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  const handleCaptureToFlashcard = (msg: RichFeynmanMessage) => {
    const mainText = (msg.result?.teacherReply || msg.content).trim();
    if (!mainText) return;

    const frontText =
      msg.kind === 'followup' && msg.promptRef
        ? `${liveNode.title}：${truncateLatexSafe(msg.promptRef, 46)}`
        : `${liveNode.title}（核心辨析与考场避坑）`;

    const combinedBack = msg.result?.masterTip
      ? `${truncateLatexSafe(mainText, 240)}\n考场锦囊：${msg.result.masterTip}`
      : truncateLatexSafe(mainText, 300);

    const rawLatex = extractFirstRawLatex(
      `${mainText}\n${msg.result?.masterTip || ''}`,
      liveNode.formulasOrTerms
    );

    saveAiSnippetToFlashcard({
      courseId: liveNode.courseId,
      nodeId: liveNode.id,
      front: frontText,
      back: combinedBack,
      latex: rawLatex,
    });
    setSavedCardIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#14241E]/45 p-2.5 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feynman-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSending) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[16px] border border-[#DCE5DF] bg-white shadow-2xl">
        {/* Top Header */}
        <div className="shrink-0 border-b border-[#DCE5DF] bg-[#F7F9F7] px-4 sm:px-5 py-3 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C] whitespace-nowrap">
                  <Brain size={14} weight="duotone" />
                  <span>费曼学习法 · AI 流式苏格拉底导师</span>
                </span>
                {courseName && (
                  <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#52665E] whitespace-nowrap">
                    {courseName}
                  </span>
                )}
                <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-[11px] text-[#7C8F87] whitespace-nowrap">
                  {liveNode.chapter}
                </span>
                {latestAttribution ? (
                  renderFeynmanAttributionPill(latestAttribution)
                ) : state.aiConfig.provider === 'builtin' ? (
                  <span
                    data-ai-attribution="builtin"
                    className="inline-flex items-center gap-1 rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E] whitespace-nowrap"
                  >
                    <Cpu size={11} weight="duotone" className="shrink-0" />
                    <span>内置离线引擎</span>
                  </span>
                ) : state.aiConfig.connectionStatus === 'connected' ? (
                  <span
                    data-ai-attribution="live"
                    className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B] whitespace-nowrap"
                  >
                    <Sparkle size={11} weight="fill" className="shrink-0" />
                    <span>
                      真实{' '}
                      {state.aiConfig.provider === 'gemini_api'
                        ? `Gemini (${state.aiConfig.lastVerifiedModel || state.aiConfig.geminiModel})`
                        : state.aiConfig.provider === 'gemini_cli'
                          ? 'Gemini CLI'
                          : `OpenAI (${state.aiConfig.openaiModel})`}
                    </span>
                  </span>
                ) : state.aiConfig.connectionStatus === 'error' ? (
                  <span
                    data-ai-attribution="fallback"
                    className="inline-flex items-center gap-1 rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B4690E] whitespace-nowrap"
                  >
                    <WarningCircle size={11} weight="fill" className="shrink-0" />
                    <span>外部引擎异常 · 回退内置</span>
                  </span>
                ) : (
                  <span
                    data-ai-attribution="untested"
                    className="inline-flex items-center gap-1 rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 text-[11px] font-medium text-[#B4690E] whitespace-nowrap"
                  >
                    <Cpu size={11} weight="duotone" className="shrink-0" />
                    <span>
                      {state.aiConfig.provider === 'gemini_api'
                        ? `Gemini (${state.aiConfig.geminiModel}) · 待验证`
                        : '外部引擎 · 待验证'}
                    </span>
                  </span>
                )}
              </div>

              <h2
                id="feynman-modal-title"
                className="text-lg font-semibold leading-snug text-[#14241E]"
              >
                <MathText text={liveNode.title} />
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="flex items-center gap-2 rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-1.5">
                <span className="font-mono-num text-[11px] text-[#52665E]">
                  验真{' '}
                  <strong className="text-[#14241E]">
                    {Math.min(3, Math.max(1, evalTurnCount + (isComplete ? 0 : 1)))}
                    /3
                  </strong>
                </span>
                <span className="h-3 w-px bg-[#DCE5DF]" />
                {scoreMeta && currentScore !== null ? (
                  <span
                    className={`font-mono-num rounded-full border px-2 py-0.5 text-[11px] font-semibold ${scoreMeta.classes}`}
                  >
                    理解度 {currentScore} · {scoreMeta.label}
                  </span>
                ) : (
                  <span className="font-mono-num text-[11px] text-[#7C8F87]">
                    当前掌握 {liveNode.mastery}%
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isSending) {
                    handleStopStreaming();
                  }
                  onClose();
                }}
                aria-label="关闭费曼追问弹窗"
                className="rounded-[10px] p-2 text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Understanding Progress Bar */}
          {currentScore !== null && scoreMeta && (
            <div className="mt-3 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFF4F0]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${scoreMeta.barColor}`}
                  style={{ width: `${Math.min(100, Math.max(4, currentScore))}%` }}
                />
              </div>
              <span className="font-mono-num text-[11px] font-semibold text-[#52665E]">
                {currentScore} / 100
              </span>
            </div>
          )}
        </div>

        {/* Collapsible Key Points & Formulas Reference Strip */}
        <div className="shrink-0 border-b border-[#DCE5DF] bg-white px-5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowReferencePoints((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14241E] transition hover:text-[#1B7F5C]"
            >
              <BookOpen size={14} weight="duotone" className="text-[#1B7F5C]" />
              <span>核心考点与公式参考（{liveNode.keyPoints.length} 条）</span>
              {showReferencePoints ? (
                <CaretUp size={13} className="text-[#7C8F87]" />
              ) : (
                <CaretDown size={13} className="text-[#7C8F87]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowReferencePoints((v) => !v)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E] transition hover:border-[#B9DEC9] hover:text-[#1B7F5C]"
            >
              {showReferencePoints ? (
                <>
                  <EyeSlash size={12} />
                  <span>遮挡盲讲自测</span>
                </>
              ) : (
                <>
                  <Eye size={12} />
                  <span>展开要点提示</span>
                </>
              )}
            </button>
          </div>

          {showReferencePoints && (
            <div className="mt-2.5 overflow-hidden rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7]">
              <div className="max-h-36 space-y-2.5 overflow-y-auto px-3.5 pt-3 pb-4 pr-2.5">
                <div className="text-xs leading-[1.75] text-[#52665E]">
                  <MathText text={liveNode.summary} />
                </div>
                <ul className="space-y-1.5">
                  {liveNode.keyPoints.map((kp, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs leading-[1.75] text-[#14241E]"
                    >
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1B7F5C]" />
                      <span className="min-w-0 flex-1">
                        <MathText text={kp} />
                      </span>
                    </li>
                  ))}
                </ul>
                {liveNode.formulasOrTerms &&
                  liveNode.formulasOrTerms.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {liveNode.formulasOrTerms.map((term, idx) => (
                        <span
                          key={idx}
                          className="rounded-[6px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11px] text-[#14241E]"
                        >
                          <MathText text={term} />
                        </span>
                      ))}
                    </div>
                  )}

                {nodeMultiSolutionQuestions.length > 0 && (
                  <div className="pt-1.5 border-t border-[#DCE5DF] space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowMultiSolutionTips((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#15694B] hover:underline"
                    >
                      <Lightning size={12} weight="fill" />
                      <span>
                        本考点一题多解母题锦囊（{nodeMultiSolutionQuestions.length} 题：考场巧解 / 稳妥通法 / 命题陷阱）
                      </span>
                      {showMultiSolutionTips ? <CaretUp size={12} /> : <CaretDown size={12} />}
                    </button>

                    {showMultiSolutionTips && (
                      <div className="space-y-2">
                        {nodeMultiSolutionQuestions.slice(0, 2).map((q) =>
                          q.multiSolution ? (
                            <div
                              key={q.id}
                              className="rounded-[9px] border border-[#B9DEC9] bg-white p-2.5 space-y-1.5 text-[11.5px]"
                            >
                              <div className="font-semibold text-[#14241E] line-clamp-2">
                                <MathText text={q.prompt} />
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                                <div className="rounded-[7px] border border-[#B9DEC9] bg-[#E7F4EE]/60 p-2">
                                  <div className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#15694B]">
                                    <Lightning size={11} weight="fill" />
                                    <span>考场巧解</span>
                                  </div>
                                  <div className="mt-0.5 text-[#14241E] leading-relaxed">
                                    <MathText text={q.multiSolution.fastTrick} />
                                  </div>
                                </div>
                                <div className="rounded-[7px] border border-[#DCE5DF] bg-[#F7F9F7] p-2">
                                  <div className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#14241E]">
                                    <ShieldCheck size={11} weight="duotone" className="text-[#1B7F5C]" />
                                    <span>稳妥通法</span>
                                  </div>
                                  <div className="mt-0.5 text-[#52665E] leading-relaxed">
                                    <MathText text={q.multiSolution.standardMethod} />
                                  </div>
                                </div>
                                <div className="rounded-[7px] border border-[#F2D6A2] bg-[#FEF6E7] p-2">
                                  <div className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#B4690E]">
                                    <Warning size={11} weight="fill" />
                                    <span>命题陷阱</span>
                                  </div>
                                  <div className="mt-0.5 text-[#14241E] leading-relaxed">
                                    <MathText text={q.multiSolution.examTrap} />
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : null
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Socratic Dialogue Stream */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#F7F9F7] px-4 sm:px-5 pt-4 pb-5">
          {/* Initial Socratic Tutor Welcome Card */}
          <div className="flex items-start gap-3">
            <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
              <GraduationCap size={17} weight="duotone" />
            </div>
            <div className="min-w-0 flex-1 rounded-[14px] border border-[#DCE5DF] bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1B7F5C]">
                  青禾费曼导师 · 第 1 轮开场任务
                </span>
                <span className="text-[11px] text-[#7C8F87]">
                  支持流式公式输出 · 随时追问与一键沉淀
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#14241E]">
                请假设你正在向一位跨专业备考的同学讲解{' '}
                <strong className="font-semibold text-[#1B7F5C]">
                  <MathText text={`「${liveNode.title}」`} />
                </strong>
                。试着用自己的大白话讲清，或直接点击下方快捷芯片发起多轮追问：
              </p>
              <ul className="mt-2 space-y-1 text-xs leading-relaxed text-[#52665E]">
                <li>1. 这个知识点的核心直觉 / 本质规律是什么？</li>
                <li>2. 它的关键公式、适用前提或容易混淆的边界条件有哪些？</li>
                <li>3. 在 28 考研真题里，通常会在哪个步骤设坑？</li>
              </ul>

              {messages.length === 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#DCE5DF] pt-2.5">
                  <span className="text-[11px] text-[#7C8F87]">快速起手句：</span>
                  {[
                    '核心直觉是……适用前提条件是……',
                    '在考研题中我容易卡壳的步骤是……',
                    '如果从因果/推导链条来看，第一步应先判断……',
                  ].map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => handleQuickStarter(starter)}
                      className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] text-[#52665E] transition hover:border-[#B9DEC9] hover:bg-[#E7F4EE] hover:text-[#1B7F5C]"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Conversation Messages */}
          {messages.map((msg) => {
            if (msg.role === 'student') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-[14px] border border-[#B9DEC9] bg-[#E7F4EE] px-4 py-3 text-sm leading-relaxed text-[#14241E]">
                    <div className="mb-1 flex items-center justify-between gap-3 text-[11px] text-[#1B7F5C]">
                      <span className="font-semibold">
                        {msg.kind === 'followup'
                          ? `我的苏格拉底追问 · #${msg.turnNumber}`
                          : `我的费曼讲解 · 第 ${msg.turnNumber} 轮`}
                      </span>
                    </div>
                    <div className="whitespace-pre-wrap">
                      <MathText text={msg.content} />
                    </div>
                  </div>
                </div>
              );
            }

            const res = msg.result;
            const turnBadge = res
              ? getScoreBadgeMeta(res.understandingScore)
              : null;
            const effectiveAttr = msg.attribution || res?.attribution;
            const displayBody = msg.isStreaming
              ? msg.content
              : res?.teacherReply || msg.content;
            const canCapture = !msg.isStreaming && displayBody.trim().length > 0;
            const noteSaved = Boolean(savedNoteIds[msg.id]);
            const cardSaved = Boolean(savedCardIds[msg.id]);

            return (
              <div key={msg.id} className="flex items-start gap-3">
                <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                  {msg.isStreaming ? (
                    <ArrowsClockwise size={16} className="animate-spin" />
                  ) : (
                    <Sparkle size={16} weight="duotone" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-3 rounded-[14px] border border-[#DCE5DF] bg-white p-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                        <ChatCircleDots
                          size={14}
                          weight="duotone"
                          className="text-[#1B7F5C]"
                        />
                        <span>
                          {msg.kind === 'followup'
                            ? `导师深度解答 · 追问 #${msg.turnNumber}`
                            : `导师点评 · 第 ${msg.turnNumber} 轮反馈`}
                        </span>
                      </span>
                      {msg.isStreaming ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E] whitespace-nowrap">
                          <ArrowsClockwise size={11} className="animate-spin shrink-0" />
                          <span>流式输出中</span>
                        </span>
                      ) : (
                        renderFeynmanAttributionPill(effectiveAttr)
                      )}
                      {msg.stoppedByUser && (
                        <span className="rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2 py-0.5 text-[10px] font-medium text-[#B4690E] whitespace-nowrap">
                          已手动停止
                        </span>
                      )}
                    </div>
                    {res && turnBadge && !msg.isStreaming && (
                      <span
                        className={`font-mono-num rounded-full border px-2 py-0.5 text-[11px] font-semibold shrink-0 ${turnBadge.classes}`}
                      >
                        理解度 {res.understandingScore} 分 · {turnBadge.label}
                      </span>
                    )}
                  </div>

                  {/* Live Streaming or Final KaTeX Commentary */}
                  <div className="text-sm leading-relaxed text-[#14241E]">
                    {displayBody ? (
                      <>
                        <MathText text={displayBody} />
                        {msg.isStreaming && (
                          <span
                            aria-hidden="true"
                            className="ml-1 inline-block h-3.5 w-1.5 animate-pulse rounded-[2px] bg-[#1B7F5C] align-middle"
                          />
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-[#7C8F87]">
                        青禾费曼导师正在梳理公式链路与考场边界，准备流式输出...
                      </span>
                    )}
                  </div>

                  {/* Probing Question (for evaluation turns) */}
                  {!msg.isStreaming && res && !res.isComplete && res.probingQuestion && (
                    <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/70 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1B7F5C]">
                        <Brain size={14} weight="fill" />
                        <span>苏格拉底深度追问</span>
                      </div>
                      <div className="mt-1 text-sm font-medium leading-relaxed text-[#14241E]">
                        <MathText text={res.probingQuestion} />
                      </div>
                    </div>
                  )}

                  {/* Exam Master Tip */}
                  {!msg.isStreaming && res?.masterTip && (
                    <div className="rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B4690E]">
                        <Lightbulb size={14} weight="fill" />
                        <span>考场避坑 / 踩分锦囊</span>
                      </div>
                      <div className="mt-1 text-xs leading-relaxed text-[#14241E]">
                        <MathText text={res.masterTip} />
                      </div>
                    </div>
                  )}

                  {/* Offline Local RAG Citation Pills */}
                  {!msg.isStreaming && msg.ragHits && msg.ragHits.length > 0 && (
                    <div
                      data-testid="feynman-rag-citations"
                      className="rounded-[10px] border border-[#B9DEC9] bg-[#FAFDFB] p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#15694B]">
                          <FileMagnifyingGlass size={13} weight="duotone" />
                          <span>
                            已联动本地讲义离线 RAG 引用（Top-{msg.ragHits.length} 命中片段）
                          </span>
                        </span>
                        <span className="font-mono-num text-[10.5px] text-[#7C8F87]">
                          点击标签展开原文片段
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {msg.ragHits.map((hit, hitIdx) => {
                          const citKey = `${msg.id}-${hit.chunk.id}-${hitIdx}`;
                          const isOpen = expandedCitationKey === citKey;
                          return (
                            <button
                              key={citKey}
                              type="button"
                              onClick={() =>
                                setExpandedCitationKey(isOpen ? null : citKey)
                              }
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                                isOpen
                                  ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                                  : 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B] hover:border-[#1B7F5C]'
                              }`}
                            >
                              <Database size={11} weight="duotone" />
                              <span className="max-w-[260px] truncate">{hit.citation}</span>
                              <span className="font-mono-num text-[10px] opacity-80">
                                {hit.score.toFixed(1)}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {msg.ragHits.map((hit, hitIdx) => {
                        const citKey = `${msg.id}-${hit.chunk.id}-${hitIdx}`;
                        if (expandedCitationKey !== citKey) return null;
                        return (
                          <div
                            key={`${citKey}-preview`}
                            className="rounded-[8px] border border-[#DCE5DF] bg-white px-3 py-2 text-[11.5px] leading-relaxed text-[#52665E]"
                          >
                            <div className="mb-1 flex items-center justify-between gap-2 text-[10.5px] font-semibold text-[#15694B]">
                              <span>{hit.citation}</span>
                              <span className="font-mono-num text-[#7C8F87]">
                                BM25 {hit.score.toFixed(2)}
                              </span>
                            </div>
                            <MathText text={hit.snippet} />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 1-Click Knowledge-Capture Actions on Every Completed AI Reply */}
                  {canCapture && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE5DF] pt-2.5">
                      <span className="text-[11px] text-[#7C8F87]">
                        一键沉淀为长期记忆资产
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCaptureToNote(msg)}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition ${
                            noteSaved
                              ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                              : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#14241E] hover:border-[#B9DEC9] hover:bg-[#E7F4EE] hover:text-[#15694B]'
                          }`}
                        >
                          {noteSaved ? (
                            <CheckCircle size={13} weight="fill" />
                          ) : (
                            <NotePencil size={13} weight="duotone" />
                          )}
                          <span>{noteSaved ? '已写入知识点笔记' : '写入知识点笔记'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCaptureToFlashcard(msg)}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition ${
                            cardSaved
                              ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                              : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#14241E] hover:border-[#B9DEC9] hover:bg-[#E7F4EE] hover:text-[#15694B]'
                          }`}
                        >
                          {cardSaved ? (
                            <CheckCircle size={13} weight="fill" />
                          ) : (
                            <Cards size={13} weight="duotone" />
                          )}
                          <span>{cardSaved ? '已转为 FSRS 闪卡' : '转为 FSRS 闪卡'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Completion Celebration Card (inline so user can keep asking follow-ups below) */}
          {isComplete && latestResult && (
            <div className="rounded-[14px] border border-[#B9DEC9] bg-[#E7F4EE] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1B7F5C] text-white">
                    <Trophy size={18} weight="fill" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-[#1B7F5C]">
                      费曼验真闭环达成 · 理解度 {latestResult.understandingScore} 分
                    </h3>
                    <p className="text-xs leading-relaxed text-[#14241E]">
                      掌握度与 FSRS 记忆稳定度已自动校准。你仍可在下方继续多轮追问或点击快捷芯片深化易错点。
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1B7F5C]">
                    <CheckCircle size={13} weight="fill" />
                    掌握度 {initialMastery}% → {liveNode.mastery}%
                    {masteryDelta > 0 ? ` (+${masteryDelta}%)` : ''}
                  </span>
                  <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#14241E]">
                    FSRS S={liveNode.fsrs.stability.toFixed(1)}d
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[#B9DEC9]/70 pt-2.5">
                <button
                  type="button"
                  onClick={handleRestartSession}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0]"
                >
                  <ArrowsClockwise size={13} />
                  <span>再练一轮验真</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#1B7F5C] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#15694B]"
                >
                  <CheckCircle size={14} weight="fill" />
                  <span>完成并返回知识树</span>
                </button>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Bottom Multi-Turn Streaming Socratic Input & 4 Quick Prompt Chips */}
        <div className="shrink-0 border-t border-[#DCE5DF] bg-white px-4 sm:px-5 py-3 sm:py-3.5 space-y-2.5">
          {/* 4 Quick Prompt Chips + Local RAG Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#7C8F87] mr-0.5 whitespace-nowrap">
                快捷追问：
              </span>
              {QUICK_FOLLOWUP_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isSending}
                  onClick={() => handleQuickChipClick(chip)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1 text-[11px] font-medium text-[#52665E] transition hover:border-[#B9DEC9] hover:bg-[#E7F4EE] hover:text-[#15694B] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkle size={11} weight="duotone" className="text-[#1B7F5C] shrink-0" />
                  <span>{chip}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="feynman-rag-toggle"
              aria-pressed={useLocalRag && ragStats.totalChunks > 0}
              disabled={ragStats.totalChunks === 0}
              onClick={() => setUseLocalRag((v) => !v)}
              title={
                ragStats.totalChunks > 0
                  ? '开启后将自动检索 Top-3 本地讲义/笔记切片注入上下文并附引用溯源'
                  : '请先在「课程与资料库 → 本地文件夹」构建离线 RAG 索引'
              }
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                useLocalRag && ragStats.totalChunks > 0
                  ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                  : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#7C8F87] hover:border-[#B9DEC9] hover:text-[#52665E]'
              } disabled:cursor-not-allowed disabled:opacity-55`}
            >
              <Database size={12} weight="duotone" />
              <span>联动本地讲义 RAG 引用</span>
              <span className="font-mono-num rounded-full bg-white px-1.5 py-0.2 text-[10px] font-semibold text-[#15694B]">
                {ragStats.totalChunks > 0
                  ? useLocalRag
                    ? `开 · ${ragStats.totalChunks}`
                    : `关 · ${ragStats.totalChunks}`
                  : '未索引'}
              </span>
            </button>
          </div>

          <form onSubmit={handleSend} className="space-y-2.5">
            <textarea
              ref={textareaRef}
              rows={2}
              value={studentInput}
              disabled={isSending}
              onChange={(e) => setStudentInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                effectiveMode === 'followup'
                  ? '输入任意苏格拉底追问（如：为什么这一步要展开到 $x^3$ 阶？或点击上方快捷芯片）...'
                  : evalTurnCount === 0
                    ? '用你自己的话讲清这个知识点的核心直觉、适用条件或推导逻辑（支持 $...$ LaTeX 公式）...'
                    : '回应导师的苏格拉底追问，补全关键边界条件或举一个具体例子...'
              }
              className="qh-focus-ring w-full resize-none rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3 text-sm leading-relaxed text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {!isComplete && (
                  <div className="inline-flex rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] p-0.5 text-[11px]">
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => setInputMode('evaluate')}
                      className={`rounded-[6px] px-2 py-0.5 font-medium transition whitespace-nowrap ${
                        inputMode === 'evaluate'
                          ? 'bg-white text-[#1B7F5C] shadow-xs'
                          : 'text-[#52665E] hover:text-[#14241E]'
                      }`}
                    >
                      复述验真
                    </button>
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => setInputMode('followup')}
                      className={`rounded-[6px] px-2 py-0.5 font-medium transition whitespace-nowrap ${
                        inputMode === 'followup'
                          ? 'bg-white text-[#1B7F5C] shadow-xs'
                          : 'text-[#52665E] hover:text-[#14241E]'
                      }`}
                    >
                      多轮追问
                    </button>
                  </div>
                )}

                <span className="text-[11px] text-[#7C8F87]">
                  引擎：{providerLabel} ·{' '}
                  <kbd className="font-mono-num rounded border border-[#DCE5DF] bg-[#F7F9F7] px-1.5 py-0.5 text-[10px] text-[#52665E]">
                    Ctrl/⌘ + Enter
                  </kbd>
                </span>
              </div>

              <div className="flex items-center gap-2">
                {isSending ? (
                  <button
                    type="button"
                    onClick={handleStopStreaming}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] px-3.5 py-2 text-xs font-semibold text-[#C43131] transition hover:bg-[#F9DADA] active:scale-[0.98]"
                  >
                    <StopCircle size={15} weight="fill" />
                    <span>停止生成</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={studentInput.trim().length < 2}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <PaperPlaneTilt size={14} weight="fill" />
                    <span>
                      {effectiveMode === 'followup'
                        ? '流式发送追问'
                        : evalTurnCount === 0
                          ? '提交我的费曼讲解'
                          : `回复第 ${evalTurnCount + 1} 轮追问`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
