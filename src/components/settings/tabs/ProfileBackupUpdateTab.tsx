import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppleLogo,
  ArrowCounterClockwise,
  ArrowsClockwise,
  ArrowSquareOut,
  BookOpenText,
  Check,
  CheckCircle,
  ClockCounterClockwise,
  DownloadSimple,
  FileText,
  GitBranch,
  GithubLogo,
  Globe,
  Info,
  Layout,
  Package,
  Printer,
  RocketLaunch,
  ShieldCheck,
  Sparkle,
  UploadSimple,
  WarningCircle,
  WindowsLogo,
} from '@phosphor-icons/react';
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
  type ReleaseUpdateInfo,
} from '../../../services/updateChecker';
import { useStudyStore } from '../../../store/useStudyStore';
import type { StateBackupSnapshotInfo } from '../../../types';
import { formatByteSize, formatSettingsTimestamp } from './settingsHelpers';

export interface ProfileBackupUpdateTabProps {
  pulsingSectionId: string | null;
  releaseInfo: ReleaseUpdateInfo | null;
  onReleaseInfoChange: (info: ReleaseUpdateInfo) => void;
}

export const ProfileBackupUpdateTab: React.FC<ProfileBackupUpdateTabProps> = ({
  pulsingSectionId,
  releaseInfo,
  onReleaseInfoChange,
}) => {
  const {
    state,
    isElectron,
    platform,
    setDownloadModalOpen,
    exportMistakePaper,
    exportMarkdownNotes,
    exportStateJson,
    importStateJson,
    listRollingBackups,
    restoreRollingBackup,
    profileMode,
    hasPreSwitchBackup,
    hasRealStudyProgress,
    resetToFormalProfile,
    loadDemoProfile,
    restorePreSwitchBackup,
    uiDensityMode,
    setUiDensityMode,
    pushToast,
  } = useStudyStore();

  const { supervision } = state;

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
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingImport, setPendingImport] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const profileSectionPulse = pulsingSectionId === 'profile-backup-settings';
  const updateSectionPulse = pulsingSectionId === 'app-update-settings';

  const isMac = platform === 'darwin';
  const emergencyShortcutSpaced = isMac
    ? '⌘ + Shift + Option + E'
    : 'Ctrl + Shift + Alt + E';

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
    void refreshRollingBackups();
  }, [refreshRollingBackups]);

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

  const handleCheckForUpdates = async () => {
    if (isCheckingUpdate) return;
    setIsCheckingUpdate(true);
    try {
      const info = await checkLatestGitHubRelease({ force: true });
      onReleaseInfoChange(info);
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

  const handlePreUpgradeBackup = () => {
    const json = exportStateJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const fileName = `qinghe-pre-upgrade-backup-${stamp}.json`;
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast({
      kind: 'success',
      title: '升级前保险备份已导出，可放心下载安装新版',
      detail: `已保存 ${fileName}（保留全部打卡、错题与复习记录，不含敏感密钥）`,
    });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPendingImport(e.target.files?.[0] ?? null);
    e.target.value = '';
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    setPendingImport(null);
    try {
      importStateJson(await pendingImport.text());
    } catch {
      pushToast({ kind: 'danger', title: '无法读取备份文件，请重新选择文件。' });
    }
  };

  return (
    <div className="space-y-6" role="tabpanel" aria-label="档案与版本设置">
      {/* Section 4.8: UI Density Mode Switcher (Clean Daily vs Full Pro) */}
      <section
        id="ui-density-mode-settings"
        className="qh-card p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Layout
              size={20}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                界面模式：清爽日常 vs 全功能专业
              </h2>
              <p className="text-[12.5px] text-[#52665E] mt-0.5 leading-relaxed">
                按当前复习节奏自由切换界面信息密度：清爽模式收起低频进阶实验室入口，专注每日计划、背词与刷题；专业模式完整展开全部实验室与分析工具
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="ui-density-mode-toggle"
            data-density-mode={uiDensityMode}
            aria-pressed={uiDensityMode === 'clean'}
            onClick={() =>
              setUiDensityMode(uiDensityMode === 'clean' ? 'pro' : 'clean')
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[12px] font-semibold text-[#15694B] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring shrink-0"
          >
            <Layout size={14} weight="duotone" />
            <span>
              {uiDensityMode === 'clean'
                ? '当前：清爽日常 · 切至全功能专业'
                : '当前：全功能专业 · 切至清爽日常'}
            </span>
          </button>
        </div>

        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
          role="radiogroup"
          aria-label="界面密度模式选择"
        >
          <button
            type="button"
            role="radio"
            aria-checked={uiDensityMode === 'clean'}
            data-testid="ui-density-mode-clean"
            onClick={() => setUiDensityMode('clean')}
            className={`text-left rounded-[12px] border p-4 transition qh-focus-ring ${
              uiDensityMode === 'clean'
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB] hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-semibold text-[#14241E]">
                清爽日常模式（推荐日常刷题）
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                  uiDensityMode === 'clean'
                    ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                    : 'bg-white text-[#52665E] border-[#DCE5DF]'
                }`}
              >
                {uiDensityMode === 'clean' ? '已启用' : '切换'}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] text-[#52665E] leading-relaxed">
              优先突出今日任务、番茄专注、FSRS 闪卡与错题本，将低频 3D/实验可视化实验室自动温和收起，减少视觉干扰；需要时可随时一键展开。
            </p>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={uiDensityMode === 'pro'}
            data-testid="ui-density-mode-pro"
            onClick={() => setUiDensityMode('pro')}
            className={`text-left rounded-[12px] border p-4 transition qh-focus-ring ${
              uiDensityMode === 'pro'
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB] hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-semibold text-[#14241E]">
                全功能专业模式（默认完整展开）
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                  uiDensityMode === 'pro'
                    ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                    : 'bg-white text-[#52665E] border-[#DCE5DF]'
                }`}
              >
                {uiDensityMode === 'pro' ? '已启用' : '切换'}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] text-[#52665E] leading-relaxed">
              完整展示全部数学二 2D/3D 空间实验室、南大生物学酶动力学与 3D 标本、AI 复试舱与全维学情卡片，适合深度探索与大屏自习。
            </p>
          </button>
        </div>
      </section>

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
                          {formatSettingsTimestamp(snap.savedAt)}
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
              JSON 备份包含个人资料、学习记录和答题附件，请妥善保管。不会导出 AI 密钥、云同步账号与密码、Token、Webhook 或本机资料目录。
            </p>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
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

            {pendingImport && (
              <div role="alert" className="rounded-lg border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] p-3 text-sm text-[var(--qh-ink)]">
                <p className="break-all">导入「{pendingImport.name}」会替换学习进度，保留本机服务配置并关闭 Webhook 推送。建议先导出 JSON 备份。</p>
                <div className="mt-2 flex gap-3">
                  <button type="button" className="qh-focus-ring rounded-lg bg-[#1B7F5C] px-3 py-2 text-white" onClick={confirmImport}>
                    确认导入
                  </button>
                  <button type="button" className="qh-focus-ring px-3 py-2" onClick={() => setPendingImport(null)}>
                    取消
                  </button>
                </div>
              </div>
            )}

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

            <button
              type="button"
              data-testid="pre-upgrade-backup-btn"
              onClick={handlePreUpgradeBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[12.5px] font-semibold text-[#15694B] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <ShieldCheck size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>下载前先导出保险备份</span>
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
              最近检查：{formatSettingsTimestamp(releaseInfo.checkedAt)}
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
              {releaseInfo.winPortableAsset && <a
                href={releaseInfo.winPortableAsset.browserDownloadUrl}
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
              </a>}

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

              {releaseInfo.macDmgAsset && <a
                href={releaseInfo.macDmgAsset.browserDownloadUrl}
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
              </a>}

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
            <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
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
  );
};
