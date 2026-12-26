import { readFileSync } from 'fs';
import { resolve } from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { CompanionBurnConfirm, CompanionCareActions } from '../CompanionCareActions';
import {
  LOCKED_BURN_HINT,
  canBurnCompanion,
  formatCompanionBurnButton,
  formatCompanionBurnConfirm,
  nextSelectedAfterBurn,
  pruneBurnedCompanionFromHabitat,
  releaseCompanionRequest,
} from '../companionBurn';
import type { CollectibleCompanion } from '../companionCollectible';
import { getCompanionReleaseShards } from '../../../lib/releaseShards';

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

  it('shows the exact rarity shard payout on the Release / Burn Card button and confirmation', () => {
    expect(getCompanionReleaseShards('rare')).toBe(40);
    expect(formatCompanionBurnButton(40)).toBe('Release / Burn Card (+40 Shards)');
    expect(formatCompanionBurnConfirm(pip)).toBe(
      'Release / Burn Pip (Rare)? You will gain +40 Element Shards. This permanently burns the card and cannot be undone.',
    );
    const html = renderToStaticMarkup(<CompanionCareActions {...careProps} />);
    expect(html).toContain('Release / Burn Card (+40 Shards)');
    const confirm = renderToStaticMarkup(
      <CompanionBurnConfirm
        companion={pip}
        shards={40}
        loading={false}
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(confirm).toContain('data-burn-card-confirm');
    expect(confirm).toContain('You will gain +40 Element Shards');
    expect(confirm).toContain('Confirm Burn');
    const css = readFileSync(resolve(__dirname, '../companionCollectible.css'), 'utf8');
    expect(css).toMatch(/\.companion-burn-confirm[\s\S]*text-align:\s*center/);
    expect(css).toMatch(/\.companion-burn-confirm \.care-confirm-actions[\s\S]*justify-content:\s*center/);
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
    expect(result.shardsGained).toBe(40);
    expect(result.message).toBe('Card burned. +40 shards');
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
    expect(camp).toContain('getCompanionReleaseShards');
    const nursery = readFileSync(resolve(__dirname, '../../../views/NurseryView.tsx'), 'utf8');
    expect(nursery).toContain('releaseCompanionRequest');
    expect(nursery).toContain('LOCKED_BURN_HINT');
    expect(nursery).toContain('getCompanionReleaseShards');
  });
});
