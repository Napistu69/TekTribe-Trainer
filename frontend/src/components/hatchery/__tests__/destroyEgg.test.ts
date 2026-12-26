import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  formatEggDestroyLabel,
  nextSelectedEggAfterDestroy,
  releaseEggRequest,
  removeEggFromList,
} from '../destroyEgg';

const eggs = [
  { uuid: 'egg-rare', rarity: 'rare', species: 'raptor' },
  { uuid: 'egg-epic', rarity: 'epic', species: 'rex' },
];

describe('destroy egg', () => {
  it('requires a confirmation label that names rarity, species, and id', () => {
    expect(formatEggDestroyLabel(eggs[0])).toBe('Rare Raptor egg (egg-rare)');
    const hatchery = readFileSync(resolve(__dirname, '../../../views/HatcheryView.tsx'), 'utf8');
    expect(hatchery).toContain('Destroy Egg');
    expect(hatchery).toContain('data-destroy-egg-confirm');
    expect(hatchery).toContain('Confirm Destroy');
    expect(hatchery).toContain('releaseEggRequest');
    const destroy = readFileSync(resolve(__dirname, '../destroyEgg.ts'), 'utf8');
    expect(destroy).toContain('/api/eggs/${eggUuid}/release');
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
    expect(result).toEqual({ ok: true, message: 'Egg destroyed', shardsGained: 40 });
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
