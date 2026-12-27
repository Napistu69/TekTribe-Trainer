import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import { AssetIcon } from '../components/shared/AssetIcon';

interface Station {
  id: string;
  name: string;
  description: string;
  image: string;
  route: string;
  locked: boolean;
  unlockHint?: string;
  progressLabel?: string;
}

interface WorldHubState {
  unlocked?: boolean;
  unlock?: { best_imprint?: number; threshold?: number };
  tool_tier?: string;
  active_companion?: { name?: string | null; species?: string | null } | null;
  active_field_companion?: string | null;
}

const STATIONS: Station[] = [
  {
    id: 'stonecrest_edge',
    name: 'Stonecrest Edge',
    description: 'Walk, scan, and harvest the ridge',
    image: '/assets/Explore & Biomes/Stonecrest_Square.avif',
    route: '/world',
    locked: true,
    unlockHint: 'Reach 25 imprint with any companion',
  },
  {
    id: 'forge',
    name: 'Forge',
    description: 'Craft tools and companion gear',
    image: '/assets/Habitat & Camp/forge.png',
    route: '/economy?tab=forge',
    locked: false,
  },
  {
    id: 'hatchery',
    name: 'Hatchery',
    description: 'Incubate eggs and hatch new companions',
    image: '/assets/Habitat & Camp/hatchery.png',
    route: '/hatchery',
    locked: false,
  },
  {
    id: 'camp',
    name: 'Camp',
    description: 'Care for companions and train at the grounds',
    image: '/assets/Habitat & Camp/camp_bg.jpg',
    route: '/camp',
    locked: false,
  },
  {
    id: 'overseer_shrine',
    name: 'Overseer Shrine',
    description: 'Commune with the Oracle',
    image: '/assets/Habitat & Camp/overseer_shrine.png',
    route: '/overseer',
    locked: false,
  },
];

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function companionLabel(state: WorldHubState | null, loading: boolean, signedIn: boolean): string {
  if (!signedIn) return 'Sign in to see your companion';
  if (loading) return 'Checking field companion…';
  const named = state?.active_companion;
  if (named?.name) {
    return named.species ? `${named.name} · ${titleCase(named.species)}` : named.name;
  }
  if (named?.species) return titleCase(named.species);
  if (state?.active_field_companion) return titleCase(state.active_field_companion);
  return 'No field companion assigned';
}

function pickaxeLabel(state: WorldHubState | null, loading: boolean, signedIn: boolean): string {
  if (!signedIn) return 'Pickaxe unavailable';
  if (loading) return 'Checking pickaxe…';
  const tier = state?.tool_tier;
  return tier ? `${titleCase(tier)} pickaxe` : 'Stone pickaxe';
}

function balanceLabel(
  dust: number,
  shard: number,
  cuboid: number,
  loading: boolean,
  signedIn: boolean,
  loaded: boolean,
): string {
  if (!signedIn) return 'Dust — | Shards — | Tek —';
  if (loading && !loaded) return 'Dust … | Shards … | Tek …';
  return `Dust ${dust.toLocaleString()} | Shards ${shard.toLocaleString()} | Tek ${cuboid.toLocaleString()}`;
}

