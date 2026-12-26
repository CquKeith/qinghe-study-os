import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alarm,
  AppleLogo,
  ArrowCounterClockwise,
  ArrowRight,
  ArrowsClockwise,
  ArrowSquareOut,
  BatteryCharging,
  Bell,
  BellRinging,
  BookOpenText,
  Books,
  Brain,
  Broadcast,
  CaretDown,
  CaretUp,
  ChatCircleDots,
  Check,
  CheckCircle,
  ClockCountdown,
  ClockCounterClockwise,
  CloudArrowDown,
  CloudArrowUp,
  CloudCheck,
  CloudRain,
  CloudSlash,
  Copy,
  Cpu,
  Crosshair,
  Cube,
  Desktop,
  DownloadSimple,
  Eye,
  EyeSlash,
  FileText,
  FolderSimple,
  GitBranch,
  GithubLogo,
  Globe,
  GlobeSimpleX,
  HardDrive,
  Headphones,
  Info,
  Key,
  Leaf,
  Lightning,
  LinkSimple,
  LockKey,
  MagnifyingGlass,
  MonitorPlay,
  MoonStars,
  Package,
  Palette,
  PaperPlaneTilt,
  PauseCircle,
  Plant,
  PlugCharging,
  Plus,
  Power,
  Printer,
  PuzzlePiece,
  RocketLaunch,
  ShieldCheck,
  ShieldWarning,
  SlidersHorizontal,
  Sparkle,
  SpeakerHigh,
  SpeakerLow,
  SpeakerSlash,
  SquaresFour,
  Sun,
  TerminalWindow,
  Timer,
  Tree,
  UploadSimple,
  UserCheck,
  Warning,
  WarningCircle,
  Waveform,
  WindowsLogo,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  DEFAULT_GEMINI_BASE_URL,
  DEFAULT_GEMINI_MODELS,
  buildMixedGeminiQuickPicks,
} from '../../services/aiAgent';
import {
  CURRENT_APP_VERSION,
  GITHUB_AGENTS_DOC_URL,
  GITHUB_CONTRIBUTING_AI_URL,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_SLUG,
  GITHUB_REPO_URL,
  WEB_APP_URL,
  checkLatestGitHubRelease,
  formatReleaseAssetSize,
  getCachedReleaseUpdate,
  subscribeReleaseUpdate,
  type ReleaseUpdateInfo,
} from '../../services/updateChecker';
import { useStudyStore } from '../../store/useStudyStore';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type ActiveRoute,
  type AiConnectionTestResult,
  type AiProvider,
  type AmbientSoundType,
  type CloudSyncProvider,
  type DashboardMode,
  type DiscoveredModelOption,
  type GeminiAutoProbeResult,
  type GeminiErrorCategory,
  type GeminiProbeStepResult,
  type GreenhouseViewMode,
  type StateBackupSnapshotInfo,
  type SupervisionLevel,
  type WebhookEventType,
  type WebhookProvider,
} from '../../types';
import { MathText } from '../common/MathText';

export interface SettingsViewProps {
  onNavigate?: (route: ActiveRoute) => void;
  pendingSettingsSection?: string | null;
}

type SettingsTabId =
  | 'appearance'
  | 'supervision'
  | 'ai'
  | 'vault_sync'
  | 'profile_version';

const SETTINGS_TABS: Array<{
  id: SettingsTabId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'duotone' | 'bold' | 'fill';
    className?: string;
  }>;
}> = [
  {
    id: 'appearance',
    label: '外观与专注',
    subtitle: '双主题 · 白噪音 · 3D 与省电',
    icon: Palette,
  },
  {
    id: 'supervision',
    label: '自律与督学',
    subtitle: '强接管 · 防挂机 · 契约与名单',
    icon: ShieldCheck,
  },
  {
    id: 'ai',
    label: 'AI 与识图',
    subtitle: 'Gemini · 多模态批改 · 实测',
    icon: Cpu,
  },
  {
    id: 'vault_sync',
    label: '资料与云同步',
    subtitle: '本地目录 · 浏览器插件 · 云同步',
    icon: CloudCheck,
  },
  {
    id: 'profile_version',
    label: '档案与版本',
    subtitle: '7 天时间机器 · 正式档 · 更新',
    icon: Package,
  },
];

const SECTION_TO_TAB: Record<string, SettingsTabId> = {
  'appearance-settings': 'appearance',
  'render-3d-settings': 'appearance',
  'supervision-settings': 'supervision',
  'daily-contract-settings': 'supervision',
  'webhook-settings': 'supervision',
  'ai-engine-settings': 'ai',
  'vault-settings': 'vault_sync',
  'browser-extension-settings': 'vault_sync',
  'cloud-sync-settings': 'vault_sync',
  'profile-backup-settings': 'profile_version',
  'rolling-backups-settings': 'profile_version',
  'app-update-settings': 'profile_version',
};

const IDLE_PAUSE_OPTIONS: Array<{ minutes: number; label: string }> = [
  { minutes: 3, label: '3 分钟' },
  { minutes: 5, label: '5 分钟' },
  { minutes: 10, label: '10 分钟' },
  { minutes: 15, label: '15 分钟' },
  { minutes: 0, label: '关闭' },
];

function normalizeSectionId(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#/, '');
  return cleaned || null;
}

function getTabForSection(sectionId: string | null): SettingsTabId | null {
  if (!sectionId) return null;
  return SECTION_TO_TAB[sectionId] ?? null;
}

function formatByteSize(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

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

const WEEKDAY_OPTIONS = [
  { value: 0, label: '每周日' },
  { value: 1, label: '每周一' },
  { value: 2, label: '每周二' },
  { value: 3, label: '每周三' },
  { value: 4, label: '每周四' },
  { value: 5, label: '每周五' },
  { value: 6, label: '每周六' },
];

const DEFAULT_DIAGNOSTIC_PROMPT =
  '请用一句话说明你是哪个模型，并给出 $\\lim_{x \\to 0}\\frac{\\sin x}{x}$ 的结果。';

const SUPERVISION_RANK: Record<SupervisionLevel, number> = {
  gentle: 1,
  focus: 2,
  exam_lock: 3,
};

const AMBIENT_SOUND_CHOICES: Array<{
  mode: AmbientSoundType;
  label: string;
  hint: string;
  icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'duotone';
    className?: string;
  }>;
}> = [
  { mode: 'off', label: '静音', hint: '关闭背景音', icon: SpeakerSlash },
  { mode: 'rain', label: '深夜雨声', hint: '粉红雨幕', icon: CloudRain },
  { mode: 'library', label: '图书馆', hint: '温暖底噪', icon: Books },
  { mode: 'forest', label: '森林溪流', hint: '轻风松声', icon: Tree },
  { mode: 'alpha', label: 'Alpha 专注', hint: '10Hz 脑波', icon: Waveform },
];

const WEBHOOK_PROVIDERS: Array<{
  id: WebhookProvider;
  label: string;
  shortLabel: string;
  placeholder: string;
  hint: string;
}> = [
  {
    id: 'feishu',
    label: '飞书机器人',
    shortLabel: '飞书',
    placeholder: 'https://open.feishu.cn/open-apis/bot/v2/hook/xxxxxxxx',
    hint: '飞书群 → 设置 → 群机器人 → 添加自定义机器人，原生发送中文富文本战报卡片',
  },
  {
    id: 'wecom',
    label: '企业微信',
    shortLabel: '企微',
    placeholder: 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxxxxxxx',
    hint: '企业微信群 → 添加群机器人复制 Webhook，自动发送 Markdown 格式战报与破戒告警',
  },
  {
    id: 'dingtalk',
    label: '钉钉机器人',
    shortLabel: '钉钉',
    placeholder: 'https://oapi.dingtalk.com/robot/send?access_token=xxxxxxxx',
    hint: '钉钉群 → 机器人管理添加自定义机器人（若配置安全关键词，建议包含「青禾」或「督学」）',
  },
  {
    id: 'custom',
    label: '自定义 Webhook',
    shortLabel: '自定义',
    placeholder: 'https://your-endpoint.example.com/webhook/qinghe',
    hint: '发送标准 JSON POST（含 app、eventType、title、text、metrics、timestamp），便于对接自建服务',
  },
];

const WEBHOOK_EVENT_LABELS: Record<WebhookEventType, string> = {
  test: '测试战报',
  daily_report: '每日战报',
  breakage_alert: '破戒告警',
  idle_reminder: '催学提醒',
};

const CLOUD_SYNC_PROVIDERS: Array<{
  id: CloudSyncProvider;
  label: string;
  badge: string;
  description: string;
}> = [
  {
    id: 'none',
    label: '仅存本机',
    badge: '默认离线',
    description: '全部学习进度与错题仅保存在当前设备，零外部网络同步请求',
  },
  {
    id: 'webdav',
    label: 'WebDAV（坚果云免费版）',
    badge: '国内直连',
    description: '桌面端 Node 原生直连坚果云免费额度，Mac / Win11 双机秒同步',
  },
  {
    id: 'github_gist',
    label: 'GitHub 私有 Gist',
    badge: '桌面 + Web 通用',
    description: '免自建服务器，私有加密 Gist 托管，桌面端与 Web 在线版直接互通',
  },
];

function formatWebhookTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${mm}-${dd} ${hh}:${mi}:${ss}`;
  } catch {
    return iso.slice(0, 16);
  }
}

interface TagEditorProps {
  label: string;
  hint: string;
  items: string[];
  placeholder: string;
  tone: 'whitelist' | 'blacklist_app' | 'blacklist_domain';
  disableRemove?: boolean;
  badge?: string;
  headerAction?: React.ReactNode;
  icon?: React.ReactNode;
  onChange: (next: string[]) => void;
}

const TagListEditor: React.FC<TagEditorProps> = ({
  label,
  hint,
  items,
  placeholder,
  tone,
  disableRemove = false,
  badge,
  headerAction,
  icon,
  onChange,
}) => {
  const [draft, setDraft] = useState('');

  const handleAdd = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (items.some((i) => i.toLowerCase() === trimmed.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...items, trimmed]);
    setDraft('');
  };

  const handleRemove = (item: string) => {
    if (disableRemove) return;
    onChange(items.filter((x) => x !== item));
  };

  const tagClass =
    tone === 'whitelist'
      ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
      : tone === 'blacklist_app'
        ? 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]'
        : 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]';

  return (
    <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {icon}
            <div className="text-[13px] font-semibold text-[#14241E]">{label}</div>
            {badge && (
              <span className="font-mono-num inline-flex items-center rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#15694B] whitespace-nowrap">
                {badge}
              </span>
            )}
          </div>
          <div className="text-[11.5px] leading-relaxed text-[#52665E] mt-1">{hint}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {headerAction}
          {disableRemove && (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2] shrink-0 whitespace-nowrap">
              <LockKey size={11} weight="duotone" />
              <span>禁删</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] text-[13px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12.5px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98]"
        >
          <Plus size={14} />
          <span>添加</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 min-h-[28px]">
        {items.length === 0 ? (
          <span className="text-[12px] text-[#7C8F87]">暂无条目</span>
        ) : (
          items.map((item) => (
            <span
              key={item}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[12px] font-medium ${tagClass}`}
            >
              <span>{item}</span>
              <button
                type="button"
                disabled={disableRemove}
                onClick={() => handleRemove(item)}
                title={
                  disableRemove
                    ? '专注期防放水锁生效中：禁止删除黑名单条目'
                    : `移除 ${item}`
                }
                aria-label={`移除 ${item}`}
                className={
                  disableRemove
                    ? 'opacity-30 cursor-not-allowed'
                    : 'opacity-70 hover:opacity-100 transition'
                }
              >
                <X size={12} />
              </button>
            </span>
          ))
        )}
      </div>
    </div>
  );
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  onNavigate,
  pendingSettingsSection,
}) => {
  const {
    state,
    isElectron,
    platform,
    isSettingsLocked,
    isScanningVault,
    isFetchingModels,
    isProbingModels,
    isRunningDiagnostic,
    lastDiagnosticResult,
    isSendingWebhook,
    isCloudSyncing,
    morningContractDone,
    eveningContractDone,
    memoryRescueItems,
    theme,
    setTheme,
    dashboardMode,
    setDashboardMode,
    render3dEnabled,
    setRender3dEnabled,
    greenhouseViewMode,
    setGreenhouseViewMode,
    ambientSound,
    ambientVolume,
    setAmbientSound,
    setAmbientVolume,
    setFocusStudioOpen,
    setDownloadModalOpen,
    exportMistakePaper,
    exportMarkdownNotes,
    updateSettings,
    updateAiConfig,
    updateWebhookConfig,
    sendTestWebhook,
    sendDailyWebhookReport,
    updateDailyContract,
    sendMemoryRescueNotificationNow,
    updateCloudSyncConfig,
    pushCloudSyncNow,
    pullCloudSyncNow,
    setAutoLaunch,
    toggleHostsBlock,
    reopenOnboarding,
    testAiEngine,
    fetchAvailableAiModels,
    autoProbeAiModel,
    runAiDiagnostic,
    selectAndMountLocalFolder,
    rescanLocalFolder,
    disconnectLocalFolder,
    syncNotesToLocalFolder,
    openLocalVaultInExplorer,
    exportStateJson,
    importStateJson,
    listRollingBackups,
    restoreRollingBackup,
    browserBridgeStatus,
    refreshBrowserBridgeStatus,
    regenerateBrowserBridgeToken,
    profileMode,
    hasPreSwitchBackup,
    hasRealStudyProgress,
    resetToFormalProfile,
    loadDemoProfile,
    restorePreSwitchBackup,
    pushToast,
  } = useStudyStore();

  const {
    supervision,
    aiConfig,
    webhookConfig,
    webhookLogs,
    dailyContract,
    cloudSyncConfig,
  } = state;

  const [activeTab, setActiveTab] = useState<SettingsTabId>(() => {
    const propTarget = normalizeSectionId(pendingSettingsSection);
    const propTab = getTabForSection(propTarget);
    if (propTab) return propTab;
    try {
      const storedTarget = normalizeSectionId(
        sessionStorage.getItem('qh_settings_scroll_target')
      );
      const storedTab = getTabForSection(storedTarget);
      if (storedTab) return storedTab;
    } catch {
      // Ignore restricted storage access
    }
    if (typeof window !== 'undefined') {
      const hashTab = getTabForSection(normalizeSectionId(window.location.hash));
      if (hashTab) return hashTab;
    }
    return 'appearance';
  });

  const [pendingScrollTarget, setPendingScrollTarget] = useState<string | null>(
    null
  );
  const [pulsingSectionId, setPulsingSectionId] = useState<string | null>(null);
  const [rollingBackups, setRollingBackups] = useState<StateBackupSnapshotInfo[]>(
    []
  );
  const [isLoadingBackups, setIsLoadingBackups] = useState(false);
  const [confirmRestoreFile, setConfirmRestoreFile] = useState<string | null>(
    null
  );
  const [restoringBackupFile, setRestoringBackupFile] = useState<string | null>(
    null
  );
  const [backupActionStatus, setBackupActionStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isSyncingVaultNotes, setIsSyncingVaultNotes] = useState(false);

  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);
  const [showWebhookUrl, setShowWebhookUrl] = useState(false);
  const [showWebdavPassword, setShowWebdavPassword] = useState(false);
  const [showGithubToken, setShowGithubToken] = useState(false);
  const [confirmCloudPull, setConfirmCloudPull] = useState(false);
  const [copiedGistId, setCopiedGistId] = useState(false);
  const [showBridgeToken, setShowBridgeToken] = useState(false);
  const [copiedBridgeToken, setCopiedBridgeToken] = useState(false);
  const [copiedBridgeUrl, setCopiedBridgeUrl] = useState(false);
  const [isRefreshingBridge, setIsRefreshingBridge] = useState(false);
  const [isRegeneratingToken, setIsRegeneratingToken] = useState(false);
  const [sendingRescueNotify, setSendingRescueNotify] = useState(false);
  const [releaseInfo, setReleaseInfo] = useState<ReleaseUpdateInfo | null>(() =>
    getCachedReleaseUpdate()
  );
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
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
  const [confirmReset, setConfirmReset] = useState(false);
  const [togglingAutoLaunch, setTogglingAutoLaunch] = useState(false);
  const [togglingHosts, setTogglingHosts] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const routeToSection = useCallback((rawSectionId?: string | null) => {
    const normalized = normalizeSectionId(rawSectionId);
    if (!normalized) return;
    const matchedTab = getTabForSection(normalized);
    if (matchedTab) {
      setActiveTab(matchedTab);
    }
    setPendingScrollTarget(normalized);
  }, []);

  // Respond to prop deep-link updates
  useEffect(() => {
    if (pendingSettingsSection) {
      routeToSection(pendingSettingsSection);
    }
  }, [pendingSettingsSection, routeToSection]);

  // Deep-link listeners: CustomEvent, sessionStorage handoff, and window.location.hash
  useEffect(() => {
    const onScrollEvent = (event: Event) => {
      const target = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (target) {
        routeToSection(target);
      }
    };

    const onHashChange = () => {
      if (typeof window === 'undefined') return;
      const hashTarget = normalizeSectionId(window.location.hash);
      if (hashTarget && getTabForSection(hashTarget)) {
        routeToSection(hashTarget);
      }
    };

    window.addEventListener('qh:scroll-to-settings-section', onScrollEvent);
    window.addEventListener('hashchange', onHashChange);

    let initialTarget: string | null = null;
    try {
      initialTarget = normalizeSectionId(
        sessionStorage.getItem('qh_settings_scroll_target')
      );
      if (initialTarget) {
        sessionStorage.removeItem('qh_settings_scroll_target');
      }
    } catch {
      initialTarget = null;
    }

    if (!initialTarget && typeof window !== 'undefined') {
      const hashTarget = normalizeSectionId(window.location.hash);
      if (hashTarget && getTabForSection(hashTarget)) {
        initialTarget = hashTarget;
      }
    }

    if (initialTarget) {
      routeToSection(initialTarget);
    }

    return () => {
      window.removeEventListener('qh:scroll-to-settings-section', onScrollEvent);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [routeToSection]);

  // Execute smooth scroll + pulse highlight after the target tab finishes rendering
  useEffect(() => {
    if (!pendingScrollTarget) return;
    const targetId = pendingScrollTarget;
    const expectedTab = getTabForSection(targetId);
    if (expectedTab && activeTab !== expectedTab) {
      setActiveTab(expectedTab);
      return;
    }

    let pulseTimer: number | null = null;
    let fallbackTimer: number | null = null;
    let settled = false;

    const tryScroll = () => {
      if (settled) return;
      const el = document.getElementById(targetId);
      if (!el) return;
      settled = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setPulsingSectionId(targetId);
      setPendingScrollTarget(null);
      pulseTimer = window.setTimeout(() => {
        setPulsingSectionId((curr) => (curr === targetId ? null : curr));
      }, 1800);
    };

    const rafId = window.requestAnimationFrame(() => {
      tryScroll();
      if (!settled) {
        fallbackTimer = window.setTimeout(() => {
          tryScroll();
          if (!settled) {
            setPendingScrollTarget(null);
          }
        }, 80);
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      if (pulseTimer !== null) window.clearTimeout(pulseTimer);
    };
  }, [activeTab, pendingScrollTarget]);

  // Load 7-day rolling local backups whenever Profile & Version tab is opened
  const refreshRollingBackups = useCallback(async () => {
    setIsLoadingBackups(true);
    try {
      const list = await listRollingBackups();
      setRollingBackups(Array.isArray(list) ? list : []);
    } catch {
      setRollingBackups([]);
    } finally {
      setIsLoadingBackups(false);
    }
  }, [listRollingBackups]);

  useEffect(() => {
    if (activeTab === 'profile_version') {
      void refreshRollingBackups();
    }
  }, [activeTab, refreshRollingBackups]);

  const handleConfirmRestoreRollingBackup = async (fileName: string) => {
    setRestoringBackupFile(fileName);
    setBackupActionStatus(null);
    try {
      const res = await restoreRollingBackup(fileName);
      setBackupActionStatus({ ok: res.ok, message: res.message });
      setConfirmRestoreFile(null);
      if (res.ok) {
        await refreshRollingBackups();
      }
    } finally {
      setRestoringBackupFile(null);
    }
  };

  const handleSyncVaultNotes = async () => {
    if (isSyncingVaultNotes) return;
    setIsSyncingVaultNotes(true);
    try {
      await syncNotesToLocalFolder();
    } finally {
      setIsSyncingVaultNotes(false);
    }
  };

  const activeDashboardMode: DashboardMode =
    dashboardMode ?? state.dashboardMode ?? 'full';
  const activeGreenhouseViewMode: GreenhouseViewMode =
    greenhouseViewMode ?? state.greenhouseViewMode ?? '2d';
  const render3dSectionPulse = pulsingSectionId === 'render-3d-settings';
  const idlePauseMinutes =
    typeof supervision.idlePauseMinutes === 'number'
      ? supervision.idlePauseMinutes
      : 5;
  const multiMonitorLockMask = supervision.multiMonitorLockMask !== false;
  const webhookSectionPulse = pulsingSectionId === 'webhook-settings';
  const dailyContractSectionPulse =
    pulsingSectionId === 'daily-contract-settings';
  const aiSectionPulse = pulsingSectionId === 'ai-engine-settings';
  const browserExtSectionPulse =
    pulsingSectionId === 'browser-extension-settings';
  const cloudSectionPulse = pulsingSectionId === 'cloud-sync-settings';
  const profileSectionPulse = pulsingSectionId === 'profile-backup-settings';
  const updateSectionPulse = pulsingSectionId === 'app-update-settings';

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeReleaseUpdate((info) => {
      if (!cancelled) {
        setReleaseInfo(info);
      }
    });
    if (!getCachedReleaseUpdate()) {
      void checkLatestGitHubRelease().then((info) => {
        if (!cancelled) {
          setReleaseInfo(info);
        }
      });
    }
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'vault_sync') {
      void refreshBrowserBridgeStatus();
    }
  }, [activeTab, refreshBrowserBridgeStatus]);

  const maskBridgeToken = (token: string): string => {
    const clean = (token || '').trim();
    if (!clean) return '尚未生成（需桌面端运行）';
    if (clean.length <= 8) return '••••••••';
    return `${clean.slice(0, 4)}••••••••••••${clean.slice(-4)}`;
  };

  const handleCopyBridgeValue = async (
    value: string,
    kind: 'url' | 'token'
  ) => {
    const clean = value.trim();
    if (!clean) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(clean);
      } else {
        const ta = document.createElement('textarea');
        ta.value = clean;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      if (kind === 'token') {
        setCopiedBridgeToken(true);
        setTimeout(() => setCopiedBridgeToken(false), 1800);
      } else {
        setCopiedBridgeUrl(true);
        setTimeout(() => setCopiedBridgeUrl(false), 1800);
      }
      pushToast({
        kind: 'success',
        title: kind === 'token' ? '已复制配对 Token' : '已复制本地回环地址',
        detail:
          kind === 'token'
            ? '请粘贴到 Chrome / Edge「青禾网课伴侣」弹窗的配对密钥输入框。'
            : `已复制 ${clean}，请粘贴到插件弹窗地址栏。`,
      });
    } catch {
      pushToast({
        kind: 'warning',
        title: '复制失败',
        detail: '当前环境未开放剪贴板权限，请展开后手动选中复制。',
      });
    }
  };

  const handleRefreshBridge = async () => {
    if (isRefreshingBridge) return;
    setIsRefreshingBridge(true);
    try {
      await refreshBrowserBridgeStatus();
    } finally {
      setIsRefreshingBridge(false);
    }
  };

  const handleRegenerateBridgeToken = async () => {
    if (isRegeneratingToken) return;
    setIsRegeneratingToken(true);
    try {
      await regenerateBrowserBridgeToken();
    } finally {
      setIsRegeneratingToken(false);
    }
  };

  const handleCheckForUpdates = async () => {
    if (isCheckingUpdate) return;
    setIsCheckingUpdate(true);
    try {
      const info = await checkLatestGitHubRelease({ force: true });
      setReleaseInfo(info);
      if (info.hasUpdate) {
        pushToast({
          kind: 'success',
          title: `发现新版本 v${info.latestVersion}`,
          detail: '已在设置页展开更新说明与 Win11 / Mac 一键下载链接。',
        });
      } else if (info.ok) {
        pushToast({
          kind: 'info',
          title: `当前已是最新版本 v${CURRENT_APP_VERSION}`,
          detail:
            info.status === 'no_release_yet'
              ? 'GitHub Releases 暂未发布更高版本。'
              : `已与 GitHub Releases (${info.tagName}) 完成比对。`,
        });
      } else {
        pushToast({
          kind: 'warning',
          title: '在线检查更新暂未连通',
          detail: info.errorMessage || '请稍后重试或直接打开 GitHub Releases。',
        });
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const supervisionTiers: Array<{
    level: SupervisionLevel;
    code: string;
    title: string;
    badge: string;
    recommended?: boolean;
    description: string;
    highlights: string[];
    icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'duotone';
    className?: string;
  }>;
  }> = [
    {
      level: 'gentle',
      code: 'Lv.1',
      title: '温和提醒',
      badge: '自觉模式',
      description: '前台应用监控 + 桌面浮窗与温和弹窗督学，不强制接管或打断窗口。',
      highlights: ['实时记录专注与摸鱼时长', '超宽限弹出温和督学提醒'],
      icon: Bell,
    },
    {
      level: 'focus',
      code: 'Lv.2',
      title: '专注拦截',
      badge: '强效护航',
      description: '前台监控 + 超时自动最小化或关闭黑名单摸鱼软件，并拉回青禾学律。',
      highlights: ['自动最小化/拦截摸鱼软件', '记录分心日志并扣减自律分'],
      icon: ShieldWarning,
    },
    {
      level: 'exam_lock',
      code: 'Lv.3',
      title: '随堂考解锁',
      badge: '默认推荐',
      recommended: true,
      description:
        '摸鱼超标或到达考评节点强制全屏锁屏，必须现场答对达标分数才可解锁桌面。',
      highlights: [
        `答对 ≥ ${supervision.passThreshold}% 达标解锁，未过重抽变式题`,
        `高摩擦应急逃生（${supervision.emergencyCooldownSeconds}s 冷静期 + 确认口令 + 扣 15 分）`,
      ],
      icon: LockKey,
    },
  ];

  const aiProviders: Array<{
    id: AiProvider;
    title: string;
    subtitle: string;
    badge?: string;
  }> = [
    {
      id: 'builtin',
      title: '内置智能引擎',
      subtitle: '零配置离线可用 · 大纲拆解与批改',
    },
    {
      id: 'gemini_api',
      title: 'Gemini API',
      subtitle: '直连 Google Gemini · 数二演草纸拍照批改',
      badge: '推荐',
    },
    {
      id: 'gemini_cli',
      title: '本机 Gemini CLI',
      subtitle: '免填 API Key · 复用本机命令行认证',
    },
    {
      id: 'openai_compatible',
      title: 'OpenAI 兼容接口',
      subtitle: '支持自定义 Base URL 与任意兼容模型',
    },
  ];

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

  const handleToggleAutoLaunch = async (enabled: boolean) => {
    setTogglingAutoLaunch(true);
    try {
      await setAutoLaunch(enabled);
    } finally {
      setTogglingAutoLaunch(false);
    }
  };

  const handleToggleHosts = async (enabled: boolean) => {
    if (isSettingsLocked && !enabled) return;
    setTogglingHosts(true);
    try {
      await toggleHostsBlock(enabled, supervision.blacklistDomains);
    } finally {
      setTogglingHosts(false);
    }
  };

  const handleSendMemoryRescueNow = async () => {
    setSendingRescueNotify(true);
    try {
      await sendMemoryRescueNotificationNow();
    } finally {
      setSendingRescueNotify(false);
    }
  };

  const activeWebhookProvider =
    WEBHOOK_PROVIDERS.find((p) => p.id === webhookConfig.provider) ??
    WEBHOOK_PROVIDERS[0];
  const recentWebhookLogs = (webhookLogs || []).slice(0, 5);
  const webhookHasUrl = webhookConfig.webhookUrl.trim().length > 0;
  const webhookArmed = webhookConfig.enabled && webhookHasUrl;
  const guardianLabel = webhookConfig.guardianName.trim() || '哥哥';

  const handleExportJson = () => {
    const json = exportStateJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `qinghe-study-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast({
      kind: 'success',
      title: '学习档案备份已导出',
      detail: `已下载 qinghe-study-backup-${dateStamp}.json`,
    });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text) {
        importStateJson(text);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const currentRank = SUPERVISION_RANK[supervision.level];
  const hostsActive = Boolean(state.hostsBlockActive || supervision.enableHostsBlock);
  const isMac = platform === 'darwin';
  const osShortLabel = isMac ? 'macOS' : 'Win11';
  const osFullLabel = isMac ? 'macOS' : 'Windows 11';
  const pasteShortcut = isMac ? '⌘V' : 'Ctrl+V';
  const emergencyShortcutSpaced = isMac
    ? '⌘ + Shift + Option + E'
    : 'Ctrl + Shift + Alt + E';

  return (
    <div className="space-y-6" data-active-settings-tab={activeTab}>
      {/* Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#14241E]">
            督学与 AI 智能体设置
          </h1>
          <p className="mt-1 text-[13px] text-[#52665E]">
            按五大分类管理外观主题、{osShortLabel} 强自律守卫、Gemini 多模态识图、云同步与本地 7 天时间机器
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reopenOnboarding}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12.5px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
          >
            <SlidersHorizontal size={14} weight="duotone" className="text-[#1B7F5C]" />
            <span>重新打开首次配置向导</span>
          </button>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#15694B] bg-[#E7F4EE] border border-[#B9DEC9] px-3 py-1.5 rounded-full">
            <CheckCircle size={14} weight="duotone" />
            <span>自动本地持久化</span>
          </span>
        </div>
      </header>

      {/* Anti-Cheating Lock Banner when focusing or exam-locked */}
      {isSettingsLocked && (
        <section
          role="status"
          className="rounded-[14px] border border-[#F2D6A2] bg-[#FEF6E7] px-5 py-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-[10px] bg-[#B4690E] text-white flex items-center justify-center shrink-0">
              <LockKey size={19} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold text-[#7A4406]">
                  专注期防放水锁生效中：完成当前任务后方可调低强度
                </span>
              </div>
              <p className="mt-1 text-[12px] text-[#8C5514] leading-relaxed">
                当前正在专注计时或考评锁屏中。已锁定削弱类操作（不可从 Lv.3 降档、不可拉长宽限秒数、不可关闭防放水锁、不可删除黑名单条目）；提高严管强度与新增黑名单不受限制。
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-white text-[#9A5507] border border-[#F2D6A2] shrink-0">
            防自我放水已锁定
          </span>
        </section>
      )}

      {/* 5-Tab Clean Categorized Settings Navigation Bar */}
      <nav
        role="tablist"
        aria-label="设置分类导航"
        className="qh-card p-1.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5"
      >
        {SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const badgeText =
            tab.id === 'appearance'
              ? theme === 'dark'
                ? '深林夜'
                : '浅色'
              : tab.id === 'supervision'
                ? supervision.level === 'exam_lock'
                  ? 'Lv.3'
                  : supervision.level === 'focus'
                    ? 'Lv.2'
                    : 'Lv.1'
                : tab.id === 'ai'
                  ? aiConfig.provider === 'builtin'
                    ? '离线'
                    : aiConfig.connectionStatus === 'connected'
                      ? '已连通'
                      : aiConfig.connectionStatus === 'error'
                        ? '异常'
                        : '待验证'
                  : tab.id === 'vault_sync'
                    ? cloudSyncConfig.provider === 'none'
                      ? '本机'
                      : '云同步'
                    : releaseInfo?.hasUpdate
                      ? '新版本'
                      : `v${CURRENT_APP_VERSION}`;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-settings-tab={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`group flex flex-col justify-between gap-1.5 rounded-[11px] px-3.5 py-2.5 text-left transition active:scale-[0.99] qh-focus-ring ${
                isActive
                  ? 'bg-[var(--qh-accent)] text-white shadow-[0_3px_10px_-3px_rgba(27,127,92,0.42)]'
                  : 'bg-transparent text-[var(--qh-ink-secondary)] hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Icon
                    size={16}
                    weight={isActive ? 'fill' : 'duotone'}
                    className={
                      isActive ? 'text-white shrink-0' : 'text-[var(--qh-accent)] shrink-0'
                    }
                  />
                  <span
                    className={`truncate text-[13px] font-semibold ${
                      isActive ? 'text-white' : 'text-[var(--qh-ink)]'
                    }`}
                  >
                    {tab.label}
                  </span>
                </span>
                <span
                  className={`font-mono-num shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : tab.id === 'profile_version' && releaseInfo?.hasUpdate
                        ? 'border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] text-[var(--qh-ink-muted)]'
                  }`}
                >
                  {badgeText}
                </span>
              </div>
              <div
                className={`truncate text-[11px] ${
                  isActive ? 'text-white/85' : 'text-[var(--qh-ink-muted)]'
                }`}
              >
                {tab.subtitle}
              </div>
            </button>
          );
        })}
      </nav>

      {/* =====================================================================
          TAB 1: 外观与专注 (appearance)
         ===================================================================== */}
      {activeTab === 'appearance' && (
        <div className="space-y-6" role="tabpanel" aria-label="外观与专注设置">
      {/* Section 0: Theme Appearance, Default Ambient Sound & Quick Academic Exports */}
      <section id="appearance-settings" className="qh-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette size={20} weight="duotone" className="text-[#1B7F5C]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                外观主题、沉浸白噪音与学情快捷导出
              </h2>
              <p className="text-[12.5px] text-[#52665E]">
                支持浅色学术与护眼深林夜间双主题、离线 Web Audio 白噪音试听以及 A4 错题卷 / Markdown 笔记一键导出
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFocusStudioOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[12px] font-semibold text-[#15694B] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
          >
            <Headphones size={14} weight="duotone" />
            <span>打开沉浸自习室</span>
          </button>
        </div>

        {/* Theme Picker: Light Botanical vs Deep Forest Dark */}
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
          role="radiogroup"
          aria-label="外观主题切换"
        >
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'light'}
            onClick={() => setTheme('light')}
            className={`text-left rounded-[13px] p-4 border transition flex items-start justify-between gap-3 qh-focus-ring ${
              theme === 'light'
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-11 h-11 rounded-[10px] border p-1.5 flex flex-col justify-between shrink-0"
                style={{ backgroundColor: '#F7F9F7', borderColor: '#DCE5DF' }}
              >
                <div
                  className="h-2 w-full rounded"
                  style={{ backgroundColor: '#1B7F5C' }}
                />
                <div className="flex gap-1">
                  <div
                    className="h-3 flex-1 rounded border"
                    style={{ backgroundColor: '#FFFFFF', borderColor: '#DCE5DF' }}
                  />
                  <div
                    className="h-3 w-3 rounded"
                    style={{ backgroundColor: '#E7F4EE' }}
                  />
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Sun size={15} weight="duotone" className="text-[#1B7F5C]" />
                  <span className="text-[14px] font-semibold text-[#14241E]">
                    浅色学术（Botanical Light）
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  柔和草本白底（#F7F9F7）与植物翠绿主色，适合白天图书馆与强光环境高效刷题。
                </p>
              </div>
            </div>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 mt-0.5 ${
                theme === 'light'
                  ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                  : 'bg-white border-[#C6D4CB]'
              }`}
            >
              {theme === 'light' && <Check size={12} weight="bold" />}
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={theme === 'dark'}
            onClick={() => setTheme('dark')}
            className={`text-left rounded-[13px] p-4 border transition flex items-start justify-between gap-3 qh-focus-ring ${
              theme === 'dark'
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-11 h-11 rounded-[10px] border p-1.5 flex flex-col justify-between shrink-0"
                style={{ backgroundColor: '#0D1512', borderColor: '#273C33' }}
              >
                <div
                  className="h-2 w-full rounded"
                  style={{ backgroundColor: '#2EA87B' }}
                />
                <div className="flex gap-1">
                  <div
                    className="h-3 flex-1 rounded border"
                    style={{ backgroundColor: '#14201B', borderColor: '#273C33' }}
                  />
                  <div
                    className="h-3 w-3 rounded"
                    style={{ backgroundColor: '#1B2B24' }}
                  />
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <MoonStars size={15} weight="duotone" className="text-[#1B7F5C]" />
                  <span className="text-[14px] font-semibold text-[#14241E]">
                    护眼深林夜间（Deep Forest Dark）
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  低蓝光深林墨绿夜读配色（#0D1512），KaTeX 公式与图表高对比清晰护眼，深夜刷题不刺眼。
                </p>
              </div>
            </div>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 mt-0.5 ${
                theme === 'dark'
                  ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                  : 'bg-white border-[#C6D4CB]'
              }`}
            >
              {theme === 'dark' && <Check size={12} weight="bold" />}
            </span>
          </button>
        </div>

        {/* Default Procedural Ambient White Noise Selector + Volume */}
        <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Waveform size={16} weight="duotone" className="text-[#1B7F5C]" />
              <span className="text-[13.5px] font-semibold text-[#14241E]">
                默认沉浸白噪音（离线 Web Audio 合成）
              </span>
            </div>
            <span className="font-mono-num text-[11.5px] font-medium text-[#15694B]">
              当前：{AMBIENT_SOUND_CHOICES.find((c) => c.mode === ambientSound)?.label} · 音量{' '}
              {Math.round(ambientVolume * 100)}%
            </span>
          </div>

          <div
            className="grid grid-cols-2 sm:grid-cols-5 gap-2"
            role="radiogroup"
            aria-label="默认沉浸白噪音选择"
          >
            {AMBIENT_SOUND_CHOICES.map((opt) => {
              const Icon = opt.icon;
              const selected = ambientSound === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setAmbientSound(opt.mode)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-[10px] border text-left transition active:scale-[0.98] qh-focus-ring ${
                    selected
                      ? 'bg-[#E7F4EE] border-[#1B7F5C] text-[#15694B]'
                      : 'bg-white border-[#DCE5DF] text-[#52665E] hover:bg-[#EFF4F0] hover:text-[#14241E]'
                  }`}
                >
                  <Icon size={16} weight={selected ? 'duotone' : 'regular'} className="shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-[#14241E] truncate">
                      {opt.label}
                    </div>
                    <div className="text-[10.5px] text-[#7C8F87] truncate">{opt.hint}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <span className="text-[12px] text-[#52665E] shrink-0 inline-flex items-center gap-1">
              {ambientSound === 'off' || ambientVolume === 0 ? (
                <SpeakerSlash size={15} />
              ) : ambientVolume < 0.5 ? (
                <SpeakerLow size={15} />
              ) : (
                <SpeakerHigh size={15} />
              )}
              <span>白噪音音量</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(ambientVolume * 100)}
              aria-label="默认白噪音音量"
              onChange={(e) => setAmbientVolume(Number(e.target.value) / 100)}
              className="flex-1 qh-slider"
            />
            <span className="font-mono-num text-[12px] font-semibold text-[#14241E] w-10 text-right">
              {Math.round(ambientVolume * 100)}%
            </span>
          </div>
        </div>

        {/* Quick Export Academic Deliverables */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E4EDE7]">
          <div className="text-[12.5px] text-[#52665E]">
            一键导出离线复习材料（KaTeX 数学公式完整保真，支持直接 A4 打印或导入 Obsidian）：
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportMistakePaper(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <Printer size={15} weight="duotone" />
              <span>导出 A4 错题卷</span>
            </button>
            <button
              type="button"
              onClick={() => exportMarkdownNotes()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12.5px] font-semibold text-[#14241E] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <FileText size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>导出 Markdown 笔记</span>
            </button>
          </div>
        </div>
      </section>

      {/* Section 0.5: Default Dashboard Mode & Pomodoro Focus Rhythm */}
      <section className="qh-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Timer size={20} weight="duotone" className="text-[#1B7F5C]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                默认工作台视角与番茄专注时长
              </h2>
              <p className="text-[12.5px] text-[#52665E]">
                自由选择打开今日督学时的默认视图（全局作战台 / 极简开工），以及单轮沉浸专注默认分钟数
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
            单轮 {supervision.pomodoroMinutes || 45}m · 休息 {supervision.breakMinutes || 10}m
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
            <div className="text-[13px] font-semibold text-[#14241E]">
              今日督学默认启动模式
            </div>
            <div
              role="radiogroup"
              aria-label="今日督学默认启动模式"
              className="grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={activeDashboardMode === 'full'}
                onClick={() => setDashboardMode('full')}
                className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left transition qh-focus-ring ${
                  activeDashboardMode === 'full'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                <SquaresFour size={16} weight="duotone" className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#14241E]">
                    全局作战台
                  </div>
                  <div className="text-[10.5px] text-[#7C8F87] truncate">
                    任务、热力条与监护全览
                  </div>
                </div>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={activeDashboardMode === 'focus_first'}
                onClick={() => setDashboardMode('focus_first')}
                className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left transition qh-focus-ring ${
                  activeDashboardMode === 'focus_first'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                <Crosshair size={16} weight="duotone" className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#14241E]">
                    极简开工
                  </div>
                  <div className="text-[10.5px] text-[#7C8F87] truncate">
                    仅展示唯一最高优先行动
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#14241E]">
                默认单轮番茄专注时长
              </span>
              <span className="font-mono-num text-[12px] font-semibold text-[#15694B]">
                {supervision.pomodoroMinutes || 45} 分钟
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[25, 35, 45, 50, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => updateSettings({ pomodoroMinutes: mins })}
                  className={`px-3 py-1.5 rounded-[8px] font-mono-num text-[12px] font-medium border transition qh-focus-ring ${
                    (supervision.pomodoroMinutes || 45) === mins
                      ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                      : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                  }`}
                >
                  {mins} 分钟
                </button>
              ))}
            </div>
            <p className="text-[11.5px] text-[#52665E]">
              推荐 45 分钟贴合考研单题群深度推导节律，开启快速专注或极简开工时自动套用。
            </p>
          </div>
        </div>
      </section>

      {/* Section 0.8: 3D Hardware Rendering & 2D Power-Saving Master Switch */}
      <section
        id="render-3d-settings"
        data-testid="render-3d-settings"
        className={`qh-card p-6 space-y-5 transition ${
          render3dSectionPulse
            ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25'
            : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cube size={20} weight="duotone" className="text-[#1B7F5C]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                3D 硬件渲染与省电降级
              </h2>
              <p className="text-[12.5px] text-[#52665E]">
                统一管理数学二 3D 积分实验室、南大生物 3D 分子解剖台、知识树机理微动画与 3D 青禾生态缸的 WebGL 硬件渲染策略
              </p>
            </div>
          </div>
          <span
            className={`font-mono-num inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
              render3dEnabled
                ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                : 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]'
            }`}
          >
            {render3dEnabled ? (
              <Cube size={13} weight="fill" />
            ) : (
              <BatteryCharging size={13} weight="fill" />
            )}
            <span>
              {render3dEnabled ? '3D 硬件渲染开启' : '2D 极速省电降级'}
            </span>
          </span>
        </div>

        {/* Master 3D / 2D Power-Saving Radio Cards */}
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
          role="radiogroup"
          aria-label="3D 硬件渲染总开关"
        >
          <button
            type="button"
            role="radio"
            aria-checked={render3dEnabled}
            data-testid="toggle-render-3d-on"
            onClick={() => setRender3dEnabled(true)}
            className={`text-left rounded-[13px] p-4 border transition flex items-start justify-between gap-3 qh-focus-ring ${
              render3dEnabled
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C] flex items-center justify-center shrink-0">
                <Cube size={20} weight="duotone" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[14px] font-semibold text-[#14241E]">
                    3D 硬件渲染开启
                  </span>
                  <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                    默认推荐
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  按需懒加载 Three.js WebGL 引擎，完整体验数二 3D 积分旋转体、南大生物 3D 分子爆炸拆解、知识树微动画与 3D 青禾生态缸；切出标签页或滚出视口时自动暂停 rAF 渲染，不空转耗电。
                </p>
              </div>
            </div>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 mt-0.5 ${
                render3dEnabled
                  ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                  : 'bg-white border-[#C6D4CB]'
              }`}
            >
              {render3dEnabled && <Check size={12} weight="bold" />}
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={!render3dEnabled}
            data-testid="toggle-render-3d-off"
            onClick={() => setRender3dEnabled(false)}
            className={`text-left rounded-[13px] p-4 border transition flex items-start justify-between gap-3 qh-focus-ring ${
              !render3dEnabled
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E] flex items-center justify-center shrink-0">
                <BatteryCharging size={20} weight="duotone" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[14px] font-semibold text-[#14241E]">
                    2D 极速省电降级
                  </span>
                  <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2]">
                    Win11 集显续航优先
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  全局停用 WebGL 3D 画布与自动循环微动画，自动切换为 2D KaTeX 精要解析与轻量植物标本卡片，适合图书馆插电池使用 Win11 集显轻薄本长时间刷题（单条机理微动画仍可按需点播）。
                </p>
              </div>
            </div>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 mt-0.5 ${
                !render3dEnabled
                  ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                  : 'bg-white border-[#C6D4CB]'
              }`}
            >
              {!render3dEnabled && <Check size={12} weight="bold" />}
            </span>
          </button>
        </div>

        {/* Greenhouse Default View Mode & Win11 iGPU Protection Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#14241E]">
                青禾植物温室默认视图
              </span>
              <span className="font-mono-num text-[11px] font-medium text-[#15694B]">
                {activeGreenhouseViewMode === '3d' ? '3D 生态缸' : '2D 标本（默认）'}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="青禾植物温室默认视图"
              className="grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={activeGreenhouseViewMode === '2d'}
                data-testid="greenhouse-mode-2d"
                onClick={() => setGreenhouseViewMode('2d')}
                className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left transition qh-focus-ring ${
                  activeGreenhouseViewMode === '2d'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                <Leaf size={16} weight="duotone" className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#14241E]">
                    2D 省电标本
                  </div>
                  <div className="text-[10.5px] text-[#7C8F87] truncate">
                    默认推荐 · 零 GPU 开销
                  </div>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={activeGreenhouseViewMode === '3d'}
                data-testid="greenhouse-mode-3d"
                onClick={() => setGreenhouseViewMode('3d')}
                className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left transition qh-focus-ring ${
                  activeGreenhouseViewMode === '3d'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                <Plant size={16} weight="duotone" className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#14241E]">
                    3D 青禾生态缸
                  </div>
                  <div className="text-[10.5px] text-[#7C8F87] truncate">
                    互动旋转 · 6 阶发育
                  </div>
                </div>
              </button>
            </div>

            {!render3dEnabled && activeGreenhouseViewMode === '3d' ? (
              <div className="flex items-start gap-1.5 rounded-[9px] border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-2 text-[11.5px] text-[#9A5507]">
                <WarningCircle size={14} weight="fill" className="shrink-0 mt-0.5" />
                <span>
                  当前总开关处于「2D 极速省电降级」，今日督学生态缸将保持轻量 2D 展示；切回「3D 硬件渲染开启」后即自动生效。
                </span>
              </div>
            ) : (
              <p className="text-[11.5px] text-[#52665E]">
                默认保持 2D 植物标本零显卡唤醒，也可在今日督学温室卡片右上角随时一键切换。
              </p>
            )}
          </div>

          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#14241E]">
              <PauseCircle size={16} weight="duotone" className="text-[#1B7F5C]" />
              <span>Win11 集显续航保护与自动停帧机制</span>
            </div>
            <ul className="space-y-2 text-[11.5px] leading-relaxed text-[#52665E]">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#1B7F5C] shrink-0" />
                <span>
                  <strong className="text-[#14241E]">切页与离屏自动停帧：</strong>
                  窗口隐藏（<code className="font-mono-num text-[11px]">document.hidden</code>）或 3D 画布滚出视口时自动暂停{' '}
                  <code className="font-mono-num text-[11px]">requestAnimationFrame</code>，杜绝集显后台空转与风扇啸叫。
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#1B7F5C] shrink-0" />
                <span>
                  <strong className="text-[#14241E]">独立按需懒加载：</strong>
                  日常背闪卡、做题与排期绝不加载 Three.js，仅在打开 3D 实验室或切至 3D 生态缸时动态加载并完整释放显存。
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#1B7F5C] shrink-0" />
                <span>
                  <strong className="text-[#14241E]">无 WebGL 静默兜底：</strong>
                  老旧集显驱动或远程桌面无法创建 WebGL 上下文时，自动切换为 2D 学术视图且零报错弹窗。
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>
        </div>
      )}

      {/* =====================================================================
          TAB 2: 自律与督学 (supervision)
         ===================================================================== */}
      {activeTab === 'supervision' && (
        <div className="space-y-6" role="tabpanel" aria-label="自律与督学设置">
      {/* Section 1: Computer Takeover Intensity (3-Tier Radio Cards, Default Lv.3) */}
      <section
        id="supervision-settings"
        className={`qh-card p-6 space-y-4 transition ${
          pulsingSectionId === 'supervision-settings'
            ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25'
            : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} weight="duotone" className="text-[#1B7F5C]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                {osShortLabel} 接管电脑强度设置
              </h2>
              <p className="text-[12.5px] text-[#52665E]">
                28 考研强自律默认开启 Lv.3 随堂考解锁，摸鱼超时即强制全屏考评
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[12px] font-semibold px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
            当前：{supervisionTiers.find((t) => t.level === supervision.level)?.code}{' '}
            {supervisionTiers.find((t) => t.level === supervision.level)?.title}
          </span>
        </div>

        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
          role="radiogroup"
          aria-label="接管电脑强度档位"
        >
          {supervisionTiers.map((tier) => {
            const Icon = tier.icon;
            const selected = supervision.level === tier.level;
            const isDowngradeLocked =
              isSettingsLocked && SUPERVISION_RANK[tier.level] < currentRank;

            return (
              <button
                key={tier.level}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isDowngradeLocked}
                title={
                  isDowngradeLocked
                    ? '专注期防放水锁生效中：完成当前任务后方可调低强度'
                    : undefined
                }
                onClick={() => updateSettings({ level: tier.level })}
                className={`text-left rounded-[14px] p-4 border transition flex flex-col justify-between qh-focus-ring ${
                  selected
                    ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7] shadow-[0_2px_10px_rgba(27,127,92,0.08)]'
                    : isDowngradeLocked
                      ? 'border-[#E6EDE8] bg-[#F7F9F7] opacity-60 cursor-not-allowed'
                      : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9] active:scale-[0.99]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[12px] font-mono-num font-semibold px-2.5 py-0.5 rounded-full ${
                        selected
                          ? 'bg-[#1B7F5C] text-white'
                          : 'bg-[#EFF4F0] text-[#52665E]'
                      }`}
                    >
                      <Icon size={14} weight="duotone" />
                      <span>{tier.code}</span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      {isDowngradeLocked ? (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2]">
                          <LockKey size={11} weight="duotone" />
                          <span>专注已锁</span>
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            tier.recommended
                              ? 'bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]'
                              : 'bg-[#F7F9F7] text-[#52665E] border border-[#DCE5DF]'
                          }`}
                        >
                          {tier.badge}
                        </span>
                      )}
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                          selected
                            ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                            : 'bg-white border-[#C6D4CB]'
                        }`}
                      >
                        {selected && <Check size={12} weight="bold" />}
                      </span>
                    </div>
                  </div>

                  <h3 className="mt-3 text-[15px] font-semibold text-[#14241E]">
                    {tier.code} {tier.title}
                  </h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#52665E]">
                    {tier.description}
                  </p>
                </div>

                <ul className="mt-3.5 pt-3 border-t border-[#E4EDE7] space-y-1.5">
                  {tier.highlights.map((h) => (
                    <li
                      key={h}
                      className="flex items-start gap-1.5 text-[11.5px] text-[#52665E]"
                    >
                      <Check
                        size={13}
                        weight="bold"
                        className="text-[#1B7F5C] mt-0.5 shrink-0"
                      />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: Win11 Hardcore Anti-Self-Sabotage & System Guards */}
      <section className="qh-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LockKey size={20} weight="duotone" className="text-[#1B7F5C]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                {osShortLabel} 强自律防放水与系统级守卫
              </h2>
              <p className="text-[12.5px] text-[#52665E]">
                防止专注期间临时放宽规则，并支持开机自启、Hosts 域名屏蔽与每日定时随堂复盘
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[11.5px] font-medium px-2.5 py-1 rounded-full bg-[#EFF4F0] text-[#52665E] border border-[#DCE5DF]">
            累计破戒记录：{state.breakageLogs?.length ?? 0} 次
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. Strict Lock During Focus */}
          <div
            className={`rounded-[12px] border p-4 flex items-start justify-between gap-3 ${
              supervision.strictLockDuringFocus
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <LockKey
                size={18}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    专注期锁死设置（防自我放水）
                  </span>
                  {isSettingsLocked && supervision.strictLockDuringFocus && (
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2]">
                      已锁定
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  开启专注计时或进入考评锁屏后，禁止降档、延长宽限时间、关闭本开关或删除黑名单，防止临时心软。
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="专注期锁死设置（防自我放水）"
              checked={supervision.strictLockDuringFocus}
              disabled={isSettingsLocked && supervision.strictLockDuringFocus}
              onChange={(e) =>
                updateSettings({ strictLockDuringFocus: e.target.checked })
              }
              className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* 2. System Auto-Launch on Startup */}
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Power
                size={18}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    {osShortLabel} 开机自启
                  </span>
                  <span className="text-[10.5px] font-mono-num px-2 py-0.5 rounded-full bg-white text-[#52665E] border border-[#DCE5DF]">
                    {supervision.autoLaunchOnStartup ? '已开启' : '未开启'}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  开机登录 {osFullLabel} 后自动静默驻留{isMac ? '顶部菜单栏' : '托盘'}并恢复 28 考研今日督学状态。
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label={`${osShortLabel} 开机自启`}
              checked={supervision.autoLaunchOnStartup}
              disabled={togglingAutoLaunch}
              onChange={(e) => void handleToggleAutoLaunch(e.target.checked)}
              className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0"
            />
          </div>

          {/* 3. Hosts Entertainment Site Block */}
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <GlobeSimpleX
                size={18}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    专注期 Hosts 屏蔽娱乐网站
                  </span>
                  <span
                    className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border ${
                      hostsActive
                        ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                        : 'bg-white text-[#52665E] border-[#DCE5DF]'
                    }`}
                  >
                    {hostsActive ? '已生效' : '未启用'}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  将黑名单娱乐域名写入 {isMac ? 'macOS /etc/hosts' : 'Windows Hosts'} 标记区段（需管理员权限），退出专注后自动安全还原。
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="专注期 Hosts 屏蔽娱乐网站"
              checked={supervision.enableHostsBlock}
              disabled={
                togglingHosts ||
                (isSettingsLocked && supervision.enableHostsBlock)
              }
              onChange={(e) => void handleToggleHosts(e.target.checked)}
              className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* 4. Daily Scheduled Auto-Quiz (Default 21:00) */}
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Alarm
                  size={18}
                  weight="duotone"
                  className="text-[#1B7F5C] shrink-0 mt-0.5"
                />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[#14241E]">
                    每日定时随堂复盘（默认 21:00）
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#52665E]">
                    到点自动唤起当日数学二/英语一错题与核心点随堂检验
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="开启每日定时随堂复盘"
                checked={supervision.enableDailyAutoQuiz}
                onChange={(e) =>
                  updateSettings({ enableDailyAutoQuiz: e.target.checked })
                }
                className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <label
                htmlFor="daily-auto-quiz-time"
                className="text-[12px] font-medium text-[#52665E]"
              >
                每日触发时间
              </label>
              <input
                id="daily-auto-quiz-time"
                type="time"
                value={supervision.dailyAutoQuizTime || '21:00'}
                disabled={!supervision.enableDailyAutoQuiz}
                onChange={(e) =>
                  updateSettings({ dailyAutoQuizTime: e.target.value || '21:00' })
                }
                className="px-2.5 py-1.5 rounded-[9px] bg-white border border-[#DCE5DF] font-mono-num text-[13px] font-semibold text-[#14241E] focus:outline-none focus:border-[#1B7F5C] disabled:opacity-50"
              />
            </div>
          </div>

          {/* 5. AFK / System Idle Auto-Pause Guard */}
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <ClockCountdown
                  size={18}
                  weight="duotone"
                  className="text-[#1B7F5C] shrink-0 mt-0.5"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-[#14241E]">
                      空闲防挂机自动暂停
                    </span>
                    <span
                      className={`font-mono-num text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                        idlePauseMinutes > 0
                          ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                          : 'bg-white text-[#52665E] border-[#DCE5DF]'
                      }`}
                    >
                      {idlePauseMinutes > 0 ? `${idlePauseMinutes} 分钟` : '已关闭'}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                    专注中无键鼠操作超过阈值或系统锁屏/休眠时自动暂停计时，杜绝虚报时长（观看白名单网课视频时自动放宽至 ≥20 分钟）。
                  </p>
                </div>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="空闲防挂机自动暂停时长"
              className="flex flex-wrap items-center gap-1.5 pt-1"
            >
              {IDLE_PAUSE_OPTIONS.map((opt) => {
                const selected = idlePauseMinutes === opt.minutes;
                return (
                  <button
                    key={opt.minutes}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => updateSettings({ idlePauseMinutes: opt.minutes })}
                    className={`px-2.5 py-1.5 rounded-[8px] font-mono-num text-[12px] font-medium border transition qh-focus-ring ${
                      selected
                        ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                        : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0] hover:text-[#14241E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6. Multi-Monitor Secondary Screen Deep Forest Lock Mask */}
          <div
            className={`rounded-[12px] border p-4 flex items-start justify-between gap-3 ${
              multiMonitorLockMask
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Desktop
                size={18}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    多显示器锁屏副屏深林遮罩
                  </span>
                  <span
                    className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                      multiMonitorLockMask
                        ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                        : 'bg-white text-[#52665E] border-[#DCE5DF]'
                    }`}
                  >
                    {multiMonitorLockMask ? '已启用' : '仅锁主屏'}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  Lv.3 随堂考全屏锁屏期间自动检测外接显示器，并在全部副屏覆上护眼深林遮罩（#0D1512），防止外接副屏看视频分心；解锁或紧急逃生时同步释放。
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="多显示器锁屏副屏深林遮罩"
              checked={multiMonitorLockMask}
              disabled={isSettingsLocked && multiMonitorLockMask}
              onChange={(e) =>
                updateSettings({ multiMonitorLockMask: e.target.checked })
              }
              className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
        </div>
      </section>

      {/* Section 2.5: Remote Guardian Supervision Webhook (Feishu / WeCom / DingTalk / Custom) */}
      <section
        id="webhook-settings"
        className={`qh-card p-6 space-y-5 transition ${
          webhookSectionPulse ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Broadcast
              size={20}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                哥哥远程督学 Webhook（飞书 / 企业微信 / 钉钉）
              </h2>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                将每日 28 考研学习战报、晚间未打卡催学提醒与紧急破戒实时告警直推至监督人机器人；桌面端原生 Node 直连，零跨域限制
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
                webhookArmed
                  ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                  : webhookConfig.enabled
                    ? 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]'
                    : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
              }`}
            >
              {webhookArmed && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#1B7F5C] qh-pulse-dot" />
              )}
              <span>
                {webhookArmed
                  ? `已布防 · 监督人：${guardianLabel}`
                  : webhookConfig.enabled
                    ? '已启用 · 待填写链接'
                    : '默认关闭'}
              </span>
            </span>

            <label className="inline-flex items-center gap-2 rounded-[10px] border border-[#DCE5DF] bg-[#FAFDFB] px-3 py-1.5 text-[12.5px] font-semibold text-[#14241E] whitespace-nowrap">
              <input
                type="checkbox"
                aria-label="开启哥哥远程督学 Webhook"
                checked={webhookConfig.enabled}
                onChange={(e) =>
                  updateWebhookConfig({ enabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#1B7F5C] rounded"
              />
              <span>开启远程督学</span>
            </label>
          </div>
        </div>

        {/* Provider Pills (4 providers) */}
        <div className="space-y-2">
          <div className="text-[12.5px] font-semibold text-[#14241E]">
            选择群机器人平台
          </div>
          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            role="radiogroup"
            aria-label="远程督学 Webhook 平台选择"
          >
            {WEBHOOK_PROVIDERS.map((p) => {
              const selected = webhookConfig.provider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => updateWebhookConfig({ provider: p.id })}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[10px] border text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                    selected
                      ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7] text-[#15694B]'
                      : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#B9DEC9] hover:text-[#14241E]'
                  }`}
                >
                  <span className="truncate">{p.label}</span>
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                      selected
                        ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                        : 'bg-white border-[#C6D4CB]'
                    }`}
                  >
                    {selected && <Check size={10} weight="bold" />}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[11.5px] text-[#52665E] leading-relaxed">
            {activeWebhookProvider.hint}
          </p>
        </div>

        {/* Webhook URL (with mask toggle) + Guardian Label */}
        <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-8 space-y-1.5">
            <label
              htmlFor="guardian-webhook-url"
              className="flex items-center justify-between gap-2 text-[13px] font-semibold text-[#14241E]"
            >
              <span className="inline-flex items-center gap-1.5">
                <LinkSimple size={14} weight="duotone" className="text-[#1B7F5C]" />
                <span>Webhook 机器人地址</span>
              </span>
              <span className="text-[11px] font-normal text-[#7C8F87]">
                仅保存于本机加密/本地档案，默认脱敏隐藏
              </span>
            </label>
            <div className="relative">
              <input
                id="guardian-webhook-url"
                type={showWebhookUrl ? 'text' : 'password'}
                value={webhookConfig.webhookUrl}
                onChange={(e) =>
                  updateWebhookConfig({ webhookUrl: e.target.value })
                }
                placeholder={activeWebhookProvider.placeholder}
                className="w-full pr-10 pl-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[13px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
              />
              <button
                type="button"
                onClick={() => setShowWebhookUrl((v) => !v)}
                aria-label={
                  showWebhookUrl ? '隐藏 Webhook 链接' : '显示 Webhook 链接'
                }
                title={showWebhookUrl ? '隐藏链接' : '明文查看链接'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C8F87] hover:text-[#14241E] transition"
              >
                {showWebhookUrl ? <EyeSlash size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label
              htmlFor="guardian-name-input"
              className="flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]"
            >
              <UserCheck size={14} weight="duotone" className="text-[#1B7F5C]" />
              <span>监督人称呼（默认「哥哥」）</span>
            </label>
            <input
              id="guardian-name-input"
              type="text"
              maxLength={24}
              value={webhookConfig.guardianName}
              onChange={(e) =>
                updateWebhookConfig({ guardianName: e.target.value })
              }
              placeholder="哥哥"
              className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] text-[13px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
            />
          </div>
        </div>

        {/* 3 Trigger Toggles + Time Pickers */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          {/* Trigger 1: Breakage Real-Time Alert */}
          <div
            className={`rounded-[12px] border p-4 flex flex-col justify-between gap-2.5 ${
              webhookConfig.notifyOnBreakage
                ? 'border-[#F3BEBE] bg-[#FCECEC]/75'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2 min-w-0">
                <ShieldWarning
                  size={17}
                  weight="duotone"
                  className={
                    webhookConfig.notifyOnBreakage
                      ? 'text-[#C43131] shrink-0 mt-0.5'
                      : 'text-[#52665E] shrink-0 mt-0.5'
                  }
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#14241E]">
                    触发紧急破戒立即实时告警
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#52665E] leading-relaxed">
                    使用锁屏高摩擦紧急逃生时，秒级向「{guardianLabel}」发送破戒原因、时间与自律分扣减记录
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="触发紧急破戒立即实时告警"
                checked={webhookConfig.notifyOnBreakage}
                onChange={(e) =>
                  updateWebhookConfig({ notifyOnBreakage: e.target.checked })
                }
                className="w-4 h-4 mt-0.5 accent-[#1B7F5C] rounded shrink-0"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#E4EDE7]">
              <span className="text-[#52665E]">触发策略</span>
              <span
                className={`font-semibold ${
                  webhookConfig.notifyOnBreakage
                    ? 'text-[#B32626]'
                    : 'text-[#7C8F87]'
                }`}
              >
                {webhookConfig.notifyOnBreakage ? '实时秒推' : '已关闭'}
              </span>
            </div>
          </div>

          {/* Trigger 2: Daily Evening Study Report */}
          <div
            className={`rounded-[12px] border p-4 flex flex-col justify-between gap-2.5 ${
              webhookConfig.notifyDailyReport
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2 min-w-0">
                <PaperPlaneTilt
                  size={17}
                  weight="duotone"
                  className="text-[#1B7F5C] shrink-0 mt-0.5"
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#14241E]">
                    每晚自动推送学习战报
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#52665E] leading-relaxed">
                    汇总今日专注时长、任务完成度、背词/随堂考履约与自律分变化
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="每晚自动推送学习战报"
                checked={webhookConfig.notifyDailyReport}
                onChange={(e) =>
                  updateWebhookConfig({ notifyDailyReport: e.target.checked })
                }
                className="w-4 h-4 mt-0.5 accent-[#1B7F5C] rounded shrink-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E4EDE7]">
              <label
                htmlFor="webhook-daily-report-time"
                className="text-[11.5px] font-medium text-[#52665E]"
              >
                推送时间
              </label>
              <input
                id="webhook-daily-report-time"
                type="time"
                value={webhookConfig.dailyReportTime || '22:30'}
                disabled={!webhookConfig.notifyDailyReport}
                onChange={(e) =>
                  updateWebhookConfig({
                    dailyReportTime: e.target.value || '22:30',
                  })
                }
                className="px-2.5 py-1 rounded-[8px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] font-semibold text-[#14241E] focus:outline-none focus:border-[#1B7F5C] disabled:opacity-50"
              />
            </div>
          </div>

          {/* Trigger 3: Idle Reminder */}
          <div
            className={`rounded-[12px] border p-4 flex flex-col justify-between gap-2.5 ${
              webhookConfig.notifyIdleReminder
                ? 'border-[#F2D6A2] bg-[#FEF6E7]/65'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2 min-w-0">
                <ClockCountdown
                  size={17}
                  weight="duotone"
                  className={
                    webhookConfig.notifyIdleReminder
                      ? 'text-[#B4690E] shrink-0 mt-0.5'
                      : 'text-[#52665E] shrink-0 mt-0.5'
                  }
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#14241E]">
                    晚间未打卡催学提醒
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#52665E] leading-relaxed">
                    到达设定时间若当日仍零专注或未完成任务，自动通知监督人督促打卡
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="晚间未打卡催学提醒"
                checked={webhookConfig.notifyIdleReminder}
                onChange={(e) =>
                  updateWebhookConfig({ notifyIdleReminder: e.target.checked })
                }
                className="w-4 h-4 mt-0.5 accent-[#1B7F5C] rounded shrink-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E4EDE7]">
              <label
                htmlFor="webhook-idle-reminder-time"
                className="text-[11.5px] font-medium text-[#52665E]"
              >
                催学时间
              </label>
              <input
                id="webhook-idle-reminder-time"
                type="time"
                value={webhookConfig.idleReminderTime || '22:00'}
                disabled={!webhookConfig.notifyIdleReminder}
                onChange={(e) =>
                  updateWebhookConfig({
                    idleReminderTime: e.target.value || '22:00',
                  })
                }
                className="px-2.5 py-1 rounded-[8px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] font-semibold text-[#14241E] focus:outline-none focus:border-[#1B7F5C] disabled:opacity-50"
              />
            </div>
          </div>
        </div>

        {/* Action Buttons + Delivery Channel Hint */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isSendingWebhook}
              onClick={() => void sendTestWebhook()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] disabled:opacity-60 border border-[#DCE5DF] text-[13px] font-semibold text-[#14241E] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              {isSendingWebhook ? (
                <ArrowsClockwise size={15} className="animate-spin text-[#1B7F5C]" />
              ) : (
                <Sparkle size={15} weight="duotone" className="text-[#1B7F5C]" />
              )}
              <span>发送测试战报</span>
            </button>

            <button
              type="button"
              disabled={isSendingWebhook}
              onClick={() => void sendDailyWebhookReport()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-60 text-white text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              {isSendingWebhook ? (
                <ArrowsClockwise size={15} className="animate-spin" />
              ) : (
                <PaperPlaneTilt size={15} weight="fill" />
              )}
              <span>立即推送今日战报</span>
            </button>
          </div>

          <span className="text-[11.5px] text-[#7C8F87]">
            {isElectron
              ? '当前运行于原生桌面端：Node HTTP 直连发送，无浏览器 CORS 拦截'
              : 'Web 演示端直连可能受浏览器 CORS 限制，推荐使用桌面端无障碍直推'}
          </span>
        </div>

        {/* Compact Recent Delivery History (Last 5 Attempts) */}
        <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-[#14241E]">
              最近推送记录（最新 5 条）
            </span>
            <span className="font-mono-num text-[11px] text-[#7C8F87]">
              共留存 {webhookLogs?.length ?? 0} 条
            </span>
          </div>

          {recentWebhookLogs.length === 0 ? (
            <div className="rounded-[9px] border border-dashed border-[#DCE5DF] bg-white px-3.5 py-3 text-[12px] text-[#7C8F87]">
              暂无推送记录。粘贴机器人 Webhook 地址后，点击「发送测试战报」即可实时验证通道。
            </div>
          ) : (
            <div className="space-y-1.5">
              {recentWebhookLogs.map((log) => {
                const providerShort =
                  WEBHOOK_PROVIDERS.find((p) => p.id === log.provider)
                    ?.shortLabel ?? log.provider;
                return (
                  <div
                    key={log.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-[9px] border border-[#DCE5DF] bg-white px-3 py-2 text-[12px]"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                      <span className="font-mono-num text-[11px] text-[#7C8F87] shrink-0">
                        {formatWebhookTime(log.timestamp)}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2 py-0.5 text-[10.5px] font-semibold text-[#52665E] whitespace-nowrap shrink-0">
                        {WEBHOOK_EVENT_LABELS[log.eventType] ?? log.eventType}
                      </span>
                      <span className="text-[11px] font-medium text-[#7C8F87] whitespace-nowrap shrink-0">
                        {providerShort}
                      </span>
                      <span
                        className={`truncate min-w-0 ${
                          log.ok ? 'text-[#14241E]' : 'text-[#B32626]'
                        }`}
                        title={log.ok ? log.summary : log.errorMessage || log.summary}
                      >
                        {log.ok ? log.summary : log.errorMessage || log.summary}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-num text-[10.5px] font-semibold whitespace-nowrap shrink-0 ${
                        log.ok
                          ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                          : 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]'
                      }`}
                    >
                      {log.ok ? (
                        <CheckCircle size={12} weight="fill" />
                      ) : (
                        <WarningCircle size={12} weight="fill" />
                      )}
                      <span>
                        {log.ok ? '成功' : '失败'}
                        {typeof log.status === 'number' ? ` · ${log.status}` : ''}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Section 2.6: Morning / Evening Daily Study Contracts & FSRS Memory Rescue Alerts */}
      <section
        id="daily-contract-settings"
        className={`qh-card p-6 space-y-5 transition ${
          dailyContractSectionPulse ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <BellRinging
              size={20}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                早读 / 晚测每日学习契约 &amp; FSRS 遗忘抢救通知
              </h2>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                把 28 考研节奏固化为「早读背词 + 晚间随堂复盘 + FSRS 遗忘临界抢救」三段闭环，并结合原生桌面提醒防掉队
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
                morningContractDone
                  ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                  : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
              }`}
            >
              <Sun size={12} weight="duotone" />
              <span>早读{morningContractDone ? '已履约' : '待完成'}</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
                eveningContractDone
                  ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                  : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
              }`}
            >
              <MoonStars size={12} weight="duotone" />
              <span>晚测{eveningContractDone ? '已履约' : '待完成'}</span>
            </span>
          </div>
        </div>

        {/* Row 1: Morning Vocab Contract + Evening Review Quiz */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Morning Vocab Contract */}
          <div
            className={`rounded-[12px] border p-4 space-y-3 ${
              dailyContract.enableMorningVocab
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Sun
                  size={18}
                  weight="duotone"
                  className="text-[#1B7F5C] shrink-0 mt-0.5"
                />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[#14241E]">
                    早读背词契约（每日先过 N 词）
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#52665E] leading-relaxed">
                    每天启动学习先完成英语一高频词与公式闪卡热身，达标自动记入履约战报
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="开启早读背词契约"
                checked={dailyContract.enableMorningVocab}
                onChange={(e) =>
                  updateDailyContract({ enableMorningVocab: e.target.checked })
                }
                className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4EDE7]">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="morning-vocab-target"
                  className="text-[12px] font-medium text-[#52665E]"
                >
                  目标词数
                </label>
                <input
                  id="morning-vocab-target"
                  type="number"
                  min={5}
                  max={200}
                  step={5}
                  disabled={!dailyContract.enableMorningVocab}
                  value={dailyContract.morningVocabTarget}
                  onChange={(e) =>
                    updateDailyContract({
                      morningVocabTarget: Number(e.target.value) || 15,
                    })
                  }
                  className="w-20 px-2.5 py-1.5 rounded-[9px] bg-white border border-[#DCE5DF] font-mono-num text-[13px] font-semibold text-[#14241E] focus:outline-none focus:border-[#1B7F5C] disabled:opacity-50"
                />
                <span className="text-[12px] text-[#52665E]">词</span>
              </div>

              <div className="flex items-center gap-1">
                {[10, 15, 20, 30].map((target) => (
                  <button
                    key={target}
                    type="button"
                    disabled={!dailyContract.enableMorningVocab}
                    onClick={() =>
                      updateDailyContract({ morningVocabTarget: target })
                    }
                    className={`px-2 py-1 rounded-[7px] font-mono-num text-[11.5px] font-medium border transition disabled:opacity-50 ${
                      dailyContract.morningVocabTarget === target
                        ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                        : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                    }`}
                  >
                    {target}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-[#52665E]">
              <span>
                今日进度：
                <strong className="font-mono-num text-[#14241E]">
                  {state.vocabReviewedToday} / {dailyContract.morningVocabTarget}
                </strong>{' '}
                词
              </span>
              {morningContractDone && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#15694B]">
                  <CheckCircle size={13} weight="fill" />
                  <span>今日已达标</span>
                </span>
              )}
            </div>
          </div>

          {/* Evening Review Quiz Contract */}
          <div
            className={`rounded-[12px] border p-4 space-y-3 ${
              dailyContract.enableEveningQuiz
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <MoonStars
                  size={18}
                  weight="duotone"
                  className="text-[#1B7F5C] shrink-0 mt-0.5"
                />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[#14241E]">
                    晚间复盘随堂考（默认 21:00）
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#52665E] leading-relaxed">
                    每晚定点弹出系统桌面通知，提醒完成当日错题与核心知识点的随堂巩固检验
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="开启晚间复盘随堂考契约"
                checked={dailyContract.enableEveningQuiz}
                onChange={(e) =>
                  updateDailyContract({ enableEveningQuiz: e.target.checked })
                }
                className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4EDE7]">
              <label
                htmlFor="evening-contract-quiz-time"
                className="text-[12px] font-medium text-[#52665E]"
              >
                晚测提醒时间
              </label>
              <input
                id="evening-contract-quiz-time"
                type="time"
                value={dailyContract.eveningQuizTime || '21:00'}
                disabled={!dailyContract.enableEveningQuiz}
                onChange={(e) =>
                  updateDailyContract({
                    eveningQuizTime: e.target.value || '21:00',
                  })
                }
                className="px-2.5 py-1.5 rounded-[9px] bg-white border border-[#DCE5DF] font-mono-num text-[13px] font-semibold text-[#14241E] focus:outline-none focus:border-[#1B7F5C] disabled:opacity-50"
              />
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-[#52665E]">
              <span>每日仅提醒一次，完成任意随堂考即自动打卡</span>
              {eveningContractDone && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#15694B] shrink-0">
                  <CheckCircle size={13} weight="fill" />
                  <span>今日已复盘</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: FSRS Memory Critical Rescue Alert + Test Notification CTA */}
        <div
          className={`rounded-[12px] border p-4 space-y-4 ${
            dailyContract.enableMemoryRescueAlerts
              ? 'border-[#F2D6A2] bg-[#FEF6E7]/65'
              : 'border-[#DCE5DF] bg-[#FAFDFB]'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Brain
                size={19}
                weight="duotone"
                className={
                  dailyContract.enableMemoryRescueAlerts
                    ? 'text-[#B4690E] shrink-0 mt-0.5'
                    : 'text-[#52665E] shrink-0 mt-0.5'
                }
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    FSRS 记忆临界预警（保持率低于 {dailyContract.memoryRescueThreshold}% 时提醒）
                  </span>
                  {memoryRescueItems.totalCount > 0 ? (
                    <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2] whitespace-nowrap">
                      当前 {memoryRescueItems.totalCount} 项临界 · 最低 {memoryRescueItems.lowestRetention}%
                    </span>
                  ) : (
                    <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
                      当前记忆曲线健康
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  实时计算 FSRS 记忆保持率，当已学知识点或闪卡跌破警戒阈值时通过原生系统通知呼唤 3 分钟快速抢救（4 小时冷静防打扰）
                </p>
              </div>
            </div>

            <input
              type="checkbox"
              aria-label="开启 FSRS 记忆临界预警"
              checked={dailyContract.enableMemoryRescueAlerts}
              onChange={(e) =>
                updateDailyContract({
                  enableMemoryRescueAlerts: e.target.checked,
                })
              }
              className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center pt-2 border-t border-[#E4EDE7]">
            <div className="md:col-span-7 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <label
                  htmlFor="memory-rescue-threshold"
                  className="font-medium text-[#52665E]"
                >
                  遗忘临界警戒线（默认 70%）
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-[14px] font-semibold text-[#9A5507]">
                    {dailyContract.memoryRescueThreshold}%
                  </span>
                  {[60, 70, 80].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      disabled={!dailyContract.enableMemoryRescueAlerts}
                      onClick={() =>
                        updateDailyContract({ memoryRescueThreshold: pct })
                      }
                      className={`px-2 py-0.5 rounded-[7px] font-mono-num text-[11px] font-medium border transition disabled:opacity-50 ${
                        dailyContract.memoryRescueThreshold === pct
                          ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                          : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="memory-rescue-threshold"
                type="range"
                min={40}
                max={95}
                step={5}
                disabled={!dailyContract.enableMemoryRescueAlerts}
                value={dailyContract.memoryRescueThreshold}
                onChange={(e) =>
                  updateDailyContract({
                    memoryRescueThreshold: Number(e.target.value) || 70,
                  })
                }
                className="w-full qh-slider disabled:opacity-50"
              />
            </div>

            <div className="md:col-span-5 flex flex-wrap md:justify-end items-center gap-2">
              <button
                type="button"
                disabled={sendingRescueNotify}
                onClick={() => void handleSendMemoryRescueNow()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#FEF6E7] disabled:opacity-60 border border-[#F2D6A2] text-[12.5px] font-semibold text-[#9A5507] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                {sendingRescueNotify ? (
                  <ArrowsClockwise size={14} className="animate-spin" />
                ) : (
                  <Warning size={15} weight="duotone" />
                )}
                <span>立即推送遗忘抢救桌面提醒</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Supervision Parameters & Lists */}
      <section className="qh-card p-6 space-y-6">
        <div>
          <h2 className="text-[16px] font-semibold text-[#14241E]">
            督学参数、冷静期与白黑名单
          </h2>
          <p className="text-[12.5px] text-[#52665E] mt-0.5">
            调节随堂考解锁标准、摸鱼宽限时长、应急逃生冷静期、每日预算与周测/月考周期
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Unlock Pass Threshold Slider */}
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="pass-threshold-slider"
                className="text-[13px] font-semibold text-[#14241E]"
              >
                随堂考解锁及格线
              </label>
              <span className="font-mono-num text-[18px] font-semibold text-[#1B7F5C]">
                {supervision.passThreshold}%
              </span>
            </div>
            <input
              id="pass-threshold-slider"
              type="range"
              min={60}
              max={100}
              step={5}
              value={supervision.passThreshold}
              onChange={(e) => {
                const nextVal = Number(e.target.value);
                if (isSettingsLocked && nextVal < supervision.passThreshold) {
                  return;
                }
                updateSettings({ passThreshold: nextVal });
              }}
              className="w-full qh-slider"
            />
            <div className="flex items-center justify-between text-[11px] font-mono-num text-[#7C8F87]">
              <span>60%（宽松）</span>
              <span className="text-[#15694B] font-medium">80%（默认）</span>
              <span>100%（全对解锁）</span>
            </div>
          </div>

          {/* Distraction Grace Seconds */}
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="grace-seconds-input"
                className="block text-[13px] font-semibold text-[#14241E]"
              >
                摸鱼宽限秒数（默认 30 秒）
              </label>
              {isSettingsLocked && (
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2]">
                  禁拉长
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="grace-seconds-input"
                type="number"
                min={10}
                max={isSettingsLocked ? supervision.distractionGraceSeconds : 600}
                step={5}
                value={supervision.distractionGraceSeconds}
                onChange={(e) => {
                  const clamped = Math.max(
                    10,
                    Math.min(600, Number(e.target.value) || 30)
                  );
                  if (
                    isSettingsLocked &&
                    clamped > supervision.distractionGraceSeconds
                  ) {
                    return;
                  }
                  updateSettings({ distractionGraceSeconds: clamped });
                }}
                className="w-24 px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[13.5px] font-semibold text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
              />
              <div className="flex items-center gap-1.5">
                {[15, 30, 60, 90].map((sec) => {
                  const lockedRaise =
                    isSettingsLocked &&
                    sec > supervision.distractionGraceSeconds;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={lockedRaise}
                      title={
                        lockedRaise
                          ? '专注期防放水锁生效中：不可拉长宽限秒数'
                          : undefined
                      }
                      onClick={() =>
                        updateSettings({ distractionGraceSeconds: sec })
                      }
                      className={`px-2.5 py-1.5 rounded-[8px] font-mono-num text-[12px] font-medium border transition ${
                        supervision.distractionGraceSeconds === sec
                          ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                          : lockedRaise
                            ? 'bg-[#F7F9F7] text-[#A2B4AC] border-[#E6EDE8] cursor-not-allowed'
                            : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-[11.5px] text-[#52665E]">
              停留黑名单窗口超过该时长后，自动触发当前档位处置
            </p>
          </div>

          {/* Emergency Escape Cooldown Seconds */}
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="emergency-cooldown-input"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E]"
              >
                <Timer size={15} weight="duotone" className="text-[#1B7F5C]" />
                <span>应急逃生冷静期（默认 30 秒）</span>
              </label>
              <span className="font-mono-num text-[12px] font-semibold text-[#15694B]">
                {supervision.emergencyCooldownSeconds} 秒
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="emergency-cooldown-input"
                type="number"
                min={isSettingsLocked ? supervision.emergencyCooldownSeconds : 10}
                max={180}
                step={5}
                value={supervision.emergencyCooldownSeconds}
                onChange={(e) => {
                  const clamped = Math.max(
                    10,
                    Math.min(180, Number(e.target.value) || 30)
                  );
                  if (
                    isSettingsLocked &&
                    clamped < supervision.emergencyCooldownSeconds
                  ) {
                    return;
                  }
                  updateSettings({ emergencyCooldownSeconds: clamped });
                }}
                className="w-24 px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[13.5px] font-semibold text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
              />
              <div className="flex items-center gap-1.5">
                {[15, 30, 60, 90].map((sec) => {
                  const lockedShorten =
                    isSettingsLocked &&
                    sec < supervision.emergencyCooldownSeconds;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={lockedShorten}
                      onClick={() =>
                        updateSettings({ emergencyCooldownSeconds: sec })
                      }
                      className={`px-2.5 py-1.5 rounded-[8px] font-mono-num text-[12px] font-medium border transition ${
                        supervision.emergencyCooldownSeconds === sec
                          ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                          : lockedShorten
                            ? 'bg-[#F7F9F7] text-[#A2B4AC] border-[#E6EDE8] cursor-not-allowed'
                            : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-[11.5px] text-[#52665E]">
              锁屏状态下申请紧急逃生需等待冷静倒计时结束并输入确认口令，同时记入破戒记录
            </p>
          </div>

          {/* Daily Study Budget */}
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="daily-budget-input"
                className="text-[13px] font-semibold text-[#14241E]"
              >
                每日学习时间预算（分钟）
              </label>
              <span className="font-mono-num text-[12px] text-[#15694B] font-medium">
                ≈ {(supervision.dailyBudgetMinutes / 60).toFixed(1)} 小时/天
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="daily-budget-input"
                type="number"
                min={60}
                max={600}
                step={15}
                value={supervision.dailyBudgetMinutes}
                onChange={(e) =>
                  updateSettings({
                    dailyBudgetMinutes: Math.max(
                      60,
                      Math.min(600, Number(e.target.value) || 240)
                    ),
                  })
                }
                className="w-24 px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[13.5px] font-semibold text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
              />
              {[180, 240, 300, 360].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => updateSettings({ dailyBudgetMinutes: mins })}
                  className={`px-2.5 py-1.5 rounded-[8px] font-mono-num text-[12px] font-medium border transition ${
                    supervision.dailyBudgetMinutes === mins
                      ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                      : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
            <p className="text-[11.5px] text-[#52665E]">
              AI 自动排期与每日超负荷预警均以此预算为上限基准
            </p>
          </div>

          {/* Weekly Exam Day & Monthly Exam Day */}
          <div className="md:col-span-2 rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div>
              <label
                htmlFor="weekly-exam-day"
                className="block text-[13px] font-semibold text-[#14241E] mb-2"
              >
                例行周测日
              </label>
              <select
                id="weekly-exam-day"
                value={supervision.weeklyExamDay}
                onChange={(e) =>
                  updateSettings({ weeklyExamDay: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] text-[13px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
              >
                {WEEKDAY_OPTIONS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="monthly-exam-day"
                className="block text-[13px] font-semibold text-[#14241E] mb-2"
              >
                例行月考日
              </label>
              <select
                id="monthly-exam-day"
                value={supervision.monthlyExamDay}
                onChange={(e) =>
                  updateSettings({ monthlyExamDay: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] text-[13px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
              >
                {Array.from({ length: 28 }, (_, idx) => idx + 1).map((d) => (
                  <option key={d} value={d}>
                    每月 {d} 日
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pb-1.5">
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[#14241E]">
                <input
                  type="checkbox"
                  checked={supervision.enableAutoMinimize}
                  onChange={(e) =>
                    updateSettings({ enableAutoMinimize: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#1B7F5C] rounded"
                />
                <span>Lv.2 拦截时自动最小化摸鱼窗口</span>
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[#14241E]">
                <input
                  type="checkbox"
                  checked={supervision.enableSoundAlerts}
                  onChange={(e) =>
                    updateSettings({ enableSoundAlerts: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#1B7F5C] rounded"
                />
                <span>启用告警提示音</span>
              </label>
            </div>
          </div>
        </div>

        {/* Whitelist & Blacklist Tag Editors */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <TagListEditor
              label="学习白名单应用"
              hint="专注期间始终放行的刷题、PDF、笔记与文献工具"
              items={supervision.whitelistApps}
              placeholder="例如：Anki、Notion、Edge"
              tone="whitelist"
              onChange={(whitelistApps) => updateSettings({ whitelistApps })}
            />
            <TagListEditor
              label="摸鱼黑名单应用"
              hint="检测到停留超宽限即触发拦截或随堂考锁屏"
              items={supervision.blacklistApps}
              placeholder="例如：Steam、WeGame"
              tone="blacklist_app"
              disableRemove={isSettingsLocked}
              onChange={(blacklistApps) => updateSettings({ blacklistApps })}
            />
            <TagListEditor
              label="摸鱼黑名单域名"
              hint="识别浏览器标题/URL 及 Hosts 屏蔽列表"
              items={supervision.blacklistDomains}
              placeholder="例如：bilibili.com"
              tone="blacklist_domain"
              disableRemove={isSettingsLocked}
              onChange={(blacklistDomains) => updateSettings({ blacklistDomains })}
            />
          </div>

          <TagListEditor
            label="网课学习标题白名单（B站听课精准放行）"
            hint="即使 B站 在摸鱼黑名单中，只要视频标题命中这些关键词（如 武忠祥 / 高数 / 唐迟 / 生物化学 / 南京大学），也会放行并计入专注时长；切回推荐页/游戏区仍 30s 锁屏。"
            items={supervision.studyTitleWhitelist ?? DEFAULT_STUDY_TITLE_WHITELIST}
            placeholder="例如：武忠祥、高数、唐迟、生物化学、南京大学（回车添加）"
            tone="whitelist"
            disableRemove={false}
            icon={
              <MonitorPlay
                size={15}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0"
              />
            }
            badge={`${(supervision.studyTitleWhitelist ?? DEFAULT_STUDY_TITLE_WHITELIST).length} 词生效`}
            headerAction={
              <button
                type="button"
                onClick={() => {
                  updateSettings({
                    studyTitleWhitelist: [...DEFAULT_STUDY_TITLE_WHITELIST],
                  });
                  pushToast({
                    kind: 'success',
                    title: '已恢复默认网课学习标题白名单',
                    detail: `已载入 ${DEFAULT_STUDY_TITLE_WHITELIST.length} 个考研高频网课放行关键词`,
                  });
                }}
                className="inline-flex items-center gap-1 rounded-[8px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] px-2.5 py-1 text-[11px] font-medium text-[#52665E] hover:text-[#14241E] whitespace-nowrap transition"
              >
                <ArrowCounterClockwise size={12} />
                <span>恢复默认</span>
              </button>
            }
            onChange={(studyTitleWhitelist) =>
              updateSettings({ studyTitleWhitelist })
            }
          />
        </div>
      </section>
        </div>
      )}

      {/* =====================================================================
          TAB 3: AI 与识图 (ai)
         ===================================================================== */}
      {activeTab === 'ai' && (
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
          {aiProviders.map((p) => {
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
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    {p.title}
                  </span>
                  {p.badge && (
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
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
            拍照识题与手写演草纸批改需配置多模态模型（如{' '}
            <strong className="font-semibold text-[var(--qh-ink)]">
              Gemini API
            </strong>{' '}
            或支持视觉的{' '}
            <strong className="font-semibold text-[var(--qh-ink)]">
              OpenAI 兼容模型
            </strong>
            ）；内置离线引擎仅做规则演示，不执行真实图片识别。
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
            <div className="space-y-3">
              <div className="max-w-md">
                <label
                  htmlFor="gemini-cli-command"
                  className="flex items-center gap-1.5 text-[13px] font-semibold text-[#14241E] mb-1.5"
                >
                  <TerminalWindow size={14} className="text-[#1B7F5C]" />
                  <span>本机 Gemini CLI 命令名或路径</span>
                </label>
                <input
                  id="gemini-cli-command"
                  type="text"
                  value={aiConfig.geminiCliCommand}
                  onChange={(e) =>
                    updateAiConfig({ geminiCliCommand: e.target.value })
                  }
                  placeholder="gemini"
                  className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[13px] text-[#14241E] focus:outline-none focus:border-[#1B7F5C]"
                />
              </div>
              <p className="text-[12px] text-[#52665E]">
                在 Electron 桌面客户端下可直接调用本机已登录的{' '}
                <code className="font-mono-num px-1.5 py-0.5 rounded bg-[#EFF4F0] text-[#14241E]">
                  gemini
                </code>{' '}
                CLI，无需单独申请 API Key；纯浏览器模式下将提示无法直接执行本机命令。
              </p>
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
      )}

      {/* =====================================================================
          TAB 4: 资料与云同步 (vault_sync)
         ===================================================================== */}
      {activeTab === 'vault_sync' && (
        <div className="space-y-6" role="tabpanel" aria-label="资料与云同步设置">
      {/* Local Study Folder Vault Summary Card */}
      <section id="vault-settings" className="qh-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <FolderSimple
              size={20}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                本地考研资料文件夹挂载（PDF / Markdown / 错题图）
              </h2>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                挂载电脑本地备考目录后，可直接扫描讲义拆解大纲并把复盘笔记同步回写至目录内的{' '}
                <code className="font-mono-num text-[11.5px] px-1 py-0.5 rounded bg-[#EFF4F0] text-[#15694B]">
                  青禾同步笔记/
                </code>
              </p>
            </div>
          </div>

          <span
            className={`font-mono-num inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ${
              state.localVaultPath
                ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
            }`}
          >
            {state.localVaultPath
              ? `已挂载 · ${state.localVaultFiles?.length ?? 0} 个文件`
              : '未挂载目录'}
          </span>
        </div>

        {state.localVaultPath ? (
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-mono-num text-[12.5px] font-semibold text-[#14241E] break-all">
                {state.localVaultPath}
              </div>
              <div className="font-mono-num text-[11.5px] text-[#52665E]">
                共索引 {state.localVaultFiles?.length ?? 0} 份学习文件
                {state.localVaultSyncedAt
                  ? ` · 最近同步 ${formatWebhookTime(state.localVaultSyncedAt)}`
                  : ''}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isScanningVault}
                onClick={() => void rescanLocalFolder()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12px] font-medium text-[#14241E] whitespace-nowrap transition disabled:opacity-50"
              >
                <ArrowsClockwise
                  size={13}
                  className={isScanningVault ? 'animate-spin' : ''}
                />
                <span>重新扫描</span>
              </button>
              <button
                type="button"
                disabled={isSyncingVaultNotes}
                onClick={() => void handleSyncVaultNotes()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[12px] font-semibold text-[#15694B] whitespace-nowrap transition disabled:opacity-50"
              >
                <FileText size={13} weight="duotone" />
                <span>{isSyncingVaultNotes ? '写入中...' : '同步笔记到目录'}</span>
              </button>
              {isElectron && (
                <button
                  type="button"
                  onClick={() => void openLocalVaultInExplorer()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12px] font-medium text-[#14241E] whitespace-nowrap transition"
                >
                  <ArrowSquareOut size={13} />
                  <span>打开目录</span>
                </button>
              )}
              <button
                type="button"
                onClick={disconnectLocalFolder}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[9px] bg-[#FCECEC] hover:bg-[#F9DADA] border border-[#F3BEBE] text-[12px] font-medium text-[#B32626] whitespace-nowrap transition"
              >
                <span>解除挂载</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-[12px] border border-dashed border-[#DCE5DF] bg-[#F7F9F7] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[12.5px] text-[#52665E]">
              {isElectron
                ? '可随时选择本机考研资料目录，所有路径均受安全沙盒白名单保护。'
                : '当前为浏览器模式，可在「课程与资料」页导入本地学习文件夹或单份讲义 PDF/MD。'}
            </span>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isElectron && (
                <button
                  type="button"
                  disabled={isScanningVault}
                  onClick={() => void selectAndMountLocalFolder()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98]"
                >
                  <FolderSimple size={14} weight="duotone" />
                  <span>挂载本地资料目录</span>
                </button>
              )}
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('curriculum')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12px] font-medium text-[#15694B] whitespace-nowrap transition"
                >
                  <span>前往课程资料库</span>
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Section 4.2: Chrome / Edge Browser Extension Companion (127.0.0.1 Loopback Bridge) */}
      <section
        id="browser-extension-settings"
        data-testid="browser-extension-settings"
        className={`qh-card p-6 space-y-5 transition ${
          browserExtSectionPulse ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <PuzzlePiece
              size={20}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] font-semibold text-[#14241E]">
                  Chrome / Edge 网课伴侣插件（127.0.0.1 本地回环）
                </h2>
                <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#15694B] whitespace-nowrap">
                  Manifest V3 · 零 Hosts 修改
                </span>
              </div>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                仅监听本机回环地址{' '}
                <code className="font-mono-num text-[11.5px] px-1 py-0.5 rounded bg-[#EFF4F0] text-[#15694B]">
                  127.0.0.1
                </code>
                （绝不暴露公网）：看 B 站 / 公开课一键截取视频帧与时间戳直写知识点笔记，专注期间免管理员权限自动拦截黑名单标签页。
              </p>
            </div>
          </div>

          <span
            data-testid="browser-bridge-status-badge"
            className={`font-mono-num inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ${
              browserBridgeStatus.isDesktopLive && browserBridgeStatus.running
                ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                : 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                browserBridgeStatus.isDesktopLive && browserBridgeStatus.running
                  ? 'bg-[#1B7F5C]'
                  : 'bg-[#B4690E]'
              }`}
            />
            <span>
              {browserBridgeStatus.isDesktopLive && browserBridgeStatus.running
                ? `回环运行中 · 127.0.0.1:${browserBridgeStatus.port}`
                : isElectron
                  ? '回环桥待启动'
                  : 'Web 预览模式 · 桌面版自动启用'}
            </span>
          </span>
        </div>

        {/* 3 Live Status Telemetry Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-medium text-[#52665E]">
                本机回环监听地址
              </span>
              <button
                type="button"
                onClick={() =>
                  void handleCopyBridgeValue(
                    browserBridgeStatus.baseUrl || 'http://127.0.0.1:47821',
                    'url'
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1B7F5C] hover:underline"
              >
                {copiedBridgeUrl ? (
                  <>
                    <Check size={12} weight="bold" />
                    <span>已复制</span>
                  </>
                ) : (
                  <>
                    <Copy size={12} />
                    <span>复制</span>
                  </>
                )}
              </button>
            </div>
            <div className="font-mono-num text-[13px] font-semibold text-[#14241E] truncate">
              {browserBridgeStatus.baseUrl || 'http://127.0.0.1:47821'}
            </div>
            <div className="text-[11px] text-[#7C8F87]">
              仅接受 chrome-extension:// 与 edge-extension:// 来源
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-3.5 space-y-1.5">
            <div className="text-[11.5px] font-medium text-[#52665E]">
              已捕获网课时间戳笔记
            </div>
            <div className="flex items-baseline gap-1.5">
              <span
                data-testid="browser-bridge-captured-count"
                className="font-mono-num text-[22px] font-bold leading-none text-[#15694B]"
              >
                {browserBridgeStatus.capturedNotesCount}
              </span>
              <span className="text-[12px] text-[#52665E]">条网课节点摘录</span>
            </div>
            <div className="text-[11px] text-[#7C8F87]">
              自动以 [网课时间点截图 MM:SS](url) 追加到当前知识节点
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-3.5 space-y-1.5">
            <div className="text-[11.5px] font-medium text-[#52665E]">
              扩展配对连接状态
            </div>
            <div className="font-mono-num text-[13px] font-semibold text-[#14241E]">
              {browserBridgeStatus.isDesktopLive
                ? browserBridgeStatus.connectedExtensions > 0
                  ? `已连通 ${browserBridgeStatus.connectedExtensions} 个浏览器扩展`
                  : '等待插件首次配对握手'
                : '需在 Win11 / Mac 桌面版运行'}
            </div>
            <div className="text-[11px] text-[#7C8F87]">
              专注计时启停与白名单/黑名单变更将实时同步给插件
            </div>
          </div>
        </div>

        {/* Masked Pairing Token Bar */}
        <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#14241E]">
              <Key size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>安全配对密钥（X-QingHe-Token · 32 位随机 Hex）</span>
            </div>
            <button
              type="button"
              disabled={isRefreshingBridge}
              onClick={() => void handleRefreshBridge()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] text-[11.5px] font-medium text-[#52665E] hover:text-[#14241E] transition disabled:opacity-50"
            >
              <ArrowsClockwise
                size={12}
                className={isRefreshingBridge ? 'animate-spin' : ''}
              />
              <span>刷新状态</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[220px] flex items-center justify-between gap-2 rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-2">
              <code
                data-testid="browser-bridge-token-display"
                className="font-mono-num text-[12.5px] text-[#14241E] break-all select-all"
              >
                {showBridgeToken
                  ? browserBridgeStatus.token || '桌面端启动后自动生成 32 位安全密钥'
                  : maskBridgeToken(browserBridgeStatus.token)}
              </code>
              {browserBridgeStatus.token && (
                <button
                  type="button"
                  onClick={() => setShowBridgeToken((v) => !v)}
                  aria-label={showBridgeToken ? '隐藏配对密钥' : '显示完整配对密钥'}
                  className="shrink-0 p-1 rounded-[6px] text-[#52665E] hover:bg-[#EFF4F0] hover:text-[#14241E] transition"
                >
                  {showBridgeToken ? <EyeSlash size={15} /> : <Eye size={15} />}
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={!browserBridgeStatus.token}
              onClick={() =>
                void handleCopyBridgeValue(browserBridgeStatus.token, 'token')
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-50 text-white text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98]"
            >
              {copiedBridgeToken ? (
                <>
                  <Check size={14} weight="bold" />
                  <span>已复制密钥</span>
                </>
              ) : (
                <>
                  <Copy size={14} weight="bold" />
                  <span>一键复制密钥</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isRegeneratingToken || !browserBridgeStatus.isDesktopLive}
              onClick={() => void handleRegenerateBridgeToken()}
              title={
                browserBridgeStatus.isDesktopLive
                  ? '重新生成 32 位随机 Token（旧配对将立即失效）'
                  : '请在 Win11 / Mac 桌面版中重置本地回环密钥'
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[#DCE5DF] bg-white hover:bg-[#EFF4F0] disabled:opacity-50 text-[12px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98]"
            >
              <ArrowsClockwise
                size={13}
                className={isRegeneratingToken ? 'animate-spin' : ''}
              />
              <span>重置密钥</span>
            </button>
          </div>
        </div>

        {/* Concise 3-Step 30-Second Chrome/Edge Load-Unpacked Guide */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[12.5px] font-semibold text-[#14241E] flex items-center gap-1.5">
              <ShieldCheck size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>30 秒极速安装指引（Chrome / Edge 开发者模式加载解压包）</span>
            </div>
            <span className="font-mono-num text-[11px] text-[#7C8F87]">
              目录：browser-extension/ · 无需上架商店
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                step: '01',
                title: '打开扩展管理并开启开发者模式',
                body: '在 Chrome 地址栏输入 chrome://extensions（Edge 输入 edge://extensions），打开右上角「开发者模式」开关。',
              },
              {
                step: '02',
                title: '加载解压后的插件目录',
                body: '点击左上角「加载已解压的扩展程序」，选中仓库或 GitHub Release 解压得到的 browser-extension/ 文件夹即可完成安装。',
              },
              {
                step: '03',
                title: '粘贴回环地址与配对密钥',
                body: '点击浏览器工具栏「青禾网课伴侣」图标，填入上方 127.0.0.1 地址与配对 Token；看网课可一键截图+时间戳入笔记，专注期自动护航。',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-[11px] border border-[#DCE5DF] bg-[#FAFDFB] p-3.5 space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono-num inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1B7F5C] text-[10.5px] font-bold text-white shrink-0">
                    {item.step}
                  </span>
                  <span className="text-[12.5px] font-semibold text-[#14241E]">
                    {item.title}
                  </span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-[#52665E]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4.5: Zero-Cost Cross-Device Cloud Sync (WebDAV Jianguoyun / GitHub Private Gist) */}
      <section
        id="cloud-sync-settings"
        className={`qh-card p-6 space-y-5 transition ${
          cloudSectionPulse ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {cloudSyncConfig.provider === 'none' ? (
              <CloudSlash
                size={20}
                weight="duotone"
                className="text-[#52665E] shrink-0 mt-0.5"
              />
            ) : (
              <CloudCheck
                size={20}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0 mt-0.5"
              />
            )}
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                跨设备免费云同步（WebDAV 坚果云 / GitHub 私有 Gist）
              </h2>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                零服务器成本，在 Win11 桌面端、Mac 桌面端与 Web 在线版间自由同步 28 考研大纲、FSRS 复习曲线、错题本与 3 小时全真模考成绩；上传快照时自动剥离本地密码与 Token
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ${
              isCloudSyncing
                ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                : cloudSyncConfig.provider === 'none'
                  ? 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
                  : cloudSyncConfig.lastSyncStatus === 'ok'
                    ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                    : cloudSyncConfig.lastSyncStatus === 'error'
                      ? 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]'
                      : 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]'
            }`}
          >
            {isCloudSyncing ? (
              <>
                <ArrowsClockwise size={12} className="animate-spin" />
                <span>正在同步云端快照...</span>
              </>
            ) : cloudSyncConfig.provider === 'none' ? (
              <>
                <HardDrive size={12} weight="duotone" />
                <span>仅存本机</span>
              </>
            ) : cloudSyncConfig.lastSyncStatus === 'ok' ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-[#1B7F5C]" />
                <span>
                  上次{cloudSyncConfig.lastSyncDirection === 'pull' ? '拉取' : '上传'}成功
                </span>
              </>
            ) : cloudSyncConfig.lastSyncStatus === 'error' ? (
              <>
                <WarningCircle size={12} weight="fill" />
                <span>上次同步异常</span>
              </>
            ) : (
              <span>
                已选 {cloudSyncConfig.provider === 'webdav' ? '坚果云 WebDAV' : 'GitHub 私有 Gist'} · 待首次同步
              </span>
            )}
          </span>
        </div>

        {/* 3-Way Provider Selector */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
          role="radiogroup"
          aria-label="跨设备云同步方式选择"
        >
          {CLOUD_SYNC_PROVIDERS.map((item) => {
            const selected = cloudSyncConfig.provider === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setConfirmCloudPull(false);
                  updateCloudSyncConfig({
                    provider: item.id,
                    ...(item.id === 'webdav' && !cloudSyncConfig.webdavUrl.trim()
                      ? { webdavUrl: 'https://dav.jianguoyun.com/dav/' }
                      : {}),
                  });
                }}
                className={`flex flex-col justify-between gap-2 rounded-[12px] border p-3.5 text-left transition active:scale-[0.99] qh-focus-ring ${
                  selected
                    ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                    : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9] hover:bg-[#FAFDFB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[13px] font-semibold ${
                      selected ? 'text-[#15694B]' : 'text-[#14241E]'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                      selected
                        ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                        : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
                    }`}
                  >
                    {item.badge}
                  </span>
                </div>
                <p className="text-[11.5px] text-[#52665E] leading-relaxed">
                  {item.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Provider Specific Credential Inputs */}
        {cloudSyncConfig.provider === 'none' && (
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] px-4 py-3 text-[12px] text-[#52665E] leading-relaxed flex items-start gap-2.5">
            <Info size={16} weight="duotone" className="text-[#1B7F5C] shrink-0 mt-0.5" />
            <span>
              当前为纯本机模式。切换到上方「WebDAV（坚果云免费版）」或「GitHub 私有 Gist」后，即可零成本在实验室电脑、寝室 Win11 与浏览器之间一键云端互通学习档案。
            </span>
          </div>
        )}

        {cloudSyncConfig.provider === 'webdav' && (
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-4">
            {!isElectron && (
              <div className="rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] px-3.5 py-2.5 text-[12px] text-[#9A5507] flex items-start gap-2">
                <Warning size={15} weight="fill" className="shrink-0 mt-0.5" />
                <span>
                  当前运行于浏览器 Web 版：坚果云 WebDAV 服务器默认限制浏览器跨域（CORS）。建议在{' '}
                  <strong>Electron 桌面版（Mac / Win11）</strong>中使用坚果云 WebDAV，或切至{' '}
                  <strong>GitHub 私有 Gist</strong> 在桌面端与 Web 版间无缝互通。
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="cloud-webdav-url"
                  className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#14241E]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <LinkSimple size={14} weight="duotone" className="text-[#1B7F5C]" />
                    <span>WebDAV 服务器地址</span>
                  </span>
                  {cloudSyncConfig.webdavUrl !== 'https://dav.jianguoyun.com/dav/' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateCloudSyncConfig({
                          webdavUrl: 'https://dav.jianguoyun.com/dav/',
                        })
                      }
                      className="text-[11px] font-medium text-[#1B7F5C] hover:underline"
                    >
                      填入坚果云默认地址
                    </button>
                  )}
                </label>
                <input
                  id="cloud-webdav-url"
                  type="url"
                  value={cloudSyncConfig.webdavUrl}
                  onChange={(e) =>
                    updateCloudSyncConfig({ webdavUrl: e.target.value })
                  }
                  placeholder="https://dav.jianguoyun.com/dav/"
                  className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="cloud-webdav-path"
                  className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#14241E]"
                >
                  <FolderSimple size={14} weight="duotone" className="text-[#1B7F5C]" />
                  <span>远端快照路径</span>
                </label>
                <input
                  id="cloud-webdav-path"
                  type="text"
                  value={cloudSyncConfig.webdavFilePath}
                  onChange={(e) =>
                    updateCloudSyncConfig({ webdavFilePath: e.target.value })
                  }
                  placeholder="QingHeStudyOS/study-state.json"
                  className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="cloud-webdav-username"
                  className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#14241E]"
                >
                  <UserCheck size={14} weight="duotone" className="text-[#1B7F5C]" />
                  <span>坚果云账号（登录邮箱）</span>
                </label>
                <input
                  id="cloud-webdav-username"
                  type="text"
                  autoComplete="username"
                  value={cloudSyncConfig.webdavUsername}
                  onChange={(e) =>
                    updateCloudSyncConfig({ webdavUsername: e.target.value })
                  }
                  placeholder="example@email.com"
                  className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="cloud-webdav-password"
                  className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#14241E]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Key size={14} weight="duotone" className="text-[#1B7F5C]" />
                    <span>第三方应用密码</span>
                  </span>
                  <span className="text-[11px] font-normal text-[#7C8F87]">
                    非登录密码 · 仅存本机
                  </span>
                </label>
                <div className="relative">
                  <input
                    id="cloud-webdav-password"
                    type={showWebdavPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={cloudSyncConfig.webdavPassword}
                    onChange={(e) =>
                      updateCloudSyncConfig({ webdavPassword: e.target.value })
                    }
                    placeholder="填写坚果云生成的第三方应用密码"
                    className="w-full pr-10 pl-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowWebdavPassword((v) => !v)}
                    aria-label={showWebdavPassword ? '隐藏应用密码' : '显示应用密码'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C8F87] hover:text-[#14241E] transition"
                  >
                    {showWebdavPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {cloudSyncConfig.provider === 'github_gist' && (
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-7 space-y-1.5">
              <label
                htmlFor="cloud-github-token"
                className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#14241E]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Key size={14} weight="duotone" className="text-[#1B7F5C]" />
                  <span>GitHub Personal Access Token（仅需 gist 权限）</span>
                </span>
                <span className="text-[11px] font-normal text-[#7C8F87]">
                  默认隐藏 · 绝不上传云端
                </span>
              </label>
              <div className="relative">
                <input
                  id="cloud-github-token"
                  type={showGithubToken ? 'text' : 'password'}
                  value={cloudSyncConfig.githubToken}
                  onChange={(e) =>
                    updateCloudSyncConfig({ githubToken: e.target.value })
                  }
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full pr-10 pl-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
                />
                <button
                  type="button"
                  onClick={() => setShowGithubToken((v) => !v)}
                  aria-label={showGithubToken ? '隐藏 GitHub Token' : '显示 GitHub Token'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C8F87] hover:text-[#14241E] transition"
                >
                  {showGithubToken ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="md:col-span-5 space-y-1.5">
              <label
                htmlFor="cloud-github-gist-id"
                className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#14241E]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Globe size={14} weight="duotone" className="text-[#1B7F5C]" />
                  <span>私有 Gist ID（可选）</span>
                </span>
                {cloudSyncConfig.gistId.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(
                        cloudSyncConfig.gistId.trim()
                      );
                      setCopiedGistId(true);
                      window.setTimeout(() => setCopiedGistId(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1B7F5C] hover:underline"
                  >
                    {copiedGistId ? (
                      <>
                        <Check size={12} weight="bold" />
                        <span>已复制</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>复制 ID</span>
                      </>
                    )}
                  </button>
                )}
              </label>
              <input
                id="cloud-github-gist-id"
                type="text"
                value={cloudSyncConfig.gistId}
                onChange={(e) =>
                  updateCloudSyncConfig({ gistId: e.target.value })
                }
                placeholder="首次上传留空自动创建；换设备时粘贴已有 ID"
                className="w-full px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] font-mono-num text-[12.5px] text-[#14241E] placeholder:text-[#7C8F87] focus:outline-none focus:border-[#1B7F5C]"
              />
            </div>
          </div>
        )}

        {/* Sync Action Buttons + Live Status Readout */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={cloudSyncConfig.provider === 'none' || isCloudSyncing}
              onClick={() => {
                setConfirmCloudPull(false);
                void pushCloudSyncNow();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCloudSyncing ? (
                <ArrowsClockwise size={15} className="animate-spin" />
              ) : (
                <CloudArrowUp size={16} weight="duotone" />
              )}
              <span>上传到云端快照</span>
            </button>

            {!confirmCloudPull ? (
              <button
                type="button"
                disabled={cloudSyncConfig.provider === 'none' || isCloudSyncing}
                onClick={() => setConfirmCloudPull(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[13px] font-semibold text-[#14241E] whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CloudArrowDown size={16} weight="duotone" className="text-[#1B7F5C]" />
                <span>从云端拉取恢复</span>
              </button>
            ) : (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] px-3 py-1.5">
                <span className="text-[12px] font-medium text-[#9A5507]">
                  将用云端快照覆盖本机进度（保留本机同步密钥）？
                </span>
                <button
                  type="button"
                  disabled={isCloudSyncing}
                  onClick={() => {
                    setConfirmCloudPull(false);
                    void pullCloudSyncNow();
                  }}
                  className="px-2.5 py-1 rounded-[7px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11.5px] font-semibold whitespace-nowrap transition"
                >
                  确认拉取恢复
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCloudPull(false)}
                  className="px-2.5 py-1 rounded-[7px] bg-white border border-[#DCE5DF] text-[#52665E] text-[11.5px] font-medium whitespace-nowrap"
                >
                  取消
                </button>
              </div>
            )}
          </div>

          {cloudSyncConfig.lastSyncAt && (
            <span className="font-mono-num text-[11.5px] text-[#7C8F87]">
              最近同步：{formatWebhookTime(cloudSyncConfig.lastSyncAt)}
            </span>
          )}
        </div>

        {/* Live Sync Result Banner */}
        {cloudSyncConfig.lastSyncMessage && (
          <div
            className={`rounded-[10px] border px-3.5 py-2.5 text-[12px] leading-relaxed flex items-start gap-2 ${
              cloudSyncConfig.lastSyncStatus === 'ok'
                ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                : 'border-[#F3BEBE] bg-[#FCECEC] text-[#B32626]'
            }`}
          >
            {cloudSyncConfig.lastSyncStatus === 'ok' ? (
              <CheckCircle size={15} weight="fill" className="shrink-0 mt-0.5" />
            ) : (
              <WarningCircle size={15} weight="fill" className="shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <span className="font-semibold">
                {cloudSyncConfig.lastSyncDirection === 'pull'
                  ? '云端拉取恢复：'
                  : '云端快照上传：'}
              </span>
              <span>{cloudSyncConfig.lastSyncMessage}</span>
            </div>
          </div>
        )}

        {/* Helpful Chinese Setup Guide for Jianguoyun App Password & Web/Desktop Sync */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
          <div className="rounded-[11px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 space-y-1.5 text-[12px]">
            <div className="font-semibold text-[#14241E] flex items-center gap-1.5">
              <ShieldCheck size={14} weight="duotone" className="text-[#1B7F5C]" />
              <span>坚果云 WebDAV 应用密码配置指引（桌面端推荐）</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[#52665E] leading-relaxed">
              <li>登录网页版坚果云 → 右上角「账户信息」→「安全选项」→「第三方应用管理」。</li>
              <li>点击「添加应用」（名称如 青禾学律）生成专属「应用密码」（切勿直接填登录密码）。</li>
              <li>在 Mac / Win11 桌面版填入邮箱、应用密码与同一路径，点击上传/拉取即可双向同步。</li>
            </ol>
          </div>

          <div className="rounded-[11px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 space-y-1.5 text-[12px]">
            <div className="font-semibold text-[#14241E] flex items-center gap-1.5">
              <Globe size={14} weight="duotone" className="text-[#1B7F5C]" />
              <span>GitHub 私有 Gist 跨端同步指引（桌面 + Web 通用）</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[#52665E] leading-relaxed">
              <li>打开 GitHub → Settings → Developer settings → Personal access tokens (classic)。</li>
              <li>新建 Token 时<strong>仅勾选 gist 权限</strong>即可，复制后粘贴到上方输入框。</li>
              <li>首次点击「上传到云端快照」会自动创建私有 Gist 并回填 Gist ID；在另一台设备或 Web 版填入相同 Token 与 Gist ID 即可一键恢复。</li>
            </ol>
          </div>
        </div>
      </section>
        </div>
      )}

      {/* =====================================================================
          TAB 5: 档案与版本 (profile_version)
         ===================================================================== */}
      {activeTab === 'profile_version' && (
        <div className="space-y-6" role="tabpanel" aria-label="档案与版本设置">
      {/* Section 4.9: 7-Day Local Time Machine (Daily Auto-Rolling Snapshots) */}
      <section
        id="rolling-backups-settings"
        className={`qh-card p-6 space-y-4 transition ${
          pulsingSectionId === 'rolling-backups-settings'
            ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25'
            : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <ClockCounterClockwise
              size={20}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                7 天本地时间机器（每日自动滚动快照）
              </h2>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                每次持久化自动按日生成滚动备份并保留最近 7 天；若发生误操作或异常断电损坏，可一键时光倒流至任意历史快照
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono-num text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
              已保留 {rollingBackups.length} / 7 天
            </span>
            <button
              type="button"
              disabled={isLoadingBackups}
              onClick={() => void refreshRollingBackups()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12px] font-medium text-[#14241E] whitespace-nowrap transition disabled:opacity-50 qh-focus-ring"
            >
              <ArrowsClockwise
                size={13}
                className={isLoadingBackups ? 'animate-spin' : ''}
              />
              <span>刷新快照</span>
            </button>
          </div>
        </div>

        {backupActionStatus && (
          <div
            role="status"
            className={`rounded-[10px] border px-3.5 py-2.5 text-[12px] flex items-center gap-2 ${
              backupActionStatus.ok
                ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                : 'border-[#F3BEBE] bg-[#FCECEC] text-[#B32626]'
            }`}
          >
            {backupActionStatus.ok ? (
              <CheckCircle size={15} weight="fill" className="shrink-0" />
            ) : (
              <WarningCircle size={15} weight="fill" className="shrink-0" />
            )}
            <span>{backupActionStatus.message}</span>
          </div>
        )}

        {isLoadingBackups ? (
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] px-4 py-6 text-center text-[12.5px] text-[#52665E]">
            正在读取本地 7 天滚动快照目录...
          </div>
        ) : rollingBackups.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[#DCE5DF] bg-[#F7F9F7] px-4 py-6 text-center space-y-1.5">
            <div className="text-[13.5px] font-semibold text-[#14241E]">
              暂无可回溯的每日滚动快照
            </div>
            <p className="text-[12px] text-[#52665E]">
              当你完成任意学习操作或修改设置触发本地保存后，系统将自动在此归档今日快照（最多保留最近 7 天）。
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {rollingBackups.map((snap) => {
              const isConfirming = confirmRestoreFile === snap.fileName;
              const isRestoring = restoringBackupFile === snap.fileName;
              return (
                <div
                  key={snap.fileName}
                  className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-3.5 space-y-2.5 transition hover:border-[#B9DEC9]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-[13.5px] font-bold text-[#14241E]">
                          {snap.dateKey}
                        </span>
                        <span
                          className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                            snap.profileMode === 'demo'
                              ? 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]'
                              : 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                          }`}
                        >
                          {snap.profileMode === 'demo' ? '演示档' : '正式档'}
                        </span>
                        <span className="font-mono-num text-[11px] text-[#7C8F87]">
                          {formatByteSize(snap.sizeBytes)} · 保存于{' '}
                          {formatWebhookTime(snap.savedAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 font-mono-num text-[12px] text-[#52665E]">
                        <span>
                          连续打卡{' '}
                          <strong className="text-[#14241E]">{snap.streakDays}</strong> 天
                        </span>
                        <span>
                          错题记录{' '}
                          <strong className="text-[#14241E]">{snap.mistakesCount}</strong> 道
                        </span>
                        <span>
                          题库总量{' '}
                          <strong className="text-[#14241E]">{snap.questionsCount}</strong> 题
                        </span>
                      </div>
                    </div>

                    {!isConfirming && (
                      <button
                        type="button"
                        disabled={Boolean(restoringBackupFile)}
                        onClick={() => {
                          setBackupActionStatus(null);
                          setConfirmRestoreFile(snap.fileName);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#E7F4EE] border border-[#DCE5DF] hover:border-[#B9DEC9] text-[12px] font-semibold text-[#15694B] whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50 qh-focus-ring shrink-0"
                      >
                        <ArrowCounterClockwise size={13} weight="bold" />
                        <span>安全恢复</span>
                      </button>
                    )}
                  </div>

                  {/* Inline 2-Step Confirmation (No window.confirm) */}
                  {isConfirming && (
                    <div className="rounded-[9px] border border-[#F2D6A2] bg-[#FEF6E7] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                      <span className="text-[12px] font-medium text-[#8C5514]">
                        确认回滚至{' '}
                        <strong className="font-mono-num text-[#7A4406]">
                          {snap.dateKey}
                        </strong>{' '}
                        快照？当前未备份改动将被覆盖（本机密钥与环境配置自动保护）。
                      </span>
                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isRestoring}
                          onClick={() =>
                            void handleConfirmRestoreRollingBackup(snap.fileName)
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12px] font-semibold whitespace-nowrap transition disabled:opacity-60"
                        >
                          {isRestoring ? (
                            <ArrowsClockwise size={12} className="animate-spin" />
                          ) : (
                            <Check size={12} weight="bold" />
                          )}
                          <span>{isRestoring ? '正在恢复...' : '确认回滚此快照'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isRestoring}
                          onClick={() => setConfirmRestoreFile(null)}
                          className="px-3 py-1.5 rounded-[8px] bg-white border border-[#DCE5DF] text-[12px] font-medium text-[#52665E] whitespace-nowrap"
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 5: Data Backup + Windows 11 .exe Quick Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Data Backup & Formal/Demo Profile Controls */}
        <section
          id="profile-backup-settings"
          className={`qh-card p-6 flex flex-col justify-between space-y-4 transition ${
            profileSectionPulse ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25' : ''
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                本地数据备份与学习档案管理
              </h2>
              <span
                data-profile-mode={profileMode}
                className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${
                  profileMode === 'demo'
                    ? 'bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border-[var(--qh-warning-border)]'
                    : 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border-[var(--qh-accent-border)]'
                }`}
              >
                {profileMode === 'demo'
                  ? '当前：演示体验档案（模拟数据）'
                  : '当前：正式备考档案'}
              </span>
            </div>
            <p className="mt-1 text-[12.5px] text-[#52665E]">
              全部 28 考研大纲、FSRS 复习曲线、错题本与破戒记录均存储在本地设备，可随时导出迁移或在正式档与演示档之间无损切换。
            </p>
            <div className="mt-3 grid grid-cols-4 gap-2">
              <div className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] p-2.5 text-center">
                <div className="font-mono-num text-[16px] font-semibold text-[#14241E]">
                  {state.courses.length}
                </div>
                <div className="text-[11px] text-[#52665E]">门课程</div>
              </div>
              <div className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] p-2.5 text-center">
                <div className="font-mono-num text-[16px] font-semibold text-[#14241E]">
                  {state.nodes.length}
                </div>
                <div className="text-[11px] text-[#52665E]">知识点</div>
              </div>
              <div className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] p-2.5 text-center">
                <div className="font-mono-num text-[16px] font-semibold text-[#14241E]">
                  {state.questions.length}
                </div>
                <div className="text-[11px] text-[#52665E]">题库总量</div>
              </div>
              <div className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] p-2.5 text-center">
                <div className="font-mono-num text-[16px] font-semibold text-[#14241E]">
                  {state.mistakes.length}
                </div>
                <div className="text-[11px] text-[#52665E]">错题记录</div>
              </div>
            </div>
          </div>

          {/* Export / Import Actions */}
          <div className="pt-2 border-t border-[#EFF4F0] space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportMistakePaper(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[13px] font-medium text-[#15694B] whitespace-nowrap transition active:scale-[0.98]"
              >
                <Printer size={15} weight="duotone" />
                <span>导出 A4 错题卷</span>
              </button>

              <button
                type="button"
                onClick={() => exportMarkdownNotes()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[13px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98]"
              >
                <FileText size={15} weight="duotone" className="text-[#1B7F5C]" />
                <span>导出 Markdown 笔记</span>
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[13px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98]"
              >
                <DownloadSimple size={15} />
                <span>导出 JSON 备份</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[13px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98]"
              >
                <UploadSimple size={15} />
                <span>导入 JSON 恢复</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            {/* 3 Crystal-Clear Profile Mode & Recovery Controls */}
            <div className="pt-3 border-t border-[#EFF4F0] space-y-2.5">
              <div className="text-[12.5px] font-semibold text-[#14241E]">
                档案模式切换与存档恢复
              </div>

              {/* 1. Restore Pre-Switch Formal Backup (when available in Demo mode or after reset) */}
              {hasPreSwitchBackup &&
                (profileMode === 'demo' || !hasRealStudyProgress) && (
                <div className="rounded-[11px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-[var(--qh-accent-ink)]">
                      已检测到切换前的正式学习存档
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[var(--qh-ink-secondary)] leading-relaxed">
                      一键无损还原此前保存的打卡、错题、测验成绩与知识节点掌握进度。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      restorePreSwitchBackup();
                      setConfirmReset(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring shrink-0"
                  >
                    <ArrowCounterClockwise size={14} weight="bold" />
                    <span>恢复切换前的正式学习存档</span>
                  </button>
                </div>
              )}

              {/* 2. Load Explicit Demo Profile */}
              <div className="rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold text-[var(--qh-ink)]">
                    体验演示档案（含模拟数据）
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-[var(--qh-ink-secondary)] leading-relaxed">
                    {hasRealStudyProgress && profileMode === 'formal'
                      ? '切换前会自动在本地备份当前正式学习进度，随时可一键恢复；载入 28 天模拟打卡、8 道示例错题与 102.5 分模考样本。'
                      : '载入 28 天模拟打卡、8 道示例错题与 102.5 分模考样本用于体验图表；若当前正式档有真实学习进度，切换前会自动在本地备份。'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    loadDemoProfile();
                    setConfirmReset(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[9px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] hover:brightness-[0.97] text-[var(--qh-warn)] text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring shrink-0"
                >
                  <Sparkle size={14} weight="duotone" />
                  <span>载入演示体验档案（含模拟数据）</span>
                </button>
              </div>

              {/* 3. Reset to Formal Zero-Start Profile (with inline confirmation) */}
              <div className="rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-[var(--qh-ink)]">
                      正式零记录新档重置
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[var(--qh-ink-secondary)] leading-relaxed">
                      清空打卡、错题、考试记录归零；完整保留题库资源与 AI/同步配置。
                    </p>
                  </div>
                  {!confirmReset && (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[9px] bg-[#FCECEC] hover:bg-[#F9DADA] border border-[#F3BEBE] text-[12.5px] font-semibold text-[#B32626] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring shrink-0"
                    >
                      <ArrowCounterClockwise size={14} weight="bold" />
                      <span>重置为正式零记录新档</span>
                    </button>
                  )}
                </div>

                {confirmReset && (
                  <div className="rounded-[9px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] p-3 flex flex-wrap items-center justify-between gap-2.5">
                    <p className="text-[12px] text-[var(--qh-danger)] font-medium leading-relaxed">
                      确认重置？将清空打卡、错题、考试记录归零；完整保留题库资源与 AI/同步配置（若有正式学习记录将自动留存本地切换备份）。
                    </p>
                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          resetToFormalProfile({ preserveConfig: true });
                          setConfirmReset(false);
                        }}
                        className="px-3 py-1.5 rounded-[8px] bg-[#C43131] hover:bg-[#A82424] text-white text-[12px] font-semibold whitespace-nowrap transition"
                      >
                        确认重置为零记录新档
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="px-3 py-1.5 rounded-[8px] bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)] text-[12px] font-medium whitespace-nowrap"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Native Desktop Double-Click & Guard Quick Reference */}
        <section className="qh-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isMac ? (
                <AppleLogo
                  size={20}
                  weight="duotone"
                  className="text-[#1B7F5C]"
                />
              ) : (
                <WindowsLogo
                  size={20}
                  weight="duotone"
                  className="text-[#1B7F5C]"
                />
              )}
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                {isMac
                  ? 'macOS 原生桌面运行与守卫速查'
                  : 'Windows 11 双击运行与守卫速查'}
              </h2>
            </div>
              <span className="text-[11.5px] font-mono-num font-medium px-2.5 py-0.5 rounded-full bg-[#EFF4F0] text-[#52665E] border border-[#DCE5DF]">
              {isElectron ? `Electron · ${platform}` : `Web 演示 · ${platform}`}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[#E7F4EE] border border-[#B9DEC9] px-3.5 py-2.5 text-[12px]">
            <span className="text-[#15694B] font-medium">
              查看 Mac (Apple Silicon) / Win11 桌面防摸鱼版对比与跨设备迁移指南
            </span>
            <button
              type="button"
              onClick={() => setDownloadModalOpen(true)}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98]"
            >
              <DownloadSimple size={13} weight="bold" />
              <span>版本对比与下载</span>
            </button>
          </div>

          <ol className="space-y-2.5 text-[12.5px] text-[#52665E] leading-relaxed">
            <li className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] px-3.5 py-2.5">
              <div className="font-semibold text-[#14241E]">
                {isMac
                  ? '1. 双击打开 .app / .dmg 原生应用（Apple Silicon）'
                  : '1. 双击运行免安装便携版 / 安装版 .exe'}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <code className="font-mono-num text-[12px] px-2 py-0.5 rounded bg-white border border-[#DCE5DF] text-[#15694B]">
                  {isMac ? 'npm run dist:mac' : 'npm run dist:win'}
                </code>
                <span>
                  {isMac
                    ? '输出至 release/ 目录，支持 Apple Silicon (arm64) 双击即用'
                    : '输出至 release/ 目录，拷贝给 Win11 电脑双击即用'}
                </span>
              </div>
            </li>
            <li className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] px-3.5 py-2.5">
              <div className="font-semibold text-[#14241E]">
                {isMac
                  ? '2. macOS 前台应用、浏览器标签与防反悔锁'
                  : '2. Win11 前台进程监控与防反悔锁'}
              </div>
              <div className="mt-0.5">
                {isMac
                  ? `内置原生 AppleScript 前台应用与 Chrome / Safari / Arc / Edge / Brave 标签页遥测，识别 Steam、B站、抖音、微博、小红书等娱乐窗口，超 ${supervision.distractionGraceSeconds}s 触发强接管。`
                  : `内置原生 PowerShell 前台窗口遥测（零 C++ 编译依赖），识别 Steam、B站、WeGame 等娱乐窗口，超 ${supervision.distractionGraceSeconds}s 触发强接管。`}
              </div>
            </li>
            <li className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] px-3.5 py-2.5">
              <div className="font-semibold text-[#14241E]">
                3. 高摩擦紧急逃生与防误锁兜底
              </div>
              <div className="mt-0.5">
                锁屏下按{' '}
                <code className="font-mono-num text-[11.5px] px-1.5 py-0.5 rounded bg-white border border-[#DCE5DF] text-[#14241E]">
                  {emergencyShortcutSpaced}
                </code>{' '}
                或点击底部紧急逃生按钮，完成 {supervision.emergencyCooldownSeconds} 秒冷静倒计时与口令确认可解锁（记入破戒记录并扣 15 分）。
              </div>
            </li>
          </ol>
        </section>
      </div>

      {/* Section 6: App Version, GitHub Releases Online Update & AI Open-Source Hub */}
      <section
        id="app-update-settings"
        className={`qh-card p-6 space-y-5 transition ${
          updateSectionPulse ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Package
              size={20}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                版本与在线检查更新（GitHub Releases）
              </h2>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                直接对接开源仓库 <span className="font-mono-num font-medium text-[#14241E]">{GITHUB_REPO_SLUG}</span>，支持一键核对最新 Release、获取 Win11 / Mac 安装包，以及通过 <code className="font-mono-num text-[11.5px] px-1 py-0.5 rounded bg-[#EFF4F0] text-[#15694B]">AGENTS.md</code> 配合 Antigravity / Gemini CLI / Codex 二次定制
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ${
              isCheckingUpdate
                ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                : releaseInfo?.hasUpdate
                  ? 'bg-[#E7F4EE] text-[#15694B] border-[#1B7F5C]'
                  : releaseInfo?.ok
                    ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                    : releaseInfo && !releaseInfo.ok
                      ? 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]'
                      : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
            }`}
          >
            {isCheckingUpdate ? (
              <>
                <ArrowsClockwise size={12} className="animate-spin" />
                <span>正在检查 GitHub Releases...</span>
              </>
            ) : releaseInfo?.hasUpdate ? (
              <>
                <Sparkle size={12} weight="fill" className="text-[#1B7F5C]" />
                <span className="font-mono-num">发现新版本 v{releaseInfo.latestVersion}</span>
              </>
            ) : releaseInfo?.ok ? (
              <>
                <CheckCircle size={12} weight="fill" className="text-[#1B7F5C]" />
                <span className="font-mono-num">已是最新版本 v{CURRENT_APP_VERSION}</span>
              </>
            ) : releaseInfo && !releaseInfo.ok ? (
              <>
                <WarningCircle size={12} weight="fill" />
                <span>检查暂未连通</span>
              </>
            ) : (
              <>
                <GitBranch size={12} weight="duotone" />
                <span className="font-mono-num">当前 v{CURRENT_APP_VERSION}</span>
              </>
            )}
          </span>
        </div>

        {/* Version, Runtime & Web URL Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-[11px] border border-[#DCE5DF] bg-[#FAFDFB] px-4 py-3 space-y-1">
            <div className="text-[11.5px] font-medium text-[#7C8F87]">当前安装版本</div>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[18px] font-bold text-[#14241E]">
                v{CURRENT_APP_VERSION}
              </span>
              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
                开源协作版
              </span>
            </div>
            <div className="text-[11.5px] text-[#52665E]">
              本地数据升级无损保留
            </div>
          </div>

          <div className="rounded-[11px] border border-[#DCE5DF] bg-[#FAFDFB] px-4 py-3 space-y-1">
            <div className="text-[11.5px] font-medium text-[#7C8F87]">当前运行环境</div>
            <div className="text-[14px] font-semibold text-[#14241E] flex items-center gap-1.5 pt-0.5">
              {isElectron ? (
                isMac ? (
                  <>
                    <AppleLogo size={16} weight="duotone" className="text-[#1B7F5C]" />
                    <span>macOS 桌面端 (Electron)</span>
                  </>
                ) : (
                  <>
                    <WindowsLogo size={16} weight="duotone" className="text-[#1B7F5C]" />
                    <span>Windows 11 桌面端 (Electron)</span>
                  </>
                )
              ) : (
                <>
                  <Globe size={16} weight="duotone" className="text-[#1B7F5C]" />
                  <span>Web / PWA 在线网页版</span>
                </>
              )}
            </div>
            <div className="text-[11.5px] text-[#52665E]">
              {isElectron ? '支持系统级防摸鱼与本地目录挂载' : '随 GitHub Pages 自动保持最新'}
            </div>
          </div>

          <div className="rounded-[11px] border border-[#DCE5DF] bg-[#FAFDFB] px-4 py-3 space-y-1">
            <div className="text-[11.5px] font-medium text-[#7C8F87]">官方在线 Web 版</div>
            <a
              href={WEB_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[12.5px] font-mono-num font-semibold text-[#15694B] hover:text-[#1B7F5C] hover:underline break-all pt-0.5"
            >
              <span>cqukeith.github.io/qinghe-study-os</span>
              <ArrowSquareOut size={13} className="shrink-0" />
            </a>
            <div className="text-[11.5px] text-[#52665E]">
              免安装即开即用 · 可与桌面版云同步互通
            </div>
          </div>
        </div>

        {/* Primary Action Row + Open-Source & AI Docs Links */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isCheckingUpdate}
              onClick={() => void handleCheckForUpdates()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed qh-focus-ring"
            >
              {isCheckingUpdate ? (
                <ArrowsClockwise size={15} className="animate-spin" />
              ) : (
                <RocketLaunch size={15} weight="duotone" />
              )}
              <span>{isCheckingUpdate ? '检查中...' : '检查新版本'}</span>
            </button>

            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12.5px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98]"
            >
              <GithubLogo size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>GitHub 仓库</span>
              <ArrowSquareOut size={12} className="text-[#7C8F87]" />
            </a>

            <a
              href={GITHUB_AGENTS_DOC_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12.5px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98]"
            >
              <BookOpenText size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>AI 协作规范 (AGENTS.md)</span>
              <ArrowSquareOut size={12} className="text-[#7C8F87]" />
            </a>

            <a
              href={GITHUB_CONTRIBUTING_AI_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12.5px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98]"
            >
              <Sparkle size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>用 Antigravity 一起改代码</span>
              <ArrowSquareOut size={12} className="text-[#7C8F87]" />
            </a>
          </div>

          {releaseInfo?.checkedAt && (
            <span className="font-mono-num text-[11.5px] text-[#7C8F87]">
              最近检查：{formatWebhookTime(releaseInfo.checkedAt)}
            </span>
          )}
        </div>

        {/* Live Update Status, Release Notes & 1-Click Binary Download Panel */}
        {releaseInfo?.hasUpdate ? (
          <div className="rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#15694B]">
                <RocketLaunch size={17} weight="duotone" className="text-[#1B7F5C]" />
                <span>
                  发现新版本{' '}
                  <span className="font-mono-num">v{releaseInfo.latestVersion}</span>
                  {(() => {
                    const rawName = (releaseInfo.releaseName || '').trim();
                    const ver = releaseInfo.latestVersion.trim();
                    if (!rawName || rawName === releaseInfo.tagName || rawName === ver) {
                      return '';
                    }
                    const escapedVer = ver.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    const startsWithVer = new RegExp(`^v?${escapedVer}\\b`, 'i').test(
                      rawName
                    );
                    const cleaned = rawName
                      .replace(new RegExp(`^v?${escapedVer}\\b`, 'i'), '')
                      .replace(new RegExp(`\\bv?${escapedVer}$`, 'i'), '')
                      .replace(/^[\s·—–\-:|]+|[\s·—–\-:|]+$/g, '')
                      .trim();
                    if (!cleaned) return '';
                    return startsWithVer ? ` — ${cleaned}` : ` · ${cleaned}`;
                  })()}
                </span>
              </div>
              {releaseInfo.publishedAt && (
                <span className="font-mono-num text-[11.5px] text-[#15694B]/80">
                  发布于 {releaseInfo.publishedAt.slice(0, 10)}
                </span>
              )}
            </div>

            {releaseInfo.body && (
              <div className="rounded-[10px] border border-[#B9DEC9] bg-white px-3.5 py-3 text-[12px] text-[#14241E] leading-relaxed max-h-44 overflow-y-auto whitespace-pre-wrap">
                {releaseInfo.body}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={
                  releaseInfo.winPortableAsset?.browserDownloadUrl ||
                  releaseInfo.winInstallerAsset?.browserDownloadUrl ||
                  releaseInfo.htmlUrl
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98]"
              >
                <WindowsLogo size={15} weight="duotone" />
                <span>
                  下载 Win11 便携版 (.exe)
                  {releaseInfo.winPortableAsset?.size
                    ? ` · ${formatReleaseAssetSize(releaseInfo.winPortableAsset.size)}`
                    : ''}
                </span>
              </a>

              {releaseInfo.winInstallerAsset && (
                <a
                  href={releaseInfo.winInstallerAsset.browserDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#B9DEC9] text-[12.5px] font-semibold text-[#15694B] whitespace-nowrap transition active:scale-[0.98]"
                >
                  <DownloadSimple size={14} weight="bold" />
                  <span>
                    Win11 安装器 (.exe)
                    {releaseInfo.winInstallerAsset.size
                      ? ` · ${formatReleaseAssetSize(releaseInfo.winInstallerAsset.size)}`
                      : ''}
                  </span>
                </a>
              )}

              <a
                href={releaseInfo.macDmgAsset?.browserDownloadUrl || releaseInfo.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#B9DEC9] text-[12.5px] font-semibold text-[#15694B] whitespace-nowrap transition active:scale-[0.98]"
              >
                <AppleLogo size={15} weight="duotone" />
                <span>
                  下载 macOS (.dmg)
                  {releaseInfo.macDmgAsset?.size
                    ? ` · ${formatReleaseAssetSize(releaseInfo.macDmgAsset.size)}`
                    : ''}
                </span>
              </a>

              <a
                href={releaseInfo.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-white/80 hover:bg-white border border-[#B9DEC9] text-[12px] font-medium text-[#15694B] whitespace-nowrap transition"
              >
                <span>前往 Releases 页面</span>
                <ArrowSquareOut size={12} />
              </a>
            </div>
          </div>
        ) : releaseInfo && releaseInfo.ok ? (
          <div className="rounded-[12px] border border-[#B9DEC9] bg-[#F3FBF7] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
            <div className="flex items-start gap-2 text-[#15694B] min-w-0 flex-1">
              <CheckCircle size={16} weight="fill" className="text-[#1B7F5C] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  已是最新版本 v{CURRENT_APP_VERSION}
                  {releaseInfo.status === 'no_release_yet'
                    ? '（GitHub Releases 暂未检测到更高版本标签）'
                    : `（GitHub 最新 Release：${releaseInfo.tagName}）`}
                </div>
                <div className="text-[12px] text-[#52665E]">
                  每次推送 <code className="font-mono-num">v*.*.*</code> 标签时，GitHub Actions 会自动编译并发布最新 Windows 11 (.exe/.zip) 与 macOS (.dmg/.zip) 安装包。
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {releaseInfo.winPortableAsset && (
                <a
                  href={releaseInfo.winPortableAsset.browserDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[11.5px] font-medium text-[#14241E] whitespace-nowrap transition"
                >
                  <WindowsLogo size={13} weight="duotone" className="text-[#1B7F5C]" />
                  <span>Win11 .exe</span>
                </a>
              )}
              {releaseInfo.macDmgAsset && (
                <a
                  href={releaseInfo.macDmgAsset.browserDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[11.5px] font-medium text-[#14241E] whitespace-nowrap transition"
                >
                  <AppleLogo size={13} weight="duotone" className="text-[#1B7F5C]" />
                  <span>Mac .dmg</span>
                </a>
              )}
              <a
                href={releaseInfo.htmlUrl || GITHUB_RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[11.5px] font-medium text-[#15694B] whitespace-nowrap transition"
              >
                <span>Releases 发布页</span>
                <ArrowSquareOut size={12} />
              </a>
            </div>
          </div>
        ) : releaseInfo && !releaseInfo.ok ? (
          <div className="rounded-[12px] border border-[#F2D6A2] bg-[#FEF6E7] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#9A5507]">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
              <span>{releaseInfo.errorMessage}</span>
            </div>
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#EFF4F0] border border-[#F2D6A2] text-[11.5px] font-semibold text-[#9A5507] whitespace-nowrap transition shrink-0"
            >
              <span>手动打开 Releases</span>
              <ArrowSquareOut size={12} />
            </a>
          </div>
        ) : (
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#52665E]">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <Info size={16} weight="duotone" className="text-[#1B7F5C] shrink-0 mt-0.5" />
              <span>
                每次启动仅静默检查一次 GitHub Releases 并缓存在当前会话中，不阻塞离线复习；点击上方「检查新版本」可立即拉取最新发布动态。
              </span>
            </div>
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[11.5px] font-medium text-[#15694B] whitespace-nowrap transition shrink-0"
            >
              <span>查看全部版本</span>
              <ArrowSquareOut size={12} />
            </a>
          </div>
        )}
      </section>
        </div>
      )}
    </div>
  );
};
