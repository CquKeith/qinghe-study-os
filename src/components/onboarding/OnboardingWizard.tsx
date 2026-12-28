import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  CalendarBlank,
  CaretDown,
  CaretUp,
  ChatCircleDots,
  Check,
  CheckCircle,
  Clock,
  CloudArrowDown,
  Cpu,
  Eye,
  EyeSlash,
  Globe,
  GraduationCap,
  Key,
  Leaf,
  Lightning,
  LockKey,
  MagnifyingGlass,
  PaperPlaneTilt,
  PlugCharging,
  ShieldCheck,
  Sparkle,
  SquaresFour,
  TerminalWindow,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  DEFAULT_GEMINI_BASE_URL,
  DEFAULT_GEMINI_MODELS,
  buildMixedGeminiQuickPicks,
  fetchAvailableModels,
  probeWorkingGeminiModel,
  runLiveAiDiagnostic,
  testAiConnection,
} from '../../services/aiAgent';
import { daysBetween } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  AiConfig,
  AiConnectionTestResult,
  AiDiagnosticResult,
  AiProvider,
  DiscoveredModelOption,
  GeminiAutoProbeResult,
  GeminiErrorCategory,
  GeminiProbeStepResult,
  OnboardingPatch,
  ProfileMode,
  StudyStage,
  SupervisionLevel,
  UiDensityMode,
} from '../../types';
import { MathText } from '../common/MathText';

export interface OnboardingWizardProps {
  open: boolean;
  onClose?: () => void;
}

interface BlacklistChip {
  label: string;
  token: string;
  aliases: string[];
}

const WIN11_BLACKLIST_CHIPS: BlacklistChip[] = [
  { label: 'Steam', token: 'Steam', aliases: ['steam'] },
  { label: 'WeGame', token: 'WeGame', aliases: ['wegame'] },
  {
    label: '英雄联盟',
    token: 'LeagueClient',
    aliases: ['leagueclient', '英雄联盟', 'lol'],
  },
  { label: 'B站', token: 'Bilibili', aliases: ['bilibili', 'b站', '哔哩哔哩'] },
  { label: '抖音', token: 'Douyin', aliases: ['douyin', '抖音'] },
  { label: '小红书', token: 'Xiaohongshu', aliases: ['xiaohongshu', '小红书'] },
  { label: '微博', token: 'Weibo', aliases: ['weibo', '微博'] },
  { label: '知乎', token: 'Zhihu', aliases: ['zhihu', '知乎'] },
];

const STAGE_OPTIONS: Array<{
  value: StudyStage;
  label: string;
  badge: string;
  desc: string;
}> = [
  {
    value: 'foundation',
    label: '基础阶段',
    badge: '当前推荐',
    desc: '主攻考研数学二（高数/线代）与考研英语一核心词汇、长难句',
  },
  {
    value: 'reinforcement',
    label: '强化阶段',
    badge: '专题突破',
    desc: '数学二真题套卷提速，英语一阅读精刷，启动南大生物学专业课',
  },
  {
    value: 'sprint',
    label: '冲刺阶段',
    badge: '全真模考',
    desc: '全科模拟实战、错题清零与政治核心考点高强度背诵',
  },
];

const GRACE_PRESETS = [15, 30, 60, 90];
const BUDGET_PRESETS = [180, 240, 300, 360];

function getModelMajorGen(model: DiscoveredModelOption): number {
  if (typeof model.generationMajor === 'number' && model.generationMajor > 0) {
    return model.generationMajor;
  }
  const match = model.id.toLowerCase().match(/gemini-(\d+)(?:\.(\d+))?/);
  return match ? Number(match[1]) || 0 : 0;
}

function isLatestAliasModel(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return (
    lower === 'gemini-flash-latest' ||
    lower === 'gemini-pro-latest' ||
    lower.endsWith('-latest')
  );
}

function isModelLatestGen(
  model: DiscoveredModelOption,
  maxMajorGen: number
): boolean {
  if (typeof model.isLatestGeneration === 'boolean') {
    return model.isLatestGeneration;
  }
  const major = getModelMajorGen(model);
  return isLatestAliasModel(model.id) || (maxMajorGen > 0 && major === maxMajorGen);
}

function getGeminiModelBadge(
  model: DiscoveredModelOption,
  maxMajorGen: number
): string | null {
  const isAlias = isLatestAliasModel(model.id);
  if (isModelLatestGen(model, maxMajorGen)) {
    if (!isAlias && (model.quotaTier === 'high_quota' || model.isLiteOrOpen)) {
      return '同代轻量';
    }
    return '最新代优先';
  }
  return null;
}

function getProbeCategoryMeta(
  category?: GeminiErrorCategory,
  status?: number
): { label: string; tone: 'amber' | 'crimson' } {
  switch (category) {
    case 'free_tier_zero_limit':
      return { label: '429 免费层 limit:0', tone: 'crimson' };
    case 'rpm_rate_limit':
      return { label: '429 频控 RPM', tone: 'amber' };
    case 'rpd_quota_exhausted':
      return { label: '429 今日配额 RPD', tone: 'crimson' };
    case 'server_overloaded_503':
      return { label: '503 服务拥堵', tone: 'amber' };
    case 'model_not_found':
      return { label: '404 模型不可用', tone: 'crimson' };
    case 'auth_error':
      return { label: `HTTP ${status ?? 403} 鉴权失败`, tone: 'crimson' };
    case 'network_error':
      return { label: '网络/代理受限', tone: 'amber' };
    default:
      return {
        label: status ? `HTTP ${status}` : '请求受限',
        tone: status === 503 ? 'amber' : 'crimson',
      };
  }
}

