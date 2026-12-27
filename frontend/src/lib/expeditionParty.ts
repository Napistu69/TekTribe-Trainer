export const MAX_EXPEDITION_PARTY_SIZE = 3;
export const MAX_EXPEDITION_PARTIES_PER_MAP = 2;

export function isAdultCompanion(companion: { maturation_progress?: number; life_stage?: string }): boolean {
  return (companion.maturation_progress ?? 0) >= 1.0;
}

export function isCompanionAway(companion: { current_state?: string }): boolean {
  return companion.current_state === 'on_expedition' || companion.current_state === 'expedition';
}

export function partyBlockReason(companion: {
  maturation_progress?: number;
  life_stage?: string;
  current_state?: string;
  health_status?: number;
}): string | null {
  if (!isAdultCompanion(companion)) return 'Adults only';
  if (isCompanionAway(companion)) return 'On expedition';
  if ((companion.health_status ?? 1) < 0.5) return 'Too injured';
  return null;
}
