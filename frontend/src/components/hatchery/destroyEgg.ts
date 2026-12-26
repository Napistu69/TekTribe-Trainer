/** Hatchery destroy-egg helpers — confirm copy, selection, and the live release endpoint. */

export interface DestroyableEgg {
  uuid: string;
  rarity?: string | null;
  species?: string | null;
}

export interface DestroyEggResult {
  ok: boolean;
  message: string;
  shardsGained?: number | null;
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatEggDestroyLabel(egg: DestroyableEgg): string {
  const rarity = egg.rarity ? titleCase(egg.rarity) : 'Unknown';
  const species = egg.species?.trim() ? titleCase(egg.species.trim()) : 'unrevealed species';
  return `${rarity} ${species} egg (${egg.uuid})`;
}

export function nextSelectedEggAfterDestroy(
  remaining: DestroyableEgg[],
  destroyedUuid: string,
  currentSelected: string | null,
): string | null {
  if (remaining.length === 0) return null;
  if (currentSelected && currentSelected !== destroyedUuid && remaining.some((egg) => egg.uuid === currentSelected)) {
    return currentSelected;
  }
  return remaining[0].uuid;
}

export function removeEggFromList<T extends { uuid: string }>(eggs: T[], uuid: string): T[] {
  return eggs.filter((egg) => egg.uuid !== uuid);
}

export async function releaseEggRequest(
  apiUrl: string,
  sessionToken: string,
  eggUuid: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DestroyEggResult> {
  try {
    const response = await fetchImpl(`${apiUrl}/api/eggs/${eggUuid}/release`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (!response.ok) {
      try {
        const err = await response.json() as { detail?: string };
        return { ok: false, message: err.detail || 'Failed to destroy egg' };
      } catch {
        return { ok: false, message: 'Failed to destroy egg' };
      }
    }
    try {
      const result = await response.json() as { status?: string; shards_gained?: number | null };
      if (result.shards_gained == null) {
        return { ok: false, message: 'Egg could not be destroyed' };
      }
      return { ok: true, message: 'Egg destroyed', shardsGained: result.shards_gained };
    } catch {
      return { ok: true, message: 'Egg destroyed' };
    }
  } catch {
    return { ok: false, message: 'Network error' };
  }
}
