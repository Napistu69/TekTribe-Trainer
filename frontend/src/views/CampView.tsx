import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import { TutorialOverlay, useTutorial } from '../components/shared/TutorialOverlay';
import { useNavigate } from 'react-router-dom';
import { CompanionCollectibleCard } from '../components/companions/CompanionCollectibleCard';
import { CompanionInspectModal } from '../components/companions/CompanionInspectModal';
import { CompanionCampCareActions } from '../components/companions/CompanionCampCareActions';
import {
  CLOSED_INSPECT_MODAL,
  isFieldCompanionSpecies,
  reduceInspectModal,
  type CollectibleCompanion,
} from '../components/companions/companionCollectible';
import { useFieldLoadout } from '../components/companions/useFieldLoadout';
import type { CampCarePulse } from '../components/camp/campRoaming';
import {
  CAMP_HABITAT_EMPTY_HINT,
  filterHabitatCompanions,
  readSavedHabitatIds,
  resolveActiveCompanionUuid,
  resolveHabitatIds,
  toggleHabitatId,
  writeSavedHabitatIds,
} from '../components/camp/campHabitatSelection';
import {
  LOCKED_BURN_HINT,
  canBurnCompanion,
  nextSelectedAfterBurn,
  pruneBurnedCompanionFromHabitat,
  releaseCompanionRequest,
} from '../components/companions/companionBurn';
import '../components/camp/campSanctuary.css';

const CampSanctuary3D = lazy(() => import('../components/camp/CampSanctuary3D'));

