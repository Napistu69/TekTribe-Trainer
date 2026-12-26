/** Hatchery destroy-egg helpers — confirm copy, selection, and the live release endpoint. */

import { getEggReleaseShards, sumEggReleaseShards, type EggShardSource } from '../../lib/releaseShards';

export interface DestroyableEgg extends EggShardSource {
  uuid: string;
}

export interface DestroyEggResult {
  ok: boolean;
  message: string;
  shardsGained?: number | null;
}

export interface BulkDestroyEggsResult {
  ok: boolean;
  destroyedCount: number;
  failedCount: number;
  shardsGained: number;
  destroyedUuids: string[];
  message: string;
}

export const BULK_DESTROY_RARITY_ORDER = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'ascendant',
  'mythic',
] as const;

export interface RarityEggGroup {
  rarity: string;
  count: number;
  shards: number;
  eggs: DestroyableEgg[];
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatEggDestroyLabel(egg: DestroyableEgg): string {
  const rarity = egg.rarity ? titleCase(egg.rarity) : 'Unknown';
  const species = egg.species?.trim() ? titleCase(egg.species.trim()) : 'unrevealed species';
  return `${rarity} ${species} egg (${egg.uuid})`;
}

export function formatDestroyEggButton(egg: DestroyableEgg): string {
  return `Destroy Egg (+${getEggReleaseShards(egg)} Shards)`;
}

export function formatEggDestroyConfirm(egg: DestroyableEgg): string {
  const shards = getEggReleaseShards(egg);
  return `Destroy this ${formatEggDestroyLabel(egg)}? You will gain +${shards} Element Shards. This cannot be undone.`;
}

export function formatEggDestroySuccess(shardsGained?: number | null): string {
  if (shardsGained == null) return 'Egg destroyed';
  return `Egg destroyed. +${shardsGained} shards`;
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

export function nextSelectedEggAfterBulkDestroy(
  remaining: DestroyableEgg[],
  destroyedUuids: string[],
  currentSelected: string | null,
): string | null {
  if (remaining.length === 0) return null;
  const destroyed = new Set(destroyedUuids);
  if (currentSelected && !destroyed.has(currentSelected) && remaining.some((egg) => egg.uuid === currentSelected)) {
    return currentSelected;
  }
  return remaining[0].uuid;
}

export function removeEggFromList<T extends { uuid: string }>(eggs: T[], uuid: string): T[] {
  return eggs.filter((egg) => egg.uuid !== uuid);
}

export function removeEggsFromList<T extends { uuid: string }>(eggs: T[], uuids: string[]): T[] {
  const destroyed = new Set(uuids);
  return eggs.filter((egg) => !destroyed.has(egg.uuid));
}

export function groupEggsByRarity(eggs: DestroyableEgg[]): RarityEggGroup[] {
  const groups = new Map<string, DestroyableEgg[]>();
  for (const egg of eggs) {
    const rarity = (egg.rarity || 'common').toLowerCase();
    const list = groups.get(rarity) ?? [];
    list.push(egg);
    groups.set(rarity, list);
  }

  const ordered: RarityEggGroup[] = [];
  for (const rarity of BULK_DESTROY_RARITY_ORDER) {
    const list = groups.get(rarity);
    if (!list?.length) continue;
    ordered.push({
      rarity,
      count: list.length,
      shards: sumEggReleaseShards(list),
      eggs: list,
    });
    groups.delete(rarity);
  }
  for (const [rarity, list] of groups) {
    ordered.push({
      rarity,
      count: list.length,
      shards: sumEggReleaseShards(list),
      eggs: list,
    });
  }
  return ordered;
}

export function eggsMatchingRarities(eggs: DestroyableEgg[], rarities: Iterable<string>): DestroyableEgg[] {
  const selected = new Set([...rarities].map((rarity) => rarity.toLowerCase()));
  return eggs.filter((egg) => selected.has((egg.rarity || 'common').toLowerCase()));
}

export function formatBulkDestroyButton(count: number, shards: number): string {
  const eggWord = count === 1 ? 'egg' : 'eggs';
  return `Destroy Selected (${count} ${eggWord} · +${shards} Shards)`;
}

export function formatBulkDestroyConfirm(rarities: string[], count: number, shards: number): string {
  const names = rarities.map((rarity) => titleCase(rarity));
  const rarityLabel = names.length === 0
    ? 'selected'
    : names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const eggWord = count === 1 ? 'egg' : 'eggs';
  return `Destroy ${count} ${rarityLabel} ${eggWord}? You will gain +${shards} Element Shards. This cannot be undone.`;
}

export function formatBulkDestroySuccess(destroyedCount: number, shardsGained: number, failedCount = 0): string {
  const eggWord = destroyedCount === 1 ? 'egg' : 'eggs';
  const gained = `Destroyed ${destroyedCount} ${eggWord} (+${shardsGained} Shards)`;
  if (failedCount <= 0) return gained;
  const failWord = failedCount === 1 ? 'egg' : 'eggs';
  return `${gained}. ${failedCount} ${failWord} could not be destroyed.`;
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
      return {
        ok: true,
        message: formatEggDestroySuccess(result.shards_gained),
        shardsGained: result.shards_gained,
      };
    } catch {
      return { ok: true, message: 'Egg destroyed' };
    }
  } catch {
    return { ok: false, message: 'Network error' };
  }
}

export async function releaseEggsBulk(
  apiUrl: string,
  sessionToken: string,
  eggs: DestroyableEgg[],
  fetchImpl: typeof fetch = fetch,
): Promise<BulkDestroyEggsResult> {
  const destroyedUuids: string[] = [];
  let shardsGained = 0;
  let failedCount = 0;
  let lastError = '';

  for (const egg of eggs) {
    const result = await releaseEggRequest(apiUrl, sessionToken, egg.uuid, fetchImpl);
    if (result.ok) {
      destroyedUuids.push(egg.uuid);
      shardsGained += result.shardsGained ?? 0;
    } else {
      failedCount += 1;
      lastError = result.message;
    }
  }

  if (destroyedUuids.length === 0) {
    return {
      ok: false,
      destroyedCount: 0,
      failedCount,
      shardsGained: 0,
      destroyedUuids,
      message: lastError || 'Failed to destroy eggs',
    };
  }

  return {
    ok: failedCount === 0,
    destroyedCount: destroyedUuids.length,
    failedCount,
    shardsGained,
    destroyedUuids,
    message: formatBulkDestroySuccess(destroyedUuids.length, shardsGained, failedCount),
  };
}
