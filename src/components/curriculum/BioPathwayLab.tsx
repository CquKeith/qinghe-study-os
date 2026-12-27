import React, { useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookmarkSimple,
  CheckCircle,
  Crosshair,
  Flask,
  Info,
  Lightning,
  Path,
  Shuffle,
  Target,
  TrendDown,
  TrendUp,
  Warning,
  XCircle,
} from '@phosphor-icons/react';
import {
  ENZYME_QUIZ_SLOTS,
  METABOLIC_EDGES,
  METABOLIC_NODES,
  METABOLIC_PERTURBATIONS,
  type EnzymeQuizSlot,
  type MetabolicDeltaMetric,
  type MetabolicEdge,
  type MetabolicNode,
  type MetabolicPerturbation,
} from '../../data/bioPathwayData';
import { useStudyStore } from '../../store/useStudyStore';
import { MathText } from '../common/MathText';

type SimulatorMode = 'perturbation' | 'enzyme_quiz';

interface QuizAnswerState {
  selectedOption: string;
  isCorrect: boolean;
}

const DEFAULT_QUIZ_SLOT_IDS = [
  'slot-pfk1',
  'slot-pdh',
  'slot-idh',
  'slot-fbpase1',
  'slot-cpt1',
];

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function estimateSvgLabelWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    width += /[\u4e00-\u9fff]/.test(ch) ? 9.8 : 5.9;
  }
  return Math.max(28, Math.ceil(width + 12));
}

function getBoxAnchorPoint(
  node: MetabolicNode,
  targetX: number,
  targetY: number,
  pad = 2
): { x: number; y: number } {
  const dx = targetX - node.x;
  const dy = targetY - node.y;
  if (dx === 0 && dy === 0) return { x: node.x, y: node.y };
  const hw = node.width / 2 + pad;
  const hh = node.height / 2 + pad;
  const scaleX = dx !== 0 ? hw / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const scaleY = dy !== 0 ? hh / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const scale = Math.min(scaleX, scaleY);
  return {
    x: node.x + dx * scale,
    y: node.y + dy * scale,
  };
}

function computeEdgeGeometry(
  edge: MetabolicEdge,
  nodeMap: Map<string, MetabolicNode>
): { d: string; midX: number; midY: number } | null {
  if (edge.customPath) {
    const midX = edge.labelPos?.x ?? 0;
    const midY = edge.labelPos?.y ?? 0;
    return { d: edge.customPath, midX, midY };
  }
  const fromNode = nodeMap.get(edge.from);
  const toNode = nodeMap.get(edge.to);
  if (!fromNode || !toNode) return null;
  const start = getBoxAnchorPoint(fromNode, toNode.x, toNode.y, 1);
  const end = getBoxAnchorPoint(toNode, fromNode.x, fromNode.y, 4);
  return {
    d: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    midX: (start.x + end.x) / 2,
    midY: (start.y + end.y) / 2,
  };
}

function getDeltaTone(direction: MetabolicDeltaMetric['direction']): {
  badgeClass: string;
  icon: React.ReactNode;
} {
  switch (direction) {
    case 'collapse':
      return {
        badgeClass:
          'border-[#F3BEBE] bg-[#FCECEC] text-[#C43131]',
        icon: <TrendDown size={14} weight="bold" className="text-[#C43131]" />,
      };
    case 'down':
      return {
        badgeClass:
          'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]',
        icon: <TrendDown size={14} weight="bold" className="text-[#B4690E]" />,
      };
    case 'surge':
      return {
        badgeClass:
          'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]',
        icon: <TrendUp size={14} weight="bold" className="text-[#1B7F5C]" />,
      };
    case 'up':
      return {
        badgeClass:
          'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]',
        icon: <TrendUp size={14} weight="bold" className="text-[#1B7F5C]" />,
      };
    default:
      return {
        badgeClass:
          'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]',
        icon: <Lightning size={14} weight="duotone" className="text-[#B4690E]" />,
      };
  }
}

