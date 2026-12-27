import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowSquareOut,
  ArrowsClockwise,
  CaretDown,
  CaretUp,
  ChatCircleDots,
  Check,
  CheckCircle,
  CloudArrowDown,
  Copy,
  Cpu,
  DownloadSimple,
  Eye,
  EyeSlash,
  Globe,
  Info,
  Key,
  Lightning,
  MagnifyingGlass,
  Package,
  PaperPlaneTilt,
  PlugCharging,
  ShieldCheck,
  SignIn,
  SlidersHorizontal,
  Sparkle,
  TerminalWindow,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  DEFAULT_GEMINI_BASE_URL,
  DEFAULT_GEMINI_MODELS,
  buildMixedGeminiQuickPicks,
} from '../../../services/aiAgent';
import { DEFAULT_GEMINI_CLI_MODEL_OPTIONS } from '../../../services/ai/geminiModels';
import { desktopBridge } from '../../../services/desktopBridge';
import { GITHUB_RELEASES_URL } from '../../../services/updateChecker';
import { useStudyStore } from '../../../store/useStudyStore';
import type {
  AiConnectionTestResult,
  AiProvider,
  DiscoveredModelOption,
  GeminiAutoProbeResult,
  GeminiCliAuthSource,
  GeminiCliInspectResult,
  GeminiCliInstallResult,
  GeminiErrorCategory,
  GeminiProbeStepResult,
} from '../../../types';
import { MathText } from '../../common/MathText';

const DEFAULT_DIAGNOSTIC_PROMPT =
  '请用一句话说明你是哪个模型，并给出 $\\lim_{x \\to 0}\\frac{\\sin x}{x}$ 的结果。';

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

const WINGET_NODE_INSTALL_CMD = 'winget install OpenJS.NodeJS.LTS';
const BREW_NODE_INSTALL_CMD = 'brew install node';
const NODEJS_DOWNLOAD_URL = 'https://nodejs.org/zh-cn/download';

function describeCliAuthSource(source: GeminiCliAuthSource): string {
  switch (source) {
    case 'oauth_creds':
      return '已检测到本机 Google OAuth 凭据（~/.gemini/oauth_creds.json）';
    case 'google_accounts':
      return '已检测到本机 Google 账号会话（~/.gemini/google_accounts.json）';
    case 'env_api_key':
      return '已检测到环境变量 GEMINI_API_KEY';
    case 'settings':
      return '已检测到本机 Gemini CLI 配置（~/.gemini/settings.json）';
    default:
      return '尚未检测到登录态，请唤起终端完成 Google 账号授权';
  }
}

const AI_PROVIDERS: Array<{
  id: AiProvider;
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: 'emerald' | 'amber';
}> = [
  {
    id: 'builtin',
    title: '内置智能引擎',
    subtitle: '零配置离线可用 · 大纲拆解与批改',
  },
  {
    id: 'gemini_api',
    title: 'Gemini API',
    subtitle: '直连 Google Gemini · 数二演草纸极速识图',
    badge: '极速/识图',
    badgeTone: 'amber',
  },
  {
    id: 'gemini_cli',
    title: '本机 Gemini CLI',
    subtitle: 'Google 账号免费高额度 · 免 Key 零账单',
    badge: '省钱推荐',
    badgeTone: 'emerald',
  },
  {
    id: 'openai_compatible',
    title: 'OpenAI 兼容接口',
    subtitle: '支持自定义 Base URL 与任意兼容模型',
  },
];

export interface AiEngineTabProps {
  pulsingSectionId: string | null;
}

