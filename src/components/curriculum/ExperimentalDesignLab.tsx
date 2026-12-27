import React, { useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  BookmarkSimple,
  CheckCircle,
  ClipboardText,
  Cpu,
  Dna,
  Eye,
  EyeSlash,
  Flask,
  ListChecks,
  Microscope,
  Package,
  Sparkle,
  WarningCircle,
} from '@phosphor-icons/react';
import { EXPERIMENTAL_DESIGN_SCENARIOS } from '../../data/bioPathwayData';
import { gradeAnswer } from '../../services/aiAgent';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  AiRuntimeAttribution,
  ExperimentalDesignScenario,
  Question,
} from '../../types';
import { MathText } from '../common/MathText';

type ScenarioCategoryFilter = 'all' | ExperimentalDesignScenario['category'];

interface FiveStepDraft {
  hypothesis: string;
  controls: string;
  techniques: string;
  expectedResults: string;
  troubleshooting: string;
}

interface StepScoreBreakdown {
  key: keyof FiveStepDraft;
  stepNum: string;
  label: string;
  filled: boolean;
  charCount: number;
  points: number;
  maxPoints: number;
}

interface ExperimentalGradingResult {
  totalScore: number;
  matchedKeywords: string[];
  missedKeywords: string[];
  stepBreakdown: StepScoreBreakdown[];
  feedback: string;
  aiStepNotes?: string[];
  attribution: AiRuntimeAttribution;
}

const EMPTY_DRAFT: FiveStepDraft = {
  hypothesis: '',
  controls: '',
  techniques: '',
  expectedResults: '',
  troubleshooting: '',
};

const STEP_META: Array<{
  key: keyof FiveStepDraft;
  stepNum: string;
  label: string;
  placeholder: string;
  maxPoints: number;
}> = [
  {
    key: 'hypothesis',
    stepNum: '①',
    label: '科学假说',
    placeholder: '用一句可证伪的因果陈述明确“谁直接调控/互作谁、依赖什么元件或位点、产生何种分子表型”……',
    maxPoints: 15,
  },
  {
    key: 'controls',
    stepNum: '②',
    label: '阳性 / 阴性对照',
    placeholder: '列出阳性对照、阴性对照（如 IgG / 空载 / 同义或点突变对照 / DMSO 溶剂对照）及定量内参（Input / REN / GAPDH）……',
    maxPoints: 25,
  },
  {
    key: 'techniques',
    stepNum: '③',
    label: '核心实验技术选型',
    placeholder: '分条写清体内与体外互补技术路线、关键试剂/突变体构建与核心实验步骤（可点击上方推荐技术标签快速插入）……',
    maxPoints: 25,
  },
  {
    key: 'expectedResults',
    stepNum: '④',
    label: '预期电泳 / qPCR / 免疫荧光图谱',
    placeholder: '描述各实验组与对照组在条带迁移、相对定量柱状图或共聚焦共定位图像上的可观测差异……',
    maxPoints: 20,
  },
  {
    key: 'troubleshooting',
    stepNum: '⑤',
    label: '误差与假阳性排除',
    placeholder: '针对间接互作、脱靶效应、自激活、标签遮蔽、细胞裂解假分泌等南大必考追问，给出对应排除措施与生物学重复……',
    maxPoints: 15,
  },
];

const CATEGORY_LABELS: Record<ScenarioCategoryFilter, string> = {
  all: '全部真题模型',
  molecular: '分子生物学',
  biochemistry: '生物化学',
  cell_biology: '细胞生物学',
};

