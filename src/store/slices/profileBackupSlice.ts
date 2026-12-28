import { useCallback, useMemo, useState } from 'react';
import type React from 'react';
import {
  createDefaultWebhookConfig,
  createDemoStudyState,
  createFreshFormalStudyState,
} from '../../data/seedData';
import { ambientAudioEngine } from '../../services/ambientAudio';
import { desktopBridge } from '../../services/desktopBridge';
import { STUDY_STAGE_META, applyStageCourseWeights } from '../../services/planner';
import {
  createWebRollingBackup,
  exportStateToJson,
  hasMeaningfulUserProgress,
  hasPreSwitchBackup as hasPreSwitchBackupStorage,
  listWebRollingBackups,
  restoreStudyProgress,
  readPreSwitchSnapshot,
  parseImportedStateJson,
  restoreWebRollingBackup,
  savePersistedState,
  savePreSwitchBackup,
  trySavePersistedState,
} from '../../services/storage';
import type {
  AiConfig,
  OnboardingPatch,
  ProfileMode,
  StateBackupSnapshotInfo,
  StudentProfile,
  StudyAppState,
  StudyStage,
  SupervisionConfig,
} from '../../types';
import {
  createInitialSeedWithHonestAi,
  mergeAiConfigWithHonestStatus,
  type PushToastFn,
  type SetStudyStateFn,
} from './storeHelpers';

export interface ProfileBackupSliceDeps {
  stateRef: React.MutableRefObject<StudyAppState>;
  setState: SetStudyStateFn;
  pushToast: PushToastFn;
  setSelectedCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  onResetTransientState: (opts: {
    clearExtraScenarios: boolean;
    clearWebVault: boolean;
  }) => void;
}

