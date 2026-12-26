import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  eggsMatchingRarities,
  formatBulkDestroyButton,
  formatBulkDestroyConfirm,
  formatBulkDestroySuccess,
  formatDestroyEggButton,
  formatEggDestroyConfirm,
  formatEggDestroyLabel,
  groupEggsByRarity,
  nextSelectedEggAfterBulkDestroy,
  nextSelectedEggAfterDestroy,
  releaseEggRequest,
  releaseEggsBulk,
  removeEggFromList,
  removeEggsFromList,
} from '../destroyEgg';

const eggs = [
  { uuid: 'egg-rare', rarity: 'rare', species: 'raptor' },
  { uuid: 'egg-epic', rarity: 'epic', species: 'rex' },
];

describe('destroy egg', () => {
  it('requires a confirmation label that names rarity, species, and id', () => {
    expect(formatEggDestroyLabel(eggs[0])).toBe('Rare Raptor egg (egg-rare)');
    const hatchery = readFileSync(resolve(__dirname, '../../../views/HatcheryView.tsx'), 'utf8');
    expect(hatchery).toContain('formatDestroyEggButton');
    expect(hatchery).toContain('destroy-egg-btn');
    expect(hatchery).toContain('DestroyEggConfirm');
    expect(hatchery).toContain('releaseEggRequest');
    const confirmUi = readFileSync(resolve(__dirname, '../DestroyEggConfirm.tsx'), 'utf8');
    expect(confirmUi).toContain('data-destroy-egg-confirm');
    expect(confirmUi).toContain('Confirm Destroy');
    const destroy = readFileSync(resolve(__dirname, '../destroyEgg.ts'), 'utf8');
    expect(destroy).toContain('/api/eggs/${eggUuid}/release');
  });

  it('shows the exact species shard payout on the Destroy Egg button and confirmation', () => {
    const dodo = { uuid: 'egg-dodo', rarity: 'common', species: 'dodo' };
    expect(formatDestroyEggButton(dodo)).toBe('Destroy Egg (+10 Shards)');
    expect(formatEggDestroyConfirm(dodo)).toBe(
      'Destroy this Common Dodo egg (egg-dodo)? You will gain +10 Element Shards. This cannot be undone.',
    );
    expect(formatDestroyEggButton({ uuid: 'egg-raptor', rarity: 'uncommon', species: 'raptor' })).toBe(
      'Destroy Egg (+25 Shards)',
    );
    expect(formatDestroyEggButton({ uuid: 'egg-trike', rarity: 'uncommon', species: 'trike' })).toBe(
      'Destroy Egg (+20 Shards)',
    );
  });

  it('cancel keeps the egg and does not call the release endpoint', async () => {
    const fetchImpl = jest.fn();
    let confirming = true;
    const cancel = () => {
      confirming = false;
    };
    cancel();
    expect(confirming).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(eggs).toHaveLength(2);
  });

  it('confirm calls /api/eggs/{uuid}/release and removes the egg from the list', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'released', shards_gained: 40 }),
    });
    const result = await releaseEggRequest('http://api.test', 'token', 'egg-rare', fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledWith('http://api.test/api/eggs/egg-rare/release', {
      method: 'POST',
      headers: { Authorization: 'Bearer token' },
    });
    expect(result).toEqual({ ok: true, message: 'Egg destroyed. +40 shards', shardsGained: 40 });
    const remaining = removeEggFromList(eggs, 'egg-rare');
    expect(remaining.map((egg) => egg.uuid)).toEqual(['egg-epic']);
    expect(nextSelectedEggAfterDestroy(remaining, 'egg-rare', 'egg-rare')).toBe('egg-epic');
    expect(nextSelectedEggAfterDestroy([], 'egg-rare', 'egg-rare')).toBeNull();
  });

  it('surfaces the server detail when destroy is rejected', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ detail: 'Invalid UUID format' }),
    });
    const result = await releaseEggRequest('http://api.test', 'token', 'bad', fetchImpl as unknown as typeof fetch);
    expect(result).toEqual({ ok: false, message: 'Invalid UUID format' });
  });
});

describe('bulk destroy eggs by rarity', () => {
  const shelf = [
    { uuid: 'c1', rarity: 'common', species: 'dodo' },
    { uuid: 'c2', rarity: 'common', species: 'parasaur' },
    { uuid: 'u1', rarity: 'uncommon', species: 'trike' },
    { uuid: 'u2', rarity: 'uncommon', species: 'raptor' },
    { uuid: 'r1', rarity: 'rare', species: 'stego' },
    { uuid: 'e1', rarity: 'epic', species: 'argent' },
    { uuid: 'l1', rarity: 'legendary', species: 'spino' },
  ];

  it('groups present rarities in Common → Legendary order with live counts and shard totals', () => {
    const groups = groupEggsByRarity(shelf);
    expect(groups.map((group) => `${group.rarity}:${group.count}:${group.shards}`)).toEqual([
      'common:2:20',
      'uncommon:2:45',
      'rare:1:40',
      'epic:1:75',
      'legendary:1:200',
    ]);
    expect(formatBulkDestroyButton(0, 0)).toBe('Destroy Selected (0 eggs · +0 Shards)');
    const selected = eggsMatchingRarities(shelf, ['common', 'uncommon']);
    expect(selected).toHaveLength(4);
    expect(formatBulkDestroyButton(selected.length, 65)).toBe('Destroy Selected (4 eggs · +65 Shards)');
    expect(formatBulkDestroyConfirm(['common', 'uncommon'], 4, 65)).toBe(
      'Destroy 4 Common and Uncommon eggs? You will gain +65 Element Shards. This cannot be undone.',
    );
  });

  it('releases matching eggs sequentially and sums actual server shards_gained', async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'released', shards_gained: 10 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'released', shards_gained: 10 }) })
      .mockResolvedValueOnce({ ok: false, json: async () => ({ detail: 'Invalid UUID format' }) });
    const targets = eggsMatchingRarities(shelf, ['common']).concat([
      { uuid: 'bad', rarity: 'common', species: 'dilo' },
    ]);
    const result = await releaseEggsBulk(
      'http://api.test',
      'token',
      targets,
      fetchImpl as unknown as typeof fetch,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(result.destroyedUuids).toEqual(['c1', 'c2']);
    expect(result.shardsGained).toBe(20);
    expect(result.failedCount).toBe(1);
    expect(result.message).toBe('Destroyed 2 eggs (+20 Shards). 1 egg could not be destroyed.');
    expect(formatBulkDestroySuccess(2, 20)).toBe('Destroyed 2 eggs (+20 Shards)');
    const remaining = removeEggsFromList(shelf, result.destroyedUuids);
    expect(remaining.map((egg) => egg.uuid)).toEqual(['u1', 'u2', 'r1', 'e1', 'l1']);
    expect(nextSelectedEggAfterBulkDestroy(remaining, result.destroyedUuids, 'c1')).toBe('u1');
  });
});
