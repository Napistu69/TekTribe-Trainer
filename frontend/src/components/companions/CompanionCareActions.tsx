import { useEffect, useRef, useState } from 'react';
import type { CollectibleCompanion } from './companionCollectible';
import {
  LOCKED_BURN_HINT,
  canBurnCompanion,
  formatCompanionBurnButton,
  formatCompanionBurnConfirm,
} from './companionBurn';
import { getCompanionReleaseShards } from '../../lib/releaseShards';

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

export function CompanionBurnConfirm({
  companion,
  shards,
  loading,
  onCancel,
  onConfirm,
}: {
  companion: CollectibleCompanion;
  shards: number;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="care-confirm companion-burn-confirm" data-burn-card-confirm="">
      <p>{formatCompanionBurnConfirm(companion, shards)}</p>
      <div className="care-confirm-actions">
        <button className="btn-secondary" type="button" onClick={onCancel} disabled={loading}>
          Cancel
        </button>
        <button className="btn-danger" type="button" onClick={onConfirm} disabled={loading}>
          Confirm Burn
        </button>
      </div>
    </div>
  );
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
  const [confirmBurn, setConfirmBurn] = useState(false);
  const burnConfirmRef = useRef<HTMLDivElement | null>(null);
  const burnAllowed = canBurnCompanion({ ...companion, is_locked: locked });
  const burnShards = companion.rarity ? getCompanionReleaseShards(companion.rarity) : shardAmount;

  useEffect(() => {
    setConfirmBurn(false);
  }, [companion.uuid, locked]);

  useEffect(() => {
    if (confirmBurn) burnConfirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [confirmBurn]);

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
        <button
          className="btn-danger release-btn burn-card-btn"
          type="button"
          onClick={() => {
            if (!burnAllowed) return;
            setConfirmBurn(true);
          }}
          disabled={loading || !burnAllowed}
          title={burnAllowed ? formatCompanionBurnButton(burnShards) : LOCKED_BURN_HINT}
        >
          {formatCompanionBurnButton(burnShards)}
        </button>
      </div>
      {!burnAllowed && (
        <p className="companion-burn-locked" data-burn-locked="">
          {LOCKED_BURN_HINT}
        </p>
      )}
      {confirmBurn && burnAllowed && (
        <div ref={burnConfirmRef}>
          <CompanionBurnConfirm
            companion={companion}
            shards={burnShards}
            loading={loading}
            onCancel={() => setConfirmBurn(false)}
            onConfirm={() => {
              setConfirmBurn(false);
              onRelease();
            }}
          />
        </div>
      )}
    </div>
  );
}
