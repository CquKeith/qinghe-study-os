import { desktopBridge } from './desktopBridge';
import type {
  BreakageLog,
  StudyAppState,
  SupervisionLevel,
  WebhookConfig,
  WebhookDeliveryLog,
  WebhookEventType,
  WebhookProvider,
} from '../types';

export interface WebhookMessageMetrics {
  studentName: string;
  targetLabel: string;
  guardianName: string;
  daysUntilExam?: number;
  date?: string;
  focusMinutes?: number;
  targetMinutes?: number;
  tasksCompleted?: number;
  tasksPlanned?: number;
  vocabReviewedToday?: number;
  morningVocabTarget?: number;
  morningContractDone?: boolean;
  eveningContractDone?: boolean;
  disciplineScore: number;
  streakDays: number;
  distractionCount?: number;
  breakagesToday?: number;
  quizAvgScore?: number | null;
  memoryRescueCount?: number;
  lowestRetentionPct?: number;
  breakageReason?: string;
  penaltyPoints?: number;
  confirmationPhrase?: string;
}

export interface WebhookMessageDraft {
  eventType: WebhookEventType;
  title: string;
  subtitle?: string;
  lines: string[];
  summary: string;
  metrics: WebhookMessageMetrics;
  timestamp: string;
}

const PROVIDER_LABELS: Record<WebhookProvider, string> = {
  feishu: '飞书机器人',
  wecom: '企业微信',
  dingtalk: '钉钉机器人',
  custom: '自定义 Webhook',
};

const SUPERVISION_LABELS: Record<SupervisionLevel, string> = {
  gentle: 'Lv.1 温和提醒',
  focus: 'Lv.2 专注拦截',
  exam_lock: 'Lv.3 随堂考解锁',
};

function makeWebhookLogId(): string {
  return `wh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function formatReadableTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function getGuardianName(config: WebhookConfig): string {
  return config.guardianName?.trim() || '哥哥';
}

function getTargetLabel(state: StudyAppState): string {
  const { examCohort, targetUniversity, targetMajor } = state.studentProfile;
  return `${examCohort || '28 考研'} · ${targetUniversity || '南京大学'}${targetMajor || '生物学'}`;
}

/**
 * Formats a provider-neutral message draft into the native JSON payload
 * expected by Feishu, WeCom, DingTalk, or a Custom Webhook endpoint.
 */
export function formatWebhookProviderBody(
  provider: WebhookProvider,
  draft: WebhookMessageDraft
): unknown {
  const formattedTime = formatReadableTimestamp(draft.timestamp);

  if (provider === 'feishu') {
    const contentBlocks: Array<Array<{ tag: 'text'; text: string }>> = [];
    if (draft.subtitle) {
      contentBlocks.push([{ tag: 'text', text: draft.subtitle }]);
    }
    for (const line of draft.lines) {
      contentBlocks.push([{ tag: 'text', text: line }]);
    }
    contentBlocks.push([
      {
        tag: 'text',
        text: `发送时间：${formattedTime} · 青禾学律 QingHe StudyOS`,
      },
    ]);

    return {
      msg_type: 'post',
      content: {
        post: {
          zh_cn: {
            title: draft.title,
            content: contentBlocks,
          },
        },
      },
    };
  }

  if (provider === 'wecom') {
    const mdLines = [
      `### ${draft.title}`,
      ...(draft.subtitle ? [`> ${draft.subtitle}`] : []),
      '',
      ...draft.lines.map((line) => `- ${line}`),
      '',
      `<font color="comment">青禾学律 QingHe StudyOS · ${formattedTime}</font>`,
    ];
    return {
      msgtype: 'markdown',
      markdown: {
        content: mdLines.join('\n'),
      },
    };
  }

  if (provider === 'dingtalk') {
    const mdLines = [
      `### ${draft.title}`,
      ...(draft.subtitle ? [`> ${draft.subtitle}`, ''] : ['']),
      ...draft.lines.map((line) => `- ${line}`),
      '',
      `> 青禾学律 QingHe StudyOS · ${formattedTime}`,
    ];
    return {
      msgtype: 'markdown',
      markdown: {
        title: draft.title,
        text: mdLines.join('\n'),
      },
    };
  }

  // 'custom' structured JSON webhook
  const plainText = [
    draft.title,
    ...(draft.subtitle ? [draft.subtitle] : []),
    ...draft.lines,
  ].join('\n');

  return {
    app: 'QingHe StudyOS',
    eventType: draft.eventType,
    title: draft.title,
    text: plainText,
    metrics: draft.metrics,
    timestamp: draft.timestamp,
  };
}

/**
 * Builds a clean connectivity test report payload for the guardian webhook.
 */
