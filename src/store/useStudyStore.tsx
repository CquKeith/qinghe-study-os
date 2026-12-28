import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { decomposeCourseSyllabus } from '../services/aiAgent';
import {
  applyWeeklyCoachPatchToState,
  undoWeeklyCoachPatchFromState,
} from '../services/ai/weeklyCoach';
import { ambientAudioEngine } from '../services/ambientAudio';
import { desktopBridge } from '../services/desktopBridge';
import { isNodeDue } from '../services/fsrs';
import {
  applyLanCompanionMutations,
  buildLanCompanionSnapshot,
} from '../services/lanCompanionSync';
import {
  calculateWorkloadMetrics,
  daysBetween,
  formatDateKey,
  generateDailySchedule,
  getSevenDayWorkload,
  rebalanceFromExamReport,
  rescheduleOverdueTasks,
  scheduleCourseNodes,
} from '../services/planner';
import {
  hasMeaningfulUserProgress,
  loadPersistedState,
  savePersistedState,
  trySavePersistedState,
} from '../services/storage';
import type {
  ActiveRoute,
  AmbientSoundType,
  BotanicalSpecies,
  Course,
  CourseImportInput,
  CourseImportResult,
  DashboardMode,
  GreenhouseViewMode,
  HudStatePayload,
  LanCompanionApplyResult,
  LanCompanionSyncBatchEvent,
  MemoryRescueSummary,
  ScreenSnipPayload,
  StudyAppState,
  StudyTask,
  ThemeMode,
  ToastMessage,
  UiDensityMode,
  WeeklyCoachReport,
} from '../types';
import { useAssessmentQuizSlice } from './slices/assessmentQuizSlice';
import {
  buildLanFsrsDueSnapshot,
  useFlashcardsFeynmanSlice,
} from './slices/flashcardsFeynmanSlice';
import { useProfileBackupSlice } from './slices/profileBackupSlice';
import {
  applyAiAttributionToConfig,
  computeMemoryRescueSummary,
  createInitialSeedWithHonestAi,
  makeId,
  patchHeatmapDay,
  updateStreakOnActivity,
  upsertDailyStat,
  type ExamLockViewModel,
  type ExamSubTab,
  type QuizSubmissionInput,
} from './slices/storeHelpers';
import type { StudyContextValue } from './slices/studyContextTypes';
import { useSupervisionSyncSlice } from './slices/supervisionSyncSlice';
import { useVaultRagArsenalSlice } from './slices/vaultRagArsenalSlice';

export type {
  ExamLockViewModel,
  ExamSubTab,
  QuizSubmissionInput,
  StudyContextValue,
};

const StudyContext = createContext<StudyContextValue | null>(null);

