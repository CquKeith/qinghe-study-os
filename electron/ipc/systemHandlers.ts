// ============================================================================
// Auto-Launch & System Hosts Controls
// ============================================================================

import { app } from 'electron';
import {
  DEFAULT_WIN11_HOSTS_DOMAINS,
  applyHostsBlock,
  restoreHostsFile,
} from '../monitor';

let hostsBlockCurrentlyActive = false;

export function resetHostsBlockActiveState(): void {
  hostsBlockCurrentlyActive = false;
}

export function handleSetAutoLaunch(enabled: boolean): {
  ok: boolean;
  enabled: boolean;
  message?: string;
} {
  if (process.platform !== 'win32' && process.platform !== 'darwin') {
    return {
      ok: false,
      enabled: false,
      message: '当前操作系统不支持通过桌面端设置开机自启动。',
    };
  }

  try {
    const nextEnabled = Boolean(enabled);
    app.setLoginItemSettings(
      process.platform === 'darwin'
        ? { openAtLogin: nextEnabled, openAsHidden: false }
        : { openAtLogin: nextEnabled }
    );
    return {
      ok: true,
      enabled: nextEnabled,
      message: nextEnabled
        ? process.platform === 'darwin'
          ? '已开启 macOS 登录自动启动青禾学律（28 考研自律版）。'
          : '已开启系统开机自动启动青禾学律（28 考研自律版）。'
        : '已关闭开机自动启动。',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      enabled: false,
      message: `设置开机自启动失败：${message}`,
    };
  }
}

export async function handleToggleHostsBlock(
  enabled: boolean,
  domains?: string[],
  fallbackBlacklistDomains?: string[]
): Promise<{ ok: boolean; active: boolean; message?: string }> {
  if (enabled) {
    const targetDomains =
      Array.isArray(domains) && domains.length > 0
        ? domains
        : (fallbackBlacklistDomains ?? DEFAULT_WIN11_HOSTS_DOMAINS);
    const res = await applyHostsBlock(targetDomains);
    if (res.ok) {
      hostsBlockCurrentlyActive = true;
      return {
        ok: true,
        active: true,
        message: `已开启系统 hosts 域名屏蔽（${res.blockedCount ?? targetDomains.length} 个娱乐站点），退出软件或重启时将自动恢复网络。`,
      };
    }
    hostsBlockCurrentlyActive = false;
    return {
      ok: false,
      active: false,
      message:
        res.error ||
        '启用系统 hosts 屏蔽失败（需要管理员权限，已自动保持窗口级督学）。',
    };
  }

  const res = await restoreHostsFile();
  if (res.ok) {
    hostsBlockCurrentlyActive = false;
    return {
      ok: true,
      active: false,
      message: '已关闭系统 hosts 屏蔽并恢复所有网站正常访问。',
    };
  }

  return {
    ok: false,
    active: hostsBlockCurrentlyActive,
    message: res.error || '恢复系统 hosts 文件失败，请以管理员身份运行后重试。',
  };
}