export function buildTestWebhookPayload(
  state: StudyAppState,
  opts?: {
    daysUntilExam?: number;
    memoryRescueCount?: number;
    lowestRetentionPct?: number;
  }
): WebhookMessageDraft {
  const nowIso = new Date().toISOString();
  const guardian = getGuardianName(state.webhookConfig);
  const targetLabel = getTargetLabel(state);
  const studentName = state.studentProfile.name || '林青禾';
  const days = opts?.daysUntilExam;
  const supervisionLabel =
    SUPERVISION_LABELS[state.supervision.level] || 'Lv.3 随堂考解锁';

  const activeAlerts: string[] = [];
  if (state.webhookConfig.notifyOnBreakage) activeAlerts.push('紧急破戒实时告警');
  if (state.webhookConfig.notifyDailyReport) {
    activeAlerts.push(`每晚 ${state.webhookConfig.dailyReportTime} 自动战报`);
  }
  if (state.webhookConfig.notifyIdleReminder) {
    activeAlerts.push(`晚间 ${state.webhookConfig.idleReminderTime} 未打卡催学`);
  }

  const lines: string[] = [
    `备考目标：${targetLabel}${typeof days === 'number' ? `（倒计时 ${days} 天）` : ''}`,
    `当前督学强度：${supervisionLabel} · 自律分 ${state.studentProfile.disciplineScore}/100 · 连续打卡 ${state.studentProfile.streakDays} 天`,
    `推送通道：${PROVIDER_LABELS[state.webhookConfig.provider]}`,
    `已启用规则：${activeAlerts.length > 0 ? activeAlerts.join(' / ') : '暂未勾选自动触发规则'}`,
  ];

  if (typeof opts?.memoryRescueCount === 'number' && opts.memoryRescueCount > 0) {
    lines.push(
      `FSRS 记忆巡检：当前有 ${opts.memoryRescueCount} 项临界遗忘内容（最低保持率 ${opts.lowestRetentionPct ?? 65}%）`
    );
  }

  return {
    eventType: 'test',
    title: `【青禾学律 · 远程督学连通测试】${studentName}`,
    subtitle: `致监护人「${guardian}」：远程督学 Webhook 链路测试成功，后续破戒告警与每日战报将直达本群。`,
    lines,
    summary: `测试战报已推送至「${guardian}」（${PROVIDER_LABELS[state.webhookConfig.provider]}）`,
    metrics: {
      studentName,
      targetLabel,
      guardianName: guardian,
      daysUntilExam: days,
      disciplineScore: state.studentProfile.disciplineScore,
      streakDays: state.studentProfile.streakDays,
      memoryRescueCount: opts?.memoryRescueCount,
      lowestRetentionPct: opts?.lowestRetentionPct,
    },
    timestamp: nowIso,
  };
}

/**
 * Builds the end-of-day study battle report payload for the guardian webhook.
 */