export function MapView() {
  const navigate = useNavigate();
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const dust = useEconomyStore((s) => s.dust);
  const shard = useEconomyStore((s) => s.shard);
  const cuboid = useEconomyStore((s) => s.cuboid);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const [hoveredStation, setHoveredStation] = useState<string | null>(null);
  const [stations, setStations] = useState<Station[]>(STATIONS);
  const [worldState, setWorldState] = useState<WorldHubState | null>(null);
  const [worldLoading, setWorldLoading] = useState(Boolean(sessionToken));
  const [balanceLoading, setBalanceLoading] = useState(Boolean(sessionToken));
  const [balanceLoaded, setBalanceLoaded] = useState(false);

  useEffect(() => {
    if (!sessionToken) {
      setWorldLoading(false);
      setBalanceLoading(false);
      return;
    }
    let cancelled = false;
    setWorldLoading(true);
    setBalanceLoading(true);

    const loadWorldStatus = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/world/state`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (!response.ok || cancelled) return;
        const data = await response.json() as WorldHubState;
        if (cancelled) return;
        setWorldState(data);
        const unlocked = Boolean(data.unlocked);
        const best = data.unlock?.best_imprint ?? 0;
        const threshold = data.unlock?.threshold ?? 25;
        setStations((current) => current.map((station) => {
          if (station.id !== 'stonecrest_edge') return station;
          return {
            ...station,
            route: '/world',
            locked: !unlocked,
            unlockHint: unlocked ? undefined : 'Reach 25 imprint with any companion',
            progressLabel: unlocked ? undefined : `Best: ${best}/${threshold}`,
          };
        }));
      } catch {
        // Keep Sanctuary fallbacks until world status can be read.
      } finally {
        if (!cancelled) setWorldLoading(false);
      }
    };

    const loadBalance = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/balance`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (!response.ok || cancelled) return;
        const data = await response.json();
        if (cancelled) return;
        setBalance(data);
        setBalanceLoaded(true);
      } catch {
        // Keep the Dust / Shards / Tek fallback until the balance can be read.
      } finally {
        if (!cancelled) setBalanceLoading(false);
      }
    };

    void loadWorldStatus();
    void loadBalance();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, setBalance]);

  const handleStationClick = (station: Station) => {
    if (station.locked) return;
    navigate(station.route);
  };

  const signedIn = Boolean(isAuthenticated && sessionToken);

  return (
    <div className="map-view sanctuary-hub">
      <section className="sanctuary-hero glass-panel">
        <p className="sanctuary-kicker">Sanctuary Hub</p>
        <h1>Enter Stonecrest Edge</h1>
        <p className="sanctuary-hero-copy">
          Walk the ridge with your field companion. One tap drops you into Stonecrest Edge.
        </p>
        <dl className="sanctuary-live-state">
          <div>
            <dt>Field companion</dt>
            <dd>{companionLabel(worldState, worldLoading, signedIn)}</dd>
          </div>
          <div>
            <dt>Pickaxe</dt>
            <dd className="sanctuary-pickaxe-label">
              {worldState?.tool_tier && (
                <AssetIcon id={worldState.tool_tier} alt="" size="compact" />
              )}
              {pickaxeLabel(worldState, worldLoading, signedIn)}
            </dd>
          </div>
          <div>
            <dt>Balance</dt>
            <dd>{balanceLabel(dust, shard, cuboid, balanceLoading, signedIn, balanceLoaded)}</dd>
          </div>
        </dl>
        <button
          type="button"
          className="btn-primary sanctuary-launch-btn"
          onClick={() => navigate('/world')}
        >
          Enter Stonecrest Edge
        </button>
      </section>

      <div className="map-header">
        <h2>Sanctuary</h2>
        <p className="map-subtitle">Choose a location</p>
      </div>

      <div className="map-grid">
        {stations.map((station) => (
          <div
            key={station.id}
            className={`station-card ${station.locked ? 'locked' : ''} ${hoveredStation === station.id ? 'hovered' : ''}`}
            onClick={() => handleStationClick(station)}
            onMouseEnter={() => setHoveredStation(station.id)}
            onMouseLeave={() => setHoveredStation(null)}
          >
            <div className="station-image-container">
              <img
                src={station.image}
                alt={station.name}
                className="station-image"
              />
              {station.locked && <div className="station-lock-overlay">🔒</div>}
            </div>
            <div className="station-info">
              <h3>{station.name}</h3>
              <p>{station.description}</p>
              {station.locked && station.unlockHint && (
                <span className="unlock-hint">{station.unlockHint}</span>
              )}
              {station.locked && station.progressLabel && (
                <span className="unlock-progress">{station.progressLabel}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
