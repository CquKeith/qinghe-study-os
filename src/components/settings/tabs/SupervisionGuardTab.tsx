import React, { useEffect, useState } from 'react';
import {
  Alarm,
  AppWindow,
  ArrowCounterClockwise,
  ArrowsClockwise,
  Bell,
  BellRinging,
  Brain,
  Broadcast,
  Check,
  CheckCircle,
  ClockCountdown,
  Desktop,
  Drop,
  Eye,
  EyeSlash,
  GlobeSimpleX,
  LinkSimple,
  LockKey,
  MonitorPlay,
  MoonStars,
  PaperPlaneTilt,
  Plus,
  Power,
  Scissors,
  ShieldCheck,
  ShieldWarning,
  Sparkle,
  Sun,
  Timer,
  UserCheck,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { desktopBridge } from '../../../services/desktopBridge';
import { useStudyStore } from '../../../store/useStudyStore';
import { EyeCareReminderBanner } from '../../focus/EyeCareReminderBanner';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type ScreenSnipStatus,
  type SupervisionLevel,
  type WebhookEventType,
  type WebhookProvider,
} from '../../../types';
import { formatSettingsTimestamp } from './settingsHelpers';

const SNIP_SHORTCUT_PRESETS: Array<{ value: string; label: string }> = [
  { value: 'Alt+Shift+Q', label: 'Alt+Shift+Q' },
  { value: 'Ctrl+Shift+Q', label: 'Ctrl+Shift+Q' },
  { value: 'CmdOrCtrl+Shift+Alt+Q', label: 'CmdOrCtrl+Shift+Alt+Q' },
];

const IDLE_PAUSE_OPTIONS: Array<{ minutes: number; label: string }> = [
  { minutes: 3, label: '3 分钟' },
  { minutes: 5, label: '5 分钟' },
  { minutes: 10, label: '10 分钟' },
  { minutes: 15, label: '15 分钟' },
  { minutes: 0, label: '关闭' },
];

const WEEKDAY_OPTIONS = [
  { value: 0, label: '每周日' },
  { value: 1, label: '每周一' },
  { value: 2, label: '每周二' },
  { value: 3, label: '每周三' },
  { value: 4, label: '每周四' },
  { value: 5, label: '每周五' },
  { value: 6, label: '每周六' },
];

const SUPERVISION_RANK: Record<SupervisionLevel, number> = {
  gentle: 1,
  focus: 2,
  exam_lock: 3,
};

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

export interface SupervisionGuardTabProps {
  pulsingSectionId: string | null;
}