function evaluateFiveStepLocally(
  scenario: ExperimentalDesignScenario,
  draft: FiveStepDraft
): {
  localScore: number;
  matchedKeywords: string[];
  missedKeywords: string[];
  stepBreakdown: StepScoreBreakdown[];
  localFeedback: string;
} {
  const combinedLower = [
    draft.hypothesis,
    draft.controls,
    draft.techniques,
    draft.expectedResults,
    draft.troubleshooting,
  ]
    .join('\n')
    .toLowerCase();

  const matchedKeywords: string[] = [];
  const missedKeywords: string[] = [];
  for (const kw of scenario.scoringKeywords) {
    if (combinedLower.includes(kw.toLowerCase())) {
      matchedKeywords.push(kw);
    } else {
      missedKeywords.push(kw);
    }
  }

  const stepBreakdown: StepScoreBreakdown[] = STEP_META.map((step) => {
    const raw = draft[step.key].trim();
    const charCount = raw.length;
    const filled = charCount >= 8;
    let ratio = 0;
    if (charCount >= 42) ratio = 1;
    else if (charCount >= 22) ratio = 0.78;
    else if (charCount >= 8) ratio = 0.5;
    else if (charCount > 0) ratio = 0.2;
    return {
      key: step.key,
      stepNum: step.stepNum,
      label: step.label,
      filled,
      charCount,
      points: Math.round(step.maxPoints * ratio * 0.5),
      maxPoints: step.maxPoints,
    };
  });

  // 50% structural completeness across 5 steps + 50% core NJU rubric keyword coverage
  const structurePoints = stepBreakdown.reduce((sum, s) => sum + s.points, 0);
  const kwRatio =
    scenario.scoringKeywords.length > 0
      ? matchedKeywords.length / scenario.scoringKeywords.length
      : 0;
  const keywordPoints = Math.round(kwRatio * 50);
  const localScore = Math.max(0, Math.min(100, structurePoints + keywordPoints));

  const missingSteps = stepBreakdown
    .filter((s) => !s.filled)
    .map((s) => `${s.stepNum}${s.label}`);

  const feedbackParts: string[] = [];
  feedbackParts.push(
    `离线采分引擎已核对 ${scenario.scoringKeywords.length} 项南大实验设计核心采分词，命中 ${matchedKeywords.length} 项（关键词覆盖率 ${Math.round(kwRatio * 100)}%）。`
  );
  if (missingSteps.length > 0) {
    feedbackParts.push(`尚未充分展开的步骤：${missingSteps.join('、')}。`);
  } else {
    feedbackParts.push('5 步答题框架完整，具备南大生物学压轴题的标准结构意识。');
  }
  if (missedKeywords.length > 0) {
    feedbackParts.push(
      `建议优先补齐高频采分要点：${missedKeywords.slice(0, 6).join('、')}。`
    );
  }

  return {
    localScore,
    matchedKeywords,
    missedKeywords,
    stepBreakdown,
    localFeedback: feedbackParts.join(' '),
  };
}

function renderEngineAttributionBadge(attr: AiRuntimeAttribution) {
  const latency =
    typeof attr.latencyMs === 'number' && attr.latencyMs > 0
      ? attr.latencyMs >= 1000
        ? ` · ${(attr.latencyMs / 1000).toFixed(1)}s`
        : ` · ${Math.round(attr.latencyMs)}ms`
      : '';

  if (attr.isLiveExternal) {
    const label =
      attr.engine === 'gemini_api'
        ? `真实 Gemini (${attr.model})`
        : attr.engine === 'gemini_cli'
          ? `真实 Gemini CLI (${attr.model})`
          : `真实 OpenAI (${attr.model})`;
    return (
      <span
        data-exp-attribution="live"
        className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]"
      >
        <Sparkle size={11} weight="fill" />
        <span>
          {label}
          {latency}
        </span>
      </span>
    );
  }

  if (attr.fallbackReason) {
    const shortReason =
      attr.fallbackReason.length > 32
        ? `${attr.fallbackReason.slice(0, 32)}…`
        : attr.fallbackReason;
    return (
      <span
        data-exp-attribution="fallback"
        title={attr.fallbackReason}
        className="inline-flex items-center gap-1 rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B4690E]"
      >
        <WarningCircle size={11} weight="fill" />
        <span>离线采分兜底（{shortReason}）</span>
      </span>
    );
  }

  return (
    <span
      data-exp-attribution="builtin"
      className="inline-flex items-center gap-1 rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#52665E]"
    >
      <Cpu size={11} weight="duotone" />
      <span>内置离线采分引擎{latency}</span>
    </span>
  );
}