export const BioPathwayLab: React.FC = () => {
  const { saveAiSnippetToFlashcard } = useStudyStore();

  const [mode, setMode] = useState<SimulatorMode>('perturbation');
  const [selectedPerturbationId, setSelectedPerturbationId] = useState<string | null>(
    'oligomycin'
  );
  const [inspectedNodeId, setInspectedNodeId] = useState<string>('complex5');
  const [savedCardIds, setSavedCardIds] = useState<Record<string, boolean>>({});

  // Mode 2: Rate-limiting enzyme cloze quiz state
  const [quizRound, setQuizRound] = useState<number>(1);
  const [activeQuizSlotIds, setActiveQuizSlotIds] = useState<string[]>(
    DEFAULT_QUIZ_SLOT_IDS
  );
  const [selectedQuizSlotId, setSelectedQuizSlotId] = useState<string>(
    DEFAULT_QUIZ_SLOT_IDS[0]
  );
  const [quizAnswers, setQuizAnswers] = useState<Record<string, QuizAnswerState>>({});

  const nodeMap = useMemo(
    () => new Map(METABOLIC_NODES.map((n) => [n.id, n])),
    []
  );

  const activePerturbation: MetabolicPerturbation | null = useMemo(() => {
    if (mode !== 'perturbation' || !selectedPerturbationId) return null;
    return (
      METABOLIC_PERTURBATIONS.find((p) => p.id === selectedPerturbationId) ?? null
    );
  }, [mode, selectedPerturbationId]);

  const blockedSet = useMemo(
    () => new Set(activePerturbation?.blockedNodeIds ?? []),
    [activePerturbation]
  );
  const accumulatedSet = useMemo(
    () => new Set(activePerturbation?.accumulatedNodeIds ?? []),
    [activePerturbation]
  );
  const depletedSet = useMemo(
    () => new Set(activePerturbation?.depletedNodeIds ?? []),
    [activePerturbation]
  );
  const activatedSet = useMemo(
    () => new Set(activePerturbation?.activatedNodeIds ?? []),
    [activePerturbation]
  );

  const activeQuizSlots: EnzymeQuizSlot[] = useMemo(() => {
    const slotMap = new Map(ENZYME_QUIZ_SLOTS.map((s) => [s.id, s]));
    return activeQuizSlotIds
      .map((id) => slotMap.get(id))
      .filter((s): s is EnzymeQuizSlot => Boolean(s));
  }, [activeQuizSlotIds]);

  const quizSlotByNodeId = useMemo(
    () => new Map(activeQuizSlots.map((slot) => [slot.nodeId, slot])),
    [activeQuizSlots]
  );

  const currentQuizSlot = useMemo(
    () =>
      activeQuizSlots.find((s) => s.id === selectedQuizSlotId) ??
      activeQuizSlots[0] ??
      null,
    [activeQuizSlots, selectedQuizSlotId]
  );

  const currentQuizOptions = useMemo(() => {
    if (!currentQuizSlot) return [];
    return deterministicShuffle(
      currentQuizSlot.options,
      `${currentQuizSlot.id}-r${quizRound}`
    );
  }, [currentQuizSlot, quizRound]);

  const quizCorrectCount = useMemo(
    () =>
      activeQuizSlots.filter((s) => quizAnswers[s.id]?.isCorrect).length,
    [activeQuizSlots, quizAnswers]
  );
  const quizAnsweredCount = useMemo(
    () => activeQuizSlots.filter((s) => Boolean(quizAnswers[s.id])).length,
    [activeQuizSlots, quizAnswers]
  );

  const inspectedNode = useMemo(
    () => nodeMap.get(inspectedNodeId) ?? METABOLIC_NODES[0],
    [nodeMap, inspectedNodeId]
  );

  const handleSelectPerturbation = (perturbation: MetabolicPerturbation | null) => {
    if (!perturbation) {
      setSelectedPerturbationId(null);
      return;
    }
    setSelectedPerturbationId(perturbation.id);
    if (perturbation.blockedNodeIds[0]) {
      setInspectedNodeId(perturbation.blockedNodeIds[0]);
    }
  };

  const handleShuffleQuizSet = () => {
    const nextRound = quizRound + 1;
    const shuffled = deterministicShuffle(
      ENZYME_QUIZ_SLOTS,
      `nju-bio-quiz-round-${nextRound}`
    ).slice(0, 5);
    const ids = shuffled.map((s) => s.id);
    setQuizRound(nextRound);
    setActiveQuizSlotIds(ids);
    setSelectedQuizSlotId(ids[0]);
    setQuizAnswers({});
  };

  const handleResetQuizSet = () => {
    setQuizAnswers({});
    if (activeQuizSlotIds[0]) {
      setSelectedQuizSlotId(activeQuizSlotIds[0]);
    }
  };

  const handleAnswerQuizSlot = (slot: EnzymeQuizSlot, option: string) => {
    if (quizAnswers[slot.id]) return;
    setQuizAnswers((prev) => ({
      ...prev,
      [slot.id]: {
        selectedOption: option,
        isCorrect: option === slot.correctOption,
      },
    }));
  };

  const handleSavePerturbationFlashcard = (perturbation: MetabolicPerturbation) => {
    saveAiSnippetToFlashcard({
      courseId: 'course-nju-bio',
      nodeId: perturbation.linkedNodeId,
      front: perturbation.flashcardFront,
      back: perturbation.flashcardBack,
      latex: perturbation.flashcardLatex,
      deck: 'bio_term',
    });
    setSavedCardIds((prev) => ({ ...prev, [perturbation.id]: true }));
  };

  const handleSaveEnzymeFlashcard = (slot: EnzymeQuizSlot) => {
    const node = nodeMap.get(slot.nodeId);
    saveAiSnippetToFlashcard({
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-3',
      front: `【限速酶默写】${slot.pathwayLabel}：${slot.correctOption} 的催化特点与调控要点？`,
      back: `${slot.explanation}${node?.examTip ? `\n考点提示：${node.examTip}` : ''}`,
      deck: 'bio_term',
    });
    setSavedCardIds((prev) => ({ ...prev, [slot.id]: true }));
  };

  const handleNodeClick = (node: MetabolicNode) => {
    if (mode === 'enzyme_quiz') {
      const slot = quizSlotByNodeId.get(node.id);
      if (slot) {
        setSelectedQuizSlotId(slot.id);
        return;
      }
    }
    setInspectedNodeId(node.id);
  };

  const getEdgeVisualStyle = (edge: MetabolicEdge) => {
    const isElectron = edge.kind === 'electron_feed';
    if (mode !== 'perturbation' || !activePerturbation) {
      return {
        stroke: isElectron ? 'var(--qh-accent)' : 'var(--qh-ink-muted)',
        strokeWidth: isElectron ? 1.5 : 1.7,
        strokeDasharray: isElectron ? '4 3' : undefined,
        opacity: isElectron ? 0.72 : 0.85,
        marker: isElectron ? 'url(#bio-arrow-accent)' : 'url(#bio-arrow-default)',
      };
    }

    const fromBlocked = blockedSet.has(edge.from);
    const toBlocked = blockedSet.has(edge.to);
    const toDepleted = depletedSet.has(edge.to);
    const fromDepleted = depletedSet.has(edge.from);
    const toAccumulated = accumulatedSet.has(edge.to);
    const fromAccumulated = accumulatedSet.has(edge.from);
    const fromActivated = activatedSet.has(edge.from);
    const toActivated = activatedSet.has(edge.to);

    if (fromBlocked || toBlocked) {
      return {
        stroke: 'var(--qh-danger)',
        strokeWidth: 2,
        strokeDasharray: '5 4',
        opacity: 0.9,
        marker: 'url(#bio-arrow-danger)',
      };
    }
    if (fromDepleted || toDepleted) {
      return {
        stroke: 'var(--qh-ink-muted)',
        strokeWidth: 1.5,
        strokeDasharray: '5 4',
        opacity: 0.42,
        marker: 'url(#bio-arrow-muted)',
      };
    }
    if (fromActivated && toActivated) {
      return {
        stroke: 'var(--qh-accent)',
        strokeWidth: 2.3,
        strokeDasharray: isElectron ? '5 3' : undefined,
        opacity: 0.95,
        marker: 'url(#bio-arrow-accent)',
      };
    }
    if (fromAccumulated || toAccumulated) {
      return {
        stroke: 'var(--qh-warn)',
        strokeWidth: 2.1,
        strokeDasharray: isElectron ? '4 3' : undefined,
        opacity: 0.92,
        marker: 'url(#bio-arrow-warn)',
      };
    }
    if (fromActivated || toActivated) {
      return {
        stroke: 'var(--qh-accent)',
        strokeWidth: 1.9,
        strokeDasharray: isElectron ? '4 3' : undefined,
        opacity: 0.85,
        marker: 'url(#bio-arrow-accent)',
      };
    }
    return {
      stroke: 'var(--qh-ink-muted)',
      strokeWidth: 1.4,
      strokeDasharray: isElectron ? '4 3' : undefined,
      opacity: 0.52,
      marker: 'url(#bio-arrow-muted)',
    };
  };

  const getNodeVisualStyle = (node: MetabolicNode) => {
    const isSelected = inspectedNodeId === node.id && mode === 'perturbation';

    if (mode === 'enzyme_quiz') {
      const slot = quizSlotByNodeId.get(node.id);
      if (slot) {
        const ans = quizAnswers[slot.id];
        const isCurrent = currentQuizSlot?.id === slot.id;
        if (ans?.isCorrect) {
          return {
            fill: 'var(--qh-accent-tint)',
            stroke: 'var(--qh-accent)',
            strokeWidth: isCurrent ? 2.6 : 2,
            strokeDasharray: undefined,
            titleColor: 'var(--qh-accent-ink)',
            subColor: 'var(--qh-accent-ink)',
            opacity: 1,
            badgeText: '已答对',
            badgeFill: 'var(--qh-accent)',
            masked: false,
          };
        }
        if (ans && !ans.isCorrect) {
          return {
            fill: 'var(--qh-danger-bg)',
            stroke: 'var(--qh-danger)',
            strokeWidth: isCurrent ? 2.6 : 2,
            strokeDasharray: undefined,
            titleColor: 'var(--qh-danger)',
            subColor: 'var(--qh-danger)',
            opacity: 1,
            badgeText: '已纠错',
            badgeFill: 'var(--qh-danger)',
            masked: false,
          };
        }
        return {
          fill: isCurrent ? 'var(--qh-warn-bg)' : 'var(--qh-accent-tint)',
          stroke: isCurrent ? 'var(--qh-warn)' : 'var(--qh-accent)',
          strokeWidth: isCurrent ? 2.6 : 2,
          strokeDasharray: '5 3',
          titleColor: isCurrent ? 'var(--qh-warn)' : 'var(--qh-accent-ink)',
          subColor: 'var(--qh-ink-secondary)',
          opacity: 1,
          badgeText: '待默写 ?',
          badgeFill: isCurrent ? 'var(--qh-warn)' : 'var(--qh-accent)',
          masked: true,
        };
      }

      return {
        fill: node.kind === 'enzyme' ? 'var(--qh-surface-subtle)' : 'var(--qh-surface)',
        stroke: 'var(--qh-border)',
        strokeWidth: 1.2,
        strokeDasharray: undefined,
        titleColor: 'var(--qh-ink-secondary)',
        subColor: 'var(--qh-ink-muted)',
        opacity: 0.78,
        badgeText: null as string | null,
        badgeFill: '',
        masked: false,
      };
    }

    // Mode 1: Perturbation simulation styles
    if (blockedSet.has(node.id)) {
      return {
        fill: 'var(--qh-danger-bg)',
        stroke: 'var(--qh-danger)',
        strokeWidth: isSelected ? 2.8 : 2.3,
        strokeDasharray: undefined,
        titleColor: 'var(--qh-danger)',
        subColor: 'var(--qh-danger)',
        opacity: 1,
        badgeText: '阻断',
        badgeFill: 'var(--qh-danger)',
        masked: false,
      };
    }
    if (accumulatedSet.has(node.id)) {
      return {
        fill: 'var(--qh-warn-bg)',
        stroke: 'var(--qh-warn)',
        strokeWidth: isSelected ? 2.6 : 2.1,
        strokeDasharray: undefined,
        titleColor: 'var(--qh-warn)',
        subColor: 'var(--qh-warn)',
        opacity: 1,
        badgeText: '蓄积 ↑',
        badgeFill: 'var(--qh-warn)',
        masked: false,
      };
    }
    if (activatedSet.has(node.id)) {
      return {
        fill: 'var(--qh-accent-tint)',
        stroke: 'var(--qh-accent)',
        strokeWidth: isSelected ? 2.6 : 2.1,
        strokeDasharray: undefined,
        titleColor: 'var(--qh-accent-ink)',
        subColor: 'var(--qh-accent-ink)',
        opacity: 1,
        badgeText: '激活 ↑',
        badgeFill: 'var(--qh-accent)',
        masked: false,
      };
    }
    if (depletedSet.has(node.id)) {
      return {
        fill: 'var(--qh-surface-subtle)',
        stroke: 'var(--qh-ink-muted)',
        strokeWidth: isSelected ? 2.2 : 1.6,
        strokeDasharray: '5 4',
        titleColor: 'var(--qh-ink-secondary)',
        subColor: 'var(--qh-ink-muted)',
        opacity: 0.78,
        badgeText: '衰减 ↓',
        badgeFill: 'var(--qh-border-strong)',
        badgeTextColor: 'var(--qh-ink)',
        masked: false,
      };
    }

    return {
      fill:
        node.kind === 'enzyme'
          ? 'var(--qh-surface-elevated)'
          : 'var(--qh-surface)',
      stroke: isSelected
        ? 'var(--qh-accent)'
        : node.isRateLimiting
          ? 'var(--qh-accent-border)'
          : 'var(--qh-border-strong)',
      strokeWidth: isSelected ? 2.4 : node.isRateLimiting ? 1.6 : 1.3,
      strokeDasharray: undefined,
      titleColor: 'var(--qh-ink)',
      subColor: 'var(--qh-ink-secondary)',
      opacity: activePerturbation ? 0.88 : 1,
      badgeText: null as string | null,
      badgeFill: '',
      masked: false,
    };
  };

  return (
    <div className="space-y-5" data-bio-pathway-lab="true">
      {/* Header Control Bar */}
      <div className="qh-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#15694B]">
                <Path size={13} weight="duotone" />
                <span>南大生化核心代谢网络 · 7 大通路联动</span>
              </span>
              <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] text-[#52665E]">
                {METABOLIC_NODES.length} 节点 · {METABOLIC_PERTURBATIONS.length} 经典微扰 · {ENZYME_QUIZ_SLOTS.length} 限速酶库
              </span>
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-[#14241E]">
              生化代谢通路断路模拟器 &amp; 限速酶挖空默写
            </h2>
            <p className="text-xs leading-relaxed text-[#52665E]">
              串联糖酵解、磷酸戊糖途径（PPP）、糖异生、PDH 桥梁、脂肪酸 β-氧化、三羧酸循环（TCA）与线粒体氧化磷酸化（Complex I–V），一键推演抑制剂/解偶联剂/激素微扰后果。
            </p>
          </div>

          {/* Mode Segmented Control */}
          <div className="flex items-center gap-1.5 rounded-[11px] border border-[#DCE5DF] bg-[#EFF4F0] p-1">
            <button
              type="button"
              data-pathway-mode="perturbation"
              onClick={() => setMode('perturbation')}
              className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'perturbation'
                  ? 'bg-[#1B7F5C] text-white shadow-xs'
                  : 'text-[#52665E] hover:text-[#14241E]'
              }`}
            >
              <Flask size={14} weight="duotone" />
              <span>抑制剂断路模拟</span>
            </button>
            <button
              type="button"
              data-pathway-mode="enzyme_quiz"
              onClick={() => setMode('enzyme_quiz')}
              className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'enzyme_quiz'
                  ? 'bg-[#1B7F5C] text-white shadow-xs'
                  : 'text-[#52665E] hover:text-[#14241E]'
              }`}
            >
              <Target size={14} weight="duotone" />
              <span>限速酶挖空默写</span>
              <span
                className={`font-mono-num rounded-full px-1.5 py-0.5 text-[10.5px] ${
                  mode === 'enzyme_quiz'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-[#15694B]'
                }`}
              >
                {quizCorrectCount} / 5
              </span>
            </button>
          </div>
        </div>

        {/* Mode 1: 8 Perturbation Quick Selector */}
        {mode === 'perturbation' && (
          <div className="mt-4 space-y-2 border-t border-[#DCE5DF] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[#52665E]">
                选择南大高频生化微扰因子（点击即刻在下方代谢网络高亮断路与通量变化）：
              </span>
              <button
                type="button"
                onClick={() => handleSelectPerturbation(null)}
                className={`inline-flex items-center gap-1 rounded-[8px] border px-2.5 py-1 text-[11.5px] font-medium transition ${
                  selectedPerturbationId === null
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                <ArrowCounterClockwise size={12} weight="bold" />
                <span>恢复正常稳态</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {METABOLIC_PERTURBATIONS.map((p) => {
                const isActive = selectedPerturbationId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-perturbation-id={p.id}
                    onClick={() => handleSelectPerturbation(p)}
                    className={`flex flex-col items-start rounded-[10px] border px-3 py-2 text-left transition active:scale-[0.99] ${
                      isActive
                        ? 'border-[#1B7F5C] bg-[#E7F4EE] shadow-xs'
                        : 'border-[#DCE5DF] bg-[#FAFDFB] hover:border-[#B9DEC9] hover:bg-white'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span
                        className={`truncate text-xs font-semibold ${
                          isActive ? 'text-[#15694B]' : 'text-[#14241E]'
                        }`}
                      >
                        {p.shortName}
                      </span>
                      {isActive && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#1B7F5C]" />
                      )}
                    </div>
                    <span className="mt-0.5 truncate text-[10.5px] text-[#7C8F87]">
                      {p.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode 2: Quiz Header Controls */}
        {mode === 'enzyme_quiz' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE5DF] pt-3.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-1 text-xs font-semibold text-[#15694B]">
                <Crosshair size={14} weight="duotone" />
                <span className="font-mono-num">
                  本轮得分：{quizCorrectCount} / {activeQuizSlots.length}
                </span>
              </span>
              <span className="font-mono-num text-xs text-[#52665E]">
                已作答 {quizAnsweredCount} / {activeQuizSlots.length} · 点击图谱上虚线高亮的「待默写 ?」限速酶节点进行核验
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetQuizSet}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
              >
                <ArrowCounterClockwise size={13} weight="bold" />
                <span>重测本组</span>
              </button>
              <button
                type="button"
                onClick={handleShuffleQuizSet}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-1.5 text-xs font-semibold text-[#15694B] transition hover:bg-[#D9EFE4]"
              >
                <Shuffle size={13} weight="bold" />
                <span>换一组 5 个限速酶</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Layout: Interactive Scientific SVG Canvas + Diagnosis / Quiz Panel */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left/Main: Interactive SVG Metabolic Network (8 cols on xl) */}
        <div className="qh-card min-w-0 flex flex-col overflow-hidden xl:col-span-8">
          {/* Map Legend Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE5DF] bg-[#FAFDFB] px-4 py-2.5">
            <span className="text-xs font-semibold text-[#14241E]">
              细胞能量代谢拓扑图谱（点击任意节点查看反应与考点）
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52665E]">
              {mode === 'perturbation' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] border"
                      style={{
                        backgroundColor: 'var(--qh-danger-bg)',
                        borderColor: 'var(--qh-danger)',
                      }}
                    />
                    <span>阻断靶点</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] border"
                      style={{
                        backgroundColor: 'var(--qh-warn-bg)',
                        borderColor: 'var(--qh-warn)',
                      }}
                    />
                    <span>上游蓄积</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] border border-dashed"
                      style={{
                        backgroundColor: 'var(--qh-surface-subtle)',
                        borderColor: 'var(--qh-ink-muted)',
                      }}
                    />
                    <span>下游通量衰减</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] border"
                      style={{
                        backgroundColor: 'var(--qh-accent-tint)',
                        borderColor: 'var(--qh-accent)',
                      }}
                    />
                    <span>激活/旁路畅通</span>
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] border border-dashed"
                      style={{
                        backgroundColor: 'var(--qh-accent-tint)',
                        borderColor: 'var(--qh-accent)',
                      }}
                    />
                    <span>待默写限速酶</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] border"
                      style={{
                        backgroundColor: 'var(--qh-accent-tint)',
                        borderColor: 'var(--qh-accent)',
                      }}
                    />
                    <span>核验正确</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px] border"
                      style={{
                        backgroundColor: 'var(--qh-danger-bg)',
                        borderColor: 'var(--qh-danger)',
                      }}
                    />
                    <span>误答已纠错</span>
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Responsive Scientific SVG */}
          <div
            className="w-full overflow-x-auto p-3"
            style={{ backgroundColor: 'var(--qh-canvas)' }}
          >
            <svg
              viewBox="0 0 1160 680"
              className="h-auto w-full min-w-[760px] select-none"
              role="img"
              aria-label="生物化学核心代谢通路交互拓扑图"
            >
              <defs>
                <marker
                  id="bio-arrow-default"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--qh-ink-muted)" />
                </marker>
                <marker
                  id="bio-arrow-muted"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="5.5"
                  markerHeight="5.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--qh-ink-muted)" />
                </marker>
                <marker
                  id="bio-arrow-accent"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--qh-accent)" />
                </marker>
                <marker
                  id="bio-arrow-warn"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--qh-warn)" />
                </marker>
                <marker
                  id="bio-arrow-danger"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--qh-danger)" />
                </marker>
              </defs>

              {/* Compartment 1: Cytosol */}
              <rect
                x="14"
                y="24"
                width="376"
                height="638"
                rx="14"
                fill="var(--qh-surface)"
                stroke="var(--qh-border)"
                strokeWidth="1.2"
              />
              <text
                x="28"
                y="45"
                fontSize="12"
                fontWeight="700"
                fill="var(--qh-ink-secondary)"
              >
                胞质 · Cytosol
              </text>
              <text
                x="76"
                y="156"
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="var(--qh-ink-muted)"
              >
                磷酸戊糖途径 (PPP)
              </text>
              <text
                x="198"
                y="45"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="var(--qh-accent-ink)"
              >
                糖酵解 ↓
              </text>
              <text
                x="326"
                y="45"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="var(--qh-ink-muted)"
              >
                糖异生 ↑
              </text>

              {/* Compartment 2: Mitochondrial Matrix */}
              <rect
                x="404"
                y="24"
                width="428"
                height="638"
                rx="14"
                fill="var(--qh-surface)"
                stroke="var(--qh-accent-border)"
                strokeWidth="1.4"
              />
              <text
                x="420"
                y="45"
                fontSize="12"
                fontWeight="700"
                fill="var(--qh-accent-ink)"
              >
                线粒体基质 · Mitochondrial Matrix
              </text>
              <text
                x="756"
                y="45"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="var(--qh-ink-muted)"
              >
                脂肪酸 β-氧化
              </text>

              {/* Subtle TCA Cycle Guide Ring */}
              <circle
                cx="642"
                cy="440"
                r="138"
                fill="none"
                stroke="var(--qh-border)"
                strokeWidth="1.2"
                strokeDasharray="4 5"
                opacity="0.7"
              />
              <text
                x="642"
                y="416"
                textAnchor="middle"
                fontSize="12.5"
                fontWeight="700"
                fill="var(--qh-ink)"
              >
                TCA 循环
              </text>
              <text
                x="642"
                y="435"
                textAnchor="middle"
                fontSize="9.8"
                fontWeight="600"
                fill="var(--qh-ink-secondary)"
              >
                3 NADH · 1 FADH₂
              </text>
              <text
                x="642"
                y="450"
                textAnchor="middle"
                fontSize="9.2"
                fill="var(--qh-ink-muted)"
              >
                1 GTP · 每轮 1 乙酰-CoA
              </text>

              {/* Compartment 3: Inner Mitochondrial Membrane / OXPHOS */}
              <rect
                x="846"
                y="24"
                width="300"
                height="638"
                rx="14"
                fill="var(--qh-surface-elevated)"
                stroke="var(--qh-border-strong)"
                strokeWidth="1.4"
              />
              <text
                x="862"
                y="45"
                fontSize="12"
                fontWeight="700"
                fill="var(--qh-ink)"
              >
                线粒体内膜 · 氧化磷酸化
              </text>
              <text
                x="994"
                y="62"
                textAnchor="middle"
                fontSize="10"
                fill="var(--qh-ink-muted)"
              >
                电子传递链 (Complex I–IV) → Δp → ATP 合酶
              </text>

              {/* Render All Edge Paths (Pass 1) */}
              <g>
                {METABOLIC_EDGES.map((edge) => {
                  const geom = computeEdgeGeometry(edge, nodeMap);
                  if (!geom) return null;
                  const style = getEdgeVisualStyle(edge);
                  return (
                    <path
                      key={edge.id}
                      d={geom.d}
                      fill="none"
                      stroke={style.stroke}
                      strokeWidth={style.strokeWidth}
                      strokeDasharray={style.strokeDasharray}
                      opacity={style.opacity}
                      markerEnd={style.marker}
                    />
                  );
                })}
              </g>

              {/* Render All Edge Label Pill Halos Above Paths (Pass 2) */}
              <g>
                {METABOLIC_EDGES.map((edge) => {
                  if (!edge.label) return null;
                  const geom = computeEdgeGeometry(edge, nodeMap);
                  if (!geom) return null;
                  const style = getEdgeVisualStyle(edge);
                  const lx = edge.labelPos ? edge.labelPos.x : geom.midX;
                  const ly = edge.labelPos ? edge.labelPos.y : geom.midY;
                  const pillW = estimateSvgLabelWidth(edge.label);
                  const labelFill =
                    style.stroke === 'var(--qh-danger)'
                      ? 'var(--qh-danger)'
                      : style.stroke === 'var(--qh-warn)'
                        ? 'var(--qh-warn)'
                        : style.stroke === 'var(--qh-accent)'
                          ? 'var(--qh-accent-ink)'
                          : 'var(--qh-ink-secondary)';
                  const pillBg =
                    edge.pathway === 'oxphos'
                      ? 'var(--qh-surface-elevated)'
                      : 'var(--qh-surface)';
                  return (
                    <g
                      key={`${edge.id}-label`}
                      opacity={Math.min(1, style.opacity + 0.16)}
                    >
                      <rect
                        x={lx - pillW / 2}
                        y={ly - 7.5}
                        width={pillW}
                        height={15}
                        rx={5}
                        fill={pillBg}
                        fillOpacity={0.95}
                        stroke="var(--qh-border)"
                        strokeWidth={0.75}
                      />
                      <text
                        x={lx}
                        y={ly + 0.5}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="9.2"
                        fontWeight="600"
                        fill={labelFill}
                      >
                        {edge.label}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Render All Interactive Nodes */}
              <g>
                {METABOLIC_NODES.map((node) => {
                  const visual = getNodeVisualStyle(node);
                  const rx = node.kind === 'metabolite' ? 16 : 8;
                  const left = node.x - node.width / 2;
                  const top = node.y - node.height / 2;
                  const displayTitle = visual.masked
                    ? '【限速酶待默写】'
                    : node.label;
                  const displaySub = visual.masked
                    ? '点击核验名称与辅酶'
                    : node.shortLabel;

                  return (
                    <g
                      key={node.id}
                      data-metabolic-node={node.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleNodeClick(node)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleNodeClick(node);
                        }
                      }}
                      style={{ cursor: 'pointer', opacity: visual.opacity }}
                    >
                      <rect
                        x={left}
                        y={top}
                        width={node.width}
                        height={node.height}
                        rx={rx}
                        fill={visual.fill}
                        stroke={visual.stroke}
                        strokeWidth={visual.strokeWidth}
                        strokeDasharray={visual.strokeDasharray}
                      />

                      {/* Rate-limiting small indicator dot */}
                      {node.isRateLimiting && !visual.masked && (
                        <circle
                          cx={left + 9}
                          cy={top + 9}
                          r="2.8"
                          fill={
                            blockedSet.has(node.id)
                              ? 'var(--qh-danger)'
                              : 'var(--qh-accent)'
                          }
                        />
                      )}

                      <text
                        x={node.x}
                        y={node.y - 2}
                        textAnchor="middle"
                        fontSize={visual.masked ? '10.5' : '11'}
                        fontWeight="700"
                        fill={visual.titleColor}
                      >
                        {displayTitle}
                      </text>
                      <text
                        x={node.x}
                        y={node.y + 12}
                        textAnchor="middle"
                        fontSize="9.2"
                        fill={visual.subColor}
                      >
                        {displaySub}
                      </text>

                      {/* Status pill badge on top-right corner */}
                      {visual.badgeText && (
                        <g>
                          <rect
                            x={left + node.width - 42}
                            y={top - 9}
                            width="44"
                            height="15"
                            rx="7.5"
                            fill={visual.badgeFill}
                          />
                          <text
                            x={left + node.width - 20}
                            y={top + 1.5}
                            textAnchor="middle"
                            fontSize="8.5"
                            fontWeight="700"
                            fill={
                              'badgeTextColor' in visual && visual.badgeTextColor
                                ? visual.badgeTextColor
                                : '#FFFFFF'
                            }
                          >
                            {visual.badgeText}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {/* Bottom Inspected Node Detail Strip */}
          {inspectedNode && (
            <div className="border-t border-[#DCE5DF] bg-[#FAFDFB] px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[11px] font-semibold text-[#15694B]">
                    <Info size={12} weight="duotone" />
                    <span>节点精析</span>
                  </span>
                  <span className="text-xs font-semibold text-[#14241E]">
                    {inspectedNode.label}
                  </span>
                  <span className="text-[11px] text-[#7C8F87]">
                    {inspectedNode.englishName}
                  </span>
                  {inspectedNode.coenzymes && (
                    <span className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[10.5px] text-[#52665E]">
                      辅酶/条件：<MathText text={inspectedNode.coenzymes} />
                    </span>
                  )}
                </div>
                {inspectedNode.isRateLimiting && (
                  <span className="rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2 py-0.5 text-[10.5px] font-semibold text-[#B4690E]">
                    关键限速 / 不可逆调节点
                  </span>
                )}
              </div>
              <div className="mt-1.5 grid grid-cols-1 gap-2 text-xs leading-relaxed text-[#52665E] md:grid-cols-2">
                <div>
                  <span className="font-semibold text-[#14241E]">生化反应：</span>
                  <MathText text={inspectedNode.reactionSummary} />
                </div>
                <div>
                  <span className="font-semibold text-[#15694B]">南大考点：</span>
                  <MathText text={inspectedNode.examTip} />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Live Diagnosis Panel (Mode 1) OR Enzyme Cloze Verification (Mode 2) */}
        <div className="space-y-4 xl:col-span-4">
          {mode === 'perturbation' ? (
            activePerturbation ? (
              <div className="qh-card flex flex-col gap-4 p-4 sm:p-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C43131]">
                      <Lightning size={12} weight="fill" />
                      <span>{activePerturbation.tag}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSavePerturbationFlashcard(activePerturbation)}
                      className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[11.5px] font-semibold transition active:scale-[0.98] ${
                        savedCardIds[activePerturbation.id]
                          ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                          : 'border-[#1B7F5C] bg-[#1B7F5C] text-white hover:bg-[#15694B]'
                      }`}
                    >
                      {savedCardIds[activePerturbation.id] ? (
                        <>
                          <CheckCircle size={13} weight="fill" />
                          <span>已存入 FSRS 生物闪卡</span>
                        </>
                      ) : (
                        <>
                          <BookmarkSimple size={13} weight="bold" />
                          <span>存入 FSRS 生物闪卡</span>
                        </>
                      )}
                    </button>
                  </div>
                  <h3 className="text-base font-semibold text-[#14241E]">
                    {activePerturbation.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#52665E]">
                    <MathText text={activePerturbation.targetSummary} />
                  </p>
                </div>

                {/* Live ATP / NADH / O2 / Extra Delta Cards */}
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      activePerturbation.metrics.atp,
                      activePerturbation.metrics.nadh,
                      activePerturbation.metrics.o2,
                      activePerturbation.metrics.extra,
                    ] as MetabolicDeltaMetric[]
                  ).map((metric) => {
                    const tone = getDeltaTone(metric.direction);
                    return (
                      <div
                        key={metric.label}
                        className="rounded-[11px] border border-[#DCE5DF] bg-[#FAFDFB] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-medium text-[#52665E]">
                            {metric.label}
                          </span>
                          {tone.icon}
                        </div>
                        <div className="mt-1.5">
                          <span
                            className={`font-mono-num inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone.badgeClass}`}
                          >
                            {metric.badge}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#52665E]">
                          <MathText text={metric.detail} />
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* KaTeX Mechanism Chain (Wrappable Multi-Step Flow — Zero Horizontal Clipping) */}
                <div className="rounded-[11px] border border-[#DCE5DF] bg-[#F7F9F7] p-3">
                  <div className="text-[11px] font-semibold text-[#52665E]">
                    核心机理推导链
                  </div>
                  <div
                    data-mechanism-chain="true"
                    className="mt-2 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1.5 rounded-[9px] border border-[#DCE5DF] bg-white px-2.5 py-2 text-[11.5px] leading-snug text-[#14241E]"
                  >
                    {activePerturbation.mechanismSteps.map((stepExpr, idx) => (
                      <React.Fragment key={idx}>
                        {idx > 0 && (
                          <ArrowRight
                            size={12}
                            weight="bold"
                            aria-hidden="true"
                            className="shrink-0 text-[#1B7F5C]"
                          />
                        )}
                        <span className="inline-flex items-center rounded-[6px] border border-[#DCE5DF] bg-[#FAFDFB] px-2 py-0.5">
                          <MathText text={stepExpr} />
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#14241E]">
                    <MathText text={activePerturbation.diagnosisMarkdown} />
                  </p>
                </div>

                {/* NJU Exam Trap Callout */}
                <div className="rounded-[11px] border border-[#F2D6A2] bg-[#FEF6E7] p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B4690E]">
                    <Warning size={14} weight="fill" className="shrink-0" />
                    <span>南大真题高频陷阱辨析</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#14241E]">
                    <MathText text={activePerturbation.njuExamTrap} />
                  </p>
                </div>
              </div>
            ) : (
              <div className="qh-card space-y-3 p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#14241E]">
                  <CheckCircle size={18} weight="duotone" className="text-[#1B7F5C]" />
                  <span>当前处于正常有氧代谢稳态</span>
                </div>
                <p className="text-xs leading-relaxed text-[#52665E]">
                  1 分子葡萄糖经胞质糖酵解、线粒体 PDH 与两轮 TCA 循环彻底氧化，共生成 <MathText text="$10\,\text{NADH} + 2\,\text{FADH}_2 + 4\,\text{ATP}$" />（底物水平磷酸化），经氧化磷酸化现代 P/O 口径净产 <MathText text="$30\sim 32\,\text{ATP}$" />。
                </p>
                <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] p-3 text-xs leading-relaxed text-[#15694B]">
                  请在上方任选一个经典生化微扰（如寡霉素、2,4-DNP、氰化物或高 F-2,6-BP），实时观察阻断点、上游代谢物蓄积与耗氧量变化。
                </div>
              </div>
            )
          ) : (
            /* Mode 2: Enzyme Cloze Interactive Verification Panel */
            <div className="qh-card flex flex-col gap-4 p-4 sm:p-5">
              {/* 5 Masked Slot Pills */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#14241E]">
                    本轮 5 个挖空限速酶节点
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-[#15694B]">
                    正确 {quizCorrectCount} / {activeQuizSlots.length}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {activeQuizSlots.map((slot, idx) => {
                    const ans = quizAnswers[slot.id];
                    const isCurrent = currentQuizSlot?.id === slot.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setSelectedQuizSlotId(slot.id)}
                        className={`font-mono-num flex items-center justify-center gap-1 rounded-[8px] border py-1.5 text-xs font-semibold transition ${
                          ans?.isCorrect
                            ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                            : ans && !ans.isCorrect
                              ? 'border-[#F3BEBE] bg-[#FCECEC] text-[#C43131]'
                              : isCurrent
                                ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                                : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#B9DEC9]'
                        }`}
                      >
                        <span>#{idx + 1}</span>
                        {ans?.isCorrect && <CheckCircle size={12} weight="fill" />}
                        {ans && !ans.isCorrect && <XCircle size={12} weight="fill" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {currentQuizSlot && (
                <div className="space-y-3 border-t border-[#DCE5DF] pt-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
                      {currentQuizSlot.pathwayLabel}
                    </span>
                    <span className="text-[11px] text-[#7C8F87]">
                      图谱已高亮对应空位
                    </span>
                  </div>

                  <p className="text-sm font-medium leading-relaxed text-[#14241E]">
                    <MathText text={currentQuizSlot.prompt} />
                  </p>

                  <div className="rounded-[9px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-2 text-[11.5px] text-[#52665E]">
                    <span className="font-semibold text-[#14241E]">辅酶/反应线索：</span>
                    <MathText text={currentQuizSlot.coenzymeHint} />
                  </div>

                  {/* 4 Choice Buttons */}
                  <div className="space-y-2">
                    {currentQuizOptions.map((option) => {
                      const ans = quizAnswers[currentQuizSlot.id];
                      const isCorrectOption = option === currentQuizSlot.correctOption;
                      const isChosen = ans?.selectedOption === option;

                      let btnClass =
                        'border-[#DCE5DF] bg-white text-[#14241E] hover:border-[#1B7F5C] hover:bg-[#FAFDFB]';
                      if (ans) {
                        if (isCorrectOption) {
                          btnClass =
                            'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B] font-semibold';
                        } else if (isChosen && !isCorrectOption) {
                          btnClass =
                            'border-[#C43131] bg-[#FCECEC] text-[#C43131] font-semibold';
                        } else {
                          btnClass =
                            'border-[#DCE5DF] bg-[#F7F9F7] text-[#7C8F87] opacity-70';
                        }
                      }

                      return (
                        <button
                          key={option}
                          type="button"
                          disabled={Boolean(ans)}
                          onClick={() => handleAnswerQuizSlot(currentQuizSlot, option)}
                          className={`flex w-full items-center justify-between gap-2 rounded-[10px] border px-3.5 py-2.5 text-left text-xs transition ${btnClass}`}
                        >
                          <span>{option}</span>
                          {ans && isCorrectOption && (
                            <CheckCircle size={15} weight="fill" className="shrink-0 text-[#1B7F5C]" />
                          )}
                          {ans && isChosen && !isCorrectOption && (
                            <XCircle size={15} weight="fill" className="shrink-0 text-[#C43131]" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Instant Feedback + Flashcard Save */}
                  {quizAnswers[currentQuizSlot.id] && (
                    <div
                      className={`space-y-2.5 rounded-[11px] border p-3.5 ${
                        quizAnswers[currentQuizSlot.id].isCorrect
                          ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                          : 'border-[#F3BEBE] bg-[#FCECEC]'
                      }`}
                    >
                      <div
                        className={`flex items-center justify-between gap-2 text-xs font-semibold ${
                          quizAnswers[currentQuizSlot.id].isCorrect
                            ? 'text-[#15694B]'
                            : 'text-[#C43131]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {quizAnswers[currentQuizSlot.id].isCorrect ? (
                            <CheckCircle size={15} weight="fill" />
                          ) : (
                            <XCircle size={15} weight="fill" />
                          )}
                          <span>
                            {quizAnswers[currentQuizSlot.id].isCorrect
                              ? '默写准确！节点已在图谱中点亮'
                              : `正确限速酶：${currentQuizSlot.correctOption}`}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSaveEnzymeFlashcard(currentQuizSlot)}
                          className="inline-flex items-center gap-1 rounded-[7px] border border-[#B9DEC9] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#15694B] transition hover:bg-[#FAFDFB]"
                        >
                          <BookmarkSimple size={12} weight="bold" />
                          <span>
                            {savedCardIds[currentQuizSlot.id] ? '已存闪卡' : '存 FSRS 闪卡'}
                          </span>
                        </button>
                      </div>
                      <p className="text-xs leading-relaxed text-[#14241E]">
                        <MathText text={currentQuizSlot.explanation} />
                      </p>
                    </div>
                  )}

                  {/* Completion Summary */}
                  {quizAnsweredCount === activeQuizSlots.length && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[11px] border border-[#B9DEC9] bg-[#FAFDFB] p-3">
                      <div className="text-xs font-semibold text-[#14241E]">
                        本轮完成：
                        <span className="font-mono-num ml-1 text-[#15694B]">
                          {quizCorrectCount} / {activeQuizSlots.length}
                        </span>
                        （正确率{' '}
                        <span className="font-mono-num">
                          {Math.round((quizCorrectCount / activeQuizSlots.length) * 100)}%
                        </span>
                        ）
                      </div>
                      <button
                        type="button"
                        onClick={handleShuffleQuizSet}
                        className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1B7F5C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#15694B]"
                      >
                        <Shuffle size={13} weight="bold" />
                        <span>挑战下一组</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
