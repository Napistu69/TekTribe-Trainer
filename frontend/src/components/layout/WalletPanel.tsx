import { useState, useEffect } from 'react';
import { useEconomyStore } from '../../stores/economyStore';
import { useAuthStore } from '../../stores/authStore';
import { isDeprecatedCareItem } from '../../lib/deprecatedCareItems';
import { CurrencyConvertPanel } from './CurrencyConvertPanel';
import { incubatorUsesLabel } from '../../lib/incubatorCountdown';

interface OwnedIncubator {
  uuid: string;
  name: string;
  incubator_type: string;
  is_permanent: boolean;
  uses_total: number | null;
  uses_remaining: number | null;
  status: string;
  current_egg_uuid: string | null;
}

export type WalletTab = 'currencies' | 'inventory' | 'history';

interface WalletPanelProps {
  initialTab?: WalletTab;
  onClose?: () => void;
  embedded?: boolean;
}

interface InventoryItem {
  item_id: string;
  name: string;
  description: string;
  quantity: number;
  category?: string;
}

interface CompanionOption {
  uuid: string;
  species: string;
  name: string | null;
  diet: string;
  current_state: string;
  origin_metadata?: Record<string, unknown>;
}

const USABLE_ITEM_IDS = new Set([
  'meat',
  'jerky',
  'berries',
  'crops',
  'imprint_elixir',
]);

const FEED_ITEMS: Record<string, string[]> = {
  carnivore: ['meat', 'jerky'],
  herbivore: ['berries', 'crops'],
  omnivore: ['meat', 'jerky', 'berries', 'crops'],
  aquatic: [],
};

const ITEM_ICONS: Record<string, string> = {
  meat: '🥩',
  jerky: '🥓',
  berries: '🍒',
  crops: '🥕',
  imprint_elixir: '🧪',
  imprint_boost: '🧪',
  stone_chip: '🪨',
  copper_ore: '🟠',
  stonecrest_crystal: '🔷',
  mycelial_geode: '💠',
};

function companionLabel(companion: CompanionOption): string {
  const species = companion.species.charAt(0).toUpperCase() + companion.species.slice(1);
  return companion.name || species;
}

function ineligibleReason(companion: CompanionOption, itemId: string): string | null {
  if (companion.current_state === 'on_expedition' || companion.current_state === 'expedition') {
    return 'On expedition';
  }
  if (itemId === 'imprint_elixir' && companion.origin_metadata?._imprint_elixir_used) {
    return 'Elixir already used';
  }
  if (['meat', 'jerky', 'berries', 'crops'].includes(itemId)) {
    const compatible = FEED_ITEMS[companion.diet] || [];
    if (!compatible.includes(itemId)) {
      return `Wrong diet (${companion.diet})`;
    }
  }
  return null;
}

function formatUseItemMessage(itemId: string, dustGained: number): string {
  const dustSuffix = dustGained > 0 ? ` (+${dustGained} Dust)` : '';
  switch (itemId) {
    case 'imprint_elixir':
      return 'Used Imprint Elixir: +50 Imprint!';
    case 'meat':
      return `Used Meat: Hunger restored${dustSuffix}`;
    case 'jerky':
      return `Used Jerky: Hunger restored${dustSuffix}`;
    case 'berries':
      return `Used Berries: Hunger restored${dustSuffix}`;
    case 'crops':
      return `Used Crops: Hunger restored${dustSuffix}`;
    default:
      return dustGained > 0 ? `Item used${dustSuffix}` : 'Item used';
  }
}

