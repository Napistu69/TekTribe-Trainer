import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import { TutorialOverlay, useTutorial } from '../components/shared/TutorialOverlay';
import { eggRarityLook } from '../components/hatchery/eggRarityPalette';
import { AssetIcon } from '../components/shared/AssetIcon';
import { BulkDestroyByRarity } from '../components/hatchery/BulkDestroyByRarity';
import { DestroyEggConfirm } from '../components/hatchery/DestroyEggConfirm';
import {
  eggsMatchingRarities,
  formatDestroyEggButton,
  nextSelectedEggAfterBulkDestroy,
  nextSelectedEggAfterDestroy,
  releaseEggRequest,
  releaseEggsBulk,
} from '../components/hatchery/destroyEgg';
import { worldAudio } from '../world/worldAudio';
import {
  formatIncubationCountdown,
  hatchErrorMessage,
  incubatorUsesLabel,
  remainingMsUntil,
} from '../lib/incubatorCountdown';

interface IncubatorRecord {
  uuid: string;
  incubator_type: string;
  name: string;
  tier: string;
  is_permanent: boolean;
  uses_total: number | null;
  uses_remaining: number | null;
  status: string;
  current_egg_uuid: string | null;
  speed_multiplier: number;
  imprint_bonus: number;
  rarity_upgrade_chance: number;
}

interface IncubatorCatalogItem {
  incubator_type: string;
  name: string;
  purchasable: boolean;
  cost: number;
  currency: string | null;
  uses_total: number | null;
  speed_multiplier: number;
  imprint_bonus: number;
  rarity_upgrade_chance: number;
  max_owned: number | null;
  description: string;
}

const CURRENCY_ICONS: Record<string, string> = {
  dust: '/assets/Currency & Resource/ELE_Dust_20.png',
  shard: '/assets/Currency & Resource/ELE_Shard_20.png',
  cuboid: '/assets/Currency & Resource/ELE_Cuboid_20.png',
};

const CURRENCY_LABELS: Record<string, string> = {
  dust: 'Dust',
  shard: 'Shards',
  cuboid: 'Tek',
};

const EggViewer3D = lazy(() => import('../components/hatchery/EggViewer3D'));

const TUTORIAL_STEPS = [
  { title: 'Welcome to the Hatchery', text: 'Your journey begins with a single egg. Pull your first egg to start!' },
  { title: 'Incubation', text: 'Eggs need warmth and time. Keep them incubated until they\'re ready to hatch!' },
  { title: 'Hatching', text: 'Once incubation is complete, hatch your egg to reveal your companion!' },
  { title: 'Care & Training', text: 'Feed and train your companion to grow stronger together.' },
];

const RARITY_IMAGES: Record<string, string> = {
  common: '/assets/Hatch System/Egg_Common.png',
  uncommon: '/assets/Hatch System/Egg_Uncommon.png',
  rare: '/assets/Hatch System/Egg_Rare.png',
  epic: '/assets/Hatch System/Egg_Epic.png',
  ascendant: '/assets/Hatch System/Egg_Ascendant.png',
  legendary: '/assets/Hatch System/Egg_Legendary.png',
  mythic: '/assets/Hatch System/Egg_Mythic.png',
};

const COMPANION_IMAGES: Record<string, string> = {
  parasaur: '/assets/Creatures/parasaur_character.png',
  dilo: '/assets/Creatures/dilo_character.png',
  dodo: '/assets/Creatures/dodo_character.png',
  trike: '/assets/Creatures/trike_character.png',
  ptera: '/assets/Creatures/ptera_character.png',
  raptor: '/assets/Creatures/raptor_character.png',
  stego: '/assets/Creatures/stego_character.png',
  carno: '/assets/Creatures/carno_character.png',
  ankylo: '/assets/Creatures/ankylo_character.png',
  argent: '/assets/Creatures/argent_character.png',
  allo: '/assets/Creatures/allo_character.png',
  mantis: '/assets/Creatures/mantis_character.png',
  rex: '/assets/Creatures/rex_character.png',
  spino: '/assets/Creatures/spino_character.png',
};

interface HatchResult {
  species: string;
  rarity: string;
}

