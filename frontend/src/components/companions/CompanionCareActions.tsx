import type { CollectibleCompanion } from './companionCollectible';

export interface CareFeedItem {
  item_id: string;
  name: string;
  quantity: number;
}

export interface CompanionCareActionsProps {
  companion: CollectibleCompanion;
  loading: boolean;
  onExpedition: boolean;
  feeds: CareFeedItem[];
  spongeQty: number;
  elixirQty: number;
  careKitQty: number;
  elixirUsed: boolean;
  showFeedMenu: boolean;
  confirmElixir: boolean;
  locked: boolean;
  shardAmount: number;
  careContext?: 'camp' | 'nursery';
  onToggleFeed: () => void;
  onUseItem: (itemId: string) => void;
  onFreeAction: (action: string) => void;
  onConfirmElixir: () => void;
  onCancelElixir: () => void;
  onBuyFeed: () => void;
  onRename: () => void;
  onToggleLock: () => void;
  onRelease: () => void;
}

export function CompanionCareActions({
  companion,
  loading,
  onExpedition,
  feeds,
  spongeQty,
  elixirQty,
  careKitQty,
  elixirUsed,
  showFeedMenu,
  confirmElixir,
  locked,
  shardAmount,
  careContext = 'camp',
  onToggleFeed,
  onUseItem,
  onFreeAction,
  onConfirmElixir,
  onCancelElixir,
  onBuyFeed,
  onRename,
  onToggleLock,
  onRelease,
}: CompanionCareActionsProps) {
  const careAttr = careContext === 'nursery'
    ? { 'data-nursery-care': companion.uuid }
    : { 'data-camp-care': companion.uuid };

  return (
    <div className={`companion-roster-care companion-${careContext}-care`} {...careAttr}>
      <div className="care-actions">
        <div className="care-action-group">
          <button className="care-action-btn" type="button" onClick={onToggleFeed} disabled={loading || onExpedition}>
            <span className="care-icon">🥩</span>
            <span className="care-label">Feed</span>
          </button>
          {showFeedMenu && (
            <div className="feed-menu">
              {feeds.length > 0 ? (
                feeds.map((item) => (
                  <button key={item.item_id} className="feed-option" type="button" onClick={() => onUseItem(item.item_id)}>
                    {item.name} ×{item.quantity}
                  </button>
                ))
              ) : (
                <div className="feed-empty">
                  <p>No feed in inventory</p>
                  <button className="btn-buy-link" type="button" onClick={onBuyFeed}>Buy from Shop</button>
                </div>
              )}
            </div>
          )}
        </div>
        <button className="care-action-btn" type="button" onClick={() => onUseItem('sponge')} disabled={loading || spongeQty === 0 || onExpedition}>
          <span className="care-icon">🧽</span>
          <span className="care-label">Clean {spongeQty > 0 ? `(${spongeQty})` : ''}</span>
        </button>
        <button className="care-action-btn" type="button" onClick={() => onFreeAction('imprint')} disabled={loading || onExpedition}>
          <span className="care-icon">💚</span>
          <span className="care-label">Imprint</span>
        </button>
        <button
          className="care-action-btn"
          type="button"
          onClick={onConfirmElixir}
          disabled={loading || elixirQty === 0 || onExpedition || elixirUsed}
          title={elixirUsed ? 'Imprint Elixir already used on this companion' : 'Use Imprint Elixir (+50 Imprint, one-time)'}
        >
          <span className="care-icon">🧪</span>
          <span className="care-label">Elixir {elixirUsed ? '' : elixirQty > 0 ? `(${elixirQty})` : ''}</span>
          {elixirUsed && <span className="care-used-badge">Used</span>}
        </button>
        <button className="care-action-btn" type="button" onClick={() => onUseItem('care_kit')} disabled={loading || careKitQty === 0 || onExpedition}>
          <span className="care-icon">🧰</span>
          <span className="care-label">Care Kit {careKitQty > 0 ? `(${careKitQty})` : ''}</span>
        </button>
        <button className="care-action-btn" type="button" onClick={() => onFreeAction('rest')} disabled={loading || onExpedition}>
          <span className="care-icon">💤</span>
          <span className="care-label">Rest</span>
        </button>
      </div>
      {confirmElixir && (
        <div className="care-confirm">
          <p>Use Imprint Elixir on this companion? It costs one elixir, grants +50 Imprint, and can only be used once per companion.</p>
          <div className="care-confirm-actions">
            <button className="btn-secondary" type="button" onClick={onCancelElixir} disabled={loading}>Cancel</button>
            <button className="btn-primary" type="button" onClick={() => onUseItem('imprint_elixir')} disabled={loading}>Confirm Elixir</button>
          </div>
        </div>
      )}
      <div className="companion-roster-admin">
        <button className="btn-secondary" type="button" onClick={onRename}>Rename</button>
        <button className={`btn-icon ${locked ? 'locked' : ''}`} type="button" onClick={onToggleLock} title={locked ? 'Unlock' : 'Lock'}>
          {locked ? '🔒' : '🔓'}
        </button>
        {!locked && (
          <button className="btn-secondary release-btn" type="button" onClick={onRelease}>
            Release ({shardAmount} shards)
          </button>
        )}
      </div>
    </div>
  );
}
