import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import { TutorialOverlay, useTutorial } from '../components/shared/TutorialOverlay';
import { eggRarityLook } from '../components/hatchery/eggRarityPalette';
import {
  formatEggDestroyLabel,
  nextSelectedEggAfterDestroy,
  releaseEggRequest,
} from '../components/hatchery/destroyEgg';
import { worldAudio } from '../world/worldAudio';

const EggViewer3D = lazy(() => import('../components/hatchery/EggViewer3D'));

const TUTORIAL_STEPS = [
  { title: 'Welcome to the Hatchery', text: 'Your journey begins with a single egg. Pull your first egg to start!' },
  { title: 'Incubation', text: 'Eggs need warmth and time. Keep them incubated until they\'re ready to hatch!' },
  { title: 'Hatching', text: 'Once incubation is complete, hatch your egg to reveal your companion!' },
  { title: 'Care & Training', text: 'Feed, clean, and train your companion to grow stronger together.' },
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
  const { showTutorial, completeTutorial } = useTutorial('tutorial-hatchery');
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const mountedRef = useRef(true);
  const pendingHatchRef = useRef<HatchResult | null>(null);
  const hatchErrorRef = useRef<string | null>(null);
  const hatchBurstDoneRef = useRef(false);
  const destroyConfirmRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    fetchEggs();
    const interval = setInterval(fetchEggs, 10000);
    return () => clearInterval(interval);
  }, [sessionToken]);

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
        try { const egg = await response.json(); if (mountedRef.current) setMessage(`A ${egg.rarity.charAt(0).toUpperCase() + egg.rarity.slice(1)} egg has arrived!`); await fetchEggs(); } catch { if (mountedRef.current) setMessage('Egg pulled!'); }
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
      await fetchEggs();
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
          hatchErrorRef.current = err.detail || 'Failed to hatch egg';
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
    if (!mountedRef.current) return;
    if (remaining.some((egg) => egg.uuid === eggUuid)) {
      setMessage('Egg could not be destroyed');
      setLoading(false);
      return;
    }
    setMessage('Egg destroyed');
    setConfirmDestroy(false);
    setSelectedEgg(nextSelectedEggAfterDestroy(remaining, eggUuid, selectedEgg));
    setLoading(false);
  };

  useEffect(() => {
    if (confirmDestroy) destroyConfirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [confirmDestroy]);

  const selected = eggs.find(e => e.uuid === selectedEgg);
  const selectedLook = selected ? eggRarityLook(selected.rarity) : null;
  const hatchLook = hatchNotification ? eggRarityLook(hatchNotification.rarity) : null;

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
                }}
                style={{
                  borderColor: look.uiBorder,
                  boxShadow: selectedCard
                    ? `0 0 0 1px ${look.uiBorder}, 0 0 18px ${look.uiGlow}`
                    : `0 0 12px ${look.uiGlow}`,
                }}
              >
                <img
                  src={RARITY_IMAGES[egg.rarity] || RARITY_IMAGES.common}
                  alt={egg.rarity}
                  className="egg-visual"
                  style={{ filter: `drop-shadow(0 0 10px ${look.uiGlow})` }}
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
              </div>
            );
          })
        )}
      </div>
      {selected && selectedLook && (
        <div
          id="incubator"
          className="incubator-panel"
          style={{
            borderColor: selectedLook.uiBorder,
            boxShadow: `inset 0 1px 0 var(--top-hairline), 0 0 22px ${selectedLook.uiGlow}`,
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
                  style={{ filter: `drop-shadow(0 0 20px ${selectedLook.uiGlow})` }}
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
                boxShadow: `0 0 14px ${selectedLook.uiGlow}`,
              }}
            >
              {selected.rarity.charAt(0).toUpperCase() + selected.rarity.slice(1)}
            </p>
          </div>
          <div className="incubator-actions">
            <button className="btn-primary hatch-btn" onClick={() => handleHatch(selected.uuid)} disabled={loading}>
              {loading ? 'Hatching...' : 'Hatch Egg'}
            </button>
            {!confirmDestroy ? (
              <button
                className="btn-danger destroy-egg-btn"
                type="button"
                onClick={() => setConfirmDestroy(true)}
                disabled={loading}
              >
                Destroy Egg
              </button>
            ) : (
              <div className="egg-destroy-confirm" data-destroy-egg-confirm="" ref={destroyConfirmRef}>
                <p>
                  Destroy this {formatEggDestroyLabel(selected)}? This cannot be undone.
                </p>
                <div className="egg-destroy-confirm-actions">
                  <button
                    className="btn-secondary"
                    type="button"
                    onClick={() => setConfirmDestroy(false)}
                    disabled={loading}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn-danger"
                    type="button"
                    onClick={() => { void handleDestroyEgg(selected.uuid); }}
                    disabled={loading}
                  >
                    {loading ? 'Destroying...' : 'Confirm Destroy'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
