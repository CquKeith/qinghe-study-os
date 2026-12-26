export type SettingsTabId =
  | 'appearance'
  | 'supervision'
  | 'ai'
  | 'vault_sync'
  | 'profile_version';

export const SECTION_TO_TAB: Record<string, SettingsTabId> = {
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

export function normalizeSectionId(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#/, '');
  return cleaned || null;
}

export function getTabForSection(sectionId: string | null): SettingsTabId | null {
  if (!sectionId) return null;
  return SECTION_TO_TAB[sectionId] ?? null;
}

export function formatByteSize(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatSettingsTimestamp(iso: string): string {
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