export function HatcheryView() {
  const [eggs, setEggs] = useState<any[]>([]);
  const [selectedEgg, setSelectedEgg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [hatchNotification, setHatchNotification] = useState<HatchResult | null>(null);
  const [hatchBurst, setHatchBurst] = useState(false);
  const [confirmDestroy, setConfirmDestroy] = useState(false);
  const [selectedDestroyRarities, setSelectedDestroyRarities] = useState<string[]>([]);
  const [confirmBulkDestroy, setConfirmBulkDestroy] = useState(false);
  const [incubators, setIncubators] = useState<IncubatorRecord[]>([]);
  const [catalog, setCatalog] = useState<IncubatorCatalogItem[]>([]);
  const [selectedIncubator, setSelectedIncubator] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const dust = useEconomyStore((s) => s.dust);
  const shard = useEconomyStore((s) => s.shard);
  const cuboid = useEconomyStore((s) => s.cuboid);
  const { showTutorial, completeTutorial } = useTutorial('tutorial-hatchery');
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const mountedRef = useRef(true);
  const pendingHatchRef = useRef<HatchResult | null>(null);
  const hatchErrorRef = useRef<string | null>(null);
  const hatchBurstDoneRef = useRef(false);
  const destroyConfirmRef = useRef<HTMLDivElement | null>(null);
  const bulkDestroyConfirmRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      worldAudio.stopHatchSfx();
    };
  }, []);

  // Auto-clear message after 3 seconds
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => {
        if (mountedRef.current) setMessage(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  // Auto-clear hatch notification after 5 seconds
  useEffect(() => {
    if (hatchNotification) {
      const timer = setTimeout(() => {
        if (mountedRef.current) setHatchNotification(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [hatchNotification]);

  const fetchEggs = async (): Promise<any[] | null> => {
    if (!sessionToken) return null;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/eggs`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return null;
      const data = await response.json();
      if (mountedRef.current) setEggs(data);
      return data;
    } catch (err) {
      console.error('Failed to fetch eggs:', err);
      return null;
    }
  };

  const fetchIncubators = async (): Promise<IncubatorRecord[] | null> => {
    if (!sessionToken) return null;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/incubators`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return null;
      const data = await response.json();
      const list = Array.isArray(data.incubators) ? data.incubators : [];
      if (mountedRef.current) setIncubators(list);
      return list;
    } catch (err) {
      console.error('Failed to fetch incubators:', err);
      return null;
    }
  };

  const fetchCatalog = async () => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/incubators/catalog`);
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setCatalog(Array.isArray(data.incubators) ? data.incubators : []);
    } catch (err) {
      console.error('Failed to fetch incubator catalog:', err);
    }
  };

  const refreshBalance = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/balance`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setBalance(data);
    } catch (err) {
      console.error('Failed to refresh balance:', err);
    }
  };

  useEffect(() => {
    fetchEggs();
    fetchIncubators();
    fetchCatalog();
    refreshBalance();
    const interval = setInterval(() => {
      fetchEggs();
      fetchIncubators();
    }, 10000);
    return () => clearInterval(interval);
  }, [sessionToken]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (mountedRef.current) setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handlePullEgg = async () => {
    if (!sessionToken || loading) return;
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/eggs/pull`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        try { const egg = await response.json(); if (mountedRef.current) setMessage(`A ${egg.rarity.charAt(0).toUpperCase() + egg.rarity.slice(1)} egg has arrived!`); await Promise.all([fetchEggs(), fetchIncubators()]); } catch { if (mountedRef.current) setMessage('Egg pulled!'); }
      } else {
        try { const err = await response.json(); if (mountedRef.current) setMessage(err.detail || 'Failed to pull egg'); } catch { if (mountedRef.current) setMessage('Failed to pull egg'); }
      }
    } catch (err) {
      if (mountedRef.current) setMessage('Network error');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const finishHatchReveal = async () => {
    if (!mountedRef.current || !hatchBurstDoneRef.current) return;
    const companion = pendingHatchRef.current;
    const error = hatchErrorRef.current;
    if (!companion && !error) return;
    pendingHatchRef.current = null;
    hatchErrorRef.current = null;
    hatchBurstDoneRef.current = false;
    setHatchBurst(false);
    setLoading(false);
    if (companion) {
      const speciesLabel = companion.species
        ? companion.species.charAt(0).toUpperCase() + companion.species.slice(1)
        : 'Companion';
      setHatchNotification(companion);
      setMessage(`A ${speciesLabel} has hatched!`);
      await Promise.all([fetchEggs(), fetchIncubators()]);
      if (mountedRef.current) setSelectedEgg(null);
      return;
    }
    if (error) setMessage(error);
  };

  const handleHatchBurstComplete = () => {
    hatchBurstDoneRef.current = true;
    void finishHatchReveal();
  };

  const handleHatch = async (eggUuid: string) => {
    if (!sessionToken || loading) return;
    setLoading(true);
    setMessage(null);
    pendingHatchRef.current = null;
    hatchErrorRef.current = null;
    hatchBurstDoneRef.current = false;
    setHatchBurst(true);
    worldAudio.unlock();
    worldAudio.playHatchSfx();
    window.setTimeout(() => {
      if (!hatchBurstDoneRef.current) handleHatchBurstComplete();
    }, 1100);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/eggs/${eggUuid}/hatch`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        try {
          const companion = await response.json();
          const egg = eggs.find((item) => item.uuid === eggUuid);
          pendingHatchRef.current = {
            species: companion.species || 'companion',
            rarity: companion.rarity || egg?.rarity || 'common',
          };
        } catch {
          const egg = eggs.find((item) => item.uuid === eggUuid);
          pendingHatchRef.current = { species: 'companion', rarity: egg?.rarity || 'common' };
        }
      } else {
        try {
          const err = await response.json();
          hatchErrorRef.current = hatchErrorMessage(err.detail);
        } catch {
          hatchErrorRef.current = 'Failed to hatch egg';
        }
      }
    } catch (err) {
      hatchErrorRef.current = 'Network error';
    }
    if (hatchBurstDoneRef.current) {
      void finishHatchReveal();
    }
  };

  const handleDestroyEgg = async (eggUuid: string) => {
    if (!sessionToken || loading) return;
    setLoading(true);
    setMessage(null);
    const result = await releaseEggRequest(import.meta.env.VITE_API_URL, sessionToken, eggUuid);
    if (!mountedRef.current) return;
    if (!result.ok) {
      setMessage(result.message);
      setLoading(false);
      return;
    }
    const remaining = (await fetchEggs()) ?? eggs.filter((egg) => egg.uuid !== eggUuid);
    await fetchIncubators();
    if (!mountedRef.current) return;
    if (remaining.some((egg) => egg.uuid === eggUuid)) {
      setMessage('Egg could not be destroyed');
      setLoading(false);
      return;
    }
    setMessage(result.message);
    setConfirmDestroy(false);
    setSelectedEgg(nextSelectedEggAfterDestroy(remaining, eggUuid, selectedEgg));
    await refreshShardBalance();
    setLoading(false);
  };

  const refreshShardBalance = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/balance`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setBalance(data);
    } catch (err) {
      console.error('Failed to refresh shard balance:', err);
    }
  };

  const toggleDestroyRarity = (rarity: string) => {
    setConfirmBulkDestroy(false);
    setSelectedDestroyRarities((current) => (
      current.includes(rarity)
        ? current.filter((item) => item !== rarity)
        : [...current, rarity]
    ));
  };

  const handleBulkDestroyEggs = async () => {
    if (!sessionToken || loading) return;
    const targets = eggsMatchingRarities(eggs, selectedDestroyRarities);
    if (targets.length === 0) return;
    setLoading(true);
    setMessage(null);
    const result = await releaseEggsBulk(import.meta.env.VITE_API_URL, sessionToken, targets);
    if (!mountedRef.current) return;
    const remaining = (await fetchEggs()) ?? eggs.filter((egg) => !result.destroyedUuids.includes(egg.uuid));
    await fetchIncubators();
    if (!mountedRef.current) return;
    setMessage(result.message);
    setConfirmBulkDestroy(false);
    if (result.destroyedCount > 0) {
      setSelectedDestroyRarities([]);
      setSelectedEgg(nextSelectedEggAfterBulkDestroy(remaining, result.destroyedUuids, selectedEgg));
      await refreshShardBalance();
    }
    setLoading(false);
  };

  const availableIncubators = incubators.filter((item) => (
    item.status === 'idle' && (item.is_permanent || (item.uses_remaining ?? 0) > 0)
  ));

  const handleStartIncubation = async (eggUuid: string) => {
    if (!sessionToken || loading || !selectedIncubator) return;
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/eggs/${eggUuid}/incubate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ incubator_uuid: selectedIncubator }),
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        setMessage('Incubation started');
        await Promise.all([fetchEggs(), fetchIncubators()]);
      } else {
        try {
          const err = await response.json();
          setMessage(typeof err.detail === 'string' ? err.detail : 'Failed to start incubation');
        } catch {
          setMessage('Failed to start incubation');
        }
      }
    } catch {
      if (mountedRef.current) setMessage('Network error');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleBuyIncubator = async (incubatorType: string) => {
    if (!sessionToken || loading) return;
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/incubators/purchase`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ incubator_type: incubatorType }),
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        const bought = await response.json();
        setMessage(`Purchased ${bought.name || 'incubator'}!`);
        await Promise.all([fetchIncubators(), refreshBalance()]);
      } else {
        try {
          const err = await response.json();
          setMessage(typeof err.detail === 'string' ? err.detail : 'Purchase failed');
        } catch {
          setMessage('Purchase failed');
        }
      }
    } catch {
      if (mountedRef.current) setMessage('Network error');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const canAfford = (currency: string | null, cost: number) => {
    if (!currency) return false;
    if (currency === 'dust') return dust >= cost;
    if (currency === 'shard') return shard >= cost;
    if (currency === 'cuboid') return cuboid >= cost;
    return false;
  };

  useEffect(() => {
    if (confirmDestroy) destroyConfirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [confirmDestroy]);

  useEffect(() => {
    if (confirmBulkDestroy) bulkDestroyConfirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [confirmBulkDestroy]);

  useEffect(() => {
    const present = new Set(eggs.map((egg) => String(egg.rarity || 'common').toLowerCase()));
    setSelectedDestroyRarities((current) => {
      const next = current.filter((rarity) => present.has(rarity));
      return next.length === current.length ? current : next;
    });
    if (eggs.length === 0) setConfirmBulkDestroy(false);
  }, [eggs]);

  const selected = eggs.find(e => e.uuid === selectedEgg);
  const selectedLook = selected ? eggRarityLook(selected.rarity) : null;
  const hatchLook = hatchNotification ? eggRarityLook(hatchNotification.rarity) : null;
  const selectedIncubating = Boolean(selected?.incubator_uuid);
  const selectedRemainingMs = remainingMsUntil(selected?.hatch_ready_at, nowMs);
  const selectedReady = Boolean(selectedIncubating && selectedRemainingMs <= 0);
  const assignedIncubator = selected?.incubator_uuid
    ? incubators.find((item) => item.uuid === selected.incubator_uuid)
    : null;
  const purchasableCatalog = catalog.filter((item) => item.purchasable);

  useEffect(() => {
    const idle = incubators.filter((item) => (
      item.status === 'idle' && (item.is_permanent || (item.uses_remaining ?? 0) > 0)
    ));
    if (!selectedIncubator || !idle.some((item) => item.uuid === selectedIncubator)) {
      setSelectedIncubator(idle[0]?.uuid ?? null);
    }
  }, [incubators, selectedIncubator]);

  return (
    <div className="hatchery-view">
      {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-hatchery" onComplete={completeTutorial} />}
      <div className="hatchery-header">
        <h1>Hatchery</h1>
        <button className="btn-primary pull-egg-btn" onClick={handlePullEgg} disabled={loading}>
          {loading ? '...' : 'Pull Egg'}
        </button>
      </div>
      {message && <div className="game-message">{message}</div>}
      {hatchNotification && hatchLook && (
        <div
          className="hatch-notification"
          style={{
            borderColor: hatchLook.uiBorder,
            boxShadow: `0 8px 32px rgba(0, 0, 0, 0.5), 0 0 24px ${hatchLook.uiGlow}`,
          }}
        >
          <img
            src={COMPANION_IMAGES[hatchNotification.species] || COMPANION_IMAGES.raptor}
            alt={hatchNotification.species}
            className="hatch-companion-image"
          />
          <div className="hatch-info">
            <span className="hatch-species">{(hatchNotification.species || 'companion').charAt(0).toUpperCase() + (hatchNotification.species || 'companion').slice(1)}</span>
            <span
              className="hatch-rarity hatchery-rarity-pill"
              style={{
                color: hatchLook.uiText,
                borderColor: hatchLook.uiBorder,
                background: hatchLook.uiPillBg,
                boxShadow: `0 0 12px ${hatchLook.uiGlow}`,
              }}
            >
              {hatchNotification.rarity.charAt(0).toUpperCase() + hatchNotification.rarity.slice(1)}
            </span>
          </div>
        </div>
      )}
      {selected && selectedLook && (
        <div
          id="incubator"
          className="incubator-panel"
          data-incubator-panel=""
          style={{
            borderColor: selectedLook.uiBorder,
          }}
        >
          <h3>Incubator</h3>
          <div className="incubator-egg">
            <Suspense
              fallback={(
                <img
                  src={RARITY_IMAGES[selected.rarity] || RARITY_IMAGES.common}
                  alt="Egg"
                  className="egg-visual large"
                />
              )}
            >
              <EggViewer3D
                rarity={selected.rarity}
                fallbackSrc={RARITY_IMAGES[selected.rarity] || RARITY_IMAGES.common}
                hatchBurst={hatchBurst}
                onHatchBurstComplete={handleHatchBurstComplete}
              />
            </Suspense>
            <p
              className="incubator-rarity hatchery-rarity-pill"
              style={{
                color: selectedLook.uiText,
                borderColor: selectedLook.uiBorder,
                background: selectedLook.uiPillBg,
              }}
            >
              {selected.rarity.charAt(0).toUpperCase() + selected.rarity.slice(1)}
            </p>
          </div>
          {!selectedIncubating ? (
            <div className="incubator-picker" data-incubator-picker="">
              <h4>Choose Incubator</h4>
              {availableIncubators.length === 0 ? (
                <p className="incubator-picker-empty">No free incubator available.</p>
              ) : (
                <div className="incubator-picker-list">
                  {availableIncubators.map((item) => (
                    <button
                      key={item.uuid}
                      type="button"
                      className={`incubator-picker-card ${selectedIncubator === item.uuid ? 'selected' : ''}`}
                      onClick={() => setSelectedIncubator(item.uuid)}
                    >
                      <AssetIcon id={item.incubator_type} alt={item.name} size="card" />
                      <span className="incubator-picker-copy">
                        <span className="incubator-picker-name">{item.name}</span>
                        <span className="incubator-picker-meta">
                          {item.is_permanent ? 'Permanent' : 'Disposable'}
                          {' · '}
                          {incubatorUsesLabel(item.uses_remaining, item.uses_total, item.is_permanent)}
                        </span>
                        <span className="incubator-picker-meta">
                          {item.speed_multiplier.toFixed(2)}x speed
                          {item.imprint_bonus > 0 ? ` · +${Math.round(item.imprint_bonus * 100)}% Imprint` : ''}
                          {item.rarity_upgrade_chance > 0 ? ` · +${Math.round(item.rarity_upgrade_chance * 100)}% rarity` : ''}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <button
                className="btn-primary start-incubation-btn"
                type="button"
                data-start-incubation=""
                onClick={() => handleStartIncubation(selected.uuid)}
                disabled={loading || !selectedIncubator}
              >
                Start Incubation
              </button>
              {availableIncubators.length === 0 && (
                <div className="incubator-buy-shortcut" data-buy-incubator-shortcut="">
                  <p>Buy an incubator to start hatching.</p>
                  <div className="incubator-buy-list">
                    {purchasableCatalog.map((item) => (
                      <button
                        key={item.incubator_type}
                        type="button"
                        className="btn-buy incubator-buy-btn"
                        onClick={() => handleBuyIncubator(item.incubator_type)}
                        disabled={loading || !canAfford(item.currency, item.cost)}
                      >
                        <AssetIcon id={item.incubator_type} alt="" size="compact" />
                        {item.currency && CURRENCY_ICONS[item.currency] && (
                          <img className="cost-icon" src={CURRENCY_ICONS[item.currency]} alt="" />
                        )}
                        {item.name}
                        {' · '}
                        {item.cost} {CURRENCY_LABELS[item.currency || ''] || item.currency}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="incubator-active" data-incubator-active="">
              {assignedIncubator && (
                <span className="incubator-tier-pill" data-incubator-tier-pill="">
                  <AssetIcon id={assignedIncubator.incubator_type} alt="" size="compact" />
                  {assignedIncubator.name}
                </span>
              )}
              <p className={`incubator-countdown ${selectedReady ? 'is-ready' : ''}`} data-hatch-countdown="">
                {selectedReady ? 'Ready to hatch' : formatIncubationCountdown(selectedRemainingMs)}
              </p>
            </div>
          )}
          <div className="incubator-actions">
            <button
              className={`btn-primary hatch-btn ${selectedReady ? 'is-ready' : ''}`}
              onClick={() => handleHatch(selected.uuid)}
              disabled={loading || !selectedReady}
            >
              {loading ? 'Hatching...' : 'Hatch Egg'}
            </button>
            {!confirmDestroy ? (
              <button
                className="btn-danger destroy-egg-btn"
                type="button"
                onClick={() => {
                  setConfirmBulkDestroy(false);
                  setConfirmDestroy(true);
                }}
                disabled={loading}
              >
                {formatDestroyEggButton(selected)}
              </button>
            ) : (
              <div ref={destroyConfirmRef}>
                <DestroyEggConfirm
                  egg={selected}
                  loading={loading}
                  onCancel={() => setConfirmDestroy(false)}
                  onConfirm={() => { void handleDestroyEgg(selected.uuid); }}
                />
              </div>
            )}
          </div>
        </div>
      )}
      {eggs.length > 0 && (
        <div ref={bulkDestroyConfirmRef}>
          <BulkDestroyByRarity
            eggs={eggs}
            selectedRarities={selectedDestroyRarities}
            confirming={confirmBulkDestroy}
            loading={loading}
            onToggleRarity={toggleDestroyRarity}
            onAskConfirm={() => {
              setConfirmDestroy(false);
              setConfirmBulkDestroy(true);
            }}
            onCancel={() => setConfirmBulkDestroy(false)}
            onConfirm={() => { void handleBulkDestroyEggs(); }}
          />
        </div>
      )}
      <div className="egg-shelf">
        {eggs.length === 0 ? (
          <div className="empty-shelf"><p>No eggs yet. Pull your first egg to begin!</p></div>
        ) : (
          eggs.map((egg) => {
            const look = eggRarityLook(egg.rarity);
            const selectedCard = selectedEgg === egg.uuid;
            return (
              <div
                key={egg.uuid}
                className={`egg-card ${selectedCard ? 'selected' : ''}`}
                onClick={() => {
                  setSelectedEgg(egg.uuid);
                  setConfirmDestroy(false);
                  setConfirmBulkDestroy(false);
                  document.querySelector('.app-content')?.scrollTo({ top: 0, behavior: 'smooth' });
                  window.scrollTo?.(0, 0);
                }}
                style={{
                  borderColor: look.uiBorder,
                  boxShadow: selectedCard ? `0 0 0 2px ${look.uiBorder}` : undefined,
                }}
              >
                <img
                  src={RARITY_IMAGES[egg.rarity] || RARITY_IMAGES.common}
                  alt={egg.rarity}
                  className="egg-visual"
                />
                <span
                  className="egg-rarity hatchery-rarity-pill"
                  style={{
                    color: look.uiText,
                    borderColor: look.uiBorder,
                    background: look.uiPillBg,
                  }}
                >
                  {egg.rarity.charAt(0).toUpperCase() + egg.rarity.slice(1)}
                </span>
                {egg.incubator_uuid && (
                  <span className="egg-incubating-badge" data-egg-incubating-badge="">
                    <AssetIcon
                      id={incubators.find((item) => item.uuid === egg.incubator_uuid)?.incubator_type}
                      alt=""
                      size="compact"
                    />
                    {(incubators.find((item) => item.uuid === egg.incubator_uuid)?.name) || 'Incubating'}
                    {' · '}
                    {remainingMsUntil(egg.hatch_ready_at, nowMs) <= 0
                      ? 'Ready'
                      : formatIncubationCountdown(remainingMsUntil(egg.hatch_ready_at, nowMs))}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