const TUTORIAL_STEPS = [
  { title: 'Welcome to the Camp', text: 'This is where adult companions reside. They can be cared for here just like in the Nursery.' },
  { title: 'Camp Background', text: 'Your companion is displayed on the camp background. Watch them bounce gently as they enjoy their home.' },
  { title: 'Unlocking the Camp', text: 'The Camp unlocks when you raise a companion to adulthood through care and training.' },
];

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
  xp?: number;
  experience?: number;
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
  const [habitatIds, setHabitatIds] = useState<string[] | null>(null);
  const habitatTouchedRef = useRef(false);
  const { showTutorial, completeTutorial } = useTutorial('tutorial-camp');
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const { loadout, setActiveFieldCompanion } = useFieldLoadout(sessionToken);
  const mountedRef = useRef(true);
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

  useEffect(() => {
    if (!rosterReady) return;
    const activeUuid = resolveActiveCompanionUuid(companions, loadout.activeFieldCompanion);
    if (habitatTouchedRef.current) {
      setHabitatIds((current) => {
        const next = resolveHabitatIds({
          saved: current ?? [],
          roster: companions,
          activeUuid,
        });
        writeSavedHabitatIds(next);
        return next;
      });
      return;
    }
    const saved = readSavedHabitatIds();
    const next = resolveHabitatIds({ saved, roster: companions, activeUuid });
    setHabitatIds(next);
    if (saved !== null) writeSavedHabitatIds(next);
  }, [rosterReady, companions, loadout.activeFieldCompanion]);

  const getItemQuantity = (itemId: string): number => {
    return inventory.find(item => item.item_id === itemId)?.quantity || 0;
  };

  const handleUseItem = async (itemId: string, companionUuid = selectedCompanion) => {
    if (!sessionToken || !companionUuid || loading) return;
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
        body: JSON.stringify({ companion_uuid: companionUuid, item_id: itemId }),
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        const data = await response.json();
        setMessage(formatUseItemMessage(itemId, data.dust_gained || 0));
        pulseCare(companionUuid);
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

  const handleFreeAction = async (action: string, companionUuid = selectedCompanion) => {
    if (!sessionToken || !companionUuid || loading) return;
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/inventory/free-action`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ companion_uuid: companionUuid, action }),
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        const data = await response.json();
        setMessage(`+${data.dust_gained || 0} dust`);
        pulseCare(companionUuid);
        if (data.care_state) {
          const patch = (entry: Companion): Companion => (
            entry.uuid === companionUuid
              ? {
                  ...entry,
                  care_state: data.care_state,
                  imprint_level: data.imprint_level ?? entry.imprint_level,
                  maturation_progress: data.maturation_progress ?? entry.maturation_progress,
                }
              : entry
          );
          setCompanions((current) => current.map(patch));
          setCompanion((current) => (current ? patch(current) : current));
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
    if (!sessionToken || loading) return;
    const target = companions.find((item) => item.uuid === companionUuid) ?? null;
    if (!canBurnCompanion(target)) {
      setMessage(LOCKED_BURN_HINT);
      return;
    }
    setLoading(true);
    setMessage(null);
    const result = await releaseCompanionRequest(import.meta.env.VITE_API_URL, sessionToken, companionUuid);
    if (!mountedRef.current) return;
    if (!result.ok) {
      setMessage(result.message);
      setLoading(false);
      return;
    }
    setMessage(result.message);
    const updatedResponse = await fetch(`${import.meta.env.VITE_API_URL}/api/companions`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (updatedResponse.ok && mountedRef.current) {
      const data = await updatedResponse.json();
      const filtered = data.filter((c: Companion) => c.life_stage === 'adult') as Companion[];
      setCompanions(filtered);
      const remainingUuids = filtered.map((item: Companion) => item.uuid);
      const nextHabitat = pruneBurnedCompanionFromHabitat(habitatIds ?? [], companionUuid, remainingUuids);
      habitatTouchedRef.current = true;
      setHabitatIds(nextHabitat);
      writeSavedHabitatIds(nextHabitat);
      const nextSelected = nextSelectedAfterBurn<Companion>(filtered, companionUuid, selectedCompanion);
      setSelectedCompanion(nextSelected?.uuid ?? null);
      setCompanion(nextSelected);
      if (expandedCard === companionUuid) setExpandedCard(nextSelected?.uuid ?? null);
      if (inspect.uuid === companionUuid) setInspect(CLOSED_INSPECT_MODAL);
    } else if (mountedRef.current) {
      setCompanions((current) => current.filter((item) => item.uuid !== companionUuid));
      const nextHabitat = pruneBurnedCompanionFromHabitat(
        habitatIds ?? [],
        companionUuid,
        companions.filter((item) => item.uuid !== companionUuid).map((item) => item.uuid),
      );
      habitatTouchedRef.current = true;
      setHabitatIds(nextHabitat);
      writeSavedHabitatIds(nextHabitat);
      if (inspect.uuid === companionUuid) setInspect(CLOSED_INSPECT_MODAL);
    }
    if (mountedRef.current) setLoading(false);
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
    setExpandedCard(target.uuid);
    pulseCare(target.uuid);
    setShowFeedMenu(true);
    setInspect(CLOSED_INSPECT_MODAL);
    window.setTimeout(() => {
      document.querySelector(`[data-camp-card="${target.uuid}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 0);
  };

  const handleTrain = (target: CollectibleCompanion) => {
    setSelectedCompanion(target.uuid);
    navigate('/camp?tab=training');
  };

  const handleRename = (target: Companion) => {
    const newName = prompt('Enter a name for your companion:', target.name || target.species);
    if (newName && newName.trim()) {
      fetch(`${import.meta.env.VITE_API_URL}/api/companions/${target.uuid}/name`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim() }),
      }).then(r => r.json()).then(() => {
        if (mountedRef.current) {
          setCompanion((current) => (current && current.uuid === target.uuid ? { ...current, name: newName.trim() } : current));
        }
      });
    }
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

  const commitHabitatIds = (next: string[]) => {
    habitatTouchedRef.current = true;
    setHabitatIds(next);
    writeSavedHabitatIds(next);
  };

  const handleToggleHabitat = (uuid: string) => {
    const current = habitatIds ?? [];
    commitHabitatIds(toggleHabitatId(current, uuid));
  };

  const habitatCompanions = filterHabitatCompanions(companions, habitatIds ?? []);
  const habitatIdle = rosterReady && companions.length > 0 && habitatCompanions.length === 0;

  const sanctuaryViewport = (
    <section className="camp-roster-viewport" data-camp-viewport="roster" aria-label="Ember-Hearth Clearing">
      <Suspense fallback={<div className="camp-sanctuary-shell"><p className="camp-sanctuary-loading">Kindling the Ember-Hearth…</p></div>}>
        <CampSanctuary3D
          companions={habitatCompanions}
          selectedUuid={selectedCompanion}
          activeSpecies={loadout.activeFieldCompanion}
          loading={!rosterReady}
          carePulse={carePulse}
          emptyPrompt={habitatIdle ? CAMP_HABITAT_EMPTY_HINT : null}
          onSelect={handleViewportSelect}
        />
      </Suspense>
    </section>
  );

  const habitatBar = companions.length > 0 ? (
    <div className="camp-habitat-bar" data-camp-habitat-bar="" aria-label="Habitat selection">
      <span className="camp-habitat-count">
        Habitat: {habitatCompanions.length} / {companions.length}
      </span>
      <button type="button" className="camp-habitat-bar-btn" onClick={() => commitHabitatIds(companions.map((item) => item.uuid))}>
        All
      </button>
      <button type="button" className="camp-habitat-bar-btn" onClick={() => commitHabitatIds([])}>
        Clear
      </button>
    </div>
  ) : null;

  const handleGear = () => {
    navigate('/economy?tab=forge');
  };

  if (!companion) {
    return (
      <div className="camp-view">
        {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-camp" onComplete={completeTutorial} />}
        {sanctuaryViewport}
        {habitatBar}
        <h1>Camp</h1>
        <div className="empty-camp">
          <p>No adult companions yet. Raise a companion to adulthood to unlock the Camp!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="camp-view">
      {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-camp" onComplete={completeTutorial} />}
      {sanctuaryViewport}
      {habitatBar}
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
              inHabitat={(habitatIds ?? []).includes(item.uuid)}
              onToggleHabitat={() => handleToggleHabitat(item.uuid)}
              onToggleExpand={handleToggleCard}
              onInspect={openInspect}
              onSetActive={handleSetActive}
              onCare={handleCare}
              onTrain={handleTrain}
              onGear={handleGear}
              careSlot={expandedCard === item.uuid ? (
                <CompanionCampCareActions
                  companion={item}
                  loading={loading}
                  onExpedition={item.current_state === 'on_expedition' || item.current_state === 'expedition'}
                  feeds={(() => {
                    const diet = item.diet || 'omnivore';
                    const feedIds: Record<string, string[]> = {
                      carnivore: ['meat', 'jerky'],
                      herbivore: ['berries', 'crops'],
                      omnivore: ['meat', 'jerky', 'berries', 'crops'],
                      aquatic: [],
                    };
                    const ids = feedIds[diet] || [];
                    return inventory.filter(entry => ids.includes(entry.item_id) && entry.quantity > 0);
                  })()}
                  spongeQty={getItemQuantity('sponge')}
                  elixirQty={getItemQuantity('imprint_elixir')}
                  careKitQty={getItemQuantity('care_kit')}
                  elixirUsed={Boolean(item.origin_metadata?._imprint_elixir_used)}
                  showFeedMenu={showFeedMenu && selectedCompanion === item.uuid}
                  confirmElixir={confirmElixir && selectedCompanion === item.uuid}
                  locked={item.is_locked}
                  shardAmount={getShardAmount(item.rarity)}
                  onToggleFeed={() => {
                    setSelectedCompanion(item.uuid);
                    setShowFeedMenu(!showFeedMenu || selectedCompanion !== item.uuid);
                  }}
                  onUseItem={(itemId) => {
                    setSelectedCompanion(item.uuid);
                    void handleUseItem(itemId, item.uuid);
                  }}
                  onFreeAction={(action) => {
                    setSelectedCompanion(item.uuid);
                    void handleFreeAction(action, item.uuid);
                  }}
                  onConfirmElixir={() => {
                    setSelectedCompanion(item.uuid);
                    setConfirmElixir(true);
                  }}
                  onCancelElixir={() => setConfirmElixir(false)}
                  onBuyFeed={() => navigate('/economy')}
                  onRename={() => handleRename(item)}
                  onToggleLock={() => { void handleToggleLock(item.uuid); }}
                  onRelease={() => { void handleRelease(item.uuid); }}
                />
              ) : undefined}
            />
            </div>
          ))}
        </div>
      </section>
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
