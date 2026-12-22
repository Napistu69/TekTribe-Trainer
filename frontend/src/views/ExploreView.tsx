import { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import { TutorialOverlay, useTutorial } from '../components/shared/TutorialOverlay';

const TUTORIAL_STEPS = [
  { title: 'Exploration', text: 'Dispatch your companions on expeditions to explore biomes and gather resources.' },
  { title: 'Biomes', text: 'Each biome has different resources and risk levels. Start with Verdant Hollow for safer expeditions.' },
  { title: 'Countdown & Collect', text: 'Expeditions take time. When they return, click Collect to gather your rewards.' },
];

interface Expedition {
  uuid: string;
  companion_uuids: string[];
  biome_zone: string;
  dispatched_at: string;
  returns_at: string;
  status: string;
  risk_level: number;
  result?: {
    companion_results: Array<{
      companion_uuid: string;
      species: string;
      success: boolean;
      dust_gained: number;
      companion_injured: boolean;
      imprint_change: number;
    }>;
    total_dust_gained: number;
    rewards?: Record<string, number>;
    total_shards_gained?: number;
    total_cuboids_gained?: number;
    eggs_gained?: number;
  };
}

interface Companion {
  uuid: string;
  species: string;
  name: string;
  current_state: string;
  life_stage: string;
  imprint_level: number;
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
  { zone_id: 'emberfall', name: 'Emberfall', description: 'Volcanic terrain with rare minerals and extreme hazards.', resources: ['Dust', 'Shards', 'Cuboids', 'Sponge', 'Rare Eggs'], risk_level: 0.7, in_phase1: false, imagePrefix: 'Emberfall', rewards: ['Dust', 'Shards', 'Cuboids', 'Sponge', 'Rare Egg', 'Epic Egg'], unlock_criteria: { type: 'shards_spent', threshold: 1000, description: 'Spend 1,000 Shards total', icon: '💎' } },
  { zone_id: 'tek_ruins', name: 'Tek Ruins', description: 'Ancient ruins filled with Oracle fragments and technological remnants.', resources: ['Dust', 'Shards', 'Cuboids', 'Imprint Boost', 'Epic Eggs'], risk_level: 0.8, in_phase1: false, imagePrefix: 'Tek_Ruins', rewards: ['Dust', 'Shards', 'Cuboids', 'Imprint Boost', 'Epic Egg', 'Ascendant Egg'], unlock_criteria: { type: 'expeditions_completed', threshold: 250, description: 'Complete 250 expeditions', icon: '🗺️' } },
  { zone_id: 'void_center', name: 'Void Center', description: 'A liminal space between worlds, filled with legacy fragments and rescue signals.', resources: ['Dust', 'Shards', 'Cuboids', 'Care Kit', 'Epic Eggs'], risk_level: 0.9, in_phase1: false, imagePrefix: 'Void_Center', rewards: ['Dust', 'Shards', 'Cuboids', 'Care Kit', 'Epic Egg', 'Ascendant Egg'], unlock_criteria: { type: 'expeditions_completed', threshold: 500, description: 'Complete 500 expeditions', icon: '🌌' } },
];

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

export function ExploreView() {
  const [selectedBiome, setSelectedBiome] = useState<string | null>(null);
  const [view, setView] = useState<'grid' | 'detail'>('grid');
  const [duration, setDuration] = useState('2h');
  const [dispatchMsg, setDispatchMsg] = useState<string | null>(null);
  const [expeditions, setExpeditions] = useState<Expedition[]>([]);
  const [history, setHistory] = useState<Expedition[]>([]);
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [biomeProgress, setBiomeProgress] = useState<Record<string, BiomeProgress>>({});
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
      if (mountedRef.current) setExpeditions(data);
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
      if (mountedRef.current) setBiomeProgress(data.biomes || {});
    } catch (err) {
      console.error('Failed to fetch biome progress:', err);
    }
  };

  useEffect(() => {
    fetchExpeditions();
    fetchHistory();
    fetchCompanions();
    fetchBiomeProgress();
  }, [sessionToken]);

  const handleBiomeClick = (zoneId: string) => {
    setSelectedBiome(zoneId);
    setView('detail');
    setSelectedCompanions([]);
    setDispatchMsg(null);
  };

  const handleBack = () => {
    setView('grid');
    setSelectedBiome(null);
    setSelectedCompanions([]);
    setDispatchMsg(null);
  };

  const toggleCompanionSelection = (uuid: string) => {
    if (selectedCompanions.includes(uuid)) {
      setSelectedCompanions(selectedCompanions.filter(id => id !== uuid));
    } else if (selectedCompanions.length < 3) {
      setSelectedCompanions([...selectedCompanions, uuid]);
    }
  };

  const handleDispatch = async () => {
    if (!sessionToken || !selectedBiome || loading || selectedCompanions.length === 0) return;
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
        await fetchExpeditions();
        await fetchCompanions();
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
        const data = await response.json();
        if (data.rewards) {
          setRewardPopup({ show: true, rewards: data.rewards, biome: data.biome_zone });
        } else {
          setDispatchMsg('Resources collected!');
        }
        await fetchExpeditions();
        await fetchHistory();
        await fetchCompanions();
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
        await fetchExpeditions();
        await fetchCompanions();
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
  const availableCompanions = companions.filter(c => c.current_state !== 'on_expedition');
  
  // Get dispatched companions for the selected biome
  const biomeExpeditions = expeditions.filter(e => e.biome_zone === selectedBiome);
  const dispatchedCompanionUuids = biomeExpeditions.flatMap(e => e.companion_uuids);
  const dispatchedCompanions = companions.filter(c => dispatchedCompanionUuids.includes(c.uuid));

  const formatRewards = (rewards: Record<string, number>) => {
    const ITEM_EMOJI: Record<string, string> = {
      meat: '🥩', jerky: '🥓', berries: '🍒', crops: '🥕',
      sponge: '🧽', imprint_elixir: '🧪', imprint_boost: '🧪', care_kit: '🧰',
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
    if (rewards.sponge) parts.push(<span key="sponge">{ITEM_EMOJI.sponge} {rewards.sponge} Sponge</span>);
    if (rewards.imprint_elixir) parts.push(<span key="imprint_elixir">{ITEM_EMOJI.imprint_elixir} {rewards.imprint_elixir} Imprint Elixir</span>);
    if (rewards.imprint_boost) parts.push(<span key="imprint_boost">{ITEM_EMOJI.imprint_boost} {rewards.imprint_boost} Imprint Elixir</span>);
    if (rewards.care_kit) parts.push(<span key="care_kit">{ITEM_EMOJI.care_kit} {rewards.care_kit} Care Kit</span>);
    if (rewards.common_egg) parts.push(<span key="common_egg"><img className="reward-icon" src={EGG_IMAGES['Common Egg']} alt="" /> {rewards.common_egg} Common Egg{rewards.common_egg > 1 ? 's' : ''}</span>);
    if (rewards.uncommon_egg) parts.push(<span key="uncommon_egg"><img className="reward-icon" src={EGG_IMAGES['Uncommon Egg']} alt="" /> {rewards.uncommon_egg} Uncommon Egg{rewards.uncommon_egg > 1 ? 's' : ''}</span>);
    if (rewards.rare_egg) parts.push(<span key="rare_egg"><img className="reward-icon" src={EGG_IMAGES['Rare Egg']} alt="" /> {rewards.rare_egg} Rare Egg{rewards.rare_egg > 1 ? 's' : ''}</span>);
    if (rewards.epic_egg) parts.push(<span key="epic_egg"><img className="reward-icon" src={EGG_IMAGES['Epic Egg']} alt="" /> {rewards.epic_egg} Epic Egg{rewards.epic_egg > 1 ? 's' : ''}</span>);
    if (rewards.ascendant_egg) parts.push(<span key="ascendant_egg"><img className="reward-icon" src={EGG_IMAGES['Ascendant Egg']} alt="" /> {rewards.ascendant_egg} Ascendant Egg{rewards.ascendant_egg > 1 ? 's' : ''}</span>);
    return parts;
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
    if (reward.startsWith('Sponge')) return '🧽';
    if (reward.startsWith('Imprint Boost')) return '💫';
    if (reward.startsWith('Care Kit')) return '🧰';
    return null;
  };

  const getBiomeName = (zoneId: string) => {
    const biome = BIOMES.find(b => b.zone_id === zoneId);
    return biome ? biome.name : zoneId;
  };

  if (view === 'detail' && selected) {
    const biomeHistory = history.filter(e => e.biome_zone === selectedBiome);

    return (
      <div className="biome-detail-view">
        {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-explore" onComplete={completeTutorial} />}
        
        {/* Reward Popup */}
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
        
        <div className="biome-detail-hero">
          <img
            src={`/assets/Explore & Biomes/${selected.imagePrefix}_Landscape.avif`}
            alt={selected.name}
            className="biome-detail-background"
            loading="eager"
            decoding="async"
          />
          {/* Show dispatched companions on the biome */}
          {dispatchedCompanions.map((companion, index) => (
            <div key={companion.uuid} className="dispatched-companion" style={{ left: `${20 + index * 25}%` }}>
              <img 
                src={COMPANION_IMAGES[companion.species] || COMPANION_IMAGES.raptor} 
                alt={companion.species} 
                className="dispatched-companion-image"
              />
              <span className="dispatched-companion-name">{companion.name || companion.species}</span>
            </div>
          ))}
          <button className="back-btn" onClick={handleBack}>← Back</button>
          <div className="biome-detail-title">
            <h1>{selected.name}</h1>
            <p>{selected.description}</p>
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
          </div>
        </div>

        {dispatchMsg && <div className="game-message">{dispatchMsg}</div>}

        <div className="biome-detail-content">
          {selected.in_phase1 || (biomeProgress[selected.zone_id]?.unlocked ?? false) ? (
            <div className="dispatch-panel">
              <h3>Dispatch Expedition</h3>
              <div className="duration-select">
                {['2h', '6h', '12h', '24h'].map(d => (
                  <button key={d} className={`duration-btn ${duration === d ? 'active' : ''}`} onClick={() => setDuration(d)}>
                    {d === '2h' ? '2 hours' : d === '6h' ? '6 hours' : d === '12h' ? '12 hours' : '24 hours'}
                  </button>
                ))}
              </div>
              
              <h4>Select Companions (max 3)</h4>
              <div className="companion-selection">
                {availableCompanions.length === 0 ? (
                  <p className="no-companions">No companions available (all on expedition or too injured)</p>
                ) : (
                  availableCompanions.map(companion => (
                    <div 
                      key={companion.uuid} 
                      className={`companion-option ${selectedCompanions.includes(companion.uuid) ? 'selected' : ''}`}
                      onClick={() => toggleCompanionSelection(companion.uuid)}
                    >
                      <img 
                        src={COMPANION_IMAGES[companion.species] || COMPANION_IMAGES.raptor} 
                        alt={companion.species} 
                        className="companion-option-image"
                      />
                      <span className="companion-option-name">{companion.name || companion.species}</span>
                      <span className="companion-option-stage">{companion.life_stage}</span>
                    </div>
                  ))
                )}
              </div>
              
              <button 
                className="btn-primary dispatch-btn" 
                onClick={handleDispatch} 
                disabled={loading || selectedCompanions.length === 0}
              >
                {loading ? 'Dispatching...' : `Dispatch ${selectedCompanions.length} Companion${selectedCompanions.length !== 1 ? 's' : ''}`}
              </button>
            </div>
          ) : (
            <div className="locked-panel">
              <h3>🔒 Locked</h3>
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

          {/* Active Expeditions for this biome */}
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
                            src={COMPANION_IMAGES[companion.species] || COMPANION_IMAGES.raptor} 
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
                  <span>{exp.result?.companion_results?.length || 0} companions</span>
                  <span>{exp.result?.rewards ? formatRewards(exp.result.rewards) : `+${exp.result?.total_dust_gained || 0} dust`}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="explore-view">
      {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-explore" onComplete={completeTutorial} />}
      <h1>Explore</h1>
      <div className="biome-grid">
        {BIOMES.map(biome => {
          // Count active expeditions for this biome
          const activeCount = expeditions.filter(e => e.biome_zone === biome.zone_id).length;
          const progress = biomeProgress[biome.zone_id];
          const isUnlocked = biome.in_phase1 || (progress?.unlocked ?? false);
          return (
            <div
              key={biome.zone_id}
              className={`biome-card ${!isUnlocked ? 'locked' : ''} ${selectedBiome === biome.zone_id ? 'selected' : ''}`}
              onClick={() => isUnlocked && handleBiomeClick(biome.zone_id)}
            >
              <div className="biome-image-container">
                <img
                  src={`/assets/Explore & Biomes/${biome.imagePrefix}_Square.avif`}
                  alt={biome.name}
                  className="biome-card-image"
                  loading="lazy"
                  decoding="async"
                />
                {activeCount > 0 && <div className="active-expeditions-badge">{activeCount}</div>}
              </div>
              <div className="biome-info">
                <h3>{biome.name}</h3>
                <p>{biome.description}</p>
                <div className="biome-resources">{biome.resources.map(r => <span key={r} className="resource-tag">{r}</span>)}</div>
                <div className="risk-meter"><span>Risk:</span><div className="meter small"><div className="meter-fill risk" style={{ width: `${biome.risk_level * 100}%` }} /></div></div>
              </div>
              {!isUnlocked && (
                <div className="lock-overlay">
                  <div className="lock-icon">🔒</div>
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
