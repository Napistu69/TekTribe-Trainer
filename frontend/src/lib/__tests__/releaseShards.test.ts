import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  COMPANION_RELEASE_SHARDS_BY_RARITY,
  EGG_RELEASE_SHARDS_BY_SPECIES,
  getCompanionReleaseShards,
  getEggReleaseShards,
  sumEggReleaseShards,
} from '../releaseShards';

const roster = JSON.parse(
  readFileSync(resolve(__dirname, '../../../../backend/app/data/roster_v0_2.json'), 'utf8'),
) as { creatures: Array<{ creature_id: string; rarity: string; duplicate_yield_shards: number }> };

const companionsApi = readFileSync(
  resolve(__dirname, '../../../../backend/app/api/companions.py'),
  'utf8',
);

describe('release shard helpers', () => {
  it('matches egg_service species yields from the roster', () => {
    for (const creature of roster.creatures) {
      expect(EGG_RELEASE_SHARDS_BY_SPECIES[creature.creature_id]).toBe(creature.duplicate_yield_shards);
      expect(getEggReleaseShards(creature.creature_id)).toBe(creature.duplicate_yield_shards);
      expect(getEggReleaseShards({ species: creature.creature_id, rarity: creature.rarity })).toBe(
        creature.duplicate_yield_shards,
      );
    }
    expect(getEggReleaseShards({ species: 'dodo', rarity: 'common' })).toBe(10);
    expect(getEggReleaseShards({ species: 'trike', rarity: 'uncommon' })).toBe(20);
    expect(getEggReleaseShards({ species: 'raptor', rarity: 'uncommon' })).toBe(25);
    expect(sumEggReleaseShards([
      { species: 'dodo', rarity: 'common' },
      { species: 'raptor', rarity: 'uncommon' },
    ])).toBe(35);
  });

  it('matches companion release rarity payouts from companions.py', () => {
    expect(companionsApi).toContain('"common": 10');
    expect(companionsApi).toContain('"uncommon": 20');
    expect(companionsApi).toContain('"rare": 40');
    expect(companionsApi).toContain('"epic": 75');
    expect(companionsApi).toContain('"legendary": 300');
    expect(getCompanionReleaseShards('common')).toBe(10);
    expect(getCompanionReleaseShards('uncommon')).toBe(20);
    expect(getCompanionReleaseShards('rare')).toBe(40);
    expect(getCompanionReleaseShards('epic')).toBe(75);
    expect(getCompanionReleaseShards('legendary')).toBe(300);
    expect(getCompanionReleaseShards('unknown')).toBe(10);
    expect(COMPANION_RELEASE_SHARDS_BY_RARITY.mythic).toBe(500);
  });
});
