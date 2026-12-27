import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import { useTrainingStore } from '../stores/trainingStore';
import { TutorialOverlay, useTutorial } from '../components/shared/TutorialOverlay';
import { MiniGameCanvas, type TrainingResult } from '../components/MiniGameCanvas';
import { UiIcon } from '../components/shared/UiIcon';
import { getTrainingGameIcon, type TrainingGameId } from '../utils/uiIcons';

const TUTORIAL_STEPS = [
  { title: 'Training Grounds', text: 'Train your companions in mini-games to improve their stats and earn rewards.' },
  { title: 'Mini-Games', text: 'Each mini-game trains different stats. Choose wisely based on what your companion needs.' },
  { title: 'Cooldowns', text: 'Training has cooldowns. You can train again after the cooldown expires.' },
];

const GAME_DURATIONS: Record<string, number> = {
  target_tap: 30,
  rhythm_graze: 30,
  charge_line: 30,
  sprint_course: 45,
  sky_glide: 45,
  alpha_resolve: 60,
};

function formatStatName(stat: string): string {
  return stat
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatStatGain(value: number): string {
  return `+${value.toFixed(1)}`;
}

export function TrainingView({ embedded = false }: { embedded?: boolean } = {}) {
  const [selectedGame, setSelectedGame] = useState<{id: TrainingGameId; name: string; difficulty: string} | null>(null);
  const [companionUuid, setCompanionUuid] = useState<string | null>(null);
  const [training, setTraining] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<TrainingResult | null>(null);
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const { showTutorial, completeTutorial } = useTutorial('tutorial-training');
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const completeGame = useTrainingStore((s) => s.completeGame);
  const resetGame = useTrainingStore((s) => s.resetGame);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const refreshCompanionState = useCallback(async () => {
    if (!sessionToken) return;
    try {
      const companionsResp = await fetch(`${import.meta.env.VITE_API_URL}/api/companions`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (companionsResp.ok) {
        const data = await companionsResp.json() as Array<{uuid: string; name?: string; species: string}>;
        if (mountedRef.current) {
          setCompanionUuid(data[0]?.uuid || null);
        }
        const uuid = data[0]?.uuid;
        if (uuid) {
          const gamesResp = await fetch(`${import.meta.env.VITE_API_URL}/api/training/available/${uuid}`, {
            headers: { Authorization: `Bearer ${sessionToken}` },
          });
          if (gamesResp.ok && mountedRef.current) {
            const games = await gamesResp.json() as Array<{id: string; cooldown_remaining?: number | null}>;
            const next: Record<string, number> = {};
            for (const game of games) {
              if (game.cooldown_remaining && game.cooldown_remaining > 0) {
                next[game.id] = game.cooldown_remaining;
              }
            }
            setCooldowns((prev) => {
              const merged = { ...prev };
              for (const game of games) {
                if (game.cooldown_remaining && game.cooldown_remaining > 0) {
                  merged[game.id] = game.cooldown_remaining;
                } else {
                  delete merged[game.id];
                }
              }
              return merged;
            });
          }
        }
      }
      const balanceResp = await fetch(`${import.meta.env.VITE_API_URL}/api/economy/balance`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (balanceResp.ok && mountedRef.current) {
        const balance = await balanceResp.json();
        setBalance(balance);
      }
    } catch {
      if (mountedRef.current) setMessage('Failed to refresh companion state');
    }
  }, [sessionToken, setBalance]);

  useEffect(() => {
    void refreshCompanionState();
  }, [refreshCompanionState]);

  const returnToHub = () => {
    setPlaying(false);
    setTraining(false);
    setSelectedGame(null);
    setResult(null);
    setSubmitError(null);
    setSubmitting(false);
    setMessage(null);
    resetGame();
    void refreshCompanionState();
  };

  const handleGameComplete = (trainingResult: TrainingResult) => {
    if (!mountedRef.current) return;
    setPlaying(false);
    setTraining(false);
    setSubmitError(null);
    setSubmitting(false);
    setResult(trainingResult);
    completeGame({
      score: trainingResult.score,
      statGains: trainingResult.stat_gains,
      imprintGained: trainingResult.imprint_gained,
      dustEarned: trainingResult.dust_gained,
    });
    setCooldowns((prev) => ({ ...prev, [trainingResult.game_id]: 3600 }));
    void refreshCompanionState();
  };

  const handleGameError = (errorMessage: string) => {
    if (!mountedRef.current) return;
    setSubmitError(errorMessage);
    const cooldownMatch = errorMessage.match(/(\d+)\s*seconds/i);
    if (cooldownMatch && selectedGame) {
      setCooldowns((prev) => ({ ...prev, [selectedGame.id]: Number(cooldownMatch[1]) }));
    }
  };

  const selectedCooldown = selectedGame ? cooldowns[selectedGame.id] ?? 0 : 0;
  const selectedOnCooldown = selectedCooldown > 0;

  const startGame = () => {
    if (!selectedGame || training || !sessionToken || !companionUuid || selectedOnCooldown) return;
    setPlaying(true);
    setTraining(true);
    setMessage(null);
    setSubmitError(null);
    setSubmitting(false);
    setResult(null);
  };

  const cancelGame = () => {
    setPlaying(false);
    setTraining(false);
    setSubmitError(null);
    setSubmitting(false);
    setMessage(null);
    void refreshCompanionState();
  };

  const games: Array<{ id: TrainingGameId; name: string; difficulty: string }> = [
    { id: 'target_tap', name: 'Target Tap', difficulty: 'Easy' },
    { id: 'rhythm_graze', name: 'Rhythm Graze', difficulty: 'Very Easy' },
    { id: 'charge_line', name: 'Charge Line', difficulty: 'Easy' },
    { id: 'sprint_course', name: 'Sprint Course', difficulty: 'Medium' },
    { id: 'sky_glide', name: 'Sky Glide', difficulty: 'Medium' },
    { id: 'alpha_resolve', name: 'Alpha Resolve', difficulty: 'Hard' },
  ];

  return (
    <div className={`training-view ${embedded ? 'is-embedded' : ''}`}>
      {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-training" onComplete={completeTutorial} />}
      {!embedded && <h1>Training</h1>}
      {message && <div className="game-message">{message}</div>}

      {result && (
        <div className="training-rewards-panel" role="status">
          <h2>Training Complete</h2>
          <p className="training-rewards-kicker">Rewards</p>
          <p className="training-rewards-game">{selectedGame?.name ?? result.game_id}</p>
          <p className="training-rewards-score">Score: {result.score} / 100</p>
          <ul className="training-rewards-list">
            {Object.entries(result.stat_gains).map(([stat, gain]) => (
              <li key={stat}>
                <span>{formatStatGain(gain)}</span> {formatStatName(stat)}
              </li>
            ))}
            <li>
              <span>+{result.imprint_gained}</span> Imprint
            </li>
            <li>
              <span>+{result.dust_gained}</span> Dust
            </li>
          </ul>
          <button className="btn-primary" type="button" onClick={returnToHub}>
            Collect & Return
          </button>
        </div>
      )}

      {!result && (
        <>
          {selectedGame && (
            <div className="minigame-detail" data-training-detail="">
              <h3 className="minigame-detail-title">
                <UiIcon
                  className="minigame-detail-icon"
                  src={getTrainingGameIcon(selectedGame.id)}
                  alt=""
                  size={32}
                />
                {selectedGame.name}
              </h3>
              {playing ? (
                <>
                  <MiniGameCanvas
                    gameId={selectedGame.id}
                    gameName={selectedGame.name}
                    difficulty={selectedGame.difficulty}
                    duration={GAME_DURATIONS[selectedGame.id] || 30}
                    companionUuid={companionUuid || ''}
                    onGameComplete={handleGameComplete}
                    onGameError={handleGameError}
                    onCancel={returnToHub}
                    onSubmittingChange={setSubmitting}
                  />
                  {!submitError && !submitting && (
                    <button className="btn-secondary" onClick={cancelGame}>
                      Cancel
                    </button>
                  )}
                </>
              ) : (
                <button className="btn-primary train-btn" onClick={startGame} disabled={training || !sessionToken || selectedOnCooldown}>
                  {selectedOnCooldown ? `On Cooldown (${selectedCooldown}s)` : training ? 'Starting...' : 'Start Training'}
                </button>
              )}
            </div>
          )}
          {!playing && (
            <div className="minigame-grid">
              {games.map(game => (
                <div key={game.id} className={`minigame-card ${selectedGame?.id === game.id ? 'selected' : ''}`} onClick={() => { setSelectedGame(game); setSubmitError(null); document.querySelector('.app-content')?.scrollTo({ top: 0, behavior: 'smooth' }); window.scrollTo?.(0, 0); }}>
                  <span className="minigame-icon">
                    <UiIcon src={getTrainingGameIcon(game.id)} alt="" size={44} />
                  </span>
                  <h3>{game.name}</h3>
                  <span className="difficulty">{game.difficulty}</span>
                  {(cooldowns[game.id] ?? 0) > 0 && (
                    <span className="minigame-cooldown">Cooldown {cooldowns[game.id]}s</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default TrainingView;
