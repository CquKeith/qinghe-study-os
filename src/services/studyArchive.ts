import type { StudyAppState } from '../types';

export const CURRENT_SCHEMA_VERSION = 4;
export const MIN_MIGRATABLE_SCHEMA_VERSION = 3;

export function isSupportedStateVersion(version: unknown): boolean {
  return version === MIN_MIGRATABLE_SCHEMA_VERSION || version === CURRENT_SCHEMA_VERSION;
}

/** Shared minimum archive shape before either the desktop or web client replaces a file. */
export function isValidStudyAppStateObject(candidate: unknown): candidate is StudyAppState {
  if (!candidate || typeof candidate !== 'object') return false;
  const state = candidate as Partial<StudyAppState>;
  return (
    isSupportedStateVersion(state.version) &&
    typeof state.studentProfile?.name === 'string' &&
    [state.courses, state.nodes, state.tasks, state.questions].every((items) =>
      Array.isArray(items) && items.every((item) => typeof item?.id === 'string' && item.id.trim())
    )
  );
}
