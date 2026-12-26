/** Companion Release / Burn helpers — lock guard, confirm copy, and roster cleanup. */

import { pruneHabitatIds } from '../camp/campHabitatSelection';
import { getCompanionReleaseShards } from '../../lib/releaseShards';

export interface BurnableCompanion {
  uuid: string;
  name?: string | null;
  species: string;
  rarity?: string | null;
  is_locked?: boolean;
}

export interface BurnCompanionResult {
  ok: boolean;
  message: string;
  shardsGained?: number;
}

export const LOCKED_BURN_HINT = 'Unlock this companion before burning the card.';

export function companionBurnName(companion: BurnableCompanion): string {
  const raw = companion.name?.trim() || companion.species;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function canBurnCompanion(companion: BurnableCompanion | null | undefined): boolean {
  return Boolean(companion) && !companion?.is_locked;
}

export function formatCompanionBurnButton(shards: number): string {
  return `Release / Burn Card (+${shards} Shards)`;
}

export function formatCompanionBurnConfirm(companion: BurnableCompanion, shards = getCompanionReleaseShards(companion.rarity)): string {
  const rarity = companion.rarity ? companion.rarity.charAt(0).toUpperCase() + companion.rarity.slice(1) : 'Unknown';
  return `Release / Burn ${companionBurnName(companion)} (${rarity})? You will gain +${shards} Element Shards. This permanently burns the card and cannot be undone.`;
}

export function pruneBurnedCompanionFromHabitat(habitatIds: string[], burnedUuid: string, remainingUuids: string[]): string[] {
  return pruneHabitatIds(habitatIds.filter((id) => id !== burnedUuid), remainingUuids);
}

export function nextSelectedAfterBurn<T extends { uuid: string }>(
  remaining: T[],
  burnedUuid: string,
  currentSelected: string | null,
): T | null {
  if (remaining.length === 0) return null;
  if (currentSelected && currentSelected !== burnedUuid) {
    const stillThere = remaining.find((item) => item.uuid === currentSelected);
    if (stillThere) return stillThere;
  }
  return remaining[0];
}

export async function releaseCompanionRequest(
  apiUrl: string,
  sessionToken: string,
  companionUuid: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BurnCompanionResult> {
  try {
    const response = await fetchImpl(`${apiUrl}/api/companions/${companionUuid}/release`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (!response.ok) {
      try {
        const err = await response.json() as { detail?: string };
        return { ok: false, message: err.detail || 'Release failed' };
      } catch {
        return { ok: false, message: 'Release failed' };
      }
    }
    try {
      const result = await response.json() as { shards_gained?: number };
      const shards = result.shards_gained ?? 0;
      return {
        ok: true,
        shardsGained: shards,
        message: `Card burned. +${shards} shards`,
      };
    } catch {
      return { ok: true, message: 'Card burned.' };
    }
  } catch {
    return { ok: false, message: 'Network error' };
  }
}