export function buildDailyStudyReportPayload(
  state: StudyAppState,
  opts: {
    todayKey: string;
    daysUntilExam: number;
    morningContractDone: boolean;
    eveningContractDone: boolean;
    memoryRescueCount: number;
    lowestRetentionPct: number;
  }
): WebhookMessageDraft {
  const nowIso = new Date().toISOString();
  const guardian = getGuardianName(state.webhookConfig);
  const targetLabel = getTargetLabel(state);
  const studentName = state.studentProfile.name || '林青禾';
  const todayTasks = state.tasks.filter(
    (t) => t.date === opts.todayKey && t.status !== 'skipped'
  );
  const tasksCompleted = todayTasks.filter((t) => t.status === 'completed').length;
  const tasksPlanned = todayTasks.length;

  const todayStat = state.dailyStats.find((d) => d.date === opts.todayKey);
  const todayHeat = state.heatmapHistory[opts.todayKey];
  const focusMinutes = Math.max(
    todayStat?.focusMinutes ?? 0,
    todayHeat?.focusMinutes ?? 0
  );
  const targetMinutes = state.supervision.dailyBudgetMinutes || 240;
  const focusPct = Math.min(999, Math.round((focusMinutes / Math.max(1, targetMinutes)) * 100));

  const todayBreakages = Math.max(
    todayHeat?.breakages ?? 0,
    state.breakageLogs.filter((b) => b.timestamp.slice(0, 10) === opts.todayKey).length
  );
  const todayDistractions = Math.max(
    todayStat?.distractionCount ?? 0,
    state.distractionLogs.filter((d) => d.timestamp.slice(0, 10) === opts.todayKey).length
  );
  const quizAvgScore = todayStat?.quizAvgScore ?? null;
  const morningTarget = state.dailyContract.morningVocabTarget || 15;

  const lines: string[] = [
    `今日专注：${focusMinutes} / ${targetMinutes} 分钟（达成率 ${focusPct}%）`,
    `今日任务：已完成 ${tasksCompleted} / ${tasksPlanned} 项`,
    `早读背词契约：${opts.morningContractDone ? '已达标' : '未完成'}（${state.vocabReviewedToday} / ${morningTarget} 词）`,
    `晚间复盘随堂考：${opts.eveningContractDone ? '已打卡' : '待完成'}${quizAvgScore !== null ? ` · 今日测评均分 ${quizAvgScore} 分` : ''}`,
    `自律档案：自律分 ${state.studentProfile.disciplineScore}/100 · 连胜 ${state.studentProfile.streakDays} 天 · 分心拦截 ${todayDistractions} 次 · 破戒 ${todayBreakages} 次`,
    opts.memoryRescueCount > 0
      ? `FSRS 遗忘临界：尚有 ${opts.memoryRescueCount} 项低于 ${state.dailyContract.memoryRescueThreshold}%（最低 ${opts.lowestRetentionPct}%），建议明日优先抢救`
      : `FSRS 遗忘临界：全部已学内容保持率均 ≥ ${state.dailyContract.memoryRescueThreshold}%，记忆曲线健康`,
  ];

  return {
    eventType: 'daily_report',
    title: `【青禾学律 · 今日考研战报】${studentName} (${opts.todayKey})`,
    subtitle: `致监护人「${guardian}」｜${targetLabel} · 倒计时 ${opts.daysUntilExam} 天`,
    lines,
    summary: `今日战报：专注 ${focusMinutes}m · 任务 ${tasksCompleted}/${tasksPlanned} · 自律分 ${state.studentProfile.disciplineScore}`,
    metrics: {
      studentName,
      targetLabel,
      guardianName: guardian,
      daysUntilExam: opts.daysUntilExam,
      date: opts.todayKey,
      focusMinutes,
      targetMinutes,
      tasksCompleted,
      tasksPlanned,
      vocabReviewedToday: state.vocabReviewedToday,
      morningVocabTarget: morningTarget,
      morningContractDone: opts.morningContractDone,
      eveningContractDone: opts.eveningContractDone,
      disciplineScore: state.studentProfile.disciplineScore,
      streakDays: state.studentProfile.streakDays,
      distractionCount: todayDistractions,
      breakagesToday: todayBreakages,
      quizAvgScore,
      memoryRescueCount: opts.memoryRescueCount,
      lowestRetentionPct: opts.lowestRetentionPct,
    },
    timestamp: nowIso,
  };
}

/**
 * Builds an urgent real-time alert when the student triggers Emergency Escape Lock.
 */
export function buildBreakageAlertPayload(
  state: StudyAppState,
  breakage: BreakageLog,
  opts?: {
    daysUntilExam?: number;
    todayBreakages?: number;
  }
): WebhookMessageDraft {
  const guardian = getGuardianName(state.webhookConfig);
  const targetLabel = getTargetLabel(state);
  const studentName = state.studentProfile.name || '林青禾';
  const todayBreakages = opts?.todayBreakages ?? 1;

  const lines: string[] = [
    `触发时间：${formatReadableTimestamp(breakage.timestamp)}`,
    `破戒事由：${breakage.reason}`,
    ...(breakage.confirmationPhrase
      ? [`逃生口令 / 途径：${breakage.confirmationPhrase}`]
      : []),
    `惩罚记录：自律分 -${breakage.penaltyPoints}（当前剩余 ${state.studentProfile.disciplineScore}/100）`,
    `今日累计破戒：第 ${todayBreakages} 次${typeof opts?.daysUntilExam === 'number' ? ` · 距考试仅剩 ${opts.daysUntilExam} 天` : ''}`,
    `督学建议：请提醒 ${studentName} 处理完紧急事务后，立即返回青禾学律完成 3 题随堂补测。`,
  ];

  return {
    eventType: 'breakage_alert',
    title: `【青禾学律 · 破戒逃生实时告警】${studentName}`,
    subtitle: `监护人「${guardian}」请注意：检测到跳过 Lv.3 随堂考锁屏强制解锁（${targetLabel}）`,
    lines,
    summary: `破戒实时告警已发往「${guardian}」（自律分 -${breakage.penaltyPoints}）`,
    metrics: {
      studentName,
      targetLabel,
      guardianName: guardian,
      daysUntilExam: opts?.daysUntilExam,
      disciplineScore: state.studentProfile.disciplineScore,
      streakDays: state.studentProfile.streakDays,
      breakagesToday: todayBreakages,
      breakageReason: breakage.reason,
      penaltyPoints: breakage.penaltyPoints,
      confirmationPhrase: breakage.confirmationPhrase,
    },
    timestamp: breakage.timestamp || new Date().toISOString(),
  };
}

/**
 * Builds an evening idle reminder when the student hasn't checked in yet.
 */