function isQuotaOrOverloadFailure(
  category?: GeminiErrorCategory,
  status?: number,
  text?: string
): boolean {
  if (
    category === 'free_tier_zero_limit' ||
    category === 'rpm_rate_limit' ||
    category === 'rpd_quota_exhausted' ||
    category === 'server_overloaded_503'
  ) {
    return true;
  }
  if (status === 429 || status === 503) return true;
  return /\b(429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|limit:\s*0|quota|overloaded|high demand)\b/i.test(
    text || ''
  );
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  open,
  onClose,
}) => {
  const {
    state,
    platform,
    todayKey,
    uiDensityMode,
    setUiDensityMode,
    completeOnboarding,
    setActiveRoute,
  } = useStudyStore();
  const isMac = platform === 'darwin';
  const osShortLabel = isMac ? 'macOS' : platform === 'win32' ? 'Win11' : '网页版';

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1 state
  const [profileMode, setProfileMode] = useState<ProfileMode>(
    state.profileMode === 'demo' ? 'demo' : 'formal'
  );
  const [selectedDensityMode, setSelectedDensityMode] =
    useState<UiDensityMode>(uiDensityMode);
  const [targetUniversity, setTargetUniversity] = useState(
    state.studentProfile.targetUniversity || '南京大学'
  );
  const [targetMajor, setTargetMajor] = useState(
    state.studentProfile.targetMajor || '生物学'
  );
  const [examTargetDate, setExamTargetDate] = useState(
    state.studentProfile.examTargetDate || '2027-12-18'
  );
  const [studyStage, setStudyStage] = useState<StudyStage>(
    state.studentProfile.studyStage || 'foundation'
  );
  const [dailyBudgetMinutes, setDailyBudgetMinutes] = useState<number>(
    state.supervision.dailyBudgetMinutes || 240
  );

  // Step 2 state
  const [level, setLevel] = useState<SupervisionLevel>(
    state.supervision.level || 'exam_lock'
  );
  const [graceSeconds, setGraceSeconds] = useState<number>(
    state.supervision.distractionGraceSeconds || 30
  );
  const [strictLockDuringFocus, setStrictLockDuringFocus] = useState<boolean>(
    state.supervision.strictLockDuringFocus ?? true
  );
  const [blacklistApps, setBlacklistApps] = useState<string[]>(
    state.supervision.blacklistApps
  );

  // Step 3 state
  const [aiProvider, setAiProvider] = useState<AiProvider>(
    state.aiConfig.provider === 'gemini_cli'
      ? 'gemini_cli'
      : state.aiConfig.provider === 'openai_compatible'
        ? 'openai_compatible'
        : 'gemini_api'
  );
  const [geminiApiKey, setGeminiApiKey] = useState<string>(
    state.aiConfig.geminiApiKey || ''
  );
  const [geminiModel, setGeminiModel] = useState<string>(
    state.aiConfig.geminiModel || 'gemini-flash-latest'
  );
  const [geminiBaseUrl, setGeminiBaseUrl] = useState<string>(
    state.aiConfig.geminiBaseUrl || ''
  );
  const [geminiFallbackModel, setGeminiFallbackModel] = useState<string>(
    state.aiConfig.geminiFallbackModel || ''
  );
  const [geminiCliCommand, setGeminiCliCommand] = useState<string>(
    state.aiConfig.geminiCliCommand || 'gemini'
  );
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState<string>(
    state.aiConfig.openaiBaseUrl || 'https://api.openai.com/v1'
  );
  const [openaiApiKey, setOpenaiApiKey] = useState<string>(
    state.aiConfig.openaiApiKey || ''
  );
  const [openaiModel, setOpenaiModel] = useState<string>(
    state.aiConfig.openaiModel || 'gpt-4o-mini'
  );
  const [discoveredModels, setDiscoveredModels] = useState<
    DiscoveredModelOption[]
  >(state.aiConfig.discoveredModels || []);
  const [modelSearchQuery, setModelSearchQuery] = useState('');
  const [showAllDiscoveredModels, setShowAllDiscoveredModels] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [fetchHint, setFetchHint] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isProbing, setIsProbing] = useState(false);
  const [probeProgress, setProbeProgress] = useState<{
    index: number;
    total: number;
    modelId: string;
  } | null>(null);
  const [probeSteps, setProbeSteps] = useState<GeminiProbeStepResult[]>([]);
  const [probeResult, setProbeResult] = useState<GeminiAutoProbeResult | null>(
    null
  );
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionTestResult, setConnectionTestResult] =
    useState<AiConnectionTestResult | null>(null);
  const [diagnosticPrompt, setDiagnosticPrompt] = useState(
    '请用一句话说明你是哪个模型，并给出 $\\lim_{x \\to 0}\\frac{\\sin x}{x}$ 的结果。'
  );
  const [isRunningDiagnostic, setIsRunningDiagnostic] = useState(false);
  const [diagnosticResult, setDiagnosticResult] =
    useState<AiDiagnosticResult | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);

  // Sync defaults when modal opens
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setProfileMode(state.profileMode === 'demo' ? 'demo' : 'formal');
    setSelectedDensityMode(state.uiDensityMode ?? 'pro');
    setTargetUniversity(state.studentProfile.targetUniversity || '南京大学');
    setTargetMajor(state.studentProfile.targetMajor || '生物学');
    setExamTargetDate(state.studentProfile.examTargetDate || '2027-12-18');
    setStudyStage(state.studentProfile.studyStage || 'foundation');
    setDailyBudgetMinutes(state.supervision.dailyBudgetMinutes || 240);
    setLevel(state.supervision.level || 'exam_lock');
    setGraceSeconds(state.supervision.distractionGraceSeconds || 30);
    setStrictLockDuringFocus(state.supervision.strictLockDuringFocus ?? true);
    setBlacklistApps(state.supervision.blacklistApps);
    setAiProvider(
      state.aiConfig.provider === 'gemini_cli'
        ? 'gemini_cli'
        : state.aiConfig.provider === 'openai_compatible'
          ? 'openai_compatible'
          : 'gemini_api'
    );
    setGeminiApiKey(state.aiConfig.geminiApiKey || '');
    setGeminiModel(state.aiConfig.geminiModel || 'gemini-flash-latest');
    setGeminiBaseUrl(state.aiConfig.geminiBaseUrl || '');
    setGeminiFallbackModel(state.aiConfig.geminiFallbackModel || '');
    setGeminiCliCommand(state.aiConfig.geminiCliCommand || 'gemini');
    setOpenaiBaseUrl(state.aiConfig.openaiBaseUrl || 'https://api.openai.com/v1');
    setOpenaiApiKey(state.aiConfig.openaiApiKey || '');
    setOpenaiModel(state.aiConfig.openaiModel || 'gpt-4o-mini');
    setDiscoveredModels(state.aiConfig.discoveredModels || []);
    setModelSearchQuery('');
    setShowAllDiscoveredModels(false);
    setFetchHint(null);
    setProbeProgress(null);
    setProbeSteps([]);
    setProbeResult(null);
    setConnectionTestResult(null);
    setDiagnosticResult(null);
    setShowKey(false);
    setShowOpenaiKey(false);
  }, [open]);

  const countdownDays = useMemo(() => {
    if (!examTargetDate) return 358;
    return Math.max(0, daysBetween(todayKey, examTargetDate));
  }, [todayKey, examTargetDate]);

  const quickPickModels = useMemo(
    () => (discoveredModels.length > 0 ? discoveredModels : DEFAULT_GEMINI_MODELS),
    [discoveredModels]
  );

  const maxGeminiMajorGen = useMemo(() => {
    let maxGen = 0;
    for (const m of quickPickModels) {
      const gen = getModelMajorGen(m);
      if (gen > maxGen) maxGen = gen;
    }
    return maxGen;
  }, [quickPickModels]);

  const mixedQuickPickModels = useMemo(
    () => buildMixedGeminiQuickPicks(quickPickModels, 10),
    [quickPickModels]
  );

  const trimmedModelSearch = modelSearchQuery.trim().toLowerCase();

  const visibleGeminiModels = useMemo(() => {
    if (trimmedModelSearch) {
      return quickPickModels.filter((m) => {
        const hay = `${m.id} ${m.displayName || ''} ${m.description || ''}`.toLowerCase();
        return hay.includes(trimmedModelSearch);
      });
    }
    if (showAllDiscoveredModels) {
      return quickPickModels;
    }
    return mixedQuickPickModels;
  }, [
    trimmedModelSearch,
    quickPickModels,
    showAllDiscoveredModels,
    mixedQuickPickModels,
  ]);

  if (!open) return null;

  const isChipSelected = (chip: BlacklistChip): boolean => {
    return blacklistApps.some((app) => {
      const lower = app.toLowerCase();
      return (
        lower === chip.token.toLowerCase() ||
        lower === chip.label.toLowerCase() ||
        chip.aliases.includes(lower)
      );
    });
  };

  const toggleChip = (chip: BlacklistChip) => {
    if (isChipSelected(chip)) {
      setBlacklistApps((prev) =>
        prev.filter((app) => {
          const lower = app.toLowerCase();
          return (
            lower !== chip.token.toLowerCase() &&
            lower !== chip.label.toLowerCase() &&
            !chip.aliases.includes(lower)
          );
        })
      );
    } else {
      setBlacklistApps((prev) => [...prev, chip.token]);
    }
  };

  const buildDraftAiConfig = (): AiConfig => ({
    ...state.aiConfig,
    provider: aiProvider,
    geminiApiKey: geminiApiKey.trim(),
    geminiModel: geminiModel.trim() || 'gemini-flash-latest',
    geminiBaseUrl: geminiBaseUrl.trim() || undefined,
    geminiFallbackModel: geminiFallbackModel.trim() || undefined,
    geminiCliCommand: geminiCliCommand.trim() || 'gemini',
    openaiBaseUrl:
      openaiBaseUrl.trim() ||
      state.aiConfig.openaiBaseUrl ||
      'https://api.openai.com/v1',
    openaiApiKey: openaiApiKey.trim(),
    openaiModel:
      openaiModel.trim() || state.aiConfig.openaiModel || 'gpt-4o-mini',
    discoveredModels:
      discoveredModels.length > 0 ? discoveredModels : state.aiConfig.discoveredModels,
  });

  const handleOnboardingFetchModels = async () => {
    setIsFetchingModels(true);
    setFetchHint(null);
    try {
      const res = await fetchAvailableModels(buildDraftAiConfig());
      if (res.ok && res.models.length > 0) {
        setDiscoveredModels(res.models);
        setShowAllDiscoveredModels(false);
        setModelSearchQuery('');
      }
      setFetchHint({ ok: res.ok, message: res.message });
    } finally {
      setIsFetchingModels(false);
    }
  };

  const handleOnboardingAutoProbe = async () => {
    setIsProbing(true);
    setProbeResult(null);
    setProbeSteps([]);
    setProbeProgress({ index: 0, total: 8, modelId: '拉取账号最新代模型列表...' });
    setConnectionTestResult(null);
    setDiagnosticResult(null);
    try {
      const draft = buildDraftAiConfig();
      const res = await probeWorkingGeminiModel(
        draft,
        discoveredModels.length > 0 ? discoveredModels : undefined,
        (step, index, total) => {
          setProbeProgress({
            index: index + 1,
            total,
            modelId: step.modelId,
          });
          setProbeSteps((prev) => [...prev, step]);
        }
      );
      if (res.discoveredModels && res.discoveredModels.length > 0) {
        setDiscoveredModels(res.discoveredModels);
      }
      setProbeResult(res);
      setProbeSteps(res.tested);
      if (res.ok && res.selectedModel) {
        setGeminiModel(res.selectedModel);
        if (res.fallbackModel && !geminiFallbackModel.trim()) {
          setGeminiFallbackModel(res.fallbackModel);
        }
      }
    } finally {
      setIsProbing(false);
      setProbeProgress(null);
    }
  };

  const handleOnboardingTestConnection = async () => {
    setIsTestingConnection(true);
    setConnectionTestResult(null);
    try {
      const res = await testAiConnection(buildDraftAiConfig());
      setConnectionTestResult(res);
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleOnboardingRunDiagnostic = async () => {
    setIsRunningDiagnostic(true);
    try {
      const res = await runLiveAiDiagnostic(
        buildDraftAiConfig(),
        diagnosticPrompt.trim() || undefined
      );
      setDiagnosticResult(res);
    } finally {
      setIsRunningDiagnostic(false);
    }
  };

  const handleSwitchProvider = (next: AiProvider) => {
    setAiProvider(next);
    setFetchHint(null);
    setProbeResult(null);
    setProbeSteps([]);
    setProbeProgress(null);
    setConnectionTestResult(null);
    setDiagnosticResult(null);
  };

  const buildPatch = (overrideProvider?: AiProvider): OnboardingPatch => {
    const resolvedProvider: AiProvider =
      overrideProvider ??
      (aiProvider === 'gemini_api' && !geminiApiKey.trim()
        ? 'builtin'
        : aiProvider === 'openai_compatible' && !openaiApiKey.trim()
          ? 'builtin'
          : aiProvider);
    const resolvedModel = geminiModel.trim() || 'gemini-flash-latest';

    return {
      profileMode,
      targetUniversity: targetUniversity.trim() || '南京大学',
      targetMajor: targetMajor.trim() || '生物学',
      examTargetDate: examTargetDate || '2027-12-18',
      examCohort: state.studentProfile.examCohort || '28 考研',
      studyStage,
      dailyBudgetMinutes,
      supervision: {
        level,
        distractionGraceSeconds: graceSeconds,
        strictLockDuringFocus,
        dailyBudgetMinutes,
        blacklistApps,
      },
      aiConfig: {
        provider: resolvedProvider,
        geminiApiKey: geminiApiKey.trim(),
        geminiModel: resolvedModel,
        geminiBaseUrl: geminiBaseUrl.trim() || undefined,
        geminiFallbackModel: geminiFallbackModel.trim() || undefined,
        openaiBaseUrl:
          openaiBaseUrl.trim() ||
          state.aiConfig.openaiBaseUrl ||
          'https://api.openai.com/v1',
        openaiApiKey: openaiApiKey.trim(),
        openaiModel:
          openaiModel.trim() || state.aiConfig.openaiModel || 'gpt-4o-mini',
        geminiCliCommand: geminiCliCommand.trim() || 'gemini',
        discoveredModels:
          discoveredModels.length > 0 ? discoveredModels : undefined,
        enableMultimodalGrading: true,
        fallbackToBuiltin: true,
      },
    };
  };

  const handleSelectDensityMode = (mode: UiDensityMode) => {
    setSelectedDensityMode(mode);
    if (uiDensityMode !== mode) {
      setUiDensityMode(mode);
    }
  };

  const handleFinish = (useBuiltinNow = false) => {
    const patch = buildPatch(useBuiltinNow ? 'builtin' : undefined);
    const profileWillSwitch = patch.profileMode !== state.profileMode;
    completeOnboarding(patch);
    if (profileWillSwitch || selectedDensityMode !== uiDensityMode) {
      setUiDensityMode(selectedDensityMode);
    }
    onClose?.();
  };

  const handleDismiss = () => {
    completeOnboarding();
    onClose?.();
  };

  const startLesson = () => {
    const { targetUniversity, targetMajor, examTargetDate, studyStage, dailyBudgetMinutes } = buildPatch();
    const profileWillSwitch = state.profileMode !== 'formal';
    // Keep existing AI credentials and supervision preferences when reopening the wizard.
    completeOnboarding({
      profileMode: 'formal', startFirstLesson: true,
      targetUniversity, targetMajor, examTargetDate, studyStage, dailyBudgetMinutes,
    });
    if (profileWillSwitch || selectedDensityMode !== uiDensityMode) {
      setUiDensityMode(selectedDensityMode);
    }
    setActiveRoute('flashcards');
    onClose?.();
  };

  const stepsMeta = [
    { num: 1 as const, label: '28 考研目标与节奏' },
    { num: 2 as const, label: '专注设置' },
    { num: 3 as const, label: '可选 AI 批改' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14241E]/45 backdrop-blur-[3px] p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-wizard-title"
    >
      <div className="w-full max-w-[740px] max-h-[92vh] sm:max-h-[90vh] flex flex-col rounded-[16px] bg-white border border-[#DCE5DF] shadow-[0_20px_50px_rgba(20,36,30,0.22)] overflow-hidden">
        {/* Top Header */}
        <div className="shrink-0 px-4 sm:px-6 pt-4 sm:pt-5 pb-3.5 sm:pb-4 border-b border-[#DCE5DF] bg-[#FAFDFB]">
          <div className="flex items-start justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[11px] bg-[#1B7F5C] flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(27,127,92,0.28)]">
                <GraduationCap size={21} weight="duotone" className="text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                    青禾学律 · 备考设置
                  </span>
                  <span className="text-[11.5px] font-mono-num text-[#52665E]">
                    第 {step} / 3 步
                  </span>
                </div>
                <h2
                  id="onboarding-wizard-title"
                  className="mt-1 text-[18px] font-semibold text-[#14241E] tracking-tight"
                >
                  {step === 1 && '设定目标，开始第一次学习'}
                  {step === 2 && `选择专注时的提醒方式 · ${osShortLabel}`}
                  {step === 3 && '选择批改方式（可稍后设置）'}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDismiss}
              aria-label="跳过首次配置向导"
              className="p-1.5 rounded-[8px] text-[#7C8F87] hover:text-[#14241E] hover:bg-[#EFF4F0] transition qh-focus-ring"
            >
              <X size={18} />
            </button>
          </div>

          {/* 3-Step Indicator Bar */}
          <div className="mt-3 sm:mt-4 grid grid-cols-3 gap-1.5 sm:gap-2.5">
            {stepsMeta.map((item) => {
              const isCurrent = step === item.num;
              const isDone = step > item.num;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => setStep(item.num)}
                  className={`flex items-center gap-1.5 sm:gap-2 min-w-0 px-2 sm:px-3 py-1.5 sm:py-2 rounded-[10px] border text-left transition ${
                    isCurrent
                      ? 'bg-[#E7F4EE] border-[#1B7F5C] text-[#15694B]'
                      : isDone
                        ? 'bg-white border-[#B9DEC9] text-[#14241E]'
                        : 'bg-[#F7F9F7] border-[#DCE5DF] text-[#7C8F87]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-mono-num font-semibold shrink-0 ${
                      isCurrent
                        ? 'bg-[#1B7F5C] text-white'
                        : isDone
                          ? 'bg-[#E7F4EE] text-[#15694B]'
                          : 'bg-[#E6EFE9] text-[#7C8F87]'
                    }`}
                  >
                    {isDone ? <Check size={12} weight="bold" /> : item.num}
                  </span>
                  <span className="text-[12px] font-medium truncate">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Step Body */}
        <div key={step} className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
          {/* STEP 1: Target & Rhythm */}
          {step === 1 && (
            <>
              <div className="rounded-[12px] border border-[#B9DEC9] bg-[#F2FAF6] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[12px] font-medium text-[#15694B]">
                    {profileMode === 'formal' ? '新手引导 · 背一张卡，做一组题，再看学习记录' : '演示档案使用模拟记录'}
                  </div>
                  <div className="mt-1 text-[15px] font-semibold text-[#14241E]">
                    {targetUniversity || '南京大学'} · {targetMajor || '生物学'}
                    <span className="ml-2 text-[12.5px] font-normal text-[#52665E]">
                      {examTargetDate || '2027-12-18'} 初试
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-num text-[24px] font-semibold text-[#1B7F5C] leading-none">
                    {countdownDays} 天
                  </div>
                  <div className="text-[11px] text-[#52665E] mt-1">
                    距初试倒计时
                  </div>
                </div>
              </div>

              {/* Initial Profile Mode Selector (Formal Zero-Start vs Explicit Demo) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="text-[13px] font-semibold text-[#14241E]">
                    选择初始档案模式
                  </div>
                  <span className="text-[11.5px] text-[#52665E]">
                    随时可在「督学与设置」中切换或无损恢复
                  </span>
                </div>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                  role="radiogroup"
                  aria-label="选择初始档案模式"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={profileMode === 'formal'}
                    onClick={() => setProfileMode('formal')}
                    className={`text-left p-3.5 rounded-[12px] border transition qh-focus-ring ${
                      profileMode === 'formal'
                        ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                        : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#14241E]">
                        <CheckCircle
                          size={16}
                          weight={profileMode === 'formal' ? 'fill' : 'duotone'}
                          className="text-[#1B7F5C] shrink-0"
                        />
                        <span>正式备考新档</span>
                      </span>
                      <span
                        className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                          profileMode === 'formal'
                            ? 'bg-[#1B7F5C] text-white'
                            : 'bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]'
                        }`}
                      >
                        默认推荐
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-[#52665E] leading-relaxed">
                      学习记录、打卡、错题与模考成绩全部从零开始；完整保留四科考纲、全量题库、269 张闪卡与公式/长难句资料。
                    </p>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={profileMode === 'demo'}
                    onClick={() => setProfileMode('demo')}
                    className={`text-left p-3.5 rounded-[12px] border transition qh-focus-ring ${
                      profileMode === 'demo'
                        ? 'border-2 border-[var(--qh-warn)] bg-[var(--qh-warn-bg)]'
                        : 'border-[#DCE5DF] bg-white hover:border-[var(--qh-warning-border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#14241E]">
                        <Sparkle
                          size={16}
                          weight={profileMode === 'demo' ? 'fill' : 'duotone'}
                          className="text-[var(--qh-warn)] shrink-0"
                        />
                        <span>演示体验档案</span>
                      </span>
                      <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border border-[var(--qh-warning-border)] whitespace-nowrap">
                        含模拟数据
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-[#52665E] leading-relaxed">
                      载入 28 天模拟打卡、8 道示例错题与 102.5 分模考样本，仅用于快速体验界面图表，随时可切回正式零记录档。
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="ob-target-univ"
                    className="block text-[12.5px] font-semibold text-[#14241E] mb-1.5"
                  >
                    目标院校
                  </label>
                  <input
                    id="ob-target-univ"
                    type="text"
                    value={targetUniversity}
                    onChange={(e) => setTargetUniversity(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] text-[13px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ob-target-major"
                    className="block text-[12.5px] font-semibold text-[#14241E] mb-1.5"
                  >
                    目标专业
                  </label>
                  <input
                    id="ob-target-major"
                    type="text"
                    value={targetMajor}
                    onChange={(e) => setTargetMajor(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] text-[13px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ob-exam-date"
                    className="flex items-center gap-1 text-[12.5px] font-semibold text-[#14241E] mb-1.5"
                  >
                    <CalendarBlank size={14} className="text-[#1B7F5C]" />
                    <span>初试日期</span>
                  </label>
                  <input
                    id="ob-exam-date"
                    type="date"
                    value={examTargetDate}
                    onChange={(e) => setExamTargetDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[13px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                  />
                </div>
              </div>

              {/* Study Stage Selector */}
              <div>
                <div className="text-[13px] font-semibold text-[#14241E] mb-2">
                  选择当前备考阶段（自动调整数二 / 英一 / 专业课排期权重）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {STAGE_OPTIONS.map((opt) => {
                    const active = studyStage === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setStudyStage(opt.value)}
                        className={`text-left p-3.5 rounded-[12px] border transition qh-focus-ring ${
                          active
                            ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                            : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13.5px] font-semibold text-[#14241E]">
                            {opt.label}
                          </span>
                          <span
                            className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                              active
                                ? 'bg-[#1B7F5C] text-white'
                                : 'bg-[#EFF4F0] text-[#52665E]'
                            }`}
                          >
                            {opt.badge}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11.5px] text-[#52665E] leading-relaxed">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Daily Budget Slider */}
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="ob-budget-slider"
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]"
                  >
                    <Clock size={15} weight="duotone" className="text-[#1B7F5C]" />
                    <span>每日有效考研学习预算</span>
                  </label>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono-num text-[20px] font-semibold text-[#1B7F5C]">
                      {dailyBudgetMinutes}
                    </span>
                    <span className="text-[12px] text-[#52665E]">
                      分钟 / 天（{(dailyBudgetMinutes / 60).toFixed(1)} 小时）
                    </span>
                  </div>
                </div>
                <input
                  id="ob-budget-slider"
                  type="range"
                  min={120}
                  max={480}
                  step={15}
                  value={dailyBudgetMinutes}
                  onChange={(e) => setDailyBudgetMinutes(Number(e.target.value))}
                  className="w-full qh-slider"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[#52665E]">
                    推荐大三基础期每日 240 分钟（4 小时），兼顾校内专业课
                  </span>
                  <div className="flex items-center gap-1.5">
                    {BUDGET_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDailyBudgetMinutes(m)}
                        className={`px-2 py-1 rounded-[7px] font-mono-num text-[11.5px] font-medium border transition ${
                          dailyBudgetMinutes === m
                            ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                            : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interface Density Mode Preference: Clean Daily vs Full Pro */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="text-[13px] font-semibold text-[#14241E]">
                    选择界面展示风格
                  </div>
                  <span className="text-[11.5px] text-[#52665E]">
                    进入后可随时在左侧边栏底部一键切换
                  </span>
                </div>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  role="radiogroup"
                  aria-label="选择界面展示风格"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedDensityMode === 'clean'}
                    data-testid="onboarding-density-clean"
                    onClick={() => handleSelectDensityMode('clean')}
                    className={`text-left p-3 rounded-[12px] border transition qh-focus-ring ${
                      selectedDensityMode === 'clean'
                        ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                        : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]">
                        <Leaf
                          size={15}
                          weight={selectedDensityMode === 'clean' ? 'fill' : 'duotone'}
                          className="text-[#1B7F5C] shrink-0"
                        />
                        <span>清爽日常模式</span>
                      </span>
                      <span
                        className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                          selectedDensityMode === 'clean'
                            ? 'bg-[#1B7F5C] text-white'
                            : 'bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]'
                        }`}
                      >
                        轻量聚焦
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#52665E] leading-relaxed">
                      聚焦每日计划、闪卡背词与刷题错题，进阶实验室按需展开
                    </p>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedDensityMode === 'pro'}
                    data-testid="onboarding-density-pro"
                    onClick={() => handleSelectDensityMode('pro')}
                    className={`text-left p-3 rounded-[12px] border transition qh-focus-ring ${
                      selectedDensityMode === 'pro'
                        ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                        : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]">
                        <SquaresFour
                          size={15}
                          weight={selectedDensityMode === 'pro' ? 'fill' : 'duotone'}
                          className="text-[#1B7F5C] shrink-0"
                        />
                        <span>全功能专业模式</span>
                      </span>
                      <span
                        className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                          selectedDensityMode === 'pro'
                            ? 'bg-[#1B7F5C] text-white'
                            : 'bg-[#EFF4F0] text-[#52665E] border border-[#DCE5DF]'
                        }`}
                      >
                        默认完整
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#52665E] leading-relaxed">
                      默认完整展示 3D 实验室、南大复试舱与全维学情
                    </p>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* STEP 2: Win11 High-Intensity Supervision */}
          {step === 2 && (
            <>
              {/* Supervision Tier Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: 'gentle' as const,
                      code: 'Lv.1',
                      title: '温和提醒',
                      desc: '浮窗记录 + 桌面弹窗提醒，不强制锁屏',
                    },
                    {
                      id: 'focus' as const,
                      code: 'Lv.2',
                      title: '专注拦截',
                      desc: '超时自动最小化摸鱼窗口并扣自律分',
                    },
                    {
                      id: 'exam_lock' as const,
                      code: 'Lv.3',
                      title: '随堂考解锁',
                      desc: '摸鱼超宽限直接全屏锁屏，答对考研题才解锁',
                      recommended: true,
                    },
                  ] as const
                ).map((tier) => {
                  const active = level === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setLevel(tier.id)}
                      className={`text-left p-3.5 rounded-[12px] border transition qh-focus-ring ${
                        active
                          ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                          : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono-num text-[11.5px] font-semibold px-2 py-0.5 rounded-full ${
                            active
                              ? 'bg-[#1B7F5C] text-white'
                              : 'bg-[#EFF4F0] text-[#52665E]'
                          }`}
                        >
                          {tier.code} {tier.title}
                        </span>
                        {'recommended' in tier && tier.recommended && (
                          <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                            默认
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-[11.5px] text-[#52665E] leading-relaxed">
                        {tier.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Grace Seconds + Anti-Self-Sabotage Lock */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[#14241E]">
                      摸鱼宽限时长
                    </span>
                    <span className="font-mono-num text-[13px] font-semibold text-[#15694B]">
                      {graceSeconds} 秒严管
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {GRACE_PRESETS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setGraceSeconds(sec)}
                        className={`flex-1 py-1.5 rounded-[8px] font-mono-num text-[12px] font-medium border transition ${
                          graceSeconds === sec
                            ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                            : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                  <p className="text-[11.5px] text-[#52665E]">
                    停留娱乐软件超过 {graceSeconds} 秒立即触发 Lv.3 随堂考锁屏
                  </p>
                </div>

                <div className="rounded-[12px] border border-[#B9DEC9] bg-[#F3FBF7] p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <LockKey
                        size={17}
                        weight="duotone"
                        className="text-[#1B7F5C] shrink-0 mt-0.5"
                      />
                      <div>
                        <div className="text-[13px] font-semibold text-[#14241E]">
                          专注期锁死设置（防自我放水）
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-[#52665E] leading-relaxed">
                          开启专注或锁屏期间，禁止调低接管档位、拉长宽限秒数或删除黑名单。
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      aria-label="开启专注期锁死设置（防自我放水）"
                      checked={strictLockDuringFocus}
                      onChange={(e) => setStrictLockDuringFocus(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-[#1B7F5C] rounded shrink-0"
                    />
                  </div>
                  <div className="text-[11px] font-medium text-[#15694B]">
                    {strictLockDuringFocus
                      ? '已启用防反悔机制：完成当前任务后方可下调强度'
                      : '当前未锁定：专注期间仍可随时修改设置'}
                  </div>
                </div>
              </div>

              {/* Selectable Win11 Entertainment Blacklist Chips */}
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-semibold text-[#14241E]">
                      {osShortLabel} 娱乐软件与摸鱼黑名单（点击快捷勾选）
                    </div>
                    <div className="text-[11.5px] text-[#52665E] mt-0.5">
                      已勾选项目将在 {osShortLabel} 前台窗口监控中被实时拦截（可在设置中继续增删）
                    </div>
                  </div>
                  <span className="font-mono-num text-[11.5px] font-semibold text-[#15694B] bg-[#E7F4EE] px-2 py-0.5 rounded-full shrink-0">
                    共 {blacklistApps.length} 项
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {WIN11_BLACKLIST_CHIPS.map((chip) => {
                    const selected = isChipSelected(chip);
                    return (
                      <button
                        key={chip.token}
                        type="button"
                        onClick={() => toggleChip(chip)}
                        aria-pressed={selected}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12.5px] font-medium transition active:scale-[0.98] ${
                          selected
                            ? 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]'
                            : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                        }`}
                      >
                        {selected && <Check size={12} weight="bold" />}
                        <span>{chip.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* STEP 3: Connect Gemini Brain */}
          {step === 3 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSwitchProvider('gemini_api')}
                  className={`text-left p-3.5 rounded-[12px] border transition qh-focus-ring ${
                    aiProvider === 'gemini_api'
                      ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                      : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]">
                      <Key size={15} weight="duotone" className="text-[#1B7F5C] shrink-0" />
                      <span>Gemini API Key</span>
                    </span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
                      推荐识图
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-[#52665E] leading-relaxed">
                    支持数二演草纸拍照/截图逐行批改，及英语一翻译作文五档精批。
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchProvider('gemini_cli')}
                  className={`text-left p-3.5 rounded-[12px] border transition qh-focus-ring ${
                    aiProvider === 'gemini_cli'
                      ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                      : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]">
                      <TerminalWindow
                        size={15}
                        weight="duotone"
                        className="text-[#1B7F5C] shrink-0"
                      />
                      <span>本机 Gemini CLI</span>
                    </span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#EFF4F0] text-[#52665E] whitespace-nowrap">
                      免 API 限额
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-[#52665E] leading-relaxed">
                    本机 {isMac ? 'macOS' : 'Windows'} 已登录 <code className="font-mono-num">gemini</code> 命令可直接免密调用。
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchProvider('openai_compatible')}
                  className={`text-left p-3.5 rounded-[12px] border transition qh-focus-ring ${
                    aiProvider === 'openai_compatible'
                      ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                      : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]">
                      <Globe size={15} weight="duotone" className="text-[#1B7F5C] shrink-0" />
                      <span>OpenAI 兼容接口</span>
                    </span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#EFF4F0] text-[#52665E] whitespace-nowrap">
                      多模型中转
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-[#52665E] leading-relaxed">
                    支持 DeepSeek / SiliconFlow / 自建网关等任意 OpenAI 协议接口。
                  </p>
                </button>
              </div>

              {aiProvider === 'gemini_api' ? (
                <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="ob-gemini-key"
                        className="block text-[12.5px] font-semibold text-[#14241E] mb-1.5"
                      >
                        粘贴你的 Gemini API Key（仅存于本机）
                      </label>
                      <div className="relative">
                        <input
                          id="ob-gemini-key"
                          type={showKey ? 'text' : 'password'}
                          value={geminiApiKey}
                          onChange={(e) => {
                            setGeminiApiKey(e.target.value);
                            setDiagnosticResult(null);
                            setConnectionTestResult(null);
                          }}
                          placeholder="AIzaSy...（可稍后在设置页随时补充）"
                          className="w-full pr-10 pl-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey((v) => !v)}
                          aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C8F87] hover:text-[#14241E]"
                        >
                          {showKey ? <EyeSlash size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="ob-gemini-base-url"
                        className="flex items-center gap-1 text-[12.5px] font-semibold text-[#14241E] mb-1.5"
                      >
                        <Globe size={13} className="text-[#1B7F5C]" />
                        <span>自定义 Gemini API Base URL（可选，中转/代理）</span>
                      </label>
                      <input
                        id="ob-gemini-base-url"
                        type="url"
                        value={geminiBaseUrl}
                        onChange={(e) => {
                          setGeminiBaseUrl(e.target.value);
                          setDiagnosticResult(null);
                          setConnectionTestResult(null);
                        }}
                        placeholder={DEFAULT_GEMINI_BASE_URL}
                        className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                      />
                    </div>
                  </div>

                  {/* Free-text Model Input + Auto-Probe + Live Discovery + Search + Expand All */}
                  <div className="space-y-2.5 rounded-[10px] border border-[#DCE5DF] bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="ob-gemini-model"
                        className="flex items-center gap-1.5 text-[12px] font-semibold text-[#14241E]"
                      >
                        <Cpu size={14} weight="duotone" className="text-[#1B7F5C]" />
                        <span>Gemini 模型 ID（最新代优先 · 支持自由输入）</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleOnboardingAutoProbe()}
                          disabled={isProbing || isFetchingModels || isTestingConnection}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 text-white text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                        >
                          {isProbing ? (
                            <ArrowsClockwise size={13} className="animate-spin" />
                          ) : (
                            <Lightning size={13} weight="fill" />
                          )}
                          <span>
                            {isProbing ? '自动探通中...' : '一键自动探通可用模型'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOnboardingFetchModels()}
                          disabled={isFetchingModels || isProbing}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#E7F4EE] hover:bg-[#D9EFE4] disabled:opacity-60 border border-[#B9DEC9] text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap transition"
                        >
                          {isFetchingModels ? (
                            <ArrowsClockwise size={13} className="animate-spin" />
                          ) : (
                            <CloudArrowDown size={13} weight="duotone" />
                          )}
                          <span>
                            {isFetchingModels ? '拉取中...' : '拉取最新模型'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOnboardingTestConnection()}
                          disabled={isTestingConnection || isProbing}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-white hover:bg-[#EFF4F0] disabled:opacity-60 border border-[#DCE5DF] text-[11.5px] font-medium text-[#14241E] whitespace-nowrap transition"
                        >
                          {isTestingConnection ? (
                            <ArrowsClockwise size={13} className="animate-spin" />
                          ) : (
                            <PlugCharging size={13} weight="duotone" className="text-[#1B7F5C]" />
                          )}
                          <span>{isTestingConnection ? '测试中...' : '测试连接'}</span>
                        </button>
                      </div>
                    </div>

                    <input
                      id="ob-gemini-model"
                      type="text"
                      value={geminiModel}
                      onChange={(e) => {
                        setGeminiModel(e.target.value);
                        setDiagnosticResult(null);
                        setConnectionTestResult(null);
                      }}
                      placeholder="可手填任意最新模型，如 gemini-flash-latest / gemini-pro-latest"
                      className="w-full px-3 py-1.5 rounded-[8px] bg-[#FAFDFB] border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C] focus:bg-white"
                    />

                    {fetchHint && (
                      <div
                        className={`text-[11.5px] px-2.5 py-1 rounded-[7px] border ${
                          fetchHint.ok
                            ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                            : 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                        }`}
                      >
                        {fetchHint.message}
                      </div>
                    )}

                    {/* Live Auto-Probe Progress & Structured Results */}
                    {(isProbing || probeResult || probeSteps.length > 0) && (
                      <div
                        className={`rounded-[9px] border p-2.5 space-y-2 text-[11.5px] ${
                          isProbing
                            ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                            : probeResult?.ok
                              ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                              : 'border-[#F3BEBE] bg-[#FCECEC]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              isProbing || probeResult?.ok
                                ? 'text-[#15694B]'
                                : 'text-[#C43131]'
                            }`}
                          >
                            {isProbing ? (
                              <ArrowsClockwise size={13} className="animate-spin shrink-0" />
                            ) : probeResult?.ok ? (
                              <CheckCircle size={13} weight="fill" className="shrink-0" />
                            ) : (
                              <WarningCircle size={13} weight="fill" className="shrink-0" />
                            )}
                            <span>
                              {isProbing && probeProgress
                                ? probeProgress.index === 0
                                  ? '正在拉取账号最新代模型列表并准备探测...'
                                  : `正在探测 ${Math.min(probeProgress.index + 1, probeProgress.total)}/${probeProgress.total}（刚完成 ${probeProgress.modelId}）...`
                                : probeResult?.ok
                                  ? `已探通并自动选中：${probeResult.selectedModel}`
                                  : `已探测 ${probeSteps.length} 个候选模型，暂未找到可连通模型`}
                            </span>
                          </span>
                          {probeResult?.ok && probeResult.fallbackModel && (
                            <span className="font-mono-num text-[10.5px] px-2 py-0.5 rounded-full bg-white border border-[#B9DEC9] text-[#15694B]">
                              备用同代容灾：{probeResult.fallbackModel}
                            </span>
                          )}
                        </div>

                        {probeResult?.message && !isProbing && (
                          <div
                            className={`text-[11.5px] leading-relaxed ${
                              probeResult.ok ? 'text-[#15694B]' : 'text-[#C43131]'
                            }`}
                          >
                            {probeResult.message}
                          </div>
                        )}

                        {probeSteps.length > 0 && (
                          <div className="max-h-[155px] overflow-y-auto space-y-1.5 pr-1">
                            {probeSteps.map((stepItem, idx) => {
                              const catMeta = stepItem.ok
                                ? null
                                : getProbeCategoryMeta(stepItem.category, stepItem.status);
                              return (
                                <div
                                  key={`${stepItem.modelId}-${idx}`}
                                  className="rounded-[7px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 space-y-1"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                      {stepItem.ok ? (
                                        <CheckCircle
                                          size={13}
                                          weight="fill"
                                          className="text-[#1B7F5C] shrink-0"
                                        />
                                      ) : (
                                        <XCircle
                                          size={13}
                                          weight="fill"
                                          className={
                                            catMeta?.tone === 'amber'
                                              ? 'text-[#B4690E] shrink-0'
                                              : 'text-[#C43131] shrink-0'
                                          }
                                        />
                                      )}
                                      <span className="font-mono-num font-semibold text-[#14241E]">
                                        {stepItem.modelId}
                                      </span>
                                      {stepItem.ok ? (
                                        <span className="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                                          HTTP {stepItem.status ?? 200}
                                        </span>
                                      ) : (
                                        catMeta && (
                                          <span
                                            className={`font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${
                                              catMeta.tone === 'amber'
                                                ? 'bg-[#FEF6E7] text-[#B4690E] border-[#F2D6A2]'
                                                : 'bg-[#FCECEC] text-[#C43131] border-[#F3BEBE]'
                                            }`}
                                          >
                                            {catMeta.label}
                                          </span>
                                        )
                                      )}
                                    </div>
                                    <span className="font-mono-num text-[10.5px] text-[#52665E] shrink-0">
                                      {stepItem.latencyMs}ms
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[#52665E]">
                                    {stepItem.summary}
                                  </div>
                                  {!stepItem.ok && stepItem.rawSnippet && (
                                    <div className="rounded-[5px] border border-[#DCE5DF] bg-[#FAFDFB] px-2 py-1 font-mono-num text-[10.5px] text-[#52665E] break-all">
                                      <span className="font-semibold text-[#14241E]">
                                        Google 原始报错：
                                      </span>
                                      {stepItem.rawSnippet}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {!isProbing && probeResult && !probeResult.ok && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleSwitchProvider('gemini_cli')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border border-[#B9DEC9] bg-white hover:bg-[#E7F4EE] text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap transition"
                            >
                              <TerminalWindow size={13} weight="duotone" />
                              <span>改用本机 Gemini CLI（免 API 限额）</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSwitchProvider('openai_compatible')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] text-[11.5px] font-medium text-[#14241E] whitespace-nowrap transition"
                            >
                              <Globe size={13} weight="duotone" className="text-[#1B7F5C]" />
                              <span>切换 OpenAI 兼容接口</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Connection Test Result Banner */}
                    {connectionTestResult && (
                      <div
                        className={`rounded-[9px] border p-2.5 space-y-2 text-[11.5px] ${
                          connectionTestResult.ok
                            ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                            : 'border-[#F3BEBE] bg-[#FCECEC] text-[#C43131]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            {connectionTestResult.ok ? (
                              <CheckCircle size={13} weight="fill" />
                            ) : (
                              <WarningCircle size={13} weight="fill" />
                            )}
                            <span>{connectionTestResult.message}</span>
                          </span>
                          <span className="font-mono-num text-[10.5px] text-[#52665E]">
                            {connectionTestResult.latencyMs}ms
                          </span>
                        </div>
                        {!connectionTestResult.ok && connectionTestResult.rawErrorSnippet && (
                          <div className="rounded-[6px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 font-mono-num text-[10.5px] text-[#52665E] break-all">
                            <span className="font-semibold text-[#14241E]">
                              Google 原始报错：
                            </span>
                            {connectionTestResult.rawErrorSnippet}
                          </div>
                        )}
                        {!connectionTestResult.ok &&
                          isQuotaOrOverloadFailure(
                            connectionTestResult.errorCategory,
                            undefined,
                            `${connectionTestResult.message} ${connectionTestResult.rawErrorSnippet || ''}`
                          ) && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleOnboardingAutoProbe()}
                                disabled={isProbing}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11px] font-semibold whitespace-nowrap transition"
                              >
                                <Lightning size={12} weight="fill" />
                                <span>一键自动探通可用模型</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSwitchProvider('gemini_cli')}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border border-[#B9DEC9] bg-white hover:bg-[#E7F4EE] text-[11px] font-semibold text-[#15694B] whitespace-nowrap transition"
                              >
                                <TerminalWindow size={12} weight="duotone" />
                                <span>改用本机 Gemini CLI（免 API 限额）</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSwitchProvider('openai_compatible')}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] text-[11px] font-medium text-[#14241E] whitespace-nowrap transition"
                              >
                                <Globe size={12} weight="duotone" className="text-[#1B7F5C]" />
                                <span>切换 OpenAI 兼容接口</span>
                              </button>
                            </div>
                          )}
                      </div>
                    )}

                    {/* Search Box + Expand All Toggle */}
                    <div className="space-y-2 pt-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52665E]">
                        <span className="font-mono-num">
                          {discoveredModels.length > 0
                            ? `已拉取 ${discoveredModels.length} 个模型（最新代优先 · 含同代轻量）`
                            : '快捷预设（最新代动态别名 · 点击即选）'}
                        </span>
                        {quickPickModels.length > mixedQuickPickModels.length &&
                          !trimmedModelSearch && (
                            <button
                              type="button"
                              onClick={() =>
                                setShowAllDiscoveredModels((v) => !v)
                              }
                              className="inline-flex items-center gap-1 font-mono-num text-[11.5px] font-semibold text-[#1B7F5C] hover:underline whitespace-nowrap"
                            >
                              {showAllDiscoveredModels ? (
                                <>
                                  <CaretUp size={12} weight="bold" />
                                  <span>收起</span>
                                </>
                              ) : (
                                <>
                                  <CaretDown size={12} weight="bold" />
                                  <span>展开全部 {quickPickModels.length} 个模型</span>
                                </>
                              )}
                            </button>
                          )}
                      </div>

                      <div className="relative">
                        <MagnifyingGlass
                          size={13}
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7C8F87] pointer-events-none"
                        />
                        <input
                          type="text"
                          value={modelSearchQuery}
                          onChange={(e) => setModelSearchQuery(e.target.value)}
                          placeholder={`搜索全部 ${quickPickModels.length} 个已拉取模型，如 lite / flash / gemma`}
                          className="w-full pl-8 pr-8 py-1.5 rounded-[8px] bg-[#FAFDFB] border border-[#DCE5DF] text-[11.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C] focus:bg-white"
                        />
                        {modelSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setModelSearchQuery('')}
                            aria-label="清空模型搜索"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7C8F87] hover:text-[#14241E]"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>

                      {trimmedModelSearch && (
                        <div className="font-mono-num text-[11px] text-[#52665E]">
                          搜索匹配 {visibleGeminiModels.length} / {quickPickModels.length} 个模型
                        </div>
                      )}

                      <div
                        className={
                          showAllDiscoveredModels || trimmedModelSearch
                            ? 'max-h-[185px] overflow-y-auto rounded-[9px] border border-[#DCE5DF] bg-[#FAFDFB] p-2'
                            : ''
                        }
                      >
                        {visibleGeminiModels.length === 0 ? (
                          <div className="text-[11.5px] text-[#7C8F87] py-1">
                            未匹配到对应模型，可直接在上方的模型 ID 输入框手填任意名称。
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {visibleGeminiModels.map((m) => {
                              const selected = geminiModel.trim() === m.id;
                              const badgeLabel = getGeminiModelBadge(
                                m,
                                maxGeminiMajorGen
                              );
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => {
                                    setGeminiModel(m.id);
                                    setDiagnosticResult(null);
                                    setConnectionTestResult(null);
                                  }}
                                  title={m.description || m.displayName}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono-num text-[11px] whitespace-nowrap transition ${
                                    selected
                                      ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white font-semibold'
                                      : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#14241E] hover:border-[#B9DEC9] hover:bg-[#E7F4EE]'
                                  }`}
                                >
                                  {selected && <Check size={10} weight="bold" />}
                                  <span>{m.id}</span>
                                  {badgeLabel && (
                                    <span
                                      className={`px-1.5 py-0 rounded-full text-[9.5px] font-sans font-semibold border ${
                                        selected
                                          ? 'bg-white/20 text-white border-white/30'
                                          : 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                                      }`}
                                    >
                                      {badgeLabel}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Live Diagnostic Verification in Onboarding */}
                  <div className="space-y-2 pt-1 border-t border-[#E4EDE7]">
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#14241E]">
                        <ChatCircleDots size={14} weight="duotone" className="text-[#1B7F5C]" />
                        <span>实测对话验证（可选）</span>
                      </span>
                      <span className="text-[11px] text-[#52665E]">
                        一眼确认当前 Key 与模型可实时连通
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={diagnosticPrompt}
                        onChange={(e) => setDiagnosticPrompt(e.target.value)}
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-[8px] bg-white border border-[#DCE5DF] text-[12px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleOnboardingRunDiagnostic()}
                        disabled={isRunningDiagnostic}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 text-white text-[12px] font-semibold whitespace-nowrap transition shrink-0"
                      >
                        {isRunningDiagnostic ? (
                          <ArrowsClockwise size={13} className="animate-spin" />
                        ) : (
                          <PaperPlaneTilt size={13} weight="fill" />
                        )}
                        <span>{isRunningDiagnostic ? '实测中...' : '发送实测对话'}</span>
                      </button>
                    </div>
                    {diagnosticResult && (
                      <div
                        className={`rounded-[9px] border p-2.5 space-y-2 text-[12px] ${
                          diagnosticResult.ok
                            ? diagnosticResult.attribution.isLiveExternal
                              ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                              : 'border-[#DCE5DF] bg-[#EFF4F0]'
                            : 'border-[#F3BEBE] bg-[#FCECEC]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              diagnosticResult.ok
                                ? diagnosticResult.attribution.isLiveExternal
                                  ? 'text-[#15694B]'
                                  : 'text-[#52665E]'
                                : 'text-[#C43131]'
                            }`}
                          >
                            {diagnosticResult.ok ? (
                              <CheckCircle size={13} weight="fill" />
                            ) : (
                              <WarningCircle size={13} weight="fill" />
                            )}
                            <span>
                              {diagnosticResult.ok
                                ? diagnosticResult.attribution.isLiveExternal
                                  ? `真实 Gemini API 实时响应 (${diagnosticResult.attribution.model})`
                                  : '内置离线引擎响应'
                                : '调用失败（当前未走真实 Gemini）'}
                            </span>
                          </span>
                          <span className="font-mono-num text-[11px] text-[#52665E]">
                            {diagnosticResult.httpStatus
                              ? `HTTP ${diagnosticResult.httpStatus} · `
                              : ''}
                            {diagnosticResult.attribution.latencyMs ?? 0}ms
                          </span>
                        </div>
                        {diagnosticResult.errorMessage && (
                          <div className="text-[11.5px] text-[#C43131]">
                            {diagnosticResult.errorMessage}
                          </div>
                        )}
                        {!diagnosticResult.ok && diagnosticResult.rawErrorSnippet && (
                          <div className="rounded-[6px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 font-mono-num text-[10.5px] text-[#52665E] break-all">
                            <span className="font-semibold text-[#14241E]">
                              Google 原始报错：
                            </span>
                            {diagnosticResult.rawErrorSnippet}
                          </div>
                        )}
                        {!diagnosticResult.ok &&
                          isQuotaOrOverloadFailure(
                            diagnosticResult.errorCategory,
                            diagnosticResult.httpStatus,
                            `${diagnosticResult.errorMessage || ''} ${diagnosticResult.rawErrorSnippet || ''}`
                          ) && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => void handleOnboardingAutoProbe()}
                                disabled={isProbing}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11px] font-semibold whitespace-nowrap transition"
                              >
                                <Lightning size={12} weight="fill" />
                                <span>一键自动探通可用模型</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSwitchProvider('gemini_cli')}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border border-[#B9DEC9] bg-white hover:bg-[#E7F4EE] text-[11px] font-semibold text-[#15694B] whitespace-nowrap transition"
                              >
                                <TerminalWindow size={12} weight="duotone" />
                                <span>改用本机 Gemini CLI（免 API 限额）</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSwitchProvider('openai_compatible')}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] text-[11px] font-medium text-[#14241E] whitespace-nowrap transition"
                              >
                                <Globe size={12} weight="duotone" className="text-[#1B7F5C]" />
                                <span>切换 OpenAI 兼容接口</span>
                              </button>
                            </div>
                          )}
                        {diagnosticResult.replyText && (
                          <div className="rounded-[7px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] text-[#14241E]">
                            <MathText text={diagnosticResult.replyText} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : aiProvider === 'gemini_cli' ? (
                <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-2.5">
                  <label
                    htmlFor="ob-gemini-cli"
                    className="block text-[12.5px] font-semibold text-[#14241E]"
                  >
                    本机 Gemini CLI 命令名或完整路径
                  </label>
                  <input
                    id="ob-gemini-cli"
                    type="text"
                    value={geminiCliCommand}
                    onChange={(e) => setGeminiCliCommand(e.target.value)}
                    placeholder="gemini"
                    className="w-full max-w-sm px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[13px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                  />
                  <p className="text-[11.5px] text-[#52665E]">
                    桌面端会通过子进程调用该命令完成课程大纲拆解与主观题批改，免受 Gemini API 免费层配额限流影响。
                  </p>
                </div>
              ) : (
                <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="ob-openai-base-url"
                        className="block text-[12px] font-semibold text-[#14241E] mb-1.5"
                      >
                        API Base URL
                      </label>
                      <input
                        id="ob-openai-base-url"
                        type="url"
                        value={openaiBaseUrl}
                        onChange={(e) => {
                          setOpenaiBaseUrl(e.target.value);
                          setConnectionTestResult(null);
                        }}
                        placeholder="https://api.openai.com/v1"
                        className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="ob-openai-key"
                        className="block text-[12px] font-semibold text-[#14241E] mb-1.5"
                      >
                        API Key
                      </label>
                      <div className="relative">
                        <input
                          id="ob-openai-key"
                          type={showOpenaiKey ? 'text' : 'password'}
                          value={openaiApiKey}
                          onChange={(e) => {
                            setOpenaiApiKey(e.target.value);
                            setConnectionTestResult(null);
                          }}
                          placeholder="sk-..."
                          className="w-full pr-9 pl-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowOpenaiKey((v) => !v)}
                          aria-label={showOpenaiKey ? '隐藏 Key' : '显示 Key'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C8F87] hover:text-[#14241E]"
                        >
                          {showOpenaiKey ? <EyeSlash size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="ob-openai-model"
                        className="block text-[12px] font-semibold text-[#14241E] mb-1.5"
                      >
                        模型名称
                      </label>
                      <input
                        id="ob-openai-model"
                        type="text"
                        value={openaiModel}
                        onChange={(e) => {
                          setOpenaiModel(e.target.value);
                          setConnectionTestResult(null);
                        }}
                        placeholder="gpt-4o-mini"
                        className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOnboardingFetchModels()}
                      disabled={isFetchingModels}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#E7F4EE] hover:bg-[#D9EFE4] disabled:opacity-60 border border-[#B9DEC9] text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap transition"
                    >
                      <CloudArrowDown size={13} weight="duotone" />
                      <span>{isFetchingModels ? '拉取中...' : '拉取最新模型'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOnboardingTestConnection()}
                      disabled={isTestingConnection}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-white hover:bg-[#EFF4F0] disabled:opacity-60 border border-[#DCE5DF] text-[11.5px] font-medium text-[#14241E] whitespace-nowrap transition"
                    >
                      <PlugCharging size={13} weight="duotone" className="text-[#1B7F5C]" />
                      <span>{isTestingConnection ? '测试中...' : '测试连接'}</span>
                    </button>
                  </div>
                  {fetchHint && (
                    <div
                      className={`text-[11.5px] px-2.5 py-1 rounded-[7px] border ${
                        fetchHint.ok
                          ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                          : 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                      }`}
                    >
                      {fetchHint.message}
                    </div>
                  )}
                  {discoveredModels.length > 0 && (
                    <div className="max-h-[120px] overflow-y-auto flex flex-wrap gap-1.5">
                      {discoveredModels.map((m) => {
                        const selected = openaiModel.trim() === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setOpenaiModel(m.id);
                              setConnectionTestResult(null);
                            }}
                            className={`px-2 py-0.5 rounded-full border font-mono-num text-[11px] whitespace-nowrap transition ${
                              selected
                                ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white font-semibold'
                                : 'border-[#DCE5DF] bg-white text-[#14241E] hover:border-[#B9DEC9] hover:bg-[#E7F4EE]'
                            }`}
                          >
                            {m.id}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {connectionTestResult && (
                    <div
                      className={`rounded-[8px] border px-2.5 py-1.5 text-[11.5px] ${
                        connectionTestResult.ok
                          ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                          : 'border-[#F3BEBE] bg-[#FCECEC] text-[#C43131]'
                      }`}
                    >
                      {connectionTestResult.message}
                    </div>
                  )}
                </div>
              )}

              {/* Explicit Multimodal OCR & Scratchpad Grading Disclosure */}
              <div
                role="note"
                aria-label="拍照识题与演草纸批改须知"
                className="rounded-[12px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] p-3.5 flex items-start gap-2.5"
              >
                <WarningCircle
                  size={18}
                  weight="duotone"
                  className="text-[var(--qh-warn)] shrink-0 mt-0.5"
                />
                <div className="space-y-1 min-w-0">
                  <div className="text-[12.5px] font-semibold text-[var(--qh-warn)]">
                    拍照识题与演草纸批改须知
                  </div>
                  <p className="text-[12px] text-[var(--qh-ink-secondary)] leading-relaxed">
                    拍照录纸质错题、上传/粘贴手写演草纸批改依赖
                    <strong className="font-semibold text-[var(--qh-ink)]">
                      支持多模态视觉能力的外部模型
                    </strong>
                    （如 Gemini API 或支持视觉的 OpenAI 兼容模型）。若选择暂不配置而使用内置离线引擎，文字排期、题库刷题、闪卡与锁屏均可正常使用，但系统
                    <strong className="font-semibold text-[var(--qh-ink)]">
                      无法真正识别图片内容
                    </strong>
                    ，仅提供离线演示兜底。
                  </p>
                </div>
              </div>

              {/* Built-in zero-config callout */}
              <div className="rounded-[12px] border border-[#B9DEC9] bg-[#F2FAF6] p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Sparkle
                    size={17}
                    weight="duotone"
                    className="text-[#1B7F5C] shrink-0 mt-0.5"
                  />
                  <div className="text-[12px] text-[#52665E] leading-relaxed">
                    <strong className="text-[#14241E]">
                      没有 API Key 也能立刻开跑：
                    </strong>
                    内置离线引擎已预装四科考纲、全量题库、数学二 LaTeX 解析、269 张闪卡与规则演示兜底（不含真实图片 OCR 识别）。
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleFinish(true)}
                  className="shrink-0 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#E7F4EE] border border-[#B9DEC9] text-[#15694B] text-[12px] font-semibold whitespace-normal sm:whitespace-nowrap text-center transition active:scale-[0.98]"
                >
                  暂不配置，先用内置智能引擎体验
                </button>
              </div>

              {/* Reassuring Default-Off Webhook Note */}
              <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3.5 py-2 flex items-center gap-2 text-[11.5px] text-[var(--qh-ink-secondary)]">
                <ShieldCheck
                  size={15}
                  weight="duotone"
                  className="text-[var(--qh-accent)] shrink-0"
                />
                <span>
                  说明：哥哥远程督学 Webhook 默认处于关闭状态，不会在未配置时发送任何外部通知。
                </span>
              </div>
            </>
          )}
        </div>

        {/* Footer Controls */}
        <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-4 border-t border-[#DCE5DF] bg-[#FAFDFB] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[13px] font-medium text-[#14241E] transition active:scale-[0.98]"
              >
                <ArrowLeft size={14} />
                <span>上一步</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[12px] text-[#52665E]">
                <ShieldCheck size={15} weight="duotone" className="text-[#1B7F5C]" />
                <span>{profileMode === 'formal' ? '无需配置 AI，学习记录会保存在本机' : '演示数据和正式学习记录分开保存'}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <span>{step === 1 ? '继续配置专注' : '选择批改方式'}</span>
                <ArrowRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleFinish(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <CheckCircle size={15} weight="duotone" />
                <span>完成配置，开启 28 考研</span>
              </button>
            )}
            {step === 1 && profileMode === 'formal' && (
              <button type="button" onClick={startLesson}
                className="qh-focus-ring inline-flex items-center gap-1.5 rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#15694B]">
                开始新手引导 <ArrowRight size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
