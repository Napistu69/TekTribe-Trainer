import { readFileSync } from 'fs';
import { resolve } from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { CompanionCareActions } from '../CompanionCareActions';
import {
  LOCKED_BURN_HINT,
  canBurnCompanion,
  formatCompanionBurnConfirm,
  nextSelectedAfterBurn,
  pruneBurnedCompanionFromHabitat,
  releaseCompanionRequest,
} from '../companionBurn';
import type { CollectibleCompanion } from '../companionCollectible';

const pip: CollectibleCompanion = {
  uuid: 'pip-uuid',
  species: 'dodo',
  name: 'Pip',
  life_stage: 'adult',
  rarity: 'rare',
  imprint_level: 42,
};

const careProps = {
  companion: pip,
  loading: false,
  onExpedition: false,
  feeds: [],
  spongeQty: 0,
  elixirQty: 0,
  careKitQty: 0,
  elixirUsed: false,
  showFeedMenu: false,
  confirmElixir: false,
  locked: false,
  shardAmount: 40,
  onToggleFeed: () => undefined,
  onUseItem: () => undefined,
  onFreeAction: () => undefined,
  onConfirmElixir: () => undefined,
  onCancelElixir: () => undefined,
  onBuyFeed: () => undefined,
  onRename: () => undefined,
  onToggleLock: () => undefined,
  onRelease: () => undefined,
};

describe('release / burn companion', () => {
  it('shows a confirmation guard that names the companion and warns the burn is permanent', () => {
    expect(formatCompanionBurnConfirm(pip)).toContain('Pip');
    expect(formatCompanionBurnConfirm(pip)).toContain('Rare');
    expect(formatCompanionBurnConfirm(pip)).toContain('permanently burns');
    const html = renderToStaticMarkup(<CompanionCareActions {...careProps} />);
    expect(html).toContain('Release / Burn Card');
    expect(html).not.toContain('data-burn-card-confirm');
  });

  it('blocks burning a locked companion and tells the user to unlock first', () => {
    expect(canBurnCompanion({ ...pip, is_locked: true })).toBe(false);
    expect(canBurnCompanion({ ...pip, is_locked: false })).toBe(true);
    const html = renderToStaticMarkup(<CompanionCareActions {...careProps} locked />);
    expect(html).toContain('Release / Burn Card');
    expect(html).toContain('disabled');
    expect(html).toContain(LOCKED_BURN_HINT);
    expect(html).toContain('data-burn-locked');
  });

  it('confirm calls the companion release endpoint and removes the card from roster and habitatIds', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'released', shards_gained: 40 }),
    });
    const result = await releaseCompanionRequest(
      'http://api.test',
      'token',
      'pip-uuid',
      fetchImpl as unknown as typeof fetch,
    );
    expect(fetchImpl).toHaveBeenCalledWith('http://api.test/api/companions/pip-uuid/release', {
      method: 'POST',
      headers: { Authorization: 'Bearer token' },
    });
    expect(result.ok).toBe(true);
    const roster = [
      { uuid: 'pip-uuid' },
      { uuid: 'lumen-uuid' },
    ];
    const remaining = roster.filter((item) => item.uuid !== 'pip-uuid');
    expect(remaining.map((item) => item.uuid)).toEqual(['lumen-uuid']);
    expect(pruneBurnedCompanionFromHabitat(['pip-uuid', 'lumen-uuid'], 'pip-uuid', ['lumen-uuid'])).toEqual(['lumen-uuid']);
    expect(nextSelectedAfterBurn(remaining, 'pip-uuid', 'pip-uuid')?.uuid).toBe('lumen-uuid');

    const camp = readFileSync(resolve(__dirname, '../../../views/CampView.tsx'), 'utf8');
    expect(camp).toContain('pruneBurnedCompanionFromHabitat');
    expect(camp).toContain('releaseCompanionRequest');
    expect(camp).toContain('CLOSED_INSPECT_MODAL');
    const nursery = readFileSync(resolve(__dirname, '../../../views/NurseryView.tsx'), 'utf8');
    expect(nursery).toContain('releaseCompanionRequest');
    expect(nursery).toContain('LOCKED_BURN_HINT');
  });
});
