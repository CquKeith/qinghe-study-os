import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { createInitialFocusState } from '../../data/seedData';
import {
  fetchAvailableModels,
  generateVariantQuestions,
  probeWorkingGeminiModel,
  runLiveAiDiagnostic,
  testAiConnection,
} from '../../services/aiAgent';
import { ambientAudioEngine } from '../../services/ambientAudio';
import { pullStateFromCloud, pushStateToCloud } from '../../services/cloudSync';
import { desktopBridge } from '../../services/desktopBridge';
import { assembleExamLockQuiz } from '../../services/fsrs';
import { daysBetween, formatDateKey, getVocabReviewedForDate } from '../../services/planner';
import { exportStateToJson, parseImportedStateJson } from '../../services/storage';
import {
  buildBreakageAlertPayload,
  buildDailyStudyReportPayload,
  buildIdleReminderPayload,
  buildTestWebhookPayload,
  deliverWebhook,
} from '../../services/webhookNotifier';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type ActiveRoute,
  type AiConfig,
  type AiConnectionTestResult,
  type AiDiagnosticResult,
  type AiRuntimeAttribution,
  type BreakageLog,
  type BrowserBridgeStatus,
  type BrowserNoteCapturePayload,
  type CloudSyncConfig,
  type DailyContractConfig,
  type DiscoveredModelOption,
  type DistractionLog,
  type GeminiAutoProbeResult,
  type GeminiProbeStepResult,
  type MonitorEventPayload,
  type Question,
  type QuizSession,
  type StudyAppState,
  type SupervisionConfig,
  type SystemPowerEventType,
  type WebhookConfig,
  type WebhookDeliveryLog,
} from '../../types';
import {
  DEFAULT_BROWSER_BRIDGE_STATUS,
  SUPERVISION_RANK,
  applyAiAttributionToConfig,
  computeMemoryRescueSummary,
  formatVideoTimestamp,
  isWhitelistedVideoLecture,
  makeId,
  mergeAiConfigWithHonestStatus,
  patchHeatmapDay,
  updateStreakOnActivity,
  upsertDailyStat,
  type ExamSubTab,
  type PushToastFn,
  type SetStudyStateFn,
} from './storeHelpers';

export interface EyeCareReminderGuardInput {
  enabled: boolean;
  hasActiveQuiz: boolean;
  hasExamLock: boolean;
  forcePreview?: boolean;
}

/**
 * Pure safety policy for 20-20-20 Eye-Care reminder banner:
 * Strictly returns false whenever an active quiz or exam lock is in progress
 * (unless explicit Settings preview mode is requested).
 */
export function shouldShowEyeCareReminder({
  enabled,
  hasActiveQuiz,
  hasExamLock,
  forcePreview = false,
}: EyeCareReminderGuardInput): boolean {
  if (hasActiveQuiz || hasExamLock) {
    return Boolean(forcePreview);
  }
  if (forcePreview) {
    return true;
  }
  return Boolean(enabled);
}

export interface SupervisionSyncSliceDeps {
  state: StudyAppState;
  stateRef: React.MutableRefObject<StudyAppState>;
  platformRef: React.MutableRefObject<string>;
  setState: SetStudyStateFn;
  isHydrated: boolean;
  pushToast: PushToastFn;
  setActiveRoute: (route: ActiveRoute) => void;
  setExamSubTab: (tab: ExamSubTab) => void;
  clearMockState: () => void;
  prepareQuizLaunch: (title: string) => boolean;
}

