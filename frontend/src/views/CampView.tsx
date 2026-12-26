import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import { TutorialOverlay, useTutorial } from '../components/shared/TutorialOverlay';
import { useNavigate } from 'react-router-dom';
import { CompanionCollectibleCard } from '../components/companions/CompanionCollectibleCard';
import { CompanionInspectModal } from '../components/companions/CompanionInspectModal';
import {
  CLOSED_INSPECT_MODAL,
  isFieldCompanionSpecies,
  reduceInspectModal,
  type CollectibleCompanion,
} from '../components/companions/companionCollectible';
import { useFieldLoadout } from '../components/companions/useFieldLoadout';
import type { CampCarePulse } from '../components/camp/campRoaming';
import '../components/camp/campSanctuary.css';

const CampSanctuary3D = lazy(() => import('../components/camp/CampSanctuary3D'));

const TUTORIAL_STEPS = [
  { title: 'Welcome to the Camp', text: 'This is where adult companions reside. They can be cared for here just like in the Nursery.' },
  { title: 'Camp Background', text: 'Your companion is displayed on the camp background. Watch them bounce gently as they enjoy their home.' },
  { title: 'Unlocking the Camp', text: 'The Camp unlocks when you raise a companion to adulthood through care and training.' },
];

const RARITY_COLORS: Record<string, string> = {
  common: '#808080',
  uncommon: '#00ff00',
  rare: '#3D8BFF',
  epic: '#E23CFF',
  ascendant: '#4a9b8f',
  legendary: '#d4a84b',
  mythic: '#ff4444',
};

const DIET_COLORS: Record<string, string> = {
  carnivore: '#ff4444',
  herbivore: '#00c853',
  omnivore: '#D9A441',
  aquatic: '#00bcd4',
};

interface Companion {
  uuid: string;
  species: string;
  name: string;
  life_stage: string;
  display_life_stage: string;
  rarity: string;
  diet: string;
  imprint_level: number;
  is_locked: boolean;
  current_state: string;
  origin_type?: string;
  origin_metadata?: Record<string, unknown>;
  biological_sex: string;
  maturation_progress: number;
  base_stats: Record<string, number>;
  mutated_stats: Record<string, number>;
  color_regions: Record<string, { name: string; color_id: number | null; color_name: string | null; hex: string | null }>;
  care_state: {
    hunger: number;
    energy: number;
    morale: number;
    cleanliness: number;
  };
  personality_type?: string;
  generation?: number;
  parent_a_uuid?: string | null;
  parent_b_uuid?: string | null;
  creation_timestamp?: string;
}

interface InventoryItem {
  item_id: string;
  name: string;
  description: string;
  quantity: number;
}

const SHARD_AMOUNTS: Record<string, number> = {
  common: 10,
  uncommon: 20,
  rare: 40,
  epic: 75,
  ascendant: 150,
  legendary: 300,
  mythic: 500,
};

function getShardAmount(rarity: string): number {
  return SHARD_AMOUNTS[rarity] || 10;
}

function elixirAlreadyUsed(companion: Companion | null): boolean {
  return Boolean(companion?.origin_metadata?._imprint_elixir_used);
}

