import { eggRarityLook } from './eggRarityPalette';
import {
  eggsMatchingRarities,
  formatBulkDestroyButton,
  formatBulkDestroyConfirm,
  groupEggsByRarity,
  type DestroyableEgg,
} from './destroyEgg';
import { sumEggReleaseShards } from '../../lib/releaseShards';

export interface BulkDestroyByRarityProps {
  eggs: DestroyableEgg[];
  selectedRarities: string[];
  confirming: boolean;
  loading: boolean;
  onToggleRarity: (rarity: string) => void;
  onAskConfirm: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function BulkDestroyByRarity({
  eggs,
  selectedRarities,
  confirming,
  loading,
  onToggleRarity,
  onAskConfirm,
  onCancel,
  onConfirm,
}: BulkDestroyByRarityProps) {
  if (eggs.length === 0) return null;

  const groups = groupEggsByRarity(eggs);
  const selectedEggs = eggsMatchingRarities(eggs, selectedRarities);
  const selectedCount = selectedEggs.length;
  const selectedShards = sumEggReleaseShards(selectedEggs);
  const selectedSet = new Set(selectedRarities.map((rarity) => rarity.toLowerCase()));
  const checkedRarities = groups
    .map((group) => group.rarity)
    .filter((rarity) => selectedSet.has(rarity));

  return (
    <section className="bulk-destroy-bar" data-bulk-destroy-bar="">
      <div className="bulk-destroy-heading">
        <h2>Bulk Destroy by Rarity</h2>
        <p>Check rarities to release every matching egg for Element Shards.</p>
      </div>
      <div className="bulk-destroy-rarities" role="group" aria-label="Destroy eggs by rarity">
        {groups.map((group) => {
          const look = eggRarityLook(group.rarity);
          const checked = selectedSet.has(group.rarity);
          const label = `${look.name} (${group.count})`;
          return (
            <label
              key={group.rarity}
              className={`bulk-destroy-rarity${checked ? ' is-checked' : ''}`}
              data-bulk-destroy-rarity={group.rarity}
              style={{
                color: look.uiText,
                borderColor: look.uiBorder,
                background: checked ? look.uiPillBg : 'transparent',
                boxShadow: checked ? `0 0 12px ${look.uiGlow}` : undefined,
              }}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={loading}
                onChange={() => onToggleRarity(group.rarity)}
              />
              <span>{label}</span>
            </label>
          );
        })}
      </div>
      {!confirming ? (
        <button
          className="btn-danger bulk-destroy-btn"
          type="button"
          data-bulk-destroy-btn=""
          disabled={loading || selectedCount === 0}
          onClick={onAskConfirm}
        >
          {formatBulkDestroyButton(selectedCount, selectedShards)}
        </button>
      ) : (
        <div className="egg-destroy-confirm bulk-destroy-confirm" data-bulk-destroy-confirm="">
          <p>{formatBulkDestroyConfirm(checkedRarities, selectedCount, selectedShards)}</p>
          <div className="egg-destroy-confirm-actions">
            <button className="btn-secondary" type="button" onClick={onCancel} disabled={loading}>
              Cancel
            </button>
            <button className="btn-danger" type="button" onClick={onConfirm} disabled={loading || selectedCount === 0}>
              {loading ? 'Destroying...' : 'Confirm Destroy All'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
