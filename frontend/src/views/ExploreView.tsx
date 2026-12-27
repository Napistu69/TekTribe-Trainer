import { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import { TutorialOverlay, useTutorial } from '../components/shared/TutorialOverlay';
import { CompanionCollectibleCard } from '../components/companions/CompanionCollectibleCard';
import {
  companionImage,
  type CollectibleCompanion,
} from '../components/companions/companionCollectible';
import {
  MAX_EXPEDITION_PARTIES_PER_MAP,
  MAX_EXPEDITION_PARTY_SIZE,
  isAdultCompanion,
  partyBlockReason,
} from '../lib/expeditionParty';
import { UiIcon } from '../components/shared/UiIcon';
import { getExpeditionBadgeIcon } from '../utils/uiIcons';

const TUTORIAL_STEPS = [
  { title: 'Expeditions', text: 'Dispatch Adult companions from Camp to explore biomes and gather resources.' },
  { title: 'Party rules', text: 'Each party takes up to 3 Adults. Each map can host 2 active parties until they are collected.' },
  { title: 'Countdown & Collect', text: 'Expeditions take time. When they return, click Collect to gather your rewards.' },
];

const MAX_PARTY_SIZE = MAX_EXPEDITION_PARTY_SIZE;
const MAX_PARTIES_PER_MAP = MAX_EXPEDITION_PARTIES_PER_MAP;

interface Expedition {
  uuid: string;
  companion_uuids: string[];
  biome_zone: string;
  dispatched_at: string;
  returns_at: string;
  status: string;
  risk_level: number;
  result?: ExpeditionResult;
}

interface CompanionResult {
  companion_uuid: string;
  species: string;
  injured?: boolean;
  success?: boolean;
  dust_gained?: number;
  companion_injured?: boolean;
  imprint_change?: number;
}

interface ExpeditionResult {
  companion_uuids?: string[];
  companion_results?: CompanionResult[];
  rewards?: Record<string, number>;
  total_dust_gained?: number;
  total_shards_gained?: number;
  total_cuboids_gained?: number;
  eggs_gained?: number;
}

interface CollectResponse {
  expedition_uuid: string;
  biome_zone: string;
  companion_results: CompanionResult[];
  rewards: Record<string, number>;
  total_dust_gained: number;
  total_shards_gained: number;
  total_cuboids_gained: number;
  eggs_gained: number;
}

interface Companion extends CollectibleCompanion {
  current_state: string;
  life_stage: string;
  maturation_progress: number;
  health_status: number;
}

interface BiomeProgress {
  zone_id: string;
  criteria_type: string;
  description: string;
  icon: string;
  current: number;
  threshold: number;
  unlocked: boolean;
  progress_percent: number;
}

interface Biome {
  zone_id: string;
  name: string;
  description: string;
  resources: string[];
  risk_level: number;
  in_phase1: boolean;
  imagePrefix: string;
  rewards: string[];
  unlock_criteria?: {
    type: string;
    threshold: number;
    description: string;
    icon: string;
  };
}

const BIOMES: Biome[] = [
  { zone_id: 'verdant_hollow', name: 'Verdant Hollow', description: 'A lush forest clearing with gentle creatures and abundant resources. Perfect for new companions.', resources: ['Dust', 'Meat', 'Berries', 'Common Eggs'], risk_level: 0.125, in_phase1: true, imagePrefix: 'Verdant_Hollow', rewards: ['Dust', 'Meat', 'Berries', 'Common Egg', 'Uncommon Egg'] },
  { zone_id: 'mirelands', name: 'Mirelands', description: 'A swampy wetland teeming with rare herbs and hidden dangers.', resources: ['Dust', 'Shards', 'Jerky', 'Crops', 'Uncommon Eggs'], risk_level: 0.3, in_phase1: false, imagePrefix: 'Mirelands', rewards: ['Dust', 'Shards', 'Jerky', 'Crops', 'Uncommon Egg', 'Rare Egg'], unlock_criteria: { type: 'adult_companions', threshold: 1, description: 'Raise your first Adult companion', icon: '🦕' } },
  { zone_id: 'stonecrest', name: 'Stonecrest', description: 'Mountain peaks offering rare minerals and challenging climbs.', resources: ['Dust', 'Shards', 'Cuboids', 'Rare Eggs'], risk_level: 0.5, in_phase1: false, imagePrefix: 'Stonecrest', rewards: ['Dust', 'Shards', 'Cuboids', 'Rare Egg', 'Epic Egg'], unlock_criteria: { type: 'dust_spent', threshold: 1000, description: 'Spend 1,000 Dust total', icon: '✨' } },
  { zone_id: 'emberfall', name: 'Emberfall', description: 'Volcanic terrain with rare minerals and extreme hazards.', resources: ['Dust', 'Shards', 'Cuboids', 'Rare Eggs'], risk_level: 0.7, in_phase1: false, imagePrefix: 'Emberfall', rewards: ['Dust', 'Shards', 'Cuboids', 'Rare Egg', 'Epic Egg'], unlock_criteria: { type: 'shards_spent', threshold: 1000, description: 'Spend 1,000 Shards total', icon: '💎' } },
  { zone_id: 'tek_ruins', name: 'Tek Ruins', description: 'Ancient ruins filled with Oracle fragments and technological remnants.', resources: ['Dust', 'Shards', 'Cuboids', 'Imprint Boost', 'Epic Eggs'], risk_level: 0.8, in_phase1: false, imagePrefix: 'Tek_Ruins', rewards: ['Dust', 'Shards', 'Cuboids', 'Imprint Boost', 'Epic Egg', 'Ascendant Egg'], unlock_criteria: { type: 'expeditions_completed', threshold: 250, description: 'Complete 250 expeditions', icon: '🗺️' } },
  { zone_id: 'void_center', name: 'Void Center', description: 'A liminal space between worlds, filled with legacy fragments and rescue signals.', resources: ['Dust', 'Shards', 'Cuboids', 'Epic Eggs'], risk_level: 0.9, in_phase1: false, imagePrefix: 'Void_Center', rewards: ['Dust', 'Shards', 'Cuboids', 'Epic Egg', 'Ascendant Egg'], unlock_criteria: { type: 'expeditions_completed', threshold: 500, description: 'Complete 500 expeditions', icon: '🌌' } },
];

export function ExploreView({ embedded = false }: { embedded?: boolean } = {}) {
  const [selectedBiome, setSelectedBiome] = useState<string | null>(null);
  const [duration, setDuration] = useState('2h');
  const [dispatchMsg, setDispatchMsg] = useState<string | null>(null);
  const [expeditions, setExpeditions] = useState<Expedition[]>([]);
  const [history, setHistory] = useState<Expedition[]>([]);
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [biomeProgress, setBiomeProgress] = useState<Record<string, BiomeProgress>>({});
  const [partyCounts, setPartyCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [selectedCompanions, setSelectedCompanions] = useState<string[]>([]);
  const [rewardPopup, setRewardPopup] = useState<{ show: boolean; rewards: Record<string, number>; biome: string } | null>(null);
  const { showTutorial, completeTutorial } = useTutorial('tutorial-explore');
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchExpeditions = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/active`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setExpeditions(Array.isArray(data) ? data : data.expeditions || []);
    } catch (err) {
      console.error('Failed to fetch expeditions:', err);
    }
  };

  const fetchHistory = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/history`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setHistory(data);
    } catch (err) {
      console.error('Failed to fetch history:', err);
    }
  };

  const fetchCompanions = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/companions`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setCompanions(data);
    } catch (err) {
      console.error('Failed to fetch companions:', err);
    }
  };

  const fetchBiomeProgress = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/biomes/progress`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (!mountedRef.current) return;
      setBiomeProgress(data.biomes || {});
      setPartyCounts(data.active_parties_by_biome || {});
    } catch (err) {
      console.error('Failed to fetch biome progress:', err);
    }
  };

  const refreshAll = async () => {
    await Promise.all([
      fetchExpeditions(),
      fetchHistory(),
      fetchCompanions(),
      fetchBiomeProgress(),
    ]);
  };

  useEffect(() => {
    refreshAll();
  }, [sessionToken]);

  const handleBiomeClick = (zoneId: string) => {
    setSelectedBiome(zoneId);
    setSelectedCompanions([]);
    setDispatchMsg(null);
  };

  const handleBack = () => {
    setSelectedBiome(null);
    setSelectedCompanions([]);
    setDispatchMsg(null);
  };

  const toggleCompanionSelection = (companion: Companion) => {
    if (partyBlockReason(companion)) return;
    if (selectedCompanions.includes(companion.uuid)) {
      setSelectedCompanions(selectedCompanions.filter(id => id !== companion.uuid));
    } else if (selectedCompanions.length < MAX_PARTY_SIZE) {
      setSelectedCompanions([...selectedCompanions, companion.uuid]);
    }
  };

  const activeCountFor = (zoneId: string) => {
    if (partyCounts[zoneId] != null) return partyCounts[zoneId];
    return expeditions.filter(e => e.biome_zone === zoneId).length;
  };

  const handleDispatch = async () => {
    if (!sessionToken || !selectedBiome || loading || selectedCompanions.length === 0) return;
    if (activeCountFor(selectedBiome) >= MAX_PARTIES_PER_MAP) {
      setDispatchMsg(`This map already has ${MAX_PARTIES_PER_MAP} / ${MAX_PARTIES_PER_MAP} expedition parties out.`);
      return;
    }
    setLoading(true);
    setDispatchMsg(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/dispatch`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ companion_uuids: selectedCompanions, biome_zone: selectedBiome, duration_hours: duration }),
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        setDispatchMsg('Expedition dispatched!');
        setSelectedCompanions([]);
        await refreshAll();
      } else {
        try {
          const err = await response.json();
          setDispatchMsg(err.detail || 'Dispatch failed');
        } catch {
          setDispatchMsg('Dispatch failed');
        }
      }
    } catch (err) {
      console.error('Dispatch error:', err);
      if (mountedRef.current) setDispatchMsg('Network error');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleCollect = async (expeditionUuid: string) => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/${expeditionUuid}/collect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        const data = await response.json() as CollectResponse;
        if (data.rewards) {
          setRewardPopup({ show: true, rewards: data.rewards, biome: data.biome_zone });
        } else {
          setDispatchMsg('Resources collected!');
        }
        await refreshAll();
      } else {
        try { const err = await response.json(); setDispatchMsg(err.detail || 'Collect failed'); } catch { setDispatchMsg('Collect failed'); }
      }
    } catch (err) {
      if (mountedRef.current) setDispatchMsg('Network error');
    }
  };

  const handleCancel = async (expeditionUuid: string) => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/${expeditionUuid}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        setDispatchMsg('Expedition cancelled — companions returned!');
        await refreshAll();
      } else {
        try { const err = await response.json(); setDispatchMsg(err.detail || 'Cancel failed'); } catch { setDispatchMsg('Cancel failed'); }
      }
    } catch (err) {
      if (mountedRef.current) setDispatchMsg('Network error');
    }
  };

  const getCountdown = (returnsAt: string) => {
    const diff = new Date(returnsAt).getTime() - now;
    if (diff <= 0) return 'Ready!';
    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${hours}h ${minutes}m ${seconds}s`;
  };

  const isReady = (returnsAt: string) => new Date(returnsAt).getTime() <= now;

  const selected = BIOMES.find(b => b.zone_id === selectedBiome);
  const adultCompanions = companions.filter(isAdultCompanion);
  const biomeExpeditions = expeditions.filter(e => e.biome_zone === selectedBiome);
  const selectedMapFull = selectedBiome ? activeCountFor(selectedBiome) >= MAX_PARTIES_PER_MAP : false;

  const formatRewards = (rewards: Record<string, number>) => {
    const ITEM_EMOJI: Record<string, string> = {
      meat: '🥩', jerky: '🥓', berries: '🍒', crops: '🥕',
      imprint_elixir: '🧪', imprint_boost: '🧪',
    };
    const EGG_IMAGES: Record<string, string> = {
      'Common Egg': '/assets/Hatch System/Egg_Common.png',
      'Uncommon Egg': '/assets/Hatch System/Egg_Uncommon.png',
      'Rare Egg': '/assets/Hatch System/Egg_Rare.png',
      'Epic Egg': '/assets/Hatch System/Egg_Epic.png',
      'Ascendant Egg': '/assets/Hatch System/Egg_Ascendant.png',
    };
    const parts: JSX.Element[] = [];
    if (rewards.dust) parts.push(<span key="dust"><img className="reward-icon" src="/assets/Currency & Resource/ELE_Dust_20.png" alt="" /> {rewards.dust} Dust</span>);
    if (rewards.shard) parts.push(<span key="shard"><img className="reward-icon" src="/assets/Currency & Resource/ELE_Shard_20.png" alt="" /> {rewards.shard} Shards</span>);
    if (rewards.cuboid) parts.push(<span key="cuboid"><img className="reward-icon" src="/assets/Currency & Resource/ELE_Cuboid_20.png" alt="" /> {rewards.cuboid} Cuboids</span>);
    if (rewards.meat) parts.push(<span key="meat">{ITEM_EMOJI.meat} {rewards.meat} Meat</span>);
    if (rewards.jerky) parts.push(<span key="jerky">{ITEM_EMOJI.jerky} {rewards.jerky} Jerky</span>);
    if (rewards.berries) parts.push(<span key="berries">{ITEM_EMOJI.berries} {rewards.berries} Berries</span>);
    if (rewards.crops) parts.push(<span key="crops">{ITEM_EMOJI.crops} {rewards.crops} Crops</span>);
    if (rewards.imprint_elixir) parts.push(<span key="imprint_elixir">{ITEM_EMOJI.imprint_elixir} {rewards.imprint_elixir} Imprint Elixir</span>);
    if (rewards.imprint_boost) parts.push(<span key="imprint_boost">{ITEM_EMOJI.imprint_boost} {rewards.imprint_boost} Imprint Elixir</span>);
    if (rewards.common_egg) parts.push(<span key="common_egg"><img className="reward-icon" src={EGG_IMAGES['Common Egg']} alt="" /> {rewards.common_egg} Common Egg{rewards.common_egg > 1 ? 's' : ''}</span>);
    if (rewards.uncommon_egg) parts.push(<span key="uncommon_egg"><img className="reward-icon" src={EGG_IMAGES['Uncommon Egg']} alt="" /> {rewards.uncommon_egg} Uncommon Egg{rewards.uncommon_egg > 1 ? 's' : ''}</span>);
    if (rewards.rare_egg) parts.push(<span key="rare_egg"><img className="reward-icon" src={EGG_IMAGES['Rare Egg']} alt="" /> {rewards.rare_egg} Rare Egg{rewards.rare_egg > 1 ? 's' : ''}</span>);
    if (rewards.epic_egg) parts.push(<span key="epic_egg"><img className="reward-icon" src={EGG_IMAGES['Epic Egg']} alt="" /> {rewards.epic_egg} Epic Egg{rewards.epic_egg > 1 ? 's' : ''}</span>);
    if (rewards.ascendant_egg) parts.push(<span key="ascendant_egg"><img className="reward-icon" src={EGG_IMAGES['Ascendant Egg']} alt="" /> {rewards.ascendant_egg} Ascendant Egg{rewards.ascendant_egg > 1 ? 's' : ''}</span>);
    return parts;
  };

  const historyRewardSummary = (result?: ExpeditionResult) => {
    if (result?.rewards) return formatRewards(result.rewards);
    const bits: string[] = [];
    if (result?.total_dust_gained) bits.push(`+${result.total_dust_gained} Dust`);
    if (result?.total_shards_gained) bits.push(`+${result.total_shards_gained} Shards`);
    if (result?.total_cuboids_gained) bits.push(`+${result.total_cuboids_gained} Cuboids`);
    if (result?.eggs_gained) bits.push(`+${result.eggs_gained} Egg${result.eggs_gained === 1 ? '' : 's'}`);
    return bits.length > 0 ? bits.join(' · ') : 'No rewards recorded';
  };

  const getRewardIcon = (reward: string): string | null => {
    if (reward.startsWith('Dust')) return '/assets/Currency & Resource/ELE_Dust_20.png';
    if (reward.startsWith('Shards')) return '/assets/Currency & Resource/ELE_Shard_20.png';
    if (reward.startsWith('Cuboids')) return '/assets/Currency & Resource/ELE_Cuboid_20.png';
    if (reward.startsWith('Common Egg')) return '/assets/Hatch System/Egg_Common.png';
    if (reward.startsWith('Uncommon Egg')) return '/assets/Hatch System/Egg_Uncommon.png';
    if (reward.startsWith('Rare Egg')) return '/assets/Hatch System/Egg_Rare.png';
    if (reward.startsWith('Epic Egg')) return '/assets/Hatch System/Egg_Epic.png';
    if (reward.startsWith('Ascendant Egg')) return '/assets/Hatch System/Egg_Ascendant.png';
    return null;
  };

  const getRewardEmoji = (reward: string): string | null => {
    if (reward.startsWith('Meat')) return '🥩';
    if (reward.startsWith('Berries')) return '🍒';
    if (reward.startsWith('Jerky')) return '🥓';
    if (reward.startsWith('Crops')) return '🥕';
    if (reward.startsWith('Imprint Boost')) return '💫';
    return null;
  };

  const getBiomeName = (zoneId: string) => {
    const biome = BIOMES.find(b => b.zone_id === zoneId);
    return biome ? biome.name : zoneId;
  };

  const viewClass = `explore-view${embedded ? ' is-embedded' : ''}`;
  const selectedUnlocked = Boolean(selected && (selected.in_phase1 || (biomeProgress[selected.zone_id]?.unlocked ?? false)));
  const biomeHistory = selectedBiome ? history.filter(e => e.biome_zone === selectedBiome) : [];
  const mapCount = selected ? activeCountFor(selected.zone_id) : 0;

  return (
    <div className={viewClass}>
      {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-explore" onComplete={completeTutorial} />}
      {rewardPopup?.show && (
        <div className="reward-popup-overlay" onClick={() => setRewardPopup(null)}>
          <div className="reward-popup" onClick={e => e.stopPropagation()}>
            <h3>🎉 Expedition Complete!</h3>
            <p className="reward-biome">{getBiomeName(rewardPopup.biome)}</p>
            <div className="reward-list">
              {formatRewards(rewardPopup.rewards)}
            </div>
            <button className="btn-primary" onClick={() => setRewardPopup(null)}>Collect</button>
          </div>
        </div>
      )}
      <h1>{embedded ? 'Expeditions' : 'Explore'}</h1>
      <p className="expeditions-lead">Adult parties only · max {MAX_PARTY_SIZE} companions · {MAX_PARTIES_PER_MAP} parties per map</p>
      {dispatchMsg && <div className="game-message">{dispatchMsg}</div>}

      {selected && (
        <div className="dispatch-panel" data-dispatch-panel="">
          <div className="dispatch-panel-top">
            <div>
              <h3>Dispatch Expedition</h3>
              <p className="dispatch-biome-summary">
                <UiIcon
                  className="expedition-status-badge"
                  src={getExpeditionBadgeIcon(selectedUnlocked)}
                  alt={selectedUnlocked ? 'Unlocked' : 'Locked'}
                  size={24}
                />
                <strong>{selected.name}</strong>
                {' · '}
                {mapCount} / {MAX_PARTIES_PER_MAP} parties
              </p>
              <p className="dispatch-biome-desc">{selected.description}</p>
            </div>
            <button type="button" className="btn-secondary dispatch-close-btn" onClick={handleBack}>
              Close
            </button>
          </div>
          <div className="biome-rewards">
            <h4>Possible Rewards</h4>
            <div className="rewards-list">
              {selected.rewards.map((reward, i) => {
                const icon = getRewardIcon(reward);
                const emoji = getRewardEmoji(reward);
                return (
                  <span key={i} className="reward-tag">
                    {icon && <img className="reward-icon" src={icon} alt="" />}
                    {emoji && <span className="reward-emoji">{emoji}</span>}
                    {reward}
                  </span>
                );
              })}
            </div>
          </div>
          {selectedUnlocked ? (
            <>
              <p className="dispatch-party-limit">
                Active parties on this map: {mapCount} / {MAX_PARTIES_PER_MAP}
              </p>
              {selectedMapFull && (
                <p className="dispatch-map-full">This map is at the 2-party limit until a party is collected.</p>
              )}
              <div className="duration-select">
                {['2h', '6h', '12h', '24h'].map(d => (
                  <button key={d} className={`duration-btn ${duration === d ? 'active' : ''}`} onClick={() => setDuration(d)}>
                    {d === '2h' ? '2 hours' : d === '6h' ? '6 hours' : d === '12h' ? '12 hours' : '24 hours'}
                  </button>
                ))}
              </div>

              <h4>Select Adult Companions (max {MAX_PARTY_SIZE})</h4>
              <div className="companion-selection expedition-party-picker">
                {adultCompanions.length === 0 ? (
                  <p className="no-companions">No Adult companions available. Raise a companion to adulthood in Camp first.</p>
                ) : (
                  adultCompanions.map((companion, index) => {
                    const reason = partyBlockReason(companion);
                    const selectedCard = selectedCompanions.includes(companion.uuid);
                    return (
                      <button
                        type="button"
                        key={companion.uuid}
                        className={`expedition-party-card ${selectedCard ? 'selected' : ''} ${reason ? 'blocked' : ''}`}
                        onClick={() => toggleCompanionSelection(companion)}
                        disabled={Boolean(reason) || selectedMapFull}
                        aria-pressed={selectedCard}
                      >
                        <CompanionCollectibleCard
                          companion={companion}
                          rosterIndex={index}
                          selected={selectedCard}
                          layout="compact"
                          showcase
                          careDisabled
                        />
                        {reason && <span className="expedition-party-reason">{reason}</span>}
                      </button>
                    );
                  })
                )}
              </div>

              <button
                className="btn-primary dispatch-btn"
                onClick={handleDispatch}
                disabled={loading || selectedCompanions.length === 0 || selectedMapFull}
              >
                {loading ? 'Dispatching...' : selectedMapFull ? 'Map at 2 / 2 parties' : `Dispatch ${selectedCompanions.length} Companion${selectedCompanions.length !== 1 ? 's' : ''}`}
              </button>
            </>
          ) : (
            <div className="locked-panel">
              <h3 className="locked-panel-title">
                <UiIcon
                  className="expedition-status-badge"
                  src={getExpeditionBadgeIcon('locked')}
                  alt=""
                  size={28}
                />
                Locked
              </h3>
              {selected.unlock_criteria && (
                <div className="unlock-requirements">
                  <span className="unlock-icon">{selected.unlock_criteria.icon}</span>
                  <span className="unlock-desc">{selected.unlock_criteria.description}</span>
                  {biomeProgress[selected.zone_id] && (
                    <div className="unlock-progress-large">
                      <div className="meter">
                        <div className="meter-fill" style={{ width: `${biomeProgress[selected.zone_id].progress_percent}%` }} />
                      </div>
                      <span className="progress-text">
                        {biomeProgress[selected.zone_id].current} / {biomeProgress[selected.zone_id].threshold}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {biomeExpeditions.length > 0 && (
            <div className="expeditions-panel">
              <h3>Active Expeditions</h3>
              {biomeExpeditions.map(exp => {
                const expCompanions = companions.filter(c => exp.companion_uuids.includes(c.uuid));
                return (
                  <div key={exp.uuid} className="expedition-card">
                    <div className="expedition-companions">
                      {expCompanions.map(companion => (
                        <div key={companion.uuid} className="expedition-companion">
                          <img
                            src={companionImage(companion.species)}
                            alt={companion.species}
                            className="expedition-companion-image"
                          />
                          <span className="expedition-companion-name">{companion.name || companion.species}</span>
                        </div>
                      ))}
                    </div>
                    <div className="expedition-countdown">
                      {isReady(exp.returns_at) ? (
                        <span className="ready-text">Ready to collect!</span>
                      ) : (
                        <span className="countdown-timer">{getCountdown(exp.returns_at)}</span>
                      )}
                    </div>
                    <div className="expedition-actions">
                      {isReady(exp.returns_at) ? (
                        <button className="btn-primary collect-btn" onClick={() => handleCollect(exp.uuid)}>Collect</button>
                      ) : (
                        <button className="btn-secondary cancel-btn" onClick={() => handleCancel(exp.uuid)}>Cancel</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {biomeHistory.length > 0 && (
            <div className="history-panel">
              <h3>Expedition History</h3>
              {biomeHistory.slice(0, 5).map(exp => (
                <div key={exp.uuid} className="history-row">
                  <span>{getBiomeName(exp.biome_zone)}</span>
                  <span>{exp.result?.companion_results?.length || exp.companion_uuids.length} companions</span>
                  <span>{historyRewardSummary(exp.result)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="biome-grid">
        {BIOMES.map(biome => {
          const activeCount = activeCountFor(biome.zone_id);
          const progress = biomeProgress[biome.zone_id];
          const isUnlocked = biome.in_phase1 || (progress?.unlocked ?? false);
          const mapFull = activeCount >= MAX_PARTIES_PER_MAP;
          return (
            <div
              key={biome.zone_id}
              className={`biome-card ${!isUnlocked ? 'locked' : ''} ${selectedBiome === biome.zone_id ? 'selected' : ''} ${mapFull ? 'parties-full' : ''}`}
              onClick={() => handleBiomeClick(biome.zone_id)}
            >
              <div className="biome-image-container">
                <img
                  src={`/assets/Explore & Biomes/${biome.imagePrefix}_Square.avif`}
                  alt={biome.name}
                  className="biome-card-image"
                  loading="lazy"
                  decoding="async"
                />
                <div className="active-expeditions-badge">{activeCount} / {MAX_PARTIES_PER_MAP}</div>
                {isUnlocked && (
                  <UiIcon
                    className="expedition-status-badge biome-unlock-badge"
                    src={getExpeditionBadgeIcon('unlocked')}
                    alt="Unlocked"
                    size={28}
                  />
                )}
              </div>
              <div className="biome-info">
                <h3>{biome.name}</h3>
                <p>{biome.description}</p>
                <div className="biome-resources">{biome.resources.map(r => <span key={r} className="resource-tag">{r}</span>)}</div>
                <div className="risk-meter"><span>Risk:</span><div className="meter small"><div className="meter-fill risk" style={{ width: `${biome.risk_level * 100}%` }} /></div></div>
                {mapFull && isUnlocked && <p className="biome-map-full">2 / 2 parties out</p>}
              </div>
              {!isUnlocked && (
                <div className="lock-overlay">
                  <div className="lock-icon">
                    <UiIcon
                      className="expedition-status-badge"
                      src={getExpeditionBadgeIcon('locked')}
                      alt="Locked"
                      size={28}
                    />
                  </div>
                  {biome.unlock_criteria && (
                    <div className="unlock-tooltip">
                      <span className="unlock-icon">{biome.unlock_criteria.icon}</span>
                      <span className="unlock-text">{biome.unlock_criteria.description}</span>
                      {progress && (
                        <div className="unlock-progress">
                          <div className="meter small">
                            <div className="meter-fill" style={{ width: `${progress.progress_percent}%` }} />
                          </div>
                          <span className="progress-text">{progress.current} / {progress.threshold}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ExploreView;
