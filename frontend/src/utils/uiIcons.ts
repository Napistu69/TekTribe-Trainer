/** Centralized P2 Ancient Future Tek UI icon maps. Filenames stay exact. */

import type { PillarId } from '../navigation/pillars';

export const UI_ICON_DIR = '/assets/icons';

export const P2_ICON_FILES = [
  'nav_map.png',
  'nav_explore.png',
  'nav_hatchery.png',
  'nav_camp.png',
  'nav_shop.png',
  'train_target_tap.png',
  'train_rhythm_graze.png',
  'train_charge_line.png',
  'train_sprint_course.png',
  'train_sky_glide.png',
  'train_alpha_resolve.png',
  'care_feed.png',
  'care_imprint.png',
  'care_elixir.png',
  'care_rest.png',
  'badge_locked.png',
  'badge_unlocked.png',
] as const;

export type P2IconFile = (typeof P2_ICON_FILES)[number];

export type CareActionId = 'feed' | 'imprint' | 'elixir' | 'rest';
export type ExpeditionBadgeId = 'locked' | 'unlocked';

/** Training mini-game IDs from `training_service.py` / TrainingView. */
export type TrainingGameId =
  | 'target_tap'
  | 'rhythm_graze'
  | 'charge_line'
  | 'sprint_course'
  | 'sky_glide'
  | 'alpha_resolve';

function iconPath(file: P2IconFile): string {
  return `${UI_ICON_DIR}/${file}`;
}

export const NAV_ICON_FILES: Record<PillarId, P2IconFile> = {
  map: 'nav_map.png',
  explore: 'nav_explore.png',
  hatchery: 'nav_hatchery.png',
  camp: 'nav_camp.png',
  shop: 'nav_shop.png',
};

export const TRAINING_GAME_ICON_FILES: Record<TrainingGameId, P2IconFile> = {
  target_tap: 'train_target_tap.png',
  rhythm_graze: 'train_rhythm_graze.png',
  charge_line: 'train_charge_line.png',
  sprint_course: 'train_sprint_course.png',
  sky_glide: 'train_sky_glide.png',
  alpha_resolve: 'train_alpha_resolve.png',
};

export const CARE_ACTION_ICON_FILES: Record<CareActionId, P2IconFile> = {
  feed: 'care_feed.png',
  imprint: 'care_imprint.png',
  elixir: 'care_elixir.png',
  rest: 'care_rest.png',
};

export const EXPEDITION_BADGE_FILES: Record<ExpeditionBadgeId, P2IconFile> = {
  locked: 'badge_locked.png',
  unlocked: 'badge_unlocked.png',
};

export const P2_ID_TO_FILE: Record<string, P2IconFile> = {
  ...NAV_ICON_FILES,
  ...TRAINING_GAME_ICON_FILES,
  ...CARE_ACTION_ICON_FILES,
  ...Object.fromEntries(
    Object.entries(EXPEDITION_BADGE_FILES).map(([id, file]) => [`expedition_${id}`, file]),
  ),
};

function mapIcons<K extends string>(files: Record<K, P2IconFile>): Record<K, string> {
  return Object.fromEntries(
    Object.entries(files).map(([id, file]) => [id, iconPath(file as P2IconFile)]),
  ) as Record<K, string>;
}

export const NAV_ICONS = mapIcons(NAV_ICON_FILES);
export const TRAINING_GAME_ICONS = mapIcons(TRAINING_GAME_ICON_FILES);
export const CARE_ACTION_ICONS = mapIcons(CARE_ACTION_ICON_FILES);
export const EXPEDITION_BADGE_ICONS = mapIcons(EXPEDITION_BADGE_FILES);

export function getNavIcon(pillarId: PillarId): string {
  return NAV_ICONS[pillarId];
}

export function getTrainingGameIcon(gameId: TrainingGameId): string;
export function getTrainingGameIcon(gameId: string | null | undefined): string | null;
export function getTrainingGameIcon(gameId: string | null | undefined): string | null {
  if (!gameId) return null;
  return TRAINING_GAME_ICONS[gameId as TrainingGameId] ?? null;
}

export function getCareActionIcon(action: CareActionId): string;
export function getCareActionIcon(action: string | null | undefined): string | null;
export function getCareActionIcon(action: string | null | undefined): string | null {
  if (!action) return null;
  return CARE_ACTION_ICONS[action as CareActionId] ?? null;
}

export function getExpeditionBadgeIcon(status: ExpeditionBadgeId | boolean): string {
  const key: ExpeditionBadgeId = status === true || status === 'unlocked' ? 'unlocked' : 'locked';
  return EXPEDITION_BADGE_ICONS[key];
}

export function uiIconFileForId(id: string): P2IconFile | null {
  return P2_ID_TO_FILE[id] ?? null;
}