export const ExperimentalDesignLab: React.FC = () => {
  const {
    state,
    installedArsenalPacks,
    installArsenalPack,
    extraExperimentalScenarios,
    saveAiSnippetToFlashcard,
  } = useStudyStore();

  const [categoryFilter, setCategoryFilter] =
    useState<ScenarioCategoryFilter>('all');
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    EXPERIMENTAL_DESIGN_SCENARIOS[0].id
  );
  const [draftsByScenario, setDraftsByScenario] = useState<
    Record<string, FiveStepDraft>
  >({});
  const [gradingByScenario, setGradingByScenario] = useState<
    Record<string, ExperimentalGradingResult>
  >({});
  const [revealedRubricIds, setRevealedRubricIds] = useState<
    Record<string, boolean>
  >({});
  const [savedCardIds, setSavedCardIds] = useState<Record<string, boolean>>({});
  const [isGrading, setIsGrading] = useState(false);
  const [isLoadingFullPack, setIsLoadingFullPack] = useState(false);

  const isExp20Installed = installedArsenalPacks.includes('nju_bio_exp_20');

  const allScenarios = useMemo<ExperimentalDesignScenario[]>(() => {
    if (!extraExperimentalScenarios || extraExperimentalScenarios.length === 0) {
      return EXPERIMENTAL_DESIGN_SCENARIOS;
    }
    const seenIds = new Set(EXPERIMENTAL_DESIGN_SCENARIOS.map((s) => s.id));
    const additions = extraExperimentalScenarios.filter((s) => !seenIds.has(s.id));
    return additions.length > 0
      ? [...EXPERIMENTAL_DESIGN_SCENARIOS, ...additions]
      : EXPERIMENTAL_DESIGN_SCENARIOS;
  }, [extraExperimentalScenarios]);

  const filteredScenarios = useMemo(() => {
    if (categoryFilter === 'all') return allScenarios;
    return allScenarios.filter((s) => s.category === categoryFilter);
  }, [allScenarios, categoryFilter]);

  const activeScenario: ExperimentalDesignScenario = useMemo(() => {
    return (
      filteredScenarios.find((s) => s.id === selectedScenarioId) ??
      allScenarios.find((s) => s.id === selectedScenarioId) ??
      filteredScenarios[0] ??
      allScenarios[0]
    );
  }, [filteredScenarios, allScenarios, selectedScenarioId]);

  const handleLoadFullExpPack = async () => {
    if (isLoadingFullPack) return;
    setIsLoadingFullPack(true);
    try {
      await installArsenalPack('nju_bio_exp_20');
    } finally {
      setIsLoadingFullPack(false);
    }
  };

  const currentDraft: FiveStepDraft =
    draftsByScenario[activeScenario.id] ?? EMPTY_DRAFT;
  const currentGrading: ExperimentalGradingResult | undefined =
    gradingByScenario[activeScenario.id];
  const isRubricRevealed = Boolean(revealedRubricIds[activeScenario.id]);

  // Live lightweight keyword coverage preview while drafting
  const livePreview = useMemo(
    () => evaluateFiveStepLocally(activeScenario, currentDraft),
    [activeScenario, currentDraft]
  );

  const hasAnyInput = useMemo(
    () => Object.values(currentDraft).some((v) => v.trim().length > 0),
    [currentDraft]
  );

  const updateStepField = (key: keyof FiveStepDraft, value: string) => {
    setDraftsByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: {
        ...(prev[activeScenario.id] ?? EMPTY_DRAFT),
        [key]: value,
      },
    }));
  };

  const appendTechniqueChip = (tech: string) => {
    const existing = currentDraft.techniques.trim();
    if (existing.includes(tech)) return;
    const next = existing ? `${existing}\n- ${tech}：` : `- ${tech}：`;
    updateStepField('techniques', next);
  };

  const handleClearDraft = () => {
    setDraftsByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: { ...EMPTY_DRAFT },
    }));
    setGradingByScenario((prev) => {
      const next = { ...prev };
      delete next[activeScenario.id];
      return next;
    });
  };

  const handleGradeSubmission = async () => {
    if (!hasAnyInput || isGrading) return;
    setIsGrading(true);
    const started = Date.now();
    try {
      const local = evaluateFiveStepLocally(activeScenario, currentDraft);

      // Pure offline mode -> instant deterministic rubric grading with honest attribution
      if (state.aiConfig.provider === 'builtin') {
        const result: ExperimentalGradingResult = {
          totalScore: local.localScore,
          matchedKeywords: local.matchedKeywords,
          missedKeywords: local.missedKeywords,
          stepBreakdown: local.stepBreakdown,
          feedback: local.localFeedback,
          attribution: {
            engine: 'builtin',
            model: 'NJU-5Step-Rubric-Engine',
            isLiveExternal: false,
            latencyMs: Math.max(1, Date.now() - started),
            timestamp: new Date().toISOString(),
          },
        };
        setGradingByScenario((prev) => ({
          ...prev,
          [activeScenario.id]: result,
        }));
        return;
      }

      // Live external AI mode -> combine with deterministic keyword audit
      const assembledAnswer = STEP_META.map(
        (step) =>
          `${step.stepNum} ${step.label}：${currentDraft[step.key].trim() || '（未作答）'}`
      ).join('\n');

      const syntheticQuestion: Question = {
        id: `exp-q-${activeScenario.id}`,
        courseId: 'course-nju-bio',
        nodeId: 'node-bio-10',
        type: 'short_answer',
        subjectKind: 'biology',
        prompt: `${activeScenario.title}\n背景：${activeScenario.background}\n设问：${activeScenario.targetQuestion}`,
        correctAnswer: [
          `① 科学假说：${activeScenario.modelAnswer.hypothesis}`,
          `② 对照设置：${activeScenario.modelAnswer.controls}`,
          `③ 核心技术：${activeScenario.modelAnswer.techniques}`,
          `④ 预期图谱：${activeScenario.modelAnswer.expectedResults}`,
          `⑤ 假阳性排除：${activeScenario.modelAnswer.troubleshooting}`,
        ].join('\n'),
        rubricKeywords: activeScenario.scoringKeywords,
        gradingRubric: [
          '① 科学假说清晰可证伪（15分）',
          '② 阳性/阴性对照与内参完备（25分）',
          '③ 核心实验技术选型精准且体内外互补（25分）',
          '④ 预期电泳/qPCR/免疫荧光图谱具体（20分）',
          '⑤ 误差与假阳性排除严谨（15分）',
        ],
        explanation: activeScenario.modelAnswer.troubleshooting,
        difficulty: activeScenario.difficulty === '压轴' ? 5 : 4,
      };

      const aiRecord = await gradeAnswer(
        syntheticQuestion,
        assembledAnswer,
        state.aiConfig
      );

      const attribution: AiRuntimeAttribution = aiRecord.attribution ?? {
        engine: 'builtin',
        model: 'NJU-5Step-Rubric-Engine',
        isLiveExternal: false,
        latencyMs: Math.max(1, Date.now() - started),
        timestamp: new Date().toISOString(),
      };

      const finalScore = attribution.isLiveExternal
        ? aiRecord.score
        : local.localScore;

      setGradingByScenario((prev) => ({
        ...prev,
        [activeScenario.id]: {
          totalScore: finalScore,
          matchedKeywords: local.matchedKeywords,
          missedKeywords: local.missedKeywords,
          stepBreakdown: local.stepBreakdown,
          feedback: attribution.isLiveExternal
            ? aiRecord.aiFeedback
            : local.localFeedback,
          aiStepNotes: attribution.isLiveExternal
            ? aiRecord.stepBreakdown
            : undefined,
          attribution,
        },
      }));
    } finally {
      setIsGrading(false);
    }
  };

  const handleSaveScenarioFlashcard = (scenario: ExperimentalDesignScenario) => {
    saveAiSnippetToFlashcard({
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-10',
      front: `【南大实验设计 5 步模板】${scenario.title}`,
      back: [
        `核心技术：${scenario.recommendedTechniques.join(' + ')}`,
        `① 假说：${scenario.modelAnswer.hypothesis}`,
        `② 对照：${scenario.modelAnswer.controls}`,
        `⑤ 避坑：${scenario.modelAnswer.troubleshooting}`,
      ].join('\n'),
      deck: 'bio_term',
    });
    setSavedCardIds((prev) => ({ ...prev, [scenario.id]: true }));
  };

  return (
    <div className="space-y-5" data-bio-exp-lab="true">
      {/* Header + Category Filters */}
      <div className="qh-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#15694B]">
                <Microscope size={13} weight="duotone" />
                <span>南大 634 / 852 压轴实验设计 5 步规范</span>
              </span>
              <span
                data-testid="exp-lab-scenario-count"
                className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] text-[#52665E]"
              >
                {allScenarios.length} 大高频考题范式
              </span>
              {isExp20Installed && allScenarios.length >= 20 ? (
                <span
                  data-testid="exp-lab-full20-badge"
                  className="inline-flex items-center gap-1 rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-[10.5px] font-semibold text-white"
                >
                  <CheckCircle size={11} weight="fill" />
                  <span>已解锁全部 20 套实验设计全案</span>
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="exp-lab-load-20-btn"
                  disabled={isLoadingFullPack}
                  onClick={() => void handleLoadFullExpPack()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 px-3 py-0.5 text-[11px] font-semibold text-white shadow-xs transition active:scale-[0.98]"
                >
                  {isLoadingFullPack ? (
                    <ArrowsClockwise size={12} className="animate-spin" />
                  ) : (
                    <Package size={12} weight="duotone" />
                  )}
                  <span>
                    {isLoadingFullPack
                      ? '正在懒加载 14 套扩展全案...'
                      : '加载全部 20 套实验设计全案'}
                  </span>
                </button>
              )}
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-[#14241E]">
              生物学实验设计 5 步训练舱
            </h2>
            <p className="text-xs leading-relaxed text-[#52665E]">
              严格按「① 科学假说 → ② 阳性/阴性对照 → ③ 核心技术选型 → ④ 预期图谱 → ⑤ 误差与假阳性排除」结构作答，支持实时采分点追踪、外部 AI / 离线双擎诚实批改与一键对照南大标准评分细则。
            </p>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              ['all', 'molecular', 'biochemistry', 'cell_biology'] as ScenarioCategoryFilter[]
            ).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat);
                    const nextList =
                      cat === 'all'
                        ? allScenarios
                        : allScenarios.filter((s) => s.category === cat);
                    if (
                      nextList.length > 0 &&
                      !nextList.some((s) => s.id === selectedScenarioId)
                    ) {
                      setSelectedScenarioId(nextList[0].id);
                    }
                  }}
                  className={`rounded-[9px] border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                      : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#B9DEC9] hover:text-[#14241E]'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Case Selector Strip (6 Base -> 20 Full Arsenal Cases) */}
        <div className="mt-4 grid max-h-[340px] grid-cols-1 gap-2 overflow-y-auto border-t border-[#DCE5DF] pt-3.5 pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {filteredScenarios.map((scenario, idx) => {
            const isActive = scenario.id === activeScenario.id;
            const graded = gradingByScenario[scenario.id];
            return (
              <button
                key={scenario.id}
                type="button"
                data-exp-scenario={scenario.id}
                onClick={() => setSelectedScenarioId(scenario.id)}
                className={`flex flex-col items-start rounded-[11px] border p-3 text-left transition active:scale-[0.99] ${
                  isActive
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] shadow-xs'
                    : 'border-[#DCE5DF] bg-[#FAFDFB] hover:border-[#B9DEC9] hover:bg-white'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15694B]">
                    {scenario.category === 'molecular' ? (
                      <Dna size={13} weight="duotone" />
                    ) : scenario.category === 'biochemistry' ? (
                      <Flask size={13} weight="duotone" />
                    ) : (
                      <Microscope size={13} weight="duotone" />
                    )}
                    <span className="font-mono-num">
                      CASE {String(idx + 1).padStart(2, '0')} · {CATEGORY_LABELS[scenario.category]}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {graded && (
                      <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-[#15694B]">
                        {graded.totalScore} 分
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        scenario.difficulty === '压轴'
                          ? 'border border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                          : 'border border-[#DCE5DF] bg-white text-[#52665E]'
                      }`}
                    >
                      {scenario.difficulty}
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 line-clamp-2 text-xs font-semibold leading-snug text-[#14241E]">
                  {scenario.title}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Workspace: Left Case Brief + 5-Step Scaffold (7 cols) | Right Rubric & Grading (5 cols) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Case Stem + 5-Step Input Scaffold */}
        <div className="space-y-4 xl:col-span-7">
          {/* Scenario Stem Card */}
          <div className="qh-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
                  {CATEGORY_LABELS[activeScenario.category]}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    activeScenario.difficulty === '压轴'
                      ? 'border border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                      : 'border border-[#DCE5DF] bg-[#EFF4F0] text-[#52665E]'
                  }`}
                >
                  难度：{activeScenario.difficulty}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleSaveScenarioFlashcard(activeScenario)}
                className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[11.5px] font-semibold transition ${
                  savedCardIds[activeScenario.id]
                    ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#14241E] hover:border-[#B9DEC9] hover:bg-[#FAFDFB]'
                }`}
              >
                {savedCardIds[activeScenario.id] ? (
                  <>
                    <CheckCircle size={13} weight="fill" className="text-[#1B7F5C]" />
                    <span>已存 FSRS 实验闪卡</span>
                  </>
                ) : (
                  <>
                    <BookmarkSimple size={13} weight="bold" />
                    <span>存入 FSRS 实验闪卡</span>
                  </>
                )}
              </button>
            </div>

            <h3 className="text-base font-semibold leading-snug text-[#14241E]">
              {activeScenario.title}
            </h3>

            <div className="rounded-[11px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 text-xs leading-relaxed text-[#14241E]">
              <div className="mb-1 text-[11px] font-semibold text-[#52665E]">
                实验背景材料
              </div>
              <MathText text={activeScenario.background} />
            </div>

            <div className="rounded-[11px] border border-[#B9DEC9] bg-[#E7F4EE] p-3.5 text-xs leading-relaxed text-[#14241E]">
              <div className="mb-1 text-[11px] font-semibold text-[#15694B]">
                核心命题要求
              </div>
              <MathText text={activeScenario.targetQuestion} />
            </div>

            {/* Recommended Techniques Chips */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#52665E]">
                推荐核心技术选型（点击可快速插入「③ 核心实验技术选型」作答框）：
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeScenario.recommendedTechniques.map((tech) => (
                  <button
                    key={tech}
                    type="button"
                    onClick={() => appendTechniqueChip(tech)}
                    className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#14241E] transition hover:border-[#1B7F5C] hover:bg-[#E7F4EE] hover:text-[#15694B]"
                  >
                    + {tech}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5-Step Structured Scaffold Form */}
          <div className="qh-card space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE5DF] pb-3">
              <div className="flex items-center gap-2">
                <ClipboardText size={16} weight="duotone" className="text-[#1B7F5C]" />
                <span className="text-sm font-semibold text-[#14241E]">
                  南大生物学 5 步结构化作答舱
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] text-[#52665E]">
                  采分词实时命中 {livePreview.matchedKeywords.length} /{' '}
                  {activeScenario.scoringKeywords.length}
                </span>
                <button
                  type="button"
                  onClick={handleClearDraft}
                  disabled={!hasAnyInput}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52665E] transition hover:bg-[#EFF4F0] disabled:opacity-45"
                >
                  <ArrowCounterClockwise size={12} weight="bold" />
                  <span>清空</span>
                </button>
              </div>
            </div>

            <div className="space-y-3.5">
              {STEP_META.map((step) => {
                const value = currentDraft[step.key];
                const charLen = value.trim().length;
                return (
                  <div key={step.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`exp-${activeScenario.id}-${step.key}`}
                        className="flex items-center gap-1.5 text-xs font-semibold text-[#14241E]"
                      >
                        <span className="font-mono-num inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#E7F4EE] text-[11px] font-bold text-[#15694B]">
                          {step.stepNum}
                        </span>
                        <span>{step.label}</span>
                      </label>
                      <span className="font-mono-num text-[11px] text-[#7C8F87]">
                        配分 {step.maxPoints} 分 · {charLen} 字
                      </span>
                    </div>
                    <textarea
                      id={`exp-${activeScenario.id}-${step.key}`}
                      rows={step.key === 'techniques' || step.key === 'controls' ? 3 : 2}
                      value={value}
                      onChange={(e) => updateStepField(step.key, e.target.value)}
                      placeholder={step.placeholder}
                      className="qh-focus-ring w-full resize-y rounded-[10px] border border-[#DCE5DF] bg-[#FAFDFB] px-3 py-2 text-xs leading-relaxed text-[#14241E] placeholder:text-[#7C8F87]"
                    />
                  </div>
                );
              })}
            </div>

            {/* Submit & Reveal Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DCE5DF] pt-3.5">
              <button
                type="button"
                data-exp-reveal-rubric="true"
                onClick={() =>
                  setRevealedRubricIds((prev) => ({
                    ...prev,
                    [activeScenario.id]: !prev[activeScenario.id],
                  }))
                }
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-semibold text-[#14241E] transition hover:border-[#B9DEC9] hover:bg-[#FAFDFB]"
              >
                {isRubricRevealed ? (
                  <>
                    <EyeSlash size={15} weight="duotone" />
                    <span>收起南大 5 步标准评分细则</span>
                  </>
                ) : (
                  <>
                    <Eye size={15} weight="duotone" />
                    <span>一键展开南大 5 步标准评分细则</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-exp-submit-grade="true"
                disabled={!hasAnyInput || isGrading}
                onClick={() => void handleGradeSubmission()}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#15694B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ListChecks size={15} weight="bold" />
                <span>
                  {isGrading
                    ? '正在按南大 5 步标准批改…'
                    : state.aiConfig.provider === 'builtin'
                      ? '提交离线采分引擎批改'
                      : '提交 AI + 采分词双擎批改'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Grading Diagnostic Panel + Standard 5-Step Rubric */}
        <div className="space-y-4 xl:col-span-5">
          {/* Live Keyword Matrix & Grading Result */}
          <div className="qh-card space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#14241E]">
                采分点雷达与诚实批改报告
              </span>
              {currentGrading ? (
                renderEngineAttributionBadge(currentGrading.attribution)
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                  <Cpu size={11} weight="duotone" />
                  <span>
                    {state.aiConfig.provider === 'builtin'
                      ? '当前：内置离线采分引擎'
                      : `当前：外部 ${state.aiConfig.provider}`}
                  </span>
                </span>
              )}
            </div>

            {currentGrading ? (
              <div className="space-y-3.5">
                {/* Score Hero */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE] px-4 py-3">
                  <div>
                    <div className="text-[11px] font-semibold text-[#15694B]">
                      本案综合得分（满分 100）
                    </div>
                    <div className="mt-0.5 text-xs text-[#52665E]">
                      命中{' '}
                      <span className="font-mono-num font-semibold text-[#14241E]">
                        {currentGrading.matchedKeywords.length} /{' '}
                        {activeScenario.scoringKeywords.length}
                      </span>{' '}
                      个核心采分关键词
                    </div>
                  </div>
                  <div className="font-mono-num text-3xl font-bold text-[#15694B]">
                    {currentGrading.totalScore}
                  </div>
                </div>

                {/* 5-Step Completion Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {currentGrading.stepBreakdown.map((step) => (
                    <div
                      key={step.key}
                      className={`rounded-[9px] border px-2 py-2 text-center ${
                        step.filled
                          ? 'border-[#B9DEC9] bg-[#FAFDFB]'
                          : 'border-[#F2D6A2] bg-[#FEF6E7]'
                      }`}
                    >
                      <div className="font-mono-num text-xs font-bold text-[#14241E]">
                        {step.stepNum}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-[#52665E]">
                        {step.label.slice(0, 4)}
                      </div>
                      <div
                        className={`mt-1 text-[10px] font-semibold ${
                          step.filled ? 'text-[#15694B]' : 'text-[#B4690E]'
                        }`}
                      >
                        {step.filled ? '已作答' : '待补全'}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Feedback Text */}
                <div className="rounded-[11px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 text-xs leading-relaxed text-[#14241E]">
                  <MathText text={currentGrading.feedback} />
                </div>

                {currentGrading.aiStepNotes &&
                  currentGrading.aiStepNotes.length > 0 && (
                    <div className="space-y-1.5 rounded-[11px] border border-[#B9DEC9] bg-[#FAFDFB] p-3">
                      <div className="text-[11px] font-semibold text-[#15694B]">
                        逐项改进建议
                      </div>
                      <ul className="space-y-1 text-xs leading-relaxed text-[#14241E]">
                        {currentGrading.aiStepNotes.map((note, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="font-mono-num mt-0.5 text-[10.5px] font-semibold text-[#1B7F5C]">
                              {i + 1}.
                            </span>
                            <MathText text={note} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            ) : (
              <div className="rounded-[11px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 text-xs leading-relaxed text-[#52665E]">
                在左侧按 5 步框架完成作答后点击「提交批改」，即可获得采分词核验、结构完整度诊断与诚实引擎溯源反馈；也可随时点击「一键展开南大 5 步标准评分细则」精读范例。
              </div>
            )}

            {/* Scoring Keywords Matrix */}
            <div className="space-y-2 border-t border-[#DCE5DF] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#14241E]">
                  本题南大核心采分词（{activeScenario.scoringKeywords.length} 项）
                </span>
                <span className="font-mono-num text-[11px] text-[#15694B]">
                  已覆盖 {livePreview.matchedKeywords.length} 项
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeScenario.scoringKeywords.map((kw) => {
                  const matched = livePreview.matchedKeywords.includes(kw);
                  return (
                    <span
                      key={kw}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        matched
                          ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                          : 'border-[#DCE5DF] bg-white text-[#7C8F87]'
                      }`}
                    >
                      {matched && <CheckCircle size={11} weight="fill" />}
                      <span>{kw}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Standard 5-Step Scoring Rubric Card */}
          <div className="qh-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#DCE5DF] bg-[#FAFDFB] px-4 py-3">
              <div className="flex items-center gap-2">
                <ListChecks size={15} weight="duotone" className="text-[#1B7F5C]" />
                <span className="text-xs font-semibold text-[#14241E]">
                  南大生物学 5 步标准评分细则（满分范例）
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRevealedRubricIds((prev) => ({
                    ...prev,
                    [activeScenario.id]: !prev[activeScenario.id],
                  }))
                }
                className="text-[11.5px] font-semibold text-[#1B7F5C] hover:underline"
              >
                {isRubricRevealed ? '折叠' : '展开查看'}
              </button>
            </div>

            {isRubricRevealed ? (
              <div className="space-y-3 p-4" data-exp-rubric-panel="open">
                {STEP_META.map((step) => (
                  <div
                    key={step.key}
                    className="rounded-[10px] border border-[#DCE5DF] bg-[#FAFDFB] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#15694B]">
                        {step.stepNum} {step.label}
                      </span>
                      <span className="font-mono-num text-[10.5px] text-[#7C8F87]">
                        {step.maxPoints} 分
                      </span>
                    </div>
                    <div className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#14241E]">
                      <MathText text={activeScenario.modelAnswer[step.key]} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-start gap-2.5 p-4 text-xs text-[#52665E]">
                <p className="leading-relaxed">
                  标准答案已默认遮罩，建议先独立完成「① 假说 → ② 对照 → ③ 技术 → ④ 预期图谱 → ⑤ 假阳性排除」5 步草拟后再展开对标复盘。
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setRevealedRubricIds((prev) => ({
                      ...prev,
                      [activeScenario.id]: true,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-1.5 text-xs font-semibold text-[#15694B] transition hover:bg-[#D9EFE4]"
                >
                  <Eye size={14} weight="duotone" />
                  <span>直接展开 5 步参考细则</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