export const StudyProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<StudyAppState>(() =>
    createInitialSeedWithHonestAi()
  );
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const isHydrated = loadStatus === 'ready';
  const [saveFailed, setSaveFailed] = useState(false);
  const [todayKey, setTodayKey] = useState(() => formatDateKey());
  const [platform, setPlatform] = useState('web');
  const [isGeneratingCourse, setIsGeneratingCourse] = useState(false);

  const [activeRoute, setActiveRouteState] = useState<ActiveRoute>('dashboard');
  const [examSubTab, setExamSubTabState] = useState<ExamSubTab>('after_class');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [floatingHudOpen, setFloatingHudOpen] = useState(false);
  const [focusStudioOpen, setFocusStudioOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [pendingSnipCapture, setPendingSnipCapture] =
    useState<ScreenSnipPayload | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const clearToasts = useCallback(() => {
    setToasts([]);
  }, []);

  const setActiveRoute = useCallback((route: ActiveRoute) => {
    setActiveRouteState(route);
    setToasts([]);
  }, []);

  const setExamSubTab = useCallback((tab: ExamSubTab) => {
    setExamSubTabState(tab);
    setToasts([]);
  }, []);

  const isElectron = useMemo(() => desktopBridge.isElectron(), []);
  const stateRef = useRef(state);
  stateRef.current = state;
  const platformRef = useRef(platform);
  platformRef.current = platform;

  const lastToastByTitleRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id' | 'createdAt'>) => {
      const now = Date.now();
      const dedupeKey = toast.title.trim();
      const prevTs = lastToastByTitleRef.current.get(dedupeKey);
      if (typeof prevTs === 'number' && now - prevTs < 2000) {
        return;
      }
      lastToastByTitleRef.current.set(dedupeKey, now);
      if (lastToastByTitleRef.current.size > 32) {
        for (const [k, ts] of lastToastByTitleRef.current.entries()) {
          if (now - ts >= 5000) {
            lastToastByTitleRef.current.delete(k);
          }
        }
      }

      const id = makeId('toast');
      const item: ToastMessage = { ...toast, id, createdAt: now };
      setToasts((prev) => [...prev.slice(-3), item]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  // ============================================================================
  // Core Curriculum, Planner, Appearance & Ambient Audio Actions
  // ============================================================================

  const toggleFloatingHud = useCallback(
    async (open?: boolean) => {
      const target = typeof open === 'boolean' ? open : !floatingHudOpen;
      const res = await desktopBridge.toggleFloatingHud(target);
      setFloatingHudOpen(res.open);
    },
    [floatingHudOpen]
  );

  const addCustomCourse = useCallback(
    async (input: CourseImportInput): Promise<CourseImportResult> => {
      setIsGeneratingCourse(true);
      try {
        const result = await decomposeCourseSyllabus(input, stateRef.current.aiConfig);
        const scheduledTasks = scheduleCourseNodes(
          result.course,
          result.nodes,
          stateRef.current.tasks,
          stateRef.current.supervision.dailyBudgetMinutes,
          formatDateKey()
        );

        setState((prev) => ({
          ...prev,
          courses: [...prev.courses, result.course],
          nodes: [...prev.nodes, ...result.nodes],
          questions: [...prev.questions, ...result.questions],
          tasks: [...prev.tasks, ...scheduledTasks],
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution ?? prev.lastAiAttribution,
        }));

        setSelectedCourseId(result.course.id);
        pushToast({
          kind: result.attribution?.fallbackReason ? 'warning' : 'success',
          title: `《${result.course.shortName}》已智能拆解并排期`,
          detail: result.attribution?.isLiveExternal
            ? `由真实 ${result.attribution.model} 拆解：生成 ${result.nodes.length} 个专题、${result.questions.length} 道题并排入 ${scheduledTasks.length} 项任务。`
            : `生成 ${result.nodes.length} 个考研专题、${result.questions.length} 道配套题，并自动排入 ${scheduledTasks.length} 项任务。`,
        });
        return result;
      } finally {
        setIsGeneratingCourse(false);
      }
    },
    [pushToast]
  );

  const updateNodeNotes = useCallback((nodeId: string, notes: string) => {
    setState((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, notes } : n)),
    }));
  }, []);

  const appendNoteToNode = useCallback(
    (nodeId: string, noteBlock: string) => {
      const trimmed = noteBlock.trim();
      if (!trimmed) return;
      const targetNode = stateRef.current.nodes.find((n) => n.id === nodeId);
      setState((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const existing = (n.notes || '').trim();
          const nextNotes = existing ? `${existing}\n\n${trimmed}` : trimmed;
          return { ...n, notes: nextNotes };
        }),
      }));
      pushToast({
        kind: 'success',
        title: '已写入知识点笔记',
        detail: targetNode
          ? `已追加至「${targetNode.title}」个人笔记区并自动本地保存。`
          : '已追加至目标知识点笔记区。',
      });
    },
    [pushToast]
  );

  const updateCourse = useCallback((courseId: string, patch: Partial<Course>) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c)),
    }));
  }, []);

  const deleteCourse = useCallback(
    (courseId: string) => {
      setState((prev) => ({
        ...prev,
        courses: prev.courses.filter((c) => c.id !== courseId),
        nodes: prev.nodes.filter((n) => n.courseId !== courseId),
        tasks: prev.tasks.filter((t) => t.courseId !== courseId),
        questions: prev.questions.filter((q) => q.courseId !== courseId),
        mistakes: prev.mistakes.filter((m) => m.courseId !== courseId),
      }));
      pushToast({
        kind: 'info',
        title: '课程已移除',
        detail: '关联知识点与未完成排期任务已同步清理。',
      });
    },
    [pushToast]
  );

  const generateSchedule = useCallback(
    (horizonDays = 7, dailyBudgetMinutes?: number) => {
      const current = stateRef.current;
      const supervision = dailyBudgetMinutes === undefined
        ? current.supervision
        : { ...current.supervision, dailyBudgetMinutes };
      const res = generateDailySchedule(
        current.courses,
        current.nodes,
        current.mistakes,
        current.tasks,
        supervision,
        formatDateKey(),
        horizonDays,
        current.studentProfile.studyStage
      );
      setState((prev) => ({ ...prev, supervision, tasks: res.tasks }));
      pushToast({
        kind: res.addedCount > 0 ? 'success' : 'info',
        title: '学习计划已更新',
        detail: res.summary,
      });
      return { addedCount: res.addedCount, summary: res.summary };
    },
    [pushToast]
  );

  const rescheduleOverdue = useCallback((budgetMinutes: number, earliestMinute: number) => {
    const current = stateRef.current;
    const res = rescheduleOverdueTasks(
      current.tasks,
      Math.min(budgetMinutes, current.supervision.dailyBudgetMinutes),
      formatDateKey(),
      earliestMinute,
      current.activeQuiz?.status === 'completed' ? undefined : current.activeQuiz?.taskId
    );
    if (res.movedCount) setState((prev) => prev.tasks === current.tasks ? { ...prev, tasks: res.tasks } : prev);
    pushToast({
      kind: res.movedCount > 0 ? 'success' : 'info',
      title: '补学计划',
      detail: res.summary,
    });
    return { movedCount: res.movedCount, summary: res.summary };
  }, [pushToast]);

  const addManualTask = useCallback(
    (task: Omit<StudyTask, 'id' | 'status' | 'actualMinutes'>) => {
      const created: StudyTask = {
        ...task,
        id: makeId('task-manual'),
        status: 'pending',
        actualMinutes: 0,
      };
      setState((prev) => {
        if (task.reviewQuestionIds?.length && prev.tasks.some(t =>
          t.date === task.date && t.status !== 'skipped' && t.reviewQuestionIds?.length
        )) return prev;
        return { ...prev, tasks: [...prev.tasks, created] };
      });
      pushToast({
        kind: 'success',
        title: '已添加学习任务',
        detail: `${created.title}（${created.plannedMinutes} 分钟）`,
      });
    },
    [pushToast]
  );

  const toggleTaskComplete = useCallback((taskId: string) => {
    const tKey = formatDateKey();
    setState((prev) => {
      const target = prev.tasks.find((t) => t.id === taskId);
      if (!target) return prev;
      const nextDone = target.status !== 'completed';
      const nextTasks = prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: nextDone ? ('completed' as const) : ('pending' as const),
              completedAt: nextDone ? new Date().toISOString() : undefined,
              actualMinutes: nextDone
                ? Math.max(t.actualMinutes, t.plannedMinutes)
                : t.actualMinutes,
            }
          : t
      );
      const completedToday = nextTasks.filter(
        (t) => t.date === tKey && t.status === 'completed'
      ).length;
      const nextStats = upsertDailyStat(
        prev.dailyStats,
        tKey,
        {
          targetMinutes: prev.supervision.dailyBudgetMinutes,
          tasksPlanned: nextTasks.filter((t) => t.date === tKey).length,
        },
        (d) => ({ ...d, tasksCompleted: completedToday })
      );
      const nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
        setTasksDone: completedToday,
      });
      const nextProfile = updateStreakOnActivity(
        prev.studentProfile,
        prev.heatmapHistory,
        nextHeatmap,
        tKey
      );
      return {
        ...prev,
        studentProfile: nextProfile,
        tasks: nextTasks,
        dailyStats: nextStats,
        heatmapHistory: nextHeatmap,
      };
    });
  }, []);

  const skipTask = useCallback((taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId ? { ...t, status: 'skipped' as const } : t
      ),
    }));
  }, []);

  const applyExamRebalance = useCallback(
    (reportId: string): string[] => {
      const current = stateRef.current;
      const report = current.examReports.find((r) => r.id === reportId);
      if (!report) return [];

      const res = rebalanceFromExamReport(
        report,
        current.courses,
        current.nodes,
        current.tasks,
        current.supervision.dailyBudgetMinutes,
        formatDateKey()
      );

      setState((prev) => ({
        ...prev,
        courses: res.courses,
        tasks: res.tasks,
        examReports: prev.examReports.map((r) =>
          r.id === reportId ? { ...r, planAdjustments: res.adjustments } : r
        ),
      }));

      pushToast({
        kind: 'success',
        title: '已根据考情薄弱点重排下阶段计划',
        detail: res.adjustments[0] || '已完成学科权重与薄弱节点定向排期。',
      });
      return res.adjustments;
    },
    [pushToast]
  );

  const setDashboardMode = useCallback((mode: DashboardMode) => {
    setState((prev) =>
      prev.dashboardMode === mode ? prev : { ...prev, dashboardMode: mode }
    );
  }, []);

  const setUiDensityMode = useCallback(
    (mode: UiDensityMode) => {
      setState((prev) =>
        (prev.uiDensityMode ?? 'pro') === mode
          ? prev
          : { ...prev, uiDensityMode: mode }
      );
      pushToast({
        kind: 'info',
        title:
          mode === 'clean'
            ? '已切换至清爽日常模式'
            : '已切换至全功能专业模式',
        detail:
          mode === 'clean'
            ? '低频进阶实验室与展示入口已温和收起，聚焦核心计划、背词与刷题；随时可一键展开。'
            : '已完整展开全部 3D/实验图谱实验室、南大复试舱与全维学情入口。',
      });
    },
    [pushToast]
  );

  const receiveSnipCapture = useCallback(
    (payload: ScreenSnipPayload) => {
      setPendingSnipCapture(payload);
      setActiveRoute('exam');
      setExamSubTab('mistakes');
      pushToast({
        kind: 'success',
        title: '已捕获截屏题目图片',
        detail: '已自动切至「测评与错题」，可直接一键收进错题本或启动多模态 AI 解析。',
      });
    },
    [pushToast, setActiveRoute, setExamSubTab]
  );

  const clearPendingSnipCapture = useCallback(() => {
    setPendingSnipCapture(null);
  }, []);

  const triggerScreenSnipCapture = useCallback(
    async (suggestedTarget?: 'paper_mistake' | 'scratchpad_grade') => {
      if (stateRef.current.focus.examLockActive) {
        pushToast({
          kind: 'warning',
          title: '随堂考锁屏期间已禁用截屏收题',
          detail: '请先完成当前随堂考解锁后再使用全局截屏收题。',
        });
        return { ok: false, message: '随堂考锁屏期间已禁用截屏收题。' };
      }
      const res = await desktopBridge.triggerScreenSnip(suggestedTarget);
      if (!res.ok && !res.canceled && res.message) {
        pushToast({
          kind: 'info',
          title: '随手截屏收题提示',
          detail: res.message,
        });
      }
      return res;
    },
    [pushToast]
  );

  const setBotanicalSpecies = useCallback((species: BotanicalSpecies) => {
    setState((prev) =>
      prev.botanicalSpecies === species
        ? prev
        : { ...prev, botanicalSpecies: species }
    );
  }, []);

  const setRender3dEnabled = useCallback((enabled: boolean) => {
    setState((prev) =>
      (prev.render3dEnabled ?? true) === enabled
        ? prev
        : { ...prev, render3dEnabled: enabled }
    );
  }, []);

  const setGreenhouseViewMode = useCallback((mode: GreenhouseViewMode) => {
    setState((prev) =>
      (prev.greenhouseViewMode ?? '2d') === mode
        ? prev
        : { ...prev, greenhouseViewMode: mode }
    );
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setState((prev) => {
      if (prev.theme === mode) return prev;
      const next = { ...prev, theme: mode };
      stateRef.current = next;
      if (isHydrated) {
        void savePersistedState(next);
      }
      return next;
    });
  }, [isHydrated]);

  const toggleTheme = useCallback(() => {
    setState((prev) => {
      const next: StudyAppState = {
        ...prev,
        theme: prev.theme === 'dark' ? 'light' : 'dark',
      };
      stateRef.current = next;
      if (isHydrated) {
        void savePersistedState(next);
      }
      return next;
    });
  }, [isHydrated]);

  const setAmbientSound = useCallback((type: AmbientSoundType) => {
    const vol = stateRef.current.ambientVolume;
    if (type === 'off') {
      ambientAudioEngine.stop();
    } else {
      ambientAudioEngine.play(type, vol);
    }
    setState((prev) => ({
      ...prev,
      ambientSound: type,
    }));
  }, []);

  const setAmbientVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.45));
    ambientAudioEngine.setVolume(clamped);
    setState((prev) => ({
      ...prev,
      ambientVolume: clamped,
    }));
  }, []);

  // ============================================================================
  // Compose 5 Zero-Cycle Domain Slices
  // ============================================================================

  const triggerExamLockRef = useRef<
    (reason?: string, appName?: string, windowTitle?: string) => void
  >(() => {});

  const assessmentSlice = useAssessmentQuizSlice({
    stateRef,
    setState,
    pushToast,
    clearToasts,
    setActiveRoute,
    setExamSubTab,
    triggerExamLockRef,
  });

  const vaultSlice = useVaultRagArsenalSlice({
    prepareQuizLaunch: assessmentSlice.prepareQuizLaunch,
    state,
    stateRef,
    setState,
    isHydrated,
    pushToast,
    selectedCourseId,
    setSelectedCourseId,
    setIsGeneratingCourse,
    setActiveRoute,
    setExamSubTab,
    addCustomCourse,
  });

  const supervisionSlice = useSupervisionSyncSlice({
    prepareQuizLaunch: assessmentSlice.prepareQuizLaunch,
    state,
    stateRef,
    platformRef,
    setState,
    isHydrated,
    pushToast,
    setActiveRoute,
    setExamSubTab,
    clearMockState: assessmentSlice.clearMockState,
  });

  triggerExamLockRef.current = supervisionSlice.triggerExamLock;

  const onResetTransientState = useCallback(
    (opts: { clearExtraScenarios: boolean; clearWebVault: boolean }) => {
      supervisionSlice.clearIdleAndDiagState();
      assessmentSlice.clearMockState();
      if (opts.clearExtraScenarios) {
        vaultSlice.clearExtraScenarios();
      }
      if (opts.clearWebVault) {
        vaultSlice.clearWebVaultFiles();
      }
    },
    [
      assessmentSlice.clearMockState,
      supervisionSlice.clearIdleAndDiagState,
      vaultSlice.clearExtraScenarios,
      vaultSlice.clearWebVaultFiles,
    ]
  );

  const profileSlice = useProfileBackupSlice({
    stateRef,
    setState,
    pushToast,
    setSelectedCourseId,
    onResetTransientState,
  });

  const flashcardsSlice = useFlashcardsFeynmanSlice({
    state,
    stateRef,
    setState,
    pushToast,
  });

  const applyPhoneFsrsReviewsRef = useRef(flashcardsSlice.applyPhoneFsrsReviews);
  applyPhoneFsrsReviewsRef.current = flashcardsSlice.applyPhoneFsrsReviews;

  useEffect(() => {
    const unsubscribe = desktopBridge.onLanFsrsReviewed((payload) => {
      if (payload && Array.isArray(payload.reviews) && payload.reviews.length > 0) {
        applyPhoneFsrsReviewsRef.current(payload.reviews);
      }
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    const timer = setTimeout(() => {
      const snapshot = buildLanFsrsDueSnapshot(stateRef.current);
      void desktopBridge.syncLanFsrsDueCards(snapshot).catch(() => undefined);
    }, 120);
    return () => clearTimeout(timer);
  }, [
    isHydrated,
    todayKey,
    state.flashcards,
    state.vocabReviewedToday,
    state.dailyVocabGoal,
    state.studentProfile.streakDays,
  ]);

  const refreshPreSwitchBackupRef = useRef(profileSlice.refreshPreSwitchBackupFlag);
  refreshPreSwitchBackupRef.current = profileSlice.refreshPreSwitchBackupFlag;

  // ============================================================================
  // Lifecycle Hydration, Debounced Persistence, Theme & Audio Cleanup
  // ============================================================================

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [normalizedLoaded, plat] = await Promise.all([
          loadPersistedState(),
          desktopBridge.getPlatform().catch(() => 'web'),
        ]);
        if (!alive) return;
        setPlatform(plat);
        refreshPreSwitchBackupRef.current();
        if (normalizedLoaded) {
          setState(normalizedLoaded);
          ambientAudioEngine.setVolume(normalizedLoaded.ambientVolume);
          if (normalizedLoaded.courses.length > 0) {
            setSelectedCourseId(normalizedLoaded.courses[0].id);
          }
          if (desktopBridge.isElectron() && normalizedLoaded.localVaultPath) {
            void desktopBridge
              .scanLocalFolder(normalizedLoaded.localVaultPath)
              .then((scanRes) => {
                if (!alive || !scanRes.ok) return;
                setState((prev) =>
                  prev.localVaultPath === normalizedLoaded.localVaultPath
                    ? {
                        ...prev,
                        localVaultFiles: scanRes.files,
                        localVaultSyncedAt: scanRes.scannedAt,
                      }
                    : prev
                );
              })
              .catch(() => undefined);
          }
        } else {
          ambientAudioEngine.setVolume(stateRef.current.ambientVolume);
          setSelectedCourseId((prev) => prev ?? stateRef.current.courses[0]?.id ?? null);
        }
        setLoadStatus('ready');
      } catch {
        // Never let the initial seed autosave over an unreadable archive.
        if (alive) setLoadStatus('failed');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    const refreshDate = () => {
      const dateKey = formatDateKey();
      if (dateKey === todayKey) return;
      setTodayKey(dateKey);
      setState((prev) => ({
        ...prev,
        // An open page's counter belongs to the previous day, even if it just autosaved.
        vocabReviewedToday: prev.heatmapHistory[dateKey]?.vocabDone ?? 0,
      }));
    };
    refreshDate();
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(refreshDate, midnight.getTime() - now.getTime());
    window.addEventListener('focus', refreshDate);
    document.addEventListener('visibilitychange', refreshDate);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refreshDate);
      document.removeEventListener('visibilitychange', refreshDate);
    };
  }, [isHydrated, todayKey]);

  const pendingSaveRef = useRef(false);
  const persistLatest = useCallback(async () => {
    pendingSaveRef.current = false;
    const snapshot = stateRef.current;
    const saved = await trySavePersistedState(snapshot);
    if (snapshot === stateRef.current) {
      pendingSaveRef.current = !saved;
      setSaveFailed(!saved);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    pendingSaveRef.current = true;
    const timer = setTimeout(persistLatest, 220);
    return () => clearTimeout(timer);
  }, [state, isHydrated, persistLatest]);

  useEffect(() => {
    if (!isHydrated || typeof window === 'undefined') return;
    const flushPendingSave = () => {
      if (!pendingSaveRef.current) return;
      void persistLatest();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    };
    window.addEventListener('pagehide', flushPendingSave);
    window.addEventListener('beforeunload', flushPendingSave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushPendingSave);
      window.removeEventListener('beforeunload', flushPendingSave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isHydrated, persistLatest]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.style.colorScheme = state.theme;
  }, [state.theme]);

  useEffect(() => {
    return () => {
      ambientAudioEngine.stop();
    };
  }, []);

  // ============================================================================
  // Derived Selectors & HUD Sync
  // ============================================================================

  const daysUntilExam = useMemo(() => {
    const target = state.studentProfile.examTargetDate || '2027-12-18';
    return Math.max(0, daysBetween(todayKey, target));
  }, [state.studentProfile.examTargetDate, todayKey]);

  const isSettingsLocked = useMemo(
    () =>
      Boolean(
        state.supervision.strictLockDuringFocus &&
          (state.focus.isActive || state.focus.examLockActive)
      ),
    [
      state.supervision.strictLockDuringFocus,
      state.focus.isActive,
      state.focus.examLockActive,
    ]
  );

  const todayTasks = useMemo(
    () => state.tasks.filter((t) => t.date === todayKey && t.status !== 'skipped'),
    [state.tasks, todayKey]
  );

  const overdueTasks = useMemo(
    () =>
      state.tasks.filter(
        (t) =>
          t.status === 'overdue' ||
          (t.date < todayKey && t.status !== 'completed' && t.status !== 'skipped')
      ),
    [state.tasks, todayKey]
  );

  const unresolvedMistakes = useMemo(
    () => state.mistakes.filter((m) => !m.resolved),
    [state.mistakes]
  );

  const dueNodes = useMemo(
    () =>
      state.nodes.filter(
        (n) => n.fsrs.state !== 'new' && n.fsrs.reps > 0 && isNodeDue(n)
      ),
    [state.nodes, todayKey]
  );

  const hasRealStudyProgress = useMemo(
    () => state.profileMode === 'formal' && hasMeaningfulUserProgress(state),
    [state]
  );

  const todayWorkload = useMemo(
    () =>
      calculateWorkloadMetrics(
        state.tasks,
        state.nodes,
        state.mistakes,
        state.supervision.dailyBudgetMinutes,
        todayKey
      ),
    [
      state.tasks,
      state.nodes,
      state.mistakes,
      state.supervision.dailyBudgetMinutes,
      todayKey,
    ]
  );

  const sevenDayWorkload = useMemo(
    () =>
      getSevenDayWorkload(
        state.tasks,
        state.supervision.dailyBudgetMinutes,
        todayKey
      ),
    [state.tasks, state.supervision.dailyBudgetMinutes, todayKey]
  );

  const nextExamCourse = useMemo(() => {
    const withExams = state.courses
      .filter((c) => c.examDate && daysBetween(todayKey, c.examDate) >= 0)
      .sort((a, b) => (a.examDate || '').localeCompare(b.examDate || ''));
    return withExams[0] || state.courses[0] || null;
  }, [state.courses, todayKey]);

  const examLock: ExamLockViewModel = useMemo(
    () => ({
      active: state.focus.examLockActive,
      reason: state.focus.examLockReason,
      appName: state.focus.examLockAppName ?? null,
      windowTitle: state.focus.examLockWindowTitle ?? null,
      triggeredAt: state.focus.examLockTriggeredAt ?? null,
      questionCount: state.focus.examLockQuestionCount,
      passThreshold: state.supervision.passThreshold,
      session: state.examLockQuiz,
    }),
    [state.focus, state.supervision.passThreshold, state.examLockQuiz]
  );

  const morningContractDone = useMemo(() => {
    const target = Math.max(1, state.dailyContract.morningVocabTarget || 15);
    return (
      state.dailyContract.lastMorningCompletedDate === todayKey ||
      state.vocabReviewedToday >= target
    );
  }, [
    state.dailyContract.lastMorningCompletedDate,
    state.dailyContract.morningVocabTarget,
    state.vocabReviewedToday,
    todayKey,
  ]);

  const eveningContractDone = useMemo(() => {
    return (
      state.dailyContract.lastEveningCompletedDate === todayKey ||
      (state.heatmapHistory[todayKey]?.quizzesDone ?? 0) > 0 ||
      state.examReports.some((r) => r.date === todayKey)
    );
  }, [
    state.dailyContract.lastEveningCompletedDate,
    state.heatmapHistory,
    state.examReports,
    todayKey,
  ]);

  const memoryRescueItems = useMemo<MemoryRescueSummary>(
    () =>
      computeMemoryRescueSummary(
        state.nodes,
        state.flashcards,
        state.dailyContract.memoryRescueThreshold
      ),
    [state.nodes, state.flashcards, state.dailyContract.memoryRescueThreshold, todayKey]
  );

  const hudPayload: HudStatePayload = useMemo(() => {
    const activeCourse = state.courses.find((c) => c.id === state.focus.courseId);
    const totalCount = todayTasks.length;
    const doneCount = todayTasks.filter((t) => t.status === 'completed').length;
    const todayProgressPct =
      totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

    return {
      isActive: state.focus.isActive,
      isPaused: state.focus.isPaused,
      taskTitle: state.focus.taskTitle,
      courseName: activeCourse?.shortName || '28考研督学',
      elapsedSeconds: state.focus.elapsedSeconds,
      targetMinutes: state.focus.targetMinutes,
      supervisionLevel: state.supervision.level,
      isDistracted: state.focus.isDistracted,
      distractionSeconds: state.focus.distractionStreakSeconds,
      graceSeconds: state.supervision.distractionGraceSeconds,
      examLockActive: state.focus.examLockActive,
      currentAppName: state.focus.lastActiveWindow?.appName,
      todayProgressPct,
    };
  }, [state.courses, state.focus, state.supervision, todayTasks]);

  useEffect(() => {
    if (!isHydrated) return;
    void desktopBridge.syncHudState(hudPayload);
  }, [hudPayload, isHydrated]);

  // ============================================================================
  // v3.10.0 LAN Companion Bidirectional Sync, Tray Actions & AI Weekly Coach
  // ============================================================================

  const seenCompanionMutationIdsRef = useRef<Set<string>>(new Set());

  const applyLanCompanionSyncBatch = useCallback(
    (batch: LanCompanionSyncBatchEvent): LanCompanionApplyResult => {
      const current = stateRef.current;
      const { nextMistakes, nextTasks, result, updatedSeenIds } =
        applyLanCompanionMutations(
          current,
          batch,
          seenCompanionMutationIdsRef.current
        );
      for (const id of updatedSeenIds) {
        seenCompanionMutationIdsRef.current.add(id);
      }
      if (seenCompanionMutationIdsRef.current.size > 500) {
        const trimmed = Array.from(seenCompanionMutationIdsRef.current).slice(-400);
        seenCompanionMutationIdsRef.current = new Set(trimmed);
      }

      if (result.mistakesAccepted > 0 || result.tasksAccepted > 0) {
        const key = formatDateKey();
        setState((prev) => {
          const todayDoneCount = nextTasks.filter(
            (t) => t.date === key && t.status === 'completed'
          ).length;
          const todayPlannedCount = nextTasks.filter(
            (t) => t.date === key && t.status !== 'skipped'
          ).length;
          const nextHeatmap = patchHeatmapDay(prev.heatmapHistory, key, {
            setTasksDone: todayDoneCount,
            quizzesDone: result.mistakesAccepted > 0 ? 1 : 0,
          });
          const nextProfile = updateStreakOnActivity(
            prev.studentProfile,
            prev.heatmapHistory,
            nextHeatmap,
            key
          );
          return {
            ...prev,
            mistakes: nextMistakes,
            tasks: nextTasks,
            studentProfile: nextProfile,
            dailyStats: upsertDailyStat(
              prev.dailyStats,
              key,
              {
                targetMinutes: prev.supervision.dailyBudgetMinutes,
                tasksPlanned: todayPlannedCount,
              },
              (entry) => ({
                ...entry,
                tasksCompleted: todayDoneCount,
                tasksPlanned: todayPlannedCount,
              })
            ),
            heatmapHistory: nextHeatmap,
          };
        });
        pushToast({
          kind: 'success',
          title: '手机局域网伴侣双向同步完成',
          detail: `已合并 ${result.mistakesAccepted} 条错题复刷与 ${result.tasksAccepted} 项任务状态。`,
        });
      }
      return result;
    },
    [pushToast]
  );

  useEffect(() => {
    if (!isHydrated || !desktopBridge.isElectron()) return;
    const snapshot = buildLanCompanionSnapshot(state, todayKey);
    void desktopBridge.syncLanCompanionSnapshot(snapshot);
  }, [isHydrated, state.mistakes, state.tasks, state.flashcards, state.studentProfile.streakDays, todayKey]);

  useEffect(() => {
    if (!isHydrated || !desktopBridge.isElectron()) return;
    return desktopBridge.onLanCompanionMutation((batch) => {
      applyLanCompanionSyncBatch(batch);
    });
  }, [isHydrated, applyLanCompanionSyncBatch]);

  useEffect(() => {
    if (!isHydrated || !desktopBridge.isElectron()) return;
    return desktopBridge.onTrayAction((action) => {
      if (action === 'toggle_focus') {
        const focus = stateRef.current.focus;
        if (!focus.isActive) {
          supervisionSlice.startQuickFocus();
        } else if (focus.isPaused) {
          supervisionSlice.resumeFocus();
        } else {
          supervisionSlice.pauseFocus();
        }
      } else if (action === 'open_focus_studio') {
        setFocusStudioOpen(true);
      } else if (action === 'open_dashboard') {
        setActiveRoute('dashboard');
      }
    });
  }, [isHydrated, supervisionSlice.startQuickFocus, supervisionSlice.pauseFocus, supervisionSlice.resumeFocus, setActiveRoute]);

  useEffect(() => {
    if (!isHydrated || !desktopBridge.isElectron()) return;
    return desktopBridge.onScreenSnipCaptured((payload) => {
      receiveSnipCapture(payload);
    });
  }, [isHydrated, receiveSnipCapture]);

  const saveWeeklyCoachReport = useCallback((report: WeeklyCoachReport) => {
    setState((prev) => ({
      ...prev,
      lastWeeklyCoachReport: report,
      aiConfig: applyAiAttributionToConfig(prev.aiConfig, report.attribution),
      lastAiAttribution: report.attribution ?? prev.lastAiAttribution,
    }));
  }, []);

  const applyWeeklyCoachPatch = useCallback(
    (report: WeeklyCoachReport) => {
      const current = stateRef.current;
      const applied = applyWeeklyCoachPatchToState(current, report);
      setState((prev) => ({
        ...prev,
        tasks: applied.nextTasks,
        lastWeeklyCoachReport: report,
        lastWeeklyCoachUndo: applied.undoSnapshot,
      }));
      pushToast({
        kind: applied.addedCount > 0 || applied.rescheduledCount > 0 ? 'success' : 'info',
        title:
          applied.addedCount > 0 || applied.rescheduledCount > 0
            ? '下周计划补丁已写入日程'
            : '该周复盘补丁已在计划中',
        detail: `新增 ${applied.addedCount} 项定向补强任务，重排 ${applied.rescheduledCount} 项逾期任务，可随时一键撤回。`,
      });
      return {
        addedCount: applied.addedCount,
        rescheduledCount: applied.rescheduledCount,
      };
    },
    [pushToast]
  );

  const undoWeeklyCoachPatch = useCallback(() => {
    const current = stateRef.current;
    const undo = current.lastWeeklyCoachUndo;
    if (!undo) {
      return { removedCount: 0, restoredCount: 0 };
    }
    const undone = undoWeeklyCoachPatchFromState(current, undo);
    setState((prev) => ({
      ...prev,
      tasks: undone.nextTasks,
      lastWeeklyCoachUndo: null,
    }));
    pushToast({
      kind: 'info',
      title: '已撤回上次周复盘计划补丁',
      detail: `移除 ${undone.removedCount} 项新增任务并恢复 ${undone.restoredCount} 项原定日期。`,
    });
    return {
      removedCount: undone.removedCount,
      restoredCount: undone.restoredCount,
    };
  }, [pushToast]);

  // ============================================================================
  // Context Value Assembly
  // ============================================================================

  const value: StudyContextValue = useMemo(
    () => ({
      state,
      profileMode: state.profileMode,
      hasPreSwitchBackup: profileSlice.hasPreSwitchBackupState,
      hasRealStudyProgress,
      isHydrated,
      isElectron,
      platform,
      isMonitoring: supervisionSlice.isMonitoring,
      isGrading: assessmentSlice.isGrading,
      isGeneratingCourse,
      isSimulatingDistraction: supervisionSlice.isSimulatingDistraction,
      isSettingsLocked,
      isScanningVault: vaultSlice.isScanningVault,
      isFetchingModels: supervisionSlice.isFetchingModels,
      isProbingModels: supervisionSlice.isProbingModels,
      isRunningDiagnostic: supervisionSlice.isRunningDiagnostic,
      isIngestingPaperMistake: assessmentSlice.isIngestingPaperMistake,
      isSendingWebhook: supervisionSlice.isSendingWebhook,
      isCloudSyncing: supervisionSlice.isCloudSyncing,
      activeFullMock: assessmentSlice.activeFullMock,
      lastFullMockGradedAnswers: assessmentSlice.lastFullMockGradedAnswers,
      lastDiagnosticResult: supervisionSlice.lastDiagnosticResult,
      activeRoute,
      setActiveRoute,
      dashboardMode: state.dashboardMode ?? 'full',
      setDashboardMode,
      setBotanicalSpecies,
      render3dEnabled: state.render3dEnabled ?? true,
      setRender3dEnabled,
      greenhouseViewMode: state.greenhouseViewMode ?? '2d',
      setGreenhouseViewMode,
      systemIdleSeconds: supervisionSlice.systemIdleSeconds,
      isIdlePaused: supervisionSlice.isIdlePaused,
      resumeFromIdlePause: supervisionSlice.resumeFromIdlePause,
      examSubTab,
      setExamSubTab,
      selectedCourseId,
      setSelectedCourseId,
      floatingHudOpen,
      toggleFloatingHud,
      focusStudioOpen,
      setFocusStudioOpen,
      commandPaletteOpen,
      setCommandPaletteOpen,
      downloadModalOpen,
      setDownloadModalOpen,
      toasts,
      pushToast,
      dismissToast,
      theme: state.theme,
      toggleTheme,
      setTheme,
      ambientSound: state.ambientSound,
      ambientVolume: state.ambientVolume,
      setAmbientSound,
      setAmbientVolume,
      dueFlashcardsByDeck: flashcardsSlice.dueFlashcardsByDeck,
      reviewFlashcardCard: flashcardsSlice.reviewFlashcardCard,
      applyPhoneFsrsReviews: flashcardsSlice.applyPhoneFsrsReviews,
      addCustomFlashcard: flashcardsSlice.addCustomFlashcard,
      importFlashcardsBatch: flashcardsSlice.importFlashcardsBatch,
      setDailyVocabGoal: flashcardsSlice.setDailyVocabGoal,
      feynmanChat: flashcardsSlice.feynmanChat,
      feynmanFollowUpStream: flashcardsSlice.feynmanFollowUpStream,
      appendNoteToNode,
      saveAiSnippetToFlashcard: flashcardsSlice.saveAiSnippetToFlashcard,
      exportMistakePaper: flashcardsSlice.exportMistakePaper,
      exportMarkdownNotes: flashcardsSlice.exportMarkdownNotes,
      exportPreExamBooklet: flashcardsSlice.exportPreExamBooklet,
      todayKey,
      daysUntilExam,
      todayTasks,
      todayWorkload,
      sevenDayWorkload,
      overdueTasks,
      unresolvedMistakes,
      dueNodes,
      nextExamCourse,
      examLock,
      hudPayload,
      morningContractDone,
      eveningContractDone,
      memoryRescueItems,
      setStudyStage: profileSlice.setStudyStage,
      updateStudentProfile: profileSlice.updateStudentProfile,
      completeOnboarding: profileSlice.completeOnboarding,
      reopenOnboarding: profileSlice.reopenOnboarding,
      setFirstLessonActive: profileSlice.setFirstLessonActive,
      setFirstWeekGuide: (firstWeekGuide) => {
        setState((prev) => ({ ...prev, firstLessonStartedAt: null, firstWeekGuide }));
      },
      resetToFormalProfile: profileSlice.resetToFormalProfile,
      loadDemoProfile: profileSlice.loadDemoProfile,
      restorePreSwitchBackup: profileSlice.restorePreSwitchBackup,
      addCustomCourse,
      updateNodeNotes,
      updateCourse,
      deleteCourse,
      generateSchedule,
      rescheduleOverdue,
      addManualTask,
      toggleTaskComplete,
      skipTask,
      applyExamRebalance,
      startFocusTask: supervisionSlice.startFocusTask,
      startQuickFocus: supervisionSlice.startQuickFocus,
      pauseFocus: supervisionSlice.pauseFocus,
      resumeFocus: supervisionSlice.resumeFocus,
      stopFocus: supervisionSlice.stopFocus,
      completeTaskAndStartQuiz: assessmentSlice.completeTaskAndStartQuiz,
      startMonitoring: supervisionSlice.startMonitoring,
      stopMonitoring: supervisionSlice.stopMonitoring,
      simulateDistraction: supervisionSlice.simulateDistraction,
      simulateBilibiliStudyAllowed: supervisionSlice.simulateBilibiliStudyAllowed,
      cancelSimulatedDistraction: supervisionSlice.cancelSimulatedDistraction,
      triggerExamLock: supervisionSlice.triggerExamLock,
      retryExamLockWithVariants: supervisionSlice.retryExamLockWithVariants,
      unlockExamLock: supervisionSlice.unlockExamLock,
      emergencyEscapeLock: supervisionSlice.emergencyEscapeLock,
      setAutoLaunch: supervisionSlice.setAutoLaunch,
      toggleHostsBlock: supervisionSlice.toggleHostsBlock,
      startAfterClassQuiz: assessmentSlice.startAfterClassQuiz,
      startReviewQuiz: assessmentSlice.startReviewQuiz,
      startExam: assessmentSlice.startExam,
      saveDraftAnswer: assessmentSlice.saveDraftAnswer,
      submitQuiz: assessmentSlice.submitQuiz,
      submitExam: assessmentSlice.submitQuiz,
      closeActiveQuiz: assessmentSlice.closeActiveQuiz,
      startFullMockExam: assessmentSlice.startFullMockExam,
      updateFullMockDraft: assessmentSlice.updateFullMockDraft,
      discardFullMockDraft: assessmentSlice.discardFullMockDraft,
      closeFullMockExam: assessmentSlice.closeFullMockExam,
      submitFullMockExam: assessmentSlice.submitFullMockExam,
      markMistakeResolved: assessmentSlice.markMistakeResolved,
      updateMistakeReasonTag: assessmentSlice.updateMistakeReasonTag,
      reviewMistakeFsrs: assessmentSlice.reviewMistakeFsrs,
      recordMistakeVariantPass: assessmentSlice.recordMistakeVariantPass,
      startMistakeDrill: assessmentSlice.startMistakeDrill,
      startMistakeSurgeryQuiz: assessmentSlice.startMistakeSurgeryQuiz,
      ingestPaperMistake: assessmentSlice.ingestPaperMistake,
      startVariantQuestionsQuiz: assessmentSlice.startVariantQuestionsQuiz,
      importQuestionsBatch: assessmentSlice.importQuestionsBatch,
      startSourceTagQuiz: assessmentSlice.startSourceTagQuiz,
      startCustomPaperQuiz: assessmentSlice.startCustomPaperQuiz,
      lookupReadingWord: assessmentSlice.lookupReadingWord,
      saveWordLookupToFlashcards: assessmentSlice.saveWordLookupToFlashcards,
      saveInterviewRecord: assessmentSlice.saveInterviewRecord,
      deleteInterviewRecord: assessmentSlice.deleteInterviewRecord,
      updateSettings: supervisionSlice.updateSettings,
      updateAiConfig: supervisionSlice.updateAiConfig,
      updateWebhookConfig: supervisionSlice.updateWebhookConfig,
      sendTestWebhook: supervisionSlice.sendTestWebhook,
      sendDailyWebhookReport: supervisionSlice.sendDailyWebhookReport,
      updateCloudSyncConfig: supervisionSlice.updateCloudSyncConfig,
      pushCloudSyncNow: supervisionSlice.pushCloudSyncNow,
      pullCloudSyncNow: supervisionSlice.pullCloudSyncNow,
      updateDailyContract: supervisionSlice.updateDailyContract,
      startMemoryRescueDrill: supervisionSlice.startMemoryRescueDrill,
      sendMemoryRescueNotificationNow: supervisionSlice.sendMemoryRescueNotificationNow,
      testAiEngine: supervisionSlice.testAiEngine,
      fetchAvailableAiModels: supervisionSlice.fetchAvailableAiModels,
      autoProbeAiModel: supervisionSlice.autoProbeAiModel,
      runAiDiagnostic: supervisionSlice.runAiDiagnostic,
      selectAndMountLocalFolder: vaultSlice.selectAndMountLocalFolder,
      mountWebDirectoryFiles: vaultSlice.mountWebDirectoryFiles,
      rescanLocalFolder: vaultSlice.rescanLocalFolder,
      disconnectLocalFolder: vaultSlice.disconnectLocalFolder,
      readLocalVaultFileContent: vaultSlice.readLocalVaultFileContent,
      importLocalVaultFileAsCourse: vaultSlice.importLocalVaultFileAsCourse,
      startQuizFromLocalVaultFile: vaultSlice.startQuizFromLocalVaultFile,
      syncNotesToLocalFolder: vaultSlice.syncNotesToLocalFolder,
      openLocalVaultInExplorer: vaultSlice.openLocalVaultInExplorer,
      exportStateJson: profileSlice.exportStateJson,
      importStateJson: profileSlice.importStateJson,
      listRollingBackups: profileSlice.listRollingBackups,
      restoreRollingBackup: profileSlice.restoreRollingBackup,
      resetDemoData: profileSlice.resetDemoData,
      installedArsenalPacks: vaultSlice.installedArsenalPacks,
      extraExperimentalScenarios: vaultSlice.extraExperimentalScenarios,
      installArsenalPack: vaultSlice.installArsenalPack,
      ragStats: vaultSlice.ragStats,
      isIndexingRag: vaultSlice.isIndexingRag,
      rebuildLocalRagIndex: vaultSlice.rebuildLocalRagIndex,
      searchLocalRag: vaultSlice.searchLocalRag,
      browserBridgeStatus: supervisionSlice.browserBridgeStatus,
      refreshBrowserBridgeStatus: supervisionSlice.refreshBrowserBridgeStatus,
      regenerateBrowserBridgeToken: supervisionSlice.regenerateBrowserBridgeToken,
      eyeCareReminderOpen: supervisionSlice.eyeCareReminderOpen,
      eyeCareCompletedMinutes: supervisionSlice.eyeCareCompletedMinutes,
      triggerEyeCareReminder: supervisionSlice.triggerEyeCareReminder,
      dismissEyeCareReminder: supervisionSlice.dismissEyeCareReminder,
      applyLanCompanionSyncBatch,
      saveWeeklyCoachReport,
      applyWeeklyCoachPatch,
      undoWeeklyCoachPatch,
      uiDensityMode: state.uiDensityMode ?? 'pro',
      setUiDensityMode,
      pendingSnipCapture,
      receiveSnipCapture,
      clearPendingSnipCapture,
      triggerScreenSnipCapture,
    }),
    [
      state,
      hasRealStudyProgress,
      isHydrated,
      isElectron,
      platform,
      isGeneratingCourse,
      isSettingsLocked,
      activeRoute,
      setActiveRoute,
      setDashboardMode,
      setUiDensityMode,
      pendingSnipCapture,
      receiveSnipCapture,
      clearPendingSnipCapture,
      triggerScreenSnipCapture,
      setBotanicalSpecies,
      setRender3dEnabled,
      setGreenhouseViewMode,
      examSubTab,
      setExamSubTab,
      selectedCourseId,
      floatingHudOpen,
      toggleFloatingHud,
      focusStudioOpen,
      commandPaletteOpen,
      downloadModalOpen,
      toasts,
      pushToast,
      dismissToast,
      toggleTheme,
      setTheme,
      setAmbientSound,
      setAmbientVolume,
      appendNoteToNode,
      todayKey,
      daysUntilExam,
      todayTasks,
      todayWorkload,
      sevenDayWorkload,
      overdueTasks,
      unresolvedMistakes,
      dueNodes,
      nextExamCourse,
      examLock,
      hudPayload,
      morningContractDone,
      eveningContractDone,
      memoryRescueItems,
      addCustomCourse,
      updateNodeNotes,
      updateCourse,
      deleteCourse,
      generateSchedule,
      rescheduleOverdue,
      addManualTask,
      toggleTaskComplete,
      skipTask,
      applyExamRebalance,
      applyLanCompanionSyncBatch,
      saveWeeklyCoachReport,
      applyWeeklyCoachPatch,
      undoWeeklyCoachPatch,
      profileSlice,
      supervisionSlice,
      vaultSlice,
      assessmentSlice,
      flashcardsSlice,
    ]
  );

  if (!isHydrated) {
    return (
      <main className="grid min-h-screen place-items-center p-5 text-[var(--qh-ink)]">
        {loadStatus === 'failed' ? (
          <div role="alert" className="qh-card max-w-md space-y-4 p-6">
            <h1 className="text-lg font-semibold">暂时无法读取学习档案</h1>
            <p className="text-sm leading-relaxed text-[var(--qh-ink-secondary)]">
              已暂停自动保存，避免覆盖原来的学习记录。请检查存储权限和软件版本后重试。若仍无法读取，请保留本地数据，先别清理缓存或卸载。
            </p>
            <button type="button" onClick={() => window.location.reload()}
              className="qh-focus-ring rounded-lg bg-[#1B7F5C] px-4 py-2 text-sm text-white">
              重新读取
            </button>
          </div>
        ) : <p role="status">正在读取学习档案…</p>}
      </main>
    );
  }

  return (
    <StudyContext.Provider value={value}>
      {children}
      {saveFailed && (
        <div role="alert" className="fixed inset-x-3 bottom-3 z-[10000] mx-auto flex max-w-xl items-center gap-3 rounded-xl border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] p-3 text-sm text-[var(--qh-danger)] shadow-lg">
          <span>最新进度尚未保存。请先别关闭，检查存储空间或在设置中导出 JSON 备份。</span>
          <button type="button" className="qh-focus-ring shrink-0 font-semibold underline" onClick={persistLatest}>
            重试保存
          </button>
        </div>
      )}
    </StudyContext.Provider>
  );
};

export function useStudyStore(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    throw new Error('useStudyStore must be used inside <StudyProvider>');
  }
  return ctx;
}
