import { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import { isDeprecatedCareItem } from '../lib/deprecatedCareItems';
import { AssetIcon } from '../components/shared/AssetIcon';
import { ShopQuantityControls } from '../components/shop/ShopQuantityControls';
import {
  canBuyShopQuantity,
  maxAffordableQuantity,
  maxShopQuantity,
  resolveShopQuantity,
  shopPurchaseTotal,
  type ShopQtyMode,
} from '../lib/shopQuantity';
import { CURRENCY_LABELS, currencyLabel, isDisconnectedCurrency } from '../lib/currencyLabels';

interface ShopItem {
  item_id: string;
  name: string;
  description: string;
  cost: number;
  effect: any;
  category: string;
}

interface EggOffering {
  rarity: string;
  cost: number;
  currency: string;
  daily_stock: number;
  remaining_stock?: number;
  upgrade_chance: number;
}

const EGG_IMAGES: Record<string, string> = {
  common: '/assets/Hatch System/Egg_Common.png',
  uncommon: '/assets/Hatch System/Egg_Uncommon.png',
  rare: '/assets/Hatch System/Egg_Rare.png',
  epic: '/assets/Hatch System/Egg_Epic.png',
  ascendant: '/assets/Hatch System/Egg_Ascendant.png',
  legendary: '/assets/Hatch System/Egg_Legendary.png',
  mythic: '/assets/Hatch System/Egg_Mythic.png',
};

const RARITY_COLORS: Record<string, string> = {
  common: '#808080',
  uncommon: '#00ff00',
  rare: '#D9A441',
  epic: '#E08A2E',
};

interface IncubatorOffer {
  incubator_type: string;
  name: string;
  description: string;
  purchasable: boolean;
  cost: number;
  currency: string | null;
  uses_total: number | null;
  is_permanent: boolean;
  speed_multiplier: number;
  imprint_bonus: number;
  rarity_upgrade_chance: number;
  max_owned: number | null;
}

const CURRENCY_ICONS: Record<string, string> = {
  dust: '/assets/Currency & Resource/ELE_Dust_20.png',
  shard: '/assets/Currency & Resource/ELE_Shard_20.png',
  cuboid: '/assets/Currency & Resource/ELE_Cuboid_20.png',
};

interface QtyState {
  mode: ShopQtyMode;
  custom: number;
}

interface EconomyViewProps {
  companionUuid?: string;
}

function defaultQty(): QtyState {
  return { mode: 1, custom: 1 };
}

export function EconomyView(_companionUuid?: EconomyViewProps) {
  const [items, setItems] = useState<ShopItem[]>([]);
  const [eggOfferings, setEggOfferings] = useState<EggOffering[]>([]);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<'shop' | 'eggs' | 'incubators' | 'history'>('shop');
  const [incubatorOffers, setIncubatorOffers] = useState<IncubatorOffer[]>([]);
  const [ownedCounts, setOwnedCounts] = useState<Record<string, number>>({});
  const [qtyByCard, setQtyByCard] = useState<Record<string, QtyState>>({});
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const dust = useEconomyStore((s) => s.dust);
  const shard = useEconomyStore((s) => s.shard);
  const cuboid = useEconomyStore((s) => s.cuboid);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => {
      if (mountedRef.current) setMessage(null);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [message]);

  const fetchEggOfferings = async () => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/shop/eggs`, {
        headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : undefined,
      });
      if (response.ok) {
        const data = await response.json();
        if (mountedRef.current) setEggOfferings(data.offerings || []);
      }
    } catch (err) {
      console.error('Failed to fetch egg offerings:', err);
    }
  };

  useEffect(() => {
    if (!sessionToken) return;
    const fetchShopItems = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/shop`);
        if (response.ok) {
          const data = await response.json();
          if (mountedRef.current) {
            setItems((Array.isArray(data) ? data : []).filter((item: ShopItem) => !isDeprecatedCareItem(item.item_id)));
          }
        }
      } catch (err) {
        console.error('Failed to fetch shop items:', err);
      }
    };
    const fetchIncubatorCatalog = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/incubators/catalog`);
        if (response.ok) {
          const data = await response.json();
          if (mountedRef.current) {
            setIncubatorOffers((Array.isArray(data.incubators) ? data.incubators : []).filter((item: IncubatorOffer) => item.purchasable));
          }
        }
      } catch (err) {
        console.error('Failed to fetch incubator catalog:', err);
      }
    };
    const fetchOwnedIncubators = async () => {
      if (!sessionToken) return;
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/incubators`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (response.ok) {
          const data = await response.json();
          if (mountedRef.current) setOwnedCounts(data.owned_counts || {});
        }
      } catch (err) {
        console.error('Failed to fetch owned incubators:', err);
      }
    };
    fetchShopItems();
    fetchEggOfferings();
    fetchIncubatorCatalog();
    fetchOwnedIncubators();
  }, [sessionToken]);

  useEffect(() => {
    if (!sessionToken) return;
    const fetchBalance = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/balance`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (response.ok) {
          const data = await response.json();
          if (mountedRef.current) setBalance(data);
        }
      } catch (err) {
        console.error('Failed to fetch balance:', err);
      }
    };
    fetchBalance();
  }, [sessionToken, setBalance]);

  const qtyState = (cardId: string) => qtyByCard[cardId] ?? defaultQty();

  const setCardMode = (cardId: string, mode: ShopQtyMode) => {
    setQtyByCard((prev) => ({
      ...prev,
      [cardId]: { ...(prev[cardId] ?? defaultQty()), mode },
    }));
  };

  const setCardCustom = (cardId: string, custom: number) => {
    setQtyByCard((prev) => ({
      ...prev,
      [cardId]: { mode: 'custom', custom },
    }));
  };

  const refreshBalance = async () => {
    if (!sessionToken) return;
    const balanceRes = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/balance`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (balanceRes.ok) {
      const balanceData = await balanceRes.json();
      if (mountedRef.current) setBalance(balanceData);
    }
  };

  const handlePurchase = async (itemId: string, quantity: number) => {
    if (!sessionToken) return;
    setPurchasing(itemId);
    setMessage(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/inventory/purchase`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ item_id: itemId, quantity }),
      });
      if (response.ok) {
        const item = items.find(i => i.item_id === itemId);
        setMessage(quantity > 1 ? `Purchased ${quantity}× ${item?.name}!` : `Purchased ${item?.name}!`);
        await refreshBalance();
      } else {
        const err = await response.json();
        setMessage(typeof err.detail === 'string' ? err.detail : 'Purchase failed');
      }
    } catch (err) {
      setMessage('Network error');
    } finally {
      if (mountedRef.current) setPurchasing(null);
    }
  };

  const handleEggPurchase = async (rarity: string, quantity: number) => {
    if (!sessionToken) return;
    setPurchasing(rarity);
    setMessage(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/shop/eggs/purchase`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ rarity, quantity }),
      });
      if (response.ok) {
        const result = await response.json();
        const upgradeText = result.upgraded ? ` (Upgraded to ${result.rarity}!)` : '';
        setMessage(
          quantity > 1
            ? `Purchased ${quantity} ${rarity} eggs`
            : `Purchased ${result.rarity} egg${upgradeText}`,
        );
        await refreshBalance();
        await fetchEggOfferings();
      } else {
        const err = await response.json();
        setMessage(typeof err.detail === 'string' ? err.detail : 'Purchase failed');
      }
    } catch (err) {
      setMessage('Network error');
    } finally {
      if (mountedRef.current) setPurchasing(null);
    }
  };

  const handleIncubatorPurchase = async (incubatorType: string, quantity: number) => {
    if (!sessionToken) return;
    setPurchasing(incubatorType);
    setMessage(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/incubators/purchase`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ incubator_type: incubatorType, quantity }),
      });
      if (response.ok) {
        const result = await response.json();
        setMessage(
          quantity > 1
            ? `Purchased ${quantity}× ${result.name || 'incubator'}!`
            : `Purchased ${result.name || 'incubator'}!`,
        );
        const ownedRes = await fetch(`${import.meta.env.VITE_API_URL}/api/incubators`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        await refreshBalance();
        if (ownedRes.ok) {
          const ownedData = await ownedRes.json();
          if (mountedRef.current) setOwnedCounts(ownedData.owned_counts || {});
        }
      } else {
        const err = await response.json();
        setMessage(typeof err.detail === 'string' ? err.detail : 'Purchase failed');
      }
    } catch (err) {
      setMessage('Network error');
    } finally {
      if (mountedRef.current) setPurchasing(null);
    }
  };

  const balanceFor = (currency: string | null) => {
    if (currency === 'dust') return dust;
    if (currency === 'shard') return shard;
    if (currency === 'cuboid') return cuboid;
    return 0;
  };

  const renderPurchase = (options: {
    cardId: string;
    unitPrice: number;
    currency: string;
    remainingCap?: number | null;
    purchasingKey: string;
    buyLabel?: string;
    onBuy: (quantity: number) => void;
  }) => {
    const { cardId, unitPrice, currency, remainingCap, purchasingKey, buyLabel, onBuy } = options;
    const balance = balanceFor(currency);
    const state = qtyState(cardId);
    const maxQty = maxShopQuantity(balance, unitPrice, remainingCap);
    const quantity = resolveShopQuantity(state.mode, state.custom, maxQty);
    const total = shopPurchaseTotal(unitPrice, quantity);
    const capReached = remainingCap != null && remainingCap < 1;
    const maxDisabled = capReached || maxAffordableQuantity(balance, unitPrice) < 1;
    const canBuy = canBuyShopQuantity({ balance, unitPrice, quantity, remainingCap });
    const icon = CURRENCY_ICONS[currency] || CURRENCY_ICONS.dust;

    return (
      <div className="shop-card-purchase">
        <ShopQuantityControls
          itemKey={cardId}
          qtyMode={state.mode}
          customQty={state.custom}
          resolvedQty={quantity}
          maxDisabled={maxDisabled}
          onMode={(mode) => setCardMode(cardId, mode)}
          onCustom={(value) => setCardCustom(cardId, value)}
        />
        <div className="shop-card-buy-row">
          <span className="item-cost" data-shop-total={cardId}>
            <img className="cost-icon" src={icon} alt="" />
            {total.toLocaleString()}
            {currency !== 'dust' ? ` ${CURRENCY_LABELS[currency] || currency}` : ''}
          </span>
          <button
            className="btn-buy"
            onClick={() => onBuy(quantity)}
            disabled={!canBuy || purchasing === purchasingKey}
          >
            {capReached ? (buyLabel || 'Owned') : purchasing === purchasingKey ? '...' : 'Buy'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="economy-view">
      <div className="economy-header">
        <h1>Trading Post</h1>
        <div className="economy-balance">
          <img className="balance-icon" src="/assets/Currency & Resource/ELE_Dust_20.png" alt="Dust" />
          <span className="balance-amount">{dust.toLocaleString()} Dust</span>
          <span className="balance-separator">|</span>
          <img className="balance-icon" src="/assets/Currency & Resource/ELE_Shard_20.png" alt="Shards" />
          <span className="balance-amount">{shard.toLocaleString()} Shards</span>
          <span className="balance-separator">|</span>
          <img className="balance-icon" src="/assets/Currency & Resource/ELE_Cuboid_20.png" alt="Tek" />
          <span className="balance-amount">{cuboid.toLocaleString()} Tek</span>
        </div>
      </div>
      
      <div className="economy-tabs">
        <button className={`economy-tab ${tab === 'shop' ? 'active' : ''}`} onClick={() => setTab('shop')}>Shop</button>
        <button className={`economy-tab ${tab === 'eggs' ? 'active' : ''}`} onClick={() => setTab('eggs')}>Eggs</button>
        <button className={`economy-tab ${tab === 'incubators' ? 'active' : ''}`} data-incubators-tab="" onClick={() => setTab('incubators')}>Incubators</button>
        <button className={`economy-tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>History</button>
      </div>

      {message && <div className="game-message">{message}</div>}

      {tab === 'shop' && (
        <div className="shop-grid">
          {items.map((item) => (
            <div key={item.item_id} className="shop-card">
              <div className="shop-card-icon">
                <AssetIcon id={item.item_id} alt={item.name} size="card" className="item-image" />
              </div>
              <div className="shop-card-info">
                <span className="item-name">{item.name}</span>
                <span className="item-description">{item.description}</span>
                <span className="item-cost shop-unit-cost">
                  <img className="cost-icon" src="/assets/Currency & Resource/ELE_Dust_20.png" alt="✦" /> {item.cost} each
                </span>
              </div>
              {renderPurchase({
                cardId: item.item_id,
                unitPrice: item.cost,
                currency: 'dust',
                purchasingKey: item.item_id,
                onBuy: (quantity) => handlePurchase(item.item_id, quantity),
              })}
            </div>
          ))}
        </div>
      )}

      {tab === 'eggs' && (
        <div className="shop-grid">
          {eggOfferings.map((egg) => {
            const remaining = egg.remaining_stock ?? egg.daily_stock;
            return (
              <div key={egg.rarity} className="shop-card">
                <div className="shop-card-icon">
                  <img className="item-image" src={EGG_IMAGES[egg.rarity] || EGG_IMAGES.common} alt={egg.rarity} />
                </div>
                <div className="shop-card-info">
                  <span className="item-name" style={{ color: RARITY_COLORS[egg.rarity] }}>{egg.rarity.charAt(0).toUpperCase() + egg.rarity.slice(1)}</span>
                  <span className="item-description">
                    Random {egg.rarity} companion
                    {egg.upgrade_chance > 0 && ` (${Math.round(egg.upgrade_chance * 100)}% chance for next tier)`}
                  </span>
                  <span className="item-description">{remaining} / {egg.daily_stock} left today</span>
                  <span className="item-cost shop-unit-cost">
                    <img className="cost-icon" src="/assets/Currency & Resource/ELE_Shard_20.png" alt="◆" /> {egg.cost} each
                  </span>
                </div>
                {renderPurchase({
                  cardId: `egg-${egg.rarity}`,
                  unitPrice: egg.cost,
                  currency: 'shard',
                  remainingCap: remaining,
                  purchasingKey: egg.rarity,
                  buyLabel: 'Sold out',
                  onBuy: (quantity) => handleEggPurchase(egg.rarity, quantity),
                })}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'incubators' && (
        <div className="shop-grid" data-incubator-shop="">
          {incubatorOffers.map((item) => {
            const owned = ownedCounts[item.incubator_type] || 0;
            const remainingCap = item.max_owned != null ? Math.max(0, item.max_owned - owned) : null;
            const currency = item.currency || 'dust';
            return (
              <div key={item.incubator_type} className="shop-card incubator-shop-card">
                <div className="shop-card-icon">
                  <AssetIcon id={item.incubator_type} alt={item.name} size="card" className="item-image" />
                </div>
                <div className="shop-card-info">
                  <span className="item-name">{item.name}</span>
                  <span className="item-description">{item.description}</span>
                  <span className="item-description">
                    {item.is_permanent ? 'Permanent' : 'Disposable'}
                    {' · '}
                    {item.is_permanent || item.uses_total == null ? 'Unlimited uses' : `${item.uses_total} use${item.uses_total === 1 ? '' : 's'}`}
                    {' · '}
                    {item.speed_multiplier.toFixed(2)}x speed
                  </span>
                  <span className="item-description">
                    {item.imprint_bonus > 0 ? `+${Math.round(item.imprint_bonus * 100)}% starting Imprint` : 'Baseline Imprint'}
                    {item.rarity_upgrade_chance > 0 ? ` · +${Math.round(item.rarity_upgrade_chance * 100)}% rarity tier-up` : ''}
                  </span>
                  {item.max_owned != null && (
                    <span className="incubator-cap-badge">{owned} / {item.max_owned} owned</span>
                  )}
                  <span className="item-cost shop-unit-cost incubator-currency-badge">
                    <img className="cost-icon" src={CURRENCY_ICONS[currency]} alt="" />
                    {item.cost} {CURRENCY_LABELS[currency] || currency}
                  </span>
                </div>
                {renderPurchase({
                  cardId: item.incubator_type,
                  unitPrice: item.cost,
                  currency,
                  remainingCap,
                  purchasingKey: item.incubator_type,
                  buyLabel: 'Owned',
                  onBuy: (quantity) => handleIncubatorPurchase(item.incubator_type, quantity),
                })}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'history' && (
        <div className="history-panel">
          <TransactionHistory />
        </div>
      )}
    </div>
  );
}

function TransactionHistory() {
  const [transactions, setTransactions] = useState<any[]>([]);
  const sessionToken = useAuthStore((s) => s.sessionToken);

  useEffect(() => {
    if (!sessionToken) return;
    const fetchHistory = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/history`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (response.ok) {
          const data = await response.json();
          setTransactions(data.transactions || []);
        }
      } catch (err) {
        console.error('Failed to fetch history:', err);
      }
    };
    fetchHistory();
  }, [sessionToken]);

  if (transactions.length === 0) {
    return <p className="empty-history">No transactions yet.</p>;
  }

  return (
    <div className="transaction-list">
      {transactions
        .filter((tx) => !isDisconnectedCurrency(tx.currency) && !isDisconnectedCurrency(tx.input_currency) && !isDisconnectedCurrency(tx.output_currency))
        .map((tx, i) => (
        <div key={i} className="transaction-row">
          <span className={`tx-type ${tx.type}`}>{tx.type === 'award' ? '+' : '-'}{tx.amount}</span>
          <span className="tx-currency">{currencyLabel(tx.currency || tx.input_currency)}</span>
          <span className="tx-source">{tx.source || tx.sink}</span>
        </div>
      ))}
    </div>
  );
}