export function buildIdleReminderPayload(
  state: StudyAppState,
  opts: {
    todayKey: string;
    daysUntilExam: number;
    morningContractDone: boolean;
    eveningContractDone: boolean;
  }
): WebhookMessageDraft {
  const nowIso = new Date().toISOString();
  const guardian = getGuardianName(state.webhookConfig);
  const targetLabel = getTargetLabel(state);
  const studentName = state.studentProfile.name || '林青禾';

  const todayTasks = state.tasks.filter(
    (t) => t.date === opts.todayKey && t.status !== 'skipped'
  );
  const tasksCompleted = todayTasks.filter((t) => t.status === 'completed').length;
  const tasksPlanned = todayTasks.length;
  const todayStat = state.dailyStats.find((d) => d.date === opts.todayKey);
  const todayHeat = state.heatmapHistory[opts.todayKey];
  const focusMinutes = Math.max(
    todayStat?.focusMinutes ?? 0,
    todayHeat?.focusMinutes ?? 0
  );
  const targetMinutes = state.supervision.dailyBudgetMinutes || 240;
  const morningTarget = state.dailyContract.morningVocabTarget || 15;

  const lines: string[] = [
    `当前日期：${opts.todayKey}（距考试倒计时 ${opts.daysUntilExam} 天）`,
    `今日专注进度：${focusMinutes} / ${targetMinutes} 分钟`,
    `今日计划任务：${tasksCompleted} / ${tasksPlanned} 项已完成`,
    `早读背词契约：${opts.morningContractDone ? '已完成' : `未完成（${state.vocabReviewedToday}/${morningTarget} 词）`}`,
    `晚间复盘随堂考：${opts.eveningContractDone ? '已完成' : '尚未打卡'}`,
    `督学提醒：请督促 ${studentName} 至少完成今日早读背词或 1 轮晚间随堂复盘，保住 ${state.studentProfile.streakDays} 天连胜记录。`,
  ];

  return {
    eventType: 'idle_reminder',
    title: `【青禾学律 · 晚间未打卡催学提醒】${studentName}`,
    subtitle: `监护人「${guardian}」：今日 ${opts.todayKey} 学习契约尚未完成（${targetLabel}）`,
    lines,
    summary: `晚间催学提醒已推送至「${guardian}」（今日专注 ${focusMinutes}m）`,
    metrics: {
      studentName,
      targetLabel,
      guardianName: guardian,
      daysUntilExam: opts.daysUntilExam,
      date: opts.todayKey,
      focusMinutes,
      targetMinutes,
      tasksCompleted,
      tasksPlanned,
      vocabReviewedToday: state.vocabReviewedToday,
      morningVocabTarget: morningTarget,
      morningContractDone: opts.morningContractDone,
      eveningContractDone: opts.eveningContractDone,
      disciplineScore: state.studentProfile.disciplineScore,
      streakDays: state.studentProfile.streakDays,
    },
    timestamp: nowIso,
  };
}

/**
 * Delivers a formatted webhook draft through `desktopBridge.sendWebhookRequest`
 * and returns a persisted `WebhookDeliveryLog` record.
 */
export async function deliverWebhook(
  config: WebhookConfig,
  eventType: WebhookEventType,
  draft: WebhookMessageDraft
): Promise<WebhookDeliveryLog> {
  const timestamp = new Date().toISOString();
  const trimmedUrl = (config.webhookUrl || '').trim();

  if (!trimmedUrl) {
    return {
      id: makeWebhookLogId(),
      timestamp,
      eventType,
      provider: config.provider,
      ok: false,
      summary: draft.summary,
      errorMessage: '未配置 Webhook 地址，请先填写飞书 / 企业微信 / 钉钉机器人链接。',
    };
  }

  if (!/^https?:\/\//i.test(trimmedUrl)) {
    return {
      id: makeWebhookLogId(),
      timestamp,
      eventType,
      provider: config.provider,
      ok: false,
      summary: draft.summary,
      errorMessage: 'Webhook 地址格式无效，必须以 https:// 或 http:// 开头。',
    };
  }

  const body = formatWebhookProviderBody(config.provider, draft);

  try {
    const res = await desktopBridge.sendWebhookRequest(trimmedUrl, body, {
      'Content-Type': 'application/json',
    });
    return {
      id: makeWebhookLogId(),
      timestamp,
      eventType,
      provider: config.provider,
      ok: Boolean(res.ok),
      status: res.status,
      summary: draft.summary,
      errorMessage: res.ok ? undefined : res.message || 'Webhook 投递失败',
    };
  } catch (err) {
    return {
      id: makeWebhookLogId(),
      timestamp,
      eventType,
      provider: config.provider,
      ok: false,
      summary: draft.summary,
      errorMessage:
        err instanceof Error ? err.message : `Webhook 请求异常：${String(err)}`,
    };
  }
}