export const AiEngineTab: React.FC<AiEngineTabProps> = ({ pulsingSectionId }) => {
  const {
    state,
    isElectron,
    platform,
    isFetchingModels,
    isProbingModels,
    isRunningDiagnostic,
    lastDiagnosticResult,
    setDownloadModalOpen,
    pushToast,
    updateAiConfig,
    testAiEngine,
    fetchAvailableAiModels,
    autoProbeAiModel,
    runAiDiagnostic,
  } = useStudyStore();

  const { aiConfig } = state;

  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);
  const [diagnosticPrompt, setDiagnosticPrompt] = useState(
    DEFAULT_DIAGNOSTIC_PROMPT
  );
  const [modelFetchStatus, setModelFetchStatus] = useState<{
    ok: boolean;
    message: string;
    count: number;
  } | null>(null);
  const [modelSearchQuery, setModelSearchQuery] = useState('');
  const [showAllDiscoveredModels, setShowAllDiscoveredModels] = useState(false);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionTestResult, setConnectionTestResult] =
    useState<AiConnectionTestResult | null>(null);
  const [isLocalProbing, setIsLocalProbing] = useState(false);
  const [probeProgress, setProbeProgress] = useState<{
    index: number;
    total: number;
    modelId: string;
  } | null>(null);
  const [probeSteps, setProbeSteps] = useState<GeminiProbeStepResult[]>([]);
  const [probeResult, setProbeResult] = useState<GeminiAutoProbeResult | null>(
    null
  );

  // Wave 8 (v3.4.0): Local Gemini CLI 3-Step One-Click Setup Wizard State
  const [cliInspect, setCliInspect] = useState<GeminiCliInspectResult | null>(null);
  const [isInspectingCli, setIsInspectingCli] = useState(false);
  const [isInstallingCli, setIsInstallingCli] = useState(false);
  const [cliInstallResult, setCliInstallResult] =
    useState<GeminiCliInstallResult | null>(null);
  const [isLaunchingCliLogin, setIsLaunchingCliLogin] = useState(false);
  const [cliLoginNotice, setCliLoginNotice] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [showCliAdvanced, setShowCliAdvanced] = useState(false);
  const [copiedCommandKey, setCopiedCommandKey] = useState<'win' | 'mac' | null>(
    null
  );
  const cliInspectSeqRef = useRef(0);
  const cliCommandRef = useRef(aiConfig.geminiCliCommand);
  cliCommandRef.current = aiConfig.geminiCliCommand;

  const aiSectionPulse = pulsingSectionId === 'ai-engine-settings';
  const isMac = platform === 'darwin';
  const pasteShortcut = isMac ? '⌘V' : 'Ctrl+V';

  const runCliInspection = useCallback(
    async (options?: {
      commandOverride?: string;
      silent?: boolean;
      forceBackfillPath?: boolean;
    }): Promise<GeminiCliInspectResult | null> => {
      if (!isElectron) return null;
      const seq = ++cliInspectSeqRef.current;
      setIsInspectingCli(true);
      try {
        const cmd =
          options?.commandOverride !== undefined
            ? options.commandOverride
            : cliCommandRef.current;
        const result = await desktopBridge.inspectGeminiCli(cmd);
        if (seq !== cliInspectSeqRef.current) return null;
        setCliInspect(result);

        if (result.cliFound && result.cliPath) {
          const currentCmd = (cliCommandRef.current || '').trim();
          const shouldBackfill =
            options?.forceBackfillPath ||
            !currentCmd ||
            currentCmd === 'gemini';
          if (shouldBackfill && currentCmd !== result.cliPath) {
            updateAiConfig({ geminiCliCommand: result.cliPath });
          }
        }

        if (!options?.silent) {
          if (result.cliFound && result.authDetected) {
            pushToast({
              kind: 'success',
              title: '本机 Gemini CLI 全部就绪',
              detail: `已定位 ${result.cliPath || 'gemini'}，Google 账号登录态已生效。`,
            });
          } else if (result.cliFound && !result.authDetected) {
            pushToast({
              kind: 'info',
              title: '已检测到 Gemini CLI，待完成登录',
              detail: '请点击第 ③ 步「一键打开终端完成 Google 登录」。',
            });
          } else if (!result.nodeFound) {
            pushToast({
              kind: 'warning',
              title: '尚未检测到 Node.js / npm 环境',
              detail: '请按第 ① 步安装 Node.js LTS 后重新检测。',
            });
          }
        }
        return result;
      } catch (err) {
        if (seq === cliInspectSeqRef.current && !options?.silent) {
          pushToast({
            kind: 'warning',
            title: '体检检测遇到异常',
            detail: err instanceof Error ? err.message : String(err),
          });
        }
        return null;
      } finally {
        if (seq === cliInspectSeqRef.current) {
          setIsInspectingCli(false);
        }
      }
    },
    [isElectron, pushToast, updateAiConfig]
  );

  // Silent automatic inspection whenever the user switches to the Local Gemini CLI card on desktop
  useEffect(() => {
    if (aiConfig.provider === 'gemini_cli' && isElectron) {
      void runCliInspection({ silent: true });
    }
  }, [aiConfig.provider, isElectron, runCliInspection]);

  const handleInstallGeminiCli = async () => {
    if (!isElectron || isInstallingCli) return;
    setIsInstallingCli(true);
    setCliInstallResult(null);
    setCliLoginNotice(null);
    try {
      const res = await desktopBridge.installGeminiCli();
      setCliInstallResult(res);
      if (res.inspect) {
        setCliInspect(res.inspect);
        if (res.inspect.cliFound && res.inspect.cliPath) {
          updateAiConfig({ geminiCliCommand: res.inspect.cliPath });
        }
      } else {
        await runCliInspection({ silent: true, forceBackfillPath: true });
      }
      pushToast({
        kind: res.ok ? 'success' : 'warning',
        title: res.ok ? 'Gemini CLI 安装成功' : 'Gemini CLI 安装未完成',
        detail: res.message,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setCliInstallResult({
        ok: false,
        code: 'install_failed',
        message: `安装调用异常：${msg}`,
        logs: msg,
      });
      pushToast({
        kind: 'danger',
        title: '安装 Gemini CLI 失败',
        detail: msg,
      });
    } finally {
      setIsInstallingCli(false);
    }
  };

  const handleLaunchCliLogin = async () => {
    if (!isElectron || isLaunchingCliLogin) return;
    setIsLaunchingCliLogin(true);
    setCliLoginNotice(null);
    try {
      const targetCmd =
        cliInspect?.cliPath || aiConfig.geminiCliCommand || 'gemini';
      const res = await desktopBridge.launchGeminiCliLogin(targetCmd);
      setCliLoginNotice({ ok: res.ok, message: res.message });
      pushToast({
        kind: res.ok ? 'info' : 'warning',
        title: res.ok ? '已打开系统终端进行 Google 登录' : '未能自动打开终端',
        detail: res.message,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setCliLoginNotice({ ok: false, message: msg });
    } finally {
      setIsLaunchingCliLogin(false);
    }
  };

  const handleCopyInstallCommand = async (kind: 'win' | 'mac') => {
    const cmd =
      kind === 'win' ? WINGET_NODE_INSTALL_CMD : BREW_NODE_INSTALL_CMD;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCommandKey(kind);
      pushToast({
        kind: 'success',
        title: '已复制安装命令',
        detail: cmd,
      });
      setTimeout(() => {
        setCopiedCommandKey((prev) => (prev === kind ? null : prev));
      }, 2200);
    } catch {
      pushToast({
        kind: 'warning',
        title: '复制失败，请手动选中命令复制',
        detail: cmd,
      });
    }
  };

  const handleFetchModels = async () => {
    setModelFetchStatus(null);
    const res = await fetchAvailableAiModels();
    setModelFetchStatus({
      ok: res.ok,
      message: res.message,
      count: res.models.length,
    });
    setShowAllDiscoveredModels(false);
    setModelSearchQuery('');
  };

  const handleAutoProbe = async () => {
    setIsLocalProbing(true);
    setProbeResult(null);
    setProbeSteps([]);
    setProbeProgress({ index: 0, total: 8, modelId: '拉取账号最新代模型列表...' });
    setConnectionTestResult(null);
    try {
      const res = await autoProbeAiModel((step, index, total) => {
        setProbeProgress({
          index: index + 1,
          total,
          modelId: step.modelId,
        });
        setProbeSteps((prev) => [...prev, step]);
      });
      setProbeResult(res);
      setProbeSteps(res.tested);
    } finally {
      setIsLocalProbing(false);
      setProbeProgress(null);
    }
  };

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setConnectionTestResult(null);
    try {
      const res = await testAiEngine();
      setConnectionTestResult(res);
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleRunDiagnostic = async () => {
    await runAiDiagnostic(diagnosticPrompt.trim() || DEFAULT_DIAGNOSTIC_PROMPT);
  };

  const handleSwitchAiProvider = (next: AiProvider) => {
    updateAiConfig({ provider: next });
    setModelFetchStatus(null);
    setConnectionTestResult(null);
    setProbeResult(null);
    setProbeSteps([]);
    setProbeProgress(null);
  };

  const isProbingActive = isLocalProbing || isProbingModels;
  const discoveredModels = aiConfig.discoveredModels || [];
  const quickPickGeminiModels = useMemo(
    () => (discoveredModels.length > 0 ? discoveredModels : DEFAULT_GEMINI_MODELS),
    [discoveredModels]
  );

  const maxGeminiMajorGen = useMemo(() => {
    let maxGen = 0;
    for (const m of quickPickGeminiModels) {
      const gen = getModelMajorGen(m);
      if (gen > maxGen) maxGen = gen;
    }
    return maxGen;
  }, [quickPickGeminiModels]);

  const mixedQuickPickGeminiModels = useMemo(
    () => buildMixedGeminiQuickPicks(quickPickGeminiModels, 10),
    [quickPickGeminiModels]
  );

  const trimmedModelSearch = modelSearchQuery.trim().toLowerCase();

  const visibleGeminiModels = useMemo(() => {
    if (trimmedModelSearch) {
      return quickPickGeminiModels.filter((m) => {
        const hay = `${m.id} ${m.displayName || ''} ${m.description || ''}`.toLowerCase();
        return hay.includes(trimmedModelSearch);
      });
    }
    if (showAllDiscoveredModels) {
      return quickPickGeminiModels;
    }
    return mixedQuickPickGeminiModels;
  }, [
    trimmedModelSearch,
    quickPickGeminiModels,
    showAllDiscoveredModels,
    mixedQuickPickGeminiModels,
  ]);

  const fallbackQuickPickModels = useMemo(() => {
    const primary = aiConfig.geminiModel.trim();
    const candidates = quickPickGeminiModels.filter((m) => m.id.trim() !== primary);
    const mixed = buildMixedGeminiQuickPicks(candidates, 10);
    const prioritized = [
      ...mixed.filter(
        (m) =>
          isModelLatestGen(m, maxGeminiMajorGen) &&
          (m.quotaTier === 'high_quota' || m.isLiteOrOpen)
      ),
      ...mixed.filter(
        (m) =>
          isModelLatestGen(m, maxGeminiMajorGen) &&
          !(m.quotaTier === 'high_quota' || m.isLiteOrOpen)
      ),
      ...mixed.filter((m) => !isModelLatestGen(m, maxGeminiMajorGen)),
    ];
    const seen = new Set<string>();
    const unique: DiscoveredModelOption[] = [];
    for (const item of prioritized) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      unique.push(item);
      if (unique.length >= 6) break;
    }
    return unique;
  }, [quickPickGeminiModels, aiConfig.geminiModel, maxGeminiMajorGen]);

  const aiHeaderStatus = (() => {
    if (aiConfig.provider === 'builtin') {
      return {
        label: '内置离线引擎',
        classes: 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]',
      };
    }
    const status = aiConfig.connectionStatus ?? 'untested';
    if (status === 'connected') {
      const modelName =
        aiConfig.lastVerifiedModel ||
        (aiConfig.provider === 'openai_compatible'
          ? aiConfig.openaiModel
          : aiConfig.provider === 'gemini_cli'
            ? aiConfig.geminiCliModel?.trim()
              ? `gemini-cli (${aiConfig.geminiCliModel.trim()})`
              : 'gemini-cli'
            : aiConfig.geminiModel);
      return {
        label: `已验证连通 · ${modelName}${aiConfig.lastLatencyMs ? ` (${aiConfig.lastLatencyMs}ms)` : ''}`,
        classes: 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]',
      };
    }
    if (status === 'error') {
      return {
        label: '接口异常 · 当前回退内置引擎',
        classes: 'bg-[#FCECEC] text-[#C43131] border-[#F3BEBE]',
      };
    }
    return {
      label: '配置待验证 · 请发送实测对话',
      classes: 'bg-[#FEF6E7] text-[#B4690E] border-[#F2D6A2]',
    };
  })();

  return (
    <div className="space-y-6" role="tabpanel" aria-label="AI 与识图设置">
      {/* Section 4: AI Agent Configuration (Native Gemini Support) */}
      <section
        id="ai-engine-settings"
        className={`qh-card p-6 space-y-5 transition ${
          aiSectionPulse ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu size={20} weight="duotone" className="text-[#1B7F5C]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                AI 智能体配置（原生适配最新 Gemini）
              </h2>
              <p className="text-[12.5px] text-[#52665E]">
                驱动考研数学二演草纸拍照/截图步骤分批改、英语一翻译作文五档精批、本地讲义拆解与出题
              </p>
            </div>
          </div>
          <span
            className={`text-[12px] font-semibold border px-2.5 py-1 rounded-full whitespace-nowrap ${aiHeaderStatus.classes}`}
          >
            {aiHeaderStatus.label}
          </span>
        </div>

        {/* Provider Selector Cards */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          role="radiogroup"
          aria-label="AI 引擎提供方"
        >
          {AI_PROVIDERS.map((p) => {
            const active = aiConfig.provider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSwitchAiProvider(p.id)}
                className={`text-left p-3.5 rounded-[12px] border transition qh-focus-ring active:scale-[0.99] ${
                  active
                    ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                    : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    {p.title}
                  </span>
                  {p.badge && (
                    <span
                      className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                        p.badgeTone === 'amber'
                          ? 'bg-[#FEF6E7] text-[#B4690E] border-[#F2D6A2]'
                          : 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                      }`}
                    >
                      {p.badge}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11.5px] text-[#52665E] leading-relaxed">
                  {p.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* Explicit Multimodal OCR Disclosure Notice */}
        <div
          role="note"
          aria-label="多模态拍照识题须知"
          className="rounded-[12px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-4 py-3 flex items-start gap-2.5"
        >
          <WarningCircle
            size={18}
            weight="duotone"
            className="text-[var(--qh-warn)] shrink-0 mt-0.5"
          />
          <div className="text-[12.5px] text-[var(--qh-ink-secondary)] leading-relaxed">
            <strong className="font-semibold text-[var(--qh-warn)]">
              多模态视觉能力须知：
            </strong>
            拍照识题与手写演草纸批改支持{' '}
            <strong className="font-semibold text-[var(--qh-ink)]">
              Gemini API
            </strong>
            、桌面端{' '}
            <strong className="font-semibold text-[var(--qh-ink)]">
              本机 Gemini CLI
            </strong>
            （支持自动附临时图或混合走已配 Gemini API）或支持视觉的{' '}
            <strong className="font-semibold text-[var(--qh-ink)]">
              OpenAI 兼容模型
            </strong>
            ；内置离线引擎仅做规则演示，不执行真实图片识别。
          </div>
        </div>

        {/* Provider-Specific Configuration Form */}
        <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-4">
          {aiConfig.provider === 'builtin' && (
            <div className="flex items-start gap-3">
              <Info
                size={20}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0 mt-0.5"
              />
              <div className="text-[13px] text-[#52665E] leading-relaxed">
                <strong className="text-[#14241E]">
                  内置离线引擎已就绪（无需任何 API Key）：
                </strong>
                可离线解析本地讲义、生成结构化知识点与练习题，并提供文字版采分点规则演示（不执行真实图片识别）。如需真实拍照识题与手写演草纸批改，请切换至{' '}
                <strong className="text-[#15694B]">Gemini API</strong> 或支持视觉的{' '}
                <strong className="text-[#15694B]">OpenAI 兼容接口</strong>。
              </div>
            </div>
          )}

          {aiConfig.provider === 'gemini_api' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="gemini-api-key"
                    className="flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E] mb-1.5"
                  >
                    <Key size={14} className="text-[#1B7F5C]" />
                    <span>Gemini API Key</span>
                  </label>
                  <div className="relative">
                    <input
                      id="gemini-api-key"
                      type={showGeminiKey ? 'text' : 'password'}
                      value={aiConfig.geminiApiKey}
                      onChange={(e) =>
                        updateAiConfig({ geminiApiKey: e.target.value })
                      }
                      placeholder="AIzaSy...（仅保存在本机，不上传第三方）"
                      className="w-full pr-10 pl-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[13px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey((v) => !v)}
                      aria-label={showGeminiKey ? '隐藏 API Key' : '显示 API Key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C8F87] hover:text-[#14241E]"
                    >
                      {showGeminiKey ? <EyeSlash size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="gemini-base-url"
                    className="flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E] mb-1.5"
                  >
                    <Globe size={14} className="text-[#1B7F5C]" />
                    <span>自定义 Gemini API Base URL（可选，中转/代理填写）</span>
                  </label>
                  <input
                    id="gemini-base-url"
                    type="url"
                    value={aiConfig.geminiBaseUrl || ''}
                    onChange={(e) =>
                      updateAiConfig({ geminiBaseUrl: e.target.value })
                    }
                    placeholder={DEFAULT_GEMINI_BASE_URL}
                    className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                  />
                </div>
              </div>

              {/* Dynamic Model ID Input + Auto-Probe + Live Discovery + Search + Expand All */}
              <div className="space-y-3 rounded-[12px] border border-[#DCE5DF] bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="gemini-model-input"
                    className="flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]"
                  >
                    <Sparkle size={14} weight="duotone" className="text-[#1B7F5C]" />
                    <span>Gemini 模型 ID（最新代优先 · 支持自由输入）</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAutoProbe()}
                      disabled={isProbingActive || isFetchingModels || isTestingConnection}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 text-white text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                    >
                      {isProbingActive ? (
                        <ArrowsClockwise size={14} className="animate-spin" />
                      ) : (
                        <Lightning size={14} weight="fill" />
                      )}
                      <span>
                        {isProbingActive ? '正在自动探通...' : '一键自动探通可用模型'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleFetchModels()}
                      disabled={isFetchingModels || isProbingActive}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#E7F4EE] hover:bg-[#D9EFE4] disabled:opacity-60 border border-[#B9DEC9] text-[12px] font-semibold text-[#15694B] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                    >
                      {isFetchingModels ? (
                        <ArrowsClockwise size={14} className="animate-spin" />
                      ) : (
                        <CloudArrowDown size={14} weight="duotone" />
                      )}
                      <span>
                        {isFetchingModels ? '拉取中...' : '拉取最新模型'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTestConnection()}
                      disabled={isTestingConnection || isProbingActive}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#EFF4F0] disabled:opacity-60 border border-[#DCE5DF] text-[12px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                    >
                      {isTestingConnection ? (
                        <ArrowsClockwise size={14} className="animate-spin" />
                      ) : (
                        <PlugCharging size={14} weight="duotone" className="text-[#1B7F5C]" />
                      )}
                      <span>{isTestingConnection ? '测试中...' : '测试连接'}</span>
                    </button>
                  </div>
                </div>

                <input
                  id="gemini-model-input"
                  type="text"
                  value={aiConfig.geminiModel}
                  onChange={(e) => {
                    updateAiConfig({ geminiModel: e.target.value });
                    setConnectionTestResult(null);
                  }}
                  placeholder="可手填任意最新模型，如 gemini-flash-latest / gemini-pro-latest"
                  className="w-full px-3 py-2 rounded-[10px] bg-[#FAFDFB] border border-[#DCE5DF] font-mono-num text-[13px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C] focus:bg-white"
                />

                {modelFetchStatus && (
                  <div
                    className={`flex items-center gap-2 rounded-[9px] border px-3 py-1.5 text-[12px] ${
                      modelFetchStatus.ok
                        ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                        : 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                    }`}
                  >
                    {modelFetchStatus.ok ? (
                      <CheckCircle size={14} weight="fill" className="shrink-0" />
                    ) : (
                      <WarningCircle size={14} weight="fill" className="shrink-0" />
                    )}
                    <span>{modelFetchStatus.message}</span>
                  </div>
                )}

                {/* Live Auto-Probe Progress & Structured Probe Result List */}
                {(isProbingActive || probeResult || probeSteps.length > 0) && (
                  <div
                    data-probe-status={
                      isProbingActive
                        ? 'probing'
                        : probeResult?.ok
                          ? 'ok'
                          : 'error'
                    }
                    className={`rounded-[10px] border p-3 space-y-2.5 text-[12px] ${
                      isProbingActive
                        ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                        : probeResult?.ok
                          ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                          : 'border-[#F3BEBE] bg-[#FCECEC]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          isProbingActive || probeResult?.ok
                            ? 'text-[#15694B]'
                            : 'text-[#C43131]'
                        }`}
                      >
                        {isProbingActive ? (
                          <ArrowsClockwise size={14} className="animate-spin shrink-0" />
                        ) : probeResult?.ok ? (
                          <CheckCircle size={14} weight="fill" className="shrink-0" />
                        ) : (
                          <WarningCircle size={14} weight="fill" className="shrink-0" />
                        )}
                        <span>
                          {isProbingActive && probeProgress
                            ? probeProgress.index === 0
                              ? '正在拉取账号最新代模型列表并准备探测...'
                              : `正在探测 ${Math.min(probeProgress.index + 1, probeProgress.total)}/${probeProgress.total}（刚完成 ${probeProgress.modelId}）...`
                            : probeResult?.ok
                              ? `自动探通成功，已锁定：${probeResult.selectedModel}`
                              : `已探测 ${probeSteps.length} 个候选模型，暂未命中可用通道`}
                        </span>
                      </span>
                      {probeResult?.ok && probeResult.fallbackModel && (
                        <span className="font-mono-num text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#B9DEC9] text-[#15694B]">
                          备用同代容灾：{probeResult.fallbackModel}
                        </span>
                      )}
                    </div>

                    {probeResult?.message && !isProbingActive && (
                      <div
                        className={`text-[12px] leading-relaxed ${
                          probeResult.ok ? 'text-[#15694B]' : 'text-[#C43131]'
                        }`}
                      >
                        {probeResult.message}
                      </div>
                    )}

                    {probeSteps.length > 0 && (
                      <div className="max-h-[190px] overflow-y-auto space-y-1.5 pr-1">
                        {probeSteps.map((stepItem, idx) => {
                          const catMeta = stepItem.ok
                            ? null
                            : getProbeCategoryMeta(stepItem.category, stepItem.status);
                          return (
                            <div
                              key={`${stepItem.modelId}-${idx}`}
                              className="rounded-[8px] border border-[#DCE5DF] bg-white px-3 py-2 space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  {stepItem.ok ? (
                                    <CheckCircle
                                      size={14}
                                      weight="fill"
                                      className="text-[#1B7F5C] shrink-0"
                                    />
                                  ) : (
                                    <XCircle
                                      size={14}
                                      weight="fill"
                                      className={
                                        catMeta?.tone === 'amber'
                                          ? 'text-[#B4690E] shrink-0'
                                          : 'text-[#C43131] shrink-0'
                                      }
                                    />
                                  )}
                                  <span className="font-mono-num text-[12px] font-semibold text-[#14241E]">
                                    {stepItem.modelId}
                                  </span>
                                  {stepItem.ok ? (
                                    <span className="font-mono-num text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                                      HTTP {stepItem.status ?? 200}
                                    </span>
                                  ) : (
                                    catMeta && (
                                      <span
                                        className={`font-mono-num text-[10.5px] font-semibold px-2 py-0.5 rounded-full border ${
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
                                <span className="font-mono-num text-[11px] text-[#52665E] shrink-0">
                                  {stepItem.latencyMs}ms
                                </span>
                              </div>
                              <div className="text-[11.5px] text-[#52665E]">
                                {stepItem.summary}
                              </div>
                              {!stepItem.ok && stepItem.rawSnippet && (
                                <div className="rounded-[6px] border border-[#DCE5DF] bg-[#FAFDFB] px-2.5 py-1 font-mono-num text-[11px] text-[#52665E] break-all">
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

                    {!isProbingActive && probeResult && !probeResult.ok && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleSwitchAiProvider('gemini_cli')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#B9DEC9] bg-white hover:bg-[#E7F4EE] text-[12px] font-semibold text-[#15694B] whitespace-nowrap transition"
                        >
                          <TerminalWindow size={14} weight="duotone" />
                          <span>改用本机 Gemini CLI（免 API 限额）</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSwitchAiProvider('openai_compatible')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] text-[12px] font-medium text-[#14241E] whitespace-nowrap transition"
                        >
                          <Globe size={14} weight="duotone" className="text-[#1B7F5C]" />
                          <span>切换 OpenAI 兼容接口</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Quick Connection Test Alert Box */}
                {connectionTestResult && (
                  <div
                    className={`rounded-[10px] border p-3 space-y-2 text-[12px] ${
                      connectionTestResult.ok
                        ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                        : 'border-[#F3BEBE] bg-[#FCECEC] text-[#C43131]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        {connectionTestResult.ok ? (
                          <CheckCircle size={14} weight="fill" />
                        ) : (
                          <WarningCircle size={14} weight="fill" />
                        )}
                        <span>{connectionTestResult.message}</span>
                      </span>
                      <span className="font-mono-num text-[11px] text-[#52665E]">
                        {connectionTestResult.latencyMs}ms
                      </span>
                    </div>
                    {!connectionTestResult.ok && connectionTestResult.rawErrorSnippet && (
                      <div className="rounded-[7px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 font-mono-num text-[11px] text-[#52665E] break-all">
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
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => void handleAutoProbe()}
                            disabled={isProbingActive}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11.5px] font-semibold whitespace-nowrap transition"
                          >
                            <Lightning size={13} weight="fill" />
                            <span>一键自动探通可用模型</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSwitchAiProvider('gemini_cli')}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border border-[#B9DEC9] bg-white hover:bg-[#E7F4EE] text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap transition"
                          >
                            <TerminalWindow size={13} weight="duotone" />
                            <span>改用本机 Gemini CLI（免 API 限额）</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSwitchAiProvider('openai_compatible')}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] text-[11.5px] font-medium text-[#14241E] whitespace-nowrap transition"
                          >
                            <Globe size={13} weight="duotone" className="text-[#1B7F5C]" />
                            <span>切换 OpenAI 兼容接口</span>
                          </button>
                        </div>
                      )}
                  </div>
                )}

                {/* Search + Mixed Latest-Gen Quick-Picks + Expand All */}
                <div className="space-y-2 pt-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#52665E]">
                    <span className="font-mono-num">
                      {discoveredModels.length > 0
                        ? `已拉取账号实时模型（共 ${discoveredModels.length} 个，最新代优先 · 含同代轻量）：`
                        : '快捷预设（最新代动态别名 · 点击即填）：'}
                    </span>
                    {quickPickGeminiModels.length > mixedQuickPickGeminiModels.length &&
                      !trimmedModelSearch && (
                        <button
                          type="button"
                          onClick={() => setShowAllDiscoveredModels((v) => !v)}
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
                              <span>展开全部 {quickPickGeminiModels.length} 个模型</span>
                            </>
                          )}
                        </button>
                      )}
                  </div>

                  <div className="relative">
                    <MagnifyingGlass
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7C8F87] pointer-events-none"
                    />
                    <input
                      id="gemini-model-search"
                      type="text"
                      value={modelSearchQuery}
                      onChange={(e) => setModelSearchQuery(e.target.value)}
                      placeholder={`搜索全部 ${quickPickGeminiModels.length} 个已拉取模型，如 lite / flash / gemma`}
                      className="w-full pl-8 pr-8 py-1.5 rounded-[9px] bg-[#FAFDFB] border border-[#DCE5DF] text-[12px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C] focus:bg-white"
                    />
                    {modelSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setModelSearchQuery('')}
                        aria-label="清空模型搜索"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C8F87] hover:text-[#14241E]"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {trimmedModelSearch && (
                    <div className="font-mono-num text-[11px] text-[#52665E]">
                      搜索匹配 {visibleGeminiModels.length} / {quickPickGeminiModels.length} 个模型
                    </div>
                  )}

                  <div
                    className={
                      showAllDiscoveredModels || trimmedModelSearch
                        ? 'max-h-[220px] overflow-y-auto rounded-[10px] border border-[#DCE5DF] bg-[#FAFDFB] p-2.5'
                        : ''
                    }
                  >
                    {visibleGeminiModels.length === 0 ? (
                      <div className="text-[12px] text-[#7C8F87] py-1">
                        未匹配到对应模型，可直接在上方的模型 ID 输入框手填任意模型名称。
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {visibleGeminiModels.map((m) => {
                          const selected = aiConfig.geminiModel.trim() === m.id;
                          const badgeLabel = getGeminiModelBadge(m, maxGeminiMajorGen);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                updateAiConfig({ geminiModel: m.id });
                                setConnectionTestResult(null);
                              }}
                              title={m.description || m.displayName}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-mono-num whitespace-nowrap transition active:scale-[0.98] ${
                                selected
                                  ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white font-semibold'
                                  : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#14241E] hover:border-[#B9DEC9] hover:bg-[#E7F4EE] hover:text-[#1B7F5C]'
                              }`}
                            >
                              {selected && <Check size={11} weight="bold" />}
                              <span>{m.id}</span>
                              {badgeLabel && (
                                <span
                                  className={`px-1.5 py-0 rounded-full text-[10px] font-sans font-semibold border ${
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

              {/* Backup Lightweight Failover Model Selector */}
              <div className="space-y-2.5 rounded-[12px] border border-[#DCE5DF] bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="gemini-fallback-model"
                    className="flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]"
                  >
                    <ShieldCheck size={14} weight="duotone" className="text-[#1B7F5C]" />
                    <span>备用轻量容灾模型（503 / 429 自动切换）</span>
                  </label>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
                    {aiConfig.geminiFallbackModel?.trim()
                      ? '已指定备用模型'
                      : '自动同代容灾'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="gemini-fallback-model"
                    type="text"
                    value={aiConfig.geminiFallbackModel || ''}
                    onChange={(e) =>
                      updateAiConfig({ geminiFallbackModel: e.target.value })
                    }
                    placeholder="留空则自动挑选高配额轻量模型（优先最新代同系）"
                    className="flex-1 min-w-0 px-3 py-2 rounded-[10px] bg-[#FAFDFB] border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C] focus:bg-white"
                  />
                  {aiConfig.geminiFallbackModel?.trim() && (
                    <button
                      type="button"
                      onClick={() => updateAiConfig({ geminiFallbackModel: '' })}
                      className="px-2.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12px] font-medium text-[#52665E] whitespace-nowrap transition"
                    >
                      恢复自动
                    </button>
                  )}
                </div>

                <p className="text-[11.5px] text-[#52665E] leading-relaxed">
                  留空则自动挑选高配额轻量模型（优先选择最新代同系轻量模型）；主模型遇 503 拥堵或 429 频控重试后自动切换，并在回复徽标中如实标注实际响应模型。
                </p>

                {fallbackQuickPickModels.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateAiConfig({ geminiFallbackModel: '' })}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap transition ${
                        !aiConfig.geminiFallbackModel?.trim()
                          ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white font-semibold'
                          : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:border-[#B9DEC9] hover:bg-[#E7F4EE]'
                      }`}
                    >
                      留空（自动挑选）
                    </button>
                    {fallbackQuickPickModels.map((m) => {
                      const activeFallback =
                        (aiConfig.geminiFallbackModel || '').trim() === m.id;
                      const badgeLabel = getGeminiModelBadge(m, maxGeminiMajorGen);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            updateAiConfig({ geminiFallbackModel: m.id })
                          }
                          title={m.description || m.displayName}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-mono-num whitespace-nowrap transition ${
                            activeFallback
                              ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white font-semibold'
                              : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#14241E] hover:border-[#B9DEC9] hover:bg-[#E7F4EE] hover:text-[#1B7F5C]'
                          }`}
                        >
                          {activeFallback && <Check size={10} weight="bold" />}
                          <span>{m.id}</span>
                          {badgeLabel && (
                            <span
                              className={`px-1.5 py-0 rounded-full text-[9.5px] font-sans font-semibold border ${
                                activeFallback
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

              <div className="flex flex-wrap items-center gap-5 pt-0.5">
                <label className="inline-flex items-center gap-2 text-[12.5px] text-[#14241E]">
                  <input
                    type="checkbox"
                    checked={aiConfig.enableMultimodalGrading}
                    onChange={(e) =>
                      updateAiConfig({
                        enableMultimodalGrading: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#1B7F5C] rounded"
                  />
                  <span>
                    启用多模态拍照批改（支持考研数二演草纸拍照 / {pasteShortcut} 截图逐行批改）
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 text-[12.5px] text-[#14241E]">
                  <input
                    type="checkbox"
                    checked={aiConfig.fallbackToBuiltin}
                    onChange={(e) =>
                      updateAiConfig({ fallbackToBuiltin: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#1B7F5C] rounded"
                  />
                  <span>网络受限时自动回退内置离线引擎（并明确标注回退原因）</span>
                </label>
              </div>
            </div>
          )}

          {aiConfig.provider === 'gemini_cli' && (
            <div className="space-y-4" data-testid="gemini-cli-wizard">
              {/* Wizard Header */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <TerminalWindow
                      size={18}
                      weight="duotone"
                      className="text-[#1B7F5C] shrink-0"
                    />
                    <h3 className="text-[14px] font-semibold text-[#14241E]">
                      本机 Gemini CLI · 3 步一键智能配置向导
                    </h3>
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
                      Google 账号免费高额度
                    </span>
                  </div>
                  <p className="text-[12px] text-[#52665E] leading-relaxed">
                    零账单复用本机 Google 账号 OAuth 额度；桌面端自动补齐 macOS / Win11 增强 PATH，告别双击启动找不到{' '}
                    <code className="font-mono-num px-1 py-0.5 rounded bg-[#EFF4F0] text-[#14241E]">
                      gemini
                    </code>{' '}
                    命令。
                  </p>
                </div>

                {isElectron && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void runCliInspection({ silent: false })}
                      disabled={isInspectingCli || isInstallingCli}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#EFF4F0] disabled:opacity-60 border border-[#DCE5DF] text-[12px] font-semibold text-[#14241E] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                    >
                      <ArrowsClockwise
                        size={14}
                        className={isInspectingCli ? 'animate-spin text-[#1B7F5C]' : 'text-[#1B7F5C]'}
                      />
                      <span>{isInspectingCli ? '检测中...' : '重新检测'}</span>
                    </button>

                    {cliInspect?.cliFound && cliInspect?.authDetected && (
                      <button
                        type="button"
                        onClick={() => void handleTestConnection()}
                        disabled={isTestingConnection}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 text-white text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                      >
                        {isTestingConnection ? (
                          <ArrowsClockwise size={14} className="animate-spin" />
                        ) : (
                          <PlugCharging size={14} weight="fill" />
                        )}
                        <span>{isTestingConnection ? '测试中...' : '测试连接'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Web Browser Mode Graceful Download Prompt */}
              {!isElectron ? (
                <div
                  data-testid="gemini-cli-web-notice"
                  className="rounded-[12px] border border-[#B9DEC9] bg-white p-4 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <DownloadSimple
                      size={20}
                      weight="duotone"
                      className="text-[#1B7F5C] shrink-0 mt-0.5"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[13.5px] font-semibold text-[#14241E]">
                        本机 Gemini CLI 仅支持青禾学律桌面端（Win11 / macOS）
                      </div>
                      <p className="text-[12px] text-[#52665E] leading-relaxed">
                        浏览器安全沙箱无法直接检测或运行本机终端的{' '}
                        <code className="font-mono-num px-1 py-0.5 rounded bg-[#EFF4F0] text-[#14241E]">
                          @google/gemini-cli
                        </code>
                        。下载安装桌面端后即可一键自动安装 CLI、唤起终端 Google 登录并免 Key 免费使用高额度 Gemini。
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDownloadModalOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                    >
                      <DownloadSimple size={15} weight="bold" />
                      <span>立即下载桌面端（Win11 / macOS）</span>
                    </button>
                    <a
                      href={GITHUB_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[#15694B] text-[12px] font-semibold whitespace-nowrap transition"
                    >
                      <span>前往 Releases 直达页</span>
                      <ArrowSquareOut size={13} />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleSwitchAiProvider('gemini_api')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[#14241E] text-[12px] font-medium whitespace-nowrap transition"
                    >
                      <Key size={13} className="text-[#1B7F5C]" />
                      <span>浏览器端改用 Gemini API</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Desktop 3-Step Traffic-Light Wizard */
                <div className="space-y-3">
                  {/* Step 1: Node.js / npm Environment */}
                  <div
                    data-testid="cli-step-node"
                    className={`rounded-[12px] border p-3.5 space-y-2.5 transition ${
                      cliInspect?.nodeFound && cliInspect?.npmFound
                        ? 'border-[#B9DEC9] bg-white'
                        : cliInspect
                          ? 'border-[#F2D6A2] bg-white'
                          : 'border-[#DCE5DF] bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            isInspectingCli && !cliInspect
                              ? 'bg-[var(--qh-ink-muted)] qh-pulse-dot'
                              : cliInspect?.nodeFound && cliInspect?.npmFound
                                ? 'bg-[var(--qh-accent)]'
                                : 'bg-[var(--qh-warn)]'
                          }`}
                        />
                        <span className="text-[13px] font-semibold text-[#14241E]">
                          ① Node.js / npm 环境
                        </span>
                      </div>

                      {isInspectingCli && !cliInspect ? (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFF4F0] text-[#52665E] border border-[#DCE5DF] whitespace-nowrap">
                          正在检测...
                        </span>
                      ) : cliInspect?.nodeFound && cliInspect?.npmFound ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold font-mono-num px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
                          <CheckCircle size={12} weight="fill" />
                          <span>就绪 · {cliInspect.nodeVersion || 'Node.js'}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#B4690E] border border-[#F2D6A2] whitespace-nowrap">
                          <WarningCircle size={12} weight="fill" />
                          <span>未检测到 Node.js / npm</span>
                        </span>
                      )}
                    </div>

                    {cliInspect?.nodeFound && cliInspect?.npmFound ? (
                      <div className="text-[11.5px] text-[#52665E] font-mono-num break-all">
                        Node：{cliInspect.nodePath}
                        {cliInspect.npmPath ? ` · npm：${cliInspect.npmPath}` : ''}
                      </div>
                    ) : cliInspect ? (
                      <div className="space-y-2.5 pt-0.5">
                        <p className="text-[12px] text-[#52665E] leading-relaxed">
                          安装 Gemini CLI 需要 Node.js LTS（内置 npm）。安装完成后点击右上角「重新检测」即可继续。
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyInstallCommand('win')}
                            title={WINGET_NODE_INSTALL_CMD}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[#15694B] text-[11.5px] font-semibold transition max-w-full"
                          >
                            {copiedCommandKey === 'win' ? (
                              <Check size={13} weight="bold" className="shrink-0" />
                            ) : (
                              <Copy size={13} className="shrink-0" />
                            )}
                            <span className="truncate font-mono-num">
                              Win11 一键复制：{WINGET_NODE_INSTALL_CMD}
                            </span>
                          </button>

                          {isMac && (
                            <button
                              type="button"
                              onClick={() => void handleCopyInstallCommand('mac')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-[#EFF4F0] hover:bg-[#E7F4EE] border border-[#DCE5DF] text-[#14241E] text-[11.5px] font-semibold transition"
                            >
                              {copiedCommandKey === 'mac' ? (
                                <Check size={13} weight="bold" className="shrink-0 text-[#1B7F5C]" />
                              ) : (
                                <Copy size={13} className="shrink-0 text-[#1B7F5C]" />
                              )}
                              <span className="font-mono-num">
                                macOS 复制：{BREW_NODE_INSTALL_CMD}
                              </span>
                            </button>
                          )}

                          <a
                            href={NODEJS_DOWNLOAD_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[11.5px] font-medium text-[#15694B] whitespace-nowrap transition"
                          >
                            <span>Node.js 官网下载 LTS</span>
                            <ArrowSquareOut size={12} />
                          </a>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Step 2: @google/gemini-cli Package */}
                  <div
                    data-testid="cli-step-package"
                    className={`rounded-[12px] border p-3.5 space-y-2.5 transition ${
                      cliInspect?.cliFound
                        ? 'border-[#B9DEC9] bg-white'
                        : 'border-[#DCE5DF] bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            isInstallingCli || (isInspectingCli && !cliInspect)
                              ? 'bg-[var(--qh-ink-muted)] qh-pulse-dot'
                              : cliInspect?.cliFound
                                ? 'bg-[var(--qh-accent)]'
                                : 'bg-[var(--qh-warn)]'
                          }`}
                        />
                        <span className="text-[13px] font-semibold text-[#14241E] font-mono-num">
                          ② @google/gemini-cli
                        </span>
                      </div>

                      {isInstallingCli ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
                          <ArrowsClockwise size={12} className="animate-spin" />
                          <span>正在自动安装...</span>
                        </span>
                      ) : cliInspect?.cliFound ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold font-mono-num px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
                          <CheckCircle size={12} weight="fill" />
                          <span>
                            已安装{cliInspect.cliVersion ? ` · ${cliInspect.cliVersion}` : ''}
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#B4690E] border border-[#F2D6A2] whitespace-nowrap">
                          <Package size={12} weight="duotone" />
                          <span>尚未安装</span>
                        </span>
                      )}
                    </div>

                    {cliInspect?.cliFound && cliInspect.cliPath ? (
                      <div className="rounded-[8px] border border-[#DCE5DF] bg-[#FAFDFB] px-3 py-1.5 text-[11.5px] text-[#52665E] font-mono-num break-all">
                        已自动定位真实路径：
                        <span className="text-[#14241E] font-semibold">
                          {cliInspect.cliPath}
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <p className="text-[12px] text-[#52665E] leading-relaxed">
                          点击下方按钮将通过安全白名单执行{' '}
                          <code className="font-mono-num px-1 py-0.5 rounded bg-[#EFF4F0] text-[#14241E]">
                            npm install -g @google/gemini-cli
                          </code>
                          ，安装完成后自动扫描并回填真实绝对路径。
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleInstallGeminiCli()}
                            disabled={
                              isInstallingCli ||
                              isInspectingCli ||
                              !cliInspect?.nodeFound ||
                              !cliInspect?.npmFound
                            }
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-55 text-white text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                          >
                            {isInstallingCli ? (
                              <ArrowsClockwise size={14} className="animate-spin" />
                            ) : (
                              <Package size={15} weight="duotone" />
                            )}
                            <span>
                              {isInstallingCli
                                ? '正在安装 @google/gemini-cli...'
                                : '一键自动安装 Gemini CLI'}
                            </span>
                          </button>
                          {cliInspect && (!cliInspect.nodeFound || !cliInspect.npmFound) && (
                            <span className="text-[11.5px] text-[#B4690E]">
                              请先完成第 ① 步安装 Node.js / npm
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Install Live / Result Log Area */}
                    {(isInstallingCli || cliInstallResult) && (
                      <div
                        data-testid="cli-install-log"
                        className={`rounded-[10px] border p-3 space-y-2 text-[12px] ${
                          isInstallingCli
                            ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                            : cliInstallResult?.ok
                              ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                              : 'border-[#F3BEBE] bg-[#FCECEC]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              isInstallingCli || cliInstallResult?.ok
                                ? 'text-[#15694B]'
                                : 'text-[#C43131]'
                            }`}
                          >
                            {isInstallingCli ? (
                              <ArrowsClockwise size={13} className="animate-spin shrink-0" />
                            ) : cliInstallResult?.ok ? (
                              <CheckCircle size={13} weight="fill" className="shrink-0" />
                            ) : (
                              <XCircle size={13} weight="fill" className="shrink-0" />
                            )}
                            <span>
                              {isInstallingCli
                                ? '正在后台运行 npm install -g @google/gemini-cli（最长等待 180 秒，请勿关闭窗口）...'
                                : cliInstallResult?.message}
                            </span>
                          </span>
                          {!isInstallingCli && cliInstallResult && (
                            <button
                              type="button"
                              onClick={() => setCliInstallResult(null)}
                              className="text-[11px] font-medium text-[#52665E] hover:text-[#14241E] whitespace-nowrap"
                            >
                              收起日志
                            </button>
                          )}
                        </div>
                        {cliInstallResult?.logs && (
                          <pre className="max-h-[150px] overflow-y-auto overflow-x-auto rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-2 font-mono-num text-[11px] text-[#52665E] whitespace-pre-wrap break-all leading-relaxed">
                            {cliInstallResult.logs}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Step 3: Google Account OAuth Login Status */}
                  <div
                    data-testid="cli-step-auth"
                    className={`rounded-[12px] border p-3.5 space-y-2.5 transition ${
                      cliInspect?.authDetected
                        ? 'border-[#B9DEC9] bg-white'
                        : 'border-[#DCE5DF] bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            isInspectingCli && !cliInspect
                              ? 'bg-[var(--qh-ink-muted)] qh-pulse-dot'
                              : cliInspect?.authDetected
                                ? 'bg-[var(--qh-accent)]'
                                : 'bg-[var(--qh-warn)]'
                          }`}
                        />
                        <span className="text-[13px] font-semibold text-[#14241E]">
                          ③ Google 账号登录态
                        </span>
                      </div>

                      {isInspectingCli && !cliInspect ? (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFF4F0] text-[#52665E] border border-[#DCE5DF] whitespace-nowrap">
                          正在检测...
                        </span>
                      ) : cliInspect?.authDetected ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
                          <CheckCircle size={12} weight="fill" />
                          <span>已认证</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#B4690E] border border-[#F2D6A2] whitespace-nowrap">
                          <SignIn size={12} weight="duotone" />
                          <span>未登录</span>
                        </span>
                      )}
                    </div>

                    <p className="text-[12px] text-[#52665E] leading-relaxed">
                      {cliInspect
                        ? describeCliAuthSource(cliInspect.authSource)
                        : '仅检查本机登录状态文件是否存在，绝不读取或上传任何账号令牌明文。'}
                    </p>

                    {!cliInspect?.authDetected && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void handleLaunchCliLogin()}
                          disabled={
                            isLaunchingCliLogin ||
                            isInstallingCli ||
                            !cliInspect?.cliFound
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-55 text-white text-[12.5px] font-semibold max-w-full transition active:scale-[0.98] qh-focus-ring"
                        >
                          {isLaunchingCliLogin ? (
                            <ArrowsClockwise size={14} className="animate-spin" />
                          ) : (
                            <SignIn size={15} weight="bold" />
                          )}
                          <span>一键打开终端完成 Google 登录</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void runCliInspection({ silent: false })}
                          disabled={isInspectingCli || isInstallingCli}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[9px] bg-[#E7F4EE] hover:bg-[#D9EFE4] disabled:opacity-60 border border-[#B9DEC9] text-[#15694B] text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                        >
                          <ArrowsClockwise
                            size={13}
                            className={isInspectingCli ? 'animate-spin' : ''}
                          />
                          <span>已完成登录，重新检测</span>
                        </button>
                      </div>
                    )}

                    {cliLoginNotice && (
                      <div
                        className={`rounded-[9px] border px-3 py-2 text-[12px] leading-relaxed ${
                          cliLoginNotice.ok
                            ? 'border-[#B9DEC9] bg-[#F3FBF7] text-[#15694B]'
                            : 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                        }`}
                      >
                        {cliLoginNotice.message}
                      </div>
                    )}
                  </div>

                  {/* Quick Connection Test Result for CLI */}
                  {connectionTestResult && (
                    <div
                      className={`rounded-[10px] border p-3 text-[12px] flex flex-wrap items-center justify-between gap-2 ${
                        connectionTestResult.ok
                          ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                          : 'border-[#F3BEBE] bg-[#FCECEC] text-[#C43131]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold min-w-0">
                        {connectionTestResult.ok ? (
                          <CheckCircle size={14} weight="fill" className="shrink-0" />
                        ) : (
                          <WarningCircle size={14} weight="fill" className="shrink-0" />
                        )}
                        <span className="break-words">{connectionTestResult.message}</span>
                      </span>
                      <span className="font-mono-num text-[11px] text-[#52665E] shrink-0">
                        {connectionTestResult.latencyMs}ms
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Advanced Options */}
              <div className="rounded-[12px] border border-[#DCE5DF] bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowCliAdvanced((v) => !v)}
                  aria-expanded={showCliAdvanced}
                  data-testid="cli-advanced-toggle"
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-[#FAFDFB] transition qh-focus-ring"
                >
                  <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[#14241E] min-w-0">
                    <SlidersHorizontal size={15} className="text-[#1B7F5C] shrink-0" />
                    <span className="leading-snug">高级选项（手动路径覆写 · CLI 模型 -m · 混合识图路由）</span>
                  </span>
                  {showCliAdvanced ? (
                    <CaretUp size={14} className="text-[#52665E] shrink-0" />
                  ) : (
                    <CaretDown size={14} className="text-[#52665E] shrink-0" />
                  )}
                </button>

                {showCliAdvanced && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E4EDE7] space-y-3.5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label
                            htmlFor="gemini-cli-command"
                            className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#14241E]"
                          >
                            <TerminalWindow size={14} className="text-[#1B7F5C]" />
                            <span>手动命令路径覆写</span>
                          </label>
                          {aiConfig.geminiCliCommand &&
                            aiConfig.geminiCliCommand !== 'gemini' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateAiConfig({ geminiCliCommand: 'gemini' })
                                }
                                className="text-[11px] font-medium text-[#1B7F5C] hover:underline whitespace-nowrap"
                              >
                                恢复自动
                              </button>
                            )}
                        </div>
                        <input
                          id="gemini-cli-command"
                          type="text"
                          value={aiConfig.geminiCliCommand}
                          onChange={(e) =>
                            updateAiConfig({ geminiCliCommand: e.target.value })
                          }
                          placeholder="gemini 或真实绝对路径"
                          className="w-full px-3 py-2 rounded-[10px] bg-[#FAFDFB] border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C] focus:bg-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="gemini-cli-model"
                          className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#14241E] mb-1.5"
                        >
                          <Sparkle size={14} weight="duotone" className="text-[#1B7F5C]" />
                          <span>CLI 模型指定（可选 -m 参数）</span>
                        </label>
                        <select
                          id="gemini-cli-model"
                          value={aiConfig.geminiCliModel || ''}
                          onChange={(e) =>
                            updateAiConfig({ geminiCliModel: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-[10px] bg-[#FAFDFB] border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C] focus:bg-white"
                        >
                          {DEFAULT_GEMINI_CLI_MODEL_OPTIONS.map((opt) => (
                            <option key={opt.id || 'auto'} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                          {discoveredModels
                            .filter(
                              (m) =>
                                !DEFAULT_GEMINI_CLI_MODEL_OPTIONS.some(
                                  (preset) => preset.id === m.id
                                )
                            )
                            .slice(0, 12)
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.id}
                              </option>
                            ))}
                          {aiConfig.geminiCliModel?.trim() &&
                            !DEFAULT_GEMINI_CLI_MODEL_OPTIONS.some(
                              (preset) =>
                                preset.id === aiConfig.geminiCliModel?.trim()
                            ) &&
                            !discoveredModels.some(
                              (m) => m.id === aiConfig.geminiCliModel?.trim()
                            ) && (
                              <option value={aiConfig.geminiCliModel.trim()}>
                                {aiConfig.geminiCliModel.trim()}
                              </option>
                            )}
                        </select>
                      </div>
                    </div>

                    {/* Hybrid Image Routing Toggle */}
                    <div className="rounded-[10px] border border-[#DCE5DF] bg-[#FAFDFB] p-3 space-y-1.5">
                      <label
                        htmlFor="gemini-cli-hybrid-image"
                        className="flex items-start gap-2.5 text-[12.5px] font-semibold text-[#14241E] cursor-pointer"
                      >
                        <input
                          id="gemini-cli-hybrid-image"
                          type="checkbox"
                          checked={aiConfig.geminiCliHybridImageViaApi !== false}
                          onChange={(e) =>
                            updateAiConfig({
                              geminiCliHybridImageViaApi: e.target.checked,
                            })
                          }
                          className="w-4 h-4 mt-0.5 accent-[#1B7F5C] rounded shrink-0"
                        />
                        <span>
                          文字走 CLI · 拍照识图优先走已配 Gemini API（推荐混合路由）
                        </span>
                      </label>
                      <p className="text-[11.5px] text-[#52665E] pl-6 leading-relaxed">
                        {aiConfig.geminiApiKey?.trim()
                          ? '已检测到 Gemini API Key：日常费曼追问、词汇、翻译与大纲拆解走免费本机 CLI，数二演草纸/错题拍照识图自动优先走高速 Gemini API（异常时自动回退 CLI 临时图附件）。'
                          : '当前未填写 Gemini API Key：拍照识图将自动通过本机 CLI 临时 PNG 附件完成（用完即强制清理）；如希望更快多模态识图，可在「Gemini API」卡片填入免费 Key。'}
                      </p>
                    </div>

                    <label className="inline-flex items-center gap-2 text-[12px] text-[#14241E]">
                      <input
                        type="checkbox"
                        checked={aiConfig.fallbackToBuiltin}
                        onChange={(e) =>
                          updateAiConfig({ fallbackToBuiltin: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#1B7F5C] rounded shrink-0"
                      />
                      <span>本机 CLI 异常时自动回退内置离线引擎（并显式标注回退原因）</span>
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {aiConfig.provider === 'openai_compatible' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="openai-base-url"
                    className="block text-[13px] font-semibold text-[#14241E] mb-1.5"
                  >
                    API Base URL
                  </label>
                  <input
                    id="openai-base-url"
                    type="url"
                    value={aiConfig.openaiBaseUrl}
                    onChange={(e) =>
                      updateAiConfig({ openaiBaseUrl: e.target.value })
                    }
                    placeholder="https://api.openai.com/v1"
                    className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="openai-api-key"
                    className="block text-[13px] font-semibold text-[#14241E] mb-1.5"
                  >
                    API Key
                  </label>
                  <div className="relative">
                    <input
                      id="openai-api-key"
                      type={showOpenaiKey ? 'text' : 'password'}
                      value={aiConfig.openaiApiKey}
                      onChange={(e) =>
                        updateAiConfig({ openaiApiKey: e.target.value })
                      }
                      placeholder="sk-..."
                      className="w-full pr-10 pl-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOpenaiKey((v) => !v)}
                      aria-label={showOpenaiKey ? '隐藏 Key' : '显示 Key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C8F87] hover:text-[#14241E]"
                    >
                      {showOpenaiKey ? <EyeSlash size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="openai-model"
                      className="block text-[13px] font-semibold text-[#14241E]"
                    >
                      模型名称
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleFetchModels()}
                      disabled={isFetchingModels}
                      className="text-[11.5px] font-semibold text-[#1B7F5C] hover:underline whitespace-nowrap disabled:opacity-60"
                    >
                      {isFetchingModels ? '拉取中...' : '一键拉取最新可用模型'}
                    </button>
                  </div>
                  <input
                    id="openai-model"
                    type="text"
                    value={aiConfig.openaiModel}
                    onChange={(e) =>
                      updateAiConfig({ openaiModel: e.target.value })
                    }
                    placeholder="gpt-4o-mini"
                    className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                  />
                </div>
              </div>

              {discoveredModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {discoveredModels.slice(0, 12).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updateAiConfig({ openaiModel: m.id })}
                      className={`px-2.5 py-1 rounded-full border text-[11.5px] font-mono-num whitespace-nowrap transition ${
                        aiConfig.openaiModel.trim() === m.id
                          ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white font-semibold'
                          : 'border-[#DCE5DF] bg-white text-[#14241E] hover:border-[#B9DEC9] hover:bg-[#E7F4EE]'
                      }`}
                    >
                      {m.id}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Live Diagnostic Chat Verification Box */}
          <div className="pt-4 border-t border-[#E4EDE7] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ChatCircleDots
                  size={17}
                  weight="duotone"
                  className="text-[#1B7F5C]"
                />
                <h3 className="text-[13.5px] font-semibold text-[#14241E]">
                  实测对话验证（一眼确认是不是真 Gemini）
                </h3>
              </div>
              <span className="text-[11.5px] text-[#52665E]">
                直连当前配置引擎，绝不静默假装成功
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                id="ai-diagnostic-prompt"
                type="text"
                value={diagnosticPrompt}
                onChange={(e) => setDiagnosticPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isRunningDiagnostic) {
                    e.preventDefault();
                    void handleRunDiagnostic();
                  }
                }}
                placeholder="输入一句测试问题（支持 LaTeX），例如：请说明你是哪个模型..."
                className="flex-1 min-w-0 px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] text-[13px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
              />
              <button
                type="button"
                onClick={() => void handleRunDiagnostic()}
                disabled={isRunningDiagnostic}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 text-white text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring shrink-0"
              >
                {isRunningDiagnostic ? (
                  <ArrowsClockwise size={15} className="animate-spin" />
                ) : (
                  <PaperPlaneTilt size={15} weight="fill" />
                )}
                <span>{isRunningDiagnostic ? '正在实测调用...' : '发送实测对话'}</span>
              </button>
            </div>

            {lastDiagnosticResult && (
              <div
                data-diagnostic-status={
                  lastDiagnosticResult.ok
                    ? lastDiagnosticResult.attribution.isLiveExternal
                      ? 'live'
                      : 'builtin'
                    : 'error'
                }
                className={`rounded-[12px] border p-3.5 space-y-2.5 ${
                  lastDiagnosticResult.ok
                    ? lastDiagnosticResult.attribution.isLiveExternal
                      ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                      : 'border-[#DCE5DF] bg-[#EFF4F0]'
                    : 'border-[#F3BEBE] bg-[#FCECEC]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {lastDiagnosticResult.ok ? (
                      lastDiagnosticResult.attribution.isLiveExternal ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-[11.5px] font-semibold text-white whitespace-nowrap">
                          <CheckCircle size={13} weight="fill" />
                          <span>
                            {lastDiagnosticResult.attribution.engine === 'gemini_api'
                              ? '真实 Gemini API 实时响应'
                              : lastDiagnosticResult.attribution.engine === 'gemini_cli'
                                ? '真实 Gemini CLI 实时响应'
                                : '真实 OpenAI 兼容接口实时响应'}
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-[#52665E] whitespace-nowrap">
                          <Cpu size={13} weight="duotone" />
                          <span>内置离线引擎响应</span>
                        </span>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C43131] px-2.5 py-0.5 text-[11.5px] font-semibold text-white whitespace-nowrap">
                        <WarningCircle size={13} weight="fill" />
                        <span>
                          {aiConfig.provider === 'openai_compatible'
                            ? '调用失败（当前未走真实外部接口）'
                            : '调用失败（当前未走真实 Gemini）'}
                        </span>
                      </span>
                    )}

                    <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#14241E]">
                      {lastDiagnosticResult.attribution.model}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono-num text-[11.5px]">
                    {typeof lastDiagnosticResult.httpStatus === 'number' && (
                      <span
                        className={`rounded-full border px-2 py-0.5 font-semibold ${
                          lastDiagnosticResult.ok
                            ? 'border-[#B9DEC9] bg-white text-[#15694B]'
                            : 'border-[#F3BEBE] bg-white text-[#C43131]'
                        }`}
                      >
                        HTTP {lastDiagnosticResult.httpStatus}
                      </span>
                    )}
                    {typeof lastDiagnosticResult.attribution.latencyMs ===
                      'number' && (
                      <span className="text-[#52665E]">
                        {lastDiagnosticResult.attribution.latencyMs}ms
                      </span>
                    )}
                  </div>
                </div>

                {!lastDiagnosticResult.ok && lastDiagnosticResult.errorMessage && (
                  <div className="space-y-2">
                    <div className="rounded-[9px] border border-[#F3BEBE] bg-white px-3 py-2 text-[12px] leading-relaxed text-[#C43131]">
                      {lastDiagnosticResult.errorMessage}
                    </div>
                    {lastDiagnosticResult.rawErrorSnippet && (
                      <div className="rounded-[8px] border border-[#DCE5DF] bg-white px-3 py-1.5 font-mono-num text-[11px] text-[#52665E] break-all">
                        <span className="font-semibold text-[#14241E]">
                          Google 原始报错：
                        </span>
                        {lastDiagnosticResult.rawErrorSnippet}
                      </div>
                    )}
                    {aiConfig.provider === 'gemini_api' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleAutoProbe()}
                          disabled={isProbingActive}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 text-white text-[11.5px] font-semibold whitespace-nowrap transition"
                        >
                          <Lightning size={13} weight="fill" />
                          <span>一键自动探通可用模型</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleFetchModels()}
                          disabled={isFetchingModels}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border border-[#B9DEC9] bg-white hover:bg-[#E7F4EE] text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap transition"
                        >
                          <CloudArrowDown size={13} weight="duotone" />
                          <span>拉取最新模型</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateAiConfig({ geminiModel: 'gemini-flash-latest' })
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] text-[11.5px] font-medium text-[#14241E] whitespace-nowrap transition"
                        >
                          <span>切回 gemini-flash-latest</span>
                        </button>
                      </div>
                    )}
                    {isQuotaOrOverloadFailure(
                      lastDiagnosticResult.errorCategory,
                      lastDiagnosticResult.httpStatus,
                      `${lastDiagnosticResult.errorMessage || ''} ${lastDiagnosticResult.rawErrorSnippet || ''}`
                    ) && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleSwitchAiProvider('gemini_cli')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border border-[#B9DEC9] bg-white hover:bg-[#E7F4EE] text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap transition"
                        >
                          <TerminalWindow size={13} weight="duotone" />
                          <span>改用本机 Gemini CLI（免 API 限额）</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSwitchAiProvider('openai_compatible')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] text-[11.5px] font-medium text-[#14241E] whitespace-nowrap transition"
                        >
                          <Globe size={13} weight="duotone" className="text-[#1B7F5C]" />
                          <span>切换 OpenAI 兼容接口</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {lastDiagnosticResult.replyText && (
                  <div className="rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-[#14241E]">
                    <MathText text={lastDiagnosticResult.replyText} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