function formatUseItemMessage(itemId: string, dustGained: number): string {
  const dustSuffix = dustGained > 0 ? ` (+${dustGained} Dust)` : '';
  switch (itemId) {
    case 'imprint_elixir':
    case 'imprint_boost':
      return 'Used Imprint Elixir: +50 Imprint!';
    case 'care_kit':
      return `Used Care Kit: +70% all meters${dustSuffix}`;
    case 'sponge':
      return `Used Sponge: Cleanliness restored${dustSuffix}`;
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

export function CampView() {
  const [companion, setCompanion] = useState<Companion | null>(null);
  const [selectedCompanion, setSelectedCompanion] = useState<string | null>(null);
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [showFeedMenu, setShowFeedMenu] = useState(false);
  const [confirmElixir, setConfirmElixir] = useState(false);
  const [inspect, setInspect] = useState(CLOSED_INSPECT_MODAL);
  const [rosterReady, setRosterReady] = useState(false);
  const [carePulse, setCarePulse] = useState<CampCarePulse | null>(null);
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const { showTutorial, completeTutorial } = useTutorial('tutorial-camp');
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const { loadout, setActiveFieldCompanion } = useFieldLoadout(sessionToken);
  const mountedRef = useRef(true);
  const carePanelRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => {
        if (mountedRef.current) setMessage(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const fetchCompanions = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/companions`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (!mountedRef.current) return;
      const filtered = data.filter((c: Companion) => c.life_stage === 'adult');
      setCompanions(filtered);
      setRosterReady(true);
      if (filtered.length > 0 && !selectedCompanion) {
        setSelectedCompanion(filtered[0].uuid);
        setCompanion(filtered[0]);
      }
    } catch (err) {
      console.error('Failed to fetch companions:', err);
      if (mountedRef.current) setRosterReady(true);
    }
  };

  const pulseCare = (uuid: string | null) => {
    if (!uuid) return;
    setCarePulse((current) => ({ uuid, seq: (current?.seq ?? 0) + 1 }));
  };

  const fetchInventory = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/inventory/`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setInventory(data.items || []);
    } catch (err) {
      console.error('Failed to fetch inventory:', err);
    }
  };

  const fetchDustBalance = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/balance`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setBalance(data);
    } catch (err) {
      console.error('Failed to fetch dust balance:', err);
    }
  };

  const refreshRef = useRef<() => void>(() => {});
  refreshRef.current = () => {
    fetchCompanions();
    fetchInventory();
    fetchDustBalance();
  };

  useEffect(() => { refreshRef.current(); }, [sessionToken]);

  useEffect(() => {
    const onInventoryChanged = () => refreshRef.current();
    window.addEventListener('tektribe-inventory-changed', onInventoryChanged);
    return () => window.removeEventListener('tektribe-inventory-changed', onInventoryChanged);
  }, []);

  useEffect(() => {
    if (selectedCompanion) {
      const c = companions.find(c => c.uuid === selectedCompanion);
      if (c) setCompanion(c);
    }
  }, [selectedCompanion, companions]);

  const getCompatibleFeeds = (): InventoryItem[] => {
    if (!companion) return [];
    const diet = companion.diet || 'omnivore';
    const feedIds: Record<string, string[]> = {
      carnivore: ['meat', 'jerky'],
      herbivore: ['berries', 'crops'],
      omnivore: ['meat', 'jerky', 'berries', 'crops'],
      aquatic: [],
    };
    const ids = feedIds[diet] || [];
    return inventory.filter(item => ids.includes(item.item_id) && item.quantity > 0);
  };

  const getSponges = (): InventoryItem[] => {
    return inventory.filter(item => item.item_id === 'sponge' && item.quantity > 0);
  };

  const getItemQuantity = (itemId: string): number => {
    return inventory.find(item => item.item_id === itemId)?.quantity || 0;
  };

  const handleUseItem = async (itemId: string) => {
    if (!sessionToken || !selectedCompanion || loading) return;
    setLoading(true);
    setMessage(null);
    setShowFeedMenu(false);
    setConfirmElixir(false);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/inventory/use`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ companion_uuid: selectedCompanion, item_id: itemId }),
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        const data = await response.json();
        setMessage(formatUseItemMessage(itemId, data.dust_gained || 0));
        pulseCare(selectedCompanion);
        await Promise.all([fetchCompanions(), fetchInventory(), fetchDustBalance()]);
      } else {
        const err = await response.json();
        setMessage(err.detail || 'Action failed');
      }
    } catch (err) {
      if (mountedRef.current) setMessage('Network error');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleFreeAction = async (action: string) => {
    if (!sessionToken || !selectedCompanion || loading) return;
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/inventory/free-action`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ companion_uuid: selectedCompanion, action }),
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        const data = await response.json();
        setMessage(`+${data.dust_gained || 0} dust`);
        pulseCare(selectedCompanion);
        if (companion && data.care_state) {
          setCompanion({
            ...companion,
            care_state: data.care_state,
            imprint_level: data.imprint_level ?? companion.imprint_level,
            maturation_progress: data.maturation_progress ?? companion.maturation_progress,
          });
        }
      } else {
        const err = await response.json();
        setMessage(err.detail || 'Action failed');
      }
    } catch (err) {
      if (mountedRef.current) setMessage('Network error');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleRelease = async (companionUuid: string) => {
    if (!sessionToken) return;
    if (!confirm('Are you sure you want to release this companion? This cannot be undone.')) return;
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/companions/${companionUuid}/release`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        try {
          const result = await response.json();
          setMessage(`Released! +${result.shards_gained} shards`);
        } catch {
          setMessage('Released!');
        }
        const updatedResponse = await fetch(`${import.meta.env.VITE_API_URL}/api/companions`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (updatedResponse.ok && mountedRef.current) {
          const data = await updatedResponse.json();
          const filtered = data.filter((c: Companion) => c.life_stage === 'adult');
          setCompanions(filtered);
          if (filtered.length > 0) {
            setSelectedCompanion(filtered[0].uuid);
            setCompanion(filtered[0]);
          } else {
            setSelectedCompanion(null);
            setCompanion(null);
          }
        }
      } else {
        try { const err = await response.json(); setMessage(err.detail || 'Release failed'); } catch { setMessage('Release failed'); }
      }
    } catch (err) {
      if (mountedRef.current) setMessage('Network error');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleToggleLock = async (companionUuid: string) => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/companions/${companionUuid}/lock`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        const result = await response.json();
        if (companion && companion.uuid === companionUuid) {
          setCompanion({ ...companion, is_locked: result.is_locked });
        }
        await fetchCompanions();
      }
    } catch (err) {
      console.error('Lock toggle error:', err);
    }
  };

  const inspectCompanion = companions.find((item) => item.uuid === inspect.uuid) || null;
  const inspectIndex = inspectCompanion
    ? companions.findIndex((item) => item.uuid === inspectCompanion.uuid)
    : 0;

  const openInspect = (target: CollectibleCompanion) => {
    setSelectedCompanion(target.uuid);
    setInspect(reduceInspectModal(inspect, { type: 'open', uuid: target.uuid }));
  };

  const closeInspect = () => {
    setInspect(reduceInspectModal(inspect, { type: 'close' }));
  };

  const handleSetActive = async (target: CollectibleCompanion) => {
    setSelectedCompanion(target.uuid);
    if (!isFieldCompanionSpecies(target.species)) {
      setMessage('Only Dodo, Parasaur, and Ankylo can take the field.');
      return;
    }
    const ok = await setActiveFieldCompanion(target.species);
    setMessage(ok ? `${target.species.charAt(0).toUpperCase() + target.species.slice(1)} is now the field companion.` : 'Could not set field companion');
  };

  const handleCare = (target: CollectibleCompanion) => {
    setSelectedCompanion(target.uuid);
    pulseCare(target.uuid);
    setShowFeedMenu(true);
    setInspect(CLOSED_INSPECT_MODAL);
    window.setTimeout(() => carePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  const handleViewportSelect = (uuid: string) => {
    setSelectedCompanion(uuid);
    setExpandedCard(uuid);
    const card = document.querySelector(`[data-camp-card="${uuid}"]`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleToggleCard = (target: CollectibleCompanion, expanded: boolean) => {
    setExpandedCard(expanded ? target.uuid : null);
    if (expanded) setSelectedCompanion(target.uuid);
  };

  const sanctuaryViewport = (
    <section className="camp-roster-viewport" data-camp-viewport="roster" aria-label="Ember-Hearth Clearing">
      <Suspense fallback={<div className="camp-sanctuary-shell"><p className="camp-sanctuary-loading">Kindling the Ember-Hearth…</p></div>}>
        <CampSanctuary3D
          companions={companions}
          selectedUuid={selectedCompanion}
          activeSpecies={loadout.activeFieldCompanion}
          loading={!rosterReady}
          carePulse={carePulse}
          onSelect={handleViewportSelect}
        />
      </Suspense>
    </section>
  );

  const handleGear = () => {
    navigate('/economy?tab=forge');
  };

  if (!companion) {
    return (
      <div className="camp-view">
        {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-camp" onComplete={completeTutorial} />}
        {sanctuaryViewport}
        <h1>Camp</h1>
        <div className="empty-camp">
          <p>No adult companions yet. Raise a companion to adulthood to unlock the Camp!</p>
        </div>
      </div>
    );
  }

  const compatibleFeeds = getCompatibleFeeds();
  const sponges = getSponges();
  const elixirQty = getItemQuantity('imprint_elixir');
  const careKitQty = getItemQuantity('care_kit');
  const elixirUsed = elixirAlreadyUsed(companion);
  const onExpedition = companion.current_state === 'on_expedition' || companion.current_state === 'expedition';

  return (
    <div className="camp-view">
      {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-camp" onComplete={completeTutorial} />}
      {sanctuaryViewport}
      <h1 className="camp-roster-heading">Camp</h1>
      {message && <div className="game-message">{message}</div>}
      <section className="camp-roster-section" aria-label="Roster and Care">
        <div className="companion-card-deck is-compact">
          {companions.map((item, index) => (
            <div key={item.uuid} data-camp-card={item.uuid}>
            <CompanionCollectibleCard
              companion={item}
              rosterIndex={index}
              selected={selectedCompanion === item.uuid}
              active={loadout.activeFieldCompanion === item.species}
              equippedGear={loadout.equippedGear}
              careDisabled={loading}
              layout="compact"
              expandable
              expanded={expandedCard === item.uuid}
              onToggleExpand={handleToggleCard}
              onInspect={openInspect}
              onSetActive={handleSetActive}
              onCare={handleCare}
              onGear={handleGear}
            />
            </div>
          ))}
        </div>
      </section>
      <div className="companion-display companion-care-panel" ref={carePanelRef}>
        <div className="companion-visual">
          <div className="companion-info">
            <div className="companion-name-row">
              <h2>{companion.name || companion.species.charAt(0).toUpperCase() + companion.species.slice(1)}</h2>
              <button className="btn-rename" onClick={() => {
                const newName = prompt('Enter a name for your companion:', companion.name || companion.species);
                if (newName && newName.trim()) {
                  fetch(`${import.meta.env.VITE_API_URL}/api/companions/${companion.uuid}/name`, {
                    method: 'PATCH',
                    headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: newName.trim() }),
                  }).then(r => r.json()).then(() => {
                    if (mountedRef.current) {
                      setCompanion({ ...companion, name: newName.trim() });
                    }
                  });
                }
              }}>✏️</button>
            </div>
            <span className="life-stage">{companion.life_stage.charAt(0).toUpperCase() + companion.life_stage.slice(1)}</span>
            <span className="diet-tag" style={{ color: DIET_COLORS[companion.diet] || '#D9A441' }}>{companion.diet ? companion.diet.charAt(0).toUpperCase() + companion.diet.slice(1) : 'Unknown'}</span>
            <span className="sex-tag">{companion.biological_sex === 'male' ? '♂' : companion.biological_sex === 'female' ? '♀' : '?'}</span>
            <div className="imprint-bar">
              <span>Imprint: {companion.imprint_level}/100</span>
              <div className="meter">
                <div className="meter-fill" style={{ width: `${(companion.imprint_level / 100) * 100}%` }} />
              </div>
            </div>
            <div className="rarity-row">
              <div className="rarity-tag" style={{ color: RARITY_COLORS[companion.rarity] }}>{companion.rarity}</div>
              {companion.current_state === 'on_expedition' && (
                <span className="expedition-badge">🗺️ On Expedition</span>
              )}
            </div>
            {companion.display_life_stage !== 'adult' && (
              <div className="maturation-bar">
                <span>Maturation: {Math.round((companion.maturation_progress || 0) * 100)}%</span>
                <div className="meter"><div className="meter-fill" style={{ width: `${(companion.maturation_progress || 0) * 100}%` }} /></div>
              </div>
            )}
          </div>
        </div>

        <div className="companion-actions">
          <button 
            className={`btn-icon ${companion.is_locked ? 'locked' : ''}`} 
            onClick={() => handleToggleLock(companion.uuid)}
            title={companion.is_locked ? 'Unlock' : 'Lock'}
          >
            {companion.is_locked ? '🔒' : '🔓'}
          </button>
          {!companion.is_locked && (
            <button className="btn-secondary release-btn" onClick={() => handleRelease(companion.uuid)}>
              Release ({getShardAmount(companion.rarity)} shards)
            </button>
          )}
        </div>

        <div className="stats-panel">
          <h3>Stats</h3>
          {Object.entries(companion.mutated_stats).length > 0 ? (
            <div className="stats-grid">
              {Object.entries(companion.mutated_stats).map(([stat, value]) => (
                <div key={stat} className="stat-item">
                  <span className="stat-name">{stat.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</span>
                  <span className="stat-value">{typeof value === 'number' ? value.toFixed(1) : value}</span>
                </div>
              ))}
            </div>
          ) : Object.entries(companion.base_stats).length > 0 ? (
            <div className="stats-grid">
              {Object.entries(companion.base_stats).map(([stat, value]) => (
                <div key={stat} className="stat-item">
                  <span className="stat-name">{stat.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</span>
                  <span className="stat-value">{typeof value === 'number' ? value.toFixed(1) : value}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="no-stats">No stats yet — train your companion!</p>
          )}
        </div>

        <div className="care-meters">
          <div className="care-meter">
            <div className="care-meter-label"><span>Hunger</span><span>{Math.round((companion.care_state?.hunger ?? 0) * 100)}%</span></div>
            <div className="meter"><div className="meter-fill" style={{ width: `${(companion.care_state?.hunger ?? 0) * 100}%`, background: '#ff6b6b' }} /></div>
          </div>
          <div className="care-meter">
            <div className="care-meter-label"><span>Energy</span><span>{Math.round((companion.care_state?.energy ?? 0) * 100)}%</span></div>
            <div className="meter"><div className="meter-fill" style={{ width: `${(companion.care_state?.energy ?? 0) * 100}%`, background: '#ffd93d' }} /></div>
          </div>
          <div className="care-meter">
            <div className="care-meter-label"><span>Morale</span><span>{Math.round((companion.care_state?.morale ?? 0) * 100)}%</span></div>
            <div className="meter"><div className="meter-fill" style={{ width: `${(companion.care_state?.morale ?? 0) * 100}%`, background: '#6bcb77' }} /></div>
          </div>
          <div className="care-meter">
            <div className="care-meter-label"><span>Cleanliness</span><span>{Math.round((companion.care_state?.cleanliness ?? 0) * 100)}%</span></div>
            <div className="meter"><div className="meter-fill" style={{ width: `${(companion.care_state?.cleanliness ?? 0) * 100}%`, background: '#1FB88A' }} /></div>
          </div>
        </div>
        <div className="care-actions">
          <div className="care-action-group">
            <button className="care-action-btn" onClick={() => setShowFeedMenu(!showFeedMenu)} disabled={loading || onExpedition}>
              <span className="care-icon">🥩</span>
              <span className="care-label">Feed</span>
            </button>
            {showFeedMenu && (
              <div className="feed-menu">
                {compatibleFeeds.length > 0 ? (
                  compatibleFeeds.map(item => (
                    <button key={item.item_id} className="feed-option" onClick={() => handleUseItem(item.item_id)}>
                      {item.name} ×{item.quantity}
                    </button>
                  ))
                ) : (
                  <div className="feed-empty">
                    <p>No feed in inventory</p>
                    <button className="btn-buy-link" onClick={() => navigate('/economy')}>Buy from Shop</button>
                  </div>
                )}
              </div>
            )}
          </div>
          <button className="care-action-btn" onClick={() => handleUseItem('sponge')} disabled={loading || sponges.length === 0 || onExpedition}>
            <span className="care-icon">🧽</span>
            <span className="care-label">Clean {sponges.length > 0 && `(${sponges[0].quantity})`}</span>
          </button>
          <button className="care-action-btn" onClick={() => handleFreeAction('imprint')} disabled={loading || onExpedition}>
            <span className="care-icon">💚</span>
            <span className="care-label">Imprint</span>
          </button>
          <button
            className="care-action-btn"
            onClick={() => setConfirmElixir(true)}
            disabled={loading || elixirQty === 0 || onExpedition || elixirUsed}
            title={elixirUsed ? 'Imprint Elixir already used on this companion' : 'Use Imprint Elixir (+50 Imprint, one-time)'}
          >
            <span className="care-icon">🧪</span>
            <span className="care-label">Elixir {elixirUsed ? '' : elixirQty > 0 ? `(${elixirQty})` : ''}</span>
            {elixirUsed && <span className="care-used-badge">Used</span>}
          </button>
          <button className="care-action-btn" onClick={() => handleUseItem('care_kit')} disabled={loading || careKitQty === 0 || onExpedition}>
            <span className="care-icon">🧰</span>
            <span className="care-label">Care Kit {careKitQty > 0 ? `(${careKitQty})` : ''}</span>
          </button>
          <button className="care-action-btn" onClick={() => handleFreeAction('rest')} disabled={loading || onExpedition}>
            <span className="care-icon">💤</span>
            <span className="care-label">Rest</span>
          </button>
        </div>
        {confirmElixir && (
          <div className="care-confirm" ref={(node) => node?.scrollIntoView({ block: 'center' })}>
            <p>Use Imprint Elixir on this companion? It costs one elixir, grants +50 Imprint, and can only be used once per companion.</p>
            <div className="care-confirm-actions">
              <button className="btn-secondary" onClick={() => setConfirmElixir(false)} disabled={loading}>Cancel</button>
              <button className="btn-primary" onClick={() => handleUseItem('imprint_elixir')} disabled={loading}>Confirm Elixir</button>
            </div>
          </div>
        )}
      </div>
      <CompanionInspectModal
        companion={inspectCompanion}
        open={inspect.open}
        rosterIndex={inspectIndex < 0 ? 0 : inspectIndex}
        active={Boolean(inspectCompanion && loadout.activeFieldCompanion === inspectCompanion.species)}
        equippedGear={loadout.equippedGear}
        onClose={closeInspect}
        onSetActive={handleSetActive}
        onCare={handleCare}
        onGear={handleGear}
      />
    </div>
  );
}