export function useSupervisionSyncSlice({
  state,
  stateRef,
  platformRef,
  setState,
  isHydrated,
  pushToast,
  setActiveRoute,
  setExamSubTab,
  clearMockState,
  prepareQuizLaunch,
}: SupervisionSyncSliceDeps) {
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [isSimulatingDistraction, setIsSimulatingDistraction] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [isProbingModels, setIsProbingModels] = useState(false);
  const [isRunningDiagnostic, setIsRunningDiagnostic] = useState(false);
  const [isSendingWebhook, setIsSendingWebhook] = useState(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [systemIdleSeconds, setSystemIdleSeconds] = useState(0);
  const [isIdlePaused, setIsIdlePaused] = useState(false);
  const [eyeCareReminderOpen, setEyeCareReminderOpen] = useState(false);
  const [eyeCareCompletedMinutes, setEyeCareCompletedMinutes] = useState(0);
  const [lastDiagnosticResult, setLastDiagnosticResult] =
    useState<AiDiagnosticResult | null>(null);
  const [browserBridgeStatus, setBrowserBridgeStatus] =
    useState<BrowserBridgeStatus>(DEFAULT_BROWSER_BRIDGE_STATUS);

  const dismissEyeCareReminder = useCallback(() => {
    setEyeCareReminderOpen(false);
  }, []);

  const triggerEyeCareReminder = useCallback(
    (minutes?: number, forcePreview = false): boolean => {
      const current = stateRef.current;
      const enabled = current.supervision.eyeCareReminderEnabled !== false;
      const hasActiveQuiz = Boolean(current.activeQuiz);
      const hasExamLock = Boolean(
        current.examLockQuiz || current.focus.examLockActive
      );

      if (
        !shouldShowEyeCareReminder({
          enabled,
          hasActiveQuiz,
          hasExamLock,
          forcePreview,
        })
      ) {
        return false;
      }

      const resolvedMinutes =
        typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0
          ? Math.round(minutes)
          : Math.max(
              1,
              current.supervision.pomodoroMinutes ||
                current.focus.targetMinutes ||
                25
            );

      setEyeCareCompletedMinutes(resolvedMinutes);
      setEyeCareReminderOpen(true);
      return true;
    },
    []
  );

  const lastDailyQuizDateRef = useRef<string | null>(null);
  const lastEveningNotifiedDateRef = useRef<string | null>(null);
  const lastDailyReportDateRef = useRef<string | null>(null);
  const lastIdleReminderDateRef = useRef<string | null>(null);
  const lastMemoryRescueNotifiedMsRef = useRef<number>(0);
  const didSyncInitialTrayRef = useRef<boolean>(false);
  const simTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simAppRef = useRef<{ appName: string; windowTitle: string }>({
    appName: 'Steam / Bilibili',
    windowTitle: 'Steam / 哔哩哔哩 (bilibili.com) - 游戏推荐视频 [Win11 摸鱼演练]',
  });

  const clearIdleAndDiagState = useCallback(() => {
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setLastDiagnosticResult(null);
  }, []);

  const triggerExamLock = useCallback(
    (reason?: string, appName?: string, windowTitle?: string) => {
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      setIsSimulatingDistraction(false);

      const current = stateRef.current;
      const resolvedReason =
        reason ||
        (appName
          ? `检测到持续摸鱼（超出 ${current.supervision.distractionGraceSeconds} 秒严管宽限），已触发 28 考研全屏随堂考锁屏`
          : '主动触发 / 每日定时复盘锁屏：完成随堂检验达标后即可解锁桌面');

      const questionCount = current.focus.examLockQuestionCount || 3;
      const lockSession = assembleExamLockQuiz(
        current.nodes,
        current.questions,
        current.mistakes,
        current.supervision.passThreshold,
        resolvedReason,
        questionCount
      );
      const triggeredAt = new Date().toISOString();

      const logEntry: DistractionLog = {
        id: makeId('dist'),
        timestamp: triggeredAt,
        appName: appName || current.focus.lastActiveWindow?.appName || '随堂考督学触发',
        windowTitle:
          windowTitle ||
          current.focus.lastActiveWindow?.windowTitle ||
          resolvedReason,
        durationSeconds: Math.max(
          current.focus.distractionStreakSeconds,
          current.supervision.distractionGraceSeconds
        ),
        severity: 'exam_lock',
        actionTaken: `已触发 Lv.3 全屏随堂考锁屏（需 ≥ ${current.supervision.passThreshold}% 解锁）`,
        resolved: false,
      };

      setState((prev) => ({
        ...prev,
        examLockQuiz: lockSession,
        distractionLogs: [logEntry, ...prev.distractionLogs].slice(0, 50),
        focus: {
          ...prev.focus,
          isPaused: true,
          isDistracted: true,
          examLockActive: true,
          examLockReason: resolvedReason,
          examLockAppName: appName || null,
          examLockWindowTitle: windowTitle || null,
          examLockTriggeredAt: triggeredAt,
        },
      }));

      void desktopBridge.enterExamLock({
        reason: resolvedReason,
        appName,
        windowTitle,
        questionCount,
        passThreshold: current.supervision.passThreshold,
        triggeredAt,
      });
    },
    []
  );

  const handleDistractionThresholdReached = useCallback(
    (appName: string, windowTitle: string, durationSeconds: number, pid?: number) => {
      const current = stateRef.current;
      const level = current.supervision.level;

      if (level === 'exam_lock') {
        triggerExamLock(
          `检测到持续摸鱼（超出 ${current.supervision.distractionGraceSeconds} 秒严管宽限），已触发全屏随堂考锁屏`,
          appName,
          windowTitle
        );
        return;
      }

      if (level === 'focus') {
        const logEntry: DistractionLog = {
          id: makeId('dist'),
          timestamp: new Date().toISOString(),
          appName,
          windowTitle,
          durationSeconds,
          severity: 'intervened',
          actionTaken: `Lv.2 专注拦截：自动最小化/阻断 ${appName}、拉回青禾学律并扣除 3 点自律分`,
          resolved: true,
        };

        setState((prev) => ({
          ...prev,
          studentProfile: {
            ...prev.studentProfile,
            disciplineScore: Math.max(0, prev.studentProfile.disciplineScore - 3),
          },
          distractionLogs: [logEntry, ...prev.distractionLogs].slice(0, 50),
          focus: {
            ...prev.focus,
            isDistracted: false,
            distractionStreakSeconds: 0,
            lastActiveWindow: {
              appName: 'QingHe StudyOS',
              windowTitle: '已由 Lv.2 专注拦截拉回 28 考研学习界面',
              timestamp: Date.now(),
              classification: 'whitelist',
              matchedRule: 'QingHe StudyOS',
            },
          },
        }));

        if (current.supervision.enableAutoMinimize) {
          void desktopBridge.enforceFocusAction({
            type: 'minimize_app',
            appName,
            pid,
          });
        }
        void desktopBridge.enforceFocusAction({
          type: 'bring_to_front',
          title: '青禾学律 · Lv.2 专注拦截',
          body: `检测到 ${appName} 分心超限，已自动拦截并拉回 28 考研任务（自律分 -3）。`,
        });
        pushToast({
          kind: 'danger',
          title: 'Lv.2 专注拦截已执行',
          detail: `已尝试拦截 ${appName} 并拉回学习界面，自律分 -3。`,
        });
        return;
      }

      // Lv.1 gentle warning
      const logEntry: DistractionLog = {
        id: makeId('dist'),
        timestamp: new Date().toISOString(),
        appName,
        windowTitle,
        durationSeconds,
        severity: 'warning',
        actionTaken: 'Lv.1 温和提醒：弹出 28 考研督学提醒劝回学习',
        resolved: true,
      };
      setState((prev) => ({
        ...prev,
        distractionLogs: [logEntry, ...prev.distractionLogs].slice(0, 50),
        focus: {
          ...prev.focus,
          isDistracted: false,
          distractionStreakSeconds: 0,
        },
      }));
      void desktopBridge.enforceFocusAction({
        type: 'notify',
        title: '青禾学律 · 28 考研温和提醒',
        body: `你已在 ${appName} 停留超过宽限，距离南京大学生物学初试越来越近，快回到数学二/英语一任务！`,
      });
      pushToast({
        kind: 'warning',
        title: 'Lv.1 温和督学提醒',
        detail: `检测到在 ${appName} 停留过久，建议立即切回当前考研学习任务。`,
      });
    },
    [pushToast, triggerExamLock]
  );

  const unlockExamLock = useCallback(async () => {
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setState((prev) => {
      const updatedLogs = prev.distractionLogs.map((log, idx) =>
        idx === 0 && log.severity === 'exam_lock' && !log.resolved
          ? {
              ...log,
              resolved: true,
              actionTaken: `${log.actionTaken} · 已达标解锁`,
            }
          : log
      );
      return {
        ...prev,
        examLockQuiz: null,
        distractionLogs: updatedLogs,
        studentProfile: {
          ...prev.studentProfile,
          disciplineScore: Math.min(100, prev.studentProfile.disciplineScore + 1),
        },
        focus: {
          ...prev.focus,
          examLockActive: false,
          examLockReason: null,
          examLockAppName: null,
          examLockWindowTitle: null,
          examLockTriggeredAt: null,
          isDistracted: false,
          distractionStreakSeconds: 0,
          isPaused: false,
          lastActiveWindow: {
            appName: 'QingHe StudyOS',
            windowTitle: '随堂考已通关 · 恢复 28 考研专注',
            timestamp: Date.now(),
            classification: 'whitelist',
            matchedRule: 'QingHe StudyOS',
          },
        },
      };
    });

    await desktopBridge.exitExamLock();
    pushToast({
      kind: 'success',
      title: '随堂考达标，桌面已解锁',
      detail: '考研知识点已即时巩固，自律分 +1，继续保持节奏！',
    });
  }, [pushToast]);

  const emergencyEscapeLock = useCallback(
    async (
      reason = '用户触发高摩擦紧急逃生解锁（记入破戒档案）',
      confirmationPhrase?: string
    ) => {
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      setIsSimulatingDistraction(false);

      const penaltyPoints = 15;
      const nowIso = new Date().toISOString();
      const breakageEntry: BreakageLog = {
        id: makeId('break'),
        timestamp: nowIso,
        reason,
        penaltyPoints,
        confirmationPhrase,
      };
      const logEntry: DistractionLog = {
        id: makeId('escape'),
        timestamp: nowIso,
        appName: '破戒紧急逃生通道',
        windowTitle: confirmationPhrase
          ? `${reason}（确认口令：${confirmationPhrase}）`
          : reason,
        durationSeconds: 0,
        severity: 'warning',
        actionTaken: `已记入破戒档案并扣除 ${penaltyPoints} 点自律分`,
        resolved: true,
      };

      const tKey = formatDateKey();
      const preEscape = stateRef.current;
      const nextDisciplineScore = Math.max(
        0,
        preEscape.studentProfile.disciplineScore - penaltyPoints
      );
      const nextHeatmapForAlert = patchHeatmapDay(preEscape.heatmapHistory, tKey, {
        breakages: 1,
      });

      setState((prev) => ({
        ...prev,
        examLockQuiz: null,
        studentProfile: {
          ...prev.studentProfile,
          disciplineScore: Math.max(0, prev.studentProfile.disciplineScore - penaltyPoints),
        },
        breakageLogs: [breakageEntry, ...prev.breakageLogs].slice(0, 50),
        distractionLogs: [logEntry, ...prev.distractionLogs].slice(0, 50),
        heatmapHistory: patchHeatmapDay(prev.heatmapHistory, tKey, { breakages: 1 }),
        focus: {
          ...prev.focus,
          examLockActive: false,
          examLockReason: null,
          examLockAppName: null,
          examLockWindowTitle: null,
          examLockTriggeredAt: null,
          isDistracted: false,
          distractionStreakSeconds: 0,
          emergencyEscapeUnlockedAt: nowIso,
        },
      }));

      await desktopBridge.exitExamLock();
      pushToast({
        kind: 'danger',
        title: `已通过破戒应急通道解锁（自律分 -${penaltyPoints}）`,
        detail: '本次破戒已永久记入督学日志，处理完紧急事务后请立即补测！',
      });

      // v2.3.0 Real-time Guardian Webhook breakage alert
      const wh = preEscape.webhookConfig;
      if (wh.enabled && wh.notifyOnBreakage && wh.webhookUrl.trim()) {
        const snapshotAfterBreakage: StudyAppState = {
          ...preEscape,
          studentProfile: {
            ...preEscape.studentProfile,
            disciplineScore: nextDisciplineScore,
          },
          breakageLogs: [breakageEntry, ...preEscape.breakageLogs].slice(0, 50),
          heatmapHistory: nextHeatmapForAlert,
        };
        const daysLeft = Math.max(
          0,
          daysBetween(
            tKey,
            snapshotAfterBreakage.studentProfile.examTargetDate || '2027-12-18'
          )
        );
        const todayBreakagesCount = Math.max(
          nextHeatmapForAlert[tKey]?.breakages ?? 1,
          snapshotAfterBreakage.breakageLogs.filter(
            (b) => b.timestamp.slice(0, 10) === tKey
          ).length
        );
        const draft = buildBreakageAlertPayload(
          snapshotAfterBreakage,
          breakageEntry,
          {
            daysUntilExam: daysLeft,
            todayBreakages: todayBreakagesCount,
          }
        );
        void deliverWebhook(wh, 'breakage_alert', draft).then((deliveryLog) => {
          setState((prev) => ({
            ...prev,
            webhookLogs: [deliveryLog, ...prev.webhookLogs].slice(0, 50),
          }));
          if (deliveryLog.ok) {
            pushToast({
              kind: 'warning',
              title: `已向监护人「${wh.guardianName || '哥哥'}」发送破戒实时告警`,
              detail: deliveryLog.summary,
            });
          } else {
            pushToast({
              kind: 'warning',
              title: '破戒 Webhook 告警发送失败',
              detail: deliveryLog.errorMessage || '请前往设置页检查 Webhook 链接与网络状态。',
            });
          }
        });
      }
    },
    [pushToast]
  );

  // Subscribe to Electron / desktopBridge IPC monitor, trigger lock & emergency escape events
  useEffect(() => {
    const unsubMonitor = desktopBridge.onMonitorEvent((event: MonitorEventPayload) => {
      if (isSimulatingDistraction) return;

      if (event.type === 'tick' || event.type === 'focus_restored') {
        setState((prev) => ({
          ...prev,
          focus: {
            ...prev.focus,
            lastActiveWindow: event.window,
            isDistracted: event.window.classification === 'blacklist',
            distractionStreakSeconds:
              event.type === 'focus_restored' ? 0 : event.distractionSeconds,
          },
        }));
      } else if (event.type === 'distraction_warning') {
        setState((prev) => ({
          ...prev,
          focus: {
            ...prev.focus,
            lastActiveWindow: event.window,
            isDistracted: true,
            distractionStreakSeconds: event.distractionSeconds,
          },
        }));
      } else if (event.type === 'distraction_limit_reached') {
        if (!stateRef.current.focus.examLockActive) {
          handleDistractionThresholdReached(
            event.window.appName,
            event.window.windowTitle,
            event.distractionSeconds,
            event.window.pid
          );
        }
      }
    });

    const unsubTriggerLock = desktopBridge.onTriggerExamLock((payload) => {
      if (!stateRef.current.focus.examLockActive) {
        triggerExamLock(payload.reason, payload.appName, payload.windowTitle);
      }
    });

    const unsubEscape = desktopBridge.onEmergencyEscape(() => {
      if (stateRef.current.focus.examLockActive) {
        const shortcut =
          platformRef.current === 'darwin'
            ? '⌘+Shift+Option+E'
            : 'Ctrl+Shift+Alt+E';
        void emergencyEscapeLock(
          `通过全局紧急快捷键 ${shortcut} 触发破戒逃生解锁`,
          'SHORTCUT-ESCAPE'
        );
      }
    });

    return () => {
      unsubMonitor();
      unsubTriggerLock();
      unsubEscape();
    };
  }, [
    emergencyEscapeLock,
    handleDistractionThresholdReached,
    isSimulatingDistraction,
    triggerExamLock,
  ]);

  // Daily auto-quiz schedule check (fires once per day at configured time when monitoring is active)
  useEffect(() => {
    if (!isHydrated || !state.supervision.enableDailyAutoQuiz) return;
    const checkDailyQuiz = () => {
      const current = stateRef.current;
      if (
        !current.supervision.enableDailyAutoQuiz ||
        !current.onboardingCompleted ||
        current.focus.examLockActive ||
        current.activeQuiz ||
        !isMonitoring
      ) {
        return;
      }
      const now = new Date();
      const tKey = formatDateKey(now);
      if (lastDailyQuizDateRef.current === tKey) return;
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      if (`${hh}:${mm}` === current.supervision.dailyAutoQuizTime) {
        lastDailyQuizDateRef.current = tKey;
        triggerExamLock(
          `每日 ${current.supervision.dailyAutoQuizTime} 定时随堂复盘：检验今日数学二与英语一掌握度`
        );
      }
    };
    const timer = setInterval(checkDailyQuiz, 30000);
    return () => clearInterval(timer);
  }, [isHydrated, isMonitoring, state.supervision.enableDailyAutoQuiz, triggerExamLock]);

  // Periodic scheduler for Daily Contracts, FSRS Memory Rescue alerts, Daily Webhook Report & Idle Reminder
  useEffect(() => {
    if (!isHydrated) return;

    const MEMORY_RESCUE_COOLDOWN_MS = 4 * 60 * 60 * 1000;

    const runScheduledChecks = () => {
      const current = stateRef.current;
      if (!current.onboardingCompleted) return;

      const now = new Date();
      const tKey = formatDateKey(now);
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const hhmm = `${hh}:${mm}`;
      const contract = current.dailyContract;
      const wh = current.webhookConfig;
      const daysLeft = Math.max(
        0,
        daysBetween(tKey, current.studentProfile.examTargetDate || '2027-12-18')
      );

      const vocabReviewedToday = getVocabReviewedForDate(current, tKey);
      const morningDone =
        contract.lastMorningCompletedDate === tKey ||
        vocabReviewedToday >= Math.max(1, contract.morningVocabTarget || 15);
      const eveningDone =
        contract.lastEveningCompletedDate === tKey ||
        (current.heatmapHistory[tKey]?.quizzesDone ?? 0) > 0 ||
        current.examReports.some((r) => r.date === tKey);

      // 1) Evening Quiz Contract desktop notification (at most once per day)
      if (
        contract.enableEveningQuiz &&
        !eveningDone &&
        contract.lastEveningNotifiedDate !== tKey &&
        lastEveningNotifiedDateRef.current !== tKey &&
        hhmm >= (contract.eveningQuizTime || '21:00')
      ) {
        lastEveningNotifiedDateRef.current = tKey;
        setState((prev) => ({
          ...prev,
          dailyContract: {
            ...prev.dailyContract,
            lastEveningNotifiedDate: tKey,
          },
        }));
        void desktopBridge
          .showDesktopNotification({
            title: '青禾学律 · 晚间复盘随堂考契约',
            body: `已到 ${contract.eveningQuizTime || '21:00'} 晚测时段，完成 1 轮随堂检验即可点亮今日晚测契约！`,
            tag: 'qinghe-evening-contract',
          })
          .catch(() => undefined);
        pushToast({
          kind: 'info',
          title: '晚间复盘随堂考时间到',
          detail: '完成今日随堂测验即可点亮晚测契约并刷新 FSRS 记忆稳定度。',
        });
      }

      // 2) FSRS Memory Rescue periodic desktop alert (at most once per 4 hours)
      if (contract.enableMemoryRescueAlerts) {
        const lastNotifiedMs = Math.max(
          lastMemoryRescueNotifiedMsRef.current,
          contract.lastMemoryRescueNotifiedAt
            ? new Date(contract.lastMemoryRescueNotifiedAt).getTime() || 0
            : 0
        );
        if (now.getTime() - lastNotifiedMs >= MEMORY_RESCUE_COOLDOWN_MS) {
          const rescue = computeMemoryRescueSummary(
            current.nodes,
            current.flashcards,
            contract.memoryRescueThreshold,
            now
          );
          if (rescue.totalCount > 0) {
            const notifiedIso = now.toISOString();
            lastMemoryRescueNotifiedMsRef.current = now.getTime();
            setState((prev) => ({
              ...prev,
              dailyContract: {
                ...prev.dailyContract,
                lastMemoryRescueNotifiedAt: notifiedIso,
              },
            }));
            void desktopBridge
              .showDesktopNotification({
                title: '青禾学律 · FSRS 记忆临界抢救提醒',
                body: `当前有 ${rescue.totalCount} 项已学内容保持率低于 ${contract.memoryRescueThreshold}%（最低 ${rescue.lowestRetention}%），建议立即进行 3 分钟抢救！`,
                tag: 'qinghe-memory-rescue',
              })
              .catch(() => undefined);
          }
        }
      }

      // 3) Daily Guardian Webhook study report (at most once per day)
      if (
        wh.enabled &&
        wh.notifyDailyReport &&
        wh.webhookUrl.trim() &&
        contract.lastDailyReportSentDate !== tKey &&
        lastDailyReportDateRef.current !== tKey &&
        hhmm >= (wh.dailyReportTime || '22:30')
      ) {
        lastDailyReportDateRef.current = tKey;
        setState((prev) => ({
          ...prev,
          dailyContract: {
            ...prev.dailyContract,
            lastDailyReportSentDate: tKey,
          },
        }));
        const rescue = computeMemoryRescueSummary(
          current.nodes,
          current.flashcards,
          contract.memoryRescueThreshold,
          now
        );
        const draft = buildDailyStudyReportPayload({ ...current, vocabReviewedToday }, {
          todayKey: tKey,
          daysUntilExam: daysLeft,
          morningContractDone: morningDone,
          eveningContractDone: eveningDone,
          memoryRescueCount: rescue.totalCount,
          lowestRetentionPct: rescue.lowestRetention,
        });
        void deliverWebhook(wh, 'daily_report', draft).then((deliveryLog) => {
          setState((prev) => ({
            ...prev,
            webhookLogs: [deliveryLog, ...prev.webhookLogs].slice(0, 50),
          }));
          if (deliveryLog.ok) {
            pushToast({
              kind: 'success',
              title: `每晚学习战报已自动推送给「${wh.guardianName || '哥哥'}」`,
              detail: deliveryLog.summary,
            });
          }
        });
      }

      // 4) Evening idle reminder Webhook when student hasn't checked in (at most once per day)
      if (
        wh.enabled &&
        wh.notifyIdleReminder &&
        wh.webhookUrl.trim() &&
        contract.lastIdleReminderSentDate !== tKey &&
        lastIdleReminderDateRef.current !== tKey &&
        hhmm >= (wh.idleReminderTime || '22:00')
      ) {
        const todayStat = current.dailyStats.find((d) => d.date === tKey);
        const todayHeat = current.heatmapHistory[tKey];
        const focusMinutes = Math.max(
          todayStat?.focusMinutes ?? 0,
          todayHeat?.focusMinutes ?? 0
        );
        const tasksCompletedToday = current.tasks.filter(
          (t) => t.date === tKey && t.status === 'completed'
        ).length;
        const isIdleToday =
          focusMinutes < 15 &&
          tasksCompletedToday === 0 &&
          !morningDone &&
          !eveningDone;

        if (isIdleToday) {
          lastIdleReminderDateRef.current = tKey;
          setState((prev) => ({
            ...prev,
            dailyContract: {
              ...prev.dailyContract,
              lastIdleReminderSentDate: tKey,
            },
          }));
          const draft = buildIdleReminderPayload({ ...current, vocabReviewedToday }, {
            todayKey: tKey,
            daysUntilExam: daysLeft,
            morningContractDone: morningDone,
            eveningContractDone: eveningDone,
          });
          void deliverWebhook(wh, 'idle_reminder', draft).then((deliveryLog) => {
            setState((prev) => ({
              ...prev,
              webhookLogs: [deliveryLog, ...prev.webhookLogs].slice(0, 50),
            }));
          });
        }
      }
    };

    const timer = setInterval(runScheduledChecks, 30000);
    return () => clearInterval(timer);
  }, [isHydrated, pushToast]);

  // Automatic AFK / System Idle & Power Lock Focus Guard (v2.7.0)
  const pauseFocusForIdleOrLock = useCallback(() => {
    const current = stateRef.current;
    if (
      !current.focus.isActive ||
      current.focus.isPaused ||
      current.focus.examLockActive
    ) {
      return;
    }
    setState((prev) => {
      if (!prev.focus.isActive || prev.focus.isPaused || prev.focus.examLockActive) {
        return prev;
      }
      return {
        ...prev,
        focus: { ...prev.focus, isPaused: true },
      };
    });
    setIsIdlePaused(true);
    pushToast({
      kind: 'warning',
      title: '检测到系统空闲或锁屏，已自动暂停专注计时以保障真实时长',
      detail: '回到学习状态后可一键恢复计时，真实记录每一分钟。',
    });
  }, [pushToast]);

  useEffect(() => {
    const unsubPower = desktopBridge.onSystemPowerEvent((event: SystemPowerEventType) => {
      if (event === 'suspend' || event === 'lock-screen') {
        const current = stateRef.current;
        const idlePauseMinutes = current.supervision.idlePauseMinutes ?? 5;
        if (!desktopBridge.isElectron() && idlePauseMinutes === 0) {
          return;
        }
        pauseFocusForIdleOrLock();
      }
    });
    return () => {
      unsubPower();
    };
  }, [pauseFocusForIdleOrLock]);

  useEffect(() => {
    const isTimerRunning =
      state.focus.isActive && !state.focus.isPaused && !state.focus.examLockActive;
    const idlePauseMinutes = state.supervision.idlePauseMinutes ?? 5;

    if (!state.focus.isActive) {
      setSystemIdleSeconds(0);
      setIsIdlePaused(false);
      return;
    }

    if (!isTimerRunning || idlePauseMinutes === 0) {
      return;
    }

    let cancelled = false;
    const pollIdle = async () => {
      try {
        const idleSecs = await desktopBridge.getSystemIdleSeconds();
        if (cancelled) return;
        const safeIdle = Number.isFinite(idleSecs) ? Math.max(0, Math.round(idleSecs)) : 0;
        setSystemIdleSeconds(safeIdle);

        const current = stateRef.current;
        if (
          !current.focus.isActive ||
          current.focus.isPaused ||
          current.focus.examLockActive
        ) {
          return;
        }
        const configuredMinutes = current.supervision.idlePauseMinutes ?? 5;
        if (configuredMinutes === 0) return;

        const onVideoLecture = isWhitelistedVideoLecture(
          current.focus.lastActiveWindow
        );
        const effectiveMinutes = onVideoLecture
          ? Math.max(20, configuredMinutes)
          : configuredMinutes;

        if (safeIdle >= effectiveMinutes * 60) {
          pauseFocusForIdleOrLock();
        }
      } catch {
        // Ignore transient IPC error during idle check
      }
    };

    void pollIdle();
    const timer = setInterval(() => {
      void pollIdle();
    }, 15_000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [
    state.focus.isActive,
    state.focus.isPaused,
    state.focus.examLockActive,
    state.supervision.idlePauseMinutes,
    pauseFocusForIdleOrLock,
  ]);

  // Never keep eye-care banner open if a quiz or exam lock starts
  useEffect(() => {
    if (
      eyeCareReminderOpen &&
      (state.activeQuiz || state.examLockQuiz || state.focus.examLockActive)
    ) {
      setEyeCareReminderOpen(false);
    }
  }, [
    eyeCareReminderOpen,
    state.activeQuiz,
    state.examLockQuiz,
    state.focus.examLockActive,
  ]);

  // Sync persisted minimize-to-tray preference to desktop tray once on hydration
  useEffect(() => {
    if (!isHydrated || didSyncInitialTrayRef.current) return;
    didSyncInitialTrayRef.current = true;
    const minimizeToTray = stateRef.current.supervision.minimizeToTray !== false;
    void desktopBridge.setMinimizeToTray(minimizeToTray).catch(() => undefined);
  }, [isHydrated]);

  // 1-second focus timer tick
  useEffect(() => {
    if (!state.focus.isActive || state.focus.isPaused || state.focus.examLockActive) {
      return;
    }
    const timer = setInterval(() => {
      const curSnapshot = stateRef.current;
      const shouldCheckPomodoroEnd =
        curSnapshot.focus.isActive &&
        !curSnapshot.focus.isPaused &&
        !curSnapshot.focus.examLockActive;
      const predictedNextElapsed = shouldCheckPomodoroEnd
        ? curSnapshot.focus.elapsedSeconds + 1
        : 0;
      const pomodoroIntervalMins = Math.max(
        1,
        curSnapshot.supervision.pomodoroMinutes ||
          curSnapshot.focus.targetMinutes ||
          25
      );

      setState((prev) => {
        if (!prev.focus.isActive || prev.focus.isPaused || prev.focus.examLockActive) {
          return prev;
        }
        const nextElapsed = prev.focus.elapsedSeconds + 1;
        const minuteCompleted = nextElapsed > 0 && nextElapsed % 60 === 0;
        const tKey = formatDateKey();

        let nextTasks = prev.tasks;
        let nextStats = prev.dailyStats;
        let nextHeatmap = prev.heatmapHistory;

        if (minuteCompleted) {
          if (prev.focus.taskId) {
            nextTasks = prev.tasks.map((t) =>
              t.id === prev.focus.taskId
                ? { ...t, actualMinutes: t.actualMinutes + 1 }
                : t
            );
          }
          nextStats = upsertDailyStat(
            prev.dailyStats,
            tKey,
            {
              targetMinutes: prev.supervision.dailyBudgetMinutes,
              tasksPlanned: prev.tasks.filter((t) => t.date === tKey).length,
            },
            (d) => ({ ...d, focusMinutes: d.focusMinutes + 1 })
          );
          nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
            focusMinutes: 1,
          });
        }

        const nextProfile = minuteCompleted
          ? updateStreakOnActivity(prev.studentProfile, prev.heatmapHistory, nextHeatmap, tKey)
          : prev.studentProfile;

        return {
          ...prev,
          studentProfile: nextProfile,
          tasks: nextTasks,
          dailyStats: nextStats,
          heatmapHistory: nextHeatmap,
          focus: {
            ...prev.focus,
            elapsedSeconds: nextElapsed,
          },
        };
      });

      if (
        shouldCheckPomodoroEnd &&
        predictedNextElapsed > 0 &&
        predictedNextElapsed % (pomodoroIntervalMins * 60) === 0
      ) {
        triggerEyeCareReminder(Math.round(predictedNextElapsed / 60), false);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [
    state.focus.isActive,
    state.focus.isPaused,
    state.focus.examLockActive,
    triggerEyeCareReminder,
  ]);

  // Cleanup simulated distraction timer on unmount
  useEffect(() => {
    return () => {
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
      }
    };
  }, []);

  // Refresh Chrome/Edge local loopback browser bridge status & subscribe to captured video notes
  const refreshBrowserBridgeStatus = useCallback(async (): Promise<BrowserBridgeStatus> => {
    try {
      const status = await desktopBridge.getBrowserBridgeStatus();
      setBrowserBridgeStatus(status);
      return status;
    } catch {
      return DEFAULT_BROWSER_BRIDGE_STATUS;
    }
  }, []);

  const regenerateBrowserBridgeToken = useCallback(async (): Promise<BrowserBridgeStatus> => {
    try {
      const status = await desktopBridge.regenerateBrowserBridgeToken();
      setBrowserBridgeStatus(status);
      pushToast({
        kind: status.isDesktopLive ? 'success' : 'info',
        title: status.isDesktopLive
          ? '已重置浏览器插件配对密钥'
          : 'Web 预览模式无法重置桌面回环密钥',
        detail: status.isDesktopLive
          ? '请在 Chrome / Edge 网课伴侣弹窗中粘贴新密钥以重新配对。'
          : '请在 Win11 / Mac 桌面端运行青禾学律后重置 127.0.0.1 配对密钥。',
      });
      return status;
    } catch {
      return DEFAULT_BROWSER_BRIDGE_STATUS;
    }
  }, [pushToast]);

  useEffect(() => {
    if (!isHydrated) return;
    void refreshBrowserBridgeStatus();
  }, [isHydrated, refreshBrowserBridgeStatus]);

  useEffect(() => {
    if (!isHydrated) return;
    const unsubscribe = desktopBridge.onBrowserNoteCaptured(
      (payload: BrowserNoteCapturePayload) => {
        if (!payload || typeof payload !== 'object') return;
        const current = stateRef.current;
        const targetNode =
          (payload.nodeId
            ? current.nodes.find((n) => n.id === payload.nodeId)
            : undefined) ??
          (current.focus.nodeId
            ? current.nodes.find((n) => n.id === current.focus.nodeId)
            : undefined) ??
          (payload.courseId
            ? current.nodes.find((n) => n.courseId === payload.courseId)
            : undefined) ??
          current.nodes[0];

        if (!targetNode) return;

        const tsLabel =
          payload.videoTimestampLabel?.trim() ||
          (typeof payload.videoTimestampSec === 'number' &&
          Number.isFinite(payload.videoTimestampSec) &&
          payload.videoTimestampSec >= 0
            ? formatVideoTimestamp(payload.videoTimestampSec)
            : '');
        const linkText = tsLabel ? `网课时间点截图 ${tsLabel}` : '网课时间点截图';
        const cleanUrl = (payload.sourceUrl || '').trim();
        const headerLine = cleanUrl
          ? `[${linkText}](${cleanUrl})`
          : `[${linkText}]`;
        const titleLine = payload.title?.trim()
          ? `视频：${payload.title.trim()}`
          : '';
        const bodyLine = payload.noteText?.trim() || '';
        const frameHint = payload.screenshotDataUrl
          ? '（已随伴侣插件附带视频帧快照）'
          : '';
        const noteBlock = [headerLine, titleLine, bodyLine, frameHint]
          .filter(Boolean)
          .join('\n');

        setState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== targetNode.id) return n;
            const existing = (n.notes || '').trim();
            return {
              ...n,
              notes: existing ? `${existing}\n\n${noteBlock}` : noteBlock,
            };
          }),
        }));

        setBrowserBridgeStatus((prev) => ({
          ...prev,
          capturedNotesCount: prev.capturedNotesCount + 1,
        }));
        void refreshBrowserBridgeStatus();

        pushToast({
          kind: 'success',
          title: `已捕获${linkText}`,
          detail: `已自动写入知识点「${targetNode.title}」个人笔记区。`,
        });
      }
    );
    return () => {
      unsubscribe();
    };
  }, [isHydrated, pushToast, refreshBrowserBridgeStatus]);

  // Sync focus timer & whitelist/blacklist rules to Chrome/Edge loopback bridge
  useEffect(() => {
    if (!isHydrated) return;
    const remainingSeconds = Math.max(
      0,
      Math.round((state.focus.targetMinutes || 25) * 60) -
        Math.max(0, Math.round(state.focus.elapsedSeconds || 0))
    );
    void desktopBridge
      .syncBrowserBridgeFocusState({
        active: Boolean(state.focus.isActive && !state.focus.isPaused),
        remainingSeconds,
        taskTitle: state.focus.taskTitle || '青禾沉浸专注中',
        blacklistDomains: state.supervision.blacklistDomains || [],
        studyTitleWhitelist: state.supervision.studyTitleWhitelist || [],
      })
      .catch(() => undefined);
  }, [
    isHydrated,
    state.focus.isActive,
    state.focus.isPaused,
    state.focus.elapsedSeconds,
    state.focus.targetMinutes,
    state.focus.taskTitle,
    state.supervision.blacklistDomains,
    state.supervision.studyTitleWhitelist,
  ]);

  const startMonitoring = useCallback(async () => {
    const res = await desktopBridge.startMonitoring(stateRef.current.supervision);
    if (res.ok) {
      setIsMonitoring(true);
    } else {
      pushToast({
        kind: 'warning',
        title: '窗口监控未完全授权',
        detail: res.error || '当前处于安全演示监控模式，可使用模拟摸鱼测试闭环。',
      });
    }
  }, [pushToast]);

  const stopMonitoring = useCallback(async () => {
    await desktopBridge.stopMonitoring();
    setIsMonitoring(false);
  }, []);

  const setAutoLaunch = useCallback(
    async (
      enabled: boolean
    ): Promise<{ ok: boolean; enabled: boolean; message?: string }> => {
      const res = await desktopBridge.setAutoLaunch(enabled);
      setState((prev) => ({
        ...prev,
        supervision: {
          ...prev.supervision,
          autoLaunchOnStartup: res.ok ? res.enabled : prev.supervision.autoLaunchOnStartup,
        },
      }));
      const isMac = platformRef.current === 'darwin';
      pushToast({
        kind: res.ok ? 'success' : 'warning',
        title: res.ok
          ? res.enabled
            ? isMac
              ? '已开启 macOS 开机自启'
              : '已开启 Win11 开机自启'
            : '已关闭开机自启'
          : '开机自启设置未生效',
        detail:
          res.message ||
          (res.enabled
            ? isMac
              ? '系统登录 macOS 后将自动启动青禾学律督学守护。'
              : '系统登录 Windows 11 后将自动启动青禾学律督学守护。'
            : '已取消登录自启项。'),
      });
      return res;
    },
    [pushToast]
  );

  const toggleHostsBlock = useCallback(
    async (
      enabled: boolean,
      domains?: string[]
    ): Promise<{ ok: boolean; active: boolean; message?: string }> => {
      const current = stateRef.current;
      const locked = Boolean(
        current.supervision.strictLockDuringFocus &&
          (current.focus.isActive || current.focus.examLockActive)
      );
      if (locked && !enabled && current.hostsBlockActive) {
        pushToast({
          kind: 'warning',
          title: '专注期防放水锁生效中',
          detail: '当前专注任务尚未结束，禁止中途解除娱乐网站 Hosts 屏蔽！',
        });
        return {
          ok: false,
          active: true,
          message: '专注期防放水锁生效中，无法解除 Hosts 屏蔽。',
        };
      }

      const targetDomains = domains ?? current.supervision.blacklistDomains;
      const res = await desktopBridge.toggleHostsBlock(enabled, targetDomains);
      setState((prev) => ({
        ...prev,
        hostsBlockActive: res.active,
        supervision: {
          ...prev.supervision,
          enableHostsBlock: res.ok ? enabled : prev.supervision.enableHostsBlock,
        },
      }));
      pushToast({
        kind: res.ok ? 'success' : 'warning',
        title: res.ok
          ? res.active
            ? '专注期娱乐域名 Hosts 屏蔽已生效'
            : 'Hosts 娱乐域名屏蔽已恢复'
          : 'Hosts 屏蔽需要管理员权限',
        detail:
          res.message ||
          (res.active
            ? `已拦截 ${targetDomains.length} 个娱乐网站，专注结束或退出程序时将自动恢复网络。`
            : '系统 hosts 文件已安全还原。'),
      });
      return res;
    },
    [pushToast]
  );

  const startFocusTask = useCallback(
    (taskId: string) => {
      const current = stateRef.current;
      const task = current.tasks.find((t) => t.id === taskId);
      if (!task) return;
      setIsIdlePaused(false);
      setSystemIdleSeconds(0);

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? { ...t, status: 'in_progress' as const }
            : t.status === 'in_progress'
              ? { ...t, status: 'pending' as const }
              : t
        ),
        focus: {
          ...prev.focus,
          isActive: true,
          isPaused: false,
          taskId: task.id,
          courseId: task.courseId,
          nodeId: task.nodeId,
          taskTitle: task.title,
          targetMinutes: task.plannedMinutes,
          elapsedSeconds: task.actualMinutes * 60,
          startedAt: new Date().toISOString(),
          isDistracted: false,
          distractionStreakSeconds: 0,
        },
      }));

      void startMonitoring();
      if (current.supervision.enableHostsBlock) {
        void desktopBridge
          .toggleHostsBlock(true, current.supervision.blacklistDomains)
          .then((res) => {
            if (res.active) {
              setState((prev) => ({ ...prev, hostsBlockActive: true }));
            }
          })
          .catch(() => undefined);
      }
      pushToast({
        kind: 'info',
        title: '28 考研专注督学已启动',
        detail: `正在专注：${task.title}（${task.plannedMinutes} 分钟${
          current.supervision.strictLockDuringFocus ? ' · 防放水锁已激活' : ''
        }）`,
      });
    },
    [pushToast, startMonitoring]
  );

  const startQuickFocus = useCallback(
    (courseId?: string) => {
      const current = stateRef.current;
      const tKey = formatDateKey();
      const nextTask = current.tasks.find(
        (t) =>
          t.date === tKey &&
          t.status !== 'completed' &&
          t.status !== 'skipped' &&
          (!courseId || t.courseId === courseId)
      );
      if (nextTask) {
        startFocusTask(nextTask.id);
        return;
      }
      const fallbackCourse =
        current.courses.find((c) => c.id === courseId) || current.courses[0];
      const fallbackNode = current.nodes.find((n) => n.courseId === fallbackCourse?.id);
      setIsIdlePaused(false);
      setSystemIdleSeconds(0);
      setState((prev) => ({
        ...prev,
        focus: {
          ...prev.focus,
          isActive: true,
          isPaused: false,
          taskId: null,
          courseId: fallbackCourse?.id || null,
          nodeId: fallbackNode?.id || null,
          taskTitle: fallbackNode
            ? `自由专注：${fallbackNode.title}`
            : '28 考研番茄钟深度学习',
          targetMinutes: prev.supervision.pomodoroMinutes || 45,
          elapsedSeconds: 0,
          startedAt: new Date().toISOString(),
          isDistracted: false,
          distractionStreakSeconds: 0,
        },
      }));
      void startMonitoring();
      if (current.supervision.enableHostsBlock) {
        void desktopBridge
          .toggleHostsBlock(true, current.supervision.blacklistDomains)
          .then((res) => {
            if (res.active) {
              setState((prev) => ({ ...prev, hostsBlockActive: true }));
            }
          })
          .catch(() => undefined);
      }
    },
    [startFocusTask, startMonitoring]
  );

  const pauseFocus = useCallback(() => {
    setState((prev) => ({
      ...prev,
      focus: { ...prev.focus, isPaused: true },
    }));
  }, []);

  const resumeFocus = useCallback(() => {
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setState((prev) => ({
      ...prev,
      focus: { ...prev.focus, isPaused: false },
    }));
  }, []);

  const resumeFromIdlePause = useCallback(() => {
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setState((prev) => {
      if (!prev.focus.isActive || prev.focus.examLockActive) {
        return prev;
      }
      return {
        ...prev,
        focus: { ...prev.focus, isPaused: false },
      };
    });
    pushToast({
      kind: 'success',
      title: '专注计时已恢复',
      detail: '欢迎回到学习状态，继续累计真实专注时长。',
    });
  }, [pushToast]);

  const stopFocus = useCallback(() => {
    const wasHostsActive = stateRef.current.hostsBlockActive;
    setIsIdlePaused(false);
    setSystemIdleSeconds(0);
    setState((prev) => ({
      ...prev,
      hostsBlockActive: false,
      tasks: prev.tasks.map((t) =>
        t.status === 'in_progress' ? { ...t, status: 'pending' as const } : t
      ),
      focus: {
        ...createInitialFocusState(),
        lastActiveWindow: prev.focus.lastActiveWindow,
      },
    }));
    void stopMonitoring();
    if (wasHostsActive) {
      void desktopBridge.toggleHostsBlock(false).catch(() => undefined);
    }
  }, [stopMonitoring]);

  const cancelSimulatedDistraction = useCallback(() => {
    if (simTimerRef.current) {
      clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setIsSimulatingDistraction(false);
    setState((prev) => ({
      ...prev,
      focus: {
        ...prev.focus,
        isDistracted: false,
        distractionStreakSeconds: 0,
        lastActiveWindow: {
          appName: 'QingHe StudyOS',
          windowTitle: '青禾学律 · 已主动回归 28 考研学习状态',
          timestamp: Date.now(),
          classification: 'whitelist',
          matchedRule: 'QingHe StudyOS',
        },
      },
    }));
    pushToast({
      kind: 'success',
      title: '已回归学习窗口',
      detail: '分心计数已清零，保持专注！',
    });
  }, [pushToast]);

  const simulateDistraction = useCallback(
    (appName = 'Steam / Bilibili', windowTitle?: string) => {
      const resolvedTitle =
        windowTitle ??
        (platformRef.current === 'darwin'
          ? 'Steam / 哔哩哔哩 (bilibili.com) - 游戏推荐视频 [macOS 摸鱼演练]'
          : 'Steam / 哔哩哔哩 (bilibili.com) - 游戏推荐视频 [Win11 摸鱼演练]');
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }

      simAppRef.current = { appName, windowTitle: resolvedTitle };
      setIsSimulatingDistraction(true);

      const grace = Math.max(10, stateRef.current.supervision.distractionGraceSeconds);
      const stepSeconds = Math.max(1, Math.ceil(grace / 5));
      let simulatedElapsed = stepSeconds;

      setState((prev) => ({
        ...prev,
        focus: {
          ...prev.focus,
          isDistracted: true,
          distractionStreakSeconds: simulatedElapsed,
          lastActiveWindow: {
            appName,
            windowTitle: resolvedTitle,
            timestamp: Date.now(),
            classification: 'blacklist',
            matchedRule: 'blacklist:demo',
          },
        },
      }));

      pushToast({
        kind: 'warning',
        title: `检测到疑似摸鱼：${appName}`,
        detail: `宽限倒计时中（演练加速 5 秒），到期将触发当前档位处置（${
          stateRef.current.supervision.level === 'exam_lock'
            ? 'Lv.3 随堂考锁屏'
            : stateRef.current.supervision.level === 'focus'
              ? 'Lv.2 专注拦截'
              : 'Lv.1 温和提醒'
        }）。`,
      });

      simTimerRef.current = setInterval(() => {
        simulatedElapsed += stepSeconds;
        const currentGrace = Math.max(
          10,
          stateRef.current.supervision.distractionGraceSeconds
        );
        if (simulatedElapsed >= currentGrace) {
          if (simTimerRef.current) {
            clearInterval(simTimerRef.current);
            simTimerRef.current = null;
          }
          setIsSimulatingDistraction(false);
          handleDistractionThresholdReached(
            simAppRef.current.appName,
            simAppRef.current.windowTitle,
            currentGrace
          );
        } else {
          setState((prev) => ({
            ...prev,
            focus: {
              ...prev.focus,
              isDistracted: true,
              distractionStreakSeconds: simulatedElapsed,
              lastActiveWindow: {
                appName: simAppRef.current.appName,
                windowTitle: simAppRef.current.windowTitle,
                timestamp: Date.now(),
                classification: 'blacklist',
                matchedRule: 'blacklist:demo',
              },
            },
          }));
        }
      }, 1000);
    },
    [handleDistractionThresholdReached, pushToast]
  );

  const simulateBilibiliStudyAllowed = useCallback(() => {
    if (simTimerRef.current) {
      clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setIsSimulatingDistraction(false);

    const simulatedApp = 'Google Chrome';
    const simulatedTitle = 'Bilibili - 武忠祥 28考研数学二高数强化第3讲';
    const simulatedUrl = 'https://www.bilibili.com/video/BV1kaoyanmath2';
    const whitelist =
      Array.isArray(stateRef.current.supervision.studyTitleWhitelist)
        ? stateRef.current.supervision.studyTitleWhitelist
        : DEFAULT_STUDY_TITLE_WHITELIST;
    const titleLower = simulatedTitle.toLowerCase();
    const matchedKeyword = whitelist.find(
      (kw) => kw.trim().length > 0 && titleLower.includes(kw.trim().toLowerCase())
    );

    if (matchedKeyword) {
      const reason = `网课白名单放行（命中「${matchedKeyword}」）`;
      setState((prev) => ({
        ...prev,
        focus: {
          ...prev.focus,
          isDistracted: false,
          distractionStreakSeconds: 0,
          lastActiveWindow: {
            appName: simulatedApp,
            windowTitle: simulatedTitle,
            url: simulatedUrl,
            timestamp: Date.now(),
            classification: 'whitelist',
            matchedRule: `study_title:${matchedKeyword}`,
            matchedStudyKeyword: matchedKeyword,
            reason,
          },
        },
      }));
      pushToast({
        kind: 'success',
        title: reason,
        detail:
          '已识别为 Bilibili 考研高数网课窗口并归类为专注学习；若切回首页推荐或游戏区，仍将按黑名单执行 30s 严管锁屏。',
      });
    } else {
      setState((prev) => ({
        ...prev,
        focus: {
          ...prev.focus,
          isDistracted: true,
          distractionStreakSeconds: 5,
          lastActiveWindow: {
            appName: simulatedApp,
            windowTitle: simulatedTitle,
            url: simulatedUrl,
            timestamp: Date.now(),
            classification: 'blacklist',
            matchedRule: 'domain:bilibili.com',
            reason: '未命中学习标题白名单，按 Bilibili 黑名单判定分心',
          },
        },
      }));
      pushToast({
        kind: 'warning',
        title: '未命中网课标题白名单（已判为分心）',
        detail:
          '当前学习标题白名单中未包含「武忠祥 / 高数 / 数学二」，可在「系统设置」添加讲师或学科关键词后放行。',
      });
    }
  }, [pushToast]);

  const retryExamLockWithVariants = useCallback(async () => {
    const current = stateRef.current;
    const prevLock = current.examLockQuiz;
    const excludeIds = prevLock?.questions.map((q) => q.id) || [];

    const unusedCount = current.questions.filter(
      (q) => !excludeIds.includes(q.id)
    ).length;

    let nextSession: QuizSession;
    if (unusedCount >= (current.focus.examLockQuestionCount || 3)) {
      nextSession = assembleExamLockQuiz(
        current.nodes,
        current.questions,
        current.mistakes,
        current.supervision.passThreshold,
        current.focus.examLockReason || '变式重测解锁验证',
        current.focus.examLockQuestionCount || 3,
        excludeIds
      );
    } else {
      const variants = await generateVariantQuestions(
        prevLock?.questions || current.questions.slice(0, 3),
        current.nodes,
        current.aiConfig
      );
      nextSession = {
        id: makeId('quiz-lock-var'),
        mode: 'lock_penalty',
        title: 'Lv.3 随堂考变式重测解锁 · 28 考研',
        nodeIds: Array.from(new Set(variants.map((v) => v.nodeId))),
        questions: variants,
        answers: {},
        passThreshold: current.supervision.passThreshold,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        triggerReason: current.focus.examLockReason || '变式重测解锁验证',
      };
    }

    setState((prev) => ({
      ...prev,
      examLockQuiz: nextSession,
    }));
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<SupervisionConfig>) => {
      const current = stateRef.current;
      const locked = Boolean(
        current.supervision.strictLockDuringFocus &&
          (current.focus.isActive || current.focus.examLockActive)
      );

      let blockedAttempt = false;
      const sanitizedPatch: Partial<SupervisionConfig> = { ...patch };

      if (locked) {
        const cur = current.supervision;
        if (
          sanitizedPatch.level &&
          SUPERVISION_RANK[sanitizedPatch.level] < SUPERVISION_RANK[cur.level]
        ) {
          delete sanitizedPatch.level;
          blockedAttempt = true;
        }
        if (
          typeof sanitizedPatch.distractionGraceSeconds === 'number' &&
          sanitizedPatch.distractionGraceSeconds > cur.distractionGraceSeconds
        ) {
          delete sanitizedPatch.distractionGraceSeconds;
          blockedAttempt = true;
        }
        if (sanitizedPatch.strictLockDuringFocus === false) {
          delete sanitizedPatch.strictLockDuringFocus;
          blockedAttempt = true;
        }
        if (
          typeof sanitizedPatch.passThreshold === 'number' &&
          sanitizedPatch.passThreshold < cur.passThreshold
        ) {
          delete sanitizedPatch.passThreshold;
          blockedAttempt = true;
        }
        if (
          typeof sanitizedPatch.emergencyCooldownSeconds === 'number' &&
          sanitizedPatch.emergencyCooldownSeconds < cur.emergencyCooldownSeconds
        ) {
          delete sanitizedPatch.emergencyCooldownSeconds;
          blockedAttempt = true;
        }
        if (sanitizedPatch.enableAutoMinimize === false && cur.enableAutoMinimize) {
          delete sanitizedPatch.enableAutoMinimize;
          blockedAttempt = true;
        }
        if (sanitizedPatch.enableHostsBlock === false && cur.enableHostsBlock) {
          delete sanitizedPatch.enableHostsBlock;
          blockedAttempt = true;
        }
        if (
          sanitizedPatch.multiMonitorLockMask === false &&
          cur.multiMonitorLockMask !== false
        ) {
          delete sanitizedPatch.multiMonitorLockMask;
          blockedAttempt = true;
        }
        if (
          sanitizedPatch.whitelistOnlyDuringFocus === false &&
          cur.whitelistOnlyDuringFocus === true
        ) {
          delete sanitizedPatch.whitelistOnlyDuringFocus;
          blockedAttempt = true;
        }
        if (
          sanitizedPatch.minimizeToTray === false &&
          cur.minimizeToTray !== false
        ) {
          delete sanitizedPatch.minimizeToTray;
          blockedAttempt = true;
        }
        if (Array.isArray(sanitizedPatch.blacklistApps)) {
          const nextSet = new Set(sanitizedPatch.blacklistApps);
          const removedAny = cur.blacklistApps.some((app) => !nextSet.has(app));
          if (removedAny) {
            delete sanitizedPatch.blacklistApps;
            blockedAttempt = true;
          }
        }
        if (Array.isArray(sanitizedPatch.blacklistDomains)) {
          const nextSet = new Set(sanitizedPatch.blacklistDomains);
          const removedAny = cur.blacklistDomains.some((dom) => !nextSet.has(dom));
          if (removedAny) {
            delete sanitizedPatch.blacklistDomains;
            blockedAttempt = true;
          }
        }
      }

      if (blockedAttempt) {
        pushToast({
          kind: 'warning',
          title: '专注期防放水锁生效中',
          detail: '完成当前专注任务并退出锁屏后，方可调低督学强度、拉长宽限或删除黑名单项。',
        });
      }

      if (Object.keys(sanitizedPatch).length === 0) {
        return;
      }

      if (typeof sanitizedPatch.minimizeToTray === 'boolean') {
        void desktopBridge
          .setMinimizeToTray(Boolean(sanitizedPatch.minimizeToTray))
          .catch(() => undefined);
      }

      setState((prev) => {
        const nextSupervision: SupervisionConfig = {
          ...prev.supervision,
          ...sanitizedPatch,
        };
        if (isMonitoring) {
          void desktopBridge.startMonitoring(nextSupervision);
        }
        return {
          ...prev,
          supervision: nextSupervision,
        };
      });

      if (!blockedAttempt) {
        pushToast({
          kind: 'success',
          title: '督学配置已保存',
          detail: sanitizedPatch.level
            ? `接管强度已切换为 ${
                sanitizedPatch.level === 'exam_lock'
                  ? 'Lv.3 随堂考解锁'
                  : sanitizedPatch.level === 'focus'
                    ? 'Lv.2 专注拦截'
                    : 'Lv.1 温和提醒'
              }`
            : '新规则已即时生效。',
        });
      }
    },
    [isMonitoring, pushToast]
  );

  const updateAiConfig = useCallback((patch: Partial<AiConfig>) => {
    const { connectionChanged } = mergeAiConfigWithHonestStatus(
      stateRef.current.aiConfig,
      patch
    );
    setState((prev) => ({
      ...prev,
      aiConfig: mergeAiConfigWithHonestStatus(prev.aiConfig, patch).next,
    }));
    if (connectionChanged) {
      setLastDiagnosticResult(null);
    }
  }, []);

  // ============================================================================
  // v2.3.0 Guardian Webhook, Daily Contracts & FSRS Memory Rescue Actions
  // ============================================================================

  const updateWebhookConfig = useCallback((patch: Partial<WebhookConfig>) => {
    setState((prev) => ({
      ...prev,
      webhookConfig: {
        ...prev.webhookConfig,
        ...patch,
      },
    }));
  }, []);

  const sendTestWebhook = useCallback(async (): Promise<WebhookDeliveryLog> => {
    const current = stateRef.current;
    const tKey = formatDateKey();
    const daysLeft = Math.max(
      0,
      daysBetween(tKey, current.studentProfile.examTargetDate || '2027-12-18')
    );
    const rescue = computeMemoryRescueSummary(
      current.nodes,
      current.flashcards,
      current.dailyContract.memoryRescueThreshold
    );

    setIsSendingWebhook(true);
    try {
      const draft = buildTestWebhookPayload(current, {
        daysUntilExam: daysLeft,
        memoryRescueCount: rescue.totalCount,
        lowestRetentionPct: rescue.lowestRetention,
      });
      const log = await deliverWebhook(current.webhookConfig, 'test', draft);
      setState((prev) => ({
        ...prev,
        webhookLogs: [log, ...prev.webhookLogs].slice(0, 50),
      }));
      pushToast({
        kind: log.ok ? 'success' : 'warning',
        title: log.ok ? '远程督学测试战报发送成功' : '测试战报发送未通过',
        detail: log.ok
          ? log.summary
          : log.errorMessage || '请检查 Webhook 链接、机器人关键词/签名配置或网络连接。',
      });
      return log;
    } finally {
      setIsSendingWebhook(false);
    }
  }, [pushToast]);

  const sendDailyWebhookReport = useCallback(async (): Promise<WebhookDeliveryLog> => {
    const current = stateRef.current;
    const tKey = formatDateKey();
    const daysLeft = Math.max(
      0,
      daysBetween(tKey, current.studentProfile.examTargetDate || '2027-12-18')
    );
    const morningTarget = Math.max(1, current.dailyContract.morningVocabTarget || 15);
    const vocabReviewedToday = getVocabReviewedForDate(current, tKey);
    const morningDone =
      current.dailyContract.lastMorningCompletedDate === tKey ||
      vocabReviewedToday >= morningTarget;
    const eveningDone =
      current.dailyContract.lastEveningCompletedDate === tKey ||
      (current.heatmapHistory[tKey]?.quizzesDone ?? 0) > 0 ||
      current.examReports.some((r) => r.date === tKey);
    const rescue = computeMemoryRescueSummary(
      current.nodes,
      current.flashcards,
      current.dailyContract.memoryRescueThreshold
    );

    setIsSendingWebhook(true);
    try {
      const draft = buildDailyStudyReportPayload({ ...current, vocabReviewedToday }, {
        todayKey: tKey,
        daysUntilExam: daysLeft,
        morningContractDone: morningDone,
        eveningContractDone: eveningDone,
        memoryRescueCount: rescue.totalCount,
        lowestRetentionPct: rescue.lowestRetention,
      });
      const log = await deliverWebhook(current.webhookConfig, 'daily_report', draft);
      if (log.ok) {
        lastDailyReportDateRef.current = tKey;
      }
      setState((prev) => ({
        ...prev,
        webhookLogs: [log, ...prev.webhookLogs].slice(0, 50),
        dailyContract: log.ok
          ? {
              ...prev.dailyContract,
              lastDailyReportSentDate: tKey,
            }
          : prev.dailyContract,
      }));
      pushToast({
        kind: log.ok ? 'success' : 'warning',
        title: log.ok
          ? `今日学习战报已推送给「${current.webhookConfig.guardianName || '哥哥'}」`
          : '今日学习战报推送失败',
        detail: log.ok
          ? log.summary
          : log.errorMessage || '请检查 Webhook 地址和网络状态后重试。',
      });
      return log;
    } finally {
      setIsSendingWebhook(false);
    }
  }, [pushToast]);

  // ============================================================================
  // v2.4.0 Cross-Device Cloud Sync (WebDAV Jianguoyun / GitHub Private Gist)
  // ============================================================================

  const updateCloudSyncConfig = useCallback((patch: Partial<CloudSyncConfig>) => {
    setState((prev) => ({
      ...prev,
      cloudSyncConfig: {
        ...prev.cloudSyncConfig,
        ...patch,
      },
    }));
  }, []);

  const pushCloudSyncNow = useCallback(async (): Promise<{
    ok: boolean;
    gistId?: string;
    message: string;
  }> => {
    const current = stateRef.current;
    setIsCloudSyncing(true);
    try {
      const serialized = exportStateToJson(current);
      const res = await pushStateToCloud(current.cloudSyncConfig, serialized);
      const nowIso = new Date().toISOString();

      setState((prev) => ({
        ...prev,
        cloudSyncConfig: {
          ...prev.cloudSyncConfig,
          gistId: res.gistId || prev.cloudSyncConfig.gistId,
          lastSyncAt: nowIso,
          lastSyncDirection: 'push',
          lastSyncStatus: res.ok ? 'ok' : 'error',
          lastSyncMessage: res.message,
        },
      }));

      pushToast({
        kind: res.ok ? 'success' : 'warning',
        title: res.ok ? '云端学习快照上传成功' : '云端上传未成功',
        detail: res.message,
      });
      return res;
    } catch (err) {
      const msg = `云同步上传异常：${err instanceof Error ? err.message : String(err)}`;
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        cloudSyncConfig: {
          ...prev.cloudSyncConfig,
          lastSyncAt: nowIso,
          lastSyncDirection: 'push',
          lastSyncStatus: 'error',
          lastSyncMessage: msg,
        },
      }));
      pushToast({
        kind: 'danger',
        title: '云端上传失败',
        detail: msg,
      });
      return { ok: false, message: msg };
    } finally {
      setIsCloudSyncing(false);
    }
  }, [clearMockState, pushToast, setState, stateRef]);

  const pullCloudSyncNow = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const current = stateRef.current;
    setIsCloudSyncing(true);
    try {
      const res = await pullStateFromCloud(current.cloudSyncConfig);
      const nowIso = new Date().toISOString();

      if (!res.ok || !res.rawJson) {
        setState((prev) => ({
          ...prev,
          cloudSyncConfig: {
            ...prev.cloudSyncConfig,
            lastSyncAt: nowIso,
            lastSyncDirection: 'pull',
            lastSyncStatus: 'error',
            lastSyncMessage: res.message,
          },
        }));
        pushToast({
          kind: 'warning',
          title: '云端快照拉取失败',
          detail: res.message,
        });
        return { ok: false, message: res.message };
      }

      const parsed = parseImportedStateJson(res.rawJson, stateRef.current);
      if (!parsed.ok || !parsed.state) {
        const errMsg = parsed.error || '云端备份 JSON 结构校验未通过，已保留本机数据。';
        setState((prev) => ({
          ...prev,
          cloudSyncConfig: {
            ...prev.cloudSyncConfig,
            lastSyncAt: nowIso,
            lastSyncDirection: 'pull',
            lastSyncStatus: 'error',
            lastSyncMessage: errMsg,
          },
        }));
        pushToast({
          kind: 'danger',
          title: '云端快照解析失败',
          detail: errMsg,
        });
        return { ok: false, message: errMsg };
      }

      const successMsg = `${res.message} 已恢复 ${parsed.state.courses.length} 门课程、${parsed.state.nodes.length} 个知识点与 ${parsed.state.fullMockReports.length} 份全真模考记录。`;
      const restored: StudyAppState = {
        ...parsed.state,
        cloudSyncConfig: {
          ...parsed.state.cloudSyncConfig,
          lastSyncAt: nowIso,
          lastSyncDirection: 'pull',
          lastSyncStatus: 'ok',
          lastSyncMessage: successMsg,
        },
      };

      setState(restored);
      clearMockState();
      ambientAudioEngine.setVolume(restored.ambientVolume);

      pushToast({
        kind: 'success',
        title: '已从云端恢复学习档案',
        detail: successMsg,
      });
      return { ok: true, message: successMsg };
    } catch (err) {
      const msg = `云同步拉取异常：${err instanceof Error ? err.message : String(err)}`;
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        cloudSyncConfig: {
          ...prev.cloudSyncConfig,
          lastSyncAt: nowIso,
          lastSyncDirection: 'pull',
          lastSyncStatus: 'error',
          lastSyncMessage: msg,
        },
      }));
      pushToast({
        kind: 'danger',
        title: '云端恢复失败',
        detail: msg,
      });
      return { ok: false, message: msg };
    } finally {
      setIsCloudSyncing(false);
    }
  }, [pushToast]);

  const updateDailyContract = useCallback((patch: Partial<DailyContractConfig>) => {
    setState((prev) => {
      const nextTarget =
        typeof patch.morningVocabTarget === 'number' &&
        Number.isFinite(patch.morningVocabTarget)
          ? Math.max(5, Math.min(200, Math.round(patch.morningVocabTarget)))
          : prev.dailyContract.morningVocabTarget;
      const nextThreshold =
        typeof patch.memoryRescueThreshold === 'number' &&
        Number.isFinite(patch.memoryRescueThreshold)
          ? Math.max(40, Math.min(95, Math.round(patch.memoryRescueThreshold)))
          : prev.dailyContract.memoryRescueThreshold;

      return {
        ...prev,
        dailyContract: {
          ...prev.dailyContract,
          ...patch,
          morningVocabTarget: nextTarget,
          memoryRescueThreshold: nextThreshold,
        },
      };
    });
  }, []);

  const startMemoryRescueDrill = useCallback((): {
    launched: 'quiz' | 'flashcards' | 'none';
    count: number;
  } => {
    const current = stateRef.current;
    const thresholdPct = current.dailyContract.memoryRescueThreshold || 70;
    const rescue = computeMemoryRescueSummary(
      current.nodes,
      current.flashcards,
      thresholdPct
    );

    if (rescue.nodes.length > 0) {
      const nodeOrder = new Map(rescue.nodes.map((n, idx) => [n.id, idx]));
      const rescueCourseIds = new Set(rescue.nodes.map((n) => n.courseId));

      const directQuestions = current.questions
        .filter((q) => nodeOrder.has(q.nodeId))
        .sort((a, b) => {
          const idxDiff = (nodeOrder.get(a.nodeId) ?? 99) - (nodeOrder.get(b.nodeId) ?? 99);
          if (idxDiff !== 0) return idxDiff;
          const aObj = a.type === 'single' || a.type === 'multi' ? 0 : 1;
          const bObj = b.type === 'single' || b.type === 'multi' ? 0 : 1;
          return aObj - bObj;
        });

      const selected: Question[] = [];
      const seen = new Set<string>();
      for (const q of directQuestions) {
        if (seen.has(q.id)) continue;
        seen.add(q.id);
        selected.push(q);
        if (selected.length >= 4) break;
      }

      if (selected.length < 3) {
        const courseFallback = current.questions.filter(
          (q) => rescueCourseIds.has(q.courseId) && !seen.has(q.id)
        );
        for (const q of courseFallback) {
          seen.add(q.id);
          selected.push(q);
          if (selected.length >= 3) break;
        }
      }

      if (selected.length > 0) {
        const session: QuizSession = {
          id: makeId('quiz-rescue'),
          mode: 'mistake_drill',
          title: `FSRS 遗忘临界 3 分钟抢救测（${selected.length} 题）`,
          courseId: selected[0]?.courseId,
          nodeIds: Array.from(new Set(selected.map((q) => q.nodeId))),
          questions: selected,
          answers: {},
          passThreshold: current.supervision.passThreshold,
          startedAt: new Date().toISOString(),
          status: 'in_progress',
          triggerReason: `抢救 ${rescue.nodes.length} 个保持率低于 ${thresholdPct}% 的临界遗忘知识点（最低 ${rescue.lowestRetention}%）`,
        };
        if (!prepareQuizLaunch(session.title)) return { launched: 'none', count: 0 };
        setState((prev) => ({
          ...prev,
          activeQuiz: session,
        }));
        setExamSubTab('after_class');
        setActiveRoute('exam');
        pushToast({
          kind: 'warning',
          title: `已启动 FSRS 3 分钟记忆抢救测（${selected.length} 题）`,
          detail:
            rescue.flashcards.length > 0
              ? `锁定 ${rescue.nodes.length} 个临界遗忘知识点（最低 ${rescue.lowestRetention}%），另有 ${rescue.flashcards.length} 张闪卡待抢救。`
              : `锁定 ${rescue.nodes.length} 个保持率低于 ${thresholdPct}% 的核心知识点，完成即可拉回记忆曲线。`,
        });
        return { launched: 'quiz', count: rescue.totalCount };
      }
    }

    if (rescue.flashcards.length > 0) {
      setActiveRoute('flashcards');
      pushToast({
        kind: 'warning',
        title: `已直达 FSRS 闪卡抢救队列（${rescue.flashcards.length} 张）`,
        detail: `最低保持率 ${rescue.lowestRetention}%，立即过一遍这些临界遗忘词卡即可重建稳定度！`,
      });
      return { launched: 'flashcards', count: rescue.flashcards.length };
    }

    pushToast({
      kind: 'success',
      title: 'FSRS 记忆曲线状态健康',
      detail: `当前所有已学知识点与闪卡保持率均 ≥ ${thresholdPct}%，无需紧急抢救。`,
    });
    return { launched: 'none', count: 0 };
  }, [prepareQuizLaunch, pushToast, setActiveRoute, setExamSubTab]);

  const sendMemoryRescueNotificationNow = useCallback(async (): Promise<{
    ok: boolean;
    count: number;
    message: string;
  }> => {
    const current = stateRef.current;
    const thresholdPct = current.dailyContract.memoryRescueThreshold || 70;
    const rescue = computeMemoryRescueSummary(
      current.nodes,
      current.flashcards,
      thresholdPct
    );
    const now = new Date();
    const notifiedIso = now.toISOString();

    const payload =
      rescue.totalCount > 0
        ? {
            title: '青禾学律 · FSRS 记忆临界抢救提醒',
            body: `当前有 ${rescue.totalCount} 项已学内容保持率低于 ${thresholdPct}%（${rescue.nodes.length} 个知识点、${rescue.flashcards.length} 张闪卡，最低 ${rescue.lowestRetention}%），建议立即进行 3 分钟抢救！`,
            tag: 'qinghe-memory-rescue',
          }
        : {
            title: '青禾学律 · FSRS 记忆曲线巡检',
            body: `所有已学知识点与闪卡保持率均维持在 ${thresholdPct}% 以上，记忆状态健康，继续保持 28 考研节奏！`,
            tag: 'qinghe-memory-rescue',
          };

    let ok = false;
    try {
      const res = await desktopBridge.showDesktopNotification(payload);
      ok = Boolean(res?.ok);
    } catch {
      ok = false;
    }

    lastMemoryRescueNotifiedMsRef.current = now.getTime();
    setState((prev) => ({
      ...prev,
      dailyContract: {
        ...prev.dailyContract,
        lastMemoryRescueNotifiedAt: notifiedIso,
      },
    }));

    const message = ok
      ? rescue.totalCount > 0
        ? `已推送原生系统提醒：${rescue.totalCount} 项待抢救（最低保持率 ${rescue.lowestRetention}%）。`
        : '已推送原生系统记忆巡检通知：当前记忆曲线健康。'
      : '系统通知通道未授权或当前环境不支持原生弹窗，已在应用内同步提示。';

    pushToast({
      kind: ok ? 'success' : 'info',
      title: ok ? '遗忘抢救桌面提醒已发送' : '遗忘抢救提醒（应用内回退）',
      detail: ok ? payload.body : message,
    });

    return { ok, count: rescue.totalCount, message };
  }, [pushToast]);

  const testAiEngine = useCallback(async (): Promise<AiConnectionTestResult> => {
    const res = await testAiConnection(stateRef.current.aiConfig);
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      aiConfig: {
        ...applyAiAttributionToConfig(prev.aiConfig, res.attribution),
        lastTestedAt: nowIso,
        lastTestMessage: res.message,
      },
      lastAiAttribution: res.attribution ?? prev.lastAiAttribution,
    }));
    pushToast({
      kind: res.ok ? 'success' : 'warning',
      title: res.ok ? 'AI 智能体连通正常' : 'AI 连接测试未通过',
      detail: res.message,
    });
    return res;
  }, [pushToast]);

  const fetchAvailableAiModels = useCallback(async (): Promise<{
    ok: boolean;
    models: DiscoveredModelOption[];
    message: string;
  }> => {
    setIsFetchingModels(true);
    try {
      const res = await fetchAvailableModels(stateRef.current.aiConfig);
      if (res.ok && res.models.length > 0) {
        setState((prev) => ({
          ...prev,
          aiConfig: {
            ...prev.aiConfig,
            discoveredModels: res.models,
          },
        }));
        pushToast({
          kind: 'success',
          title: `已拉取 ${res.models.length} 个最新可用模型`,
          detail: res.message,
        });
      } else {
        pushToast({
          kind: 'warning',
          title: '拉取可用模型未成功',
          detail: res.message,
        });
      }
      return res;
    } finally {
      setIsFetchingModels(false);
    }
  }, [pushToast]);

  const autoProbeAiModel = useCallback(
    async (
      onProgress?: (step: GeminiProbeStepResult, index: number, total: number) => void
    ): Promise<GeminiAutoProbeResult> => {
      const currentAi = stateRef.current.aiConfig;
      if (currentAi.provider !== 'gemini_api') {
        const res: GeminiAutoProbeResult = {
          ok: false,
          discoveredCount: 0,
          tested: [],
          message: '一键自动探通仅适用于 Gemini API 模式。',
        };
        pushToast({
          kind: 'info',
          title: '当前未启用 Gemini API',
          detail: res.message,
        });
        return res;
      }

      setIsProbingModels(true);
      try {
        const result = await probeWorkingGeminiModel(
          currentAi,
          currentAi.discoveredModels,
          onProgress
        );
        const nowIso = new Date().toISOString();

        if (result.ok && result.selectedModel) {
          const hitStep = result.tested.find((s) => s.ok);
          const nextPrimary = result.selectedModel;
          const attribution: AiRuntimeAttribution = {
            engine: 'gemini_api',
            model: nextPrimary,
            isLiveExternal: true,
            latencyMs: hitStep?.latencyMs,
            timestamp: nowIso,
          };

          setState((prev) => {
            const existingFallback = prev.aiConfig.geminiFallbackModel?.trim();
            const nextFallback =
              existingFallback &&
              existingFallback.toLowerCase() !== nextPrimary.toLowerCase()
                ? existingFallback
                : result.fallbackModel || '';
            return {
              ...prev,
              aiConfig: {
                ...prev.aiConfig,
                geminiModel: nextPrimary,
                geminiFallbackModel: nextFallback,
                connectionStatus: 'connected',
                lastVerifiedModel: nextPrimary,
                lastVerifiedAt: nowIso,
                lastTestedAt: nowIso,
                lastTestMessage: result.message,
                lastLatencyMs: hitStep?.latencyMs,
                lastErrorMessage: undefined,
                ...(result.discoveredModels && result.discoveredModels.length > 0
                  ? { discoveredModels: result.discoveredModels }
                  : {}),
              },
              lastAiAttribution: attribution,
            };
          });

          pushToast({
            kind: 'success',
            title: `已自动锁定可用模型：${nextPrimary}`,
            detail: result.message,
          });
        } else {
          setState((prev) => ({
            ...prev,
            aiConfig: {
              ...prev.aiConfig,
              connectionStatus: 'error',
              lastTestedAt: nowIso,
              lastTestMessage: result.message,
              lastErrorMessage: result.message,
              ...(result.discoveredModels && result.discoveredModels.length > 0
                ? { discoveredModels: result.discoveredModels }
                : {}),
            },
          }));

          pushToast({
            kind: 'warning',
            title: '自动探通未命中可用模型',
            detail: result.message,
          });
        }

        return result;
      } finally {
        setIsProbingModels(false);
      }
    },
    [pushToast]
  );

  const runAiDiagnostic = useCallback(
    async (customPrompt?: string): Promise<AiDiagnosticResult> => {
      setIsRunningDiagnostic(true);
      try {
        const result = await runLiveAiDiagnostic(
          stateRef.current.aiConfig,
          customPrompt
        );
        setLastDiagnosticResult(result);
        setState((prev) => ({
          ...prev,
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution,
        }));
        pushToast({
          kind: result.ok ? 'success' : 'danger',
          title: result.ok
            ? result.attribution.isLiveExternal
              ? `真实 ${result.attribution.model} 响应成功`
              : '内置离线引擎自检正常'
            : '实测对话调用失败（未走真实外部 AI）',
          detail: result.ok
            ? `耗时 ${result.attribution.latencyMs ?? 0} ms · HTTP ${result.httpStatus ?? 200}`
            : result.errorMessage || '请检查 API Key、模型 ID 或网络代理配置。',
        });
        return result;
      } finally {
        setIsRunningDiagnostic(false);
      }
    },
    [pushToast]
  );

  return useMemo(
    () => ({
      isMonitoring,
      isSimulatingDistraction,
      isFetchingModels,
      isProbingModels,
      isRunningDiagnostic,
      isSendingWebhook,
      isCloudSyncing,
      systemIdleSeconds,
      isIdlePaused,
      eyeCareReminderOpen,
      eyeCareCompletedMinutes,
      triggerEyeCareReminder,
      dismissEyeCareReminder,
      lastDiagnosticResult,
      browserBridgeStatus,
      clearIdleAndDiagState,
      triggerExamLock,
      unlockExamLock,
      emergencyEscapeLock,
      retryExamLockWithVariants,
      startMonitoring,
      stopMonitoring,
      setAutoLaunch,
      toggleHostsBlock,
      startFocusTask,
      startQuickFocus,
      pauseFocus,
      resumeFocus,
      resumeFromIdlePause,
      stopFocus,
      simulateDistraction,
      simulateBilibiliStudyAllowed,
      cancelSimulatedDistraction,
      updateSettings,
      updateAiConfig,
      updateWebhookConfig,
      sendTestWebhook,
      sendDailyWebhookReport,
      updateCloudSyncConfig,
      pushCloudSyncNow,
      pullCloudSyncNow,
      updateDailyContract,
      startMemoryRescueDrill,
      sendMemoryRescueNotificationNow,
      testAiEngine,
      fetchAvailableAiModels,
      autoProbeAiModel,
      runAiDiagnostic,
      refreshBrowserBridgeStatus,
      regenerateBrowserBridgeToken,
    }),
    [
      isMonitoring,
      isSimulatingDistraction,
      isFetchingModels,
      isProbingModels,
      isRunningDiagnostic,
      isSendingWebhook,
      isCloudSyncing,
      systemIdleSeconds,
      isIdlePaused,
      eyeCareReminderOpen,
      eyeCareCompletedMinutes,
      triggerEyeCareReminder,
      dismissEyeCareReminder,
      lastDiagnosticResult,
      browserBridgeStatus,
      clearIdleAndDiagState,
      triggerExamLock,
      unlockExamLock,
      emergencyEscapeLock,
      retryExamLockWithVariants,
      startMonitoring,
      stopMonitoring,
      setAutoLaunch,
      toggleHostsBlock,
      startFocusTask,
      startQuickFocus,
      pauseFocus,
      resumeFocus,
      resumeFromIdlePause,
      stopFocus,
      simulateDistraction,
      simulateBilibiliStudyAllowed,
      cancelSimulatedDistraction,
      updateSettings,
      updateAiConfig,
      updateWebhookConfig,
      sendTestWebhook,
      sendDailyWebhookReport,
      updateCloudSyncConfig,
      pushCloudSyncNow,
      pullCloudSyncNow,
      updateDailyContract,
      startMemoryRescueDrill,
      sendMemoryRescueNotificationNow,
      testAiEngine,
      fetchAvailableAiModels,
      autoProbeAiModel,
      runAiDiagnostic,
      refreshBrowserBridgeStatus,
      regenerateBrowserBridgeToken,
    ]
  );
}