export function useProfileBackupSlice({
  stateRef,
  setState,
  pushToast,
  setSelectedCourseId,
  onResetTransientState,
}: ProfileBackupSliceDeps) {
  const [hasPreSwitchBackupState, setHasPreSwitchBackupState] = useState<boolean>(() =>
    hasPreSwitchBackupStorage()
  );

  const refreshPreSwitchBackupFlag = useCallback(() => {
    setHasPreSwitchBackupState(hasPreSwitchBackupStorage());
  }, []);

  const protectFormalProfile = useCallback((current: StudyAppState) => {
    if (current.profileMode !== 'formal' || !hasMeaningfulUserProgress(current)) return 'empty';
    if (!savePreSwitchBackup(current)) {
      pushToast({
        kind: 'danger',
        title: '备份失败，已保留当前正式档案',
        detail: '请先在设置中导出 JSON 备份，再检查本地存储权限和可用空间。',
      });
      return 'failed';
    }
    setHasPreSwitchBackupState(true);
    return 'saved';
  }, [pushToast]);

  const setStudyStage = useCallback(
    (stage: StudyStage) => {
      setState((prev) => ({
        ...prev,
        studentProfile: {
          ...prev.studentProfile,
          studyStage: stage,
        },
        courses: applyStageCourseWeights(prev.courses, stage),
      }));
      const meta = STUDY_STAGE_META[stage];
      pushToast({
        kind: 'success',
        title: `已切换至「${meta.label}」`,
        detail: meta.focusHint,
      });
    },
    [pushToast]
  );

  const updateStudentProfile = useCallback((patch: Partial<StudentProfile>) => {
    setState((prev) => {
      const nextStage = patch.studyStage;
      return {
        ...prev,
        studentProfile: {
          ...prev.studentProfile,
          ...patch,
        },
        courses: nextStage
          ? applyStageCourseWeights(prev.courses, nextStage)
          : prev.courses,
      };
    });
  }, []);

  const completeOnboarding = useCallback(
    (patch?: OnboardingPatch) => {
      const current = stateRef.current;
      const requestedMode: ProfileMode =
        patch?.profileMode === 'demo'
          ? 'demo'
          : patch?.profileMode === 'formal'
            ? 'formal'
            : current.profileMode;

      let base: StudyAppState;
      if (requestedMode === 'demo') {
        if (protectFormalProfile(current) === 'failed') return;
        const demo = createInitialSeedWithHonestAi(createDemoStudyState());
        base = {
          ...demo,
          theme: current.theme,
          aiConfig: current.aiConfig,
          cloudSyncConfig: current.cloudSyncConfig,
          localVaultPath: current.localVaultPath,
          localVaultFiles: current.localVaultFiles,
          localVaultSyncedAt: current.localVaultSyncedAt,
          webhookConfig: {
            ...current.webhookConfig,
            enabled: false,
          },
        };
      } else if (current.profileMode === 'demo') {
        const formal = createInitialSeedWithHonestAi(createFreshFormalStudyState());
        base = {
          ...formal,
          theme: current.theme,
          aiConfig: current.aiConfig,
          cloudSyncConfig: current.cloudSyncConfig,
          localVaultPath: current.localVaultPath,
          localVaultFiles: current.localVaultFiles,
          localVaultSyncedAt: current.localVaultSyncedAt,
          webhookConfig: {
            ...current.webhookConfig,
            enabled: false,
          },
        };
      } else {
        base = current;
      }

      const nextStage = patch?.studyStage ?? base.studentProfile.studyStage;
      const nextProfile: StudentProfile = {
        ...base.studentProfile,
        targetUniversity:
          patch?.targetUniversity ?? base.studentProfile.targetUniversity,
        targetMajor: patch?.targetMajor ?? base.studentProfile.targetMajor,
        examTargetDate:
          patch?.examTargetDate ?? base.studentProfile.examTargetDate,
        examCohort: patch?.examCohort ?? base.studentProfile.examCohort,
        studyStage: nextStage,
      };
      const nextSupervision: SupervisionConfig = {
        ...base.supervision,
        ...(patch?.supervision || {}),
        ...(typeof patch?.dailyBudgetMinutes === 'number'
          ? { dailyBudgetMinutes: patch.dailyBudgetMinutes }
          : {}),
      };
      const nextAiConfig: AiConfig = patch?.aiConfig
        ? mergeAiConfigWithHonestStatus(base.aiConfig, patch.aiConfig).next
        : base.aiConfig;
      const nextCourses = applyStageCourseWeights(base.courses, nextStage);

      const nextState: StudyAppState = {
        ...base,
        profileMode: requestedMode,
        onboardingCompleted: true,
        ...(patch?.startFirstLesson ? { firstLessonStartedAt: new Date().toISOString() } : {}),
        studentProfile: nextProfile,
        supervision: nextSupervision,
        aiConfig: nextAiConfig,
        courses: nextCourses,
        webhookConfig:
          requestedMode === 'demo'
            ? { ...base.webhookConfig, enabled: false }
            : base.webhookConfig,
      };

      setState(nextState);
      setSelectedCourseId(nextState.courses[0]?.id ?? null);
      void savePersistedState(nextState);

      if (patch?.supervision?.autoLaunchOnStartup !== undefined) {
        void desktopBridge
          .setAutoLaunch(patch.supervision.autoLaunchOnStartup)
          .catch(() => undefined);
      }

      if (patch?.startFirstLesson) return;
      pushToast({
        kind: 'success',
        title: requestedMode === 'demo' ? '演示体验档案已就绪' : '备考设置已保存',
        detail:
          requestedMode === 'demo'
            ? '已载入模拟打卡与示例成绩供体验，随时可在顶部横幅或设置中切换回正式零记录新档。'
            : '在首页点「开始新手引导」，跟着提示背词、做题、看记录。',
      });
    },
    [protectFormalProfile, pushToast, setSelectedCourseId, setState, stateRef]
  );

  const setFirstLessonActive = useCallback((active: boolean) => {
    const firstLessonStartedAt = active ? new Date().toISOString() : null;
    setState((prev) => ({ ...prev, firstLessonStartedAt }));
  }, [setState]);

  const reopenOnboarding = useCallback(() => {
    setState((prev) => ({
      ...prev,
      onboardingCompleted: false,
    }));
  }, []);

  const resetToFormalProfile = useCallback(
    (options?: { preserveConfig?: boolean }) => {
      const preserveConfig = options?.preserveConfig ?? true;
      const current = stateRef.current;

      if (protectFormalProfile(current) === 'failed') return;

      ambientAudioEngine.stop();
      onResetTransientState({ clearExtraScenarios: true, clearWebVault: !preserveConfig });

      const fresh = createInitialSeedWithHonestAi(createFreshFormalStudyState());
      const nextState: StudyAppState = {
        ...fresh,
        onboardingCompleted: true,
        theme: preserveConfig ? current.theme : fresh.theme,
        dashboardMode: preserveConfig ? (current.dashboardMode ?? 'full') : 'full',
        botanicalSpecies: preserveConfig
          ? (current.botanicalSpecies ?? 'arabidopsis')
          : 'arabidopsis',
        render3dEnabled: preserveConfig
          ? (current.render3dEnabled ?? true)
          : true,
        greenhouseViewMode: preserveConfig
          ? (current.greenhouseViewMode ?? '2d')
          : '2d',
        studentProfile: preserveConfig
          ? {
              ...fresh.studentProfile,
              name: current.studentProfile.name,
              school: current.studentProfile.school,
              major: current.studentProfile.major,
              grade: current.studentProfile.grade,
              motto: current.studentProfile.motto,
              targetUniversity: current.studentProfile.targetUniversity,
              targetMajor: current.studentProfile.targetMajor,
              examTargetDate: current.studentProfile.examTargetDate,
              examCohort: current.studentProfile.examCohort,
              studyStage: current.studentProfile.studyStage,
              streakDays: 0,
              disciplineScore: 100,
            }
          : fresh.studentProfile,
        courses: preserveConfig
          ? applyStageCourseWeights(fresh.courses, current.studentProfile.studyStage)
          : fresh.courses,
        supervision: preserveConfig ? { ...current.supervision } : fresh.supervision,
        aiConfig: preserveConfig ? { ...current.aiConfig } : fresh.aiConfig,
        cloudSyncConfig: preserveConfig
          ? { ...current.cloudSyncConfig }
          : fresh.cloudSyncConfig,
        webhookConfig: preserveConfig
          ? { ...current.webhookConfig }
          : createDefaultWebhookConfig(),
        dailyContract: preserveConfig
          ? {
              ...current.dailyContract,
              lastMorningCompletedDate: undefined,
              lastEveningCompletedDate: undefined,
              lastDailyReportSentDate: undefined,
              lastIdleReminderSentDate: undefined,
              lastEveningNotifiedDate: undefined,
              lastMemoryRescueNotifiedAt: undefined,
            }
          : fresh.dailyContract,
        localVaultPath: preserveConfig ? current.localVaultPath : undefined,
        localVaultFiles: preserveConfig ? current.localVaultFiles : undefined,
        localVaultSyncedAt: preserveConfig ? current.localVaultSyncedAt : undefined,
        installedArsenalPacks: [],
        interviewRecords: [],
      };

      setState(nextState);
      setSelectedCourseId(nextState.courses[0]?.id ?? null);
      void savePersistedState(nextState);

      pushToast({
        kind: 'success',
        title: '已切换为正式零记录备考新档',
        detail: preserveConfig
          ? '学习打卡、错题与模考记录已归零，已保留全量题库、闪卡与您的 AI / 同步配置。'
          : '所有记录与配置已恢复为全新正式零记录初始状态。',
      });
    },
    [onResetTransientState, protectFormalProfile, pushToast, setSelectedCourseId, setState, stateRef]
  );

  const loadDemoProfile = useCallback(() => {
    const current = stateRef.current;
    const backup = protectFormalProfile(current);
    if (backup === 'failed') return;

    ambientAudioEngine.stop();
    onResetTransientState({ clearExtraScenarios: false, clearWebVault: false });

    const demo = createInitialSeedWithHonestAi(createDemoStudyState());
    const nextState: StudyAppState = {
      ...demo,
      theme: current.theme,
      render3dEnabled: current.render3dEnabled ?? true,
      greenhouseViewMode: current.greenhouseViewMode ?? '2d',
      aiConfig: { ...current.aiConfig },
      cloudSyncConfig: { ...current.cloudSyncConfig },
      localVaultPath: current.localVaultPath,
      localVaultFiles: current.localVaultFiles,
      localVaultSyncedAt: current.localVaultSyncedAt,
      webhookConfig: {
        ...current.webhookConfig,
        enabled: false,
      },
    };

    setState(nextState);
    setSelectedCourseId(nextState.courses[0]?.id ?? null);
    void savePersistedState(nextState);

    pushToast({
      kind: 'info',
      title: '已载入演示体验档案（含模拟数据）',
      detail: backup === 'saved'
        ? '您切换前的正式学习存档已自动本地备份，随时可在顶部横幅或设置中一键恢复。'
        : '仅用于快速预览图表与流程，随时可一键切换回正式零记录新档。',
    });
  }, [onResetTransientState, protectFormalProfile, pushToast, setSelectedCourseId, setState, stateRef]);

  const restorePreSwitchBackup = useCallback(async (): Promise<boolean> => {
    const backup = readPreSwitchSnapshot();
    if (!backup) {
      setHasPreSwitchBackupState(false);
      pushToast({
        kind: 'warning',
        title: '未找到可恢复的切换前存档',
        detail: '当前本地没有保存切换前的正式学习快照。',
      });
      return false;
    }

    const current = stateRef.current;
    ambientAudioEngine.stop();
    onResetTransientState({ clearExtraScenarios: false, clearWebVault: false });

    const restored: StudyAppState = {
      ...restoreStudyProgress(backup.state, current),
      profileMode: 'formal',
      onboardingCompleted: true,
      theme: current.theme,
    };

    setState(restored);
    setSelectedCourseId(restored.courses[0]?.id ?? null);
    if (!(await trySavePersistedState(restored))) {
      pushToast({
        kind: 'warning',
        title: '已读取正式档案，暂时无法保存',
        detail: '切换前的备份已保留。请先导出 JSON 备份，再检查存储空间。',
      });
      return false;
    }
    backup.clearIfUnchanged();
    refreshPreSwitchBackupFlag();

    pushToast({
      kind: 'success',
      title: '已恢复切换前的正式学习存档',
      detail: `已还原 ${restored.mistakes.length} 道错题、${restored.examReports.length} 份测评报告与您的真实学习进度。`,
    });
    return true;
  }, [onResetTransientState, pushToast, refreshPreSwitchBackupFlag, setSelectedCourseId, setState, stateRef]);

  const exportStateJson = useCallback(() => {
    return exportStateToJson(stateRef.current);
  }, []);

  const importStateJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string } => {
      const parsed = parseImportedStateJson(rawJson, stateRef.current);
      if (!parsed.ok || !parsed.state) {
        pushToast({
          kind: 'danger',
          title: '导入数据失败',
          detail: parsed.error || '文件格式不正确',
        });
        return { ok: false, error: parsed.error };
      }
      ambientAudioEngine.stop();
      onResetTransientState({ clearExtraScenarios: false, clearWebVault: false });
      setState(parsed.state);
      setSelectedCourseId(parsed.state.courses[0]?.id ?? null);
      ambientAudioEngine.setVolume(parsed.state.ambientVolume);
      pushToast({
        kind: 'success',
        title: '学习档案已成功导入',
        detail: `已恢复 ${parsed.state.courses.length} 门课程与 ${parsed.state.nodes.length} 个知识点。`,
      });
      return { ok: true };
    },
    [onResetTransientState, pushToast, setSelectedCourseId, setState, stateRef]
  );

  const listRollingBackups = useCallback(async (): Promise<StateBackupSnapshotInfo[]> => {
    try {
      if (desktopBridge.isElectron()) {
        const list = await desktopBridge.listStateBackups();
        return Array.isArray(list) ? list : [];
      }
      const list = await listWebRollingBackups(stateRef.current);
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }, [stateRef]);

  const createRollingBackup = useCallback(async (): Promise<StateBackupSnapshotInfo | null> => {
    try {
      const current = stateRef.current;
      if (desktopBridge.isElectron()) {
        if (!(await trySavePersistedState(current))) return null;
        const list = await desktopBridge.listStateBackups();
        return Array.isArray(list) && list.length > 0 ? list[0] : null;
      }
      return await createWebRollingBackup(current);
    } catch {
      return null;
    }
  }, [stateRef]);

  const restoreRollingBackup = useCallback(
    async (fileName: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = desktopBridge.isElectron()
          ? await desktopBridge.restoreStateBackup(fileName)
          : await restoreWebRollingBackup(fileName);
        if (!res.ok || !res.state) {
          const errMsg = res.error || '未能读取指定的本地历史快照。';
          pushToast({
            kind: 'warning',
            title: '历史快照恢复失败',
            detail: errMsg,
          });
          return { ok: false, message: errMsg };
        }

        const hydrated = restoreStudyProgress(res.state, stateRef.current);

        ambientAudioEngine.stop();
        onResetTransientState({ clearExtraScenarios: false, clearWebVault: false });

        setState(hydrated);
        setSelectedCourseId(hydrated.courses[0]?.id ?? null);
        ambientAudioEngine.setVolume(hydrated.ambientVolume);
        if (!(await trySavePersistedState(hydrated))) {
          throw new Error('快照已打开但尚未保存。请先导出 JSON 备份，再检查存储空间。');
        }

        const successMsg = `已恢复快照 ${fileName}（${hydrated.courses.length} 门课程 · ${hydrated.mistakes.length} 道错题 · ${hydrated.questions.length} 道题库）`;
        pushToast({
          kind: 'success',
          title: '已从 7 天时间机器恢复存档',
          detail: successMsg,
        });
        return { ok: true, message: successMsg };
      } catch (err) {
        const msg = `恢复快照异常：${err instanceof Error ? err.message : String(err)}`;
        pushToast({
          kind: 'danger',
          title: '历史快照恢复异常',
          detail: msg,
        });
        return { ok: false, message: msg };
      }
    },
    [onResetTransientState, pushToast, setSelectedCourseId, setState, stateRef]
  );

  const resetDemoData = useCallback(() => {
    resetToFormalProfile({ preserveConfig: true });
  }, [resetToFormalProfile]);

  return useMemo(
    () => ({
      hasPreSwitchBackupState,
      refreshPreSwitchBackupFlag,
      setStudyStage,
      updateStudentProfile,
      completeOnboarding,
      reopenOnboarding,
      setFirstLessonActive,
      resetToFormalProfile,
      loadDemoProfile,
      restorePreSwitchBackup,
      exportStateJson,
      importStateJson,
      listRollingBackups,
      createRollingBackup,
      restoreRollingBackup,
      resetDemoData,
    }),
    [
      hasPreSwitchBackupState,
      refreshPreSwitchBackupFlag,
      setStudyStage,
      updateStudentProfile,
      completeOnboarding,
      reopenOnboarding,
      setFirstLessonActive,
      resetToFormalProfile,
      loadDemoProfile,
      restorePreSwitchBackup,
      exportStateJson,
      importStateJson,
      listRollingBackups,
      createRollingBackup,
      restoreRollingBackup,
      resetDemoData,
    ]
  );
}