export const SupervisionGuardTab: React.FC<SupervisionGuardTabProps> = ({
  pulsingSectionId,
}) => {
  const store = useStudyStore();
  const {
    state,
    isElectron,
    platform,
    isSettingsLocked,
    isSendingWebhook,
    morningContractDone,
    eveningContractDone,
    memoryRescueItems,
    updateSettings,
    updateWebhookConfig,
    sendTestWebhook,
    sendDailyWebhookReport,
    updateDailyContract,
    sendMemoryRescueNotificationNow,
    setAutoLaunch,
    toggleHostsBlock,
    triggerScreenSnipCapture,
    pushToast,
  } = store;

  const triggerEyeCareReminderFromStore = (
    store as unknown as {
      triggerEyeCareReminder?: (minutes?: number, forcePreview?: boolean) => void;
    }
  ).triggerEyeCareReminder;

  const { supervision, webhookConfig, webhookLogs, dailyContract } = state;

  const [showWebhookUrl, setShowWebhookUrl] = useState(false);
  const [sendingRescueNotify, setSendingRescueNotify] = useState(false);
  const [togglingAutoLaunch, setTogglingAutoLaunch] = useState(false);
  const [togglingHosts, setTogglingHosts] = useState(false);
  const [localEyeCarePreviewOpen, setLocalEyeCarePreviewOpen] = useState(false);
  const [snipStatus, setSnipStatus] = useState<ScreenSnipStatus | null>(null);
  const [updatingSnipShortcut, setUpdatingSnipShortcut] = useState(false);

  useEffect(() => {
    let alive = true;
    void desktopBridge
      .getScreenSnipStatus()
      .then((status) => {
        if (alive) setSnipStatus(status);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const idlePauseMinutes =
    typeof supervision.idlePauseMinutes === 'number'
      ? supervision.idlePauseMinutes
      : 5;
  const multiMonitorLockMask = supervision.multiMonitorLockMask !== false;
  const whitelistOnlyDuringFocus = supervision.whitelistOnlyDuringFocus === true;
  const minimizeToTray = supervision.minimizeToTray !== false;
  const eyeCareReminderEnabled = supervision.eyeCareReminderEnabled !== false;
  const webhookSectionPulse = pulsingSectionId === 'webhook-settings';
  const dailyContractSectionPulse =
    pulsingSectionId === 'daily-contract-settings';

  const currentRank = SUPERVISION_RANK[supervision.level];
  const hostsActive = Boolean(state.hostsBlockActive || supervision.enableHostsBlock);
  const isMac = platform === 'darwin';
  const osShortLabel = isMac ? 'macOS' : 'Win11';
  const osFullLabel = isMac ? 'macOS' : 'Windows 11';
  const activeSnipShortcut =
    supervision.snipCaptureShortcut ||
    snipStatus?.shortcut ||
    (isMac ? 'CommandOrControl+Shift+Alt+Q' : 'Alt+Shift+Q');
  const displaySnipShortcut =
    isMac &&
    (activeSnipShortcut === 'CommandOrControl+Shift+Alt+Q' ||
      activeSnipShortcut === 'CmdOrCtrl+Shift+Alt+Q')
      ? '⌘+Shift+Option+Q'
      : activeSnipShortcut;

  const handleSelectSnipShortcut = async (preset: string) => {
    setUpdatingSnipShortcut(true);
    try {
      updateSettings({ snipCaptureShortcut: preset });
      const nextStatus = await desktopBridge.setScreenSnipShortcut(preset);
      setSnipStatus(nextStatus);
      pushToast({
        kind: nextStatus.registered || !isElectron ? 'success' : 'warning',
        title: `截屏收题快捷键已设为 ${preset}`,
        detail:
          nextStatus.message ||
          (isElectron
            ? '全局快捷键已生效，可在任意窗口按下框选题目。'
            : '已保存快捷键偏好；在桌面端启动后将自动注册系统级热键。'),
      });
    } finally {
      setUpdatingSnipShortcut(false);
    }
  };

  const activeWebhookProvider =
    WEBHOOK_PROVIDERS.find((p) => p.id === webhookConfig.provider) ??
    WEBHOOK_PROVIDERS[0];
  const recentWebhookLogs = (webhookLogs || []).slice(0, 5);
  const webhookHasUrl = webhookConfig.webhookUrl.trim().length > 0;
  const webhookArmed = webhookConfig.enabled && webhookHasUrl;
  const guardianLabel = webhookConfig.guardianName.trim() || '哥哥';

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

  const handleToggleMinimizeToTray = (next: boolean) => {
    if (isSettingsLocked && !next && minimizeToTray) return;
    updateSettings({ minimizeToTray: next });
  };

  const handlePreviewEyeCare = () => {
    const previewMinutes = supervision.pomodoroMinutes || 25;
    if (typeof triggerEyeCareReminderFromStore === 'function') {
      triggerEyeCareReminderFromStore(previewMinutes, true);
    } else {
      setLocalEyeCarePreviewOpen(true);
    }
  };

  return (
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

      {/* Section 2.2: Win11 Anti-Distraction Guard 2.0 */}
      <section
        id="win11-guard-v2-settings"
        className="qh-card p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <ShieldCheck
              size={20}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                Win11 防分心守卫 2.0 · 托盘保活 / 白名单独占 / 护眼轻提醒
              </h2>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                面向长时间 28 考研自习的桌面常驻加固：防误关退守、未登记软件一键拦截与温和护眼节奏
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] shrink-0 whitespace-nowrap">
            Guard 2.0
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 1. Whitelist-Only Mode During Focus */}
          <div
            className={`rounded-[12px] border p-4 flex items-start justify-between gap-3 min-w-0 ${
              whitelistOnlyDuringFocus
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <LockKey
                size={18}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    专注期白名单独占模式
                  </span>
                  <span
                    className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                      whitelistOnlyDuringFocus
                        ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                        : 'bg-white text-[#52665E] border-[#DCE5DF]'
                    }`}
                  >
                    {whitelistOnlyDuringFocus ? '已开启' : '未启用'}
                  </span>
                  {isSettingsLocked && whitelistOnlyDuringFocus && (
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2] whitespace-nowrap">
                      已锁定
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[12px] text-[#52665E] leading-relaxed break-words">
                  开启后，专注期仅放行青禾学律、系统桌面/任务栏与白名单学习软件，其余未登记应用一律判定偏离；B站与浏览器中命中「网课标题白名单」关键词的窗口依然自动放行。
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              data-testid="guard-whitelist-only-toggle"
              aria-label="专注期白名单独占模式"
              checked={whitelistOnlyDuringFocus}
              disabled={isSettingsLocked && whitelistOnlyDuringFocus}
              onChange={(e) =>
                updateSettings({ whitelistOnlyDuringFocus: e.target.checked })
              }
              className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* 2. Minimize to System Tray Persistence */}
          <div
            className={`rounded-[12px] border p-4 flex items-start justify-between gap-3 min-w-0 ${
              minimizeToTray
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AppWindow
                size={18}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    关闭主窗口最小化至系统托盘保活
                  </span>
                  <span
                    className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                      minimizeToTray
                        ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                        : 'bg-white text-[#52665E] border-[#DCE5DF]'
                    }`}
                  >
                    {minimizeToTray ? '托盘常驻' : '直接退出'}
                  </span>
                  {isSettingsLocked && minimizeToTray && (
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2] whitespace-nowrap">
                      已锁定
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[12px] text-[#52665E] leading-relaxed break-words">
                  点击右上角关闭按钮时自动隐藏到 {isMac ? 'macOS 顶部菜单栏' : 'Win11 系统托盘'}，后台保活督学与番茄钟计时，防止误点关闭中断自习；右键托盘可随时恢复或退出。
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              data-testid="guard-minimize-tray-toggle"
              aria-label="关闭主窗口最小化至系统托盘保活"
              checked={minimizeToTray}
              disabled={isSettingsLocked && minimizeToTray}
              onChange={(e) => handleToggleMinimizeToTray(e.target.checked)}
              className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* 3. Gentle 20-20-20 Eye-Care & Hydration Reminder */}
          <div
            className={`rounded-[12px] border p-4 flex flex-col justify-between gap-3 min-w-0 ${
              eyeCareReminderEnabled
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <Drop
                  size={18}
                  weight="duotone"
                  className="text-[#1B7F5C] shrink-0 mt-0.5"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13.5px] font-semibold text-[#14241E]">
                      20-20-20 护眼与补水轻提醒
                    </span>
                    <span
                      className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                        eyeCareReminderEnabled
                          ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                          : 'bg-white text-[#52665E] border-[#DCE5DF]'
                      }`}
                    >
                      {eyeCareReminderEnabled ? '已启用' : '已关闭'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] text-[#52665E] leading-relaxed break-words">
                    番茄钟结束后右下角温和提示远眺 6 米 20 秒并补水，按 ESC 可立即收起；随堂考、刷题与锁屏期间绝不弹出打断。
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                data-testid="guard-eyecare-toggle"
                aria-label="番茄钟结束后 20-20-20 护眼与补水轻提醒"
                checked={eyeCareReminderEnabled}
                onChange={(e) =>
                  updateSettings({ eyeCareReminderEnabled: e.target.checked })
                }
                className="w-4 h-4 mt-1 accent-[#1B7F5C] rounded shrink-0"
              />
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="button"
                data-testid="guard-eyecare-preview-btn"
                onClick={handlePreviewEyeCare}
                className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#B9DEC9] bg-white px-3 py-1.5 text-[12px] font-medium text-[#15694B] transition hover:bg-[#E7F4EE] qh-focus-ring"
              >
                <Eye size={14} weight="duotone" />
                <span>预览护眼轻提醒</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {localEyeCarePreviewOpen && (
        <EyeCareReminderBanner
          open={localEyeCarePreviewOpen}
          onDismiss={() => setLocalEyeCarePreviewOpen(false)}
          completedMinutes={supervision.pomodoroMinutes || 25}
        />
      )}

      {/* Section 2.3: Global Screen-Snip Question Capture */}
      <section
        id="snip-capture-settings"
        data-testid="snip-capture-settings-card"
        className="qh-card p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Scissors
              size={20}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                全局随手框选截屏收题
              </h2>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                在阅读扫描版 PDF 讲义或网课页面时按下全局快捷键，框选题目后自动拉起错题入库窗并预填截图，一键归档或调用多模态 AI 解析
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="font-mono-num text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
              当前热键：{displaySnipShortcut}
            </span>
            <button
              type="button"
              data-testid="snip-capture-trigger-btn"
              disabled={state.focus.examLockActive}
              title={
                state.focus.examLockActive
                  ? '随堂考锁屏期间已禁用截屏收题'
                  : '立即触发框选截屏收题'
              }
              onClick={() => void triggerScreenSnipCapture('paper_mistake')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed qh-focus-ring"
            >
              <Scissors size={14} weight="bold" />
              <span>立即框选截屏收题</span>
            </button>
          </div>
        </div>

        <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-[#14241E]">
              快捷键预设（避免与微信/QQ 截图冲突可随时切换）
            </span>
            <span className="text-[11px] text-[#7C8F87]">
              {isElectron
                ? snipStatus?.registered
                  ? '桌面全局热键已注册'
                  : snipStatus?.message || '等待桌面热键注册'
                : '网页版请用系统截图 + Ctrl+V / ⌘+V 贴图'}
            </span>
          </div>

          <div
            className="flex flex-wrap items-center gap-2"
            role="radiogroup"
            aria-label="全局随手截屏快捷键预设"
          >
            {SNIP_SHORTCUT_PRESETS.map((preset) => {
              const selected =
                activeSnipShortcut.toLowerCase() === preset.value.toLowerCase() ||
                (preset.value === 'CmdOrCtrl+Shift+Alt+Q' &&
                  activeSnipShortcut.toLowerCase() === 'commandorcontrol+shift+alt+q');
              return (
                <button
                  key={preset.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={updatingSnipShortcut}
                  onClick={() => void handleSelectSnipShortcut(preset.value)}
                  className={`px-3 py-1.5 rounded-[9px] font-mono-num text-[12px] font-semibold border transition active:scale-[0.98] disabled:opacity-60 qh-focus-ring ${
                    selected
                      ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                      : 'bg-white text-[#52665E] border-[#DCE5DF] hover:border-[#B9DEC9] hover:text-[#14241E]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-start gap-2 rounded-[9px] border border-[#F2D6A2] bg-[#FEF6E7] px-3 py-2 text-[11.5px] leading-relaxed text-[#8C5514]">
            <LockKey size={14} weight="duotone" className="mt-0.5 shrink-0 text-[#B4690E]" />
            <span>
              <strong>Lv.3 锁屏安全约束：</strong>
              随堂考全屏锁屏期间自动禁用全局截屏收题（快捷键与触发按钮同步阻断），确保考评锁屏不可被旁路切出。
            </span>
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

          <div className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full">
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
                        {formatSettingsTimestamp(log.timestamp)}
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

          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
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
  );
};
