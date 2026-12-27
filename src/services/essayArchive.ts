import type { AiRuntimeAttribution } from '../types';
import type {
  EssayGradingInput,
  EssayGradingResult,
  EssayKind,
  EssaySentenceUpgrade,
} from './ai/essayGrader';

// ============================================================================
// Wave 9 (v3.5.0) — 考研英语一作文练习轻量本地归档服务
// 独立 localStorage Key: qh_essay_practice_archive_v1
// 上限保留最近 30 篇，配额安全（QuotaExceededError 自动裁剪旧条目兜底，绝不崩溃）。
// ============================================================================

export const ESSAY_ARCHIVE_STORAGE_KEY = 'qh_essay_practice_archive_v1';
export const MAX_ESSAY_ARCHIVE_ITEMS = 30;

export interface EssayArchiveEntry {
  id: string;
  createdAt: string;
  kind: EssayKind;
  title: string;
  scenario?: string;
  templateId?: string;
  wordCount: number;
  elapsedSeconds: number;
  estimatedScore: number;
  maxScore: 10 | 20;
  overallBand: 1 | 2 | 3 | 4 | 5;
  overallBandLabel: string;
  dimensions: EssayGradingResult['dimensions'];
  originalEssay: string;
  sentenceUpgrades: EssaySentenceUpgrade[];
  upgradedEssay: string;
  summary: string;
  strengths: string[];
  priorities: string[];
  attribution: AiRuntimeAttribution;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return (globalThis as unknown as { localStorage?: Storage }).localStorage ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

function makeArchiveId(): string {
  return `essay-log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isValidEntry(raw: unknown): raw is EssayArchiveEntry {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.createdAt === 'string' &&
    (obj.kind === 'part_a' || obj.kind === 'part_b') &&
    typeof obj.title === 'string' &&
    typeof obj.wordCount === 'number' &&
    Number.isFinite(obj.wordCount) &&
    typeof obj.estimatedScore === 'number' &&
    Number.isFinite(obj.estimatedScore) &&
    (obj.maxScore === 10 || obj.maxScore === 20) &&
    typeof obj.originalEssay === 'string' &&
    Array.isArray(obj.sentenceUpgrades) &&
    typeof obj.upgradedEssay === 'string' &&
    Boolean(obj.dimensions && typeof obj.dimensions === 'object')
  );
}

function normalizeEntry(entry: EssayArchiveEntry): EssayArchiveEntry {
  const safeBand = Math.max(
    1,
    Math.min(5, Math.round(Number(entry.overallBand) || 3))
  ) as 1 | 2 | 3 | 4 | 5;

  const safeAttribution: AiRuntimeAttribution =
    entry.attribution && typeof entry.attribution === 'object'
      ? {
          engine: entry.attribution.engine || 'builtin',
          model: entry.attribution.model || '青禾内置 28 考研引擎',
          isLiveExternal: Boolean(entry.attribution.isLiveExternal),
          ...(entry.attribution.fallbackReason
            ? { fallbackReason: String(entry.attribution.fallbackReason) }
            : {}),
          ...(typeof entry.attribution.latencyMs === 'number' &&
          Number.isFinite(entry.attribution.latencyMs)
            ? { latencyMs: entry.attribution.latencyMs }
            : {}),
          timestamp: entry.attribution.timestamp || entry.createdAt,
        }
      : {
          engine: 'builtin',
          model: '青禾内置 28 考研引擎',
          isLiveExternal: false,
          timestamp: entry.createdAt,
        };

  return {
    ...entry,
    overallBand: safeBand,
    elapsedSeconds:
      typeof entry.elapsedSeconds === 'number' &&
      Number.isFinite(entry.elapsedSeconds) &&
      entry.elapsedSeconds >= 0
        ? Math.round(entry.elapsedSeconds)
        : 0,
    strengths: Array.isArray(entry.strengths) ? entry.strengths.map(String) : [],
    priorities: Array.isArray(entry.priorities) ? entry.priorities.map(String) : [],
    sentenceUpgrades: entry.sentenceUpgrades
      .filter(
        (u) =>
          u &&
          typeof u.original === 'string' &&
          typeof u.upgraded === 'string'
      )
      .slice(0, 8),
    attribution: safeAttribution,
  };
}

function persistArchiveQuotaSafe(entries: EssayArchiveEntry[]): EssayArchiveEntry[] {
  const storage = getSafeLocalStorage();
  const capped = entries.slice(0, MAX_ESSAY_ARCHIVE_ITEMS);
  if (!storage) return capped;

  // Progressively trim oldest records if localStorage quota is tight
  let working = capped;
  while (working.length > 0) {
    try {
      storage.setItem(ESSAY_ARCHIVE_STORAGE_KEY, JSON.stringify(working));
      return working;
    } catch {
      if (working.length === 1) {
        // Last resort: truncate long prose fields on single item so save still succeeds safely
        const slim: EssayArchiveEntry = {
          ...working[0],
          originalEssay: working[0].originalEssay.slice(0, 2400),
          upgradedEssay: working[0].upgradedEssay.slice(0, 2400),
          sentenceUpgrades: working[0].sentenceUpgrades.slice(0, 4),
        };
        try {
          storage.setItem(ESSAY_ARCHIVE_STORAGE_KEY, JSON.stringify([slim]));
          return [slim];
        } catch {
          return capped;
        }
      }
      working = working.slice(0, Math.max(1, Math.floor(working.length * 0.75)));
    }
  }

  try {
    storage.setItem(ESSAY_ARCHIVE_STORAGE_KEY, '[]');
  } catch {
    // Ignore restricted storage
  }
  return [];
}

export function loadEssayArchive(): EssayArchiveEntry[] {
  const storage = getSafeLocalStorage();
  if (!storage) return [];

  try {
    const raw = storage.getItem(ESSAY_ARCHIVE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const valid = parsed
      .filter(isValidEntry)
      .map(normalizeEntry)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    return valid.slice(0, MAX_ESSAY_ARCHIVE_ITEMS);
  } catch {
    return [];
  }
}

export function createEssayArchiveEntryFromResult(
  input: EssayGradingInput,
  result: EssayGradingResult,
  templateId?: string
): EssayArchiveEntry {
  const now = new Date().toISOString();
  return {
    id: makeArchiveId(),
    createdAt: now,
    kind: result.kind,
    title:
      input.promptTitle?.trim() ||
      (result.kind === 'part_a'
        ? '英语一 Part A 应用文限时练习'
        : '英语一 Part B 大作文限时练习'),
    scenario: input.promptScenario?.trim() || undefined,
    templateId,
    wordCount: result.analysis.wordCount,
    elapsedSeconds: Math.max(0, Math.round(input.elapsedSeconds ?? 0)),
    estimatedScore: result.estimatedScore,
    maxScore: result.maxScore,
    overallBand: result.overallBand,
    overallBandLabel: result.overallBandLabel,
    dimensions: result.dimensions,
    originalEssay: input.essayText.trim(),
    sentenceUpgrades: result.sentenceUpgrades,
    upgradedEssay: result.upgradedEssay,
    summary: result.summary,
    strengths: result.strengths,
    priorities: result.priorities,
    attribution: result.attribution,
  };
}

export function saveEssayArchiveEntry(
  entry: Omit<EssayArchiveEntry, 'id' | 'createdAt'> & {
    id?: string;
    createdAt?: string;
  }
): EssayArchiveEntry[] {
  const existing = loadEssayArchive();
  const fullEntry: EssayArchiveEntry = normalizeEntry({
    ...entry,
    id: entry.id || makeArchiveId(),
    createdAt: entry.createdAt || new Date().toISOString(),
  });
  const deduped = [fullEntry, ...existing.filter((item) => item.id !== fullEntry.id)];
  return persistArchiveQuotaSafe(deduped);
}

export function deleteEssayArchiveEntry(id: string): EssayArchiveEntry[] {
  const existing = loadEssayArchive();
  const next = existing.filter((item) => item.id !== id);
  return persistArchiveQuotaSafe(next);
}

export function clearEssayArchive(): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.removeItem(ESSAY_ARCHIVE_STORAGE_KEY);
  } catch {
    // Ignore restricted storage
  }
}
