import { readFileSync } from 'fs';
import { resolve } from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { BulkDestroyByRarity } from '../BulkDestroyByRarity';
import { DestroyEggConfirm } from '../DestroyEggConfirm';
import { formatDestroyEggButton } from '../destroyEgg';

const dodo = { uuid: 'egg-dodo-1', rarity: 'common', species: 'dodo' };
const shelf = [
  dodo,
  { uuid: 'egg-dodo-2', rarity: 'common', species: 'parasaur' },
  { uuid: 'egg-trike', rarity: 'uncommon', species: 'trike' },
  { uuid: 'egg-raptor', rarity: 'uncommon', species: 'raptor' },
  { uuid: 'egg-stego', rarity: 'rare', species: 'stego' },
];

describe('destroy egg UI', () => {
  it('renders the Destroy Egg shard payout and a centered confirmation description', () => {
    expect(formatDestroyEggButton(dodo)).toContain('+10 Shards');
    const html = renderToStaticMarkup(
      <DestroyEggConfirm egg={dodo} loading={false} onCancel={() => undefined} onConfirm={() => undefined} />,
    );
    expect(html).toContain('data-destroy-egg-confirm');
    expect(html).toContain('You will gain +10 Element Shards');
    expect(html).toContain('Confirm Destroy');
    expect(html).toContain('egg-destroy-confirm-actions');
    const css = readFileSync(resolve(__dirname, '../../../index.css'), 'utf8');
    expect(css).toMatch(/\.egg-destroy-confirm[\s\S]*text-align:\s*center/);
    expect(css).toMatch(/\.egg-destroy-confirm-actions[\s\S]*justify-content:\s*center/);
  });

  it('renders per-rarity checkboxes with live counts and disables Destroy Selected until a rarity is checked', () => {
    const html = renderToStaticMarkup(
      <BulkDestroyByRarity
        eggs={shelf}
        selectedRarities={[]}
        confirming={false}
        loading={false}
        onToggleRarity={() => undefined}
        onAskConfirm={() => undefined}
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(html).toContain('Bulk Destroy by Rarity');
    expect(html).toContain('Common (2)');
    expect(html).toContain('Uncommon (2)');
    expect(html).toContain('Rare (1)');
    expect(html).toContain('data-bulk-destroy-rarity="common"');
    expect(html).toContain('Destroy Selected (0 eggs · +0 Shards)');
    expect(html).toContain('disabled');
    expect(html).not.toContain('data-bulk-destroy-confirm');
  });

  it('updates Destroy Selected totals and shows a centered bulk confirmation guard', () => {
    const selected = renderToStaticMarkup(
      <BulkDestroyByRarity
        eggs={shelf}
        selectedRarities={['common', 'uncommon']}
        confirming={false}
        loading={false}
        onToggleRarity={() => undefined}
        onAskConfirm={() => undefined}
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(selected).toContain('Destroy Selected (4 eggs · +65 Shards)');

    const confirming = renderToStaticMarkup(
      <BulkDestroyByRarity
        eggs={shelf}
        selectedRarities={['common', 'uncommon']}
        confirming
        loading={false}
        onToggleRarity={() => undefined}
        onAskConfirm={() => undefined}
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(confirming).toContain('data-bulk-destroy-confirm');
    expect(confirming).toContain('Destroy 4 Common and Uncommon eggs? You will gain +65 Element Shards. This cannot be undone.');
    expect(confirming).toContain('Confirm Destroy All');
    expect(confirming).toContain('Cancel');
    const css = readFileSync(resolve(__dirname, '../../../index.css'), 'utf8');
    expect(css).toMatch(/\.bulk-destroy-confirm[\s\S]*text-align:\s*center/);
    const hatchery = readFileSync(resolve(__dirname, '../../../views/HatcheryView.tsx'), 'utf8');
    expect(hatchery).toContain('BulkDestroyByRarity');
    expect(hatchery).toContain('releaseEggsBulk');
  });
});
