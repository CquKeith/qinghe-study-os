import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  ArrowSquareOut,
  Check,
  CheckCircle,
  CloudArrowDown,
  CloudArrowUp,
  CloudCheck,
  CloudSlash,
  Copy,
  Eye,
  EyeSlash,
  FileText,
  FolderSimple,
  Globe,
  HardDrive,
  Info,
  Key,
  LinkSimple,
  PuzzlePiece,
  ShieldCheck,
  UserCheck,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import { useStudyStore } from '../../../store/useStudyStore';
import type { ActiveRoute, CloudSyncProvider } from '../../../types';
import { formatSettingsTimestamp } from './settingsHelpers';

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

function maskBridgeToken(token: string): string {
  const clean = (token || '').trim();
  if (!clean) return '尚未生成（需桌面端运行）';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••••••••${clean.slice(-4)}`;
}

export interface VaultCloudExtensionTabProps {
  pulsingSectionId: string | null;
  onNavigate?: (route: ActiveRoute) => void;
}

export const VaultCloudExtensionTab: React.FC<VaultCloudExtensionTabProps> = ({
  pulsingSectionId,
  onNavigate,
}) => {
  const {
    state,
    isElectron,
    isScanningVault,
    isCloudSyncing,
    updateCloudSyncConfig,
    pushCloudSyncNow,
    pullCloudSyncNow,
    selectAndMountLocalFolder,
    rescanLocalFolder,
    disconnectLocalFolder,
    syncNotesToLocalFolder,
    openLocalVaultInExplorer,
    browserBridgeStatus,
    refreshBrowserBridgeStatus,
    regenerateBrowserBridgeToken,
    pushToast,
  } = useStudyStore();

  const { cloudSyncConfig } = state;

  const [isSyncingVaultNotes, setIsSyncingVaultNotes] = useState(false);
  const [showWebdavPassword, setShowWebdavPassword] = useState(false);
  const [showGithubToken, setShowGithubToken] = useState(false);
  const [confirmCloudPull, setConfirmCloudPull] = useState(false);
  const [copiedGistId, setCopiedGistId] = useState(false);
  const [showBridgeToken, setShowBridgeToken] = useState(false);
  const [copiedBridgeToken, setCopiedBridgeToken] = useState(false);
  const [copiedBridgeUrl, setCopiedBridgeUrl] = useState(false);
  const [isRefreshingBridge, setIsRefreshingBridge] = useState(false);
  const [isRegeneratingToken, setIsRegeneratingToken] = useState(false);

  const vaultSectionPulse = pulsingSectionId === 'vault-settings';
  const browserExtSectionPulse =
    pulsingSectionId === 'browser-extension-settings';
  const cloudSectionPulse = pulsingSectionId === 'cloud-sync-settings';

  useEffect(() => {
    void refreshBrowserBridgeStatus();
  }, [refreshBrowserBridgeStatus]);

  const handleSyncVaultNotes = async () => {
    if (isSyncingVaultNotes) return;
    setIsSyncingVaultNotes(true);
    try {
      await syncNotesToLocalFolder();
    } finally {
      setIsSyncingVaultNotes(false);
    }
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

  return (
    <div className="space-y-6" role="tabpanel" aria-label="资料与云同步设置">
      {/* Local Study Folder Vault Summary Card */}
      <section
        id="vault-settings"
        className={`qh-card p-6 space-y-4 transition ${
          vaultSectionPulse ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25' : ''
        }`}
      >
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
                  ? ` · 最近同步 ${formatSettingsTimestamp(state.localVaultSyncedAt)}`
                  : ''}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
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
            <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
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
            <div className="w-full sm:w-auto flex-1 min-w-0 sm:min-w-[220px] flex items-center justify-between gap-2 rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-2">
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
              最近同步：{formatSettingsTimestamp(cloudSyncConfig.lastSyncAt)}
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
  );
};
