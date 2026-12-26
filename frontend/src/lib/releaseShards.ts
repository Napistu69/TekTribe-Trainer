/**
 * Release shard payouts mirrored from the backend.
 *
 * Eggs: `egg_service.release_egg` awards `duplicate_yield_shards` for the egg's
 * species in `backend/app/data/roster_v0_2.json`. Values differ by species even
 * inside the same rarity, so egg helpers take species (and optional rarity).
 *
 * Companions: `POST /api/companions/{uuid}/release` uses a rarity table and
 * falls back to 10 shards for unknown rarities.
 */

export const COMPANION_RELEASE_SHARDS_BY_RARITY: Record<string, number> = {
  common: 10,
  uncommon: 20,
  rare: 40,
  epic: 75,
  ascendant: 150,
  legendary: 300,
  mythic: 500,
};

export const EGG_RELEASE_SHARDS_BY_SPECIES: Record<string, number> = {
  parasaur: 10,
  dilo: 10,
  dodo: 10,
  trike: 20,
  ptera: 25,
  raptor: 25,
  stego: 40,
  carno: 45,
  ankylo: 50,
  argent: 75,
  allo: 80,
  mantis: 85,
  rex: 150,
  spino: 200,
};

export interface EggShardSource {
  species?: string | null;
  rarity?: string | null;
}

function normalizeKey(value?: string | null): string {
  return value?.trim().toLowerCase() ?? '';
}

/** Companion Release / Burn payout. Matches companions.py `shard_amounts`. */
export function getCompanionReleaseShards(rarity?: string | null): number {
  const key = normalizeKey(rarity);
  return COMPANION_RELEASE_SHARDS_BY_RARITY[key] ?? 10;
}

/**
 * Egg destroy payout. Matches `egg_service.release_egg` species yields.
 * Pass the egg object or a species id. A rarity-only value is not unique
 * (for example Uncommon Trike yields 20 while Raptor yields 25).
 */
export function getEggReleaseShards(eggOrSpecies?: EggShardSource | string | null): number {
  const species = typeof eggOrSpecies === 'string'
    ? eggOrSpecies
    : eggOrSpecies?.species;
  const speciesKey = normalizeKey(species);
  if (speciesKey && EGG_RELEASE_SHARDS_BY_SPECIES[speciesKey] != null) {
    return EGG_RELEASE_SHARDS_BY_SPECIES[speciesKey];
  }
  return 0;
}

export function sumEggReleaseShards(eggs: EggShardSource[]): number {
  return eggs.reduce((total, egg) => total + getEggReleaseShards(egg), 0);
}
