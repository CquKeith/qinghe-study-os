import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  BookOpen,
  Brain,
  CaretDown,
  CaretUp,
  ChatCircleDots,
  CheckCircle,
  Cpu,
  Eye,
  EyeSlash,
  GraduationCap,
  Lightbulb,
  PaperPlaneTilt,
  Sparkle,
  Trophy,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  AiRuntimeAttribution,
  FeynmanFollowUpResult,
  FeynmanTurn,
  KnowledgeNode,
} from '../../types';
import { MathText } from '../common/MathText';

export interface FeynmanTutorModalProps {
  node: KnowledgeNode | null;
  courseName?: string;
  onClose: () => void;
}

interface RichFeynmanMessage {
  id: string;
  role: 'student' | 'teacher';
  turnNumber: number;
  content: string;
  timestamp: string;
  result?: FeynmanFollowUpResult;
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

export function FeynmanTutorModal({
  node,
  courseName,
  onClose,
}: FeynmanTutorModalProps) {
  const { state, feynmanChat } = useStudyStore();

  const [messages, setMessages] = useState<RichFeynmanMessage[]>([]);
  const [historyTurns, setHistoryTurns] = useState<FeynmanTurn[]>([]);
  const [studentInput, setStudentInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [latestResult, setLatestResult] =
    useState<FeynmanFollowUpResult | null>(null);
  const [showReferencePoints, setShowReferencePoints] = useState(true);
  const [initialMastery, setInitialMastery] = useState<number>(0);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Read live updated node from store so mastery/FSRS delta updates immediately on completion
  const liveNode = useMemo(() => {
    if (!node) return null;
    return state.nodes.find((n) => n.id === node.id) ?? node;
  }, [node, state.nodes]);

  // Reset conversation state whenever a different node is opened
  useEffect(() => {
    if (!node) return;
    setMessages([]);
    setHistoryTurns([]);
    setStudentInput('');
    setIsSending(false);
    setLatestResult(null);
    setShowReferencePoints(true);
    setInitialMastery(node.mastery);
    const focusTimer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 80);
    return () => clearTimeout(focusTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node?.id]);

  // Smooth auto-scroll on new turns
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isSending, latestResult?.isComplete]);

