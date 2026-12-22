import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';

interface Station {
  id: string;
  name: string;
  description: string;
  image: string;
  route?: string;
  locked: boolean;
  unlockHint?: string;
  progressLabel?: string;
}

const STATIONS: Station[] = [
  {
    id: 'hatchery',
    name: 'Hatchery',
    description: 'Incubate eggs and hatch new companions',
    image: '/assets/Habitat & Camp/hatchery.png',
    route: '/hatchery',
    locked: false,
  },
  {
    id: 'nursery',
    name: 'Nursery',
    description: 'Care for babies, juveniles, and adolescents',
    image: '/assets/Habitat & Camp/nursery.png',
    route: '/nursery',
    locked: false,
  },
  {
    id: 'camp',
    name: 'Camp',
    description: 'Home for adult companions',
    image: '/assets/Habitat & Camp/camp_bg.jpg',
    route: '/camp',
    locked: false,
  },
  {
    id: 'forge',
    name: 'Forge',
    description: 'Refine Dust into Shards and Cuboids',
    image: '/assets/Habitat & Camp/forge.png',
    route: '/forge',
    locked: false,
  },
  {
    id: 'training_grounds',
    name: 'Training Grounds',
    description: 'Train your companion in mini-games',
    image: '/assets/Habitat & Camp/training_grounds.png',
    route: '/training',
    locked: false,
  },
  {
    id: 'expedition_gate',
    name: 'Expedition Gate',
    description: 'Dispatch companions to explore biomes',
    image: '/assets/Habitat & Camp/expedition_gate.png',
    route: '/explore',
    locked: false,
  },
  {
    id: 'trading_post',
    name: 'Trading Post',
    description: 'Spend Dust at the shop',
    image: '/assets/Currency & Resource/ELE_Dust.png',
    route: '/economy',
    locked: false,
  },
  {
    id: 'mining_pit',
    name: 'Mining Pit',
    description: 'Mine Dust with your pickaxe',
    image: '/assets/Habitat & Camp/stn_mining_pit.png',
    route: '/mining',
    locked: true,
    unlockHint: 'Reach 25 imprint with any companion',
  },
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
    id: 'overseer_shrine',
    name: 'Overseer Shrine',
    description: 'Commune with the Oracle',
    image: '/assets/Habitat & Camp/overseer_shrine.png',
    locked: true,
    unlockHint: 'Reach 50 imprint with any companion',
  },
];

export function MapView() {
  const navigate = useNavigate();
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const [hoveredStation, setHoveredStation] = useState<string | null>(null);
  const [stations, setStations] = useState<Station[]>(STATIONS);

  useEffect(() => {
    if (!sessionToken) return;
    let cancelled = false;

    const loadMiningStatus = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/mining/status`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (!response.ok || cancelled) return;
        const data = await response.json() as {
          unlocked: boolean;
          unlock?: { best_imprint?: number; threshold?: number };
        };
        const unlocked = Boolean(data.unlocked);
        const best = data.unlock?.best_imprint ?? 0;
        const threshold = data.unlock?.threshold ?? 25;
        if (cancelled) return;
        setStations((current) => current.map((station) => {
          if (station.id !== 'mining_pit') return station;
          return {
            ...station,
            route: '/mining',
            locked: !unlocked,
            unlockHint: unlocked ? undefined : 'Reach 25 imprint with any companion',
            progressLabel: unlocked ? undefined : `Best: ${best}/${threshold}`,
          };
        }));
      } catch {
        // Keep the pit locked until status can be read.
      }
    };

    const loadWorldStatus = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/world/state`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (!response.ok || cancelled) return;
        const data = await response.json() as {
          unlocked: boolean;
          unlock?: { best_imprint?: number; threshold?: number };
        };
        const unlocked = Boolean(data.unlocked);
        const best = data.unlock?.best_imprint ?? 0;
        const threshold = data.unlock?.threshold ?? 25;
        if (cancelled) return;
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
        // Keep Stonecrest Edge locked until status can be read.
      }
    };

    void loadMiningStatus();
    void loadWorldStatus();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const handleStationClick = (station: Station) => {
    if (station.locked || !station.route) return;
    navigate(station.route);
  };

  return (
    <div className="map-view">
      <div className="map-header">
        <h1>TekTribe Trainer</h1>
        <p className="map-subtitle">Select a station to begin</p>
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