export function WalletPanel({ initialTab = 'currencies', onClose, embedded = false }: WalletPanelProps) {
  const [activeTab, setActiveTab] = useState<WalletTab>(initialTab);
  const dust = useEconomyStore((s) => s.dust);
  const shard = useEconomyStore((s) => s.shard);
  const cuboid = useEconomyStore((s) => s.cuboid);
  const ele = useEconomyStore((s) => s.ele);
  const transactions = useEconomyStore((s) => s.transactions);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const setTransactions = useEconomyStore((s) => s.setTransactions);
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [companions, setCompanions] = useState<CompanionOption[]>([]);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [pendingCompanion, setPendingCompanion] = useState<CompanionOption | null>(null);
  const [useMessage, setUseMessage] = useState<string | null>(null);
  const [useError, setUseError] = useState(false);
  const [usingItem, setUsingItem] = useState(false);
  const [incubators, setIncubators] = useState<OwnedIncubator[]>([]);

  const fetchBalance = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/balance`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (response.ok) {
        const data = await response.json();
        setBalance(data);
      }
    } catch (err) {
      console.error('Failed to fetch balance:', err);
    }
  };

  const fetchInventory = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/inventory/`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (response.ok) {
        const data = await response.json();
        setInventory((data.items || []).filter((item: InventoryItem) => !isDeprecatedCareItem(item.item_id)));
      }
    } catch (err) {
      console.error('Failed to fetch inventory:', err);
    }
  };

  const fetchIncubators = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/incubators`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (response.ok) {
        const data = await response.json();
        setIncubators(Array.isArray(data.incubators) ? data.incubators : []);
      }
    } catch (err) {
      console.error('Failed to fetch incubators:', err);
    }
  };

  const fetchCompanions = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/companions`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (response.ok) {
        const data = await response.json();
        const list = Array.isArray(data) ? data : [];
        list.sort((a: CompanionOption, b: CompanionOption) =>
          companionLabel(a).localeCompare(companionLabel(b)),
        );
        setCompanions(list);
      }
    } catch (err) {
      console.error('Failed to fetch companions:', err);
    }
  };

  const fetchHistory = async () => {
    if (!sessionToken) return;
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

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    fetchBalance();
  }, [sessionToken, setBalance]);

  useEffect(() => {
    if (!sessionToken || activeTab !== 'history') return;
    void fetchHistory();
  }, [sessionToken, activeTab]);

  useEffect(() => {
    fetchInventory();
    fetchIncubators();
  }, [sessionToken]);

  const openUsePicker = async (item: InventoryItem) => {
    setSelectedItem(item);
    setPendingCompanion(null);
    setUseMessage(null);
    setUseError(false);
    await fetchCompanions();
  };

  const closeUsePicker = () => {
    setSelectedItem(null);
    setPendingCompanion(null);
  };

  const submitUse = async (companion: CompanionOption) => {
    if (!sessionToken || !selectedItem || usingItem) return;
    setUsingItem(true);
    setUseMessage(null);
    setUseError(false);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/inventory/use`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ companion_uuid: companion.uuid, item_id: selectedItem.item_id }),
      });
      if (response.ok) {
        const data = await response.json();
        setUseMessage(formatUseItemMessage(selectedItem.item_id, data.dust_gained || 0));
        setUseError(false);
        closeUsePicker();
        window.dispatchEvent(new Event('tektribe-inventory-changed'));
        await Promise.all([fetchInventory(), fetchBalance(), fetchCompanions()]);
      } else {
        const err = await response.json();
        setUseMessage(err.detail || 'Could not use item');
        setUseError(true);
      }
    } catch (err) {
      setUseMessage('Network error');
      setUseError(true);
    } finally {
      setUsingItem(false);
    }
  };

  const handlePickCompanion = (companion: CompanionOption) => {
    if (!selectedItem) return;
    if (ineligibleReason(companion, selectedItem.item_id)) return;
    if (selectedItem.item_id === 'imprint_elixir') {
      setPendingCompanion(companion);
      return;
    }
    submitUse(companion);
  };

  return (
    <div className={`wallet-panel${embedded ? ' wallet-panel-embedded' : ''}`}>
      <div className="wallet-header">
        <h2>Wallet</h2>
        {onClose && (
          <button className="wallet-close" onClick={onClose}>✕</button>
        )}
      </div>

      <div className="wallet-tabs">
        <button
          className={`wallet-tab ${activeTab === 'currencies' ? 'active' : ''}`}
          onClick={() => setActiveTab('currencies')}
        >
          Currencies
        </button>
        <button
          className={`wallet-tab ${activeTab === 'inventory' ? 'active' : ''}`}
          onClick={() => setActiveTab('inventory')}
        >
          Inventory
        </button>
        <button
          className={`wallet-tab ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          History
        </button>
      </div>

      <div className="wallet-content" data-wallet-scroll="">
        {activeTab === 'currencies' && (
          <div className="wallet-currencies-panel">
            <div className="currency-grid">
              <div className="currency-card dust">
                <img className="currency-icon" src="/assets/Currency & Resource/ELE_Dust_48.png" alt="Dust" />
                <span className="currency-name">Dust</span>
                <span className="currency-value">{dust.toLocaleString()}</span>
              </div>
              <div className="currency-card shard">
                <img className="currency-icon" src="/assets/Currency & Resource/ELE_Shard_48.png" alt="Shards" />
                <span className="currency-name">Shards</span>
                <span className="currency-value">{shard.toLocaleString()}</span>
              </div>
              <div className="currency-card cuboid">
                <img className="currency-icon" src="/assets/Currency & Resource/ELE_Cuboid_48.png" alt="Cuboids" />
                <span className="currency-name">Cuboids</span>
                <span className="currency-value">{cuboid.toLocaleString()}</span>
              </div>
              <div className="currency-card ele">
                <img className="currency-icon" src="/assets/Currency & Resource/ELE_48.png" alt="$ELE" />
                <span className="currency-name">$ELE</span>
                <span className="currency-value">{ele.toLocaleString()}</span>
              </div>
            </div>
            <CurrencyConvertPanel
              onConverted={async () => {
                await fetchHistory();
              }}
            />
          </div>
        )}

        {activeTab === 'inventory' && (
          <div className="inventory-panel">
            {useMessage && (
              <div className={`wallet-use-feedback ${useError ? 'is-error' : 'is-success'}`}>
                {useMessage}
              </div>
            )}
            {selectedItem && (
              <div className="wallet-companion-picker" ref={(node) => node?.scrollIntoView({ block: 'nearest' })}>
                <div className="wallet-picker-header">
                  <h3>Use {selectedItem.name}</h3>
                  <button className="wallet-close" onClick={closeUsePicker} aria-label="Close companion picker">✕</button>
                </div>
                {companions.length === 0 ? (
                  <p className="empty-history">No companions available.</p>
                ) : (
                  <div className="wallet-companion-list">
                    {companions.map((companion) => {
                      const reason = ineligibleReason(companion, selectedItem.item_id);
                      return (
                        <button
                          key={companion.uuid}
                          className="wallet-companion-option"
                          onClick={() => handlePickCompanion(companion)}
                          disabled={Boolean(reason) || usingItem}
                        >
                          <span>{companionLabel(companion)}</span>
                          {reason && <span className="wallet-companion-reason">{reason}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
                {pendingCompanion && selectedItem.item_id === 'imprint_elixir' && (
                  <div className="care-confirm">
                    <p>
                      Use Imprint Elixir on {companionLabel(pendingCompanion)}? It grants +50 Imprint
                      and can only be used once per companion.
                    </p>
                    <div className="care-confirm-actions">
                      <button className="btn-secondary" onClick={() => setPendingCompanion(null)} disabled={usingItem}>
                        Cancel
                      </button>
                      <button className="btn-primary" onClick={() => submitUse(pendingCompanion)} disabled={usingItem}>
                        Confirm Elixir
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <section className="inventory-group wallet-incubators" data-wallet-incubators="">
              <h3 className="inventory-group-title">Incubators</h3>
              {incubators.length === 0 ? (
                <p className="empty-history">No incubators yet.</p>
              ) : (
                <div className="inventory-grid">
                  {incubators.map((item) => (
                    <div key={item.uuid} className="inventory-item incubator-inventory-item">
                      <span className="item-name">{item.name}</span>
                      <span className="item-tag">{item.status}</span>
                      <span className="item-count">
                        {incubatorUsesLabel(item.uses_remaining, item.uses_total, item.is_permanent)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
            {inventory.length === 0 ? (
              <p className="empty-history">No items yet. Visit the Shop or Stonecrest Edge.</p>
            ) : (
              <>
                {(['supply', 'material'] as const).map((group) => {
                  const items = inventory.filter((item) =>
                    group === 'material'
                      ? item.category === 'material'
                      : item.category !== 'material',
                  );
                  if (items.length === 0) return null;
                  return (
                    <section key={group} className="inventory-group">
                      <h3 className="inventory-group-title">
                        {group === 'material' ? 'Materials' : 'Supplies'}
                      </h3>
                      <div className="inventory-grid">
                        {items.map((item) => {
                          const usable = group !== 'material'
                            && USABLE_ITEM_IDS.has(item.item_id)
                            && item.quantity > 0;
                          return (
                            <div
                              key={item.item_id}
                              className={`inventory-item ${item.category === 'material' ? 'is-material' : ''}`}
                            >
                              <span className="item-icon">{ITEM_ICONS[item.item_id] || '📦'}</span>
                              <span className="item-name">{item.name}</span>
                              {item.category === 'material' && (
                                <span className="item-tag">Material</span>
                              )}
                              <span className="item-count">×{item.quantity}</span>
                              {usable && (
                                <button
                                  className="inventory-use-btn"
                                  onClick={() => openUsePicker(item)}
                                  disabled={usingItem}
                                >
                                  Use
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="history-list">
            {transactions.length === 0 ? (
              <p className="empty-history">No transactions yet.</p>
            ) : (
              transactions.map((tx: any, i: number) => (
                <div key={i} className="history-row">
                  <span className={`tx-type ${tx.type}`}>{tx.type === 'award' ? '+' : '-'}{tx.amount}</span>
                  <span className="tx-currency">{tx.currency}</span>
                  <span className="tx-source">{tx.source || tx.sink}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