  // Escape key closes modal when idle
  useEffect(() => {
    if (!node) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [node, isSending, onClose]);

  if (!node || !liveNode) {
    return null;
  }

  const studentTurnCount = historyTurns.filter(
    (t) => t.role === 'student'
  ).length;
  const isComplete = Boolean(latestResult?.isComplete);
  const currentScore = latestResult?.understandingScore ?? null;
  const scoreMeta =
    currentScore !== null ? getScoreBadgeMeta(currentScore) : null;
  const masteryDelta = liveNode.mastery - initialMastery;

  const latestAttribution = latestResult?.attribution;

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
          ? `Gemini 异常（将自动回退内置离线引擎）`
          : `Gemini (${state.aiConfig.geminiModel || 'gemini-flash-latest'}) · 待验证`
      : state.aiConfig.provider === 'gemini_cli'
        ? `本机 Gemini CLI (${state.aiConfig.connectionStatus === 'connected' ? '已连通' : '待验证'})`
        : state.aiConfig.provider === 'openai_compatible'
          ? `OpenAI 兼容 (${state.aiConfig.openaiModel}) · ${state.aiConfig.connectionStatus === 'connected' ? '已连通' : '待验证'}`
          : '内置离线引擎';

  const handleRestartSession = () => {
    setMessages([]);
    setHistoryTurns([]);
    setStudentInput('');
    setLatestResult(null);
    setShowReferencePoints(true);
    setInitialMastery(liveNode.mastery);
    setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = studentInput.trim();
    if (!trimmed || isSending || isComplete) return;

    const nextTurnNum = studentTurnCount + 1;
    // Auto-collapse reference key points once Round 1 is submitted so the Socratic thread has generous vertical space
    if (nextTurnNum === 1) {
      setShowReferencePoints(false);
    }
    const nowIso = new Date().toISOString();
    const studentTurn: FeynmanTurn = {
      id: `ft-s-${Date.now().toString(36)}`,
      role: 'student',
      content: trimmed,
      timestamp: nowIso,
    };

    // Optimistically show student message
    setMessages((prev) => [
      ...prev,
      {
        id: studentTurn.id,
        role: 'student',
        turnNumber: nextTurnNum,
        content: trimmed,
        timestamp: nowIso,
      },
    ]);
    setStudentInput('');
    setIsSending(true);

    try {
      // Pass ONLY prior historyTurns so aiAgent calculates turnNumber accurately
      const result = await feynmanChat(liveNode.id, historyTurns, trimmed);
      const teacherIso = new Date().toISOString();
      const teacherTurn: FeynmanTurn = {
        id: `ft-t-${Date.now().toString(36)}`,
        role: 'teacher',
        content: result.probingQuestion
          ? `${result.teacherReply}\n追问：${result.probingQuestion}`
          : result.teacherReply,
        timestamp: teacherIso,
        scoreHint: result.understandingScore,
      };

      setHistoryTurns((prev) => [...prev, studentTurn, teacherTurn]);
      setMessages((prev) => [
        ...prev,
        {
          id: teacherTurn.id,
          role: 'teacher',
          turnNumber: nextTurnNum,
          content: result.teacherReply,
          timestamp: teacherIso,
          result,
        },
      ]);
      setLatestResult(result);
    } catch {
      const fallbackIso = new Date().toISOString();
      setMessages((prev) => [
        ...prev,
        {
          id: `ft-err-${Date.now().toString(36)}`,
          role: 'teacher',
          turnNumber: nextTurnNum,
          content:
            '导师连线稍有波动，请稍后重试提交你的理解，或在设置中检查 AI 引擎配置。',
          timestamp: fallbackIso,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleQuickStarter = (template: string) => {
    setStudentInput((prev) => (prev.trim() ? `${prev}\n${template}` : template));
    textareaRef.current?.focus();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#14241E]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feynman-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSending) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[16px] border border-[#DCE5DF] bg-white shadow-2xl">
        {/* Top Header */}
        <div className="shrink-0 border-b border-[#DCE5DF] bg-[#F7F9F7] px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                  <Brain size={14} weight="duotone" />
                  <span>费曼学习法 · AI 苏格拉底追问</span>
                </span>
                {courseName && (
                  <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                    {courseName}
                  </span>
                )}
                <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-[11px] text-[#7C8F87]">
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
                  回合{' '}
                  <strong className="text-[#14241E]">
                    {Math.min(3, Math.max(1, studentTurnCount + (isComplete ? 0 : 1)))}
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
                disabled={isSending}
                onClick={onClose}
                aria-label="关闭费曼追问弹窗"
                className="rounded-[10px] p-2 text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E] disabled:opacity-50"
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
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Socratic Dialogue Stream */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#F7F9F7] px-5 pt-4 pb-5">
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
                  2~3 轮追问完成深度验真
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#14241E]">
                请假设你正在向一位跨专业备考的同学讲解{' '}
                <strong className="font-semibold text-[#1B7F5C]">
                  <MathText text={`「${liveNode.title}」`} />
                </strong>
                。试着用自己的大白话讲清：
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
                        我的费曼讲解 · 第 {msg.turnNumber} 轮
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

            return (
              <div key={msg.id} className="flex items-start gap-3">
                <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                  <Sparkle size={16} weight="duotone" />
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
                          导师点评 · 第 {msg.turnNumber} 轮反馈
                        </span>
                      </span>
                      {renderFeynmanAttributionPill(res?.attribution)}
                    </div>
                    {res && turnBadge && (
                      <span
                        className={`font-mono-num rounded-full border px-2 py-0.5 text-[11px] font-semibold shrink-0 ${turnBadge.classes}`}
                      >
                        理解度 {res.understandingScore} 分 · {turnBadge.label}
                      </span>
                    )}
                  </div>

                  {/* Teacher Socratic Commentary */}
                  <div className="text-sm leading-relaxed text-[#14241E]">
                    <MathText text={res?.teacherReply || msg.content} />
                  </div>

                  {/* Probing Question */}
                  {res && !res.isComplete && res.probingQuestion && (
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
                  {res?.masterTip && (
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
                </div>
              </div>
            );
          })}

          {/* Pending Thinking Indicator */}
          {isSending && (
            <div className="flex items-start gap-3">
              <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                <ArrowsClockwise size={16} className="animate-spin" />
              </div>
              <div className="rounded-[14px] border border-[#DCE5DF] bg-white px-4 py-3 text-xs text-[#52665E]">
                青禾费曼导师正在核对概念链条与易错边界，准备下一轮苏格拉底追问...
              </div>
            </div>
          )}

          {/* Completion Celebration Card */}
          {isComplete && latestResult && (
            <div className="rounded-[14px] border border-[#B9DEC9] bg-[#E7F4EE] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1B7F5C] text-white">
                    <Trophy size={20} weight="fill" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-[#1B7F5C]">
                      费曼验真闭环达成 · 理解度 {latestResult.understandingScore} 分
                    </h3>
                    <p className="text-xs leading-relaxed text-[#14241E]">
                      该知识点已自动完成掌握度校准与 FSRS 间隔记忆重算，并计入今日学习热力图。
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-white px-3 py-1 text-xs font-semibold text-[#1B7F5C]">
                    <CheckCircle size={14} weight="fill" />
                    掌握度 {initialMastery}% → {liveNode.mastery}%
                    {masteryDelta > 0 ? ` (+${masteryDelta}%)` : ''}
                  </span>
                  <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-white px-3 py-1 text-xs font-medium text-[#14241E]">
                    FSRS 稳定度 S={liveNode.fsrs.stability.toFixed(1)}d
                  </span>
                </div>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Bottom Input / Completion Footer */}
        <div className="shrink-0 border-t border-[#DCE5DF] bg-white px-5 py-4">
          {isComplete ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#52665E]">
                建议稍后配合「去随堂练习」用真题再次验证输出精度。
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRestartSession}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0]"
                >
                  <ArrowsClockwise size={14} />
                  <span>再练一轮深化</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98]"
                >
                  <CheckCircle size={15} weight="fill" />
                  <span>完成并返回知识树</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSend} className="space-y-2.5">
              <textarea
                ref={textareaRef}
                rows={3}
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
                  studentTurnCount === 0
                    ? '用你自己的话讲清这个知识点的核心直觉、适用条件或推导逻辑（支持 $...$ LaTeX 公式）...'
                    : '回应导师的苏格拉底追问，补全关键边界条件或举一个具体例子...'
                }
                className="qh-focus-ring w-full resize-none rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3 text-sm leading-relaxed text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[#7C8F87]">
                  引擎：{providerLabel} · 按{' '}
                  <kbd className="font-mono-num rounded border border-[#DCE5DF] bg-[#F7F9F7] px-1.5 py-0.5 text-[10px] text-[#52665E]">
                    Ctrl/⌘ + Enter
                  </kbd>{' '}
                  快捷提交
                </span>

                <button
                  type="submit"
                  disabled={isSending || studentInput.trim().length < 2}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {isSending ? (
                    <>
                      <ArrowsClockwise size={14} className="animate-spin" />
                      <span>导师思考中...</span>
                    </>
                  ) : (
                    <>
                      <PaperPlaneTilt size={14} weight="fill" />
                      <span>
                        {studentTurnCount === 0
                          ? '提交我的费曼讲解'
                          : `回复第 ${studentTurnCount + 1} 轮追问`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
