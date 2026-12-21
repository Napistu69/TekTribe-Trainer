import { useCallback, useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import {
  MiningGameCanvas,
  type MiningResult,
} from '../components/mining/MiningGameCanvas';

const IMPRINT_THRESHOLD = 25;

interface MinerBonus {
  summary: string;
  dust_bonus_percent: number;
  extra_stone_chip: number;
  stonecrest_crystal_chance_bonus_pp: number;
}

interface Miner {
  uuid: string;
  name: string | null;
  species: string;
  imprint_level: number;
  bonus: MinerBonus | null;
}

interface MiningUnlock {
  type: string;
  threshold: number;
  best_imprint: number;
  companion_uuid: string | null;
  companion_name: string | null;
}

interface MiningStatus {
  unlocked: boolean;
  unlock: MiningUnlock;
  cooldown_remaining: number;
  miners: Miner[];
  materials: Array<{ item_id: string; name: string; icon?: string; rarity: string }>;
}

function formatCooldown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remain = safe % 60;
  if (hours > 0) return `${hours}h ${minutes}m ${remain}s`;
  if (minutes > 0) return `${minutes}m ${remain}s`;
  return `${remain}s`;
}

function formatTier(tier: string): string {
  return tier
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function minerLabel(miner: Miner): string {
  return miner.name?.trim() || miner.species;
}

export function MiningView() {
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const [status, setStatus] = useState<MiningStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<MiningResult | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);

  const refreshStatus = useCallback(async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/mining/status`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) {
        setLoadError('Could not load the Mining Pit.');
        return;
      }
      const data = (await response.json()) as MiningStatus;
      setStatus(data);
      setLoadError(null);
      setCooldownRemaining(data.cooldown_remaining || 0);
      setSelectedUuid((current) => {
        if (current && data.miners.some((miner) => miner.uuid === current)) {
          return current;
        }
        const ankylo = data.miners.find((miner) => miner.species.toLowerCase() === 'ankylo');
        return ankylo?.uuid || data.miners[0]?.uuid || null;
      });
    } catch {
      setLoadError('Could not load the Mining Pit.');
    }
  }, [sessionToken]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCooldownRemaining((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const selectedMiner = status?.miners.find((miner) => miner.uuid === selectedUuid) ?? null;
  const unlocked = Boolean(status?.unlocked);
  const onCooldown = cooldownRemaining > 0;

  const returnToPit = () => {
    setPlaying(false);
    setSubmitting(false);
    setResult(null);
    void refreshStatus();
  };

  const handleGameComplete = (miningResult: MiningResult) => {
    setPlaying(false);
    setSubmitting(false);
    setResult(miningResult);
    setCooldownRemaining(7200);
    setBalance({
      dust: miningResult.dust_balance,
      shard: useEconomyStore.getState().shard,
      cuboid: useEconomyStore.getState().cuboid,
      ele: useEconomyStore.getState().ele,
    });
    void refreshStatus();
  };

  const startRun = () => {
    if (!unlocked || !selectedMiner || onCooldown || playing) return;
    setResult(null);
    setPlaying(true);
    setSubmitting(false);
  };

  return (
    <div className="mining-view">
      <h1>Mining Pit</h1>
      <p className="mining-kicker">Seismic Strike</p>
      {loadError && <div className="game-message">{loadError}</div>}

      {result && (
        <div className="training-rewards-panel mining-rewards-panel" role="status">
          <h2>Vein Cleared</h2>
          <p className="training-rewards-kicker">Rewards</p>
          <p className="training-rewards-game">Seismic Strike</p>
          <p className="training-rewards-score">Score: {result.score} / 100</p>
          <p className="mining-tier">Tier: {formatTier(result.tier)}</p>
          <ul className="training-rewards-list">
            <li>
              <span>+{result.dust_gained}</span> Dust
            </li>
            {result.materials.map((material) => (
              <li key={material.item_id}>
                <span>+{material.quantity}</span> {material.name}
                <em className="mining-rarity"> {material.rarity}</em>
              </li>
            ))}
            <li>
              <span>{result.dust_balance.toLocaleString()}</span> Dust balance
            </li>
          </ul>
          {result.companion_bonus.applied && (
            <p className="miner-bonus">Ankylo miner bonus applied</p>
          )}
          <button className="btn-primary" type="button" onClick={returnToPit}>
            Collect & Return
          </button>
        </div>
      )}

      {!result && status && !status.unlocked && (
        <div className="mining-locked" role="status">
          <p className="mining-lock-title">Reach 25 imprint with any companion</p>
          <p className="mining-progress">
            Best: {status.unlock.best_imprint}/{status.unlock.threshold || IMPRINT_THRESHOLD}
          </p>
          {status.unlock.companion_name && (
            <p className="mining-best-name">Closest: {status.unlock.companion_name}</p>
          )}
        </div>
      )}

      {!result && unlocked && !playing && (
        <>
          <div className="miner-list" role="listbox" aria-label="Choose a miner">
            {status?.miners.map((miner) => {
              const isAnkylo = miner.species.toLowerCase() === 'ankylo';
              const selected = miner.uuid === selectedUuid;
              return (
                <button
                  key={miner.uuid}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`miner-card ${selected ? 'selected' : ''} ${isAnkylo ? 'ankylo' : ''}`}
                  onClick={() => setSelectedUuid(miner.uuid)}
                >
                  <span className="miner-name">{minerLabel(miner)}</span>
                  <span className="miner-species">{miner.species}</span>
                  <span className="miner-imprint">Imprint {miner.imprint_level}</span>
                  {miner.bonus && (
                    <span className="miner-bonus">{miner.bonus.summary}</span>
                  )}
                </button>
              );
            })}
          </div>
          <p className={`mining-cooldown ${onCooldown ? 'active' : ''}`}>
            {onCooldown ? `Cooldown ${formatCooldown(cooldownRemaining)}` : 'Ready to mine'}
          </p>
          <button
            className="btn-primary mining-start"
            type="button"
            onClick={startRun}
            disabled={!selectedMiner || onCooldown || playing}
          >
            {onCooldown ? `On Cooldown (${formatCooldown(cooldownRemaining)})` : 'Start Seismic Strike'}
          </button>
        </>
      )}

      {!result && playing && selectedMiner && (
        <div className="mining-play">
          <MiningGameCanvas
            companionUuid={selectedMiner.uuid}
            onGameComplete={handleGameComplete}
            onGameError={() => undefined}
            onCancel={returnToPit}
            onSubmittingChange={setSubmitting}
          />
          {!submitting && (
            <button className="btn-secondary" type="button" onClick={returnToPit}>
              Cancel
            </button>
          )}
        </div>
      )}
    </div>
  );
}
