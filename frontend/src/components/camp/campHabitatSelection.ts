/** Camp habitat card selection — persist, prune, default, and toggle. */

export const CAMP_HABITAT_STORAGE_KEY = 'tektribe.camp.habitatIds.v1';

export const CAMP_HABITAT_EMPTY_HINT = 'Select cards below to place companions in the habitat';

export interface HabitatCompanionRef {
  uuid: string;
  species: string;
}

export interface HabitatStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): HabitatStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function pruneHabitatIds(ids: string[], rosterUuids: string[]): string[] {
  const allowed = new Set(rosterUuids);
  const seen = new Set<string>();
  const next: string[] = [];
  for (const id of ids) {
    if (!allowed.has(id) || seen.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  return next;
}

export function resolveActiveCompanionUuid(
  roster: HabitatCompanionRef[],
  activeSpecies: string | null | undefined,
): string | null {
  if (!activeSpecies) return null;
  return roster.find((companion) => companion.species === activeSpecies)?.uuid ?? null;
}

export function defaultHabitatIds(
  roster: HabitatCompanionRef[],
  activeUuid: string | null | undefined,
): string[] {
  if (roster.length === 0) return [];
  if (activeUuid && roster.some((companion) => companion.uuid === activeUuid)) {
    return [activeUuid];
  }
  return [roster[0].uuid];
}

export function readSavedHabitatIds(storage: HabitatStorage | null = defaultStorage()): string[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CAMP_HABITAT_STORAGE_KEY);
    if (raw == null) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return null;
  }
}

export function writeSavedHabitatIds(
  ids: string[],
  storage: HabitatStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(CAMP_HABITAT_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore quota / private-mode failures; in-memory selection still works.
  }
}

export function resolveHabitatIds(options: {
  saved: string[] | null;
  roster: HabitatCompanionRef[];
  activeUuid?: string | null;
}): string[] {
  const rosterUuids = options.roster.map((companion) => companion.uuid);
  if (options.saved === null) {
    return defaultHabitatIds(options.roster, options.activeUuid);
  }
  const pruned = pruneHabitatIds(options.saved, rosterUuids);
  if (options.saved.length > 0 && pruned.length === 0 && options.roster.length > 0) {
    return defaultHabitatIds(options.roster, options.activeUuid);
  }
  return pruned;
}

export function toggleHabitatId(ids: string[], uuid: string): string[] {
  return ids.includes(uuid) ? ids.filter((id) => id !== uuid) : [...ids, uuid];
}

export function isCompanionOnExpedition(companion: { current_state?: string }): boolean {
  return companion.current_state === 'on_expedition' || companion.current_state === 'expedition';
}

export function filterHabitatCompanions<T extends { uuid: string; current_state?: string }>(
  roster: T[],
  habitatIds: string[],
): T[] {
  const selected = new Set(habitatIds);
  return roster.filter((companion) => selected.has(companion.uuid));
}

export function filterRoamingHabitatCompanions<T extends { uuid: string; current_state?: string }>(
  roster: T[],
  habitatIds: string[],
): T[] {
  return filterHabitatCompanions(roster, habitatIds).filter(
    (companion) => !isCompanionOnExpedition(companion),
  );
}
