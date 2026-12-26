import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  CalendarBlank,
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
  LockKey,
  PaperPlaneTilt,
  ShieldCheck,
  Sparkle,
  TerminalWindow,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  DEFAULT_GEMINI_BASE_URL,
  DEFAULT_GEMINI_MODELS,
  fetchAvailableModels,
  runLiveAiDiagnostic,
} from '../../services/aiAgent';
import { daysBetween } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  AiConfig,
  AiDiagnosticResult,
  AiProvider,
  DiscoveredModelOption,
  OnboardingPatch,
  ProfileMode,
  StudyStage,
  SupervisionLevel,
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

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  open,
  onClose,
}) => {
  const { state, platform, todayKey, completeOnboarding } = useStudyStore();
  const isMac = platform === 'darwin';
  const osShortLabel = isMac ? 'macOS' : 'Win11';

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1 state
  const [profileMode, setProfileMode] = useState<ProfileMode>(
    state.profileMode === 'demo' ? 'demo' : 'formal'
  );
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
    state.aiConfig.provider === 'openai_compatible'
      ? 'gemini_api'
      : state.aiConfig.provider || 'gemini_api'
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
  const [geminiCliCommand, setGeminiCliCommand] = useState<string>(
    state.aiConfig.geminiCliCommand || 'gemini'
  );
  const [discoveredModels, setDiscoveredModels] = useState<
    DiscoveredModelOption[]
  >(state.aiConfig.discoveredModels || []);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [fetchHint, setFetchHint] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [diagnosticPrompt, setDiagnosticPrompt] = useState(
    '请用一句话说明你是哪个模型，并给出 $\\lim_{x \\to 0}\\frac{\\sin x}{x}$ 的结果。'
  );
  const [isRunningDiagnostic, setIsRunningDiagnostic] = useState(false);
  const [diagnosticResult, setDiagnosticResult] =
    useState<AiDiagnosticResult | null>(null);
  const [showKey, setShowKey] = useState(false);

  // Sync defaults when modal opens
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setProfileMode(state.profileMode === 'demo' ? 'demo' : 'formal');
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
        : state.aiConfig.geminiApiKey
          ? 'gemini_api'
          : 'gemini_api'
    );
    setGeminiApiKey(state.aiConfig.geminiApiKey || '');
    setGeminiModel(state.aiConfig.geminiModel || 'gemini-flash-latest');
    setGeminiBaseUrl(state.aiConfig.geminiBaseUrl || '');
    setGeminiCliCommand(state.aiConfig.geminiCliCommand || 'gemini');
    setDiscoveredModels(state.aiConfig.discoveredModels || []);
    setFetchHint(null);
    setDiagnosticResult(null);
    setShowKey(false);
  }, [open]);

  const countdownDays = useMemo(() => {
    if (!examTargetDate) return 358;
    return Math.max(0, daysBetween(todayKey, examTargetDate));
  }, [todayKey, examTargetDate]);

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
    geminiCliCommand: geminiCliCommand.trim() || 'gemini',
  });

  const handleOnboardingFetchModels = async () => {
    setIsFetchingModels(true);
    setFetchHint(null);
    try {
      const res = await fetchAvailableModels(buildDraftAiConfig());
      if (res.ok && res.models.length > 0) {
        setDiscoveredModels(res.models);
      }
      setFetchHint({ ok: res.ok, message: res.message });
    } finally {
      setIsFetchingModels(false);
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

  const quickPickModels =
    discoveredModels.length > 0 ? discoveredModels : DEFAULT_GEMINI_MODELS;

  const buildPatch = (overrideProvider?: AiProvider): OnboardingPatch => {
    const resolvedProvider: AiProvider =
      overrideProvider ??
      (aiProvider === 'gemini_api' && !geminiApiKey.trim()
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
        geminiCliCommand: geminiCliCommand.trim() || 'gemini',
        discoveredModels:
          discoveredModels.length > 0 ? discoveredModels : undefined,
        enableMultimodalGrading: true,
        fallbackToBuiltin: true,
      },
    };
  };

  const handleFinish = (useBuiltinNow = false) => {
    const patch = buildPatch(useBuiltinNow ? 'builtin' : undefined);
    completeOnboarding(patch);
    onClose?.();
  };

  const handleDismiss = () => {
    completeOnboarding(buildPatch('builtin'));
    onClose?.();
  };

  const stepsMeta = [
    { num: 1 as const, label: '28 考研目标与节奏' },
    { num: 2 as const, label: `${osShortLabel} 高强度接管` },
    { num: 3 as const, label: '接入 Gemini 大脑' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14241E]/45 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-wizard-title"
    >
      <div className="w-full max-w-[740px] max-h-[88vh] flex flex-col rounded-[16px] bg-white border border-[#DCE5DF] shadow-[0_20px_50px_rgba(20,36,30,0.22)] overflow-hidden">
        {/* Top Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[#DCE5DF] bg-[#FAFDFB]">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[11px] bg-[#1B7F5C] flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(27,127,92,0.28)]">
                <GraduationCap size={21} weight="duotone" className="text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                    青禾学律 · 首次启动向导
                  </span>
                  <span className="text-[11.5px] font-mono-num text-[#52665E]">
                    第 {step} / 3 步
                  </span>
                </div>
                <h2
                  id="onboarding-wizard-title"
                  className="mt-1 text-[18px] font-semibold text-[#14241E] tracking-tight"
                >
                  {step === 1 && '设定 28 考研目标与每日学习节奏'}
                  {step === 2 && `确认 ${osShortLabel} 高强度防摸鱼接管策略`}
                  {step === 3 && '接入 Gemini 大脑（拍照批改数二与英一）'}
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
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {stepsMeta.map((item) => {
              const isCurrent = step === item.num;
              const isDone = step > item.num;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => setStep(item.num)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-[10px] border text-left transition ${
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
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* STEP 1: Target & Rhythm */}
          {step === 1 && (
            <>
              <div className="rounded-[12px] border border-[#B9DEC9] bg-[#F2FAF6] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[12px] font-medium text-[#15694B]">
                    已为你预填 28 考研档案（西南大学大三 → 冲刺目标）
                  </div>
                  <div className="mt-1 text-[15px] font-semibold text-[#14241E]">
                    {targetUniversity || '南京大学'} · {targetMajor || '生物学'}
                    <span className="ml-2 text-[12.5px] font-normal text-[#52665E]">
                      {examTargetDate || '2027-12-18'} 初试 · 长期备考正式启程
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAiProvider('gemini_api')}
                  className={`text-left p-4 rounded-[12px] border transition qh-focus-ring ${
                    aiProvider === 'gemini_api'
                      ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                      : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#14241E]">
                      <Key size={15} weight="duotone" className="text-[#1B7F5C]" />
                      <span>Gemini API Key</span>
                    </span>
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                      推荐拍照批改
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-[#52665E] leading-relaxed">
                    支持考研数学二演草纸拍照/截图粘贴逐行批改步骤分，以及英语一翻译与大小作文五档精批。
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setAiProvider('gemini_cli')}
                  className={`text-left p-4 rounded-[12px] border transition qh-focus-ring ${
                    aiProvider === 'gemini_cli'
                      ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                      : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#14241E]">
                      <TerminalWindow
                        size={15}
                        weight="duotone"
                        className="text-[#1B7F5C]"
                      />
                      <span>本机 Gemini CLI</span>
                    </span>
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#EFF4F0] text-[#52665E]">
                      免填 Key
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-[#52665E] leading-relaxed">
                    若本机 {isMac ? 'macOS' : 'Windows'} 已登录命令行 <code className="font-mono-num">gemini</code> 工具，可直接免密调用。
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
                        }}
                        placeholder={DEFAULT_GEMINI_BASE_URL}
                        className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                      />
                    </div>
                  </div>

                  {/* Free-text Model Input + Live Discovery + Quick-Pick Chips */}
                  <div className="space-y-2 rounded-[10px] border border-[#DCE5DF] bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="ob-gemini-model"
                        className="flex items-center gap-1.5 text-[12px] font-semibold text-[#14241E]"
                      >
                        <Cpu size={14} weight="duotone" className="text-[#1B7F5C]" />
                        <span>Gemini 模型 ID（支持自由输入最新模型）</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleOnboardingFetchModels()}
                        disabled={isFetchingModels}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#E7F4EE] hover:bg-[#D9EFE4] disabled:opacity-60 border border-[#B9DEC9] text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap transition"
                      >
                        {isFetchingModels ? (
                          <ArrowsClockwise size={13} className="animate-spin" />
                        ) : (
                          <CloudArrowDown size={13} weight="duotone" />
                        )}
                        <span>
                          {isFetchingModels ? '拉取中...' : '一键拉取最新可用模型'}
                        </span>
                      </button>
                    </div>

                    <input
                      id="ob-gemini-model"
                      type="text"
                      value={geminiModel}
                      onChange={(e) => {
                        setGeminiModel(e.target.value);
                        setDiagnosticResult(null);
                      }}
                      placeholder="可手填任意最新模型，如 gemini-flash-latest / gemini-2.5-flash"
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

                    <div className="flex flex-wrap gap-1.5">
                      {quickPickModels.slice(0, 8).map((m) => {
                        const selected = geminiModel.trim() === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setGeminiModel(m.id);
                              setDiagnosticResult(null);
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
                          </button>
                        );
                      })}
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
                        className={`rounded-[9px] border p-2.5 space-y-1.5 text-[12px] ${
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
                        {diagnosticResult.replyText && (
                          <div className="rounded-[7px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] text-[#14241E]">
                            <MathText text={diagnosticResult.replyText} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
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
                    桌面端会通过子进程调用该命令完成课程大纲拆解与主观题批改。
                  </p>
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
                  className="shrink-0 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#E7F4EE] border border-[#B9DEC9] text-[#15694B] text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98]"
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
        <div className="px-6 py-4 border-t border-[#DCE5DF] bg-[#FAFDFB] flex flex-wrap items-center justify-between gap-3">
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
                <span>全部配置仅保存在本机，随时可在设置中调整</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <span>
                  {step === 1
                    ? `下一步：${osShortLabel} 接管配置`
                    : '下一步：配置 Gemini 大脑'}
                </span>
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
          </div>
        </div>
      </div>
    </div>
  );
};
